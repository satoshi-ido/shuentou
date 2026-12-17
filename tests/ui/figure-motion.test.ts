// [M-UI-HUD]［立ち絵の動き］発生中・硬直中の進捗を写した立ち絵の姿勢。

import { describe, expect, it } from 'vitest';
import type { RunningCardView } from '../../src/ui/view/battle-view.js';
import {
  BREATH_PERIOD_MAX_MS,
  BREATH_PERIOD_MIN_MS,
  breathOf,
  FOLLOW_MIN_MS,
  HEAVY_LEAN_MAX,
  HEAVY_SINK,
  HEAVY_TREMBLE_FAST_MS,
  HEAVY_TREMBLE_SLOW_MS,
  heavyTensionOf,
  trembleIntervalOf,
  heldPoseOf,
  HIT_MS,
  LEAN_MAX,
  LIFT_MAX,
  isMuso,
  isSpecialClass,
  poseOfAction,
  NEUTRAL_POSE,
  poseOf,
  progressOf,
  RECOVERY_BRIGHTNESS,
  RISE_FROM,
  SHORT_HIT_MS,
  STANCE_FLASH_MS,
  SWING_FRAME_MS,
  thrustOf,
} from '../../src/ui/view/figure-motion.js';

function running(
  phase: RunningCardView['phase'],
  elapsed: number,
  required: number,
  system: RunningCardView['system'] = 'MARTIAL',
): RunningCardView {
  return {
    instanceId: 'I0001',
    name: '試し',
    phase,
    system,
    muso: false,
    special: false,
    effects: [],
    stateLabel: phase === 'STARTUP' ? '発生中' : '硬直中',
    steps: '',
    elapsed,
    required,
    atk: 0,
    defense: 0,
  };
}

describe('[M-UI-HUD]［立ち絵の動き］', () => {
  it('進捗は 経過 ÷ 基準 を 0〜1 に収め、基準が0の区間は姿勢を作らない', () => {
    expect(progressOf(0, 170)).toBe(0);
    expect(progressOf(85, 170)).toBe(0.5);
    expect(progressOf(200, 170)).toBe(1);
    expect(progressOf(0, 0)).toBeNull();
    expect(poseOf(running('STARTUP', 0, 0), 'MINE', false)).toEqual(NEUTRAL_POSE);
  });

  it('思考中は動かさない', () => {
    expect(poseOf(null, 'MINE', false)).toEqual(NEUTRAL_POSE);
  });

  it('発生中は進捗に従い、向きと反対の側へ画素単位で身を引き、輪郭の光を強める', () => {
    expect(poseOf(running('STARTUP', 0, 170), 'MINE', false)).toEqual({ dx: 0, lift: 0, glow: 0, brightness: 1 });
    const half = poseOf(running('STARTUP', 85, 170), 'MINE', false);
    expect(half.dx).toBe(-2); // 自軍は右を向くため左へ引く（3 × 0.5 を画素に揃える）
    expect(half.glow).toBe(0.5);
    expect(poseOf(running('STARTUP', 170, 170), 'MINE', false).dx).toBe(-LEAN_MAX);
    expect(poseOf(running('STARTUP', 170, 170), 'FOE', false).dx).toBe(LEAN_MAX); // 敵軍は左を向くため右へ引く
    for (let elapsed = 0; elapsed <= 170; elapsed += 1) {
      expect(Number.isInteger(poseOf(running('STARTUP', elapsed, 170), 'FOE', false).dx)).toBe(true);
    }
  });

  it('系統の向き：発動は武技が後ろ上から前下、系統なしが前、体勢が真下、心気が真上', () => {
    expect(thrustOf('MARTIAL')).toBe('RISING');
    expect(thrustOf(null)).toBe('FORWARD');
    expect(thrustOf('STANCE')).toBe('DOWN');
    expect(thrustOf('MIND')).toBe('UP');
  });

  it('発生中は系統の向きと反対へ身構える：体勢は上の側を持ち上げ、心気は沈め、左右には動かない', () => {
    const stance = poseOf(running('STARTUP', 170, 170, 'STANCE'), 'MINE', false);
    expect(stance).toEqual({ dx: 0, lift: LIFT_MAX, glow: 1, brightness: 1 });
    const mind = poseOf(running('STARTUP', 170, 170, 'MIND'), 'FOE', false);
    expect(mind).toEqual({ dx: 0, lift: -LIFT_MAX, glow: 1, brightness: 1 });
    expect(poseOf(running('STARTUP', 0, 170, 'MIND'), 'FOE', false).lift).toBe(0);
    expect(poseOf(running('STARTUP', 170, 170, null), 'MINE', false)).toEqual({ dx: -LEAN_MAX, lift: 0, glow: 1, brightness: 1 }); // 系統なしは引くだけ
    // 武技は身を引きつつ上の側を沈め、後ろ下へ構える（切り上げの反対）
    expect(poseOf(running('STARTUP', 170, 170, 'MARTIAL'), 'FOE', false)).toEqual({ dx: LEAN_MAX, lift: -LIFT_MAX, glow: 1, brightness: 1 });
    for (let elapsed = 0; elapsed <= 170; elapsed += 1) {
      expect(Number.isInteger(poseOf(running('STARTUP', elapsed, 170, 'STANCE'), 'MINE', false).lift)).toBe(true);
    }
  });

  it('演出の簡略化では、体勢・心気の身構えも位置を変えない', () => {
    expect(poseOf(running('STARTUP', 170, 170, 'STANCE'), 'MINE', true).lift).toBe(0);
  });

  it('硬直中は位置を変えず、始めに暗く、進捗に従って元の明るさへ戻る', () => {
    expect(poseOf(running('RECOVERY', 0, 40), 'FOE', false)).toEqual({ dx: 0, lift: 0, glow: 0, brightness: RECOVERY_BRIGHTNESS });
    expect(poseOf(running('RECOVERY', 40, 40), 'FOE', false)).toEqual({ dx: 0, lift: 0, glow: 0, brightness: 1 });
    expect(poseOf(running('RECOVERY', 10, 40), 'MINE', false).brightness).toBeLessThan(
      poseOf(running('RECOVERY', 30, 40), 'MINE', false).brightness,
    );
  });

  it('呼吸の周期と位相はユニットごとにずれ、同じユニットは同じ拍子を保つ', () => {
    const ids = ['U0001', 'U0002', 'U0003', 'U0004', 'U0005', 'U0006'];
    const breaths = ids.map(breathOf);
    for (const breath of breaths) {
      expect(breath.periodMs).toBeGreaterThanOrEqual(BREATH_PERIOD_MIN_MS);
      expect(breath.periodMs).toBeLessThanOrEqual(BREATH_PERIOD_MAX_MS);
      expect(breath.offsetMs).toBeGreaterThanOrEqual(0);
      expect(breath.offsetMs).toBeLessThanOrEqual(breath.periodMs);
    }
    expect(new Set(breaths.map((breath) => Math.round(breath.periodMs))).size).toBe(ids.length);
    expect(breathOf('U0001')).toEqual(breaths[0]);
  });

  it('画の最短の表示：発動の後は、思考中へ戻っても振り抜きの画を実時間で最短の長さだけ示す', () => {
    const hold = { kind: 'FOLLOW', pose: 'MARTIAL', start: 1000, flash: false, swing: 0 } as const;
    expect(heldPoseOf(null, hold, 1000)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' });
    expect(heldPoseOf(null, hold, 1000 + FOLLOW_MIN_MS - 1)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' });
    expect(heldPoseOf(null, hold, 1000 + FOLLOW_MIN_MS)).toBeNull();
    expect(heldPoseOf(null, null, 1000)).toBeNull();
  });

  it('画の最短の表示：構えの画が描かれなかった発動は、振り抜きの前に構えの画を短く示す', () => {
    const hold = { kind: 'FOLLOW', pose: 'MIND', start: 0, flash: true, swing: 0 } as const;
    expect(heldPoseOf(null, hold, 0)).toEqual({ pose: 'MIND', phase: 'STARTUP' });
    expect(heldPoseOf({ pose: 'MIND', phase: 'FOLLOW' }, hold, STANCE_FLASH_MS - 1)).toEqual({ pose: 'MIND', phase: 'STARTUP' });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS)).toEqual({ pose: 'MIND', phase: 'FOLLOW' });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + FOLLOW_MIN_MS)).toBeNull();
  });

  it('画の最短の表示：中割りを持つ構えは、構えの画の後に中割りを順に示し、その後に振り抜きの画を最短の長さだけ示す', () => {
    const hold = { kind: 'FOLLOW', pose: 'MARTIAL', start: 0, flash: true, swing: 3 } as const;
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS - 1)).toEqual({ pose: 'MARTIAL', phase: 'STARTUP' });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 1 });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + SWING_FRAME_MS)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 2 });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS - 1)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 3 });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS - 1)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' });
    expect(heldPoseOf(null, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS)).toBeNull();
    // 構えの画を描いてから発動したときは、発動の時点から中割りを示す。硬直中も同じ
    const direct = { ...hold, flash: false };
    expect(heldPoseOf({ pose: 'MARTIAL', phase: 'FOLLOW' }, direct, 0)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 1 });
  });

  it('画の最短の表示：やられへ移ったときは直ちに替え、発生中へ移ったときは表示を示し切ってから替える', () => {
    const hold = { kind: 'FOLLOW', pose: 'MARTIAL', start: 0, flash: true, swing: 3 } as const;
    expect(heldPoseOf({ pose: 'STAGGER', phase: null }, hold, 200)).toEqual({ pose: 'STAGGER', phase: null });
    // 必要硬直0の発動の直後に思考0の手の発生へ移っても、構え・中割り・振り抜きを順に示す
    const next = { pose: 'STANCE', phase: 'STARTUP' } as const;
    expect(heldPoseOf(next, hold, 50)).toEqual({ pose: 'MARTIAL', phase: 'STARTUP' });
    expect(heldPoseOf(next, hold, STANCE_FLASH_MS)).toEqual({ pose: 'MARTIAL', phase: 'SWING', frame: 1 });
    expect(heldPoseOf({ pose: 'MARTIAL', phase: 'CHARGE' }, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS)).toEqual({ pose: 'MARTIAL', phase: 'FOLLOW' });
    expect(heldPoseOf(next, hold, STANCE_FLASH_MS + 3 * SWING_FRAME_MS + FOLLOW_MIN_MS)).toEqual(next);
  });

  it('被弾のやられ：思考中・発生中の被弾は、被弾の動きの間だけやられを示して戻る', () => {
    const hold = { kind: 'HIT', start: 0, untilRecoveryEnds: false, duringStartup: false, rise: 0 } as const;
    const inStartup = { ...hold, duringStartup: true } as const;
    const stance = { pose: 'STANCE', phase: 'STARTUP' } as const;
    expect(heldPoseOf(null, hold, 0)).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(stance, inStartup, HIT_MS - 1)).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(stance, inStartup, HIT_MS)).toEqual(stance);
    expect(heldPoseOf(null, hold, HIT_MS)).toBeNull();
    // 思考中の被弾の表示の間に発生中へ移った場合は、移った先の画へ直ちに替える
    expect(heldPoseOf(stance, hold, 10)).toEqual(stance);
  });

  it('被弾のやられ：硬直中の被弾は、硬直の終わりまでやられを示す', () => {
    const hold = { kind: 'HIT', start: 0, untilRecoveryEnds: true, duringStartup: false, rise: 0 } as const;
    expect(heldPoseOf({ pose: 'MARTIAL', phase: 'FOLLOW' }, hold, 10_000)).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(null, hold, 10_000)).toBeNull(); // 硬直が明けて思考中
  });

  // [M-DATA-ASSETMASTER]［構えの選択］「やられの動き」
  it('被弾のやられ：短いやられは、被弾した時点からやられの画を示し、起き上がりのコマへ一続きに流して戻る', () => {
    // やられ・起き上がり2コマの3つを SHORT_HIT_MS で等分する
    const hold = { kind: 'HIT', start: 0, untilRecoveryEnds: false, duringStartup: false, rise: 2 } as const;
    const slot = SHORT_HIT_MS / 3;
    expect(heldPoseOf(null, hold, 0)).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(null, hold, slot - 1)).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(null, hold, slot)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 1 });
    expect(heldPoseOf(null, hold, SHORT_HIT_MS - 1)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 2 });
    expect(heldPoseOf(null, hold, SHORT_HIT_MS)).toBeNull();
  });

  it('被弾のやられ：硬直の終わりまで示すやられは、被弾した時点からやられの画を示し、硬直の後半に起き上がりのコマを示す', () => {
    const hold = { kind: 'HIT', start: 0, untilRecoveryEnds: true, duringStartup: false, rise: 4 } as const;
    const follow = { pose: 'MARTIAL', phase: 'FOLLOW' } as const;
    const rise = (progress: number) => ({ progress, frames: 4 });
    expect(heldPoseOf(follow, hold, 0, rise(0))).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(follow, hold, HIT_MS, rise(0.1))).toEqual({ pose: 'STAGGER', phase: null });
    expect(heldPoseOf(follow, hold, 5000, rise(RISE_FROM - 0.01))).toEqual({ pose: 'STAGGER', phase: null });
    // 進捗 0.5 から 0.125 ごとに1枚ずつ進む
    expect(heldPoseOf(follow, hold, 5000, rise(0.5))).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 1 });
    expect(heldPoseOf(follow, hold, 5000, rise(0.625))).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 2 });
    expect(heldPoseOf(follow, hold, 5000, rise(0.99))).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 4 });
    expect(heldPoseOf(null, hold, 5000, { progress: null, frames: 4 })).toBeNull(); // 硬直が明けて思考中
  });

  it('被弾のやられ：スタン中断による硬直のやられも、硬直の後半に起き上がる', () => {
    const stagger = { pose: 'STAGGER', phase: null } as const;
    expect(heldPoseOf(stagger, null, 0, { progress: 0.3, frames: 2 })).toEqual(stagger);
    expect(heldPoseOf(stagger, null, 0, { progress: 0.75, frames: 2 })).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 2 });
    // スタン中断の被弾は、短いやられではなく硬直の終わりまで示すやられとして扱う
    const hold = { kind: 'HIT', start: 0, untilRecoveryEnds: false, duringStartup: true, rise: 2 } as const;
    expect(heldPoseOf(stagger, hold, 0, { progress: 0, frames: 2 })).toEqual(stagger);
    expect(heldPoseOf(stagger, hold, SHORT_HIT_MS, { progress: 0.1, frames: 2 })).toEqual(stagger);
  });

  // [M-DATA-ASSETMASTER]［構えの選択］「戻り」
  it('戻りのコマ：硬直中の振り抜きの画は、硬直の後半に戻りのコマを順に経る', () => {
    const follow = { pose: 'STANCE', phase: 'FOLLOW' } as const;
    const late = (progress: number | null) => ({ progress, frames: 0, returns: 3 });
    expect(heldPoseOf(follow, null, 0, late(0.2))).toEqual(follow);
    expect(heldPoseOf(follow, null, 0, late(RISE_FROM - 0.01))).toEqual(follow);
    // 進捗 0.5 から 1/6 ごとに1枚ずつ進む
    expect(heldPoseOf(follow, null, 0, late(0.5))).toEqual({ pose: 'STANCE', phase: 'RETURN', frame: 1 });
    expect(heldPoseOf(follow, null, 0, late(0.5 + 1 / 6))).toEqual({ pose: 'STANCE', phase: 'RETURN', frame: 2 });
    expect(heldPoseOf(follow, null, 0, late(0.99))).toEqual({ pose: 'STANCE', phase: 'RETURN', frame: 3 });
    // 戻りのコマを持たなければ、振り抜きの画のまま
    expect(heldPoseOf(follow, null, 0, { progress: 0.9, frames: 0 })).toEqual(follow);
  });

  it('戻りのコマ：画の最短の表示の間は振り抜きの画を示し、硬直中の被弾はやられを示す', () => {
    const follow = { pose: 'MARTIAL', phase: 'FOLLOW' } as const;
    const late = { progress: 0.9, frames: 2, returns: 3 };
    const shot = { kind: 'FOLLOW', pose: 'MARTIAL', start: 0, flash: false, swing: 0 } as const;
    expect(heldPoseOf(follow, shot, FOLLOW_MIN_MS - 1, late)).toEqual(follow);
    expect(heldPoseOf(follow, shot, FOLLOW_MIN_MS, late)).toEqual({ pose: 'MARTIAL', phase: 'RETURN', frame: 3 });
    const hit = { kind: 'HIT', start: 0, untilRecoveryEnds: true, duringStartup: false, rise: 2 } as const;
    expect(heldPoseOf(follow, hit, 1000, late)).toEqual({ pose: 'STAGGER', phase: 'RISE', frame: 2 });
  });

  it('演出の簡略化では位置を変えず、光と明るさだけで進捗を示す', () => {
    expect(poseOf(running('STARTUP', 170, 170), 'MINE', true)).toEqual({ dx: 0, lift: 0, glow: 1, brightness: 1 });
    expect(poseOf(running('RECOVERY', 0, 40), 'MINE', true)).toEqual({ dx: 0, lift: 0, glow: 0, brightness: RECOVERY_BRIGHTNESS });
  });

  it('大振りの重さ：溜めの力みは進捗 0.5 まで武技と同じだけ身を引き（上下は逆）、その後は引きを2倍まで深めて上の側を沈める', () => {
    expect(thrustOf('HEAVY')).toBe('DIAGONAL'); // 大振りは武技と逆の上下（後ろ上から前下）
    const heavy = (elapsed: number, simplify = false) => poseOf(running('STARTUP', elapsed, 170, 'HEAVY'), 'MINE', simplify);
    // 力みの前は武技と同じだけ身を引き、上の側は武技と逆に持ち上げる（後ろ上へ構える）
    const martial = poseOf(running('STARTUP', 85, 170, 'MARTIAL'), 'MINE', false);
    expect(heavy(85)).toEqual({ ...martial, lift: -martial.lift });
    expect(heavy(170)).toEqual({ dx: -HEAVY_LEAN_MAX, lift: -HEAVY_SINK, glow: 1, brightness: 1 });
    expect(poseOf(running('STARTUP', 170, 170, 'HEAVY'), 'FOE', false).dx).toBe(HEAVY_LEAN_MAX);
    for (let elapsed = 86; elapsed <= 170; elapsed += 1) {
      const pose = heavy(elapsed);
      expect(Number.isInteger(pose.dx) && Number.isInteger(pose.lift)).toBe(true);
      expect(pose.lift).toBeLessThanOrEqual(heavy(elapsed - 1).lift); // 沈みは進捗とともに深まる
    }
    // 演出の簡略化では身を引かず、溜めの沈みは行う
    expect(heavy(170, true)).toEqual({ dx: 0, lift: -HEAVY_SINK, glow: 1, brightness: 1 });
    expect(heavy(85, true).lift).toBe(0);
  });

  it('大振りの重さ：震えの間隔は、力みの始まりから発動へ向けて詰まる', () => {
    expect(heavyTensionOf(0.5)).toBeNull();
    expect(heavyTensionOf(0.75)).toBe(0.5);
    expect(heavyTensionOf(1)).toBe(1);
    expect(trembleIntervalOf(0)).toBe(HEAVY_TREMBLE_SLOW_MS);
    expect(trembleIntervalOf(1)).toBe(HEAVY_TREMBLE_FAST_MS);
  });

  it('無想の示し方：心気のうち必要思考とVP加算量の基礎値がいずれも0のアクションは、発生中の輪郭の光を付けず、動きは心気と同じ', () => {
    expect(isMuso(['FLAG_MIND'], { step_thought: 0, gain_vp: 0 })).toBe(true);
    expect(isMuso(['FLAG_MIND'], { step_thought: 0, gain_vp: 100 })).toBe(false); // VPを積む心気
    expect(isMuso(['FLAG_MIND'], { step_thought: 30, gain_vp: 0 })).toBe(false);
    expect(isMuso(['FLAG_MIND', 'FLAG_MARTIAL'], { step_thought: 0, gain_vp: 0 })).toBe(false);
    const muso = { ...running('STARTUP', 170, 170, 'MIND'), muso: true };
    const mind = poseOf(running('STARTUP', 170, 170, 'MIND'), 'MINE', false);
    expect(poseOf(muso, 'MINE', false)).toEqual({ ...mind, glow: 0 });
    expect(poseOf({ ...running('RECOVERY', 20, 40, 'MIND'), muso: true }, 'MINE', false)).toEqual(poseOf(running('RECOVERY', 20, 40, 'MIND'), 'MINE', false));
  });

  it('特殊の示し方：クラスIDが ACT_SPEC_ で始まるアクションだけを特殊とし、姿勢（位置・光の強さ）は基とする型と同じ', () => {
    expect(isSpecialClass('ACT_SPEC_RIPOSTE_LEF')).toBe(true);
    expect(isSpecialClass('ACT_MARTIAL_AR6')).toBe(false);
    expect(isSpecialClass('ACT_ROOT_MARTIAL')).toBe(false);
    const special = { ...running('STARTUP', 85, 170, 'MARTIAL'), special: true };
    expect(poseOf(special, 'FOE', false)).toEqual(poseOf(running('STARTUP', 85, 170, 'MARTIAL'), 'FOE', false));
  });

  it('打ち据えない手の示し方：スタンを持たない武技（大振り・急襲を基とするものを含む）と自陣全体の体勢は心気の構えを示す', () => {
    const base = { step_thought: 30, def_efficiency: 100 };
    expect(poseOfAction('ACT_X', ['FLAG_MARTIAL'], { ...base, stun: true })).toBe('MARTIAL');
    expect(poseOfAction('ACT_X', ['FLAG_MARTIAL'], { ...base, stun: false })).toBe('MIND');
    expect(poseOfAction('ACT_X', ['FLAG_MARTIAL'], { step_thought: 0, def_efficiency: 0, stun: false })).toBe('MIND'); // 大振りを基とする
    expect(poseOfAction('ACT_X', ['FLAG_MARTIAL'], { step_thought: 0, def_efficiency: 0, stun: true })).toBe('HEAVY');
    expect(poseOfAction('ACT_X', ['FLAG_STANCE'], { ...base, target_scope: 'PARTY' })).toBe('MIND');
    expect(poseOfAction('ACT_X', ['FLAG_STANCE'], { ...base, target_scope: 'SELF' })).toBe('STANCE');
    expect(poseOfAction('ACT_X', ['FLAG_MARTIAL'], base)).toBe('MARTIAL'); // スタンの値を持たない場合は打ち据える手とみなす
  });

  it('根源の手の示し方：終の一拍は大振りの構え、拍止めは武技の構えで示す', () => {
    const root = { step_thought: 550, def_efficiency: 100, stun: true };
    expect(poseOfAction('ACT_ROOT_MARTIAL', ['FLAG_MARTIAL'], root)).toBe('HEAVY');
    expect(poseOfAction('ACT_ROOT_COUNTER', ['FLAG_MARTIAL'], { ...root, step_thought: 313 })).toBe('MARTIAL');
  });
});
