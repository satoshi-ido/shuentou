// [M-DATA-AUDIO-CUE] 発火契機に対応する演出の選択。系統別の発動演出と、武技の命中・回避。

import { describe, expect, it } from 'vitest';
import type { ActionCue, BattleCue } from '../../src/engine/cue.js';
import { effectsOfParams } from '../../src/engine/cue.js';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import { deriveSysFlags } from '../../src/engine/flags.js';
import { effectMarksOf, effectOf, hitTierOf, isWholeEnd, SPECIAL_MOTIF, strikeOf, makeRoom } from '../../src/ui/dom/effects.js';

function cue(kind: ActionCue['kind'], flags: ActionCue['sysFlags'], posIdx = 2): BattleCue {
  return { kind, unitId: 'U0000', posIdx, classId: 'ACT_TEST', sysFlags: flags };
}

describe('[M-DATA-AUDIO-CUE] 演出の選択', () => {
  it('発動は系統に応じた演出を選ぶ', () => {
    expect(effectOf(cue('ACTION_TRIGGER', ['FLAG_MARTIAL']))?.className).toContain('fx-martial');
    expect(effectOf(cue('ACTION_TRIGGER', ['FLAG_MIND']))?.className).toContain('fx-mind');
    expect(effectOf(cue('ACTION_TRIGGER', ['FLAG_STANCE']))?.className).toContain('fx-stance');
    expect(effectOf(cue('ACTION_TRIGGER', []))).toBeNull(); // 系統を持たないアクション
  });

  it('武技の命中は命中の印で示し、回避は印を重ねない（防壁の殻の受け止めの光で示す）', () => {
    expect(effectOf(cue('HIT', ['FLAG_MARTIAL'], 3))).toBeNull();
    expect(effectOf(cue('MISS', ['FLAG_MARTIAL'], 1))).toBeNull();
    expect(strikeOf(cue('MISS', ['FLAG_MARTIAL'], 1), { shape: 'BASIC', special: false })).toBeNull();
  });

  it('印は全体の動きの終わりでだけ取り除き、斬り筋（::before）と粒の終わりでは残す', () => {
    const node = new EventTarget();
    expect(isWholeEnd({ target: node, pseudoElement: '' }, node)).toBe(true);
    expect(isWholeEnd({ target: node, pseudoElement: '::before' }, node)).toBe(false);
    expect(isWholeEnd({ target: new EventTarget(), pseudoElement: '' }, node)).toBe(false);
  });

  it('APの欠片は殻の側（相手陣営の側）から落とす', () => {
    const at = (posIdx: number): number | undefined =>
      effectMarksOf({ ...cue('HIT', ['FLAG_MARTIAL'], posIdx), effects: ['AP'] } as BattleCue)[0]?.x;
    expect(at(1)).toBeGreaterThan(480);
    expect(at(2)).toBeLessThan(800);
  });

  it('命中の示し方：型・重さ・スタンから印を決め、特殊だけ手ごとの印を持つ', () => {
    const hit = (extra: object, posIdx = 2): BattleCue => ({ ...cue('HIT', ['FLAG_MARTIAL'], posIdx), ...extra }) as BattleCue;
    // 型と向き（敵陣の対象は左から打たれる）
    expect(strikeOf(hit({ dmgHp: 3, maxHp: 60 }), { shape: 'HEAVY', special: false })).toMatchObject({
      className: 'fx-strike-heavy',
      tier: 1,
      dir: 1,
      stunned: false,
    });
    expect(strikeOf(hit({}, 1), { shape: 'RUSH', special: false })).toMatchObject({ className: 'fx-strike-rush', dir: -1 });
    expect(strikeOf(hit({ stunned: true }), { shape: 'UNSTRUCK', special: false })).toMatchObject({ className: 'fx-strike-unstruck', stunned: true });
    // 「根源の手の示し方」拍止めは拍の輪、終の一拍は燈火の火の粉を持つ
    expect(strikeOf(hit({ stunned: true }), { shape: 'ROOT_COUNTER', special: false })).toMatchObject({ className: 'fx-strike-root-counter', stunned: true });
    expect(strikeOf(hit({ dmgHp: 999, maxHp: 60 }), { shape: 'ROOT_MARTIAL', special: false })).toMatchObject({ className: 'fx-strike-root-martial', tier: 3 });
    expect(strikeOf(hit({}), { shape: 'ROOT_MARTIAL', special: false })?.pieces.length).toBe(5);
    // 重さ：最大HPに対する割合で3段（10%未満・25%未満・それ以上）
    expect([hitTierOf(0, 60), hitTierOf(6, 60), hitTierOf(15, 60), hitTierOf(999, 60)]).toEqual([1, 2, 3, 3]);
    // 特殊：表にある手は手ごとの印、無い手は特殊の色の輪
    const riposte = { ...cue('HIT', ['FLAG_MARTIAL']), classId: 'ACT_SPEC_RIPOSTE_LEF' } as BattleCue;
    expect(strikeOf(riposte, { shape: 'BASIC', special: true })?.className).toBe('fx-strike-rebound');
    const unknown = { ...cue('HIT', ['FLAG_MARTIAL']), classId: 'ACT_SPEC_BREAK_ZEFAL' } as BattleCue;
    expect(strikeOf(unknown, { shape: 'BASIC', special: true })?.className).toBe('fx-strike-special');
  });

  it('効果の印：命中した対象に、HP以外の効果の種類ごとの印を出し、回避と発動には出さない', () => {
    const effects = effectsOfParams({ dmg_vp: 563, dmg_pp: 0, dmg_ap: 5544, give_debuff: { step_thought: 15 }, give_slip: 0, give_seal: 0 });
    expect(effects).toEqual(['VP', 'AP', 'DEBUFF']);
    const hit: BattleCue = { ...cue('HIT', ['FLAG_MARTIAL'], 1), effects } as BattleCue;
    const marks = effectMarksOf(hit);
    expect(marks.map((mark) => mark.effect)).toEqual(['VP', 'AP', 'DEBUFF']);
    expect(marks.every((mark) => mark.posIdx === 1)).toBe(true);
    expect(effectMarksOf({ ...cue('MISS', ['FLAG_MARTIAL'], 1), effects } as BattleCue)).toEqual([]);
    expect(effectMarksOf({ ...cue('ACTION_TRIGGER', ['FLAG_MARTIAL'], 1), effects } as BattleCue)).toEqual([]);
    expect(effectMarksOf(cue('HIT', ['FLAG_MARTIAL'], 1))).toEqual([]); // 効果を持たない武技
  });
});

describe('[M-UI-HUD]【立ち絵の動き】「命中の示し方」「特殊の印」', () => {
  it('審査範囲の敵マスターとその仮身が持つ、当たる特殊（武技を含む特殊枠）は、すべて手ごとの印を持つ', () => {
    const actionOf = (classId: string) => ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS];
    const owned = new Set<string>();
    for (const scene of Object.values(SCENE_MASTERS)) {
      const enemy = ENEMY_MASTERS[scene.enemy_id as keyof typeof ENEMY_MASTERS];
      if (scene.act > 2 || enemy === undefined) {
        continue;
      }
      for (const classId of enemy.acts) {
        owned.add(classId);
        const summonId = actionOf(classId)?.params.summon_id;
        const creature = summonId === null || summonId === undefined ? undefined : CREATURE_MASTERS[summonId as keyof typeof CREATURE_MASTERS];
        for (const creatureAct of creature?.acts ?? []) {
          owned.add(creatureAct);
        }
      }
    }
    const striking = [...owned].filter(
      (classId) => classId.startsWith('ACT_SPEC_') && deriveSysFlags(actionOf(classId).params).includes('FLAG_MARTIAL'),
    );
    expect(striking.length).toBe(8); // 腐れの澱み・結晶の重圧は重撃の個別定義として ACT_HEAVY_ へ改めた（2026-12-20）
    expect(striking.filter((classId) => SPECIAL_MOTIF[classId] === undefined)).toEqual([]);
  });
});

describe('演出層の上限', () => {
  const layerOf = (names: readonly string[]) => {
    const children: { name: string; classList: { contains: (name: string) => boolean }; remove: () => void }[] = [];
    for (const name of names) {
      const node = {
        name,
        classList: { contains: (value: string) => name.split(' ').includes(value) },
        remove: () => void children.splice(children.indexOf(node), 1),
      };
      children.push(node);
    }
    return children;
  };
  const room = (children: ReturnType<typeof layerOf>, limit: number) => {
    makeRoom({ children } as unknown as HTMLElement, limit);
    return children.map((node) => node.name);
  };

  it('古い効果から取り除き、人物の写しは残す', () => {
    const layer = layerOf(['shot figure-ghost', 'mote', 'bcol figure-stand-in', 'fx-mark', 'fx-strike']);
    expect(room(layer, 4)).toEqual(['shot figure-ghost', 'bcol figure-stand-in', 'fx-strike']);
  });

  it('上限に満たなければ何も取り除かず、人物の写しだけのときは止まる', () => {
    expect(room(layerOf(['mote', 'fx-mark']), 3)).toEqual(['mote', 'fx-mark']);
    expect(room(layerOf(['figure-ghost', 'figure-ghost']), 1)).toEqual(['figure-ghost', 'figure-ghost']);
  });
});
