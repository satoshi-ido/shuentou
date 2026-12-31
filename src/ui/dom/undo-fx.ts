// [M-REWIND-UNDO]「巻き戻しの示し方」一瞬で替えた画面の上に重ねる、残像・戻る光・戻った値の光。入力は受けない。

import type { IntermissionUndoView, PlateValue } from '../view/undo-view.js';
import { stageBox, type Box } from './stage-box.js';

const VALUE_SELECTOR: Readonly<Record<PlateValue, string>> = { hp: '.hp', vp: '.res .vp', pp: '.res .pp', ap: '.res .ap' };

const FLIGHT_SPARKS = 14; // 光の先頭と尾の粒の数

export class UndoFx {
  readonly root: HTMLElement;

  constructor(
    private readonly stage: HTMLElement,
    private readonly screen: HTMLElement,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'undo-layer';
    this.root.addEventListener('animationend', (event) => {
      if (event.target instanceof Element && event.target.parentElement === this.root) {
        event.target.remove();
      }
    });
  }

  // 適用の直前の画面の写し。立ち絵だけを残像として見せる（style.css）。
  capture(): HTMLElement {
    const ghost = this.screen.cloneNode(true) as HTMLElement;
    ghost.classList.add('undo-ghost');
    return ghost;
  }

  // 適用の後の画面を描き終えてから重ねる。前の演出は捨てる。継承の場からバトルへ戻ったときは残像を持たない。
  play(ghost: HTMLElement | null, changed: readonly { readonly unitId: string; readonly value: PlateValue }[]): void {
    this.root.replaceChildren(...(ghost === null ? [] : [ghost]));
    this.mark('undo-sweep', stageBox(this.stage, this.screen, '.timeline'), 0);
    for (const { unitId, value } of changed) {
      this.mark('undo-value', stageBox(this.stage, this.screen, `.plate[data-unit-id="${unitId}"] ${VALUE_SELECTOR[value]}`), 2);
    }
  }

  // [M-REWIND-UNDO]「継承の場での示し方」戻る光を名札の帯に走らせ、戻った名札と現在HPを光らせる。残像は重ねない。
  playIntermission(view: IntermissionUndoView): void {
    this.root.replaceChildren();
    this.mark('undo-sweep', stageBox(this.stage, this.screen, '.implates'), 0);
    for (const attendantId of [...view.slots, ...view.returned]) {
      this.mark('undo-value', stageBox(this.stage, this.screen, `.pmp[data-attendant-id="${attendantId}"]`), 2);
    }
    if (view.hp) {
      this.mark('undo-value', stageBox(this.stage, this.screen, '.hero-body .imrow .v'), 2);
    }
  }

  // [M-UI-HUD]「取消から届く光」取消のボタンから燈の印へ、尾を引く光を弧を描いて飛ばす。いずれかが画面に無ければ何もしない。
  flyRewind(): void {
    const from = stageBox(this.stage, this.screen, '.btn-undo');
    const to = stageBox(this.stage, this.screen, '.rewind-core .lantern-mark');
    if (from === null || to === null) {
      return;
    }
    const [x1, y1, x2, y2] = [from.x + from.w / 2, from.y + from.h / 2, to.x + to.w / 2, to.y + to.h / 2].map(Math.round) as [number, number, number, number];
    const lift = y1 > this.stage.offsetHeight / 2 ? -70 : 50; // 画面の下端の帯では上へ、上端の帯では下へ膨らませる
    for (let i = 0; i < FLIGHT_SPARKS; i += 1) {
      const spark = document.createElement('div');
      spark.className = `rewind-spark${i === 0 ? ' head' : ''}`;
      spark.style.offsetPath = `path('M ${x1} ${y1} Q ${Math.round((x1 + x2) / 2)} ${y1 + lift} ${x2} ${y2}')`;
      spark.style.animationDelay = `${i * 14}ms`;
      spark.style.setProperty('--spark', String(1 - i / FLIGHT_SPARKS));
      this.root.append(spark);
    }
  }

  clear(): void {
    this.root.replaceChildren();
  }

  private mark(className: string, box: Box | null, pad: number): void {
    if (box === null) {
      return;
    }
    const node = document.createElement('div');
    node.className = className;
    node.style.left = `${box.x - pad}px`;
    node.style.top = `${box.y - pad}px`;
    node.style.width = `${box.w + pad * 2}px`;
    node.style.height = `${box.h + pad * 2}px`;
    this.root.append(node);
  }
}
