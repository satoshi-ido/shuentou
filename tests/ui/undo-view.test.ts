// [M-REWIND-UNDO]「巻き戻しの示し方」戻った値と、前に選んだ手。

import { describe, expect, it } from 'vitest';
import type { BattleView } from '../../src/ui/view/battle-view.js';
import { changedValues, InstructedLog } from '../../src/ui/view/undo-view.js';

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
