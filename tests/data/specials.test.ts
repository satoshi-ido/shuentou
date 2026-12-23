// [M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］と [M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］の、審査範囲（アクト1・2）の特殊の値。
// 値を調整し直したときに、正本の定めた欠点・コスト・加点が消えていないかを確かめる。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { AI_PROFILE_MASTERS } from '../../src/data/generated/ai-profile-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { deriveSysFlags } from '../../src/engine/flags.js';

const params = (classId: string) => ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS].params;

describe('[M-BASE-AR]［変則］審査範囲の変則', () => {
  const variants = [
    'ACT_VARIANT_STRIP_VP_ISH',
    'ACT_VARIANT_STRIP_PP_CALVA',
    'ACT_VARIANT_STRIP_VP_ASHAL',
    'ACT_VARIANT_STRIP_PP_ASHAL',
    'ACT_VARIANT_STRIP_VP_ROTTED_FAMILIAR',
    'ACT_VARIANT_STRIP_VP_SHARD_ARM_2',
    'ACT_VARIANT_STRIP_PP_SHARD_ARM_3',
  ];

  it('[M-BASE-AR-MARTIAL]「変則」武技（変則）はスタンなし・HPダメージ0・効果1つ・基礎使用回数3回', () => {
    for (const classId of variants) {
      const p = params(classId);
      const effects = [p.dmg_vp, p.dmg_pp, p.dmg_ap].filter((value) => value > 0).length;
      expect([classId, p.stun, p.dmg_hp, effects, ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS].base_uses]).toEqual([classId, false, 0, 1, 300]);
    }
  });

  it('[M-TMPL-ENEMY-NORMAL]「2-01 は変則枠を持たない」', () => {
    for (const classId of [...ENEMY_MASTERS.ENEMY_VOLG.acts, ...CREATURE_MASTERS.CREATURE_STITCHED.acts]) {
      expect(classId.startsWith('ACT_VARIANT_')).toBe(false);
    }
  });
});

describe('[M-BASE-AR-SPECIAL] 審査範囲の特殊アクション', () => {
  it('例外：返し刃と断ち割りはスタンを残し、必要硬直120を欠点とする', () => {
    for (const classId of ['ACT_SPEC_RIPOSTE_LEF', 'ACT_SPEC_CLEAVE_DORN']) {
      expect([classId, params(classId).stun, params(classId).step_recovery]).toEqual([classId, true, 120]);
    }
  });

  it('体勢A：黙しの帳と結晶の殻は必要発生0・必要硬直1・AP減衰率1.00。体勢B は必要硬直550、体勢C は必要発生180', () => {
    for (const classId of ['ACT_SPEC_WALL_LISTENER', 'ACT_SPEC_WALL_SHARD_ARM_1']) {
      const wall = params(classId);
      expect([classId, wall.step_startup, wall.step_recovery, wall.decay_ap]).toEqual([classId, 0, 1, 100]);
    }
    expect(params('ACT_SPEC_WALL_LONG_SHARD_ARM_1').step_recovery).toBe(550);
    expect(params('ACT_SPEC_WALL_SLOW_SHARD_ARM_1').step_startup).toBe(180);
  });

  it('［仮身の役割］2-01 の使役体は攻撃、2-02 の聴き手の影と 2-04 の小腕は防御の手だけを特殊枠に持ち、聴き手の影は変則枠を持たない', () => {
    const special = (id: keyof typeof CREATURE_MASTERS) => CREATURE_MASTERS[id].acts.filter((classId) => classId.startsWith('ACT_SPEC_') || classId.startsWith('ACT_VARIANT_'));
    expect(special('CREATURE_STITCHED')).toEqual(['ACT_SPEC_THROW_STITCHED']);
    expect(params('ACT_SPEC_THROW_STITCHED').range).toBe(3);
    expect(special('CREATURE_LISTENER')).toEqual(['ACT_SPEC_WALL_LISTENER']);
    for (const classId of [...special('CREATURE_LISTENER'), ...special('CREATURE_SHARD_ARM_1')]) {
      expect([classId, params(classId).target_scope, params(classId).deploy_ap > 0, params(classId).dmg_hp]).toEqual([classId, 'PARTY', true, 0]);
    }
  });

  it('死骸の盾は体勢B（必要硬直550）を当てる', () => {
    expect(params('ACT_SPEC_CORPSE_WALL_VOLG').step_recovery).toBe(550);
  });

  it('アクト1・2 の敵ユニットは、特殊アクションを1個ずつ持つ（虚穴の招来が呼ぶ小腕は3個）', () => {
    const count = (acts: readonly string[]) => acts.filter((classId) => classId.startsWith('ACT_SPEC_') && classId !== 'ACT_HEAVY_MIRE_FAMILIAR' && classId !== 'ACT_HEAVY_CRUSH_SHARD_ARM_3').length;
    for (const id of ['ENEMY_LEF', 'ENEMY_DORN', 'ENEMY_VOLG', 'ENEMY_ISH', 'ENEMY_CALVA', 'ENEMY_ASHAL'] as const) {
      expect([id, count(ENEMY_MASTERS[id].acts)]).toEqual([id, 1]);
    }
    for (const id of ['CREATURE_STITCHED', 'CREATURE_LISTENER', 'CREATURE_ROTTED_FAMILIAR', 'CREATURE_SHARD_ARM_2', 'CREATURE_SHARD_ARM_3'] as const) {
      expect([id, count(CREATURE_MASTERS[id].acts)]).toEqual([id, 1]);
    }
    expect(params('ACT_SPEC_SWARM_ASHAL').summon_id).toBe('CREATURE_SHARD_ARM_1');
    expect(count(CREATURE_MASTERS.CREATURE_SHARD_ARM_1.acts)).toBe(3);
  });

  it('特殊アクションは複合・味方全体・射程3のいずれかを持つ（返し刃・断ち割りを除く）', () => {
    for (const classId of [
      'ACT_SPEC_ENDLESS_SONG_ISH',
      'ACT_SPEC_ROT_BARRIER_CALVA',
      'ACT_SPEC_THROW_STITCHED',
      'ACT_SPEC_WALL_LISTENER',
      'ACT_SPEC_REACH_ROTTED_FAMILIAR',
      'ACT_SPEC_WALL_SHARD_ARM_1',
      'ACT_SPEC_WALL_LONG_SHARD_ARM_1',
      'ACT_SPEC_WALL_SLOW_SHARD_ARM_1',
      'ACT_SPEC_REACH_SHARD_ARM_2',
      'ACT_SPEC_AVALANCHE_SHARD_ARM_3',
    ]) {
      const p = params(classId);
      const systems = deriveSysFlags(p).filter((flag) => ['FLAG_MIND', 'FLAG_MARTIAL', 'FLAG_STANCE', 'FLAG_SUMMON'].includes(flag)).length;
      const unique = systems >= 2 || p.target_scope === 'PARTY' || p.range >= 3;
      expect([classId, unique]).toEqual([classId, true]);
    }
  });
});

describe('[M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］', () => {
  it('2-02・2-04 の行動方針は、仮身の手を撃たせる加点を持つ', () => {
    expect(AI_PROFILE_MASTERS.PROFILE_DRAIN_VP.action_bonus).toMatchObject({ DEBUFF: 900 });
    expect(AI_PROFILE_MASTERS.PROFILE_SURGE.action_bonus).toMatchObject({ STRIP_AP: 900, INTERFERE: 900 });
  });
});

describe('[M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］使用回数が有限のアクションのコスト', () => {
  it('使用回数が有限のアクションは、PP・AP・VP・HP のいずれかのコストを持つ（撃たれない ACT_REMNANT を除く）', () => {
    const costless = Object.entries(ACTION_MASTERS)
      .filter(([classId, record]) => record.base_uses > 0 && classId !== 'ACT_REMNANT')
      .filter(([, record]) => [record.params.cost_pp, record.params.cost_ap, record.params.cost_vp, record.params.cost_hp].every((cost) => cost === 0))
      .map(([classId]) => classId);
    expect(costless).toEqual([]);
  });

  it('イシュの萎えの旋律は、PP に代えて VP 1 を払う', () => {
    expect([params('ACT_VARIANT_STRIP_VP_ISH').cost_pp, params('ACT_VARIANT_STRIP_VP_ISH').cost_vp]).toEqual([0, 1]);
  });

  it('ドルンの崩れ構え：AR4 は必要硬直を短くし、AR8 は PPコストを1少なくする', () => {
    expect([params('ACT_GUARD_AR4_DORN').cost_pp, params('ACT_GUARD_AR4_DORN').step_recovery]).toEqual([1, 77]);
    expect(params('ACT_GUARD_AR8_DORN').cost_pp).toBe(2);
  });
});
