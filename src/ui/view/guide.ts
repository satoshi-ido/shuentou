// [M-UI-GUIDE] 初めての操作の誘導。いまの局面と習得の記録から、示す誘導を1つ選ぶ（描画は dom/guide.ts）。

import type { ActionCardView, BattleView } from './battle-view.js';

export const GUIDE_SCENE = 'SCENE_1_01';
export const GUIDE_STORAGE_KEY = 'shuentou.guide';

export type GuideSkill = 'CARD' | 'UNDO' | 'MARTIAL' | 'RESUME' | 'AWAIT' | 'PASS';
const SKILLS: readonly GuideSkill[] = ['CARD', 'UNDO', 'MARTIAL', 'RESUME', 'AWAIT', 'PASS'];

export const PASS_SHOWS = 3; // 「見送り」を示す回数の上限

export type Guide =
  | { readonly kind: 'WAIT'; readonly card: string }
  | { readonly kind: 'CARD'; readonly card: string }
  | { readonly kind: 'UNDO'; readonly heroId: string }
  | { readonly kind: 'MARTIAL'; readonly heroId: string; readonly foeId: string | null; readonly cards: readonly string[] }
  | { readonly kind: 'RESUME' }
  | { readonly kind: 'AWAIT'; readonly card: string }
  | { readonly kind: 'PASS'; readonly cards: readonly string[] };

export interface GuideInput {
  readonly view: BattleView;
  readonly learned: ReadonlySet<GuideSkill>;
  readonly worldStopped: boolean; // バトルの時間が進んでいないか（再生速度 PAUSE を含む）
  readonly undone: boolean; // 「取消」で戻った場面か（次の確定操作まで）
  readonly struck: boolean; // セインが敵の武技で被弾し、その後まだ時間を進めていないか
}

export function spendsPp(card: Pick<ActionCardView, 'icon' | 'costs'>): boolean {
  return card.icon === 'MARTIAL' && card.costs.some((cost) => cost.label === 'PP' && cost.value > 0);
}

export function guideOf({ view, learned, worldStopped, undone, struck }: GuideInput): Guide | null {
  const hero = view.plates.find((plate) => plate.side === 'MINE' && plate.isMaster);
  if (hero === undefined) {
    return null;
  }
  const cards = view.columns.find((column) => column.plate?.unitId === hero.unitId)?.cards ?? [];
  const executable = cards.filter((card) => card.executable);
  if (!learned.has('CARD')) {
    if (executable.length > 0) {
      return { kind: 'CARD', card: executable[0].instanceId };
    }
    const waiting = cards.filter((card) => card.rank === 1).sort((a, b) => a.stepThought - b.stepThought)[0];
    return hero.running !== null || waiting === undefined ? null : { kind: 'WAIT', card: waiting.instanceId };
  }
  if (!worldStopped) {
    return null;
  }
  if (struck && !learned.has('UNDO')) {
    return { kind: 'UNDO', heroId: hero.unitId };
  }
  const martial = executable.filter(spendsPp);
  if (martial.length > 0 && !learned.has('MARTIAL')) {
    const foe = view.plates.find((plate) => plate.side === 'FOE' && plate.isMaster);
    return { kind: 'MARTIAL', heroId: hero.unitId, foeId: foe?.unitId ?? null, cards: martial.map((card) => card.instanceId) };
  }
  if (!learned.has('RESUME')) {
    return { kind: 'RESUME' };
  }
  // 「待ち進め」使える手が無ければ、最も早く使えるようになる待てるカードを押させる。
  const awaitable = cards.filter((card) => card.awaitable && !card.idle).sort((a, b) => a.stepThought - b.stepThought)[0];
  if (executable.length === 0 && awaitable !== undefined && !learned.has('AWAIT')) {
    return { kind: 'AWAIT', card: awaitable.instanceId };
  }
  return !undone && executable.length > 0 && learned.has('MARTIAL') && !learned.has('PASS')
    ? { kind: 'PASS', cards: executable.map((card) => card.instanceId) }
    : null;
}

// 習得の記録。セーブデータに含めず、端末ローカルに保持する。欠落・型違いは未習得として扱う。
export function loadGuide(storage: Pick<Storage, 'getItem'>): Set<GuideSkill> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(GUIDE_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(parsed) ? SKILLS.filter((skill) => parsed.includes(skill)) : []);
  } catch {
    return new Set();
  }
}

export function saveGuide(storage: Pick<Storage, 'setItem'>, learned: ReadonlySet<GuideSkill>): void {
  storage.setItem(GUIDE_STORAGE_KEY, JSON.stringify([...learned]));
}
