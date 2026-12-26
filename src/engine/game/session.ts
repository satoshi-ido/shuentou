// [M-META-PENDING] [M-META-COMMIT] [M-META-FLUSH] [M-META-SAVEDATA] [M-STATE-HISTORY]
// セーブデータ1件を単位とする操作の共通手続き：確定操作の記録・保留の決済・オートセーブ。

import type { DecisionProvider } from '../decision.js';
import type { BattleState } from '../types.js';
import type { RewindPendingType, SaveData } from '../meta/types.js';
import type { StepDeps } from '../pipeline/step.js';
import type { GameMasters } from '../run/masters.js';
import { toHistoryEntry } from '../run/snapshot.js';
import type { HistoryEntry, RunState } from '../run/state.js';

export interface GameContext {
  readonly masters: GameMasters;
  // 敵軍AIの決定主体。[I-ENV-LAYOUT] により src/engine は src/ai を参照しないため注入する。
  readonly foeDecision: DecisionProvider;
  readonly stepDeps: StepDeps;
  // [I-STATE-SNAPSHOT] 保存先（端末ローカルストレージ）への書き込み。値はJSON文字列。
  readonly persist: (serialized: string) => void;
}

export type { PendingStep } from './advance.js';
import type { PendingStep } from './advance.js';

// [M-STATE-HISTORY]「決着したバトルの控え」継承の場から直前のバトルへ戻るために用いる。セーブデータに含めない。
export interface WonBattle {
  readonly history: HistoryEntry[];
  readonly start_run: RunState;
  readonly last_instruct: number | null; // 最後の指示確定の、history での位置
}

export interface GameSession {
  data: SaveData;
  // 決定待ちで中断しているとき非Null。時間停止中・決着後は常に Null。
  pending_step?: PendingStep | null;
  // 直近のバトル開始時点のラン進行ステート。phase == BATTLE の間のみ非Null。
  // バトル開始時ロールバックの復帰先であり、同区間のオートセーブが保存するラン進行ステートでもある。
  battle_start_run: RunState | null;
  // [M-META-ECHO] 直近のバトルクリアで発火した種別Aの残響の echo_id。表示側が SCENE_CLEAR の後に再生する。
  cleared_echoes?: string[];
  // 直近の勝利で決着したバトルの、決着時の BattleState。表示側が勝敗の確定の直前の契機判定に用いる。
  won_battle_state?: BattleState | null;
  won_battle?: WonBattle | null;
  // HistoryStack のうち指示確定（確定操作1）で積んだ項目の位置（昇順）。
  instruct_depths?: number[];
}

// [M-STATE-HISTORY]［保存契機］の番号。SETTLEMENT はインターミッション決済の確定。
export type ConfirmOperation = 1 | 2 | 3 | 4 | 5 | 'SETTLEMENT';

// [I-STATE-SNAPSHOT] セーブデータの永続化はJSON文字列化。
// ［バトル中の保存を行わない］phase == BATTLE の間はバトル開始時のラン進行ステートを保存する。
export function autosave(session: GameSession, ctx: GameContext): void {
  const run = session.data.run.phase === 'BATTLE' && session.battle_start_run !== null ? session.battle_start_run : session.data.run;
  const { save_version, meta, pending } = session.data;
  ctx.persist(JSON.stringify({ save_version, meta, pending, run }));
}

// [M-META-PENDING]［保留の単一性］
export function markPending(session: GameSession, type: Exclude<RewindPendingType, 'NONE'>): void {
  session.data.pending.rewind_pending = true;
  session.data.pending.rewind_pending_type = type;
}

function settlePending(session: GameSession): void {
  session.data.meta.total_rewind_count += 1;
  session.data.pending.rewind_pending = false;
  session.data.pending.rewind_pending_type = 'NONE';
}

// [M-META-COMMIT] 確定イベント表。
function isCommitEvent(type: RewindPendingType, operation: ConfirmOperation): boolean {
  if (type === 'UNDO' || type === 'ROLLBACK_BATTLE') {
    return operation !== 'SETTLEMENT';
  }
  if (type === 'ROLLBACK_INTERMISSION') {
    return operation === 3 || operation === 4 || operation === 'SETTLEMENT';
  }
  return false;
}

export function commitOnOperation(session: GameSession, operation: ConfirmOperation, ctx: GameContext): void {
  const { pending } = session.data;
  if (pending.rewind_pending && isCommitEvent(pending.rewind_pending_type, operation)) {
    settlePending(session);
    autosave(session, ctx); // [M-META-SAVEDATA]［保存契機］巻き戻しの確定イベント成立時
  }
}

// [M-META-FLUSH] total_rewind_count の読み出しは本関数に限る。
export function readTotalRewindCount(session: GameSession): number {
  if (session.data.pending.rewind_pending) {
    settlePending(session);
  }
  return session.data.meta.total_rewind_count;
}

// 確定操作1〜5の共通前処理：保留の決済と、適用前ステートの HistoryStack へのプッシュ。
export function beginConfirmOperation(session: GameSession, operation: 1 | 2 | 3 | 4 | 5, ctx: GameContext): void {
  commitOnOperation(session, operation, ctx);
  const { run } = session.data;
  const depth = run.history_stack.length;
  const kept = (session.instruct_depths ?? []).filter((index) => index < depth); // 取り消した道筋の記録を捨てる
  session.instruct_depths = operation === 1 ? [...kept, depth] : kept;
  run.history_stack.push(toHistoryEntry(run));
}
