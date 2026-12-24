// [I-PLAN-ASSETS] 系統アイコン。シンボル集合（src/ui/public/art/icons.svg）の1件を参照して描く。
// 表示アセットマスタの ICON（ASSET_ICON_*）の path が指すシンボルと同じものである。

import type { SystemIcon } from '../assets/placeholder.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPRITE = 'art/icons.svg';

const SYMBOL_ID: Readonly<Record<SystemIcon, string>> = {
  MIND: 'mind',
  MARTIAL: 'martial',
  STANCE: 'stance',
  SUMMON: 'summon',
  SWAP: 'swap',
};

// シンボル集合の絶対 URL。文書の基準の URL を持たない環境（テストの仮の DOM）では相対のまま返す。
function spriteUrl(): string {
  try {
    return new URL(SPRITE, document.baseURI).href;
  } catch {
    return SPRITE;
  }
}

function symbolNode(className: string, symbolId: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `${spriteUrl()}#${symbolId}`);
  svg.append(use);
  return svg;
}

export function systemIconNode(icon: SystemIcon): SVGSVGElement {
  return symbolNode('sys-icon', SYMBOL_ID[icon]);
}

// 「燈の印」セインの提げた燈。回帰の数（[M-UI-HUD]）と、燈の中の声の話者名の代わり（[M-UI-SCRIPT]【燈の中の声】）に置く。
export function lanternMarkNode(): SVGSVGElement {
  return symbolNode('lantern-mark', 'lantern');
}

// 「マウスの絵」左ボタンを押す絵（[M-UI-GUIDE]）。
export function mouseMarkNode(): SVGSVGElement {
  return symbolNode('guide-mouse', 'mouse');
}
