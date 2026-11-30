// [V-TEST-REFAI]［供犠の実行］対象の選択と判定。
import { describe, expect, it } from 'vitest';
import { BONUS_REFAI_PASS, BONUS_REFAI_PASS_IDLE, BONUS_REFAI_STANCE, REFAI_IDLE_LIMIT } from '../../src/ai/constants.js';
import { referenceProfile } from '../../src/ai/profile.js';
import { createRun, idleProfileFor, needsBossSacrifice, needsSacrifice, playScene, sacrificeTarget } from './runner.js';

const party = (...ids: readonly string[]) => ({ party: ids.map((attendant_id) => ({ attendant_id })) });

describe('[V-TEST-REFAI]［供犠の実行］対象の選択', () => {
  it('従者01（リナ）以外を従者ID降順に並べた先頭を選ぶ', () => {
    expect(sacrificeTarget(party('ATTENDANT_01', 'ATTENDANT_02', 'ATTENDANT_04'))).toBe('ATTENDANT_04');
    expect(sacrificeTarget(party('ATTENDANT_04', 'ATTENDANT_02'))).toBe('ATTENDANT_04');
  });

  it('従者01のみのときは供犠しない', () => {
    expect(sacrificeTarget(party('ATTENDANT_01'))).toBeNull();
    expect(sacrificeTarget(party())).toBeNull();
  });
});

describe('[V-TEST-REFAI]［供犠の実行］判定', () => {
  it('現在HP × 3 < 最大HP のとき供犠する', () => {
    expect(needsSacrifice({ hero_hp: 79, hero_max_hp: 284 })).toBe(true); // 4-01 クリア後の実測値
    expect(needsSacrifice({ hero_hp: 94, hero_max_hp: 284 })).toBe(true); // 境界の直下（94 × 3 = 282）
  });

  it('閾値以上のときは供犠しない', () => {
    expect(needsSacrifice({ hero_hp: 95, hero_max_hp: 284 })).toBe(false); // 95 × 3 = 285
    expect(needsSacrifice({ hero_hp: 284, hero_max_hp: 284 })).toBe(false);
  });
});

describe('[V-TEST-REFAI]［供犠の実行］「ボス前の供犠」', () => {
  it('次に挑むシーンがアクトの最終シーンであり、満タンでないとき供犠する', () => {
    // 2-04・3-06 はそれぞれアクト2・3の最終シーンである（[A-DIFF-CONFIG]）。
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_2_04', hero_hp: 92, hero_max_hp: 284 })).toBe(true);
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_3_06', hero_hp: 163, hero_max_hp: 284 })).toBe(true);
  });

  it('満タンのとき、およびアクト最終シーン以外のときは供犠しない', () => {
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_3_06', hero_hp: 284, hero_max_hp: 284 })).toBe(false);
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_3_05', hero_hp: 163, hero_max_hp: 284 })).toBe(false);
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_2_03', hero_hp: 92, hero_max_hp: 284 })).toBe(false);
  });

  it('依代のシーン（5-11）の直前の 5-10 もボスとして扱う', () => {
    // 5-11 は依代との結末のシーン（[M-END-SCENE511]）であり、実質の最終ボスは 5-10 である。
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_5_10', hero_hp: 908, hero_max_hp: 1688 })).toBe(true);
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_5_10', hero_hp: 1688, hero_max_hp: 1688 })).toBe(false);
    expect(needsBossSacrifice({ current_scene_id: 'SCENE_5_09', hero_hp: 908, hero_max_hp: 1688 })).toBe(false);
  });
});

describe('[V-TEST-REFAI]「体勢への減点」', () => {
  it('参照プレイヤーAIのアクション種別ボーナスに STANCE = −1000 を与える', () => {
    expect(BONUS_REFAI_STANCE).toBe(-1000);
    expect(referenceProfile().actionBonus.STANCE).toBe(BONUS_REFAI_STANCE);
  });
});

describe('[V-TEST-REFAI]「パスへの減点」', () => {
  it('参照プレイヤーAIのアクション種別ボーナスで PASS を −1200 へ、WAIT を 0 へ上書きする', () => {
    expect(BONUS_REFAI_PASS).toBe(-1200);
    expect(referenceProfile().actionBonus).toEqual({ STANCE: BONUS_REFAI_STANCE, PASS: BONUS_REFAI_PASS, WAIT: 0 });
  });

  it('「着手の無い区間の減点」着手しない決定点が300回続くと PASS のみを −3000 とする', () => {
    expect(REFAI_IDLE_LIMIT).toBe(300);
    expect(BONUS_REFAI_PASS_IDLE).toBe(-3000);
    const base = referenceProfile();
    expect(idleProfileFor({ run: 299 }, base)).toBe(base);
    expect(idleProfileFor({ run: 300 }, base).actionBonus).toEqual({ ...base.actionBonus, PASS: -3000 });
    expect(base.actionBonus.PASS).toBe(BONUS_REFAI_PASS);
  });

  it('「着手の無い区間の減点」1-01 で膠着せずに勝利する', { timeout: 600_000 }, () => {
    const { session, ctx } = createRun();
    const outcome = playScene(session, ctx, 'BALANCE');
    expect(outcome).toMatchObject({ scene_id: 'SCENE_1_01', result: 'WIN', steps: 1308, within: true });
  });
});
