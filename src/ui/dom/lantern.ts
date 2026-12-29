// [S-LOOK-LANTERN] 燈の描画。黒鉄の枠と雲母の窓、火皿の熾と燈火、火皿を囲む五つの受け口を、人物と同じドット絵で描く。
// 受け口と芯の四つの状態は、色を抜いても見分けられるよう形で描き分ける（閉じた蓋・火の無い芯・細い火・縮れた黒）。
// 状態の組み合わせが多いため、画の資産を持たず、1ドットを1とする格子へ打って SVG の塗りにする。

import type { LanternView } from '../view/lantern-view.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const WIDTH = 60;
const HEIGHT = 76;
const CX = 30; // 燈の中心の列

// 黒鉄の明暗（輪郭から光の当たる縁まで）と、右の枠の内側に映る火の色
const OUTLINE = '#0b090d';
const IRON_DARK = '#1c1920';
const IRON = '#2f2b35';
const IRON_LIGHT = '#4d4754';
const IRON_EDGE = '#7b7280';
const FIRE_RIM = '#a8683a';
const SOOT = '#060508';

const WINDOW_TOP = 25;
const WINDOW_BOTTOM = 65;
const MICA = ['#1d1114', '#2f1a16', '#4a2719', '#6d381c', '#93501f']; // 雲母の窓。火に近いほど明るい
const EMBERS = ['#7a2413', '#c2491d', '#ff8a3a', '#a8381a', '#5a1c12'];

// 受け口の並び（中央から外へ）。魂の宿る芯・魂のない芯・空芯・閉じた受け口の順に割り当てる。
const SOCKETS = [
  { x: 0, y: 62, fire: '#ffa04a' },
  { x: -7, y: 61, fire: '#ffb85c' },
  { x: 7, y: 61, fire: '#ff8e58' },
  { x: -14, y: 57, fire: '#ffc86a' },
  { x: 14, y: 57, fire: '#ff8450' },
];

function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, String(value));
  }
  return node as SVGElement;
}

// 1ドットずつ打つ格子。後から打った色が前の色を覆う。
class DotLayer {
  private readonly dots: (string | undefined)[] = [];

  dot(x: number, y: number, color: string): void {
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) {
      this.dots[y * WIDTH + x] = color;
    }
  }

  rect(x: number, y: number, width: number, height: number, color: string): void {
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        this.dot(x + column, y + row, color);
      }
    }
  }

  // 横に続く同じ色をまとめ、色ごとに1つの塗りにする。
  render(attributes: Record<string, string | number> = {}): SVGElement {
    const paths: Record<string, string> = {};
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; ) {
        const color = this.dots[y * WIDTH + x];
        let end = x + 1;
        while (end < WIDTH && this.dots[y * WIDTH + end] === color) {
          end += 1;
        }
        if (color !== undefined) {
          paths[color] = `${paths[color] ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`;
        }
        x = end;
      }
    }
    const group = svg('g', { 'shape-rendering': 'crispEdges', ...attributes });
    for (const [fill, d] of Object.entries(paths)) {
      group.append(svg('path', { d, fill }));
    }
    return group;
  }
}

// 奥の層：取っ手・笠・雲母の窓・火皿と熾
function backLayer(): DotLayer {
  const layer = new DotLayer();
  for (let y = 0; y < 11; y += 1) {
    for (let x = -7; x <= 7; x += 1) {
      const r = Math.hypot(x, (y - 6) * 1.05);
      if (r <= 6.6 && r > 3.6) {
        layer.dot(CX + x, y, r > 5.8 || r < 4.3 ? OUTLINE : x + y < 4 ? IRON_EDGE : IRON_LIGHT);
      }
    }
  }
  layer.rect(CX - 3, 10, 7, 3, OUTLINE);
  layer.rect(CX - 2, 10, 5, 2, IRON_LIGHT);
  layer.dot(CX - 2, 10, IRON_EDGE);
  for (let y = 13; y < 22; y += 1) {
    const half = 5 + Math.round((y - 13) * 1.75);
    for (let x = -half; x <= half; x += 1) {
      const edge = Math.abs(x) === half || y === 13;
      layer.dot(CX + x, y, edge ? OUTLINE : x < -half * 0.35 ? IRON_LIGHT : x < half * 0.3 ? IRON : IRON_DARK);
    }
  }
  for (let x = -19; x <= 19; x += 1) {
    const end = Math.abs(x) === 19;
    layer.dot(CX + x, 22, end ? OUTLINE : x < 4 ? IRON_EDGE : IRON_LIGHT);
    layer.dot(CX + x, 23, end ? OUTLINE : IRON);
    layer.dot(CX + x, 24, OUTLINE);
  }
  for (const x of [-9, 0, 9]) {
    layer.rect(CX + x, 19, 1, 2, OUTLINE); // 煙の抜ける穴
  }
  // 雲母の窓。階調の境は市松で刻む
  for (let y = WINDOW_TOP; y < WINDOW_BOTTOM; y += 1) {
    for (let x = -17; x <= 17; x += 1) {
      const distance = Math.hypot(x * 1.15, (y - 42) * 0.82);
      const level = Math.round(4.4 - distance / 5.2 + ((x + y) % 2 === 0 ? -0.28 : 0.28));
      layer.dot(CX + x, y, MICA[Math.max(0, Math.min(MICA.length - 1, level))] ?? OUTLINE);
    }
  }
  for (const [x, y] of [[-16, 26], [-15, 26], [-14, 26], [-16, 27], [-16, 28], [13, 26], [14, 26], [15, 26], [16, 26], [16, 27], [16, 28]] as const) {
    layer.dot(CX + x, y, '#120c10'); // 隅の煤け
  }
  for (const [x, y] of [[11, 30], [12, 31], [12, 32], [13, 33], [13, 34]] as const) {
    layer.dot(CX + x, y, '#8a5a34'); // 雲母のひび
  }
  for (const x of [-10, 10]) {
    layer.rect(CX + x, WINDOW_TOP, 1, WINDOW_BOTTOM - WINDOW_TOP - 6, '#19141a'); // 奥の桟
  }
  // 火皿は少し見下ろし、熾を奥、受け口を手前の縁に置く
  for (let y = -8; y <= 8; y += 1) {
    for (let x = -16; x <= 16; x += 1) {
      const r = (x / 16.4) ** 2 + (y / 8.3) ** 2;
      if (r <= 1) {
        layer.dot(CX + x, 55 + y, r > 0.84 ? (y < 0 ? '#4a3630' : OUTLINE) : r > 0.6 ? '#2a1814' : '#3a1a12');
      }
    }
  }
  for (let y = -4; y <= 4; y += 1) {
    for (let x = -9; x <= 9; x += 1) {
      if ((x / 9.4) ** 2 + (y / 4.4) ** 2 <= 1) {
        layer.dot(CX + x, 53 + y, EMBERS[(x * 7 + y * 11 + 110) % EMBERS.length] ?? OUTLINE);
      }
    }
  }
  return layer;
}

// 燈火（熾の上に立つ）。外から内へ、色の違う炎を重ねる。
function flameLayer(): DotLayer {
  const layer = new DotLayer();
  const tongues = [
    { base: 51, height: 22, width: 11, color: '#c24a18' },
    { base: 51, height: 18, width: 8, color: '#f07a24' },
    { base: 50, height: 13, width: 6, color: '#ffb04e' },
    { base: 49, height: 8, width: 3, color: '#ffe6ac' },
  ];
  for (const { base, height, width, color } of tongues) {
    for (let i = 0; i < height; i += 1) {
      const t = i / (height - 1);
      const half = t > 0.86 ? 0 : Math.round(width * Math.sin(Math.PI * (1 - t) ** 1.55 * 0.93 + 0.12) * 0.5 * (1 - t * 0.3));
      const sway = Math.round(Math.sin(t * 3.1) * width * 0.09);
      layer.rect(CX + sway - half, base - i, half * 2 + 1, 1, color);
    }
  }
  return layer;
}

// 手前の層：左右の枠と台座
function frontLayer(): DotLayer {
  const layer = new DotLayer();
  const height = WINDOW_BOTTOM - WINDOW_TOP;
  for (const [x, inner, outer] of [[-19, IRON_EDGE, IRON_LIGHT], [16, FIRE_RIM, IRON]] as const) {
    layer.rect(CX + x, WINDOW_TOP, 4, height, OUTLINE);
    layer.rect(CX + x + 1, WINDOW_TOP, 1, height, inner);
    layer.rect(CX + x + 2, WINDOW_TOP, 1, height, outer);
  }
  for (const x of [-17, 17]) {
    layer.dot(CX + x, 33, OUTLINE);
    layer.dot(CX + x, 57, OUTLINE);
  }
  for (let y = WINDOW_BOTTOM; y < 75; y += 1) {
    const half = y < 67 ? 20 : y < 72 ? 18 : 21;
    for (let x = -half; x <= half; x += 1) {
      const line = Math.abs(x) === half || y === 66 || y === 71 || y === 74;
      const top = y === 65 || y === 72;
      layer.dot(CX + x, y, line ? OUTLINE : top ? (x < 5 ? IRON_EDGE : IRON_LIGHT) : x < -6 ? IRON_LIGHT : x < 8 ? IRON : IRON_DARK);
    }
  }
  for (const x of [-12, 0, 12]) {
    layer.dot(CX + x, 69, IRON_EDGE);
  }
  return layer;
}

type SocketState = 'SOUL' | 'EMPTY' | 'ASH' | 'CLOSED';

function socketStates(view: LanternView): SocketState[] {
  return [
    ...Array<SocketState>(view.souls).fill('SOUL'),
    ...Array<SocketState>(view.empty).fill('EMPTY'),
    ...Array<SocketState>(view.ash).fill('ASH'),
    ...Array<SocketState>(view.closed).fill('CLOSED'),
  ].slice(0, SOCKETS.length);
}

// 芯の根元の煤（[S-LOOK-LANTERN]【煤の層】）。主のいない燈は乾いた鉄の色のまま（NONE）。
function soot(layer: DotLayer, x: number, y: number, view: LanternView): void {
  if (view.soot === 'RINGS') {
    for (let i = 0; i < Math.min(3, view.rings); i += 1) {
      layer.dot(x, y - 2 - i * 2, SOOT);
    }
  } else if (view.soot !== 'NONE') {
    const height = view.soot === 'COVERED' ? 3 : 5;
    layer.rect(x - 1, y - height, 3, height, SOOT);
  }
}

function socketLayer(state: SocketState, index: number, view: LanternView): DotLayer {
  const layer = new DotLayer();
  const place = SOCKETS[index] ?? { x: 0, y: 62, fire: '#ffa04a' };
  const x = CX + place.x;
  const { y, fire } = place;
  layer.rect(x - 3, y - 1, 7, 4, OUTLINE);
  layer.rect(x - 2, y, 5, 2, IRON_LIGHT);
  layer.dot(x - 2, y, IRON_EDGE);
  if (state === 'CLOSED') {
    layer.rect(x - 3, y - 4, 7, 4, OUTLINE);
    layer.rect(x - 2, y - 3, 5, 1, IRON_EDGE);
    layer.rect(x - 2, y - 2, 5, 1, IRON_LIGHT);
    layer.dot(x, y - 4, IRON_EDGE);
    return layer;
  }
  if (state === 'ASH') {
    // 縮れて曲がった黒い芯。左の縁だけに熾の照り返しを置く
    [0, -1, -1, 0, 1, 1, 0, -1].forEach((bend, i) => {
      layer.dot(x + bend - 1, y - 1 - i, '#5a4038');
      layer.rect(x + bend, y - 1 - i, 2, 1, SOOT);
    });
    return layer;
  }
  layer.rect(x - 1, y - 6, 3, 6, OUTLINE);
  layer.rect(x, y - 7, 1, 7, '#a59cae');
  soot(layer, x, y, view);
  if (state === 'SOUL') {
    // 燈火より細く長い火。火の色は芯ごとにわずかに異なる。
    [1, 1, 1, 1, 1, 0, 0, 0, 0].forEach((half, i) => {
      layer.rect(x - half - 1, y - 7 - i, half * 2 + 3, 1, '#7c2c12');
      layer.rect(x - half, y - 7 - i, half * 2 + 1, 1, fire);
    });
    layer.dot(x, y - 16, '#7c2c12');
    layer.rect(x, y - 11, 1, 4, '#fff0c4');
  }
  return layer;
}

const LANTERN_FLICKER_MS = 2400; // 暫定値（style.css の lantern-flicker の周期と揃える）

export function renderLantern(view: LanternView): SVGElement {
  // [M-UI-SCREENS]［常の動き］「燈の揺らぎ」描き直しても揺らぎを途切れさせないよう、位相を時計に揃える。
  const root = svg('svg', {
    class: 'im-lantern',
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    'aria-hidden': 'true',
    style: `--flicker-delay: ${-Math.round(performance.now() % LANTERN_FLICKER_MS)}ms`,
  });
  const defs = svg('defs', {});
  const glow = svg('radialGradient', { id: 'lantern-glow' });
  glow.append(svg('stop', { offset: '0%', 'stop-color': 'rgba(255, 150, 60, 0.5)' }));
  glow.append(svg('stop', { offset: '100%', 'stop-color': 'rgba(255, 150, 60, 0)' }));
  defs.append(glow);
  root.append(defs);
  root.append(svg('circle', { cx: CX, cy: 45, r: 48, fill: 'url(#lantern-glow)', class: 'lantern-halo' }));
  root.append(backLayer().render());
  root.append(flameLayer().render({ class: 'lantern-flame' }));
  socketStates(view).forEach((state, index) => {
    root.append(socketLayer(state, index, view).render({ class: `lantern-socket socket-${state.toLowerCase()}` }));
  });
  root.append(frontLayer().render());
  return root;
}
