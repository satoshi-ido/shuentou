// [M-PIPE-P8-ORDER] [M-PIPE-PAUSE-TRIGGER] [M-STATE-HISTORY] [M-STATE-RUNSTATE] [M-PROG-CLEAR] [A-LATE-5-10]
// バトルの開始・時間停止までの進行・プレイヤー指示（確定操作1）・ステップ進行確定（確定操作2）。
//
// 静止中のバトルは常に「《処理8》の時間停止中（敵軍AI確定後）」にある。HistoryStack の各項目も
// この時点で記録されるため、復元後に敵軍AIを再計算せずプレイヤー指示から再開できる（[M-REWIND-UNDO]）。
// 5-10（[A-LATE-5-10]）に限り時間停止は敵軍AI決定の前にあり、停止の解除後に同ステップの敵軍AI決定を行う。
// 例外はバトル開始時セーブのステップ0生成直後であり、ロード・バトル開始時ロールバックでは
// enterBattle により最初の時間停止まで進める。
// 時間停止トリガーの #3（UI監視トグル）は [M-UI-WATCH] の判定を用い、#4（手動停止）は stopAtStep で与える。
// 停止事由は BattleState の pause_reason に記録する（[M-DATA-PAUSE-REASON]）。

import { isActionExecutable, isLifePayable, type DecisionProvider } from '../decision.js';
import { createBattleState } from '../battle.js';
import { instantiateActionList } from '../instantiate.js';
import { fireSceneClearEchoes } from '../meta/echo.js';
import { recordSceneCleared } from '../meta/foreknown.js';
import type { BattleOutcome } from '../pipeline/p5-discard.js';
import { executeAction } from '../pipeline/p8-decision.js';
import { settleBattleClear } from '../progress/clear.js';
import { bookOf, enemyOf, sceneOf } from '../run/masters.js';
import { cloneRun, cloneState } from '../run/snapshot.js';
import type { BattleState, Unit, WatchKind } from '../types.js';
import { applyWatchDefault, syncWatchKeys, type WatchDefaultMode } from '../watch.js';
import { advanceUntilPause, instructableUnits, leavePauseState, reuseProvider, type AdvanceOptions } from './advance.js';
import { autosave, beginConfirmOperation, type GameContext, type GameSession } from './session.js';

// AWAIT_FOE は敵軍AIの応答待ちで中断した状態（[I-ENV-WORKER]）。応答後に resumeBattle で再開する。
// CUE は [S-SCRIPT-TRIGGER]【バトル中の契機】の成立による停止。BattleState を変えずに返し、resumeBattle で続ける。
export type BattleResult = 'PAUSED' | 'WIN' | 'LOSS' | 'AWAIT_FOE' | 'RUNNING' | 'CUE';

export type { AdvanceOptions } from './advance.js';

export interface StartOptions extends AdvanceOptions {
  // [M-UI-CONFIG]「監視トグルの既定」。端末ローカル設定であり、ステップ0の生成時にのみ適用する。
  readonly watchDefault?: WatchDefaultMode;
}

// [A-SEARCH-REUSE] 敵軍AIの決定主体に再探索抑制を挟む。定跡が有効な間は抑制せず毎決定点で問い合わせる。
function foeDecisionWithReuse(session: GameSession, ctx: GameContext): DecisionProvider {
  const scene = sceneOf(ctx.masters, session.data.run.current_scene_id);
  const enemy = enemyOf(ctx.masters, scene.enemy_id);
  const bookLength = enemy.book_id === null ? 0 : bookOf(ctx.masters, enemy.book_id).steps.length;
  return reuseProvider(bookLength, ctx.foeDecision);
}

function battleOf(session: GameSession): BattleState {
  const { run } = session.data;
  if (run.phase !== 'BATTLE' || run.battle_state === null) {
    throw new Error(`バトル中ではない: ${run.phase}`);
  }
  return run.battle_state;
}

function hasMaster(state: BattleState, side: Unit['side']): boolean {
  return state.units.some((unit) => unit !== null && unit.side === side && unit.unit_kind === 'MASTER');
}

function finish(session: GameSession, ctx: GameContext, outcome: Exclude<BattleOutcome, 'NONE'>): BattleResult {
  session.pending_step = null;
  if (outcome === 'WIN') {
    // [S-SCRIPT-TRIGGER]【バトル中の契機】勝敗の確定の直前の判定に、表示側が決着時の盤面を用いる。
    session.won_battle_state = session.data.run.battle_state;
    const cleared = sceneOf(ctx.masters, session.data.run.current_scene_id);
    const history = session.data.run.history_stack;
    settleBattleClear(session.data.run, ctx.masters);
    session.won_battle =
      session.battle_start_run === null
        ? null
        : { history, start_run: session.battle_start_run, last_instruct: session.instruct_depths?.at(-1) ?? null };
    recordSceneCleared(session.data.meta, cleared.order);
    session.cleared_echoes = fireSceneClearEchoes(session.data.meta, session.data.run, ctx.masters, cleared.scene_id);
    session.battle_start_run = null;
    autosave(session, ctx); // ［保存契機］バトルクリア共通決済の完了時（スナップショット記録の後）
  }
  return outcome;
}

// [A-LATE-5-10] 決定順を反転するシーン（シーンマスタの deferred_decision）。
function isDeferred(session: GameSession, ctx: GameContext): boolean {
  return sceneOf(ctx.masters, session.data.run.current_scene_id).deferred_decision;
}

// ステップの先頭（ステップ0は《処理8》の先頭）から、時間停止または決着まで進める。
// [A-LATE-5-10] 決定順の反転時は、時間停止判定 → プレイヤー指示 → 敵軍AI決定 の順に進める。
function runUntilPause(session: GameSession, ctx: GameContext, options: AdvanceOptions): BattleResult {
  const env = {
    sceneId: session.data.run.current_scene_id,
    deferred: isDeferred(session, ctx),
    foeDecision: foeDecisionWithReuse(session, ctx),
    stepDeps: ctx.stepDeps,
  };
  const result = advanceUntilPause(battleOf(session), env, session, options);
  return result === 'WIN' || result === 'LOSS' ? finish(session, ctx, result) : result;
}

// [M-UI-WATCH] 監視トグルの切り替え。確定操作ではなく HistoryStack へプッシュしない。
export function setWatch(session: GameSession, instanceId: string, kind: WatchKind, on: boolean): void {
  const state = battleOf(session);
  const flags = state.watching[instanceId];
  if (flags === undefined) {
    throw new Error(`監視対象でないアクション: ${instanceId}`);
  }
  flags[kind] = on;
}

// [M-DATA-PAUSE-REASON]［停止事由レコード］「解除」：ステップ境界への移行時に Null へ戻す。
// [A-LATE-5-10] 決定順の反転時は、ステップ境界の前に同ステップの敵軍AI決定を行う。
function leavePause(session: GameSession, ctx: GameContext): void {
  leavePauseState(battleOf(session), isDeferred(session, ctx), session);
}

// [M-STATE-RUNSTATE]［主人公ステートの正本］バトル開始時（ステップ0の生成）。
export function startBattle(session: GameSession, ctx: GameContext, options: StartOptions = {}): BattleResult {
  const { run } = session.data;
  if (run.phase !== 'PRE_BATTLE') {
    throw new Error(`バトル開始前ではない: ${run.phase}`);
  }
  const scene = sceneOf(ctx.masters, run.current_scene_id);
  const enemy = enemyOf(ctx.masters, scene.enemy_id);
  run.history_stack = []; // [M-STATE-HISTORY]［破棄契機］1.
  session.won_battle = null;
  session.instruct_depths = [];
  const enemyActs = instantiateActionList(enemy.acts, ctx.masters.actions, run);
  run.battle_state = createBattleState({
    sceneLevel: scene.level,
    heroMaxHp: run.hero_max_hp,
    heroHp: run.hero_hp,
    heroActs: cloneState(run.hero_acts),
    enemyRecord: enemy,
    enemyActs,
    instanceIdSeq: run.instance_id_seq,
    // [A-MIRROR-5-09]［決定論の担保］5-09 に限り、5-08 クリア時に記録した鏡像統計を固定する。
    mirrorSnapshot: scene.scene_id === 'SCENE_5_09' ? run.mirror_stats : null,
  });
  if (options.watchDefault !== undefined) {
    applyWatchDefault(run.battle_state, options.watchDefault);
  } else {
    syncWatchKeys(run.battle_state);
  }
  run.phase = 'BATTLE';
  session.pending_step = null;
  session.battle_start_run = cloneRun(run);
  autosave(session, ctx); // ［保存契機］バトル開始時（ステップ0の生成完了時）
  return runUntilPause(session, ctx, options);
}

// ステップ0生成直後のステートから最初の時間停止まで進める（ロード・バトル開始時ロールバック）。
export function enterBattle(session: GameSession, ctx: GameContext, options: AdvanceOptions = {}): BattleResult {
  session.pending_step = null;
  return runUntilPause(session, ctx, options);
}

// [I-ENV-WORKER] 敵軍AIの応答が得られた後、中断した地点から進行を再開する。
export function resumeBattle(session: GameSession, ctx: GameContext, options: AdvanceOptions = {}): BattleResult {
  return runUntilPause(session, ctx, options);
}

function assertPaused(state: BattleState): void {
  if (!hasMaster(state, 'MINE') || !hasMaster(state, 'FOE')) {
    throw new Error('決着済みのバトルには指示できない');
  }
}

// 確定操作1：指示確定。payLife は、命を払い切る確認を経た指示（[M-PIPE-SUICIDE]）。
export function instruct(
  session: GameSession,
  ctx: GameContext,
  unitId: string,
  instanceId: string,
  options: AdvanceOptions = {},
  payLife = false,
): BattleResult {
  const state = battleOf(session);
  assertPaused(state);
  const unit = state.units.find((candidate): candidate is Unit => candidate !== null && candidate.side === 'MINE' && candidate.unit_id === unitId);
  const action = unit?.acts.find((candidate) => candidate.instance_id === instanceId);
  if (
    unit === undefined ||
    action === undefined ||
    !(isActionExecutable(state, unit, action) || (payLife && isLifePayable(state, unit, action)))
  ) {
    throw new Error(`実行できない指示: ${unitId} ${instanceId}`);
  }
  beginConfirmOperation(session, 1, ctx);
  const outcome = executeAction(state, unit, action, ctx.stepDeps);
  if (outcome !== 'NONE') {
    return finish(session, ctx, outcome);
  }
  syncWatchKeys(state); // 即時型の召喚・コピーで生成されたインスタンスを監視対象へ加える
  if (instructableUnits(state).length > 0) {
    return 'PAUSED';
  }
  leavePause(session, ctx);
  return runUntilPause(session, ctx, options);
}

// 確定操作2：ステップ進行確定（時間停止の解除）。
export function resumeTime(session: GameSession, ctx: GameContext, options: AdvanceOptions = {}): BattleResult {
  assertPaused(battleOf(session));
  beginConfirmOperation(session, 2, ctx);
  leavePause(session, ctx);
  return runUntilPause(session, ctx, options);
}
