// [M-UI-HUD]「値の変化の示し方」値の増減の記録。
import { describe, expect, it } from 'vitest';
import { ValueChanges } from '../../src/ui/dom/value-change.js';
import type { PlateView } from '../../src/ui/view/battle-view.js';

function plate(hp: number, vp = 0, pp = 0, ap = 0, defense = 0): PlateView {
  return { unitId: 'U1', hpValue: hp, vp, pp, ap, defense } as unknown as PlateView;
}

describe('ValueChanges', () => {
  it('最初の描画では示さず、時間が進んだ描画どうしの差を示す', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    changes.observe(1, [plate(60)]);
    expect(changes.changeOf('U1', 'HP')).toBeNull();
    changes.observe(2, [plate(48, 5)]);
    expect(changes.changeOf('U1', 'HP')?.amount).toBe(-12);
    expect(changes.changeOf('U1', 'VP')?.amount).toBe(5);
    now = 900;
    expect(changes.changeOf('U1', 'HP')).toBeNull();
  });

  it('消える前に続いた変化は足し合わせて出し直す', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    changes.observe(1, [plate(60)]);
    changes.observe(2, [plate(50)]);
    now = 300;
    changes.observe(3, [plate(45)]);
    expect(changes.changeOf('U1', 'HP')).toEqual({ amount: -15, elapsedMs: 0 });
  });

  it('同じステップの描き直しでも値が変われば示し、時間を戻したときは示さない', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(5, [plate(60)]);
    changes.observe(5, [plate(60)]);
    expect(changes.changeOf('U1', 'HP')).toBeNull();
    changes.observe(5, [plate(40)]); // 静止したステップの中で値が変わった
    expect(changes.changeOf('U1', 'HP')?.amount).toBe(-20);
    changes.observe(3, [plate(70)]);
    expect(changes.changeOf('U1', 'HP')).toBeNull();
    changes.observe(4, [plate(70, 0, 2)]);
    expect(changes.changeOf('U1', 'PP')?.amount).toBe(2);
  });
});
