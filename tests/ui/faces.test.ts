import { describe, expect, it } from 'vitest';
import { faceOrigin, faceShifts } from '../../src/ui/dom/faces.js';

// [M-UI-TIMELINE]「顔の印」・[I-PLAN-POSES]【盤面の大きさ】「頭の位置」
describe('faceOrigin', () => {
  it('表の頭の中心と頭頂から、16 ドット四方の左上を求める', () => {
    expect(faceOrigin('art/standing/hero.png', 64)).toEqual([25, 4]);
    expect(faceOrigin('https://app.local/art/standing/dorn.png', 64)).toEqual([25, 15]);
  });

  it('表に無い画は、画の左右の中央・上端から切り抜く', () => {
    expect(faceOrigin('art/standing/unknown.png', 64)).toEqual([24, 0]);
  });
});

describe('faceShifts', () => {
  it('離れた顔はずらさない', () => {
    expect(faceShifts([10, 40, 80], 16)).toEqual([0, 0, 0]);
  });

  it('半分より深く重なる顔は、後の顔を半分だけ重なる所までずらす', () => {
    expect(faceShifts([10, 10], 16)).toEqual([0, 1]);
    expect(faceShifts([10, 14], 16)).toEqual([0, 1]);
    expect(faceShifts([10, 19], 16)).toEqual([0, 0]);
    expect(faceShifts([10, 10, 10], 16)).toEqual([0, 1, 2]);
  });
});
