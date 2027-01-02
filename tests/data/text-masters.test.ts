// [I-PLAN-TEXT]［必須レコードの存在検査］[M-DATA-STRINGS]・[M-DATA-PAUSE-REASON]・[M-UI-OBJECTIVE]・
// [M-DATA-HELPS] が確定する要求集合と、[M-DATA-ASSETMASTER] の条件付必須を検査する。
// プレースホルダはレコードの存在を満たすが本文の完成を意味しないため、残存件数を別に数える。

import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import mainSource from '../../src/ui/main.ts?raw';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import { HELP_MASTERS } from '../../src/data/generated/help-masters.js';
import { STRING_MASTERS } from '../../src/data/generated/string-masters.js';
import type {
  ActionMasterRecord,
  AssetMasterRecord,
  ContextBundle,
  CreatureMasterRecord,
  EnemyMasterRecord,
  HelpMasterRecord,
  ScriptMasterRecord,
  StringMasterRecord,
} from '../../src/data/types.js';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { CREATURE_MASTERS } from '../../src/data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { HERO_INIT_ACTIONS } from '../../src/data/generated/hero-init.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import { SCRIPT_MASTERS } from '../../src/data/generated/script-masters.js';
import { ART_FILES } from '../../src/ui/assets/art-manifest.js';
import { BUNDLE_KEYS, COMMON_KEYS, isPlaceholderText, resolveHelp, resolveText } from '../../src/ui/text.js';

const strings: Readonly<Record<string, StringMasterRecord>> = STRING_MASTERS;
const helps: Readonly<Record<string, HelpMasterRecord>> = HELP_MASTERS;
const assets: Readonly<Record<string, AssetMasterRecord>> = ASSET_MASTERS;

// [M-DATA-STRINGS] の要求表（string_id と context）。
const REQUIRED_STRINGS: readonly (readonly [string, readonly ContextBundle[]])[] = [
  ['STR_CONFIRM_FORFEIT', []],
  ['STR_CONFIRM_FORFEIT_ROW', ['ATTENDANT']],
  ['STR_INHERIT_NO_IMPROVE', ['ACTION']],
  ['STR_CONFIRM_SACRIFICE', ['ATTENDANT', 'SACRIFICE']],
  ['STR_LOCK_NO_ATTENDANT', []],
  ['STR_CONFIRM_IM_COMMIT', []],
  ['STR_CONFIRM_ROLLBACK_BATTLE', []],
  ['STR_CONFIRM_ROLLBACK_IM', []],
  ['STR_CONFIRM_ROLLBACK_FIRST', []],
  ['STR_REWIND_PENDING', []],
  ['STR_RESULT_WIN', ['ENEMY']],
  ['STR_RESULT_LOSE', ['ENEMY']],
  ['STR_RESULT_RETRY', []],
  ['STR_RESULT_RETRY_FIRST', []],
  ['STR_OBJECTIVE_KALDEN', []],
  ['STR_OBJECTIVE_VOID_LORD', []],
  ['STR_OBJECTIVE_VEIN', []],
  ['STR_RESULT_LOSE_SUICIDE', []],
  ['STR_UNDO_UNAVAILABLE', []],
  ['STR_INHERIT_HP_ADD', ['ATTENDANT']],
  ['STR_INHERIT_VANISH', []],
  ['STR_INHERIT_NEW_SLOT', ['ACTION']],
  ['STR_INHERIT_MERGED', ['ACTION', 'ATTENDANT']],
  ['STR_SACRAMENT_AWAKEN', []],
  ['STR_SACRIFICE_DONE', ['ATTENDANT']],
  ['STR_IM_COMMIT_DONE', []],
  ['STR_CONFIRM_LIFE', ['UNIT']],
  ['STR_CONFIRM_LIFE_EFFECT', ['UNIT']],
  ['STR_CONFIRM_QUIT_BATTLE', []],
  ['STR_CONFIRM_ROLLBACK_IM_ROW', []],
  ['STR_TITLE_RUN_CLOSED', []],
  ['STR_CONFIRM_NEWGAME', []],
  ['STR_CONFIRM_REFILL', []],
  ['STR_CONFIRM_REFILL_ROW', ['ATTENDANT']],
  ['STR_REFILL_SHORT', ['REFILL']],
  ['STR_REFILL_DONE', []],
  ['STR_HELP_FIRST_SIGHT', ['HELP']],
  // [M-UI-HUD]［判定語彙］選択できない理由の説明。
  ['STR_LOCK_NO_PARTNER', []],
  ['STR_LOCK_PARTNER_STARTUP', ['UNIT']],
  ['STR_LOCK_PARTNER_RECOVERY', ['UNIT']],
  // [M-DATA-PAUSE-REASON] 事由文言。
  ['STR_PAUSE_STEP0_READY', []],
  ['STR_PAUSE_ENEMY_START', ['UNIT', 'ACTION', 'PAUSE']],
  ['STR_PAUSE_ENEMY_IMMEDIATE', ['UNIT', 'ACTION']],
  ['STR_PAUSE_WATCH_MET', ['UNIT', 'ACTION', 'PAUSE']],
  ['STR_PAUSE_WATCH_RISK', ['UNIT', 'ACTION', 'PAUSE']],
  ['STR_PAUSE_RISK_BY', ['UNIT', 'ACTION']],
  ['STR_PAUSE_RISK_BY_MANY', ['UNIT', 'ACTION']],
  ['STR_PAUSE_WATCH_STUN', ['UNIT', 'ACTION']],
  ['STR_PAUSE_AWAIT_LOST', ['UNIT', 'ACTION']],
  ['STR_PAUSE_AWAIT_BARRED', ['UNIT', 'ACTION']],
  ['STR_PAUSE_AWAIT_READY', ['UNIT', 'ACTION']],
  ['STR_PAUSE_MANUAL', []],
  // [M-DATA-PAUSE-REASON]［監視条件ラベル］
  ['STR_WATCH_STUN', []],
  ['STR_WATCH_HIT_FRONT', []],
  ['STR_WATCH_HIT_BACK', []],
  ['STR_WATCH_HIT_BOTH', []],
  ['STR_WATCH_EVADE_FRONT', []],
  ['STR_WATCH_EVADE_BACK', []],
  ['STR_WATCH_NA', []],
  ['STR_WATCH_IDLE', []],
];

// [M-DATA-HELPS] の要求表（help_id と unlock_key・category）。
const REQUIRED_HELPS: readonly (readonly [string, string | null, HelpMasterRecord['category']])[] = [
  ['HELP_RUSH', null, 'ACTION'],
  ['HELP_SUMMON', null, 'ACTION'],
  ['HELP_STRIP_VP', null, 'RESOURCE'],
  ['HELP_STRIP_PP', null, 'RESOURCE'],
  ['HELP_STRIP_AP', null, 'RESOURCE'],
  ['HELP_INTERFERE', null, 'ACTION'],
  ['HELP_BUFF', 'BUFF_COST_HP', 'ACTION'],
  ['HELP_SLIP', 'SLIP', 'ACTION'],
  ['HELP_COPY', 'COPY', 'ACTION'],
  ['HELP_SEAL', 'SEAL', 'ACTION'],
  ['HELP_DEBUFF', 'DEBUFF_STEP_RECOVERY', 'ACTION'],
  ['HELP_RESOURCE_HP', null, 'RESOURCE'],
  ['HELP_RESOURCE_VP', null, 'RESOURCE'],
  ['HELP_RESOURCE_PP', null, 'RESOURCE'],
  ['HELP_RESOURCE_AP', null, 'RESOURCE'],
  ['HELP_STEP_THOUGHT', null, 'STEP'],
  ['HELP_STEP_STARTUP', null, 'STEP'],
  ['HELP_STEP_RECOVERY', null, 'STEP'],
  ['HELP_DEFENSE', null, 'STEP'],
  ['HELP_FIELD', null, 'ACTION'],
  ['HELP_SYSTEM_FLAGS', null, 'ACTION'],
  ['HELP_INHERIT', null, 'PROGRESS'],
  ['HELP_SACRIFICE', null, 'PROGRESS'],
  ['HELP_CONTROLS', null, 'UI'],
  ['HELP_WATCH', null, 'UI'],
  ['HELP_TIMELINE', null, 'UI'],
  ['HELP_REWIND', null, 'UI'],
  ['HELP_STUN', null, 'STEP'],
  ['HELP_PURIFY_STRIP', null, 'ACTION'],
  ['HELP_ROOT_MARTIAL', null, 'ACTION'],
];

// [M-DATA-HELPS] の表の title（自動提示と、自動提示しない機構の辞典専用の表）。
const HELP_TITLES: Readonly<Record<string, string>> = {
  HELP_RUSH: '急襲',
  HELP_SUMMON: '召喚と仮身',
  HELP_STRIP_VP: '気を削る打撃',
  HELP_STRIP_PP: '力を削る打撃',
  HELP_STRIP_AP: '壁を削る打撃',
  HELP_INTERFERE: '斥け・招き',
  HELP_BUFF: '付与',
  HELP_DEBUFF: '減衰',
  HELP_SLIP: '灼け',
  HELP_COPY: '写し取り',
  HELP_SEAL: '封印',
};

describe('[M-DATA-STRINGS] システム文言の必須レコード', () => {
  it.each(REQUIRED_STRINGS)('%s が存在し、要求文脈束が一致する', (stringId, context) => {
    const record = strings[stringId];
    expect(record, stringId).toBeDefined();
    expect([...record.context].sort()).toEqual([...context].sort());
  });

  it('［見出しとボタン名］確認ダイアログは _HEAD / _BTN を別レコードで持つ', () => {
    for (const stringId of Object.keys(strings)) {
      if (!stringId.startsWith('STR_CONFIRM_') || stringId.endsWith('_HEAD') || stringId.endsWith('_BTN') || stringId.endsWith('_ROW')) {
        continue;
      }
      expect(strings[`${stringId}_HEAD`], `${stringId}_HEAD`).toBeDefined();
      expect(strings[`${stringId}_BTN`], `${stringId}_BTN`).toBeDefined();
    }
  });

  it('string_id は STR_ を接頭とし、大文字ASCII・数字・アンダースコアのみからなる', () => {
    for (const stringId of Object.keys(strings)) {
      expect(stringId).toMatch(/^STR_[A-Z0-9_]+$/);
    }
  });
});

describe('[M-DATA-HELPS] 必須解説レコード', () => {
  it.each(REQUIRED_HELPS)('%s が存在し、初出キーと分類が一致する', (helpId, unlockKey, category) => {
    const record = helps[helpId];
    expect(record, helpId).toBeDefined();
    expect(record.unlock_key).toBe(unlockKey);
    expect(record.category).toBe(category);
  });

  it('表示順は同一分類内で1から連続する', () => {
    const byCategory: Record<string, number[]> = {};
    for (const record of Object.values(helps)) {
      byCategory[record.category] = [...(byCategory[record.category] ?? []), record.order];
    }
    for (const orders of Object.values(byCategory)) {
      expect([...orders].sort((a, b) => a - b)).toEqual(orders.map((_value, index) => index + 1));
    }
  });
});

describe('[M-DATA-ASSETMASTER] 表示アセットマスタ', () => {
  it('owner_id は HERO・GLOBAL のとき Null、それ以外は非Null', () => {
    for (const record of Object.values(assets)) {
      const ownerless = record.owner_kind === 'HERO' || record.owner_kind === 'GLOBAL';
      expect(record.owner_id === null, record.asset_id).toBe(ownerless);
    }
  });

  it('cue は slot が BGM・SE のとき非Null、それ以外は Null', () => {
    for (const record of Object.values(assets)) {
      const audio = record.slot === 'BGM' || record.slot === 'SE';
      expect(record.cue !== null, record.asset_id).toBe(audio);
    }
  });

  it('[M-DATA-AUDIO-CUE] の各発火契機に対応するアセットを持つ', () => {
    const cues = Object.values(assets).map((record) => record.cue);
    for (const cue of ['PULSE', 'ENSEMBLE', 'CALM', 'INTERMISSION', 'ACTION_TRIGGER', 'HIT', 'MISS', 'UNIT_DESTROY', 'WATCH_PAUSE', 'UI_CONFIRM', 'UI_CANCEL', 'INHERIT', 'SACRIFICE', 'RECRUIT', 'STUN_BREAK', 'VICTORY', 'DEFEAT', 'SWORD_DRAW', 'SWORD_SHEATHE']) {
      expect(cues, cue).toContain(cue);
    }
  });

  it('系統アイコンは5種（心気・武技・体勢・召喚・隊列交代）を備える', () => {
    const icons = Object.values(assets).filter((record) => record.slot === 'ICON');
    expect(icons).toHaveLength(5);
  });

  // ［差分の選択］同じ所有者・スロットには基準の画（variant が Null）が高々1件あり、差分の名は UPPER_SNAKE。
  it('差分の名は UPPER_SNAKE で、同じ所有者・スロットの基準の画は高々1件である', () => {
    const bases: Record<string, number> = {};
    for (const record of Object.values(assets)) {
      const variant = record.variant ?? null;
      if (variant !== null) {
        expect(variant, record.asset_id).toMatch(/^[A-Z][A-Z0-9_]*$/);
        continue;
      }
      const key = `${record.owner_kind}/${record.owner_id}/${record.slot}/${record.cue}`;
      bases[key] = (bases[key] ?? 0) + 1;
    }
    expect(Object.entries(bases).filter(([, count]) => count > 1)).toEqual([]);
  });

  // [S-SCRIPT-SCHEMA]「背景」脚本の行が指す背景は BACKGROUND スロットのレコードである。
  it('脚本の行の background は BACKGROUND スロットの asset_id を指す', () => {
    const scriptRecords: Readonly<Record<string, ScriptMasterRecord>> = SCRIPT_MASTERS;
    for (const record of Object.values(scriptRecords)) {
      for (const line of record.lines) {
        if ((line.background ?? null) !== null) {
          expect(assets[line.background ?? '']?.slot, record.script_id).toBe('BACKGROUND');
        }
      }
    }
  });

  // [I-PLAN-ASSETS]【実体の投入】実体の目録（art/manifest.js が生成）は、置き場所のファイルの一覧と一致する。
  it('実体の目録は src/ui/public/art/ のファイルの一覧と一致する', () => {
    const root = new URL('../../src/ui/public/', import.meta.url);
    const list = (dir: string): string[] =>
      existsSync(new URL(dir, root))
        ? readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((entry) =>
            entry.isDirectory() ? list(`${dir}${entry.name}/`) : [`${dir}${entry.name}`],
          )
        : [];
    expect([...ART_FILES].sort()).toEqual(list('art/').sort());
  });

  // [I-PLAN-ASSETS]【実体の投入】実体の置き場所（src/ui/public/）に、レコードの指す画が揃っているかを数える。
  // 揃うまでは件数を出力するのみとし、M9 の受け入れ（[I-PLAN-SUBMISSION]【M9 の受け入れ線】4）で0件を確かめる。
  it('立ち絵と背景の実体の残存件数を数える', () => {
    const art = Object.values(assets).filter((record) => record.path.startsWith('art/'));
    const missing = art.filter((record) => !existsSync(new URL(`../../src/ui/public/${record.path}`, import.meta.url)));
    console.log(`表示アセットの実体：${art.length - missing.length} / ${art.length}（未投入 ${missing.length}）`);
    expect(art.length).toBeGreaterThan(0);
  });
});

describe('[I-PLAN-TEXT] プレースホルダの残存件数', () => {
  it('本文が未執筆のレコードを数える（存在検査とは別に、執筆の進行を測る）', () => {
    const pendingStrings = Object.values(strings).filter((record) => isPlaceholderText(record.string_id, record.text));
    const pendingHelps = Object.values(helps).filter((record) => isPlaceholderText(record.help_id, record.body));
    // 文言マスタ・解説マスタは全件を執筆済みである（[I-PLAN-SUBMISSION] M9 の受け入れ線の3）。
    expect(pendingStrings.map((record) => record.string_id)).toEqual([]);
    expect(pendingHelps.map((record) => record.help_id)).toEqual([]);
    expect(Object.values(helps).filter((record) => isPlaceholderText(`${record.help_id}_TITLE`, record.title))).toEqual([]);
  });
});

describe('[M-STATE-ACTIONMASTER] 効果説明', () => {
  it('全アクションが効果説明を持ち、未執筆はプレースホルダ書式に従う（[I-PLAN-TEXT]）', () => {
    const records = Object.values(ACTION_MASTERS);
    expect(records.length).toBeGreaterThan(0);
    for (const record of records) {
      const description = record.description ?? '';
      expect(description).not.toBe('');
      // 角括弧で始まるのはプレースホルダに限る。
      expect(!description.startsWith('[') || isPlaceholderText(record.class_id, description)).toBe(true);
      // 数値は表示時に実効値から生成するため、本文に数字を書かない。
      if (!isPlaceholderText(record.class_id, description)) {
        expect(description).not.toMatch(/[0-9０-９]/u);
        // ［効果説明の書き方］使用回数はカードの数値で示すため、文では触れない。
        expect(description).not.toMatch(/一度きり|一度ずつ|一度だけ|回数|何度でも|尽きること/u);
      }
    }
  });

  // [I-PLAN-SUBMISSION]【M9 の受け入れ線】3：審査範囲（1-01〜2-04）に現れるアクションの残存0件。
  // 主人公の初期所持・隊列交代・各シーンの敵マスターの所持・その召喚が呼ぶクリーチャーの所持を対象とする。
  // 従者はアクションを持たず、継承は倒した敵の所持から選ぶため、敵マスターの所持に含まれる。
  it('審査範囲に現れるアクションはすべて執筆済みである', () => {
    const actions: Readonly<Record<string, ActionMasterRecord>> = ACTION_MASTERS;
    const creatures: Readonly<Record<string, CreatureMasterRecord>> = CREATURE_MASTERS;
    const enemies: Readonly<Record<string, EnemyMasterRecord>> = ENEMY_MASTERS;
    const ids = new Set<string>([...HERO_INIT_ACTIONS, 'ACT_SWAP_SINGLE']);
    for (const scene of Object.values(SCENE_MASTERS).filter((record) => record.order <= 6)) {
      for (const classId of enemies[scene.enemy_id]?.acts ?? []) {
        ids.add(classId);
      }
    }
    for (const classId of [...ids]) {
      const summonId = actions[classId]?.params.summon_id ?? null;
      for (const creatureAct of summonId === null ? [] : (creatures[summonId]?.acts ?? [])) {
        ids.add(creatureAct);
      }
    }
    const pending = [...ids].filter((classId) => {
      const record = actions[classId];
      return record === undefined || isPlaceholderText(classId, record.description ?? '');
    });
    expect(ids.size).toBeGreaterThan(50);
    expect(pending).toEqual([]);
  });
});

// [M-DATA-STRINGMASTER]［束の供給義務］context が列挙する束は、解決の時点で供給されていなければならない。
// 入口（src/ui/main.ts）が共通キーのみで解決している文言IDを走査し、束を要する文言が混じっていないか検査する。
describe('[M-DATA-INTERP]［束の供給元］共通キーのみの解決', () => {
  const source = mainSource;

  it('resolveString に渡す文言は文脈束を要しない', () => {
    const ids = [...source.matchAll(/resolveString\('(STR_[A-Z0-9_]+)'\)/g)].map((matched) => matched[1] ?? '');
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(strings[id], id).toBeDefined();
      expect(strings[id]?.context ?? [], id).toEqual([]);
    }
  });

  it('確認ダイアログの見出しと決定ボタン名は文脈束を要しない（[M-DATA-STRINGS]［見出しとボタン名］）', () => {
    const bases = [...source.matchAll(/openConfirm\(\s*'(STR_[A-Z0-9_]+)'/g)].map((matched) => matched[1] ?? '');
    const conditional = [...source.matchAll(/\? '(STR_[A-Z0-9_]+)' : '(STR_[A-Z0-9_]+)'/g)].flatMap((matched) => [matched[1] ?? '', matched[2] ?? '']);
    const ids = [...new Set([...bases, ...conditional])].filter((id) => id.startsWith('STR_CONFIRM_'));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      for (const suffix of ['_HEAD', '_BTN']) {
        const record = strings[`${id}${suffix}`];
        expect(record, `${id}${suffix}`).toBeDefined();
        expect(record?.context ?? [], `${id}${suffix}`).toEqual([]);
      }
    }
  });
});

// [M-DATA-INTERP] 未定義キーはオーサリングエラーとして棄却する。各文言は context が列挙する束と共通キーで解決でき、
// 解説の title / body は共通キーのみで解決できる。
describe('[M-DATA-INTERP] 執筆した本文の補間キー', () => {
  const dummy = (keys: readonly string[]): Record<string, string> => Object.fromEntries(keys.map((key) => [key, 'x']));

  it('文言は context の束と共通キーで解決できる', () => {
    for (const record of Object.values(strings)) {
      const bundles = Object.fromEntries(record.context.map((bundle) => [bundle, dummy(BUNDLE_KEYS[bundle])]));
      expect(() => resolveText(record, { common: dummy(COMMON_KEYS), bundles }), record.string_id).not.toThrow();
    }
  });

  it('解説は共通キーのみで解決でき、機構キーを持つものの title は [M-DATA-HELPS] に一致する', () => {
    for (const record of Object.values(helps)) {
      expect(() => resolveHelp(record, dummy(COMMON_KEYS)), record.help_id).not.toThrow();
    }
    for (const [helpId, title] of Object.entries(HELP_TITLES)) {
      expect(helps[helpId]?.title).toBe(title);
    }
  });

  // [M-DATA-INTERP]［ランの開始前］辞典はタイトルからも開くため、解説はランに依存しないキーだけで解決できる。
  it('解説はランの開始前に供給できる共通キー（HeroName）だけで解決できる', () => {
    for (const record of Object.values(helps)) {
      expect(() => resolveHelp(record, { HeroName: 'セイン' }), record.help_id).not.toThrow();
    }
  });
});
