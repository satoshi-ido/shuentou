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
const SHARDS: readonly (readonly [number, number])[] = [[-26, 42], [-12, 62], [2, 48], [16, 68], [28, 54]];
const SHELL_X = 52; // 欠片が落ちる殻の側（相手陣営の側）への寄せ
const EMBERS: readonly (readonly [number, number])[] = [[-20, -30], [-6, -44], [8, -36], [22, -26]];

// 上限に達したら、古い効果から取り除いて空ける。同じ層に置く人物の写し（消える仮身・打撃を待つ仮身）は
// 効果ではないので取り除かない。取り除くと、[M-UI-HUD]「仮身の結びとほどけ」の途中で人物が消える。
export function makeRoom(root: Pick<HTMLElement, 'children'>, limit: number): void {
  const kept = [...root.children];
  while (kept.length >= limit) {
    const index = kept.findIndex((node) => !node.classList.contains('figure-ghost') && !node.classList.contains('figure-stand-in'));
    if (index < 0) {
      return;
    }
    kept.splice(index, 1)[0]?.remove();
  }
}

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
  const shellX = x + (cue.posIdx < COLUMNS / 2 ? SHELL_X : -SHELL_X);
  return cue.effects.map((effect) => ({
    effect,
    posIdx: cue.posIdx,
    x: effect === 'AP' ? shellX : x,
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

// [M-UI-HUD]【立ち絵の動き】「命中の示し方」命中の印は手の性質（型・重さ・スタン）から決め、特殊だけ手ごとの印を持つ。
export type HitShape = 'BASIC' | 'HEAVY' | 'RUSH' | 'UNSTRUCK' | 'ROOT_COUNTER' | 'ROOT_MARTIAL'; // ROOT_*：「根源の手の示し方」
export type SpecialMotif =
  | 'REBOUND'
  | 'SPLIT'
  | 'RIPPLE'
  | 'RUNE'
  | 'WHISPER'
  | 'MIRE'
  | 'BONES'
  | 'HOOK'
  | 'CRYSTAL'
  | 'SPECIAL';
export interface HitStyle {
  readonly shape: HitShape;
  readonly special: boolean;
}
// 「特殊の印」審査範囲の特殊。表に無い特殊は特殊の色の輪（SPECIAL）で示す。
export const SPECIAL_MOTIF: Readonly<Record<string, SpecialMotif>> = {
  ACT_SPEC_RIPOSTE_LEF: 'REBOUND', // 返し刃：跳ね返る弧
  ACT_SPEC_CLEAVE_DORN: 'SPLIT', // 断ち割り：縦に深く走る割れ
  ACT_SPEC_ENDLESS_SONG_ISH: 'RIPPLE', // 終わらない歌：広がる音の波紋
  ACT_SPEC_ROT_BARRIER_CALVA: 'RUNE', // 腐蝕の結界：回る術式の円
  ACT_HEAVY_MIRE_FAMILIAR: 'MIRE', // 腐れの澱み：足元へ広がる暗い澱み
  ACT_SPEC_REACH_ROTTED_FAMILIAR: 'MIRE', // 腐汁吐き
  ACT_SPEC_THROW_STITCHED: 'BONES', // 骸の念撒き：外へ散る骨片
  ACT_SPEC_REACH_SHARD_ARM_2: 'HOOK', // 鉤の念薙ぎ：攻め手の側へ引く鉤の線
  ACT_HEAVY_CRUSH_SHARD_ARM_3: 'CRYSTAL', // 結晶の重圧：上から落ちて砕ける結晶
  ACT_SPEC_AVALANCHE_SHARD_ARM_3: 'CRYSTAL', // 結晶の雪崩
};
// 「重さ」対象の最大HPに対するHPダメージの割合の段の境（暫定値、百分率）
const HIT_TIER_BOUNDS: readonly number[] = [10, 25];
// 印ごとの粒（i）の行き先（印の中心からの画素）。乱数を用いない。
const STRIKE_PIECES: Readonly<Partial<Record<HitShape | SpecialMotif, readonly (readonly [number, number])[]>>> = {
  HEAVY: [[-40, 84], [0, 92], [40, 84]], // 足元の土煙
  RIPPLE: [[0, 0], [0, 0], [0, 0]], // 三重の波紋（遅れて広がる）
  WHISPER: [[-60, -30], [60, -40], [-10, -70]], // 頭へ寄る囁きの弧の出どころ
  BONES: [[-56, -40], [-20, -66], [24, -62], [58, -30], [44, 22], [-48, 26]], // 外へ散る骨片
  CRYSTAL: [[-28, -110], [6, -130], [34, -100], [-4, -90]], // 落ちてくる結晶の出どころ
  ROOT_COUNTER: [[0, 0]], // 外から内へ縮む拍の輪
  ROOT_MARTIAL: [[-40, 86], [-14, 94], [14, 92], [40, 84], [0, 76]], // 足元から立つ燈火の火の粉
};

export interface StrikeView {
  readonly className: string; // fx-strike-<型または特殊の印>
  readonly tier: 1 | 2 | 3;
  readonly stunned: boolean;
  readonly posIdx: number;
  readonly dir: 1 | -1; // 攻め手から対象へ向かう向き（右へ 1）
  readonly pieces: readonly (readonly [number, number])[];
}

export function hitTierOf(dmgHp: number, maxHp: number): 1 | 2 | 3 {
  const percent = maxHp <= 0 ? 0 : (dmgHp * 100) / maxHp;
  return percent < (HIT_TIER_BOUNDS[0] ?? 0) ? 1 : percent < (HIT_TIER_BOUNDS[1] ?? 0) ? 2 : 3;
}

// 命中の契機1件に対応する命中の印。命中以外は持たない。
export function strikeOf(cue: BattleCue, style: HitStyle): StrikeView | null {
  if (cue.kind !== 'HIT') {
    return null;
  }
  const key: HitShape | SpecialMotif = style.special ? (SPECIAL_MOTIF[cue.classId] ?? 'SPECIAL') : style.shape;
  return {
    className: `fx-strike-${key.toLowerCase().replace('_', '-')}`,
    tier: hitTierOf(cue.dmgHp ?? 0, cue.maxHp ?? 0),
    stunned: cue.stunned === true,
    posIdx: cue.posIdx,
    dir: cue.posIdx >= COLUMNS / 2 ? 1 : -1, // 敵陣の対象は自陣（左）から打たれる
    pieces: STRIKE_PIECES[key] ?? [],
  };
}

// 契機1件に対応する演出。発動は系統別、武技の判定は命中・回避別に選ぶ。
export function effectOf(cue: BattleCue): EffectView | null {
  if (cue.kind === 'UNIT_DESTROY') {
    return null; // 消滅は盤面の撤去そのもので示す（演出を重ねない）
  }
  if (cue.kind === 'AP_DECAY' || cue.kind === 'VALUE_SET') {
    return null; // 減衰・上書きは名札の値の変化で示す（[M-UI-HUD]「値の変化の示し方」）
  }
  if (cue.kind === 'HIT') {
    return null; // 命中は「命中の示し方」の印で示す（strikeOf）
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

// 印の全体の動きが終わったか。印の一部（子の粒と ::before の斬り筋）の動きの終わりも同じ要素へ届くため、除いて判定する。
export function isWholeEnd(event: Pick<AnimationEvent, 'target' | 'pseudoElement'>, node: EventTarget): boolean {
  return event.target === node && event.pseudoElement === '';
}

export class EffectLayer {
  constructor(
    readonly root: HTMLElement,
    private readonly simplify: () => boolean = () => false,
    private readonly hitStyleOf: (cue: { readonly classId: string; readonly sysFlags: SysFlags }) => HitStyle = () => ({ shape: 'BASIC', special: false }),
    private readonly impactDelayOf: (classId: string) => number = () => 0,
  ) {
    root.className = 'effect-layer';
  }

  play(cue: BattleCue): void {
    if (cue.kind === 'HIT') {
      const strike = strikeOf(cue, this.hitStyleOf(cue));
      const marks = effectMarksOf(cue);
      // 「型」大振りの印は、溜めの末の打撃の時点に合わせて出す
      const delay = this.impactDelayOf(cue.classId);
      const show = (): void => {
        if (strike !== null) {
          this.strike(strike);
        }
        for (const mark of marks) {
          this.mark(mark);
        }
      };
      if (delay > 0) {
        setTimeout(show, delay);
      } else {
        show();
      }
      return;
    }
    for (const mark of effectMarksOf(cue)) {
      this.mark(mark);
    }
    const view = effectOf(cue);
    if (view === null) {
      return;
    }
    makeRoom(this.root, MAX_EFFECTS);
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

  // 「命中の示し方」演出の簡略化では印を動かさず、その場で薄れさせる（simple）。
  private strike(view: StrikeView): void {
    makeRoom(this.root, MAX_EFFECTS - 1);
    const simple = this.simplify() ? ' simple' : '';
    const node = document.createElement('div');
    node.className = `fx-strike ${view.className} tier-${view.tier}${view.dir === -1 ? ' rev' : ''}${simple}`;
    node.style.left = `${COLUMN_WIDTH * view.posIdx + COLUMN_WIDTH / 2}px`;
    node.style.top = `${CHEST_Y}px`;
    node.style.setProperty('--dir', String(view.dir));
    view.pieces.forEach(([dx, dy], index) => {
      const piece = document.createElement('i');
      piece.style.setProperty('--dx', `${dx}px`);
      piece.style.setProperty('--dy', `${dy}px`);
      piece.style.setProperty('--k', String(index));
      node.append(piece);
    });
    const removeOnEnd = (target: HTMLElement): void =>
      target.addEventListener('animationend', (event) => {
        if (isWholeEnd(event, target)) {
          target.remove();
        }
      });
    removeOnEnd(node);
    this.root.append(node);
    if (view.stunned) {
      // 「スタン」白く短い崩しの閃き
      const flash = document.createElement('div');
      flash.className = `fx-break${simple}`;
      flash.style.left = node.style.left;
      flash.style.top = node.style.top;
      removeOnEnd(flash);
      this.root.append(flash);
    }
  }

  // 「効果の印」演出の簡略化では粒と欠片を動かさず、その場で薄れさせる（simple）。
  private mark(view: EffectMarkView): void {
    makeRoom(this.root, MAX_EFFECTS);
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
      if (isWholeEnd(event, node)) {
        node.remove();
      }
    });
    this.root.append(node);
  }

  clear(): void {
    this.root.replaceChildren();
  }
}
