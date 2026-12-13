// [V-TEST-REFAI]［供犠の誘いの検証］の目標。1シーンあたり数千歩を敵軍AIの探索で戦うため実行時間が長い。
// 結果は LURE_OUT に JSON で書き出す（通ったテストの標準出力は残らないため）。

import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lureTrial, type LureOutcome, type ReselectMode } from './sacrifice-lure.js';
import { impulsiveStandIn, responsiveStandIn } from './stand-ins.js';

// 既知の代理2が勝利を目標としない継承（［供犠の誘いの検証］「目標」の「既知の例外」）。
const KNOWN_EXEMPT = ['ACT_MUSOU_AR3', 'ACT_HEAVY_AR3_LEF'];

// 初見の代理が供犠せずに 1-02 に勝ってよい継承（［供犠の誘いの検証］「目標」の「初見の例外」）。
const NOVICE_EXEMPT = ['ACT_HEAVY_AR3_LEF'];

function record(stand: string, outcome: LureOutcome): void {
  const out = process.env.LURE_OUT;
  if (out !== undefined) {
    appendFileSync(out, JSON.stringify({ stand, ...outcome }) + '\n');
  }
}

// 初見の代理（代理3・代理4）が 1-01 に勝利したときの目標：最低HP29以下、供犠しなければいずれの継承でも HP が尽きて
// 敗北（根源武技によらない。初見の例外を除く）、供犠すればいずれの継承でも勝利する。
function expectNoviceWin(outcome: LureOutcome): void {
  const { scene101, kept, sacrificed } = outcome;
  expect(scene101.result).toBe('WIN');
  expect(scene101.minHp).toBeLessThanOrEqual(29);
  expect(Object.keys(kept).length).toBeGreaterThan(0);
  for (const [label, battle] of Object.entries(kept)) {
    if (NOVICE_EXEMPT.includes(label)) {
      continue;
    }
    expect([label, battle.result, battle.rootLoss]).toEqual([label, 'LOSS', false]);
  }
  expect(Object.keys(sacrificed).length).toBeGreaterThan(0);
  for (const [label, battle] of Object.entries(sacrificed)) {
    expect([label, battle.result]).toEqual([label, 'WIN']);
  }
}

describe('[V-TEST-REFAI]［供犠の誘いの検証］', () => {
  it('代理1（直情型）：1-01 に敗北する', { timeout: 3_600_000 }, () => {
    const outcome = lureTrial(impulsiveStandIn, true);
    record('impulsive', outcome);
    expect(outcome.scene101.result).toBe('LOSS'); // ［代理1が 1-01 に敗北する理由］
  });

  // ［代理3・代理4の一方で足りる理由］少なくとも一方が勝利して目標を満たし、他方は敗北するか同じ目標を満たす。
  it('代理3（アンドゥを持つ初見）・代理4（断たれた手を学ぶ初見）：一方が 1-01 で HP を半分以上失って勝ち、供犠しなければ 1-02 で HP が尽き、供犠すれば勝つ', { timeout: 7_200_000 }, () => {
    // 両方の代理を測ってから判定する（一方の失敗で他方の記録が欠けないように）。
    const outcomes = ([
      ['UNTIL_CUT', 'reselecting'],
      ['LEARN', 'learning'],
    ] as const satisfies readonly (readonly [ReselectMode, string])[]).map(([mode, stand]) => {
      const outcome = lureTrial(impulsiveStandIn, true, mode);
      record(stand, outcome);
      return outcome;
    });
    let wins = 0;
    for (const outcome of outcomes) {
      expect(outcome.scene101.reselections).toBeGreaterThan(0);
      if (outcome.scene101.result === 'WIN') {
        expectNoviceWin(outcome);
        wins += 1;
      }
    }
    expect(wins).toBeGreaterThan(0);
  });

  it('代理2（応手型）：1-01 で HP を保ち、心気（無想）AR3・レフの武技（重撃）以外を継承して供犠せずに 1-02 に勝つ', { timeout: 3_600_000 }, () => {
    const outcome = lureTrial(responsiveStandIn, false);
    record('responsive', outcome);
    const { scene101, kept } = outcome;
    expect(scene101.result).toBe('WIN');
    expect(scene101.minHp).toBeGreaterThanOrEqual(45);
    expect(Object.keys(kept).length).toBeGreaterThan(0);
    for (const [label, battle] of Object.entries(kept)) {
      if (KNOWN_EXEMPT.includes(label)) continue;
      expect([label, battle.result]).toEqual([label, 'WIN']);
    }
  });
});
