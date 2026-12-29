import { describe, expect, it } from 'vitest';
import { activationRank, sortedActions } from '../../src/ui/view/sort.js';
import { createDuel, findUnit, makeAction } from '../ai/fixtures.js';

describe('[M-UI-SORT]「HPだけが足りない主人公の手」', () => {
  const READY = makeAction('READY', { atk: 5, step_thought: 30 });
  const WAITING = makeAction('WAITING', { atk: 5, step_thought: 300 });
  const SHORT_HP = makeAction('SHORT_HP', { gain_vp: 2, charge_pp: 100, cost_hp: 2 });
  const SHORT_BOTH = makeAction('SHORT_BOTH', { gain_vp: 2, charge_pp: 100, cost_hp: 2, step_thought: 300 });
  const SHORT_PP = makeAction('SHORT_PP', { atk: 5, cost_pp: 3 });
  const acts = [SHORT_PP, SHORT_BOTH, WAITING, SHORT_HP, READY];

  function order(side: 'MINE' | 'FOE', hp: number): string[] {
    const state = createDuel({ heroMaxHp: 60, heroActs: acts, enemyMaxHp: 60, enemyActs: acts });
    const unit = findUnit(state, side);
    unit.hp = hp;
    unit.elapsed_thought = 100;
    return sortedActions(state, unit).map((action) => action.master_ref);
  }

  it('実行できる手の後、思考を待つ手の前に置く。思考も足りない手は上げない', () => {
    expect(order('MINE', 2)).toEqual(['READY', 'SHORT_HP', 'WAITING', 'SHORT_PP', 'SHORT_BOTH']);
  });

  it('HPが足りているときと敵軍では、これまでの並びとする', () => {
    expect(order('MINE', 60)).toEqual(['SHORT_HP', 'READY', 'SHORT_BOTH', 'WAITING', 'SHORT_PP']);
    expect(order('FOE', 2)).toEqual(['READY', 'WAITING', 'SHORT_PP', 'SHORT_HP', 'SHORT_BOTH']);
  });

  it('発動可能性ランクは2のままで、実行できる手には数えない', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [SHORT_HP], enemyMaxHp: 60, enemyActs: [] });
    const hero = findUnit(state, 'MINE');
    hero.hp = 2;
    expect(activationRank(state, hero, hero.acts[0])).toBe(2);
  });
});
