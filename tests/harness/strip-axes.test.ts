// [M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の削る打撃］の検証3.・4. の確認。各方針で、2-02・2-03 だけ代理に替えた
// 1-01〜2-04 の通しプレイを、初見の代理（「知らない」）と既知の代理（「知る」）で行い、供犠の回数を記録する（[V-TEST-REFAI]［削る打撃の検証］）。
// 1方針あたり十数分かかる。結果は STRIP_OUT に JSON で書き出す。

import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playLazySacrifice, type LazyOutcome } from './lazy-sacrifice.js';
import { REF_POLICIES } from './scene-trials.js';
import { installProxy, type StripProxy } from './strip-proxy.js';

const LAST_TURN = 5; // 2-04

function playAct2(policy: (typeof REF_POLICIES)[number], proxy: StripProxy): LazyOutcome {
  return playLazySacrifice(
    policy,
    LAST_TURN,
    (sceneId, session, ctx) => installProxy(session, ctx, sceneId, proxy),
    proxy === 'AWARE' ? 'KNOW' : 'UNKNOWN',
    undefined,
    true, // ［削る打撃の検証］「アクト1の供犠」
  );
}

// 【目標勝率】「アクト2の目標」：初見は供犠2回以内でアクト2を抜ける（3方針のうち2つ以上）。
const NOVICE_SACRIFICES = 2;
const POLICIES_REQUIRED = 2;

function noviceClears(outcome: LazyOutcome): boolean {
  return outcome.completed && outcome.sacrifices.filter((sacrifice) => sacrifice.act === 2).length <= NOVICE_SACRIFICES;
}

describe('[V-TEST-REFAI]［削る打撃の検証］アクト2の供犠数', () => {
  const novices: LazyOutcome[] = [];
  for (const policy of REF_POLICIES) {
    it(`${policy}：両代理の通しプレイを記録する`, { timeout: 7_200_000 }, () => {
      const novice = playAct2(policy, 'NOVICE');
      const aware = playAct2(policy, 'AWARE');
      const out = process.env.STRIP_OUT;
      if (out !== undefined) {
        appendFileSync(out, JSON.stringify({ policy, novice, aware }) + '\n');
      }
      novices.push(novice);
    });
  }

  // 全方針の記録を要するため、-t で方針を絞った実行では失敗する。
  it('初見の代理は、3方針のうち2つ以上で、供犠2回以内でアクト2を抜ける', () => {
    expect(novices).toHaveLength(REF_POLICIES.length);
    expect(novices.filter(noviceClears).length).toBeGreaterThanOrEqual(POLICIES_REQUIRED);
  });
});
