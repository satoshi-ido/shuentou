// [M-UI-INTERMISSION]「供犠した従者の場所」

import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeDom, type FakeElement } from './fake-dom.js';
import { newGameSession } from '../../src/engine/game/save.js';
import { toImSnapshot } from '../../src/engine/run/snapshot.js';
import type { RunState } from '../../src/engine/run/state.js';
import { createContext, MASTERS, playBattle } from '../engine/game-fixtures.js';
import { attendantXs } from '../../src/ui/dom/screens.js';
import { actLineup, heroView } from '../../src/ui/view/intermission-view.js';

const [RINA, SECOND, THIRD] = ['ATTENDANT_01', 'ATTENDANT_02', 'ATTENDANT_03'] as const;
const party = (...ids: string[]): RunState['party'] => ids.map((attendant_id) => ({ attendant_id, inherit_state: 'SPENT' as const }));
const sceneAt = (order: number): string => Object.values(MASTERS.scenes).find((scene) => scene.order === order)!.scene_id;

// 指定した進行順をクリアした直後の継承の段。
function cleared(run: RunState, order: number): void {
  run.current_scene_id = sceneAt(order + 1);
  run.im_snapshots.push(toImSnapshot(run, order));
}

function setup(): RunState {
  const ctx = createContext({ saves: [] });
  const session = newGameSession(ctx);
  expect(playBattle(session, ctx)).toBe('WIN');
  return session.data.run;
}

beforeAll(() => {
  installFakeDom();
});

describe('actLineup', () => {
  it('供犠した従者の場所を同じ幕の間だけ残し、次の幕へは持ち越さない', () => {
    const run = setup();
    run.im_snapshots.length = 0;
    const orders = Object.values(MASTERS.scenes).filter((scene) => scene.act === 2).map((scene) => scene.order).sort((a, b) => a - b);
    const first = orders[0]!;
    run.party = party(RINA, SECOND, THIRD);
    cleared(run, first);
    expect(actLineup(run, MASTERS)).toEqual([RINA, SECOND, THIRD]);
    run.party = party(RINA, THIRD);
    run.sacrificed = [SECOND];
    expect(actLineup(run, MASTERS)).toEqual([RINA, SECOND, THIRD]);
    cleared(run, first + 1);
    expect(actLineup(run, MASTERS)).toEqual([RINA, SECOND, THIRD]);
    // 次の幕の最初のバトルを制した後
    cleared(run, orders[orders.length - 1]! + 1);
    expect(actLineup(run, MASTERS)).toEqual([RINA, THIRD]);
  });

  it('供犠を取り消すと元の並びに戻り、供犠していない不在の者は載せない', () => {
    const run = setup();
    const before = actLineup(run, MASTERS);
    run.sacrificed = [];
    run.party = [];
    expect(actLineup(run, MASTERS)).toEqual([]);
    run.sacrificed = [...before];
    expect(actLineup(run, MASTERS)).toEqual(before);
  });
});

describe('renderIntermission', () => {
  it('残る従者を元の位置に置き、供犠した従者は名だけを選べない形で残す', async () => {
    const { renderIntermission } = await import('../../src/ui/dom/screens.js');
    const run = setup();
    const lineup = [RINA, SECOND].map((attendantId) => ({ attendantId, name: attendantId, epithet: '二つ名' }));
    const slot = { ...lineup[0]!, inheritState: 'SPENT' as const, canSacrifice: false, plannedLabel: null };
    const view = {
      rewind: { count: 0, pending: false, pendingText: '' },
      objectiveStringId: null, sceneName: '', sceneNumber: '', slots: [slot], lineup,
      fallenFoe: null, heroFigure: null, heroX: 480, foeX: 800, selectedAttendantId: RINA,
      hero: heroView(run, '', String), heroChanged: [], planCount: 0, planTotal: 0, inheritDone: true, pool: [],
      canSettle: true, isActTransition: false, noAttendant: false, noticeText: '',
    };
    const handlers = new Proxy({}, { get: () => () => undefined }) as Parameters<typeof renderIntermission>[3];
    const root = renderIntermission(view, (id) => id, String, handlers) as unknown as FakeElement;
    const xs = attendantXs(2, 480);
    expect(root.findAll('pm')).toHaveLength(1);
    expect(root.findAll('pmp')).toHaveLength(1);
    expect((root.find('pm') as unknown as HTMLElement).style.left).toBe(`${xs[0]}px`);
    const lost = root.find('pm-lost');
    expect(lost?.text().replaceAll(' ', '')).toBe(`${SECOND}〈二つ名〉`);
    expect((lost as unknown as HTMLElement).style.left).toBe(`${xs[1]}px`);
    expect((lost as unknown as HTMLElement).dataset['attendantId']).toBeUndefined();
  });
});
