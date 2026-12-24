// 画面の要素の、論理解像度（[M-UI-VIEWPORT]）での位置。画面の上に重ねる層（guide.ts・undo-fx.ts）が、指す要素に合わせるために用いる。

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

// within を与えたときは、その器（スクロールする一覧など）からはみ出して隠れている要素を Null とする。
export function stageBox(stage: HTMLElement, screen: HTMLElement, selector: string, within?: string): Box | null {
  const node = screen.querySelector(selector);
  if (node === null) {
    return null;
  }
  const base = stage.getBoundingClientRect();
  const scale = base.width / stage.offsetWidth || 1;
  const rect = node.getBoundingClientRect();
  if (within !== undefined) {
    const frame = node.closest(within)?.getBoundingClientRect();
    if (frame !== undefined && (rect.top < frame.top - 1 || rect.bottom > frame.bottom + 1)) {
      return null;
    }
  }
  return { x: (rect.left - base.left) / scale, y: (rect.top - base.top) / scale, w: rect.width / scale, h: rect.height / scale };
}
