// [M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の削る打撃］の検証3.・4. の確認。各方針で、2-02・2-03 だけ代理に替えた
// 1-01〜2-04 の通しプレイを、初見の代理（「知らない」）と既知の代理（「知る」）で行い、供犠の回数を比べる（[V-TEST-REFAI]［削る打撃の検証］）。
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

describe('[V-TEST-REFAI]［削る打撃の検証］アクト2の供犠数', () => {
  for (const policy of REF_POLICIES) {
    it(`${policy}：両代理とも供犠1回以内でアクト2を抜けるか 2-04 の挑み直しに至り、既知の供犠の回数が初見以下`, { timeout: 7_200_000 }, () => {
      const novice = playAct2(policy, 'NOVICE');
      const aware = playAct2(policy, 'AWARE');
      const out = process.env.STRIP_OUT;
      if (out !== undefined) {
        appendFileSync(out, JSON.stringify({ policy, novice, aware }) + '\n');
      }
      const act2 = (outcome: LazyOutcome) => outcome.sacrifices.filter((sacrifice) => sacrifice.act === 2).length;
      // ［供犠数の測定］4.：1回供犠して臨んだ 2-04 の敗北は「抜けられない」と数えず、挑み直しで判断する（【目標勝率】「2-04 の目標」）。
      const passes = (outcome: LazyOutcome) => outcome.completed || (outcome.failedScene === 'SCENE_2_04' && act2(outcome) === 1);
      expect([policy, passes(novice), passes(aware)]).toEqual([policy, true, true]);
      expect(act2(novice)).toBeLessThanOrEqual(1);
      expect(act2(aware)).toBeLessThanOrEqual(1);
      expect(act2(aware)).toBeLessThanOrEqual(act2(novice));
    });
  }
});
