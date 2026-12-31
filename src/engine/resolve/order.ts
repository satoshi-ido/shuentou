// [M-RESOLVE-ORDER]【統合解決パイプライン】（5段階実行順序）。
// Step 2（隊列交代）は即時型アクション（処理8）でのみ実行する。
// Step 4 末尾の位置干渉は、実行モードにより適用タイミングが異なる：
//   INSTANT: このモジュール内で Step 4 の末尾として即座に適用する（[M-PIPE-INSTANT]#2）。
//   NORMAL : 適用せず InterferenceRequest を返す。同一ステップで発動した全アクションの
//            Step 1〜5 解決後に陣営ごと一括で適用する（[M-PIPE-P2-APPLY]#3-4）。呼び出し側が担う。

import { applyInterference } from './interfere.js';

import type { InterferenceRequest, MartialContext } from './martial.js';
import { type MissValues, resolveMartial } from './martial.js';
import { resolveMind } from './mind.js';
import { resolveStance } from './stance.js';
import { applyStunInterruption } from './stun.js';
import type { CreatureFactory, IdCounters } from './summon.js';
import { resolveSummon } from './summon.js';
import { resolveSwap } from './swap.js';
import type { StunnedState, ValueSet } from '../cue.js';
import type { ActionInstance, Side, Unit } from '../types.js';

export type ResolveMode = 'NORMAL' | 'INSTANT';

export interface ResolveDeps {
  readonly createCreature: CreatureFactory;
  readonly level: number;
  readonly defenseOf: (unit: Unit) => number;
  readonly idCounter: IdCounters;
  readonly appliedInterferenceSides: Side[]; // 呼び出し側（ステップ単位）で共有・可変
}

export interface ResolveOutcome {
  readonly hitUnitIds: readonly string[];
  readonly missUnitIds: readonly string[];
  readonly missValues: Readonly<Record<string, MissValues>>; // 受け止めた対象ごとの、比べた値（[M-UI-HUD]「防がれた理由」）
  readonly stunHitUnitIds: readonly string[];
  readonly stunLandedUnitIds: readonly string[]; // stun 付き技が命中した対象（即時型でも空にしない。[M-UI-HUD]「命中の示し方」）
  readonly stunnedStates: Readonly<Record<string, StunnedState>>; // スタンが効く対象の、命中した時点の状態（同「被弾のやられ」）
  readonly hpDamageByUnit: Readonly<Record<string, number>>;
  readonly interferenceRequest: InterferenceRequest | null; // NORMAL モードで未適用のまま返る場合のみ非Null
  readonly valueSets: readonly ValueSet[]; // 上書きした値（Step 3 の PP 充填、Step 5 の AP 展開の順。[M-UI-HUD]「上書きの示し方」）
}

export function resolveAction(
  units: (Unit | null)[],
  actor: Unit,
  action: ActionInstance,
  mode: ResolveMode,
  deps: ResolveDeps,
): ResolveOutcome {
  resolveSummon(units, actor, action, deps.createCreature, deps.idCounter); // Step 1

  if (mode === 'INSTANT') {
    resolveSwap(units, actor, action); // Step 2（即時型のみ）
  }

  const mindSets = resolveMind(units, actor, action); // Step 3

  const martialCtx: MartialContext = { units, level: deps.level, defenseOf: deps.defenseOf, idCounter: deps.idCounter };
  const martialOutcome = resolveMartial(martialCtx, actor, action); // Step 4（位置干渉は発火判定のみ）

  let remainingRequest = martialOutcome.interferenceRequest;
  let remainingStunHitUnitIds = martialOutcome.stunHitUnitIds;
  if (mode === 'INSTANT') {
    // 即時型アクションは全コンポーネントをアトミックに解決するため、スタン中断・位置干渉ともに
    // ここで即座に適用する（[M-PIPE-INSTANT]#2）。通常アクションはバッチ処理のため呼び出し側へ返す。
    for (const unitId of remainingStunHitUnitIds) {
      const target = units.find((u) => u !== null && u.unit_id === unitId) ?? null;
      if (target !== null) {
        applyStunInterruption(target);
      }
    }
    remainingStunHitUnitIds = [];
    if (remainingRequest !== null) {
      const applied = applyInterference(units, remainingRequest, deps.appliedInterferenceSides);
      if (applied) {
        deps.appliedInterferenceSides.push(remainingRequest.side);
      }
      remainingRequest = null;
    }
  }

  const stanceSets = resolveStance(units, actor, action); // Step 5

  return {
    hitUnitIds: martialOutcome.hitUnitIds,
    missUnitIds: martialOutcome.missUnitIds,
    missValues: martialOutcome.missValues,
    stunHitUnitIds: remainingStunHitUnitIds,
    stunLandedUnitIds: martialOutcome.stunHitUnitIds,
    stunnedStates: martialOutcome.stunnedStates,
    hpDamageByUnit: martialOutcome.hpDamageByUnit,
    interferenceRequest: remainingRequest,
    valueSets: [...mindSets, ...stanceSets],
  };
}
