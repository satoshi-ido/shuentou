// [M-TMPL-ENEMY-SPECIAL]［アクト2の特殊アクションのコストと欠点］の「撃たれた回数」の測定。
// 参照プレイヤーAIでアクト1・2を供犠をせずに通し、負けたシーンは決着上限まで挑み直して、
// 挑んだ回の合計として敵側のユニットが発動したアクションを数える。
// 数時間かかるため、FIRE_COUNTS_OUT（書き出すJSONのパス）を与えたときだけ走る。方針は FIRE_COUNTS_POLICY（既定は BALANCE）。
//
//   FIRE_COUNTS_OUT=<path>.json FIRE_COUNTS_POLICY=DEFENSE npx vitest run tests/harness/fire-counts.test.ts
//
// 書き出す内容：results（シーン・結果・ステップ数・挑んだ回数）、fires（アクションの class_id ごとの敵側の発動回数）、
// byScene（シーン|撃ち手|class_id ごとの発動回数）。生成物はリポジトリに置かない。
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { BattleState } from '../../src/engine/types.js';
import { sceneOf } from '../../src/engine/run/masters.js';
import { playSceneWithRetry } from './perturb.js';
import { createRun, MASTERS, playIntermission, type RefPolicy } from './runner.js';

const OUT = process.env.FIRE_COUNTS_OUT;
const POLICY = (process.env.FIRE_COUNTS_POLICY ?? 'BALANCE') as RefPolicy;

it.runIf(OUT !== undefined)(`アクト1・2の敵側の発動回数を数える（${POLICY}）`, () => {
  const { session, ctx } = createRun();
  let scene = '';
  const fires: Record<string, number> = {};
  const byScene: Record<string, number> = {};
  const seen = new Map<string, unknown>();
  const observe = (st: BattleState): void => {
    for (const u of st.units) {
      if (u === null || u.last_act === null) continue;
      if (seen.get(u.unit_id) === u.last_act) continue;
      seen.set(u.unit_id, u.last_act);
      if (u.side !== 'FOE') continue;
      const who = u.unit_kind === 'MASTER' ? 'FOE' : `FOE:${u.unit_id}`;
      const cid = u.last_act.class_id;
      fires[cid] = (fires[cid] ?? 0) + 1;
      const k = `${scene}|${who}|${cid}`;
      byScene[k] = (byScene[k] ?? 0) + 1;
    }
  };
  const results: unknown[] = [];
  for (let turn = 0; turn < 40; turn += 1) {
    scene = session.data.run.current_scene_id;
    if (sceneOf(MASTERS, scene).act > 2) break;
    seen.clear();
    const attempt = playSceneWithRetry(session, ctx, POLICY, observe);
    results.push([scene, attempt.outcome.result, attempt.outcome.steps, attempt.attempts]);
    if (attempt.outcome.result !== 'WIN') break;
    playIntermission(session, ctx, POLICY, turn);
  }
  writeFileSync(OUT!, JSON.stringify({ policy: POLICY, results, fires, byScene }, null, 1));
}, 14_400_000);
