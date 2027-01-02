// [M-PIPE-P2-APPLY] 《処理2》通常効果の適用と遷移。

import type { DefenseSnapshot } from '../defense.js';
import { effectiveStepRecovery } from '../effective.js';
import { applyInterference } from '../resolve/interfere.js';
import type { InterferenceRequest } from '../resolve/martial.js';
import { resolveAction } from '../resolve/order.js';
import type { CueSink } from '../cue.js';
import { emitMartialResult, emitTrigger, emitValueSets } from './cue-emit.js';
import type { CreatureFactory } from '../resolve/summon.js';
import { applyStunInterruption } from '../resolve/stun.js';
import type { ActionInstance, BattleState, Side, Unit } from '../types.js';

export interface P2Deps {
  readonly createCreature: CreatureFactory;
  readonly onCue?: CueSink; // [M-DATA-AUDIO-CUE] 発火契機の受け口
}

function findAction(unit: Unit, instanceId: string): ActionInstance | undefined {
  return unit.acts.find((a) => a.instance_id === instanceId);
}

export function runP2Apply(
  state: BattleState,
  firingUnitIds: readonly string[],
  defenseSnapshot: DefenseSnapshot,
  deps: P2Deps,
): void {
  const stunTargetIds: string[] = [];
  const interferenceRequests: InterferenceRequest[] = [];

  // 配置マス順（idx昇順）で発動アクションを順次適用する。
  for (const unit of state.units) {
    if (unit === null || !firingUnitIds.includes(unit.unit_id) || unit.last_act === null) {
      continue;
    }
    const action = findAction(unit, unit.last_act.instance_id);
    if (action === undefined) {
      continue;
    }

    // 1. 硬直遷移。同ステップで先に適用された武技によりHPが0に達したユニットは消滅猶予状態を保つ
    // （[M-CORE-GLOSSARY-TIME]・[M-PIPE-P5-DISCARD]）。発動したアクションは相打ちとして成立させる（#3）。
    if (unit.state !== 'PENDING_DISCARD') {
      unit.applied_recovery = effectiveStepRecovery(unit, action);
      unit.state = 'RECOVERY';
      unit.elapsed_recovery = 0;
    }

    // [M-DATA-AUDIO-CUE] ACTION_TRIGGER：統合解決パイプラインの Step 1 直前。
    emitTrigger(deps.onCue, unit, action);

    // 2-3. 通常効果の順次適用（凍結防御力を参照）。
    const outcome = resolveAction(state.units, unit, action, 'NORMAL', {
      createCreature: deps.createCreature,
      level: state.scene_level,
      defenseOf: (target) => defenseSnapshot[target.unit_id] ?? 0,
      idCounter: state,
      appliedInterferenceSides: [], // NORMAL モードでは内部即時適用しないため未使用
    });

    // [M-DATA-AUDIO-CUE] HIT / MISS：武技の命中判定の確定時。
    emitValueSets(deps.onCue, state, outcome);
    emitMartialResult(deps.onCue, state, unit, action, outcome);

    for (const id of outcome.stunHitUnitIds) {
      if (!stunTargetIds.includes(id) && !firingUnitIds.includes(id)) {
        stunTargetIds.push(id);
      }
    }
    if (outcome.interferenceRequest !== null) {
      interferenceRequests.push(outcome.interferenceRequest);
    }
  }

  // 4. 妨害（スタン）の一括解決：発動した全アクション適用完了後に一斉判定する。
  for (const unitId of stunTargetIds) {
    const target = state.units.find((u) => u !== null && u.unit_id === unitId) ?? null;
    if (target !== null) {
      applyStunInterruption(target);
    }
  }

  // 位置干渉の一括適用（陣営ごとに一括、成立は各陣営1回まで）。
  const appliedSides: Side[] = [];
  for (const request of interferenceRequests) {
    const applied = applyInterference(state.units, request, appliedSides);
    if (applied) {
      appliedSides.push(request.side);
    }
  }
}
