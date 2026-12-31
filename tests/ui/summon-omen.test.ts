// [M-UI-HUD]「召喚の前触れ」

import { describe, expect, it } from 'vitest';
import { summonOmensOf } from '../../src/ui/view/summon-omen.js';
import { createDuel, findUnit, makeAction, placeUnit, setRecovery, setStartup } from '../ai/fixtures.js';

const HP: Record<string, number> = { SMALL: 35, HOOK: 165, BIG: 220 };
const maxHpOf = (id: string): number => HP[id] ?? 0;
const summon = (id: string, params: Parameters<typeof makeAction>[1]) => makeAction(`SUMMON_${id}`, { summon_id: id, step_startup: 0, ...params });
const BIG = summon('BIG', { cost_vp: 6 });
const HOOK = summon('HOOK', { cost_vp: 3, cost_pp: 7 });
const BREATH = makeAction('BREATH', { gain_vp: 3, charge_pp: 200, cost_hp: 5, step_thought: 85, step_startup: 6 });

function scene(vp: number, pp: number, acts = [BIG, HOOK, BREATH], mateHp: number | null = 29) {
  const state = createDuel({ heroMaxHp: 60, heroActs: [], enemyMaxHp: 90, enemyActs: acts });
  const foe = findUnit(state, 'FOE');
  foe.vp = vp;
  foe.pp = pp;
  if (mateHp !== null) {
    placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: foe.pos_idx === 2 ? 3 : 2, maxHp: 35, acts: [], counter: { instance_id_seq: 90 } }).hp = mateHp;
  }
  return { state, foe };
}

describe('[M-UI-HUD]「召喚の前触れ」', () => {
  it('今の値で払えるときは、もう召喚できると示す', () => {
    const { state, foe } = scene(6, 0);
    expect(summonOmensOf(state, maxHpOf)).toEqual([
      { posIdx: foe.pos_idx === 2 ? 3 : 2, stage: 'READY', busy: false, creatureIds: ['BIG'], hpBefore: 29, hpAfter: 220 },
    ]);
  });

  it('次の心気の後に払えるときは、候補をすべて示し、元の値を変えない', () => {
    const { state, foe } = scene(3, 0);
    expect(summonOmensOf(state, maxHpOf)).toMatchObject([{ stage: 'NEAR', creatureIds: ['BIG', 'HOOK'], hpAfter: null }]);
    expect([foe.vp, foe.pp, foe.hp]).toEqual([3, 0, 90]);
  });

  it('心気を1回出しても払えない、または心気を出せないときは示さない', () => {
    expect(summonOmensOf(scene(1, 0, [BIG, BREATH]).state, maxHpOf)).toEqual([]);
    const { state, foe } = scene(3, 0);
    foe.hp = 5; // 心気のHPコストを払うと倒れる
    expect(summonOmensOf(state, maxHpOf)).toEqual([]);
  });

  it('発生中の心気は、コストを二重に引かずに後の値を求める', () => {
    const { state, foe } = scene(3, 0);
    foe.hp = 5;
    setStartup(foe, 'BREATH', 2);
    expect(summonOmensOf(state, maxHpOf)).toMatchObject([{ stage: 'NEAR', busy: true }]);
  });

  it('硬直中でも、手が空けば払えるなら示す', () => {
    const { state, foe } = scene(6, 0);
    setRecovery(foe, 'BREATH', 80, 1);
    expect(summonOmensOf(state, maxHpOf)).toMatchObject([{ stage: 'READY', busy: true }]);
  });

  it('いる仮身の現在HPを超えない仮身と、使い切った召喚は示さない', () => {
    expect(summonOmensOf(scene(6, 0, [summon('SMALL', {})], 35).state, maxHpOf)).toEqual([]);
    const { state, foe } = scene(6, 0, [BIG]);
    foe.acts[0]!.uses_left = 0;
    expect(summonOmensOf(state, maxHpOf)).toEqual([]);
  });

  it('仮身がいなければ、現れる仮身の最大HPだけを持つ', () => {
    expect(summonOmensOf(scene(6, 0, [BIG], null).state, maxHpOf)).toMatchObject([{ hpBefore: null, hpAfter: 220 }]);
  });
});
