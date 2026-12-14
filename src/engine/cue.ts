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
}

// 消滅猶予状態（[M-CORE-GLOSSARY-TIME]）への遷移。発動元のアクションを伴わない。
export interface DestroyCue {
  readonly kind: 'UNIT_DESTROY';
  readonly unitId: string;
  readonly posIdx: number;
}

export type BattleCue = ActionCue | DestroyCue;

export type CueSink = (cue: BattleCue) => void;
