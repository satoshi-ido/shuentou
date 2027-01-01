// [M-UI-HUD]【立ち絵の動き】「立ち位置の入れ替え」バトルの進行中にマスが替わったユニットだけを、元のマスから滑らせる。

import { describe, expect, it } from 'vitest';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { CELL_PX, SLIDE_MS, UNRAVEL_MS } from '../../src/ui/view/figure-motion.js';
import type { PlateView } from '../../src/ui/view/battle-view.js';

// 立ち絵の器の代わり。器に掛けた滑り（translate）の最初のキーフレームと、付けた組の名を記録する。
function fakePose(): { pose: HTMLElement; slides: string[]; classes: Set<string> } {
  const slides: string[] = [];
  const classes = new Set<string>();
  const style = { setProperty: () => undefined, removeProperty: () => undefined, translate: '' };
  const animate = (frames: Keyframe[]) => {
    const translate = frames[0]?.translate;
    if (typeof translate === 'string') {
      slides.push(translate);
    }
    return { currentTime: 0, pause: () => undefined };
  };
  const shot = { style, dataset: {}, animate: () => ({ currentTime: 0, pause: () => undefined }), children: [], querySelector: () => null };
  const pose = {
    dataset: {},
    style,
    animate,
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
    querySelector: (selector: string) => (selector === '.shot' ? shot : null),
  };
  return { pose: pose as unknown as HTMLElement, slides, classes };
}

function plate(unitId: string, posIdx: number): PlateView {
  const running = { instanceId: null, name: '', phase: 'STARTUP', system: null, muso: false, special: false, effects: [], stateLabel: '発生中', steps: '', elapsed: 0, required: 10, atk: 0, defense: 0 };
  return { unitId, side: 'FOE', posIdx, isCreature: false, material: null, running } as unknown as PlateView;
}

describe('立ち位置の入れ替え', () => {
  it('マスが替わったユニットは、元のマスの位置から滑らせ、前へ出る者を手前に描く', () => {
    let now = 0;
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => now);
    figures.attach(fakePose().pose, plate('U_MASTER', 2));
    figures.attach(fakePose().pose, plate('U_CREATURE', 3));
    const back = fakePose();
    const front = fakePose();
    figures.attach(back.pose, plate('U_MASTER', 3));
    figures.attach(front.pose, plate('U_CREATURE', 2));
    expect(back.slides).toEqual([`-${CELL_PX}px 0`]);
    expect(front.slides).toEqual([`${CELL_PX}px 0`]);
    expect(front.classes.has('pose-slide-front')).toBe(true);
    expect(back.classes.has('pose-slide-back')).toBe(true);
    now = SLIDE_MS; // 滑り終えた後の描き直しは滑らせない
    const later = fakePose();
    figures.attach(later.pose, plate('U_CREATURE', 2));
    expect(later.slides).toEqual([]);
  });

  it('バトル開始時の配置とアンドゥ・ロールバック（clear）の後の組み直し、演出の簡略化では滑らせない', () => {
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => 0);
    const first = fakePose();
    figures.attach(first.pose, plate('U_MASTER', 2));
    expect(first.slides).toEqual([]);
    figures.clear();
    const rebuilt = fakePose();
    figures.attach(rebuilt.pose, plate('U_MASTER', 3));
    expect(rebuilt.slides).toEqual([]);
    const simple = new FigureMotion({} as HTMLElement, () => true, () => undefined, () => 0);
    simple.attach(fakePose().pose, plate('U_MASTER', 2));
    const moved = fakePose();
    simple.attach(moved.pose, plate('U_MASTER', 3));
    expect(moved.slides).toEqual([]);
  });
});

// [V-TEST-NONFUNC] D-01c「更新の省略」組み直しを省くのは、動きの途中にない立ち絵に限る。
describe('じっとしている立ち絵の鍵（stillKey）', () => {
  const still = (unitId: string, posIdx: number, change: Partial<PlateView> = {}): PlateView => ({ ...plate(unitId, posIdx), running: null, figure: 'a.png', ...change });

  it('同じ姿のまま歩が進めば同じ鍵を返し、画が替われば違う鍵を返す', () => {
    let now = 0;
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => now);
    expect(figures.stillKey(still('U_MASTER', 2), null)).toBeNull(); // まだ描いていない
    figures.attach(fakePose().pose, plate('U_MASTER', 2));
    const key = figures.stillKey(still('U_MASTER', 2), null);
    now = 500;
    expect(key).not.toBeNull();
    expect(figures.stillKey(still('U_MASTER', 2), null)).toBe(key);
    expect(figures.stillKey(still('U_MASTER', 2, { figure: 'b.png' }), null)).not.toBe(key);
  });

  it('滑りの間は省かず、契機の後は必ず組み直す', () => {
    let now = 0;
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => now);
    figures.attach(fakePose().pose, plate('U_MASTER', 2));
    expect(figures.stillKey(still('U_MASTER', 3), null)).toBeNull(); // マスが替わった
    figures.attach(fakePose().pose, plate('U_MASTER', 3));
    expect(figures.stillKey(still('U_MASTER', 3), null)).toBeNull(); // 滑りの途中
    now = SLIDE_MS;
    figures.attach(fakePose().pose, plate('U_MASTER', 3));
    const settled = figures.stillKey(still('U_MASTER', 3), null);
    expect(settled).not.toBeNull();
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_OTHER', posIdx: 1 });
    expect(figures.stillKey(still('U_MASTER', 3), null)).not.toBe(settled);
  });
});

describe('倒れた者の後への前進', () => {
  const destroy = { kind: 'UNIT_DESTROY', unitId: 'U_CREATURE', posIdx: 2 } as const;
  const setup = () => {
    let now = 0;
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => now);
    figures.attach(fakePose().pose, plate('U_CREATURE', 2));
    figures.attach(fakePose().pose, plate('U_MASTER', 3));
    figures.cue(destroy);
    const at = (ms: number) => {
      now = ms;
      const timings: KeyframeAnimationOptions[] = [];
      const { pose, slides } = fakePose();
      const animate = pose.animate.bind(pose);
      pose.animate = (frames, options) => {
        timings.push(options as KeyframeAnimationOptions);
        return animate(frames, options);
      };
      figures.attach(pose, plate('U_MASTER', 2));
      return { slides, delay: timings[0]?.delay };
    };
    return { figures, at };
  };

  it('仮身がほどけ終わる時点に着くよう、元のマスで待ってから滑らせる', () => {
    const { at } = setup();
    expect(at(0)).toEqual({ slides: [`${CELL_PX}px 0`], delay: UNRAVEL_MS - SLIDE_MS });
    expect(at(100).delay).toBe(UNRAVEL_MS - SLIDE_MS - 100);
    expect(at(UNRAVEL_MS - 10)).toEqual({ slides: [`${CELL_PX}px 0`], delay: undefined });
    expect(at(UNRAVEL_MS).slides).toEqual([]);
  });

  it('「止めとの関係」待つ間に止めが入ったときは、止まった長さだけ歩き出しを遅らせる', () => {
    const { figures, at } = setup();
    const motion = figures as unknown as { hitStopping: boolean; applyMotionStop: () => void };
    at(100);
    motion.hitStopping = true;
    motion.applyMotionStop();
    at(300);
    motion.hitStopping = false;
    motion.applyMotionStop();
    expect(at(300).delay).toBe(UNRAVEL_MS - SLIDE_MS - 100);
  });

  it('待つ間に武技を受けたときは、その時点から滑らせる', () => {
    const { figures, at } = setup();
    at(0);
    at(100);
    figures.cue({ kind: 'MISS', unitId: 'U_MASTER', posIdx: 2, classId: 'ACT_X', sysFlags: 0 } as never);
    expect(at(100).delay).toBeUndefined();
    expect(at(100 + SLIDE_MS).slides).toEqual([]);
  });
});
