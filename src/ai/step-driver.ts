// 探索器のための「次の決定点まで進める」手続き（[A-SEARCH-NODE]「子ノードへの遷移」）。
// [M-PIPE-MAIN] の《処理1》〜《処理7》をそのまま再利用し、《処理8》相当（決定点の発見）のみを
// 探索用に差し替える。DecisionProvider は「決定を返す」契約のため、決定そのものに評価値を
// 添えて呼び出し元へ返せない（[M-PIPE-P8-DECISION] の runP8Decision は BattleOutcome のみを返す）。
// このため探索の再帰（[src/ai/search.ts]）は runP8Decision を経由せず、本モジュールが提供する
// 「次の思考中ユニットを1体返す」問い合わせと組み合わせて値を持つ再帰を組み立てる。

import { hasExecutableAction } from '../engine/decision.js';
import { runP1Freeze } from '../engine/pipeline/p1-freeze.js';
import { runP2Apply, type P2Deps } from '../engine/pipeline/p2-apply.js';
import { runP3Recovery } from '../engine/pipeline/p3-recovery.js';
import { runP4Slip } from '../engine/pipeline/p4-slip.js';
import { runP5Discard, type BattleOutcome } from '../engine/pipeline/p5-discard.js';
import { runP6Advance } from '../engine/pipeline/p6-advance.js';
import { hasDiscardableAction, runP7Landing } from '../engine/pipeline/p7-landing.js';
import { effectiveStepStartup, effectiveStepThought } from '../engine/effective.js';
import { runStepEnd } from '../engine/pipeline/stepend.js';
import type { BattleState, Unit } from '../engine/types.js';

export type PreP8Deps = P2Deps;

// 《処理1》〜《処理7》（[M-PIPE-MAIN] state.step !== 0 の分岐）。
export function runPreP8(state: BattleState, deps: PreP8Deps): BattleOutcome {
  if (state.step === 0) {
    return 'NONE';
  }
  const { firingUnitIds, defenseSnapshot } = runP1Freeze(state);
  runP2Apply(state, firingUnitIds, defenseSnapshot, deps);
  const recoveryCompleteIds = runP3Recovery(state);
  runP4Slip(state, recoveryCompleteIds);
  const outcome = runP5Discard(state);
  if (outcome !== 'NONE') {
    return outcome;
  }
  runP6Advance(state);
  runP7Landing(state, recoveryCompleteIds);
  return 'NONE';
}

// 「ステップ境界の一斉加算 → 《処理1》〜《処理7》」を何回進めても何も起こらないか（発動・硬直満了・破棄・
// 自動前進・消滅がなく、思考中ユニットの実行可否も変わらない）を求め、その回数の最大値を返す。
// このような進行は経過の加算だけであり、まとめて進めても1ステップずつ進めた場合と同じ局面になる。
// 探索の読み筋は決定点の間の多くのステップをこの進行で占めるため、まとめて進める（advanceIdle）。
export function idleAdvanceCount(state: BattleState): number {
  // 同ステップの即時アクションの記録はステップ境界で消え、実行可否が変わりうる。
  for (const unitId in state.instant_used) {
    if (Object.hasOwn(state.instant_used, unitId)) {
      return 0;
    }
  }
  const units = state.units;
  if ((units[0] !== null && units[1] === null) || (units[3] !== null && units[2] === null)) {
    return 0; // 《処理6》自動前進が起こる
  }
  let count = Number.MAX_SAFE_INTEGER;
  for (const unit of units) {
    if (unit === null) {
      continue;
    }
    if (unit.state === 'PENDING_DISCARD' || hasDiscardableAction(unit)) {
      return 0;
    }
    if (unit.state === 'STARTUP') {
      // 《処理1》は加算後の経過発生を見る。経過発生が必要発生に達するステップで発動する。
      const action = unit.last_act === null ? undefined : unit.acts.find((a) => a.instance_id === unit.last_act?.instance_id);
      if (action !== undefined) {
        count = Math.min(count, effectiveStepStartup(unit, action) - unit.elapsed_startup - 1);
      }
    } else if (unit.state === 'RECOVERY') {
      count = Math.min(count, unit.applied_recovery - unit.elapsed_recovery - 1);
    } else {
      // 実行可否は経過思考が必要思考に達するステップで変わる。
      for (const action of unit.acts) {
        const gap = effectiveStepThought(unit, action) - unit.elapsed_thought;
        if (gap > 0) {
          count = Math.min(count, gap - 1);
        }
      }
    }
    if (count <= 0) {
      return 0;
    }
  }
  return count;
}

// 何も起こらない進行を count 回まとめて進める（[M-PIPE-STEPEND] の一斉加算を count 回適用したものと同じ）。
export function advanceIdle(state: BattleState, count: number): void {
  for (const unit of state.units) {
    if (unit === null) {
      continue;
    }
    if (unit.state === 'THOUGHT') {
      unit.elapsed_thought += count;
    } else if (unit.state === 'STARTUP') {
      unit.elapsed_startup += count;
    } else if (unit.state === 'RECOVERY') {
      unit.elapsed_recovery += count;
    }
  }
  state.instant_used = {};
  state.step += count;
}

// [M-PIPE-P8-ORDER] 敵軍（FOE）を先に、続いて自軍（MINE）を評価する順序で、
// まだ決定を経ていない思考中ユニットを1体返す。呼び出し側が「1体決定するたびに再度問い合わせる」
// ことで #1・#3 の逐次ループと同義になる（joint action の相方は探索器が組として扱う：[A-SEARCH-ROOT]）。
// [A-SEARCH-NODE] 決定点は「行動を確定できる瞬間」であるため、実行可能アクションを持たない
// ユニットは対象としない。passedUnitIds は当該ステップ内でパスを採択したユニットであり、
// [M-PIPE-P8-ORDER]#1「パス採択時：残る思考中ユニットの評価へ移行」に従い同ステップ内では再度問わない。
// [A-LATE-5-10]「探索木内の順序」mineFirst のとき自軍（MINE）を先に問う。
export function firstPendingUnit(state: BattleState, passedUnitIds: readonly string[], mineFirst = false): Unit | undefined {
  // 探索の各ステップで呼ばれるため、配列を作らずに陣営ごとの配置マス idx 最小の候補を求める。
  let mine: Unit | undefined;
  let foe: Unit | undefined;
  for (const unit of state.units) {
    if (unit === null || unit.state !== 'THOUGHT' || passedUnitIds.includes(unit.unit_id)) {
      continue;
    }
    const best = unit.side === 'MINE' ? mine : foe;
    if (best !== undefined && best.pos_idx <= unit.pos_idx) {
      continue;
    }
    if (!hasExecutableAction(state, unit)) {
      continue;
    }
    if (unit.side === 'MINE') {
      mine = unit;
    } else {
      foe = unit;
    }
  }
  return mineFirst ? (mine ?? foe) : (foe ?? mine);
}

// 全生存ユニットが思考中で、思考の蓄積だけではいずれのアクションも実行可能にならない局面。
// 新たな行動が入らない限りコスト・封印・使用回数は変化しないため、以後の進行で決定点は生じない。
export function isStalled(state: BattleState): boolean {
  return state.units.every((unit) => {
    if (unit === null) {
      return true;
    }
    if (unit.state !== 'THOUGHT') {
      return false;
    }
    const matured: Unit = { ...unit, elapsed_thought: Number.MAX_SAFE_INTEGER };
    return !hasExecutableAction(state, matured);
  });
}

export { runStepEnd };
export type { BattleOutcome };
