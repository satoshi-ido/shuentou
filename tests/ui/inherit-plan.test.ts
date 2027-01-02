// [M-INHERIT-POOL]［継承の予定とまとめての確定］

import { describe, expect, it } from 'vitest';
import { applyInherit, inheritPool, type InheritPick, type InheritTarget } from '../../src/engine/progress/inherit.js';
import { confirmInherits } from '../../src/engine/game/intermission.js';
import { undo } from '../../src/engine/game/rewind.js';
import { newGameSession } from '../../src/engine/game/save.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import type { RunState } from '../../src/engine/run/state.js';
import { createContext, MASTERS, playBattle } from '../engine/game-fixtures.js';
import { changedRows, nextUnplanned, plannedPicks, projectPicks, sameTarget } from '../../src/ui/view/inherit-plan.js';
import { intermissionUndoOf } from '../../src/ui/view/undo-view.js';
import { heroView } from '../../src/ui/view/intermission-view.js';
import { HERO_MAX_HP_CHANGE } from '../../src/ui/view/screen-view.js';

const IDS = ['ATTENDANT_01', 'ATTENDANT_02', 'ATTENDANT_03'] as const;

// 1-01 を制した継承の段に、従者を3人そろえる。
function setup(): { session: GameSession; ctx: GameContext; run: RunState } {
  const ctx = createContext({ saves: [] });
  const session = newGameSession(ctx);
  playBattle(session, ctx);
  session.data.run.party = IDS.map((attendant_id) => ({ attendant_id, inherit_state: 'UNUSED' as const }));
  return { session, ctx, run: session.data.run };
}

// 所持アクションの並びとインスタンスIDを除いた、能力の比較。
function strength(run: RunState): unknown {
  return {
    maxHp: run.hero_max_hp,
    acts: run.hero_acts
      .map(({ master_ref, base_params, uses_initial, uses_left }) => JSON.stringify([master_ref, base_params, uses_initial, uses_left]))
      .sort(),
  };
}

describe('[M-INHERIT-POOL]［継承の予定とまとめての確定］', () => {
  it('全員分を1回の確定操作とし、1人ずつ継承した結果と一致する。アンドゥ1回で全員分が戻る', () => {
    const { session, ctx, run } = setup();
    const pool = inheritPool(run, MASTERS);
    const picks: InheritPick[] = IDS.map((attendantId, index) => ({ attendantId, target: pool[index % pool.length]! }));
    const oneByOne = structuredClone(run);
    for (const pick of picks) {
      applyInherit(oneByOne, MASTERS, pick.attendantId, pick.target);
    }
    const before = strength(run);
    const depth = run.history_stack.length;
    confirmInherits(session, ctx, picks);
    expect(session.data.run.history_stack).toHaveLength(depth + 1);
    expect(session.data.run.party.every((slot) => slot.inherit_state === 'SPENT')).toBe(true);
    expect(strength(session.data.run)).toEqual(strength(oneByOne));
    undo(session, ctx);
    expect(strength(session.data.run)).toEqual(before);
    expect(session.data.run.party.every((slot) => slot.inherit_state === 'UNUSED')).toBe(true);
  });

  it('同じ継承先を重ねても、継承の順で能力が変わらない', () => {
    const { run } = setup();
    for (const target of inheritPool(run, MASTERS)) {
      const picks: InheritPick[] = IDS.map((attendantId) => ({ attendantId, target }));
      expect(strength(projectPicks(run, MASTERS, [...picks].reverse()))).toEqual(strength(projectPicks(run, MASTERS, picks)));
    }
  });

  it('予定の見込みは元のステートを変えず、変わる行を示す', () => {
    const { run } = setup();
    const before = JSON.stringify(run);
    const plan = new Map<string, InheritTarget>([['ATTENDANT_02', { kind: 'MAX_HP' }]]);
    const picks = plannedPicks(run, MASTERS, plan);
    expect(picks).toHaveLength(1);
    const after = projectPicks(run, MASTERS, picks);
    expect(JSON.stringify(run)).toBe(before);
    expect(changedRows(heroView(run, '', String), heroView(after, '', String))).toEqual([HERO_MAX_HP_CHANGE]);
  });

  it('重複した従者と空の指定を拒み、次の未選択の従者は先頭へ戻って探す', () => {
    const { session, ctx, run } = setup();
    const pick: InheritPick = { attendantId: 'ATTENDANT_01', target: { kind: 'MAX_HP' } };
    expect(() => confirmInherits(session, ctx, [])).toThrow();
    expect(() => confirmInherits(session, ctx, [pick, pick])).toThrow();
    const plan = new Map<string, InheritTarget>([['ATTENDANT_03', { kind: 'MAX_HP' }]]);
    expect(nextUnplanned(run, plan, 'ATTENDANT_03')).toBe('ATTENDANT_01');
    expect(nextUnplanned(run, new Map(IDS.map((id) => [id, pick.target])), 'ATTENDANT_01')).toBeNull();
    expect(sameTarget({ kind: 'MAX_HP' }, { kind: 'MAX_HP' })).toBe(true);
    expect(sameTarget(undefined, { kind: 'MAX_HP' })).toBe(false);
  });
});

describe('[M-REWIND-UNDO]「継承の場での示し方」', () => {
  it('継承の取消では枠の戻った従者を、供犠の取消では戻った従者と現在HPを挙げる', () => {
    const { session, ctx, run } = setup();
    confirmInherits(session, ctx, [{ attendantId: 'ATTENDANT_02', target: { kind: 'MAX_HP' } }]);
    const inherited = session.data.run;
    undo(session, ctx);
    expect(intermissionUndoOf(inherited, session.data.run)).toEqual({ slots: ['ATTENDANT_02'], returned: [], hp: false });

    const sacrificed: RunState = { ...run, hero_hp: run.hero_hp + 1, party: run.party.slice(1) };
    expect(intermissionUndoOf(sacrificed, run)).toEqual({ slots: [], returned: ['ATTENDANT_01'], hp: true });
  });
});
