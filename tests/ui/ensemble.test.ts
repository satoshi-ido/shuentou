// [M-DATA-AUDIO-CUE]【戦闘の合奏】打楽器のリズム、打弦の旋律、弦の和音、大鐘の譜。

import { describe, expect, it } from 'vitest';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import type { AssetMasterRecord } from '../../src/data/types.js';
import { ACT_RHYTHMS, CHORD_VOICINGS, CORRECTION, DORIAN_CENTS, LEAD_VOICES, phrasesOf, PHRYGIAN_CENTS, SCALE_CENTS, readGains, readScore, scaleOfScene, SCENE_SCORES, SCORE_STEPS, STAND_IN, VOICES } from '../../src/ui/audio/ensemble.js';

const assets: Readonly<Record<string, AssetMasterRecord>> = ASSET_MASTERS;
const rateOfCents = (cents: number): number => 2 ** (cents / 1200);
// 【戦闘の合奏】「重ね方」「動く低音」各シーンで加わる声部と、打を足す声部。
const ADDED: Readonly<Record<string, { readonly added: readonly string[]; readonly thickened: readonly string[] }>> = {
  SCENE_1_02: { added: ['BASS', 'TRUMPET', 'TRUMPET_HIGH', 'STRINGS'], thickened: ['DRUM_HIGH'] },
  SCENE_2_02: { added: ['RATTLE'], thickened: ['DRUM_LOW'] },
  SCENE_2_03: { added: ['BASS', 'STRINGS'], thickened: [] },
  SCENE_2_04: { added: ['CLAPPER', 'RECORDER_HIGH'], thickened: ['DRUM_HIGH', 'RATTLE'] },
  SCENE_3_02: { added: [], thickened: ['DRUM_BASS'] },
  SCENE_3_03: { added: ['HANDBELL'], thickened: ['DRUM_HIGH'] },
  SCENE_3_04: { added: [], thickened: ['DRUM_LOW'] },
  SCENE_3_05: { added: ['BASS', 'STRINGS'], thickened: [] },
  SCENE_3_06: { added: ['ORGAN_HIGH'], thickened: ['DRUM_HIGH'] },
};

describe('[M-DATA-AUDIO-CUE] 戦闘の合奏', () => {
  it('譜は声部ごとに、1拍ごとに | で区切り、句の数×64区切りで書く', () => {
    for (const [sceneId, score] of Object.entries(SCENE_SCORES)) {
      const beats = phrasesOf(sceneId) * 4;
      for (const voice of VOICES) {
        const marks = `[xXo.1-8a-c-${voice === 'STRINGS' ? 'A-H' : voice === 'BASS' ? 'p-u' : ''}]{16}`;
        expect(score[voice], `${sceneId} ${voice}`).toMatch(new RegExp(`^(${marks}\\|){${beats - 1}}${marks}$`));
        // 書いた文字はすべて音になる。
        expect(readScore(voice, score[voice]).filter((rate) => rate !== null), `${sceneId} ${voice}`).toHaveLength(score[voice].replace(/[.|]/g, '').length);
        expect(readScore(voice, score[voice]), `${sceneId} ${voice}`).toHaveLength(SCORE_STEPS * phrasesOf(sceneId));
      }
    }
  });

  it('［重ね方］各アクトの最初の譜を基準とし、シーンごとに前の打を残して表のとおりにパートを足し、旋律はアクトの最後に限る', () => {
    const sounding = (score: (typeof SCENE_SCORES)[string]) =>
      VOICES.filter((voice) => readScore(voice, score[voice]).some((rate) => rate !== null));
    // 1周期の譜を1句ぶんに畳む（2句の譜は、前のシーンから引き継いだ声部が同じ句を繰り返す）。
    const firstPhrase = (line: string) => line.split('|').slice(0, 4).join('|');
    const acts = [['SCENE_1_01', 'SCENE_1_02'], ['SCENE_2_01', 'SCENE_2_02', 'SCENE_2_03', 'SCENE_2_04'], ['SCENE_3_01', 'SCENE_3_02', 'SCENE_3_03', 'SCENE_3_04', 'SCENE_3_05', 'SCENE_3_06']];
    for (const [index, scenes] of acts.entries()) {
      const act = index + 1;
      for (let i = 1; i < scenes.length; i += 1) {
        const prev = SCENE_SCORES[scenes[i - 1]!]!;
        const next = SCENE_SCORES[scenes[i]!]!;
        const before = sounding(prev);
        const added = sounding(next).filter((voice) => !before.includes(voice));
        // 前の打はすべて残す。打を足した声部（鐘の別の線）も1パートと数える。
        const thickened = before.filter((voice) => {
          const was = [...firstPhrase(prev[voice])];
          const now = [...firstPhrase(next[voice])];
          was.forEach((mark, k) => {
            if (mark !== '.') expect([mark, 'X'], `${scenes[i]} ${voice}`).toContain(now[k]); // フィルインで強打にするのは認める
          });
          return now.some((mark, k) => mark !== was[k]);
        });
        const last = i === scenes.length - 1;
        // 旋律（2声部で1パート）はアクトの最後に限る。
        const lead = LEAD_VOICES[act]!;
        const melodic = added.some((voice) => lead.includes(voice));
        expect(melodic, scenes[i]).toBe(last);
        // 旋律は、そのアクトの主導する声部だけが担う。
        const leads = VOICES.filter((voice) => /^(DULCIMER|SHAWM|TRUMPET|RECORDER|ORGAN)/.test(voice) && /[1-8a-c]/.test(next[voice]));
        expect(leads.every((voice) => lead.includes(voice)), scenes[i]).toBe(true);
        expect({ added, thickened }, scenes[i]).toEqual(ADDED[scenes[i]!]);
      }
    }
  });

  it('［重ね方］どのバトルの譜も、打楽器に4区切りの格子から外れた打（シンコペーション）を含む', () => {
    for (const [sceneId, score] of Object.entries(SCENE_SCORES)) {
      const drums = (['DRUM_HIGH', 'DRUM_LOW', 'DRUM_BASS'] as const).map((voice) => score[voice].replace(/\|/g, ''));
      const off = drums.some((line) => [...line].some((mark, k) => mark !== '.' && k % 4 !== 0));
      expect(off, sceneId).toBe(true);
    }
  });

  it('［重ね方］打楽器のパートはアクトごとに異なる線とし、数はシーンの数から和音と旋律の分を除いた数、1番目はシンコペーションを持つ', () => {
    const lines = Object.values(ACT_RHYTHMS).flatMap((parts) => parts.map((part) => part.line));
    expect(new Set(lines).size).toBe(lines.length);
    expect([1, 2, 3, 4, 5].map((act) => ACT_RHYTHMS[act]!.length)).toEqual([0, 1, 4, 6, 8]);
    for (const parts of Object.values(ACT_RHYTHMS)) {
      for (const part of parts) {
        expect(part.line.replace(/\|/g, '')).toMatch(/^[x.]{32}$/);
      }
      if (parts.length >= 4) {
        // act 3 以降は1番目のパートが最初のシーンのシンコペーションを担う。
        expect([...parts[0]!.line.replace(/\|/g, '')].some((mark, k) => mark === 'x' && k % 4 !== 0)).toBe(true);
      }
    }
  });

  it('1周期の句の数は、通常のシーンで1、各アクトの最後のシーンで2、5-10 で4', () => {
    expect(phrasesOf('SCENE_1_01')).toBe(1);
    expect(['SCENE_1_02', 'SCENE_2_04', 'SCENE_3_06', 'SCENE_4_08'].map(phrasesOf)).toEqual([2, 2, 2, 2]);
    expect(phrasesOf('SCENE_5_10')).toBe(4);
  });

  it('音階は D の和声的短音階で、短3度・短6度・導音を持つ。act 2 は D のドリア（長6度・短7度）、act 3 は D のフリギア（短2度・短7度）とする', () => {
    expect(SCALE_CENTS).toEqual([0, 200, 300, 500, 700, 800, 1100]);
    expect(DORIAN_CENTS).toEqual([0, 200, 300, 500, 700, 900, 1000]);
    expect(PHRYGIAN_CENTS).toEqual([0, 100, 300, 500, 700, 800, 1000]);
    expect(['SCENE_1_02', 'SCENE_2_01', 'SCENE_2_04', 'SCENE_3_01'].map(scaleOfScene)).toEqual([SCALE_CENTS, DORIAN_CENTS, DORIAN_CENTS, PHRYGIAN_CENTS]);
    // act 2 の IV は長三和音（G・B・D）。
    const [root, third] = [0, 1].map((tone) => readScore('STRINGS', '4', tone, DORIAN_CENTS)[0] ?? 0);
    expect(root).toBeCloseTo(rateOfCents(500), 6);
    expect(third).toBeCloseTo(rateOfCents(900 - 1200), 6);
  });

  it('打楽器と鐘は x を一打とし、打弦は数字を音階の度数として音の高さへ写す', () => {
    expect(readScore('DRUM_HIGH', 'x.')).toEqual([1, null]);
    const [first, third, seventh, octave] = readScore('DULCIMER', '1378');
    expect(first).toBe(1); // 1度は D
    expect(third).toBeCloseTo(rateOfCents(300), 6); // F（短3度）
    expect(seventh).toBeCloseTo(rateOfCents(1100), 6); // C♯（導音）
    expect(octave).toBeCloseTo(2, 6); // 8 は1オクターブ上の D
  });

  it('和音の声部は根音から音階の音を3度ずつ重ねる（V は導音を含む長三和音）', () => {
    const chordOf = (mark: string): number[] => [0, 1, 2].map((tone) => readScore('STRINGS', mark, tone)[0] ?? 0);
    const [root, third, fifth] = chordOf('5'); // A・C♯・E
    expect(root).toBeCloseTo(rateOfCents(700), 6);
    // A3 より上の音はオクターブ下げて転回する。
    expect(third).toBeCloseTo(rateOfCents(1100 - 1200), 6);
    expect(fifth).toBeCloseTo(rateOfCents(1400 - 1200), 6);
    const [vi, viThird, viFifth] = chordOf('6'); // B♭・D・F
    expect(vi).toBeCloseTo(rateOfCents(800 - 1200), 6);
    expect(viThird).toBeCloseTo(rateOfCents(0), 6);
    expect(viFifth).toBeCloseTo(rateOfCents(300), 6);
  });

  it('［和声の方針］弦の3音は A2〜A3 に収めて隣り合う半音を作らず、低音は act 2 の拍ごとの軸を D–B–A–G–B♭–B♭–A–A と動かす', () => {
    for (const [mark, cents] of Object.entries(CHORD_VOICINGS)) {
      expect(cents.every((value) => value >= -500 && value <= 700), mark).toBe(true);
      expect(Math.min(cents[1] - cents[0], cents[2] - cents[1]), mark).toBeGreaterThanOrEqual(200);
      expect([0, 1, 2].map((tone) => readScore('STRINGS', mark, tone)[0])).toEqual(cents.map(rateOfCents));
    }
    const { BASS, STRINGS } = SCENE_SCORES.SCENE_2_04!;
    const bars = BASS.split('|');
    expect(bars.map((bar) => bar.replace(/^\.+/, '')[0]).join('')).toBe('1654ss55');
    expect(SCENE_SCORES.SCENE_2_03!.BASS).toBe(bars.slice(0, 4).join('|'));
    expect(SCENE_SCORES.SCENE_2_03!.STRINGS).toBe(STRINGS.split('|').slice(0, 4).join('|'));
    // 拍の終わりの音階の外の音は、次の拍の重低音（D）に掛からないよう止める。同じ B♭ を保つ拍だけは延ばす。
    bars.forEach((bar, k) => {
      const last = bar.replace(/\./g, '').at(-1)!;
      if (/[p-t]/.test(last)) expect(bars[(k + 1) % bars.length]!.replace(/^\.+/, '')[0]).toBe(last);
    });
    // 1-02 は前の句を D–C–B♭–A と一段ずつ下ろし、V の後を VI へ外す。
    const act1 = SCENE_SCORES.SCENE_1_02!;
    expect(act1.BASS.split('|').map((bar) => bar.replace(/^\.+/, '')[0]).join('')).toBe('8u656465');
    expect(act1.STRINGS.replace(/[.|]/g, '')).toBe('11456645');
    expect(readScore('BASS', '8u65').map((rate) => Math.round(1200 * Math.log2(rate!)))).toEqual([1200, 1000, 800, 700]);
    expect(readScore('BASS', 'prs')).toEqual([100, 600, 800].map(rateOfCents));
    expect(readScore('RECORDER_HIGH', 'p')).toEqual([null]); // 低音に限る
  });

  it('［act 3 のフリギア］3-06 の低音は軸を D–G–B♭–C–F–G–B♭–A と動かし、各拍の同じ間隔に置く。前の句は 3-05 と同じ', () => {
    const { BASS, STRINGS } = SCENE_SCORES.SCENE_3_06!;
    const bars = BASS.split('|');
    expect(bars.map((bar) => bar.replace(/^\.+/, '')[0]).join('')).toBe('14673465');
    expect(STRINGS.replace(/[.|]/g, '')).toBe('CGEDCGHD');
    expect(SCENE_SCORES.SCENE_3_05!.BASS).toBe(bars.slice(0, 4).join('|'));
    expect(SCENE_SCORES.SCENE_3_05!.STRINGS).toBe(STRINGS.split('|').slice(0, 4).join('|'));
    for (const bar of bars.slice(0, 7)) expect(bar).toMatch(/^(\.\.[1-8]\.){1}\.\.[1-8]\.\.\.[1-8]\.\.\.[1-8q-t][.-]$/);
  });

  it('［定めの旋律］3-06 のオルガンは、最後の拍を除くすべての拍で同じ2か所に8区切りの音を置き、資産から5半音の内で弾く', () => {
    const { ORGAN, ORGAN_HIGH } = SCENE_SCORES.SCENE_3_06!;
    expect(ORGAN).not.toMatch(/[^.|]/);
    const bars = ORGAN_HIGH.split('|');
    for (const bar of bars.slice(0, 7)) expect(bar).toMatch(/^\.{4}[1-4a-c]\.{7}[1-4a-c]\.{3}$/);
    expect(bars[7]).toBe('1.......-.......');
    for (const rate of readScore('ORGAN_HIGH', ORGAN_HIGH, 0, PHRYGIAN_CENTS)) {
      if (rate !== null) expect(Math.abs(1200 * Math.log2(rate))).toBeLessThanOrEqual(500.001);
    }
  });

  it('審査範囲の6シーンと act 3 の6シーンが譜を持ち、声部の鳴らす資産が ENSEMBLE にそろう', () => {
    expect(Object.keys(SCENE_SCORES).sort()).toEqual(['SCENE_1_01', 'SCENE_1_02', 'SCENE_2_01', 'SCENE_2_02', 'SCENE_2_03', 'SCENE_2_04', 'SCENE_3_01', 'SCENE_3_02', 'SCENE_3_03', 'SCENE_3_04', 'SCENE_3_05', 'SCENE_3_06']);
    const variants = Object.values(assets)
      .filter((record) => record.slot === 'BGM' && record.cue === 'ENSEMBLE')
      .map((record) => record.variant)
      .sort();
    expect(variants).toEqual([...VOICES].sort());
    // 資産が無いときの代わりの声部も、資産を持つ。
    for (const standIn of Object.values(STAND_IN)) expect(variants).toContain(standIn);
  });

  it('［強弱］X は強打、o は弱い打、- は無音の一打とする', () => {
    expect(readScore('CLAPPER', 'Xxo.')).toEqual([1, 1, 1, null]);
    const [strong, normal, faint] = readGains('Xxo.');
    expect(strong).toBeGreaterThan(normal!);
    expect(faint).toBeLessThan(normal!);
    expect(readScore('BASS', '1-')).toEqual([1, 1]);
    expect(readGains('1-')).toEqual([1, 0]);
  });

  it('［動く低音］低音は拍の頭を重低音に譲り、アクトの最後のシーンの最後の拍は打楽器を抜いて終わりに間を置く', () => {
    for (const [sceneId, score] of Object.entries(SCENE_SCORES)) {
      expect(score.BASS.split('|').every((bar) => bar.startsWith('.')), sceneId).toBe(true);
    }
    for (const sceneId of ['SCENE_1_02', 'SCENE_2_04', 'SCENE_3_06']) {
      for (const voice of VOICES) expect(SCENE_SCORES[sceneId]![voice].split('|')[7], `${sceneId} ${voice}`).toMatch(/\.{2}$/);
    }
    // 鳴子と拍子木は act 2 に限る。タンバリンはどの譜でも鳴らさない。
    for (const score of Object.values(SCENE_SCORES)) expect(score.TAMBOURINE).not.toMatch(/[xXo]/);
    for (const [sceneId, score] of Object.entries(SCENE_SCORES)) {
      if (!sceneId.startsWith('SCENE_2_')) expect(score.RATTLE + score.CLAPPER, sceneId).not.toMatch(/[xXo]/);
    }
  });

  it('［打楽器とアクトの主題］鳴子は拍の頭を空け、1文字の2打（その区切りと次の区切り）を重ねず、長い振りと短い振りを交互にする', () => {
    expect(CORRECTION.RATTLE?.lengthSec).toBeLessThanOrEqual(0.2);
    for (const sceneId of ['SCENE_2_02', 'SCENE_2_03', 'SCENE_2_04']) {
      for (const bar of SCENE_SCORES[sceneId]!.RATTLE.split('|')) {
        expect(bar, sceneId).toMatch(/^\./);
        expect(bar, sceneId).not.toMatch(/[xXo]{2}|[xXo]$/);
      }
    }
    for (const sceneId of ['SCENE_2_02', 'SCENE_2_03']) {
      for (const bar of SCENE_SCORES[sceneId]!.RATTLE.split('|')) expect(bar, sceneId).toBe('...X.x...x......');
    }
  });

  it('［act 3 の手鐘］手鐘は 3-03 から 3-06 に限り、一打と三打の同じ合図を句ごとに繰り返す', () => {
    const line = '....x...........|................|....x...o...o...|................';
    for (const [sceneId, score] of Object.entries(SCENE_SCORES)) {
      const phrases = Array.from({ length: phrasesOf(sceneId) }, () => line).join('|');
      expect(score.HANDBELL, sceneId).toBe(/^SCENE_3_0[3-6]$/.test(sceneId) ? phrases : phrases.replace(/[xo]/g, '.'));
    }
  });

  it('［祈りの旋律］2-04 のリコーダーは、高い一音の資産から5半音の内で、1拍に1〜2音の長い音だけを吹く', () => {
    const line = SCENE_SCORES.SCENE_2_04!.RECORDER_HIGH;
    for (const rate of readScore('RECORDER_HIGH', line, 0, DORIAN_CENTS)) {
      if (rate !== null) expect(Math.abs(1200 * Math.log2(rate))).toBeLessThanOrEqual(500.001);
    }
    expect(readScore('RECORDER_HIGH', 'a')[0]).toBeCloseTo(rateOfCents(-500), 6); // A4
    for (const bar of line.split('|')) expect(bar.replace(/[.-]/g, '').length).toBeLessThanOrEqual(2);
    // どの音も8区切り（0.8 秒）以上延ばす。
    const marks = line.replace(/\|/g, '');
    const starts = [...marks].flatMap((mark, k) => (mark === '.' ? [] : [k]));
    starts.forEach((at, n) => {
      if (marks[at] !== '-') expect((starts[n + 1] ?? marks.length) - at).toBeGreaterThanOrEqual(8);
    });
  });

  it('［号令の旋律］1-02 のトランペットは、最後の拍を除くすべての拍で同じ高さの3音で呼びかけ、拍の終わりの4区切りを空ける', () => {
    const { TRUMPET, TRUMPET_HIGH } = SCENE_SCORES.SCENE_1_02!;
    for (const [voice, line] of [['TRUMPET', TRUMPET], ['TRUMPET_HIGH', TRUMPET_HIGH]] as const) {
      for (const rate of readScore(voice, line)) {
        if (rate !== null) expect(Math.abs(1200 * Math.log2(rate))).toBeLessThanOrEqual(500.001);
      }
    }
    const high = TRUMPET_HIGH.split('|');
    const bars = TRUMPET.split('|').map((bar, k) => {
      const other = high[k]!;
      // 2声部は一人の奏者が吹くため、同じ区切りで重ならない。
      expect([...bar].every((mark, i) => mark === '.' || other[i] === '.')).toBe(true);
      return [...bar].map((mark, i) => (mark === '.' ? other[i]! : mark)).join('');
    });
    for (const bar of bars.slice(0, 7)) expect(bar).toMatch(/^([1-4a-c])\.-\1-\1-\.[1-4a-c]\.[.a]-\.{4}$/);
    expect(bars[7]).toBe('c...-...........');
  });

  it('［主導する声部］アクトごとに旋律を担う楽器が異なる', () => {
    const instruments = Object.values(LEAD_VOICES).map((voices) => voices[0]);
    expect(new Set(instruments).size).toBe(instruments.length);
  });
});
