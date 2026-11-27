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

  it('動きを終えた後、発動の無いとき、および発動の後に被弾したときは待たない', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    expect(figures.playFrozen()).toBe(0);
    figures.cue(trigger('U_HERO'));
    clock.t = 10_000;
    expect(figures.playFrozen()).toBe(0);
    figures.cue(trigger('U_HERO'));
    figures.cue({ kind: 'HIT', unitId: 'U_HERO', posIdx: 1, classId: 'ACT_TEST', sysFlags: [] });
    expect(figures.playFrozen()).toBe(0);
  });

  it('静止中も、最短の表示でステートより遅れて示している画を順に示し、ステートの姿に達したところで止める', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.cue(trigger('U_HERO'));
    clock.t = STANCE_FLASH_MS + SWING_FRAME_MS; // 中割りの途中
    const follow = { pose: 'MARTIAL', phase: 'FOLLOW' } as const; // ステートは硬直中（振り抜きの画）
    expect(figures.figurePose('U_HERO', follow)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 2 });
    figures.setMotionStopped(true);
    expect(figures.figurePose('U_HERO', follow)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 2 });
    clock.t += SWING_FRAME_MS; // 静止中も中割りを進める
    expect(figures.figurePose('U_HERO', follow)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 3 });
    clock.t += SWING_FRAME_MS; // 振り抜きの画（ステートの姿）に達したら止める
    expect(figures.figurePose('U_HERO', follow)).toEqual(follow);
    clock.t += 10_000;
    expect(figures.figurePose('U_HERO', follow)).toEqual(follow);
    figures.setMotionStopped(false);
    expect(figures.playFrozen()).toBe(0);
  });

  it('静止中に追いつく途中で明けたら、最短の表示の続きから流す', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.cue(trigger('U_HERO'));
    clock.t = STANCE_FLASH_MS; // 中割りの1コマ目
    figures.setMotionStopped(true);
    clock.t += SWING_FRAME_MS; // 静止中に2コマ目へ
    figures.setMotionStopped(false);
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 2 });
    clock.t += SWING_FRAME_MS;
    expect(figures.figurePose('U_HERO', null)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 3 });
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
