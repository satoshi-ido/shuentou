// [A-BOOK-SEMANTICS] [A-BOOK-SCHEMA] [A-BOOK-TABLE] 定跡。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { BOOK_MASTERS } from '../../src/data/generated/book-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { HERO_INIT_ACTIONS, HERO_INIT_USES } from '../../src/data/generated/hero-init.js';
import type { BookMasterRecord } from '../../src/data/types.js';
import { executableActions, type DecisionProvider } from '../../src/engine/decision.js';
import { runInstant } from '../../src/engine/pipeline/instant.js';
import { advanceStep } from '../../src/engine/pipeline/step.js';
import { createScene } from '../../src/engine/setup.js';
import { lookupBook } from '../../src/ai/book.js';
import { createAiDecisionProvider } from '../../src/ai/decision.js';
import { defaultProfile } from '../../src/ai/profile.js';
import { decideActionDetailed } from '../../src/ai/search.js';
import { buildBookRecord } from '../../tools/genmaster/lib.js';
import { expandEnemyTemplate } from '../../tools/genmaster/templates.js';
import { ENEMIES } from '../../tools/genmaster/authoring/enemies.js';
import { createDuel, findUnit, makeAction, martialAction, moveUnit, NO_SUMMON_DEPS, placeUnit } from './fixtures.js';

const MIND = makeAction('FOE_MIND', { gain_vp: 3, charge_pp: 100, step_thought: 20, step_startup: 5, step_recovery: 5 });
const HIT = martialAction('FOE_HIT', { atk: 10, dmg_hp: 300, cost_pp: 2, step_startup: 5, step_recovery: 5 });
const WAIT = makeAction('HERO_WAIT', { gain_vp: 1, step_thought: 999 });

function book(...classIds: string[]): BookMasterRecord {
  return {
    book_id: 'B-99',
    steps: classIds.map((class_id) => ({ kind: 'FIXED', class_id, resolver: null, resolved_by_system: null, can_wait: true })),
  };
}

function duel(enemyActs = [MIND, HIT]) {
  const state = createDuel({ heroMaxHp: 60, heroActs: [WAIT], enemyMaxHp: 60, enemyActs });
  return { state, enemy: findUnit(state, 'FOE') };
}

describe('[A-BOOK-SEMANTICS] lookup の状態遷移', () => {
  it('成立する定跡手を返し book_index を進め、待機時経過思考を Null に戻す', () => {
    const { state, enemy } = duel();
    state.book_wait_elapsed = 3;
    enemy.elapsed_thought = 20;
    expect(lookupBook(state, enemy, book('FOE_MIND'))).toEqual({
      kind: 'MOVE',
      instanceId: enemy.acts[0].instance_id,
      progress: { book_index: 1, book_aborted: false, book_wait_elapsed: null },
    });
  });

  it('不成立だが待機可能なら PASS_MOVE とし、現在の経過思考を記録する', () => {
    const { state, enemy } = duel();
    enemy.elapsed_thought = 7;
    expect(lookupBook(state, enemy, book('FOE_MIND'))).toEqual({
      kind: 'PASS_MOVE',
      progress: { book_index: 0, book_aborted: false, book_wait_elapsed: 7 },
    });
  });

  it('打ち切り済み・全手消化済みは BOOK_MISS（据え置き）', () => {
    const { state, enemy } = duel();
    state.book_aborted = true;
    expect(lookupBook(state, enemy, book('FOE_MIND')).kind).toBe('BOOK_MISS');
    state.book_aborted = false;
    state.book_index = 1;
    expect(lookupBook(state, enemy, book('FOE_MIND'))).toEqual({
      kind: 'BOOK_MISS',
      progress: { book_index: 1, book_aborted: false, book_wait_elapsed: null },
    });
  });

  it('所持しない class_id、封印蓄積1.00以上は定跡を破棄する', () => {
    const { state, enemy } = duel();
    expect(lookupBook(state, enemy, book('ACT_UNKNOWN')).progress.book_aborted).toBe(true);
    enemy.acts[0].seal_accum = 100;
    expect(lookupBook(state, enemy, book('FOE_MIND')).progress.book_aborted).toBe(true);
  });

  it('PPコスト不足は心気を所持すれば待機し、所持しなければ破棄する', () => {
    const withMind = duel();
    expect(lookupBook(withMind.state, withMind.enemy, book('FOE_HIT')).kind).toBe('PASS_MOVE');
    const withoutMind = duel([HIT]);
    expect(lookupBook(withoutMind.state, withoutMind.enemy, book('FOE_HIT'))).toEqual({
      kind: 'BOOK_MISS',
      progress: { book_index: 0, book_aborted: true, book_wait_elapsed: null },
    });
  });

  it('待機中にスタンで経過思考が0へ戻った場合は破棄する（判定4）', () => {
    const { state, enemy } = duel();
    state.book_wait_elapsed = 12;
    enemy.elapsed_thought = 13;
    expect(lookupBook(state, enemy, book('FOE_MIND')).kind).toBe('PASS_MOVE');
    enemy.elapsed_thought = 0;
    expect(lookupBook(state, enemy, book('FOE_MIND')).progress.book_aborted).toBe(true);
  });

  it('敵陣営のクリーチャーの隊列交代で経過思考が0へ戻った場合は破棄しない（[M-RESOLVE-SWAP]#4）', () => {
    const SWAP = makeAction('FOE_SWAP', { is_swap: true, step_startup: 0, step_recovery: 0 });
    const { state, enemy } = duel();
    moveUnit(state, enemy, 3);
    const creature = placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 2, maxHp: 10, acts: [SWAP], counter: { instance_id_seq: 50 } });
    state.book_wait_elapsed = 12;
    enemy.elapsed_thought = 13;
    runInstant(state, creature, creature.acts[0], NO_SUMMON_DEPS);
    expect(enemy.elapsed_thought).toBe(0);
    expect(state.book_wait_elapsed).toBe(0);
    expect(lookupBook(state, enemy, book('FOE_MIND')).kind).toBe('PASS_MOVE');
  });

  it('定跡は敵マスターの手のみを拘束し、定跡を持たないプロファイルでは参照しない', () => {
    const { state, enemy } = duel();
    const hero = findUnit(state, 'MINE');
    expect(decideActionDetailed(state, hero, { ...defaultProfile(), bookId: 'B-02' }, NO_SUMMON_DEPS).decision.book).toBeUndefined();
    expect(decideActionDetailed(state, enemy, defaultProfile(), NO_SUMMON_DEPS).decision.book).toBeUndefined();
  });
});

describe('[A-BOOK-SCHEMA] セレクタの展開', () => {
  it('B-02 は辺境伯ドルンの構成テンプレートから 心気・体勢・急襲 に展開される', () => {
    expect(BOOK_MASTERS['B-02'].steps.map((step) => step.class_id)).toEqual(['ACT_MIND_AR4', 'ACT_GUARD_AR4_DORN', 'ACT_RUSH_AR4_DORN']);
    expect(ENEMY_MASTERS.ENEMY_DORN.book_id).toBe('B-02');
  });

  it('B-01 は欠番で、祠守レフは定跡を持たない', () => {
    expect(Object.keys(BOOK_MASTERS)).not.toContain('B-01');
    expect(ENEMY_MASTERS.ENEMY_LEF.book_id).toBeNull();
  });

  it('照合結果が一意でないセレクタはオーサリングエラーとして棄却する', () => {
    const lef = ENEMIES.find((entry) => entry.enemy_id === 'ENEMY_LEF');
    const template = expandEnemyTemplate(lef, 3, () => null).rows;
    const ambiguous = { book_id: 'B-99', steps: [{ kind: 'FIXED', selector: { component: 'STANCE', variant: 'BASIC', ar_mult: '3.00' }, can_wait: true }] };
    expect(() => buildBookRecord(ambiguous, template)).toThrow('一意でない');
  });
});

describe('[A-BOOK-TABLE] B-01 の欠番（1-01）', () => {
  // レフは定跡を持たず、開幕から探索で選ぶ。狂乱プロファイル（PASS 0）の下で、敵は自ら心気（基本）AR3 を撃ち、
  // PP2 を温存して主人公の手を待つ（旧 B-01①と同じ流れ）。武技（重撃）は PPコスト1 のため開幕には撃てない。
  it('定跡なしでも敵は心気（基本）AR3 を撃ち、以後は PP2 を温存してステップ196まで行動しない', () => {
    const state = createScene({
      sceneLevel: 3,
      heroMaxHp: 60,
      heroActionOrder: HERO_INIT_ACTIONS,
      heroInitUses: HERO_INIT_USES,
      enemyRecord: ENEMY_MASTERS.ENEMY_LEF,
      actionMasters: ACTION_MASTERS,
    });
    const foe = createAiDecisionProvider({ ...defaultProfile(), bookId: null, actionBonus: { PASS: 0 } }, NO_SUMMON_DEPS);
    const heroMind: DecisionProvider = (s, u) => {
      const mind = executableActions(s, u).find((a) => a.master_ref === 'ACT_MIND_AR3');
      return mind === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: mind.instance_id };
    };
    const decisionFor: DecisionProvider = (s, u) => (u.side === 'FOE' ? foe(s, u) : heroMind(s, u));
    const started: string[] = [];
    for (let i = 0; i <= 196; i += 1) {
      const enemy = findUnit(state, 'FOE');
      const before = enemy.last_act?.instance_id;
      advanceStep(state, decisionFor, NO_SUMMON_DEPS);
      const after = findUnit(state, 'FOE').last_act;
      if (after !== null && after.instance_id !== before) {
        started.push(`${i}:${after.class_id}`);
      }
    }
    expect(started).toEqual(['147:ACT_MIND_AR3']);
    expect(findUnit(state, 'FOE').pp).toBe(2);
  });
});
