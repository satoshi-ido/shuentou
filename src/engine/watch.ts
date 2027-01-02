// [M-UI-WATCH] アクション監視フォーカス：監視条件5種の充足判定と立ち上がりエッジ検出。
// 判定は [M-PIPE-P8-ORDER]#2（敵軍AI確定後）に1ステップ1回行う。呼び出しは game/battle.ts が担う。

import { cloneBattleState } from './clone.js';
import { executableActions, isActionExecutable, isInstant } from './decision.js';
import type { DecisionProvider } from './decision.js';
import { isIdleMind } from './idle-mind.js';
import { currentDefense } from './defense.js';
import { effectiveAtk, effectiveRange, effectiveStepStartup } from './effective.js';
import { hasFlag } from './flags.js';
import { executeAction } from './pipeline/p8-decision.js';
import { advanceStep, silentDeps, type StepDeps } from './pipeline/step.js';
import { runStepEnd } from './pipeline/stepend.js';
import {
  WATCH_KINDS,
  type ActionInstance,
  type BattleState,
  type PauseReason,
  type Unit,
  type WatchFlags,
  type WatchKind,
} from './types.js';

// 条件ごとの判定結果。NA・IDLE は未充足として扱い、UIは STR_WATCH_NA / STR_WATCH_IDLE で提示する
// （[M-DATA-PAUSE-REASON]［監視条件ラベル］）。
export type WatchStatus = 'MET' | 'UNMET' | 'NA' | 'IDLE';

export interface WatchEvaluation {
  readonly status: WatchStatus;
  // [M-DATA-PAUSE-REASON]「RemainingSteps の意味」。参照対象を持たない条件は 0。
  readonly remainingSteps: number;
}

export type ActionWatchEvaluation = Record<WatchKind, WatchEvaluation>;

const NEVER: WatchEvaluation = { status: 'NA', remainingSteps: 0 };

const FOE_FRONT_IDX = 2;
const FOE_BACK_IDX = 3;

export function allWatchFlags(value: boolean): WatchFlags {
  return { STUN: value, HIT_FRONT: value, HIT_BACK: value, EVADE_FRONT: value, EVADE_BACK: value };
}

// [M-UI-WATCH]［既定の監視条件］『前列回避』『後列回避』は系統を問わず ON。これに加えて武技は『前列命中』
// 『後列命中』を、それ以外は『スタン』を ON とする。即時型の隊列交代は、中断が起こり得ず『スタン』が使えるたびに
// 充足するため、回避だけを ON とする。
export function defaultWatchFlags(action: ActionInstance): WatchFlags {
  const base = { ...allWatchFlags(false), EVADE_FRONT: true, EVADE_BACK: true };
  if (hasFlag(action.sys_flags, 'FLAG_MARTIAL')) {
    return { ...base, HIT_FRONT: true, HIT_BACK: true };
  }
  return { ...base, STUN: !(hasFlag(action.sys_flags, 'FLAG_SWAP') && isInstant(action)) };
}

// [M-UI-CONFIG]「監視トグルの既定」の指定。BY_SYSTEM は［既定の監視条件］に従う。
export type WatchDefaultMode = 'BY_SYSTEM' | 'ALL_OFF' | 'ALL_ON';

export function watchFlagsFor(action: ActionInstance, mode: WatchDefaultMode): WatchFlags {
  switch (mode) {
    case 'ALL_OFF':
      return allWatchFlags(false);
    case 'ALL_ON':
      return allWatchFlags(true);
    default:
      return defaultWatchFlags(action);
  }
}

function mineUnits(state: BattleState): Unit[] {
  return state.units.filter((unit): unit is Unit => unit !== null && unit.side === 'MINE');
}

function findUnitById(state: BattleState, unitId: string): Unit | undefined {
  return state.units.find((unit): unit is Unit => unit !== null && unit.unit_id === unitId);
}

function activeActionOf(unit: Unit): ActionInstance | undefined {
  if (unit.last_act === null) {
    return undefined;
  }
  return unit.acts.find((action) => action.instance_id === unit.last_act?.instance_id);
}

// [M-UI-WATCH]［判定の時点と対象］途中で生成・破棄されたインスタンスを両マップへ反映する。
// 生成は全要素 False で登録し、所持アクションに存在しなくなったキーは削除する。
export function syncWatchKeys(state: BattleState): void {
  const liveIds: string[] = [];
  for (const unit of mineUnits(state)) {
    for (const action of unit.acts) {
      liveIds.push(action.instance_id);
      if (state.watching[action.instance_id] === undefined) {
        // ［既定の監視条件］途中で生成されたインスタンスにも系統別の既定を与える。
        state.watching[action.instance_id] = defaultWatchFlags(action);
      }
      if (state.watch_prev_met[action.instance_id] === undefined) {
        state.watch_prev_met[action.instance_id] = allWatchFlags(false);
      }
    }
  }
  for (const id of Object.keys(state.watching)) {
    if (!liveIds.includes(id)) {
      delete state.watching[id];
    }
  }
  for (const id of Object.keys(state.watch_prev_met)) {
    if (!liveIds.includes(id)) {
      delete state.watch_prev_met[id];
    }
  }
}

// [M-UI-CONFIG]「監視トグルの既定の適用」：ステップ0の生成時に自軍の全アクションへ適用する。
export function applyWatchDefault(state: BattleState, mode: WatchDefaultMode): void {
  for (const unit of mineUnits(state)) {
    for (const action of unit.acts) {
      state.watching[action.instance_id] = watchFlagsFor(action, mode);
      state.watch_prev_met[action.instance_id] = allWatchFlags(false);
    }
  }
}

// [M-UI-WATCH]『前列命中』『後列命中』：発動ステップの開始時点で、当該列の敵ユニットへ命中するか。
// 射程外・空きマス化・中断・発動前の決着はいずれも未充足とする。
function hitStatus(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  rowIdx: number,
  executable: boolean,
  firing: () => BattleState | null,
): WatchEvaluation {
  if (!hasFlag(action.sys_flags, 'FLAG_MARTIAL') || (state.units[rowIdx] ?? null) === null) {
    return NEVER;
  }
  // ［充足判定］対象外でなくとも、実行できない手は未充足とする。
  const fired = executable ? firing() : null;
  const hit = fired === null ? null : martialHitAt(fired, unit.unit_id, action.instance_id, rowIdx);
  return { status: hit?.hit === true ? 'MET' : 'UNMET', remainingSteps: 0 };
}

export interface MartialHitAt {
  readonly target: Unit;
  readonly hit: boolean; // 射程内かつ 実効攻撃力 >= 実効防御力
  readonly inRange: boolean;
  readonly atk: number;
  readonly defense: number;
}

// 発動ステップの開始時点の状態 fired で、u の a が敵陣の rowIdx のユニットへ命中するか。空きマスは Null。
export function martialHitAt(fired: BattleState, unitId: string, instanceId: string, rowIdx: number): MartialHitAt | null {
  const actor = findUnitById(fired, unitId);
  const action = actor?.acts.find((candidate) => candidate.instance_id === instanceId);
  const target = fired.units[rowIdx] ?? null;
  if (actor === undefined || action === undefined || target === null) {
    return null;
  }
  const inRange = Math.abs(actor.pos_idx - target.pos_idx) <= effectiveRange(actor, action);
  const atk = effectiveAtk(actor, action);
  const defense = currentDefense(target);
  return { target, hit: inRange && atk >= defense, inRange, atk, defense };
}

// 確定仮定展開（実行中アクションについては現ステートからの展開）を、a が発動するステップの開始時点まで進めた状態。
// 即時型は現ステートをそのまま返す（展開を要さない）。発動前に中断される場合、および決着する場合は Null。
export function firingState(state: BattleState, unit: Unit, action: ActionInstance, rawDeps: StepDeps): BattleState | null {
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  if (isInstant(action)) {
    return state;
  }
  const running = unit.state === 'STARTUP' && unit.last_act?.instance_id === action.instance_id;
  let clone: BattleState | null;
  if (running) {
    clone = cloneBattleState(state);
    runStepEnd(clone);
  } else {
    clone = confirmedClone(state, unit.unit_id, action.instance_id, deps);
  }
  if (clone === null) {
    return null;
  }
  const limit = effectiveStepStartup(unit, action) + 1;
  for (let i = 0; i < limit; i += 1) {
    const actor = findUnitById(clone, unit.unit_id);
    if (actor === undefined || actor.state !== 'STARTUP' || actor.last_act?.instance_id !== action.instance_id) {
      return null;
    }
    if (actor.elapsed_startup >= effectiveStepStartup(actor, action)) {
      return clone;
    }
    const { outcome } = advanceStep(clone, alwaysPass, deps);
    if (outcome !== 'NONE') {
      return null;
    }
  }
  return null;
}

// 発生中のアクションの行く末（[M-UI-HUD]［判定プレビュー］「戦域への提示」）。陣営によらず、現ステートから新しい指示なしで展開して求める。
// INTERRUPTED の steps は中断が成立するまでのステップ数。GONE は、発動の前に実行者が倒れる、または決着する。
export type RunningFate = { readonly kind: 'FIRES' } | { readonly kind: 'INTERRUPTED'; readonly steps: number } | { readonly kind: 'GONE' };

export function runningFate(state: BattleState, unit: Unit, action: ActionInstance, rawDeps: StepDeps): RunningFate {
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  const clone = cloneBattleState(state);
  runStepEnd(clone);
  const limit = effectiveStepStartup(unit, action) + 1;
  for (let i = 0; i < limit; i += 1) {
    const actor = findUnitById(clone, unit.unit_id);
    if (actor === undefined || actor.state === 'PENDING_DISCARD') {
      return { kind: 'GONE' };
    }
    if (actor.elapsed_startup >= effectiveStepStartup(actor, action)) {
      return { kind: 'FIRES' };
    }
    const at = clone.step;
    const { outcome } = advanceStep(clone, alwaysPass, deps);
    const after = findUnitById(clone, unit.unit_id);
    if (outcome !== 'NONE' || after === undefined || after.state === 'PENDING_DISCARD') {
      return { kind: 'GONE' };
    }
    if (after.state !== 'STARTUP' || after.last_act?.instance_id !== action.instance_id) {
      return { kind: 'INTERRUPTED', steps: at - state.step };
    }
  }
  return { kind: 'GONE' };
}

export interface Interrupter {
  readonly unit: Unit;
  readonly action: ActionInstance;
  readonly others: boolean; // 「複数あるとき」ほかにも割り込まれうる手があるか（同じユニットの同じアクションは数えない）
}

// [M-DATA-PAUSE-REASON]「割り込まれうる手」いま a を指示した場合に、その発動の前に中断しうる敵の手のうち、最も早いもの。
// 『スタン』を持つ敵の武技ごとに、実行できるようになり次第その手だけを出すと仮定して展開する。
export function interrupterOf(state: BattleState, unit: Unit, action: ActionInstance, rawDeps: StepDeps): Interrupter | null {
  if (isInstant(action) || !isActionExecutable(state, unit, action)) {
    return null;
  }
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  let first: Omit<Interrupter, 'others'> | null = null;
  let others = false;
  const whole = effectiveStepStartup(unit, action) + 1;
  let earliest = whole;
  for (const foe of state.units) {
    if (foe === null || foe.side !== 'FOE') {
      continue;
    }
    for (const threat of foe.acts) {
      if (!threat.base_params.stun || !hasFlag(threat.sys_flags, 'FLAG_MARTIAL')) {
        continue;
      }
      // ほかの手もあると分かった後は、これまでより早く中断するものだけを探す
      const steps = stepsUntilInterrupted(state, unit, action, foe.unit_id, threat.instance_id, others ? earliest : whole, deps);
      if (steps === null) {
        continue;
      }
      others ||= first !== null && (first.unit !== foe || first.action.master_ref !== threat.master_ref);
      if (steps < earliest) {
        first = { unit: foe, action: threat };
        earliest = steps;
      }
    }
  }
  return first === null ? null : { unit: first.unit, action: first.action, others };
}

// 敵 foeId が threatId だけを出すと仮定したとき、a が limit ステップ未満で中断されるまでのステップ数。中断されなければ Null。
function stepsUntilInterrupted(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  foeId: string,
  threatId: string,
  limit: number,
  deps: StepDeps,
): number | null {
  const clone = confirmedClone(state, unit.unit_id, action.instance_id, deps);
  if (clone === null) {
    return null;
  }
  const decide: DecisionProvider = (current, actor) => {
    const threat = actor.unit_id === foeId ? actor.acts.find((candidate) => candidate.instance_id === threatId) : undefined;
    return threat !== undefined && isActionExecutable(current, actor, threat) ? { kind: 'ACT', instanceId: threatId } : { kind: 'PASS' };
  };
  for (let i = 0; i < limit; i += 1) {
    const before = findUnitById(clone, unit.unit_id);
    if (before === undefined || before.elapsed_startup >= effectiveStepStartup(before, action)) {
      return null; // このステップで発動する
    }
    const { outcome } = advanceStep(clone, decide, deps);
    const after = findUnitById(clone, unit.unit_id);
    if (outcome !== 'NONE' || after === undefined || after.state === 'PENDING_DISCARD') {
      return null;
    }
    if (after.state !== 'STARTUP' || after.last_act?.instance_id !== action.instance_id) {
      return i;
    }
  }
  return null;
}

// [M-UI-HUD]［判定プレビュー］「終の一拍に間に合わない手」
export interface LateFor {
  readonly foe: Unit; // 現ステートでの、撃つ敵のマスター
  readonly action: ActionInstance;
  readonly steps: number; // 発動しうるまでのステップ数
  readonly hp: number; // 発動の直前の主人公のHP
}

// 主人公 u が a を指示確定し、敵のマスターが strikeRef の武技だけを実行できるようになり次第出すと仮定したとき、
// u が次に動ける前にその武技で倒れるか。倒れなければ Null。
export function lateFor(state: BattleState, unit: Unit, action: ActionInstance, strikeRef: string, rawDeps: StepDeps): LateFor | null {
  if (unit.unit_kind !== 'MASTER' || unit.side !== 'MINE' || isInstant(action) || !isActionExecutable(state, unit, action)) {
    return null;
  }
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  return lateIn(state, unit.unit_id, strikeRef, () => confirmedClone(state, unit.unit_id, action.instance_id, deps), deps);
}

// 「出した後の手」発生中または硬直中の主人公が、新しい指示なしの展開で、次に動ける前に strikeRef の武技で倒れるか。倒れなければ Null。
export function lateRunning(state: BattleState, strikeRef: string, rawDeps: StepDeps): LateFor | null {
  const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER') ?? null;
  if (hero === null || (hero.state !== 'STARTUP' && hero.state !== 'RECOVERY')) {
    return null;
  }
  const cloneOf = (): BattleState => {
    const clone = cloneBattleState(state);
    runStepEnd(clone);
    return clone;
  };
  return lateIn(state, hero.unit_id, strikeRef, cloneOf, silentDeps(rawDeps));
}

function lateIn(state: BattleState, heroId: string, strikeRef: string, cloneOf: () => BattleState | null, deps: StepDeps): LateFor | null {
  const foe = state.units.find((candidate) => candidate !== null && candidate.side === 'FOE' && candidate.unit_kind === 'MASTER') ?? null;
  const strike = foe?.acts.find((candidate) => candidate.master_ref === strikeRef);
  const inStrike = (candidate: Unit | undefined): boolean => candidate?.state === 'STARTUP' && candidate.last_act?.instance_id === strike?.instance_id;
  if (foe === null || strike === undefined || strike.uses_left === 0 || inStrike(foe)) {
    return null;
  }
  const clone = cloneOf();
  if (clone === null) {
    return null;
  }
  const decide: DecisionProvider = (current, actor) => {
    const ready = actor.unit_id === foe.unit_id ? actor.acts.find((candidate) => candidate.instance_id === strike.instance_id) : undefined;
    return ready !== undefined && isActionExecutable(current, actor, ready) ? { kind: 'ACT', instanceId: ready.instance_id } : { kind: 'PASS' };
  };
  for (;;) {
    const hero = findUnitById(clone, heroId);
    const striker = findUnitById(clone, foe.unit_id);
    if (hero === undefined || striker === undefined || (hero.state !== 'STARTUP' && hero.state !== 'RECOVERY' && !inStrike(striker))) {
      return null; // 動けるようになった
    }
    const firing = inStrike(striker) && striker.elapsed_startup >= effectiveStepStartup(striker, strike);
    const { hp } = hero;
    const at = clone.step;
    const { outcome } = advanceStep(clone, decide, deps);
    if (outcome !== 'NONE') {
      return outcome === 'LOSS' && firing ? { foe, action: strike, steps: at - state.step, hp } : null;
    }
  }
}

// [M-PIPE-PAUSE-TRIGGER]「再生中の特例」構えに入ってから maxElapsed ステップ以内の敵の武技が、現ステートから新しい指示なしで
// 展開したとき、主人公のマスターへ命中するか。
export function startedStrikeHitsHero(state: BattleState, maxElapsed: number, deps: StepDeps): boolean {
  return state.units.some((foe) => {
    if (foe === null || foe.side !== 'FOE' || foe.state !== 'STARTUP' || foe.elapsed_startup > maxElapsed) {
      return false;
    }
    const action = activeActionOf(foe);
    if (action === undefined || !hasFlag(action.sys_flags, 'FLAG_MARTIAL')) {
      return false;
    }
    const fired = firingState(state, foe, action, deps);
    const hero = fired?.units.findIndex((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER') ?? -1;
    return fired !== null && hero >= 0 && martialHitAt(fired, foe.unit_id, action.instance_id, hero)?.hit === true;
  });
}

// [M-PIPE-PAUSE-TRIGGER]「再生中の特例」現ステートから新しい指示なしで展開し、発生中の敵の手がすべて発動するまでに
// 主人公のマスターが倒れて敗北するか。
export function fallsToRunning(state: BattleState, rawDeps: StepDeps): boolean {
  const deps = silentDeps(rawDeps);
  const clone = cloneBattleState(state);
  runStepEnd(clone);
  const limit = state.units.reduce((max, unit) => {
    const running = unit !== null && unit.side === 'FOE' && unit.state === 'STARTUP' ? unit.acts.find((action) => action.instance_id === unit.last_act?.instance_id) : undefined;
    return unit === null || running === undefined ? max : Math.max(max, effectiveStepStartup(unit, running) - unit.elapsed_startup + 1);
  }, 0);
  for (let i = 0; i < limit; i += 1) {
    const { outcome } = advanceStep(clone, alwaysPass, deps);
    if (outcome !== 'NONE') {
      return outcome === 'LOSS';
    }
  }
  return false;
}

// u が a を指示確定した直後の状態（［判定プレビュー］「注目中の仮定を映す札」）。state は変更しない。即時型で決着する場合は Null。
export function plannedState(state: BattleState, unitId: string, instanceId: string, rawDeps: StepDeps): BattleState | null {
  const clone = cloneBattleState(state);
  const unit = findUnitById(clone, unitId);
  const action = unit?.acts.find((candidate) => candidate.instance_id === instanceId);
  if (unit === undefined || action === undefined) {
    return null;
  }
  return executeAction(clone, unit, action, silentDeps(rawDeps)) === 'NONE' ? clone : null;
}

function remainingStartup(unit: Unit, action: ActionInstance): number {
  return Math.max(effectiveStepStartup(unit, action) - unit.elapsed_startup, 0);
}

interface Threat {
  readonly unitId: string;
  readonly instanceId: string;
  readonly remaining: number;
}

// 発生中の敵アクションのうち、条件 predicate を満たすもの。
function foeStartupActions(state: BattleState, predicate: (foe: Unit, action: ActionInstance) => boolean): Threat[] {
  const threats: Threat[] = [];
  for (const foe of state.units) {
    if (foe === null || foe.side !== 'FOE' || foe.state !== 'STARTUP') {
      continue;
    }
    const action = activeActionOf(foe);
    if (action !== undefined && predicate(foe, action)) {
      threats.push({ unitId: foe.unit_id, instanceId: action.instance_id, remaining: remainingStartup(foe, action) });
    }
  }
  return threats;
}

const alwaysPass = () => ({ kind: 'PASS' }) as const;

// 確定仮定展開の起点：現ステートの複製に対し、u が a を指示確定したものとして適用する。
function confirmedClone(state: BattleState, unitId: string, instanceId: string, deps: StepDeps): BattleState | null {
  const clone = cloneBattleState(state);
  const unit = findUnitById(clone, unitId);
  const action = unit?.acts.find((candidate) => candidate.instance_id === instanceId);
  if (unit === undefined || action === undefined) {
    return null;
  }
  const outcome = executeAction(clone, unit, action, deps);
  if (outcome !== 'NONE') {
    return null;
  }
  runStepEnd(clone);
  return clone;
}

// [M-UI-WATCH]『スタン』：a の発動ステップまで展開し、スタンによる中断を受けずに発動するか。
// スタン中断の源（敵軍の発生中のスタン付き武技）のうち、最も早く着弾するものまでの残ステップ数。
// 源が存在しない場合は Null。
function stunThreatRemaining(state: BattleState): number | null {
  const stunners = foeStartupActions(
    state,
    (_foe, foeAction) => foeAction.base_params.stun && hasFlag(foeAction.sys_flags, 'FLAG_MARTIAL'),
  );
  return stunners.length === 0 ? null : Math.min(...stunners.map((threat) => threat.remaining));
}

// 確定仮定展開（実行中アクションについては現ステートからの展開）で、発動前に中断されるかを判定する。
function interruptedBeforeFiring(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps): boolean {
  const running = unit.state === 'STARTUP' && unit.last_act?.instance_id === action.instance_id;
  let clone: BattleState | null;
  if (running) {
    clone = cloneBattleState(state);
    runStepEnd(clone);
  } else {
    clone = confirmedClone(state, unit.unit_id, action.instance_id, deps);
  }
  if (clone === null) {
    return true;
  }
  const limit = effectiveStepStartup(unit, action) + 1;
  for (let i = 0; i < limit; i += 1) {
    const actor = findUnitById(clone, unit.unit_id);
    if (actor === undefined || actor.state !== 'STARTUP' || actor.last_act?.instance_id !== action.instance_id) {
      return true;
    }
    // [M-PIPE-P1-FREEZE]#1 当ステップ開始時点で発動条件を満たせば、同ステップのスタンでは中断されない（相打ち）。
    const fires = actor.elapsed_startup >= effectiveStepStartup(actor, action);
    const { outcome } = advanceStep(clone, alwaysPass, deps);
    if (fires) {
      return false;
    }
    if (outcome !== 'NONE') {
      return outcome !== 'WIN';
    }
  }
  return true;
}

// [M-UI-HUD]［判定プレビュー］中断が予測される場合の成立ステップ数。中断されない場合は Null。
export function stunInterruptSteps(state: BattleState, unit: Unit, action: ActionInstance, rawDeps: StepDeps): number | null {
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  const threat = stunThreatRemaining(state);
  if (threat === null || isInstant(action)) {
    return null; // 中断が起こり得ない
  }
  return interruptedBeforeFiring(state, unit, action, deps) ? threat : null;
}

// [M-UI-WATCH]『スタン』対象外（NA）を持たない。中断が起こり得ない場合は、実行可能である限り充足。
function stunStatus(state: BattleState, unit: Unit, action: ActionInstance, executable: boolean, deps: StepDeps): WatchEvaluation {
  const threat = stunThreatRemaining(state);
  if (threat === null || isInstant(action)) {
    return { status: executable ? 'MET' : 'UNMET', remainingSteps: 0 };
  }
  if (!executable) {
    return { status: 'UNMET', remainingSteps: threat };
  }
  return { status: interruptedBeforeFiring(state, unit, action, deps) ? 'UNMET' : 'MET', remainingSteps: threat };
}

// [M-UI-WATCH]『前列回避』『後列回避』の回避手段。
function hasEvadeMeans(action: ActionInstance): boolean {
  const flags = action.sys_flags;
  return (
    (hasFlag(flags, 'FLAG_SWAP') && isInstant(action)) ||
    (hasFlag(flags, 'FLAG_MARTIAL') && action.base_params.stun) ||
    hasFlag(flags, 'FLAG_STANCE') ||
    action.base_params.def_efficiency > 100
  );
}

// 脅威が当ステップに発動するとき、u に命中するか（[M-PIPE-P1-FREEZE] の凍結値と、Step 4 時点の配置で判定）。
// 通常アクションの《処理2》では隊列交代が実行されず位置干渉は全解決後に適用されるため、ステップ開始時点の
// 配置がそのまま Step 4 の配置となる。
function threatHits(state: BattleState, threat: Threat, unitId: string): { readonly fires: boolean; readonly hits: boolean } {
  const foe = findUnitById(state, threat.unitId);
  const target = findUnitById(state, unitId);
  if (foe === undefined || foe.state !== 'STARTUP' || foe.last_act?.instance_id !== threat.instanceId) {
    return { fires: false, hits: false };
  }
  const action = activeActionOf(foe);
  if (action === undefined || foe.elapsed_startup < effectiveStepStartup(foe, action)) {
    return { fires: false, hits: false };
  }
  if (target === undefined) {
    return { fires: true, hits: false };
  }
  const inRange = Math.abs(foe.pos_idx - target.pos_idx) <= effectiveRange(foe, action);
  return { fires: true, hits: inRange && effectiveAtk(foe, action) >= currentDefense(target) };
}

// [M-UI-WATCH]『前列回避』『後列回避』：敵陣の当該列（rowIdx）にいる敵の脅威だけを数え、その被弾を免れうるか。
function evadeStatus(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  executable: boolean,
  deps: StepDeps,
  rowIdx: number,
): WatchEvaluation {
  if (!hasEvadeMeans(action)) {
    return NEVER;
  }
  const threats = foeStartupActions(
    state,
    (foe, foeAction) =>
      foe.pos_idx === rowIdx &&
      hasFlag(foeAction.sys_flags, 'FLAG_MARTIAL') &&
      Math.abs(foe.pos_idx - unit.pos_idx) <= effectiveRange(foe, foeAction) &&
      effectiveAtk(foe, foeAction) >= currentDefense(unit),
  );
  if (threats.length === 0) {
    return { status: 'IDLE', remainingSteps: 0 };
  }
  const remainingSteps = Math.min(...threats.map((threat) => threat.remaining));
  if (!executable) {
    return { status: 'UNMET', remainingSteps };
  }
  const clone = confirmedClone(state, unit.unit_id, action.instance_id, deps);
  if (clone === null) {
    return { status: 'UNMET', remainingSteps };
  }
  let pending = threats;
  const limit = Math.max(...threats.map((threat) => threat.remaining)) + 1;
  for (let i = 0; i < limit && pending.length > 0; i += 1) {
    const stillPending: Threat[] = [];
    for (const threat of pending) {
      const { fires, hits } = threatHits(clone, threat, unit.unit_id);
      if (hits) {
        return { status: 'UNMET', remainingSteps };
      }
      const foe = findUnitById(clone, threat.unitId);
      const cancelled = foe === undefined || foe.state !== 'STARTUP' || foe.last_act?.instance_id !== threat.instanceId;
      if (!fires && !cancelled) {
        stillPending.push(threat);
      }
    }
    pending = stillPending;
    if (pending.length === 0) {
      break;
    }
    const { outcome } = advanceStep(clone, alwaysPass, deps);
    if (outcome !== 'NONE') {
      return { status: outcome === 'WIN' ? 'MET' : 'UNMET', remainingSteps };
    }
  }
  return { status: 'MET', remainingSteps };
}

export function evaluateActionWatch(state: BattleState, unit: Unit, action: ActionInstance, rawDeps: StepDeps): ActionWatchEvaluation {
  const deps = silentDeps(rawDeps); // [M-DATA-AUDIO-CUE] 写しの遷移では発火しない
  // ［充足判定］「何も得られない心気」は、実行できても充足としない。
  const executable = executableActions(state, unit).includes(action) && !isIdleMind(unit, action);
  // 『前列命中』『後列命中』は同じ展開を共有する（展開は要るときに1回だけ行う）。
  let fired: BattleState | null | undefined;
  const firing = (): BattleState | null => {
    if (fired === undefined) {
      fired = firingState(state, unit, action, deps);
    }
    return fired;
  };
  return {
    STUN: stunStatus(state, unit, action, executable, deps),
    HIT_FRONT: hitStatus(state, unit, action, FOE_FRONT_IDX, executable, firing),
    HIT_BACK: hitStatus(state, unit, action, FOE_BACK_IDX, executable, firing),
    EVADE_FRONT: evadeStatus(state, unit, action, executable, deps, FOE_FRONT_IDX),
    EVADE_BACK: evadeStatus(state, unit, action, executable, deps, FOE_BACK_IDX),
  };
}

export interface WatchEdge {
  readonly unitId: string;
  readonly instanceId: string;
  readonly kind: WatchKind;
  readonly remainingSteps: number;
}

// [M-UI-WATCH] 全条件を評価して watch_prev_met を更新し、ONの条件の立ち上がりエッジを提示順序で返す。
export function detectWatchEdges(state: BattleState, deps: StepDeps): WatchEdge[] {
  syncWatchKeys(state);
  const edges: WatchEdge[] = [];
  const units = mineUnits(state).sort((a, b) => a.pos_idx - b.pos_idx);
  const nextMet: Record<string, WatchFlags> = {};
  for (const unit of units) {
    for (const action of unit.acts) {
      const evaluation = evaluateActionWatch(state, unit, action, deps);
      const met = allWatchFlags(false);
      for (const kind of WATCH_KINDS) {
        met[kind] = evaluation[kind].status === 'MET';
        const rising = met[kind] && !state.watch_prev_met[action.instance_id][kind];
        if (rising && state.watching[action.instance_id][kind]) {
          edges.push({ unitId: unit.unit_id, instanceId: action.instance_id, kind, remainingSteps: evaluation[kind].remainingSteps });
        }
      }
      nextMet[action.instance_id] = met;
    }
  }
  for (const [id, met] of Object.entries(nextMet)) {
    state.watch_prev_met[id] = met;
  }
  return edges;
}

export function watchMetReason(edge: WatchEdge): PauseReason {
  return {
    code: 'WATCH_MET',
    unit_id: edge.unitId,
    instance_id: edge.instanceId,
    watch_kind: edge.kind,
    remaining_steps: edge.remainingSteps,
    watch_also: [],
  };
}
