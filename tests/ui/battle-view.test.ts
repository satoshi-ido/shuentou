// [M-UI-HUD] [M-UI-SORT] 盤面HUDの数値書式・表示順序・判定プレビュー・ビューモデル。

import { describe, expect, it } from 'vitest';
import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { ENEMY_MASTERS } from '../../src/data/generated/enemy-masters.js';
import { HERO_INIT_ACTIONS, HERO_INIT_UNIT, HERO_INIT_USES } from '../../src/data/generated/hero-init.js';
import { INFINITE_USES } from '../../src/engine/params.js';
import { advanceStep } from '../../src/engine/pipeline/step.js';
import { runStepEnd } from '../../src/engine/pipeline/stepend.js';
import { createScene } from '../../src/engine/setup.js';
import type { ActionInstance, BattleState, Unit } from '../../src/engine/types.js';
import { allWatchFlags, syncWatchKeys } from '../../src/engine/watch.js';
import {
  correctionSign,
  formatCenti,
  formatCost,
  formatHp,
  formatPercent,
  formatSteps,
  formatUses,
  INFINITY_MARK,
} from '../../src/ui/format.js';
import { baseGainOf, baseHarmOf, buildBattleView, focusPreview, hpBarOf, type UnitNaming } from '../../src/ui/view/battle-view.js';
import { previewOf } from '../../src/ui/view/preview.js';
import { activationRank, HeldActionOrder, sortedActions } from '../../src/ui/view/sort.js';
import { createDuel, findUnit, makeAction, martialAction, NO_SUMMON_DEPS, placeUnit, setRecovery, setStartup } from '../ai/fixtures.js';

const naming: UnitNaming = {
  displayName: (unit: Unit) => (unit.side === 'MINE' ? HERO_INIT_UNIT.display_name : ENEMY_MASTERS.ENEMY_LEF.display_name),
  roleName: (unit: Unit) => (unit.side === 'MINE' ? HERO_INIT_UNIT.role_name : ENEMY_MASTERS.ENEMY_LEF.role_name),
  actionName: (action: ActionInstance) => action.master_ref,
};

const MIND = makeAction('MIND', { gain_vp: 2, charge_pp: 100, step_thought: 20, step_startup: 10, step_recovery: 5 });
const HIT = martialAction('HIT', { atk: 20, dmg_hp: 300, cost_pp: 2, step_thought: 5, step_startup: 10, step_recovery: 10 });
const GUARD = makeAction('GUARD', { deploy_ap: 30, def_efficiency: 200, cost_pp: 9, step_startup: 10, step_recovery: 20 });
const SEALED = martialAction('SEALED', { atk: 5, dmg_hp: 100, step_startup: 5 });

function duel(): { state: BattleState; hero: Unit; enemy: Unit } {
  const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, HIT, GUARD, SEALED], enemyMaxHp: 40, enemyActs: [MIND] });
  syncWatchKeys(state);
  return { state, hero: findUnit(state, 'MINE'), enemy: findUnit(state, 'FOE') };
}

describe('[M-UI-HUD]［数値書式］', () => {
  it('小数は第2位まで表示し、末尾の0を省略しない', () => {
    expect(formatCenti(100)).toBe('1.00');
    expect(formatCenti(5)).toBe('0.05');
    expect(formatCenti(-250)).toBe('−2.50');
  });

  it('無限は ∞ の1文字、使用回数は分数形', () => {
    expect(formatUses(INFINITE_USES, INFINITE_USES)).toBe(INFINITY_MARK);
    expect(formatUses(3, 10)).toBe('3 / 10');
    expect(formatCost({ label: 'HP', value: 7 })).toBe('HP −7');
  });

  it('ステップ数は 経過 / 基準 の分数形とし、残数を併記する', () => {
    expect(formatSteps(4, 10)).toBe('4 / 10（残6）');
  });

  it('補正率はパーセント表記、現在HPはクランプ後の値', () => {
    expect(formatPercent(33)).toBe('33%');
    expect(formatHp(-5, 60)).toBe('0 / 60');
  });

  it('符号は増加型がバフ+／デバフ−、減少型がバフ−／デバフ+', () => {
    expect(correctionSign('atk', 'BUFF')).toBe('+');
    expect(correctionSign('atk', 'DEBUFF')).toBe('−');
    expect(correctionSign('step_thought', 'BUFF')).toBe('−');
    expect(correctionSign('cost_pp', 'DEBUFF')).toBe('+');
  });
});

describe('[M-UI-SORT] アクション一覧の表示順序', () => {
  it('発動可能性ランク → 必要思考実効値 → 配列インデックスの順に並べる', () => {
    const { state, hero } = duel();
    hero.elapsed_thought = 20; // 心気は実行可能、武技・体勢はPPコスト不足
    hero.acts[3].seal_accum = 100; // 封印により構造的に発動不可
    // ランク0（心気）→ ランク2（体勢：必要思考0 → 武技：必要思考5）→ ランク3（封印）
    expect(sortedActions(state, hero).map((action) => action.master_ref)).toEqual(['MIND', 'GUARD', 'HIT', 'SEALED']);
    expect(activationRank(state, hero, hero.acts[1])).toBe(2); // PPコスト不足
    expect(activationRank(state, hero, hero.acts[3])).toBe(3);
  });

  it('コスト充足だが思考蓄積待ちはランク1', () => {
    const { state, hero } = duel();
    expect(activationRank(state, hero, hero.acts[0])).toBe(1);
  });

  it('止まっている間は、発動可能性が変わっても並びを保ち、加わった手は末尾に置く。次のステップでは並べ直す', () => {
    const { state, hero } = duel();
    hero.elapsed_thought = 20;
    const order = new HeldActionOrder();
    const names = (stopped: boolean): string[] => order.actionsOf(state, hero, stopped).map((action) => action.master_ref);
    const before = names(true);
    const first = sortedActions(state, hero)[0];
    first.seal_accum = 100; // 先頭の手が行えなくなる
    expect(sortedActions(state, hero)[0]).not.toBe(first);
    expect(names(true)).toEqual(before);
    hero.acts.unshift({ ...structuredClone(hero.acts[1]), instance_id: 'ADDED' });
    expect(order.actionsOf(state, hero, true).at(-1)?.instance_id).toBe('ADDED');
    state.step += 1;
    expect(names(true)).toEqual(sortedActions(state, hero).map((action) => action.master_ref));
    first.seal_accum = 0;
    expect(names(false)).toEqual(sortedActions(state, hero).map((action) => action.master_ref));
  });
});

describe('[M-UI-HUD]［判定プレビュー］', () => {
  it('武技：射程内の対象ごとに命中の成否とHPダメージ見込みを示す', () => {
    const { state, hero, enemy } = duel();
    enemy.ap = 10;
    expect(previewOf(state, hero, hero.acts[1], NO_SUMMON_DEPS)).toEqual({
      kind: 'MARTIAL',
      atk: 20,
      targets: [{ unitId: enemy.unit_id, posIdx: 2, hit: true, damage: 9, defense: 10, hpBefore: 40, hpAfter: 31, thoughtLost: 0 }],
    });
    enemy.ap = 30;
    expect(previewOf(state, hero, hero.acts[1], NO_SUMMON_DEPS)).toMatchObject({ kind: 'MARTIAL', targets: [{ hit: false, damage: null }] });
  });

  it('体勢：展開前後の AP と発動後の防御力', () => {
    const { state, hero } = duel();
    expect(previewOf(state, hero, hero.acts[2], NO_SUMMON_DEPS)).toEqual({
      kind: 'STANCE',
      apBefore: hero.ap,
      deployAp: 30,
      efficiencyCenti: 200,
      defenseBefore: 0,
      defenseAfter: 60,
    });
  });

  it('心気：加算VP実効値と充填後のPP目標値、目標値が現在PPを上回らない場合はその旨', () => {
    const { state, hero } = duel();
    expect(previewOf(state, hero, hero.acts[0], NO_SUMMON_DEPS)).toEqual({
      kind: 'MIND',
      gainVp: 2,
      vpBefore: 0,
      targetPp: 2,
      ppBefore: 0,
      chargeCenti: 100,
      raises: true,
    });
    hero.pp = 5;
    expect(previewOf(state, hero, hero.acts[0], NO_SUMMON_DEPS)).toMatchObject({ raises: false });
  });

  it('中断が予測される場合は、その旨と中断が成立するステップ数を優先して提示する', () => {
    const STUN = martialAction('FOE_STUN', { atk: 10, dmg_hp: 100, stun: true, step_startup: 20, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [HIT], enemyMaxHp: 40, enemyActs: [STUN] });
    const hero = findUnit(state, 'MINE');
    hero.pp = 5;
    hero.elapsed_thought = 5;
    setStartup(findUnit(state, 'FOE'), 'FOE_STUN', 15); // 残り5で着弾し、主人公の発生10より早い
    expect(previewOf(state, hero, hero.acts[0], NO_SUMMON_DEPS)).toEqual({ kind: 'INTERRUPT', steps: 5 });
  });

  it('[M-UI-HUD]「得る気」心気のカードは、使った後のPPを示す', () => {
    const MUSE = makeAction('MUSE', { gain_vp: 0, charge_pp: 150, cost_hp: 4, step_thought: 0, step_startup: 5, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MUSE, HIT], enemyMaxHp: 40, enemyActs: [HIT] });
    const hero = findUnit(state, 'MINE');
    const gain = (name: string) => buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards.find((card) => card.unitId === hero.unit_id && card.name === name)!.gain;
    hero.vp = 0;
    expect(gain('MUSE')).toBe('PP 0');
    hero.vp = 4;
    expect(gain('MUSE')).toBe('PP 6');
    hero.pp = 9; // 目標PPが下回るときは変わらない
    expect(gain('MUSE')).toBe('PP 9');
    expect(gain('HIT')).toBeNull();
  });

  it('[M-UI-HUD]「得る守り」APを張る手のカードは、張った後の防御力を示す。武技を兼ねる手には添えない', () => {
    const GUARD = makeAction('GUARD', { deploy_ap: 16, def_efficiency: 200, cost_pp: 1, step_startup: 5, step_recovery: 5 });
    const SHOVE = martialAction('SHOVE', { atk: 5, dmg_hp: 100, range: 1, deploy_ap: 16, def_efficiency: 200 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [GUARD, SHOVE], enemyMaxHp: 40, enemyActs: [GUARD] });
    const cards = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).columns.flatMap((column) => column.cards);
    expect(cards.filter((card) => card.name === 'GUARD').map((card) => [card.side, card.gain])).toEqual([['MINE', '防 32'], ['FOE', '防 32']]);
    expect(cards.find((card) => card.name === 'SHOVE')!.gain).toBeNull();
    // 判定プレビューと同じ値
    const hero = findUnit(state, 'MINE');
    expect(previewOf(state, hero, hero.acts[0], NO_SUMMON_DEPS)).toMatchObject({ kind: 'STANCE', defenseAfter: 32 });
    // バトルの外
    expect(baseGainOf(GUARD.params)).toBe('防 32');
    expect(baseGainOf(SHOVE.params)).toBeNull();
  });

  it('[M-UI-HUD]「終の一拍に間に合わない手」主人公のマスへ札を重ねる。間に合う手には出さない', () => {
    const FATAL = martialAction('ACT_ROOT_MARTIAL', { atk: 999, dmg_hp: 99900, range: 2, step_startup: 1, step_thought: 100 });
    const SLOW = martialAction('SLOW', { atk: 5, dmg_hp: 100, range: 1, step_startup: 60, step_thought: 0 });
    const QUICK = martialAction('QUICK', { atk: 5, dmg_hp: 100, range: 1, step_startup: 5, step_recovery: 0, step_thought: 0 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW, QUICK], enemyMaxHp: 40, enemyActs: [FATAL] });
    const hero = findUnit(state, 'MINE');
    findUnit(state, 'FOE').elapsed_thought = 60;
    const lateOf = (index: number) => focusPreview(state, hero.acts[index].instance_id, NO_SUMMON_DEPS, naming).stamps.filter((stamp) => stamp.kind === 'LATE');
    expect(lateOf(0)).toMatchObject([{ posIdx: hero.pos_idx, side: 'FOE', actionName: 'ACT_ROOT_MARTIAL', hpBefore: 60, hpAfter: 0, fireStep: state.step + 41 }]);
    expect(lateOf(1)).toEqual([]);
  });

  it('[M-UI-HUD]「出した後の手」発生中も、注目によらず札を残し、敵の思考を断つクリーチャーの手に注目すると消える', () => {
    const FATAL = martialAction('ACT_ROOT_MARTIAL', { atk: 999, dmg_hp: 99900, range: 2, step_startup: 1, step_thought: 100 });
    const SLOW = martialAction('SLOW', { atk: 5, dmg_hp: 100, range: 1, step_startup: 60, step_thought: 0 });
    const STUN = martialAction('MATE_STUN', { atk: 5, dmg_hp: 100, range: 2, stun: true, step_startup: 5, step_thought: 0 });
    const WEAK = martialAction('MATE_WEAK', { atk: 5, dmg_hp: 100, range: 2, step_startup: 5, step_thought: 0 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW], enemyMaxHp: 40, enemyActs: [FATAL] });
    const hero = findUnit(state, 'MINE');
    const mate = placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 10, acts: [STUN, WEAK], counter: { instance_id_seq: 50 } });
    findUnit(state, 'FOE').elapsed_thought = 60;
    const lateIn = (stamps: ReturnType<typeof buildBattleView>['stamps'] | null) => (stamps ?? []).filter((stamp) => stamp.kind === 'LATE');
    expect(lateIn(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps)).toEqual([]); // 出す前は注目したときだけ
    setStartup(hero, 'SLOW', 0);
    expect(lateIn(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps)).toMatchObject([{ posIdx: hero.pos_idx, side: 'FOE', running: false, hpBefore: 60, hpAfter: 0 }]);
    expect(lateIn(focusPreview(state, mate.acts[0].instance_id, NO_SUMMON_DEPS, naming).runningStamps)).toEqual([]);
    expect(lateIn(focusPreview(state, mate.acts[1].instance_id, NO_SUMMON_DEPS, naming).runningStamps)).toHaveLength(1);
  });

  it('[M-UI-HUD]「思考を失う被弾」命中の時点で失う思考を添える。スタンなし・倒れる・わずかな喪失では添えず、敵軍が受けるときも添える', () => {
    const lostOf = (params: Parameters<typeof martialAction>[1], elapsed: number, heroHp = 60) => {
      const state = createDuel({ heroMaxHp: heroHp, heroActs: [], enemyMaxHp: 40, enemyActs: [martialAction('CLAW', { atk: 5, dmg_hp: 1000, range: 2, stun: true, step_startup: 30, ...params })] });
      findUnit(state, 'MINE').elapsed_thought = elapsed;
      setStartup(findUnit(state, 'FOE'), 'CLAW', 10);
      return { state, stamp: buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps.find((stamp) => stamp.posIdx === 1) };
    };
    const { state, stamp } = lostOf({}, 100);
    expect(stamp).toMatchObject({ kind: 'HIT', side: 'FOE' });
    // 示した値が、実際に失う直前の経過思考と一致する
    let before = 0;
    runStepEnd(state);
    for (let i = 0; i < 40 && findUnit(state, 'MINE').elapsed_thought >= before; i += 1) {
      before = findUnit(state, 'MINE').elapsed_thought;
      advanceStep(state, () => ({ kind: 'PASS' }), NO_SUMMON_DEPS);
    }
    expect(stamp?.thoughtLost).toBe(before);
    expect(lostOf({ stun: false }, 100).stamp?.thoughtLost).toBeUndefined();
    expect(lostOf({ step_startup: 12 }, 0).stamp?.thoughtLost).toBeUndefined();
    expect(lostOf({ dmg_hp: 99900 }, 100).stamp?.thoughtLost).toBeUndefined();
    const mine = createDuel({ heroMaxHp: 60, heroActs: [martialAction('CUT', { atk: 5, dmg_hp: 100, range: 2, stun: true, step_startup: 30 })], enemyMaxHp: 40, enemyActs: [] });
    findUnit(mine, 'FOE').elapsed_thought = 100;
    setStartup(findUnit(mine, 'MINE'), 'CUT', 10);
    const foeHit = buildBattleView({ state: mine, deps: NO_SUMMON_DEPS, naming }).stamps[0];
    expect(foeHit).toMatchObject({ kind: 'HIT', side: 'MINE' });
    expect(foeHit?.thoughtLost).toBeGreaterThanOrEqual(100);
  });

  it('[M-UI-HUD]「発生を失う見込み」中断される時点の経過発生を両軍に添える。わずかな喪失・倒れるとき・中断されないときは添えない', () => {
    const view = (victimSide: 'MINE' | 'FOE', elapsed: number, change: Parameters<typeof martialAction>[1] = {}) => {
      const cut = martialAction('CUT', { atk: 5, dmg_hp: 100, range: 2, stun: true, step_startup: 12, ...change });
      const slow = martialAction('SLOW', { atk: 5, dmg_hp: 100, range: 2, step_startup: 90 });
      const mine = victimSide === 'MINE';
      const state = createDuel({ heroMaxHp: 60, heroActs: [mine ? slow : cut], enemyMaxHp: 40, enemyActs: [mine ? cut : slow] });
      const victim = findUnit(state, victimSide);
      setStartup(victim, 'SLOW', elapsed);
      setStartup(findUnit(state, mine ? 'FOE' : 'MINE'), 'CUT', 8);
      const { stamps } = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
      return stamps.find((stamp) => stamp.unitId === victim.unit_id);
    };
    for (const side of ['MINE', 'FOE'] as const) {
      expect(view(side, 40)).toMatchObject({ kind: 'INTERRUPT', startupLost: expect.any(Number) });
      expect(view(side, 40)?.startupLost).toBeGreaterThanOrEqual(40);
      expect(view(side, 1)).toMatchObject({ kind: 'INTERRUPT' });
      expect(view(side, 1)?.startupLost).toBeUndefined();
      expect(view(side, 40, { stun: false })?.startupLost).toBeUndefined();
      expect(view(side, 40, { dmg_hp: 99900 })?.kind).toBe('CANCEL');
      expect(view(side, 40, { dmg_hp: 99900 })?.startupLost).toBeUndefined();
    }
  });

  it('[M-UI-HUD]「中断の見込みでのコスト」中断が予測される手でも、支払い後の値を名札に示す', () => {
    const STUN = martialAction('FOE_STUN', { atk: 10, dmg_hp: 100, stun: true, step_startup: 20, step_recovery: 5 });
    const COSTLY = martialAction('COSTLY', { atk: 10, dmg_hp: 100, cost_pp: 2, step_startup: 10, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [COSTLY], enemyMaxHp: 40, enemyActs: [STUN] });
    const hero = findUnit(state, 'MINE');
    hero.pp = 5;
    hero.elapsed_thought = 5;
    setStartup(findUnit(state, 'FOE'), 'FOE_STUN', 15);
    const focus = focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming);
    expect(focus.preview).toMatchObject({ kind: 'INTERRUPT' });
    expect(focus.deltas).toEqual([{ unitId: hero.unit_id, tone: 'SELF', hp: null, vp: null, pp: 3, ap: null }]);
  });
});

describe('[M-UI-HUD] ビューモデル', () => {
  it('「勝敗を決めるHPの帯」マスターだけが持ち、今の幅と減る前の幅を返す', () => {
    const plate = { isMaster: true, hpValue: 15, hpMax: 60 };
    expect(hpBarOf(plate, 0)).toEqual({ now: 25, from: 25 });
    expect(hpBarOf(plate, -30)).toEqual({ now: 25, from: 75 });
    expect(hpBarOf(plate, 5)).toEqual({ now: 25, from: 25 }); // 増えたときは残さない
    expect(hpBarOf({ ...plate, hpValue: 0 }, -15)).toEqual({ now: 0, from: 25 });
    expect(hpBarOf({ ...plate, isMaster: false }, -30)).toBeNull();
  });

  it('ユニットプレート・補正チップ・実行中カードを組み立てる', () => {
    const { state, hero } = duel();
    hero.slip = 150;
    hero.debuff.atk = 33;
    hero.buff.step_thought = 20;
    setRecovery(hero, 'GUARD', 20, 5);
    hero.ap = 30;
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    const plate = view.plates.find((candidate) => candidate.side === 'MINE')!;
    expect(plate).toMatchObject({ name: 'セイン', roleName: null, hp: '60 / 60', ap: 30 });
    expect(plate.chips).toEqual([
      { kind: 'SLIP', label: '灼け', value: '1.50', sign: '' },
      { kind: 'BUFF', label: '必要思考', value: '0.20', sign: '−' },
      { kind: 'DEBUFF', label: '攻撃力', value: '0.33', sign: '−' },
    ]);
    expect(plate.running).toMatchObject({ stateLabel: '硬直中', steps: '5 / 20（残15）', defense: 60 });
  });

  it('防壁の殻：高さは現在APを直近の展開APで割った比とし、着地で減る分の見込みは持たない', () => {
    const decaying = makeAction('GUARD_DECAY', { deploy_ap: 30, decay_ap: 50, step_startup: 10, step_recovery: 20 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [decaying], enemyMaxHp: 40, enemyActs: [HIT] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    hero.ap = 15;
    hero.deployed_ap = 30;
    setRecovery(hero, 'GUARD_DECAY', 20, 5);
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    // 展開AP30 のうち15 が残り、半分の高さ。硬直中で着地に AP が半減するが、殻は現在APだけを示す。
    expect(view.plates.find((plate) => plate.side === 'MINE')!.wall).toEqual({ height: 0.5 });
    expect(view.plates.find((plate) => plate.unitId === enemy.unit_id)!.wall).toBeNull(); // AP0 は描かない
    hero.deployed_ap = 0; // 展開の記録が無い AP は満ちた殻とする
    expect(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).plates.find((plate) => plate.side === 'MINE')!.wall).toEqual({ height: 1 });
  });

  it('身を満たす気：直近の充填PPに対する残りの割合を連続の値で持ち、PPが尽きるか倒れたときだけ0とする', () => {
    const { state, hero } = duel();
    const ki = (pp: number, charged: number, hp = 10): number => {
      Object.assign(hero, { pp, charged_pp: charged, hp });
      return buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).plates.find((plate) => plate.side === 'MINE')!.ki;
    };
    expect([ki(12, 12), ki(6, 12), ki(3, 12), ki(0, 12)]).toEqual([1, 0.5, 0.25, 0]);
    expect(ki(11, 12)).toBeCloseTo(11 / 12); // 1の差も割合に出る
    expect(ki(3, 0)).toBe(1); // 充填の記録が無いPPは満ちた高さとする
    expect(ki(12, 12, 0)).toBe(0); // 倒れたユニットには示さない
  });

  it('アクションカードは実効値・監視トグルの状態を持ち、既定値のコストを描画しない', () => {
    const { state, hero } = duel();
    hero.elapsed_thought = 20;
    state.watching[hero.acts[0].instance_id] = { ...allWatchFlags(false), STUN: true };
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    const mind = view.cards.find((card) => card.name === 'MIND')!;
    expect(mind).toMatchObject({ rank: 0, executable: true, uses: '10 / 10', stepThought: 20, stepStartup: 10, stepRecovery: 5 });
    expect(mind.costs).toEqual([]); // コスト0は描画しない
    expect(mind.watch.find((toggle) => toggle.kind === 'STUN')).toMatchObject({ on: true, status: 'MET', symbol: '止' });
    expect(mind.watch.find((toggle) => toggle.kind === 'HIT_FRONT')).toMatchObject({ on: false, status: 'NA' });
    expect(mind.watchChanged).toBe(true); // 「監視トグルを出すカード」既定（止・避前・避後）から変えた
    const hit = view.cards.find((card) => card.name === 'HIT')!;
    expect(hit.costs).toEqual([{ label: 'PP', value: 2, short: true }]); // PP0 では払えない
    hero.pp = 2;
    const afforded = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(afforded.cards.find((card) => card.name === 'HIT')!.costs).toEqual([{ label: 'PP', value: 2, short: false }]);
    expect(hit).toMatchObject({ range: 1, atk: 20, seal: null });
  });

  it('効き目：武技は命中時の効果を、体勢は壁を、心気は気の得かたを実効値で並べ、発・硬の間の防御効率を添える', () => {
    const RICH = martialAction('RICH', {
      atk: 20,
      dmg_hp: 300,
      dmg_vp: 100,
      stun: true,
      give_seal: 30,
      give_slip: 25,
      give_debuff: { atk: 10 },
      strip_rate: 40,
      interfere_pos: 'PUSH',
    });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, RICH], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    const rich = view.cards.find((card) => card.name === 'RICH')!;
    expect(rich.effects[0]).toMatchObject({ kind: 'HIT', cap: '命中時' });
    expect(rich.effects[0]?.parts.join('・')).toMatch(/^HP −\d+・VP −\d+・中断・封印 \+0\.30・灼け 0\.25・攻撃力 −0\.10・剥奪 40%・斥け$/);
    // [M-UI-HUD]「削る量」カードには量だけを示し、中断などは効き目の行に譲る
    expect(rich.harm).toMatch(/^HP −\d+ VP −\d+$/);
    expect(view.cards.find((card) => card.name === 'MIND')!.harm).toBeNull();
    expect(view.cards.find((card) => card.name === 'MIND')!.effects).toEqual([{ kind: 'MIND', cap: '気', parts: ['VP +2', 'PP = VP×1'] }]);
    const both = martialAction('BOTH', { atk: 5, dmg_hp: 100, deploy_ap: 26, decay_ap: 70, def_efficiency: 0, target_scope: 'PARTY', step_recovery: 5 });
    const mixed = createDuel({ heroMaxHp: 60, heroActs: [MIND], enemyMaxHp: 40, enemyActs: [both] });
    syncWatchKeys(mixed);
    const foe = buildBattleView({ state: mixed, deps: NO_SUMMON_DEPS, naming }).columns.flatMap((column) => column.cards).find((card) => card.name === 'BOTH')!;
    // 敵軍の手でも、2つの効果（攻撃と壁）を両方示す
    expect(foe.effects.map((effect) => effect.kind)).toEqual(['HIT', 'WALL', 'DEFENSE']);
    expect(foe.effects.slice(1).map((effect) => effect.parts.join('・'))).toEqual(['AP 26・自陣の全員・着地で ×0.3', '防 ×0']);
  });

  it('防がれる手：射程内の相手すべての防御力が攻撃力を上回るときだけ、削る量を暗くする印を持つ', () => {
    const CUT = martialAction('CUT', { atk: 12, dmg_hp: 100 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, CUT], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const enemy = state.units.find((unit) => unit?.side === 'FOE')!;
    const blocked = () => buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards.find((card) => card.name === 'CUT')!.harmBlocked;
    enemy.ap = 12;
    expect(blocked()).toBe(false); // 攻撃力と同じ防御力は破れる
    enemy.ap = 13;
    expect(blocked()).toBe(true);
  });

  it('いま出せば当たる手：発動の前に守りが切れるなら、今は防がれていても打ち消し線の印を持たない', () => {
    const CUT = martialAction('CUT', { atk: 12, dmg_hp: 100 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, CUT], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const enemy = state.units.find((unit) => unit?.side === 'FOE')!;
    enemy.ap = 13;
    const card = () => buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards.find((entry) => entry.name === 'CUT')!;
    expect(card().harmBlocked).toBe(true);
    const id = state.units.find((unit) => unit?.side === 'MINE')!.acts.find((action) => action.master_ref === 'CUT')!.instance_id;
    state.watch_prev_met[id] = { ...state.watch_prev_met[id]!, HIT_FRONT: true };
    expect(card().harmBlocked).toBe(false);
  });

  it('届かない手：相手がいて、いずれも射程内にいないときだけ印を持つ', () => {
    const CUT = martialAction('CUT', { atk: 12, dmg_hp: 100, range: 1 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, CUT], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const far = () => buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards.find((card) => card.name === 'CUT')!.outOfRange;
    expect(far()).toBe(false);
    const hero = findUnit(state, 'MINE');
    state.units[0] = hero;
    state.units[1] = null;
    hero.pos_idx = 0;
    expect(far()).toBe(true);
  });

  it('何も得られない心気のカード：VPが0の無想だけに印を付け、VPを得たら外す', () => {
    const MUSO = makeAction('MUSO', { gain_vp: 0, charge_pp: 133, step_thought: 0, step_startup: 9, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, MUSO], enemyMaxHp: 40, enemyActs: [MUSO] });
    syncWatchKeys(state);
    const idle = () =>
      buildBattleView({ state, deps: NO_SUMMON_DEPS, naming })
        .columns.flatMap((column) => column.cards)
        .filter((card) => card.idle)
        .map((card) => `${card.side}:${card.name}`);
    expect(idle()).toEqual(['MINE:MUSO']);
    state.units.find((unit) => unit?.side === 'MINE')!.vp = 3;
    expect(idle()).toEqual([]);
  });

  it('削る量：何も削らない武技は中断と示し、バトルの外では渡されたレベルで求めた量を示す', () => {
    const CUT = martialAction('CUT', { atk: 999, dmg_hp: 0, stun: true });
    const DRAIN = martialAction('DRAIN', { atk: 55, dmg_hp: 0, dmg_pp: 268 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [MIND, CUT, DRAIN], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const cards = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards;
    expect(cards.find((card) => card.name === 'CUT')!.harm).toBe('中断');
    expect(cards.find((card) => card.name === 'DRAIN')!.harm).toMatch(/^PP −\d+$/);
    const params = (name: string) => state.units.flatMap((unit) => unit?.acts ?? []).find((act) => act.master_ref.includes(name))!.base_params;
    expect(baseHarmOf(params('CUT'), 3)).toBe('中断');
    // 同じレベルなら、バトルのカードと同じ量になる。
    expect(baseHarmOf(params('DRAIN'), state.scene_level)).toBe(cards.find((card) => card.name === 'DRAIN')!.harm);
    expect(baseHarmOf({ ...params('CUT'), dmg_hp: 200 }, 3)).toBe('HP −6');
    expect(baseHarmOf({ ...params('CUT'), dmg_hp: 200 }, 8)).toBe('HP −16');
  });

  it('タイムラインと停止事由を含み、指示可能かどうかを示す', () => {
    const state = createScene({
      sceneLevel: 3,
      heroMaxHp: 60,
      heroActionOrder: HERO_INIT_ACTIONS,
      heroInitUses: HERO_INIT_USES,
      enemyRecord: ENEMY_MASTERS.ENEMY_LEF,
      actionMasters: ACTION_MASTERS,
    });
    syncWatchKeys(state);
    state.pause_reason = { code: 'STEP0_READY', unit_id: null, instance_id: null, watch_kind: null, remaining_steps: null, watch_also: [] };
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view.timeline.start).toBe(0);
    expect(view.timeline.lanes).toHaveLength(2);
    expect(view.pauseReason?.code).toBe('STEP0_READY');
    expect(view.instructable).toBe(false); // [V-NUM-OPENING] 開幕は実行可能手がない
    expect(view.cards.map((card) => card.name)).toHaveLength(6);
  });
});

describe('[M-FIELD-GRID] 盤面カラムのビューモデル', () => {
  it('4マスを並べ、空きマスはプレートもアクションも持たない', () => {
    const { state } = duel();
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view.columns.map((column) => column.posIdx)).toEqual([0, 1, 2, 3]);
    expect(view.columns[0]).toMatchObject({ plate: null, cards: [] });
    expect(view.columns[3]).toMatchObject({ plate: null, cards: [] });
    expect(view.columns[1].plate?.side).toBe('MINE');
    expect(view.columns[2].plate?.side).toBe('FOE');
    expect(view.cards).toEqual(view.columns[1].cards); // 注目自軍ユニットの一覧は当該マスの一覧と同一
  });

  it('敵軍のカードは提示のみで、監視トグルも確定の対象も持たない', () => {
    const { state } = duel();
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    const foe = view.columns[2].cards;
    expect(foe.length).toBeGreaterThan(0);
    expect(foe.every((card) => card.watch.length === 0)).toBe(true);
    expect(foe.every((card) => !card.executable)).toBe(true);
    expect(view.columns[1].cards.every((card) => card.watch.length === 5)).toBe(true);
  });

  it('実行中カードは経過・基準ステップ数を持ち、思考中は蓄積の充足率を示す', () => {
    const { state, hero } = duel();
    hero.elapsed_thought = 5;
    const waiting = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(waiting.columns[1].plate).toMatchObject({ thought: 5, running: null });
    expect(waiting.columns[1].cards.find((card) => card.name === 'MIND')?.thoughtProgress).toBe(25); // 5 / 20
    setStartup(hero, 'HIT', 4);
    const acting = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(acting.columns[1].plate?.running).toMatchObject({ phase: 'STARTUP', elapsed: 4, required: 10, stateLabel: '発生中' });
    expect(acting.columns[1].cards.find((card) => card.name === 'HIT')?.running).toBe(true);
  });
});

describe('[M-UI-HUD]［判定プレビュー］注目中のアクションへの問い合わせ', () => {
  it('実行可能な自軍アクションの見込みをインスタンスIDから引ける', () => {
    const { state, hero } = duel();
    hero.pp = 5;
    hero.elapsed_thought = 5;
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!;
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming).preview).toEqual(previewOf(state, hero, hit, NO_SUMMON_DEPS));
  });

  it('実行できないアクションと敵軍の手札は見込みを提示しない', () => {
    const { state, hero, enemy } = duel();
    hero.elapsed_thought = 5; // PP不足のまま（HIT の実効消費PPは2）
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!;
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming)).toMatchObject({ preview: null, stamps: [], deltas: [], timeline: null });
    const mind = hero.acts[0]; // 思考蓄積待ち（必要思考20）
    expect(focusPreview(state, mind.instance_id, NO_SUMMON_DEPS, naming)).toMatchObject({ preview: null, stamps: [], timeline: null });
    // 敵軍の手札は理由も示さない。
    expect(focusPreview(state, enemy.acts[0].instance_id, NO_SUMMON_DEPS, naming)).toEqual({
      preview: null,
      fireStep: null,
      stamps: [],
      runningStamps: null,
      deltas: [],
      arrival: null,
      thoughtLosses: [],
      timeline: null,
      lock: null,
    });
    expect(focusPreview(state, 'ACT_MISSING', NO_SUMMON_DEPS, naming)).toEqual({
      preview: null,
      fireStep: null,
      stamps: [],
      runningStamps: null,
      deltas: [],
      arrival: null,
      thoughtLosses: [],
      timeline: null,
      lock: null,
    });
  });

  it('自軍の実行できないアクションは、実行できない理由を示す', () => {
    const { state, hero } = duel();
    hero.elapsed_thought = 5;
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!; // 必要思考5・消費PP2
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming).lock?.reasons).toEqual([
      { kind: 'COST', label: 'PP', need: 2, have: 0, strict: false },
    ]);
    const mind = hero.acts[0]; // 必要思考20
    expect(focusPreview(state, mind.instance_id, NO_SUMMON_DEPS, naming).lock?.reasons).toEqual([
      { kind: 'THOUGHT', elapsed: 5, required: 20 },
    ]);
    const sealed = hero.acts.find((action) => action.master_ref === 'SEALED')!;
    sealed.seal_accum = 100;
    sealed.uses_left = 0;
    expect(focusPreview(state, sealed.instance_id, NO_SUMMON_DEPS, naming).lock?.reasons).toEqual([
      { kind: 'NO_USES' },
      { kind: 'SEALED', seal: '1.00' },
    ]);
    setStartup(hero, 'HIT', 1); // 実行中のユニットは、どの手も実行できない
    expect(focusPreview(state, mind.instance_id, NO_SUMMON_DEPS, naming).lock?.reasons[0]).toEqual({
      kind: 'RUNNING',
      stateLabel: '発生中',
    });
  });

  it('実行中（発生中）のアクションは自軍・敵軍いずれも提示する', () => {
    const { state, hero, enemy } = duel();
    setStartup(hero, 'HIT', 4);
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!;
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming).stamps).toMatchObject([{ kind: 'HIT', running: true }]);
    setStartup(enemy, 'MIND', 2);
    const foeMind = enemy.acts[0];
    expect(focusPreview(state, foeMind.instance_id, NO_SUMMON_DEPS, naming).preview).toEqual(
      previewOf(state, enemy, foeMind, NO_SUMMON_DEPS),
    );
  });

  it('武技は注目した時点の仮定として、対象マスへの着弾予測を伴う', () => {
    const { state, hero } = duel();
    hero.pp = 5;
    hero.elapsed_thought = 20; // いずれの手も実行可能な局面
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!;
    // 発生10の武技。命中見込みと、発動ステップ・HPの推移を対象マスに示す。
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming).stamps).toEqual([
      {
        unitId: hero.unit_id,
        side: 'MINE',
        posIdx: 2,
        kind: 'HIT',
        running: false,
        actionName: 'HIT',
        atk: 20,
        defense: 0,
        damage: 9,
        hpBefore: 40,
        hpAfter: 31,
        fireStep: 10,
      },
    ]);
    // 心気は実行するユニット自身のマスに、加算後のVPと充填後のPPを示す（「戦域への提示」）。
    expect(focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming).stamps).toMatchObject([
      { posIdx: hero.pos_idx, kind: 'MIND', effects: [{ key: 'VP' }, { key: 'PP' }] },
    ]);
    // 体勢は自身のマスに、発動後の防御力を示す（GUARD の消費PPは9）。
    hero.pp = 9;
    expect(focusPreview(state, hero.acts[2].instance_id, NO_SUMMON_DEPS, naming).stamps).toMatchObject([
      { posIdx: hero.pos_idx, kind: 'STANCE', effects: [{ key: 'DEF', before: 0, after: 60 }] },
    ]);
    // 発動のステップは判定欄の先頭にも示す。
    expect(focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming).fireStep).toBe(10);
  });

  it('召喚で前の仮身が消えるときは、そのマスに「消える」を示す', () => {
    const call = makeAction('CALL', { summon_id: 'NEW', step_startup: 0, step_recovery: 0 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [call], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    const deps = { ...NO_SUMMON_DEPS, createCreature: () => ({ ...structuredClone(hero), unit_id: 'NEW', unit_kind: 'CREATURE' as const, pos_idx: 0, elapsed_thought: 0 }) };
    const stamps = () => focusPreview(state, hero.acts[0].instance_id, deps, naming).stamps;
    expect(stamps()).toMatchObject([{ kind: 'SUMMON', posIdx: 0 }]);
    // 「名札への反映」現れる仮身の名札と、実行者が失う思考
    hero.elapsed_thought = 12;
    expect(focusPreview(state, hero.acts[0].instance_id, deps, naming)).toMatchObject({
      arrival: { unitId: 'NEW', posIdx: 0, isCreature: true, thought: 0 },
      thoughtLosses: [hero.unit_id],
    });
    state.units[0] = { ...structuredClone(hero), unit_id: 'OLD', unit_kind: 'CREATURE', pos_idx: 0, acts: [] };
    expect(stamps()).toMatchObject([
      { kind: 'VANISH', posIdx: 0, creatureName: HERO_INIT_UNIT.display_name },
      { kind: 'SUMMON', posIdx: 0 },
      { kind: 'THOUGHT_LOST', posIdx: 1, thoughtLost: 12 },
    ]);
  });

  it('隊列交代は、入れ替わる二人のマスに、移る先と失う思考を示す', () => {
    const swap = makeAction('SWAP', { is_swap: true, step_startup: 0, step_recovery: 0 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [swap], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    state.units[0] = { ...structuredClone(hero), unit_id: 'MATE', unit_kind: 'CREATURE', pos_idx: 0, acts: [], elapsed_thought: 3 };
    const stamps = focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming).stamps;
    expect(stamps).toMatchObject([
      { kind: 'SWAP', posIdx: 1, posIdxAfter: 0 },
      { kind: 'SWAP', posIdx: 0, posIdxAfter: 1, thoughtLost: 3 },
    ]);
    expect(stamps[0]).not.toHaveProperty('thoughtLost');
    // 「名札への反映」思考がたまっている者だけ、蓄積が0になることを映す
    expect(focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming)).toMatchObject({ arrival: null, thoughtLosses: ['MATE'], deltas: [] });
  });
});

describe('[M-UI-HUD]［判定プレビュー］発生中アクションの着弾予測', () => {
  it('発生中のユニットの見込みは、選択や注目によらず常に戦域へ示される', () => {
    const { state, hero } = duel();
    setStartup(hero, 'HIT', 4); // 発生10のうち4経過、残6で着弾
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view.stamps).toEqual([
      {
        unitId: hero.unit_id,
        side: 'MINE',
        posIdx: 2,
        kind: 'HIT',
        running: true,
        actionName: 'HIT',
        atk: 20,
        defense: 0,
        damage: 9,
        hpBefore: 40,
        hpAfter: 31,
        fireStep: 6,
      },
    ]);
  });

  it('攻撃力が防御力に満たない場合は回避として示す', () => {
    const { state, hero, enemy } = duel();
    enemy.ap = 40; // 防御力 40 > 攻撃力 20
    setStartup(hero, 'HIT', 0);
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view.stamps).toMatchObject([{ posIdx: 2, kind: 'MISS', atk: 20, defense: 40, damage: 0 }]);
  });

  it('思考中・硬直中のユニットは着弾予測を持たない', () => {
    const { state, hero } = duel();
    expect(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps).toEqual([]);
    setRecovery(hero, 'HIT', 10, 2);
    expect(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps).toEqual([]);
  });
});

describe('[M-UI-HUD]［判定プレビュー］注目中の仮定を映す札', () => {
  const FOE_HIT = martialAction('FOE_HIT', { atk: 20, dmg_hp: 300, step_startup: 20, step_recovery: 5 });
  const WALL = makeAction('WALL', { deploy_ap: 30, def_efficiency: 200, step_startup: 5, step_recovery: 30 });
  const STUN = martialAction('STUN', { atk: 20, dmg_hp: 100, stun: true, step_startup: 5, step_recovery: 5 });
  const SLOW_STUN = martialAction('SLOW_STUN', { atk: 20, dmg_hp: 100, stun: true, step_startup: 12, step_recovery: 5 });
  const KILL = martialAction('KILL', { atk: 20, dmg_hp: 9000, step_startup: 5, step_recovery: 5 });
  const SWAP = makeAction('SWAP', { is_swap: true, step_startup: 0, step_recovery: 5 });
  // 敵の武技が発生20のうち10経過（残り10で着弾）している局面。
  const threatened = () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [WALL, STUN, SLOW_STUN, KILL, MIND], enemyMaxHp: 40, enemyActs: [FOE_HIT] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    hero.elapsed_thought = 20;
    setStartup(enemy, 'FOE_HIT', 10);
    const focus = (classId: string) =>
      focusPreview(state, hero.acts.find((action) => action.master_ref === classId)!.instance_id, NO_SUMMON_DEPS, naming);
    return { state, hero, enemy, focus };
  };

  it('体勢で受け止める手は、被弾の札を回避に替え、素の見込みを添える。state は変えない', () => {
    const { state, hero, focus } = threatened();
    const before = structuredClone(state);
    expect(buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps).toMatchObject([{ kind: 'HIT', damage: 9, fireStep: 10 }]);
    expect(focus('WALL').runningStamps).toMatchObject([
      { kind: 'MISS', posIdx: hero.pos_idx, defense: 60, damage: 0, fireStep: 10, change: { from: { kind: 'HIT', damage: 9 } } },
    ]);
    expect(state).toEqual(before);
  });

  it('スタンで止める手は、実行者のマスに中断とその成立のステップを示す', () => {
    const { enemy, focus } = threatened();
    expect(focus('STUN').runningStamps).toMatchObject([
      { kind: 'INTERRUPT', posIdx: enemy.pos_idx, fireStep: 5, change: { from: { kind: 'HIT', damage: 9 } } },
    ]);
  });

  it('間に合わないスタンや効かない手では、札は素のまま変化を持たない', () => {
    const { state, focus } = threatened();
    const base = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps;
    expect(focus('SLOW_STUN').runningStamps).toEqual(base);
    expect(focus('MIND').runningStamps).toEqual(base);
  });

  it('発動の前に倒せる手は、元のマスに不発を残す', () => {
    const { hero, focus } = threatened();
    expect(focus('KILL').runningStamps).toMatchObject([
      { kind: 'CANCEL', posIdx: hero.pos_idx, damage: 0, change: { from: { kind: 'HIT', damage: 9 } } },
    ]);
  });

  it('素の見込みで既に中断・不発となる札は、注目した手による変化とは示さない', () => {
    const { state, hero, enemy } = threatened();
    const mate = placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 40, acts: [MIND], counter: { instance_id_seq: 100 } });
    syncWatchKeys(state);
    mate.elapsed_thought = 20;
    setStartup(hero, 'STUN', 0);
    const interrupted = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps.filter((stamp) => stamp.unitId === enemy.unit_id);
    expect(interrupted).toMatchObject([{ kind: 'INTERRUPT', fireStep: 5 }]);
    const focused = focusPreview(state, mate.acts[0].instance_id, NO_SUMMON_DEPS, naming).runningStamps;
    expect(focused?.every((stamp) => stamp.change === undefined)).toBe(true);
    setStartup(hero, 'KILL', 0);
    const gone = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).stamps.filter((stamp) => stamp.unitId === enemy.unit_id);
    expect(gone).toMatchObject([{ kind: 'CANCEL' }]);
    const after = focusPreview(state, mate.acts[0].instance_id, NO_SUMMON_DEPS, naming).runningStamps;
    expect(after?.every((stamp) => stamp.change === undefined)).toBe(true);
  });

  it('即時型の隊列交代は、いま立っているマスに、射程外と新たな被弾を示す', () => {
    const state = createDuel({ heroMaxHp: 60, heroActs: [SWAP], enemyMaxHp: 40, enemyActs: [FOE_HIT] });
    const hero = findUnit(state, 'MINE');
    const mate = placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 40, acts: [MIND], counter: { instance_id_seq: 100 } });
    syncWatchKeys(state);
    setStartup(findUnit(state, 'FOE'), 'FOE_HIT', 10);
    const stamps = focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming).runningStamps;
    expect(stamps).toHaveLength(2);
    expect(stamps?.find((stamp) => stamp.posIdx === mate.pos_idx)).toMatchObject({ kind: 'HIT', change: { from: null } });
    expect(stamps?.find((stamp) => stamp.posIdx === hero.pos_idx)).toMatchObject({ kind: 'OUT', change: { from: { kind: 'HIT' } } });
  });

  it('「不発の見込み」発動の前に倒される手は、指示の前も後も、注目の有無によらず不発と示す', () => {
    const FAST = martialAction('FAST', { atk: 50, dmg_hp: 9900, step_startup: 5 });
    const SLOW = martialAction('SLOW', { atk: 50, dmg_hp: 300, step_startup: 20 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [SLOW], enemyMaxHp: 40, enemyActs: [FAST] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    const enemy = findUnit(state, 'FOE');
    setStartup(enemy, 'FAST', 0);
    const id = hero.acts[0].instance_id;
    const doomed = { preview: { kind: 'CANCEL' }, stamps: [{ kind: 'CANCEL', posIdx: enemy.pos_idx, damage: 0 }] };
    expect(focusPreview(state, id, NO_SUMMON_DEPS, naming)).toMatchObject(doomed);
    setStartup(hero, 'SLOW', 0);
    expect(focusPreview(state, id, NO_SUMMON_DEPS, naming)).toMatchObject(doomed);
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view).toMatchObject({ preview: { kind: 'CANCEL' }, previewInstanceId: id });
    expect(view.stamps.find((stamp) => stamp.unitId === hero.unit_id)).toMatchObject({ kind: 'CANCEL' });
  });

  it('隊列交代は交代後の位置を、HPを削らない武技は効き目の語を、札に示す', () => {
    const JAB = martialAction('JAB', { atk: 20, dmg_hp: 0, stun: true, step_startup: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [SWAP, JAB], enemyMaxHp: 40, enemyActs: [MIND] });
    const hero = findUnit(state, 'MINE');
    placeUnit(state, { side: 'MINE', kind: 'CREATURE', pos: 0, maxHp: 40, acts: [MIND], counter: { instance_id_seq: 100 } });
    syncWatchKeys(state);
    const stamps = (index: number) => focusPreview(state, hero.acts[index].instance_id, NO_SUMMON_DEPS, naming).stamps;
    expect(stamps(0)).toMatchObject([
      { kind: 'SWAP', posIdx: hero.pos_idx, posIdxAfter: 0 },
      { kind: 'SWAP', posIdx: 0, posIdxAfter: hero.pos_idx },
    ]);
    expect(stamps(1)).toMatchObject([{ kind: 'HIT', damage: 0, mainEffect: '中断' }]);
  });

  it('発生中の手や実行できない手への注目では、仮定を置かない', () => {
    const { enemy, state, hero } = threatened();
    expect(focusPreview(state, enemy.acts[0].instance_id, NO_SUMMON_DEPS, naming).runningStamps).toBeNull();
    hero.elapsed_thought = 0;
    expect(focusPreview(state, hero.acts[4].instance_id, NO_SUMMON_DEPS, naming).runningStamps).toBeNull();
  });
});

describe('[M-UI-HUD]［判定プレビュー］ユニットプレートへの反映', () => {
  it('通常アクションは指示確定で確定する消費のみを映し、発動時の効果は映さない', () => {
    const { state, hero } = duel();
    hero.pp = 5;
    hero.elapsed_thought = 5;
    const hit = hero.acts.find((action) => action.master_ref === 'HIT')!; // 発生10の武技
    const focus = focusPreview(state, hit.instance_id, NO_SUMMON_DEPS, naming);
    // 実効消費PP2はこの時点で支払う。着弾は発動時のため、対象側の見込みは持たない。
    expect(focus.deltas).toEqual([{ unitId: hero.unit_id, tone: 'SELF', hp: null, vp: null, pp: 3, ap: null }]);
  });

  it('即時型アクションは発動時の効果まで映す', () => {
    const INSTANT_MIND = makeAction('INSTANT_MIND', { gain_vp: 2, charge_pp: 100, step_thought: 0, step_startup: 0, step_recovery: 5 });
    const state = createDuel({ heroMaxHp: 60, heroActs: [INSTANT_MIND], enemyMaxHp: 40, enemyActs: [MIND] });
    syncWatchKeys(state);
    const hero = findUnit(state, 'MINE');
    expect(focusPreview(state, hero.acts[0].instance_id, NO_SUMMON_DEPS, naming).deltas).toEqual([
      { unitId: hero.unit_id, tone: 'SELF', hp: null, vp: 2, pp: 2, ap: null },
    ]);
  });

  it('発生中の通常アクションは、着弾の見込みをプレートへ映さない（戦域の着弾予測で示す）', () => {
    const { state, hero } = duel();
    setStartup(hero, 'HIT', 4);
    const view = buildBattleView({ state, deps: NO_SUMMON_DEPS, naming });
    expect(view.stamps).toMatchObject([{ kind: 'HIT', hpAfter: 31 }]);
  });
});

describe('[M-UI-HUD]［実効消費コスト］不足しているリソースの提示', () => {
  // 最大HP30・消費PP3のアクション1枚だけを持つ局面を、消費HPと所持PPを変えて組む。
  const costsWith = (costHp: number, pp: number) => {
    const state = createDuel({
      heroMaxHp: 30,
      heroActs: [makeAction('COST', { cost_hp: costHp, cost_pp: 3, step_startup: 5 })],
      enemyMaxHp: 40,
      enemyActs: [MIND],
    });
    syncWatchKeys(state);
    findUnit(state, 'MINE').pp = pp;
    return buildBattleView({ state, deps: NO_SUMMON_DEPS, naming }).cards[0].costs;
  };

  it('リソースごとに払えるかどうかを示す（HPは支払い後に残る必要がある）', () => {
    // HP30 に対し消費HP30：支払うと0になるため払えない（[M-PIPE-SUICIDE]）。PPは同値まで払える。
    expect(costsWith(30, 3)).toEqual([
      { label: 'HP', value: 30, short: true },
      { label: 'PP', value: 3, short: false },
    ]);
    expect(costsWith(29, 2)).toEqual([
      { label: 'HP', value: 29, short: false },
      { label: 'PP', value: 3, short: true },
    ]);
  });
});

describe('[M-UI-HUD]「終の一拍の前触れ」', () => {
  const COUNTER = martialAction('ACT_ROOT_COUNTER', { atk: 999, step_thought: 313, step_startup: 1 });
  const STRIKE = martialAction('ACT_ROOT_MARTIAL', { atk: 999, step_thought: 550, step_startup: 1 });

  function omenAt(thought: number, side: 'MINE' | 'FOE' = 'FOE', state = 'THOUGHT'): { omen: number; imminent: boolean } {
    const battle = createDuel({ heroMaxHp: 60, heroActs: [COUNTER, STRIKE], enemyMaxHp: 40, enemyActs: [COUNTER, STRIKE] });
    syncWatchKeys(battle);
    const unit = findUnit(battle, side);
    if (state === 'STARTUP') {
      setStartup(unit, 'ACT_ROOT_COUNTER', 0);
    }
    unit.elapsed_thought = thought;
    const view = buildBattleView({ state: battle, deps: NO_SUMMON_DEPS, naming });
    const column = view.columns.find((entry) => entry.plate?.unitId === unit.unit_id)!;
    return { omen: column.plate!.rootOmen, imminent: column.cards.some((card) => card.rootImminent) };
  }

  it('敵の思考が拍止めの必要思考に達すると現れ、終の一拍へ向けて強まり、9割でカードも明滅する', () => {
    expect(omenAt(312)).toEqual({ omen: 0, imminent: false });
    expect(omenAt(313)).toEqual({ omen: 10, imminent: false });
    expect(omenAt(494).omen).toBeGreaterThan(omenAt(400).omen);
    expect(omenAt(494).imminent).toBe(false);
    expect(omenAt(495).imminent).toBe(true);
    expect(omenAt(550)).toEqual({ omen: 100, imminent: true });
  });

  it('セインの側は光だけを示してカードは明滅させず、思考中でない間は示さない', () => {
    expect(omenAt(550, 'MINE')).toEqual({ omen: omenAt(550).omen, imminent: false });
    expect(omenAt(550, 'FOE', 'STARTUP').omen).toBe(0);
    expect(omenAt(312, 'MINE').omen).toBe(0);
    expect(omenAt(550, 'MINE', 'STARTUP').omen).toBe(0);
  });
});
