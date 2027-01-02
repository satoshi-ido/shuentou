// [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］「働かない手を置かない」
// アクト1・2の敵マスターとクリーチャーの所持アクションが、少なくとも1回は撃たれることを確かめる。
// 打ち手は、参照プレイヤーAIの3方針の通しプレイ（敗れたら供犠して戦い直す）、初見の代理の3方針の「アクト2の目標」の手順、
// ［供犠の誘いの検証］の代理2（応手型）と代理4（断たれた手を学ぶ初見）。
// 巻き戻した流れで撃たれた回も数える。FIRE_COUNTS_OUT（書き出すJSONのパス）を与えると、シーン|持ち主|アクションごとに、
// 撃たれた回数（fired）と、PPコストを払えた歩数（payable）を書き出す。
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import { effectiveCostPp } from '../../src/engine/effective.js';
import type { BattleState } from '../../src/engine/types.js';
import { arriveAtAct2, noviceTargets } from './act2-targets.js';
import { playLazySacrifice } from './lazy-sacrifice.js';
import { stepWatcher } from './runner.js';
import { lureTrial } from './sacrifice-lure.js';
import { REF_POLICIES } from './scene-trials.js';
import { impulsiveStandIn, responsiveStandIn } from './stand-ins.js';

const LAST_TURN = 5; // 2-04

// 例外の理由（2027-01-01 の実測）。どちらも「働かない手」であり、直し方は別のマイルストーンで検討する（同「扱い」）。
const NO_PP = 'PPコスト分の PP が一度もたまらない';
const NOT_CHOSEN = 'PPコストを払える歩はあるが、撃たれない';

// 撃たれなくてもよいアクション。持ち主|アクション → 理由。撃たれるようになったら除く。
const UNFIRED: Readonly<Record<string, string>> = {
  'ENEMY_LEF|ACT_SLASH_AR3': NOT_CHOSEN,
  'ENEMY_LEF|ACT_GUARD_AR6': NOT_CHOSEN,
  'ENEMY_VOLG|ACT_MUSOU_AR4': NOT_CHOSEN,
  'ENEMY_VOLG|ACT_SLASH_AR8': NOT_CHOSEN,
  'ENEMY_VOLG|ACT_GUARD_AR16': NO_PP,
  'CREATURE_STITCHED|ACT_SLASH_AR8': NOT_CHOSEN,
  'CREATURE_STITCHED|ACT_GUARD_AR4': NOT_CHOSEN,
  'CREATURE_STITCHED|ACT_GUARD_AR8': NOT_CHOSEN,
  'ENEMY_ISH|ACT_MUSOU_AR6': NOT_CHOSEN,
  'ENEMY_ISH|ACT_SLASH_AR6': NOT_CHOSEN,
  'ENEMY_ISH|ACT_SLASH_AR24': NO_PP,
  'ENEMY_ISH|ACT_RUSH_AR6': NOT_CHOSEN,
  'ENEMY_ISH|ACT_GUARD_AR12': NOT_CHOSEN,
  'ENEMY_CALVA|ACT_SLASH_AR8': NOT_CHOSEN,
  'ENEMY_CALVA|ACT_SLASH_AR32': NO_PP,
  'CREATURE_ROTTED_FAMILIAR|ACT_SLASH_AR6': NOT_CHOSEN,
  'CREATURE_ROTTED_FAMILIAR|ACT_RUSH_AR6': NOT_CHOSEN,
  'CREATURE_ROTTED_FAMILIAR|ACT_VARIANT_STRIP_VP_ROTTED_FAMILIAR': NOT_CHOSEN,
  'ENEMY_ASHAL|ACT_SLASH_AR27': NOT_CHOSEN,
  'ENEMY_ASHAL|ACT_SLASH_AR36': NOT_CHOSEN,
  'ENEMY_ASHAL|ACT_GUARD_AR27': NOT_CHOSEN,
  'CREATURE_SHARD_ARM_2|ACT_SLASH_AR18': NOT_CHOSEN,
  'CREATURE_SHARD_ARM_2|ACT_SLASH_AR36': NOT_CHOSEN,
  'CREATURE_SHARD_ARM_2|ACT_GUARD_AR36': NOT_CHOSEN,
  'CREATURE_SHARD_ARM_1|ACT_MIND_AR9': NOT_CHOSEN,
  'CREATURE_SHARD_ARM_1|ACT_MUSOU_AR9': NOT_CHOSEN,
};

function enemyOf(sceneId: string): string {
  return SCENE_MASTERS[sceneId as keyof typeof SCENE_MASTERS].enemy_id;
}

// シーン|持ち主|アクション。使用回数が無限のアクションは対象としない。
function ownedActions(): string[] {
  const actions = ACTION_MASTERS as Readonly<Record<string, { base_uses: number; params: { summon_id: string | null } }>>;
  const creatures = CREATURE_MASTERS as Readonly<Record<string, { acts: readonly string[] }>>;
  const enemies = ENEMY_MASTERS as Readonly<Record<string, { acts: readonly string[] }>>;
  return Object.values(SCENE_MASTERS)
    .filter((scene) => scene.act <= 2)
    .flatMap((scene) => {
      const acts = enemies[scene.enemy_id]!.acts;
      const summoned = acts.flatMap((id) => actions[id]!.params.summon_id ?? []);
      return [[scene.enemy_id, acts] as const, ...summoned.map((id) => [id, creatures[id]!.acts] as const)].flatMap(([owner, ids]) =>
        ids.filter((id) => actions[id]!.base_uses !== -1).map((id) => `${scene.scene_id}|${owner}|${id}`),
      );
    });
}

describe('[M-TMPL-ENEMY-SPECIAL]「働かない手を置かない」アクト1・2', () => {
  const fires: Record<string, number> = {};
  const payable: Record<string, number> = {}; // PPコストを払えた歩数（例外の理由を分けるための記録）
  const counting = (play: () => void): void => {
    const seen = new Map<string, unknown>();
    stepWatcher.see = (state: BattleState, sceneId) => {
      for (const unit of state.units) {
        if (unit === null || unit.side !== 'FOE') {
          continue;
        }
        const owner = `${sceneId}|${unit.creature_id ?? enemyOf(sceneId)}`;
        for (const act of unit.acts) {
          if (unit.pp >= effectiveCostPp(unit, act)) {
            payable[`${owner}|${act.master_ref}`] = (payable[`${owner}|${act.master_ref}`] ?? 0) + 1;
          }
        }
        if (unit.last_act === null || seen.get(unit.unit_id) === unit.last_act) {
          continue;
        }
        seen.set(unit.unit_id, unit.last_act);
        const key = `${owner}|${unit.last_act.class_id}`;
        fires[key] = (fires[key] ?? 0) + 1;
      }
    };
    try {
      play();
    } finally {
      stepWatcher.see = null;
    }
  };

  let plays = 0;
  it('［供犠の誘いの検証］の代理で発動を数える', { timeout: 7_200_000 }, () => {
    counting(() => {
      lureTrial(impulsiveStandIn, true, 'LEARN');
      lureTrial(responsiveStandIn, false);
    });
    plays += 1;
  });
  for (const policy of REF_POLICIES) {
    it(`${policy}：参照プレイヤーAIと初見の代理で発動を数える`, { timeout: 7_200_000 }, () => {
      counting(() => {
        playLazySacrifice(policy, LAST_TURN, undefined, 'KNOW', undefined, true);
        noviceTargets(arriveAtAct2(policy), policy);
      });
      plays += 1;
    });
  }

  // 全方針の記録を要するため、-t で方針を絞った実行では失敗する。
  it('所持アクションは、理由を付けた例外を除いて、少なくとも1回は撃たれる', () => {
    expect(plays).toBe(REF_POLICIES.length + 1);
    const owned = ownedActions();
    if (process.env.FIRE_COUNTS_OUT !== undefined) {
      writeFileSync(process.env.FIRE_COUNTS_OUT, JSON.stringify(Object.fromEntries(owned.map((key) => [key, { fired: fires[key] ?? 0, payable: payable[key] ?? 0 }])), null, 1));
    }
    const unfired = owned.filter((key) => fires[key] === undefined).map((key) => key.slice(key.indexOf('|') + 1));
    expect(unfired.filter((key) => !(key in UNFIRED))).toEqual([]);
    expect(Object.keys(UNFIRED).filter((key) => !unfired.includes(key)), '撃たれるようになった例外').toEqual([]);
  });
});
