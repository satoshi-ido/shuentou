import { describe, expect, it } from 'vitest';
import type { Timeline } from '../../src/engine/timeline.js';
import { timelineItems } from '../../src/ui/dom/battle-screen.js';

// [M-UI-TIMELINE]「描くもの」発動の印と硬直期間の帯だけを描き、思考中・中断された発生中は描かない。
const seg = (kind: 'STARTUP' | 'RECOVERY' | 'THOUGHT', start: number, length: number, elapsedAtStart: number, required: number | null) => ({
  kind,
  start,
  length,
  instanceId: kind === 'THOUGHT' ? null : 'A',
  elapsedAtStart,
  required,
});

describe('timelineItems', () => {
  it('発生中の終わりに発動の印、硬直中に帯を置き、思考中は描かない', () => {
    const timeline: Timeline = {
      start: 10,
      span: 30,
      lanes: [{ unitId: 'U', side: 'MINE', posIdx: 1, segments: [seg('STARTUP', 10, 4, 2, 6), seg('RECOVERY', 14, 5, 0, 5), seg('THOUGHT', 19, 21, 0, null)] }],
    };
    expect(timelineItems(timeline, 30)).toEqual({
      marks: [{ unitId: 'U', side: 'MINE', instanceId: 'A', step: 14, beyond: false }],
      bands: [{ unitId: 'U', side: 'MINE', instanceId: 'A', start: 14, length: 5 }],
    });
  });

  it('必要発生に達せずに終わった発生中は発動しない', () => {
    const timeline: Timeline = {
      start: 0,
      span: 30,
      lanes: [{ unitId: 'F', side: 'FOE', posIdx: 2, segments: [seg('STARTUP', 0, 3, 0, 10), seg('RECOVERY', 3, 4, 0, 4)] }],
    };
    expect(timelineItems(timeline, 30).marks).toEqual([]);
  });

  it('発動が表示枠の末尾より後なら、枠の末尾に外へ続く印を置く', () => {
    const timeline: Timeline = {
      start: 0,
      span: 20,
      lanes: [{ unitId: 'F', side: 'FOE', posIdx: 2, segments: [seg('STARTUP', 0, 20, 0, 50)] }],
    };
    expect(timelineItems(timeline, 20).marks).toEqual([{ unitId: 'F', side: 'FOE', instanceId: 'A', step: 19, beyond: true }]);
  });
});
