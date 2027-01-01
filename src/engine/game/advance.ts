// [M-PIPE-P8-ORDER] [M-PIPE-PAUSE-TRIGGER] [I-ENV-WORKER] バトルを時間停止・決着・応答待ちまで進める中核。
// セッション（セーブデータ・保存契機）に依存せず BattleState と中断状態だけを扱う。メインスレッドの進行
// （game/battle.ts）と、ワーカーの先読み（[I-ENV-WORKER]「先読み」）が同じ手順で進めるために共有する。

import { hasExecutableAction, isActionExecutable, isAwaitable, type DecisionProvider } from '../decision.js';
import type { BattleOutcome } from '../pipeline/p5-discard.js';
import { newSideLoopState, runSideDecisionLoop, type ExecutedAction, type SideLoopState } from '../pipeline/p8-decision.js';
import { runPreDecision, silentDeps, type StepDeps } from '../pipeline/step.js';
import { runStepEnd } from '../pipeline/stepend.js';
import { isSearchSuppressed, updateReuse } from '../reuse.js';
import type { BattleState, PauseReason, Unit } from '../types.js';
import { cloneBattleState } from '../clone.js';
import { detectWatchEdges, fallsToRunning, runningFate, startedStrikeHitsHero, watchMetReason, type WatchEdge } from '../watch.js';

// [I-ENV-WORKER] 決定待ちで中断した《処理8》の進行状態。応答後に同じ地点から再開する。
export interface PendingStep {
  preDone: boolean;
  loop: SideLoopState;
  // [A-LATE-5-10] 決定順の反転時、当該ステップの時間停止判定とプレイヤー指示を終えたとき true。
  mineDone?: boolean;
  // [A-LATE-5-10]「時間停止トリガー2」直前のステップで最初に実行された敵アクション。次のステップの
  // 時間停止判定で消費する。判定は時間停止に先立つため、時間停止中に非Nullで残ることはない。
  carried?: ExecutedAction | null;
  // [M-UI-PLAYBACK]「描画する時点」当該ステップの処理をプレイヤーが指示できる時点まで終えて、時間停止なしに歩進を
  // 終えたとき true。次の進行は、ステップ境界（決定順の反転時は敵軍AI決定）への移行から始める。
  atTurn?: boolean;
}

// プレイヤーが指示できる時点で歩進を終えたことを表す中断状態。アンドゥの復元先（《処理8》の指示の直前）でも用いる。
export function turnPending(): PendingStep {
  return { preDone: true, loop: newSideLoopState(), atTurn: true };
}

// [M-UI-PLAYBACK]「使えるまで進める」の待つ手。表示側が持ち、停止するまで同じものを渡し続ける。
export interface AwaitedAction {
  readonly unitId: string;
  readonly instanceId: string;
  thought: number; // 直前の停止判定の時点の経過思考。減ったら思考の喪失とする（本モジュールが書き換える）
}

export interface AdvanceOptions {
  // [M-PIPE-PAUSE-TRIGGER]#4 手動停止を要求する最初のステップ数。
  readonly stopAtStep?: number;
  // [M-UI-PLAYBACK] 1回の呼び出しで処理するステップ数の上限（1描画フレームあたりの歩進）。
  // 上限に達した時点で RUNNING を返し、次の呼び出しで続きから進める。省略時は時間停止まで進める。
  readonly maxSteps?: number;
  // [M-PIPE-PAUSE-TRIGGER]「再生中の特例」true のとき、敵の武技・召喚の実行開始のうち、自軍が応じられるか、
  // 自軍の構えが断たれるか、主人公が倒される見込みのものに限って停止する。
  readonly passIdleFoe?: boolean;
  // [M-PIPE-PAUSE-TRIGGER]［待つ手がある間］あるときは、停止の条件をこの手のものに替える。
  readonly awaited?: AwaitedAction;
  // [S-SCRIPT-TRIGGER]【バトル中の契機】表示側の契機判定。《処理8》の先頭で呼び、true のとき時間を止めて CUE を返す。
  // 再生済みの管理は表示側が行い、BattleState に含めない。
  readonly cueAt?: (state: BattleState) => boolean;
  // 同、勝利で決着するステップの手前の判定。未再生の契機が残る間だけ true を返す。true の間は、ステップを進める前に
  // 盤面の写しで決着を確かめ、勝利するなら写しの決着の盤面を cueAt に渡し、元の盤面を進めずに CUE を返す。
  readonly cuesRemain?: () => boolean;
}

// 進め方を決めるシーンの性質と、敵軍の決定主体。
export interface AdvanceEnv {
  readonly sceneId: string;
  // [A-LATE-5-10] 決定順を反転するシーン（シーンマスタの deferred_decision）。
  readonly deferred: boolean;
  // 再探索抑制（reuseProvider）を挟んだ敵軍の決定主体。
  readonly foeDecision: DecisionProvider;
  readonly stepDeps: StepDeps;
}

// 中断状態の持ち主。メインスレッドではセッション、ワーカーでは先読みの作業領域。
export interface PendingHolder {
  pending_step?: PendingStep | null;
}

export type AdvanceResult = 'PAUSED' | 'AWAIT_FOE' | 'RUNNING' | 'CUE' | Exclude<BattleOutcome, 'NONE'>;

const SCENE_5_11 = 'SCENE_5_11';

// 進行の防護。時間停止も決着も成立しないまま歩進が際限なく続く状況（決定主体が常にパスを返す等の
// 呼び出し側の不整合）を、フリーズさせずに検出する。[M-PIPE-PAUSE-TRIGGER] の規定を変えるものではなく、
// 正常な進行がこの歩数に達することはない（最長の開幕でも 147 ステップ・[V-NUM-OPENING]）。
const ADVANCE_GUARD_STEPS = 100000;

// [A-SEARCH-REUSE] 敵軍AIの決定主体に再探索抑制を挟む。定跡が有効な間は抑制せず毎決定点で問い合わせる。
// bookLength は敵マスターの定跡の手数（定跡を持たなければ 0）。
export function reuseProvider(bookLength: number, decide: DecisionProvider): DecisionProvider {
  return (state, unit) => {
    const bookActive = !state.book_aborted && state.book_index < bookLength;
    if (!bookActive && isSearchSuppressed(state, unit)) {
      return { kind: 'PASS' };
    }
    const decision = decide(state, unit);
    updateReuse(state, unit, decision.kind === 'PASS' && decision.source === 'SEARCH');
    return decision;
  };
}

// ［停止の継続と解除］手動指示可能な思考中の自軍ユニット。
export function instructableUnits(state: BattleState): Unit[] {
  return state.units.filter(
    (unit): unit is Unit => unit !== null && unit.side === 'MINE' && hasExecutableAction(state, unit),
  );
}

// ［停止の継続と解除］トリガー2（敵軍のアクション実行開始）による停止は、手動指示可能な自軍ユニットの有無に
// かかわらず成立する。それ以外のトリガーによる停止は、手動指示可能な自軍ユニットがいる場合に限り成立する。
// #4 の手動停止要求は、指示可能な自軍ユニットが現れるまで維持する。
// ［待つ手がある間］の停止も、手動指示可能な自軍ユニットの有無にかかわらず成立する。
function pauseHolds(state: BattleState, reason: PauseReason): boolean {
  return (
    reason.code === 'ENEMY_START' ||
    reason.code === 'ENEMY_IMMEDIATE' ||
    reason.code === 'AWAIT_LOST' ||
    reason.code === 'AWAIT_BARRED' ||
    instructableUnits(state).length > 0
  );
}

// [A-LATE-5-10]「時間停止トリガー2」前のステップの敵アクションを次のステップで提示する。
// 発生満了までの残ステップ数（[M-DATA-PAUSE-REASON]）は、間の《処理6》で1ステップ進んだ分を差し引く。
function carriedToCurrentStep(executed: ExecutedAction | null | undefined): ExecutedAction | null {
  if (executed === null || executed === undefined) {
    return null;
  }
  return executed.instant ? executed : { ...executed, remainingSteps: Math.max(0, executed.remainingSteps - 1) };
}

// ステップの先頭（ステップ0は《処理8》の先頭）から、時間停止・決着・応答待ちまで進める。
// [A-LATE-5-10] 決定順の反転時は、時間停止判定 → プレイヤー指示 → 敵軍AI決定 の順に進める。
// 決着したときは決着の種別を返す。決着に伴う決済は呼び出し側が行う。
export function advanceUntilPause(state: BattleState, env: AdvanceEnv, holder: PendingHolder, options: AdvanceOptions): AdvanceResult {
  let advanced = 0;
  // [M-UI-PLAYBACK]「描画する時点」上限に達したら、指示できる時点で歩進を終える。
  const reachedLimit = (): boolean => {
    advanced += 1;
    if (options.maxSteps !== undefined && advanced >= options.maxSteps) {
      holder.pending_step = turnPending();
      return true;
    }
    if (advanced >= ADVANCE_GUARD_STEPS) {
      throw new Error(`時間停止にも決着にも到達しないまま ${ADVANCE_GUARD_STEPS} ステップ進行した（ステップ ${state.step}）`);
    }
    return false;
  };
  if (holder.pending_step?.atTurn === true) {
    leavePauseState(state, env.deferred, holder);
  }
  for (;;) {
    const pending = holder.pending_step ?? { preDone: false, loop: newSideLoopState() };
    if (!pending.preDone) {
      if (options.cuesRemain?.() === true && options.cueAt !== undefined) {
        const probe = cloneBattleState(state);
        if (runPreDecision(probe, silentDeps(env.stepDeps)) === 'WIN' && options.cueAt(probe)) {
          return 'CUE';
        }
      }
      const pre = runPreDecision(state, env.stepDeps);
      if (pre !== 'NONE') {
        holder.pending_step = null;
        return pre;
      }
      pending.preDone = true;
    }
    if (options.cueAt?.(state) === true) {
      holder.pending_step = pending;
      return 'CUE';
    }
    if (env.deferred && pending.mineDone !== true) {
      const edges = detectWatchEdges(state, env.stepDeps);
      const reason = pauseReasonOf(state, env.sceneId, heeded(state, carriedToCurrentStep(pending.carried), 1, env.stepDeps, options), edges, options);
      pending.carried = null;
      if (reason !== null && pauseHolds(state, reason)) {
        holder.pending_step = null;
        state.pause_reason = reason;
        return 'PAUSED';
      }
      if (reachedLimit()) {
        return 'RUNNING';
      }
      pending.mineDone = true;
    }
    // 決定主体の呼び出し中も中断状態を参照できるよう、先に持ち主へ渡す（[I-ENV-WORKER]「先読み」の要求に添える）。
    holder.pending_step = pending;
    const foe = runSideDecisionLoop(state, 'FOE', env.foeDecision, env.stepDeps, pending.loop);
    if (foe.awaiting) {
      holder.pending_step = pending; // [I-ENV-WORKER] 応答後に同じ地点から再開する
      return 'AWAIT_FOE';
    }
    holder.pending_step = null;
    if (foe.outcome !== 'NONE') {
      return foe.outcome;
    }
    const noticed = options.passIdleFoe === true || options.awaited !== undefined ? foe.firstLoud : foe.firstExecuted;
    if (env.deferred) {
      // [A-LATE-5-10] 敵アクションの実行開始による時間停止は次のステップで成立させる。
      runStepEnd(state);
      holder.pending_step = { preDone: false, loop: newSideLoopState(), carried: noticed };
    } else {
      // [M-PIPE-P8-ORDER]#2 敵AI確定後の状態を基準に判定する。
      // #3 の充足判定は停止の成否に関わらず毎ステップ行い、watch_prev_met を更新する（[M-UI-WATCH]）。
      const edges = detectWatchEdges(state, env.stepDeps);
      const reason = pauseReasonOf(state, env.sceneId, heeded(state, noticed, 0, env.stepDeps, options), edges, options);
      if (reason !== null && pauseHolds(state, reason)) {
        state.pause_reason = reason;
        return 'PAUSED';
      }
      if (reachedLimit()) {
        return 'RUNNING';
      }
      runStepEnd(state);
    }
  }
}

// [M-PIPE-PAUSE-TRIGGER]「再生中の特例」自軍に手動指示可能なユニットがいるか、自軍の発生中の手が発動前に
// 断たれる見込みか、動き出した武技が主人公へ命中する見込みか、主人公が倒される見込みのとき、敵の動き出しを停止の事由とする。
// startedElapsed: 動き出したばかりの敵の手の経過ステップ数（決定順の反転時は、間の《処理6》の1ステップを含む）。
function heeded(state: BattleState, executed: ExecutedAction | null, startedElapsed: number, deps: StepDeps, options: AdvanceOptions): ExecutedAction | null {
  if (executed === null) {
    return null;
  }
  // ［待つ手がある間］応じられる手があるだけでは停止しない。
  if (options.awaited === undefined && (options.passIdleFoe !== true || instructableUnits(state).length > 0)) {
    return executed;
  }
  const threatened = state.units.some((unit) => {
    if (unit === null || unit.side !== 'MINE' || unit.state !== 'STARTUP') {
      return false;
    }
    const running = unit.acts.find((action) => action.instance_id === unit.last_act?.instance_id);
    return running !== undefined && runningFate(state, unit, running, deps).kind !== 'FIRES';
  });
  return threatened || startedStrikeHitsHero(state, startedElapsed, deps) || fallsToRunning(state, deps) ? executed : null;
}

// [M-PIPE-PAUSE-TRIGGER] の成否と、[M-DATA-PAUSE-REASON]「同時成立時」の規則による提示事由1件。
// 成立しない場合は null。
function pauseReasonOf(
  state: BattleState,
  sceneId: string,
  firstExecuted: ExecutedAction | null,
  allEdges: readonly WatchEdge[],
  options: AdvanceOptions,
): PauseReason | null {
  // ［待つ手がある間］ほかの手の監視では停止せず、事由にも添えない。
  const awaited = options.awaited;
  const edges = awaited === undefined ? allEdges : allEdges.filter((edge) => edge.instanceId === awaited.instanceId);
  const reason = presentedReasonOf(state, sceneId, firstExecuted, edges, options);
  if (reason === null) {
    return null;
  }
  // [M-DATA-PAUSE-REASON]「停止の焦点」同じステップで成り立った監視を、提示する事由に添える。
  const also = edges
    .map((edge) => edge.instanceId)
    .filter((id, index, ids) => id !== reason.instance_id && ids.indexOf(id) === index); // 重複を除く（[I-STATE-JSON] Set を用いない）
  return { ...reason, watch_also: also };
}

// ［待つ手がある間］待つ手の行方。なお待つ間は null を返す。経過思考の控えを更新する。
function awaitedCodeOf(state: BattleState, awaited: AwaitedAction): 'AWAIT_LOST' | 'AWAIT_BARRED' | 'AWAIT_READY' | null {
  const unit = state.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === awaited.unitId);
  const action = unit?.acts.find((candidate) => candidate.instance_id === awaited.instanceId);
  if (unit === undefined || action === undefined) {
    return 'AWAIT_BARRED';
  }
  const lost = unit.elapsed_thought < awaited.thought;
  awaited.thought = unit.elapsed_thought;
  if (lost) {
    return 'AWAIT_LOST';
  }
  if (isActionExecutable(state, unit, action)) {
    return 'AWAIT_READY';
  }
  return isAwaitable(state, unit, action) ? null : 'AWAIT_BARRED';
}

function presentedReasonOf(
  state: BattleState,
  sceneId: string,
  firstExecuted: ExecutedAction | null,
  edges: readonly WatchEdge[],
  options: AdvanceOptions,
): PauseReason | null {
  // #1 はステップ0の判定そのものが「自軍に即時実行可能なアクションの存在」である（呼び出し側で判定）。
  if (state.step === 0) {
    return { code: 'STEP0_READY', unit_id: null, instance_id: null, watch_kind: null, remaining_steps: null, watch_also: [] };
  }
  // #2 シーン5-11に限り無効化する。
  if (firstExecuted !== null && sceneId !== SCENE_5_11) {
    return firstExecuted.instant
      ? { code: 'ENEMY_IMMEDIATE', unit_id: firstExecuted.unitId, instance_id: firstExecuted.instanceId, watch_kind: null, remaining_steps: null, watch_also: [] }
      : {
          code: 'ENEMY_START',
          unit_id: firstExecuted.unitId,
          instance_id: firstExecuted.instanceId,
          watch_kind: null,
          remaining_steps: firstExecuted.remainingSteps,
          watch_also: [],
        };
  }
  const awaited = options.awaited;
  const code = awaited === undefined ? null : awaitedCodeOf(state, awaited);
  const awaitedReason = (): PauseReason | null =>
    awaited === undefined || code === null
      ? null
      : { code, unit_id: awaited.unitId, instance_id: awaited.instanceId, watch_kind: null, remaining_steps: null, watch_also: [] };
  if (code === 'AWAIT_LOST' || code === 'AWAIT_BARRED') {
    return awaitedReason();
  }
  const edge = edges[0];
  if (edge !== undefined) {
    return watchMetReason(edge);
  }
  if (code !== null) {
    return awaitedReason();
  }
  if (options.stopAtStep !== undefined && state.step >= options.stopAtStep) {
    return { code: 'MANUAL_PAUSE', unit_id: null, instance_id: null, watch_kind: null, remaining_steps: null, watch_also: [] };
  }
  return null;
}

// [M-DATA-PAUSE-REASON]［停止事由レコード］「解除」：ステップ境界への移行時に Null へ戻す。
// [A-LATE-5-10] 決定順の反転時は、ステップ境界の前に同ステップの敵軍AI決定を行う。
// 指示を伴わない時間停止の解除（確定操作2）が BattleState に及ぼす変化であり、先読みも同じ手順で停止を越える。
export function leavePauseState(state: BattleState, deferred: boolean, holder: PendingHolder): void {
  state.pause_reason = null;
  if (deferred) {
    holder.pending_step = { preDone: true, loop: newSideLoopState(), mineDone: true };
    return;
  }
  holder.pending_step = null;
  runStepEnd(state);
}
