// [M-DATA-HERO-INIT]［初期使用回数の上書き］[M-DATA-INSTANTIATE]

import { describe, expect, it } from 'vitest';
import { usesInitialFromBaseUses } from '../../src/engine/instantiate.js';
import { createInitialRun } from '../../src/engine/run/newgame.js';
import { MASTERS } from './game-fixtures.js';

describe('[M-DATA-HERO-INIT] 初期使用回数の上書き', () => {
  it('息吹と打ち込みは30回、大振りは12回、拍止めと根源武技は無限', () => {
    const kit = createInitialRun(MASTERS).hero_acts.map((act) => [act.master_ref, act.uses_initial, act.uses_left]);
    expect(kit).toEqual([
      ['ACT_MIND_AR3', 30, 30],
      ['ACT_SLASH_AR3', 30, 30],
      ['ACT_SLASH_AR6', 30, 30],
      ['ACT_HEAVY_AR7', 12, 12],
      ['ACT_ROOT_COUNTER', -1, -1],
      ['ACT_ROOT_MARTIAL', -1, -1],
    ]);
  });

  it('敵マスターと継承が共有するレコードの base_uses は10回のまま', () => {
    for (const classId of ['ACT_MIND_AR3', 'ACT_SLASH_AR3', 'ACT_SLASH_AR6', 'ACT_HEAVY_AR7']) {
      expect(usesInitialFromBaseUses(MASTERS.actions[classId]!.base_uses)).toBe(10);
    }
  });
});
