import { describe, expect, it } from 'vitest';
import { attendantXs } from '../../src/ui/dom/screens.js';

// [M-UI-INTERMISSION]「並び」「従者」場の左端から倒れた敵の手前までの、セインの左右（各 100px）を除いた残りの幅に等間隔に置く。
describe('attendantXs', () => {
  it('セイン x480 の周りに集め、倒れた敵（x 800 以上）の側には置かない', () => {
    expect(attendantXs(1, 480)).toEqual([250]);
    expect(attendantXs(2, 480)).toEqual([125, 375]);
    expect(attendantXs(3, 480)).toEqual([83, 250, 617]);
    expect(attendantXs(4, 480)).toEqual([63, 188, 313, 638]);
    expect(attendantXs(5, 480)).toEqual([50, 150, 250, 350, 650]);
  });

  it('どの従者もセインの左右 100px の内と、倒れた敵の手前 100px より先に入らず、左から順に並ぶ', () => {
    for (const hero of [160, 480]) {
      for (let count = 1; count <= 5; count += 1) {
        const xs = attendantXs(count, hero);
        expect([...xs].sort((left, right) => left - right)).toEqual(xs);
        for (const x of xs) {
          expect(Math.abs(x - hero)).toBeGreaterThanOrEqual(100);
          expect(x).toBeLessThanOrEqual(700);
        }
      }
    }
  });
});
