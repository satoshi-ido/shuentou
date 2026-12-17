// [M-UI-HUD]「値の変化の示し方」ユニットプレートの HP・VP・PP・AP と実効防御力の増減を、再描画をまたいで保つ器。
// 直前の描画との差を変化とし、最初の描画と時間を戻した描画では示さない。同じステップの描き直しでも、値が変わっていれば
// 示す（時間停止の契機となったステップの中で値が変わり、そのステップで静止したときも、静止の間に示すため）。

import type { PlateView } from '../view/battle-view.js';

export type ValueKey = 'HP' | 'VP' | 'PP' | 'AP' | 'DEF';

// 浮かべた増減が消えるまでの時間（暫定値 0.8 秒）。数字を明るくする 0.5 秒はこの内に収まる。
export const VALUE_CHANGE_MS = 800;

export interface ValueChange {
  readonly amount: number; // 浮かべている増減の量（足し合わせた後）
  readonly elapsedMs: number; // 出し直してからの経過
}

interface Active {
  readonly amount: number;
  readonly start: number;
}

function valuesOf(plate: PlateView): Readonly<Record<ValueKey, number>> {
  return { HP: plate.hpValue, VP: plate.vp, PP: plate.pp, AP: plate.ap, DEF: plate.defense };
}

const KEYS: readonly ValueKey[] = ['HP', 'VP', 'PP', 'AP', 'DEF'];

export class ValueChanges {
  private lastStep: number | null = null;
  private last: Record<string, number> = {};
  private active: Record<string, Active> = {};

  constructor(private readonly now: () => number = () => performance.now()) {}

  // 描画のたびに、そのときのステップとプレートを渡す。ステップが戻っていなければ差を変化として記録する。
  observe(step: number, plates: readonly PlateView[]): void {
    const forward = this.lastStep !== null && step >= this.lastStep;
    if (this.lastStep !== null && step < this.lastStep) {
      this.active = {}; // 時間を戻したときは浮かべている増減も捨てる
    }
    const now = this.now();
    const next: Record<string, number> = {};
    for (const plate of plates) {
      const values = valuesOf(plate);
      for (const key of KEYS) {
        const id = `${plate.unitId}:${key}`;
        const value = values[key];
        next[id] = value;
        const before = this.last[id];
        if (!forward || before === undefined || before === value) {
          continue;
        }
        const running = this.active[id];
        const carried = running !== undefined && now - running.start < VALUE_CHANGE_MS ? running.amount : 0;
        this.active[id] = { amount: carried + value - before, start: now };
      }
    }
    this.last = next;
    this.lastStep = step;
  }

  // 示している最中の変化。足し合わせて 0 となったものは示さない。
  changeOf(unitId: string, key: ValueKey): ValueChange | null {
    const id = `${unitId}:${key}`;
    const running = this.active[id];
    if (running === undefined) {
      return null;
    }
    const elapsedMs = this.now() - running.start;
    if (elapsedMs >= VALUE_CHANGE_MS) {
      delete this.active[id];
      return null;
    }
    return running.amount === 0 ? null : { amount: running.amount, elapsedMs };
  }

  // バトルを離れるとき、およびアンドゥ・ロールバックで、記録を捨てる（次の描画を最初の描画として扱う）。
  clear(): void {
    this.lastStep = null;
    this.last = {};
    this.active = {};
  }
}
