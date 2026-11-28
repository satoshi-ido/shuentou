import { describe, expect, it } from 'vitest';
import type { BattleCue } from '../../src/engine/cue.js';
import { simulateTimeline } from '../../src/engine/timeline.js';
import { detectWatchEdges, evaluateActionWatch, syncWatchKeys } from '../../src/engine/watch.js';
import { actionOf, createDuel, findUnit, martialAction, NO_SUMMON_DEPS, setStartup } from '../ai/fixtures.js';

// [M-DATA-AUDIO-CUE] バトルの遷移に伴う cue は実際に進めた遷移でのみ発火し、監視条件の判定・未来予測が
// ステートの写しを進めた遷移では発火しない（写しの中の命中が演出とやられの画を繰り返し呼んでいた）。
describe('写しの遷移では発火契機を通知しない', () => {
  function threatened() {
    const SLOW = martialAction('HERO_SLOW', { atk: 10, dmg_hp: 100, step_startup: 10, step_recovery: 5 });
    const STRIKE = martialAction('FOE_STRIKE', { atk: 10, dmg_hp: 100, step_startup: 20, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW], enemyMaxHp: 40, enemyActs: [STRIKE] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    setStartup(enemy, 'FOE_STRIKE', 15); // 敵の武技の発生中（残り5）。写しを進めると主人公へ着弾する
    return { state, hero };
  }

  it('監視条件の判定（evaluateActionWatch・detectWatchEdges）は受け口を呼ばない', () => {
    const { state, hero } = threatened();
    const cues: BattleCue[] = [];
    const deps = { ...NO_SUMMON_DEPS, onCue: (cue: BattleCue) => cues.push(cue) };
    evaluateActionWatch(state, hero, actionOf(hero, 'HERO_SLOW'), deps);
    detectWatchEdges(state, deps);
    expect(cues).toEqual([]);
  });

  it('未来予測タイムラインは受け口を呼ばない', () => {
    const { state } = threatened();
    const cues: BattleCue[] = [];
    simulateTimeline(state, 40, { ...NO_SUMMON_DEPS, onCue: (cue: BattleCue) => cues.push(cue) });
    expect(cues).toEqual([]);
  });
});
