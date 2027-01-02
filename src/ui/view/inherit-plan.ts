// [M-INHERIT-POOL]［継承の予定とまとめての確定］従者ごとの予定と、予定を合わせた主人公の見込み。
// 予定は確定操作ではなく、ラン進行ステートを変えない。純関数とし、描画層から独立させる。

import { applyInherit, canInherit, type InheritPick, type InheritTarget } from '../../engine/progress/inherit.js';
import type { GameMasters } from '../../engine/run/masters.js';
import { cloneRun } from '../../engine/run/snapshot.js';
import type { RunState } from '../../engine/run/state.js';
import { HERO_MAX_HP_CHANGE, type HeroView } from './screen-view.js';

export type InheritPlan = ReadonlyMap<string, InheritTarget>;

export function sameTarget(a: InheritTarget | undefined, b: InheritTarget): boolean {
  if (a === undefined || a.kind !== b.kind) {
    return false;
  }
  return a.kind === 'MAX_HP' || (b.kind === 'ACTION' && a.class_id === b.class_id);
}

// 今の局面で実行できる予定を、同行に加わった順に並べる。
export function plannedPicks(run: RunState, masters: GameMasters, plan: InheritPlan): InheritPick[] {
  const picks: InheritPick[] = [];
  for (const slot of run.party) {
    const target = plan.get(slot.attendant_id);
    if (target !== undefined && canInherit(run, masters, slot.attendant_id, target)) {
      picks.push({ attendantId: slot.attendant_id, target });
    }
  }
  return picks;
}

// 予定をすべて実行した後のラン進行ステートの写し。元のステートは変えない。
export function projectPicks(run: RunState, masters: GameMasters, picks: readonly InheritPick[]): RunState {
  const copy = cloneRun({ ...run, history_stack: [], im_snapshots: [] });
  for (const pick of picks) {
    applyInherit(copy, masters, pick.attendantId, pick.target);
  }
  return copy;
}

// 予定を合わせた姿のうち、今の姿から変わる行。
export function changedRows(before: HeroView, after: HeroView): string[] {
  const rows = after.acts
    .filter((act) => {
      const old = before.acts.find((candidate) => candidate.instanceId === act.instanceId);
      return old === undefined || JSON.stringify(old) !== JSON.stringify(act);
    })
    .map((act) => act.instanceId);
  return before.maxHp === after.maxHp ? rows : [HERO_MAX_HP_CHANGE, ...rows];
}

// まだ予定も継承も済んでいない次の従者。after の次から探し、末尾まで無ければ先頭へ戻る。
export function nextUnplanned(run: RunState, plan: InheritPlan, after: string): string | null {
  const start = run.party.findIndex((slot) => slot.attendant_id === after) + 1;
  const order = [...run.party.slice(start), ...run.party.slice(0, start)];
  return order.find((slot) => slot.inherit_state === 'UNUSED' && !plan.has(slot.attendant_id))?.attendant_id ?? null;
}
