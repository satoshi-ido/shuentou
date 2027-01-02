// [V-TEST-REFAI]［役割充足による選択］役割の判定順と充足条件。

import { describe, expect, it } from 'vitest';
import type { InheritTarget } from '../../src/engine/progress/inherit.js';
import { BONUS_REFAI_STANCE } from '../../src/ai/constants.js';
import { referenceProfile } from '../../src/ai/profile.js';
import {
  battleProfileFor,
  beforeVesselScene,
  breakerForScene,
  chooseByRole,
  chooseMindRefill,
  KIT_BREAKER_USES,
  kitRequirement,
  missingBreaker,
  missingKitBreaker,
  mindShort,
  ROLE_HP_STALE_INTERMISSIONS,
} from './runner.js';

const action = (classId: string): InheritTarget => ({ kind: 'ACTION', class_id: classId });
const held = (masterRef: string, usesLeft: number, sysFlags: string[] = []) => ({
  master_ref: masterRef,
  uses_left: usesLeft,
  sys_flags: sysFlags,
});
const MIND_FULL = held('ACT_MIND_AR12', 10, ['FLAG_MIND']);

describe('[V-TEST-REFAI]［役割充足による選択］', () => {
  it('次に挑むシーンの担当を [M-GUARD-BREAKER] のカバー区間から引く', () => {
    expect(breakerForScene('SCENE_2_01')).toBeNull(); // 初期キットの区間（1-01〜3-06）
    expect(breakerForScene('SCENE_3_06')).toBeNull();
    expect(breakerForScene('SCENE_4_01')).toBe('ACT_SPEC_BREAK_ZEFAL');
  });

  it('体力が未充足なら最大HP加算を最優先で選ぶ', () => {
    const run = { current_scene_id: 'SCENE_4_02', hero_max_hp: 200, hero_acts: [MIND_FULL] };
    const pool: InheritTarget[] = [action('ACT_SPEC_BREAK_ZEFAL'), { kind: 'MAX_HP' }];
    expect(chooseByRole(run, pool, 212)).toEqual({ kind: 'MAX_HP' });
  });

  it('最大HPが hp_bonus_base 以上でも、最大HP加算の途絶が続くときは最大HP加算を選ぶ', () => {
    const run = { current_scene_id: 'SCENE_4_02', hero_max_hp: 284, hero_acts: [MIND_FULL] };
    const pool: InheritTarget[] = [action('ACT_SPEC_BREAK_ZEFAL'), { kind: 'MAX_HP' }];
    expect(chooseByRole(run, pool, 212, true)).toEqual({ kind: 'MAX_HP' });
    expect(chooseByRole(run, pool, 212, false)).toEqual(action('ACT_SPEC_BREAK_ZEFAL'));
  });

  it('途絶とみなすのは直近3回のインターミッションで最大HP加算がないとき', () => {
    expect(ROLE_HP_STALE_INTERMISSIONS).toBe(3);
  });

  it('担当の残り使用回数が2未満なら壁割りを選ぶ', () => {
    const run = {
      current_scene_id: 'SCENE_4_02',
      hero_max_hp: 284,
      hero_acts: [MIND_FULL, held('ACT_SPEC_BREAK_ZEFAL', 1), held('ACT_HEAVY_AR9', 10)],
    };
    const pool: InheritTarget[] = [action('ACT_HEAVY_AR9'), action('ACT_SPEC_BREAK_ZEFAL')];
    expect(chooseByRole(run, pool, 212)).toEqual(action('ACT_SPEC_BREAK_ZEFAL'));
  });

  it('反復射程は壁割り担当を数えず、壁割り以外の射程武技を選ぶ', () => {
    const run = {
      current_scene_id: 'SCENE_4_02',
      hero_max_hp: 284,
      hero_acts: [MIND_FULL, held('ACT_SPEC_BREAK_ZEFAL', 5)],
    };
    const pool: InheritTarget[] = [action('ACT_SPEC_BREAK_ZEFAL'), action('ACT_HEAVY_AR9')];
    expect(chooseByRole(run, pool, 212)).toEqual(action('ACT_HEAVY_AR9'));
  });

  it('すべての役割が充足していれば null を返し、循環選択に委ねる', () => {
    const run = {
      current_scene_id: 'SCENE_4_02',
      hero_max_hp: 284,
      hero_acts: [MIND_FULL, held('ACT_SPEC_BREAK_ZEFAL', 5), held('ACT_HEAVY_AR9', 10)],
    };
    const pool: InheritTarget[] = [action('ACT_SPEC_BREAK_ZEFAL'), action('ACT_HEAVY_AR9')];
    expect(chooseByRole(run, pool, 212)).toBeNull();
  });
});

describe('[V-TEST-REFAI]［壁割りの維持］初期キットの区間', () => {
  const run = (sceneId: string, heavy: string, heavyUses: number) => ({
    current_scene_id: sceneId,
    hero_max_hp: 284,
    // 拍止め（atk 999、HPダメージ0、使用回数無限）は常に保持するが、壁割りに数えない。
    hero_acts: [MIND_FULL, held('ACT_SLASH_AR6', 10), held(heavy, heavyUses), held('ACT_ROOT_COUNTER', -1)],
  });

  it('要求は次に挑むシーンの実効壁と worst_distance であり、判定の残り使用回数は3である', () => {
    expect(kitRequirement('SCENE_2_02')).toEqual({ wall: 16, reach: 1 });
    expect(kitRequirement('SCENE_3_06')).toEqual({ wall: 36, reach: 2 });
    expect(KIT_BREAKER_USES).toBe(3);
  });

  it('次のシーンの壁を割れる武技を残り使用回数3以上で保持していなければ未充足とする', () => {
    expect(missingKitBreaker(run('SCENE_2_04', 'ACT_HEAVY_AR7', 3))).toBe(false);
    expect(missingKitBreaker(run('SCENE_2_04', 'ACT_HEAVY_AR7', 2))).toBe(true);
    // ACT_HEAVY_AR4（基礎攻撃力28）は 2-02 の壁16を割るが、3-06 の壁36を割らない。
    expect(missingKitBreaker(run('SCENE_2_02', 'ACT_HEAVY_AR4', 3))).toBe(false);
    expect(missingKitBreaker(run('SCENE_3_06', 'ACT_HEAVY_AR4', 3))).toBe(true);
  });

  it('担当のある区間（4-01 以降）では働かない', () => {
    expect(missingKitBreaker(run('SCENE_4_02', 'ACT_HEAVY_AR7', 0))).toBe(false);
  });

  it('プールの次のシーンの壁を割れる武技のうち基礎攻撃力が最大のものを選ぶ', () => {
    const pool: InheritTarget[] = [action('ACT_SLASH_AR6'), action('ACT_HEAVY_AR4'), action('ACT_HEAVY_AR8'), { kind: 'MAX_HP' }];
    expect(chooseByRole(run('SCENE_2_04', 'ACT_HEAVY_AR7', 2), pool, 212)).toEqual(action('ACT_HEAVY_AR8'));
    // 残り5回なら壁割り・反復射程（残り3以上）・心気がいずれも充足する。
    expect(chooseByRole(run('SCENE_2_04', 'ACT_HEAVY_AR7', 5), pool, 212)).toBeNull();
  });
});

describe('[V-TEST-REFAI]［壁割りの維持］「5-10 の前の補充」', () => {
  const ZOL_VOD = 'ACT_SPEC_BREAK_ZOL_VOD';
  const member = (attendantId: string, inheritState = 'UNUSED') => ({ attendant_id: attendantId, inherit_state: inheritState });
  const run = (sceneId: string, usesLeft: number, party: ReturnType<typeof member>[]) => ({
    current_scene_id: sceneId,
    hero_max_hp: 1000,
    hero_acts: [MIND_FULL, held(ZOL_VOD, usesLeft)],
    party,
  });
  const pool: InheritTarget[] = [{ kind: 'MAX_HP' }, action(ZOL_VOD)];

  it('依代のシーンの直前のシーン（5-10）に挑む回に限る', () => {
    expect(beforeVesselScene({ current_scene_id: 'SCENE_5_10' })).toBe(true);
    expect(beforeVesselScene({ current_scene_id: 'SCENE_5_09' })).toBe(false);
    expect(beforeVesselScene({ current_scene_id: 'SCENE_4_08' })).toBe(false);
  });

  it('判定の残り使用回数は、未継承の同行従者が継承した場合の実効初期使用回数の最大とする', () => {
    // 従者01 の使用回数係数450 → 5回、従者11 の300 → 3回（基礎使用回数1回）。
    expect(missingBreaker(run('SCENE_5_10', 4, [member('ATTENDANT_01'), member('ATTENDANT_11')]))).toBe(ZOL_VOD);
    expect(missingBreaker(run('SCENE_5_10', 5, [member('ATTENDANT_01'), member('ATTENDANT_11')]))).toBeNull();
    expect(missingBreaker(run('SCENE_5_10', 2, [member('ATTENDANT_01', 'SPENT'), member('ATTENDANT_11')]))).toBe(ZOL_VOD);
    expect(missingBreaker(run('SCENE_5_10', 3, [member('ATTENDANT_01', 'SPENT'), member('ATTENDANT_11')]))).toBeNull();
    expect(missingBreaker(run('SCENE_5_09', 2, [member('ATTENDANT_01'), member('ATTENDANT_11')]))).toBeNull();
  });

  it('［役割充足による選択］では当該回に限り壁割りを体力に先立てる', () => {
    const party = [member('ATTENDANT_01'), member('ATTENDANT_11')];
    expect(chooseByRole(run('SCENE_5_10', 2, party), pool, 2000)).toEqual(action(ZOL_VOD));
    expect(chooseByRole(run('SCENE_5_09', 1, party), pool, 2000)).toEqual({ kind: 'MAX_HP' });
  });
});

describe('[V-TEST-REFAI]「体勢への減点」の方針別の適用', () => {
  it('防御型の戦闘では体勢の減点を外し、他の方針は与えた重みのまま用いる', () => {
    const base = referenceProfile();
    expect(base.actionBonus.STANCE).toBe(BONUS_REFAI_STANCE);
    expect(battleProfileFor('DEFENSE', base).actionBonus.STANCE).toBe(0);
    for (const policy of ['ATTACK', 'BALANCE'] as const) {
      expect(battleProfileFor(policy, base)).toBe(base);
    }
  });
});

describe('[V-TEST-REFAI]［心気の出力］', () => {
  // 4-01 の後（次に挑むシーンは 4-02。壁割り担当 ACT_SPEC_BREAK_ZEFAL の PP コスト13）。
  const runBefore402 = (heroActs: ReturnType<typeof held>[]) => ({ current_scene_id: 'SCENE_4_02', hero_acts: heroActs });
  const HELD_AR4 = held('ACT_MIND_AR4', 30, ['FLAG_MIND']); // 心気1回の PP 2.66

  it('保持する心気で壁割りを賄えず、2回で賄える高出力の心気がプールにあれば不足とする', () => {
    expect(mindShort(runBefore402([HELD_AR4]), [action('ACT_MIND_AR12')])).toBe(true); // 8.00 × 2 ≥ 13
  });

  it('プールの心気が2回でも賄えない小刻みな更新であれば不足としない', () => {
    expect(mindShort(runBefore402([HELD_AR4]), [action('ACT_MIND_AR6')])).toBe(false); // 3.99 × 2 < 13
  });

  it('2回後の PP は [M-RESOLVE-MIND] の目標PPと同じく四捨五入して壁割りの PP コストと比べる', () => {
    // 5-01 の後（次に挑むシーンは 5-02。壁割り担当 ACT_SPEC_BREAK_ZOL_VOD の PP コスト26）。
    const run = { current_scene_id: 'SCENE_5_02', hero_acts: [held('ACT_MIND_AR12', 45, ['FLAG_MIND'])] };
    expect(mindShort(run, [action('ACT_MIND_AR20')])).toBe(true); // round(13.35 × 2) = 27 ≥ 26
    expect(mindShort(run, [action('ACT_MIND_AR19')])).toBe(false); // round(12.65 × 2) = 25 < 26
  });

  it('保持する心気が1回で壁割りを賄えれば不足としない', () => {
    expect(mindShort(runBefore402([held('ACT_MIND_AR20', 30, ['FLAG_MIND'])]), [action('ACT_MIND_AR44')])).toBe(false); // round(13.35) = 13 ≥ 13
  });

  it('3-06 までは担当がなく不足としない（[M-GUARD-BREAKER]）', () => {
    expect(mindShort({ current_scene_id: 'SCENE_3_02', hero_acts: [HELD_AR4] }, [action('ACT_MIND_AR24')])).toBe(false);
  });

  it('プールの心気は心気1回の PP が最大のものを選ぶ', () => {
    expect(chooseMindRefill([action('ACT_MIND_AR9'), action('ACT_MIND_AR12'), action('ACT_MIND_AR8')])).toEqual(action('ACT_MIND_AR12'));
  });
});
