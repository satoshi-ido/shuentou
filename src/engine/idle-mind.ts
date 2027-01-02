import { roundDiv } from '../num/helpers.js';
import { effectiveChargePpCenti, effectiveGainVp } from './effective.js';
import { hasFlag } from './flags.js';
import type { ActionInstance, Unit } from './types.js';

// [A-SEARCH-MOVEGEN]「効果のない心気」：自分にかける心気のみの手で、生成の時点の資源で解決しても
// VP・PP・被バフ量・不利状態のいずれも変わらないものは、候補手（待機手を含む）から除く。
// 画面でも同じ判定を用いる（[M-UI-HUD]「何も得られない心気のカード」）。
export function isIdleMind(unit: Unit, action: ActionInstance): boolean {
  const flags = action.sys_flags;
  if (!hasFlag(flags, 'FLAG_MIND') || action.base_params.target_scope !== 'SELF') {
    return false;
  }
  for (const other of ['FLAG_SUMMON', 'FLAG_SWAP', 'FLAG_MARTIAL', 'FLAG_STANCE'] as const) {
    if (hasFlag(flags, other)) {
      return false;
    }
  }
  if (effectiveGainVp(unit, action) !== 0) {
    return false;
  }
  if (roundDiv(unit.vp * effectiveChargePpCenti(unit, action), 100) > unit.pp) {
    return false;
  }
  for (const [id, value] of Object.entries(action.base_params.give_buff)) {
    if ((value as number) > unit.buff[id as keyof typeof unit.buff]) {
      return false;
    }
  }
  if (action.base_params.purify_rate !== 0) {
    if (unit.slip !== 0 || Object.values(unit.debuff).some((value) => value !== 0)) {
      return false;
    }
    if (unit.acts.some((owned) => owned.seal_accum !== 0)) {
      return false;
    }
  }
  return true;
}
