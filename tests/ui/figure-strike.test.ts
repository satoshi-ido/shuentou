// [M-UI-HUD]【立ち絵の動き】「武技の打撃の時点」命中した対象の反応を、得物が前へ出る時点に合わせる。

import { describe, expect, it } from 'vitest';
import type { BattleCue } from '../../src/engine/cue.js';
import type { AssetPose } from '../../src/data/types.js';
import { FigureMotion } from '../../src/ui/dom/figure-motion.js';
import { LAPSE_MS, ROOT_COUNTER_ID, STANCE_FLASH_MS, strikeAtOf, SWING_FRAME_MS } from '../../src/ui/view/figure-motion.js';

const DOWN = { url: 'down.png', side: 'FOE', falls: ['fall-1.png', 'fall-2.png'] } as const;

function motion(clock: { t: number }, options: { swing?: number; simplify?: boolean; pose?: AssetPose; rush?: boolean } = {}): FigureMotion {
  return new FigureMotion(
    {} as HTMLElement,
    () => options.simplify ?? false,
    () => undefined,
    () => clock.t,
    () => options.swing ?? 3,
    (unitId) => (unitId === 'U_FOE' ? DOWN : null),
    (_, pose) => (pose === null ? 'standing.png' : `${pose.pose}.png`),
    () => 0,
    () => 0,
    () => options.pose ?? 'MARTIAL',
    () => options.rush ?? false,
  );
}

const trigger = (unitId = 'U_HERO', classId = 'ACT_TEST'): BattleCue => ({ kind: 'ACTION_TRIGGER', unitId, posIdx: 1, classId, sysFlags: ['FLAG_MARTIAL'] });
const hit = (stunnedState?: 'THOUGHT' | 'STARTUP', classId = 'ACT_TEST'): BattleCue =>
  ({ kind: 'HIT', unitId: 'U_FOE', posIdx: 2, classId, sysFlags: ['FLAG_MARTIAL'], ...(stunnedState === undefined ? {} : { stunnedState }) }) as BattleCue;

describe('武技の打撃の時点', () => {
  it('中割りの最後から2枚目に替わる時点とし、2枚に満たなければ振り抜きの画に替わる時点とする', () => {
    const at = (swing: number, flash = false): number => strikeAtOf({ pose: 'MARTIAL', start: 1000, flash, swing }) - 1000;
    expect([0, 1, 2, 3, 5].map((swing) => at(swing))).toEqual([0, 1, 0, 1, 3].map((frames) => frames * SWING_FRAME_MS));
    expect(at(3, true)).toBe(STANCE_FLASH_MS + SWING_FRAME_MS);
  });

  it('打撃の時点まで命中の直前の画を保ち、その後にやられを初めから示す', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.figurePose('U_FOE', { pose: 'MIND', phase: 'STARTUP' });
    figures.cue(trigger());
    figures.cue(hit('STARTUP'));
    const wait = STANCE_FLASH_MS + SWING_FRAME_MS;
    expect(figures.strikeDelay('U_FOE')).toBe(wait);
    expect(figures.impactDelay('ACT_TEST')).toBe(wait); // 命中の印も同じ時点
    const stagger = { pose: 'STAGGER', phase: null } as const;
    clock.t = wait - 1;
    expect(figures.figurePose('U_FOE', stagger)).toEqual({ pose: 'MIND', phase: 'STARTUP' });
    clock.t = wait;
    expect(figures.figurePose('U_FOE', stagger)?.pose).toBe('STAGGER');
    clock.t = wait + LAPSE_MS - 1; // 最短の表示も打撃の時点から測る
    expect(figures.figurePose('U_FOE', null)?.pose).toBe('STAGGER');
    clock.t = wait + LAPSE_MS;
    expect(figures.figurePose('U_FOE', null)).toBeNull();
  });

  it('待つ間に自ら発動したときは、待たずに発動の動きへ替える', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.cue(trigger());
    figures.cue(hit('THOUGHT'));
    clock.t = 50;
    figures.cue(trigger('U_FOE', 'ACT_OTHER'));
    expect(figures.strikeDelay('U_FOE')).toBe(0);
    expect(figures.figurePose('U_FOE', null)?.pose).toBe('MARTIAL');
  });

  it('大振りは中割りの2枚目に替わる時点まで待ち、回避では受け止めの光を同じ時点から示す', () => {
    const clock = { t: 0 };
    const figures = motion(clock, { pose: 'HEAVY', swing: 4 });
    figures.cue(trigger());
    const wait = STANCE_FLASH_MS + SWING_FRAME_MS;
    figures.cue({ ...hit(), kind: 'MISS', unitId: 'U_GUARD' } as BattleCue);
    figures.cue(hit('THOUGHT'));
    expect(figures.strikeDelay('U_FOE')).toBe(wait);
    clock.t = wait - 1;
    expect(figures.blockFlashOf('U_GUARD')).toBeNull();
    expect(figures.figurePose('U_FOE', null)).toBeNull();
    clock.t = wait;
    expect(figures.blockFlashOf('U_GUARD')?.elapsedMs).toBe(0);
    expect(figures.figurePose('U_FOE', null)?.pose).toBe('STAGGER');
  });

  it('急襲も武技と同じ時点まで待つ', () => {
    const figures = motion({ t: 0 }, { rush: true });
    figures.cue(trigger());
    figures.cue(hit('THOUGHT'));
    expect(figures.strikeDelay('U_FOE')).toBe(STANCE_FLASH_MS + SWING_FRAME_MS);
  });

  it('拍止めと打ち据えない手では待たない', () => {
    const unstruck = motion({ t: 0 }, { pose: 'MIND' });
    unstruck.cue(trigger());
    unstruck.cue(hit('THOUGHT'));
    expect(unstruck.strikeDelay('U_FOE')).toBe(0);
    const counter = motion({ t: 0 });
    counter.cue(trigger('U_HERO', ROOT_COUNTER_ID));
    counter.cue(hit('THOUGHT', ROOT_COUNTER_ID));
    expect(counter.strikeDelay('U_FOE')).toBe(0);
  });

  it('倒れるマスターは打撃の時点まで直前の姿で立ち、それから崩れ落ちる', () => {
    const clock = { t: 0 };
    const figures = motion(clock);
    figures.cue(trigger());
    figures.cue(hit());
    figures.cue({ kind: 'UNIT_DESTROY', unitId: 'U_FOE', posIdx: 2 });
    const wait = STANCE_FLASH_MS + SWING_FRAME_MS;
    expect(figures.fallDelay()).toBe(wait);
    expect(figures.downedUrlAt(2)).toBe('standing.png');
    clock.t = wait;
    expect(figures.fallDelay()).toBe(0);
    expect(figures.downedUrlAt(2)).toBe('fall-1.png');
    figures.clear();
    expect(figures.downedUrlAt(2)).toBeNull();
  });
});
