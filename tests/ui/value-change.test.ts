// [M-UI-HUD]「値の変化の示し方」値の増減の記録。
import { describe, expect, it } from 'vitest';
import { ValueChanges } from '../../src/ui/dom/value-change.js';
import type { PlateView } from '../../src/ui/view/battle-view.js';

function plate(hp: number, vp = 0, pp = 0, ap = 0, defense = 0, defenseEfficiencyCenti = 100): PlateView {
  return { unitId: 'U1', hpValue: hp, vp, pp, ap, defense, defenseEfficiencyCenti } as unknown as PlateView;
}

const tokensOf = (changes: ValueChanges, key: 'HP' | 'VP' | 'PP' | 'AP' | 'DEF') => changes.changeOf('U1', key)?.tokens;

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
    expect(changes.changeOf('U1', 'HP')).toMatchObject({ amount: -15, factor: null, elapsedMs: 0 });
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

  it('［減衰の示し方］AP の減衰は掛ける数で示し、同じ間の被弾の減りは増減として並べる', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    changes.observe(1, [plate(60, 0, 0, 23)]);
    changes.noteDecay('U1', 50, 23, 11); // 着地の減衰：23 → 11（切り捨て）
    changes.observe(2, [plate(60, 0, 0, 11)]);
    expect(changes.changeOf('U1', 'AP')).toMatchObject({ amount: 0, factor: 0.5, tokens: [{ kind: 'MUL', factor: 0.5 }] });
    now = 200;
    changes.noteDecay('U1', 50, 11, 5);
    changes.observe(3, [plate(60, 0, 0, 2)]); // 減衰で 11 → 5、被弾で 5 → 2
    expect(changes.changeOf('U1', 'AP')).toMatchObject({
      amount: -3,
      factor: 0.25,
      tokens: [{ kind: 'MUL', factor: 0.25 }, { kind: 'ADD', amount: -3 }],
    });
  });

  it('［減衰の示し方］減衰の前に起きた増減は、掛ける数の前に置く', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(1, [plate(60, 0, 0, 26)]);
    changes.noteDecay('U1', 100, 50, 0); // 展開で 26 → 50、減衰で 50 → 0
    changes.observe(2, [plate(60, 0, 0, 0)]);
    expect(changes.changeOf('U1', 'AP')?.tokens).toEqual([
      { kind: 'ADD', amount: 24 },
      { kind: 'MUL', factor: 0 },
    ]);
  });

  it('［上書きの示し方］体勢の展開は `=` と展開AP で示し、前の一片を捨てる', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(1, [plate(60, 0, 0, 26)]);
    changes.noteDecay('U1', 50, 26, 13);
    changes.noteSet({ unitId: 'U1', key: 'AP', before: 13, after: 37, base: null, rateCenti: null });
    changes.observe(2, [plate(60, 0, 0, 37)]);
    expect(tokensOf(changes, 'AP')).toEqual([{ kind: 'SET', label: '=37' }]);
    expect(changes.changeOf('U1', 'AP')?.down).toBe(false);
  });

  it('［上書きの示し方］心気の PP 充填は式で示し、充填の前のコストは捨て、後の減りは並べる', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(1, [plate(60, 3, 3)]);
    changes.noteSet({ unitId: 'U1', key: 'PP', before: 1, after: 4, base: 6, rateCenti: 67 }); // コストで 3 → 1、充填で 1 → 4
    changes.observe(2, [plate(60, 6, 2)]); // 充填の後に 2 を削られた
    expect(tokensOf(changes, 'PP')).toEqual([
      { kind: 'SET', label: '=VP\u00d70.67' },
      { kind: 'ADD', amount: -2 },
    ]);
  });

  it('［上書きの示し方］防御力は AP と防御効率の式で示す', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(1, [plate(60, 0, 0, 26, 26)]);
    changes.observe(2, [plate(60, 0, 0, 26, 52, 200)]); // 体勢の発生中：効率 2.00
    expect(tokensOf(changes, 'DEF')).toEqual([{ kind: 'SET', label: '=AP\u00d72' }]);
    changes.observe(3, [plate(60, 0, 0, 26, 0, 0)]); // 重撃の溜め：効率 0
    expect(tokensOf(changes, 'DEF')).toEqual([{ kind: 'SET', label: '=AP\u00d70' }]);
    expect(changes.changeOf('U1', 'DEF')?.down).toBe(true);
  });

  it('［減衰の示し方］時間を戻したときは控えた減衰も捨てる', () => {
    const changes = new ValueChanges(() => 0);
    changes.observe(5, [plate(60, 0, 0, 20)]);
    changes.noteDecay('U1', 50, 20, 10);
    changes.observe(3, [plate(60, 0, 0, 10)]);
    changes.observe(4, [plate(60, 0, 0, 10)]);
    expect(changes.changeOf('U1', 'AP')).toBeNull();
  });
});
