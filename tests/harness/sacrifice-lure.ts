// [V-TEST-REFAI]［供犠の誘いの検証］代理ごとに 1-01 を戦い、1-01 後のインターミッションで供犠する・しないの
// 2通りから 1-02 を戦う。代理3は代理1の打ち方にアンドゥによる選び直しを加える。代理4（測定用）は、断たれた手を
// アンドゥで取り消し、以後のバトルを通じて避ける。

import type { DecisionProvider } from '../../src/engine/decision.js';
import { confirmInherit, confirmSacrifice, settleIntermission } from '../../src/engine/game/intermission.js';
import { canUndo, undo } from '../../src/engine/game/rewind.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import { inheritPool, type InheritTarget } from '../../src/engine/progress/inherit.js';
import type { BattleState, Unit } from '../../src/engine/types.js';
import { createRun, MASTERS, playerDecisionOverride, playScene } from './runner.js';
import { ownedReachingAttacks } from './stand-ins.js';

// 1-01 後の供犠の対象（アクト1の同行従者はリナのみ：[M-TMPL-ENEMY-1-02]【供犠の誘い】）。
export const LURE_VICTIM = 'ATTENDANT_01';

export interface LureBattle {
  readonly sceneId: string;
  readonly result: string;
  readonly steps: number;
  readonly minHp: number; // 主人公マスターの最低HP
  readonly startHp: number;
  readonly maxHp: number;
  readonly rootLoss: boolean; // 敗北が敵マスターの根源武技の着弾による
  readonly foeHp: number; // 決着時（または打ち切り時）の敵マスターのHP
  readonly reselections: number; // 代理3がアンドゥで選び直した回数（代理1・代理2は0）
}

export interface LureOutcome {
  readonly scene101: LureBattle;
  // 1-01 後に供犠しない。継承プールの各項目を継承した試行（キーは class_id または MAX_HP）。1-01 で敗北した場合は空。
  readonly kept: Readonly<Record<string, LureBattle>>;
  // 1-01 後に、リナの継承枠で継承プールの各項目を継承してからリナを供犠する（キーは kept と同じ）。
  readonly sacrificed: Readonly<Record<string, LureBattle>>;
}

function labelOf(target: InheritTarget): string {
  return target.kind === 'ACTION' ? target.class_id : target.kind;
}

function master(state: BattleState, side: 'MINE' | 'FOE'): Unit | undefined {
  return state.units.find((unit): unit is Unit => unit !== null && unit.side === side && unit.unit_kind === 'MASTER');
}

// 代理3の選び直しの上限。超えれば代理の規則の誤りとして止める。
const RESELECT_LIMIT = 200;

// [V-TEST-REFAI]［供犠の誘いの検証］代理3：主人公マスターが発生中にスタンを受けて発生を外れたとき、当該の着手の
// 決定点に戻るまでアンドゥを重ね、スタンを受けたステップまでは当該のアクションを候補から除いて選び直す。
// 相手陣営のマスターの同じ思考の間に同じアクションが再び断たれたときは、アンドゥせずに受け入れる。
interface Reselector {
  readonly provider: DecisionProvider;
  // 巻き戻したときは戻った時点の最低HPを返す。巻き戻さなければ null。
  observe(state: BattleState, minHp: number): number | null;
  readonly count: () => number;
}

function reselector(standIn: DecisionProvider, session: GameSession, ctx: GameContext): Reselector {
  // 相手陣営のマスターが思考を始めたステップ。思考中でなければ -1。
  const thoughtStart = (state: BattleState): number => {
    const foe = master(state, 'FOE');
    return foe !== undefined && foe.state === 'THOUGHT' ? state.step - foe.elapsed_thought : -1;
  };
  let move: { step: number; instance: string; minHp: number; thought: number } | null = null;
  let exclude: { instance: string; until: number } | null = null;
  const reselected = new Set<string>(); // 選び直した「アクション@相手の思考の開始」
  const cutSteps = new Set<number>(); // 選び直したスタンのステップ（選び直しても同じステップに断たれれば受け入れる）
  let previous: { hp: number; state: Unit['state'] } | null = null;
  let count = 0;
  const provider: DecisionProvider = (state, unit) => {
    const hero = unit.side === 'MINE' && unit.unit_kind === 'MASTER';
    const excluded = hero && exclude !== null && state.step < exclude.until ? exclude.instance : null;
    const view = excluded === null ? unit : { ...unit, acts: unit.acts.filter((act) => act.instance_id !== excluded) };
    const decision = standIn(state, view);
    if (hero && decision.kind === 'ACT') {
      move = { step: state.step, instance: decision.instanceId, minHp: -1, thought: thoughtStart(state) };
    }
    return decision;
  };
  const observe = (state: BattleState, minHp: number): number | null => {
    const hero = master(state, 'MINE');
    if (hero === undefined) {
      return null;
    }
    if (move !== null && move.minHp < 0) {
      move = { ...move, minHp };
    }
    const cut = previous !== null && previous.state === 'STARTUP' && hero.state !== 'STARTUP' && hero.hp < previous.hp;
    previous = { hp: hero.hp, state: hero.state };
    if (!cut || move === null || cutSteps.has(state.step) || !canUndo(session)) {
      return null;
    }
    const key = `${move.instance}@${move.thought}`;
    if (move.thought >= 0 && reselected.has(key)) {
      return null; // 同じ思考の間に再び断たれた：手詰まりの初見は撃ち直す
    }
    if (count >= RESELECT_LIMIT) {
      throw new Error(`代理3の選び直しが ${RESELECT_LIMIT} 回を超えた`);
    }
    const target = move;
    cutSteps.add(state.step);
    if (target.thought >= 0) {
      reselected.add(key);
    }
    exclude = { instance: target.instance, until: state.step + 1 }; // 断たれたステップまで
    do {
      undo(session, ctx);
    } while (canUndo(session) && (session.data.run.battle_state?.step ?? 0) > target.step);
    move = null;
    const restored = session.data.run.battle_state;
    const restoredHero = restored === null ? undefined : master(restored, 'MINE');
    previous = restoredHero === undefined ? null : { hp: restoredHero.hp, state: restoredHero.state };
    count += 1;
    return target.minHp;
  };
  return { provider, observe, count: () => count };
}

// [V-TEST-REFAI]［供犠の誘いの検証］代理4：主人公マスターが発生中にスタンを受けて発生を外れたとき、当該の着手の決定点に
// 戻るまでアンドゥを重ね、断たれたアクションを以後のバトルを通じて候補から除く。除いた結果、待てば撃てる武技を含めて
// 相手の防御力に届く武技が残らない決定点では除かずに選び、その例外で選んだアクションが再び断たれたときはアンドゥせずに受け入れる。
function learner(standIn: DecisionProvider, session: GameSession, ctx: GameContext): Reselector {
  const banned: string[] = [];
  let move: { step: number; instance: string; minHp: number; fallback: boolean } | null = null;
  let previous: { hp: number; state: Unit['state'] } | null = null;
  let count = 0;
  const provider: DecisionProvider = (state, unit) => {
    const hero = unit.side === 'MINE' && unit.unit_kind === 'MASTER';
    if (!hero || banned.length === 0) {
      const decision = standIn(state, unit);
      if (hero && decision.kind === 'ACT') {
        move = { step: state.step, instance: decision.instanceId, minHp: -1, fallback: false };
      }
      return decision;
    }
    const learned = { ...unit, acts: unit.acts.filter((act) => !banned.includes(act.instance_id)) };
    const view = ownedReachingAttacks(state, learned).length > 0 ? learned : unit; // 壁を割る手が他に無ければ撃ち直す
    const decision = standIn(state, view);
    if (decision.kind === 'ACT') {
      move = { step: state.step, instance: decision.instanceId, minHp: -1, fallback: banned.includes(decision.instanceId) };
    }
    return decision;
  };
  const observe = (state: BattleState, minHp: number): number | null => {
    const hero = master(state, 'MINE');
    if (hero === undefined) {
      return null;
    }
    if (move !== null && move.minHp < 0) {
      move = { ...move, minHp };
    }
    const cut = previous !== null && previous.state === 'STARTUP' && hero.state !== 'STARTUP' && hero.hp < previous.hp;
    previous = { hp: hero.hp, state: hero.state };
    if (!cut || move === null || move.fallback || !canUndo(session)) {
      return null;
    }
    if (count >= RESELECT_LIMIT) {
      throw new Error(`代理4の選び直しが ${RESELECT_LIMIT} 回を超えた`);
    }
    const target = move;
    banned.push(target.instance);
    do {
      undo(session, ctx);
    } while (canUndo(session) && (session.data.run.battle_state?.step ?? 0) > target.step);
    move = null;
    const restored = session.data.run.battle_state;
    const restoredHero = restored === null ? undefined : master(restored, 'MINE');
    previous = restoredHero === undefined ? null : { hp: restoredHero.hp, state: restoredHero.state };
    count += 1;
    return target.minHp;
  };
  return { provider, observe, count: () => count };
}

export type ReselectMode = 'NONE' | 'UNTIL_CUT' | 'LEARN';

export function battle(
  session: ReturnType<typeof createRun>['session'],
  ctx: ReturnType<typeof createRun>['ctx'],
  standIn: DecisionProvider,
  reselect: boolean | ReselectMode,
): LureBattle {
  const run = session.data.run;
  const mode: ReselectMode = reselect === true ? 'UNTIL_CUT' : reselect === false ? 'NONE' : reselect;
  const chooser = mode === 'UNTIL_CUT' ? reselector(standIn, session, ctx) : mode === 'LEARN' ? learner(standIn, session, ctx) : null;
  playerDecisionOverride.provider = chooser === null ? standIn : chooser.provider;
  const startHp = run.hero_hp;
  const maxHp = run.hero_max_hp;
  let minHp = startHp;
  let last: BattleState | null = null;
  const outcome = playScene(
    session,
    ctx,
    'BALANCE',
    (state) => {
      last = state;
      const restoredMinHp = chooser === null ? null : chooser.observe(state, minHp);
      if (restoredMinHp !== null) {
        minHp = restoredMinHp;
        return 'REWOUND';
      }
      const hero = master(state, 'MINE');
      if (hero !== undefined) {
        minHp = Math.min(minHp, hero.hp);
      }
      return undefined;
    },
    undefined,
    20000,
  );
  const final = session.data.run.battle_state ?? last;
  const foe = final === null ? undefined : master(final, 'FOE');
  const hero = final === null ? undefined : master(final, 'MINE');
  if (outcome.result === 'LOSS') {
    minHp = 0;
  }
  return {
    sceneId: outcome.scene_id,
    result: outcome.result,
    steps: outcome.steps,
    minHp,
    startHp,
    maxHp,
    foeHp: outcome.result === 'WIN' ? 0 : (foe?.hp ?? 0),
    reselections: chooser === null ? 0 : chooser.count(),
    rootLoss: outcome.result === 'LOSS' && foe?.last_act?.class_id === 'ACT_ROOT_MARTIAL' && (hero?.hp ?? 0) <= 0,
  };
}

// reselect：代理3として、アンドゥによる選び直しを加える。
export function lureTrial(standIn: DecisionProvider, withSacrifice: boolean, reselect: boolean | ReselectMode = false): LureOutcome {
  try {
    const { session, ctx } = createRun();
    const scene101 = battle(session, ctx, standIn, reselect);
    if (scene101.result !== 'WIN') {
      return { scene101, kept: {}, sacrificed: {} };
    }
    const afterClear = structuredClone(session.data);
    // 供犠しない条件は、リナの継承枠で継承プールの各項目を継承した試行とする。
    const kept: Record<string, LureBattle> = {};
    for (const target of inheritPool(session.data.run, MASTERS)) {
      const branch = createRun(structuredClone(afterClear));
      confirmInherit(branch.session, branch.ctx, LURE_VICTIM, target);
      settleIntermission(branch.session, branch.ctx);
      kept[labelOf(target)] = battle(branch.session, branch.ctx, standIn, reselect);
    }
    // 供犠する条件も、継承の後に供犠する（供犠を先にすると継承枠を失う）。継承プールの各項目について行う。
    const sacrificed: Record<string, LureBattle> = {};
    if (withSacrifice) {
      for (const target of inheritPool(session.data.run, MASTERS)) {
        const branch = createRun(structuredClone(afterClear));
        confirmInherit(branch.session, branch.ctx, LURE_VICTIM, target);
        confirmSacrifice(branch.session, branch.ctx, LURE_VICTIM);
        settleIntermission(branch.session, branch.ctx);
        sacrificed[labelOf(target)] = battle(branch.session, branch.ctx, standIn, reselect);
      }
    }
    return { scene101, kept, sacrificed };
  } finally {
    playerDecisionOverride.provider = null;
  }
}
