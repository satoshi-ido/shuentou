// [M-INHERIT-MERGE]［UI要件］継承の段の提示：資質に注目している間、右欄が受け継いだ後の姿へ変わる。

import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeDom, type FakeElement } from './fake-dom.js';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import type { ActionMasterRecord } from '../../src/data/types.js';
import { HERO_INIT_UNIT } from '../../src/data/generated/hero-init.js';
import { levelHpDamage } from '../../src/engine/calc.js';
import { sceneOf } from '../../src/engine/run/masters.js';
import { newGameSession } from '../../src/engine/game/save.js';
import { createContext, MASTERS, playBattle } from '../engine/game-fixtures.js';
import { heroView, inheritOptions } from '../../src/ui/view/intermission-view.js';
import type { IntermissionView } from '../../src/ui/view/screen-view.js';

beforeAll(() => {
  installFakeDom();
});

const actions: Readonly<Record<string, ActionMasterRecord>> = ACTION_MASTERS;
const actionName = (classId: string): string => actions[classId]?.display_name ?? classId;

const handlers = {
  onNewGame: () => undefined,
  onContinue: () => undefined,
  onOpenConfig: () => undefined,
  onOpenDictionary: () => undefined,
  onCloseOverlay: () => undefined,
  onConfigChange: () => undefined,
  onShowHelp: () => undefined,
  onPlanInherit: () => undefined,
  onCommitInherit: () => undefined,
  onSacrifice: () => undefined,
  onSelectAttendant: () => undefined,
  onSettleIntermission: () => undefined,
  onRefill: () => undefined,
  onUndo: () => undefined,
  onRollbackBattle: () => undefined,
  onRollbackIntermission: () => undefined,
  onOpenRollback: () => undefined,
  onUndoTo: () => undefined,
};

// 第1バトルを制した直後の継承の段（実データ）。
function intermission(): IntermissionView {
  const ctx = createContext({ saves: [] });
  const session = newGameSession(ctx);
  expect(playBattle(session, ctx)).toBe('WIN');
  const { run } = session.data;
  const attendantId = run.party[0]?.attendant_id ?? null;
  return {
    rewind: { count: 0, pending: false, pendingText: '' },
    objectiveStringId: null,
    sceneName: '灰の村',
    sceneNumber: '1-02',
    slots: run.party.map((slot) => ({
      attendantId: slot.attendant_id,
      name: slot.attendant_id,
      epithet: '',
      inheritState: slot.inherit_state,
      canSacrifice: false,
      plannedLabel: null,
    })),
    lineup: run.party.map((slot) => ({ attendantId: slot.attendant_id, name: slot.attendant_id, epithet: '' })),
    fallenFoe: null,
    heroFigure: null,
    heroX: 480,
    foeX: 800,
    selectedAttendantId: attendantId,
    hero: heroView(run, HERO_INIT_UNIT.display_name, actionName),
    heroChanged: [],
    planCount: 0,
    planTotal: 1,
    inheritDone: false,
    pool: inheritOptions(run, MASTERS, attendantId, HERO_INIT_UNIT.display_name, actionName, () => '改善なし'),
    canSettle: true,
    isActTransition: false,
    noAttendant: false,
    noticeText: '',
  };
}

describe('[M-REWIND-ROLLBACK] インターミッション画面の入口', () => {
  it('「再走：編成」を常置し、押すと過去インターミッションへのロールバックの選択を開く', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    let opened = 0;
    const root = renderIntermission(intermission(), (id) => id, actionName, { ...handlers, onOpenRollback: () => (opened += 1) }) as unknown as FakeElement;
    const entry = root.findAll('rbtn').find((node) => node.text().trim() === '再走：編成');
    expect(entry).toBeDefined();
    entry?.dispatch('click', {});
    expect(opened).toBe(1);
  });
});

describe('[M-UI-HUD]「回帰の数を示す画面」', () => {
  it('継承の場に回帰の数を示し、保留中は沈め、増えたときに「+1」を浮かべる', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const view = intermission();
    const core = (rewind: IntermissionView['rewind']): FakeElement | null =>
      (renderIntermission({ ...view, rewind }, (id) => id, actionName, handlers) as unknown as FakeElement).find('rewind-core');
    const held = core({ count: 0, pending: true, pendingText: '保留' });
    expect(held?.text()).toContain('0');
    expect(held?.className).toContain('pending');
    expect(held?.find('rewind-plus')).toBeNull();
    expect(core({ count: 1, pending: false, pendingText: '' })?.find('rewind-plus')).not.toBeNull();
    // 「取消から届く光」光が届くまでは前の数のまま示す
    const { takeRewindFlight } = await import('../../src/ui/dom/rewind-core.js');
    const flying = core({ count: 2, pending: false, pendingText: '', flight: true });
    expect(flying?.text()).toContain('1');
    expect(flying?.find('rewind-plus')).toBeNull();
    expect([takeRewindFlight(), takeRewindFlight()]).toEqual([true, false]);
  });
});

describe('[M-UI-INTERMISSION]「HPの持ち越し」', () => {
  it('今のHPのまま次の戦いへ進むことを示し、残りわずかなら赤く、幕の変わり目では全回復を示す', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const base = intermission();
    const carry = (hp: number, isActTransition: boolean): FakeElement | null =>
      (
        renderIntermission({ ...base, isActTransition, hero: { ...base.hero, hp, maxHp: 60 } }, (id) => id, actionName, handlers) as unknown as FakeElement
      ).find('hp-carry');
    expect(carry(16, false)?.text()).toContain('HP 16 のまま、次の戦いへ進む');
    expect(carry(16, false)?.className).toBe('hp-carry');
    expect(carry(15, false)?.className).toBe('hp-carry low');
    expect(carry(15, true)?.className).toBe('hp-carry');
    expect(carry(15, true)?.text()).toContain('幕が移るとき、全回復する');
  });

  it('「払えない手」HPコストが今のHP以上の手だけを暗くし、そのコストを赤い枠で示す。幕の変わり目では示さない', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const base = intermission();
    const marked = (hp: number, isActTransition = false): string[] =>
      (renderIntermission({ ...base, isActTransition, hero: { ...base.hero, hp, maxHp: 60 } }, (id) => id, actionName, handlers) as unknown as FakeElement)
        .findAll('cst-short')
        .map((node) => node.text());
    expect(marked(2)).toEqual(['HP −2']); // 初期の手でHPを払うのは心気（基本）だけ
    expect(marked(3)).toEqual([]);
    expect(marked(2, true)).toEqual([]);
  });

  it('「確認でのHPの提示」少ないHPを渡したときだけ、HPとHPが足りない手を示し、ボタンの文を替える', async () => {
    const { renderConfirmOverlay } = await import('../../src/ui/dom/screens.js');
    const { hero } = intermission();
    const dialog = { headText: '編成の確定', bodyText: '本文', rows: [], buttonText: '向かう', onConfirm: () => undefined, afterScript: false };
    const open = (hp: number | null): FakeElement =>
      renderConfirmOverlay({ ...dialog, lowHp: hp === null ? null : { ...hero, hp, maxHp: 141 } }, handlers) as unknown as FakeElement;
    expect(open(null).find('confirm-hp')).toBeNull();
    expect(open(null).text()).toContain('向かう');
    expect(open(2).find('confirm-hp')?.text()).toContain('2 / 141');
    expect(open(2).find('confirm-hp-acts')?.text()).toContain('HP −2');
    expect(open(2).find('confirm-hp-acts')?.text()).toContain('HPが足りない手'); // 命を払えば指示できるため「使えない」とはしない
    expect(open(2).text()).toContain('HP 2 のまま向かう');
    const forfeiting = renderConfirmOverlay({ ...dialog, rows: ['リナの継承枠'], buttonText: '失効させて進む', lowHp: { ...hero, hp: 2, maxHp: 60 } }, handlers) as unknown as FakeElement;
    expect(forfeiting.find('confirm-hp')?.text()).toContain('2 / 60');
    expect(forfeiting.text()).toContain('失効させて進む');
    expect(open(14).find('confirm-hp')?.text()).toContain('14 / 141');
    expect(open(14).find('confirm-hp-acts')).toBeNull();
  });

  it('「PPを得る手が無いとき」HPか使用回数が足りず、PPを得られる手が1つも無いときだけ告げる', async () => {
    const { renderConfirmOverlay } = await import('../../src/ui/dom/screens.js');
    const { hero } = intermission();
    const dialog = { headText: '編成の確定', bodyText: '本文', rows: [], buttonText: '向かう', onConfirm: () => undefined, afterScript: false };
    const dry = (change: Partial<typeof hero>): string | undefined =>
      (renderConfirmOverlay({ ...dialog, lowHp: { ...hero, maxHp: 141, ...change } }, handlers) as unknown as FakeElement).find('confirm-hp-dry')?.text();
    expect(dry({ hp: 2 })).toBe('PPを得る手が、ひとつも使えない');
    expect(dry({ hp: 3 })).toBeUndefined();
    expect(dry({ hp: 3, acts: hero.acts.map((act) => ({ ...act, gathers: false })) })).toBe('PPを得る手が、ひとつも使えない');
    expect(hero.acts.filter((act) => act.gathers).map((act) => act.name)).toEqual(['息吹・一']); // 武技は数えない
  });

  it('「供犠の予告」継承の段でHPが減っているときだけ、捧げれば全回復できることを示す', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const base = intermission();
    const notice = (hp: number, change: Partial<IntermissionView>): FakeElement | null =>
      (
        renderIntermission({ ...base, ...change, hero: { ...base.hero, hp, maxHp: 60 } }, (id) => id, actionName, handlers) as unknown as FakeElement
      ).find('hp-carry-sac');
    expect(notice(2, {})?.text()).toBe('継承の後、従者を一人捧げれば、全回復できる');
    expect(notice(60, {})).toBeNull();
    expect(notice(2, { isActTransition: true })).toBeNull();
    expect(notice(2, { inheritDone: true })).toBeNull();
    expect(notice(2, { noAttendant: true })).toBeNull();
  });
});

describe('[M-UI-INTERMISSION]「最大HP加算のカード」', () => {
  it('今のHPは増えないと示し、アクトの移行では示さない', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const pool = (isActTransition: boolean): string =>
      (renderIntermission({ ...intermission(), isActTransition }, (id) => id, actionName, handlers) as unknown as FakeElement).find('pool')?.text() ?? '';
    expect(pool(false)).toContain('今のHPは増えない');
    expect(pool(false)).not.toContain('最大HPに加算');
    expect(pool(true)).toContain('最大HPに加算');
    expect(pool(true)).not.toContain('今のHPは増えない');
  });
});

describe('[M-PROG-SACRIFICE] 供犠の提示', () => {
  it('継承を終える前は左欄が資質一覧であり、供犠は現れない', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const root = renderIntermission(intermission(), (id) => id, actionName, handlers) as unknown as FakeElement;
    expect(root.find('pool')).not.toBeNull();
    expect(root.find('sac')).toBeNull();
  });

  it('全従者の継承を終えると左欄が供犠に変わり、資質一覧は消える', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const base = intermission();
    const view = { ...base, inheritDone: true, slots: base.slots.map((slot) => ({ ...slot, canSacrifice: true })) };
    const root = renderIntermission(view, (id) => id, actionName, handlers) as unknown as FakeElement;
    expect(root.find('pool')).toBeNull();
    const sac = root.find('sac');
    expect(sac).not.toBeNull();
    // 供犠は左欄（1欄目）に置く。右欄は主人公の現状のまま。
    expect(root.findAll('imcol')[0]?.find('sac')).not.toBeNull();
    expect(root.find('hero-body')).not.toBeNull();
    expect(sac?.text()).toContain(`${view.hero.hp} → ${view.hero.maxHp}`);
    expect(sac?.text()).toContain(`${view.slots.length} → ${view.slots.length - 1}`);
    // 「供犠のボタンの語」言い切るのは確認の窓だけとする。
    const chosen = view.slots.find((slot) => slot.attendantId === view.selectedAttendantId);
    expect(sac?.find('sacbtn')?.text()).toBe(chosen === undefined ? '壇の従者を選ぶ' : `${chosen.name}を捧げるか、決める`);
  });

  it('「供犠を行えないとき」供犠を済ませた後と、同行従者がいないときは、供犠の欄を示さない', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const base = { ...intermission(), inheritDone: true }; // slots は canSacrifice: false
    expect(base.slots.length).toBeGreaterThan(0);
    for (const view of [base, { ...base, slots: [], selectedAttendantId: null }]) {
      const root = renderIntermission(view, (id) => id, actionName, handlers) as unknown as FakeElement;
      expect(root.find('sac')).toBeNull();
      expect(root.find('sacbtn')).toBeNull();
      expect(root.find('sac-closed')?.text()).toContain('確定して進む');
    }
  });
});

describe('[M-INHERIT-POOL]［継承の予定とまとめての確定］', () => {
  it('カードを押すと予定の付け替えだけを呼び、確定は予定があるときの確定ボタンに限る', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const planned: string[] = [];
    let commits = 0;
    const spy = { ...handlers, onPlanInherit: (id: string) => void planned.push(id), onCommitInherit: () => (commits += 1) };
    const view = intermission();
    const root = renderIntermission(view, (id) => id, actionName, spy) as unknown as FakeElement;
    root.findAll('inherit-card')[0]?.dispatch('click', {});
    expect(planned).toEqual([view.selectedAttendantId]);
    expect(commits).toBe(0);

    const pool = view.pool.map((option, index) => ({ ...option, planned: index === 0 }));
    const slots = view.slots.map((slot) => ({ ...slot, plannedLabel: view.pool[0]?.label ?? null }));
    const ready = renderIntermission({ ...view, pool, slots, planCount: 1 }, (id) => id, actionName, spy) as unknown as FakeElement;
    expect(ready.findAll('inherit-card')[0]?.className).toContain('planned');
    expect(ready.find('pms')?.text()).toBe(`予定：${view.pool[0]?.label}`);
    ready.find('plan-commit')?.dispatch('click', {});
    expect(commits).toBe(1);
  });
});

describe('[M-INHERIT-MERGE]［UI要件］継承の段の提示', () => {
  it('統合の資質に注目すると、右欄の統合先が受け継いだ後の使用回数へ変わる', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const view = intermission();
    const index = view.pool.findIndex((option) => option.kind === 'MERGE' && option.label === '息吹・一');
    expect(index).toBeGreaterThanOrEqual(0);
    const merge = view.pool[index];
    expect(merge?.improved).toContain('uses');
    expect(merge?.uses).toBe(27); // リナの使用回数係数による実効初期使用回数

    const root = renderIntermission(view, (id) => id, actionName, handlers) as unknown as FakeElement;
    const heroCard = (): FakeElement | undefined =>
      root.find('hero-body')?.findAll('hero-act').find((card) => card.text().includes('息吹・一'));
    expect(heroCard()?.text()).toContain('20 / 20');

    const card = root.findAll('inherit-card')[index];
    expect(card?.text()).toContain('息吹・一');
    root.find('pool')?.dispatch('mousemove', { target: card });

    expect(heroCard()?.text()).toContain('27 / 27');
    expect(heroCard()?.className).toContain('changed');
    // [M-UI-INTERMISSION]「資質の詳細」「説明の帯」乗せた資質の名と効果の説明を示す。
    expect(merge?.detail).toBeTruthy();
    expect(root.find('im-detail')?.text()).toContain('息吹・一');
    expect(root.find('im-detail')?.text()).toContain(merge?.detail ?? '');

    root.find('pool')?.dispatch('mouseleave', {});
    expect(heroCard()?.text()).toContain('20 / 20');
    expect(root.find('im-detail')?.text()).not.toContain('息吹・一');
  });
});

describe('[M-UI-HUD]「削る量」バトルの外', () => {
  it('継承の場では、次に挑むシーンのレベルで求めた量を、カードと説明の帯に示す', () => {
    const ctx = createContext({ saves: [] });
    const session = newGameSession(ctx);
    expect(playBattle(session, ctx)).toBe('WIN');
    const { run } = session.data;
    const level = sceneOf(MASTERS, run.current_scene_id).level;
    expect(level).not.toBe(sceneOf(MASTERS, 'SCENE_1_01').level);
    const strikes = heroView(run, '', actionName, MASTERS).acts.filter((act) => {
      const params = run.hero_acts.find((action) => action.instance_id === act.instanceId)!.base_params;
      return params.range > 0 && params.dmg_hp > 0;
    });
    expect(strikes.length).toBeGreaterThan(0);
    for (const act of strikes) {
      const params = run.hero_acts.find((action) => action.instance_id === act.instanceId)!.base_params;
      expect(act.harm).toContain(`HP −${levelHpDamage(params.dmg_hp, level)}`);
      expect(act.detail).toContain('次の戦いで削る量：HP −');
    }
    const pool = inheritOptions(run, MASTERS, run.party[0]!.attendant_id, '', actionName, () => '');
    const martial = pool.filter((option) => option.range !== null);
    expect(martial.length).toBeGreaterThan(0);
    for (const option of martial) {
      expect(option.harm).toMatch(/−\d|中断/);
      const after = option.heroAfter.acts.find((act) => act.instanceId === option.changedInstanceId);
      expect(after?.harm).toBe(option.harm);
    }
  });
});
