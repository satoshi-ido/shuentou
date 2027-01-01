// [M-UI-HUD]［判定プレビュー］選択中または実行中のアクションについて、現在のステートに基づく帰結の見込み。
// 中断が予測される場合は、その旨と中断が成立するステップ数を優先して提示する。

import { levelHpDamage } from '../../engine/calc.js';
import { currentDefense } from '../../engine/defense.js';
import {
  effectiveAtk,
  effectiveChargePpCenti,
  effectiveDeployAp,
  effectiveDmgHpCenti,
  effectiveGainVp,
} from '../../engine/effective.js';
import { hasFlag } from '../../engine/flags.js';
import { partnerSlotOf } from '../../engine/resolve/partner.js';
import type { StepDeps } from '../../engine/pipeline/step.js';
import type { ActionInstance, BattleState, Unit } from '../../engine/types.js';
import { firingState, martialHitAt, runningFate, stunInterruptSteps, type RunningFate } from '../../engine/watch.js';
import { roundDiv } from '../../num/helpers.js';

export interface MartialTargetPreview {
  readonly unitId: string;
  readonly posIdx: number;
  readonly hit: boolean;
  readonly damage: number | null; // 成立時のHPダメージ見込み
  // 計算式の提示に用いる（[M-UI-HUD]［判定プレビュー］`実効攻撃力 ≧ 実効防御力` の成否）。
  readonly defense: number;
  readonly hpBefore: number;
  readonly hpAfter: number;
  readonly thoughtLost: number; // スタンの命中で失う経過思考（[M-PIPE-P2-APPLY]#4）。失わなければ 0
}

export type ActionPreview =
  | { readonly kind: 'INTERRUPT'; readonly steps: number } // 中断が予測される場合は最優先で提示する
  | { readonly kind: 'MARTIAL'; readonly atk: number; readonly targets: readonly MartialTargetPreview[] }
  | { readonly kind: 'MARTIAL_NO_TARGET' }
  | {
      readonly kind: 'STANCE';
      readonly apBefore: number;
      readonly deployAp: number;
      readonly efficiencyCenti: number;
      readonly defenseBefore: number;
      readonly defenseAfter: number;
    }
  | {
      readonly kind: 'MIND';
      readonly gainVp: number;
      readonly vpBefore: number;
      readonly targetPp: number;
      readonly ppBefore: number;
      readonly chargeCenti: number; // 実効PP充填効率（[M-RESOLVE-MIND]#3）
      readonly raises: boolean;
    }
  | { readonly kind: 'CANCEL' } // 「不発の見込み」発動の前に実行者が倒れる、または決着する
  | { readonly kind: 'SWAP'; readonly posIdxAfter: number }
  | { readonly kind: 'SUMMON'; readonly creatureId: string }
  | { readonly kind: 'NONE' };

// 射程・防御力・HPは発動ステップの開始時点の値で判定する（[M-UI-WATCH]『前列命中』と同じ確定仮定展開）。
// 発動前に決着する等で展開が発動に届かない場合は、現ステートで判定する。
function martialPreview(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps): ActionPreview {
  const fired = firingState(state, unit, action, deps) ?? state;
  const actor = fired.units.find((candidate) => candidate?.unit_id === unit.unit_id) ?? unit;
  const firedAction = actor.acts.find((candidate) => candidate.instance_id === action.instance_id) ?? action;
  const atk = effectiveAtk(actor, firedAction);
  const opposing = unit.side === 'MINE' ? [2, 3] : [1, 0];
  const targets: MartialTargetPreview[] = [];
  for (const idx of opposing) {
    const at = martialHitAt(fired, unit.unit_id, action.instance_id, idx);
    if (at === null || !at.inRange) {
      continue;
    }
    const target = at.target;
    const stuns = at.hit && firedAction.base_params.stun && target.state === 'THOUGHT';
    const damage = at.hit ? levelHpDamage(effectiveDmgHpCenti(actor, firedAction), fired.scene_level) : null;
    targets.push({
      unitId: target.unit_id,
      posIdx: target.pos_idx,
      hit: at.hit,
      damage,
      defense: at.defense,
      hpBefore: Math.max(target.hp, 0),
      hpAfter: Math.max(target.hp - (damage ?? 0), 0),
      thoughtLost: stuns ? target.elapsed_thought : 0,
    });
  }
  return targets.length === 0 ? { kind: 'MARTIAL_NO_TARGET' } : { kind: 'MARTIAL', atk, targets };
}

// [M-CALC-DEFENSE] 発動後は実行中アクションの防御効率で防御力が決まる。
function defenseAfterStance(unit: Unit, action: ActionInstance): number {
  return roundDiv(effectiveDeployAp(unit, action) * action.base_params.def_efficiency, 100);
}

function foeInterruptSteps(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps, known: RunningFate | null): number | null {
  if (unit.state !== 'STARTUP' || unit.last_act?.instance_id !== action.instance_id) {
    return null;
  }
  const fate = known ?? runningFate(state, unit, action, deps);
  return fate.kind === 'INTERRUPTED' ? fate.steps : null;
}

// known：発生中の手の行く末を既に求めているとき、その結果（同じ展開を繰り返さない）。
export function previewOf(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps, known: RunningFate | null = null): ActionPreview {
  // 中断の予測は監視条件『スタン』と同じ展開（[M-UI-WATCH]）で求める。
  // 監視条件は自軍の手だけを扱うため、敵軍の発生中の手は、その行く末を展開して求める。
  const interrupt = unit.side === 'MINE' ? stunInterruptSteps(state, unit, action, deps) : foeInterruptSteps(state, unit, action, deps, known);
  if (interrupt !== null) {
    return { kind: 'INTERRUPT', steps: interrupt };
  }
  const flags = action.sys_flags;
  if (hasFlag(flags, 'FLAG_MARTIAL')) {
    return martialPreview(state, unit, action, deps);
  }
  if (hasFlag(flags, 'FLAG_STANCE')) {
    return {
      kind: 'STANCE',
      apBefore: unit.ap,
      deployAp: effectiveDeployAp(unit, action),
      efficiencyCenti: action.base_params.def_efficiency,
      defenseBefore: currentDefense(unit),
      defenseAfter: defenseAfterStance(unit, action),
    };
  }
  if (hasFlag(flags, 'FLAG_MIND')) {
    const gainVp = effectiveGainVp(unit, action);
    const targetPp = roundDiv((unit.vp + gainVp) * effectiveChargePpCenti(unit, action), 100);
    return {
      kind: 'MIND',
      gainVp,
      vpBefore: unit.vp,
      targetPp,
      ppBefore: unit.pp,
      chargeCenti: effectiveChargePpCenti(unit, action),
      raises: targetPp > unit.pp,
    };
  }
  if (hasFlag(flags, 'FLAG_SWAP')) {
    return { kind: 'SWAP', posIdxAfter: partnerSlotOf(unit.pos_idx) };
  }
  if (hasFlag(flags, 'FLAG_SUMMON') && action.base_params.summon_id !== null) {
    return { kind: 'SUMMON', creatureId: action.base_params.summon_id };
  }
  return { kind: 'NONE' };
}
