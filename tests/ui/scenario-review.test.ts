// [M-UI-SCREENS]［開発用のシナリオ確認］戦わずに脚本だけを読む項目。

import { describe, expect, it } from 'vitest';
import { SCRIPT_MASTERS } from '../../src/data/generated/script-masters.js';
import type { ScriptMasterRecord } from '../../src/data/types.js';
import { isWritten, reviewRows, type ReviewStep } from '../../src/ui/dev/scenario-review.js';
import { MASTERS } from '../engine/game-fixtures.js';

const scripts = SCRIPT_MASTERS as unknown as Readonly<Record<string, ScriptMasterRecord>>;
const rows = reviewRows(MASTERS, scripts);
const idsOf = (steps: readonly ReviewStep[]) => steps.flatMap((step) => step.segments.flatMap((segment) => segment.records.map((record) => record.script_id)));
const entriesAt = (label: string) => rows.find((row) => row.label.startsWith(label))?.entries ?? [];

describe('[M-UI-SCREENS] 開発用のシナリオ確認', () => {
  it('書き終えた脚本のすべてに、いずれかの項目から届く', () => {
    const reached = new Set(rows.flatMap((row) => row.entries.flatMap((entry) => idsOf(entry.steps))));
    const written = Object.values(scripts).filter(isWritten).map((record) => record.script_id);
    // 表題だけを書き終えた先のアクトは、シーンの脚本を書くまで並べない。
    const missing = written.filter((id) => !reached.has(id) && !id.startsWith('SCRIPT_ACT_TITLE_'));
    expect(missing).toEqual([]);
    expect([...reached].filter((id) => !written.includes(id))).toEqual([]);
  });

  it('脚本を書いていないアクトは並べない', () => {
    expect(rows.map((row) => row.label).filter((label) => label.startsWith('アクト'))).toEqual(['アクト1', 'アクト2', 'アクト3']);
  });

  it('版で脚本が分かれるときだけ、初見と既知を分ける', () => {
    expect(entriesAt('2-04').map((entry) => entry.label)).toEqual([
      '開幕（初見）',
      '開幕（既知）',
      '開幕（供犠の後・初見）',
      '開幕（供犠の後・既知）',
      '戦闘中',
      '撃破後（初見）',
      '撃破後（既知）',
    ]);
    expect(entriesAt('2-01').map((entry) => entry.label)).toEqual(['開幕', '撃破後']);
    const [first, known] = entriesAt('1-01');
    expect(idsOf(first.steps)).toContain('SCRIPT_SCENE_1_01_PRE');
    expect(idsOf(known.steps)).toContain('SCRIPT_SCENE_1_01_LANDING');
  });

  it('焚かれた芯があるときだけ選ばれる開幕には、供犠の後の項目を加える', () => {
    const entries = entriesAt('2-02');
    expect(entries.map((entry) => entry.label).slice(0, 2)).toEqual(['開幕', '開幕（供犠の後）']);
    expect(idsOf(entries[1].steps)).toEqual(['SCRIPT_SCENE_2_02_INTRO', 'SCRIPT_SCENE_2_02_WICK_ASH', 'SCRIPT_SCENE_2_02_SONG']);
    const lineOf = (index: number) => entriesAt('2-04')[index].steps[0].segments[0].records[0].lines.map((line) => line.text);
    for (const index of [0, 1]) {
      const [plain, ash] = [lineOf(index), lineOf(index + 2)];
      expect(ash).toHaveLength(plain.length);
      expect(ash.filter((text, at) => text !== plain[at])).toEqual(['セルヴィスは燈の中の、焼け縮れた芯に目を留める。何も言わない。']);
    }
    expect(rows.flatMap((row) => row.entries).filter((entry) => entry.label.includes('供犠の後'))).toHaveLength(3);
  });

  it('回帰後の初見の版は、初見とも既知とも違う脚本を選ぶときに限って置く', () => {
    expect(entriesAt('3-04').map((entry) => entry.label)).toEqual(['開幕', '戦闘中（回帰後の初見）', '戦闘中（既知）']);
    expect(idsOf(entriesAt('3-04')[1].steps)).toEqual(['SCRIPT_SCENE_3_04_CUE_REWOUND']);
  });

  it('アクトを続けて読む項目は、開幕・戦闘中・撃破後の順に並ぶ', () => {
    const ids = idsOf(entriesAt('アクト2')[0].steps);
    expect(ids[0]).toBe('SCRIPT_ACT_TITLE_2');
    expect(ids.slice(2, 8)).toEqual(['SCRIPT_SCENE_2_01_CLEAR', 'SCRIPT_SCENE_2_02_INTRO', 'SCRIPT_SCENE_2_02_WICK_LIT', 'SCRIPT_SCENE_2_02_SONG', 'SCRIPT_SCENE_2_02_CUE', 'SCRIPT_ECHO_02']);
    expect(ids.at(-1)).toBe('SCRIPT_SCENE_2_04_CLEAR_UNKNOWN');
  });
});
