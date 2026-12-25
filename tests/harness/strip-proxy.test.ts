// [V-TEST-REFAI]［削る打撃の検証］の確認。各方針の到達局面から 2-02・2-03 を初見の代理・既知の代理で戦う。
// 1シーンあたり千歩前後を敵軍AIの探索で戦うため実行時間が長い。結果は STRIP_OUT に JSON で書き出す。

import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REF_POLICIES } from './scene-trials.js';
import { STRIP_SCENES, stripArrivals, stripBattle, type StripBattle } from './strip-proxy.js';

const HP_PCTS = [100, 75];

describe('[V-TEST-REFAI]［削る打撃の検証］', () => {
  for (const policy of REF_POLICIES) {
    it(`${policy}：両方の代理が勝つ（最低HPは記録する）`, { timeout: 7_200_000 }, () => {
      const arrivals = stripArrivals(policy);
      for (const scene of STRIP_SCENES) {
        const serialized = arrivals[scene];
        expect([policy, scene, serialized === undefined]).toEqual([policy, scene, false]);
        for (const hpPct of HP_PCTS) {
          const novice = stripBattle(serialized!, scene, policy, 'NOVICE', hpPct);
          const aware = stripBattle(serialized!, scene, policy, 'AWARE', hpPct);
          record(policy, scene, hpPct, novice, aware);
          // 4. 3方針とも勝利する。最低HPは記録にとどめる。HP を失って着いた 2-03 は、初見が供犠なしで敗れることを
          // 目標とするため（【目標勝率】「アクト2の目標」）、勝敗も記録にとどめる。
          if (scene === 'SCENE_2_03' && hpPct < 100) {
            continue;
          }
          expect([scene, hpPct, novice.result, aware.result]).toEqual([scene, hpPct, 'WIN', 'WIN']);
        }
      }
    });
  }
});

function record(policy: string, scene: string, hpPct: number, novice: StripBattle, aware: StripBattle): void {
  const out = process.env.STRIP_OUT;
  if (out !== undefined) {
    appendFileSync(out, JSON.stringify({ policy, scene, hpPct, novice, aware }) + '\n');
  }
}
