import { describe, expect, it } from 'vitest';
import { resolveMind } from '../../src/engine/resolve/mind.js';
import { actionOf, createDuel, findUnit, makeAction } from '../ai/fixtures.js';

// [M-RESOLVE-MIND]#4 現在PPを引き上げたときだけ、直近の充填PP（[M-STATE-UNIT] charged_pp）も同じ値にする。
describe('心気の解決と直近の充填PP', () => {
  it('引き上げた値を控え、据え置いたときと支払ったときは変えない', () => {
    const mind = makeAction('MIND', { gain_vp: 4, charge_pp: 100 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [mind], enemyMaxHp: 40, enemyActs: [] });
    const hero = findUnit(state, 'MINE');
    expect(hero.charged_pp).toBe(0);
    resolveMind(state.units, hero, actionOf(hero, 'MIND'));
    expect([hero.pp, hero.charged_pp]).toEqual([4, 4]);
    hero.pp = 1;
    expect(hero.charged_pp).toBe(4);
    hero.pp = 20; // 目標PP 8 を上回るため据え置く
    resolveMind(state.units, hero, actionOf(hero, 'MIND'));
    expect([hero.pp, hero.charged_pp]).toEqual([20, 4]);
  });
});
