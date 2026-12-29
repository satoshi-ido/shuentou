// [M-UI-HUD]「燈の印」「回帰の数の増加」バトル画面・継承の場・従者の補充の画面で共に用いる、回帰の数の表示。

import { lanternMarkNode } from './icons.js';

// [M-META-COUNTERS]・[M-META-PENDING] 因果再走の累積回数と、巻き戻し保留の有無。
export interface RewindIndicator {
  readonly count: number;
  readonly pending: boolean;
  readonly pendingText: string; // 保留中に示す文言（文言マスタ由来）。保留がなければ空文字。
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

// [M-UI-HUD]「回帰の数の増加」示した回数と、増えた時刻。画面は描き直すたびに組み直すため、増えた後の光りは
// 経過の分だけ進めて続ける（組み直すたびに最初から始めない）。開いた時点で既に増えていた分は示さない。
const REWIND_BUMP_MS = 1600;
let shownRewindCount: number | null = null;
let rewindBumpAt = -Infinity;

// [M-META-COUNTERS] 終焉燈による因果再走の累積回数。巻き戻し保留が立っている間はその旨を併せて示す。
export function renderRewindCore(rewind: RewindIndicator): HTMLElement {
  const now = performance.now();
  if (shownRewindCount !== null && rewind.count > shownRewindCount) {
    rewindBumpAt = now;
  }
  shownRewindCount = rewind.count;
  const elapsed = now - rewindBumpAt;
  const bumping = elapsed < REWIND_BUMP_MS;
  const core = element('div', `rewind-core${rewind.pending ? ' pending' : ''}${bumping ? ' bump' : ''}`);
  core.title = rewind.pendingText === '' ? '回帰の累積回数' : rewind.pendingText;
  core.append(lanternMarkNode()); // 「燈の印」数の意味を示す語は添えない
  core.append(element('b', 'rewind-count num', String(rewind.count)));
  if (bumping) {
    core.style.setProperty('--bump-animation-elapsed', `${Math.round(elapsed)}ms`);
    core.append(element('span', 'rewind-plus num', '+1'));
  }
  return core;
}
