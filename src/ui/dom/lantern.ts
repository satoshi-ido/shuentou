// [S-LOOK-LANTERN] 寄りの燈の描画。黒鉄の枠・雲母の窓・火皿は画（art/ui/lantern*.png）とし、その上に、火に照らされた雲母・
// 燈火・熾・五つの受け口をドットで重ねる。受け口と芯の四つの状態は、色を抜いても見分けられるよう形で描き分ける
// （閉じた蓋・火の無い芯・細い火・縮れた黒）。状態の組み合わせが多く、火だけを揺らすため、中身は画にしない。

import type { LanternView } from '../view/lantern-view.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// 従者の補充の燈と、〈目覚め〉の寄りの燈。画の大きさ（ドット）は art/import.js の LANTERN_HEIGHTS と揃える。
export type LanternSize = 'FIELD' | 'NEAR';
const IMAGES: Readonly<Record<LanternSize, { readonly file: string; readonly width: number; readonly height: number }>> = {
  FIELD: { file: 'art/ui/lantern.png', width: 62, height: 95 },
  NEAR: { file: 'art/ui/lantern-near.png', width: 97, height: 150 },
};

// 中身の形は、高さ95の燈の中心を x = 0 とする座標で定め、画の大きさに合わせてドットに打つ。
const BASE_HEIGHT = 95;
const DISH_Y = 78; // 火皿の縁
const WINDOW = { half: 15.8, top: 48.6 }; // 雲母の窓の内側

const OUTLINE = '#0a080c';
const SOOT = '#040305';
const EMBERS = ['#ff7a30', '#c2391a', '#ffa04a', '#8f2614'];
const TONGUES = [
  { base: 1, height: 27, half: 5.6, color: '#c24a18' },
  { base: 1, height: 21, half: 4.2, color: '#f07a24' },
  { base: 1.5, height: 15.5, half: 3, color: '#ffb04e' },
  { base: 2, height: 9, half: 1.7, color: '#ffe6ac' },
];

// 受け口の並び（中央から外へ）。魂の宿る芯・魂のない芯・空芯・閉じた受け口の順に割り当てる。
const SOCKETS = [
  { x: 0, fire: '#ffa04a' },
  { x: -5.5, fire: '#ffb85c' },
  { x: 5.5, fire: '#ff8e58' },
  { x: -11, fire: '#ffc86a' },
  { x: 11, fire: '#ff8450' },
];

function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, String(value));
  }
  return node as SVGElement;
}

// 画の1ドットごとに、その中心の色を paint から得て塗る。横に続く同じ色をまとめ、色ごとに1つの塗りにする。
type Paint = (x: number, y: number, column: number, row: number) => string | null;

function dots(size: LanternSize, paint: Paint, attributes: Record<string, string> = {}): SVGElement {
  const { width, height } = IMAGES[size];
  const unit = height / BASE_HEIGHT;
  const colorAt = (column: number, row: number): string | null =>
    column < width ? paint((column + 0.5 - width / 2) / unit, (row + 0.5) / unit, column, row) : null;
  const paths: Record<string, string> = {};
  for (let row = Math.floor(WINDOW.top * unit); row < Math.ceil((DISH_Y + 2) * unit); row += 1) {
    for (let column = 0; column < width; ) {
      const color = colorAt(column, row);
      let end = column + 1;
      while (end < width && colorAt(end, row) === color) {
        end += 1;
      }
      if (color !== null) {
        paths[color] = `${paths[color] ?? ''}M${column} ${row}h${end - column}v1h${column - end}z`;
      }
      column = end;
    }
  }
  const group = svg('g', { 'shape-rendering': 'crispEdges', ...attributes });
  for (const [fill, d] of Object.entries(paths)) {
    group.append(svg('path', { d, fill }));
  }
  return group;
}

// 炎の半幅の割合。u は根元 0 から先端 1。
function flameWidth(u: number): number {
  return Math.sin(Math.PI * (1 - u) ** 1.5 * 0.92 + 0.13) * (1 - u * 0.25);
}

// 火に照らされた雲母。火に近いほど明るく、段の境は市松で刻む。
const paintLight: Paint = (x, y, column, row) => {
  if (Math.abs(x) >= WINDOW.half || y <= WINDOW.top || y >= DISH_Y) {
    return null;
  }
  const distance = Math.hypot(x * 0.95, (y - (DISH_Y - 11)) * 0.72);
  const level = 5 - Math.floor(distance / 3.2 + ((column + row) % 2) * 0.5);
  return level <= 0 ? null : `rgba(255, 150, 76, ${level * 8}%)`;
};

const paintFlame: Paint = (x, y) => {
  let color: string | null = null;
  for (const tongue of TONGUES) {
    const u = (DISH_Y - tongue.base - y) / tongue.height;
    if (u >= 0 && u <= 1 && Math.abs(x - 0.6 * Math.sin(u * 3.1)) <= flameWidth(u) * tongue.half * 0.95) {
      color = tongue.color;
    }
  }
  return color;
};

// 受け口の間からこぼれて見える熾。並びが縞に見えないよう、列ごとの明るさを不規則に並べる。
const EMBER_ROW = [1, 0, 3, 2, 0, 1, 3, 0, 0, 2, 1, 3, 1, 2, 0, 3, 0];
const paintEmbers: Paint = (x, y, column, row) => {
  const shown = y >= DISH_Y - 1.2 && y <= DISH_Y + 1.4 && Math.abs(x) < 12.6 && SOCKETS.every((socket) => Math.abs(x - socket.x) >= 1.7);
  return shown ? (EMBERS[EMBER_ROW[(column + row * 6) % EMBER_ROW.length] ?? 0] ?? null) : null;
};

type SocketState = 'SOUL' | 'EMPTY' | 'ASH' | 'CLOSED';

function socketStates(view: LanternView): SocketState[] {
  return [
    ...Array<SocketState>(view.souls).fill('SOUL'),
    ...Array<SocketState>(view.empty).fill('EMPTY'),
    ...Array<SocketState>(view.ash).fill('ASH'),
    ...Array<SocketState>(view.closed).fill('CLOSED'),
  ].slice(0, SOCKETS.length);
}

// 芯の根元の煤（[S-LOOK-LANTERN]【煤の層】）。主のいない燈は乾いた鉄の色のまま（NONE）。h は芯の根元からの高さ。
function sooted(view: LanternView, h: number): boolean {
  switch (view.soot) {
    case 'NONE':
      return false;
    case 'RINGS': {
      const ring = Math.floor(h / 0.8);
      return ring % 2 === 1 && ring < Math.min(3, view.rings) * 2;
    }
    case 'COVERED':
      return h <= 2.6;
    case 'BURIED':
      return h <= 4;
  }
}

const ASH_BENDS = [0, -0.9, -1, 0, 0.9, 1, 0.1, -0.9]; // 縮れて曲がった芯の、下から上への左右のずれ
const CORE_FOOT = 1.9; // 受け口の口から芯が立つ高さ

function socketPaint(state: SocketState, index: number, view: LanternView): Paint {
  const place = SOCKETS[index] ?? { x: 0, fire: '#ffa04a' };
  return (px, y) => {
    const x = Math.abs(px - place.x);
    const h = DISH_Y - y;
    if (h < -0.2) {
      return null;
    }
    if (state === 'CLOSED') {
      if (h >= 0.8 && h <= 3 && x <= 1.6) {
        return h > 2 ? '#77707d' : '#443f49';
      }
      return h <= 4 && x <= (h < 3 ? 2.6 : 1.6) ? OUTLINE : null;
    }
    if (h <= CORE_FOOT) {
      return x > 2.6 ? null : h >= 0.8 && x <= 1.6 ? '#58515e' : OUTLINE;
    }
    if (state === 'ASH') {
      const bend = ASH_BENDS[Math.floor(h - CORE_FOOT)];
      if (bend === undefined) {
        return null;
      }
      const offset = px - place.x - bend;
      return Math.abs(offset) <= 1 ? SOOT : offset < 0 && offset >= -1.7 ? '#7a4a38' : null; // 左の縁に熾の照り返し
    }
    if (state === 'SOUL') {
      // 燈火より細く長い火。火の色は芯ごとにわずかに異なる。
      const u = (h - 7) / 9;
      if (u >= -0.05 && u <= 1.14) {
        const half = flameWidth(Math.max(0, Math.min(1, u))) * 1.75;
        if (u > 0.1 && u < 0.55 && x <= 0.62) {
          return '#fff3cc';
        }
        if (u <= 1 && x <= half) {
          return place.fire;
        }
        if (x <= half + 0.95) {
          return '#5e1f0d';
        }
      }
    }
    if (h > 7.6 || x > 1.55) {
      return null;
    }
    return sooted(view, h - CORE_FOOT) ? SOOT : x <= 0.55 ? '#aaa2b2' : OUTLINE;
  };
}

const LANTERN_FLICKER_MS = 2400; // 暫定値（style.css の lantern-flicker の周期と揃える）

export function renderLantern(view: LanternView, size: LanternSize = 'FIELD'): SVGElement {
  const { file, width, height } = IMAGES[size];
  const unit = height / BASE_HEIGHT;
  // [M-UI-SCREENS]［常の動き］「燈の揺らぎ」描き直しても揺らぎを途切れさせないよう、位相を時計に揃える。
  const root = svg('svg', {
    class: 'im-lantern',
    viewBox: `0 0 ${width} ${height}`,
    'aria-hidden': 'true',
    style: `--flicker-delay: ${-Math.round(performance.now() % LANTERN_FLICKER_MS)}ms`,
  });
  const defs = svg('defs', {});
  const glow = svg('radialGradient', { id: 'lantern-glow' });
  glow.append(svg('stop', { offset: '0%', 'stop-color': 'rgba(255, 150, 60, 0.5)' }));
  glow.append(svg('stop', { offset: '100%', 'stop-color': 'rgba(255, 150, 60, 0)' }));
  defs.append(glow);
  root.append(defs);
  root.append(svg('circle', { cx: width / 2, cy: 66 * unit, r: 52 * unit, fill: 'url(#lantern-glow)', class: 'lantern-halo' }));
  root.append(svg('image', { href: file, x: 0, y: 0, width, height, style: 'image-rendering: pixelated' }));
  root.append(dots(size, paintLight, { class: 'lantern-light' }));
  root.append(dots(size, paintFlame, { class: 'lantern-flame' }));
  root.append(dots(size, paintEmbers));
  socketStates(view).forEach((state, index) => {
    root.append(dots(size, socketPaint(state, index, view), { class: `lantern-socket socket-${state.toLowerCase()}` }));
  });
  return root;
}
