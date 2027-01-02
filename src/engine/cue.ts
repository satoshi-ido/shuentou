// [M-DATA-AUDIO-CUE] 発火契機。音響（SE）と演出の共通の発火点であり、BattleState に含まれない。
// 呼び出し側（UI）が受け口を与えたときにのみ通知し、ステートの遷移には一切関与しない
// （[M-CORE-DETERMINISM] の対象外）。探索・未来予測の展開では受け口を与えない。

import type { ActionParams } from '../data/types.js';
import type { SysFlags } from './types.js';

// [M-UI-HUD]【立ち絵の動き】「効果の印」HP以外の効果の種類。基礎値を持つものを、名札の並び（VP・PP・AP）の順に列べる。
export type HitEffect = 'VP' | 'PP' | 'AP' | 'DEBUFF' | 'SLIP' | 'SEAL';
export function effectsOfParams(
  params: Pick<ActionParams, 'dmg_vp' | 'dmg_pp' | 'dmg_ap' | 'give_debuff' | 'give_slip' | 'give_seal'>,
): HitEffect[] {
  const effects: HitEffect[] = [];
  if (params.dmg_vp > 0) effects.push('VP');
  if (params.dmg_pp > 0) effects.push('PP');
  if (params.dmg_ap > 0) effects.push('AP');
  if (Object.values(params.give_debuff).some((value) => value !== 0)) effects.push('DEBUFF');
  if (params.give_slip > 0) effects.push('SLIP');
  if (params.give_seal > 0) effects.push('SEAL');
  return effects;
}

// 本実装が通知する契機。語彙は [M-DATA-AUDIO-CUE] の表に従う。
export type CueKind = 'ACTION_TRIGGER' | 'HIT' | 'MISS' | 'UNIT_DESTROY';

// スタンが効く状態：発生中（中断される）、経過思考が1以上の思考中（経過思考が0へ戻る）。
export type StunnedState = 'STARTUP' | 'THOUGHT';

// アクションを伴う契機。ACTION_TRIGGER は発動したユニット、HIT / MISS は判定を受けた対象。
export interface ActionCue {
  readonly kind: 'ACTION_TRIGGER' | 'HIT' | 'MISS';
  readonly unitId: string;
  readonly posIdx: number;
  readonly classId: string; // 発動したアクション（HIT / MISS も発動元の武技）
  readonly sysFlags: SysFlags; // 系統（演出の選択に用いる）
  readonly effects?: readonly HitEffect[]; // HP以外の効果の種類（[M-UI-HUD]「効果の印」）。省略は効果なし
  // [M-UI-HUD]「命中の示し方」HIT に限り、与えたHPダメージ・対象の最大HP・スタンを持つ命中かを添える。
  readonly dmgHp?: number;
  readonly maxHp?: number;
  readonly stunned?: boolean;
  // [M-UI-HUD]「被弾のやられ」スタンが効く対象の、命中した時点の状態。省略は、スタンが効かない（スタンを持たない・硬直中・経過思考0・撃破）。
  readonly stunnedState?: StunnedState;
  // [M-UI-HUD]「防がれた理由」MISS に限り、命中判定で比べた実効攻撃力と実効防御力を添える。
  readonly atk?: number;
  readonly defense?: number;
}

// 消滅猶予状態（[M-CORE-GLOSSARY-TIME]）への遷移。発動元のアクションを伴わない。
export interface DestroyCue {
  readonly kind: 'UNIT_DESTROY';
  readonly unitId: string;
  readonly posIdx: number;
}

// [M-UI-HUD]「値の変化の示し方」「減衰の示し方」着地（[M-PIPE-P7-LANDING]#2）と瞬動の解決による AP の減衰。演出のみの通知であり、
// 音を持たず、[M-DATA-AUDIO-CUE] の語彙に含めない。減衰の前の AP が 0 のとき、および減衰率が 0 のときは通知しない。
export interface DecayCue {
  readonly kind: 'AP_DECAY';
  readonly unitId: string;
  readonly posIdx: number;
  readonly rateCenti: number; // 実効AP減衰率（百分率）
  readonly apBefore: number;
  readonly apAfter: number;
}

// [M-UI-HUD]「値の変化の示し方」「上書きの示し方」前の値を捨てて値を置き換える変化。体勢の展開（[M-RESOLVE-STANCE]）の AP と、
// 心気の PP 充填（[M-RESOLVE-MIND]#3-4。目標PP = round(加算後VP × 実効PP充填効率)、PP が目標に満たないときに限る）。
// 演出のみの通知であり、音を持たず、[M-DATA-AUDIO-CUE] の語彙に含めない。PP 充填は式の元（加算後VP と充填効率）を添える。
export interface ValueSet {
  readonly unitId: string;
  readonly key: 'AP' | 'PP';
  readonly before: number;
  readonly after: number;
  readonly base: number | null; // PP 充填の加算後VP。体勢の展開は Null
  readonly rateCenti: number | null; // PP 充填の実効PP充填効率（百分率）。体勢の展開は Null
}

export interface SetCue extends ValueSet {
  readonly kind: 'VALUE_SET';
  readonly posIdx: number;
}

export type BattleCue = ActionCue | DestroyCue | DecayCue | SetCue;

export type CueSink = (cue: BattleCue) => void;
