// [M-UI-HUD]【立ち絵の動き】「仮身の結びとほどけ」召喚の発動で盤面へ新たに加わった仮身だけを、足元から結んで現す。

import { describe, expect, it } from 'vitest';
import type { CreatureMaterial } from '../../src/data/types.js';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { REPLACE_MS, UNRAVEL_MS } from '../../src/ui/view/figure-motion.js';
import type { PlateView } from '../../src/ui/view/battle-view.js';

// 立ち絵の器の代わり。掛けた動きの最初のキーフレームを記録する。
function fakePose(): { pose: HTMLElement; clips: string[] } {
  const clips: string[] = [];
  const style = { setProperty: () => undefined, removeProperty: () => undefined, translate: '' };
  const animate = (frames: Keyframe[]) => {
    const clip = frames[0]?.clipPath;
    if (typeof clip === 'string') {
      clips.push(clip);
    }
    return { currentTime: 0, pause: () => undefined };
  };
  const shot = { style, dataset: {}, animate, children: [{ animate }], querySelector: () => null };
  const pose = { dataset: {}, style, querySelector: (selector: string) => (selector === '.shot' ? shot : null) };
  return { pose: pose as unknown as HTMLElement, clips };
}

function plate(unitId: string, material: CreatureMaterial | null, isCreature = true): PlateView {
  // 発生中（進捗0）とし、思考中の呼吸（DOM を要する）を掛けない
  const running = { instanceId: null, name: '', phase: 'STARTUP', system: null, muso: false, special: false, effects: [], stateLabel: '発生中', steps: '', elapsed: 0, required: 10, atk: 0, defense: 0 };
  return { unitId, side: 'FOE', posIdx: 3, isCreature, material, running } as unknown as PlateView;
}

function motion(simplify = false): FigureMotion {
  return new FigureMotion({} as HTMLElement, () => simplify, () => undefined, () => 0);
}

const SUMMON = { kind: 'ACTION_TRIGGER', unitId: 'U_FOE', posIdx: 2, classId: 'ACT_SUMMON_T', sysFlags: ['FLAG_SUMMON'] } as const;

describe('仮身の結びとほどけ', () => {
  it('打撃の時点を過ぎた写しは、予約を待たず、描き直しの中でほどき始める', () => {
    let now = 0;
    const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => now);
    const released: number[] = [];
    (figures as unknown as { releases: Record<string, { at: number; run: () => void }> }).releases.U_C1 = { at: 100, run: () => released.push(now) };
    now = 99;
    figures.attach(fakePose().pose, plate('U_M', null, false));
    expect(released).toEqual([]);
    now = 100;
    figures.attach(fakePose().pose, plate('U_M', null, false));
    expect(released).toEqual([100]);
  });

  it('「打たれて倒れたとき」HPダメージを受けて倒れた仮身だけ、やられの画に替えてほどく', () => {
    const vanished = (cues: readonly unknown[], stagger = 'stagger.png', redraw = false): unknown => {
      const figures = new FigureMotion({} as HTMLElement, () => false, () => undefined, () => 0, undefined, undefined, (_, pose) =>
        pose?.pose === 'STAGGER' ? stagger : 'standing.png',
      );
      const spy: { url?: unknown } = {};
      (figures as unknown as { fadeOut: (unitId: string, url: string | null) => void }).fadeOut = (_, url) => {
        spy.url = url;
      };
      figures.attach(fakePose().pose, plate('U_C1', 'CORPSE'));
      cues.forEach((cue) => figures.cue(cue as never));
      if (redraw) {
        figures.attach(fakePose().pose, plate('U_C1', 'CORPSE')); // 打たれた後も立っていた
      }
      figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_C1', posIdx: 3 });
      return spy.url;
    };
    const hit = (dmgHp: number) => ({ kind: 'HIT', unitId: 'U_C1', posIdx: 3, classId: 'ACT_T', sysFlags: ['FLAG_MARTIAL'], dmgHp });
    expect(vanished([hit(5)])).toBe('stagger.png');
    expect(vanished([hit(0)])).toBeNull();
    expect(vanished([])).toBeNull();
    expect(vanished([hit(5)], 'stagger.png', true)).toBeNull();
    expect(vanished([hit(5)], 'standing.png')).toBeNull(); // やられの画を持たない
  });

  it('「召喚による置き換え」前の仮身がほどけるまで現さず、その仮身が動けば直ちに現す', () => {
    const delays: unknown[] = [];
    const attachNew = (figures: FigureMotion) => {
      const { pose, clips } = fakePose();
      const child = (pose.querySelector('.shot') as unknown as { children: { animate: (frames: Keyframe[], options?: KeyframeAnimationOptions) => unknown }[] }).children[0]!;
      const animate = child.animate;
      child.animate = (frames, options) => {
        delays.push(options?.delay);
        return animate(frames, options);
      };
      figures.attach(pose, plate('U_C2', 'CORPSE'));
      return clips;
    };
    const figures = motion();
    figures.attach(fakePose().pose, plate('U_C1', 'CORPSE'));
    figures.cue(SUMMON);
    expect(attachNew(figures)).toEqual(['inset(100% 0 0 0)']);
    expect(delays).toEqual([REPLACE_MS]);
    figures.cue({ kind: 'ACTION_TRIGGER', unitId: 'U_C2', posIdx: 3, classId: 'ACT_T', sysFlags: ['FLAG_SWAP'] } as never);
    expect(attachNew(figures)).toEqual(['inset(100% 0 0 0)']); // 隊列交代では待つ
    figures.cue({ kind: 'ACTION_TRIGGER', unitId: 'U_C2', posIdx: 3, classId: 'ACT_T', sysFlags: [] } as never);
    expect(attachNew(figures)).toEqual([]);
  });

  it('召喚の発動の後に盤面へ加わった仮身は、足元から結んで現す', () => {
    const figures = motion();
    figures.cue(SUMMON);
    const { pose, clips } = fakePose();
    figures.attach(pose, plate('U_C1', 'MIASMA'));
    expect(clips).toEqual(['inset(100% 0 0 0)']);
  });

  it('バトル開始時の配置と、既に描いた仮身は結ばない', () => {
    const figures = motion();
    const first = fakePose();
    figures.attach(first.pose, plate('U_C1', 'MIASMA'));
    expect(first.clips).toEqual([]);
    figures.cue(SUMMON);
    const again = fakePose();
    figures.attach(again.pose, plate('U_C1', 'MIASMA')); // 既に描いた仮身
    expect(again.clips).toEqual([]);
  });

  it('アンドゥ・ロールバック（clear）の後の組み直しは結ばない', () => {
    const figures = motion();
    figures.cue(SUMMON);
    figures.clear();
    const { pose, clips } = fakePose();
    figures.attach(pose, plate('U_C1', 'CORPSE'));
    expect(clips).toEqual([]);
  });

  it('粒の姿を定めていない材（核の熱・器）と、演出の簡略化では直ちに現す', () => {
    for (const material of ['CORE', 'VESSEL'] as const) {
      const figures = motion();
      figures.cue(SUMMON);
      const { pose, clips } = fakePose();
      figures.attach(pose, plate('U_C1', material));
      expect(clips).toEqual([]);
    }
    const simple = motion(true);
    simple.cue(SUMMON);
    const { pose, clips } = fakePose();
    simple.attach(pose, plate('U_C1', 'KI'));
    expect(clips).toEqual([]);
  });

  it('召喚1回で結ぶのは、加わった仮身1体まで', () => {
    const figures = motion();
    figures.cue(SUMMON);
    const one = fakePose();
    figures.attach(one.pose, plate('U_C1', 'KI'));
    const two = fakePose();
    figures.attach(two.pose, plate('U_C2', 'KI'));
    expect(one.clips).toHaveLength(1);
    expect(two.clips).toEqual([]);
  });

  it('「決着のとき」盤面にいる両陣の仮身をすべて消し、消し終わるまでの長さを返す。既に消えた仮身とマスターは数えない', () => {
    const figures = motion();
    expect(figures.disband()).toBe(0);
    figures.attach(fakePose().pose, plate('U_FOE', null, false)); // マスターは材を持たない
    expect(figures.disband()).toBe(0);
    figures.attach(fakePose().pose, plate('U_C1', 'MIASMA'));
    figures.attach(fakePose().pose, plate('U_C2', 'CORE'));
    const faded: string[] = [];
    (figures as unknown as { fadeOut: (unitId: string) => void }).fadeOut = (unitId) => faded.push(unitId);
    expect(figures.disband()).toBeGreaterThanOrEqual(UNRAVEL_MS);
    expect(faded).toEqual(['U_C1', 'U_C2']);
    const beaten = motion();
    beaten.attach(fakePose().pose, plate('U_C1', 'MIASMA'));
    beaten.cue({ kind: 'UNIT_DESTROY', unitId: 'U_C1', posIdx: 3 });
    expect(beaten.disband()).toBe(0);
  });
});
