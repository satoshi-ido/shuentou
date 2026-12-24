// [M-UI-HUD]【立ち絵の動き】「決着の一打」勝利の決着で止めた盤面に、決着のステップの発動の動きを終わりまで再生する。

import { describe, expect, it } from 'vitest';
import type { BattleCue } from '../../src/engine/cue.js';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { FOLLOW_MIN_MS, RETURN_TAIL_MS, STANCE_FLASH_MS, SWING_FRAME_MS } from '../../src/ui/view/figure-motion.js';

const trigger = (unitId: string): BattleCue => ({
  kind: 'ACTION_TRIGGER',
  unitId,
  posIdx: 1,
  classId: 'ACT_TEST',
  sysFlags: ['FLAG_MARTIAL'],
});

function motion(clock: { t: number }): FigureMotion {
  return new FigureMotion(
    {} as HTMLElement,
    () => false,
    () => undefined,
    () => clock.t,
    () => 3,
    () => null,
    () => 'art/standing/hero.png',
  );
}

describe('決着の一打', () => {
  it('発動の動き（構えの先の表示・中割り・振り抜きの最短の表示）が終わるまでの残りの時間を返す', () => {
    const clock = { t: 1000 };
    const figures = motion(clock);
    figures.cue(trigger('U_HERO'));
    clock.t = 1100;
    expect(figures.playFrozen()).toBe(STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS - 100);
  });

  it('勝利：振り抜きの最短の表示の後に戻りのコマを RETURN_TAIL_MS で流し、基準の画へ戻るまで待つ（簡略化では戻りを流さない）', () => {
    const build = (simplify: boolean, clock: { t: number }, returns = 4): FigureMotion =>
      new FigureMotion(
        {} as HTMLElement,
        () => simplify,
        () => undefined,
        () => clock.t,
        () => 3,
        () => null,
        () => 'art/standing/hero.png',
        () => 0,
        () => returns,
      );
    const end = STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS;
    const clock = { t: 1000 };
    const figures = build(false, clock);
    figures.cue(trigger('U_HERO'));
    clock.t = 1100;
    expect(figures.playFrozen()).toBe(end + RETURN_TAIL_MS - 100);
    const plainClock = { t: 1000 };
    const plain = build(true, plainClock);
    plain.cue(trigger('U_HERO'));
    plainClock.t = 1100;
    const bareClock = { t: 1000 };
    const bare = build(true, bareClock, 0);
    bare.cue(trigger('U_HERO'));
    bareClock.t = 1100;
    expect(plain.playFrozen()).toBe(bare.playFrozen());
  });

  it('動きを終えた後、発動の無いとき、および発動の後にスタン中断されたときは待たない', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    expect(figures.playFrozen()).toBe(0);
    figures.cue(trigger('U_HERO'));
    clock.t = 10_000;
    expect(figures.playFrozen()).toBe(0);
    figures.cue(trigger('U_HERO'));
    const before = figures.playFrozen();
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: false });
    expect(before).toBeGreaterThan(0);
    expect(figures.playFrozen()).toBe(before); // スタン中断の成立しない被弾は、発動の動きを打ち切らない
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true });
    expect(figures.playFrozen()).toBe(0);
  });

  // [M-UI-HUD]【立ち絵の動き】「被弾のやられ」
  it('スタン中断の成立しない被弾では、思考中・発生中・硬直中のどれでも画を替えない', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    const states = [null, { pose: 'STANCE', phase: 'STARTUP' }, { pose: 'MARTIAL', phase: 'FOLLOW' }] as const;
    for (const state of states) {
      const shown = figures.figurePose('U_HERO', state, 0.1);
      figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: false });
      expect(shown).toEqual(state);
      expect(figures.figurePose('U_HERO', state, 0.1)).toEqual(state);
    }
    const stagger = { pose: 'STAGGER', phase: null } as const;
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true });
    expect(figures.figurePose('U_HERO', stagger, 0.1)).toEqual(stagger);
  });

  it('戻りのコマ：硬直の明けた時点で残った戻りのコマを、合わせて RETURN_TAIL_MS で等分して示してから基準の画へ戻す', () => {
    const clock = { t: 0 };
    const figures = new FigureMotion(
      {} as HTMLElement,
      () => false,
      () => undefined,
      () => clock.t,
      () => 3,
      () => null,
      () => 'art/standing/hero.png',
      () => 0,
      () => 4,
    );
    figures.cue(trigger('U_HERO'));
    const end = STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS;
    clock.t = end - 1;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' }); // 硬直0（思考中）でも最短の表示
    clock.t = end;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'MARTIAL', phase: 'RETURN', frame: 1 });
    clock.t = end + RETURN_TAIL_MS / 2;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'MARTIAL', phase: 'RETURN', frame: 3 });
    clock.t = end + RETURN_TAIL_MS;
    expect(figures.figurePose('U_HERO', null)).toBeNull();
    // 表示の間に発生中へ移れば直ちに替える
    figures.cue(trigger('U_HERO'));
    clock.t += end;
    figures.figurePose('U_HERO', null);
    const startup = { pose: 'STANCE', phase: 'STARTUP' } as const;
    expect(figures.figurePose('U_HERO', startup)).toEqual(startup);
  });

  it('アンドゥ・ロールバック・バトルを離れるとき（clear）は動きを捨てる', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.cue(trigger('U_HERO'));
    figures.clear();
    expect(figures.playFrozen()).toBe(0);
  });
});
