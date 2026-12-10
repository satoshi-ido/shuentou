// [V-TEST-REFAI]［削る打撃の検証］初見の代理と既知の代理で 2-02・2-03 を戦い、消耗と削られた量を数える。
// 到達局面は参照プレイヤーAIの各方針の無摂動の通しプレイで集める（2-03 の到達で止める）。

import type { DecisionProvider } from '../../src/engine/decision.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import type { BattleState } from '../../src/engine/types.js';
import { novicePlay, type NoviceCounts } from './novice-play.js';
import { collectArrivals, type TrialPolicy } from './scene-trials.js';
import { createRun, playerDecisionInterrupt, playScene, type RefPolicy, type StepObserver } from './runner.js';
import { holdingInterrupt, stripAwareInterrupt, type AwareCounts, type DecisionInterrupt } from './strip-aware.js';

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
  readonly novice: NoviceCounts;
}

export interface ProxyPlayers {
  readonly observe: StepObserver; // 'REWOUND' を返したときは、選び直しで局面を巻き戻した
  readonly counts: AwareCounts;
  readonly novice: NoviceCounts;
  readonly cleanup: () => void;
}

// [V-TEST-REFAI]［削る打撃の検証］の代理を主人公の打ち手に据える。初見・既知とも［初見と既知の軸］の「読まない」の
// 1.・2. を加え、既知はさらに 2-02・2-03 の割り込みを加える。2-03 では両方に攻撃の留保を加える。
// strip が偽のシーン（2-02・2-03 以外）では、割り込みを加えず「読まない」の 1.・2. のみとする。
export function installProxy(
  session: GameSession,
  ctx: GameContext,
  sceneId: string,
  proxy: StripProxy,
): ProxyPlayers {
  const counts: AwareCounts = { guard: 0, spend: 0, reserve: 0, hold: 0, cut: 0, keep: 0 };
  const strip = (STRIP_SCENES as readonly string[]).includes(sceneId);
  const hold = sceneId === 'SCENE_2_03';
  const base: DecisionInterrupt | null = !strip
    ? null
    : proxy === 'AWARE'
      ? stripAwareInterrupt(counts, hold)
      : hold
        ? holdingInterrupt(counts)
        : null;
  let reference: DecisionProvider | null = null;
  const standIn: DecisionProvider = (state, unit) => (base === null ? reference!(state, unit) : base(state, unit, reference!));
  const play = novicePlay(standIn, session, ctx);
  playerDecisionInterrupt.rule = (state, unit, ref) => {
    reference = ref;
    return play.provider(state, unit);
  };
  return {
    observe: play.observe,
    counts,
    novice: play.counts,
    cleanup: () => {
      playerDecisionInterrupt.rule = null;
    },
  };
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

// 到達時HP（最大HPに対する百分率）を与えて1回戦う。代理は installProxy による。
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
  const players = installProxy(session, ctx, scene, proxy);
  let minHp = run.hero_hp;
  let lostVp = 0;
  let lostPp = 0;
  type Prev = { state: string; vp: number; pp: number } | null;
  let prev: Prev = null;
  // 選び直しで巻き戻したときに戻すため、ステップごとの集計を残す。
  const history = new Map<number, { minHp: number; lostVp: number; lostPp: number; prev: Prev }>();
  const observe: StepObserver = (state: BattleState) => {
    if (players.observe(state) === 'REWOUND') {
      const step = session.data.run.battle_state?.step ?? 0;
      const kept = [...history.keys()].filter((key) => key <= step);
      const at = kept.length === 0 ? undefined : history.get(Math.max(...kept));
      minHp = at?.minHp ?? run.hero_hp;
      lostVp = at?.lostVp ?? 0;
      lostPp = at?.lostPp ?? 0;
      prev = at?.prev ?? null;
      for (const key of [...history.keys()]) {
        if (key > step) {
          history.delete(key);
        }
      }
      return 'REWOUND';
    }
    const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
    if (hero === undefined || hero === null) {
      return undefined;
    }
    minHp = Math.min(minHp, hero.hp);
    // 思考中から行動を始めたときに払ったコストは数えない。それ以外の減少を、相手に削られた量とみなす。
    const paying = prev !== null && prev.state === 'THOUGHT' && hero.state !== 'THOUGHT';
    if (prev !== null && !paying) {
      lostVp += Math.max(0, prev.vp - hero.vp);
      lostPp += Math.max(0, prev.pp - hero.pp);
    }
    prev = { state: hero.state, vp: hero.vp, pp: hero.pp };
    history.set(state.step, { minHp, lostVp, lostPp, prev });
    return undefined;
  };
  try {
    const outcome = playScene(session, ctx, policy, observe);
    return {
      result: outcome.result,
      steps: outcome.steps,
      minHp: outcome.result === 'WIN' ? minHp : 0,
      lostVp,
      lostPp,
      counts: players.counts,
      novice: players.novice,
    };
  } finally {
    players.cleanup();
  }
}
