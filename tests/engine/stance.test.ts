import { describe, expect, it } from 'vitest';
import { resolveStance } from '../../src/engine/resolve/stance.js';
import { actionOf, createDuel, findUnit, makeAction } from '../ai/fixtures.js';

// [M-RESOLVE-STANCE]「現在APの上書き」直近の展開AP（[M-STATE-UNIT] deployed_ap）も同じ値で上書きする。
describe('体勢の解決と直近の展開AP', () => {
  it('現在APと直近の展開APを展開AP実効値で上書きし、下回る場合も上書きする', () => {
    const big = makeAction('GUARD_BIG', { deploy_ap: 30 });
    const small = makeAction('GUARD_SMALL', { deploy_ap: 12 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [big, small], enemyMaxHp: 40, enemyActs: [] });
    const hero = findUnit(state, 'MINE');
    expect(hero.deployed_ap).toBe(0);

    resolveStance(state.units, hero, actionOf(hero, 'GUARD_BIG'));
    expect([hero.ap, hero.deployed_ap]).toEqual([30, 30]);

    hero.ap = 9; // 着地の減衰や被弾で削れても、直近の展開APは残る
    resolveStance(state.units, hero, actionOf(hero, 'GUARD_SMALL'));
    expect([hero.ap, hero.deployed_ap]).toEqual([12, 12]);
  });
});
