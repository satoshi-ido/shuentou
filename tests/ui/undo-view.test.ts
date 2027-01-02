// [M-REWIND-UNDO]「巻き戻しの示し方」戻った値と、前に選んだ手。

import { describe, expect, it } from 'vitest';
import type { HistoryEntry } from '../../src/engine/run/state.js';
import type { BattleView } from '../../src/ui/view/battle-view.js';
import { changedValues, InstructedLog, undoPointsOf } from '../../src/ui/view/undo-view.js';

const view = (...plates: readonly (readonly [string, number, number, number, number])[]): BattleView =>
  ({ plates: plates.map(([unitId, hpValue, vp, pp, ap]) => ({ unitId, hpValue, vp, pp, ap })) }) as unknown as BattleView;

describe('[M-REWIND-UNDO]「巻き戻しの示し方」', () => {
  it('変わった値だけを返し、片方にしかいないユニットは比べない', () => {
    expect(changedValues(view(['hero', 29, 2, 0, 0], ['gone', 1, 0, 0, 0]), view(['hero', 58, 2, 2, 0], ['foe', 10, 0, 0, 0]))).toEqual([
      { unitId: 'hero', value: 'hp' },
      { unitId: 'hero', value: 'pp' },
    ]);
  });

  it('戻った深さで指示した手を返し、待って進めた場面では返さない', () => {
    const log = new InstructedLog();
    log.note(0, 'a');
    log.note(1, null);
    log.note(2, 'b');
    expect([0, 1, 2, 3].map((depth) => log.at(depth))).toEqual(['a', null, 'b', null]);
    log.note(0, null); // 戻った後に待って進めると、以前の道筋の記録を捨てる
    expect([0, 1, 2].map((depth) => log.at(depth))).toEqual([null, null, null]);
    log.note(0, 'c');
    log.clear();
    expect(log.at(0)).toBeNull();
  });
});

describe('[M-REWIND-UNDO]「戻る時点を選ぶ」', () => {
  it('指示した手を新しい順に並べ、指示する直前の主人公と敵マスターのHPを添える', () => {
    const entry = (step: number, hp: number): HistoryEntry =>
      ({
        battle_state: {
          step,
          units: [
            null,
            { side: 'MINE', unit_kind: 'MASTER', unit_id: 'セイン', hp, max_hp: 60, acts: [{ instance_id: 'a' }, { instance_id: 'b' }] },
            { side: 'FOE', unit_kind: 'CREATURE', unit_id: '使い魔', hp: 5, max_hp: 5, acts: [] },
            { side: 'FOE', unit_kind: 'MASTER', unit_id: 'レフ', hp: 12, max_hp: 12, acts: [] },
          ],
        },
      }) as unknown as HistoryEntry;
    const log = new InstructedLog();
    log.note(0, 'a');
    log.note(1, null);
    log.note(2, 'b');
    const rows = undoPointsOf([entry(1, 60), entry(9, 50), entry(20, 40)], [0, 2], log, {
      unit: (unit) => unit.unit_id,
      action: (action) => action.instance_id,
    });
    expect(rows.map((row) => [row.index, row.step, row.unitName, row.actionName])).toEqual([
      [2, 20, 'セイン', 'b'],
      [0, 1, 'セイン', 'a'],
    ]);
    expect(rows[0].hp).toEqual([
      { name: 'セイン', value: 40, max: 60 },
      { name: 'レフ', value: 12, max: 12 },
    ]);
  });
});
