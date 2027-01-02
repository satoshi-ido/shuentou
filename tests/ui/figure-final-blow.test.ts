// [M-UI-HUD]【立ち絵の動き】「決着の一打」勝利の決着で止めた盤面に、決着のステップの発動の動きを終わりまで再生する。

import { describe, expect, it } from 'vitest';
import type { BattleCue } from '../../src/engine/cue.js';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { FOLLOW_MIN_MS, LAPSE_MS, RETURN_TAIL_MS, STANCE_FLASH_MS, SWING_FRAME_MS, UNRAVEL_MS } from '../../src/ui/view/figure-motion.js';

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

  it('「決着のとき」とどめを刺した仮身は、振り抜きの最短の表示を終えてからほどく', () => {
    const clock = { t: 1000 };
    const figures = motion(clock);
    (figures as unknown as { bodies: Record<string, unknown> }).bodies = {
      U_C1: { material: 'MIASMA', side: 'FOE' },
      U_C2: { material: 'MIASMA', side: 'FOE' },
    };
    const faded: string[] = [];
    (figures as unknown as { fadeOut: (unitId: string) => void }).fadeOut = (unitId) => faded.push(unitId);
    figures.cue(trigger('U_C1'));
    clock.t = 1100;
    expect(figures.disband()).toBe(STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS - 100 + UNRAVEL_MS);
    expect(faded).toEqual(['U_C2']); // 動きの途中でない仮身は直ちにほどく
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
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true });
    expect(before).toBeGreaterThan(0);
    expect(figures.playFrozen()).toBe(before); // スタンを持つ武技でも、効かなければ（硬直中など）発動の動きを打ち切らない
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true, stunnedState: 'STARTUP' });
    expect(figures.playFrozen()).toBe(0);
  });

  // [M-UI-HUD]【立ち絵の動き】「被弾のやられ」
  it('思考を失ったときは、やられと起き上がりのコマを LAPSE_MS で流して基準の画へ戻し、次の手を始めても示し切り、発動すれば直ちに替える', () => {
    const clock = { t: 0 };
    const build = (simplify: boolean) =>
      new FigureMotion(
        {} as HTMLElement,
        () => simplify,
        () => undefined,
        () => clock.t,
        () => 3,
        () => null,
        () => 'art/standing/hero.png',
        () => 4,
      );
    const lost = { kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true, stunnedState: 'THOUGHT' } as const;
    const figures = build(false);
    figures.cue(trigger('U_HERO')); // 発動の表示の間に思考を失えば、表示を打ち切る
    figures.cue(lost);
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'STAGGER', phase: null });
    clock.t = LAPSE_MS / 5;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 1 });
    clock.t = LAPSE_MS - 1;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 4 });
    clock.t = LAPSE_MS;
    expect(figures.figurePose('U_HERO', null)).toBeNull();
    // 「やられの最短の表示」発生中へ移っても示し切る
    figures.cue(lost);
    const startup = { pose: 'STANCE', phase: 'STARTUP' } as const;
    expect(figures.figurePose('U_HERO', startup)).toEqual({ pose: 'STAGGER', phase: null });
    clock.t += LAPSE_MS;
    expect(figures.figurePose('U_HERO', startup)).toEqual(startup);
    // 表示の間に次の手が発動すれば直ちに替え、やられへ戻らない
    figures.cue(lost);
    figures.cue(trigger('U_HERO'));
    expect(figures.figurePose('U_HERO', null)?.pose).toBe('MARTIAL');
    clock.t += LAPSE_MS - 1;
    expect(figures.figurePose('U_HERO', null)?.pose).not.toBe('STAGGER');
    clock.t += LAPSE_MS * 10;
    figures.figurePose('U_HERO', null);
    // 中断の硬直が先に明けても、残りを示し切る。硬直が長ければ、硬直の進捗から定まるコマより先へ進めない
    const stagger = { pose: 'STAGGER', phase: null } as const;
    const cut = { ...lost, stunnedState: 'STARTUP' } as const;
    figures.cue(cut);
    expect(figures.figurePose('U_HERO', stagger, 1)).toEqual(stagger); // 硬直は終わり際でも、始まりのコマから示す
    clock.t += LAPSE_MS / 5;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 1 });
    clock.t += (LAPSE_MS * 4) / 5;
    expect(figures.figurePose('U_HERO', null)).toBeNull();
    figures.cue(cut);
    clock.t += LAPSE_MS - 1;
    expect(figures.figurePose('U_HERO', stagger, 0.2)).toEqual(stagger);
    clock.t += LAPSE_MS;
    expect(figures.figurePose('U_HERO', stagger, 0.2)).toEqual(stagger);
    // 演出の簡略化では、起き上がりのコマを示さず、同じ間やられの画だけを示す
    const plain = build(true);
    plain.cue(lost);
    clock.t += LAPSE_MS - 1;
    expect(plain.figurePose('U_HERO', null)).toEqual({ pose: 'STAGGER', phase: null });
    clock.t += 1;
    expect(plain.figurePose('U_HERO', null)).toBeNull();
  });

  it('スタンが効かない被弾では、思考中・発生中・硬直中のどれでも画を替えない', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    const states = [null, { pose: 'STANCE', phase: 'STARTUP' }, { pose: 'MARTIAL', phase: 'FOLLOW' }] as const;
    for (const state of states) {
      const shown = figures.figurePose('U_HERO', state, 0.1);
      figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true });
      expect(shown).toEqual(state);
      expect(figures.figurePose('U_HERO', state, 0.1)).toEqual(state);
    }
    const stagger = { pose: 'STAGGER', phase: null } as const;
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [], stunned: true, stunnedState: 'STARTUP' });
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
