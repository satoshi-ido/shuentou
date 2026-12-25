// [M-REWIND-UNDO]「巻き戻しの示し方」戻った値と、前に選んだ手。表示側だけの記録で、BattleState にもセーブデータにも含めない。

import type { RunState } from '../../engine/run/state.js';
import type { BattleView, PlateView } from './battle-view.js';

export type PlateValue = 'hp' | 'vp' | 'pp' | 'ap';
const VALUES: readonly (readonly [PlateValue, (plate: PlateView) => number])[] = [
  ['hp', (plate) => plate.hpValue],
  ['vp', (plate) => plate.vp],
  ['pp', (plate) => plate.pp],
  ['ap', (plate) => plate.ap],
];

// アンドゥの前後で変わったユニットプレートの値。どちらかにしかいないユニットは比べない。
export function changedValues(before: BattleView, after: BattleView): { readonly unitId: string; readonly value: PlateValue }[] {
  return after.plates.flatMap((plate) => {
    const old = before.plates.find((candidate) => candidate.unitId === plate.unitId);
    return old === undefined ? [] : VALUES.filter(([, read]) => read(old) !== read(plate)).map(([value]) => ({ unitId: plate.unitId, value }));
  });
}

// 確定操作の深さ（HistoryStack の件数）ごとに、そこで指示した手を控える。
export class InstructedLog {
  private readonly byDepth = new Map<number, string>();

  // 深さ depth で確定操作を行った。待って時間を進めたときは instanceId を Null とする。以前の道筋の、より深い記録は捨てる。
  note(depth: number, instanceId: string | null): void {
    for (const key of [...this.byDepth.keys()]) {
      if (key >= depth) {
        this.byDepth.delete(key);
      }
    }
    if (instanceId !== null) {
      this.byDepth.set(depth, instanceId);
    }
  }

  at(depth: number): string | null {
    return this.byDepth.get(depth) ?? null;
  }

  clear(): void {
    this.byDepth.clear();
  }
}

// [M-REWIND-UNDO]「継承の場での示し方」取り消した継承・供犠によって戻ったもの。
export interface IntermissionUndoView {
  readonly slots: readonly string[]; // 継承枠が戻った従者
  readonly returned: readonly string[]; // 供犠の取消で戻った従者
  readonly hp: boolean; // 主人公の現在HPが戻ったか
}

export function intermissionUndoOf(before: RunState, after: RunState): IntermissionUndoView {
  const earlier = (attendantId: string): string | undefined =>
    before.party.find((slot) => slot.attendant_id === attendantId)?.inherit_state;
  return {
    slots: after.party
      .filter((slot) => slot.inherit_state === 'UNUSED' && earlier(slot.attendant_id) === 'SPENT')
      .map((slot) => slot.attendant_id),
    returned: after.party.filter((slot) => earlier(slot.attendant_id) === undefined).map((slot) => slot.attendant_id),
    hp: before.hero_hp !== after.hero_hp,
  };
}
