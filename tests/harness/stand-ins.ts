// [V-TEST-REFAI]［供犠の誘いの検証］主人公側を操作する脚本の代理。代理1（直情型）は初見の、代理2（応手型）は
// 既知の打ち方を表す。いずれも乱数を用いない（[A-CORE-DETERMINISM]#1）。

import { ROOT_COUNTER_ID } from '../../src/ai/constants.js';
import { generateMoves, isRootAction, opposingMaster } from '../../src/ai/movegen.js';
import { executableActions, type DecisionProvider } from '../../src/engine/decision.js';
import { currentDefense } from '../../src/engine/defense.js';
import {
  effectiveAtk,
  effectiveChargePpCenti,
  effectiveCostPp,
  effectiveDeployAp,
  effectiveDmgHpCenti,
  effectiveGainVp,
  effectiveRange,
  effectiveStepRecovery,
  effectiveStepStartup,
  effectiveStepThought,
} from '../../src/engine/effective.js';
import { levelHpDamage } from '../../src/engine/calc.js';
import { hasFlag } from '../../src/engine/flags.js';
import type { ActionInstance, BattleState, Unit } from '../../src/engine/types.js';

const PASS = { kind: 'PASS' } as const;

function act(action: ActionInstance) {
  return { kind: 'ACT', instanceId: action.instance_id } as const;
}

// 拍止めを除き、実効HPダメージが0でない武技。
function isAttack(unit: Unit, action: ActionInstance): boolean {
  return (
    hasFlag(action.sys_flags, 'FLAG_MARTIAL') && action.master_ref !== ROOT_COUNTER_ID && effectiveDmgHpCenti(unit, action) > 0
  );
}

// 実効HPダメージの大きい順、同値は所持アクション配列インデックス昇順。
function byDamage(unit: Unit, actions: readonly ActionInstance[]): ActionInstance[] {
  const index = (action: ActionInstance) => unit.acts.indexOf(action);
  return [...actions].sort(
    (a, b) => effectiveDmgHpCenti(unit, b) - effectiveDmgHpCenti(unit, a) || index(a) - index(b),
  );
}

// [A-SEARCH-MOVEGEN]「拍止め」の発射の時機であれば拍止め。候補手が拍止めのみとなる。
function counterToFire(state: BattleState, unit: Unit): ActionInstance | null {
  const moves = generateMoves(state, unit);
  const only = moves.length === 1 ? moves[0] : undefined;
  return only !== undefined && only.kind === 'ACT' && only.action.master_ref === ROOT_COUNTER_ID ? only.action : null;
}

// 代理4の例外の判定：所持する武技（実行可能でないものを含む。拍止め・マスター根源武技を除き、使用回数の残るもの）のうち、
// 攻撃力実効値が相手陣営のマスターの現在の防御力以上で、射程実効値の内にあるもの。待てば撃てる武技を含む。
export function ownedReachingAttacks(state: BattleState, unit: Unit): ActionInstance[] {
  const rival = opposingMaster(state, unit);
  if (rival === null) {
    return [];
  }
  const defense = currentDefense(rival);
  const distance = Math.abs(rival.pos_idx - unit.pos_idx);
  return unit.acts.filter(
    (action) =>
      isAttack(unit, action) &&
      !isRootAction(action) &&
      action.uses_left !== 0 &&
      effectiveAtk(unit, action) >= defense &&
      distance <= effectiveRange(unit, action),
  );
}

// 代理1（直情型）：拍止めの発射 → 相手の攻撃の発生中なら体勢 → 実効HPダメージ最大の武技（体勢の分の PP を残す）→ 心気 → パス。
export const impulsiveStandIn: DecisionProvider = (state, unit) => {
  const counter = counterToFire(state, unit);
  if (counter !== null) {
    return act(counter);
  }
  const executable = executableActions(state, unit);
  // 2. 体勢：相手陣営のマスターが実効HPダメージを持つ武技の発生中で、着弾の時に壁が立っている体勢（必要発生実効値 <
  // 残り発生 ≦ 必要発生実効値 + 必要硬直実効値）があれば、展開APの最大のものを撃つ（壁で防げるかは考えない）。
  const rival = opposingMaster(state, unit);
  const charging = rival === null ? null : chargingAttack(rival);
  if (rival !== null && charging !== null) {
    const remaining = effectiveStepStartup(rival, charging) - rival.elapsed_startup;
    const stance = executable
      .filter(
        (action) =>
          hasFlag(action.sys_flags, 'FLAG_STANCE') &&
          effectiveStepStartup(unit, action) < remaining &&
          remaining <= effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action),
      )
      .sort((a, b) => effectiveDeployAp(unit, b) - effectiveDeployAp(unit, a) || unit.acts.indexOf(a) - unit.acts.indexOf(b))[0];
    if (stance !== undefined) {
      return act(stance);
    }
  }
  // 2'. 体勢の張り置き：壁が無い（AP が0）とき、実行可能な体勢があれば展開APの最大のものを張る。新たに得た守りの手を、
  // 相手の攻撃を待たずに張っておく（素早い急襲・武技は着弾を見てからでは防げないため）。
  if (unit.ap === 0) {
    const stance = executable
      .filter((action) => hasFlag(action.sys_flags, 'FLAG_STANCE'))
      .sort((a, b) => effectiveDeployAp(unit, b) - effectiveDeployAp(unit, a) || unit.acts.indexOf(a) - unit.acts.indexOf(b))[0];
    if (stance !== undefined) {
      return act(stance);
    }
  }
  // 3. 攻撃：体勢を所持するときは、撃った後の PP が所持する体勢の最小のPPコスト以上残るものに限る（新たに得た守りの手を
  // 撃てるように PP を残す）。
  const stanceCosts = unit.acts
    .filter((action) => hasFlag(action.sys_flags, 'FLAG_STANCE') && usable(action))
    .map((action) => effectiveCostPp(unit, action));
  const keep = stanceCosts.length === 0 ? 0 : Math.min(...stanceCosts);
  const attack = byDamage(
    unit,
    executable.filter((action) => isAttack(unit, action) && unit.pp - effectiveCostPp(unit, action) >= keep),
  )[0];
  if (attack !== undefined) {
    return act(attack);
  }
  // 4. 心気：PP を引き上げるもの（[M-RESOLVE-MIND]：VP に加算VPを足し、PP を round(VP × PP充填効率) まで引き上げる）。
  // VP が無いときの心気（無想）のように PP の増えない心気は撃たない。
  const mind = executable.find((action) => hasFlag(action.sys_flags, 'FLAG_MIND') && raisesPp(unit, action));
  return mind === undefined ? PASS : act(mind);
};

function raisesPp(unit: Unit, action: ActionInstance): boolean {
  const vp = unit.vp + effectiveGainVp(unit, action);
  return Math.floor((vp * effectiveChargePpCenti(unit, action) + 50) / 100) > unit.pp;
}

// 相手陣営のマスターが実行中の、実効HPダメージを持つ武技（発生中に限る）。
function chargingAttack(rival: Unit): ActionInstance | null {
  if (rival.state !== 'STARTUP' || rival.last_act === null) {
    return null;
  }
  const running = rival.acts.find((action) => action.instance_id === rival.last_act!.instance_id);
  return running !== undefined && isAttack(rival, running) ? running : null;
}

function usable(action: ActionInstance): boolean {
  return action.uses_left !== 0;
}

// 応手時間：相手陣営のマスターが思考中に戻ってから、スタン付き武技を主人公へ着弾させるまでの最短のステップ数。
// 硬直中の相手は経過思考を0として求める。相手は主人公の着手を次のステップの決定点で見て応じるため1を加える。
// 該当がなければ無限大。
export function responseTime(rival: Unit, advance = 0): number {
  // advance：相手が思考中のまま経過思考がその歩数だけ進んだ時点の応手時間を求める（6.「少し待てば突ける」の判定）。
  const elapsed = (rival.state === 'THOUGHT' ? rival.elapsed_thought : 0) + advance;
  const wait = (action: ActionInstance) =>
    Math.max(0, effectiveStepThought(rival, action) - elapsed) + effectiveStepStartup(rival, action);
  const minds = rival.acts.filter((action) => hasFlag(action.sys_flags, 'FLAG_MIND') && usable(action));
  const refill = minds.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...minds.map(wait));
  let best = Number.POSITIVE_INFINITY;
  for (const action of rival.acts) {
    if (!isAttack(rival, action) || !action.base_params.stun || !usable(action)) {
      continue;
    }
    if (isRootAction(action)) {
      continue;
    }
    const short = rival.pp < effectiveCostPp(rival, action);
    best = Math.min(best, wait(action) + (short ? refill : 0));
  }
  return best + 1;
}

// 相手陣営のマスターが所持する、使用回数の残るスタン付き武技（拍止め・マスター根源武技を除く）の最小のPPコスト。
function minStunCost(rival: Unit): number | null {
  const costs = rival.acts
    .filter((action) => isAttack(rival, action) && action.base_params.stun && usable(action) && !isRootAction(action))
    .map((action) => effectiveCostPp(rival, action));
  return costs.length === 0 ? null : Math.min(...costs);
}

// 相手陣営のマスターの、現在の PP で撃てる最速のスタン付き武技のPPコストと、主人公へ与える実効HPダメージ（[M-CALC-LEVEL]）。
function fastestAnswer(state: BattleState, rival: Unit): { cost: number; damage: number } | null {
  const elapsed = rival.state === 'THOUGHT' ? rival.elapsed_thought : 0;
  let best: { time: number; cost: number; damage: number } | null = null;
  for (const action of rival.acts) {
    if (!isAttack(rival, action) || !action.base_params.stun || !usable(action) || isRootAction(action)) {
      continue;
    }
    const cost = effectiveCostPp(rival, action);
    if (rival.pp < cost) {
      continue;
    }
    const time = Math.max(0, effectiveStepThought(rival, action) - elapsed) + effectiveStepStartup(rival, action);
    if (best === null || time < best.time) {
      best = { time, cost, damage: levelHpDamage(effectiveDmgHpCenti(rival, action), state.scene_level) };
    }
  }
  return best === null ? null : { cost: best.cost, damage: best.damage };
}

// 代理2（応手型）。[V-TEST-REFAI]［供犠の誘いの検証］の1.〜8.。
// [V-TEST-REFAI] 代理2 の 2.「攻撃の留保」：3.〜6.で選んだ武技を撃った後の PP が、所持する武技（拍止め・マスター根源武技を
// 除き、使用回数の残るもの）の最小のPPコストに満たないときは、その武技を撃たず、実行可能な心気（所持アクション配列の順で
// 最初のもの）を撃つ。実行可能な心気がなければパスする（[M-TMPL-ENEMY-1-01]【温存を問う大振り】）。
export const responsiveStandIn: DecisionProvider = (state, unit) => {
  const decision = responsiveChoice(state, unit);
  if (decision.kind !== 'ACT') {
    return decision;
  }
  const chosen = unit.acts.find((action) => action.instance_id === decision.instanceId);
  if (chosen === undefined || !isAttack(unit, chosen) || isRootAction(chosen)) {
    return decision;
  }
  const costs = unit.acts
    .filter((action) => isAttack(unit, action) && !isRootAction(action) && usable(action))
    .map((action) => effectiveCostPp(unit, action));
  const reserve = costs.length === 0 ? 0 : Math.min(...costs);
  if (unit.pp - effectiveCostPp(unit, chosen) >= reserve) {
    return decision;
  }
  const mind = executableActions(state, unit).find((action) => hasFlag(action.sys_flags, 'FLAG_MIND'));
  return mind === undefined ? PASS : act(mind);
};

const responsiveChoice: DecisionProvider = (state, unit) => {
  const counter = counterToFire(state, unit);
  if (counter !== null) {
    return act(counter);
  }
  const rival = opposingMaster(state, unit);
  if (rival === null) {
    return PASS;
  }
  // 2. 拍止めの温存：温存が除く手は候補に含めない。
  const candidates = generateMoves(state, unit).flatMap((move) => (move.kind === 'ACT' ? [move.action] : []));
  const defense = currentDefense(rival);
  const distance = Math.abs(rival.pos_idx - unit.pos_idx);
  const reaching = byDamage(
    unit,
    candidates.filter(
      (action) =>
        isAttack(unit, action) && effectiveAtk(unit, action) >= defense && distance <= effectiveRange(unit, action),
    ),
  );
  // PPの留保と心気の要否は、PPコストを持たないマスター根源武技を除いて判定する。
  const costs = (actions: readonly ActionInstance[]) =>
    actions.filter((action) => !isRootAction(action)).map((action) => effectiveCostPp(unit, action));
  const reachingCosts = costs(reaching);
  const minCost = reachingCosts.length === 0 ? null : Math.min(...reachingCosts);
  const before = (limit: number, reserve: boolean) =>
    reaching.find(
      (action) =>
        effectiveStepStartup(unit, action) < limit &&
        (!reserve || rival.pp < 1 || unit.pp - effectiveCostPp(unit, action) >= (minCost ?? 0)),
    );

  const charging = chargingAttack(rival);
  // 3. 中断
  if (charging !== null) {
    const hit = before(effectiveStepStartup(rival, charging) - rival.elapsed_startup, false);
    if (hit !== undefined) {
      return act(hit);
    }
  }
  // 4. 硬直の咎め
  if (rival.state === 'RECOVERY') {
    const hit = before(rival.applied_recovery - rival.elapsed_recovery + responseTime(rival), false);
    if (hit !== undefined) {
      return act(hit);
    }
  }
  // 5. 突き
  if (rival.state === 'THOUGHT') {
    const hit = before(responseTime(rival), false);
    if (hit !== undefined) {
      return act(hit);
    }
  }
  // 少し待てば安全に突けるか：所持する届く武技（実行可能でないものを含む。マスター根源武技を除く）のうち、必要思考を
  // 満たすまで待った時点で、必要発生実効値がその時点の応手時間より短く、現在の PP で撃てるものがあるか。
  const pokeAfterWait = (): boolean => {
    const owned = unit.acts.filter(
      (action) =>
        isAttack(unit, action) &&
        !isRootAction(action) &&
        usable(action) &&
        effectiveAtk(unit, action) >= defense &&
        distance <= effectiveRange(unit, action),
    );
    return owned.some((action) => {
      const wait = Math.max(0, effectiveStepThought(unit, action) - unit.elapsed_thought);
      return (
        unit.pp >= effectiveCostPp(unit, action) &&
        effectiveStepStartup(unit, action) < responseTime(rival, wait)
      );
    });
  };
  // 6. 誘い：安全に突けず、少し待っても安全に突ける武技がなく、相手が現在の PP で撃てる応手（最小のPPコストのスタン付き武技）が2回以下のとき、PPコストの
  // 最小の届く武技（同値は必要発生実効値の短い順）を撃って応手を引き出す（相手の最速の応手を3回受けても尽きないHPがある
  // 場合に限る）。応手で相手の PP が尽きれば、心気で補うまで 5. の突きが通る。
  if (rival.state === 'THOUGHT') {
    const answer = fastestAnswer(state, rival);
    const cheapestAnswer = minStunCost(rival);
    const bait = [...reaching].sort(
      (a, b) =>
        effectiveCostPp(unit, a) - effectiveCostPp(unit, b) || effectiveStepStartup(unit, a) - effectiveStepStartup(unit, b),
    )[0];
    if (
      bait !== undefined &&
      !pokeAfterWait() &&
      answer !== null &&
      cheapestAnswer !== null &&
      // 主人公または相手の直前の行動が拍止めであれば、根源武技の待ち合いに入っているため、応手の回数の条件を問わない。
      (Math.floor(rival.pp / cheapestAnswer) <= 2 ||
        unit.last_act?.class_id === ROOT_COUNTER_ID ||
        rival.last_act?.class_id === ROOT_COUNTER_ID) &&
      unit.hp > answer.damage * 3
    ) {
      return act(bait);
    }
  }
  // 7. 心気：所持する心気のうち必要硬直実効値が最小のもの（同値は所持アクション配列インデックス昇順）。実行可能に
  // なるまで待ち、硬直の長い心気（心気（無想）等）で代えない。ただし相手の攻撃の発生中は、実行可能な心気のうち、
  // その必要発生・必要硬直の後に最速の武技が着弾を断てるもの（必要硬直の短い順）を撃つ。
  const minds = unit.acts
    .filter((action) => hasFlag(action.sys_flags, 'FLAG_MIND'))
    .sort((a, b) => effectiveStepRecovery(unit, a) - effectiveStepRecovery(unit, b) || unit.acts.indexOf(a) - unit.acts.indexOf(b));
  const preferred = minds[0];
  const remainingCharge = charging === null ? null : effectiveStepStartup(rival, charging) - rival.elapsed_startup;
  const attacksOwned = unit.acts.filter((action) => isAttack(unit, action) && !isRootAction(action));
  const fastestAfterMind =
    attacksOwned.length === 0
      ? Number.POSITIVE_INFINITY
      : Math.min(...attacksOwned.map((action) => effectiveStepThought(unit, action) + effectiveStepStartup(unit, action)));
  const mind =
    remainingCharge === null
      ? preferred !== undefined && candidates.includes(preferred)
        ? preferred
        : undefined
      : minds.find(
          (action) =>
            candidates.includes(action) &&
            effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action) + fastestAfterMind < remainingCharge,
        ) ?? (preferred !== undefined && candidates.includes(preferred) ? preferred : undefined);
  // いずれの届く武技も、相手が PP を持つ間は留保（最小のPPコスト）を残して撃てるだけの PP を蓄える。
  const pool = reachingCosts.length > 0 ? reachingCosts : costs(unit.acts.filter((action) => isAttack(unit, action)));
  const need = Math.max(...pool) + (rival.pp >= 1 ? Math.min(...pool) : 0);
  // 相手の攻撃の発生中は、心気が着弾より前に発動する場合に限る。
  const mindInTime = mind !== undefined && (remainingCharge === null || remainingCharge > effectiveStepStartup(unit, mind));
  if (mind !== undefined && unit.pp < need && mindInTime) {
    return act(mind);
  }
  return PASS;
};
