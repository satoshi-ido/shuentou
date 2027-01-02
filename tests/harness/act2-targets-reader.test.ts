// [V-TEST-REFAI]【目標勝率】「アクト2の目標」の既知の3つの目標。3方針のうち2つ以上で満たすことを求める。
// 「供犠なしの 2-04 に勝ち筋が残る」は［再挑戦の測定］で確かめ、本検査では扱わない。
import { describe, expect, it } from 'vitest';
import { arriveAtAct2, readerTargets, type TargetBattle, type TargetRecord } from './act2-targets.js';
import { countMet, recordTargets } from './act2-targets-report.js';
import { REF_POLICIES } from './scene-trials.js';

const wins = (battle: TargetBattle): boolean => battle.win;

describe('[V-TEST-REFAI]【目標勝率】「アクト2の目標」既知', () => {
  const records: TargetRecord[] = [];
  for (const policy of REF_POLICIES) {
    it(`${policy}：2-02 から 2-04 までを戦う`, { timeout: 7_200_000 }, () => {
      const record = readerTargets(arriveAtAct2(policy), policy);
      recordTargets(policy, record);
      records.push(record);
    });
  }

  // 全方針の記録を要するため、-t で方針を絞った実行では失敗する。
  it.each([
    ['2-03 は、供犠なしで勝つ', 'R_203_S0', wins],
    ['2-04 は、1人を供犠して勝つ', 'R_204_S1', wins],
    ['2-04 は、供犠なしでは敗北する', 'R_204_S0', (battle: TargetBattle) => !battle.win],
  ] as const)('%s', (_, key, met) => {
    expect(records).toHaveLength(REF_POLICIES.length);
    expect(countMet(records, key, met)).toBeGreaterThanOrEqual(2);
  });
});
