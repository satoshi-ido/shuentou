// [V-TEST-REFAI]［削る打撃の検証］既知の代理の割り込み。参照プレイヤーAIの打ち方に「防ぐ」「使い切る」を加える。
// 当てはまらなければ null を返し、参照プレイヤーAIの手に任せる。乱数を用いない（[A-CORE-DETERMINISM]#1）。

import { ROOT_COUNTER_ID } from '../../src/ai/constants.js';
import { isRootAction, opposingMaster } from '../../src/ai/movegen.js';
import { decayAp } from '../../src/engine/calc.js';
import { executableActions, type Decision, type DecisionProvider } from '../../src/engine/decision.js';
import { currentDefense } from '../../src/engine/defense.js';
import {
  effectiveAtk,
  effectiveChargePpCenti,
  effectiveCostAp,
  effectiveCostPp,
  effectiveCostVp,
  effectiveDecayApRateCenti,
  effectiveDeployAp,
  effectiveDmgHpCenti,
  effectiveDmgPpCenti,
  effectiveGainVp,
  effectiveRange,
  effectiveStepRecovery,
  effectiveStepStartup,
  effectiveStepThought,
} from '../../src/engine/effective.js';
import { hasFlag } from '../../src/engine/flags.js';
import type { ActionInstance, BattleState, Unit } from '../../src/engine/types.js';

function act(action: ActionInstance): Decision {
  return { kind: 'ACT', instanceId: action.instance_id };
}

function running(unit: Unit): ActionInstance | null {
  if ((unit.state !== 'STARTUP' && unit.state !== 'RECOVERY') || unit.last_act === null) {
    return null;
  }
  return unit.acts.find((action) => action.instance_id === unit.last_act!.instance_id) ?? null;
}

function isStrike(unit: Unit, action: ActionInstance): boolean {
  return (
    hasFlag(action.sys_flags, 'FLAG_MARTIAL') && action.master_ref !== ROOT_COUNTER_ID && effectiveDmgHpCenti(unit, action) > 0
  );
}

// 展開AP実効値に着地時の減衰を適用した値（[M-RESOLVE-STANCE]#5）。
function landedAp(unit: Unit, stance: ActionInstance): number {
  return decayAp(effectiveDeployAp(unit, stance), effectiveDecayApRateCenti(unit, stance));
}

interface RushTiming {
  readonly rush: ActionInstance;
  readonly impact: number; // 着弾までの歩数（思考中の相手では急襲の必要発生）
  readonly thinking: boolean; // 相手が思考中で、現在の AP で撃てる
}

function rushesOf(rival: Unit): ActionInstance[] {
  return rival.acts.filter(
    (action) => isStrike(rival, action) && !isRootAction(action) && action.uses_left !== 0 && effectiveCostAp(rival, action) >= 1,
  );
}

// 「急襲の時機」：相手が体勢の発生中・硬直中で硬直明けの AP が急襲のAPコスト以上、または相手が思考中で現在の AP が
// 急襲のAPコスト以上。相手の急襲ごとに返す。
function rushTimings(rival: Unit): RushTiming[] {
  if (rival.state === 'THOUGHT') {
    return rushesOf(rival)
      .filter((rush) => rival.ap >= effectiveCostAp(rival, rush))
      .map((rush) => ({ rush, impact: effectiveStepStartup(rival, rush), thinking: true }));
  }
  const stance = running(rival);
  if (stance === null || !hasFlag(stance.sys_flags, 'FLAG_STANCE')) {
    return [];
  }
  const startupLeft = rival.state === 'STARTUP' ? effectiveStepStartup(rival, stance) - rival.elapsed_startup : 0;
  const recoveryLeft =
    rival.state === 'STARTUP'
      ? effectiveStepRecovery(rival, stance)
      : effectiveStepRecovery(rival, stance) - rival.elapsed_recovery;
  const ap = rival.state === 'STARTUP' ? landedAp(rival, stance) : decayAp(rival.ap, effectiveDecayApRateCenti(rival, stance));
  return rushesOf(rival)
    .filter((rush) => ap >= effectiveCostAp(rival, rush))
    .map((rush) => ({ rush, impact: startupLeft + recoveryLeft + effectiveStepStartup(rival, rush), thinking: false }));
}

const byIndex = (unit: Unit) => (a: ActionInstance, b: ActionInstance) => unit.acts.indexOf(a) - unit.acts.indexOf(b);

// 1.・3. の体勢：召喚を伴う体勢と、体勢B（必要硬直550）を負う特殊枠（死骸の盾など）を除く
// （［削る打撃の検証］既知の代理「召喚を伴う体勢を除く理由」「体勢B を負う体勢を除く理由」）。
const STANCE_B_RECOVERY = 550;
function isPlainStance(action: ActionInstance): boolean {
  return hasFlag(action.sys_flags, 'FLAG_STANCE') && action.base_params.summon_id === null && action.base_params.step_recovery < STANCE_B_RECOVERY;
}

// 1. 防ぐ：防げる体勢のうち、撃てる重撃を持つ仮身がいる間は展開APの最大（同値は PPコストの小さい順）、いない間は PPコストの最小（同値は展開APの大きい順）。さらに同値は所持アクション配列の順。
function guard(
  state: BattleState,
  unit: Unit,
  rival: Unit,
  timing: RushTiming,
  excluded: (stance: ActionInstance) => boolean = () => false,
): ActionInstance | null {
  const atk = effectiveAtk(rival, timing.rush);
  const distance = Math.abs(rival.pos_idx - unit.pos_idx);
  if (distance > effectiveRange(rival, timing.rush) || currentDefense(unit) >= atk) {
    return null;
  }
  const blocking = executableActions(state, unit).filter(
    (action) =>
      isPlainStance(action) &&
      !excluded(action) &&
      landedAp(unit, action) >= atk &&
      (timing.thinking || effectiveStepStartup(unit, action) < timing.impact),
  );
  // 撃てる重撃を持つ仮身がいる間は展開APの最大を、いない間は PPコストの最小を選ぶ。
  const byAp = (a: ActionInstance, b: ActionInstance) => effectiveDeployAp(unit, b) - effectiveDeployAp(unit, a);
  const byCost = (a: ActionInstance, b: ActionInstance) => effectiveCostPp(unit, a) - effectiveCostPp(unit, b);
  const [first, second] = creatureCanHeavy(state, unit) ? [byAp, byCost] : [byCost, byAp];
  return blocking.sort((a, b) => first(a, b) || second(a, b) || byIndex(unit)(a, b))[0] ?? null;
}

// 相手陣営の仮身が、重撃の発生中であるか、使用回数が残り現在のPPで撃てる重撃を所持するか（後者は 5. の留保と同じ定め）。
function creatureCanHeavy(state: BattleState, unit: Unit): boolean {
  return rivalCreatures(state, unit).some((creature) => {
    const charging = running(creature);
    if (creature.state === 'STARTUP' && charging !== null && isHeavy(creature, charging)) {
      return true;
    }
    return creature.acts.some(
      (action) => isHeavy(creature, action) && action.uses_left !== 0 && creature.pp >= effectiveCostPp(creature, action),
    );
  });
}

// 1b. 削る打撃を防ぐ：相手陣営のマスターが思考中で、体勢で外せる削る打撃（実効HPダメージを持たず資源を削る武技）を
// 撃てる間、着弾の前に立ち、着弾まで残る体勢を張る（[V-TEST-REFAI]［削る打撃の検証］既知の代理 1b.）。
function guardDrain(state: BattleState, unit: Unit, rival: Unit, excluded: (stance: ActionInstance) => boolean): ActionInstance | null {
  if (rival.state !== 'THOUGHT') {
    return null;
  }
  for (const drain of rival.acts) {
    const p = drain.base_params;
    const drains = (p.dmg_vp > 0 && unit.vp > 0) || (p.dmg_pp > 0 && unit.pp > 0) || (p.dmg_ap > 0 && unit.ap > 0);
    if (
      !hasFlag(drain.sys_flags, 'FLAG_MARTIAL') ||
      isRootAction(drain) ||
      effectiveDmgHpCenti(rival, drain) > 0 ||
      !drains ||
      drain.uses_left === 0 ||
      rival.pp < effectiveCostPp(rival, drain) ||
      rival.vp < effectiveCostVp(rival, drain)
    ) {
      continue;
    }
    const atk = effectiveAtk(rival, drain);
    if (Math.abs(rival.pos_idx - unit.pos_idx) > effectiveRange(rival, drain) || currentDefense(unit) >= atk) {
      continue;
    }
    const impact = Math.max(0, effectiveStepThought(rival, drain) - rival.elapsed_thought) + effectiveStepStartup(rival, drain);
    const blocking = executableActions(state, unit).filter(
      (action) =>
        isPlainStance(action) &&
        !excluded(action) &&
        landedAp(unit, action) >= atk &&
        effectiveStepStartup(unit, action) < impact &&
        effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action) >= impact,
    );
    const byAp = (a: ActionInstance, b: ActionInstance) => effectiveDeployAp(unit, b) - effectiveDeployAp(unit, a);
    const byCost = (a: ActionInstance, b: ActionInstance) => effectiveCostPp(unit, a) - effectiveCostPp(unit, b);
    const [first, second] = creatureCanHeavy(state, unit) ? [byAp, byCost] : [byCost, byAp];
    const stance = blocking.sort((a, b) => first(a, b) || second(a, b) || byIndex(unit)(a, b))[0];
    if (stance !== undefined) {
      return stance;
    }
  }
  return null;
}

// 2. 使い切る：届く武技のうち必要発生が着弾までの歩数より小さいもの。
function spend(state: BattleState, unit: Unit, rival: Unit, impact: number): ActionInstance | null {
  const defense = currentDefense(rival);
  const distance = Math.abs(rival.pos_idx - unit.pos_idx);
  return (
    executableActions(state, unit)
      .filter(
        (action) =>
          isStrike(unit, action) &&
          effectiveAtk(unit, action) >= defense &&
          distance <= effectiveRange(unit, action) &&
          effectiveStepStartup(unit, action) < impact,
      )
      .sort((a, b) => effectiveDmgHpCenti(unit, b) - effectiveDmgHpCenti(unit, a) || byIndex(unit)(a, b))[0] ?? null
  );
}

export type DecisionInterrupt = (state: BattleState, unit: Unit, reference: DecisionProvider) => Decision;

export interface AwareCounts {
  guard: number;
  spend: number;
  reserve: number;
  hold: number; // 2-03 の攻撃の留保で武技を控えた回数
  cut: number; // 2-03 で仮身の重撃の溜めを断った回数
  keep: number; // 2-03 の断つための留保で体勢を控えた回数
}

// [V-TEST-REFAI]［削る打撃の検証］「2-03 の攻撃の留保」（［供犠の誘いの検証］代理2 の 2.）。武技を撃った後の PP が
// 所持する武技（拍止め・マスター根源武技を除き、使用回数の残るもの）の最小のPPコストに満たなければ、心気（所持順の最初の
// 実行可能なもの）に代え、無ければパスする。
export function holdAttackPp(state: BattleState, unit: Unit, decision: Decision, counts: AwareCounts): Decision {
  if (decision.kind !== 'ACT' || unit.unit_kind !== 'MASTER') {
    return decision;
  }
  const chosen = unit.acts.find((action) => action.instance_id === decision.instanceId);
  if (chosen === undefined || !isStrike(unit, chosen) || isRootAction(chosen)) {
    return decision;
  }
  const costs = unit.acts
    .filter((action) => isStrike(unit, action) && !isRootAction(action) && action.uses_left !== 0)
    .map((action) => effectiveCostPp(unit, action));
  const reserve = costs.length === 0 ? 0 : Math.min(...costs);
  if (unit.pp - effectiveCostPp(unit, chosen) >= reserve) {
    return decision;
  }
  counts.hold += 1;
  const mind = executableActions(state, unit).find((action) => hasFlag(action.sys_flags, 'FLAG_MIND'));
  return mind === undefined ? { kind: 'PASS' } : act(mind);
}

// 初見の代理（2-03）：参照プレイヤーAIの手に攻撃の留保のみを適用する。
export function holdingInterrupt(counts: AwareCounts): DecisionInterrupt {
  return (state, unit, reference) => holdAttackPp(state, unit, reference(state, unit), counts);
}

// PP を引き上げる心気（[M-RESOLVE-MIND]）。
function raisesPp(unit: Unit, action: ActionInstance): boolean {
  const vp = unit.vp + effectiveGainVp(unit, action);
  return Math.floor((vp * effectiveChargePpCenti(unit, action) + 50) / 100) > unit.pp;
}

// 3. 体勢の留保：防げる体勢の最小のPPコスト。相手が急襲を持たないか、防げる体勢が無ければ null。
function stanceReserve(unit: Unit, rival: Unit): number | null {
  const rushAtks = rival.acts
    .filter((action) => isStrike(rival, action) && !isRootAction(action) && action.uses_left !== 0 && effectiveCostAp(rival, action) >= 1)
    .map((action) => effectiveAtk(rival, action));
  if (rushAtks.length === 0) {
    return null;
  }
  const atk = Math.max(...rushAtks);
  const costs = unit.acts
    .filter((action) => isPlainStance(action) && action.uses_left !== 0 && landedAp(unit, action) >= atk)
    .map((action) => effectiveCostPp(unit, action));
  return costs.length === 0 ? null : Math.min(...costs);
}

// 重撃：思考を要さず、構えのあいだ防御を保たない武技（[A-SEARCH-MOVEGEN] のタグ HEAVY と同じ判定）。
function isHeavy(unit: Unit, action: ActionInstance): boolean {
  return isStrike(unit, action) && !isRootAction(action) && action.base_params.def_efficiency === 0;
}

function rivalCreatures(state: BattleState, unit: Unit): Unit[] {
  return state.units.filter((u): u is Unit => u !== null && u.side !== unit.side && u.unit_kind === 'CREATURE' && u.hp > 0);
}

// 4. 断つ（2-03）。1.〜3. に先立つ：相手側の仮身が重撃を溜めている間、届く武技のうち必要発生が残りの溜めより小さいものを撃つ。
function cutSwing(state: BattleState, unit: Unit): ActionInstance | null {
  for (const creature of rivalCreatures(state, unit)) {
    const charging = running(creature);
    if (creature.state !== 'STARTUP' || charging === null || !isHeavy(creature, charging)) {
      continue;
    }
    const strike = spend(state, unit, creature, effectiveStepStartup(creature, charging) - creature.elapsed_startup);
    if (strike !== null) {
      return strike;
    }
  }
  return null;
}

// 5. 断つための留保（2-03）：相手側の仮身が現在のPPで撃てる重撃を持つ間、所持する武技の最小のPPコスト。無ければ null。
function cutReserve(state: BattleState, unit: Unit): number | null {
  const threatened = rivalCreatures(state, unit).some((creature) =>
    creature.acts.some(
      (action) => isHeavy(creature, action) && action.uses_left !== 0 && creature.pp >= effectiveCostPp(creature, action),
    ),
  );
  if (!threatened) {
    return null;
  }
  const costs = unit.acts
    .filter((action) => isStrike(unit, action) && !isRootAction(action) && action.uses_left !== 0)
    .map((action) => effectiveCostPp(unit, action));
  return costs.length === 0 ? null : Math.min(...costs);
}

// 体勢を張った後のPPが断つための留保を下回るか。
function breaksCutReserve(state: BattleState, unit: Unit, stance: ActionInstance): boolean {
  const reserve = cutReserve(state, unit);
  return reserve !== null && unit.pp - effectiveCostPp(unit, stance) < reserve;
}

export function stripAwareInterrupt(counts: AwareCounts, hold = false): DecisionInterrupt {
  const interrupt = (state: BattleState, unit: Unit): Decision | null => {
    if (unit.unit_kind !== 'MASTER') {
      return null;
    }
    const rival = opposingMaster(state, unit);
    if (rival === null) {
      return null;
    }
    if (hold) {
      const cut = cutSwing(state, unit);
      if (cut !== null) {
        counts.cut += 1;
        return act(cut);
      }
    }
    const timings = rushTimings(rival);
    for (const timing of timings) {
      const stance = guard(state, unit, rival, timing, (candidate) => hold && breaksCutReserve(state, unit, candidate));
      if (stance !== null) {
        counts.guard += 1;
        return act(stance);
      }
    }
    const drainStance = guardDrain(state, unit, rival, (candidate) => hold && breaksCutReserve(state, unit, candidate));
    if (drainStance !== null) {
      counts.guard += 1;
      return act(drainStance);
    }
    if (unit.pp < 1) {
      return null;
    }
    const impacts: number[] = [];
    const charging = running(rival);
    if (rival.state === 'STARTUP' && charging !== null && isStrike(rival, charging) && effectiveDmgPpCenti(rival, charging) > 0) {
      impacts.push(effectiveStepStartup(rival, charging) - rival.elapsed_startup);
    }
    for (const timing of timings) {
      if (!timing.thinking && effectiveDmgPpCenti(rival, timing.rush) > 0) {
        impacts.push(timing.impact);
      }
    }
    for (const impact of impacts) {
      const strike = spend(state, unit, rival, impact);
      if (strike !== null) {
        counts.spend += 1;
        return act(strike);
      }
    }
    return null;
  };
  return (state, unit, reference) => {
    const early = interrupt(state, unit);
    if (early !== null) {
      return early;
    }
    const decision = hold ? holdAttackPp(state, unit, reference(state, unit), counts) : reference(state, unit);
    const rival = unit.unit_kind === 'MASTER' ? opposingMaster(state, unit) : null;
    if (decision.kind !== 'ACT' || rival === null) {
      return decision;
    }
    const chosen = unit.acts.find((action) => action.instance_id === decision.instanceId);
    if (hold && chosen !== undefined && hasFlag(chosen.sys_flags, 'FLAG_STANCE') && breaksCutReserve(state, unit, chosen)) {
      counts.keep += 1;
      const mind = executableActions(state, unit).find((action) => hasFlag(action.sys_flags, 'FLAG_MIND') && raisesPp(unit, action));
      return mind === undefined ? { kind: 'PASS' } : act(mind);
    }
    const reserve = stanceReserve(unit, rival);
    if (chosen === undefined || reserve === null || !hasFlag(chosen.sys_flags, 'FLAG_MARTIAL') || isRootAction(chosen)) {
      return decision;
    }
    if (chosen.master_ref === ROOT_COUNTER_ID || unit.pp - effectiveCostPp(unit, chosen) >= reserve) {
      return decision;
    }
    // PP を引き上げる手がなければ、留保しても防げる体勢には届かないため、選んだ武技をそのまま撃つ。
    const mind = executableActions(state, unit).find((action) => hasFlag(action.sys_flags, 'FLAG_MIND') && raisesPp(unit, action));
    if (mind === undefined) {
      return decision;
    }
    counts.reserve += 1;
    return act(mind);
  };
}
