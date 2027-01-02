// [M-RESOLVE-SUMMON] [M-DATA-CREATUREMASTER] [M-TMPL-CREATURE-PRINCIPLE]
// 召喚によるクリーチャーの実体化。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { HERO_INIT_ACTIONS, HERO_INIT_USES } from '../../src/data/generated/hero-init.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import { createCreatureFactory } from '../../src/engine/creature.js';
import { executableActions } from '../../src/engine/decision.js';
import { advanceStep } from '../../src/engine/pipeline/step.js';
import { createScene } from '../../src/engine/setup.js';
import type { CreatureMasterRecord } from '../../src/data/types.js';
import type { BattleState, Unit } from '../../src/engine/types.js';

const creatures: Readonly<Record<string, CreatureMasterRecord>> = CREATURE_MASTERS;

const deps = {
  createCreature: createCreatureFactory({ creatures: CREATURE_MASTERS, actions: ACTION_MASTERS }),
};

// 2-01 腑分け師ヴォルグ。[M-TMPL-ENEMY-NORMAL] の追加枠に召喚（基本）AR ≒ L * 1.0 を持つ。
function scene201(): BattleState {
  return createScene({
    sceneLevel: SCENE_MASTERS.SCENE_2_01.level,
    heroMaxHp: 60,
    heroActionOrder: HERO_INIT_ACTIONS,
    heroInitUses: HERO_INIT_USES,
    enemyRecord: ENEMY_MASTERS.ENEMY_VOLG,
    actionMasters: ACTION_MASTERS,
  });
}

describe('[M-DATA-CREATUREMASTER] クリーチャーマスタ', () => {
  it('全ての summon_id がクリーチャーマスタのレコードを指す', () => {
    for (const record of Object.values(ACTION_MASTERS)) {
      const summonId: string | null = record.params.summon_id;
      if (summonId !== null) {
        expect(Object.keys(CREATURE_MASTERS)).toContain(summonId);
      }
    }
  });

  it('[M-TMPL-CREATURE-PRINCIPLE] 配列インデックス0は隊列交代（単体）で固定する', () => {
    for (const record of Object.values(CREATURE_MASTERS)) {
      expect(record.acts[0]).toBe('ACT_SWAP_SINGLE');
      expect(ACTION_MASTERS.ACT_SWAP_SINGLE.params.is_swap).toBe(true);
    }
  });

  it('[M-TMPL-CREATURE-PRINCIPLE]［標準基準式］最大HP ≒ 1.86 * (ar_summon ^ 1.5)', () => {
    // ar_summon = 20.0（4-01 の召喚（基本）AR ≒ L * 1.0、L = 20）→ round(1.86 * 89.44) = 166。
    // アクト1〜3 の仮身は最大HPを個別に上書きするため（[M-DATA-CREATUREID]［個別の上書き］）、上書きのない仮身で確かめる。
    expect(CREATURE_MASTERS.CREATURE_ASH_KNIGHT.max_hp).toBe(166);
  });
});

describe('[M-RESOLVE-SUMMON] 新クリーチャー実体化', () => {
  it('敵軍マスター（idx: 2）の召喚は idx: 3 へ初期ステートで配置される', () => {
    const state = scene201();
    const enemy = state.units[2] as Unit;
    const summon = enemy.acts.find((action) => action.base_params.summon_id !== null);
    if (summon === undefined) {
      throw new Error('2-01 の敵マスターが召喚アクションを保持していない');
    }
    const creatureId = summon.base_params.summon_id as string;
    state.units[3] = deps.createCreature(creatureId, 3, 'FOE', state);

    const creature = state.units[3] as Unit;
    expect(creature.side).toBe('FOE');
    expect(creature.unit_kind).toBe('CREATURE');
    expect(creature.pos_idx).toBe(3);
    expect(creature.hp).toBe(creatures[creatureId].max_hp);
    expect(creature.max_hp).toBe(creatures[creatureId].max_hp);
    expect([creature.vp, creature.pp, creature.ap, creature.slip]).toEqual([0, 0, 0, 0]);
    expect(creature.state).toBe('THOUGHT');
    expect(creature.elapsed_thought).toBe(0);
    expect(creature.acts.every((action) => action.seal_accum === 0)).toBe(true);
    expect(creature.acts.map((action) => action.master_ref)).toEqual([...creatures[creatureId].acts]);
  });

  it('[I-STATE-ID] 実体化はステートの採番位置を消費し、既存インスタンスIDと衝突しない', () => {
    const state = scene201();
    const before = { units: state.unit_id_seq, instances: state.instance_id_seq };
    const creature = deps.createCreature('CREATURE_STITCHED', 3, 'FOE', state);
    expect(creature.creature_id).toBe('CREATURE_STITCHED'); // [M-STATE-UNIT] 表示名と立ち絵を引く
    expect(state.unit_id_seq).toBe(before.units + 1);
    expect(state.instance_id_seq).toBe(before.instances + creature.acts.length);

    const existing = state.units
      .filter((unit): unit is Unit => unit !== null)
      .flatMap((unit) => unit.acts.map((action) => action.instance_id));
    for (const action of creature.acts) {
      expect(existing).not.toContain(action.instance_id);
    }
  });

  it('既存クリーチャーは発動の瞬間に撤去され、新しい個体へ置き換わる', () => {
    const state = scene201();
    const enemy = state.units[2] as Unit;
    const first = deps.createCreature('CREATURE_STITCHED', 3, 'FOE', state);
    state.units[3] = first;
    const second = deps.createCreature('CREATURE_STITCHED', 3, 'FOE', state);
    state.units[3] = second;
    expect(state.units[3]?.unit_id).toBe(second.unit_id);
    expect(second.unit_id).not.toBe(first.unit_id);
    expect(enemy.pos_idx).toBe(2);
  });
});

describe('[M-RESOLVE-SUMMON] 召喚を含むステップ実行', () => {
  it('敵が召喚アクションを実行するとクリーチャーが盤面へ現れる', () => {
    const state = scene201();
    const enemy = state.units[2] as Unit;
    const summonId = enemy.acts.find((action) => action.base_params.summon_id !== null)?.instance_id;
    if (summonId === undefined) {
      throw new Error('2-01 の敵マスターが召喚アクションを保持していない');
    }
    // 召喚は VPコストを要するため、成立するまでVPを積む心気（gain_vp が正のもの）を撃たせる。
    let guard = 0;
    while (state.units[3] === null && guard < 2000) {
      advanceStep(
        state,
        (_s, unit) => {
          if (unit.side !== 'FOE') {
            return { kind: 'PASS' };
          }
          const options = executableActions(state, unit);
          const summon = options.find((action) => action.instance_id === summonId);
          if (summon !== undefined) {
            return { kind: 'ACT', instanceId: summon.instance_id };
          }
          const mind = options.find((action) => action.sys_flags.includes('FLAG_MIND') && action.base_params.gain_vp > 0);
          return mind === undefined ? { kind: 'PASS' } : { kind: 'ACT', instanceId: mind.instance_id };
        },
        deps,
      );
      guard += 1;
    }
    expect(state.units[3]).not.toBeNull();
    expect((state.units[3] as Unit).unit_kind).toBe('CREATURE');
    expect((state.units[3] as Unit).side).toBe('FOE');
  });
});

describe('[M-RESOLVE-SWAP]#2 隊列交代の実行条件', () => {
  // 敵軍マスター（idx: 2）と召喚したクリーチャー（idx: 3）。クリーチャーの隊列交代は必要思考0で、生成直後から撃てる。
  function withCreature(): { state: BattleState; master: Unit; creature: Unit } {
    const state = scene201();
    const master = state.units[2] as Unit;
    const summon = master.acts.find((action) => action.base_params.summon_id !== null);
    if (summon === undefined) {
      throw new Error('2-01 の敵マスターが召喚アクションを保持していない');
    }
    state.units[3] = deps.createCreature(summon.base_params.summon_id as string, 3, 'FOE', state);
    return { state, master, creature: state.units[3] as Unit };
  }
  const swapOf = (unit: Unit) => unit.acts.find((action) => action.master_ref === 'ACT_SWAP_SINGLE');

  it('相方が思考中なら実行できる', () => {
    const { state, creature } = withCreature();
    expect(executableActions(state, creature)).toContain(swapOf(creature));
  });

  it.each(['STARTUP', 'RECOVERY'] as const)('相方が %s なら実行できない', (partnerState) => {
    const { state, master, creature } = withCreature();
    master.state = partnerState;
    expect(swapOf(creature)).toBeDefined();
    expect(executableActions(state, creature)).not.toContain(swapOf(creature));
  });

  it('相方が不在なら実行できない', () => {
    const { state, creature } = withCreature();
    state.units[2] = null;
    expect(executableActions(state, creature)).not.toContain(swapOf(creature));
  });
});
