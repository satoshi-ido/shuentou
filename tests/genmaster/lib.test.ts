// [I-PLAN-MASTERGEN] 生成結果から [V-NUM-PARAMS] の掲載値が導出できることを検証する。
import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { generateHeroInitActions } from '../../tools/genmaster/lib.js';
import { expandEnemyTemplate } from '../../tools/genmaster/templates.js';
import { ENEMIES } from '../../tools/genmaster/authoring/enemies.js';

function expandEnemy(enemyId: string, level: number) {
  const entry = ENEMIES.find((record: { enemy_id: string }) => record.enemy_id === enemyId);
  if (entry === undefined) {
    throw new Error(`敵マスターIDが見つからない: ${enemyId}`);
  }
  return expandEnemyTemplate(entry, level, () => null);
}

function findAction(records: ReadonlyArray<{ class_id: string }>, classId: string) {
  const found = records.find((record) => record.class_id === classId);
  if (found === undefined) {
    throw new Error(`class_id が見つからない: ${classId}`);
  }
  return found as {
    class_id: string;
    base_uses: number;
    params: {
      step_thought: number;
      step_startup: number;
      step_recovery: number;
      atk: number;
      cost_pp: number;
      deploy_ap: number;
      dmg_hp: number;
    };
  };
}

describe('[V-NUM-PARAMS] 祠守レフ（L=3）', () => {
  const actions = expandEnemy('ENEMY_LEF', 3).records;
  const record = ENEMY_MASTERS.ENEMY_LEF;

  it('武技（基本）AR3', () => {
    const action = findAction(actions, 'ACT_SLASH_AR3');
    expect(action.params.step_thought).toBe(59);
    expect(action.params.step_startup).toBe(20);
    expect(action.params.step_recovery).toBe(79);
    expect(action.params.atk).toBe(6);
    expect(action.params.cost_pp).toBe(1);
  });

  // [M-TMPL-ENEMY-1-01]【温存を問う大振り】「掠め爪」の個別定義（AR6 の行だけ。AR3 は基本型のまま）。
  it('武技（基本）AR6（掠め爪）', () => {
    const action = findAction(actions, 'ACT_SLASH_AR6_LEF');
    expect(action.params.step_thought).toBe(42);
    expect(action.params.step_startup).toBe(14);
    expect(action.params.step_recovery).toBe(56);
    expect(action.params.atk).toBe(8);
    expect(action.params.cost_pp).toBe(1); // 利点：低いPPコスト（基本型は2）
    expect(action.params.dmg_hp).toBe(80); // 欠点：低いHPダメージ係数（［型から外れるアクションの利点と欠点］）
  });

  // [M-TMPL-ENEMY-1-01]【温存を問う大振り】の個別定義。
  it('武技（重撃）AR3', () => {
    const action = findAction(actions, 'ACT_HEAVY_AR3_LEF');
    expect(action.params.step_thought).toBe(0);
    expect(action.params.step_startup).toBe(180);
    expect(action.params.step_recovery).toBe(0);
    expect(action.params.atk).toBe(12); // 欠点：低い攻撃力（[M-TMPL-ENEMY-1-01]「基礎攻撃力の根拠」）
    expect(action.params.cost_pp).toBe(1); // [M-TMPL-ENEMY-1-01]「PPコストの根拠」：PP0 で始まるレフは開幕に撃てない
  });

  it('体勢（基本）AR3', () => {
    const action = findAction(actions, 'ACT_GUARD_AR3');
    expect(action.params.step_startup).toBe(39);
    expect(action.params.step_recovery).toBe(118);
    expect(action.params.deploy_ap).toBe(16);
    expect(action.params.cost_pp).toBe(1);
  });

  it('体勢（基本）AR6', () => {
    const action = findAction(actions, 'ACT_GUARD_AR6');
    expect(action.params.step_startup).toBe(28);
    expect(action.params.step_recovery).toBe(83);
    expect(action.params.deploy_ap).toBe(23);
    expect(action.params.cost_pp).toBe(2);
  });

  it('敵マスターは HP12、定跡を持たず（[A-BOOK-TABLE] B-01 は欠番）、[A-PROFILE-TABLE] PROFILE_FRENZY を参照する', () => {
    expect(record.max_hp).toBe(12);
    expect(record.book_id).toBeNull();
    expect(record.ai_profile_id).toBe('PROFILE_FRENZY');
  });
});

describe('[V-NUM-PARAMS] 主人公初期キット', () => {
  const { records } = generateHeroInitActions();

  it('武技（重撃）AR7', () => {
    const action = findAction(records, 'ACT_HEAVY_AR7');
    expect(action.params.step_thought).toBe(0);
    expect(action.params.step_startup).toBe(154);
    expect(action.params.step_recovery).toBe(0);
    expect(action.params.atk).toBe(37);
    expect(action.params.cost_pp).toBe(2);
  });

  it('[M-DATA-HERO-INIT]［武技（重撃）のAR］基礎攻撃力が初期キットの要求基礎攻撃力36以上となる最小のAR', () => {
    expect(findAction(records, 'ACT_HEAVY_AR7').params.atk).toBeGreaterThanOrEqual(36);
    expect(ACTION_MASTERS.ACT_HEAVY_AR6.params.atk).toBeLessThan(36);
  });

  it('[M-DATA-HERO-INIT] の個別上書きにより base_uses は10回（centi: 1000）', () => {
    const action = findAction(records, 'ACT_HEAVY_AR7');
    expect(action.base_uses).toBe(1000);
  });
});
