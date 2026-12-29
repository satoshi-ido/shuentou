// [M-UI-GUIDE] 操作の誘導の層。画面本体は毎フレーム組み直すため、別の層に置き、指す要素の位置だけを合わせる。
// 入力は受けない（示した以外の操作も妨げない）。

import type { Guide } from '../view/guide.js';
import { mouseMarkNode } from './icons.js';
import { stageBox, type Box } from './stage-box.js';

const BLANK_SPOT = { x: 624, y: 214 }; // 戦域の中央。両軍の立ち絵の間の余白

export class GuideLayer {
  readonly root: HTMLElement;
  private key = '';

  constructor(
    private readonly stage: HTMLElement,
    private readonly screen: HTMLElement,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'guide-layer';
  }

  show(guide: Guide | null, focusedCard: string | null): void {
    const key = guide === null ? '' : JSON.stringify(guide);
    if (key !== this.key) {
      this.key = key;
      this.root.replaceChildren();
    }
    if (guide === null) {
      return;
    }
    switch (guide.kind) {
      case 'WAIT':
        this.frame('hole', 'guide-hole', this.card(guide.card), 0);
        return;
      case 'CARD': {
        const box = this.card(guide.card);
        this.frame('card', 'guide-ring', box, 0);
        this.mouse(box === null ? null : { x: box.x + box.w - 62, y: box.y + box.h / 2 - 16 });
        return;
      }
      case 'AWAIT': {
        const box = this.card(guide.card);
        this.frame('card', 'guide-ring', box, 0);
        // カードの右下の印（[M-UI-PLAYBACK]「待てるカードの印」）を隠さない位置に置く
        this.mouse(box === null ? null : { x: box.x + box.w - 84, y: box.y + box.h / 2 - 16 });
        return;
      }
      case 'UNDO': {
        const wound = this.box(`.plate[data-unit-id="${guide.heroId}"] .hp`);
        const undo = this.box('.btn-undo');
        this.frame('hp', 'guide-ring', wound, 3);
        this.frame('undo', 'guide-ring', undo, 2);
        this.spark('spark', wound, undo, 'guide-spark guide-spark-far');
        return;
      }
      case 'MARTIAL': {
        const from = this.box(`.plate[data-unit-id="${guide.heroId}"] .res .pp`);
        this.frame('pp', 'guide-ring', from, 3);
        guide.cards.forEach((id, index) => {
          const box = this.card(id);
          this.frame(`card-${index}`, 'guide-ring', box, 0);
          this.spark(`spark-${index}`, from, box, 'guide-spark', 40);
        });
        const aimed = guide.foeId !== null && focusedCard !== null && guide.cards.includes(focusedCard);
        this.frame('foe', 'guide-ring', aimed ? this.box(`.plate[data-unit-id="${guide.foeId ?? ''}"] .hp`) : null, 3);
        return;
      }
      case 'RESUME':
        this.frame('mark', 'guide-ring', this.box('.lane-half-foe .tl-mark .tl-face'), 2);
        this.mouse(BLANK_SPOT);
        return;
      case 'PASS':
        guide.cards.forEach((id, index) => this.frame(`card-${index}`, 'guide-choice', this.card(id), 0));
        this.frame('flow', 'guide-flow', this.box('.timeline'), 0);
        this.mouse(BLANK_SPOT);
    }
  }

  private box(selector: string, within?: string): Box | null {
    return stageBox(this.stage, this.screen, selector, within);
  }

  private card(instanceId: string): Box | null {
    return this.box(`.action-card[data-instance-id="${instanceId}"]`, '.blist');
  }

  private part(name: string, className: string, make: (() => Element) | null = null): HTMLElement {
    const found = this.root.querySelector<HTMLElement>(`[data-part="${name}"]`);
    if (found !== null) {
      return found;
    }
    const node = document.createElement('div');
    node.className = className;
    node.dataset.part = name;
    if (make !== null) {
      node.append(make());
    }
    this.root.append(node);
    return node;
  }

  private drop(name: string): void {
    this.root.querySelector(`[data-part="${name}"]`)?.remove();
  }

  private frame(name: string, className: string, box: Box | null, pad: number): void {
    if (box === null) {
      this.drop(name);
      return;
    }
    const { style } = this.part(name, className);
    style.left = `${box.x - pad}px`;
    style.top = `${box.y - pad}px`;
    style.width = `${box.w + pad * 2}px`;
    style.height = `${box.h + pad * 2}px`;
  }

  private mouse(at: { readonly x: number; readonly y: number } | null): void {
    if (at === null) {
      this.drop('mouse');
      return;
    }
    const { style } = this.part('mouse', 'guide-press', mouseMarkNode);
    style.left = `${at.x}px`;
    style.top = `${at.y}px`;
  }

  // from の中央から to へ走る光。fromRight は to の右端からの距離（省略は中央）。
  private spark(name: string, from: Box | null, to: Box | null, className: string, fromRight?: number): void {
    if (from === null || to === null) {
      this.drop(name);
      return;
    }
    const { style } = this.part(name, className);
    const x = from.x + from.w / 2;
    const y = from.y + from.h / 2;
    style.left = `${x}px`;
    style.top = `${y}px`;
    style.setProperty('--dx', `${to.x + (fromRight === undefined ? to.w / 2 : to.w - fromRight) - x}px`);
    style.setProperty('--dy', `${to.y + to.h / 2 - y}px`);
  }
}
