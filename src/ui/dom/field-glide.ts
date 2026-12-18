// [M-UI-SCREENS]［継承の場から従者の補充へのつなぎ］・[M-UI-INTERMISSION]「従者の補充の場」「迎え入れ」
// 継承の場・補充の場の人物は、描き直すたびに要素を作り直す。描き直しの前後で同じ者（data-field-key）の x
// （data-field-x）が変わったとき、前の位置から新しい位置へ緩急を付けて滑らせる。

import { EASE_IN_OUT } from './easing.js';

export const FIELD_GLIDE_MS = 600; // 暫定値

const lastX = new Map<string, number>();

// root の中の場の人物の x を控え、glide が真なら前回の x から滑らせる。場を持たない画面では控えを空にする。
export function glideField(root: ParentNode, glide: boolean): void {
  const nodes = [...root.querySelectorAll<HTMLElement>('[data-field-key]')];
  const previous = new Map(lastX);
  lastX.clear();
  for (const node of nodes) {
    const key = node.dataset.fieldKey ?? '';
    const x = Number(node.dataset.fieldX);
    lastX.set(key, x);
    const from = previous.get(key);
    if (!glide || from === undefined || from === x || typeof node.animate !== 'function') {
      continue;
    }
    // .pm の transform（中心へ寄せる -50%）を上書きしないよう、translate の性質で滑らせる。
    node.animate([{ translate: `${from - x}px 0px` }, { translate: '0px 0px' }], { duration: FIELD_GLIDE_MS, easing: EASE_IN_OUT });
  }
}
