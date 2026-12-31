// [M-UI-SCRIPT] 脚本の提示の描画。暗くした背景の中央に本文を行ごとに積む。下部の文字窓を用いない。
// 行の立ち絵（figures）は、背景の上、本文の背後に、盤面と同じ並び・倍率・足元で描く（【画面の構成】「立ち絵」）。

import type { ScriptView } from '../script-player.js';
import { ambientSlot, idle } from './ambient.js';
import { figureNode } from './art.js';
import { lanternMarkNode } from './icons.js';
import type { LanternView } from '../view/lantern-view.js';
import { renderLantern } from './lantern.js';

export interface ScriptHandlers {
  readonly onAdvance: () => void; // 左クリック（[M-UI-VIEWPORT]【入力装置】）
  readonly onSkip: () => void;
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

// 背景（[S-SCRIPT-SCHEMA]「背景」）。実体の無い間は色相によるプレースホルダ（[I-PLAN-ASSETS]）を描き、
// 実体があれば画像を重ねる。
// lantern は〈目覚め〉で本文の背後に置く寄りの燈（[M-UI-SCRIPT]【燈の中の声】）。置かなければ Null。
export interface ScriptBackdrop {
  readonly hue: number;
  readonly url: string | null;
  readonly showsObject?: boolean; // 「物を見せる背景」足元の線より上を明るく敷く
  readonly lantern?: LanternView | null;
  // 描く立ち絵（figures に挙げた順）。side は所有種別から定めた陣。実体の無い画は除いて渡す。
  readonly figures?: readonly ScriptFigure[];
  // 「場面の人物」立ち絵より奥に、画の下端の中央を (x, y)（背景の画の座標）に置く。
  readonly staged?: readonly { readonly url: string; readonly x: number; readonly y: number; readonly brightness?: number }[];
}

export interface ScriptFigure {
  readonly url: string;
  readonly side: 'MINE' | 'FOE';
  // 置くマスの中心（論理解像度の px）。与えたときは「並び」によらずここに置く（[M-UI-SCRIPT]「勝利の後の二人」）。
  readonly x?: number;
  readonly downed?: boolean; // 倒れの画
}

// 「並び」各陣の内で、挙げた順に中央の側から外側へ置くマスの中心（論理解像度の px。盤面の4つのマスと同じ）。
const FIGURE_CENTERS: Readonly<Record<ScriptFigure['side'], readonly number[]>> = { MINE: [480, 160], FOE: [800, 1120] };

// 「味方と向き合う」自陣の二人だけのとき、中央の側に立つセイン（先に挙げた者）の画を裏返し、相手のほうへ向ける。
export function turnedFigure(figures: readonly ScriptFigure[]): ScriptFigure | null {
  return figures.length === 2 && figures.every((figure) => figure.side === 'MINE') ? (figures[0] ?? null) : null;
}

function renderFigures(figures: readonly ScriptFigure[], staged: NonNullable<ScriptBackdrop['staged']>): HTMLElement {
  const layer = element('div', 'script-figures');
  for (const figure of staged) {
    const slot = element('div', 'script-figure staged');
    slot.style.left = `${figure.x}px`;
    slot.style.setProperty('--ground', `${figure.y}px`);
    if (figure.brightness !== undefined) {
      slot.style.setProperty('--figure-bright', `${figure.brightness}%`);
    }
    slot.append(figureNode('figure', figure.url)); // 立ち姿の呼吸（腰から上の動き）は当てはまらないため、動かさない
    layer.append(slot);
  }
  const counts = { MINE: 0, FOE: 0 };
  const turned = turnedFigure(figures);
  for (const figure of figures) {
    let center = figure.x;
    if (center === undefined) {
      center = FIGURE_CENTERS[figure.side][counts[figure.side]];
      counts[figure.side] += 1;
    }
    if (center === undefined) {
      continue; // 各陣に置けるのは盤面のマスの数まで（脚本マスタの生成が検査する）
    }
    const slot = element('div', `script-figure ${figure.side.toLowerCase()}${figure.downed === true ? ' downed' : ''}${figure === turned ? ' turned' : ''}`);
    slot.style.left = `${center}px`;
    const node = figureNode('figure', figure.url);
    slot.append(figure.downed === true ? node : idle(node, figure.url ?? '')); // [M-UI-SCREENS]［常の動き］倒れた姿は呼吸させない
    layer.append(slot);
  }
  return layer;
}

export function renderScriptScreen(view: ScriptView, backdrop: ScriptBackdrop, handlers: ScriptHandlers): HTMLElement {
  const root = element('div', `script-screen${view.lantern ? ' lantern' : ''}${view.fadeIn ? ' fade-in' : ''}${view.lowered ? ' lowered' : ''}${view.overBattle ? ' over-battle' : ''}${backdrop.showsObject === true ? ' shows-object' : ''}`);
  const background = element('div', 'script-bg');
  background.style.setProperty('--script-hue', String(backdrop.hue));
  if (backdrop.url !== null) {
    background.style.setProperty('--script-image', `url("${backdrop.url}")`);
  }
  if (!view.overBattle) {
    // ［戦闘中の提示］では背後の戦闘背景と立ち絵をそのまま見せるため、背景も立ち絵も描かない。
    root.append(background);
    root.append(ambientSlot('FULL')); // [M-UI-SCREENS]［常の動き］背景の上、人物の後ろ
  }
  const figures = backdrop.figures ?? [];
  const staged = backdrop.staged ?? [];
  if (!view.overBattle && figures.length + staged.length > 0) {
    root.append(renderFigures(figures, staged));
  }
  if (view.lowered && !view.overBattle) {
    root.append(element('div', 'script-ground-shade')); // 「本文の位置」「読みやすさ」足元の線から下を暗くする
  }
  if (backdrop.lantern !== undefined && backdrop.lantern !== null) {
    const lantern = renderLantern(backdrop.lantern, 'NEAR');
    lantern.classList.add('script-lantern');
    root.append(lantern);
  }

  if (view.titleCard !== null) {
    root.append(element('div', 'script-title-card', view.titleCard));
  } else {
    const page = element('div', 'script-page');
    for (const line of view.lines) {
      const row = element('p', `script-line${line.speaker === null ? ' narration' : ' speech'}`);
      if (line.speaker === null) {
        row.textContent = line.text;
      } else {
        const speaker = element('span', 'script-speaker', view.lantern ? undefined : line.speaker);
        if (view.lantern) {
          speaker.append(lanternMarkNode()); // 【燈の中の声】話者名の代わりに燈の印を置く
        }
        row.append(speaker);
        // 閉じかぎ括弧は行の本文が現れ終えてから付け、その直前の句点は落とす（「拾え」）。
        const body = line.complete ? `${line.text.replace(/。$/, '')}」` : line.text;
        row.append(document.createTextNode(`「${body}`));
      }
      page.append(row);
    }
    root.append(page);
  }
  if (view.waiting) {
    root.append(element('span', 'script-wait', '▼'));
  }

  const skip = element('button', 'script-skip', '飛ばす');
  skip.addEventListener('mousedown', (event) => {
    if ((event as MouseEvent).button === 0) {
      event.preventDefault();
      event.stopPropagation();
      handlers.onSkip();
    }
  });
  root.append(skip);

  root.addEventListener('mousedown', (event) => {
    if ((event as MouseEvent).button === 0) {
      event.preventDefault();
      handlers.onAdvance();
    }
  });
  return root;
}
