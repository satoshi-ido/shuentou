// [M-STATE-UNIT] [M-STATE-ACTION] [M-STATE-LASTACTION] [M-STATE-BATTLESTATE] [M-STATE-FLAGS]
// バトル中のステート表現。I-STATE-JSON によりJSONで表現できる値のみで構成する
// （Map/Set を用いず、辞書は素のオブジェクト、集合はソート済み配列とする）。

import type { ActionParams } from '../data/types.js';
import type { ParamId } from './params.js';
import type { MirrorStats } from './run/state.js';

export type Side = 'MINE' | 'FOE';
export type UnitKind = 'MASTER' | 'CREATURE';
export type UnitLifeState = 'THOUGHT' | 'STARTUP' | 'RECOVERY' | 'PENDING_DISCARD';

// [M-STATE-FLAGS] 系統フラグ。ビットフラグ集合の代わりにソート済み配列（重複なし）で表す。
export type SysFlag =
  | 'FLAG_SUMMON'
  | 'FLAG_SWAP'
  | 'FLAG_MIND'
  | 'FLAG_MARTIAL'
  | 'FLAG_STANCE'
  | 'FLAG_PURIFY';
export type SysFlags = readonly SysFlag[];

// [M-STATE-LASTACTION]
export interface LastActionSnapshot {
  readonly instance_id: string;
  readonly class_id: string;
  readonly sys_flags: SysFlags;
  readonly params: ActionParams;
  readonly uses_left_before: number;
  readonly is_copy: boolean;
}

// [M-STATE-ACTION] ActionInstance。base_params は [M-CALC-PIPELINE]#1 で確定した静的パラメータ基礎値であり、
// 統合（[M-INHERIT-MERGE]）でのみ更新される。merge_params は統合キーの基礎値部分（係数適用前）。
export interface ActionInstance {
  readonly instance_id: string;
  readonly master_ref: string; // class_id
  sys_flags: SysFlags;
  base_params: ActionParams;
  readonly merge_params: ActionParams;
  uses_initial: number; // 無限は INFINITE_USES(-1)
  uses_left: number; // 無限は INFINITE_USES(-1)
  seal_accum: number; // centi
  is_copy: boolean;
  copy_fixation: number; // centi
}

// [M-STATE-UNIT]
export interface Unit {
  readonly unit_id: string;
  readonly side: Side;
  readonly unit_kind: UnitKind;
  // [M-STATE-UNIT] 実体化の元のクリーチャーマスタのキー。マスターは Null。表示にのみ用い、遷移と解決に用いない。
  readonly creature_id: string | null;
  pos_idx: number; // 0-3
  hp: number;
  readonly max_hp: number;
  vp: number;
  pp: number;
  ap: number;
  // [M-STATE-UNIT] 直近に現在APを上書きした展開AP実効値。防壁の殻（[M-UI-HUD]）に限って用い、遷移と解決に用いない。
  deployed_ap: number;
  // [M-STATE-UNIT] 直近に現在PPを引き上げた目標PP。身を満たす気（[M-UI-HUD]）に限って用い、遷移と解決に用いない。
  charged_pp: number;
  state: UnitLifeState;
  elapsed_thought: number;
  elapsed_startup: number;
  elapsed_recovery: number;
  acts: ActionInstance[]; // 左詰め管理
  slip: number; // centi
  buff: Record<ParamId, number>; // centi
  debuff: Record<ParamId, number>; // centi
  last_act: LastActionSnapshot | null;
  applied_recovery: number;
}

// [M-UI-WATCH] 監視条件5種。キーの並びは同項「同時成立時の提示順序」③に一致させる。
export const WATCH_KINDS = ['STUN', 'HIT_FRONT', 'HIT_BACK', 'EVADE_FRONT', 'EVADE_BACK'] as const;
export type WatchKind = (typeof WATCH_KINDS)[number];
export type WatchFlags = Record<WatchKind, boolean>;

// [M-DATA-PAUSE-REASON]［停止事由レコード］
export type PauseReasonCode = 'STEP0_READY' | 'ENEMY_START' | 'ENEMY_IMMEDIATE' | 'AWAIT_LOST' | 'AWAIT_BARRED' | 'WATCH_MET' | 'AWAIT_READY' | 'MANUAL_PAUSE';

export interface PauseReason {
  readonly code: PauseReasonCode;
  readonly unit_id: string | null;
  readonly instance_id: string | null;
  readonly watch_kind: WatchKind | null;
  readonly remaining_steps: number | null;
  // 同じステップで、ONの監視条件の立ち上がりエッジを生じた自軍アクション（instance_id を除く）。UI は停止の焦点として強調する。
  readonly watch_also: readonly string[];
}

// [A-SEARCH-REUSE]［記録と適用］再探索抑制の記録。
export interface ReuseRecord {
  readonly hash: number; // 盤面ハッシュ（FNV-1a 32bit）
}

// [A-BOOK-SEMANTICS] 定跡の進行状態。lookup の戻り値として更新後の値を返し、呼び出し側が BattleState へ反映する。
export interface BookProgress {
  readonly book_index: number;
  readonly book_aborted: boolean;
  readonly book_wait_elapsed: number | null;
}

// [M-STATE-BATTLESTATE]
// instance_id_seq は phase == BATTLE の間のアクションインスタンスID採番カウンタの正本であり、バトル開始時に
// RunState から引き継ぎ、バトルクリア共通決済で書き戻す（[M-STATE-RUNSTATE]［主人公ステートの正本］・[I-STATE-ID]）。
export interface BattleState {
  step: number;
  scene_level: number;
  units: (Unit | null)[]; // 添字が pos_idx と一致（要素数4）
  unit_id_seq: number;
  instance_id_seq: number;
  instant_used: Record<string, string[]>; // unit_id -> class_id の昇順配列
  watching: Record<string, WatchFlags>; // アクションインスタンスID -> 監視ON/OFF
  watch_prev_met: Record<string, WatchFlags>; // アクションインスタンスID -> 直前ステップの充足状態
  pause_reason: PauseReason | null;
  book_index: number;
  book_aborted: boolean;
  book_wait_elapsed: number | null;
  ai_reuse: Record<string, ReuseRecord>;
  // [M-META-MIRRORSTATS] 当該バトル中の主人公マスターの系統別実行回数と初手系統。
  // 確定はバトルクリア共通決済（[M-PROG-CLEAR]）が行い、5-08 のクリア時のみ RunState へ写す。
  mirror_tally: MirrorStats;
  // [A-MIRROR-5-09]［決定論の担保］バトル開始時に固定した鏡像統計。5-09 以外は Null。
  mirror_snapshot: MirrorStats | null;
}
