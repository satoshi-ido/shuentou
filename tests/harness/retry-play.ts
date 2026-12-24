// [V-TEST-REFAI]［再挑戦の測定］負けるたびに打ち方と継承を変えて挑み直し、供犠せずに勝つまでの挑戦の回数を数える。
// 乱数を用いず（[A-CORE-DETERMINISM]#1）、同じ決定には同じ展開が返ることを用いて、前の挑戦の経過から次の挑戦を定める。

import { executableActions, type Decision } from '../../src/engine/decision.js';
import { confirmInherit } from '../../src/engine/game/intermission.js';
import type { CueSink } from '../../src/engine/cue.js';
import type { SaveData } from '../../src/engine/meta/types.js';
import type { BattleState, Unit } from '../../src/engine/types.js';
import { createRun, decisionMemo, playerDecisionInterrupt, playIntermission, playScene, usefulPool, type RefPolicy } from './runner.js';

// 1. ボスへの対策を続ける挑戦の回数（最初の挑戦を含む）。
export const COUNTER_ATTEMPTS = 10;
// 手を替える決定点を、最もよい挑戦の歩数を等分したこの数の区間（前半・中盤・終盤）から順に選ぶ。
export const SEGMENTS = 3;
// 着手できるのに待ちすぎたとみなす、続けたパスの回数。
export const IDLE_LIMIT = 60;
// 固定編成の従者01（リナ）。継承の選び直しの対象としない。
const FIXED_ATTENDANT = 'ATTENDANT_01';

// 決定の差し替え。WAIT は until の前までパスを続ける。
export type Counter =
  | { readonly step: number; readonly kind: 'ACT'; readonly instanceId: string }
  | { readonly step: number; readonly kind: 'WAIT'; readonly until: number };

export interface DecisionPoint {
  readonly step: number;
  // 決着までに発生が終わる、実行可能なアクション（所持アクション配列の順）。同じ内容のものは先頭の1つに絞る。
  readonly options: readonly string[];
  readonly chosen: string | null; // パスは null
  readonly wasted: boolean; // 着手した武技が、次の着手までに敵マスターへHPダメージを与えなかった
}

export interface Hit {
  readonly step: number;
  readonly damage: number;
  readonly begin: number; // 命中したアクションの発生を始めたステップ
}

export interface Attempt {
  readonly result: string;
  readonly steps: number;
  readonly foeHp: number;
  readonly dealt: number; // 命中によって敵マスターへ与えたHPダメージの合計（敵マスターが自ら払ったHPを含まない）
  readonly points: readonly DecisionPoint[];
  readonly hits: readonly Hit[];
}

export function isBetter(next: Attempt, best: Attempt): boolean {
  return next.result === 'WIN' || next.dealt > best.dealt;
}

// 決定点のある区間（0 から SEGMENTS - 1）。
function segmentOf(step: number, steps: number): number {
  return Math.min(SEGMENTS - 1, Math.floor((step * SEGMENTS) / Math.max(1, steps)));
}

// 着手できるのにパスを続けた区間を、パスの多い順に並べる。IDLE_LIMIT 回未満の区間は、好機を待ったものとして除く。
function idleRuns(points: readonly DecisionPoint[]): { readonly from: DecisionPoint; readonly length: number }[] {
  const runs: { from: DecisionPoint; length: number }[] = [];
  let current: { from: DecisionPoint; length: number } | null = null;
  for (const point of points) {
    if (point.chosen !== null) {
      current = null;
    } else if (current === null) {
      current = { from: point, length: 1 };
      runs.push(current);
    } else {
      current.length += 1;
    }
  }
  return runs.filter((run) => run.length >= IDLE_LIMIT).sort((a, b) => b.length - a.length);
}

// 最もよい挑戦の経過から、まだ試していない次の対策を選ぶ。選んだ対策は tried に加える。残っていなければ null。
// 対策を1つ選ぶごとに区間を前半・中盤・終盤の順に移し、その区間に残っていなければ次の区間から選ぶ。
// 区間の中では、手を替えた回数の少ない決定点から選ぶ。
export function nextPlan(best: Attempt, plan: readonly Counter[], tried: Set<string>): Counter[] | null {
  // 見直す決定点と、そこで待つ場合の終わりのステップ。
  const review = new Map<number, { readonly point: DecisionPoint; readonly until: number | null }>();
  const add = (point: DecisionPoint | undefined, until: number | null) => {
    if (point !== undefined && !review.has(point.step)) {
      // 決着の一打まで待っても、負けは変わらない。
      review.set(point.step, { point, until: until !== null && until < best.steps ? until : null });
    }
  };
  for (const hit of [...best.hits].sort((a, b) => b.damage - a.damage || a.step - b.step)) {
    add(best.points.find((point) => point.step >= hit.begin && point.step < hit.step), hit.step);
    add(best.points.findLast((point) => point.step < hit.step && point.chosen !== null), hit.step);
  }
  for (const { from } of idleRuns(best.points)) {
    add(from, null);
  }
  for (const point of best.points) {
    if (point.wasted) {
      add(point, best.points.find((later) => later.step > point.step && later.chosen !== null)?.step ?? null);
    }
  }
  const counts = new Map<number, number>();
  for (const key of tried) {
    const step = (JSON.parse(key) as [unknown, Counter])[1].step;
    counts.set(step, (counts.get(step) ?? 0) + 1);
  }
  const ordered = [...review.values()].sort((a, b) => (counts.get(a.point.step) ?? 0) - (counts.get(b.point.step) ?? 0));
  const first = new Map<number, { readonly key: string; readonly next: Counter[] }>();
  for (const { point, until } of ordered) {
    const segment = segmentOf(point.step, best.steps);
    if (first.has(segment)) {
      continue;
    }
    const kept = plan.filter((counter) => counter.step < point.step);
    const options: Counter[] = point.options
      .filter((instanceId) => instanceId !== point.chosen)
      .map((instanceId) => ({ step: point.step, kind: 'ACT', instanceId }));
    if (point.chosen !== null && until !== null) {
      options.push({ step: point.step, kind: 'WAIT', until });
    }
    for (const option of options) {
      const key = JSON.stringify([kept, option]);
      if (!tried.has(key)) {
        first.set(segment, { key, next: [...kept, option] });
        break;
      }
    }
  }
  const turn = tried.size;
  for (let offset = 0; offset < SEGMENTS; offset += 1) {
    const found = first.get((turn + offset) % SEGMENTS);
    if (found !== undefined) {
      tried.add(found.key);
      return found.next;
    }
  }
  return null;
}

function masterOf(state: BattleState, side: 'MINE' | 'FOE'): Unit | undefined {
  return state.units.find((unit): unit is Unit => unit !== null && unit.side === side && unit.unit_kind === 'MASTER');
}

export function attempt(serialized: string, policy: RefPolicy, plan: readonly Counter[]): Attempt & { readonly heroHp: number } {
  const { session, ctx: base } = createRun(JSON.parse(serialized) as SaveData);
  let foeId: string | null = null;
  let heroId: string | null = null;
  const taken: { readonly damage: number; readonly foeAction: string }[] = []; // まだ歩数を記していない被弾
  let dealt = 0;
  const onCue: CueSink = (cue) => {
    if (cue.kind === 'HIT' && cue.unitId === foeId) {
      dealt += cue.dmgHp ?? 0;
      landed ||= (cue.dmgHp ?? 0) > 0;
    }
    // 自ら払ったHPと継続ダメージは、避け方を変える相手でないため数えない。
    if (cue.kind === 'HIT' && cue.unitId === heroId && (cue.dmgHp ?? 0) > 0) {
      taken.push({ damage: cue.dmgHp ?? 0, foeAction: cue.classId });
    }
  };
  const ctx = { ...base, stepDeps: { ...base.stepDeps, onCue } };
  const deals: number[] = []; // 敵マスターへHPダメージを与えたステップ
  let landed = false;
  const points: (Omit<DecisionPoint, 'wasted'> & { readonly martial: boolean; readonly ends: Readonly<Record<string, number>> })[] = [];
  const hits: Hit[] = [];
  let foeHp = Number.MAX_SAFE_INTEGER;
  const begins = new Map<string, number>(); // 敵軍のアクションが最後に発生を始めたステップ
  const settle = (step: number) => {
    if (landed) {
      deals.push(step);
      landed = false;
    }
    hits.push(...taken.splice(0).map(({ damage, foeAction }) => ({ step, damage, begin: begins.get(foeAction) ?? step })));
  };
  let charging = new Set<string>();
  playerDecisionInterrupt.rule = (state, unit, reference) => {
    heroId ??= masterOf(state, 'MINE')?.unit_id ?? null;
    if (unit.unit_kind !== 'MASTER') {
      return reference(state, unit);
    }
    const actions = executableActions(state, unit);
    // 同じ内容のアクションは、先頭の1つで代表する。
    const kinds = new Map<string, string>();
    const kindOf = (action: (typeof actions)[number]) => JSON.stringify([action.master_ref, action.base_params]);
    for (const action of actions) {
      if (!kinds.has(kindOf(action))) {
        kinds.set(kindOf(action), action.instance_id);
      }
    }
    const options = actions.map((action) => action.instance_id);
    const counter = plan.findLast((entry) =>
      entry.kind === 'ACT' ? entry.step === state.step : entry.step <= state.step && state.step < entry.until,
    );
    let decision: Decision;
    if (counter?.kind === 'WAIT') {
      decision = { kind: 'PASS' };
    } else if (counter?.kind === 'ACT' && options.includes(counter.instanceId)) {
      decision = { kind: 'ACT', instanceId: counter.instanceId };
    } else {
      decision = reference(state, unit);
    }
    const chosen = decision.kind === 'ACT' ? actions.find((action) => action.instance_id === decision.instanceId) : undefined;
    points.push({
      step: state.step,
      options: [...kinds.values()],
      chosen: chosen === undefined ? null : (kinds.get(kindOf(chosen)) ?? null),
      martial: (chosen?.base_params.atk ?? 0) > 0,
      ends: Object.fromEntries(actions.map((action) => [action.instance_id, state.step + action.base_params.step_startup])),
    });
    return decision;
  };
  try {
    const outcome = playScene(session, ctx, policy, (state) => {
      const now = new Set(
        state.units.flatMap((unit) => (unit !== null && unit.side === 'FOE' && unit.state === 'STARTUP' ? [unit.unit_id] : [])),
      );
      heroId = masterOf(state, 'MINE')?.unit_id ?? heroId;
      settle(state.step);
      for (const unit of state.units) {
        const foeAction = unit === null || !now.has(unit.unit_id) || charging.has(unit.unit_id) ? undefined : unit.last_act?.class_id;
        if (foeAction !== undefined) {
          begins.set(foeAction, state.step);
        }
      }
      charging = now;
      const foe = masterOf(state, 'FOE');
      foeHp = foe?.hp ?? 0;
      foeId = foe?.unit_id ?? foeId;
    });
    settle(outcome.steps); // 決着の一打は、観測の前にバトルが終わるため、ここで加える。
    const won = outcome.result === 'WIN';
    const usable = points.map(({ step, options, chosen, martial, ends }) => ({
      step,
      options: options.filter((id) => (ends[id] ?? step) < outcome.steps),
      chosen,
      wasted: martial && !deals.some((at) => at > step && at <= (points.find((later) => later.step > step && later.chosen !== null)?.step ?? outcome.steps)),
    }));
    return { result: outcome.result, steps: outcome.steps, foeHp: won ? 0 : foeHp, dealt, points: usable, hits, heroHp: won ? session.data.run.hero_hp : 0 };
  } finally {
    playerDecisionInterrupt.rule = null;
  }
}

export interface RetryOutcome {
  readonly attempts: number; // 勝つまでの挑戦の回数。勝てなければ行った挑戦の回数
  readonly means: 'FIRST' | 'COUNTER' | 'INHERIT' | null; // 勝った手段。null は供犠なしでは抜けられない
  readonly pick: string | null; // 継承の選び直しで勝ったときの継承
  readonly heroHp: number;
  readonly log: readonly string[];
}

// serialized は、直前のシーンをクリアしてインターミッションに入った時点の周回データ。turn はそのインターミッションの番号。
// victim を与えると、そのインターミッションで供犠し、1. ボスへの対策だけを行う（「供犠1回」）。
export function playWithRetry(serialized: string, policy: RefPolicy, turn: number, victim: string | null = null): RetryOutcome {
  decisionMemo.cache = new Map();
  try {
    return retryUntilWin(serialized, policy, turn, victim);
  } finally {
    decisionMemo.cache = null;
  }
}

function retryUntilWin(serialized: string, policy: RefPolicy, turn: number, victim: string | null): RetryOutcome {
  const log: string[] = [];
  const enter = (choose?: (session: ReturnType<typeof createRun>['session'], ctx: ReturnType<typeof createRun>['ctx']) => void): string => {
    const { session, ctx } = createRun(JSON.parse(serialized) as SaveData);
    choose?.(session, ctx);
    playIntermission(session, ctx, policy, turn, victim);
    return JSON.stringify(session.data);
  };
  let attempts = 0;
  const run = (start: string, plan: readonly Counter[], label: string) => {
    const tried = attempt(start, policy, plan);
    attempts += 1;
    log.push(`${attempts} ${label} ${tried.result} ${tried.steps}歩 敵HP${tried.foeHp} 与傷${tried.dealt} 残りHP${tried.heroHp}`);
    return tried;
  };

  const start = enter();
  let plan: Counter[] = [];
  let best = run(start, plan, '方針どおり');
  if (best.result === 'WIN') {
    return { attempts, means: 'FIRST', pick: null, heroHp: best.heroHp, log };
  }
  const tried = new Set<string>();
  while (attempts < COUNTER_ATTEMPTS) {
    const next = nextPlan(best, plan, tried);
    if (next === null) {
      break;
    }
    const played = run(start, next, `対策 ${JSON.stringify(next.at(-1))}`);
    if (played.result === 'WIN') {
      return { attempts, means: 'COUNTER', pick: null, heroHp: played.heroHp, log };
    }
    if (isBetter(played, best)) {
      best = played;
      plan = next;
    }
  }

  if (victim !== null) {
    return { attempts, means: null, pick: null, heroHp: 0, log };
  }
  const { run: before } = createRun(JSON.parse(serialized) as SaveData).session.data;
  const attendant = before.party.find((member) => member.attendant_id !== FIXED_ATTENDANT && member.inherit_state === 'UNUSED');
  if (attendant !== undefined) {
    const seen = new Set([start]);
    for (const target of usefulPool(before, attendant.attendant_id)) {
      const changed = enter((session, ctx) => confirmInherit(session, ctx, attendant.attendant_id, target));
      if (seen.has(changed)) {
        continue; // 方針どおりの継承と同じ
      }
      seen.add(changed);
      const pick = target.kind === 'ACTION' ? target.class_id : target.kind;
      const played = run(changed, [], `継承 ${pick}`);
      if (played.result === 'WIN') {
        return { attempts, means: 'INHERIT', pick, heroHp: played.heroHp, log };
      }
    }
  }
  return { attempts, means: null, pick: null, heroHp: 0, log };
}

// ［取消を使う打ち手］被弾の遅い順に、その被弾の直前の決定点へ取消で戻り、まだ試していない別の手を試す。
export function nextUndo(best: Attempt, plan: readonly Counter[], tried: Set<string>): Counter[] | null {
  for (const hit of [...best.hits].sort((a, b) => b.step - a.step)) {
    const points = [
      best.points.find((point) => point.step >= hit.begin && point.step < hit.step),
      best.points.findLast((point) => point.step < hit.step && point.chosen !== null),
    ];
    for (const point of points) {
      if (point === undefined) {
        continue;
      }
      const kept = plan.filter((counter) => counter.step < point.step);
      const options: Counter[] = point.options
        .filter((instanceId) => instanceId !== point.chosen)
        .map((instanceId) => ({ step: point.step, kind: 'ACT', instanceId }));
      if (point.chosen !== null) {
        options.push({ step: point.step, kind: 'WAIT', until: hit.step });
      }
      for (const option of options) {
        const key = JSON.stringify([kept, option]);
        if (!tried.has(key)) {
          tried.add(key);
          return [...kept, option];
        }
      }
    }
  }
  return null;
}

export interface UndoOutcome {
  readonly result: string;
  readonly undos: number; // 勝つまでの取消の回数。0 は最初の挑戦で勝ったこと
  readonly heroHp: number;
}

// start は、シーンの開始時の周回データ。limit 回まで取り消して選び直す。
export function playWithUndo(start: string, policy: RefPolicy, limit: number): UndoOutcome {
  decisionMemo.cache = new Map();
  try {
    const tried = new Set<string>();
    let plan: Counter[] = [];
    let best = attempt(start, policy, plan);
    let undos = 0;
    while (best.result !== 'WIN' && undos < limit) {
      const next = nextUndo(best, plan, tried);
      if (next === null) {
        break;
      }
      const played = attempt(start, policy, next);
      undos += 1;
      // 勝ったとき、与えた傷が増えたとき、または傷が同じで長く耐えたときに、選び直した手を残す。
      if (isBetter(played, best) || (played.dealt === best.dealt && played.steps > best.steps)) {
        best = played;
        plan = next;
      }
    }
    return { result: best.result, undos, heroHp: best.heroHp };
  } finally {
    decisionMemo.cache = null;
  }
}
