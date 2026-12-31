// [M-UI-HUD]［判定プレビュー］「通らなくなった手」

import { describe, expect, it } from 'vitest';
import { ForecastTurns } from '../../src/ui/dom/forecast-turns.js';
import type { ForecastStamp, PlateView } from '../../src/ui/view/battle-view.js';

const plates = [{ unitId: 'E1', posIdx: 2 }] as unknown as PlateView[];
const stamp = (kind: ForecastStamp['kind'], extra: Partial<ForecastStamp> = {}): ForecastStamp => ({
  unitId: 'U1', side: 'MINE', posIdx: 2, kind, running: true, actionName: '大振り・二', atk: 37, defense: 52, damage: 0, hpBefore: 43, hpAfter: 43, fireStep: 233, ...extra,
});

describe('「通らなくなった手」', () => {
  it('命中から回避に変わった自軍の手だけを、変わってからの経過とともに示す', () => {
    const clock = { now: 0 };
    const turns = new ForecastTurns(() => clock.now);
    turns.observe(1, [stamp('HIT')], plates);
    turns.observe(2, [stamp('MISS')], plates);
    clock.now = 500;
    turns.observe(3, [stamp('MISS')], plates);
    expect(turns.turnOf(stamp('MISS'), plates)).toBe(500);
    turns.observe(4, [stamp('HIT')], plates); // 再び命中に戻る
    expect(turns.turnOf(stamp('MISS'), plates)).toBeNull();
  });

  it('初めから回避の手、敵の手、時間を戻した後は示さない', () => {
    const turns = new ForecastTurns(() => 0);
    turns.observe(1, [stamp('MISS')], plates);
    expect(turns.turnOf(stamp('MISS'), plates)).toBeNull();
    turns.observe(2, [stamp('HIT', { side: 'FOE' })], plates);
    turns.observe(3, [stamp('MISS', { side: 'FOE' })], plates);
    expect(turns.turnOf(stamp('MISS', { side: 'FOE' }), plates)).toBeNull();
    turns.observe(4, [stamp('HIT')], plates);
    turns.observe(5, [stamp('MISS')], plates);
    expect(turns.turnOf(stamp('MISS'), plates)).toBe(0);
    turns.observe(2, [stamp('MISS')], plates);
    expect(turns.turnOf(stamp('MISS'), plates)).toBeNull();
  });
});
