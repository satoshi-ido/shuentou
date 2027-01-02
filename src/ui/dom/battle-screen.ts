// [M-UI-SCREENS]「バトル」画面の描画。入力はマウスのみ（[M-UI-VIEWPORT]）。
// 左クリックは選択および確定、右クリックは取り消し、ホイールはアクション一覧の縦スクロール（[M-UI-SCROLL]）。
// 配置は 予兆線（上段）／戦域・行動統合盤（中段）／判定プレビューと再生操作（下段）の3段構成とする。

import type { SystemIcon } from '../assets/placeholder.js';
import { ambientSlot } from './ambient.js';
import { figureBodyOf, figureNode, figureReachOf, setFigureSource } from './art.js';
import { FACE_DOTS, faceOrigin, faceShifts } from './faces.js';
import { downedNode, fillKi, type FigureMotion } from './figure-motion.js';
import { KI_SHIFT_MS } from '../view/figure-motion.js';
import { live, reuseOrBuild } from './morph.js';

// 前のフレームで描いたカードの姿（dom/morph.ts の reuseOrBuild の key）。
let cardKeys: Record<string, string> = {};
let poseKeys: Record<string, string> = {}; // じっとしている立ち絵の鍵（FigureMotion.stillKey）
let nextPoseKeys: Record<string, string> = {};
let partKeys: Record<string, string> = {}; // 名札・操作の欄など、画面の部分の鍵
let nextPartKeys: Record<string, string> = {};

// 画面の部分 part を、key が前のフレームと同じなら残し、違えば組み立てる。
function reusePart(part: string, key: string, build: () => HTMLElement): HTMLElement {
  nextPartKeys[part] = key;
  return reuseOrBuild(key, partKeys[part], build) as HTMLElement;
}
let nextCardKeys: Record<string, string> = {};
import { systemIconNode } from './icons.js';
import { renderRewindCore, type RewindIndicator } from './rewind-core.js';
import { PLAYBACK_SPEED_LABELS, PLAYBACK_SPEEDS, type PlaybackSpeed } from '../config.js';
import { formatCost, formatFactor, formatCenti, INFINITY_MARK, STEP_ARROW, SYMBOL, WATCH_MARK_HINT, watchHint } from '../format.js';
import { hpBarOf } from '../view/battle-view.js';
import type {
  ActionCardView,
  BattleView,
  BoardColumnView,
  FocusPreview,
  ForecastStamp,
  SummonOmenView,
  StampEffect,
  LockReason,
  PlateDelta,
  PlateView,
  WatchToggleView,
} from '../view/battle-view.js';
import type { ActionPreview } from '../view/preview.js';
import type { HitEffect } from '../../engine/cue.js';
import type { WatchKind } from '../../engine/types.js';
import type { Timeline } from '../../engine/timeline.js';
import type { ForecastTurns } from './forecast-turns.js';
import { type ThoughtLoss, type ValueChange, type ValueChanges, type ValueKey } from './value-change.js';

export interface BattleScreenHandlers {
  readonly onInstruct: (instanceId: string) => void;
  readonly onAwait: (instanceId: string) => void; // [M-UI-PLAYBACK]「使えるまで進める」
  readonly onPayLife: (instanceId: string) => void; // [M-PIPE-SUICIDE]「命を払い切る指示（主人公）」
  readonly onCancel: () => void;
  readonly onToggleWatch: (instanceId: string, kind: WatchKind) => void;
  readonly onResume: () => void;
  // [M-UI-PLAYBACK]「余白のクリックによる再開」時間が進んでいない間に、ボタンとアクションカード以外を左クリックした。
  readonly onResumeTime: () => void;
  readonly onSpeed: (speed: PlaybackSpeed) => void;
  // 注目したアクション（ホバー）。再描画をまたいで提示を保つために記録する。
  readonly onFocus: (instanceId: string | null) => void;
  readonly onUndo: () => void;
  readonly onOpenUndoPoints: () => void;
  readonly onRollbackBattle: () => void;
  readonly onOpenRollback: () => void;
  readonly onShowBoard: () => void; // [M-UI-HUD]「盤面を見る」
  readonly onQuitBattle: () => void;
  readonly onOpenConfig: () => void;
  readonly onOpenDictionary: () => void;
}

// 再生速度（[M-UI-PLAYBACK]）。
const SPEED_GLYPH: Readonly<Record<PlaybackSpeed, string>> = { PAUSE: '❙❙', X1: '▷', FAST: '▷▷' };
const SYSTEM_CLASS: Readonly<Record<SystemIcon, string>> = {
  MIND: 'mind',
  MARTIAL: 'martial',
  STANCE: 'stance',
  SUMMON: 'summon',
  SWAP: 'swap',
};

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function buttonElement(className: string, text: string): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = text;
  return node;
}

// 再生中は毎フレーム画面を組み直すため、押下と解放の間に要素が入れ替わると click が成立しない。
// バトル画面の操作はいずれも左ボタンの押下時点で受け取る。
function onPrimary(node: HTMLElement, handler: () => void): void {
  node.addEventListener('mousedown', (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    handler();
  });
}

// 記号と値の組（`記号 値`）。値は等幅数字で描く。
function valueSpan(className: string, label: string, value: string): HTMLElement {
  const node = element('span', className);
  node.append(document.createTextNode(`${label} `));
  node.append(element('b', 'num', value));
  return node;
}

// ［実行中カード］残ステップ数。使用回数の「残」と読み違えないよう、`あと 64歩` と示す（[M-UI-HUD]「実行中カードの残り」）。
export function stepsLeftSpan(steps: number): HTMLElement {
  const node = valueSpan('steps-left', 'あと', String(steps));
  node.append(document.createTextNode('歩'));
  return node;
}

// ── 上段：未来予測タイムライン（[M-UI-TIMELINE]） ──

// [M-UI-TIMELINE]「ユニットの強調」マウスを乗せているユニット。歩進の再描画をまたいで保つ。
let hoveredUnitId: string | null = null;

// 表示枠の幅は目盛の反復回数そのものであるため、描画側でも整数・正数へ丸めて用いる
// （[M-UI-TIMELINE] の SPAN は 20〜60 にクランプされるが、描画は与えられた値を信用しない）。
const SPAN_DRAW_MIN = 1;
const SPAN_DRAW_MAX = 240;

function drawSpan(span: number): number {
  const truncated = Math.trunc(span);
  return Number.isFinite(truncated) ? Math.min(Math.max(truncated, SPAN_DRAW_MIN), SPAN_DRAW_MAX) : SPAN_DRAW_MIN;
}

function renderRuler(start: number, span: number): HTMLElement {
  const ruler = element('div', 'ruler num');
  ruler.setAttribute('data-mshift', ''); // 過ぎた目盛りを外し、残りを使い回す（dom/morph.ts）
  ruler.style.gridTemplateColumns = `repeat(${span}, 1fr)`;
  const interval = span > 40 ? 5 : span > 22 ? 2 : 1;
  for (let offset = 0; offset < span; offset += 1) {
    const step = start + offset;
    const cell = element('span', offset === 0 ? 'now' : '');
    // 数字どうしが重ならないよう、現在のステップと枠の末尾の近くの目盛りは点にする。
    const nearEdge = interval > 1 && (offset < 2 || offset > span - 3);
    cell.setAttribute('data-mstep', String(step));
    cell.textContent = offset === 0 || (step % interval === 0 && !nearEdge) ? String(step) : '·';
    ruler.append(cell);
  }
  return ruler;
}

// [M-UI-TIMELINE]「描くもの」発動の印と硬直期間の帯。
interface TimelineMark {
  readonly unitId: string;
  readonly side: 'MINE' | 'FOE';
  readonly instanceId: string | null;
  readonly step: number; // 発動するステップ。枠の外へ続く印は枠の末尾
  readonly beyond: boolean; // 発動が表示枠の末尾より後
}
interface TimelineBand {
  readonly unitId: string;
  readonly side: 'MINE' | 'FOE';
  readonly instanceId: string | null;
  readonly start: number;
  readonly length: number;
}
interface TimelineItems {
  readonly marks: readonly TimelineMark[];
  readonly bands: readonly TimelineBand[];
}

export function timelineItems(timeline: Timeline, span: number): TimelineItems {
  const end = timeline.start + span;
  const marks: TimelineMark[] = [];
  const bands: TimelineBand[] = [];
  for (const lane of timeline.lanes) {
    const side = lane.side;
    for (const segment of lane.segments) {
      if (segment.kind === 'RECOVERY') {
        bands.push({ unitId: lane.unitId, side, instanceId: segment.instanceId, start: segment.start, length: segment.length });
        continue;
      }
      if (segment.kind !== 'STARTUP' || segment.required === null) {
        continue; // 思考中の区間は描かない
      }
      const fireStep = segment.start + segment.length;
      const reaches = segment.elapsedAtStart + segment.length >= segment.required;
      if (fireStep >= end) {
        // 枠の末尾で切り詰めた発生中の区間：発動は枠の外。
        marks.push({ unitId: lane.unitId, side, instanceId: segment.instanceId, step: end - 1, beyond: true });
      } else if (reaches) {
        marks.push({ unitId: lane.unitId, side, instanceId: segment.instanceId, step: fireStep, beyond: false });
      } // 必要発生に達せずに終わった（中断など）発生中の区間は発動しない
    }
  }
  return { marks, bands };
}

const sameMark = (left: TimelineMark, right: TimelineMark): boolean =>
  left.unitId === right.unitId && left.instanceId === right.instanceId && left.step === right.step && left.beyond === right.beyond;
const sameBand = (left: TimelineBand, right: TimelineBand): boolean =>
  left.unitId === right.unitId && left.start === right.start && left.length === right.length;

// [M-UI-TIMELINE]「レーン」同じ陣のユニットの印と帯が重なるときは、陣の半分をユニットごとの段に分ける。
function sideRows(items: TimelineItems, side: 'MINE' | 'FOE', unitOrder: readonly string[]): Record<string, number> {
  const extents: { unitId: string; from: number; to: number }[] = [];
  for (const unitId of unitOrder) {
    const steps = [
      ...items.marks.filter((mark) => mark.side === side && mark.unitId === unitId).map((mark) => [mark.step, mark.step + 1]),
      ...items.bands.filter((band) => band.side === side && band.unitId === unitId).map((band) => [band.start, band.start + band.length]),
    ];
    if (steps.length > 0) {
      extents.push({ unitId, from: Math.min(...steps.map((pair) => pair[0] ?? 0)), to: Math.max(...steps.map((pair) => pair[1] ?? 0)) });
    }
  }
  const overlaps = extents.some((left, index) => extents.slice(index + 1).some((right) => left.from < right.to && right.from < left.to));
  const rows: Record<string, number> = {};
  extents.forEach((extent, index) => {
    rows[extent.unitId] = overlaps ? index : 0;
  });
  rows['__count'] = overlaps ? extents.length : 1;
  return rows;
}

export interface TimelineNames {
  readonly unitName: (unitId: string) => string;
  readonly actionName: (instanceId: string | null) => string;
  readonly faceOf?: (unitId: string) => string | null; // 基準の立ち絵の URL（「顔の印」）
  readonly iconOf?: (instanceId: string | null) => SystemIcon | null; // アクションの系統（顔の縁の色）
}

const LANE_PX = 1280 - 132; // レーンの横幅（px。論理解像度の幅から見出しの欄を除く）

// [M-UI-TIMELINE] 目盛りの下に1本のレーンを置き、上半分に自軍、下半分に敵軍の発動の印と硬直の帯を描く。
// base を与えると仮定展開の表示となり、素の展開との差分を際立たせる。highlight のユニットを明るくし、他を沈める。
function renderTimeline(
  timeline: Timeline,
  names: TimelineNames,
  base: Timeline | null = null,
  highlight: string | null = null,
): HTMLElement {
  const box = element('div', `timeline${base === null ? '' : ' has-plan'}${highlight === null ? '' : ' has-hl'}`);
  const lanes = element('div', 'lanes');
  const span = drawSpan(timeline.span);
  const items = timelineItems(timeline, span);
  const baseItems = base === null ? null : timelineItems(base, span);

  const labels = element('div', 'lane-labels');
  labels.append(element('div', 'hd', '歩'));
  const sideLabels = element('div', 'lane-sides');
  for (const [side, text] of [['mine', '自軍'], ['foe', '敵軍']] as const) {
    const label = element('div', `lane-label lane-label-${side}`);
    label.append(element('span', 'lane-dot'));
    label.append(document.createTextNode(text));
    sideLabels.append(label);
  }
  labels.append(sideLabels);

  const grid = element('div', 'grid');
  grid.append(renderRuler(timeline.start, span));
  const lane = element('div', 'lane');
  const unitOrder = timeline.lanes.map((candidate) => candidate.unitId);
  const percent = (step: number): number => ((step - timeline.start) * 100) / span;
  for (const side of ['MINE', 'FOE'] as const) {
    const half = element('div', `lane-half lane-half-${side.toLowerCase()}`);
    const rows = sideRows(items, side, unitOrder);
    const rowCount = rows['__count'] ?? 1;
    if (rowCount > 1) {
      half.classList.add('split');
    }
    const place = (node: HTMLElement, unitId: string): void => {
      const row = rows[unitId] ?? 0;
      node.style.top = `${(row * 100) / rowCount}%`;
      node.style.height = `${100 / rowCount}%`;
      node.dataset.unitId = unitId;
      // 仮定展開の差分（新たに生じる・消える印と帯）は、強調で沈めない。
      if (highlight !== null && (unitId === highlight || (!node.classList.contains('tl-new') && !node.classList.contains('tl-gone')))) {
        node.classList.add(unitId === highlight ? 'hl' : 'dim');
      }
    };
    for (const band of items.bands.filter((candidate) => candidate.side === side)) {
      const changed = baseItems !== null && !baseItems.bands.some((candidate) => sameBand(candidate, band));
      const node = element('div', `tl-band${changed ? ' tl-new' : ''}`);
      node.style.left = `${percent(band.start)}%`;
      node.style.width = `${(band.length * 100) / span}%`;
      node.title = `${names.unitName(band.unitId)} ${names.actionName(band.instanceId)} 硬直 歩${band.start}〜${band.start + band.length - 1}`;
      place(node, band.unitId);
      half.append(node);
    }
    const faced: { readonly node: HTMLElement; readonly step: number; readonly beyond: boolean }[] = [];
    const markNode = (mark: TimelineMark, extra: string): HTMLElement => {
      const node = element('div', `tl-mark${mark.beyond ? ' beyond' : ''}${extra}`);
      // 「顔の印」基準の立ち絵から頭を切り抜き、系統の色の縁で囲む。実体の無いユニットは頭文字とする。
      const faceUrl = names.faceOf?.(mark.unitId) ?? null;
      if (faceUrl === null) {
        node.append(element('span', 'tl-mark-name', names.unitName(mark.unitId).slice(0, 1)));
      } else {
        const icon = names.iconOf?.(mark.instanceId) ?? null;
        const face = element('span', `tl-face${icon === null ? '' : ` ${SYSTEM_CLASS[icon]}`}`);
        const [x, y] = faceOrigin(faceUrl, null);
        face.style.backgroundImage = `url("${faceUrl}")`;
        face.style.backgroundPosition = `${-x}px ${-y}px`;
        node.append(face);
        node.classList.add('faced');
        faced.push({ node, step: mark.step, beyond: mark.beyond });
      }
      node.style.left = `${percent(mark.step)}%`;
      node.style.width = `${100 / span}%`;
      node.title = mark.beyond
        ? `${names.unitName(mark.unitId)} ${names.actionName(mark.instanceId)} 発動 歩${timeline.start + span}以降`
        : `${names.unitName(mark.unitId)} ${names.actionName(mark.instanceId)} 発動 歩${mark.step}`;
      place(node, mark.unitId);
      if (faceUrl !== null) {
        node.style.top = '0%'; // 「顔の重なり」顔は段に分けない
        node.style.height = '100%';
      }
      return node;
    };
    for (const mark of items.marks.filter((candidate) => candidate.side === side)) {
      const changed = baseItems !== null && !baseItems.marks.some((candidate) => sameMark(candidate, mark));
      half.append(markNode(mark, changed ? ' tl-new' : ''));
    }
    // 仮定展開で消える発動の印は、元の位置に打ち消した姿で残す。
    for (const mark of baseItems?.marks.filter((candidate) => candidate.side === side) ?? []) {
      if (!items.marks.some((candidate) => sameMark(candidate, mark))) {
        half.append(markNode(mark, ' tl-gone'));
      }
    }
    // 「顔の重なり」同じ陣の顔が重なるときは、後の顔を顔の幅の半分ずつ右へずらす。
    // 枠の外の顔は右端に並ぶため、レーンの内へ向けて左へずらす。
    const stepPx = LANE_PX / span;
    const inside = faced.filter((entry) => !entry.beyond).sort((left, right) => left.step - right.step);
    faceShifts(
      inside.map((entry) => (entry.step - timeline.start + 0.5) * stepPx),
      FACE_DOTS,
    ).forEach((shift, index) => {
      if (shift > 0) {
        inside[index]?.node.style.setProperty('--face-shift', String(shift));
      }
    });
    faced
      .filter((entry) => entry.beyond)
      .forEach((entry, index) => {
        if (index > 0) {
          entry.node.style.setProperty('--face-shift', String(-index));
        }
      });
    lane.append(half);
  }
  grid.append(lane);
  grid.append(element('div', 'nowline'));
  lanes.append(labels);
  lanes.append(grid);
  box.append(lanes);
  return box;
}

// ── 中段：ユニットプレートと実行中カード（[M-UI-HUD]） ──

const CHIP_CLASS: Readonly<Record<'SLIP' | 'BUFF' | 'DEBUFF', string>> = { SLIP: 'slip', BUFF: 'up', DEBUFF: 'down' };

// ［判定プレビュー］見込み値を持つ項目は `現在 → 見込み` の形に差し替える。
function previewValue(className: string, label: string, current: number, after: number | null, tone: string): HTMLElement {
  const node = element('span', className);
  node.append(document.createTextNode(`${label} `));
  if (after === null) {
    node.append(element('b', 'num', String(current)));
    return node;
  }
  node.append(element('span', 'num was', String(current)));
  node.append(element('span', 'arrow', '→'));
  node.append(element('b', `num chg ${tone}`, String(after)));
  return node;
}

// [M-UI-HUD]「値の変化の示し方」描いている画面の値の変化の器。renderBattleScreen が描画のたびに差し替える。
let valueChanges: ValueChanges | null = null;

// 数字を一瞬明るくし、増減を数字の上に浮かべる。描き直しても続きから示すよう、経過の分だけ動きを先へ進める。
// [M-UI-HUD]「値の変化の示し方」加算・減算は `+5`・`−12`、減衰は掛ける数（`×0.5`）、上書きは `=37`・`=6×0.67` とし、起きた順に並べる。
function changeText(change: ValueChange): string {
  return change.tokens
    .map((token) =>
      token.kind === 'SET'
        ? token.label
        : token.kind === 'RENEW'
          ? `${token.from} → ${token.to}`
        : token.kind === 'DROP'
          ? `${SYMBOL.defense} ${token.from} → ${token.to}`
        : token.kind === 'MUL'
          ? `\u00d7${formatFactor(token.factor)}`
          : token.amount < 0
            ? `\u2212${-token.amount}`
            : `+${token.amount}`,
    )
    .join(' ');
}

// 変わった数字を明るくする。遅れはインラインの animation-delay で与える。差分の書き換え（morph.ts）は、これを持つ要素を
// 丸ごと置き換えるため、残った要素の動きに遅れを重ねて先へ進めてしまうことがない。
function glowChange(node: HTMLElement, change: ValueChange): string {
  const delay = `${-Math.round(change.elapsedMs)}ms`;
  node.classList.add('val-chg', change.down ? 'down' : 'up');
  node.style.setProperty('--val-chg-delay', delay);
  node.style.animationDelay = delay;
  return delay;
}

// HP と防御力：変わった数字の左（HP）・上（防御力）に、その値の変化だけを浮かべる。
function markChange(node: HTMLElement, unitId: string, key: ValueKey, acting = false): HTMLElement {
  const change = valueChanges?.changeOf(unitId, key) ?? null;
  if (change === null) {
    return node;
  }
  const delay = glowChange(node, change);
  const first = change.tokens[0];
  if (acting && first?.kind === 'DROP') {
    // 「壁が減ったとき」「発生中・硬直中」残りのステップと攻撃力を隠さないよう、行の中に前の値を並べる。
    const from = element('i', 'def-from num', `${first.from} → `);
    from.style.animationDelay = delay;
    node.insertBefore(from, node.lastElementChild);
    return node;
  }
  const float = element('i', `val-float num${first?.kind === 'DROP' ? ' val-drop' : first?.kind === 'RENEW' ? ' val-renew' : ''}`, changeText(change));
  float.style.animationDelay = delay;
  node.append(float);
  return node;
}

// [M-UI-HUD]「値の変化の示し方」「リソースの行の示し方」VP・PP・AP の行は、同じ時に変わった値を1行にまとめ、
// 値の名と色を付けて並べて浮かべる（`VP+2 PP=2×1`）。数字ごとに浮かべると、隣り合う変化が重なるためである。
function markResourceChanges(res: HTMLElement, unitId: string, nodes: readonly [ValueKey, HTMLElement][]): void {
  let newest: ValueChange | null = null;
  const line = element('i', 'val-float num');
  for (const [key, node] of nodes) {
    const change = valueChanges?.changeOf(unitId, key) ?? null;
    if (change === null) {
      continue;
    }
    glowChange(node, change);
    if (newest !== null) {
      line.append(document.createTextNode(' '));
    }
    line.append(element('span', `val-part ${key.toLowerCase()} ${change.down ? 'down' : 'up'}`, `${key}${changeText(change)}`));
    if (newest === null || change.elapsedMs < newest.elapsedMs) {
      newest = change;
    }
  }
  if (newest === null) {
    return;
  }
  line.style.animationDelay = `${-Math.round(newest.elapsedMs)}ms`;
  res.classList.add('val-chg');
  res.append(line);
}

// [M-UI-HUD]「勝敗を決めるHPの帯」減った分は明るい色で残し、縮めて消す。
function hpBar(plate: PlateView): HTMLElement | null {
  const change = valueChanges?.changeOf(plate.unitId, 'HP') ?? null;
  const widths = hpBarOf(plate, change?.amount ?? 0);
  if (widths === null) {
    return null;
  }
  const bar = element('div', 'hp-bar');
  if (change !== null && widths.from > widths.now) {
    const lost = element('i', 'lost');
    lost.style.setProperty('--from', `${widths.from}%`);
    lost.style.setProperty('--to', `${widths.now}%`);
    lost.style.animationDelay = `${-Math.round(change.elapsedMs)}ms`;
    bar.append(lost);
  }
  if (widths.now > 0) {
    const now = element('i', 'now');
    now.style.width = `${widths.now}%`;
    bar.append(now);
  }
  return bar;
}

function renderResources(plate: PlateView, delta: PlateDelta | null, tone: string): HTMLElement {
  const res = element('div', 'res num');
  const resNodes: [ValueKey, HTMLElement][] = [
    ['VP', previewValue('vp', SYMBOL.vp, plate.vp, delta?.vp ?? null, tone)],
    ['PP', previewValue('pp', SYMBOL.pp, plate.pp, delta?.pp ?? null, tone)],
    ['AP', previewValue('ap', SYMBOL.ap, plate.ap, delta?.ap ?? null, tone)],
  ];
  res.append(...resNodes.map(([, node]) => node));
  markResourceChanges(res, plate.unitId, resNodes);
  return res;
}

function renderPlate(plate: PlateView, delta: PlateDelta | null): HTMLElement {
  const box = element('div', 'plate');
  box.dataset.unitId = plate.unitId;
  const tone = delta?.tone === 'DAMAGE' ? 'chg-damage' : 'chg-self';
  const name = element('div', 'pname');
  name.append(element('b', '', plate.name));
  // [M-UI-HUD]「ユニットプレート」役割名は敵マスターの肩書きに限る。持たないユニットには何も添えない。
  if (plate.roleName !== null) {
    name.append(element('span', `role-tag${plate.side === 'FOE' ? ' foe' : ''}`, plate.roleName));
  }
  const hp = element('span', 'hp num');
  if (delta?.hp === null || delta?.hp === undefined) {
    hp.textContent = `${SYMBOL.hp} ${plate.hp}`;
  } else {
    hp.append(document.createTextNode(`${SYMBOL.hp} ${plate.hpValue} `));
    hp.append(element('span', 'arrow', '→'));
    hp.append(element('b', `chg ${tone}`, ` ${delta.hp}`));
  }
  // [M-UI-HUD]「立ち絵とユニットプレートの重なり」リソースは名の行、現在HPは帯のすぐ上の行に置く。
  name.append(renderResources(plate, delta, tone));
  box.append(name);

  const info = element('div', 'pinfo');
  const chips = element('div', 'chips');
  for (const chip of plate.chips) {
    chips.append(element('span', `chip ${CHIP_CLASS[chip.kind]} num`, `${chip.label} ${chip.sign}${chip.value}`));
  }
  info.append(chips);
  info.append(markChange(hp, plate.unitId, 'HP'));
  box.append(info);
  const bar = hpBar(plate);
  if (bar !== null) {
    box.append(bar);
  }
  return box;
}

// [M-UI-HUD]「倒れたとき」倒れて撤去された者の、HPを 0 とした名札。仮身のものは、ほどけ終えてから薄れさせる。
function fallenPlateNode(posIdx: number): HTMLElement | null {
  const fallen = valueChanges?.fallenAt(posIdx) ?? null;
  if (fallen === null) {
    return null;
  }
  const node = renderPlate(fallen.plate, null);
  delete node.dataset.unitId; // 盤面にいないため、ユニットの目印を付けない
  node.classList.add('plate-fallen');
  if (fallen.fadeMs !== null) {
    node.classList.add('fading');
    // 名に animation を含め、差分の書き換え（morph.ts）で要素ごと置き換えさせて、続きから動かす
    node.style.setProperty('--fallen-animation-delay', `${-Math.round(fallen.fadeMs)}ms`);
  }
  return node;
}

// 勝利の決着では盤面を描き直さないため、表示中の名札を、倒れた者のものへ差し替える。
export function showFallenPlates(root: ParentNode, changes: ValueChanges): void {
  valueChanges = changes;
  for (const list of root.querySelectorAll<HTMLElement>('.blist[data-pos]')) {
    const posIdx = Number(list.dataset.pos);
    const node = fallenPlateNode(posIdx);
    if (node !== null) {
      list.closest('.bcol')?.querySelector('.cell > .plate')?.replaceWith(node);
    }
  }
}

function plateNodeOf(plate: PlateView | null, deltas: readonly PlateDelta[]): HTMLElement {
  return plate === null ? element('div', 'plate plate-empty') : renderPlate(plate, deltas.find((delta) => delta.unitId === plate.unitId) ?? null);
}

// 「名札への反映」召喚で配置されるクリーチャーの初期の値。まだ盤面にいないため、ユニットの目印を付けない。
function arrivalPlate(plate: PlateView): HTMLElement {
  const node = renderPlate(plate, null);
  node.classList.add('plate-arrival');
  delete node.dataset.unitId;
  return node;
}

function renderThinkSlot(plate: PlateView, losing = false): HTMLElement {
  const think = element('div', 'think-slot');
  const state = element('span', 'state-lbl');
  state.append(document.createTextNode(`${SYMBOL.stepThought}考中（蓄積 `));
  state.append(element('b', 'num', String(plate.thought)));
  if (losing) {
    // 「名札への反映」その場で失う経過思考
    state.append(element('span', 'arrow', ' → '), element('b', 'num lost', '0'));
  }
  state.append(document.createTextNode('）'));
  const loss = valueChanges?.thoughtLossOf(plate.unitId) ?? null;
  if (loss !== null) {
    // [M-UI-HUD]「蓄積の失われ方」失った量を蓄積の数字の上に浮かべる。
    const float = element('i', 'val-float think-loss num', `−${loss.amount}`);
    float.style.animationDelay = `${-Math.round(loss.elapsedMs)}ms`;
    state.classList.add('val-chg');
    state.append(float);
  }
  think.append(state);
  think.append(markChange(element('span', 'def-val num', `${SYMBOL.defense} ${plate.defense}`), plate.unitId, 'DEF'));
  return think;
}

// ［実行中カード］実行中アクションの表示名・現在ステート・経過／残ステップ数・実効攻撃力・実効防御力。
function dockContent(plate: PlateView | null, pausedInstanceId: string | null = null): HTMLElement {
  if (plate === null) {
    return element('div', 'think-slot');
  }
  const running = plate.running;
  if (running === null) {
    return renderThinkSlot(plate);
  }
  const paused = running.instanceId !== null && running.instanceId === pausedInstanceId;
  const card = element('div', `acting-card-dock phase-${running.phase.toLowerCase()}${paused ? ' pause-focus' : ''}`);
  const gauge = element('div', 'gauge-bar-bg');
  const fill = element('i', '');
  fill.style.width = `${running.required === 0 ? 0 : Math.min((running.elapsed * 100) / running.required, 100)}%`;
  gauge.append(fill);
  card.append(gauge);
  const main = element('div', 'dock-inline-main');
  const tag = element('span', 'phase-tag', running.stateLabel);
  const name = element('span', 'dock-nm', running.name);
  main.append(tag, name);
  card.append(main);
  const right = element('div', 'dock-inline-right num');
  const cut = running.phase === 'RECOVERY' ? (valueChanges?.startupLossOf(plate.unitId) ?? null) : null;
  if (cut !== null) {
    // [M-UI-HUD]「発生の失われ方」断たれた帯を割り、現在ステートと技の名に中断を重ねて示す。静止中も時間で消えるよう CSS で動かす。
    const delay = `${-Math.round(cut.elapsedMs)}ms`;
    gauge.append(renderLostBand(cut, cut.required));
    const cutTag = element('b', 'cut-tag', '中断');
    cutTag.style.animationDelay = delay;
    tag.append(cutTag);
    name.classList.add('cut-name');
    name.style.animationDelay = delay;
    const lost = element('i', 'cut-loss', `−${cut.amount}`);
    lost.style.animationDelay = delay;
    right.append(lost);
  }
  right.append(stepsLeftSpan(Math.max(running.required - running.elapsed, 0)));
  right.append(valueSpan('atk-val', SYMBOL.atk, String(running.atk)));
  right.append(markChange(valueSpan('def-val', SYMBOL.defense, String(running.defense)), plate.unitId, 'DEF', true));
  card.append(right);
  return card;
}

// 注目中（ホバーまたは選択中）のアクションを実行した場合の姿を、実行中カードの位置に仮に示す。
function dockPreviewContent(plate: PlateView, card: ActionCardView, preview: ActionPreview | null): HTMLElement {
  const startup = card.stepStartup > 0;
  const cut = preview !== null && preview.kind === 'INTERRUPT';
  const doomed = preview !== null && preview.kind === 'CANCEL';
  const box = element('div', `acting-card-dock preview phase-${startup ? 'startup' : 'recovery'}${cut || doomed ? ' cut' : ''}`);
  const main = element('div', 'dock-inline-main');
  main.append(element('span', 'phase-tag', cut ? '中断' : doomed ? '不発' : '見込み'));
  main.append(element('span', 'dock-nm', card.name));
  box.append(main);
  const right = element('div', 'dock-inline-right num');
  right.append(
    cut && preview !== null && preview.kind === 'INTERRUPT'
      ? stepsLeftSpan(preview.steps)
      : stepsLeftSpan(startup ? card.stepStartup : card.stepRecovery),
  );
  if (card.atk !== null) {
    right.append(valueSpan('atk-val', SYMBOL.atk, String(card.atk)));
  }
  right.append(valueSpan('def-val', SYMBOL.defense, String(plate.defense)));
  box.append(right);
  return box;
}

const EFFECT_SYMBOL: Readonly<Record<StampEffect['key'], string>> = { DEF: SYMBOL.defense, VP: SYMBOL.vp, PP: SYMBOL.pp };

// ［判定プレビュー］戦域の対象マスへ重ねる着弾の見込み。
// 自軍のアクションは命中・回避を、敵軍のアクションは被弾・回避として示す。
const STAMP_LABEL = { MISS: '回避', INTERRUPT: '中断', STANCE: '体勢', MIND: '心気', SWAP: '交代', SUMMON: '召喚', VANISH: '消える', THOUGHT_LOST: '思考', OUT: '射程外', CANCEL: '不発' } as const;

// 前列は、両陣営が向かい合う内側の2マス。
function rowLabel(posIdx: number): string {
  return posIdx === 1 || posIdx === 2 ? '前列' : '後列';
}

// 「札の置き方」小さな行は1項目ずつ行を分け、札の幅を狭める。
function appendSubLines(box: HTMLElement, lines: readonly string[]): void {
  for (const line of lines) {
    box.append(element('div', 'sub num', line));
  }
}

// 「まだ出していない手の見込み」planned は、注目しているだけで、まだ指示していない手の札。
export function stampNode(stamp: ForecastStamp, planned = false): HTMLElement {
  const node = stampBody(stamp, planned);
  if (planned) {
    node.classList.add('stamp-planned');
  }
  return node;
}

// 「通らなくなった手」命中から回避に変わった手の札。変わった直後の光は、経過の分だけ先へ進めて続ける。
export function turnedStampNode(stamp: ForecastStamp, elapsedMs: number): HTMLElement {
  const box = element('div', 'stamp stamp-turned');
  const label = element('div', 's', `命中 → ${STAMP_LABEL.MISS}`);
  label.style.animationDelay = `${-Math.round(elapsedMs)}ms`;
  box.append(label, element('div', 'n num', clashText(stamp.atk, stamp.defense)));
  return box;
}

function clashText(atk: number, defense: number): string {
  return `${SYMBOL.atk} ${atk} ＜ ${SYMBOL.defense} ${defense}`;
}

function stampBody(stamp: ForecastStamp, planned: boolean): HTMLElement {
  const incoming = stamp.side === 'FOE';
  const effective = ['HIT', 'STANCE', 'MIND', 'SWAP', 'SUMMON', 'LATE'].includes(stamp.kind);
  const box = element('div', `stamp${incoming ? ' stamp-foe' : ''}${stamp.kind === 'VANISH' || stamp.kind === 'THOUGHT_LOST' ? ' stamp-vanish' : effective ? '' : ' stamp-no'}${stamp.change === undefined ? '' : ' stamp-changed'}`);
  // 「変化の示し方」種類が変わる札は見出しを、ダメージが変わる札は数値を、素の見込みからの変化として示す
  const from = stamp.change?.from ?? null;
  const labelOf = (kind: ForecastStamp['kind']): string => (kind === 'LATE' ? stamp.actionName : kind === 'HIT' ? (incoming ? '被弾' : '命中') : STAMP_LABEL[kind]);
  const heading = (label: string): string => (from === null || from.kind === stamp.kind ? label : `${labelOf(from.kind)} → ${label}`);
  if (stamp.kind === 'LATE') {
    // 「終の一拍に間に合わない手」敵が出すとは限らないため、破線の縁で見分ける
    box.classList.add('stamp-late');
    box.append(element('div', 's', stamp.actionName));
    box.append(element('div', 'n num', `${SYMBOL.hp} ${stamp.hpBefore} → ${stamp.hpAfter}`));
    box.append(element('div', 'sub num', `歩 ${stamp.fireStep} に撃たれうる`));
    return box;
  }
  if (stamp.kind === 'STANCE' || stamp.kind === 'MIND') {
    // 「戦域への提示」体勢・心気は実行するユニット自身のマスに、発動後の値を示す。
    const effects = stamp.effects ?? [];
    const lead = effects[effects.length - 1]; // 体勢は防御力、心気は充填後のPP
    box.append(element('div', 's', heading(stamp.kind === 'STANCE' ? '体勢' : '心気')));
    box.append(element('div', 'n num', lead === undefined ? '' : `${EFFECT_SYMBOL[lead.key]} ${lead.after}`));
    const changes = effects.map((effect) => `${EFFECT_SYMBOL[effect.key]} ${effect.before} → ${effect.after}`);
    appendSubLines(box, [...changes, `歩 ${stamp.fireStep} 発動`]);
    return box;
  }
  if (stamp.kind === 'SWAP') {
    // 「召喚と隊列交代の札」移る先の列と向き。失う思考は赤く添える。
    const after = stamp.posIdxAfter ?? stamp.posIdx;
    const row = rowLabel(after);
    box.append(element('div', 's', heading(STAMP_LABEL.SWAP)));
    box.append(element('div', 'n', after > stamp.posIdx ? `${row}へ →` : `← ${row}へ`));
    if (stamp.thoughtLost !== undefined) {
      box.append(element('div', 'sub num lost', `思考 ${stamp.thoughtLost} → 0`));
    }
    return box;
  }
  if (stamp.kind === 'THOUGHT_LOST') {
    box.append(element('div', 's', heading(STAMP_LABEL.THOUGHT_LOST)));
    box.append(element('div', 'n num', `${stamp.thoughtLost ?? 0} → 0`));
    return box;
  }
  if (stamp.kind === 'SUMMON' || stamp.kind === 'VANISH') {
    box.append(element('div', 's', heading(STAMP_LABEL[stamp.kind])));
    box.append(element('div', 'n name', stamp.creatureName ?? ''));
    if (stamp.kind === 'SUMMON') {
      box.append(element('div', 'sub num', `歩 ${stamp.fireStep} 発動`));
    }
    return box;
  }
  if (stamp.kind === 'INTERRUPT') {
    box.append(element('div', 's', heading('中断')));
    box.append(element('div', 'n', '不発'));
    appendSubLines(box, [`〈${stamp.actionName}〉`, `歩 ${stamp.fireStep} に中断`]);
    return box;
  }
  if (stamp.kind === 'OUT' || stamp.kind === 'CANCEL') {
    // 「着弾しなくなる札」
    box.append(element('div', 's', heading(STAMP_LABEL[stamp.kind])));
    box.append(element('div', 'n', stamp.atk > 0 ? '無傷' : '—'));
    box.append(element('div', 'sub', `〈${stamp.actionName}〉`));
    return box;
  }
  if (stamp.kind === 'MISS') {
    box.append(element('div', 's', heading('回避')));
    box.append(element('div', 'n', '無傷'));
    box.append(element('div', 'sub num', `${SYMBOL.atk} ${stamp.atk} ＜ ${SYMBOL.defense} ${stamp.defense}`));
    return box;
  }
  box.append(element('div', 's', heading(incoming ? '被弾' : stamp.running ? '命中（発生中）' : planned ? '命中見込み' : '命中')));
  if (stamp.mainEffect !== undefined) {
    // 「戦域への提示」HPを削らない武技は、効き目の語を示す。
    box.append(element('div', 'n num', stamp.mainEffect));
    appendThoughtLost(box, stamp);
    box.append(element('div', 'sub num', `歩 ${stamp.fireStep} 発動`));
    return box;
  }
  box.append(element('div', 'n num', from?.kind === 'HIT' && from.damage !== stamp.damage ? `${from.damage} → ${stamp.damage}` : String(stamp.damage)));
  appendSubLines(box, [`${SYMBOL.hp} ${stamp.hpBefore} → ${stamp.hpAfter}`]);
  appendThoughtLost(box, stamp);
  appendSubLines(box, [`歩 ${stamp.fireStep} 発動`]);
  return box;
}

// [M-UI-HUD]「召喚の前触れ」
export function omenNode(omen: SummonOmenView): HTMLElement {
  const ready = omen.stage === 'READY';
  const box = element('div', `stamp stamp-foe stamp-omen${ready ? ' omen-ready' : ''}`);
  const label = ready ? (omen.busy ? '次に動けるとき召喚' : 'いつでも召喚') : '次に力をためたあと';
  box.append(element('div', 's', label), element('div', 'n name', omen.names.join('・')));
  if (!ready) {
    // 名を挟んで1つの文として読ませ、仮身の頭に掛からない幅に収める
    box.append(element('div', 's', omen.hpBefore === null ? 'が現れうる' : 'に替わりうる'));
  }
  if (ready && omen.hpAfter !== null) {
    box.append(element('div', 'sub num', omen.hpBefore === null ? `${SYMBOL.hp} ${omen.hpAfter}` : `${SYMBOL.hp} ${omen.hpBefore} → ${omen.hpAfter}`));
  }
  return box;
}

// [M-UI-HUD]「思考を失う被弾」失う思考を添える。自軍が失うときは赤、敵軍が失うときは薄紫（style.css）。
function appendThoughtLost(box: HTMLElement, stamp: ForecastStamp): void {
  if (stamp.thoughtLost !== undefined) {
    box.append(element('div', `sub num lost${stamp.side === 'MINE' ? ' lost-foe' : ''}`, `思考 ${stamp.thoughtLost} → 0`));
  }
}

// ── 中段：アクションカード（[M-UI-SORT]・[M-UI-WATCH]） ──

function renderWatchToggle(card: ActionCardView, toggle: WatchToggleView, handlers: BattleScreenHandlers): HTMLElement {
  const node = buttonElement(`watch-toggle watch-${toggle.status.toLowerCase()}${toggle.on ? ' watching' : ''}`, toggle.symbol);
  node.title = watchHint(toggle.kind, toggle.on, toggle.status !== 'NA');
  node.addEventListener('mousedown', (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation(); // ドラッグを用いず、カード上の5要素を直接クリックして切り替える（[M-UI-VIEWPORT]）
    handlers.onToggleWatch(card.instanceId, toggle.kind);
  });
  return node;
}

function renderCardHead(card: ActionCardView, handlers: BattleScreenHandlers): HTMLElement {
  const head = element('div', 'action-header');
  const sys = element('span', 'sys');
  const mark = element('b', card.icon === null ? '' : `on ${SYSTEM_CLASS[card.icon]}`, card.icon === null ? '·' : undefined);
  if (card.icon !== null) {
    mark.append(systemIconNode(card.icon));
  }
  sys.append(mark);
  head.append(sys);
  head.append(element('span', 'nm', card.name));
  if (card.running) {
    head.append(element('span', 'tagline now', '実行中'));
  }
  if (card.isCopy) {
    head.append(element('span', 'tagline copy', '写し'));
  }
  if (card.sealed) {
    head.append(element('span', 'tagline seal', '封印'));
  }
  head.append(valueSpan(`uses${card.uses === INFINITY_MARK ? ' inf' : ''}`, SYMBOL.remaining, card.uses));
  // [M-UI-HUD]「監視トグルを出すカード」右端に印だけを見せ、印に乗せたときと変えたカードで5つを開く（style.css）。
  // 開いたときに印がカーソルの下から動かないよう、5つは印の左に並べる。
  if (card.watch.length > 0) {
    const watch = element('span', `watch${card.watchChanged ? ' watch-changed' : ''}`);
    for (const toggle of card.watch) {
      watch.append(renderWatchToggle(card, toggle, handlers));
    }
    const mark = element('span', 'watch-mark', SPEED_GLYPH.PAUSE); // [M-UI-HUD]「監視トグルの見出しの印」
    mark.title = WATCH_MARK_HINT;
    mark.addEventListener('mousedown', (event) => event.stopPropagation()); // 印を押しても、カードのアクションを出さない
    watch.append(mark);
    head.append(watch);
  }
  return head;
}

function renderCardMetrics(card: ActionCardView): HTMLElement {
  const metrics = element('div', 'action-metrics num');
  const flow = element('span', 'st-flow');
  flow.append(valueSpan(card.rank <= 1 ? 'ok' : '', SYMBOL.stepThought, String(card.stepThought)));
  flow.append(element('i', 'arrow', STEP_ARROW));
  flow.append(valueSpan('', SYMBOL.stepStartup, String(card.stepStartup)));
  flow.append(element('i', 'arrow', STEP_ARROW));
  flow.append(valueSpan('', SYMBOL.stepRecovery, String(card.stepRecovery)));
  metrics.append(flow);
  for (const cost of card.costs) {
    // 払えないリソースは取り消し線と淡色で示す（[M-UI-HUD]［記号語彙］の表記はそのまま）。
    metrics.append(
      element('span', `cst cst-${cost.label.toLowerCase()}${cost.short ? ' cst-short' : ''}`, formatCost(cost)),
    );
  }
  if (card.range !== null) {
    metrics.append(element('span', `rng${card.outOfRange ? ' cause' : ''}`, `${SYMBOL.range} ${card.range}`));
  }
  if (card.atk !== null) {
    metrics.append(element('span', `atk-val${card.harmBlocked ? ' cause' : ''}`, `${SYMBOL.atk} ${card.atk}`));
  }
  if (card.harm !== null) {
    metrics.append(element('span', `harm-val${card.harmBlocked || card.outOfRange ? ' blocked' : ''}`, `→ ${card.harm}`));
  }
  if (card.gain !== null) {
    metrics.append(element('span', 'gain-val', `→ ${card.gain}`)); // [M-UI-HUD]「得る気」「得る守り」
  }
  if (card.seal !== null) {
    metrics.append(element('span', 'seal-val', `封 ${card.seal}`));
  }
  return metrics;
}

// [M-UI-HUD]「蓄積の失われ方」失う直前の幅の帯を、欠片に割って落とす。
const LOST_SHARDS = 7;

function renderLostBand(loss: ThoughtLoss, required: number): HTMLElement {
  const band = element('div', 'thought-lost');
  band.style.width = `${Math.min((loss.amount * 100) / required, 100)}%`;
  for (let index = 0; index < LOST_SHARDS; index++) {
    const shard = element('i', '');
    shard.style.left = `${(index * 100) / LOST_SHARDS}%`;
    shard.style.width = `${100 / LOST_SHARDS + 1}%`;
    shard.style.setProperty('--turn', `${((index * 37) % 50) - 25}deg`);
    shard.style.animationDelay = `${((index * 53) % 90) - Math.round(loss.elapsedMs)}ms`;
    band.append(shard);
  }
  return band;
}

function renderCard(
  card: ActionCardView,
  pauseFocus: readonly string[],
  handlers: BattleScreenHandlers,
  mine = false,
  loss: ThoughtLoss | null = null,
): HTMLElement {
  const dim = card.rank >= 2 || card.sealed;
  const classes = ['action-card', `card-rank${card.rank}`];
  // [M-DATA-PAUSE-REASON]「停止の焦点」事由が指すアクションと、同じステップで成り立った監視のアクションを強調する。
  if (pauseFocus.includes(card.instanceId) && !card.idle) {
    classes.push('pause-focus');
  }
  if (card.idle && !dim) {
    classes.push('idle-mind'); // [M-UI-HUD]「何も得られない心気のカード」
  }
  if (card.running) {
    classes.push('in-use');
  }
  if (dim) {
    classes.push('dim');
  }
  if (card.sealed) {
    classes.push('sealed');
  }
  if (mine && card.rank === 1 && !card.sealed && !card.running) {
    classes.push('waiting-thought'); // [M-UI-HUD]「思考を待つカード」
  }
  if (card.rootImminent) {
    classes.push('root-imminent');
  }
  const box = element('div', classes.join(' '));
  box.dataset.instanceId = card.instanceId;

  // 思考蓄積の充足率を背景で示す（発動を待つアクション。敵軍も同じく示し、敵の次の手の時機を読めるようにする）。
  if (!card.running && !card.sealed && card.rank <= 1) {
    const progress = element('div', `thought-progress-bg${card.thoughtProgress >= 100 && !card.idle ? ' full' : ''}`);
    progress.style.width = `${card.thoughtProgress}%`;
    box.append(progress);
    if (loss !== null && card.stepThought > 0) {
      box.append(renderLostBand(loss, card.stepThought));
    }
  }

  box.append(renderCardHead(card, handlers));
  box.append(renderCardMetrics(card));

  // ［判定プレビュー］実行できないアクション（コスト不足・思考蓄積待ち・封印・敵軍の手札）は
  // 発生中のカードは、押しても何も起きない。
  if (!card.executable) {
    if (card.lifePay) {
      onPrimary(box, () => handlers.onPayLife(card.instanceId)); // HPだけが足りない手は、確認ダイアログを開く
    } else if (card.awaitable) {
      box.classList.add('awaitable'); // [M-UI-PLAYBACK]「使えるまで進める」
      box.append(element('span', 'await-mark', SPEED_GLYPH.X1)); // 「待てるカードの印」時間が進んでいない間だけ見せる（style.css）
      onPrimary(box, () => handlers.onAwait(card.instanceId));
    } else {
      box.classList.add('inert');
    }
    return box;
  }
  // [M-UI-VIEWPORT] ホバーが判定プレビューを担い、左クリックが選択および確定を担う。
  // 実行可能なアクションは1回のクリックで実行を開始する（時間が進んでいる間も同じ）。
  onPrimary(box, () => handlers.onInstruct(card.instanceId));
  return box;
}

// [M-UI-HUD]「防壁の殻」立ち絵の相手陣営の側に、プレートの上端から立ち、相手へ膨らむ三日月の殻。輪郭の線を持たない光の層として描く（style.css）。
// 図形は自軍の向き（右へ膨らむ）で描き、敵軍は style.css で左右を返す。示すのは現在APの厚さだけとする（「示す値」）。
const SVG_NS = 'http://www.w3.org/2000/svg';
// [M-UI-HUD]「身を満たす気」立ち絵の輪郭に沿う光。立ち絵と同じ器（.shot）に置き、画の替わりは setFigureSource が合わせる。
export function kiRimNode(plate: Pick<PlateView, 'figure' | 'standing' | 'side' | 'isCreature'>): HTMLElement | null {
  if (plate.figure === null) {
    return null;
  }
  const rim = element('div', `ki-rim${plate.isCreature && plate.side === 'MINE' ? ' mirrored' : ''}`);
  const body = figureBodyOf(plate.standing);
  if (body !== null) {
    rim.style.setProperty('--ki-body', String(body));
  }
  const image = document.createElement('img');
  image.alt = '';
  image.draggable = false;
  setFigureSource(image, plate.figure);
  rim.append(image);
  return rim;
}

function renderWallShell(height: number, className = 'wall-shell'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 10 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--wall-h', String(height));
  const body = document.createElementNS(SVG_NS, 'path');
  body.setAttribute('class', 'wall-shell-body');
  body.setAttribute('d', 'M0 100 Q20 50 0 0 Q8 50 0 100 Z');
  const rim = document.createElementNS(SVG_NS, 'path');
  rim.setAttribute('class', 'wall-shell-rim');
  rim.setAttribute('d', 'M0 100 Q20 50 0 0');
  svg.append(body, rim);
  return svg;
}

// [M-UI-HUD]「防壁の殻」「砕ける破片」失われた上下の端に、縁の弧に沿って破片を並べる。位置と散り方は順番だけで決め、描き直しても変わらない。
function wallBreakNode(from: number, to: number, elapsedMs: number): HTMLElement {
  const box = element('div', 'wall-shell wall-break');
  box.style.setProperty('--wall-h', '1');
  box.style.setProperty('--break-animation-at', `${-Math.round(elapsedMs)}ms`);
  const perSide = Math.max(3, Math.round((from - to) * 14));
  for (let i = 0; i < perSide * 2; i += 1) {
    const upper = i % 2 === 0;
    const along = ((Math.floor(i / 2) + 0.5) / perSide) * ((from - to) / 2); // 元の殻の端からの距離（最大の高さに対する割合）
    const u = along / from; // 元の弧の上での位置
    const spread = (i * 7) % 5; // 0〜4
    const shard = element('i', 'wall-shard');
    const top = 0.5 - from / 2 + along;
    shard.style.top = `${((upper ? top : 1 - top) * 100).toFixed(1)}%`;
    shard.style.left = `${((1 - (1 - 4 * u * (1 - u)) * from) * 100).toFixed(1)}%`;
    shard.style.setProperty('--shard-x', `${10 + spread * 7}px`);
    shard.style.setProperty('--shard-y', `${(upper ? -4 : 8) + ((i * 5) % 7) * 5}px`);
    shard.style.setProperty('--shard-r', `${60 + spread * 45}deg`);
    shard.style.setProperty('--shard-s', String(0.8 + ((i * 3) % 4) * 0.25));
    box.append(shard);
  }
  return box;
}

interface ColumnNodes {
  readonly root: HTMLElement;
  readonly dock: HTMLElement;
  readonly stamps: HTMLElement; // 戦域のマスへ重ねる着弾予測の器
  readonly plate: HTMLElement | null; // 見込み値の反映で差し替えるユニットプレート
}

// [M-UI-HUD]【立ち絵の動き】「効果の印」「溜めの予告」効果の種類ごとの短い字。
const EFFECT_OMEN_LABEL: Readonly<Record<HitEffect, string>> = { VP: 'VP', PP: 'PP', AP: 'AP', DEBUFF: '弱', SLIP: '灼', SEAL: '封' };

// 増減を示している最中でない名札は、示す値が前のフレームと同じなら残す。
function stillPlateNode(plate: PlateView | null): HTMLElement {
  if (plate === null || PLATE_VALUES.some((key) => (valueChanges?.changeOf(plate.unitId, key) ?? null) !== null)) {
    return plateNodeOf(plate, []);
  }
  const { unitId, side, name, roleName, isMaster, isCreature, hp, hpValue, hpMax, vp, pp, ap, chips } = plate;
  const key = JSON.stringify([unitId, side, name, roleName, isMaster, isCreature, hp, hpValue, hpMax, vp, pp, ap, chips]);
  return reusePart(`plate:${unitId}`, key, () => plateNodeOf(plate, []));
}
const PLATE_VALUES: readonly ValueKey[] = ['HP', 'VP', 'PP', 'AP'];

// 盤面の立ち絵。セインの仮身は、元の敵の仮身の画を包む。
function figureBodyNode(plate: PlateView | null): HTMLElement {
  const figure = figureNode(`figure${plate?.isCreature === true ? ' creature' : ''}`, plate?.figure ?? null);
  if (plate?.isCreature !== true || plate.side !== 'MINE' || plate.figure === null) {
    return figure;
  }
  // [S-LOOK-SUMMON-COMMON]「セインの仮身」元の敵の仮身の画を反転し、燈火の色の縁と胸元の小さな火を重ねる。
  const body = element('div', 'figure-wrap mine-creature');
  body.append(figure, element('span', 'chest-flame'));
  body.style.cssText = figure.style.cssText; // 画の高さと背丈を、呼吸で分ける器にも与える
  return body;
}

function renderColumn(
  column: BoardColumnView,
  pausedInstanceId: string | null,
  pauseFocus: readonly string[],
  handlers: BattleScreenHandlers,
  figureMotion: FigureMotion | undefined,
  undoneInstanceId: string | null,
  awaitedInstanceId: string | null,
): ColumnNodes {
  const plate = column.plate;
  const side = plate === null ? 'empty' : plate.side.toLowerCase();
  const box = element('div', `bcol bcol-${side}${plate?.isMaster === true ? ' master' : ''}`);

  // [M-UI-HUD]［立ち絵の動き］「マスの縁で切らない」発生中・硬直中のユニットの立ち絵を、思考中の隣の立ち絵より手前に重ねる。
  const cell = element('div', plate?.running != null ? 'cell acting' : 'cell');
  const stamps = element('div', `stamps ${column.posIdx <= 1 ? 'at-left' : 'at-right'}`); // 「札の置き方」人物の背中の側へ寄せる
  cell.append(stamps);
  let body: HTMLElement | null = null;
  if (plate !== null && plate.rootOmen > 0) {
    // [M-UI-HUD]「終の一拍の前触れ」立ち絵より先に置き、人物の後ろから立ち上らせる。
    const omen = element('div', `root-omen${plate.side === 'MINE' ? ' mine' : ''}`);
    omen.style.setProperty('--omen', String(plate.rootOmen / 100));
    cell.append(omen);
  }
  const downed = plate === null ? (figureMotion?.downedAt(column.posIdx) ?? null) : null;
  if (downed !== null) {
    // [M-UI-HUD]［立ち絵の動き］「倒れの画」撤去されたマスターの倒れた姿を、空いたマスに置いたまま示す。
    const pose = element('div', 'pose');
    const shot = element('div', 'shot');
    shot.append(downedNode(downed, column.posIdx, figureMotion?.downedUrlAt(column.posIdx) ?? downed.url));
    pose.append(shot);
    cell.append(pose);
  } else if (plate === null) {
    body = figureBodyNode(null);
    cell.append(body);
  } else {
    // [M-UI-HUD]［立ち絵の動き］姿勢（.pose）と一回の動き（.shot）を入れ子で分ける。
    const ki = figureMotion?.kiOf(plate.unitId, plate.ki) ?? null;
    const build = (): HTMLElement => {
      const pose = element('div', 'pose');
      const shot = element('div', 'shot');
      shot.append(figureBodyNode(plate));
      const rim = ki === null ? null : kiRimNode(plate);
      if (ki !== null && rim !== null) {
        shot.append(rim);
        fillKi(rim, ki);
      }
      pose.append(shot);
      figureMotion?.attach(pose, plate);
      return pose;
    };
    // じっとしている立ち絵は、前のフレームのものを残す（dom/morph.ts）。
    const still = figureMotion?.stillKey(plate, ki) ?? null;
    if (still === null) {
      body = build();
    } else {
      figureMotion?.keep(plate);
      body = reuseOrBuild(still, poseKeys[plate.unitId], build) as HTMLElement;
      nextPoseKeys[plate.unitId] = still;
    }
    cell.append(body);
  }
  // [M-UI-HUD]「防壁の殻」「受け止めの光」回避の後、最大の高さの殻の形の光を一瞬重ねる。描き直しでは続きから光らせる。
  const flash = plate === null ? null : (figureMotion?.blockFlashOf(plate.unitId) ?? null);
  const wall = plate === null ? null : (figureMotion?.wallFillOf(plate.unitId, plate.wall?.height ?? 0) ?? null);
  const broken = plate === null ? null : (figureMotion?.wallBreakOf(plate.unitId) ?? null);
  if (plate !== null && (plate.wall !== null || wall !== null || flash !== null || broken !== null)) {
    // [M-UI-HUD]「防壁の殻」「位置」元の立ち絵の相手側の端に固定し、構えの画に替わっても動かさない。
    // 高さと上下の中心は人物の大きさによらず一定とする。立ち絵より後に置き、同じ重なりの層で立ち絵の手前に、プレートの文字より奥に描く。
    const shells: (SVGSVGElement | HTMLElement)[] = [];
    if (plate.wall !== null || wall !== null) {
      // 「張る動き」体勢でAPを得た直後は、中心から伸ばして縁を灯す。描き直しでは続きから流す。
      const raise = figureMotion?.wallRaiseOf(plate.unitId) ?? null;
      // 「縮む動き」APが減った直後は、前の高さから縮める。経過を与える変数の名に animation を含め、描き直しでは丸ごと
      // 置き換える（morph.ts）。動いている要素の遅れだけを書き換えると、経過が二重に進む。
      const shrinking = raise === null && wall !== null && wall.elapsedMs < KI_SHIFT_MS;
      const motionClass = raise !== null ? ` wall-raise${raise.simplify ? ' simple' : ''}` : shrinking ? ' wall-shrink' : '';
      const shell = renderWallShell(plate.wall?.height ?? 0, `wall-shell${motionClass}`);
      if (raise !== null) {
        shell.style.setProperty('--raise-animation-at', `${-Math.round(raise.elapsedMs)}ms`);
      } else if (shrinking) {
        shell.style.setProperty('--shrink-from', String(wall.from));
        shell.style.setProperty('--shrink-animation-at', `${-Math.round(wall.elapsedMs)}ms`);
      }
      shells.push(shell);
    }
    if (flash !== null) {
      const glow = renderWallShell(1, `wall-shell wall-flash${flash.simplify ? ' simple' : ''}`);
      glow.style.animationDelay = `${-Math.round(flash.elapsedMs)}ms`;
      shells.push(glow);
    }
    if (broken !== null) {
      shells.push(wallBreakNode(broken.from, broken.to, broken.elapsedMs));
    }
    const reach = figureReachOf(plate.standing, plate.side, plate.isCreature && plate.side === 'MINE');
    for (const shell of shells) {
      if (reach !== null) {
        shell.style.setProperty('--figure-reach', String(reach));
      }
    }
    body?.after(...shells);
  }
  const reason = plate === null ? null : (figureMotion?.blockReasonOf(plate.unitId) ?? null);
  if (reason !== null) {
    // [M-UI-HUD]「受け止めの光」「防がれた理由」
    const clash = element('div', 'block-reason num', clashText(reason.atk, reason.defense));
    clash.style.animationDelay = `${-Math.round(reason.elapsedMs)}ms`;
    cell.append(clash);
  }
  // [M-UI-HUD]【立ち絵の動き】「効果の印」足元に、弱体・スリップの続く間の印と、発生中のアクションの効果の予告を置く。
  const ground = element('div', 'ground');
  if (plate !== null) {
    if (plate.chips.some((chip) => chip.kind === 'DEBUFF')) {
      ground.append(element('div', 'aura aura-debuff'));
    }
    if (plate.chips.some((chip) => chip.kind === 'SLIP')) {
      ground.append(element('div', 'aura aura-slip'));
    }
    if (plate.running?.phase === 'STARTUP' && plate.running.effects.length > 0) {
      const omen = element('div', 'fx-omen');
      for (const effect of plate.running.effects) {
        omen.append(element('span', `fx-omen-mark fx-omen-${effect.toLowerCase()}`, EFFECT_OMEN_LABEL[effect]));
      }
      ground.append(omen);
    }
  }
  cell.append(ground);
  if (plate !== null) {
    figureMotion?.carry(plate.unitId, [...cell.querySelectorAll<HTMLElement | SVGElement>('.wall-shell, .ground, .root-omen')]);
  }
  // 「倒れたとき」「重なり」空いたマスでは空の名札の代わりに置き、前へ出たマスターの名札には重ね、仮身の名札には重ねない
  const fallenNode = plate?.isCreature === true ? null : fallenPlateNode(column.posIdx);
  const plateNode = plate === null && fallenNode !== null ? fallenNode : stillPlateNode(plate);
  cell.append(plateNode);
  if (fallenNode !== null && fallenNode !== plateNode) {
    fallenNode.classList.add('over');
    cell.append(fallenNode);
  }
  box.append(cell);

  const dock = element('div', 'dock-slot');
  dock.append(dockContent(plate, pausedInstanceId));
  box.append(dock);

  const list = element('div', 'blist');
  const pos = String(column.posIdx);
  list.dataset.pos = pos;
  list.addEventListener('scroll', (event) => listScroll.set(pos, (event.currentTarget as HTMLElement).scrollTop), { passive: true }); // 差分の書き換えで残った要素から読む
  if (column.cards.length === 0) {
    list.append(element('div', 'blist-empty', plate === null ? '' : '（アクションなし）'));
  }
  const loss = plate === null ? null : (valueChanges?.thoughtLossOf(plate.unitId) ?? null);
  for (const card of column.cards) {
    const focused = pauseFocus.includes(card.instanceId);
    // 前のフレームと同じ姿のカードは組み直さない（dom/morph.ts）。
    const undone = card.instanceId === undoneInstanceId;
    const awaited = card.instanceId === awaitedInstanceId;
    const key = `${focused ? 1 : 0}${undone ? 1 : 0}${awaited ? 1 : 0}${loss === null ? 0 : loss.amount}${JSON.stringify({ ...card, thoughtProgress: card.thoughtProgress >= 100 })}`;
    list.append(
      reuseOrBuild(key, cardKeys[card.instanceId], () => {
        const node = renderCard(card, pauseFocus, handlers, plate?.side === 'MINE', loss);
        if (undone) {
          node.classList.add('undone'); // [M-REWIND-UNDO]「前に選んだ手」
        }
        if (awaited) {
          node.classList.add('awaited'); // [M-UI-PLAYBACK]「使えるまで進める」
        }
        return node;
      }, (kept) => {
        // 思考の蓄積は毎歩進むため、帯の幅だけを書き換える。
        const band = kept.querySelector<HTMLElement>('.thought-progress-bg');
        if (band !== null) {
          band.style.width = `${card.thoughtProgress}%`;
        }
      }),
    );
    nextCardKeys[card.instanceId] = key;
  }
  box.append(list);
  return { root: box, dock, stamps, plate: plateNode };
}

// ── 下段：判定プレビューと再生操作 ──

interface PreviewRow {
  readonly key: string;
  readonly value: string;
  readonly tone?: 'hit' | 'no' | 'stop';
  readonly note?: string; // 成否の根拠となる式。値の後ろに小さく添える
}

interface PreviewGroup {
  readonly cap: string;
  readonly rows: readonly PreviewRow[];
  readonly capTone?: 'inviting' | 'life'; // 見出しが操作を示す（「待てるカードの見出し」・命を払い切る指示の「見出し」）
}

// [M-UI-HUD]［判定プレビュー］「提示の順序」先頭に発動（中断は成立）のステップと残りを示す。
function timingGroup(preview: ActionPreview, fireStep: number, step: number): PreviewGroup {
  const left = fireStep - step;
  const cut = preview.kind === 'INTERRUPT';
  return {
    cap: cut ? '中断' : '発動',
    rows: [{ key: '歩', value: `${fireStep}（${left > 0 ? `あと ${left}` : '即時'}）`, tone: cut ? 'stop' : 'hit' }],
  };
}

// 「結果を先に示す」変化する値を 現在値 → 見込み値 で示し、式は note として後ろに添える。
function previewGroups(preview: ActionPreview, nameOf: (unitId: string) => string): PreviewGroup[] {
  switch (preview.kind) {
    case 'CANCEL':
      return [{ cap: '結果', rows: [{ key: '', value: '不発', tone: 'stop', note: '発動の前に倒れるか、決着する' }] }];
    case 'INTERRUPT':
      return [{ cap: '結果', rows: [{ key: '', value: '不発', tone: 'stop' }] }];
    case 'MARTIAL': {
      // 対象が2体のときは、1行に収めるため式を省く（[M-UI-HUD]［判定プレビュー］「結果を先に示す」）。
      const withFormula = preview.targets.length === 1;
      return preview.targets.map((target) => ({
        cap: nameOf(target.unitId),
        rows: target.hit
          ? [
              {
                key: '命中',
                value: `${SYMBOL.hp} ${target.hpBefore} → ${target.hpAfter}`,
                tone: 'hit' as const,
                ...(withFormula ? { note: `${SYMBOL.atk}${preview.atk} ≧ ${SYMBOL.defense}${target.defense}` } : {}),
              },
            ]
          : [
              {
                key: '回避',
                value: '無傷',
                tone: 'no' as const,
                ...(withFormula ? { note: `${SYMBOL.atk}${preview.atk} ＜ ${SYMBOL.defense}${target.defense}` } : {}),
              },
            ],
      }));
    }
    case 'MARTIAL_NO_TARGET':
      return [{ cap: '武技', rows: [{ key: '対象', value: '射程内に不在', tone: 'no' }] }];
    case 'STANCE':
      return [
        {
          cap: '体勢',
          rows: [
            // [M-UI-HUD]［判定プレビュー］「結果を先に示す」式の AP の数字は、この行で示す。
            { key: SYMBOL.ap, value: `${preview.apBefore} → ${preview.deployAp}`, tone: 'hit' },
            {
              key: SYMBOL.defense,
              value: `${preview.defenseBefore} → ${preview.defenseAfter}`,
              tone: 'hit',
              note: `${SYMBOL.ap} × ${formatCenti(preview.efficiencyCenti)}`,
            },
          ],
        },
      ];
    case 'MIND':
      return [
        {
          cap: '心気',
          rows: [
            { key: SYMBOL.vp, value: `${preview.vpBefore} → ${preview.vpBefore + preview.gainVp}`, tone: 'hit' },
            {
              // [M-RESOLVE-MIND]#3 目標PP = round(加算後VP × 実効PP充填効率)、#4 現在PPが下回るときのみ引き上げる。
              key: SYMBOL.pp,
              value: preview.raises ? `${preview.ppBefore} → ${preview.targetPp}` : `${preview.ppBefore}（据え置き）`,
              tone: preview.raises ? 'hit' : 'no',
              note: `${SYMBOL.vp} × ${formatCenti(preview.chargeCenti)} = ${preview.targetPp}`,
            },
          ],
        },
      ];
    case 'SWAP':
      return [{ cap: '隊列交代', rows: [{ key: '交代後', value: rowLabel(preview.posIdxAfter) }] }];
    case 'SUMMON':
      return []; // 配置される仮身の表示名は効き目の側で示す（effectGroups）
    default:
      return [];
  }
}

// [M-UI-HUD]「効き目の示し方」見込みまたは詳細の後ろに並べる。見込みと同じ値（心気の VP・PP、
// 命中する対象の HP）は重ねて示さない。
function effectGroups(card: ActionCardView, preview: ActionPreview | null): PreviewGroup[] {
  const hpShown = preview?.kind === 'MARTIAL' && preview.targets.some((target) => target.hit);
  return card.effects
    .filter((effect) => !(effect.kind === 'MIND' && preview?.kind === 'MIND'))
    .map((effect) => ({
      cap: effect.cap,
      parts: effect.kind === 'HIT' && hpShown ? effect.parts.filter((part) => !part.startsWith(`${SYMBOL.hp} `)) : effect.parts,
    }))
    .filter((effect) => effect.parts.length > 0)
    .map((effect) => ({ cap: effect.cap, rows: [{ key: '', value: effect.parts.join('・') }] }));
}

interface Inspector {
  readonly root: HTMLElement;
  readonly name: HTMLElement; // 注目中のアクション名
  readonly desc: HTMLElement; // [M-STATE-ACTIONMASTER] 効果説明
  readonly prev: HTMLElement; // 判定プレビューの本体（注目の移動に応じて描き替える）
}

// 実行できないアクションの詳細（[M-UI-HUD]［表示要素］アクションカードと同じ値）。
function detailGroup(card: ActionCardView): PreviewGroup {
  const rows: PreviewRow[] = [
    { key: '', value: `${SYMBOL.stepThought}${card.stepThought} ${STEP_ARROW} ${SYMBOL.stepStartup}${card.stepStartup} ${STEP_ARROW} ${SYMBOL.stepRecovery}${card.stepRecovery}` },
  ];
  if (card.costs.length > 0) {
    rows.push({ key: '', value: card.costs.map(formatCost).join(' ') });
  }
  if (card.range !== null) {
    rows.push({ key: SYMBOL.range, value: String(card.range) }, { key: SYMBOL.atk, value: String(card.atk ?? 0) });
  }
  rows.push({ key: SYMBOL.remaining, value: card.uses });
  if (card.seal !== null) {
    rows.push({ key: '封', value: card.seal });
  }
  return { cap: '詳細', rows };
}

// [M-UI-HUD]［判定語彙］実行できない理由。相方に関する理由は文言マスタの完結した文を用いる。
function lockRow(reason: LockReason, lockText: (stringId: string, unitId: string | null) => string): PreviewRow {
  switch (reason.kind) {
    case 'RUNNING':
      return { key: '実行中', value: reason.stateLabel, tone: 'no' };
    case 'NO_USES':
      return { key: SYMBOL.remaining, value: '0', tone: 'no' };
    case 'SEALED':
      return { key: '封印', value: `${reason.seal} ≧ 1.00`, tone: 'no' };
    case 'THOUGHT':
      return {
        key: SYMBOL.stepThought,
        value: `${reason.elapsed} / ${reason.required}（${SYMBOL.remaining}${Math.max(reason.required - reason.elapsed, 0)}）`,
        tone: 'no',
      };
    case 'COST':
      return {
        key: reason.label,
        value: `必要 ${reason.need} / 現在 ${reason.have}${reason.strict ? '（支払い後に残らない）' : ''}`,
        tone: 'no',
      };
    case 'INSTANT_USED':
      return { key: '即時', value: '同じ歩で使用済み', tone: 'no' };
    default:
      return { key: '相方', value: lockText(reason.stringId, reason.unitId), tone: 'no' };
  }
}

// [M-UI-PLAYBACK]「待てるカードの見出し」待てば使える手は「実行不可」とせず、押すと進むことを示す。
// 待つ手は、押すと待つのをやめるため、見出しを置かない。
// [M-PIPE-SUICIDE]「命を払い切る指示（主人公）」「見出し」HPだけが足りない手も、押せば確認へ進めることを示す。
export function lockGroup(
  reasons: readonly LockReason[],
  card: Pick<ActionCardView, 'awaitable' | 'lifePay' | 'instanceId'>,
  screen: Pick<BattleScreenState, 'lockText' | 'awaitedInstanceId'>,
): PreviewGroup {
  const rows = reasons.map((reason) => lockRow(reason, screen.lockText));
  if (card.lifePay) {
    return { cap: 'HPが足りない ─ 押すと、命を払うか確かめる', rows, capTone: 'life' };
  }
  if (!card.awaitable) {
    return { cap: '実行不可', rows };
  }
  return card.instanceId === screen.awaitedInstanceId ? { cap: '', rows } : { cap: `${SPEED_GLYPH.X1} 押すと、使えるまで進む`, rows, capTone: 'inviting' };
}

// [M-DATA-PAUSE-REASON] 自動時間停止の事由。盤面の上端の中央に帯として重ね、効果説明と行を分ける（[M-UI-VIEWPORT]［画面の区画］）。
// 敗北の文は停止事由より優先する。提示が無い間は隠すが、重ねて置くため盤面の表示枠は動かない。
function renderStatus(screen: BattleScreenState, handlers: BattleScreenHandlers): HTMLElement {
  const defeatText = screen.defeat?.boardShown === true ? `${screen.defeat.text}${screen.defeat.note}` : ''; // 「盤面を見る」
  const message = defeatText !== '' ? defeatText : screen.pauseText !== '' ? screen.pauseText : screen.noticeText;
  const why = element(
    'div',
    defeatText !== '' ? 'why why-result' : message === '' ? 'why why-idle' : screen.pauseText !== '' ? 'why' : 'why why-notice',
  );
  why.setAttribute('role', 'status');
  why.append(element('span', 'dot'));
  why.append(element('span', 't', message));
  if (defeatText !== '') {
    // [M-UI-HUD]「敗北の案内」やり直しの入口を、案内の文の並びにも置く。
    for (const entry of rewindEntries(handlers)) {
      const node = buttonElement('why-action', entry.label);
      node.title = entry.title;
      onPrimary(node, () => entry.onClick());
      why.append(node);
    }
  }
  return why;
}

// [M-UI-HUD]「決着の提示」勝敗の文。現す時点は、画面の根のクラス（main.ts showOutcome）で切り替える。
function outcomeNode(className: string, text: string): HTMLElement {
  const node = element('div', `outcome ${className}`);
  node.setAttribute('role', 'status');
  node.append(element('div', 'outcome-title', text));
  return node;
}

// [M-UI-HUD]「勝利の案内」勝利の決着では盤面を描き直さないため、残した盤面へ、敵を討った旨を重ねる。
export function showVictoryText(root: ParentNode, text: string): void {
  root.querySelector('.battle')?.append(outcomeNode('outcome-win', text));
}

// [M-UI-HUD]「敗北の案内」
export function renderDefeat(defeat: DefeatView, canPickUndo: boolean, handlers: BattleScreenHandlers): HTMLElement {
  const node = outcomeNode('outcome-lose', defeat.text);
  node.append(element('p', 'outcome-note', defeat.note));
  const actions = element('div', 'outcome-actions');
  const add = (label: string, title: string, onClick: () => void): HTMLButtonElement => {
    const button = buttonElement('outcome-action', label);
    button.title = title;
    onPrimary(button, onClick);
    actions.append(button);
    return button;
  };
  add('⟲ 取消', '直前に技を選べた場面へ戻る', () => handlers.onUndo()).disabled = !defeat.canUndo;
  if (canPickUndo) {
    add('▾', '戻る時点を選ぶ', () => handlers.onOpenUndoPoints()).classList.add('outcome-undo-points');
  }
  for (const entry of rewindEntries(handlers)) {
    if (entry.onClick !== handlers.onOpenRollback || defeat.canReorganize) {
      add(entry.label, entry.title, () => entry.onClick());
    }
  }
  add('盤面を見る', '戦闘の画面に戻し、HPやカードを確かめる', () => handlers.onShowBoard());
  node.append(actions);
  return node;
}

// [M-REWIND-ROLLBACK]「入口」バトル開始時と過去インターミッションへのロールバック。
function rewindEntries(handlers: BattleScreenHandlers): readonly { readonly className: string; readonly label: string; readonly title: string; readonly onClick: () => void }[] {
  return [
    { className: 'rbtn', label: '再走：戦闘', title: '再走（戦闘初期状態）：戦闘の始まりへ巻き戻す', onClick: handlers.onRollbackBattle },
    { className: 'rbtn', label: '再走：編成', title: '再走（編成・継承）：過去のインターミッションへ戻る', onClick: handlers.onOpenRollback },
  ];
}

function renderInspector(view: BattleView): Inspector {
  const strip = element('div', 'inspstrip');
  const box = element('div', 'ibox');
  const title = element('div', 'ttl');
  const name = element('b', ''); // ［判定プレビュー］「見出しを置かない」表示名を行の先頭に置き、見出しとする
  title.append(name);
  const prev = element('div', 'prev');
  title.append(prev); // 見出しと内容を1行に収める
  title.append(element('span', 'ttl-step num', `歩 ${view.step}`));
  box.append(title);

  // 下段：アクションの効果説明（[M-STATE-ACTIONMASTER]）。停止事由は盤面の上端に示す（renderStatus）。
  const foot = element('div', 'ibox-foot');
  const desc = element('span', 'act-desc');
  foot.append(desc);

  box.append(foot);

  strip.append(box);
  return { root: strip, name, desc, prev };
}

function fillGroups(prev: HTMLElement, groups: readonly PreviewGroup[]): void {
  prev.replaceChildren();
  for (const group of groups) {
    const pg = element('div', 'pg');
    pg.append(element('div', group.capTone === undefined ? 'cap' : `cap ${group.capTone}`, group.cap));
    for (const row of group.rows) {
      const line = element('div', `row num${row.tone === undefined ? '' : ` ${row.tone}`}`);
      if (row.key !== '') {
        line.append(element('span', 'k', row.key));
      }
      line.append(element('span', 'v', row.value));
      if (row.note !== undefined) {
        line.append(element('span', 'f', row.note));
      }
      pg.append(line);
    }
    prev.append(pg);
  }
}

function fillPreview(
  prev: HTMLElement,
  preview: ActionPreview | null,
  fireStep: number | null,
  step: number,
  nameOf: (unitId: string) => string,
  card: ActionCardView | undefined,
): void {
  const effects = card === undefined ? [] : effectGroups(card, preview);
  if (preview === null || preview.kind === 'NONE') {
    fillGroups(prev, effects);
    return;
  }
  fillGroups(prev, [...(fireStep === null || preview.kind === 'CANCEL' ? [] : [timingGroup(preview, fireStep, step)]), ...previewGroups(preview, nameOf), ...effects]);
}

const PRESSABLE = 'button, .action-card, a, input, select, textarea, .outcome';

// [M-UI-PLAYBACK]「余白のクリックによる再開」クリックで時間を再開できる余白か（ボタンとアクションカードを除く）。
export function isBlank(target: Element): boolean {
  return target.closest(PRESSABLE) === null;
}

// 押した時点の経路で判定する。カードへの指示は画面を描き直し、押した要素が木から外れるため、後から祖先をたどると余白に見える。
export function pressedBlank(path: readonly EventTarget[]): boolean {
  return !path.some((node) => node instanceof Element && node.matches(PRESSABLE));
}

// 「余白の印」カーソルのそばに添える、再生速度 X1 のボタンと同じ記号。
export function resumeMarkNode(): HTMLElement {
  return element('div', 'resume-mark', SPEED_GLYPH.X1);
}

function renderTimebar(screen: BattleScreenState, handlers: BattleScreenHandlers): HTMLElement {
  const bar = element('div', 'timebar');

  const top = element('div', 'timebar-row-top');
  // 自動時間停止中は、設定した速度ではなく停止していることを点灯で示す（[M-UI-PLAYBACK]）。
  const lit: PlaybackSpeed = screen.stopped ? 'PAUSE' : screen.speed;
  top.append(reusePart('transport', `${lit}|${screen.canPickUndo}`, () => renderTransport(lit, screen.canPickUndo, handlers)));
  top.append(element('span', 'spacer'));
  top.append(renderRewindCore(screen.rewind));
  bar.append(top);
  bar.append(reusePart('timebar-buttons', 'timebar-buttons', () => renderTimebarButtons(handlers)));
  return bar;
}

function renderTransport(lit: PlaybackSpeed, canPickUndo: boolean, handlers: BattleScreenHandlers): HTMLElement {
  const transport = element('div', 'transport');
  const undo = buttonElement('btn-undo', '⟲ 取消');
  undo.title = '直前に技を選べた場面へ戻る';
  onPrimary(undo, () => handlers.onUndo());
  // [M-REWIND-UNDO]「戻る時点を選ぶ」示さない間も場所を空け、隣の再生のボタンを動かさない。
  const points = buttonElement(canPickUndo ? 'btn-undo-points' : 'btn-undo-points off', '▾');
  points.title = '戻る時点を選ぶ';
  points.disabled = !canPickUndo;
  onPrimary(points, () => handlers.onOpenUndoPoints());
  transport.append(undo, points);
  for (const speed of PLAYBACK_SPEEDS) {
    const node = buttonElement(speed === lit ? 'on' : '', SPEED_GLYPH[speed]);
    node.title = PLAYBACK_SPEED_LABELS[speed];
    onPrimary(node, () => handlers.onSpeed(speed));
    transport.append(node);
  }
  const stepOnce = buttonElement('step-once', '1歩進める');
  stepOnce.title = '1歩だけ進める（敵が動き出すたびに止まる）';
  onPrimary(stepOnce, () => handlers.onResume());
  transport.append(stepOnce);
  return transport;
}

function renderTimebarButtons(handlers: BattleScreenHandlers): HTMLElement {
  const bottom = element('div', 'timebar-row-bottom');
  const buttons: readonly { readonly className: string; readonly label: string; readonly title: string; readonly onClick: () => void }[] = [
    // [M-META-SAVEDATA]［バトル中の保存を行わない］中断は直近のバトル開始時セーブからの再開とする。
    { className: 'rbtn util', label: 'タイトルへ', title: '戦闘を中断してタイトルへ戻る', onClick: handlers.onQuitBattle },
    { className: 'rbtn util', label: '辞典', title: '辞典を開く', onClick: handlers.onOpenDictionary },
    { className: 'rbtn util', label: '設定', title: '表示・音響設定を開く', onClick: handlers.onOpenConfig },
    ...rewindEntries(handlers),
  ];
  for (const entry of buttons) {
    const node = buttonElement(entry.className, entry.label);
    node.title = entry.title;
    onPrimary(node, () => entry.onClick());
    bottom.append(node);
  }
  return bottom;
}

// [M-UI-HUD]「敗北の案内」
export interface DefeatView {
  readonly text: string;
  readonly note: string;
  readonly canUndo: boolean;
  readonly canReorganize: boolean; // 戻れる編成があるか
  readonly boardShown: boolean; // 「盤面を見る」を選んだか
}

export interface BattleScreenState {
  readonly view: BattleView;
  // [M-DATA-PAUSE-REASON] 解決済みの事由文言（文言マスタ由来）。停止していないときは空文字。
  readonly pauseText: string;
  // 一度だけ提示するシステム文言（アンドゥ履歴が空である旨など）。提示がなければ空文字。
  readonly noticeText: string;
  // [M-UI-HUD]「敗北の案内」敗北した場合の提示。決着していなければ Null。
  readonly defeat: DefeatView | null;
  // [M-REWIND-UNDO]「前に選んだ手」アンドゥで戻った場面で、前に指示した手。
  readonly undoneInstanceId?: string | null;
  readonly focusedInstanceId: string | null;
  readonly speed: PlaybackSpeed;
  // 自動時間停止により静止しているか（[M-PIPE-PAUSE-TRIGGER]）。再生操作の点灯に用いる。
  readonly stopped: boolean;
  // バトルの時間が進んでいないか（自動時間停止中、および再生速度 PAUSE で静止している間・[M-UI-PLAYBACK]）。
  readonly worldStopped: boolean;
  readonly awaitedInstanceId: string | null; // [M-UI-PLAYBACK]「使えるまで進める」の待つ手
  readonly rewind: RewindIndicator;
  readonly canPickUndo: boolean; // 戻る時点を選ぶ一覧を開けるか
  // 注目中のアクションに対する提示（判定プレビューと着弾予測）の問い合わせ。
  // ホバーのたびに画面全体を組み直さない。
  readonly focusFor: (instanceId: string) => FocusPreview;
  // [M-UI-HUD]［判定語彙］相方に関する理由の文言（文言マスタ由来）。
  readonly lockText: (stringId: string, unitId: string | null) => string;
  // [M-UI-HUD]［立ち絵の動き］再描画をまたいで立ち絵の動きを保つ器。無ければ立ち絵を動かさない。
  readonly figureMotion?: FigureMotion;
  // [M-UI-HUD]「値の変化の示し方」再描画をまたいで値の増減を保つ器。無ければ変化を示さない。
  readonly valueChanges?: ValueChanges;
  // [M-UI-HUD]「通らなくなった手」再描画をまたいで見込みの変化を保つ器。無ければ示さない。
  readonly forecastTurns?: ForecastTurns;
}


// [M-UI-SCROLL] 描き直しのたびに画面ごとアクション一覧が作り直されるため、列ごとのスクロール位置を
// スクロールのたびに覚え、差し込んだ後に戻す。中央自動スクロール補正は、選択が変わったときに限って行う
// （描き直しのたびに行うと、プレイヤーのスクロールを戻してしまう）。いずれも画面へ差し込まれた後でなければ効かない。
const listScroll = new Map<string, number>();
let scrolledLists = new WeakSet<HTMLElement>(); // 位置を戻し終えた要素

// [M-UI-SCROLL]「スクロール位置の保持」バトルの開始で全列のスクロール位置を先頭へ戻す。
export function resetActionListScroll(): void {
  listScroll.clear();
  scrolledLists = new WeakSet<HTMLElement>();
}

export function renderBattleScreen(stage: HTMLElement, screen: BattleScreenState, handlers: BattleScreenHandlers): void {
  const { view } = screen;
  valueChanges = screen.valueChanges ?? null;
  valueChanges?.observe(view.step, view.plates);
  screen.forecastTurns?.observe(view.step, view.stamps, view.plates);
  cardKeys = nextCardKeys;
  poseKeys = nextPoseKeys;
  partKeys = nextPartKeys;
  nextCardKeys = {};
  nextPoseKeys = {};
  nextPartKeys = {};
  stage.replaceChildren();
  const root = element('div', 'battle');

  const timelineHost = element('div', 'timeline-host');
  const allCards = view.columns.flatMap((column) => column.cards);
  const timelineNames: TimelineNames = {
    unitName: (unitId) => view.plates.find((plate) => plate.unitId === unitId)?.name ?? '',
    actionName: (instanceId) => allCards.find((card) => card.instanceId === instanceId)?.name ?? '',
    faceOf: (unitId) => view.plates.find((plate) => plate.unitId === unitId)?.standing ?? null,
    iconOf: (instanceId) => allCards.find((card) => card.instanceId === instanceId)?.icon ?? null,
  };
  // [M-UI-TIMELINE]「ユニットの強調」「注目中のアクションの仮定展開」描いている展開を覚え、強調の変化で描き直す。
  let shownTimeline: { readonly timeline: Timeline; readonly base: Timeline | null } = { timeline: view.timeline, base: null };
  const paintTimeline = (timeline: Timeline, base: Timeline | null): void => {
    shownTimeline = { timeline, base };
    live(timelineHost).replaceChildren(renderTimeline(timeline, timelineNames, base, hoveredUnitId));
  };
  timelineHost.append(renderTimeline(view.timeline, timelineNames, null, hoveredUnitId));
  root.append(timelineHost);

  const inspector = renderInspector(view);
  const nameOf = (unitId: string): string => view.plates.find((plate) => plate.unitId === unitId)?.name ?? '';
  const docks: (HTMLElement | null)[] = [null, null, null, null];
  const stampBoxes: (HTMLElement | null)[] = [null, null, null, null];
  const columnRoots: (HTMLElement | null)[] = [null, null, null, null];
  const plateNodes: (HTMLElement | null)[] = [null, null, null, null];
  const pausedInstanceId = view.pauseReason?.instance_id ?? null;
  const pauseFocus = view.pauseReason === null ? [] : [...(pausedInstanceId === null ? [] : [pausedInstanceId]), ...view.pauseReason.watch_also];
  const runningCard = view.columns.flatMap((column) => column.cards).find((card) => card.instanceId === view.previewInstanceId);

  // 戦域の着弾予測：発生中アクションの見込みを常に示し、注目中のアクションがあれば
  // 当該ユニットの分をその仮定で置き換える（1ユニットが同時に持つ実行は1件に限るため）。
  const paintStamps = (focused: { readonly unitId: string; readonly stamps: readonly ForecastStamp[]; readonly runningStamps: readonly ForecastStamp[] | null } | null): void => {
    const stamps = [
      // 「注目中の仮定を映す札」他のユニットの発生中の札も、仮定のもとでの見込みに替える
      ...(focused?.runningStamps ?? view.stamps.filter((stamp) => focused === null || stamp.kind === 'LATE' || stamp.unitId !== focused.unitId)),
      ...(focused?.stamps ?? []),
    ];
    for (const column of view.columns) {
      const box = stampBoxes[column.posIdx];
      if (box === undefined || box === null) {
        continue;
      }
      const planned = focused?.stamps ?? [];
      // [M-UI-HUD]「思考を失う被弾」「発生を失う見込み」示す間、失われる帯に斜線を重ねる（style.css）
      const here = stamps.filter((stamp) => stamp.posIdx === column.posIdx);
      const marks = live(columnRoots[column.posIdx] ?? box).classList;
      marks.toggle('losing-thought', here.some((stamp) => stamp.kind === 'HIT' && stamp.thoughtLost !== undefined));
      marks.toggle('losing-startup', here.some((stamp) => stamp.startupLost !== undefined));
      // 「召喚の前触れ」他の札に押し下げられて仮身に掛からないよう、一番上に置く
      const omens = view.omens.filter((omen) => omen.posIdx === column.posIdx).map(omenNode);
      live(box).replaceChildren(...omens, ...here.map((stamp) => {
        const turned = stamp.change === undefined ? (screen.forecastTurns?.turnOf(stamp, view.plates) ?? null) : null;
        return turned === null ? stampNode(stamp, planned.includes(stamp)) : turnedStampNode(stamp, turned);
      }));
    }
  };

  // ユニットプレートへ見込み値（実行側の消費・対象側のHP推移）を映す。
  const paintPlates = (deltas: readonly PlateDelta[], arrival: PlateView | null): void => {
    for (const column of view.columns) {
      const current = plateNodes[column.posIdx];
      const plate = column.plate;
      if (current === undefined || current === null) {
        continue;
      }
      const next = arrival?.posIdx === column.posIdx ? arrivalPlate(arrival) : ((plate === null ? fallenPlateNode(column.posIdx) : null) ?? plateNodeOf(plate, deltas));
      live(current).replaceWith(next);
      plateNodes[column.posIdx] = next;
    }
  };

  // 盤面側（実行中カード・着弾予測・プレート・予兆線）を、注目していないときの姿へ戻す。
  const restoreBoard = (): void => {
    for (const column of view.columns) {
      const dock = docks[column.posIdx];
      const plate = column.plate;
      if (dock === undefined || dock === null) {
        continue;
      }
      live(dock).replaceChildren(dockContent(plate, pausedInstanceId));
    }
    paintStamps(null);
    paintPlates([], null);
    paintTimeline(view.timeline, null);
  };

  // 「何も注目していないとき」自軍の発生中の手があれば、その名・見込み・効果説明を示す。
  const restoreInspector = (): void => {
    live(inspector.name).textContent = runningCard?.name ?? '';
    live(inspector.desc).textContent = runningCard?.description ?? '';
    fillPreview(live(inspector.prev), view.preview, view.previewFireStep, view.step, nameOf, runningCard);
  };
  const restore = (): void => {
    restoreInspector();
    restoreBoard();
  };

  const focusOn = (column: BoardColumnView, card: ActionCardView): void => {
    const focus = screen.focusFor(card.instanceId);
    live(inspector.name).textContent = card.name;
    live(inspector.desc).textContent = card.description ?? '';
    if (focus.preview === null) {
      // 見込みを提示しない注目（敵軍の手札・実行できない自軍アクション）。
      // 判定欄にはアクションの詳細を、自軍に限り実行できない理由を添えて示す（[M-UI-HUD]［判定語彙］）。
      fillGroups(live(inspector.prev), [
        ...effectGroups(card, null),
        // 自軍では理由を並べる。ステップ・コスト・射程・使用回数は、注目しているカード自身が同じ値を示している。
        ...(focus.lock === null
          ? [detailGroup(card)]
          : [lockGroup(focus.lock.reasons, card, screen)]),
      ]);
      restoreBoard(); // 盤面の提示（実行中の着弾予測など）は素のまま保つ
      return;
    }
    fillPreview(live(inspector.prev), focus.preview, focus.fireStep, view.step, nameOf, card);
    for (const other of view.columns) {
      const dock = docks[other.posIdx];
      const plate = other.plate;
      if (dock === undefined || dock === null) {
        continue;
      }
      // 「名札への反映」その場で思考へ戻る手（発生0・硬直0）は、実行者の欄に硬直を示さない
      const settles = card.stepStartup === 0 && card.stepRecovery === 0 && !['INTERRUPT', 'CANCEL'].includes(focus.preview.kind);
      const target = other.posIdx === column.posIdx && plate !== null && plate.running === null && !settles;
      live(dock).replaceChildren(
        focus.arrival?.posIdx === other.posIdx
          ? dockContent(focus.arrival)
          : plate !== null && focus.thoughtLosses.includes(plate.unitId) && !target
            ? renderThinkSlot(plate, true)
            : target && plate !== null
              ? dockPreviewContent(plate, card, focus.preview)
              : dockContent(plate, pausedInstanceId),
      );
    }
    paintStamps({ unitId: card.unitId, stamps: focus.stamps, runningStamps: focus.runningStamps });
    paintPlates(focus.deltas, focus.arrival);
    // [M-UI-TIMELINE]「注目中のアクションの仮定展開」素の展開との差分を際立たせて描く。
    if (focus.timeline === null) {
      paintTimeline(view.timeline, null);
    } else {
      paintTimeline(focus.timeline, view.timeline);
    }
  };

  // 注目（ホバー）の適用。判定プレビューの対象でないカード、およびカードの外は注目を解く。
  let focusedId: string | null = screen.focusedInstanceId;
  const applyFocus = (instanceId: string | null): void => {
    // 見込みを提示しないカードも注目の対象とする（詳細・理由を示すため）。
    const column = view.columns.find((candidate) => candidate.cards.some((card) => card.instanceId === instanceId));
    const card = column?.cards.find((candidate) => candidate.instanceId === instanceId);
    const next = column === undefined || card === undefined ? null : instanceId;
    if (next === focusedId) {
      return;
    }
    focusedId = next;
    handlers.onFocus(next); // 再描画をまたいで注目を保つ（歩進で提示が消えない）
    if (column !== undefined && card !== undefined) {
      focusOn(column, card);
    } else {
      restore();
    }
  };

  const boardWrap = element('div', 'battle-board-wrap');
  const background = element('div', 'field-bg');
  background.append(element('div', 'ash'));
  background.append(ambientSlot('FULL')); // [M-UI-SCREENS]［常の動き］静止中は止める（main.ts）
  boardWrap.append(background);
  boardWrap.append(element('div', 'column-bg')); // [M-UI-VIEWPORT]「空いた列の背景」
  const board = element('div', 'board');
  for (const column of view.columns) {
    const nodes = renderColumn(column, pausedInstanceId, pauseFocus, handlers, screen.figureMotion, screen.undoneInstanceId ?? null, screen.awaitedInstanceId);
    docks[column.posIdx] = nodes.dock;
    stampBoxes[column.posIdx] = nodes.stamps;
    columnRoots[column.posIdx] = nodes.root;
    plateNodes[column.posIdx] = nodes.plate;
    board.append(nodes.root);
  }
  boardWrap.append(board);
  const status = renderStatus(screen, handlers);
  boardWrap.append(status);
  // 帯を示す間は、着弾予測の札を帯の下へずらして隠さない（[M-UI-VIEWPORT]［画面の区画］）。
  boardWrap.classList.toggle('has-status', !status.classList.contains('why-idle'));
  root.append(boardWrap);

  const footer = element('div', 'footer-strip');
  footer.append(inspector.root);
  footer.append(renderTimebar(screen, handlers));
  root.append(footer);
  if (screen.defeat !== null && !screen.defeat.boardShown) {
    root.append(renderDefeat(screen.defeat, screen.canPickUndo, handlers));
  }

  // 歩進や巻き戻しで画面を組み直しても、直前の注目を引き継いで提示を保つ。
  // 対象が失われた場合（実行・消費など）に限り、選択中または実行中の提示へ戻す。
  const focusedColumn = view.columns.find((column) =>
    column.cards.some((card) => card.instanceId === screen.focusedInstanceId),
  );
  const focusedCard = focusedColumn?.cards.find((card) => card.instanceId === screen.focusedInstanceId);
  if (focusedColumn !== undefined && focusedCard !== undefined) {
    focusOn(focusedColumn, focusedCard);
  } else {
    // 組み立てたばかりの時間軸・欄・名札は、注目していないときの姿である。描き直さず、札と下段だけを満たす。
    restoreInspector();
    paintStamps(null);
  }

  // カードの上にカーソルがある間だけ注目する。再描画で要素が入れ替わっても、次の移動で復帰する。
  // [M-UI-TIMELINE]「ユニットの強調」ユニットプレートまたはアクションカードの上にある間、そのユニットを強調する。
  const hover = (unitId: string | null): void => {
    if (unitId === hoveredUnitId) {
      return;
    }
    hoveredUnitId = unitId;
    paintTimeline(shownTimeline.timeline, shownTimeline.base);
  };
  root.addEventListener('mousemove', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.action-card') : null;
    const instanceId = target instanceof HTMLElement ? (target.dataset.instanceId ?? null) : null;
    applyFocus(instanceId);
    const plate = event.target instanceof Element ? event.target.closest<HTMLElement>('.plate') : null;
    hover(plate?.dataset.unitId ?? allCards.find((card) => card.instanceId === instanceId)?.unitId ?? null);
  });
  root.addEventListener('mouseleave', () => {
    applyFocus(null);
    hover(null);
  });

  root.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel(); // 右クリックは取り消し・1階層の遡行
  });
  // [M-UI-PLAYBACK]「余白のクリックによる再開」ボタンとアクションカード（実行できないものを含む）は除く。
  // ボタン・カードは各自の mousedown で応じるため、ここでは押された時点の経路で見分ける。
  if (screen.worldStopped) {
    root.addEventListener('mousedown', (event) => {
      if (event.button !== 0 || !pressedBlank(event.composedPath())) {
        return;
      }
      event.preventDefault();
      handlers.onResumeTime();
    });
  }
  stage.append(root);

  // 呼び出し側は描き終えた画面を同じ処理の中で差し込むため、マイクロタスクで差し込まれた後に適用する。
  queueMicrotask(() => {
    for (const list of live(board).querySelectorAll<HTMLElement>('.blist[data-pos]')) {
      // 差分の書き換えで残った要素は位置を保っている。毎フレーム与え直すと、そのたびに配置を計算し直させる。
      if (scrolledLists.has(list)) {
        continue;
      }
      scrolledLists.add(list);
      const top = listScroll.get(list.dataset.pos ?? '');
      if (top !== undefined) {
        list.scrollTop = top;
      }
    }
  });
}
