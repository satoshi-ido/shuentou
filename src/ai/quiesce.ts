// [A-SEARCH-QUIESCE] [A-SEARCH-ALGORITHM]「静止探索 quiesce」。
// 「延長中のプレイヤー行動は待機と仮定する」ため、[M-UI-TIMELINE] と同じ
// `advance_one_step(no_new_actions=true)` を、既存の [M-PIPE-MAIN] の《処理1》〜《処理7》と
// ステップ境界の一斉加算でそのまま再利用する。新規行動を入れない《処理8》（全ユニットがパス）は
// ステートを変えないため実行しない（advanceStep に常にPASSを返す決定主体を渡した場合と同じ結果になる）。

import { hasExecutableAction } from '../engine/decision.js';
import { decayAp } from '../engine/calc.js';
import { currentDefense } from '../engine/defense.js';
import { effectiveDecayApRateCenti, effectiveStepStartup } from '../engine/effective.js';
import { runPreDecision, type StepDeps } from '../engine/pipeline/step.js';
import { runStepEnd } from '../engine/pipeline/stepend.js';
import type { BattleOutcome } from '../engine/pipeline/p5-discard.js';
import type { ActionInstance, BattleState, Side, Unit } from '../engine/types.js';
import { cloneUnit } from './clone.js';

// [A-SEARCH-QUIESCE]「トレースの記録内容」。APTrace（現在AP・実効防御力）と PosTrace（現在位置）
// を同一ステップ添字で対応づけて1構造にまとめる（[A-EVAL-TTK] は両者を組で参照するため）。
export interface QuiesceSample {
  readonly ap: number;
  readonly defense: number;
  readonly pos: number;
  // [A-EVAL-TTK]［トレース参照時点］末尾フレームで硬直中のユニットに限り、硬直満了帰結を適用する
  // 添字と適用後のAP。それ以外は null。
  readonly landing: RecoveryLanding | null;
}

export interface RecoveryLanding {
  readonly index: number;
  readonly ap: number;
}
export type QuiesceFrame = Readonly<Record<string, QuiesceSample>>;
export type QuiesceTrace = readonly QuiesceFrame[];

export interface QuiesceResult {
  readonly trace: QuiesceTrace;
  readonly outcome: BattleOutcome;
  // [A-SEARCH-QUIESCE]［決着の確認］延長中に決定点が現れた陣営。決着を確認の対象とするかの判定に用いる。
  readonly decided: { MINE: boolean; FOE: boolean };
  // [A-SEARCH-QUIESCE]［延長中の決定点］陣営ごとに、そのマスターが初めて決定点を持った添字と、その時点の
  // 両陣営のマスター。持たなかった陣営は null。[A-EVAL-TTK]［延長中の決定点からの計画］が用いる。
  readonly firstDecision: Readonly<Record<Side, FirstDecision | null>>;
  // [A-SEARCH-QUIESCE]［延長中の決定点］陣営ごとに、思考中のマスターの経過思考が0へ戻った添字（昇順）。
  // [A-EVAL-TTK]［延長中の決定点からの計画］延長中の妨害が用いる。
  readonly thoughtLost: Readonly<Record<Side, readonly number[]>>;
}

export interface FirstDecision {
  readonly index: number;
  readonly mine: Unit;
  readonly foe: Unit;
}

function snapshotFrame(state: BattleState): QuiesceFrame {
  const frame: Record<string, QuiesceSample> = {};
  for (const unit of state.units) {
    if (unit === null) {
      continue;
    }
    frame[unit.unit_id] = { ap: unit.ap, defense: currentDefense(unit), pos: unit.pos_idx, landing: null };
  }
  return frame;
}

// [A-EVAL-TTK]［トレース参照時点］末尾で硬直中のユニットは、添字 T + max(0, 適用硬直 − 経過硬直) + 1
// 以降について硬直満了帰結（[M-PIPE-P7-LANDING]#2：AP減衰と思考中への着地）を適用した値をとる。
// AP減衰率実効値は末尾時点のユニットの補正で求める。
function tailFrame(state: BattleState, tailIndex: number): QuiesceFrame {
  const frame: Record<string, QuiesceSample> = { ...snapshotFrame(state) };
  for (const unit of state.units) {
    if (unit === null || unit.state !== 'RECOVERY' || unit.last_act === null) {
      continue;
    }
    const action = findAction(unit, unit.last_act.instance_id);
    const rate = action === undefined ? 0 : effectiveDecayApRateCenti(unit, action);
    const index = tailIndex + Math.max(0, unit.applied_recovery - unit.elapsed_recovery) + 1;
    frame[unit.unit_id] = { ...frame[unit.unit_id], landing: { index, ap: decayAp(unit.ap, rate) } };
  }
  return frame;
}

function findAction(unit: Unit, instanceId: string): ActionInstance | undefined {
  return unit.acts.find((a) => a.instance_id === instanceId);
}

// 「現局面の最大残り必要発生ステップ数」。STARTUP は必要発生実効値までの残り、それ以外は0
// （硬直は発生ではないため数えない）。
function residualOccurrenceSteps(unit: Unit): number {
  if (unit.state !== 'STARTUP' || unit.last_act === null) {
    return 0;
  }
  const action = findAction(unit, unit.last_act.instance_id);
  if (action === undefined) {
    return 0;
  }
  return Math.max(effectiveStepStartup(unit, action) - unit.elapsed_startup, 0);
}

// [A-SEARCH-QUIESCE] 規則1・2：発生中アクションと消滅猶予状態のユニットがいずれも存在しない。
// 硬直中のユニットは静止局面に含む（[A-SEARCH-QUIESCE]［評価対象］が評価するのはこの局面である）。
function isQuiescentState(state: BattleState): boolean {
  return state.units.every((unit) => unit === null || (unit.state !== 'STARTUP' && unit.state !== 'PENDING_DISCARD'));
}

// [A-SEARCH-ALGORITHM] Q_MAX_STEPS = 現局面の最大残り必要発生ステップ数 + 1。
function computeQMaxSteps(state: BattleState): number {
  let maxResidual = 0;
  for (const unit of state.units) {
    if (unit === null) {
      continue;
    }
    maxResidual = Math.max(maxResidual, residualOccurrenceSteps(unit));
  }
  return maxResidual + 1;
}

// [A-SEARCH-QUIESCE]［決着の確認］延長の各時点で決定点（[A-SEARCH-NODE]：思考中かつ実行可能な
// 候補アクションを持つ生存ユニット）を持つ陣営を記録する。
// 記録は真へ変わるのみであるため、記録済みの陣営は判定しない。
export function markDecisionPoints(state: BattleState, decided: { MINE: boolean; FOE: boolean }): void {
  for (const unit of state.units) {
    if (unit === null || unit.state !== 'THOUGHT' || decided[unit.side]) {
      continue;
    }
    if (hasExecutableAction(state, unit)) {
      decided[unit.side] = true;
    }
  }
}

function masterOf(state: BattleState, side: Side): Unit | undefined {
  return state.units.find((unit): unit is Unit => unit !== null && unit.side === side && unit.unit_kind === 'MASTER');
}

// [A-SEARCH-QUIESCE]［延長中の決定点］マスターが初めて決定点を持った陣営について、添字と両マスターを記録する。
function markFirstDecision(state: BattleState, index: number, first: Record<Side, FirstDecision | null>): void {
  if (first.MINE !== null && first.FOE !== null) {
    return;
  }
  for (const side of ['MINE', 'FOE'] as const) {
    if (first[side] !== null) {
      continue;
    }
    const master = masterOf(state, side);
    if (master === undefined || !hasExecutableAction(state, master)) {
      continue;
    }
    const mine = masterOf(state, 'MINE');
    const foe = masterOf(state, 'FOE');
    if (mine === undefined || foe === undefined) {
      continue;
    }
    first[side] = { index, mine: cloneUnit(mine), foe: cloneUnit(foe) };
  }
}

const SIDES = ['MINE', 'FOE'] as const;

// 思考中のマスターの経過思考。マスターが存在しない、または思考中でなければ −1。
function thinkingElapsed(state: BattleState, side: Side): number {
  const master = masterOf(state, side);
  return master !== undefined && master.state === 'THOUGHT' ? master.elapsed_thought : -1;
}

// state を破壊的に静止局面まで進める（呼び出し側がクローンを渡す前提）。t=0（延長前の現局面）を
// 先頭フレームとして含む。
export function runQuiescence(state: BattleState, deps: StepDeps): QuiesceResult {
  const trace: QuiesceFrame[] = [snapshotFrame(state)];
  const decided = { MINE: false, FOE: false };
  const firstDecision: Record<Side, FirstDecision | null> = { MINE: null, FOE: null };
  markDecisionPoints(state, decided);
  markFirstDecision(state, 0, firstDecision);
  const thoughtLost: Record<Side, number[]> = { MINE: [], FOE: [] };
  const qMaxSteps = computeQMaxSteps(state);
  for (let i = 0; i < qMaxSteps; i += 1) {
    if (isQuiescentState(state)) {
      break;
    }
    const before = SIDES.map((side) => thinkingElapsed(state, side));
    const outcome = runPreDecision(state, deps);
    runStepEnd(state);
    trace.push(snapshotFrame(state));
    SIDES.forEach((side, k) => {
      const after = thinkingElapsed(state, side);
      if (before[k] >= 0 && after >= 0 && after < before[k]) {
        // 着弾のステップで0へ戻り、ステップ境界で加算された後の値が after である。
        thoughtLost[side].push(trace.length - 1 - after);
      }
    });
    if (outcome !== 'NONE') {
      return { trace, outcome, decided, firstDecision, thoughtLost };
    }
    markDecisionPoints(state, decided);
    markFirstDecision(state, trace.length - 1, firstDecision);
  }
  trace[trace.length - 1] = tailFrame(state, trace.length - 1);
  return { trace, outcome: 'NONE', decided, firstDecision, thoughtLost };
}

// t が末尾を超える場合は末尾値を適用する。末尾で硬直中のユニットは、硬直満了の添字以降を
// 満了帰結後の値（思考中のため実効防御力 = AP）とする（[A-EVAL-TTK]［トレース参照時点］）。
export function sampleAt(trace: QuiesceTrace, t: number, unitId: string): QuiesceSample | undefined {
  const idx = Math.min(Math.max(t, 0), trace.length - 1);
  const sample = trace[idx]?.[unitId];
  if (sample === undefined || sample.landing === null || t < sample.landing.index) {
    return sample;
  }
  return { ap: sample.landing.ap, defense: sample.landing.ap, pos: sample.pos, landing: null };
}
