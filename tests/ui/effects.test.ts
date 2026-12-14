// [M-DATA-AUDIO-CUE] 発火契機に対応する演出の選択。系統別の発動演出と、武技の命中・回避。

import { describe, expect, it } from 'vitest';
import type { ActionCue, BattleCue } from '../../src/engine/cue.js';
import { effectsOfParams } from '../../src/engine/cue.js';
import { effectMarksOf, effectOf } from '../../src/ui/dom/effects.js';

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

  it('武技の命中は対象のマスに演出を置き、回避は印を重ねない（防壁の殻の受け止めの光で示す）', () => {
    const hit = effectOf(cue('HIT', ['FLAG_MARTIAL'], 3));
    expect(hit).toMatchObject({ className: 'fx fx-hit', posIdx: 3 });
    expect(effectOf(cue('MISS', ['FLAG_MARTIAL'], 1))).toBeNull();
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
