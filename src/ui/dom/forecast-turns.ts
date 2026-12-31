// [M-UI-HUD]［判定プレビュー］「通らなくなった手」自軍の発生中の武技の見込みが、命中から回避に変わったことを、再描画をまたいで保つ器。

import type { ForecastStamp, PlateView } from '../view/battle-view.js';

export class ForecastTurns {
  private lastStep: number | null = null;
  private wasHit: Record<string, boolean> = {}; // 直前の描画の見込みが命中だったか
  private turned: Record<string, number> = {}; // 回避に変わった時刻

  constructor(private readonly now: () => number = () => performance.now()) {}

  // 同じ手（攻撃側と発動のステップ）の、同じ対象への見込みを1件とする。
  private keyOf(stamp: ForecastStamp, plates: readonly PlateView[]): string | null {
    const target = plates.find((plate) => plate.posIdx === stamp.posIdx);
    return stamp.side !== 'MINE' || !stamp.running || target === undefined ? null : `${stamp.unitId}:${stamp.fireStep}:${target.unitId}`;
  }

  // 描画のたびに、素の見込み（注目による仮定を含まない）を渡す。
  observe(step: number, stamps: readonly ForecastStamp[], plates: readonly PlateView[]): void {
    if (this.lastStep !== null && step < this.lastStep) {
      this.clear();
    }
    this.lastStep = step;
    const wasHit: Record<string, boolean> = {};
    const turned: Record<string, number> = {};
    for (const stamp of stamps) {
      const key = this.keyOf(stamp, plates);
      if (key === null) {
        continue;
      }
      wasHit[key] = stamp.kind === 'HIT';
      if (stamp.kind === 'MISS') {
        const at = this.turned[key] ?? (this.wasHit[key] === true ? this.now() : undefined);
        if (at !== undefined) {
          turned[key] = at;
        }
      }
    }
    this.wasHit = wasHit;
    this.turned = turned;
  }

  // 通らなくなった手の回避の札なら、変わってからの経過（ミリ秒）。それ以外は Null。
  turnOf(stamp: ForecastStamp, plates: readonly PlateView[]): number | null {
    const key = stamp.kind === 'MISS' ? this.keyOf(stamp, plates) : null;
    const at = key === null ? undefined : this.turned[key];
    return at === undefined ? null : this.now() - at;
  }

  clear(): void {
    this.lastStep = null;
    this.wasHit = {};
    this.turned = {};
  }
}
