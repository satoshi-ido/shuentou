// [M-REWIND-UNDO] [M-REWIND-ROLLBACK] [M-STATE-HISTORY] [M-STATE-IMSNAPSHOT] [M-META-PENDING]
// アンドゥ・ロールバック。いずれも実行時点では total_rewind_count を加算せず保留とする（[M-META-COMMIT]）。
// 適用の直後に [M-STATE-RUNSTATE]【巻き戻し後の既知】を加える。

import { hasExecutableAction } from '../decision.js';
import { applyRewindKnowledge, enterSceneIntro } from '../meta/foreknown.js';
import { sceneOf } from '../run/masters.js';
import { createInitialRun } from '../run/newgame.js';
import { cloneRun, fromHistoryEntry, fromImSnapshot } from '../run/snapshot.js';
import type { HistoryEntry } from '../run/state.js';
import { enterBattle, type AdvanceOptions, type BattleResult } from './battle.js';
import { turnPending } from './advance.js';
import { markPending, type GameContext, type GameSession } from './session.js';

// 「バトル中に戻る先」手を選べた場面か。インターミッションの確定操作は常に戻る先とする。
function isUndoTarget(entry: HistoryEntry): boolean {
  const state = entry.battle_state;
  return state === null || state.units.some((unit) => unit !== null && unit.side === 'MINE' && hasExecutableAction(state, unit));
}

// 「継承の場から直前のバトルへ戻る」戻る先の、控えた履歴での位置。戻れないときは -1。
function wonBattleTarget(session: GameSession): number {
  const { run } = session.data;
  const won = session.won_battle ?? null;
  if (won === null || run.phase !== 'INTERMISSION' || run.intermission_stage !== 'INHERIT' || run.history_stack.length > 0) {
    return -1;
  }
  return won.last_instruct ?? won.history.findLastIndex(isUndoTarget);
}

// 進行中の履歴での、戻る先の位置。戻れないときは -1。
function historyTarget(session: GameSession): number {
  const { history_stack: history, battle_state: state } = session.data.run;
  const last = history.length - 1;
  // 「命を払い切った後」主人公が指示そのもので倒れたときは、手の有無を問わず、その指示の直前へ戻す。
  const fallen = state !== null && !state.units.some((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
  if (fallen && last >= 0 && session.instruct_depths?.at(-1) === last) {
    return last;
  }
  return history.findLastIndex(isUndoTarget);
}

export function canUndo(session: GameSession): boolean {
  const { run } = session.data;
  return run.phase !== 'ENDING' && (historyTarget(session) >= 0 || wonBattleTarget(session) >= 0);
}

// 主人公3項目とインターミッションスナップショットは、バトル開始時のラン進行ステートから戻す。
function undoIntoWonBattle(session: GameSession, target: number): void {
  const won = session.won_battle;
  const entry = won?.history[target];
  if (won === null || won === undefined || entry === undefined) {
    throw new Error('直前のバトルの控えがない');
  }
  session.data.run = fromHistoryEntry(entry, cloneRun(won.start_run), won.history.slice(0, target));
  session.battle_start_run = won.start_run;
  session.won_battle = null;
}

// 「戻る時点を選ぶ」これまでの指示確定の、進行中の履歴での位置（昇順）。取り消した道筋の記録は、履歴の件数で除く。
export function instructPoints(session: GameSession): number[] {
  const { run } = session.data;
  return run.phase === 'BATTLE' ? (session.instruct_depths ?? []).filter((index) => index < run.history_stack.length) : [];
}

// 「戻る時点を選ぶ」選んだ指示確定の直前へ、一度に巻き戻す。
export function undoTo(session: GameSession, ctx: GameContext, index: number): void {
  const { run } = session.data;
  const entry = run.history_stack[index];
  if (entry === undefined || !instructPoints(session).includes(index)) {
    throw new Error('選んだ時点へは戻れない');
  }
  session.data.run = fromHistoryEntry(entry, run, run.history_stack.slice(0, index));
  settleUndo(session, ctx);
}

function settleUndo(session: GameSession, ctx: GameContext): void {
  applyRewindKnowledge(session.data.run, ctx.masters);
  // [I-ENV-WORKER] 局面が変わるため進行中の要求の応答は破棄する。バトル中の復元先は、指示できる時点である。
  session.pending_step = session.data.run.phase === 'BATTLE' ? turnPending() : null;
  markPending(session, 'UNDO');
}

// 直前に手を選べた場面へ巻き戻す（インターミッションでは確定操作1単位）。敵軍AIの行動決定状態は記録時点のまま復元され、
// 再計算しない。
export function undo(session: GameSession, ctx: GameContext): void {
  const { run } = session.data;
  const target = wonBattleTarget(session);
  if (target >= 0) {
    undoIntoWonBattle(session, target);
  } else {
    const index = canUndo(session) ? historyTarget(session) : -1;
    const entry = run.history_stack[index];
    if (entry === undefined) {
      throw new Error('アンドゥできる履歴がない');
    }
    session.data.run = fromHistoryEntry(entry, run, run.history_stack.slice(0, index));
  }
  settleUndo(session, ctx);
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

// 「最初のバトルへのロールバック」1-01 のバトル中は、バトル開始時ロールバックと同じため候補としない。
export function canRollbackToFirst(session: GameSession, ctx: GameContext): boolean {
  const { run } = session.data;
  return run.phase !== 'ENDING' && (run.phase === 'INTERMISSION' || sceneOf(ctx.masters, run.current_scene_id).order > 1);
}

// 最初のバトルへのロールバック：1-01 のバトル開始の直前へ戻す。続けて startBattle を呼ぶ。
export function rollbackToFirst(session: GameSession, ctx: GameContext): void {
  if (!canRollbackToFirst(session, ctx)) {
    throw new Error('最初のバトルへ戻れない');
  }
  const run = createInitialRun(ctx.masters);
  enterSceneIntro(session.data.meta, run, ctx.masters); // 既知の判定（演出は再生しない）
  applyRewindKnowledge(run, ctx.masters);
  session.data.run = run;
  session.pending_step = null;
  session.battle_start_run = null;
  session.won_battle = null;
  markPending(session, 'ROLLBACK_BATTLE');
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
  session.won_battle = null;
  markPending(session, 'ROLLBACK_INTERMISSION');
}
