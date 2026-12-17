import { describe, expect, it } from 'vitest';
import { EASE_IN_OUT, easeInOut, easeInOutTimeOf, easedSteps } from '../../src/ui/dom/easing.js';

describe('[M-UI-SCREENS]［動きの緩急］', () => {
  it('既定の緩急は端で 0 と 1、中央で半分、ゆっくり動き出してゆっくり止まる', () => {
    expect(EASE_IN_OUT).toBe('cubic-bezier(0.42, 0, 0.58, 1)');
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 6);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(0.9)).toBeGreaterThan(0.9);
    expect(easeInOutTimeOf(easeInOut(0.3))).toBeCloseTo(0.3, 6);
  });

  it('画素に揃える段は、等間隔でなく、始めと終わりの段の間を長くした時刻に置く', () => {
    expect(easedSteps(1)).toBe('steps(1, end)');
    const text = easedSteps(4);
    expect(text.startsWith('linear(0 0%, ')).toBe(true);
    const points = text
      .slice('linear('.length, -1)
      .split(', ')
      .map((point) => point.split(' ').map((part) => Number.parseFloat(part)));
    const values = points.map(([value]) => value);
    const times = points.map(([, time]) => time);
    expect(values.at(-1)).toBe(1);
    expect(times.at(-1)).toBe(100);
    for (let i = 1; i < points.length; i += 1) {
      expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
      expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
    }
    // 段の替わる時刻（25%・50%・75%・100% の進みに達する時刻）
    const jumps = [2, 4, 6].map((index) => times[index]);
    expect(jumps[0]).toBeGreaterThan(25); // 最初の段は遅れて替わる
    expect(jumps[1]).toBeCloseTo(50, 3);
    expect(jumps[2]).toBeLessThan(75);
    expect(jumps[1] - jumps[0]).toBeLessThan(jumps[0]); // 途中の段の間は始めより短い
  });
});
