// [M-DATA-AUDIO-CUE] 発火契機の通知。受け口が与えられていない場合は何もしない。
// 通知はステートを変更せず、遷移にも関与しない（[M-CORE-DETERMINISM] の対象外）。

import { effectsOfParams, type CueSink } from '../cue.js';
import type { ResolveOutcome } from '../resolve/order.js';
import type { ActionInstance, BattleState, Unit } from '../types.js';

// 消滅猶予状態のユニットID。遷移の検出は処理の前後の差分で行う。
export function pendingDiscardIds(state: BattleState): string[] {
  return state.units.filter((unit) => unit !== null && unit.state === 'PENDING_DISCARD').map((unit) => unit?.unit_id ?? '');
}

// UNIT_DESTROY：消滅猶予状態への遷移時。before は当該処理の前に既に遷移していたユニット。
export function emitDestroyed(onCue: CueSink | undefined, state: BattleState, before: readonly string[]): void {
  if (onCue === undefined) {
    return;
  }
  for (const unit of state.units) {
    if (unit !== null && unit.state === 'PENDING_DISCARD' && !before.includes(unit.unit_id)) {
      onCue({ kind: 'UNIT_DESTROY', unitId: unit.unit_id, posIdx: unit.pos_idx });
    }
  }
}

// AP_DECAY：着地と瞬動の解決での AP の減衰（[M-UI-HUD]「減衰の示し方」）。減衰の前の AP が 0、または減衰率が 0 のときは通知しない。
export function emitDecay(onCue: CueSink | undefined, unit: Unit, rateCenti: number, apBefore: number): void {
  if (onCue === undefined || apBefore <= 0 || rateCenti <= 0) {
    return;
  }
  onCue({ kind: 'AP_DECAY', unitId: unit.unit_id, posIdx: unit.pos_idx, rateCenti, apBefore, apAfter: unit.ap });
}

// VALUE_SET：体勢の展開の AP と心気の PP 充填による上書き（[M-UI-HUD]「上書きの示し方」）。解決の順に通知する。
export function emitValueSets(onCue: CueSink | undefined, state: BattleState, outcome: ResolveOutcome): void {
  if (onCue === undefined) {
    return;
  }
  for (const set of outcome.valueSets) {
    const unit = state.units.find((candidate) => candidate !== null && candidate.unit_id === set.unitId) ?? null;
    if (unit !== null) {
      onCue({ ...set, kind: 'VALUE_SET', posIdx: unit.pos_idx });
    }
  }
}

// ACTION_TRIGGER：当該アクションの発動時（統合解決パイプラインの Step 1 直前・[M-RESOLVE-ORDER]）。
export function emitTrigger(onCue: CueSink | undefined, unit: Unit, action: ActionInstance): void {
  onCue?.({
    kind: 'ACTION_TRIGGER',
    unitId: unit.unit_id,
    posIdx: unit.pos_idx,
    classId: action.master_ref,
    sysFlags: action.sys_flags,
    effects: effectsOfParams(action.base_params),
  });
}

// HIT / MISS：武技の命中判定の確定時（[M-RESOLVE-MARTIAL]#3）。対象ごとに1件を通知する。
export function emitMartialResult(
  onCue: CueSink | undefined,
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  outcome: ResolveOutcome,
): void {
  if (onCue === undefined) {
    return;
  }
  const unitOf = (unitId: string) => state.units.find((candidate) => candidate !== null && candidate.unit_id === unitId) ?? null;
  for (const [kind, unitIds] of [
    ['HIT', outcome.hitUnitIds],
    ['MISS', outcome.missUnitIds],
  ] as const) {
    for (const unitId of unitIds) {
      const stunnedState = outcome.stunnedStates[unitId];
      const target = unitOf(unitId);
      if (target === null) {
        continue; // 既に撤去された対象は通知しない
      }
      const base = { kind, unitId, posIdx: target.pos_idx, classId: action.master_ref, sysFlags: action.sys_flags, effects: effectsOfParams(action.base_params) };
      // [M-UI-HUD]「命中の示し方」命中の重さとスタンの有無を添える
      onCue(
        kind === 'HIT'
          ? {
              ...base,
              dmgHp: outcome.hpDamageByUnit[unitId] ?? 0,
              maxHp: target.max_hp,
              stunned: outcome.stunLandedUnitIds.includes(unitId),
              ...(stunnedState === undefined ? {} : { stunnedState }),
            }
          : { ...base, ...outcome.missValues[unitId] }, // 「防がれた理由」
      );
    }
  }
}
