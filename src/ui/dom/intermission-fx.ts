// [M-UI-INTERMISSION]「継承の演出」「供犠の演出」「セインの燈の位置」
// インターミッションの場（.imfield）の上に重ねる層へ、光の糸と粒を描く。従者もセインも動かさない。乱数を用いない。
import { stopIdle } from './ambient.js';
import { setFigureSource } from './art.js';
import { easeInOut, easedSteps } from './easing.js';

export const INHERIT_THREAD_MS = 400; // 倒れた敵から従者へ光の糸を引く
export const INHERIT_GLOW_MS = 300; // 従者を燈火の色で一度灯す
export const INHERIT_FLOW_MS = 400; // 従者からセインの燈へ粒を流す
const INHERIT_STAGGER_MS = 120; // まとめて継承するときの、従者ごとの始まりのずれ
const INHERIT_STAGGER_TOTAL_MS = 600; // ずれの合計の上限
export const AWAKE_HOLD_MS = 500; // 目覚めの画へ替えてから燃やし始めるまでの一呼吸
export const BURN_MS = 1000; // 足元から燃やして消す
export const FADE_MS = 500; // 演出の簡略化での薄れ

const EMBER = '#ff8a2b';
const EMBER_LIGHT = '#ffd08a';
const FLOW_MOTES = 8;
const FLOW_MOTE_MS = 225; // 1粒が従者から燈へ届くまで（粒の出だしを INHERIT_FLOW_MS の内にずらす）
const BURN_MOTE_MS = 450; // 熾の粒が燃える境から燈へ吸い寄せられるまで
// 熾の粒を出す横の位置（立ち絵の幅に対する中心からの割合）。
const BURN_XS = [-0.18, 0.12, -0.06, 0.2, -0.22, 0.04, 0.16, -0.12, 0.08, -0.2, 0.0, 0.22, -0.1, 0.14, -0.16, 0.06, 0.18, -0.04, 0.1, -0.14, 0.02, -0.22, 0.2, -0.08];

// 「セインの燈の位置」立ち絵の画（参照先）ごとの、提げた燈の火の中心（画の左上からのドット）。
export const HERO_LANTERNS: Readonly<Record<string, readonly [number, number]>> = {
  'art/standing/hero.png': [47.5, 60],
  'art/standing/hero-coat-act2.png': [47.5, 60.5],
  'art/standing/hero-sheathed.png': [47.5, 60],
  'art/standing/hero-coat-act2-sheathed.png': [47.5, 60],
};
const LANTERN_FALLBACK: readonly [number, number] = [0.74, 0.63]; // 表に無い画では、画の幅・高さに対する割合で置く

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Stage {
  readonly field: HTMLElement;
  readonly layer: HTMLElement;
  readonly catcher: HTMLElement;
  readonly scale: number;
  readonly animations: Animation[];
}

function canAnimate(): boolean {
  return typeof document !== 'undefined' && typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.animate === 'function';
}

function attendantImage(attendantId: string): HTMLImageElement | null {
  return document.querySelector<HTMLImageElement>(`.imfield .pm[data-attendant-id="${attendantId}"] img.figure-img`);
}

function openStage(): Stage | null {
  const field = document.querySelector<HTMLElement>('.imfield');
  if (field === null) {
    return null;
  }
  const layer = document.createElement('div');
  layer.className = 'im-fx';
  field.append(layer);
  // 演出の間は、画面の操作を受けない（継承では、クリックで終わりの姿へ飛ばす）。
  const catcher = document.createElement('div');
  catcher.className = 'im-fx-catch';
  document.body.append(catcher);
  const rect = field.getBoundingClientRect();
  return { field, layer, catcher, scale: field.offsetWidth > 0 ? rect.width / field.offsetWidth : 1, animations: [] };
}

function closeStage(stage: Stage): void {
  stage.layer.remove();
  stage.catcher.remove();
}

// 場の層の座標（論理解像度の px）へ直す。
function local(stage: Stage, x: number, y: number): Point {
  const rect = stage.field.getBoundingClientRect();
  return { x: (x - rect.left) / stage.scale, y: (y - rect.top) / stage.scale };
}

function chestOf(stage: Stage, image: HTMLElement): Point {
  const rect = image.getBoundingClientRect();
  return local(stage, rect.left + rect.width / 2, rect.top + rect.height * 0.38);
}

// 倒れた敵の胸元。横たわる姿は画の下端に寄るため、画の下端から高さの2割の所とする。倒れの画を置かない場合は、敵陣の側の、立った胸の高さ。
function foeChestOf(stage: Stage): Point {
  const foe = document.querySelector<HTMLElement>('.imfield .im-fallen-foe img.figure-img');
  if (foe !== null) {
    const rect = foe.getBoundingClientRect();
    return local(stage, rect.left + rect.width / 2, rect.bottom - rect.height * 0.2);
  }
  const side = document.querySelector<HTMLElement>('.imfield .im-fallen-foe') ?? stage.field;
  const rect = side.getBoundingClientRect();
  return local(stage, rect.left + rect.width / 2, rect.bottom - (16 + 240 * 0.62) * stage.scale);
}

function lanternOf(stage: Stage): Point {
  const hero = document.querySelector<HTMLImageElement>('.imfield .im-hero img.figure-img');
  if (hero === null) {
    const rect = (document.querySelector<HTMLElement>('.imfield .im-hero') ?? stage.field).getBoundingClientRect();
    return local(stage, rect.left + rect.width / 2, rect.bottom - 120 * stage.scale);
  }
  const rect = hero.getBoundingClientRect();
  const file = new URL(hero.src, document.baseURI).pathname;
  const entry = Object.entries(HERO_LANTERNS).find(([path]) => file.endsWith(path));
  if (entry !== undefined && hero.naturalWidth > 0 && hero.naturalHeight > 0) {
    const [dotX, dotY] = entry[1];
    return local(stage, rect.left + (rect.width * dotX) / hero.naturalWidth, rect.top + (rect.height * dotY) / hero.naturalHeight);
  }
  return local(stage, rect.left + rect.width * LANTERN_FALLBACK[0], rect.top + rect.height * LANTERN_FALLBACK[1]);
}

function mote(stage: Stage, at: Point, size: number): HTMLElement {
  const node = document.createElement('div');
  node.className = 'im-mote';
  node.style.left = `${Math.round(at.x - size / 2)}px`;
  node.style.top = `${Math.round(at.y - size / 2)}px`;
  node.style.width = `${size}px`;
  node.style.height = `${size}px`;
  node.style.opacity = '0';
  stage.layer.append(node);
  return node;
}

function track(stage: Stage, animation: Animation): Animation {
  stage.animations.push(animation);
  return animation;
}

// 従者の立ち絵を燈火の色で一度だけ明るく灯す。
function glowOf(image: HTMLElement, delay: number): Animation[] {
  // 呼吸で上下に分けた立ち絵（ambient.ts）は、両方を灯す。
  const parts = image.closest('.idle-shot')?.querySelectorAll<HTMLElement>(':scope > img') ?? [image];
  return [...parts].map((part) =>
    part.animate(
      [
        { filter: 'brightness(1) drop-shadow(0 0 0 rgba(255, 138, 43, 0))' },
        { filter: `brightness(1.9) drop-shadow(0 0 14px ${EMBER})`, opacity: 0.95, offset: 0.4 },
        { filter: 'brightness(1) drop-shadow(0 0 0 rgba(255, 138, 43, 0))' },
      ],
      { duration: INHERIT_GLOW_MS, delay, easing: 'ease-out' },
    ),
  );
}

function glow(stage: Stage, image: HTMLElement, delay: number): void {
  glowOf(image, delay).forEach((animation) => track(stage, animation));
}

// [M-REWIND-UNDO]「継承の場での示し方」供犠の取消で戻った従者を一度灯す。操作は止めない。
export function playReturn(attendantIds: readonly string[]): void {
  if (!canAnimate()) {
    return;
  }
  for (const attendantId of attendantIds) {
    const image = attendantImage(attendantId);
    if (image !== null) {
      glowOf(image, 0);
    }
  }
}

/**
 * 「継承の演出」継承を確定して場を描き直した後に呼ぶ。まとめて継承した従者を、始まりを少しずつずらして重ねる。
 * クリックで終わりの姿へ飛ばせる。
 */
export function playInherit(attendantIds: readonly string[], simplify: boolean): void {
  if (!canAnimate()) {
    return;
  }
  const images = attendantIds.map(attendantImage).filter((image) => image !== null);
  const stage = images.length === 0 ? null : openStage();
  if (stage === null) {
    return;
  }
  const stagger = Math.min(INHERIT_STAGGER_MS, INHERIT_STAGGER_TOTAL_MS / Math.max(1, images.length - 1));
  images.forEach((image, order) => {
    if (simplify) {
      glow(stage, image, 0);
      return;
    }
    const start = Math.round(order * stagger);
    const from = foeChestOf(stage);
    const to = chestOf(stage, image);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const thread = document.createElement('div');
    thread.className = 'im-thread';
    thread.style.left = `${from.x}px`;
    thread.style.top = `${from.y - 1}px`;
    thread.style.width = `${length}px`;
    thread.style.transform = `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad) scaleX(0)`;
    stage.layer.append(thread);
    const rotate = `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)`;
    track(
      stage,
      thread.animate(
        [
          { transform: `${rotate} scaleX(0)`, opacity: 1, easing: easedSteps(Math.max(1, Math.round(length / 4))) },
          { transform: `${rotate} scaleX(1)`, opacity: 1, offset: INHERIT_THREAD_MS / (INHERIT_THREAD_MS + INHERIT_GLOW_MS) },
          { transform: `${rotate} scaleX(1)`, opacity: 0 },
        ],
        { duration: INHERIT_THREAD_MS + INHERIT_GLOW_MS, delay: start, fill: 'forwards' },
      ),
    );
    glow(stage, image, start + INHERIT_THREAD_MS);
    const lantern = lanternOf(stage);
    for (let index = 0; index < FLOW_MOTES; index += 1) {
      const node = mote(stage, to, 4);
      const sway = (index % 2 === 0 ? -1 : 1) * (6 + (index % 3) * 4); // 糸のように一筋に並べず、わずかに弧を描かせる
      const dx = lantern.x - to.x;
      const dy = lantern.y - to.y;
      track(
        stage,
        node.animate(
          [
            { transform: 'translate(0px, 0px)', opacity: 1, backgroundColor: EMBER_LIGHT },
            { transform: `translate(${dx / 2}px, ${dy / 2 + sway}px)`, opacity: 1, backgroundColor: EMBER, offset: 0.5 },
            { transform: `translate(${dx}px, ${dy}px)`, opacity: 0, backgroundColor: EMBER },
          ],
          {
            duration: FLOW_MOTE_MS,
            delay: start + INHERIT_THREAD_MS + INHERIT_GLOW_MS + ((INHERIT_FLOW_MS - FLOW_MOTE_MS) * index) / (FLOW_MOTES - 1),
            easing: 'ease-in',
          },
        ),
      );
    }
  });
  const finish = (): void => {
    for (const animation of stage.animations) {
      animation.finish();
    }
  };
  stage.catcher.addEventListener('click', finish);
  void Promise.all(stage.animations.map((animation) => animation.finished)).then(
    () => closeStage(stage),
    () => closeStage(stage),
  );
}

/**
 * 「供犠の演出」供犠の確定の後、〈目覚め〉の再生の前に呼ぶ。燃え尽きたら done を呼ぶ。演出の間は操作を受けない。
 */
export function playSacrifice(attendantId: string, awakeUrl: string | null, simplify: boolean, done: () => void): void {
  const image = canAnimate() ? attendantImage(attendantId) : null;
  const stage = image === null ? null : openStage();
  if (image === null || stage === null) {
    done();
    return;
  }
  stopIdle(image); // 呼吸で分けた上半身の写しを残すと、燃やしても消えない
  if (awakeUrl !== null) {
    setFigureSource(image, awakeUrl);
  }
  image.closest('.pm')?.classList.remove('sel'); // 選択の縁の光で目覚めの画を覆わない
  if (simplify) {
    track(stage, image.animate([{ opacity: 0.6 }, { opacity: 0 }], { duration: FADE_MS, delay: AWAKE_HOLD_MS, fill: 'forwards' }));
  } else {
    const dots = image.naturalHeight > 0 ? image.naturalHeight : 96;
    track(
      stage,
      image.animate([{ clipPath: 'inset(0 0 0 0)', easing: easedSteps(dots) }, { clipPath: 'inset(0 0 100% 0)' }], {
        duration: BURN_MS,
        delay: AWAKE_HOLD_MS,
        fill: 'forwards',
      }),
    );
    // 焼ける体は燈火の色を帯びる。
    track(
      stage,
      image.animate([{ filter: 'sepia(0) brightness(1)' }, { filter: 'sepia(0.6) brightness(1.35)', offset: 0.15 }, { filter: 'sepia(0.6) brightness(1.35)' }], {
        duration: BURN_MS,
        delay: AWAKE_HOLD_MS,
        fill: 'forwards',
      }),
    );
    const rect = image.getBoundingClientRect();
    const bottom = local(stage, rect.left + rect.width / 2, rect.bottom);
    const width = rect.width / stage.scale;
    const height = rect.height / stage.scale;
    // 燃える境。画の境と同じく画素の単位で上る。両端を薄くして、四角い板に見せない。
    const edge = document.createElement('div');
    edge.className = 'im-burn-edge';
    edge.style.left = `${bottom.x - width * 0.35}px`;
    edge.style.top = `${bottom.y - 2}px`;
    edge.style.width = `${width * 0.7}px`;
    edge.style.opacity = '0';
    stage.layer.append(edge);
    track(
      stage,
      edge.animate(
        [
          { transform: 'translateY(0px)', opacity: 1, easing: easedSteps(dots) },
          { transform: `translateY(${-height}px)`, opacity: 1 },
        ],
        { duration: BURN_MS, delay: AWAKE_HOLD_MS },
      ),
    );
    const lantern = lanternOf(stage);
    BURN_XS.forEach((fraction, index) => {
      const at = ((index + 0.5) * BURN_MS) / BURN_XS.length; // 燃える境がこの粒の高さを過ぎる時刻
      const from = { x: bottom.x + fraction * width * 0.6, y: bottom.y - easeInOut(at / BURN_MS) * height }; // 境は緩急を付けて昇る（[M-UI-SCREENS]［動きの緩急］）
      const node = mote(stage, from, index % 3 === 0 ? 6 : 4);
      const dx = lantern.x - from.x;
      const dy = lantern.y - from.y;
      // 燈へ吸い寄せる。上へは昇らせない（燈より高い粒は下りながら寄り、低い粒は横へ流れてから寄る）。
      const bend = Math.max(0, dy) * 0.6;
      track(
        stage,
        node.animate(
          [
            { transform: 'translate(0px, 0px)', opacity: 1, backgroundColor: EMBER_LIGHT },
            { transform: `translate(${dx * 0.45}px, ${dy * 0.45 + bend * 0.5}px)`, opacity: 1, backgroundColor: EMBER, offset: 0.45 },
            { transform: `translate(${dx}px, ${dy}px)`, opacity: 0, backgroundColor: EMBER },
          ],
          { duration: BURN_MOTE_MS, delay: AWAKE_HOLD_MS + at, easing: 'ease-in' },
        ),
      );
    });
  }
  void Promise.all(stage.animations.map((animation) => animation.finished)).then(
    () => {
      closeStage(stage);
      done();
    },
    () => {
      closeStage(stage);
      done();
    },
  );
}
