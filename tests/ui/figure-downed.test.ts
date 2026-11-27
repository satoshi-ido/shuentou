// [M-UI-HUD]【立ち絵の動き】「倒れの画」消滅猶予状態へ移ったマスターの倒れの画を、撤去の後もそのマスに保つ。

import { describe, expect, it } from 'vitest';
import { type DownedFigure, FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { FALL_MS, fallFrameOf } from '../../src/ui/view/figure-motion.js';

const HERO_DOWN: DownedFigure = { url: 'art/standing/hero-down.png', side: 'MINE' };

function motion(downs: Readonly<Record<string, DownedFigure>>): FigureMotion {
  return new FigureMotion(
    {} as HTMLElement,
    () => false,
    () => undefined,
    () => 0,
    () => 0,
    (unitId) => downs[unitId] ?? null,
  );
}

describe('倒れの画', () => {
  it('倒れの画を持つユニットは、消滅猶予状態へ移ったマスに倒れの画を保つ', () => {
    const figures = motion({ U_HERO: HERO_DOWN });
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_HERO', posIdx: 1 });
    expect(figures.downedAt(1)).toEqual(HERO_DOWN);
    expect(figures.downedAt(0)).toBeNull();
    expect(figures.hasDowned('MINE')).toBe(true);
    expect(figures.hasDowned('FOE')).toBe(false);
  });

  it('倒れの画を持たないユニット（仮身など）は保たない', () => {
    const figures = motion({});
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_CREATURE', posIdx: 0 });
    expect(figures.downedAt(0)).toBeNull();
    expect(figures.hasDowned('MINE')).toBe(false);
  });

  it('同時撃破では両方を倒れの画とし、アンドゥ・ロールバック（clear）で捨てる', () => {
    const foeDown: DownedFigure = { url: 'art/standing/lef-down.png', side: 'FOE' };
    const figures = motion({ U_HERO: HERO_DOWN, U_FOE: foeDown });
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_HERO', posIdx: 1 });
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_FOE', posIdx: 2 });
    expect(figures.downedAt(1)).toEqual(HERO_DOWN);
    expect(figures.downedAt(2)).toEqual(foeDown);
    figures.clear();
    expect(figures.downedAt(1)).toBeNull();
    expect(figures.downedAt(2)).toBeNull();
  });
});

describe('崩れ落ち', () => {
  const FALLING: DownedFigure = { url: 'art/standing/hero-down.png', side: 'MINE', falls: ['f1.png', 'f2.png', 'f3.png'] };

  function clocked(simplify: boolean): { figures: FigureMotion; at: (ms: number) => void } {
    let now = 1000;
    const figures = new FigureMotion(
      {} as HTMLElement,
      () => simplify,
      () => undefined,
      () => now,
      () => 0,
      (unitId) => (unitId === 'U_HERO' ? FALLING : null),
    );
    return { figures, at: (ms) => (now = 1000 + ms) };
  }

  it('コマを合わせて FALL_MS で等分して順に示し、流し終えた後は倒れの画を示す', () => {
    expect(fallFrameOf(0, 3)).toBe(0);
    expect(fallFrameOf(FALL_MS / 3, 3)).toBe(1);
    expect(fallFrameOf(FALL_MS - 1, 3)).toBe(2);
    expect(fallFrameOf(FALL_MS, 3)).toBeNull();
    expect(fallFrameOf(0, 0)).toBeNull();
  });

  it('消滅猶予状態へ移った時点から崩れ落ちのコマを流し、その後に倒れの画へ替える', () => {
    const { figures, at } = clocked(false);
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_HERO', posIdx: 1 });
    expect(figures.downedUrlAt(1)).toBe('f1.png');
    at(FALL_MS / 2);
    expect(figures.downedUrlAt(1)).toBe('f2.png');
    at(FALL_MS);
    expect(figures.downedUrlAt(1)).toBe('art/standing/hero-down.png');
    figures.clear();
  });

  it('静止中は崩れ落ちの途中で止め、静止が明けた後に続きを流す', () => {
    const { figures, at } = clocked(false);
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_HERO', posIdx: 1 });
    at(FALL_MS / 2);
    figures.setMotionStopped(true);
    at(FALL_MS * 10); // 静止の間は進まない
    expect(figures.downedUrlAt(1)).toBe('f2.png');
    figures.setMotionStopped(false);
    at(FALL_MS * 10 + FALL_MS / 2); // 明けた後に残りの半分を流し終える
    expect(figures.downedUrlAt(1)).toBe('art/standing/hero-down.png');
    figures.clear();
  });

  it('演出の簡略化では崩れ落ちを流さず、倒れの画へ直ちに替える', () => {
    const { figures } = clocked(true);
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_HERO', posIdx: 1 });
    expect(figures.downedUrlAt(1)).toBe('art/standing/hero-down.png');
  });
});
