// [V-TEST-REFAI]【目標勝率】「アクト2の目標」の集計と記録。
import { appendFileSync } from 'node:fs';
import type { TargetBattle, TargetKey, TargetRecord } from './act2-targets.js';

// 残りHPの、シーンの開始時の最大HPに対する百分率（切り捨て）。
export function shareOf(battle: TargetBattle): number {
  return Math.floor((battle.hp * 100) / battle.maxHp);
}

// 目標を満たした方針の数。前のシーンに敗れて着かなかった方針は、満たさないものとして数える。
export function countMet(records: readonly TargetRecord[], key: TargetKey, met: (battle: TargetBattle) => boolean): number {
  return records.filter((record) => record[key] !== undefined && met(record[key])).length;
}

export function recordTargets(policy: string, record: TargetRecord): void {
  const out = process.env.TARGETS_OUT;
  if (out === undefined) {
    return;
  }
  for (const [key, battle] of Object.entries(record)) {
    const result = battle.win ? `勝利 ${shareOf(battle)}%` : battle.rootLoss ? '敗北（根源武技）' : '敗北';
    appendFileSync(out, `${policy} ${key} ${battle.arriveHp}→${battle.hp}/${battle.maxHp} ${result} ${battle.steps}歩\n`);
  }
}
