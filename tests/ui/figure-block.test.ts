import { describe, expect, it } from 'vitest';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { BLOCK_FLASH_MS, BLOCK_REASON_MS, KI_SHIFT_MS, kiLevelOf, WALL_BREAK_MS, WALL_RAISE_MS } from '../../src/ui/view/figure-motion.js';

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

  it('「防がれた理由」敵が受け止めたときに限り、比べた値を返す', () => {
    const clock = { now: 0 };
    const figures = motion(clock, true);
    figures.cue({ ...miss, atk: 37, defense: 52 }); // 自軍が受け止めた
    figures.cue({ ...miss, unitId: 'E1', posIdx: 2, atk: 37, defense: 52 });
    expect(figures.blockReasonOf('U1')).toBeNull();
    expect(figures.blockReasonOf('E1')).toEqual({ atk: 37, defense: 52, elapsedMs: 0 });
    clock.now = BLOCK_REASON_MS;
    expect(figures.blockReasonOf('E1')).toBeNull();
  });

  it('「砕ける破片」殻が縮んだときだけ失われた範囲を返し、簡略化では返さない', () => {
    const clock = { now: 0 };
    const figures = motion(clock);
    figures.wallFillOf('U1', 1);
    expect(figures.wallBreakOf('U1')).toBeNull();
    figures.wallFillOf('U1', 0.5);
    expect(figures.wallBreakOf('U1')).toEqual({ from: 1, to: 0.5, elapsedMs: 0 });
    clock.now = WALL_BREAK_MS;
    expect(figures.wallBreakOf('U1')).toBeNull();
    const plain = motion(clock, true);
    plain.wallFillOf('U1', 1);
    plain.wallFillOf('U1', 0.5);
    expect(plain.wallBreakOf('U1')).toBeNull();
  });

  it('「縮む動き」減ったときだけ前の高さから縮め、0では縮み切ってから消す。張り直しでは動かさない', () => {
    const clock = { now: 1000 };
    const figures = motion(clock);
    expect(figures.wallFillOf('U1', 0)).toBeNull();
    expect(figures.wallFillOf('U1', 1)).toEqual({ from: 1, to: 1, elapsedMs: KI_SHIFT_MS }); // 増えたときは張る動きに任せる
    clock.now = 2000;
    expect(figures.wallFillOf('U1', 0.5)).toEqual({ from: 1, to: 0.5, elapsedMs: 0 });
    clock.now = 3000;
    expect(figures.wallFillOf('U1', 0)).toEqual({ from: 0.5, to: 0, elapsedMs: 0 });
    clock.now = 3000 + KI_SHIFT_MS;
    expect(figures.wallFillOf('U1', 0)).toBeNull();
    figures.wallFillOf('U2', 1);
    figures.cue({ kind: 'VALUE_SET', unitId: 'U2', posIdx: 1, key: 'AP', before: 20, after: 5, base: null, rateCenti: null });
    expect(figures.wallFillOf('U2', 0.4)).toEqual({ from: 0.4, to: 0.4, elapsedMs: KI_SHIFT_MS }); // 張る動きを優先する
    const simple = motion(clock, true);
    simple.wallFillOf('U1', 1);
    expect(simple.wallFillOf('U1', 0)).toBeNull();
  });

  it('「身を満たす気」替わってから KI_SHIFT_MS の間、前の高さからの動きを返し、尽きれば動きの後に消す', () => {
    const clock = { now: 1000 };
    const figures = motion(clock);
    expect(figures.kiOf('U1', 1)).toEqual({ from: 1, to: 1, elapsedMs: KI_SHIFT_MS }); // 初めて示すときは動かさない
    expect(figures.kiOf('U2', 0)).toBeNull();
    clock.now = 2000;
    expect(figures.kiOf('U1', 0.5)).toEqual({ from: 1, to: kiLevelOf(0.5), elapsedMs: 0 });
    clock.now = 2000 + KI_SHIFT_MS / 2; // 途中で尽きたときは、その時点の高さから続ける
    const midway = figures.kiOf('U1', 0);
    expect(midway).toMatchObject({ to: 0, elapsedMs: 0 });
    expect(midway!.from).toBeCloseTo(1 + (kiLevelOf(0.5) - 1) * 0.875); // 減速のため、半ばの時刻で 7/8 まで進んでいる
    clock.now += KI_SHIFT_MS;
    expect(figures.kiOf('U1', 0)).toBeNull();
    figures.clear();
    expect(figures.kiOf('U1', 1)).toEqual({ from: 1, to: 1, elapsedMs: KI_SHIFT_MS }); // 前のバトルと比べない
    const simple = motion(clock, true);
    simple.kiOf('U1', 1);
    expect(simple.kiOf('U1', 0)).toBeNull();
    expect([kiLevelOf(0), kiLevelOf(1)]).toEqual([0, 1]);
    expect(kiLevelOf(0.01)).toBeGreaterThan(0.1); // わずかでも残れば見える高さにする
  });
});
