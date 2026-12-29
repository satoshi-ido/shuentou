// [I-PLAN-ASSETS]【実体の投入】立ち絵の描画。実体があれば画像を、無ければプレースホルダの人形を描く。
// 実体の参照先は表示アセットマスタから引く（[M-DATA-ASSETMASTER]【差分の選択】）。引き方は入口（src/ui/main.ts）が与える。

import type { AssetOwnerKind } from '../../data/types.js';
import { ART_FILES, STANDING_BODIES, STANDING_HEIGHTS, STANDING_REACHES } from '../assets/art-manifest.js';

export type FigureLookup = (ownerKind: AssetOwnerKind, ownerId: string | null) => string | null;

let lookup: FigureLookup = () => null;

// 入口が、セッションの状態（差分の条件式）に応じた引き方を設ける。
export function setFigureLookup(next: FigureLookup): void {
  lookup = next;
}

export function figureUrl(ownerKind: AssetOwnerKind, ownerId: string | null): string | null {
  return lookup(ownerKind, ownerId);
}

function placeholderFigure(className: string): HTMLElement {
  const node = document.createElement('div');
  node.className = className;
  const head = document.createElement('div');
  head.className = 'head';
  const body = document.createElement('div');
  body.className = 'body';
  node.append(head, body);
  return node;
}

// 読み込んで解いておいた立ち絵の画（実体の参照先ごと）。参照を持ち続けて、解いた画を手放させない。
const decodedFigures = new Map<string, HTMLImageElement>();

function figureLoaderOf(file: string): HTMLImageElement {
  let loader = decodedFigures.get(file);
  if (loader === undefined) {
    loader = new Image();
    loader.src = file;
    decodedFigures.set(file, loader);
    if (typeof loader.decode === 'function') {
      loader.decode().catch(() => undefined); // 読めない画は、描くときに人形へ戻す（figureNode）
    }
  }
  return loader;
}

// 盤面の立ち絵の画（ART_FILES の art/standing/）をすべて先に読み込んで解いておく。立ち絵は溜め・中割り・戻りなどの
// コマで頻繁に替わり、替えるたびに読み込むと、読み終えるまで画が消えてちらつくためである。
export function preloadFigures(): void {
  for (const file of ART_FILES) {
    if (file.startsWith('art/standing/')) {
      figureLoaderOf(file);
    }
  }
}

// [M-UI-HUD]「防壁の殻」「位置」元の立ち絵の画の不透明な範囲の、相手陣営の側の端までの左右中央からの距離（ドット）。
// 画は自軍が右（敵軍の側）を、敵軍が左を向いて描かれる。反転して描く画（セインの仮身）は反対の端を測る。
// 目録に無い画（プレースホルダの人形を含む）は Null。
export function figureReachOf(url: string | null, side: 'MINE' | 'FOE', mirrored: boolean): number | null {
  if (url === null) {
    return null;
  }
  const reach = STANDING_REACHES[url.split('#')[0] ?? ''];
  if (reach === undefined) {
    return null;
  }
  return (side === 'MINE') !== mirrored ? reach[1] : reach[0];
}

// 元の立ち絵の人物の背丈（ドット）。[M-UI-HUD]「身を満たす気」の高さに用いる。
export function figureBodyOf(url: string | null): number | null {
  return url === null ? null : (STANDING_BODIES[url.split('#')[0] ?? ''] ?? null);
}

// 立ち絵の画像の参照先と、画の高さ（--figure-dots）・人物の背丈（--figure-body。思考中の呼吸で分ける腰の高さ）を与える。
// 画がまだ解けていなければ、解けてから替える（それまで前の画を残し、消えてちらつかせない）。続けて替えたときは最後の画を示す。
export function setFigureSource(image: HTMLImageElement, url: string): void {
  const file = url.split('#')[0] ?? '';
  image.dataset.figureWant = url;
  const apply = (): void => {
    if (image.dataset.figureWant !== url) {
      return; // 解けるのを待つ間に別の画へ替えた
    }
    image.src = url;
    // [M-UI-HUD]「身を満たす気」同じ器に置いた輪郭の光の写しも、同じ画へ替える
    const rim = image.closest('.shot')?.querySelector<HTMLImageElement>('.ki-rim > img') ?? null;
    if (rim !== null && rim !== image && rim.dataset.figureWant !== url) {
      setFigureSource(rim, url);
    }
    // [M-UI-HUD]【立ち絵の動き】「マスの縁で切らない」中割りの画（表示アセットマスタの参照先 …-swing-<順>.png）を示す間は、
    // マスの縁で切らずに隣のマスへはみ出して描く（style.css）
    image.classList.toggle('figure-swing', /-swing-\d+\.png$/.test(file));
    for (const [name, dots] of [
      ['--figure-dots', STANDING_HEIGHTS[file]],
      ['--figure-body', STANDING_BODIES[file]],
    ] as const) {
      // [S-LOOK-SUMMON-COMMON]「セインの仮身」画を包む器にも同じ値を与え、呼吸で分ける腰の高さを画に合わせる
      const wrap = image.parentElement?.classList.contains('figure-wrap') === true ? image.parentElement : null;
      for (const node of wrap === null ? [image] : [image, wrap]) {
        if (dots === undefined) {
          node.style.removeProperty(name);
        } else {
          node.style.setProperty(name, String(dots));
        }
      }
    }
  };
  const loader = figureLoaderOf(file);
  if ((loader.complete && loader.naturalWidth > 0) || typeof loader.decode !== 'function') {
    apply();
  } else {
    loader.decode().then(apply, apply);
  }
}

// url が Null、または読み込めなかった場合はプレースホルダの人形に戻す。立ち絵の高さ（ドット）を --figure-dots に与え、
// 盤面は高さに比例して描く（96 ドットを越える構えの画も、元の立ち絵と同じ倍率で描く。style.css）。
export function figureNode(className: string, url: string | null): HTMLElement {
  if (url === null) {
    return placeholderFigure(className);
  }
  const image = document.createElement('img');
  image.className = `${className} figure-img`;
  image.alt = '';
  image.draggable = false;
  setFigureSource(image, url);
  image.addEventListener('error', () => image.replaceWith(placeholderFigure(className)));
  return image;
}
