// [V-TEST-REFAI]［初見と既知の軸］打ち方の軸「読まない」の 1.〜3.。
// 1. 見えている脅威を避ける：選ぶ時点でアクション監視（[M-UI-WATCH]）が『スタン』未充足、または武技で『前列命中』
//    『後列命中』のいずれも充足しない手は、判定のよい別の実行可能な手があれば選ばない。避けて選び直した手が
//    パスになるときは避けない。
// 2. 断たれた手・外れた手の選び直し：発生中に断たれた手、どの敵にも当たらなかった武技は、選んだ決定点までアンドゥで戻り、
//    断たれた（外れた）ステップまで候補から除いて選び直す（［供犠の誘いの検証］代理3の型）。同じバトルの中で同じ手が
//    2度目に断たれ・外れたとき、および選び直しても同じステップに断たれ・外れたときは受け入れる。
// 3. 根源武技の選び直し：相手陣営のマスターの根源武技が発生したら、思考を続ければ拍止めが発動より前に着弾するか、
//    通る中断が実行可能な最後の決定点（[A-SEARCH-MOVEGEN]「拍止め」）まで戻り、相手の同じ思考の間は
//    (a) 拍止め (b) 通る中断（所持順の最初） (c) パス の順で選ぶ。
//    再び発生すれば、戻った決定点より前の思考（主人公マスターの思考の開始が前のもの）にある該当する決定点のうち最後のものへ戻る。
//    該当する決定点がなくなれば受け入れる。
//    乱数を用いない（[A-CORE-DETERMINISM]#1）。

import { ROOT_COUNTER_ID } from '../../src/ai/constants.js';
import { isRootAction, opposingMaster } from '../../src/ai/movegen.js';
import { executableActions, type Decision, type DecisionProvider } from '../../src/engine/decision.js';
import { currentDefense } from '../../src/engine/defense.js';
import {
  effectiveAtk,
  effectiveDmgHpCenti,
  effectiveRange,
  effectiveStepStartup,
  effectiveStepThought,
} from '../../src/engine/effective.js';
import { hasFlag } from '../../src/engine/flags.js';
import { canUndo, undo } from '../../src/engine/game/rewind.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import type { ActionInstance, BattleState, Unit } from '../../src/engine/types.js';
import { evaluateActionWatch } from '../../src/engine/watch.js';
import { STEP_DEPS, type StepObserver } from './runner.js';

// 選び直しの上限。超えれば代理の規則の誤りとして止める。
const RESELECT_LIMIT = 200;

export interface NoviceCounts {
  avoided: number; // 1. で見えている脅威を避けた回数
  cut: number; // 2. で断たれた手を選び直した回数
  missed: number; // 2. で外れた武技を選び直した回数
  accepted: number; // 再び断たれ・外れて受け入れた回数
  root: number; // 3. で根源武技を受けて選び直した回数
  rootAccepted: number; // 3. で選び直せずに受け入れた回数
}

export interface NovicePlay {
  readonly provider: DecisionProvider;
  readonly observe: StepObserver;
  readonly counts: NoviceCounts;
}

function heroOf(state: BattleState): Unit | undefined {
  return state.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
}

function foeHpSum(state: BattleState): number {
  return state.units.reduce((sum, unit) => (unit !== null && unit.side !== 'MINE' ? sum + unit.hp : sum), 0);
}

// 相手陣営のマスターが思考を始めたステップ。思考中でなければ null。
function rivalThoughtStart(state: BattleState, hero: Unit): number | null {
  const rival = opposingMaster(state, hero);
  return rival === null || rival.state !== 'THOUGHT' ? null : state.step - rival.elapsed_thought;
}

// 3. の決定点の条件：相手陣営のマスターが思考中で、思考を続ければ拍止めが根源武技の発動より前のステップに着弾する。
function counterInTime(state: BattleState, hero: Unit): boolean {
  const rival = opposingMaster(state, hero);
  const root = rival?.acts.find(isRootAction);
  const counter = hero.acts.find((action) => action.master_ref === ROOT_COUNTER_ID);
  if (rival === null || root === undefined || counter === undefined || rival.state !== 'THOUGHT' || hero.state !== 'THOUGHT') {
    return false;
  }
  const left = Math.max(effectiveStepThought(rival, root) - rival.elapsed_thought, 0) + effectiveStepStartup(rival, root);
  return Math.max(effectiveStepThought(hero, counter) - hero.elapsed_thought, 0) + effectiveStepStartup(hero, counter) < left;
}

// 根源武技の発動までのステップ数。相手陣営のマスターが思考中でなければ null。
function rootLeft(state: BattleState, hero: Unit): number | null {
  const rival = opposingMaster(state, hero);
  const root = rival?.acts.find(isRootAction);
  if (rival === null || root === undefined || rival.state !== 'THOUGHT') {
    return null;
  }
  return Math.max(effectiveStepThought(rival, root) - rival.elapsed_thought, 0) + effectiveStepStartup(rival, root);
}

// 3. の通る中断：相手陣営のマスターへ通り、根源武技の発動より前に着弾するスタン付与の武技（拍止め・根源武技を除く）。
function passingInterrupts(state: BattleState, hero: Unit): ActionInstance[] {
  const rival = opposingMaster(state, hero);
  const left = rootLeft(state, hero);
  if (rival === null || left === null) {
    return [];
  }
  return executableActions(state, hero).filter(
    (action) =>
      hasFlag(action.sys_flags, 'FLAG_MARTIAL') &&
      action.base_params.stun &&
      action.master_ref !== ROOT_COUNTER_ID &&
      !isRootAction(action) &&
      effectiveAtk(hero, action) >= currentDefense(rival) &&
      Math.abs(rival.pos_idx - hero.pos_idx) <= effectiveRange(hero, action) &&
      effectiveStepStartup(hero, action) < left,
  );
}

function isOrdinaryStrike(unit: Unit, action: ActionInstance): boolean {
  return (
    hasFlag(action.sys_flags, 'FLAG_MARTIAL') &&
    !isRootAction(action) &&
    action.master_ref !== ROOT_COUNTER_ID &&
    effectiveDmgHpCenti(unit, action) > 0
  );
}

// 1. の判定：発動前に断たれる、または武技がどの敵にも当たらない。
function visiblyBad(state: BattleState, unit: Unit, action: ActionInstance): boolean {
  if (isRootAction(action) || action.master_ref === ROOT_COUNTER_ID) {
    return false;
  }
  const watch = evaluateActionWatch(state, unit, action, STEP_DEPS);
  if (watch.STUN.status === 'UNMET') {
    return true;
  }
  return isOrdinaryStrike(unit, action) && watch.HIT_FRONT.status !== 'MET' && watch.HIT_BACK.status !== 'MET';
}

export function novicePlay(standIn: DecisionProvider, session: GameSession, ctx: GameContext): NovicePlay {
  const counts: NoviceCounts = { avoided: 0, cut: 0, missed: 0, accepted: 0, root: 0, rootAccepted: 0 };
  // 3. の決定点（思考を続ければ拍止めが間に合うもの）と、相手の思考の開始ステップ。
  let points: { step: number; thought: number; own: number }[] = [];
  const tried = new Map<number, number>(); // 相手の思考の開始 → 最後に戻った決定点の主人公の思考の開始
  let waiting: number | null = null; // 拍止めを待つ相手の思考の開始
  let rivalThought: number | null = null; // 直前に観測した相手の思考の開始
  let exclude: { instance: string; until: number } | null = null;
  const reselected = new Set<string>(); // 選び直したことのある手
  const failSteps = new Set<number>(); // 選び直した断たれ・外れのステップ
  let move: { step: number; instance: string } | null = null;
  let previous: { state: Unit['state']; instance: string | null; elapsed: number; startup: number; foeHp: number } | null = null;

  const choose = (state: BattleState, unit: Unit): Decision => {
    const excluded = exclude !== null && state.step < exclude.until ? exclude.instance : null;
    let view = excluded === null ? unit : { ...unit, acts: unit.acts.filter((act) => act.instance_id !== excluded) };
    let decision = standIn(state, view);
    // 1. 見えている脅威を避ける。判定のよい別の実行可能な手がある間、避けた手を除いて選び直す。
    for (;;) {
      if (decision.kind !== 'ACT') {
        break;
      }
      const chosenId = decision.instanceId;
      const chosen = view.acts.find((act) => act.instance_id === chosenId);
      if (chosen === undefined || !visiblyBad(state, unit, chosen)) {
        break;
      }
      const others = executableActions(state, view).filter((act) => act !== chosen);
      if (!others.some((act) => !visiblyBad(state, unit, act))) {
        break;
      }
      const avoidedView = { ...view, acts: view.acts.filter((act) => act !== chosen) };
      const retry = standIn(state, avoidedView);
      // 避けた結果がパス（待機手を含む）になるときは避けない。避けても脅威は変わらず、局面だけが止まる。
      if (retry.kind !== 'ACT') {
        break;
      }
      counts.avoided += 1;
      view = avoidedView;
      decision = retry;
    }
    return decision;
  };

  const provider: DecisionProvider = (state, unit) => {
    if (unit.side !== 'MINE' || unit.unit_kind !== 'MASTER') {
      return standIn(state, unit);
    }
    const thought = rivalThoughtStart(state, unit);
    if (waiting !== null && thought === waiting) {
      const counter = executableActions(state, unit).find((action) => action.master_ref === ROOT_COUNTER_ID);
      const strike = counter ?? passingInterrupts(state, unit)[0];
      return strike === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: strike.instance_id };
    }
    waiting = null;
    if (thought !== null && (counterInTime(state, unit) || passingInterrupts(state, unit).length > 0)) {
      points.push({ step: state.step, thought, own: state.step - unit.elapsed_thought });
    }
    const decision = choose(state, unit);
    if (decision.kind === 'ACT') {
      move = { step: state.step, instance: decision.instanceId };
    }
    return decision;
  };

  const snapshot = (state: BattleState) => {
    const hero = heroOf(state);
    const action = hero?.last_act === null || hero === undefined ? undefined : hero.acts.find((act) => act.instance_id === hero.last_act!.instance_id);
    previous =
      hero === undefined
        ? null
        : {
            state: hero.state,
            instance: hero.state === 'STARTUP' && action !== undefined ? action.instance_id : null,
            elapsed: hero.elapsed_startup,
            startup: hero.state === 'STARTUP' && action !== undefined ? effectiveStepStartup(hero, action) : 0,
            foeHp: foeHpSum(state),
          };
  };

  const rewindTo = (step: number) => {
    do {
      undo(session, ctx);
    } while (canUndo(session) && (session.data.run.battle_state?.step ?? 0) > step);
    move = null;
    const restored = session.data.run.battle_state;
    const at = restored?.step ?? 0;
    points = points.filter((point) => point.step < at);
    if (restored === null) {
      previous = null;
      rivalThought = null;
    } else {
      snapshot(restored);
      const hero = heroOf(restored);
      rivalThought = hero === undefined ? null : rivalThoughtStart(restored, hero);
    }
  };

  const observe: StepObserver = (state) => {
    const hero = heroOf(state);
    // 3. 根源武技の選び直し。
    const rival = hero === undefined ? null : opposingMaster(state, hero);
    const firing =
      rival !== null &&
      rival.state === 'STARTUP' &&
      rival.last_act !== null &&
      rival.acts.some((action) => action.instance_id === rival.last_act!.instance_id && isRootAction(action));
    if (firing && rivalThought !== null) {
      const thought = rivalThought;
      const before = tried.get(thought);
      const target = [...points].reverse().find((point) => point.thought === thought && (before === undefined || point.own < before));
      rivalThought = null;
      if (target === undefined || !canUndo(session)) {
        counts.rootAccepted += 1;
      } else {
        if (counts.root >= RESELECT_LIMIT) {
          throw new Error(`初見の根源武技の選び直しが ${RESELECT_LIMIT} 回を超えた`);
        }
        counts.root += 1;
        tried.set(thought, target.own);
        rewindTo(target.step);
        waiting = thought;
        return 'REWOUND';
      }
    } else if (hero !== undefined) {
      rivalThought = rivalThoughtStart(state, hero) ?? (rival?.state === 'STARTUP' ? rivalThought : null);
    }
    const before = previous;
    snapshot(state);
    if (hero === undefined || before === null || before.state !== 'STARTUP' || before.instance === null || move === null) {
      return undefined;
    }
    if (before.instance !== move.instance) {
      return undefined;
    }
    const stillCharging = hero.state === 'STARTUP' && hero.last_act?.instance_id === before.instance;
    if (stillCharging) {
      return undefined;
    }
    const action = hero.acts.find((act) => act.instance_id === before.instance);
    const fired = before.elapsed + 1 >= before.startup; // 観測は各ステップを終える前（[M-UI-PLAYBACK]「描画する時点」）に行う
    const cut = !fired;
    const missed = fired && action !== undefined && isOrdinaryStrike(hero, action) && foeHpSum(state) >= before.foeHp;
    if (!cut && !missed) {
      return undefined;
    }
    if (failSteps.has(state.step) || reselected.has(move.instance) || !canUndo(session)) {
      counts.accepted += 1;
      move = null;
      return undefined;
    }
    if (counts.cut + counts.missed >= RESELECT_LIMIT) {
      throw new Error(`初見の選び直しが ${RESELECT_LIMIT} 回を超えた`);
    }
    const target = move;
    failSteps.add(state.step);
    reselected.add(target.instance);
    exclude = { instance: target.instance, until: state.step + 1 }; // 断たれた（外れた）ステップまで
    if (cut) {
      counts.cut += 1;
    } else {
      counts.missed += 1;
    }
    rewindTo(target.step);
    return 'REWOUND';
  };

  return { provider, observe, counts };
}
