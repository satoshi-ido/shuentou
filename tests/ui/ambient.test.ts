import { describe, expect, it } from 'vitest';
import { motesAt } from '../../src/ui/dom/ambient.js';

// [M-UI-SCREENS]［常の動き］「灰と火の粉」
describe('motesAt', () => {
  it('置く画面ごとの粒の数（灰 28・火の粉 10。タイトル・エンディングは火の粉だけ）', () => {
    expect(motesAt(0, 1280, 292, 'FULL', false)).toHaveLength(38);
    expect(motesAt(0, 1280, 720, 'SPARKS', false).every((mote) => mote.spark)).toBe(true);
    expect(motesAt(0, 1280, 720, 'SPARKS', false)).toHaveLength(10);
  });

  it('粒の位置は経過時間だけから定まり、同じ時点では同じ所にある', () => {
    expect(motesAt(12345, 1280, 292, 'FULL', false)).toEqual(motesAt(12345, 1280, 292, 'FULL', false));
  });

  it('時間が進めば粒は動き、場の内に収まる', () => {
    const before = motesAt(1000, 1280, 292, 'FULL', false);
    const after = motesAt(2000, 1280, 292, 'FULL', false);
    expect(after.some((mote, index) => mote.x !== before[index]?.x || mote.y !== before[index]?.y)).toBe(true);
    for (const mote of after) {
      expect(mote.x).toBeGreaterThanOrEqual(0);
      expect(mote.x).toBeLessThan(1280);
      expect(mote.y).toBeGreaterThanOrEqual(-4);
      expect(mote.y).toBeLessThanOrEqual(296);
    }
  });

  it('演出の簡略化では位置を変えず、明暗だけを変える', () => {
    const before = motesAt(1000, 1280, 292, 'FULL', true);
    const after = motesAt(2500, 1280, 292, 'FULL', true);
    expect(after.map(({ x, y }) => [x, y])).toEqual(before.map(({ x, y }) => [x, y]));
    expect(after.some((mote, index) => mote.alpha !== before[index]?.alpha)).toBe(true);
  });
});
