// [M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］と [M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］の、審査範囲（アクト1・2）の特殊の値。
// 値を調整し直したときに、正本の定めた欠点・コスト・加点が消えていないかを確かめる。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { AI_PROFILE_MASTERS } from '../../src/data/generated/ai-profile-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { deriveSysFlags } from '../../src/engine/flags.js';

const params = (classId: string) => ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS].params;

describe('[M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］審査範囲の特殊', () => {
  it('心気：祈りは PP充填効率を0とする（VPだけを積む）', () => {
    expect(params('ACT_SPEC_PRAYER_ASHAL').charge_pp).toBe(0);
    expect(params('ACT_SPEC_PRAYER_ASHAL').gain_vp).toBeGreaterThan(0);
  });

  it('武技：スタンを持たない（削る打撃と仮身の固有の特殊枠）', () => {
    for (const classId of [
      'ACT_SPEC_DRAIN_VP_ISH',
      'ACT_SPEC_DRAIN_PP_CALVA',
      'ACT_SPEC_DEBUFF_STEP_THOUGHT_LISTENER',
      'ACT_SPEC_GREAT_SWING_FAMILIAR',
      'ACT_SPEC_STRIP_AP_SHARD_ARM_1',
      'ACT_SPEC_INTERFERE_SHARD_ARM_2',
      'ACT_SPEC_CRUSH_SHARD_ARM_3',
    ]) {
      expect([classId, params(classId).stun]).toEqual([classId, false]);
    }
  });

  it('例外：返し刃と断ち割りはスタンを残し、必要硬直120を欠点とする', () => {
    for (const classId of ['ACT_SPEC_RIPOSTE_LEF', 'ACT_SPEC_CLEAVE_DORN']) {
      expect([classId, params(classId).stun, params(classId).step_recovery]).toEqual([classId, true, 120]);
    }
  });

  it('体勢A：肉継ぎは必要発生0・必要硬直1・AP減衰率1.00', () => {
    const wall = params('ACT_SPEC_WALL_STITCHED');
    expect([wall.step_startup, wall.step_recovery, wall.decay_ap]).toEqual([0, 1, 100]);
  });

  it('複合（召喚＋体勢）：死骸の盾は体勢B（必要硬直550）を当てる', () => {
    expect(params('ACT_SPEC_CORPSE_WALL_VOLG').step_recovery).toBe(550);
  });

  it('召喚：虚穴の招来が呼ぶクリーチャーは、心気・武技・体勢のうち1〜2系統だけを持つ', () => {
    const summonId = params('ACT_SPEC_SWARM_ASHAL').summon_id;
    expect(summonId).toBe('CREATURE_SHARD_ARM_1');
    const systems = new Set<string>();
    for (const classId of CREATURE_MASTERS.CREATURE_SHARD_ARM_1.acts) {
      for (const flag of deriveSysFlags(params(classId))) {
        if (flag === 'FLAG_MIND' || flag === 'FLAG_MARTIAL' || flag === 'FLAG_STANCE') {
          systems.add(flag);
        }
      }
    }
    expect(systems.size).toBeGreaterThanOrEqual(1);
    expect(systems.size).toBeLessThanOrEqual(2);
  });
});

describe('[M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］', () => {
  it('武技・体勢の特殊枠のPPコストは、その仮身の打ち込み（最も低いARの武技（基本））と同じとする', () => {
    let checked = 0;
    for (const creature of Object.values(CREATURE_MASTERS)) {
      const special = creature.acts.find((classId) => classId.startsWith('ACT_SPEC_'));
      const slash = creature.acts.find((classId) => classId.startsWith('ACT_SLASH_'));
      if (special === undefined || slash === undefined) {
        continue;
      }
      const flags = deriveSysFlags(params(special));
      if (!flags.includes('FLAG_MARTIAL') && !flags.includes('FLAG_STANCE')) {
        continue; // 心気の特殊枠は対象外
      }
      expect([creature.creature_id, params(special).cost_pp]).toEqual([creature.creature_id, params(slash).cost_pp]);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(6); // 審査範囲の仮身6体を含む
  });

  it('聞き咎めの弱体（必要思考）は 15% とする', () => {
    expect(params('ACT_SPEC_DEBUFF_STEP_THOUGHT_LISTENER').give_debuff).toEqual({ step_thought: 15 });
  });

  it('2-02・2-04 の行動方針は、仮身の特殊枠を撃たせる加点を持つ', () => {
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

  it('ドルンの崩れ構え：AR4 は必要硬直を短くし、AR8 は PPコストを1少なくする', () => {
    expect([params('ACT_GUARD_AR4_DORN').cost_pp, params('ACT_GUARD_AR4_DORN').step_recovery]).toEqual([1, 77]);
    expect(params('ACT_GUARD_AR8_DORN').cost_pp).toBe(2);
  });
});
