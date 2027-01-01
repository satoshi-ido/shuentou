// [V-TEST-REFAI]【目標勝率】「アクト2の目標」の初見の5つの目標。3方針のうち2つ以上で満たすことを求める。
// 1方針に数分かかる。TARGETS_OUT（書き出すファイルのパス）を与えると、各戦闘の記録を1行ずつ書き足す。
import { describe, expect, it } from 'vitest';
import { arriveAtAct2, noviceTargets, type TargetBattle, type TargetRecord } from './act2-targets.js';
import { countMet, recordTargets, shareOf } from './act2-targets-report.js';
import { REF_POLICIES } from './scene-trials.js';

const WIN_BELOW_PCT = 60; // 勝ったときの残りHPは最大HPの6割未満
// 敗北は主人公のHPが尽きたものに限る（「敗北の原因の条件」）。
const loses = (battle: TargetBattle): boolean => !battle.win && !battle.rootLoss;
const winsHurt = (battle: TargetBattle): boolean => battle.win && shareOf(battle) < WIN_BELOW_PCT;

describe('[V-TEST-REFAI]【目標勝率】「アクト2の目標」初見', () => {
  const records: TargetRecord[] = [];
  for (const policy of REF_POLICIES) {
    it(`${policy}：2-02 から 2-04 までを戦う`, { timeout: 7_200_000 }, () => {
      const record = noviceTargets(arriveAtAct2(policy), policy);
      recordTargets(policy, record);
      records.push(record);
    });
  }

  // 全方針の記録を要するため、-t で方針を絞った実行では失敗する。
  it.each([
    ['2-02 は、供犠なしで勝ち、残りHPは6割未満', 'N_202', winsHurt],
    ['2-03 は、供犠なしでは敗北する', 'N_203_S0', loses],
    ['2-03 は、1人を供犠して勝ち、残りHPは6割未満', 'N_203_S1', winsHurt],
    ['2-04 は、1人の供犠では敗北する', 'N_204_S1', loses],
    ['2-04 は、2人を供犠して勝つ', 'N_204_S2', (battle: TargetBattle) => battle.win],
  ] as const)('%s', (_, key, met) => {
    expect(records).toHaveLength(REF_POLICIES.length);
    expect(countMet(records, key, met)).toBeGreaterThanOrEqual(2);
  });
});
