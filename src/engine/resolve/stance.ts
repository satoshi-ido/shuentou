// [M-RESOLVE-STANCE] 体勢コンポーネント解決アルゴリズム（[M-RESOLVE-ORDER] Step 5）。
// #4（防御力スナップショットへの遡及なし）は凍結スナップショットを再計算しないことで自然に満たされる。
// #5（硬直満了時の減衰）は [M-PIPE-P7-LANDING] / [M-PIPE-INSTANT] 側で扱う。

import { effectiveDeployAp } from '../effective.js';
import { hasFlag } from '../flags.js';
import type { ValueSet } from '../cue.js';
import type { ActionInstance, Unit } from '../types.js';
import { partnerOf } from './partner.js';

// 上書きした AP を返す（[M-UI-HUD]「上書きの示し方」の通知に用いる。ステートには関与しない）。
export function resolveStance(units: (Unit | null)[], actor: Unit, action: ActionInstance): ValueSet[] {
  if (!hasFlag(action.sys_flags, 'FLAG_STANCE')) {
    return [];
  }
  const deployAp = effectiveDeployAp(actor, action);
  const sets: ValueSet[] = [deploy(actor, deployAp)];

  if (action.base_params.target_scope !== 'PARTY') {
    return sets;
  }
  const partner = partnerOf(units, actor);
  if (partner === null || partner.state === 'PENDING_DISCARD') {
    return sets;
  }
  sets.push(deploy(partner, deployAp));
  return sets;
}

function deploy(unit: Unit, deployAp: number): ValueSet {
  const before = unit.ap;
  unit.ap = deployAp;
  unit.deployed_ap = deployAp;
  return { unitId: unit.unit_id, key: 'AP', before, after: deployAp, base: null, rateCenti: null };
}
