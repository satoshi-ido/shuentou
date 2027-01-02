// [M-UI-HUD]「召喚の前触れ」敵のマスターが仮身を召喚できる、または次の心気のあとにできるようになることを示す。
// 払えるかの判定（[M-PIPE-P8-DECISION]）と心気の後の値（[M-RESOLVE-MIND]）は、戦闘と同じ計算を複製に対して行う。

import { cloneUnit } from '../../engine/clone.js';
import { isActionExecutable } from '../../engine/decision.js';
import { effectiveCostAp, effectiveCostHp, effectiveCostPp, effectiveCostVp } from '../../engine/effective.js';
import { hasFlag } from '../../engine/flags.js';
import { resolveMind } from '../../engine/resolve/mind.js';
import { partnerSlotOf } from '../../engine/resolve/partner.js';
import type { ActionInstance, BattleState, Unit } from '../../engine/types.js';

export interface SummonOmen {
  readonly posIdx: number; // 仮身が現れるマス
  readonly stage: 'NEAR' | 'READY'; // 次の心気のあとに召喚できる／もう召喚できる
  readonly busy: boolean; // 敵のマスターが発生中・硬直中であること
  readonly creatureIds: readonly string[];
  readonly hpBefore: number | null; // いる仮身の現在HP。いなければ Null
  readonly hpAfter: number | null; // 現れる仮身の最大HP。候補が2つ以上なら Null
}

// 思考が満ちて手が空いたときの姿。召喚と心気の必要思考は、この仮定で満たす。
function freed(unit: Unit): Unit {
  return { ...unit, state: 'THOUGHT', elapsed_thought: Number.MAX_SAFE_INTEGER };
}

function afterMind(unit: Unit, action: ActionInstance, paid: boolean): Unit {
  const next = cloneUnit(unit);
  if (!paid) {
    next.hp -= effectiveCostHp(unit, action);
    next.vp -= effectiveCostVp(unit, action);
    next.pp -= effectiveCostPp(unit, action);
    next.ap -= effectiveCostAp(unit, action);
  }
  resolveMind([null, null, null, null], next, action);
  return next;
}

export function summonOmensOf(state: BattleState, maxHpOf: (creatureId: string) => number): SummonOmen[] {
  return state.units.flatMap((unit) => {
    if (unit === null || unit.side !== 'FOE' || unit.unit_kind !== 'MASTER' || unit.state === 'PENDING_DISCARD') {
      return [];
    }
    const posIdx = partnerSlotOf(unit.pos_idx);
    const mate = state.units[posIdx] ?? null;
    const present = mate === null || mate.state === 'PENDING_DISCARD' ? null : mate;
    const summons = unit.acts.filter((action) => {
      const id = action.base_params.summon_id;
      return hasFlag(action.sys_flags, 'FLAG_SUMMON') && id !== null && maxHpOf(id) > (present?.hp ?? 0);
    });
    const payable = (from: Unit): ActionInstance[] => summons.filter((action) => isActionExecutable(state, from, action));
    const free = freed(unit);
    const ready = payable(free);
    const minds = (): Unit[] => {
      const running = unit.state === 'STARTUP' ? unit.acts.find((action) => action.instance_id === unit.last_act?.instance_id) : undefined;
      return unit.acts
        .filter((action) => hasFlag(action.sys_flags, 'FLAG_MIND') && (action === running || isActionExecutable(state, free, action)))
        .map((action) => afterMind(free, action, action === running));
    };
    const found = ready.length > 0 ? ready : minds().flatMap(payable);
    const creatureIds = [...new Set(found.flatMap((action) => action.base_params.summon_id ?? []))].sort((a, b) => maxHpOf(b) - maxHpOf(a));
    const [only] = creatureIds;
    if (only === undefined) {
      return [];
    }
    return [{
      posIdx,
      stage: ready.length > 0 ? 'READY' as const : 'NEAR' as const,
      busy: unit.state !== 'THOUGHT',
      creatureIds,
      hpBefore: present?.hp ?? null,
      hpAfter: creatureIds.length === 1 ? maxHpOf(only) : null,
    }];
  });
}
