// [V-TEST-REFAI]［供犠数の測定］見通しの軸ごとの供犠の数え方。
// 知る（遅延供犠）：インターミッションでは供犠せず、シーンに敗北したら同じアクト内の直前のインターミッション
// （すでに供犠していればさらに前）へ戻って供犠し、そこから戦い直す。
// 知らない：インターミッションでは［供犠の実行］の判定で供犠し、敗北したときは「知る」と同じく戻って供犠する。
// 継承は方針の規則どおりで乱数を用いないため、戻したインターミッションの継承は前回と同じになる。

import type { EffectiveProfile } from '../../src/ai/profile.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import type { SaveData } from '../../src/engine/meta/types.js';
import { createRun, playIntermission, playScene, sacrificeTarget, type RefPolicy, type StepObserver } from './runner.js';

export type Foresight = 'KNOW' | 'UNKNOWN';

// シーンを戦う直前に呼び、主人公の打ち手を据える。observe が 'REWOUND' を返したときは、選び直しで局面を巻き戻した。
export type ScenePrepare = (
  sceneId: string,
  session: GameSession,
  ctx: GameContext,
) => { readonly observe?: StepObserver; readonly cleanup: () => void };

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

// 固定編成の従者01（リナ）。［削る打撃の検証］「アクト1の供犠」でのみ供犠の対象とする。
const FIXED_VICTIM = 'ATTENDANT_01';

// 挑み直しで判断するシーン（［供犠数の測定］4.）。
const RETRY_SCENE = 'SCENE_2_04';

function actOf(sceneId: string): number {
  return SCENE_MASTERS[sceneId as keyof typeof SCENE_MASTERS].act;
}

export function playLazySacrifice(
  policy: RefPolicy,
  lastTurn: number,
  prepare: ScenePrepare = () => ({ cleanup: () => {} }),
  foresight: Foresight = 'KNOW',
  // [V-TEST-REFAI]［重み摂動プロファイル群］摂動した重みで通す場合に与える。省略時は無摂動。
  playerProfile?: EffectiveProfile,
  // [V-TEST-REFAI]［削る打撃の検証］「アクト1の供犠」：アクト1で戦い直すとき、［供犠の実行］の対象がなければ
  // 従者01（リナ）を供犠する。省略時は［供犠の実行］のとおりリナを供犠しない。
  fixedVictimInAct1 = false,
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
    const players = prepare(sceneId, session, ctx);
    const history = new Map<number, number>();
    const observe: StepObserver = (state) => {
      if (players.observe?.(state) === 'REWOUND') {
        const step = session.data.run.battle_state?.step ?? 0;
        const kept = [...history.keys()].filter((key) => key <= step);
        minHp = kept.length === 0 ? arriveHp : history.get(Math.max(...kept))!;
        for (const key of [...history.keys()]) {
          if (key > step) {
            history.delete(key);
          }
        }
        return 'REWOUND';
      }
      const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
      if (hero !== undefined && hero !== null) {
        minHp = Math.min(minHp, hero.hp);
      }
      history.set(state.step, minHp);
      return undefined;
    };
    let outcome;
    try {
      outcome = playScene(session, ctx, policy, observe, playerProfile);
    } finally {
      players.cleanup();
    }
    records[turn] = { scene: sceneId, result: outcome.result, steps: outcome.steps, arriveHp, maxHp: run.hero_max_hp, minHp };
    if (outcome.result !== 'WIN' || !outcome.measured) {
      const act = actOf(sceneId);
      // ［供犠数の測定］4.：1回供犠して臨んだ 2-04 の敗北は、供犠を増やさず挑み直しで判断する（【目標勝率】「2-04 の目標」）。
      if (sceneId === RETRY_SCENE && [...plan.keys()].filter((key) => actOf(sceneOfTurn[key]!) === act).length === 1) {
        return { completed: false, failedScene: sceneId, sacrifices: listOf(plan, sceneOfTurn), scenes: records.slice(0, turn + 1), replays };
      }
      // 同じアクト内で、まだ供犠していない最も近いインターミッションへ戻る。
      let back = turn - 1;
      while (back >= 0 && actOf(sceneOfTurn[back]!) === act && plan.has(back)) {
        back -= 1;
      }
      if (back < 0 || actOf(sceneOfTurn[back]!) !== act) {
        return { completed: false, failedScene: sceneId, sacrifices: listOf(plan, sceneOfTurn), scenes: records.slice(0, turn + 1), replays };
      }
      const restored = createRun(JSON.parse(snapshots[back]!) as SaveData);
      const victim =
        sacrificeTarget(restored.session.data.run) ??
        (fixedVictimInAct1 && act === 1 && restored.session.data.run.party.some((member) => member.attendant_id === FIXED_VICTIM)
          ? FIXED_VICTIM
          : null);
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
    if (foresight === 'KNOW') {
      playIntermission(session, ctx, policy, turn, null);
    } else {
      // 知らない：［供犠の実行］の判定に従う。行った供犠は戻る先の判断に含める。
      const victim = sacrificeTarget(session.data.run);
      const before = session.data.run.sacrificed.length;
      playIntermission(session, ctx, policy, turn);
      if (session.data.run.sacrificed.length > before && victim !== null) {
        plan.set(turn, victim);
      }
    }
    turn += 1;
  }
}

function listOf(plan: ReadonlyMap<number, string>, sceneOfTurn: readonly string[]) {
  return [...plan.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([turn, attendant]) => ({ act: actOf(sceneOfTurn[turn]!), afterScene: sceneOfTurn[turn]!, attendant }));
}
