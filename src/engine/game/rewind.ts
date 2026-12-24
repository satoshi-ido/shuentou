// [M-REWIND-UNDO] [M-REWIND-ROLLBACK] [M-STATE-HISTORY] [M-STATE-IMSNAPSHOT] [M-META-PENDING]
// アンドゥ・ロールバック。いずれも実行時点では total_rewind_count を加算せず保留とする（[M-META-COMMIT]）。
// 適用の直後に [M-STATE-RUNSTATE]【巻き戻し後の既知】を加える。

import { hasExecutableAction } from '../decision.js';
import { applyRewindKnowledge } from '../meta/foreknown.js';
import { cloneRun, fromHistoryEntry, fromImSnapshot } from '../run/snapshot.js';
import type { HistoryEntry } from '../run/state.js';
import { enterBattle, type AdvanceOptions, type BattleResult } from './battle.js';
import { markPending, type GameContext, type GameSession } from './session.js';

// 「バトル中に戻る先」手を選べた場面か。インターミッションの確定操作は常に戻る先とする。
function isUndoTarget(entry: HistoryEntry): boolean {
  const state = entry.battle_state;
  return state === null || state.units.some((unit) => unit !== null && unit.side === 'MINE' && hasExecutableAction(state, unit));
}

export function canUndo(session: GameSession): boolean {
  const { run } = session.data;
  return run.phase !== 'ENDING' && run.history_stack.some(isUndoTarget);
}

// 直前に手を選べた場面へ巻き戻す（インターミッションでは確定操作1単位）。敵軍AIの行動決定状態は記録時点のまま復元され、
// 再計算しない。
export function undo(session: GameSession, ctx: GameContext): void {
  const { run } = session.data;
  const index = canUndo(session) ? run.history_stack.findLastIndex(isUndoTarget) : -1;
  const entry = run.history_stack[index];
  if (entry === undefined) {
    throw new Error('アンドゥできる履歴がない');
  }
  const remaining = run.history_stack.slice(0, index);
  session.data.run = fromHistoryEntry(entry, run, remaining);
  applyRewindKnowledge(session.data.run, ctx.masters);
  session.pending_step = null; // [I-ENV-WORKER] 局面が変わるため進行中の要求の応答は破棄する
  markPending(session, 'UNDO');
}

// バトル開始時ロールバック：ステップ0へ巻き戻し、最初の時間停止まで進める。
export function rollbackBattle(session: GameSession, ctx: GameContext, options: AdvanceOptions = {}): BattleResult {
  if (session.data.run.phase !== 'BATTLE' || session.battle_start_run === null) {
    throw new Error('バトル開始時ロールバックはバトル中に限る');
  }
  session.data.run = cloneRun(session.battle_start_run); // HistoryStack は空（［破棄契機］3.）
  applyRewindKnowledge(session.data.run, ctx.masters);
  session.pending_step = null;
  markPending(session, 'ROLLBACK_BATTLE');
  return enterBattle(session, ctx, options);
}

export function rollbackOrders(session: GameSession): number[] {
  return session.data.run.im_snapshots.map((snapshot) => snapshot.order);
}

// 過去インターミッションへのロールバック：復帰先より大きい order のスナップショットを破棄して復元する。
export function rollbackIntermission(session: GameSession, ctx: GameContext, order: number): void {
  const { run } = session.data;
  const snapshot = run.im_snapshots.find((entry) => entry.order === order);
  if (snapshot === undefined || run.phase === 'ENDING') {
    throw new Error(`復帰先のインターミッションがない: ${order}`);
  }
  const kept = run.im_snapshots.filter((entry) => entry.order <= order);
  session.data.run = fromImSnapshot(snapshot, kept);
  applyRewindKnowledge(session.data.run, ctx.masters);
  session.pending_step = null;
  session.battle_start_run = null;
  markPending(session, 'ROLLBACK_INTERMISSION');
}
