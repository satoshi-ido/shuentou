import { describe, expect, it } from 'vitest';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { BLOCK_FLASH_MS, WALL_RAISE_MS } from '../../src/ui/view/figure-motion.js';

// [M-UI-HUD]「防壁の殻」「受け止めの光」武技の回避を受けたユニットの殻を、0.3秒ほど光らせる。
describe('防壁の殻の受け止めの光', () => {
  function motion(clock: { now: number }, simplify = false): FigureMotion {
    return new FigureMotion({} as HTMLElement, () => simplify, () => undefined, () => clock.now);
  }
  const miss = { kind: 'MISS', unitId: 'U1', posIdx: 1, classId: 'HIT', sysFlags: [] } as const;

  it('回避の合図から BLOCK_FLASH_MS の間だけ、経過を返して光らせる', () => {
    const clock = { now: 1000 };
    const figures = motion(clock);
    expect(figures.blockFlashOf('U1')).toBeNull();
    figures.cue(miss);
    clock.now = 1120;
    expect(figures.blockFlashOf('U1')).toEqual({ elapsedMs: 120, simplify: false });
    expect(figures.blockFlashOf('U2')).toBeNull(); // 防いだユニットに限る
    clock.now = 1000 + BLOCK_FLASH_MS;
    expect(figures.blockFlashOf('U1')).toBeNull();
  });

  it('命中では光らせず、演出の簡略化を伝え、アンドゥ等の clear で消す', () => {
    const clock = { now: 0 };
    const figures = motion(clock, true);
    figures.cue({ ...miss, kind: 'HIT' });
    expect(figures.blockFlashOf('U1')).toBeNull();
    figures.cue(miss);
    expect(figures.blockFlashOf('U1')).toEqual({ elapsedMs: 0, simplify: true });
    figures.clear();
    expect(figures.blockFlashOf('U1')).toBeNull();
  });

  // 「張る動き」体勢の展開の通知（VALUE_SET の AP）を受けたユニットだけ、殻を伸ばす。
  it('体勢でAPを得たユニットごとに WALL_RAISE_MS の間だけ張る動きを返し、PPの充填では返さない', () => {
    const clock = { now: 1000 };
    const figures = motion(clock);
    const deploy = { kind: 'VALUE_SET', posIdx: 1, key: 'AP', before: 0, after: 20, base: null, rateCenti: null } as const;
    figures.cue({ ...deploy, unitId: 'U1' });
    figures.cue({ ...deploy, unitId: 'U2' }); // 自陣全体の体勢は、守られた全員に通知される
    figures.cue({ ...deploy, unitId: 'U3', key: 'PP' });
    figures.cue({ ...deploy, unitId: 'U4', before: 5, after: 0 });
    clock.now = 1100;
    expect(figures.wallRaiseOf('U1')).toEqual({ elapsedMs: 100, simplify: false });
    expect(figures.wallRaiseOf('U2')).toEqual({ elapsedMs: 100, simplify: false });
    expect(figures.wallRaiseOf('U3')).toBeNull();
    expect(figures.wallRaiseOf('U4')).toBeNull();
    clock.now = 1000 + WALL_RAISE_MS;
    expect(figures.wallRaiseOf('U1')).toBeNull();
    figures.clear();
    expect(figures.wallRaiseOf('U2')).toBeNull();
  });
});
