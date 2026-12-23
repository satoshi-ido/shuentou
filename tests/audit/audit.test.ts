// [V-AUDIT-SCRIPT] [V-TEST-NONFUNC] 静的監査。テスト名は [I-PLAN-WORKFLOW]［テスト名］に従い
// 検証条件の連番をそのまま用いる。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { ATTENDANT_MASTERS } from '../../src/data/generated/attendant-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import {
  audit,
  buildAuditInput,
  maxEffectiveWall,
  poolOf,
  ROOT_THOUGHT,
} from '../../tools/audit/lib.js';
import { ROLE_HP_STALE_INTERMISSIONS } from '../../src/ai/refai.js';

const result = audit();
const rowOf = (sceneId: string) => {
  const row = result.rows.find((entry: { scene_id: string }) => entry.scene_id === sceneId);
  if (row === undefined) {
    throw new Error(`監査行が見つからない: ${sceneId}`);
  }
  return row;
};

describe('[V-AUDIT-SCRIPT] 走査範囲', () => {
  it('全30シーンを走査する（5-11 は [M-TMPL-VESSEL] により除外）', () => {
    expect(result.rows).toHaveLength(30);
    expect(result.rows.map((row: { scene_id: string }) => row.scene_id)).not.toContain('SCENE_5_11');
  });

  it('ROOT_THOUGHT は [M-BASE-AR-SYSTEM] の定義値 550 の転記である', () => {
    expect(ROOT_THOUGHT).toBe(550);
  });
});

describe('D-03 壁不変条件', () => {
  it('全シーンで wall(N) <= pool_max_atk(N) が成立する', () => {
    expect(result.fails.filter((entry: string) => entry.startsWith('D-03'))).toEqual([]);
  });

  it('[M-GUARD-BREAKER] の要求基礎攻撃力は各区間の最大壁である', () => {
    const maxWall = (sceneIds: readonly string[]) =>
      Math.max(...sceneIds.map((sceneId) => rowOf(sceneId).effective_wall));
    expect(
      maxWall(['SCENE_1_01', 'SCENE_1_02', 'SCENE_2_01', 'SCENE_2_02', 'SCENE_2_03', 'SCENE_2_04',
        'SCENE_3_01', 'SCENE_3_02', 'SCENE_3_03', 'SCENE_3_04', 'SCENE_3_05', 'SCENE_3_06']),
    ).toBe(36); // 主人公初期キット
    expect(maxWall(['SCENE_4_01', 'SCENE_4_02', 'SCENE_4_03', 'SCENE_4_04', 'SCENE_4_05', 'SCENE_4_06', 'SCENE_4_07', 'SCENE_4_08'])).toBe(97); // 3-06 ゼファル
    expect(
      maxWall(['SCENE_5_01', 'SCENE_5_02', 'SCENE_5_03', 'SCENE_5_04', 'SCENE_5_05', 'SCENE_5_06', 'SCENE_5_07', 'SCENE_5_08', 'SCENE_5_09', 'SCENE_5_10']),
    ).toBe(76); // 4-08 ゾル＝ヴォド
  });

  it('[M-DATA-HERO-INIT]［監査上の扱い］1-01 の pool_max_atk は ACT_HEAVY_AR7 の 37 である', () => {
    expect(rowOf('SCENE_1_01').pool_max_atk).toBe(ACTION_MASTERS.ACT_HEAVY_AR7.params.atk);
    expect(rowOf('SCENE_1_01').pool_max_atk).toBe(37);
  });
});

describe('D-04a 初弾到達速度', () => {
  it('全シーンで first_hit(プール, wall=0) < ROOT_THOUGHT が成立する', () => {
    expect(result.fails.filter((entry: string) => entry.startsWith('D-04a'))).toEqual([]);
    for (const row of result.rows) {
      expect(row.first_hit_open).toBeLessThan(ROOT_THOUGHT);
    }
  });
});

describe('D-04b 想定戦闘長内の壁貫通', () => {
  it('全シーンで first_hit(プール, wall) <= expected_length が成立する', () => {
    expect(result.warns.filter((entry: string) => entry.startsWith('D-04b'))).toEqual([]);
  });
});

describe('D-06 非対称窓における実効上限', () => {
  it('[M-GUARD-ASYM] の実効壁は 4-03 が 97、4-04 が 55 である', () => {
    expect(rowOf('SCENE_4_03').wall).toBe(49);
    expect(rowOf('SCENE_4_03').effective_wall).toBe(97);
    expect(rowOf('SCENE_4_04').wall).toBe(36);
    expect(rowOf('SCENE_4_04').effective_wall).toBe(55);
  });

  it('4-05 以降は主人公側の攻撃力バフが相殺するため基礎値監査と一致する', () => {
    for (const sceneId of ['SCENE_4_05', 'SCENE_4_06', 'SCENE_5_10']) {
      expect(rowOf(sceneId).effective_wall).toBe(rowOf(sceneId).wall);
    }
  });

  it('実効壁は全シーンで pool_max_atk を超えない', () => {
    expect(result.warns.filter((entry: string) => entry.startsWith('D-06'))).toEqual([]);
  });
});

describe('D-07 射程到達性不変条件', () => {
  it('全シーンで worst_distance(N) <= max_range(N) が成立する', () => {
    expect(result.fails.filter((entry: string) => entry.startsWith('D-07'))).toEqual([]);
  });

  it('[M-GUARD-REACH]【オーサリング制約】現行のデータでは全シーンで worst_distance(N) <= 2 である', () => {
    for (const row of result.rows as { worst_distance: number }[]) {
      expect(row.worst_distance).toBeLessThanOrEqual(2);
    }
    expect(rowOf('SCENE_3_02').max_range).toBe(2);
    expect(rowOf('SCENE_3_02').worst_distance).toBe(2);
  });
});

describe('[M-TMPL-ENEMY-FINAL] 5-10 武技（特殊）の基礎攻撃力', () => {
  it('プレイヤーが 5-10 で到達しうる実効防壁の上限以上である', () => {
    const scenes = buildAuditInput({ actions: ACTION_MASTERS, enemies: ENEMY_MASTERS, scenes: SCENE_MASTERS });
    const index = scenes.findIndex((scene: { scene_id: string }) => scene.scene_id === 'SCENE_5_10');
    const bound = maxEffectiveWall(poolOf(scenes, index), ATTENDANT_MASTERS);
    expect(bound).toBe(266);
    expect(ACTION_MASTERS.ACT_SPEC_TERMINUS_VEIN.params.atk).toBeGreaterThanOrEqual(bound);
  });
});

describe('[M-GUARD-BREAKER]［火力の要求］', () => {
  // 壁割り担当と要求基礎攻撃力は [M-GUARD-BREAKER] の表による。
  const BREAKERS: readonly (readonly [string, number])[] = [
    ['ACT_SPEC_BREAK_ZEFAL', 68],
    ['ACT_SPEC_BREAK_ZOL_VOD', 76],
  ];

  it('各担当が要求基礎攻撃力を満たす', () => {
    for (const [classId, required] of BREAKERS) {
      expect(ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS].params.atk).toBeGreaterThanOrEqual(required);
    }
  });

  it('HPダメージ係数が dmg_hp / atk = 0.38 / 3.46 を下回らない', () => {
    for (const [classId] of BREAKERS) {
      const params = ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS].params;
      // centi 同士で比較する。dmg_hp(centi) * 346 >= atk * 38 * 100
      expect(params.dmg_hp * 346).toBeGreaterThanOrEqual(params.atk * 38 * 100);
    }
  });

  // [M-GUARD-BREAKER]［到達の要求］壁を割れる手そのものが遮蔽越しに敵マスターへ届くこと。
  it('D-07 全シーンで worst_distance <= breaker_range が成立する', () => {
    for (const row of result.rows as { scene_id: string; worst_distance: number; breaker_range: number }[]) {
      expect(row.breaker_range).toBeGreaterThanOrEqual(row.worst_distance);
    }
  });

  it('D-07 担当の射程が worst_distance を下回るとき違反を検出する', () => {
    const record = ACTION_MASTERS.ACT_SPEC_BREAK_ZEFAL;
    const doctored = {
      ...ACTION_MASTERS,
      ACT_SPEC_BREAK_ZEFAL: { ...record, params: { ...record.params, range: 1 } },
    } as unknown as typeof ACTION_MASTERS;
    const doctoredResult = audit({
      actions: doctored,
      enemies: ENEMY_MASTERS,
      scenes: SCENE_MASTERS,
    }) as { fails: string[] };
    expect(doctoredResult.fails.some((fail) => fail.includes('breaker_range'))).toBe(true);
  });
});

// [M-GUARD-LETHAL] 主人公の想定最低最大HPを一撃で削り切る武技は防御可能でなければならない。
describe('[M-GUARD-LETHAL] D-14', () => {
  const rows = result.rows as { scene_id: string; min_hp: number; max_deploy: number }[];

  it('min_hp は 60 + floor( Σ hp_bonus_base × 1 / (ROLE_HP_STALE_INTERMISSIONS + 1) ) である', () => {
    const scenes = buildAuditInput() as { scene_id: string; hp_bonus_base: number | null }[];
    let sum = 0;
    for (const scene of scenes) {
      const row = rows.find((entry) => entry.scene_id === scene.scene_id);
      if (row !== undefined) {
        expect(row.min_hp).toBe(60 + Math.floor(sum / (ROLE_HP_STALE_INTERMISSIONS + 1)));
      }
      sum += scene.hp_bonus_base ?? 0;
    }
    // 実測（参照プレイヤーAI、4-08 開始時の最大HP 1015）とほぼ一致する。
    expect(rowOf('SCENE_4_08').min_hp).toBe(1026);
  });

  it('全シーンで違反がない', () => {
    expect(result.fails.filter((fail: string) => fail.startsWith('D-14'))).toEqual([]);
  });

  it('防げない一撃が min_hp に達すると違反を検出する', () => {
    const record = ACTION_MASTERS.ACT_SPEC_BREAK_ZOL_VOD;
    const doctored = {
      ...ACTION_MASTERS,
      ACT_SPEC_BREAK_ZOL_VOD: { ...record, params: { ...record.params, dmg_hp: record.params.dmg_hp * 2 } },
    } as unknown as typeof ACTION_MASTERS;
    const doctoredResult = audit({ actions: doctored, enemies: ENEMY_MASTERS, scenes: SCENE_MASTERS }) as { fails: string[] };
    expect(doctoredResult.fails.some((fail) => fail.startsWith('D-14 SCENE_4_08'))).toBe(true);
  });
});

describe('[M-GUARD-ROOTWAIT] D-15', () => {
  const failsWith = (classId: 'ACT_SPEC_CLEAVE_DORN' | 'ACT_HEAVY_AR4', recovery: number) => {
    const record = ACTION_MASTERS[classId];
    const doctored = { ...ACTION_MASTERS, [classId]: { ...record, params: { ...record.params, step_recovery: recovery } } };
    const doctoredResult = audit({ actions: doctored, enemies: ENEMY_MASTERS, scenes: SCENE_MASTERS }) as { fails: string[] };
    return doctoredResult.fails.filter((entry) => entry.startsWith('D-15 SCENE_1_02')).length;
  };

  it('「長い硬直の例外」は断ち割り・死骸の盾に限り、他の手の長い硬直は違反として検出する', () => {
    expect(failsWith('ACT_SPEC_CLEAVE_DORN', 120)).toBe(0);
    expect(failsWith('ACT_HEAVY_AR4', 120)).toBe(1);
  });
});

describe('[V-AUDIT-SCRIPT] 違反の有無', () => {
  it('全シーンで違反（fails）がない', () => {
    expect(result.fails).toEqual([]);
  });
});
