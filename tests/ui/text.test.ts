// [M-DATA-INTERP] 文字列補間と、[M-DATA-PAUSE-REASON] 事由文言の解決。

import { watchHint } from '../../src/ui/format.js';
import { describe, expect, it } from 'vitest';
import { HELP_MASTERS } from '../../src/data/generated/help-masters.js';
import { STRING_MASTERS } from '../../src/data/generated/string-masters.js';
import type { StringMasterRecord } from '../../src/data/types.js';
import { createStringTable, resolveHelp, resolveText } from '../../src/ui/text.js';
import { PAUSE_REASON_STRING_ID, pauseReasonText, WATCH_LABEL_STRING_ID } from '../../src/ui/view/pause-text.js';
import { createDuel, findUnit, makeAction, martialAction, setStartup } from '../ai/fixtures.js';

const record = (text: string, context: StringMasterRecord['context'] = []): StringMasterRecord => ({
  string_id: 'STR_TEST',
  text,
  context,
});

describe('[M-DATA-INTERP] 文字列補間', () => {
  it('共通キーと文脈キーを差し込む', () => {
    const resolved = resolveText(record('{HeroName} は {AttendantName} を供犠した（残り {PartyCountAfter} 名）', ['ATTENDANT', 'SACRIFICE']), {
      common: { HeroName: 'セイン' },
      bundles: { ATTENDANT: { AttendantName: 'アルマ' }, SACRIFICE: { PartyCountAfter: 0 } },
    });
    expect(resolved).toBe('セイン は アルマ を供犠した（残り 0 名）');
  });

  it('リテラルの波括弧は二重化で表す', () => {
    expect(resolveText(record('{{HeroName}}'), { common: {} })).toBe('{HeroName}');
  });

  it('未定義キーは空文字で埋めず、オーサリングエラーとして棄却する', () => {
    expect(() => resolveText(record('{UnknownKey}'), { common: {} })).toThrow('解決できない補間キー');
  });

  it('context が列挙する束を供給しない呼び出しは棄却する', () => {
    expect(() => resolveText(record('{ActionName}', ['ACTION']), { common: {} })).toThrow('文脈束が供給されていない');
  });

  it('宣言していない束のキーは解決できない', () => {
    expect(() =>
      resolveText(record('{ActionName}', ['UNIT']), { common: {}, bundles: { UNIT: { UnitName: 'セイン' } } }),
    ).toThrow('解決できない補間キー');
  });

  it('解説マスタの title / body は共通キーのみで解決する', () => {
    const resolved = resolveHelp(HELP_MASTERS.HELP_WATCH, {});
    expect(resolved.title).toBe(HELP_MASTERS.HELP_WATCH.title);
    expect(resolved.body).toBe(HELP_MASTERS.HELP_WATCH.body);
    // 共通キーを用いる本文は、共通キーを供給して解決する。
    expect(resolveHelp(HELP_MASTERS.HELP_SACRIFICE, { HeroName: 'セイン' }).body).toContain('セインのHP');
  });

  it('未知の文言IDは棄却する', () => {
    expect(() => createStringTable(STRING_MASTERS).resolve('STR_MISSING')).toThrow('未知の文言ID');
  });
});

describe('[M-DATA-PAUSE-REASON] 事由文言の解決', () => {
  const MIND = makeAction('MIND', { gain_vp: 2, charge_pp: 100, step_startup: 10 });
  const STUN = martialAction('FOE_STUN', { atk: 5, dmg_hp: 100, stun: true, step_startup: 20 });
  const strings = createStringTable(STRING_MASTERS);

  function duel() {
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND], enemyMaxHp: 40, enemyActs: [STUN] });
    return { state, hero: findUnit(state, 'MINE'), enemy: findUnit(state, 'FOE') };
  }

  const sources = {
    strings,
    common: { HeroName: 'セイン' },
    unitName: () => 'レフ',
    unitRoleName: () => '祠守',
    actionName: (classId: string) => classId,
    interrupterOf: () => null,
  };

  it('ENEMY_START は UNIT / ACTION / PAUSE の束を供給して解決する', () => {
    const { state, enemy } = duel();
    setStartup(enemy, 'FOE_STUN', 0);
    const text = pauseReasonText(
      state,
      { code: 'ENEMY_START', unit_id: enemy.unit_id, instance_id: enemy.acts[0].instance_id, watch_kind: null, remaining_steps: 20, watch_also: [] },
      sources,
    );
    // UNIT・ACTION・PAUSE の各束の値が本文へ差し込まれる。
    expect(text).toBe('レフがFOE_STUNの構えに入った。発動まで20歩。');
  });

  it('WATCH_MET は監視条件ラベルを文言マスタから引く', () => {
    const { state, hero } = duel();
    const text = pauseReasonText(
      state,
      { code: 'WATCH_MET', unit_id: hero.unit_id, instance_id: hero.acts[0].instance_id, watch_kind: 'HIT_FRONT', remaining_steps: 0, watch_also: [] },
      sources,
    );
    expect(text).toContain(strings.resolve(WATCH_LABEL_STRING_ID.HIT_FRONT));
  });

  it('前列と後列の命中がともに成り立つ手は、両方に当たることを示す', () => {
    const { state, hero } = duel();
    const id = hero.acts[0].instance_id;
    const textOf = (watch_kind: 'HIT_FRONT' | 'HIT_BACK' | 'EVADE_FRONT') =>
      pauseReasonText(state, { code: 'WATCH_MET', unit_id: hero.unit_id, instance_id: id, watch_kind, remaining_steps: 0, watch_also: [] }, sources);
    const met = { STUN: false, HIT_FRONT: true, HIT_BACK: false, EVADE_FRONT: true, EVADE_BACK: false };
    state.watch_prev_met[id] = met;
    expect(textOf('HIT_FRONT')).toContain('、前列の敵に当たる。');
    state.watch_prev_met[id] = { ...met, HIT_BACK: true };
    expect(textOf('HIT_FRONT')).toContain('、前列と後列の敵に当たる。');
    expect(textOf('HIT_BACK')).toContain('、前列と後列の敵に当たる。');
    expect(textOf('EVADE_FRONT')).toContain('前列からの攻撃をしのげる');
  });

  it('命中の事由は、割り込まれうるときに限り、敵の手の名を添える', () => {
    const { state, hero, enemy } = duel();
    const textOf = (watch_kind: 'HIT_FRONT' | 'EVADE_FRONT', by: typeof sources.interrupterOf | (() => { unit: typeof enemy; action: (typeof enemy.acts)[number]; others: boolean })) =>
      pauseReasonText(
        state,
        { code: 'WATCH_MET', unit_id: hero.unit_id, instance_id: hero.acts[0].instance_id, watch_kind, remaining_steps: 0, watch_also: [] },
        { ...sources, interrupterOf: by },
      );
    const by = () => ({ unit: enemy, action: enemy.acts[0], others: false });
    expect(textOf('HIT_FRONT', by)).toMatch(/をいま出せば、前列の敵に当たる。ただし、レフのFOE_STUNに割り込まれうる。$/);
    expect(textOf('HIT_FRONT', () => ({ ...by(), others: true }))).toMatch(/ただし、レフのFOE_STUNなどに割り込まれうる。$/);
    expect(textOf('HIT_FRONT', by)).not.toContain('敵が先に次の手を出せば');
    expect(textOf('HIT_FRONT', () => null)).toMatch(/をいま出せば、前列の敵に当たる。ただし、敵が先に次の手を出せば、変わりうる。$/);
    expect(textOf('EVADE_FRONT', by)).not.toContain('割り込まれうる');
  });

  it('『スタン』の事由はユニットを主語に、中断されずに放てることを示す', () => {
    const { state, hero } = duel();
    const text = pauseReasonText(
      state,
      { code: 'WATCH_MET', unit_id: hero.unit_id, instance_id: hero.acts[0].instance_id, watch_kind: 'STUN', remaining_steps: 0, watch_also: [] },
      sources,
    );
    expect(text).toMatch(/^.+は.+を中断されずに放てる。$/);
    expect(text).not.toContain(strings.resolve(WATCH_LABEL_STRING_ID.STUN));
  });

  it('停止中に事由のユニットが盤面からいなくなれば、文言を出さない', () => {
    const { state } = duel();
    for (const code of ['WATCH_MET', 'ENEMY_START', 'ENEMY_IMMEDIATE'] as const) {
      for (const watch_kind of ['STUN', 'HIT_FRONT'] as const) {
        const text = pauseReasonText(state, { code, unit_id: 'U_GONE', instance_id: 'A_GONE', watch_kind, remaining_steps: 0, watch_also: [] }, sources);
        expect(text).toBe('');
      }
    }
  });

  it('STEP0_READY・MANUAL_PAUSE は束を供給しない', () => {
    const { state } = duel();
    for (const code of ['STEP0_READY', 'MANUAL_PAUSE'] as const) {
      const text = pauseReasonText(state, { code, unit_id: null, instance_id: null, watch_kind: null, remaining_steps: null, watch_also: [] }, sources);
      expect(text).toBe(strings.resolve(PAUSE_REASON_STRING_ID[code]));
    }
  });
});

describe('[M-UI-HUD]「監視トグルの説明」', () => {
  it('待つ条件とON/OFFを日本語で示し、対象外を添える', () => {
    expect(watchHint('HIT_FRONT', true, true)).toBe('中前：この手をいま出せば前列の敵に当たるようになったとき、時間を止める（いまON。押すと切り替え）');
    expect(watchHint('EVADE_BACK', false, false)).toBe('避後：この手をいま出せば後列の敵の攻撃を免れるようになったとき、時間を止める（いまOFF。押すと切り替え。いまは対象外）');
  });
});
