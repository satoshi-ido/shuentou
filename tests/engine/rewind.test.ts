// [M-STATE-HISTORY] [M-REWIND-UNDO] [M-REWIND-ROLLBACK] [M-STATE-IMSNAPSHOT] [M-META-PENDING] [M-META-COMMIT]
// [M-META-SAVEDATA] [I-STATE-JSON] [I-PLAN-MILESTONE]（M3 受け入れ線）

import { describe, expect, it } from 'vitest';
import { instruct, resumeBattle, resumeTime, startBattle } from '../../src/engine/game/battle.js';
import { executableActions } from '../../src/engine/decision.js';
import type { Unit } from '../../src/engine/types.js';
import {
  confirmInherit,
  confirmRefill,
  confirmSacrifice,
  enterTransition,
  settleIntermission,
} from '../../src/engine/game/intermission.js';
import { canRollbackToFirst, canUndo, rollbackBattle, rollbackIntermission, rollbackToFirst, instructPoints, undo, undoTo } from '../../src/engine/game/rewind.js';
import { loadGame, newGameSession, peekSave } from '../../src/engine/game/save.js';
import { conditionReader } from '../../src/engine/script/condition.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import { createContext, jsonWithoutKnowledge, playBattle, playOneOperation, scriptedFoe } from './game-fixtures.js';

function setup() {
  const recorder = { saves: [] as string[] };
  let foeCalls = 0;
  const base = createContext(recorder);
  const ctx: GameContext = {
    ...base,
    foeDecision: (state, unit) => {
      foeCalls += 1;
      return scriptedFoe(state, unit);
    },
  };
  return { recorder, ctx, session: newGameSession(ctx), foeCalls: () => foeCalls };
}

const runJson = (session: GameSession): string => jsonWithoutKnowledge(session.data.run);

describe('[M-REWIND-UNDO] アンドゥ', () => {
  it('バトル中の確定操作を1操作単位で巻き戻し、敵軍AIを再計算しない', () => {
    const { session, ctx, foeCalls } = setup();
    expect(startBattle(session, ctx)).toBe('PAUSED');
    for (let i = 0; i < 2; i += 1) {
      const before = runJson(session);
      expect(playOneOperation(session, ctx)).toBe('PAUSED');
      const calls = foeCalls();
      undo(session, ctx);
      expect(foeCalls()).toBe(calls);
      expect(runJson(session)).toBe(before);
      expect(playOneOperation(session, ctx)).toBe('PAUSED');
    }
    expect(session.data.run.history_stack).toHaveLength(2);
  });

  it('「戻る時点を選ぶ」選んだ指示確定の直前へ一度に戻り、回数は1回分だけ保留する', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    const before: { readonly index: number; readonly json: string }[] = [];
    let turns = 0;
    while (before.length < 3) {
      const state = session.data.run.battle_state!;
      const hero = state.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE')!;
      const action = executableActions(state, hero)[0];
      turns += 1;
      if (action === undefined || turns === 2) {
        resumeTime(session, ctx); // 待って進めただけの場面は載せない
        continue;
      }
      before.push({ index: session.data.run.history_stack.length, json: runJson(session) });
      instruct(session, ctx, hero.unit_id, action.instance_id);
    }
    expect(instructPoints(session)).toEqual(before.map((point) => point.index));
    const count = session.data.meta.total_rewind_count;
    const waited = session.data.run.history_stack.findIndex((_, index) => !instructPoints(session).includes(index));
    expect(waited).toBeGreaterThanOrEqual(0);
    expect(() => undoTo(session, ctx, waited)).toThrow();
    undoTo(session, ctx, before[1].index);
    expect(runJson(session)).toBe(before[1].json);
    expect(instructPoints(session)).toEqual([before[0].index]);
    expect(session.data.meta.total_rewind_count).toBe(count);
    playOneOperation(session, ctx);
    expect(session.data.meta.total_rewind_count).toBe(count + 1);
  });

  it('手を選べなかった時間停止を飛ばし、直前に手を選べた場面へ戻る', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    const passed: { readonly json: string; readonly choice: boolean }[] = [];
    let choices = 0;
    while (choices < 3 || passed.every((stop) => stop.choice)) {
      const state = session.data.run.battle_state!;
      const hero = state.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE')!;
      const executable = executableActions(state, hero);
      passed.push({ json: runJson(session), choice: executable.length > 0 });
      choices += executable.length > 0 ? 1 : 0;
      // 発生の長い重撃と心気を指示して、手を選べない時間停止を作る。3回に1回は、手を選べても待って時間を進める
      const action = ['HEAVY', 'MIND'].map((part) => executable.find((candidate) => JSON.stringify(candidate.master_ref).includes(part))).find((found) => found !== undefined);
      const result = action === undefined || choices % 3 === 0 ? resumeTime(session, ctx) : instruct(session, ctx, hero.unit_id, action.instance_id);
      expect(result).toBe('PAUSED');
    }
    expect(passed.some((stop) => !stop.choice)).toBe(true);
    for (const stop of passed.filter((candidate) => candidate.choice).reverse()) {
      expect(canUndo(session)).toBe(true);
      undo(session, ctx);
      expect(runJson(session)).toBe(stop.json);
    }
    expect(canUndo(session)).toBe(false);
    expect(() => undo(session, ctx)).toThrow();
  });

  it('インターミッションの確定操作を巻き戻し、決済確定後の PRE_BATTLE からも戻れる', () => {
    const { session, ctx } = setup();
    playBattle(session, ctx);
    const beforeInherit = runJson(session);
    confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
    settleIntermission(session, ctx);
    expect(session.data.run.phase).toBe('PRE_BATTLE');
    expect(session.data.run.history_stack).toHaveLength(1);
    undo(session, ctx);
    expect(runJson(session)).toBe(beforeInherit);
  });

  // 最後の指示の後に待って時間を進めてから勝つ。戻る先の照合に、最後の指示の直前のステートも返す。
  function winAfterWaiting() {
    const kit = setup();
    const { session, ctx } = kit;
    let result = startBattle(session, ctx);
    let beforeInstruct = '';
    for (let i = 0; i < 1000 && result === 'PAUSED'; i += 1) {
      const before = runJson(session);
      const depths = session.instruct_depths?.length ?? 0;
      result = playOneOperation(session, ctx);
      if ((session.instruct_depths?.length ?? 0) > depths) {
        beforeInstruct = before;
      }
    }
    expect(result).toBe('WIN');
    return { ...kit, beforeInstruct };
  }

  it('継承の場で確定操作が無ければ、直前のバトルの最後の指示の直前へ戻り、勝ち直せる', () => {
    const { session, ctx, beforeInstruct } = winAfterWaiting();
    const won = runJson(session);
    const rewinds = session.data.meta.total_rewind_count;
    expect(canUndo(session)).toBe(true);
    undo(session, ctx);
    expect(session.data.run.phase).toBe('BATTLE');
    expect(runJson(session)).toBe(beforeInstruct);
    expect(session.data.run.im_snapshots).toEqual([]);
    expect(session.data.pending.rewind_pending_type).toBe('UNDO');
    let result = playOneOperation(session, ctx);
    for (let i = 0; i < 1000 && result === 'PAUSED'; i += 1) {
      result = playOneOperation(session, ctx);
    }
    expect(result).toBe('WIN');
    expect(runJson(session)).toBe(won);
    expect(session.data.meta.total_rewind_count).toBe(rewinds + 1);
    expect(canUndo(session)).toBe(true);
  });

  it('継承を取り消した後、続けて直前のバトルへ戻り、バトル開始時ロールバックもできる', () => {
    const { session, ctx, beforeInstruct } = winAfterWaiting();
    confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
    undo(session, ctx);
    expect(session.data.run.phase).toBe('INTERMISSION');
    undo(session, ctx);
    expect(runJson(session)).toBe(beforeInstruct);
    rollbackBattle(session, ctx);
    expect(session.data.run.phase).toBe('BATTLE');
    expect(session.data.run.history_stack).toEqual([]);
  });

  it('次のバトルの開始・ロールバック・再開の後は、直前のバトルへ戻れない', () => {
    const started = winAfterWaiting();
    settleIntermission(started.session, started.ctx);
    startBattle(started.session, started.ctx);
    expect(started.session.won_battle).toBeNull();

    const rolled = winAfterWaiting();
    rollbackIntermission(rolled.session, rolled.ctx, 1);
    expect(canUndo(rolled.session)).toBe(false);

    const loaded = winAfterWaiting();
    const save = loaded.recorder.saves.at(-1) ?? '';
    expect(save).not.toContain('won_battle');
    const resumed = newGameSession(loaded.ctx);
    resumed.data = JSON.parse(save) as GameSession['data'];
    expect(canUndo(resumed)).toBe(false);
  });

  it('バトル開始時に HistoryStack を破棄する', () => {
    const { session, ctx } = setup();
    playBattle(session, ctx);
    confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
    settleIntermission(session, ctx);
    startBattle(session, ctx);
    expect(session.data.run.history_stack).toEqual([]);
  });
});

describe('[M-PIPE-PAUSE-TRIGGER] 時間停止', () => {
  it('敵軍のアクション実行開始で停止し、手動停止は指示可能な自軍ユニットがいる最初のステップで成立する', () => {
    const { session, ctx } = setup();
    expect(startBattle(session, ctx)).toBe('PAUSED');
    const step = session.data.run.battle_state?.step ?? 0;
    expect(step).toBe(147); // [V-NUM-OPENING] 敵の最初の行動
    expect(resumeTime(session, ctx, { stopAtStep: step + 1 })).toBe('PAUSED');
    expect(session.data.run.battle_state?.step).toBe(step + 1);
  });

  it('敵軍のアクション実行開始では、指示可能な自軍ユニットがいなくても停止する', () => {
    const { session, ctx } = setup();
    expect(startBattle(session, ctx)).toBe('PAUSED');
    const state = session.data.run.battle_state;
    const hero = state?.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE');
    if (state === null || state === undefined || hero === undefined) {
      throw new Error('バトル中ではない');
    }
    (hero as { acts: Unit['acts'] }).acts = []; // 以後、自軍に指示可能なユニットがいない
    expect(resumeTime(session, ctx)).toBe('PAUSED');
    expect(state.pause_reason?.code).toBe('ENEMY_START');
    expect(state.step).toBe(157); // 敵の次の行動（指示可能な自軍ユニットがいないまま）
    expect(executableActions(state, hero)).toEqual([]);
  });
});

describe('[M-META-PENDING] [M-META-COMMIT] 巻き戻しの保留と確定', () => {
  it('アンドゥは保留とし、後続の確定操作で1回だけ加算する', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    playOneOperation(session, ctx);
    playOneOperation(session, ctx);
    undo(session, ctx);
    undo(session, ctx);
    expect(session.data.pending).toEqual({ rewind_pending: true, rewind_pending_type: 'UNDO' });
    expect(session.data.meta.total_rewind_count).toBe(0);
    playOneOperation(session, ctx);
    expect(session.data.pending).toEqual({ rewind_pending: false, rewind_pending_type: 'NONE' });
    expect(session.data.meta.total_rewind_count).toBe(1);
  });

  it('バトル中の確定イベントはラン進行ステートをバトル開始時のまま保存する', () => {
    const { session, ctx, recorder } = setup();
    startBattle(session, ctx);
    const battleStartSave = JSON.parse(recorder.saves[0] ?? '');
    playOneOperation(session, ctx);
    undo(session, ctx);
    playOneOperation(session, ctx);
    const commitSave = JSON.parse(recorder.saves.at(-1) ?? '');
    expect(recorder.saves).toHaveLength(2);
    expect(commitSave.run).toEqual(battleStartSave.run);
    expect(commitSave.meta.total_rewind_count).toBe(1);
    expect(commitSave.pending.rewind_pending).toBe(false);
  });

  it('過去インターミッションへのロールバックは補充では確定せず、継承・供犠・決済で確定する', () => {
    const { session, ctx } = setup();
    playBattle(session, ctx);
    settleIntermission(session, ctx);
    playBattle(session, ctx);
    rollbackIntermission(session, ctx, 2);
    enterTransition(session, ctx);
    confirmRefill(session, ctx, 'ATTENDANT_02');
    // 補充確定は ROLLBACK_INTERMISSION の確定イベントではないが、enshrine_anchor の記録で
    // total_rewind_count を読み出すため参照時フラッシュ（[M-META-FLUSH]）により決済される。
    expect(session.data.meta.total_rewind_count).toBe(1);
    expect(session.data.meta.enshrine_anchor.ATTENDANT_02).toEqual({ playthrough: 1, rewind_count: 1 });
  });
});

describe('[M-META-FLUSH] 参照時フラッシュ', () => {
  it('条件式の読み手を作るだけ、また他の変数を読むだけでは保留を確定せず、回数を読んだときに確定する', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    playOneOperation(session, ctx);
    undo(session, ctx);
    const read = conditionReader(session, ctx.masters);
    expect(read('PartyCount', null)).toBe(session.data.run.party.length);
    expect(session.data.pending.rewind_pending).toBe(true);
    expect(session.data.meta.total_rewind_count).toBe(0);
    expect(read('TotalRewindCount', null)).toBe(1);
    expect(read('TotalRewindCount', null)).toBe(1);
    expect(session.data.pending.rewind_pending).toBe(false);
    expect(session.data.meta.total_rewind_count).toBe(1);
  });
});

describe('[M-REWIND-ROLLBACK] ロールバック', () => {
  it('バトル開始時ロールバックはステップ0から最初の時間停止までを再現する', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    const firstPause = runJson(session);
    for (let i = 0; i < 2; i += 1) {
      expect(playOneOperation(session, ctx)).toBe('PAUSED');
    }
    expect(rollbackBattle(session, ctx)).toBe('PAUSED');
    expect(runJson(session)).toBe(firstPause);
    expect(session.data.pending.rewind_pending_type).toBe('ROLLBACK_BATTLE');
  });

  it('過去インターミッションへ復帰し、より後のスナップショットを破棄する', () => {
    const { session, ctx } = setup();
    playBattle(session, ctx);
    const snapshot = session.data.run.im_snapshots[0];
    settleIntermission(session, ctx);
    playBattle(session, ctx);
    expect(session.data.run.im_snapshots.map((entry) => entry.order)).toEqual([1, 2]);
    rollbackIntermission(session, ctx, 1);
    const { run } = session.data;
    expect(run.im_snapshots.map((entry) => entry.order)).toEqual([1]);
    expect(run.history_stack).toEqual([]);
    expect(jsonWithoutKnowledge({ ...run, history_stack: undefined, im_snapshots: undefined })).toBe(
      jsonWithoutKnowledge({ ...snapshot?.state, history_stack: undefined, im_snapshots: undefined }),
    );
    expect(session.data.pending.rewind_pending_type).toBe('ROLLBACK_INTERMISSION');
  });

  it('最初のバトルへ戻ると、供犠と継承を無かったことにして 1-01 を始めから戦える', () => {
    const { session, ctx } = setup();
    startBattle(session, ctx);
    const first = jsonWithoutKnowledge(session.data.run);
    expect(canRollbackToFirst(session, ctx)).toBe(false); // 1-01 のバトル中は「再走：戦闘」と同じ
    expect(() => rollbackToFirst(session, ctx)).toThrow('最初のバトルへ戻れない');
    session.data.run = setup().session.data.run;
    playBattle(session, ctx);
    expect(canRollbackToFirst(session, ctx)).toBe(true);
    settleIntermission(session, ctx);
    startBattle(session, ctx);
    rollbackToFirst(session, ctx);
    expect(session.data.run.im_snapshots).toEqual([]);
    expect(session.data.pending.rewind_pending_type).toBe('ROLLBACK_BATTLE');
    startBattle(session, ctx);
    expect(jsonWithoutKnowledge(session.data.run)).toBe(first);
    expect(session.data.run.foreknown_scenes).toEqual(['SCENE_1_01']);
    expect(session.data.run.forecleared_scenes).toEqual(['SCENE_1_01']);
  });
});

describe('[M-META-SAVEDATA] セーブとロード', () => {
  it('バトル開始時セーブのロードは ROLLBACK_BATTLE の保留を立てて最初の時間停止から再開する', () => {
    const first = setup();
    startBattle(first.session, first.ctx);
    const firstPause = runJson(first.session);
    const loaded = loadGame(first.recorder.saves[0] ?? '', setup().ctx);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) {
      return;
    }
    expect(loaded.battle).toBe('PAUSED');
    expect(runJson(loaded.session)).toBe(firstPause);
    expect(loaded.session.data.pending).toEqual({ rewind_pending: true, rewind_pending_type: 'ROLLBACK_BATTLE' });
  });

  it('現行の save_version は 12 であり、そのセーブはロードできる', () => {
    const { session, ctx, recorder } = setup();
    startBattle(session, ctx);
    const data = JSON.parse(recorder.saves[0] ?? '');
    expect(data.save_version).toBe(12);
    expect(loadGame(JSON.stringify(data), ctx).ok).toBe(true);
  });

  // 1: 初期版。2: BattleState に監視トグル・停止事由・定跡の項目を加えた版（instance_id_seq の追加前）。
  it.each([1, 2, 3, 4, 8, 9, 10, 11])('旧版 save_version %i のセーブはマイグレーションせずロードを拒否する', (oldVersion) => {
    const { session, ctx, recorder } = setup();
    startBattle(session, ctx);
    const data = JSON.parse(recorder.saves[0] ?? '');
    data.save_version = oldVersion;
    expect(loadGame(JSON.stringify(data), ctx)).toEqual({ ok: false, reason: 'VERSION_MISMATCH', save_version: oldVersion });
  });
});

describe('進行の防護', () => {
  it('タイトルの読み取りはバトル中のセーブでも進行を伴わない', () => {
    const { session, ctx, recorder } = setup();
    startBattle(session, ctx);
    const serialized = recorder.saves[0] ?? '';
    const peeked = peekSave(serialized);
    expect(peeked?.run.phase).toBe('BATTLE');
    expect(JSON.stringify(peeked)).toBe(serialized); // 読み取りはステートを進めない
    expect(peekSave(JSON.stringify({ ...JSON.parse(serialized), save_version: 2 }))).toBeNull();
  });

  it('時間停止にも決着にも到達しない進行は、際限なく回らず不整合として検出する', () => {
    const { session, ctx } = setup();
    // 決定主体が常にパスを返し、自軍にも実行可能手がない局面（[M-PIPE-PAUSE-TRIGGER] のいずれも成立しない）。
    const passing: GameContext = { ...ctx, foeDecision: () => ({ kind: 'PASS' }) };
    startBattle(session, passing, { maxSteps: 1 });
    for (const unit of session.data.run.battle_state?.units ?? []) {
      if (unit !== null) {
        unit.acts = [];
      }
    }
    expect(() => resumeBattle(session, passing)).toThrow(/ステップ進行した/);
  });
});

function effectiveStartupOf(unit: Unit): number {
  return unit.acts.find((action) => action.instance_id === unit.last_act?.instance_id)!.base_params.step_startup;
}

describe('[M-PIPE-P8-DECISION] 指示の受け付け', () => {
  it('時間停止せずに歩進を終えた時点でも、実行可能な自軍アクションを確定できる', () => {
    const { session, ctx: base } = setup();
    const ctx: GameContext = { ...base, foeDecision: () => ({ kind: 'PASS' }) };
    let result = startBattle(session, ctx, { watchDefault: 'ALL_OFF', maxSteps: 1 });
    const state = session.data.run.battle_state;
    if (state === null) {
      throw new Error('バトル中ではない');
    }
    const heroOf = (): Unit => state.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE')!;
    while (executableActions(state, heroOf()).length === 0 && state.step < 400) {
      result = resumeBattle(session, ctx, { maxSteps: 1 });
    }
    const hero = heroOf();
    const action = executableActions(state, hero)[0];
    expect(result).toBe('RUNNING'); // 再生中（時間停止事由は成立していない）
    expect(state.pause_reason).toBeNull();
    instruct(session, ctx, hero.unit_id, action.instance_id, { maxSteps: 1 });
    expect(hero.last_act?.instance_id).toBe(action.instance_id);
  });

  // 敵は 150 で最初の通常アクションを始め、以後はパスする。
  function strikeOnce(ctx: GameContext): GameContext {
    let begun = -1;
    return {
      ...ctx,
      foeDecision: (state, unit) => {
        const action = executableActions(state, unit).find((candidate) => candidate.base_params.step_startup > 0);
        if (state.step < 150 || action === undefined || (begun >= 0 && begun !== state.step)) {
          return { kind: 'PASS' };
        }
        begun = state.step;
        return { kind: 'ACT', instanceId: action.instance_id };
      },
    };
  }

  // 1歩ずつ target まで進めた周回。instructAt の歩では、時間停止せずに歩進を終えた時点で最初の手を指示する。
  function walk(target: number, instructAt: number | null) {
    const { session, ctx: base } = setup();
    const ctx = strikeOnce(base);
    const unit = (side: 'MINE' | 'FOE') => session.data.run.battle_state!.units.find((entry): entry is Unit => entry !== null && entry.side === side)!;
    let result = startBattle(session, ctx, { watchDefault: 'ALL_OFF', maxSteps: 1 });
    while (session.data.run.battle_state!.step < target) {
      const state = session.data.run.battle_state!;
      if (state.step === instructAt && result === 'RUNNING') {
        result = instruct(session, ctx, unit('MINE').unit_id, executableActions(state, unit('MINE'))[0].instance_id, { maxSteps: 1 });
      } else {
        result = result === 'PAUSED' ? resumeTime(session, ctx, { maxSteps: 1 }) : resumeBattle(session, ctx, { maxSteps: 1 });
      }
    }
    return { session, ctx, unit, result };
  }

  it('[M-UI-PLAYBACK]「描画する時点」時間停止せずに指示しても、そのステップの処理を飛ばさない', () => {
    const startup = effectiveStartupOf(walk(150, null).unit('FOE'));
    const due = 150 + startup;
    expect(walk(due - 1, null).unit('FOE').state).toBe('STARTUP');
    expect(walk(due, null).unit('FOE').state).not.toBe('STARTUP');
    for (const at of [due - 2, due - 1]) {
      expect(walk(due - 1, at === due - 1 ? null : at).unit('FOE').state).toBe('STARTUP');
      expect(walk(due, at).unit('FOE').state).not.toBe('STARTUP'); // 指示しても、敵は同じ歩に発動する
    }
  });

  it('「描画する時点」1歩ずつ進めても、続けて進めても、同じ盤面に至る', () => {
    const { session, ctx: base } = setup();
    const ctx = strikeOnce(base);
    startBattle(session, ctx, { watchDefault: 'ALL_OFF', maxSteps: 1 });
    resumeBattle(session, ctx, { maxSteps: 140 });
    const stepped = walk(140, null);
    expect(session.data.run.battle_state).toEqual(stepped.session.data.run.battle_state);
  });

  it('「描画する時点」時間停止せずに出した指示を取り消し、続きを進めると、指示しなかったときと同じ盤面に至る', () => {
    const { session, ctx, unit } = walk(152, 151);
    expect(unit('MINE').state).not.toBe('THOUGHT');
    undo(session, ctx);
    expect(session.data.run.battle_state!.step).toBe(151);
    expect(unit('MINE').state).toBe('THOUGHT');
    resumeBattle(session, { ...ctx, foeDecision: () => ({ kind: 'PASS' }) }, { maxSteps: 1 });
    expect(session.data.run.battle_state!.units).toEqual(walk(152, null).session.data.run.battle_state!.units);
  });
});

describe('[I-STATE-JSON] シリアライズ制約', () => {
  it('セーブデータ・HistoryStack の各項目は JSON 往復と構造化複製で一致する', () => {
    const { session, ctx, recorder } = setup();
    playBattle(session, ctx);
    confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'ACTION', class_id: 'ACT_MUSOU_AR3' });
    const values: unknown[] = [...recorder.saves.map((text) => JSON.parse(text)), ...session.data.run.history_stack];
    for (const value of values) {
      expect(JSON.parse(JSON.stringify(value))).toEqual(structuredClone(value));
    }
  });
});

// 巻き戻しを含まない操作列。
function playStraight(session: GameSession, ctx: GameContext): void {
  playBattle(session, ctx);
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
  settleIntermission(session, ctx);
  playBattle(session, ctx);
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'ACTION', class_id: 'ACT_RUSH_AR4_DORN' });
  confirmSacrifice(session, ctx, 'ATTENDANT_01');
  enterTransition(session, ctx);
  confirmRefill(session, ctx, 'ATTENDANT_02');
  confirmRefill(session, ctx, 'ATTENDANT_03');
  settleIntermission(session, ctx);
}

// 上と同じ実効操作に、アンドゥ・両ロールバック・ロードを差し挟んだ操作列。
function playWithRewinds(ctx: GameContext, recorder: { saves: string[] }): GameSession {
  const session = newGameSession(ctx);
  startBattle(session, ctx);
  for (let i = 0; i < 3; i += 1) {
    playOneOperation(session, ctx);
  }
  undo(session, ctx);
  let result = playOneOperation(session, ctx);
  while (result === 'PAUSED') {
    result = playOneOperation(session, ctx);
  }
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'ACTION', class_id: 'ACT_SLASH_AR3' });
  undo(session, ctx);
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
  settleIntermission(session, ctx);
  undo(session, ctx);
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
  settleIntermission(session, ctx);

  startBattle(session, ctx);
  for (let i = 0; i < 4; i += 1) {
    playOneOperation(session, ctx);
  }
  rollbackBattle(session, ctx);
  for (let i = 0; i < 4; i += 1) {
    playOneOperation(session, ctx);
  }
  undo(session, ctx);
  result = 'PAUSED';
  while (result === 'PAUSED') {
    result = playOneOperation(session, ctx);
  }
  rollbackIntermission(session, ctx, 1);
  confirmInherit(session, ctx, 'ATTENDANT_01', { kind: 'MAX_HP' });
  settleIntermission(session, ctx);
  expect(playBattle(session, ctx)).toBe('WIN');

  // バトルクリア決済完了時のセーブからロードして続行する。
  const loaded = loadGame(recorder.saves.at(-1) ?? '', ctx);
  if (!loaded.ok) {
    throw new Error('ロードに失敗した');
  }
  const resumed = loaded.session;
  confirmInherit(resumed, ctx, 'ATTENDANT_01', { kind: 'ACTION', class_id: 'ACT_RUSH_AR4_DORN' });
  confirmSacrifice(resumed, ctx, 'ATTENDANT_01');
  enterTransition(resumed, ctx);
  confirmRefill(resumed, ctx, 'ATTENDANT_02');
  confirmRefill(resumed, ctx, 'ATTENDANT_03');
  settleIntermission(resumed, ctx);
  return resumed;
}

describe('[I-PLAN-MILESTONE] M3 受け入れ線：同一操作列の再走で全ステートが一致', () => {
  it('同一操作列を2回走らせると、セーブデータ全体と保存列が一致する', () => {
    const a = setup();
    const b = setup();
    const sessionA = playWithRewinds(a.ctx, a.recorder);
    const sessionB = playWithRewinds(b.ctx, b.recorder);
    expect(JSON.stringify(sessionA.data)).toBe(JSON.stringify(sessionB.data));
    expect(a.recorder.saves).toEqual(b.recorder.saves);
    expect(sessionA.data.meta.total_rewind_count).toBeGreaterThan(0);
  });

  it('アンドゥ・ロールバック・ロードを経た再走は、巻き戻しのない操作列とラン進行ステートが一致する', () => {
    const straight = setup();
    playStraight(straight.session, straight.ctx);
    const rewound = setup();
    const session = playWithRewinds(rewound.ctx, rewound.recorder);
    expect(runJson(session)).toBe(runJson(straight.session));
    expect(session.data.run.hero_acts.map((action) => action.instance_id)).toEqual(
      straight.session.data.run.hero_acts.map((action) => action.instance_id),
    );
  });
});

describe('[M-UI-CONFIG] 監視トグルの既定の再適用', () => {
  it('バトル開始時セーブからの再開でも、その時点の既定を適用する', () => {
    const { session, ctx, recorder } = setup();
    startBattle(session, ctx, { watchDefault: 'ALL_OFF' });
    const serialized = recorder.saves[0] ?? '';
    const loaded = loadGame(serialized, setup().ctx, { watchDefault: 'BY_SYSTEM' });
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) {
      return;
    }
    const state = loaded.session.data.run.battle_state;
    const hero = state?.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE');
    const martial = hero?.acts.find((action) => action.master_ref === 'ACT_SLASH_AR3');
    const mind = hero?.acts.find((action) => action.master_ref === 'ACT_MIND_AR3');
    expect(state?.watching[martial?.instance_id ?? '']).toMatchObject({ HIT_FRONT: true, HIT_BACK: true, EVADE_FRONT: true, EVADE_BACK: true, STUN: false });
    expect(state?.watching[mind?.instance_id ?? '']).toMatchObject({ STUN: true, EVADE_FRONT: true, EVADE_BACK: true, HIT_FRONT: false });
  });
});
