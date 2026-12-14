// [A-EVAL-TTK] 生存項（TTK：Time-To-Kill）。
// 「あと何ステップで殺せるか／殺されるか」を、攻撃側が当該アクションで決着させるまでの攻撃計画を
// 逐次に構成して求める。攻撃計画は、現局面の残り区間の後に「浄化サイクル → 補充サイクル → 射撃サイクル」を
// 必要な順に並べたものであり、各サイクルは 思考 → 発生 → 硬直 の3区間からなる。
// 妨害補正は、防御側の最速スタン武技の着弾（t_deny）が計画中のどの区間に入るかで、[M-PIPE-P2-APPLY]#4 の
// 中断規則をそのまま適用する（思考中：経過思考のリセット、発生中：中断して効果を失う、硬直中：無効）。

import { decayCenti, levelHpDamage } from '../engine/calc.js';
import {
  effectiveAtk,
  effectiveChargePpCenti,
  effectiveCostAp,
  effectiveCostHp,
  effectiveCostPp,
  effectiveCostVp,
  effectiveDeployAp,
  effectiveDmgHpCenti,
  effectiveGainVp,
  effectiveRange,
  effectiveStepRecovery,
  effectiveStepStartup,
  effectiveStepThought,
} from '../engine/effective.js';
import { hasFlag } from '../engine/flags.js';
import { defenseFromApAndEfficiency } from '../engine/calc.js';
import { INFINITE_USES } from '../engine/params.js';
import type { ActionInstance, Unit } from '../engine/types.js';
import { floorDiv, roundDiv } from '../num/helpers.js';
import { PURIFY_ITER_MAX, ROOT_COUNTER_ID, TTK_MAX } from './constants.js';
import { isRootAction } from './movegen.js';
import { signedRoundDiv } from './fixed.js';
import { sampleAt, type QuiesceTrace } from './quiesce.js';

const SEAL_LIMIT_CENTI = 100;
// 攻撃計画のサイクル数の上限。これを超える計画は TTK_MAX（決着不能）として扱う。
const PLAN_CYCLE_LIMIT = 64;

// アクションの実効値は、計画の構成中は変化しない（計画は局所の資源だけを更新する）。
// 局面ごとに一度だけ確定して表に持ち、サイクルごとの再計算をやめる。
interface ActionMetrics {
  readonly thought: number;
  readonly startup: number;
  readonly recovery: number;
  readonly cycle: number;
  readonly costHp: number;
  readonly costVp: number;
  readonly costPp: number;
  readonly costAp: number;
  readonly deployAp: number;
  readonly gainVp: number;
  readonly chargePp: number;
  readonly damage: number;
  readonly martial: boolean;
}

export interface PlanContext {
  readonly unit: Unit;
  readonly level: number;
  // 実効値は参照されたアクションに限り、初回の参照時に確定する（武技と補充アクション以外は参照されない）。
  readonly metrics: Record<string, ActionMetrics>;
  readonly purify: ActionInstance | null;
  readonly mind: ActionInstance | null;
  readonly stance: ActionInstance | null;
}

function metricsOf(unit: Unit, action: ActionInstance, level: number): ActionMetrics {
  const thought = effectiveStepThought(unit, action);
  const startup = effectiveStepStartup(unit, action);
  const recovery = effectiveStepRecovery(unit, action);
  return {
    thought,
    startup,
    recovery,
    cycle: thought + startup + recovery,
    costHp: effectiveCostHp(unit, action),
    costVp: effectiveCostVp(unit, action),
    costPp: effectiveCostPp(unit, action),
    costAp: effectiveCostAp(unit, action),
    deployAp: effectiveDeployAp(unit, action),
    gainVp: effectiveGainVp(unit, action),
    chargePp: effectiveChargePpCenti(unit, action),
    damage: levelHpDamage(effectiveDmgHpCenti(unit, action), level),
    martial: hasFlag(action.sys_flags, 'FLAG_MARTIAL'),
  };
}

// 系統ごとの補充アクション（フルサイクル最短、同値は所持アクション配列インデックス昇順。心気は現在HPで払えるもの）も併せて確定する。
export function planContext(unit: Unit, level: number): PlanContext {
  const metrics: Record<string, ActionMetrics> = {};
  const metricAt = (action: ActionInstance): ActionMetrics =>
    (metrics[action.instance_id] ??= metricsOf(unit, action, level));
  let purify: ActionInstance | null = null;
  let mind: ActionInstance | null = null;
  let stance: ActionInstance | null = null;
  for (const action of unit.acts) {
    if (hasFlag(action.sys_flags, 'FLAG_PURIFY') && (purify === null || metricAt(action).cycle < metricAt(purify).cycle)) {
      purify = action;
    }
    // 心気は実効HPコストが現在HP未満のもの（[M-PIPE-SUICIDE] により実行できるもの）で、
    // 実効PP充填効率が0より大きいもの（PPを上げない祈りを補充に用いない）に限る。
    if (
      hasFlag(action.sys_flags, 'FLAG_MIND') &&
      metricAt(action).costHp < unit.hp &&
      metricAt(action).chargePp > 0 &&
      (mind === null || metricAt(action).cycle < metricAt(mind).cycle)
    ) {
      mind = action;
    }
    if (hasFlag(action.sys_flags, 'FLAG_STANCE') && (stance === null || metricAt(action).cycle < metricAt(stance).cycle)) {
      stance = action;
    }
  }
  return { unit, level, metrics, purify, mind, stance };
}

function metric(ctx: PlanContext, action: ActionInstance): ActionMetrics {
  return (ctx.metrics[action.instance_id] ??= metricsOf(ctx.unit, action, ctx.level));
}

// [A-EVAL-TTK]「封印解除回数」。
function sealBreakCount(sealAccumCenti: number, purifyRateCenti: number): number {
  let value = sealAccumCenti;
  let count = 0;
  while (value >= SEAL_LIMIT_CENTI && count <= PURIFY_ITER_MAX + 1) {
    value = decayCenti(value, purifyRateCenti);
    count += 1;
  }
  return count;
}

// 現局面から攻撃側が思考中へ帰着するまでの残り区間。発生中は残り発生に実行中アクションの硬直を加え、
// 硬直中は確定済みの実行中適用硬直までの残りとする。いずれの区間でもスタンは攻撃計画を遅らせない
// （発生中の中断は硬直を中断補正硬直値へ差し替えるが、思考中への帰着時刻は変わらない：[M-PIPE-P2-APPLY]#4）。
function residualBeforeThought(unit: Unit): number {
  if (unit.state === 'STARTUP') {
    const active = unit.acts.find((a) => a.instance_id === unit.last_act?.instance_id);
    if (active === undefined) {
      return 0;
    }
    return Math.max(effectiveStepStartup(unit, active) - unit.elapsed_startup, 0) + effectiveStepRecovery(unit, active);
  }
  if (unit.state === 'RECOVERY') {
    return Math.max(unit.applied_recovery - unit.elapsed_recovery, 0);
  }
  return 0;
}

interface PlanResources {
  hp: number;
  vp: number;
  pp: number;
  ap: number;
  uses: number; // 無限は INFINITE_USES
}

type CycleKind = 'PURIFY' | 'REFILL_MIND' | 'REFILL_STANCE' | 'SHOT';

export interface AttackPlan {
  readonly firstLanding: number; // 初弾着弾ステップ（着弾予測時点の判定に用いる）
  readonly finalLanding: number; // 必要ヒット数目の着弾ステップ
}

// [A-EVAL-TTK]「攻撃計画」。tDeny は防御側の最速スタン着弾（TTK_MAX は妨害なし）。null は決着不能。
// ctx は攻撃側の planContext。補充アクションの選定（フルサイクル最短、同値は配列インデックス昇順）と
// 実効値は planContext が確定したものを用いる。本関数は打点を用いないため、省略時のレベルは問わない。
export function buildAttackPlan(
  attacker: Unit,
  action: ActionInstance,
  requiredHits: number,
  tDeny: number,
  ctx: PlanContext = planContext(attacker, 0),
): AttackPlan | null {
  const shotMetrics = metric(ctx, action);
  const costHp = shotMetrics.costHp;
  const costVp = shotMetrics.costVp;
  const costPp = shotMetrics.costPp;
  const costAp = shotMetrics.costAp;
  const res: PlanResources = { hp: attacker.hp, vp: attacker.vp, pp: attacker.pp, ap: attacker.ap, uses: action.uses_left };
  if (res.uses !== INFINITE_USES && res.uses < requiredHits) {
    return null; // 使用回数は補充できない
  }
  if (costHp > 0 && res.hp - costHp * requiredHits <= 0) {
    return null; // HPコストは補充できない（[M-PIPE-SUICIDE]）
  }

  const purify = ctx.purify;
  let purifyLeft = 0;
  if (action.seal_accum >= SEAL_LIMIT_CENTI) {
    if (purify === null) {
      return null;
    }
    purifyLeft = sealBreakCount(action.seal_accum, purify.base_params.purify_rate);
    if (purifyLeft > PURIFY_ITER_MAX) {
      return null;
    }
  }
  const mind = ctx.mind;
  const stance = ctx.stance;

  let t = residualBeforeThought(attacker);
  let carriedThought = attacker.state === 'THOUGHT' ? attacker.elapsed_thought : 0;
  let denyPending = tDeny < TTK_MAX;
  let landed = 0;
  let firstLanding = -1;

  for (let cycle = 0; cycle < PLAN_CYCLE_LIMIT; cycle += 1) {
    // 1. 次のサイクルを選ぶ：浄化 → 補充（VP・PP → AP）→ 射撃。
    let kind: CycleKind;
    let cycleAction: ActionInstance;
    if (purifyLeft > 0 && purify !== null) {
      kind = 'PURIFY';
      cycleAction = purify;
    } else if (res.vp < costVp || res.pp < costPp) {
      if (mind === null) {
        return null;
      }
      kind = 'REFILL_MIND';
      cycleAction = mind;
    } else if (res.ap < costAp) {
      if (stance === null || metric(ctx, stance).deployAp < costAp) {
        return null;
      }
      kind = 'REFILL_STANCE';
      cycleAction = stance;
    } else {
      kind = 'SHOT';
      cycleAction = action;
    }

    // 2. サイクルの区間：思考 [t, startupStart)・発生 [startupStart, fire)・硬直 [fire, end)。
    const cycleMetrics = metric(ctx, cycleAction);
    const thought = Math.max(cycleMetrics.thought - carriedThought, 0);
    const startupStart = t + thought;
    const fire = startupStart + cycleMetrics.startup;
    const end = fire + cycleMetrics.recovery;

    // 3. 妨害補正：t_deny が当サイクルの区間に入れば中断規則を適用する（1回のみ）。
    if (denyPending && tDeny >= t && tDeny < fire) {
      denyPending = false;
      if (tDeny < startupStart) {
        // 思考中：経過思考が0へリセットされ、同じサイクルを t_deny から選び直す。
        t = tDeny;
        carriedThought = 0;
        continue;
      }
      // 発生中（発動ステップを除く）：中断して効果を失う。消費は返還されず、硬直明けは通常の終了時刻と一致する。
      if (kind === 'SHOT') {
        payShot(res, costHp, costVp, costPp, costAp);
      }
      t = end;
      carriedThought = 0;
      continue;
    }

    // 4. サイクルの効果。
    carriedThought = 0;
    if (kind === 'PURIFY') {
      purifyLeft -= 1;
    } else if (kind === 'REFILL_MIND') {
      const beforeVp = res.vp;
      const beforePp = res.pp;
      res.vp += cycleMetrics.gainVp;
      res.pp = Math.max(res.pp, roundDiv(res.vp * cycleMetrics.chargePp, 100)); // [M-RESOLVE-MIND]#2〜#4
      if (res.vp === beforeVp && res.pp === beforePp) {
        return null; // 補充が進まない
      }
    } else if (kind === 'REFILL_STANCE') {
      res.ap = cycleMetrics.deployAp; // [M-RESOLVE-STANCE] 強制上書き
    } else {
      payShot(res, costHp, costVp, costPp, costAp);
      landed += 1;
      if (landed === 1) {
        firstLanding = fire;
      }
      if (landed === requiredHits) {
        return { firstLanding, finalLanding: fire };
      }
    }
    t = end;
  }
  return null;
}

// [A-EVAL-TTK]［射撃アクション］射撃を1アクションに固定せず、累積HPダメージが有効HPに達するまで
// 射撃列を構成する。act の残り使用回数が尽きた後は代替武技へ引き継ぐ。資源・時間・妨害補正は引き継ぐ。
interface PlanState {
  hp: number;
  vp: number;
  pp: number;
  ap: number;
  uses: Record<string, number>;
}

function usesOf(res: PlanState, action: ActionInstance): number {
  const value = res.uses[action.instance_id];
  return value === undefined ? action.uses_left : value;
}

function spendUse(res: PlanState, action: ActionInstance): void {
  const value = usesOf(res, action);
  if (value !== INFINITE_USES) {
    res.uses[action.instance_id] = value - 1;
  }
}

// [A-EVAL-TTK]［射撃アクション］残り有効HPを削るのに要する時間が最小のものを整数比較で選ぶ
// （同値は所持アクション配列インデックス昇順）。
interface Candidate {
  readonly action: ActionInstance;
  readonly damage: number;
  readonly cycle: number;
}

// 代替武技の候補。打点とフルサイクルは局面ごとに一度だけ確定する（計画の構成では変わらない）。
function substituteCandidates(ctx: PlanContext): Candidate[] {
  const candidates: Candidate[] = [];
  for (const action of ctx.unit.acts) {
    if (!hasFlag(action.sys_flags, 'FLAG_MARTIAL') || action.seal_accum >= SEAL_LIMIT_CENTI) {
      continue;
    }
    const m = metric(ctx, action);
    if (m.damage <= 0) {
      continue;
    }
    candidates.push({ action, damage: m.damage, cycle: Math.max(m.cycle, 1) });
  }
  return candidates;
}

function pickSubstitute(
  candidates: readonly Candidate[],
  res: PlanState,
  excluded: readonly string[],
  remaining: number,
): ActionInstance | null {
  let best: Candidate | null = null;
  let bestUseful = 0;
  for (const candidate of candidates) {
    if (excluded.includes(candidate.action.instance_id) || usesOf(res, candidate.action) === 0) {
      continue;
    }
    const useful = Math.min(candidate.damage, remaining);
    if (best === null || useful * best.cycle > bestUseful * candidate.cycle) {
      best = candidate;
      bestUseful = useful;
    }
  }
  return best === null ? null : best.action;
}

// [A-EVAL-TTK]［予測損耗］予測与ダメージの集計先。葉ノード基準で horizon 以前に着弾する射撃の実効HPダメージを
// dealt に加え、horizon より後の射撃で計画を打ち切る。
interface DamageSink {
  readonly horizon: number;
  dealt: number;
}

function buildPlan(
  ctx: PlanContext,
  act: ActionInstance,
  defender: Unit,
  inputs: TtkInputs,
  tDeny: number,
  sink?: DamageSink,
): AttackPlan | null {
  const attacker = ctx.unit;
  const res: PlanState = { hp: attacker.hp, vp: attacker.vp, pp: attacker.pp, ap: attacker.ap, uses: {} };
  const purify = ctx.purify;
  let purifyLeft = 0;
  if (act.seal_accum >= SEAL_LIMIT_CENTI) {
    if (purify === null) {
      return null;
    }
    purifyLeft = sealBreakCount(act.seal_accum, purify.base_params.purify_rate);
    if (purifyLeft > PURIFY_ITER_MAX) {
      return null;
    }
  }
  const mind = ctx.mind;
  const stance = ctx.stance;

  // 代替武技の候補は、実際に必要になった時点で一度だけ組み立てる。
  let candidateCache: Candidate[] | null = null;
  const candidatesOf = (): Candidate[] => {
    if (candidateCache === null) {
      candidateCache = substituteCandidates(ctx);
    }
    return candidateCache;
  };

  let remaining = defender.hp;
  let t = residualBeforeThought(attacker);
  let carriedThought = attacker.state === 'THOUGHT' ? attacker.elapsed_thought : 0;
  let denyPending = tDeny < TTK_MAX;
  let firstLanding = -1;
  const excluded: string[] = [];
  const checked: string[] = [];

  for (let cycle = 0; cycle < PLAN_CYCLE_LIMIT; cycle += 1) {
    // ［射撃アクション］act の計画上の残り使用回数がある限り act、尽きたら代替武技。
    const shot =
      usesOf(res, act) !== 0 && !excluded.includes(act.instance_id)
        ? act
        : pickSubstitute(candidatesOf(), res, excluded, remaining);
    if (shot === null) {
      return null;
    }
    const shotMetrics = metric(ctx, shot);
    const costHp = shotMetrics.costHp;
    const costVp = shotMetrics.costVp;
    const costPp = shotMetrics.costPp;
    const costAp = shotMetrics.costAp;
    if (costHp > 0 && res.hp - costHp <= 0) {
      excluded.push(shot.instance_id); // HPコストは補充できない（[M-PIPE-SUICIDE]）
      continue;
    }

    let kind: CycleKind;
    let cycleAction: ActionInstance;
    if (purifyLeft > 0 && purify !== null) {
      kind = 'PURIFY';
      cycleAction = purify;
    } else if (res.vp < costVp || res.pp < costPp) {
      if (mind === null) {
        return null;
      }
      kind = 'REFILL_MIND';
      cycleAction = mind;
    } else if (res.ap < costAp) {
      if (stance === null || metric(ctx, stance).deployAp < costAp) {
        return null;
      }
      kind = 'REFILL_STANCE';
      cycleAction = stance;
    } else {
      kind = 'SHOT';
      cycleAction = shot;
    }

    const cycleMetrics = kind === 'SHOT' ? shotMetrics : metric(ctx, cycleAction);
    const thought = Math.max(cycleMetrics.thought - carriedThought, 0);
    let startupStart = t + thought;
    let fire = startupStart + cycleMetrics.startup;
    let end = fire + cycleMetrics.recovery;

    // ［除外条件］各アクションにつき初弾の着弾予測時点で1度だけ命中・射程を判定する。
    if (kind === 'SHOT' && !checked.includes(shot.instance_id)) {
      checked.push(shot.instance_id);
      const substitute = shot.instance_id !== act.instance_id;
      if (!hitsAt(inputs, attacker, shot, defender, fire, substitute)) {
        // ［射撃アクション］着弾の待機：満たす最初の着弾予測時点まで思考区間を延ばす。
        const later = inputs.landingWait === true ? earliestHit(inputs, attacker, shot, defender, fire, substitute) : null;
        if (later === null) {
          excluded.push(shot.instance_id);
          continue;
        }
        startupStart += later - fire;
        end += later - fire;
        fire = later;
      }
    }

    if (denyPending && tDeny >= t && tDeny < fire) {
      denyPending = false;
      if (tDeny < startupStart) {
        t = tDeny;
        carriedThought = 0;
        continue;
      }
      if (kind === 'SHOT') {
        res.hp -= costHp;
        res.vp = Math.max(res.vp - costVp, 0);
        res.pp = Math.max(res.pp - costPp, 0);
        res.ap = Math.max(res.ap - costAp, 0);
        spendUse(res, shot);
      }
      t = end;
      carriedThought = 0;
      continue;
    }

    carriedThought = 0;
    if (kind === 'PURIFY') {
      purifyLeft -= 1;
    } else if (kind === 'REFILL_MIND') {
      const beforeVp = res.vp;
      const beforePp = res.pp;
      res.vp += cycleMetrics.gainVp;
      res.pp = Math.max(res.pp, roundDiv(res.vp * cycleMetrics.chargePp, 100));
      if (res.vp === beforeVp && res.pp === beforePp) {
        return null;
      }
    } else if (kind === 'REFILL_STANCE') {
      res.ap = cycleMetrics.deployAp;
    } else {
      if (sink !== undefined) {
        if (inputs.offset + fire > sink.horizon) {
          return null;
        }
        sink.dealt += shotMetrics.damage;
      }
      res.hp -= costHp;
      res.vp = Math.max(res.vp - costVp, 0);
      res.pp = Math.max(res.pp - costPp, 0);
      res.ap = Math.max(res.ap - costAp, 0);
      spendUse(res, shot);
      remaining -= shotMetrics.damage;
      if (firstLanding < 0) {
        firstLanding = fire;
      }
      if (remaining <= 0) {
        return { firstLanding, finalLanding: fire };
      }
    }
    t = end;
  }
  return null;
}

function payShot(res: PlanResources, costHp: number, costVp: number, costPp: number, costAp: number): void {
  res.hp -= costHp;
  res.vp = Math.max(res.vp - costVp, 0);
  res.pp = Math.max(res.pp - costPp, 0);
  res.ap = Math.max(res.ap - costAp, 0);
  if (res.uses !== INFINITE_USES) {
    res.uses -= 1;
  }
}

export interface TtkInputs {
  readonly trace: QuiesceTrace;
  readonly level: number;
  // [A-SEARCH-QUIESCE]［評価対象］延長したステップ数 q。攻撃計画は静止局面を 0 とし、トレースは
  // 葉ノードを添字0として記録するため、計画上のステップ t は添字 q + t で参照する。
  readonly offset: number;
  // 1回の葉の評価の中で共有する表（newTtkCache）。評価の間ユニットは変更されないため、同じユニットの
  // 計画文脈・想定体勢を一度だけ求める。省略時は毎回求める。
  readonly cache?: TtkCache;
  // [A-EVAL-TTK]［妨害補正］思考の待機のみを要するスタン付き武技を数えるか（参照プレイヤーAIの探索に限る）。省略時は数えない。
  readonly thoughtDeny?: boolean;
  // [A-EVAL-TTK]［射撃アクション］着弾の待機（参照プレイヤーAIの探索に限る）。省略時は待機しない。
  readonly landingWait?: boolean;
  // ［延長中の決定点からの計画］延長中の妨害：計画の起点から、攻撃側のマスターが延長中に経過思考を失った
  // 最初の添字までのステップ数。t_deny との小さい方を妨害補正に用いる。
  readonly traceDeny?: number;
  // [A-EVAL-TTK]［妨害補正］根源武技の計画に対する拍止め：各陣営のクリーチャー（静止局面）。待機を要する拍止めを、
  // 攻撃側のクリーチャーのスタンが先に断つかの判定に用いる。省略時は判定しない。
  readonly creatures?: { readonly MINE: readonly Unit[]; readonly FOE: readonly Unit[] };
}

type Guard = { readonly at: number; readonly defense: number } | null;

export interface TtkCache {
  readonly contexts: WeakMap<Unit, PlanContext>;
  readonly guards: WeakMap<Unit, Guard>;
}

export function newTtkCache(): TtkCache {
  return { contexts: new WeakMap(), guards: new WeakMap() };
}

// 葉の評価では同じユニットが攻撃側（ttk）と防御側（denyTime）の双方で参照される。
function contextOf(inputs: TtkInputs, unit: Unit): PlanContext {
  const cached = inputs.cache?.contexts.get(unit);
  if (cached !== undefined) {
    return cached;
  }
  const ctx = planContext(unit, inputs.level);
  inputs.cache?.contexts.set(unit, ctx);
  return ctx;
}

// [A-EVAL-TTK]［代替武技に対する防御側の体勢］防御側が最大展開APの体勢を1度だけ張るものとし、
// その完了以降の着弾予測時点では、トレース由来の防御力と想定体勢による防御力の大きい方を用いる。
// 想定体勢は実効展開APが最大のもの（同値は所持アクション配列インデックス昇順）で、実効消費コストを
// 防御側の現在値で満たせるものに限る。減衰（[M-CALC-DECAY]）は織り込まない。
function projectedGuard(inputs: TtkInputs, target: Unit): Guard {
  const cached = inputs.cache?.guards.get(target);
  if (cached !== undefined) {
    return cached;
  }
  const guard = computeProjectedGuard(target);
  inputs.cache?.guards.set(target, guard);
  return guard;
}

function computeProjectedGuard(target: Unit): Guard {
  let best: ActionInstance | null = null;
  let bestAp = 0;
  for (const candidate of target.acts) {
    if (!hasFlag(candidate.sys_flags, 'FLAG_STANCE')) {
      continue;
    }
    if (
      effectiveCostVp(target, candidate) > target.vp ||
      effectiveCostPp(target, candidate) > target.pp ||
      effectiveCostAp(target, candidate) > target.ap ||
      effectiveCostHp(target, candidate) >= target.hp
    ) {
      continue;
    }
    const ap = effectiveDeployAp(target, candidate);
    if (ap > bestAp) {
      best = candidate;
      bestAp = ap;
    }
  }
  if (best === null) {
    return null;
  }
  const at =
    residualBeforeThought(target) +
    Math.max(effectiveStepThought(target, best) - (target.state === 'THOUGHT' ? target.elapsed_thought : 0), 0) +
    effectiveStepStartup(target, best);
  return { at, defense: defenseFromApAndEfficiency(bestAp, 100) };
}

// 着弾予測時点（[A-EVAL-TTK]［トレース参照時点］）に target へ命中し、射程内にあるか。
function hitsAt(
  inputs: TtkInputs,
  shooter: Unit,
  action: ActionInstance,
  target: Unit,
  landing: number,
  substitute = false,
): boolean {
  const targetSample = sampleAt(inputs.trace, inputs.offset + landing, target.unit_id);
  const shooterSample = sampleAt(inputs.trace, inputs.offset + landing, shooter.unit_id);
  if (targetSample === undefined || shooterSample === undefined) {
    return false;
  }
  let defense = targetSample.defense;
  // ［代替武技に対する防御側の体勢］代替武技による射撃に限り、防御側の想定体勢を織り込む。
  if (substitute) {
    const guard = projectedGuard(inputs, target);
    if (guard !== null && landing >= guard.at) {
      defense = Math.max(defense, guard.defense);
    }
  }
  if (effectiveAtk(shooter, action) < defense) {
    return false;
  }
  return Math.abs(shooterSample.pos - targetSample.pos) <= effectiveRange(shooter, action);
}

// [A-EVAL-TTK]［射撃アクション］着弾の待機：landing より後で命中・射程を満たす最初の着弾予測時点。無ければ null。
// 値が変わりうるのは、トレースの末尾までの各添字、末尾で硬直中のユニットの硬直満了の添字、想定体勢の
// 適用時点のみであり、それらの最後より後は値が変わらないため、これらと末尾の次の時点だけを調べる。
function earliestHit(
  inputs: TtkInputs,
  shooter: Unit,
  action: ActionInstance,
  target: Unit,
  landing: number,
  substitute: boolean,
): number | null {
  const tail = inputs.trace.length - 1 - inputs.offset;
  const candidates: number[] = [];
  for (let l = landing + 1; l <= tail + 1; l += 1) {
    candidates.push(l);
  }
  const lastFrame = inputs.trace[inputs.trace.length - 1];
  for (const unit of [shooter, target]) {
    const index = lastFrame?.[unit.unit_id]?.landing?.index;
    if (index !== undefined && index - inputs.offset > landing) {
      candidates.push(index - inputs.offset);
    }
  }
  if (substitute) {
    const guard = projectedGuard(inputs, target);
    if (guard !== null && guard.at > landing) {
      candidates.push(guard.at);
    }
  }
  candidates.sort((a, b) => a - b);
  for (const l of candidates) {
    if (hitsAt(inputs, shooter, action, target, l, substitute)) {
      return l;
    }
  }
  return null;
}

// [A-EVAL-TTK]［妨害補正］：防御側が保有するスタン付き武技のうち、発生中のもの、または今すぐ実行できるものについて、
// 着弾ステップにおいて攻撃側へ命中するものの最速の着弾。補充・浄化を要するものは数えない。思考の待機のみを
// 要するものは inputs.thoughtDeny のとき（参照プレイヤーAIの探索）に限って数える。存在しなければ TTK_MAX。
export function denyTime(defender: Unit, attacker: Unit, inputs: TtkInputs): number {
  let best = TTK_MAX;
  for (const action of defender.acts) {
    // 拍止めは根源武技の計画に限って数える（counterDenyTime）。
    if (!action.base_params.stun || !hasFlag(action.sys_flags, 'FLAG_MARTIAL') || action.master_ref === ROOT_COUNTER_ID) {
      continue;
    }
    const landing = inFlightLanding(defender, action) ?? readyLanding(defender, action, inputs.thoughtDeny === true);
    if (landing === null || landing >= best) {
      continue;
    }
    if (hitsAt(inputs, defender, action, attacker, landing)) {
      best = landing;
    }
  }
  return best;
}

// [A-EVAL-TTK]［妨害補正］根源武技の計画に対する拍止め：防御側の拍止めのうち、発生中のもの、または思考の待機のみを
// 要するもの（今すぐ実行できるものを含む）の着弾で、攻撃側へ命中するものの最速。存在しなければ TTK_MAX。
function counterDenyTime(defender: Unit, attacker: Unit, inputs: TtkInputs): number {
  let best = TTK_MAX;
  for (const action of defender.acts) {
    if (action.master_ref !== ROOT_COUNTER_ID) {
      continue;
    }
    const inFlight = inFlightLanding(defender, action);
    const landing = inFlight ?? readyLanding(defender, action, true);
    if (landing === null || landing >= best || !hitsAt(inputs, defender, action, attacker, landing)) {
      continue;
    }
    // 待機を要する拍止めは、攻撃側のクリーチャーのスタンが着弾より前に防御側へ当たるなら、思考・発生を断たれて数えない。
    if (inFlight === null && (inputs.creatures?.[attacker.side] ?? []).some((c) => denyTime(c, defender, inputs) < landing || refillStunLanding(c, defender, inputs) < landing)) {
      continue;
    }
    best = landing;
  }
  return best;
}

// [A-EVAL-TTK]［妨害補正］クリーチャーが心気1回で PP を補ってから撃てるスタン付き武技の最速の着弾（防御側のクリーチャーのスタン、
// 攻撃側のクリーチャーが断つ拍止めの待ち）。心気は思考中または硬直明けから数え、心気の思考・発生・硬直の後に武技の思考・発生を要する。
function refillStunLanding(unit: Unit, target: Unit, inputs: TtkInputs): number {
  const current = unit.acts.find((owned) => owned.instance_id === unit.last_act?.instance_id);
  // 発生中・硬直中は、実行中のアクションを終えてから数える。発生中の心気は、その着地で得る PP から数える。
  let lead = 0;
  let elapsed = unit.elapsed_thought;
  let landingMind: ActionInstance | null = null;
  if (unit.state === 'STARTUP' && current !== undefined) {
    lead = Math.max(effectiveStepStartup(unit, current) - unit.elapsed_startup, 0) + effectiveStepRecovery(unit, current);
    elapsed = 0;
    landingMind = hasFlag(current.sys_flags, 'FLAG_MIND') ? current : null;
  } else if (unit.state === 'RECOVERY' && current !== undefined) {
    lead = Math.max(effectiveStepRecovery(unit, current) - unit.elapsed_recovery, 0);
    elapsed = 0;
  } else if (unit.state !== 'THOUGHT') {
    return TTK_MAX;
  }
  const minds: (ActionInstance | null)[] = landingMind !== null ? [landingMind] : [null, ...unit.acts.filter((mind) => hasFlag(mind.sys_flags, 'FLAG_MIND'))];
  let best = TTK_MAX;
  for (const mind of minds) {
    let pp = unit.pp;
    let after = lead;
    if (mind !== null) {
      pp = Math.max(unit.pp, floorDiv((unit.vp + effectiveGainVp(unit, mind)) * effectiveChargePpCenti(unit, mind), 100));
      if (mind !== landingMind) {
        if (mind.uses_left === 0 || mind.seal_accum >= SEAL_LIMIT_CENTI || unit.vp < effectiveCostVp(unit, mind) || unit.pp < effectiveCostPp(unit, mind) || unit.hp <= effectiveCostHp(unit, mind)) {
          continue;
        }
        after += Math.max(effectiveStepThought(unit, mind) - elapsed, 0) + effectiveStepStartup(unit, mind) + effectiveStepRecovery(unit, mind);
      }
    }
    for (const action of unit.acts) {
      if (!action.base_params.stun || !hasFlag(action.sys_flags, 'FLAG_MARTIAL') || action.uses_left === 0 || pp < effectiveCostPp(unit, action)) {
        continue;
      }
      const thought = mind === null && lead === 0 ? Math.max(effectiveStepThought(unit, action) - elapsed, 0) : effectiveStepThought(unit, action);
      const landing = after + thought + effectiveStepStartup(unit, action);
      if (landing < best && hitsAt(inputs, unit, action, target, landing)) {
        best = landing;
      }
    }
  }
  return best;
}

// ［妨害補正］発生中のスタン付き武技の着弾までの残りステップ（残り発生）。
function inFlightLanding(unit: Unit, action: ActionInstance): number | null {
  if (unit.state !== 'STARTUP' || unit.last_act?.instance_id !== action.instance_id) {
    return null;
  }
  return Math.max(effectiveStepStartup(unit, action) - unit.elapsed_startup, 0);
}

// ［妨害補正］今すぐ実行できるスタン付き武技の着弾ステップ（必要発生実効値）。実行できる条件は
// [A-SEARCH-MOVEGEN] の対象ユニット・対象アクションに従う（防御側はマスターであり、HPコストの自滅は選べない）。
// thoughtDeny のときは経過思考の条件を除き、着弾を残りの必要思考＋必要発生実効値とする（思考の待機のみを要する）。
function readyLanding(unit: Unit, action: ActionInstance, thoughtDeny: boolean): number | null {
  // [A-EVAL-TTK]［妨害補正］硬直中の防御側は、残り硬直の後に思考を初めから数えて撃てる時機を数える。
  let lead = 0;
  let elapsed = unit.elapsed_thought;
  if (unit.state === 'RECOVERY') {
    const recovering = unit.acts.find((owned) => owned.instance_id === unit.last_act?.instance_id);
    if (recovering === undefined) {
      return null;
    }
    lead = Math.max(effectiveStepRecovery(unit, recovering) - unit.elapsed_recovery, 0);
    elapsed = 0;
  } else if (unit.state !== 'THOUGHT') {
    return null;
  }
  const ready =
    action.uses_left !== 0 &&
    action.seal_accum < SEAL_LIMIT_CENTI &&
    unit.vp >= effectiveCostVp(unit, action) &&
    unit.pp >= effectiveCostPp(unit, action) &&
    unit.ap >= effectiveCostAp(unit, action) &&
    unit.hp > effectiveCostHp(unit, action);
  if (!ready) {
    return null;
  }
  const thoughtLeft = Math.max(effectiveStepThought(unit, action) - elapsed, 0);
  if ((thoughtLeft > 0 || lead > 0) && !thoughtDeny) {
    return null;
  }
  return lead + thoughtLeft + effectiveStepStartup(unit, action);
}

// TTK(atk_side -> def_side) を、攻撃側マスターの全武技の攻撃計画の最小値として求める。
// 有効HP(d) は対象マスターのHPのみ（[A-EVAL-TTK]）。返り値は葉ノード基準であり、静止局面を基準とする
// 最終着弾ステップに q を加えてからクランプする（[A-EVAL-TTK]「同着の非対称性」）。
export function ttk(attacker: Unit, defenderMaster: Unit, inputs: TtkInputs): number {
  let best = TTK_MAX;
  forEachPlan(attacker, defenderMaster, inputs, (build) => {
    const plan = build();
    if (plan !== null) {
      best = Math.min(best, Math.min(Math.max(inputs.offset + plan.finalLanding, 1), TTK_MAX));
    }
  });
  return best;
}

// 攻撃側マスターの各武技について、妨害補正を定めた攻撃計画の構成を visit へ渡す。
function forEachPlan(
  attacker: Unit,
  defenderMaster: Unit,
  inputs: TtkInputs,
  visit: (build: (sink?: DamageSink) => AttackPlan | null) => void,
): void {
  // [A-EVAL-TTK]［妨害補正］防御側のクリーチャーのスタン：発生中・思考の待機・硬直明け・心気1回の補充を経るものも数える。
  let creatureDeny = TTK_MAX;
  for (const creature of inputs.creatures?.[defenderMaster.side] ?? []) {
    creatureDeny = Math.min(creatureDeny, denyTime(creature, attacker, inputs), refillStunLanding(creature, attacker, inputs));
  }
  const tDeny = Math.min(denyTime(defenderMaster, attacker, inputs), inputs.traceDeny ?? TTK_MAX, creatureDeny);
  const ctx = contextOf(inputs, attacker);
  // 根源武技で決着させる計画に限り、防御側の拍止めを数える。
  const rootDeny = Math.min(tDeny, counterDenyTime(defenderMaster, attacker, inputs));
  for (const action of attacker.acts) {
    if (!hasFlag(action.sys_flags, 'FLAG_MARTIAL')) {
      continue;
    }
    const m = metric(ctx, action);
    if (m.damage <= 0) {
      continue; // 実効HPダメージ0
    }
    // ［除外条件］命中・射程は妨害補正を含まない計画の初弾着弾時点で判定する。
    // ［射撃アクション］単独計画で削り切れない場合も、代替武技へ引き継ぐ計画として構成する。
    // 命中・射程は各アクションの初弾着弾時点で判定する（buildPlan 内）。
    visit((sink) => buildPlan(ctx, action, defenderMaster, inputs, isRootAction(action) ? rootDeny : tDeny, sink));
  }
}

// [A-EVAL-TTK]［予測損耗］予測与ダメージ D(a → d, horizon)：攻撃計画のうち、葉ノード基準で horizon 以前に
// 着弾する射撃の実効HPダメージの合計の最大値。防御側の現在HPを上限とする。
export function damageBy(attacker: Unit, defenderMaster: Unit, inputs: TtkInputs, horizon: number): number {
  let best = 0;
  forEachPlan(attacker, defenderMaster, inputs, (build) => {
    const sink: DamageSink = { horizon, dealt: 0 };
    build(sink);
    best = Math.max(best, sink.dealt);
  });
  return Math.min(best, defenderMaster.hp);
}

// [A-EVAL-TTK]［予測損耗］決着までの時間。tp = TTK(player -> enemy)、te = TTK(enemy -> player)。
// 同着は敵の勝ち。双方とも TTK_MAX のときは決着しない。
export interface Settlement {
  readonly enemyWins: boolean;
  readonly playerWins: boolean;
  // 予測与ダメージを数える上限（葉ノード基準）。主人公が勝つときは tp、敵が勝つときは同着を敵の勝ちとして te − 1、
  // 決着しないときは TTK_MAX。
  readonly horizon: number;
}

export function settlementOf(tp: number, te: number): Settlement {
  const enemyWins = te <= tp && te < TTK_MAX;
  const playerWins = tp < te;
  return { enemyWins, playerWins, horizon: enemyWins ? te - 1 : playerWins ? tp : TTK_MAX };
}

// [A-EVAL-TTK]［予測損耗］予測損耗率：(最大HP − 予測残りHP) / 最大HP（SCALE 倍）。lost は決着で消滅するか。
export function projectedLoss(unit: Unit, dealt: number, lost: boolean, scale: number): number {
  const remaining = lost ? 0 : Math.max(unit.hp - dealt, 0);
  const maxHp = Math.max(unit.max_hp, 1);
  return signedRoundDiv((maxHp - remaining) * scale, maxHp);
}

// x_survival = 主人公の予測損耗率 − 敵マスターの予測損耗率（AI側視点）。
export function xSurvival(playerLoss: number, enemyLoss: number): number {
  return playerLoss - enemyLoss;
}
