// [M-UI-SORT] アクション一覧の表示順序。所持アクション配列は左詰めで管理されるが、表示順は安定ソートで決める。

import { isActionExecutable, isLifePayable } from '../../engine/decision.js';
import { effectiveCostAp, effectiveCostHp, effectiveCostPp, effectiveCostVp, effectiveStepThought } from '../../engine/effective.js';
import type { ActionInstance, BattleState, Unit } from '../../engine/types.js';

const SEAL_LIMIT_CENTI = 100;

// 1. 発動可能性ランク（0: 実行可能 / 1: コスト充足だが思考蓄積待ち / 2: コスト不足 / 3: 構造的に発動不可）。
export function activationRank(state: BattleState, unit: Unit, action: ActionInstance): 0 | 1 | 2 | 3 {
  if (action.uses_left === 0 || action.seal_accum >= SEAL_LIMIT_CENTI || unit.state !== 'THOUGHT') {
    return 3;
  }
  if (isActionExecutable(state, unit, action)) {
    return 0;
  }
  const costsMet =
    unit.hp > effectiveCostHp(unit, action) &&
    unit.vp >= effectiveCostVp(unit, action) &&
    unit.pp >= effectiveCostPp(unit, action) &&
    unit.ap >= effectiveCostAp(unit, action);
  return costsMet ? 1 : 2;
}

// 並びの段。「HPだけが足りない主人公の手」は、ランクを変えず、実行できる手（ランク0）の後、思考を待つ手（ランク1）の前に置く。
function placeOf(state: BattleState, unit: Unit, action: ActionInstance): number {
  const rank = activationRank(state, unit, action);
  if (rank === 0) {
    return 0;
  }
  return isLifePayable(state, unit, action) ? 1 : rank + 1;
}

// 1 → 2（必要思考実効値の昇順）→ 3（配列インデックス昇順）の安定ソート。
export function sortedActions(state: BattleState, unit: Unit): ActionInstance[] {
  return unit.acts
    .map((action, index) => ({ action, index }))
    .sort((a, b) => {
      const place = placeOf(state, unit, a.action) - placeOf(state, unit, b.action);
      if (place !== 0) {
        return place;
      }
      const thought = effectiveStepThought(unit, a.action) - effectiveStepThought(unit, b.action);
      return thought !== 0 ? thought : a.index - b.index;
    })
    .map((entry) => entry.action);
}

// 「止まっている間の並び」時間が進んでいない間は、同じステップにいるかぎり、止まった時点の並びを保つ。
// 止まっている間に加わったアクションは末尾に置く。
export class HeldActionOrder {
  private step: number | null = null;
  private order: Record<string, readonly string[]> = {};

  reset(): void {
    this.step = null;
    this.order = {};
  }

  actionsOf(state: BattleState, unit: Unit, stopped: boolean): ActionInstance[] {
    const sorted = sortedActions(state, unit);
    if (!stopped) {
      this.reset();
      return sorted;
    }
    if (this.step !== state.step) {
      this.reset();
      this.step = state.step;
    }
    const held = this.order[unit.unit_id] ?? [];
    const kept = held.flatMap((id) => sorted.filter((action) => action.instance_id === id));
    const actions = [...kept, ...sorted.filter((action) => !held.includes(action.instance_id))];
    // 一度並べた手は、いったん一覧から外れても（アンドゥで戻るため）元の位置を覚えておく。
    this.order[unit.unit_id] = [...held, ...actions.filter((action) => !held.includes(action.instance_id)).map((action) => action.instance_id)];
    return actions;
  }
}
