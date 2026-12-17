import { describe, expect, it } from 'vitest';
import { attendantXs } from '../../src/ui/dom/screens.js';

// [M-UI-INTERMISSION]「並び」「従者」セインと倒れた敵の左右（各 100px）を除いた残りの幅に等間隔に置く。
describe('attendantXs', () => {
  it('セイン x480・倒れた敵 x800 の前後を避けて並べる', () => {
    expect(attendantXs(1, 480, 800)).toEqual([640]);
    expect(attendantXs(2, 480, 800)).toEqual([220, 1060]);
    expect(attendantXs(4, 480, 800)).toEqual([110, 330, 950, 1170]);
    expect(attendantXs(5, 480, 800)).toEqual([88, 264, 640, 1016, 1192]);
  });

  it('どの従者も二人の左右 100px の内に入らない', () => {
    for (const [hero, foe] of [[480, 800], [160, 1120], [160, 480], [800, 1120]] as const) {
      for (let count = 1; count <= 5; count += 1) {
        for (const x of attendantXs(count, hero, foe)) {
          expect(Math.abs(x - hero)).toBeGreaterThanOrEqual(100);
          expect(Math.abs(x - foe)).toBeGreaterThanOrEqual(100);
        }
      }
    }
  });
});
