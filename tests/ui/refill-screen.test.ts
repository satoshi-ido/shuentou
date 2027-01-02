// [M-PROG-REFILL] アクト移行の段の提示：壇・移行の決済・補充候補プールの3要素。

import { attendantStrengths, COEFF_GAIN_TEXT } from '../../src/ui/format.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeDom, type FakeElement } from './fake-dom.js';
import { ATTENDANT_MASTERS } from '../../src/data/generated/attendant-masters.js';
import { HERO_INIT_UNIT } from '../../src/data/generated/hero-init.js';
import { enterTransition, settleIntermission } from '../../src/engine/game/intermission.js';
import { confirmRefill } from '../../src/engine/game/intermission.js';
import { newGameSession } from '../../src/engine/game/save.js';
import type { GameSession } from '../../src/engine/game/session.js';
import type { RunState } from '../../src/engine/run/state.js';
import { createContext, MASTERS, playBattle } from '../engine/game-fixtures.js';
import { refillView } from '../../src/ui/view/intermission-view.js';
import { lanternView } from '../../src/ui/view/lantern-view.js';
import { attendantEpithet, attendantName } from '../../src/ui/view/screen-view.js';

beforeAll(() => {
  installFakeDom();
});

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

// アクト1最終シーンを制し、アクト移行の段へ進んだ局面。
function transition(): { session: GameSession; ctx: ReturnType<typeof createContext>; run: RunState } {
  const ctx = createContext({ saves: [] });
  const session = newGameSession(ctx);
  expect(playBattle(session, ctx)).toBe('WIN');
  settleIntermission(session, ctx);
  expect(playBattle(session, ctx)).toBe('WIN');
  enterTransition(session, ctx);
  expect(session.data.run.intermission_stage).toBe('TRANSITION');
  return { session, ctx, run: session.data.run };
}

function viewOf(run: RunState) {
  return refillView(
    run,
    MASTERS,
    HERO_INIT_UNIT.display_name,
    (attendantId) => attendantName(ATTENDANT_MASTERS, attendantId),
    (attendantId) => attendantEpithet(ATTENDANT_MASTERS, attendantId),
    (slotCount, remainCount) => `残り ${remainCount} / ${slotCount}`,
    '',
  );
}

describe('[M-PROG-REFILL] アクト移行の提示', () => {
  it('移行の決済は、インターミッション開始時からの前後で示す', () => {
    const view = viewOf(transition().run);
    expect([view.fromAct, view.toAct]).toEqual([1, 2]);
    expect([view.capacityBefore, view.capacityAfter]).toEqual([1, 2]);
    expect(view.survivors.map((entry) => entry.name)).toEqual(['リナ']);
    expect(view.slotCount).toBe(1);
    expect(view.filledCount).toBe(0);
    expect(view.remainCount).toBe(1);
    expect(view.heroHpAfter).toBe(60); // 全回復ボーナスの適用後
    expect(view.shortText).not.toBe('');
    // 候補は係数を伴う（[M-DATA-COEFFKEYS]）。
    const gald = view.pool.find((candidate) => candidate.name === 'ガルド');
    expect(gald?.joined).toBe(false);
    expect(gald?.strengths).toEqual(['最大HP加算が増える']);
    // 「使用回数が増える」はリナだけに示し、どの従者にも強みが1つ以上残る。
    const strengths = Object.values(MASTERS.attendants).map((attendant) => [attendant.display_name, attendantStrengths(attendant.coeffs)] as const);
    expect(strengths.filter(([, texts]) => texts.includes('使用回数が増える')).map(([name]) => name)).toEqual(['リナ']);
    expect(strengths.filter(([, texts]) => texts.length === 0)).toEqual([]);
    // 係数の値そのものは示さない（[M-DATA-COEFFKEYS]「係数の値を画面に出さないこと」）。
    expect(Object.values(COEFF_GAIN_TEXT).filter((text) => /[0-9×]/.test(text))).toEqual([]);
    for (const attendant of Object.values(MASTERS.attendants)) {
      expect(Object.keys(attendant.coeffs).filter((key) => COEFF_GAIN_TEXT[key] === undefined)).toEqual([]);
    }
  });

  it('[M-UI-INTERMISSION]「従者の補充の場」左に継続・空き枠、右に候補を並べ、迎え入れた従者は左の側へ移る', async () => {
    const { renderRefill } = await import('../../src/ui/dom/screens.js');
    const { session, ctx, run } = transition();
    const stage = { heroX: 480, heroFigure: null, rewind: { count: 0, pending: false, pendingText: '' } };
    const before = renderRefill(viewOf(run), stage, handlers, lanternView(run, MASTERS, 0)) as unknown as FakeElement;
    expect(before.findAll('rfig').map((node) => node.className)).toEqual([
      'pm rfig alive',
      'pm rfig slot', // 残りの補充可能数1枠
      'pm rfig dead',
      'pm rfig dead',
    ]);
    // セインは継承の場と同じ位置に置き、名札を置かない。名札は人物ごとに1枚。
    expect(before.find('im-hero')?.style.left).toBe('480px');
    expect(before.findAll('rfig-plate')).toHaveLength(4);
    // 同行する者は場の左の側、候補は右の側に置く。
    const xs = (node: FakeElement): number => Number.parseInt(node.style.left ?? '0', 10);
    const figures = before.findAll('rfig');
    expect(figures.slice(0, 2).every((node) => xs(node) < 560)).toBe(true);
    expect(figures.slice(2).every((node) => xs(node) >= 720)).toBe(true);
    expect(before.findAll('cand')).toHaveLength(2);
    expect(before.findAll('cand').every((card) => card.disabled)).toBe(false);
    expect(before.find('refill-side')?.text()).toContain('残り 1 / 1');
    // [M-REWIND-ROLLBACK]「入口」従者補充画面にも「再走：編成」を常置する
    expect(before.findAll('rbtn').map((node) => node.text().trim())).toContain('再走：編成');

    confirmRefill(session, ctx, 'ATTENDANT_02');
    const after = renderRefill(viewOf(session.data.run), stage, handlers, lanternView(session.data.run, MASTERS, 0)) as unknown as FakeElement;
    // 空き枠は埋まり、迎え入れた従者は左の側へ移って色を戻す。
    expect(after.findAll('rfig').map((node) => node.className)).toEqual(['pm rfig alive', 'pm rfig alive picked', 'pm rfig dead']);
    expect(after.findAll('rfig-plate')[1]?.text()).toContain('迎え入れた');
    expect(xs(after.findAll('rfig')[1] as FakeElement)).toBeLessThan(560);
    // 迎え入れた候補と、定員を満たした後の候補は、いずれも押せない。
    expect(after.findAll('cand').every((card) => card.disabled)).toBe(true);
    expect(after.find('refill-side')?.text()).not.toContain('残り');
  });
});
