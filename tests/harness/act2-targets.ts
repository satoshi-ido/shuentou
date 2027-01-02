// [V-TEST-REFAI]【目標勝率】「アクト2の目標」を確かめる打ち手と手順。
// 初見：［初見と既知の軸］の初見の代理。既知：傷を受けるたびにアンドゥで戻り、選べる手を比べて最もよい手を選び直す打ち手。
// 1-01 の後に従者01を供犠し（［削る打撃の検証］「アクト1の供犠」）、2-02 に供犠なしで臨む。乱数を用いない（[A-CORE-DETERMINISM]#1）。

import type { SaveData } from '../../src/engine/meta/types.js';
import { executableActions, type DecisionProvider } from '../../src/engine/decision.js';
import { attempt, nextUndo, type Attempt, type Counter } from './retry-play.js';
import { createRun, decisionMemo, playerDecisionInterrupt, playIntermission, playScene, sacrificeTarget, type RefPolicy } from './runner.js';
import { installProxy } from './strip-proxy.js';

const FIXED_ATTENDANT = 'ATTENDANT_01';
// 既知の打ち手：見直す被弾の下限（HP）、手を比べるときに先を見る歩数、選び直しの上限、敗北した後に戻る回数の上限。
const REVIEW_DAMAGE = 6;
const LOOK_AHEAD = 80;
const RESELECT_LIMIT = 400;
const LAST_UNDOS = 30;
// 手を替えるのは、差（主人公と敵マスターの残りHPの割合の差）がこの値を超えてよくなるときに限る。
const SCORE_MARGIN = 0.02;
// 直前の決定点に加え、この歩数より前の決定点も見直す。
const EARLIER_STEPS = 30;
const ROOT_MARTIAL_ID = 'ACT_ROOT_MARTIAL';

export interface TargetBattle {
  readonly scene: string;
  readonly win: boolean;
  readonly rootLoss: boolean; // 敗北が敵マスターの根源武技による（「敗北の原因の条件」）
  readonly arriveHp: number;
  readonly hp: number; // シーンを終えた時点の現在HP（敗北は0）
  readonly maxHp: number; // シーンの開始時の最大HP
  readonly steps: number;
  readonly data: string; // 終えた時点のセーブデータの直列化
}

// 到達局面から初見の代理で1回戦う。data が null なら周回の最初から。
export function noviceBattle(data: string | null, policy: RefPolicy): TargetBattle {
  const { session, ctx } = data === null ? createRun() : createRun(JSON.parse(data) as SaveData);
  const { current_scene_id: scene, hero_hp: arriveHp, hero_max_hp: maxHp } = session.data.run;
  const players = installProxy(session, ctx, scene, 'NOVICE');
  let rootOn = false;
  try {
    const outcome = playScene(session, ctx, policy, (state) => {
      const foe = state.units.find((unit) => unit !== null && unit.side === 'FOE' && unit.unit_kind === 'MASTER');
      rootOn = foe?.state === 'STARTUP' && foe.last_act?.class_id === ROOT_MARTIAL_ID;
      return players.observe(state);
    });
    const win = outcome.result === 'WIN';
    const foe = session.data.run.battle_state?.units.find((unit) => unit !== null && unit.side === 'FOE' && unit.unit_kind === 'MASTER');
    return {
      scene,
      win,
      rootLoss: !win && (rootOn || foe?.last_act?.class_id === ROOT_MARTIAL_ID),
      arriveHp,
      hp: win ? session.data.run.hero_hp : 0,
      maxHp,
      steps: outcome.steps,
      data: JSON.stringify(session.data),
    };
  } finally {
    players.cleanup();
  }
}

// インターミッションを終える。継承は方針の規則による。
export function intermission(data: string, policy: RefPolicy, turn: number, sacrifice: boolean): string {
  const { session, ctx } = createRun(JSON.parse(data) as SaveData);
  playIntermission(session, ctx, policy, turn, sacrifice ? (sacrificeTarget(session.data.run) ?? FIXED_ATTENDANT) : null);
  return JSON.stringify(session.data);
}

// 差し替えた決定に従い、差し替えのない決定点では参照プレイヤーAIの手を選ぶ。
function planned(plan: readonly Counter[]): (state: Parameters<DecisionProvider>[0], unit: Parameters<DecisionProvider>[1], reference: DecisionProvider) => ReturnType<DecisionProvider> {
  return (state, unit, reference) => {
    if (unit.unit_kind !== 'MASTER') {
      return reference(state, unit);
    }
    const counter = plan.findLast((entry) =>
      entry.kind === 'ACT' ? entry.step === state.step : entry.step <= state.step && state.step < entry.until,
    );
    if (counter?.kind === 'WAIT') {
      return { kind: 'PASS' };
    }
    if (counter?.kind === 'ACT' && executableActions(state, unit).some((action) => action.instance_id === counter.instanceId)) {
      return { kind: 'ACT', instanceId: counter.instanceId };
    }
    return reference(state, unit);
  };
}

class Stop extends Error {}

// stopAt までの展開を見て、主人公と敵マスターの残りHPの割合の差を返す。
function peek(start: string, policy: RefPolicy, plan: readonly Counter[], stopAt: number): number {
  const { session, ctx } = createRun(JSON.parse(start) as SaveData);
  const max = session.data.run.hero_max_hp;
  let hp = session.data.run.hero_hp;
  let foe = 0;
  let foeMax = 1;
  playerDecisionInterrupt.rule = planned(plan);
  try {
    const outcome = playScene(session, ctx, policy, (state) => {
      for (const unit of state.units) {
        if (unit === null || unit.unit_kind !== 'MASTER') {
          continue;
        }
        if (unit.side === 'MINE') {
          hp = unit.hp;
        } else {
          foe = unit.hp;
          foeMax = unit.max_hp;
        }
      }
      if (state.step >= stopAt) {
        throw new Stop();
      }
    });
    return outcome.result === 'WIN' ? hp / max + 1 : -9;
  } catch (error) {
    if (!(error instanceof Stop)) {
      throw error;
    }
    return hp / max - foe / foeMax;
  } finally {
    playerDecisionInterrupt.rule = null;
  }
}

// 到達局面から既知の打ち手で1回戦う。被弾を早い順に見て、直前の決定点の手を比べて替える。
// それでも敗れるときは、遅い被弾から順に戻って別の手を試す（［再挑戦の測定］の取消を使う打ち手）。
export function readerBattle(start: string, policy: RefPolicy): TargetBattle {
  const { current_scene_id: scene, hero_hp: arriveHp, hero_max_hp: maxHp } = createRun(JSON.parse(start) as SaveData).session.data.run;
  decisionMemo.cache = new Map();
  try {
    let plan: Counter[] = [];
    let current: Attempt = attempt(start, policy, plan);
    let from = 0;
    let reselected = 0;
    while (reselected <= RESELECT_LIMIT) {
      const hit = current.hits.find((entry) => entry.step > from && entry.damage >= REVIEW_DAMAGE);
      if (hit === undefined) {
        break;
      }
      from = hit.step;
      const stopAt = hit.step + LOOK_AHEAD;
      let best: { score: number; plan: Counter[] | null } = { score: peek(start, policy, plan, stopAt) + SCORE_MARGIN, plan: null };
      const points = [
        current.points.find((point) => point.step >= hit.begin && point.step < hit.step),
        current.points.findLast((point) => point.step < hit.step && point.chosen !== null),
        current.points.findLast((point) => point.step < hit.step - EARLIER_STEPS && point.chosen !== null),
      ];
      const seen = new Set<number>();
      for (const point of points) {
        if (point === undefined || seen.has(point.step)) {
          continue;
        }
        seen.add(point.step);
        const kept = plan.filter((counter) => counter.step < point.step);
        const options: Counter[] = point.options
          .filter((instanceId) => instanceId !== point.chosen)
          .map((instanceId) => ({ step: point.step, kind: 'ACT', instanceId }));
        if (point.chosen !== null) {
          options.push({ step: point.step, kind: 'WAIT', until: hit.step });
        }
        for (const option of options) {
          reselected += 1;
          const next = [...kept, option];
          const score = peek(start, policy, next, stopAt);
          if (score > best.score) {
            best = { score, plan: next };
          }
        }
      }
      if (best.plan !== null) {
        plan = best.plan;
        current = attempt(start, policy, plan);
        from = Math.min(from, plan.at(-1)!.step + 1);
      }
    }
    const tried = new Set<string>();
    for (let back = 0; current.result !== 'WIN' && back < LAST_UNDOS; back += 1) {
      const next = nextUndo(current, plan, tried);
      if (next === null) {
        break;
      }
      const result = attempt(start, policy, next);
      if (result.result === 'WIN' || result.dealt > current.dealt || (result.dealt === current.dealt && result.steps > current.steps)) {
        current = result;
        plan = next;
      }
    }
    // 選んだ手順で戦い直し、次のシーンへ渡す周回データを得る。
    const { session, ctx } = createRun(JSON.parse(start) as SaveData);
    playerDecisionInterrupt.rule = planned(plan);
    const outcome = playScene(session, ctx, policy, () => undefined);
    const win = outcome.result === 'WIN';
    return { scene, win, rootLoss: false, arriveHp, hp: win ? session.data.run.hero_hp : 0, maxHp, steps: outcome.steps, data: JSON.stringify(session.data) };
  } finally {
    playerDecisionInterrupt.rule = null;
    decisionMemo.cache = null;
  }
}

// 1-01 から 2-01 までを初見の代理で通し、供犠なしで 2-02 に臨む局面を返す。
export function arriveAtAct2(policy: RefPolicy): string {
  const first = noviceBattle(null, policy);
  const second = noviceBattle(intermission(first.data, policy, 0, true), policy);
  const third = noviceBattle(intermission(second.data, policy, 1, false), policy);
  if (!first.win || !second.win || !third.win) {
    throw new Error(`2-02 に着く前に敗れた：${policy} ${[first, second, third].map((battle) => `${battle.scene}=${battle.win}`).join(' ')}`);
  }
  return intermission(third.data, policy, 2, false);
}

export type TargetKey = 'N_202' | 'N_203_S0' | 'N_203_S1' | 'N_204_S1' | 'N_204_S2' | 'R_203_S0' | 'R_204_S1' | 'R_204_S0';
export type TargetRecord = Partial<Record<TargetKey, TargetBattle>>; // 前のシーンに敗れて着かなかったものは含まない

export function noviceTargets(start: string, policy: RefPolicy): TargetRecord {
  const second = noviceBattle(start, policy);
  if (!second.win) {
    return { N_202: second };
  }
  const without = noviceBattle(intermission(second.data, policy, 3, false), policy);
  const third = noviceBattle(intermission(second.data, policy, 3, true), policy);
  if (!third.win) {
    return { N_202: second, N_203_S0: without, N_203_S1: third };
  }
  return {
    N_202: second,
    N_203_S0: without,
    N_203_S1: third,
    N_204_S1: noviceBattle(intermission(third.data, policy, 4, false), policy),
    N_204_S2: noviceBattle(intermission(third.data, policy, 4, true), policy),
  };
}

export function readerTargets(start: string, policy: RefPolicy): TargetRecord {
  const second = readerBattle(start, policy);
  if (!second.win) {
    return {};
  }
  const third = readerBattle(intermission(second.data, policy, 3, false), policy);
  if (!third.win) {
    return { R_203_S0: third };
  }
  return {
    R_203_S0: third,
    R_204_S1: readerBattle(intermission(third.data, policy, 4, true), policy),
    R_204_S0: readerBattle(intermission(third.data, policy, 4, false), policy),
  };
}
