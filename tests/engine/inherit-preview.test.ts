// [M-INHERIT-MERGE]［UI要件］確定前のプレビュー：統合後の実効値と改善項目。

import { describe, expect, it } from 'vitest';
import { previewInherit } from '../../src/engine/progress/inherit.js';
import { applyInherit } from '../../src/engine/progress/inherit.js';
import { inheritPool } from '../../src/engine/progress/inherit.js';
import { newGameSession } from '../../src/engine/game/save.js';
import { createContext, MASTERS, playBattle } from './game-fixtures.js';
import type { RunState } from '../../src/engine/run/state.js';

function intermissionRun(): RunState {
  const ctx = createContext({ saves: [] });
  const session = newGameSession(ctx);
  playBattle(session, ctx); // 1-01 を突破して継承の段へ
  return session.data.run;
}

describe('[M-INHERIT-MERGE] 継承プレビュー', () => {
  it('ステートを変更せず、新規スロットと統合を区別する', () => {
    const run = intermissionRun();
    const attendantId = run.party[0]?.attendant_id;
    expect(attendantId).toBeDefined();
    const target = inheritPool(run, MASTERS).find((entry) => entry.kind === 'ACTION');
    expect(target).toBeDefined();

    const before = JSON.stringify(run);
    const first = previewInherit(run, MASTERS, attendantId!, target!);
    expect(JSON.stringify(run)).toBe(before); // 見込みの算出はステートを変更しない
    expect(['NEW_SLOT', 'MERGE']).toContain(first.kind);

    applyInherit(run, MASTERS, attendantId!, target!);
    // 同一のプール項目を重ねた場合は統合になる（改善項目は0件でもよい）。
    const second = previewInherit(run, MASTERS, attendantId!, target!);
    expect(second.kind).toBe('MERGE');
    if (second.kind === 'MERGE') {
      const slot = run.hero_acts.find((action) => action.master_ref === second.classId);
      expect(second.usesInitial).toBeGreaterThanOrEqual(slot?.uses_initial ?? 0);
    }
  });

  it('最大HP加算は加算後の最大HPを示す', () => {
    const run = intermissionRun();
    const attendantId = run.party[0]?.attendant_id;
    const target = inheritPool(run, MASTERS).find((entry) => entry.kind === 'MAX_HP');
    if (attendantId === undefined || target === undefined) {
      return; // 当該シーンに最大HP加算が無い場合
    }
    const preview = previewInherit(run, MASTERS, attendantId, target);
    expect(preview.kind).toBe('MAX_HP');
    if (preview.kind === 'MAX_HP') {
      expect(preview.maxHpAfter).toBe(preview.maxHpBefore + preview.add);
      expect(preview.add).toBeGreaterThan(0);
    }
  });
});

describe('[M-DATA-INSTANTIATE] 従者特性係数による改善', () => {
  it('係数で基礎値から改善した項目を、統合の有無によらず列挙する', () => {
    const run = intermissionRun();
    // リナ（ATTENDANT_01）は usesRate 4.50。継承するどのアクションも使用回数が増える。
    const rina = run.party.find((slot) => slot.attendant_id === 'ATTENDANT_01')?.attendant_id;
    expect(rina).toBeDefined();
    const targets = inheritPool(run, MASTERS).filter((entry) => entry.kind === 'ACTION');
    expect(targets.length).toBeGreaterThan(1);
    for (const target of targets) {
      const preview = previewInherit(run, MASTERS, rina!, target);
      if (preview.kind === 'VANISH') {
        continue;
      }
      expect(preview.boosted).toContain('uses'); // 新規スロット・統合のいずれでも強調の対象
    }
  });
});
describe('[M-DATA-ATTENDANTS] マルディスの付与の係数', () => {
  const GIVING = ['give_buff', 'give_debuff', 'give_slip', 'give_seal'] as const;
  const givingAct = (key: (typeof GIVING)[number]): string =>
    Object.values(MASTERS.enemies)
      .flatMap((enemy) => enemy.acts)
      .find((id) => {
        const record = MASTERS.actions[id]!;
        const value = record.params[key];
        return record.inheritable && (typeof value === 'number' ? value > 0 : Object.keys(value).length > 0);
      })!;

  it('強化・弱化・灼け・封印を1.5倍とし、改善した項目に数える', () => {
    for (const key of GIVING) {
      const classId = givingAct(key);
      const base = MASTERS.actions[classId]!.params[key];
      const result = previewInherit(intermissionRun(), MASTERS, 'ATTENDANT_15', { kind: 'ACTION', class_id: classId });
      if (result.kind !== 'NEW_SLOT') {
        throw new Error(result.kind);
      }
      expect(result.boosted).toContain(key);
      expect(result.params[key]).toEqual(
        typeof base === 'number' ? Math.round(base * 1.5) : Object.fromEntries(Object.entries(base).map(([id, value]) => [id, Math.round(value * 1.5)])),
      );
    }
  });

  it('灼けと封印は、継承の順によらず大きい値に統合する', () => {
    for (const key of ['give_slip', 'give_seal'] as const) {
      const target = { kind: 'ACTION', class_id: givingAct(key) } as const;
      const base = MASTERS.actions[target.class_id]!.params[key];
      for (const order of [
        ['ATTENDANT_15', 'ATTENDANT_14'],
        ['ATTENDANT_14', 'ATTENDANT_15'],
      ]) {
        const run = intermissionRun();
        run.party = order.map((attendant_id) => ({ ...run.party[0]!, attendant_id, inherit_state: 'UNUSED' }));
        for (const id of order) {
          applyInherit(run, MASTERS, id, target);
        }
        expect(run.hero_acts.find((action) => action.master_ref === target.class_id)?.base_params[key]).toBe(Math.round(base * 1.5));
      }
    }
  });
});

// [M-BASE-USES]「0.15回（残滓）」は、継承経路で従者01リナの usesRate ×4.50 を乗じたときにのみ
// 1 回となる閾値として定める（0.675→1）。他の従者（×3.00）では 0.45→0 となり消滅する。
// 本検査は [M-END-SACRAMENT-PARAMS]#1・#2 の分岐がこの閾値に依存するため置く。
describe('[M-BASE-USES] 0.15回（残滓）の閾値', () => {
  const remnant = { kind: 'ACTION', class_id: 'ACT_REMNANT' } as const;

  it('リナ（usesRate ×4.50）では実効初期使用回数1となる', () => {
    const run = intermissionRun();
    const preview = previewInherit(run, MASTERS, 'ATTENDANT_01', remnant);
    expect(preview.kind).toBe('NEW_SLOT');
    if (preview.kind === 'NEW_SLOT') {
      expect(preview.usesInitial).toBe(1);
    }
  });

  it('他の従者（usesRate ×3.00）では消滅する', () => {
    const run = intermissionRun();
    expect(previewInherit(run, MASTERS, 'ATTENDANT_02', remnant).kind).toBe('VANISH');
  });
});
