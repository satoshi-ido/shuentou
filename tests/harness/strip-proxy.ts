// [V-TEST-REFAI]［削る打撃の検証］初見の代理と既知の代理で 2-02・2-03 を戦い、消耗と削られた量を数える。
// 到達局面は参照プレイヤーAIの各方針の無摂動の通しプレイで集める（2-03 の到達で止める）。

import type { BattleState } from '../../src/engine/types.js';
import { collectArrivals, type TrialPolicy } from './scene-trials.js';
import { createRun, playerDecisionInterrupt, playScene, type RefPolicy } from './runner.js';
import { holdingInterrupt, stripAwareInterrupt, type AwareCounts } from './strip-aware.js';

export const STRIP_SCENES = ['SCENE_2_02', 'SCENE_2_03'] as const;
export type StripScene = (typeof STRIP_SCENES)[number];
export type StripProxy = 'NOVICE' | 'AWARE';

export interface StripBattle {
  readonly result: string;
  readonly steps: number;
  readonly minHp: number; // 主人公マスターの最低HP（敗北は0）
  readonly lostVp: number; // 自分の行動のコストを除いて減った VP
  readonly lostPp: number; // 同 PP
  readonly counts: AwareCounts;
}

class Stop extends Error {}

// 2-02・2-03 の到達局面（セーブデータの直列化）。到達しなかったシーンは含まない。
export function stripArrivals(policy: TrialPolicy): Partial<Record<StripScene, string>> {
  const arrivals: Partial<Record<StripScene, string>> = {};
  try {
    collectArrivals({ kind: 'ref', policy, pid: 'BASE' }, (sceneId, serialized) => {
      if ((STRIP_SCENES as readonly string[]).includes(sceneId)) {
        arrivals[sceneId as StripScene] = serialized;
      }
      if (sceneId === 'SCENE_2_03') {
        throw new Stop();
      }
    });
  } catch (error) {
    if (!(error instanceof Stop)) {
      throw error;
    }
  }
  return arrivals;
}

// 到達時HP（最大HPに対する百分率）を与えて1回戦う。2-03 では両方の代理に攻撃の留保を加える。
export function stripBattle(
  serialized: string,
  scene: StripScene,
  policy: RefPolicy,
  proxy: StripProxy,
  hpPct: number,
): StripBattle {
  const { session, ctx } = createRun(JSON.parse(serialized));
  const run = session.data.run;
  run.hero_hp = Math.max(1, Math.floor((run.hero_max_hp * hpPct) / 100));
  const counts: AwareCounts = { guard: 0, spend: 0, reserve: 0, hold: 0, cut: 0, keep: 0 };
  const hold = scene === 'SCENE_2_03';
  playerDecisionInterrupt.rule =
    proxy === 'AWARE' ? stripAwareInterrupt(counts, hold) : hold ? holdingInterrupt(counts) : null;
  let minHp = run.hero_hp;
  let lostVp = 0;
  let lostPp = 0;
  let prev: { state: string; vp: number; pp: number } | null = null;
  const observe = (state: BattleState) => {
    const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
    if (hero === undefined || hero === null) {
      return;
    }
    minHp = Math.min(minHp, hero.hp);
    // 思考中から行動を始めたときに払ったコストは数えない。それ以外の減少を、相手に削られた量とみなす。
    const paying = prev !== null && prev.state === 'THOUGHT' && hero.state !== 'THOUGHT';
    if (prev !== null && !paying) {
      lostVp += Math.max(0, prev.vp - hero.vp);
      lostPp += Math.max(0, prev.pp - hero.pp);
    }
    prev = { state: hero.state, vp: hero.vp, pp: hero.pp };
  };
  try {
    const outcome = playScene(session, ctx, policy, observe);
    return { result: outcome.result, steps: outcome.steps, minHp: outcome.result === 'WIN' ? minHp : 0, lostVp, lostPp, counts };
  } finally {
    playerDecisionInterrupt.rule = null;
  }
}
