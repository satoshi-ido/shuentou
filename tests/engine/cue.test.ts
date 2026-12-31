// [M-DATA-AUDIO-CUE] 発火契機の通知：ACTION_TRIGGER（統合解決パイプライン Step 1 直前）と
// HIT / MISS（[M-RESOLVE-MARTIAL]#3 命中判定の確定時）。

import { describe, expect, it } from 'vitest';
import type { ActionCue, BattleCue } from '../../src/engine/cue.js';
import { advanceStep } from '../../src/engine/pipeline/step.js';
import { runInstant } from '../../src/engine/pipeline/instant.js';
import type { Decision } from '../../src/engine/decision.js';
import type { Unit } from '../../src/engine/types.js';
import { createDuel, findUnit, makeAction, martialAction, NO_SUMMON_DEPS, setStartup } from '../ai/fixtures.js';

const HIT = martialAction('HERO_HIT', { atk: 30, dmg_hp: 100, step_startup: 1, step_recovery: 5 });
const WEAK = martialAction('HERO_WEAK', { atk: 0, dmg_hp: 100, step_startup: 1, step_recovery: 5 });
const MIND = makeAction('HERO_MIND', { gain_vp: 3, charge_pp: 100, step_startup: 0, step_recovery: 0 });
const FOE_MIND = makeAction('FOE_MIND', { gain_vp: 3, charge_pp: 100, step_startup: 5, step_recovery: 5 });

const DECAYING = martialAction('HERO_DECAY', { atk: 0, dmg_hp: 100, step_startup: 1, step_recovery: 5, decay_ap: 50 });

const GUARD = makeAction('HERO_GUARD', { deploy_ap: 26, step_startup: 1, step_recovery: 5 });
const CHARGE = makeAction('HERO_CHARGE', { gain_vp: 3, charge_pp: 100, step_startup: 1, step_recovery: 5 });

const pass = (): Decision => ({ kind: 'PASS' });

function collect(): { sink: (cue: BattleCue) => void; cues: BattleCue[] } {
  const cues: BattleCue[] = [];
  return { sink: (cue) => cues.push(cue), cues };
}

describe('[M-UI-HUD]「減衰の示し方」AP_DECAY の通知', () => {
  it('着地で AP が減衰すると、減衰率と前後の AP を通知する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [DECAYING], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    state.step = 5;
    setStartup(hero, 'HERO_DECAY', 1);
    advanceStep(state, pass, NO_SUMMON_DEPS); // 発動して硬直に入る
    hero.ap = 23;
    const { sink, cues } = collect();
    for (let i = 0; i < 10 && !cues.some((cue) => cue.kind === 'AP_DECAY'); i += 1) {
      advanceStep(state, pass, { ...NO_SUMMON_DEPS, onCue: sink });
    }
    const decay = cues.find((cue) => cue.kind === 'AP_DECAY');
    expect(decay).toMatchObject({ kind: 'AP_DECAY', unitId: hero.unit_id, rateCenti: 50, apBefore: 23, apAfter: 11 });
    expect(hero.ap).toBeLessThan(23);
  });

  it('AP が 0 のときは通知しない', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [DECAYING], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    state.step = 5;
    setStartup(hero, 'HERO_DECAY', 1);
    hero.ap = 0;
    const { sink, cues } = collect();
    for (let i = 0; i < 10; i += 1) {
      advanceStep(state, pass, { ...NO_SUMMON_DEPS, onCue: sink });
    }
    expect(cues.some((cue) => cue.kind === 'AP_DECAY')).toBe(false);
  });
});

describe('[M-UI-HUD]「上書きの示し方」VALUE_SET の通知', () => {
  function runUntilSet(classId: string, acts: ReturnType<typeof makeAction>[], prepare: (hero: ReturnType<typeof findUnit>) => void) {
    const state = createDuel({ heroMaxHp: 60, heroActs: acts, enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    state.step = 5;
    prepare(hero);
    setStartup(hero, classId, 1);
    const { sink, cues } = collect();
    for (let i = 0; i < 5 && !cues.some((cue) => cue.kind === 'VALUE_SET'); i += 1) {
      advanceStep(state, pass, { ...NO_SUMMON_DEPS, onCue: sink });
    }
    return { hero, set: cues.find((cue) => cue.kind === 'VALUE_SET') };
  }

  it('体勢の展開は、上書きした AP の前後を通知する（式の元は持たない）', () => {
    const { hero, set } = runUntilSet('HERO_GUARD', [GUARD], (unit) => {
      unit.ap = 7;
    });
    expect(set).toMatchObject({ kind: 'VALUE_SET', unitId: hero.unit_id, key: 'AP', before: 7, after: 26, base: null, rateCenti: null });
  });

  it('心気の PP 充填は、加算後VP と充填効率を添えて通知する', () => {
    const { hero, set } = runUntilSet('HERO_CHARGE', [CHARGE], (unit) => {
      unit.vp = 3;
      unit.pp = 1;
    });
    expect(set).toMatchObject({ kind: 'VALUE_SET', unitId: hero.unit_id, key: 'PP', before: 1, after: 6, base: 6, rateCenti: 100 });
  });

  it('PP が目標以上のときは、充填しないため通知しない', () => {
    const { set } = runUntilSet('HERO_CHARGE', [CHARGE], (unit) => {
      unit.vp = 0;
      unit.pp = 9;
    });
    expect(set).toBeUndefined();
  });
});

describe('[M-DATA-AUDIO-CUE] 発火契機の通知', () => {
  it('通常アクションの発動で ACTION_TRIGGER、武技の命中で HIT を通知する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [HIT], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    enemy.ap = 0; // 実効防御力0：攻撃力30は命中する
    state.step = 5; // ステップ0は《処理1》〜《処理7》を行わない
    setStartup(hero, 'HERO_HIT', 1); // 次のステップで発動
    const { sink, cues } = collect();
    advanceStep(state, pass, { ...NO_SUMMON_DEPS, onCue: sink });
    expect(cues.map((cue) => [cue.kind, cue.unitId, (cue as ActionCue).classId])).toEqual([
      ['ACTION_TRIGGER', hero.unit_id, 'HERO_HIT'],
      ['HIT', enemy.unit_id, 'HERO_HIT'],
    ]);
    expect(cues[1].posIdx).toBe(enemy.pos_idx);
  });

  it('回避された武技は MISS を通知する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [WEAK], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    enemy.ap = 40; // 実効防御力40 > 攻撃力0
    state.step = 5; // ステップ0は《処理1》〜《処理7》を行わない
    setStartup(hero, 'HERO_WEAK', 1);
    const { sink, cues } = collect();
    advanceStep(state, pass, { ...NO_SUMMON_DEPS, onCue: sink });
    expect(cues.map((cue) => cue.kind)).toEqual(['ACTION_TRIGGER', 'MISS']);
    expect(cues[1]).toMatchObject({ atk: 0, defense: 40 }); // [M-UI-HUD]「防がれた理由」判定で比べた値
  });

  it('即時型アクションも発動時に通知する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    const { sink, cues } = collect();
    runInstant(state, hero, hero.acts[0], { ...NO_SUMMON_DEPS, onCue: sink });
    // 心気の PP 充填の上書き（VALUE_SET）は演出のみの通知であり、発動の通知の後に続く。
    expect(cues.map((cue) => [cue.kind, (cue as ActionCue).classId])).toEqual([
      ['ACTION_TRIGGER', 'HERO_MIND'],
      ['VALUE_SET', undefined],
    ]);
  });

  it('［命中の示し方］HIT に与えたHPダメージ・対象の最大HP・スタンの有無を添え、即時型でもスタンを伝える', () => {
    const STUN = martialAction('HERO_STUN', { atk: 30, dmg_hp: 100, stun: true, step_startup: 0, step_recovery: 0 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [STUN, HIT], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    enemy.ap = 0;
    const { sink, cues } = collect();
    runInstant(state, hero, hero.acts[0], { ...NO_SUMMON_DEPS, onCue: sink }); // 即時型（必要発生0）
    const hit = cues.find((cue) => cue.kind === 'HIT') as ActionCue;
    expect(hit).toMatchObject({ dmgHp: 60 - enemy.hp, maxHp: 60, stunned: true });
    expect(hit.dmgHp).toBeGreaterThan(0);

    // スタンを持たない武技の命中は stunned を偽とする（通常アクション）
    const plain = createDuel({ heroMaxHp: 60, heroActs: [HIT], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    const plainHero = findUnit(plain, 'MINE');
    findUnit(plain, 'FOE').ap = 0;
    plain.step = 5;
    setStartup(plainHero, 'HERO_HIT', 1);
    const second = collect();
    advanceStep(plain, pass, { ...NO_SUMMON_DEPS, onCue: second.sink });
    expect(second.cues.find((cue) => cue.kind === 'HIT')).toMatchObject({ stunned: false, maxHp: 60 });
    // MISS には添えない
    expect(cues.every((cue) => cue.kind === 'HIT' || (cue as ActionCue).dmgHp === undefined)).toBe(true);
  });

  it('［被弾のやられ］スタンが効くときに限り、命中した時点の状態を添える', () => {
    const STUN = martialAction('HERO_STUN', { atk: 30, dmg_hp: 100, stun: true, step_startup: 0, step_recovery: 0 });
    const stateOf = (prepare: (enemy: Unit) => void) => {
      const state = createDuel({ heroMaxHp: 60, heroActs: [STUN], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
      const hero = findUnit(state, 'MINE');
      const enemy = findUnit(state, 'FOE');
      enemy.ap = 0;
      prepare(enemy);
      const { sink, cues } = collect();
      runInstant(state, hero, hero.acts[0], { ...NO_SUMMON_DEPS, onCue: sink });
      return cues.find((cue) => cue.kind === 'HIT') as ActionCue;
    };
    expect(stateOf((enemy) => (enemy.elapsed_thought = 3)).stunnedState).toBe('THOUGHT');
    expect(stateOf((enemy) => (enemy.elapsed_thought = 0)).stunnedState).toBeUndefined(); // 失う思考が無い
    expect(stateOf((enemy) => setStartup(enemy, 'FOE_MIND', 1)).stunnedState).toBe('STARTUP');
    // 硬直中と撃破では効かない。命中そのものは stunned で伝える
    const recovering = stateOf((enemy) => (enemy.state = 'RECOVERY'));
    expect(recovering.stunnedState).toBeUndefined();
    expect(recovering.stunned).toBe(true);
    const dying = stateOf((enemy) => {
      enemy.elapsed_thought = 3;
      enemy.hp = 1;
    });
    expect(dying.stunnedState).toBeUndefined();
  });

  it('受け口を与えない展開では通知しない（探索・未来予測）', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [HIT], enemyMaxHp: 60, enemyActs: [FOE_MIND] });
    state.step = 5;
    setStartup(findUnit(state, 'MINE'), 'HERO_HIT', 1);
    expect(() => advanceStep(state, pass, NO_SUMMON_DEPS)).not.toThrow();
  });
});
