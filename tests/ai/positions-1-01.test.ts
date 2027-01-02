// [V-TEST-POSITIONS] 1-01（祠守レフ戦）の実データによる局面。
// T-12：開幕（ステップ0）では実行可能手なしの正常処理としてパスが選ばれ、自動進行する（[V-NUM-OPENING]）。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { HERO_INIT_ACTIONS, HERO_INIT_USES } from '../../src/data/generated/hero-init.js';
import { executableActions, type DecisionProvider } from '../../src/engine/decision.js';
import { runStepBody } from '../../src/engine/pipeline/step.js';
import { runStepEnd } from '../../src/engine/pipeline/stepend.js';
import type { BattleState, Unit } from '../../src/engine/types.js';
import { startBattle } from '../../src/engine/game/battle.js';
import { newGameSession } from '../../src/engine/game/save.js';
import { createScene } from '../../src/engine/setup.js';
import { createAiDecisionProvider } from '../../src/ai/decision.js';
import { buildEffectiveProfile, defaultProfile, type EffectiveProfile } from '../../src/ai/profile.js';
import { AI_PROFILE_MASTERS } from '../../src/data/generated/ai-profile-masters.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import { createReferenceDecisionProvider } from '../../src/ai/refai.js';
import { createContext } from '../engine/game-fixtures.js';
import { chosenClassId, findUnit, NO_SUMMON_DEPS } from './fixtures.js';

// [A-PROFILE-TABLE] 1-01 に割り当てられた狂乱プロファイルの PASS 減点。
const FRENZY_PASS = 0;

function lefOpening() {
  const state = createScene({
    sceneLevel: 3,
    heroMaxHp: 60,
    heroActionOrder: HERO_INIT_ACTIONS,
    heroInitUses: HERO_INIT_USES,
    enemyRecord: ENEMY_MASTERS.ENEMY_LEF,
    actionMasters: ACTION_MASTERS,
  });
  return { state, hero: findUnit(state, 'MINE'), enemy: findUnit(state, 'FOE') };
}

describe('[V-TEST-POSITIONS] T-12 実行可能手なしの正常処理・自動進行', () => {
  it('T-12: 既定の PASS 減点下で、敵は心気（無想）を撃たずパスする', () => {
    const { state, hero, enemy } = lefOpening();
    expect(executableActions(state, hero)).toEqual([]);
    // 武技（重撃）AR3 は PPコスト1 のため、PP0 の開幕には実行できない（[M-TMPL-ENEMY-1-01]「PPコストの根拠」）。
    expect(executableActions(state, enemy).map((a) => a.master_ref)).toEqual(['ACT_MUSOU_AR3']);
    expect(chosenClassId(state, enemy, defaultProfile())).toBe('PASS');
  });

  // レフは定跡を持たない（[A-BOOK-TABLE] B-01 は欠番）。PASS 0 は既定の −400 より緩く、探索は効果ゼロの
  // 心気（無想）を選ばない（[V-NUM-OPENING]）。
  it('T-12: 狂乱プロファイルの PASS 0 の下で、定跡なしでパスする', () => {
    const { state, enemy } = lefOpening();
    expect(ENEMY_MASTERS.ENEMY_LEF.book_id).toBeNull();
    const frenzy: EffectiveProfile = { ...defaultProfile(), bookId: null, actionBonus: { PASS: FRENZY_PASS } };
    expect(chosenClassId(state, enemy, frenzy)).toBe('PASS');
  });

  // 再探索抑制（[A-SEARCH-REUSE]）を通さず全ステップで探索するため実行時間が長い。
  // 定跡を持たないレフの探索は、心気の思考が明けるステップ147まで、拍止めの評価と候補手の規則
  // （[A-EVAL-TTK]・[A-SEARCH-MOVEGEN]）のもとで手を打たない（[V-NUM-OPENING]）。
  it('T-12: バトル開始から敵軍AIを通して自動進行し、ステップ147まで行動が発生しない', { timeout: 120_000 }, () => {
    const ctx = {
      ...createContext({ saves: [] }),
      foeDecision: createAiDecisionProvider(
        { ...defaultProfile(), bookId: ENEMY_MASTERS.ENEMY_LEF.book_id, actionBonus: { PASS: FRENZY_PASS } },
        NO_SUMMON_DEPS,
      ),
    };
    const session = newGameSession(ctx);
    expect(startBattle(session, ctx)).toBe('PAUSED');
    const state = session.data.run.battle_state!;
    // [V-NUM-OPENING] ステップ147に心気（基本）が実行可能となり、敵はこれを発生させる。時間停止はその
    // 開始事由（ENEMY_START）で成立し、敵はHPコスト2を支払い済みである。
    expect(state.step).toBe(147);
    expect(state.pause_reason?.code).toBe('ENEMY_START');
    const enemy = findUnit(state, 'FOE');
    expect(enemy.last_act?.class_id).toBe('ACT_MIND_AR3');
    expect(findUnit(state, 'MINE').hp).toBe(60);
    expect(enemy.hp).toBe(10);
  });
});

describe('[V-TEST-POSITIONS] T-19 溜めを断ち、PP の尽きた主人公へ大振りを撃つ', () => {
  // 敵は定跡を持たず（[A-BOOK-TABLE] B-01 は欠番）、1-01 の実効プロファイル（狂乱、PASS 0）で探索する。主人公は開幕の心気で
  // PP2 を得て、以降は参照プレイヤーAI（[V-TEST-REFAI]、PASS −1200）が操作する。heavyAt を与えると、主人公は
  // 参照プレイヤーAIに代えて、そのステップに武技（重撃）AR7 を撃ち、以後はパスする。
  // forcedHeavyAt を与えると、主人公はそのステップに限り参照プレイヤーAIに代えて武技（重撃）AR7 を撃つ。
  function play(limit: number, heavyAt: number | null = null, forcedHeavyAt: number | null = null) {
    const { state } = lefOpening();
    const foe = createAiDecisionProvider(
      buildEffectiveProfile({ scene: SCENE_MASTERS.SCENE_1_01, enemy: ENEMY_MASTERS.ENEMY_LEF, profile: AI_PROFILE_MASTERS.PROFILE_FRENZY }),
      NO_SUMMON_DEPS,
    );
    const refai = createReferenceDecisionProvider(NO_SUMMON_DEPS);
    const started: string[] = [];
    const record = (s: BattleState, u: Unit, decision: ReturnType<DecisionProvider>) => {
      if (decision.kind === 'ACT') {
        started.push(`${s.step}:${u.side}:${u.acts.find((a) => a.instance_id === decision.instanceId)!.master_ref}`);
      }
      return decision;
    };
    const decisionFor: DecisionProvider = (s, u) => {
      if (u.side === 'FOE') {
        return record(s, u, foe(s, u));
      }
      if (s.step <= 147) {
        const mind = executableActions(s, u).find((a) => a.master_ref === 'ACT_MIND_AR3');
        return mind === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: mind.instance_id };
      }
      if (heavyAt === null) {
        const forced = s.step === forcedHeavyAt ? executableActions(s, u).find((a) => a.master_ref === 'ACT_HEAVY_AR7') : undefined;
        return record(s, u, forced !== undefined ? { kind: 'ACT', instanceId: forced.instance_id } : refai(s, u));
      }
      const heavy = executableActions(s, u).find((a) => a.master_ref === 'ACT_HEAVY_AR7');
      return record(s, u, s.step === heavyAt && heavy !== undefined ? { kind: 'ACT', instanceId: heavy.instance_id } : { kind: 'PASS' });
    };
    const foeHp: number[] = [];
    for (let i = 0; i < limit; i += 1) {
      runStepBody(state, decisionFor, NO_SUMMON_DEPS);
      foeHp.push(findUnit(state, 'FOE').hp);
      runStepEnd(state);
    }
    return { state, started, foeHp };
  }

  it('T-19: 敵は主人公の武技AR3 に返し刃で応じ、PP を残す主人公には大振りを撃たない', { timeout: 600_000 }, () => {
    const { started, foeHp, state } = play(600);
    // 敵は定跡なしでも147に心気（基本）AR3 を撃つ。主人公（参照プレイヤーAI）は216に武技AR3（PPコスト1）を撃ち、
    // 敵は217に返し刃で応じる。主人公は PP1 を残すため、敵は大振りを撃たず心気（無想）で PP を補う（HP10→8→6）。
    expect(started).toEqual([
      '147:FOE:ACT_MIND_AR3',
      '216:MINE:ACT_SLASH_AR3',
      '217:FOE:ACT_SPEC_RIPOSTE_LEF',
      '351:FOE:ACT_MUSOU_AR3',
      '374:MINE:ACT_SLASH_AR3',
      '550:FOE:ACT_SLASH_AR6_LEF',
    ]);
    expect(foeHp[311]).toBe(10);
    expect(foeHp[599]).toBe(6);
    expect(findUnit(state, 'MINE').hp).toBe(47);
  });

  // 主人公がPPを得た直後（ステップ157）に武技（重撃）AR7（発生154、ステップ311に着弾）を撃ち、以後パスする局面。
  // 敵は199に掠め爪（PPコスト1）を撃って溜めを断ち（主人公HP58→56）、PP1 を残して、PP を使い切った主人公へ
  // 武技（重撃）AR3 を273に撃つ（着弾458、主人公HP56→29）。
  it('T-19: 主人公がステップ157に撃つ武技（重撃）AR7 を、敵は掠め爪で断ち、大振りを撃つ', { timeout: 600_000 }, () => {
    const { started, foeHp, state } = play(470, 157);
    expect(started).toEqual([
      '147:FOE:ACT_MIND_AR3',
      '157:MINE:ACT_HEAVY_AR7',
      '199:FOE:ACT_SLASH_AR6_LEF',
      '273:FOE:ACT_HEAVY_AR3_LEF',
      '458:FOE:ACT_MUSOU_AR3',
    ]);
    expect(findUnit(state, 'MINE').hp).toBe(29);
    expect(findUnit(state, 'MINE').pp).toBe(0);
    expect(foeHp[311]).toBe(10);
  });
});
