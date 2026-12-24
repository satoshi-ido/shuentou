// [V-TEST-REFAI]［再挑戦の測定］対策の選び方の検査と、2-04 の測定。
// 測定は1方針あたり十数分かかるため、RETRY_OUT（結果の書き出し先）を与えたときに限り行う。

import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRun, playIntermission, playScene, sacrificeTarget } from './runner.js';
import { IDLE_LIMIT, isBetter, nextPlan, nextUndo, playWithRetry, playWithUndo, type Attempt } from './retry-play.js';
import { REF_POLICIES } from './scene-trials.js';

const LOSS: Attempt = {
  result: 'LOSS',
  steps: 100,
  foeHp: 10,
  dealt: 20,
  points: [
    { step: 10, options: ['A', 'B'], chosen: 'A', wasted: false },
    { step: 50, options: ['A', 'B'], chosen: null, wasted: false },
  ],
  hits: [
    { step: 20, damage: 5, begin: 5 },
    { step: 60, damage: 9, begin: 45 },
  ],
};

describe('[V-TEST-REFAI]［再挑戦の測定］', () => {
  it('失ったHPの大きい被弾から、敵の発生後の決定点、最後の着手の順に別の手を試す', () => {
    // 決定点がすべて前半にあるときは、区間を移しても順番だけで決まる。
    const early: Attempt = { ...LOSS, steps: 1000 };
    const tried = new Set<string>();
    expect(nextPlan(early, [], tried)).toEqual([{ step: 50, kind: 'ACT', instanceId: 'A' }]);
    expect(nextPlan(early, [], tried)).toEqual([{ step: 10, kind: 'ACT', instanceId: 'B' }]);
    expect(nextPlan(early, [], tried)).toEqual([{ step: 50, kind: 'ACT', instanceId: 'B' }]);
    expect(nextPlan(early, [], tried)).toEqual([{ step: 10, kind: 'WAIT', until: 60 }]);
    expect(nextPlan(early, [], tried)).toBeNull();
  });

  it('手を替える決定点を前半・中盤・終盤から順に選び、残っていない区間は飛ばす', () => {
    const long: Attempt = {
      ...LOSS,
      points: [
        { step: 10, options: ['A', 'B'], chosen: 'A', wasted: false },
        { step: 50, options: ['A', 'B'], chosen: 'A', wasted: false },
        { step: 90, options: ['A', 'B', 'C'], chosen: 'A', wasted: false },
      ],
      hits: [
        { step: 20, damage: 5, begin: 15 },
        { step: 60, damage: 9, begin: 55 },
        { step: 100, damage: 30, begin: 95 },
      ],
    };
    const tried = new Set<string>();
    const steps = Array.from({ length: 8 }, () => nextPlan(long, [], tried)?.[0]?.step ?? null);
    // 決着の一打（100歩）まで待つ手は、負けが変わらないため選ばない。
    expect(steps).toEqual([10, 50, 90, 10, 50, 90, null, null]);
  });

  it('差し替えた決定点より後の対策は捨て、前の対策は残す', () => {
    const plan = [
      { step: 5, kind: 'WAIT', until: 9 },
      { step: 70, kind: 'ACT', instanceId: 'B' },
    ] as const;
    expect(nextPlan(LOSS, plan, new Set())).toEqual([plan[0], { step: 10, kind: 'ACT', instanceId: 'B' }]);
  });

  it('敵マスターに当たらなかった自分の武技も見直す。同じ区間では、手を替えた回数の少ない決定点から選ぶ', () => {
    const best: Attempt = {
      ...LOSS,
      steps: 1000,
      points: [
        { step: 10, options: ['A', 'B', 'C'], chosen: 'A', wasted: false },
        { step: 40, options: ['A', 'B'], chosen: 'A', wasted: true },
        { step: 70, options: ['A', 'B'], chosen: 'B', wasted: false },
      ],
      hits: [{ step: 20, damage: 5, begin: 5 }],
    };
    const tried = new Set<string>();
    expect(Array.from({ length: 6 }, () => nextPlan(best, [], tried)?.[0] ?? null)).toEqual([
      { step: 10, kind: 'ACT', instanceId: 'B' },
      { step: 40, kind: 'ACT', instanceId: 'B' },
      { step: 10, kind: 'ACT', instanceId: 'C' },
      { step: 40, kind: 'WAIT', until: 70 },
      { step: 10, kind: 'WAIT', until: 20 },
      null,
    ]);
  });

  it('着手できるのに待ち続けた区間の始まりを見直す。短い待ちは見直さない', () => {
    const waits = (from: number, count: number) =>
      Array.from({ length: count }, (_, at) => ({ step: from + at, options: ['A'], chosen: null, wasted: false }));
    const act = { step: 200, options: ['A'], chosen: 'A', wasted: false };
    const best: Attempt = { ...LOSS, steps: 3000, hits: [], points: [...waits(100, IDLE_LIMIT), act, ...waits(300, IDLE_LIMIT - 1)] };
    const tried = new Set<string>();
    expect(nextPlan(best, [], tried)).toEqual([{ step: 100, kind: 'ACT', instanceId: 'A' }]);
    expect(nextPlan(best, [], tried)).toBeNull();
  });

  it('勝ったとき、または敵マスターへ与えた傷が増えたときに限り、よくなったとする', () => {
    expect(isBetter({ ...LOSS, dealt: 21 }, LOSS)).toBe(true);
    expect(isBetter({ ...LOSS, steps: 500 }, LOSS)).toBe(false);
    expect(isBetter({ ...LOSS, foeHp: 1 }, LOSS)).toBe(false); // 敵が自ら払ったHPは数えない
    expect(isBetter({ ...LOSS, result: 'WIN', dealt: 0 }, LOSS)).toBe(true);
  });

  it('取消を使う打ち手は、遅い被弾から順に、その直前の決定点の別の手を試す', () => {
    const tried = new Set<string>();
    expect(Array.from({ length: 5 }, () => nextUndo(LOSS, [], tried)?.[0] ?? null)).toEqual([
      { step: 50, kind: 'ACT', instanceId: 'A' },
      { step: 50, kind: 'ACT', instanceId: 'B' },
      { step: 10, kind: 'ACT', instanceId: 'B' },
      { step: 10, kind: 'WAIT', until: 60 },
      { step: 10, kind: 'WAIT', until: 20 },
    ]);
  });

  for (const policy of REF_POLICIES) {
    it.runIf(process.env.RETRY_OUT !== undefined)(`${policy}：2-04 に勝つまでの挑戦の回数（供犠なし・供犠1回）と取消の回数`, { timeout: 7_200_000 }, () => {
      const { session, ctx } = createRun();
      let turn = 0;
      for (; session.data.run.current_scene_id !== 'SCENE_2_04'; turn += 1) {
        expect(playScene(session, ctx, policy).result).toBe('WIN');
        if (session.data.run.current_scene_id === 'SCENE_2_04') {
          break;
        }
        playIntermission(session, ctx, policy, turn, null);
      }
      expect(session.data.run.sacrificed).toEqual([]);
      const before = JSON.stringify(session.data);
      const write = (label: string, outcome: object) => appendFileSync(process.env.RETRY_OUT!, JSON.stringify({ policy, label, ...outcome }) + '\n');
      const victim = sacrificeTarget(session.data.run);
      expect(victim).not.toBeNull();
      write('供犠1回', playWithRetry(before, policy, turn, victim));
      playIntermission(session, ctx, policy, turn, victim);
      write('供犠1回・取消', playWithUndo(JSON.stringify(session.data), policy, 30));
      write('供犠なし', playWithRetry(before, policy, turn));
    });
  }
});
