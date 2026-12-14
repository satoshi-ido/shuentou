// [M-DATA-AUDIO-CUE] の発火契機に対応する演出層。系統別の発動演出と、武技の命中を短い動きで示す。
// 画面の再描画では消えないよう、ステージ直下の専用層に置き、再生の完了で自身を取り除く。
// 演出は BattleState に含まれず、[M-CORE-DETERMINISM] の対象外である（[M-UI-HUD]［更新と決定論］）。

import type { BattleCue, HitEffect } from '../../engine/cue.js';
import { hasFlag } from '../../engine/flags.js';
import type { SysFlags } from '../../engine/types.js';
import { SYSTEM_ICON_GLYPH, type SystemIcon } from '../assets/placeholder.js';
import { systemIconNode } from './icons.js';

// 盤面は4マス等幅の固定レイアウト（[M-UI-VIEWPORT]）。マス中央の論理座標を算出する。
const STAGE_WIDTH = 1280;
const COLUMNS = 4;
const COLUMN_WIDTH = STAGE_WIDTH / COLUMNS;
const FIELD_CENTER_Y = 230; // 予兆線（上段）の下、立ち絵のあたり
const MAX_EFFECTS = 24; // 高速再生で積み上がらないよう上限を設ける（効果の印を含む）

// [M-UI-HUD]【立ち絵の動き】「効果の印」命中した対象のマスに、HP以外の効果の種類ごとの印を一度出す。
// 粒と欠片の散る向きは乱数を用いず、粒ごとに定めた値とする。値はいずれも暫定値（画素）。
const CHEST_Y = FIELD_CENTER_Y - 24; // 粒が抜け出る胸の高さ
const FEET_Y = FIELD_CENTER_Y + 84; // 輪と火の粉の足元の高さ
const SPARKS: readonly (readonly [number, number])[] = [[-26, -58], [-12, -74], [4, -66], [16, -80], [28, -54], [-4, -46]];
const SHARDS: readonly (readonly [number, number])[] = [[-10, 40], [0, 56], [10, 46], [18, 62], [-18, 52]];
const EMBERS: readonly (readonly [number, number])[] = [[-20, -30], [-6, -44], [8, -36], [22, -26]];

export interface EffectMarkView {
  readonly effect: HitEffect;
  readonly posIdx: number;
  readonly x: number;
  readonly y: number;
  readonly pieces: readonly (readonly [number, number])[]; // 粒ごとの行き先（印の中心からの画素）
}

const MARK_PIECES: Readonly<Record<HitEffect, readonly (readonly [number, number])[]>> = {
  VP: SPARKS,
  PP: SPARKS,
  AP: SHARDS,
  DEBUFF: [],
  SLIP: EMBERS,
  SEAL: [],
};

// 命中の契機1件に対応する効果の印。命中以外と効果を持たない武技は印を持たない。
export function effectMarksOf(cue: BattleCue): EffectMarkView[] {
  if (cue.kind !== 'HIT' || cue.effects === undefined) {
    return [];
  }
  const x = COLUMN_WIDTH * cue.posIdx + COLUMN_WIDTH / 2;
  return cue.effects.map((effect) => ({
    effect,
    posIdx: cue.posIdx,
    x,
    y: effect === 'DEBUFF' || effect === 'SLIP' ? FEET_Y : CHEST_Y,
    pieces: MARK_PIECES[effect],
  }));
}

function systemOf(cue: BattleCue & { readonly sysFlags: SysFlags }): SystemIcon | null {
  if (hasFlag(cue.sysFlags, 'FLAG_MARTIAL')) return 'MARTIAL';
  if (hasFlag(cue.sysFlags, 'FLAG_STANCE')) return 'STANCE';
  if (hasFlag(cue.sysFlags, 'FLAG_MIND')) return 'MIND';
  if (hasFlag(cue.sysFlags, 'FLAG_SUMMON')) return 'SUMMON';
  if (hasFlag(cue.sysFlags, 'FLAG_SWAP')) return 'SWAP';
  return null;
}

const SYSTEM_CLASS: Readonly<Record<SystemIcon, string>> = {
  MIND: 'fx-mind',
  MARTIAL: 'fx-martial',
  STANCE: 'fx-stance',
  SUMMON: 'fx-summon',
  SWAP: 'fx-swap',
};

export interface EffectView {
  readonly className: string;
  readonly glyph: string;
  readonly posIdx: number;
  readonly icon?: SystemIcon; // 発動の演出は系統アイコンの実体で示す
}

// 契機1件に対応する演出。発動は系統別、武技の判定は命中・回避別に選ぶ。
export function effectOf(cue: BattleCue): EffectView | null {
  if (cue.kind === 'UNIT_DESTROY') {
    return null; // 消滅は盤面の撤去そのもので示す（演出を重ねない）
  }
  if (cue.kind === 'HIT') {
    return { className: 'fx fx-hit', glyph: '✹', posIdx: cue.posIdx };
  }
  if (cue.kind === 'MISS') {
    return null; // 回避は防壁の殻の受け止めの光で示す（[M-UI-HUD]「防壁の殻」）。別の印を重ねない
  }
  const system = systemOf(cue);
  if (system === null) {
    return null; // 系統を持たないアクション（パス等）は演出を持たない
  }
  return { className: `fx fx-trigger ${SYSTEM_CLASS[system]}`, glyph: SYSTEM_ICON_GLYPH[system], posIdx: cue.posIdx, icon: system };
}

export class EffectLayer {
  constructor(
    readonly root: HTMLElement,
    private readonly simplify: () => boolean = () => false,
  ) {
    root.className = 'effect-layer';
  }

  play(cue: BattleCue): void {
    for (const mark of effectMarksOf(cue)) {
      this.mark(mark);
    }
    const view = effectOf(cue);
    if (view === null) {
      return;
    }
    while (this.root.childElementCount >= MAX_EFFECTS) {
      this.root.firstElementChild?.remove();
    }
    const node = document.createElement('div');
    node.className = view.className;
    if (view.icon === undefined) {
      node.textContent = view.glyph;
    } else {
      node.append(systemIconNode(view.icon)); // [I-PLAN-ASSETS] 系統アイコンの実体
    }
    node.style.left = `${COLUMN_WIDTH * view.posIdx + COLUMN_WIDTH / 2}px`;
    node.style.top = `${FIELD_CENTER_Y}px`;
    node.addEventListener('animationend', () => node.remove());
    this.root.append(node);
  }

  // 「効果の印」演出の簡略化では粒と欠片を動かさず、その場で薄れさせる（simple）。
  private mark(view: EffectMarkView): void {
    while (this.root.childElementCount >= MAX_EFFECTS) {
      this.root.firstElementChild?.remove();
    }
    const node = document.createElement('div');
    node.className = `fx-mark fx-mark-${view.effect.toLowerCase()}${this.simplify() ? ' simple' : ''}`;
    node.style.left = `${view.x}px`;
    node.style.top = `${view.y}px`;
    if (view.effect === 'SEAL') {
      node.textContent = '封';
    }
    for (const [dx, dy] of view.pieces) {
      const piece = document.createElement('i');
      piece.style.setProperty('--dx', `${dx}px`);
      piece.style.setProperty('--dy', `${dy}px`);
      node.append(piece);
    }
    node.addEventListener('animationend', (event) => {
      if (event.target === node) {
        node.remove();
      }
    });
    this.root.append(node);
  }

  clear(): void {
    this.root.replaceChildren();
  }
}
