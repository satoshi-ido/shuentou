// [M-UI-HUD]【立ち絵の動き】「立ち位置の入れ替え」バトルの進行中にマスが替わったユニットだけを、元のマスから滑らせる。

import { describe, expect, it } from 'vitest';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { CELL_PX, SLIDE_MS } from '../../src/ui/view/figure-motion.js';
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
