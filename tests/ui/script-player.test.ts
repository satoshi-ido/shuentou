// [M-UI-SCRIPT] 脚本の提示の進行（文字送り・入力待ち・頁の積み直し・飛ばす）と、
// [S-SCRIPT-TRIGGER]【バトル中の契機】の成立判定・再生済みの管理。

import { describe, expect, it } from 'vitest';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import { SCRIPT_MASTERS } from '../../src/data/generated/script-masters.js';
import type { AssetMasterRecord, ScriptLineRecord, ScriptMasterRecord } from '../../src/data/types.js';
import { assetUrl, pickAsset } from '../../src/ui/assets/resolve.js';
import { BattleCueTracker, cueSatisfied } from '../../src/ui/script-cues.js';
import { ScriptPlayer } from '../../src/ui/script-player.js';
import { createDuel, findUnit } from '../ai/fixtures.js';

const scripts: Readonly<Record<string, ScriptMasterRecord>> = SCRIPT_MASTERS;

const line = (text: string, speaker: string | null = null, directives: ScriptLineRecord['directives'] = ['WAIT_INPUT']): ScriptLineRecord => ({
  speaker,
  text,
  directives,
});

function record(scriptId: string, lines: ScriptLineRecord[]): ScriptMasterRecord {
  return {
    script_id: scriptId,
    trigger: 'SCENE_INTRO',
    anchor: 'SCENE_1_01',
    order: 1,
    branch_group: null,
    condition: null,
    replay_on_rollback: true,
    lines,
  };
}

describe('[M-UI-SCRIPT]「場面の人物」', () => {
  const seated = [{ asset_id: 'ASSET_SEATED', x: 490, y: 415 }];
  const seen = (player: ScriptPlayer): [number, number, boolean][] => {
    const rows: [number, number, boolean][] = [];
    while (!player.done) {
      player.tick('INSTANT');
      const { figures, staged, lowered } = player.view();
      rows.push([figures.length, staged.length, lowered]);
      player.click();
    }
    return rows;
  };

  it('立ち絵とは独立に、省略した行は直前を保ち、空配列で消す。一行でもあれば、すべての行を足元より下に積む', () => {
    const lines = [line('一'), { ...line('二'), staged: seated }, { ...line('三'), figures: ['ASSET_A'] }, { ...line('四'), staged: [] }];
    expect(seen(new ScriptPlayer([{ records: [record('A', lines)], lantern: false }]))).toEqual([
      [0, 0, true],
      [0, 1, true],
      [1, 1, true],
      [1, 0, true],
    ]);
  });

  it('勝利の後の脚本では、置いた行だけを足元より下に積む', () => {
    const lines = [line('一'), { ...line('二'), staged: seated }];
    expect(seen(new ScriptPlayer([{ records: [record('A', lines)], lantern: false }], false, () => false))).toEqual([
      [0, 0, false],
      [0, 1, true],
    ]);
  });

  it('残響でも、記憶の中の人物を置く。立ち絵は描かない', () => {
    const lines = [line('一'), { ...line('二'), figures: ['ASSET_A'], staged: seated }];
    expect(seen(new ScriptPlayer([{ records: [record('A', lines)], lantern: true }]))).toEqual([
      [0, 0, true],
      [0, 1, true],
    ]);
  });
});

describe('[S-SCENE-1-02] 撃破後（縁の話を聞いた道行き）', () => {
  it('巡礼小屋の続きのレコードは、小屋の背景から始まる', () => {
    expect(scripts.SCRIPT_SCENE_1_02_CLEAR_PILGRIM_KNOWN.lines[0]?.background).toBe('ASSET_BG_1_02_PILGRIM');
  });
});

describe('[S-LOOK-SEIN]「差分 SHEATHED」', () => {
  const heroOf = (entry: ScriptLineRecord): string | undefined => entry.figures?.find((id) => /^ASSET_HERO_STANDING/.test(id));

  it('アクト1〜3の開幕では、どの行でも剣を納めている（読み終えた後に抜く）', () => {
    for (const sceneId of ['SCENE_1_01', 'SCENE_1_02', 'SCENE_2_01', 'SCENE_2_02', 'SCENE_2_03', 'SCENE_2_04', 'SCENE_3_01', 'SCENE_3_02', 'SCENE_3_03', 'SCENE_3_04', 'SCENE_3_05', 'SCENE_3_06']) {
      const records = Object.values(scripts).filter((entry) => entry.trigger === 'SCENE_INTRO' && entry.anchor === sceneId);
      const heroes = records.flatMap((entry) => entry.lines.flatMap((row) => heroOf(row) ?? []));
      expect(heroes.length, sceneId).toBeGreaterThan(0);
      for (const hero of heroes) {
        expect(hero.endsWith('_SHEATHED'), `${sceneId} ${hero}`).toBe(true);
      }
    }
  });

  it('納めた姿は、盤面の画の選択に現れない', () => {
    const assets: Readonly<Record<string, AssetMasterRecord>> = ASSET_MASTERS;
    for (const [act, id] of [[1, 'ASSET_HERO_STANDING'], [2, 'ASSET_HERO_STANDING_COAT_ACT2'], [3, 'ASSET_HERO_STANDING_COAT_ACT3']] as const) {
      expect(pickAsset(assets, 'HERO', null, 'STANDING', (condition) => condition === `ActNumber == ${act}`)?.asset_id).toBe(id);
      expect(assetUrl(assets[`${id}_SHEATHED`] ?? null)).not.toBeNull();
    }
  });
});

describe('[M-UI-SCRIPT]「勝利の後の二人」', () => {
  it('二人を描く行は足元より下に積み、別の場所へ移ったら中央に積み直す', () => {
    const here = line('ドルンが倒れる。');
    const away = { ...line('山道を下りはじめる。'), background: 'AWAY' };
    const player = new ScriptPlayer([{ records: [record('A', [here, away])], lantern: false }], false, (background) => background !== 'AWAY');
    expect(player.view().lowered).toBe(true);
    player.click(); // 行の全体を示す
    player.click(); // 次の行へ
    expect(player.view().lowered).toBe(false);
    expect(player.view().lines).toHaveLength(1); // 前の場所の行を残さない
  });

  it('物を見せる背景の行は、人物を描かなくても本文を足元より下に積む', () => {
    const lines = [{ ...line('暗い地。'), background: 'DARK' }, { ...line('台帳。'), background: 'OBJECT' }];
    const segments = [{ records: [record('A', lines)], lantern: true }];
    const player = new ScriptPlayer(segments, false, () => false, (background) => background === 'OBJECT');
    expect(player.view().lowered).toBe(false);
    player.click(); // 行の全体を示す
    player.click(); // 次の行へ
    expect(player.view().lowered).toBe(true);
    const below = Object.values(ASSET_MASTERS as Readonly<Record<string, AssetMasterRecord>>)
      .filter((record) => record.text_below === true)
      .map((record) => record.asset_id);
    expect(below.sort()).toEqual(['ASSET_BG_1_01_IGNITE', 'ASSET_BG_2_04_SKETCH', 'ASSET_BG_3_01_LEDGER', 'ASSET_BG_3_03_ECHO']);
  });

  it('撃破後の別の場所の画は elsewhere を持ち、同じ広場の画は持たない', () => {
    const assets: Readonly<Record<string, AssetMasterRecord>> = ASSET_MASTERS;
    for (const id of ['ASSET_BG_1_02_AFTER', 'ASSET_BG_1_02_PILGRIM', 'ASSET_BG_2_04_AFTER_UNKNOWN']) {
      expect(assets[id]?.elsewhere).toBe(true);
    }
    expect(assets.ASSET_BG_2_04_AFTER?.elsewhere).toBeUndefined();
  });
});

describe('[M-UI-SCRIPT]［戦闘中の提示］', () => {
  it('盤面に重ねる提示は、立ち絵が無くても本文を足元の線より下に積む', () => {
    const segments = [{ records: [record('A', [line('灰が降る。')])], lantern: false }];
    expect(new ScriptPlayer(segments, true).view()).toMatchObject({ overBattle: true, lowered: true });
    expect(new ScriptPlayer(segments).view()).toMatchObject({ overBattle: false, lowered: false });
  });

  it('BATTLE_CUE のレコードは背景と立ち絵を指定しない', () => {
    const cues = Object.values(scripts).filter((script) => script.trigger === 'BATTLE_CUE');
    expect(cues.length).toBeGreaterThan(0);
    for (const shown of cues.flatMap((script) => script.lines)) {
      expect(shown.background ?? null).toBeNull();
      expect(shown.figures ?? null).toBeNull();
    }
  });
});

describe('[M-UI-SCRIPT]【文字送り】', () => {
  it('テキスト送り速度に従って1文字ずつ現れ、途中のクリックで行の全体を示す', () => {
    const player = new ScriptPlayer([{ records: [record('A', [line('灰が降る。')])], lantern: false }]);
    player.tick('NORMAL');
    expect(player.view().lines[0]?.text).toBe('灰');
    player.click();
    expect(player.view().lines[0]).toEqual({ speaker: null, text: '灰が降る。', complete: true });
    expect(player.view().waiting).toBe(true);
    player.click();
    expect(player.done).toBe(true);
  });

  it('INSTANT は行の全体を一度に示し、WAIT_INPUT を持たない行は現れ終えたら次へ進む', () => {
    const player = new ScriptPlayer([
      { records: [record('A', [line('一行目', null, []), line('二行目')])], lantern: false },
    ]);
    player.tick('INSTANT');
    expect(player.view().lines.map((shown) => shown.text)).toEqual(['一行目', '']);
    player.tick('INSTANT');
    expect(player.view().lines.map((shown) => shown.text)).toEqual(['一行目', '二行目']);
    expect(player.view().waiting).toBe(true);
  });

  it('SLOW は3フレームに1文字、FAST は1フレームに3文字', () => {
    const slow = new ScriptPlayer([{ records: [record('A', [line('あいうえお')])], lantern: false }]);
    slow.tick('SLOW');
    slow.tick('SLOW');
    expect(slow.view().lines[0]?.text).toBe('');
    slow.tick('SLOW');
    expect(slow.view().lines[0]?.text).toBe('あ');
    const fast = new ScriptPlayer([{ records: [record('A', [line('あいうえお')])], lantern: false }]);
    fast.tick('FAST');
    expect(fast.view().lines[0]?.text).toBe('あいう');
  });
});

describe('[M-UI-SCRIPT]【画面の構成】', () => {
  it('行は積み、レコードが替わると積み直す', () => {
    const player = new ScriptPlayer([
      { records: [record('A', [line('一'), line('二')]), record('B', [line('三')])], lantern: false },
    ]);
    player.tick('INSTANT');
    player.click();
    player.tick('INSTANT');
    expect(player.view().lines.map((shown) => shown.text)).toEqual(['一', '二']);
    player.click();
    player.tick('INSTANT');
    expect(player.view().lines.map((shown) => shown.text)).toEqual(['三']);
  });

  it('アクト表題カードの行は表題として示す', () => {
    const player = new ScriptPlayer([{ records: [scripts.SCRIPT_ACT_TITLE_1 as ScriptMasterRecord], lantern: false }]);
    expect(player.view().titleCard).toBe('第一幕　灰の村');
    expect(player.view().fadeIn).toBe(true);
  });

  it('燈の中の声は組ごとに示し分ける', () => {
    const player = new ScriptPlayer([
      { records: [record('A', [line('地の文')])], lantern: false },
      { records: [record('B', [line('……あったかい。', 'リナ')])], lantern: true },
    ]);
    expect(player.view().lantern).toBe(false);
    player.tick('INSTANT');
    player.click();
    expect(player.view().lantern).toBe(true);
  });
});

describe('[S-SCRIPT-SCHEMA]「背景」', () => {
  it('省略した行は直前の背景を保ち、レコードの最初の行で省略すると既定（Null）に戻る', () => {
    const player = new ScriptPlayer([
      {
        records: [
          record('SCRIPT_A', [{ ...line('一'), background: 'ASSET_BG_X' }, line('二'), { ...line('三'), background: 'ASSET_BG_Y' }]),
          record('SCRIPT_B', [line('四')]),
        ],
        lantern: false,
      },
    ]);
    const seen: (string | null)[] = [];
    while (!player.done) {
      player.tick('INSTANT');
      seen.push(player.view().background);
      player.click();
    }
    expect(seen).toEqual(['ASSET_BG_X', 'ASSET_BG_X', 'ASSET_BG_Y', null]);
  });
});

describe('[S-SCRIPT-SCHEMA]「立ち絵」', () => {
  it('非Nullの行で差し替え、省略した行は直前を保ち、レコードの最初の行で省略すると描かない。燈の中の声では描かない', () => {
    const player = new ScriptPlayer([
      {
        records: [
          record('SCRIPT_A', [line('一'), { ...line('二'), figures: ['ASSET_A', 'ASSET_B'] }, line('三'), { ...line('四'), figures: [] }]),
          record('SCRIPT_B', [line('五')]),
        ],
        lantern: false,
      },
      { records: [record('SCRIPT_C', [{ ...line('六'), figures: ['ASSET_A'] }])], lantern: true },
    ]);
    const seen: (readonly string[])[] = [];
    while (!player.done) {
      player.tick('INSTANT');
      seen.push(player.view().figures);
      player.click();
    }
    expect(seen).toEqual([[], ['ASSET_A', 'ASSET_B'], ['ASSET_A', 'ASSET_B'], [], [], []]);
  });
});

describe('[M-UI-SCRIPT]【画面の構成】「本文の位置」', () => {
  const pageSizes = (player: ScriptPlayer): number[] => {
    const sizes: number[] = [];
    while (!player.done) {
      player.tick('INSTANT');
      sizes.push(player.view().lines.length);
      player.click();
    }
    return sizes;
  };
  const texts = ['一', '二', '三', '四', '五', '六', '七', '八'];

  it('いずれかの行に立ち絵がある提示は、すべての行で下に積み、1頁を6行までとする', () => {
    const player = new ScriptPlayer([
      { records: [record('A', texts.map((text, i) => (i === 7 ? { ...line(text), figures: ['ASSET_A'] } : line(text))))], lantern: false },
    ]);
    expect(player.view().lowered).toBe(true);
    expect(pageSizes(player)).toEqual([1, 2, 3, 4, 5, 6, 1, 2]);
  });

  it('立ち絵が一つも無い提示は中央に積み、1頁を9行までとする', () => {
    const player = new ScriptPlayer([{ records: [record('A', texts.map((text) => line(text)))], lantern: false }]);
    expect(player.view().lowered).toBe(false);
    expect(pageSizes(player)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('[M-UI-SCRIPT]【飛ばす】', () => {
  it('残りを示さずに終え、飛ばした行の音と進行に関わる演出指示だけを返す', () => {
    const player = new ScriptPlayer([
      {
        records: [record('A', [line('一'), line('二', null, ['FADE_OUT', 'SILENCE', 'WAIT_INPUT']), line('三')])],
        lantern: false,
      },
    ]);
    expect(player.skip()).toEqual(['SILENCE']);
    expect(player.done).toBe(true);
  });
});

describe('[S-SCRIPT-TRIGGER]【バトル中の契機】', () => {
  it('ENEMY_FIRST_ACT は敵マスターの直前アクション記憶、ENEMY_HP_HALF は最大HPの半分以下で成立する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [], enemyMaxHp: 40, enemyActs: [] });
    const enemy = findUnit(state, 'FOE', 'MASTER');
    expect(cueSatisfied(state, 'ENEMY_FIRST_ACT')).toBe(enemy.last_act !== null);
    enemy.hp = Math.floor(enemy.max_hp / 2) + 1;
    expect(cueSatisfied(state, 'ENEMY_HP_HALF')).toBe(false);
    enemy.hp = Math.floor(enemy.max_hp / 2);
    expect(cueSatisfied(state, 'ENEMY_HP_HALF')).toBe(true);
  });

  it('1回のバトルに1度だけ再生し、巻き戻した先より後に再生したものは再び再生する', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [], enemyMaxHp: 40, enemyActs: [] });
    const enemy = findUnit(state, 'FOE', 'MASTER');
    enemy.hp = 0;
    state.step = 40;
    const tracker = new BattleCueTracker();
    expect(tracker.take(state, 'SCENE_1_02', scripts)).toEqual(['SCENE_1_02:ENEMY_HP_HALF']);
    expect(tracker.take(state, 'SCENE_1_02', scripts)).toEqual([]);
    tracker.rewindTo(40);
    expect(tracker.take(state, 'SCENE_1_02', scripts)).toEqual([]);
    tracker.rewindTo(39);
    expect(tracker.take(state, 'SCENE_1_02', scripts)).toEqual(['SCENE_1_02:ENEMY_HP_HALF']);
    tracker.reset();
    expect(tracker.take(state, 'SCENE_1_02', scripts)).toEqual(['SCENE_1_02:ENEMY_HP_HALF']);
  });
});
