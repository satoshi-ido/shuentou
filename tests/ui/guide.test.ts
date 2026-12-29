// [M-UI-GUIDE] 初めての操作の誘導。示す誘導の選び方と、習得の記録。

import { describe, expect, it } from 'vitest';
import type { ActionCardView, BattleView } from '../../src/ui/view/battle-view.js';
import { guideOf, GUIDE_STORAGE_KEY, loadGuide, saveGuide, type GuideSkill } from '../../src/ui/view/guide.js';

const card = (instanceId: string, over: Partial<ActionCardView> = {}): ActionCardView =>
  ({ instanceId, icon: 'MIND', rank: 1, executable: false, stepThought: 100, costs: [], ...over }) as ActionCardView;
const strike = (executable: boolean): ActionCardView =>
  card('strike', { icon: 'MARTIAL', executable, rank: executable ? 0 : 2, costs: [{ label: 'PP', value: 2, short: !executable }] });

function view(cards: readonly ActionCardView[], running = false): BattleView {
  const hero = { unitId: 'hero', side: 'MINE', isMaster: true, running: running ? {} : null };
  const foe = { unitId: 'foe', side: 'FOE', isMaster: true, running: null };
  return { plates: [hero, foe], columns: [{ posIdx: 1, plate: hero, cards }, { posIdx: 2, plate: foe, cards: [card('foe-act', { executable: true })] }] } as unknown as BattleView;
}
const pick = (cards: readonly ActionCardView[], learned: readonly GuideSkill[], over: { worldStopped?: boolean; struck?: boolean; undone?: boolean; running?: boolean } = {}) =>
  guideOf({ view: view(cards, over.running), learned: new Set(learned), worldStopped: over.worldStopped ?? true, undone: over.undone ?? false, struck: over.struck ?? false });

describe('[M-UI-GUIDE] 示す誘導', () => {
  it('最初の手が使えるまでは、最も早く使える手を待たせる', () => {
    expect(pick([card('late', { stepThought: 300 }), card('mind'), strike(false)], [], { worldStopped: false })).toEqual({ kind: 'WAIT', card: 'mind' });
    expect(pick([card('mind')], [], { running: true })).toBeNull();
  });

  it('使えるようになった自軍の手を指し、指示を習得すると示さない', () => {
    const cards = [card('mind', { executable: true, rank: 0 })];
    expect(pick(cards, [], { worldStopped: false })).toEqual({ kind: 'CARD', card: 'mind' });
    expect(pick(cards, ['CARD', 'RESUME'])).toBeNull();
  });

  it('止まっている間、取消・武技・再開の順に優先する', () => {
    expect(pick([strike(true)], ['CARD'], { struck: true })).toEqual({ kind: 'UNDO', heroId: 'hero' });
    expect(pick([strike(true)], ['CARD', 'UNDO'], { struck: true })).toEqual({ kind: 'MARTIAL', heroId: 'hero', foeId: 'foe', cards: ['strike'] });
    expect(pick([strike(false)], ['CARD'])).toEqual({ kind: 'RESUME' });
    expect(pick([strike(true)], ['CARD', 'MARTIAL', 'RESUME'])).toEqual({ kind: 'PASS', cards: ['strike'] });
    expect(pick([strike(true)], ['CARD', 'MARTIAL', 'RESUME', 'PASS'])).toBeNull();
  });

  it('見送りは、武技と再開を習得した後、使える手があるときに限って示す', () => {
    const mind = card('mind', { executable: true, rank: 0 });
    expect(pick([mind], ['CARD', 'RESUME'])).toBeNull();
    expect(pick([strike(false)], ['CARD', 'MARTIAL', 'RESUME'])).toBeNull();
    expect(pick([mind], ['CARD', 'MARTIAL', 'RESUME'])).toEqual({ kind: 'PASS', cards: ['mind'] });
    expect(pick([mind], ['CARD', 'MARTIAL', 'RESUME'], { undone: true })).toBeNull();
  });

  it('待ち進めは、再開を習得した後、使える手が無いときに、最も早く使える待てるカードを指す', () => {
    const cards = [
      card('late', { awaitable: true, stepThought: 300 }),
      card('mind', { awaitable: true }),
      card('idle', { awaitable: true, idle: true, stepThought: 10 }),
      strike(false),
    ];
    const ready = card('ready', { executable: true, rank: 0 });
    expect(pick(cards, ['CARD'])).toEqual({ kind: 'RESUME' });
    expect(pick(cards, ['CARD', 'RESUME'])).toEqual({ kind: 'AWAIT', card: 'mind' });
    expect(pick(cards, ['CARD', 'RESUME', 'AWAIT'])).toBeNull();
    expect(pick([...cards, ready], ['CARD', 'RESUME'])).toBeNull();
    expect(pick(cards, ['CARD', 'RESUME'], { worldStopped: false })).toBeNull();
  });

  it('時間が進んでいる間は、指示を習得した後の誘導を示さない', () => {
    expect(pick([strike(true)], ['CARD'], { worldStopped: false, struck: true })).toBeNull();
  });
});

describe('[M-UI-GUIDE] 習得の記録', () => {
  it('端末ローカルに書き、読み戻す。壊れた値は未習得とする', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    expect(loadGuide(storage).size).toBe(0);
    saveGuide(storage, new Set<GuideSkill>(['CARD', 'UNDO']));
    expect([...loadGuide(storage)]).toEqual(['CARD', 'UNDO']);
    for (const broken of ['{', '{}', '["X", 1]']) {
      store.set(GUIDE_STORAGE_KEY, broken);
      expect(loadGuide(storage).size).toBe(0);
    }
  });
});
