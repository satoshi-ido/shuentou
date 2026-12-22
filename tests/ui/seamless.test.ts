// [M-DATA-AUDIO-CUE]【BGM の構成】「層」継ぎ目なく繰り返すための、終わりと頭の重ね。
import { describe, expect, it } from 'vitest';
import { bodyLength, LOOP_OVERLAP_SEC, seamlessLoop } from '../../src/ui/audio/seamless.js';

const RATE = 1000;
// 一定の大きさで鳴り、終わりの1秒が無音の波形。
const tone = (seconds: number): Float32Array =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => (i < (seconds - 1) * RATE ? Math.sin(i * 0.37) * 0.5 : 0));
const level = (data: Float32Array, from: number, to: number): number =>
  Math.sqrt(data.slice(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));

describe('層の継ぎ目', () => {
  it('終わりの無音を除き、重ねた分だけ短くする', () => {
    const source = tone(30);
    expect(bodyLength([source], RATE)).toBe(29 * RATE);
    expect(seamlessLoop([source], RATE)[0]).toHaveLength((29 - LOOP_OVERLAP_SEC) * RATE);
  });

  it('1周の終わりから頭へ、波形が続いたままつながる', () => {
    const source = tone(30);
    const loop = seamlessLoop([source], RATE)[0]!;
    expect(loop[0]).toBeCloseTo(source[loop.length]!, 5); // 頭は、切り終えた所の続きから始まる
    expect(level(loop, loop.length - 250, loop.length)).toBeGreaterThan(0.3);
    expect(level(loop, 0, 250)).toBeGreaterThan(0.3);
  });

  it('重ねられないほど短い資産は変えない', () => {
    const source = tone(5);
    expect(seamlessLoop([source], RATE)[0]).toBe(source);
  });
});
