// [M-UI-SCREENS]［常の動き］プレイヤーが操作していない間も動き続けるもの。灰と火の粉の層と、立ち姿の呼吸。
// 画面の描き直しで動きを途切れさせないため、粒は1枚の常置のキャンバスに経過時間から描き、各画面の置き場
// （.ambient-slot）へ付け替える。呼吸は印（data-idle-key）を持つ立ち絵へ、時計に揃えた位相で付ける。

import { BREATH, breathOf } from '../view/figure-motion.js';

export type AmbientKind = 'FULL' | 'SPARKS';

const ASH_COUNT = 28; // 暫定値
const SPARK_COUNT = 10; // 暫定値
const DOT = 2; // 画の1画素（px）。灰は1〜2画素、火の粉は2画素四方とする
const MAX_FRAME_MS = 100; // 窓を隠した後などの長い間は一度に進めない

// 粒ごとの値。乱数を用いず、番号から定まる値とする（描き直しても同じ粒が同じ所にある）。
const FLOW_SWELL = 0.8; // 流れの速さの増減（平均に対する割合）

function unit(index: number, salt: number): number {
  let hash = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
  return ((hash ^ (hash >>> 15)) >>> 0) / 0x100000000;
}

// [M-UI-SCREENS]［動きの緩急］「続けて流れる動き」平均の速さ speed（px/秒）で流れた距離。一定の速さにせず、
// 周期 period 秒のゆるやかな揺らぎで速さを増減させる（増減は平均の 0.8 倍まで。向きは反転しない）。
function flowed(seconds: number, speed: number, period: number, phase: number): number {
  const angle = 2 * Math.PI * (seconds / period + phase);
  return speed * seconds + ((FLOW_SWELL * speed * period) / (2 * Math.PI)) * (Math.sin(angle) - Math.sin(2 * Math.PI * phase));
}

function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

export interface Mote {
  readonly x: number;
  readonly y: number;
  readonly alpha: number;
  readonly size: number; // px 四方
  readonly spark: boolean;
}

// 経過 t（ミリ秒）の時点の粒。still（演出の簡略化）では位置を t=0 に置いたまま、明暗だけを変える。
export function motesAt(t: number, width: number, height: number, kind: AmbientKind, still: boolean): Mote[] {
  const seconds = t / 1000;
  const moving = still ? 0 : seconds;
  const motes: Mote[] = [];
  if (kind === 'FULL') {
    for (let i = 0; i < ASH_COUNT; i += 1) {
      const fall = 8 + unit(i, 2) * 10; // px/秒
      const swayAmp = 6 + unit(i, 4) * 10;
      const swayPeriod = 4 + unit(i, 5) * 4;
      const y = wrap(unit(i, 3) * height + flowed(moving, fall, 4 + unit(i, 18) * 3, unit(i, 19)), height + 8) - 4;
      const x = wrap(unit(i, 1) * width + Math.sin(2 * Math.PI * (moving / swayPeriod + unit(i, 6))) * swayAmp, width);
      const base = 0.28 + unit(i, 7) * 0.3;
      const alpha = still ? base * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (seconds / (3 + unit(i, 8) * 3) + unit(i, 9))))) : base;
      motes.push({ x, y, alpha, size: unit(i, 10) < 0.35 ? DOT * 2 : DOT, spark: false });
    }
  }
  for (let i = 0; i < SPARK_COUNT; i += 1) {
    const rise = 14 + unit(i, 12) * 12;
    const span = height + 8;
    const travelled = wrap(unit(i, 13) * span + flowed(moving, rise, 4 + unit(i, 20) * 3, unit(i, 21)), span);
    const y = height + 4 - travelled;
    const x = wrap(unit(i, 11) * width + Math.sin(2 * Math.PI * (moving / (3 + unit(i, 14) * 3) + unit(i, 15))) * 5, width);
    const flicker = 0.5 + 0.5 * Math.sin(2 * Math.PI * (seconds / (0.8 + unit(i, 16) * 1.2) + unit(i, 17)));
    const fade = still ? 1 : Math.min(1, Math.max(0, y / (height * 0.35))); // 上へ昇るほど消える
    motes.push({ x, y, alpha: (0.45 + 0.55 * flicker) * fade, size: DOT * 2, spark: true });
  }
  return motes;
}

export interface AmbientDeps {
  readonly roots: readonly HTMLElement[]; // 置き場を探す層。先のものを優先する（脚本の層を画面の層より先に）
  readonly request: (callback: (now: number) => void) => void;
  readonly simplify: () => boolean;
  readonly frozen: () => boolean; // バトルの静止中（[M-UI-SCREENS]［常の動き］「バトルの静止中」）
}

// 常置の層。描画フレームごとに、手前の置き場（脚本の層を優先）へキャンバスを付け替え、粒を描き、呼吸を付ける。
export class AmbientLayer {
  readonly canvas: HTMLCanvasElement;
  private clock = 0;
  private last: number | null = null;
  private sized: { readonly slot: HTMLElement; readonly width: number; readonly height: number } | null = null;

  constructor(private readonly deps: AmbientDeps) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ambient';
    const tick = (now: number): void => {
      this.frame(now);
      deps.request(tick);
    };
    deps.request(tick);
  }

  private slot(): HTMLElement | null {
    for (const root of this.deps.roots) {
      const slot = root.querySelector<HTMLElement>('.ambient-slot');
      if (slot !== null) {
        return slot;
      }
    }
    return null;
  }

  // 描き直した画面の置き場へキャンバスを移し、呼吸の印を持つ立ち絵に呼吸を付ける。画面を組み直した直後にも呼ぶ。
  place(now: number = this.last ?? 0): HTMLElement | null {
    for (const root of this.deps.roots) {
      applyIdle(root, this.deps.simplify(), now);
    }
    const slot = this.slot();
    if (slot === null) {
      this.canvas.remove();
    } else if (this.canvas.parentElement !== slot) {
      slot.append(this.canvas);
    }
    return slot;
  }

  private frame(now: number): void {
    const elapsed = this.last === null ? 0 : Math.min(now - this.last, MAX_FRAME_MS);
    this.last = now;
    const frozen = this.deps.frozen();
    if (!frozen) {
      this.clock += elapsed;
    }
    const slot = this.place(now);
    if (slot === null) {
      return;
    }
    // 大きさを読むと、その場で配置を計算し直させる。置き場の大きさは論理解像度で決まるため、置き場が替わったときだけ読む。
    if (this.sized?.slot !== slot) {
      const size = { slot, width: slot.clientWidth, height: slot.clientHeight };
      if (size.width === 0 || size.height === 0) {
        return;
      }
      this.sized = size;
    }
    const { width, height } = this.sized;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const context = this.canvas.getContext('2d');
    if (context === null) {
      return;
    }
    context.clearRect(0, 0, width, height);
    const kind: AmbientKind = slot.dataset.ambient === 'SPARKS' ? 'SPARKS' : 'FULL';
    for (const mote of motesAt(this.clock, width, height, kind, this.deps.simplify())) {
      context.fillStyle = mote.spark ? `rgba(255, 168, 72, ${mote.alpha.toFixed(3)})` : `rgba(204, 196, 184, ${mote.alpha.toFixed(3)})`;
      context.fillRect(Math.round(mote.x / DOT) * DOT, Math.round(mote.y / DOT) * DOT, mote.size, mote.size); // 画素に揃える
    }
  }
}

// 画面の置き場。kind は置く粒の種類。バトル画面の差分の書き換え（morph.ts）は data-mhold を持つ要素の子を残す。
export function ambientSlot(kind: AmbientKind): HTMLElement {
  const slot = document.createElement('div');
  slot.className = 'ambient-slot';
  slot.dataset.ambient = kind;
  slot.setAttribute('data-mhold', '');
  return slot;
}

// 「立ち姿の呼吸」の印を付ける。key は呼吸のずれ（周期と位相）を定める。画の無い人形には付けない。
export function idle(figure: HTMLElement, key: string): HTMLElement {
  if (figure.tagName === 'IMG') {
    figure.setAttribute('data-idle-key', key);
  }
  return figure;
}

// 呼吸で上下に分けた立ち絵を1枚へ戻し、以後は呼吸させない（供犠の演出。[M-UI-INTERMISSION]「供犠の演出」）。
export function stopIdle(figure: HTMLElement): void {
  figure.removeAttribute('data-idle-key');
  for (const upper of figure.parentElement?.querySelectorAll(':scope > .breath-upper') ?? []) {
    upper.remove();
  }
  figure.classList.remove('breath-lower');
}

// 「立ち姿の呼吸」印を持つ立ち絵を腰の高さで上下に分け、上の側の写しを持ち上げる（盤面の思考中と同じ）。
// 位相は時計 now に揃え、画面を組み直しても呼吸を途切れさせない。演出の簡略化では行わない。
export function applyIdle(root: ParentNode, simplify: boolean, now: number): void {
  if (simplify) {
    return;
  }
  for (const figure of root.querySelectorAll<HTMLImageElement>('img[data-idle-key]:not(.breath-lower):not(.breath-upper)')) {
    const key = figure.dataset.idleKey ?? '';
    if (figure.getAttribute('src') === null) {
      continue; // 画が解けて参照先が入ってから分ける（art.ts setFigureSource）
    }
    const shot = document.createElement('div');
    shot.className = 'idle-shot';
    figure.replaceWith(shot);
    const upper = figure.cloneNode(true) as HTMLImageElement;
    figure.classList.add('breath-lower');
    upper.classList.add('breath-upper');
    shot.append(figure, upper);
    if (typeof upper.animate !== 'function') {
      continue;
    }
    const breath = breathOf(key);
    const animation = upper.animate(
      [
        { transform: 'translateY(0px)', easing: 'steps(1, end)' },
        { transform: `translateY(${-BREATH}px)`, offset: 0.5, easing: 'steps(1, end)' },
        { transform: 'translateY(0px)' },
      ],
      { duration: breath.periodMs, iterations: Infinity },
    );
    animation.currentTime = now + breath.offsetMs;
  }
}
