// [V-TEST-REFAI]［供犠数の測定］遅延供犠。インターミッションでは供犠せず、シーンに敗北したら同じアクト内の
// 直前のインターミッション（すでに供犠していればさらに前）へ戻って供犠し、そこから戦い直す。
// 継承は方針の規則どおりで乱数を用いないため、戻したインターミッションの継承は前回と同じになる。

import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import type { SaveData } from '../../src/engine/meta/types.js';
import { createRun, playIntermission, playScene, sacrificeTarget, type RefPolicy, type StepObserver } from './runner.js';

export interface LazySceneRecord {
  readonly scene: string;
  readonly result: string;
  readonly steps: number;
  readonly arriveHp: number;
  readonly maxHp: number;
  readonly minHp: number;
}

export interface LazyOutcome {
  readonly completed: boolean; // lastTurn までのシーンをすべて勝ち抜いたか
  readonly failedScene: string | null; // 抜けられなかったシーン
  readonly sacrifices: readonly { readonly act: number; readonly afterScene: string; readonly attendant: string }[];
  readonly scenes: readonly LazySceneRecord[]; // 採用された（最後に戦い直した）各シーンの記録
  readonly replays: number; // 戦い直しの回数
}

function actOf(sceneId: string): number {
  return SCENE_MASTERS[sceneId as keyof typeof SCENE_MASTERS].act;
}

// prepare はシーンを戦う直前に呼ぶ（代理の割り込みの設定など）。返す関数はシーンの後に呼ぶ後始末。
export function playLazySacrifice(
  policy: RefPolicy,
  lastTurn: number,
  prepare: (sceneId: string) => () => void = () => () => {},
): LazyOutcome {
  const plan = new Map<number, string>(); // インターミッション（直前のシーンの turn）→ 供犠した従者
  const snapshots: string[] = []; // turn のシーンをクリアした直後（インターミッション前）の周回データ
  const sceneOfTurn: string[] = [];
  const records: LazySceneRecord[] = [];
  let replays = 0;
  let { session, ctx } = createRun();
  let turn = 0;
  for (;;) {
    const run = session.data.run;
    const sceneId = run.current_scene_id;
    sceneOfTurn[turn] = sceneId;
    const arriveHp = run.hero_hp;
    let minHp = arriveHp;
    const observe: StepObserver = (state) => {
      const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
      if (hero !== undefined && hero !== null) {
        minHp = Math.min(minHp, hero.hp);
      }
    };
    const cleanup = prepare(sceneId);
    let outcome;
    try {
      outcome = playScene(session, ctx, policy, observe);
    } finally {
      cleanup();
    }
    records[turn] = { scene: sceneId, result: outcome.result, steps: outcome.steps, arriveHp, maxHp: run.hero_max_hp, minHp };
    if (outcome.result !== 'WIN' || !outcome.measured) {
      // 同じアクト内で、まだ供犠していない最も近いインターミッションへ戻る。
      const act = actOf(sceneId);
      let back = turn - 1;
      while (back >= 0 && actOf(sceneOfTurn[back]!) === act && plan.has(back)) {
        back -= 1;
      }
      if (back < 0 || actOf(sceneOfTurn[back]!) !== act) {
        return { completed: false, failedScene: sceneId, sacrifices: listOf(plan, sceneOfTurn), scenes: records.slice(0, turn + 1), replays };
      }
      const restored = createRun(JSON.parse(snapshots[back]!) as SaveData);
      const victim = sacrificeTarget(restored.session.data.run);
      if (victim === null) {
        return { completed: false, failedScene: sceneId, sacrifices: listOf(plan, sceneOfTurn), scenes: records.slice(0, turn + 1), replays };
      }
      // 戻した地点より後に置いた供犠は、戦い直しで改めて判断する。
      for (const key of [...plan.keys()]) {
        if (key > back) {
          plan.delete(key);
        }
      }
      plan.set(back, victim);
      replays += 1;
      ({ session, ctx } = restored);
      playIntermission(session, ctx, policy, back, victim);
      turn = back + 1;
      continue;
    }
    if (turn >= lastTurn) {
      return { completed: true, failedScene: null, sacrifices: listOf(plan, sceneOfTurn), scenes: records.slice(0, turn + 1), replays };
    }
    snapshots[turn] = JSON.stringify(session.data);
    playIntermission(session, ctx, policy, turn, null);
    turn += 1;
  }
}

function listOf(plan: ReadonlyMap<number, string>, sceneOfTurn: readonly string[]) {
  return [...plan.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([turn, attendant]) => ({ act: actOf(sceneOfTurn[turn]!), afterScene: sceneOfTurn[turn]!, attendant }));
}
