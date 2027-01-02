// [M-UI-WATCH] [M-PIPE-PAUSE-TRIGGER] [M-DATA-PAUSE-REASON] [M-STATE-BATTLESTATE]

import { describe, expect, it } from 'vitest';
import { executableActions, isAwaitable, type DecisionProvider } from '../../src/engine/decision.js';
import { advanceUntilPause, type AdvanceOptions } from '../../src/engine/game/advance.js';
import { instruct, resumeBattle, resumeTime, setWatch, startBattle } from '../../src/engine/game/battle.js';
import { newSideLoopState, runSideDecisionLoop } from '../../src/engine/pipeline/p8-decision.js';
import { undo } from '../../src/engine/game/rewind.js';
import { newGameSession } from '../../src/engine/game/save.js';
import type { GameContext } from '../../src/engine/game/session.js';
import { WATCH_KINDS, type BattleState, type Unit } from '../../src/engine/types.js';
import { allWatchFlags, applyWatchDefault, detectWatchEdges, evaluateActionWatch, interrupterOf, lateFor, lateRunning, plannedState, syncWatchKeys } from '../../src/engine/watch.js';
import {
  actionOf,
  createDuel,
  findUnit,
  makeAction,
  martialAction,
  NO_SUMMON_DEPS,
  placeUnit,
  setRecovery,
  setStartup,
} from '../ai/fixtures.js';
import { createContext } from './game-fixtures.js';

const passiveFoe: GameContext['foeDecision'] = () => ({ kind: 'PASS' });

function sessionWith(foe?: GameContext['foeDecision']) {
  const base = createContext({ saves: [] });
  const ctx: GameContext = foe === undefined ? base : { ...base, foeDecision: foe };
  return { ctx, session: newGameSession(ctx) };
}

function battle(session: ReturnType<typeof sessionWith>['session']): BattleState {
  const state = session.data.run.battle_state;
  if (state === null) {
    throw new Error('バトル中ではない');
  }
  return state;
}

describe('[M-UI-WATCH] 立ち上がりエッジによる自動時間停止（1-01）', () => {
  it('『スタン』をONにした心気（基本）が実行可能となったステップで停止し、事由を記録する', () => {
    const { session, ctx } = sessionWith(passiveFoe);
    startBattle(session, ctx, { watchDefault: 'ALL_OFF', maxSteps: 1 });
    const state = battle(session);
    const hero = findUnit(state, 'MINE');
    setWatch(session, actionOf(hero, 'ACT_MIND_AR3').instance_id, 'STUN', true);
    expect(resumeBattle(session, ctx)).toBe('PAUSED');
    expect(state.step).toBe(147); // [V-NUM-OPENING] 心気（基本）の必要思考147
    expect(state.pause_reason).toEqual({
      code: 'WATCH_MET',
      unit_id: hero.unit_id,
      instance_id: actionOf(hero, 'ACT_MIND_AR3').instance_id,
      watch_kind: 'STUN',
      remaining_steps: 0,
      watch_also: [],
    });
  });

  it('[M-DATA-PAUSE-REASON]「停止の焦点」敵の行動開始と同じステップで立ち上がった監視は、事由に添えて示す', () => {
    // 1-01 のステップ147：主人公の心気（基本）AR3 の『スタン』が立ち上がると同時に、レフが同じ心気を始める。
    const { session, ctx } = sessionWith();
    startBattle(session, ctx, { maxSteps: 1 });
    const state = battle(session);
    const hero = findUnit(state, 'MINE');
    const mind = actionOf(hero, 'ACT_MIND_AR3').instance_id;
    while (state.step < 146) {
      resumeBattle(session, ctx, { maxSteps: 1 });
    }
    expect(resumeBattle(session, ctx)).toBe('PAUSED');
    expect(state.step).toBe(147);
    expect(state.pause_reason?.code).toBe('ENEMY_START');
    expect(state.pause_reason?.watch_also).toEqual([mind]);
  });

  it('[M-PIPE-PAUSE-TRIGGER]「再生中の特例」敵の心気では止まらず、監視の条件と敵の武技では止まる', () => {
    const { session, ctx } = sessionWith();
    startBattle(session, ctx, { maxSteps: 1 });
    const state = battle(session);
    while (state.step < 146) {
      resumeBattle(session, ctx, { maxSteps: 1 });
    }
    expect(resumeBattle(session, ctx, { passIdleFoe: true })).toBe('PAUSED');
    expect(state.step).toBe(147);
    expect(state.pause_reason?.code).toBe('WATCH_MET');
    // 監視を切って流すと、次に止まるのは敵の武技の実行開始
    for (const action of findUnit(state, 'MINE').acts) {
      for (const kind of WATCH_KINDS) {
        setWatch(session, action.instance_id, kind, false);
      }
    }
    expect(resumeTime(session, ctx, { passIdleFoe: true })).toBe('PAUSED');
    const reason = battle(session).pause_reason!;
    const foe = findUnit(battle(session), 'FOE');
    expect(reason.code).toBe('ENEMY_START');
    expect(foe.acts.find((action) => action.instance_id === reason.instance_id)!.sys_flags).toContain('FLAG_MARTIAL');
  });

  it('「再生中の特例」隊列交代だけでは止めず、続く武技を事由とする', () => {
    const SWAP = makeAction('SWAP', { is_swap: true, step_thought: 0, step_startup: 0, step_recovery: 0 });
    const CUT = martialAction('CUT', { step_thought: 0, step_startup: 5 });
    const pick = (classIds: readonly string[]) => {
      const state = createDuel({ heroMaxHp: 60, heroActs: [], enemyMaxHp: 40, enemyActs: [SWAP, CUT] });
      placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 3, maxHp: 10, acts: [], counter: { instance_id_seq: 50 } });
      const master = findUnit(state, 'FOE');
      const loop = runSideDecisionLoop(
        state,
        'FOE',
        (current, unit) => {
          const next = executableActions(current, unit).find((action) => classIds.includes(action.master_ref));
          return next === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: next.instance_id };
        },
        NO_SUMMON_DEPS,
      );
      const nameOf = (id: string | undefined) => master.acts.find((action) => action.instance_id === id)?.master_ref ?? null;
      return [nameOf(loop.firstExecuted?.instanceId), nameOf(loop.firstLoud?.instanceId)];
    };
    expect(pick(['SWAP'])).toEqual(['SWAP', null]);
    expect(pick(['SWAP', 'CUT'])).toEqual(['SWAP', 'CUT']);
  });

  it('「再生中の特例」敵の武技は、応じられる手があるか、自軍の構えが断たれるか、主人公に命中するか、主人公が倒されるときだけ止める', () => {
    const CUT = martialAction('CUT', { step_thought: 0, step_startup: 5, stun: true });
    const CHARGE = martialAction('CHARGE', { step_thought: 0, step_startup: 30 });
    const WAIT = martialAction('WAIT', { step_thought: 400, step_startup: 5 });
    // hero: 主人公の状態。CHARGE を elapsed まで溜めた発生中、または手の無い思考中（null）。
    // ap: 主人公のAP。敵の武技は、防御力を下回ると命中しない。
    const run = (elapsed: number | null, passIdleFoe: boolean, hp = 60, ap = 99) => {
      const state = createDuel({ heroMaxHp: 60, heroActs: [CHARGE, WAIT], enemyMaxHp: 40, enemyActs: [CUT] });
      applyWatchDefault(state, 'ALL_OFF');
      state.step = 10;
      const hero = findUnit(state, 'MINE');
      hero.hp = hp;
      hero.ap = ap;
      if (elapsed === null) {
        hero.acts = hero.acts.filter((action) => action.master_ref === 'WAIT');
        syncWatchKeys(state);
      } else {
        setStartup(hero, 'CHARGE', elapsed);
      }
      const foeDecision: DecisionProvider = (current, unit) => {
        const next = current.step === 10 ? executableActions(current, unit)[0] : undefined;
        return next === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: next.instance_id };
      };
      return advanceUntilPause(state, { sceneId: 'SCENE_1_01', deferred: false, foeDecision, stepDeps: NO_SUMMON_DEPS }, { pending_step: { preDone: true, loop: newSideLoopState() } }, { maxSteps: 1, passIdleFoe });
    };
    expect(run(null, false)).toBe('PAUSED'); // 1歩進める
    expect(run(null, true)).toBe('RUNNING'); // 応じられる手が無く、命中もしない
    expect(run(null, true, 60, 0)).toBe('PAUSED'); // 応じられる手が無くても、命中する見込みなら止める
    expect(run(2, true, 60, 0)).toBe('PAUSED'); // 構えが断たれる
    expect(run(28, true)).toBe('RUNNING'); // 敵の武技より先に発動する
    expect(run(null, true, 1, 0)).toBe('PAUSED'); // 応じられる手が無くても、倒される見込みなら止める
  });

  it('［充足判定］「何も得られない心気」は充足とせず、得るものができた時点で立ち上がる', () => {
    const MUSE = makeAction('MUSE', { charge_pp: 150, cost_hp: 2, step_thought: 0, step_startup: 5, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MUSE], enemyMaxHp: 40, enemyActs: [] });
    applyWatchDefault(state, 'BY_SYSTEM');
    const hero = findUnit(state, 'MINE');
    hero.vp = 0;
    expect(executableActions(state, hero)).toHaveLength(1);
    expect(evaluateActionWatch(state, hero, hero.acts[0], NO_SUMMON_DEPS).STUN.status).toBe('UNMET');
    expect(detectWatchEdges(state, NO_SUMMON_DEPS)).toEqual([]);
    hero.vp = 4;
    expect(detectWatchEdges(state, NO_SUMMON_DEPS).map((edge) => edge.kind)).toEqual(['STUN']);
  });

  it('既に充足している条件は次ステップ以降で停止を起こさず、ONへ切り替えても停止しない', () => {
    const { session, ctx } = sessionWith(passiveFoe);
    expect(startBattle(session, ctx, { watchDefault: 'ALL_OFF', stopAtStep: 147 })).toBe('PAUSED');
    const state = battle(session);
    const hero = findUnit(state, 'MINE');
    for (const action of hero.acts) {
      setWatch(session, action.instance_id, 'STUN', true); // 既に充足している条件をONへ切り替える
    }
    const step = state.step;
    expect(resumeTime(session, ctx, { stopAtStep: step + 5 })).toBe('PAUSED');
    expect(battle(session).step).toBe(step + 5);
    expect(battle(session).pause_reason?.code).toBe('MANUAL_PAUSE');
  });

  it('監視OFFでは充足しても停止しないが、充足状態は更新される', () => {
    const { session, ctx } = sessionWith(passiveFoe);
    expect(startBattle(session, ctx, { watchDefault: 'ALL_OFF', stopAtStep: 150 })).toBe('PAUSED');
    const state = battle(session);
    const hero = findUnit(state, 'MINE');
    expect(state.step).toBe(150);
    expect(state.pause_reason?.code).toBe('MANUAL_PAUSE');
    expect(state.watch_prev_met[actionOf(hero, 'ACT_MIND_AR3').instance_id].STUN).toBe(true);
  });
});

describe('[M-PIPE-PAUSE-TRIGGER]［待つ手がある間］', () => {
  const FAST = martialAction('HERO_FAST', { atk: 99, dmg_hp: 100, step_thought: 3, step_startup: 5, step_recovery: 5 });
  const SLOW = martialAction('HERO_SLOW', { atk: 99, dmg_hp: 100, step_thought: 20, step_startup: 5, step_recovery: 5 });
  const STRIKE = martialAction('FOE_STRIKE', { atk: 99, dmg_hp: 100, step_startup: 6, step_recovery: 50, stun: true });

  // 敵は strikeAt のステップで武技に入る（Null は動かない）。
  function setup(strikeAt: number | null, heroAp = 0) {
    const state = createDuel({ heroMaxHp: 60, heroActs: [FAST, SLOW], enemyMaxHp: 40, enemyActs: [STRIKE] });
    syncWatchKeys(state);
    applyWatchDefault(state, 'ALL_ON');
    state.step = 1;
    const hero = findUnit(state, 'MINE');
    hero.ap = heroAp;
    hero.elapsed_thought = 0;
    const foe = findUnit(state, 'FOE');
    foe.elapsed_thought = 100;
    const foeDecision: DecisionProvider = (current) =>
      strikeAt !== null && current.step === strikeAt ? { kind: 'ACT', instanceId: actionOf(foe, 'FOE_STRIKE').instance_id } : { kind: 'PASS' };
    const env = { sceneId: 'SCENE_1_01', deferred: false, foeDecision, stepDeps: NO_SUMMON_DEPS };
    const holder = { pending_step: { preDone: true, loop: newSideLoopState() } };
    const awaited = { unitId: hero.unit_id, instanceId: actionOf(hero, 'HERO_SLOW').instance_id, thought: 0 };
    return { state, hero, awaited, go: (options: AdvanceOptions) => advanceUntilPause(state, env, holder, { passIdleFoe: true, ...options }) };
  }

  it('ほかの手が使えるようになっても止まらず、待つ手が使えるようになったら止まる', () => {
    const plain = setup(null);
    expect(plain.go({})).toBe('PAUSED');
    expect(plain.hero.elapsed_thought).toBe(3);
    const { hero, state, awaited, go } = setup(null);
    expect(go({ awaited })).toBe('PAUSED');
    expect(hero.elapsed_thought).toBe(20);
    expect(state.pause_reason).toMatchObject({ code: 'WATCH_MET', instance_id: awaited.instanceId, watch_also: [] });
  });

  it('待つ手の監視が立ち上がらなければ、使えるようになったことを事由とする', () => {
    const { state, awaited, go } = setup(null);
    applyWatchDefault(state, 'ALL_OFF');
    expect(go({ awaited })).toBe('PAUSED');
    expect(state.pause_reason).toMatchObject({ code: 'AWAIT_READY', instance_id: awaited.instanceId });
  });

  it('主人公に当たる武技の動き出しで止まり、そのまま待てば思考の喪失で止まる', () => {
    const { hero, state, awaited, go } = setup(8);
    expect(go({ awaited })).toBe('PAUSED');
    expect(state.step).toBe(8);
    expect(state.pause_reason?.code).toBe('ENEMY_START');
    expect(go({ awaited, maxSteps: 1 })).toBe('RUNNING');
    expect(go({ awaited })).toBe('PAUSED');
    expect(state.pause_reason?.code).toBe('AWAIT_LOST');
    expect(hero.elapsed_thought).toBeLessThan(3);
  });

  it('防げる武技の動き出しでは、応じられる手があっても止まらない', () => {
    const plain = setup(8, 100000);
    applyWatchDefault(plain.state, 'ALL_OFF');
    expect(plain.go({})).toBe('PAUSED');
    expect(plain.state.pause_reason?.code).toBe('ENEMY_START');
    const { hero, awaited, go } = setup(8, 100000);
    expect(go({ awaited })).toBe('PAUSED');
    expect(hero.elapsed_thought).toBe(20);
  });

  it('待っても使えなくなったら止まる', () => {
    const { hero, state, awaited, go } = setup(null);
    actionOf(hero, 'HERO_SLOW').uses_left = 0;
    expect(go({ awaited })).toBe('PAUSED');
    expect(state.pause_reason?.code).toBe('AWAIT_BARRED');
  });

  it('待てるのは、思考の蓄積だけが足りない手に限る', () => {
    const { hero, state } = setup(null);
    const slow = actionOf(hero, 'HERO_SLOW');
    expect(isAwaitable(state, hero, slow)).toBe(true);
    expect(isAwaitable(state, { ...hero, elapsed_thought: 20 }, slow)).toBe(false);
    expect(isAwaitable(state, { ...hero, state: 'RECOVERY' }, slow)).toBe(false);
    expect(isAwaitable(state, hero, { ...slow, uses_left: 0 })).toBe(false);
  });
});

describe('[M-DATA-PAUSE-REASON] 停止事由レコード', () => {
  it('敵の通常アクション発生遷移で ENEMY_START を記録し、残ステップ数は発生満了までの値とする', () => {
    const { session, ctx } = sessionWith();
    expect(startBattle(session, ctx)).toBe('PAUSED');
    const state = battle(session);
    const reason = state.pause_reason;
    expect(reason?.code).toBe('ENEMY_START');
    const enemy = findUnit(state, 'FOE');
    expect(reason?.unit_id).toBe(enemy.unit_id);
    expect(reason?.instance_id).toBe(enemy.last_act?.instance_id);
    expect(reason?.remaining_steps).toBe(enemy.last_act?.params.step_startup);
  });

  it('停止中の指示確定では更新せず、アンドゥで停止時の事由を復元する', () => {
    const { session, ctx } = sessionWith();
    startBattle(session, ctx);
    const state = battle(session);
    const hero = findUnit(state, 'MINE');
    const before = structuredClone(state.pause_reason);
    const mind = executableActions(state, hero).find((a) => a.master_ref === 'ACT_MIND_AR3');
    expect(mind).toBeDefined();
    instruct(session, ctx, hero.unit_id, mind!.instance_id);
    expect(battle(session).pause_reason).not.toBeNull();
    undo(session, ctx);
    expect(battle(session).pause_reason).toEqual(before);
  });

  it('ステップ進行確定でプッシュされる停止中のステートは事由を保持し、再停止時は新たな事由を設定する', () => {
    const { session, ctx } = sessionWith(passiveFoe);
    startBattle(session, ctx, { watchDefault: 'ALL_OFF', stopAtStep: 150 });
    const history = session.data.run.history_stack;
    resumeTime(session, ctx, { stopAtStep: 152 });
    expect(history.at(-1)?.battle_state?.pause_reason?.code).toBe('MANUAL_PAUSE');
    expect(battle(session).step).toBe(152);
  });
});

describe('[M-UI-WATCH] 充足判定', () => {
  const MIND = makeAction('ACT_MIND', { gain_vp: 3, charge_pp: 100, step_startup: 5, step_recovery: 5 });

  function duel(heroActs: Parameters<typeof createDuel>[0]['heroActs'], enemyActs: Parameters<typeof createDuel>[0]['enemyActs']) {
    const state = createDuel({ heroMaxHp: 60, heroActs, enemyMaxHp: 60, enemyActs });
    return { state, hero: findUnit(state, 'MINE'), enemy: findUnit(state, 'FOE') };
  }

  function statusOf(state: BattleState, unit: Unit, classId: string) {
    const evaluation = evaluateActionWatch(state, unit, actionOf(unit, classId), NO_SUMMON_DEPS);
    return Object.fromEntries(Object.entries(evaluation).map(([kind, value]) => [kind, value.status]));
  }

  it('『前列命中』『後列命中』：発動時点の実効防御力と比較し、空きマスは対象外、射程外は未充足', () => {
    const SHORT = martialAction('HERO_SHORT', { atk: 20, range: 1, dmg_hp: 100, step_startup: 5 });
    const { state, hero } = duel([SHORT], [MIND]);
    const creature = placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 3, maxHp: 10, acts: [MIND], counter: { instance_id_seq: 50 } });
    creature.ap = 0;
    expect(Math.abs(hero.pos_idx - creature.pos_idx)).toBeGreaterThan(1);
    expect(statusOf(state, hero, 'HERO_SHORT')).toMatchObject({ HIT_BACK: 'UNMET' });
  });

  it('『前列命中』：相手の発生中の体勢が先に発動して防御力が上がる場合は未充足、後に発動するなら充足', () => {
    const HIT = martialAction('HERO_HIT', { atk: 20, range: 2, dmg_hp: 100, step_startup: 5 });
    const GUARD = makeAction('FOE_GUARD', { deploy_ap: 50, step_startup: 10, step_recovery: 20 });
    const early = duel([HIT], [GUARD]);
    early.enemy.ap = 0; // 現在の実効防御力0：現ステートだけを見れば命中する
    setStartup(early.enemy, 'FOE_GUARD', 8); // 残り2：主人公の発動（5）より先に防御が成立する
    expect(statusOf(early.state, early.hero, 'HERO_HIT').HIT_FRONT).toBe('UNMET');
    const late = duel([HIT], [GUARD]);
    late.enemy.ap = 0;
    setStartup(late.enemy, 'FOE_GUARD', 0); // 残り10：主人公の発動が先
    expect(statusOf(late.state, late.hero, 'HERO_HIT').HIT_FRONT).toBe('MET');
  });

  it('『前列命中』『後列命中』：射程内の列ごとに判定し、空きマスは対象外', () => {
    const HIT = martialAction('HERO_HIT', { atk: 20, range: 2, dmg_hp: 100, step_startup: 5 });
    const { state, hero, enemy } = duel([HIT, MIND], [MIND]);
    enemy.ap = 20;
    expect(statusOf(state, hero, 'HERO_HIT')).toMatchObject({ HIT_FRONT: 'MET', HIT_BACK: 'NA' });
    const creature = placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 3, maxHp: 10, acts: [MIND], counter: { instance_id_seq: 50 } });
    creature.ap = 21;
    expect(statusOf(state, hero, 'HERO_HIT')).toMatchObject({ HIT_FRONT: 'MET', HIT_BACK: 'UNMET' });
    expect(statusOf(state, hero, 'ACT_MIND')).toMatchObject({ HIT_FRONT: 'NA', HIT_BACK: 'NA' });
  });

  it('実行できないアクションは、命中見込みがあっても未充足とする', () => {
    const COSTLY = martialAction('HERO_COSTLY', { atk: 20, range: 1, dmg_hp: 100, cost_pp: 5, step_startup: 5 });
    const { state, hero, enemy } = duel([COSTLY], [MIND]);
    enemy.ap = 0; // 実効防御力0：攻撃力20は命中見込みを満たす
    expect(statusOf(state, hero, 'HERO_COSTLY')).toMatchObject({ STUN: 'UNMET', HIT_FRONT: 'UNMET' });
    hero.pp = 5; // 実効消費PPを満たすと、同じ局面で命中見込みも充足へ変わる
    expect(statusOf(state, hero, 'HERO_COSTLY')).toMatchObject({ STUN: 'MET', HIT_FRONT: 'MET' });
  });

  it('『スタン』：中断されずに発動できるとき充足、先に着弾すれば未充足。対象外を持たない', () => {
    const SLOW = martialAction('HERO_SLOW', { atk: 10, dmg_hp: 100, step_startup: 10, step_recovery: 5 });
    const QUICK = martialAction('HERO_QUICK', { atk: 10, dmg_hp: 100, step_startup: 0, step_recovery: 5 });
    const STUN = martialAction('FOE_STUN', { atk: 10, dmg_hp: 100, stun: true, step_startup: 20, step_recovery: 5 });
    const early = duel([SLOW, QUICK], [STUN]);
    setStartup(early.enemy, 'FOE_STUN', 15); // 残り5：主人公の発動（10）より先に着弾
    expect(statusOf(early.state, early.hero, 'HERO_SLOW').STUN).toBe('UNMET');
    expect(statusOf(early.state, early.hero, 'HERO_QUICK').STUN).toBe('MET'); // 即時型は中断され得ない
    const late = duel([SLOW], [STUN]);
    setStartup(late.enemy, 'FOE_STUN', 5); // 残り15
    expect(statusOf(late.state, late.hero, 'HERO_SLOW').STUN).toBe('MET');
    const none = duel([SLOW], [MIND]);
    expect(statusOf(none.state, none.hero, 'HERO_SLOW').STUN).toBe('MET'); // スタン源が無ければ中断され得ない
    none.hero.acts[0].uses_left = 0; // 実行できない手は未充足
    expect(statusOf(none.state, none.hero, 'HERO_SLOW').STUN).toBe('UNMET');
  });

  it('『前列回避』：脅威の発動までに防御が成立すれば充足、間に合わなければ未充足、脅威がなければ待機、手段がなければ対象外', () => {
    const FAST_GUARD = makeAction('HERO_FAST_GUARD', { deploy_ap: 50, step_startup: 2, step_recovery: 20 });
    const SLOW_GUARD = makeAction('HERO_SLOW_GUARD', { deploy_ap: 50, step_startup: 8, step_recovery: 20 });
    const STRIKE = martialAction('FOE_STRIKE', { atk: 30, dmg_hp: 500, step_startup: 10, step_recovery: 5 });
    const threatened = duel([FAST_GUARD, SLOW_GUARD, MIND], [STRIKE]);
    setStartup(threatened.enemy, 'FOE_STRIKE', 5); // 残り5
    const evaluation = evaluateActionWatch(threatened.state, threatened.hero, actionOf(threatened.hero, 'HERO_FAST_GUARD'), NO_SUMMON_DEPS);
    expect(evaluation.EVADE_FRONT).toEqual({ status: 'MET', remainingSteps: 5 });
    expect(evaluation.EVADE_BACK).toEqual({ status: 'IDLE', remainingSteps: 0 }); // 後列に脅威はない
    expect(statusOf(threatened.state, threatened.hero, 'HERO_SLOW_GUARD').EVADE_FRONT).toBe('UNMET');
    expect(statusOf(threatened.state, threatened.hero, 'ACT_MIND')).toMatchObject({ EVADE_FRONT: 'NA', EVADE_BACK: 'NA' });
    const calm = duel([FAST_GUARD], [STRIKE]);
    expect(statusOf(calm.state, calm.hero, 'HERO_FAST_GUARD').EVADE_FRONT).toBe('IDLE');
  });

  it('『前列回避』『後列回避』：脅威の出どころの列ごとに独立して判定し、他方の列の脅威による命中は問わない', () => {
    const FAST_GUARD = makeAction('HERO_FAST_GUARD', { deploy_ap: 50, step_startup: 2, step_recovery: 20 });
    const STRIKE = martialAction('FOE_STRIKE', { atk: 30, dmg_hp: 500, range: 2, step_startup: 10, step_recovery: 5 });
    const QUICK_STRIKE = martialAction('FOE_QUICK_STRIKE', { atk: 30, dmg_hp: 500, range: 2, step_startup: 10, step_recovery: 5 });
    const { state, hero, enemy } = duel([FAST_GUARD], [STRIKE]);
    const creature = placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 3, maxHp: 10, acts: [QUICK_STRIKE], counter: { instance_id_seq: 50 } });
    setStartup(enemy, 'FOE_STRIKE', 5); // 前列：残り5（防御の成立が間に合う）
    setStartup(creature, 'FOE_QUICK_STRIKE', 9); // 後列：残り1（防御の成立が間に合わない）
    expect(statusOf(state, hero, 'HERO_FAST_GUARD')).toMatchObject({ EVADE_FRONT: 'MET', EVADE_BACK: 'UNMET' });
  });

  it('途中で生成されたインスタンスは系統別の既定で登録し、破棄されたキーは削除する', () => {
    const { state, hero } = duel([MIND], [MIND]);
    syncWatchKeys(state);
    const removed = hero.acts[0].instance_id;
    hero.acts = [];
    placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 10, acts: [MIND], counter: { instance_id_seq: 70 } });
    syncWatchKeys(state);
    expect(state.watching[removed]).toBeUndefined();
    // ［既定の監視条件］心気は『スタン』と『前列回避』『後列回避』が ON。watch_prev_met はエッジの基準なので全要素 False。
    expect(state.watching.IID0070).toEqual({ ...allWatchFlags(false), STUN: true, EVADE_FRONT: true, EVADE_BACK: true });
    expect(state.watch_prev_met.IID0070).toEqual(allWatchFlags(false));
  });

  it('［既定の監視条件］『前列回避』『後列回避』は系統を問わず ON、武技は『前列命中』『後列命中』、それ以外は『スタン』を加える', () => {
    const HIT = martialAction('HERO_HIT', { atk: 10, dmg_hp: 100, step_startup: 5 });
    const { state, hero } = duel([HIT, MIND], [MIND]);
    syncWatchKeys(state);
    expect(state.watching[actionOf(hero, 'HERO_HIT').instance_id]).toEqual({
      ...allWatchFlags(false),
      HIT_FRONT: true,
      HIT_BACK: true,
      EVADE_FRONT: true,
      EVADE_BACK: true,
    });
    expect(state.watching[actionOf(hero, 'ACT_MIND').instance_id]).toEqual({ ...allWatchFlags(false), STUN: true, EVADE_FRONT: true, EVADE_BACK: true });
  });

  it('［既定の監視条件］即時型の隊列交代は『スタン』を ON にせず、使えるようになるだけでは止めない', () => {
    const SWAP = makeAction('SWAP', { is_swap: true, step_thought: 0, step_startup: 0, step_recovery: 0 });
    const { state } = duel([MIND], [MIND]);
    const creature = placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 10, acts: [SWAP], counter: { instance_id_seq: 70 } });
    const edgesOf = () => detectWatchEdges(state, NO_SUMMON_DEPS).filter((edge) => edge.unitId === creature.unit_id);
    expect(edgesOf()).toEqual([]);
    const id = actionOf(creature, 'SWAP').instance_id;
    expect(state.watching[id]).toEqual({ ...allWatchFlags(false), EVADE_FRONT: true, EVADE_BACK: true });
    // プレイヤーが『スタン』を入れ直せば、使えるようになったときに止まる。
    state.watching[id].STUN = true;
    state.watch_prev_met[id] = allWatchFlags(false);
    expect(edgesOf().map((edge) => edge.kind)).toEqual(['STUN']);
  });

  it('[M-UI-CONFIG]「監視トグルの既定」BY_SYSTEM は系統別、ALL_OFF / ALL_ON は5条件へ一律に適用する', () => {
    const HIT = martialAction('HERO_HIT', { atk: 10, dmg_hp: 100, step_startup: 5 });
    const { state, hero } = duel([HIT, MIND], [MIND]);
    const flagsOf = (classId: string) => state.watching[actionOf(hero, classId).instance_id];
    applyWatchDefault(state, 'ALL_ON');
    expect(flagsOf('HERO_HIT')).toEqual(allWatchFlags(true));
    expect(flagsOf('ACT_MIND')).toEqual(allWatchFlags(true));
    applyWatchDefault(state, 'ALL_OFF');
    expect(flagsOf('HERO_HIT')).toEqual(allWatchFlags(false));
    applyWatchDefault(state, 'BY_SYSTEM');
    expect(flagsOf('HERO_HIT')).toEqual({ ...allWatchFlags(false), HIT_FRONT: true, HIT_BACK: true, EVADE_FRONT: true, EVADE_BACK: true });
    expect(flagsOf('ACT_MIND')).toEqual({ ...allWatchFlags(false), STUN: true, EVADE_FRONT: true, EVADE_BACK: true });
  });

  it('同時成立時はマスインデックス → アクション配列インデックス → 条件の順で並べる', () => {
    const HIT = martialAction('HERO_HIT', { atk: 10, dmg_hp: 100, step_startup: 5 });
    const { state } = duel([HIT, MIND], [MIND]);
    const creature = placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 10, acts: [MIND], counter: { instance_id_seq: 70 } });
    syncWatchKeys(state);
    for (const id of Object.keys(state.watching)) {
      state.watching[id] = allWatchFlags(true);
    }
    const edges = detectWatchEdges(state, NO_SUMMON_DEPS);
    expect(edges.map((edge) => [edge.unitId, edge.instanceId, edge.kind])).toEqual([
      [creature.unit_id, 'IID0070', 'STUN'],
      ['U0000', 'IID0000', 'STUN'],
      ['U0000', 'IID0000', 'HIT_FRONT'],
      ['U0000', 'IID0001', 'STUN'],
    ]);
    expect(detectWatchEdges(state, NO_SUMMON_DEPS)).toEqual([]);
  });
});

describe('[M-UI-HUD]「終の一拍に間に合わない手」', () => {
  const SLOW = martialAction('HERO_SLOW', { atk: 5, dmg_hp: 100, range: 1, step_startup: 60, step_recovery: 10, step_thought: 0 });
  const FATAL = martialAction('FATAL', { atk: 999, dmg_hp: 99900, range: 2, step_startup: 1, step_thought: 100 });
  const lateOf = (thought: number, { hero: act = SLOW, foe = [FATAL], arrange = () => undefined }: { hero?: typeof SLOW; foe?: (typeof SLOW)[]; arrange?: (hero: Unit, enemy: Unit) => void } = {}) => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [act], enemyMaxHp: 40, enemyActs: foe });
    const [hero, enemy] = [findUnit(state, 'MINE'), findUnit(state, 'FOE')];
    enemy.elapsed_thought = thought;
    arrange(hero, enemy);
    const before = structuredClone(state);
    const late = lateFor(state, hero, hero.acts[0], 'FATAL', NO_SUMMON_DEPS);
    expect(state).toEqual(before); // 現ステートを変えない
    return late;
  };

  it('次に動ける前に撃たれて倒れる手で、発動しうる歩と直前のHPを返す', () => {
    expect(lateOf(60)).toMatchObject({ action: { master_ref: 'FATAL' }, steps: 41, hp: 60 }); // 40歩で満ち、1歩で発動
  });

  it('動けるようになった時点で満ちていなければ示さない。同じ歩に満ちる場合は示す', () => {
    const edges = Array.from({ length: 60 }, (_, i) => lateOf(i) !== null);
    const first = edges.indexOf(true);
    expect(first).toBeGreaterThan(20); // 発生60＋硬直10より後に満ちる間は示さない
    expect(edges.slice(first).every(Boolean)).toBe(true);
    expect(100 - first).toBeGreaterThanOrEqual(70);
  });

  it('当たれば敵の思考を断てる手でも、発生中の敵の手に中断されて間に合わなくなるなら示す', () => {
    const slow = martialAction('LONG_REST', { atk: 5, dmg_hp: 100, range: 1, stun: true, step_startup: 60, step_recovery: 40, step_thought: 0 });
    const cut = martialAction('CUT', { atk: 50, dmg_hp: 100, range: 2, stun: true, step_startup: 20 });
    const interrupted = (arm: boolean) => {
      const state = createDuel({ heroMaxHp: 60, heroActs: [slow], enemyMaxHp: 40, enemyActs: [FATAL] });
      findUnit(state, 'FOE').elapsed_thought = 35; // 60歩後に当たれば、満ちる前に断てる
      const mate = placeUnit(state, { side: 'FOE', kind: 'CREATURE', pos: 3, maxHp: 10, acts: [cut], counter: { instance_id_seq: 50 } });
      if (arm) {
        setStartup(mate, 'CUT', 0);
      }
      const hero = findUnit(state, 'MINE');
      return lateFor(state, hero, hero.acts[0], 'FATAL', NO_SUMMON_DEPS);
    };
    expect(interrupted(false)).toBeNull();
    const late = interrupted(true);
    expect(late?.action.master_ref).toBe('FATAL');
    expect(late?.hp).toBeGreaterThan(0);
    expect(late?.hp).toBeLessThan(60); // 中断の一撃で減った後のHP
  });

  it('敵の思考を断つ手、敵を倒す手は、展開に従い示さない', () => {
    const quick = (stun: boolean) => martialAction('QUICK', { atk: 5, dmg_hp: 100, range: 1, stun, step_startup: 10, step_recovery: 60, step_thought: 0 });
    expect(lateOf(60, { hero: quick(false) })).not.toBeNull();
    expect(lateOf(60, { hero: quick(true) })).toBeNull();
    expect(lateOf(60, { hero: quick(false), arrange: (_hero, enemy) => (enemy.hp = 1) })).toBeNull();
  });

  it('「出した後の手」発生中と硬直中も、次に動ける前に倒れる間は同じ歩を返し、間に合うようになれば返さない', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW], enemyMaxHp: 40, enemyActs: [FATAL] });
    const [hero, enemy] = [findUnit(state, 'MINE'), findUnit(state, 'FOE')];
    expect(lateRunning(state, 'FATAL', NO_SUMMON_DEPS)).toBeNull(); // 思考中
    enemy.elapsed_thought = 60;
    const chosen = lateFor(state, hero, hero.acts[0], 'FATAL', NO_SUMMON_DEPS);
    const planned = plannedState(state, hero.unit_id, hero.acts[0].instance_id, NO_SUMMON_DEPS);
    if (planned === null) {
      throw new Error('指示確定できない');
    }
    const before = structuredClone(planned);
    expect(lateRunning(planned, 'FATAL', NO_SUMMON_DEPS)).toEqual({ ...chosen, foe: findUnit(planned, 'FOE'), action: findUnit(planned, 'FOE').acts[0] });
    expect(planned).toEqual(before);
    findUnit(planned, 'FOE').elapsed_thought = 0;
    expect(lateRunning(planned, 'FATAL', NO_SUMMON_DEPS)).toBeNull();
    setRecovery(findUnit(planned, 'MINE'), 'HERO_SLOW', 10, 0);
    findUnit(planned, 'FOE').elapsed_thought = 97;
    expect(lateRunning(planned, 'FATAL', NO_SUMMON_DEPS)).toMatchObject({ steps: 4 });
  });

  it('使い切った・持たない・射程外・既に発生中の終の一拍、即時型の手では示さない', () => {
    expect(lateOf(60, { arrange: (_hero, enemy) => (enemy.acts[0].uses_left = 0) })).toBeNull();
    expect(lateOf(60, { foe: [martialAction('OTHER', { atk: 999, dmg_hp: 99900, step_startup: 1, step_thought: 100 })] })).toBeNull();
    expect(lateOf(60, { foe: [martialAction('FATAL', { atk: 999, dmg_hp: 99900, range: 0, step_startup: 1, step_thought: 100 })] })).toBeNull();
    expect(lateOf(0, { arrange: (_hero, enemy) => setStartup(enemy, 'FATAL', 0) })).toBeNull();
    expect(lateOf(60, { hero: makeAction('INSTANT', { step_startup: 0, step_recovery: 0, step_thought: 0 }) })).toBeNull();
  });
});

describe('[M-DATA-PAUSE-REASON]「割り込まれうる手」', () => {
  const SLOW = martialAction('HERO_SLOW', { atk: 5, dmg_hp: 100, step_startup: 60, step_thought: 0 });
  const strike = (id: string, params: Parameters<typeof martialAction>[1] = {}) =>
    martialAction(id, { atk: 5, dmg_hp: 100, stun: true, step_startup: 20, step_thought: 0, ...params });
  const foundOf = (enemyActs: ReturnType<typeof strike>[], arrange: (enemy: Unit) => void = () => undefined) => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW], enemyMaxHp: 40, enemyActs });
    const hero = findUnit(state, 'MINE');
    arrange(findUnit(state, 'FOE'));
    const before = structuredClone(state);
    const found = interrupterOf(state, hero, actionOf(hero, 'HERO_SLOW'), NO_SUMMON_DEPS);
    expect(state).toEqual(before); // 現ステートを変えない
    return found;
  };
  const nameOf = (...args: Parameters<typeof foundOf>) => foundOf(...args)?.action.master_ref ?? null;

  it('発動の前に中断しうる敵の手のうち、最も早いものを返す', () => {
    expect(nameOf([strike('MID', { step_startup: 30 }), strike('FAST'), strike('LATE', { step_startup: 40 })])).toBe('FAST');
    expect(nameOf([strike('SAME_A'), strike('SAME_B')])).toBe('SAME_A');
  });

  it('ほかにも割り込まれうる手があるかを添える。早さは問わず、間に合わない手と同じアクションの重なりは数えない', () => {
    const late = strike('LATE', { step_startup: 40 });
    const never = strike('NEVER', { step_startup: 80 });
    expect(foundOf([strike('FAST')])?.others).toBe(false);
    expect(foundOf([strike('FAST'), strike('SAME')])?.others).toBe(true);
    expect(foundOf([strike('FAST'), late])).toMatchObject({ action: { master_ref: 'FAST' }, others: true });
    expect(foundOf([late, strike('FAST')])).toMatchObject({ action: { master_ref: 'FAST' }, others: true });
    expect(foundOf([strike('FAST'), never])?.others).toBe(false);
    expect(foundOf([strike('FAST'), strike('FAST')])?.others).toBe(false);
  });

  it('必要思考がたまるのを待って出す手も数える', () => {
    expect(nameOf([strike('WAIT', { step_thought: 30 })])).toBe('WAIT');
    expect(nameOf([strike('WAIT', { step_thought: 50 })])).toBeNull();
  });

  it('発動に間に合わない手・中断しない手・気力の足りない手・使い切った手は数えない', () => {
    expect(nameOf([strike('LATE', { step_startup: 80 })])).toBeNull();
    expect(nameOf([strike('NO_STUN', { stun: false })])).toBeNull();
    expect(nameOf([strike('COSTLY', { cost_pp: 3 })])).toBeNull();
    expect(nameOf([strike('COSTLY', { cost_pp: 3 })], (enemy) => (enemy.pp = 3))).toBe('COSTLY');
    expect(nameOf([strike('SPENT')], (enemy) => (enemy.acts[0].uses_left = 0))).toBeNull();
  });
});
