// [M-UI-HUD]「値の変化の示し方」値の増減の記録。
import { describe, expect, it } from 'vitest';
import { DEFENSE_DROP_MS, ValueChanges } from '../../src/ui/dom/value-change.js';
import type { PlateView } from '../../src/ui/view/battle-view.js';

function plate(hp: number, vp = 0, pp = 0, ap = 0, defense = 0, defenseEfficiencyCenti = 100): PlateView {
  return { unitId: 'U1', hpValue: hp, vp, pp, ap, defense, defenseEfficiencyCenti } as unknown as PlateView;
}

const tokensOf = (changes: ValueChanges, key: 'HP' | 'VP' | 'PP' | 'AP' | 'DEF') => changes.changeOf('U1', key)?.tokens;

describe('ValueChanges', () => {
  it('[M-UI-HUD]「召喚による置き換え」傷ついた仮身が別の仮身に替わったとき、前後のHPを示す', () => {
    const body = (unitId: string, hpValue: number): PlateView => ({ ...plate(hpValue), unitId, hpMax: 22, hp: `${hpValue} / 22`, side: 'FOE', isCreature: true, isMaster: false });
    const renewed = (before: PlateView, felled = false) => {
      const changes = new ValueChanges(() => 0);
      changes.observe(1, [before]);
      if (felled) {
        changes.noteFallen(before.unitId, 2);
      }
      changes.observe(2, [body('U2', 22)]);
      return changes.changeOf('U2', 'HP')?.tokens;
    };
    expect(renewed(body('U1', 12))).toEqual([{ kind: 'RENEW', from: 12, to: 22 }]);
    expect(renewed(body('U1', 22))).toBeUndefined();
    expect(renewed(body('U1', 12), true)).toBeUndefined(); // 倒れた後に新たに現れた
    expect(renewed({ ...body('U1', 12), side: 'MINE' })).toBeUndefined();
  });

  it('[M-UI-HUD]「倒れたとき」HP 0 の名札と最後の減りを残し、仮身は短く、マスターは戻すまで示す', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    const unit = (unitId: string, isMaster: boolean): PlateView => ({ ...plate(12), unitId, isMaster, hp: '12 / 60', thought: 0, running: null }) as unknown as PlateView;
    changes.observe(5, [unit('U1', true), unit('U2', false)]);
    changes.noteFallen('U1', 2);
    changes.noteFallen('U2', 3);
    changes.observe(6, []);
    expect(changes.fallenAt(2)).toMatchObject({ plate: { hp: '0 / 60', hpValue: 0 }, fadeMs: null });
    expect(changes.fallenAt(3)).toMatchObject({ plate: { hp: '0 / 60' }, fadeMs: 0 });
    expect(tokensOf(changes, 'HP')).toEqual([{ kind: 'ADD', amount: -12 }]);
    now = 900;
    expect(changes.fallenAt(2)).not.toBeNull();
    expect(changes.fallenAt(3)).toBeNull();
    changes.observe(4, [unit('U1', true)]); // 時間を戻したら消す
    expect(changes.fallenAt(2)).toBeNull();
  });

  it('[M-UI-HUD]「発生の失われ方」中断の通知で直前の発生の経過を示し、短い溜めでは示さない', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    const winding = (elapsed: number): PlateView =>
      ({ ...plate(60), thought: 0, running: { phase: 'STARTUP', elapsed, required: 154 } }) as unknown as PlateView;
    changes.observe(151, [winding(151)]);
    changes.noteStartupLost('U1');
    expect(changes.startupLossOf('U1')).toEqual({ amount: 151, required: 154, elapsedMs: 0 });
    now = 900;
    expect(changes.startupLossOf('U1')).toBeNull();
    changes.observe(160, [winding(9)]);
    changes.noteStartupLost('U1');
    expect(changes.startupLossOf('U1')).toBeNull();
  });

  it('[M-UI-HUD]「蓄積の失われ方」スタンの通知で直前の蓄積を示し、少ない蓄積・時間を戻した描画では示さない', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    const thinking = (thought: number): PlateView => ({ ...plate(60), thought, running: null }) as PlateView;
    changes.observe(212, [thinking(212)]);
    changes.noteThoughtLost('U1');
    changes.observe(213, [thinking(0)]);
    expect(changes.thoughtLossOf('U1')).toEqual({ amount: 212, elapsedMs: 0 });
    now = 900;
    expect(changes.thoughtLossOf('U1')).toBeNull();
    changes.observe(218, [thinking(5)]);
    changes.noteThoughtLost('U1');
    expect(changes.thoughtLossOf('U1')).toBeNull();
    changes.observe(300, [thinking(80)]);
    changes.noteThoughtLost('U1');
    changes.observe(250, [thinking(30)]);
    expect(changes.thoughtLossOf('U1')).toBeNull();
  });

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

  it('［壁が減ったとき］APが減って下がった防御力は、前後の値で長めに示す', () => {
    let now = 0;
    const changes = new ValueChanges(() => now);
    changes.observe(1, [plate(60, 0, 0, 26, 52, 200)]);
    changes.observe(2, [plate(60, 0, 0, 13, 13)]); // 着地の減衰と効率の戻り
    expect(tokensOf(changes, 'DEF')).toEqual([{ kind: 'DROP', from: 52, to: 13 }]);
    now = 1000;
    changes.observe(3, [plate(60, 0, 0, 6, 6)]); // 示している間に続けて減る
    expect(tokensOf(changes, 'DEF')).toEqual([{ kind: 'DROP', from: 52, to: 6 }]);
    now = 1000 + DEFENSE_DROP_MS;
    expect(changes.changeOf('U1', 'DEF')).toBeNull();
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
