// [M-UI-HUD]［立ち絵の動き］盤面の立ち絵の姿勢。発生中・硬直中の進捗を、位置と明るさと輪郭の光に写す。
// 立ち絵は1件の画のまま動かし、位置の変化は立ち絵の実体の1画素（論理解像度の2px）を単位とする。
// 「足元を地面から離さない」立ち絵全体の位置の変化は左右に限り、上下には動かさない（思考中の呼吸と、体勢・心気の上下の動きは上の側だけを動かす）。
// 表示に限る値であり、BattleState に含まれず、[M-CORE-DETERMINISM] の対象外である（同項［更新と決定論］）。

import type { ActionParams, AssetPose } from '../../data/types.js';
import { effectiveStepStartup } from '../../engine/effective.js';
import { hasFlag } from '../../engine/flags.js';
import type { Side, SysFlags, Unit } from '../../engine/types.js';
import type { StancePose } from '../assets/resolve.js';
import type { RunningCardView } from './battle-view.js';

export const FIGURE_PIXEL = 2; // 立ち絵の実体の1画素（論理解像度の px）
export const LEAN_MAX = 3; // 発生中に身を引く最大の画素数（暫定値）
export const LIFT_MAX = 2; // 発生中に上の側を持ち上げる・沈める最大の画素数（暫定値）
export const THRUST_LIFT = 3; // 発動で上の側を沈める・持ち上げる画素数（体勢・心気。暫定値）
export const STRIKE_DIP = 2; // 武技・大振りの発動で踏み込みつつ上の側を動かす画素数（武技は持ち上げ、大振りは沈め。暫定値）
export const RECOVERY_BRIGHTNESS = 0.8; // 硬直の始めの明るさ（暫定値）
export const BREATH = 1; // 思考中の呼吸で上の側を持ち上げる画素数
export const BREATH_PERIOD_MIN_MS = 2400; // 思考中の呼吸の周期の幅（暫定値）。分ける高さは style.css の --breath-cut
export const BREATH_PERIOD_MAX_MS = 3200;
export const LUNGE = 4; // 発動の踏み込みの画素数（暫定値）
export const LUNGE_MS = 200;
export const PUSH = 2; // 被弾で押される画素数（暫定値）
export const HIT_MS = 250;
export const BLOCK_FLASH_MS = 300; // [M-UI-HUD]「防壁の殻」「受け止めの光」を示す長さ
export const SHORT_HIT_MS = 500; // 「被弾のやられ」短いやられで、やられの画・起き上がりのコマを流す長さ（暫定値）
export const RISE_FROM = 0.5; // 「被弾のやられ」の起き上がりのコマと「戻りのコマ」を始める硬直の進捗（暫定値）
export const FADE_MS = 500; // 消滅猶予の薄れ（暫定値）
// [M-UI-HUD]【立ち絵の動き】「仮身の結びとほどけ」（いずれも暫定値）
export const APPEAR_MS = 500; // 召喚の出現で足元から結ばれる長さ
export const UNRAVEL_MS = 600; // 消滅猶予で足元からほどける長さ
// [M-UI-HUD]【立ち絵の動き】「立ち位置の入れ替え」（暫定値）
export const SLIDE_MS = 250; // 元のマスから新しいマスへ滑らせる長さ（簡略化では両者を灯す長さ）
export const CELL_PX = 320; // 盤面のマスの幅（論理解像度の px。[M-UI-VIEWPORT]）
export const FALL_MS = 600; // 「倒れの画」「崩れ落ち」崩れ落ちのコマを合わせて流す長さ（暫定値）
// 「大振りの重さ」（いずれも暫定値）
export const HEAVY_TENSE_FROM = 0.5; // 「溜めの力み」を始める発生の進捗
export const HEAVY_LEAN_MAX = 6; // 「溜めの力み」身構えの引きの深さ（武技の2倍）
export const HEAVY_SINK = 2; // 「溜めの力み」上の側を沈める画素数
export const HEAVY_TREMBLE = 1; // 「溜めの力み」左右の震えの画素数
export const HEAVY_TREMBLE_SLOW_MS = 120; // 震えの間隔（進捗が力みの始まりのとき）
export const HEAVY_TREMBLE_FAST_MS = 40; // 震えの間隔（進捗が1のとき）
export const HEAVY_DIP = 4; // 「沈み」発動で上の側を沈める画素数（武技の2倍）
export const HEAVY_STEP = 24; // 「一歩」踏み出す画素数（背丈のおよそ4分の1）
export const HEAVY_STAY_MS = 200; // 「一歩」振り抜きの画を示した後、元の位置へ戻り始めるまで
export const HEAVY_BACK_MS = 200; // 「一歩」元の位置へ戻る長さ
// 「急襲の示し方」（いずれも暫定値）
export const RUSH_STEP = HEAVY_STEP; // 一歩の長さ（「大振りの重さ」の一歩と同じ）
export const RUSH_MS = 100; // 発動で一歩を踏み出す長さ
export const RUSH_BACK_MS = 200; // 戻りのコマを持たない画で、硬直の明けた時点から元の位置へ戻る長さ
export const DUST_GAP = 8; // 「土煙」立ち絵の向きの側の端から土煙を出す位置までの画素数
export const DUST_MS = 400; // 「土煙」薄れて消える長さ
export const HIT_STOP_MS = 80; // 「止めと揺れ」盤面の描画を止める長さ
export const SHAKE = 2; // 「止めと揺れ」盤面の人物を上下に揺らす画素数
export const SHAKE_MS = 200; // 「止めと揺れ」揺らす長さ
export const STUN_JOLT = 2; // 「命中の示し方」「スタン」対象の人物を左右にぐらつかせる画素数
export const STUN_JOLT_MS = 150; // 「命中の示し方」「スタン」ぐらつかせる長さ
// [M-UI-HUD]【立ち絵の動き】「根源の手の示し方」（値はいずれも暫定値）
export const ROOT_COUNTER_ID = 'ACT_ROOT_COUNTER'; // 拍止め
export const ROOT_MARTIAL_ID = 'ACT_ROOT_MARTIAL'; // 終の一拍
export const ROOT_COUNTER_FREEZE_MS = 250; // 拍止め：対象の人物の色を抜いて止める長さ
export const ROOT_MARTIAL_DIM_MS = 700; // 終の一拍：戦域の背景と打つ者の味方を暗くする長さ
export const ROOT_MARTIAL_DIM = 0.45; // 終の一拍：暗くするときの明るさの倍率
export const ROOT_HIT_STOP_MS = 200; // 終の一拍：「止めと揺れ」の止めの長さ（大振りより長い）

// 根源の手（拍止め・終の一拍）か。
export function isRootClass(classId: string): boolean {
  return classId === ROOT_COUNTER_ID || classId === ROOT_MARTIAL_ID;
}

// [M-UI-HUD]【立ち絵の動き】「崩れ落ち」消滅猶予状態へ移ってから elapsed（ms）の時点に示す崩れ落ちのコマ（0 始まり）。
// コマを合わせて FALL_MS で等分して順に示し、流し終えた後（およびコマを持たないとき）は Null（倒れの画を示す）。
export function fallFrameOf(elapsed: number, frames: number): number | null {
  if (frames <= 0 || elapsed >= FALL_MS) {
    return null;
  }
  return Math.min(frames - 1, Math.max(0, Math.floor((elapsed * frames) / FALL_MS)));
}

export interface FigurePose {
  readonly dx: number; // 画素。正は右
  readonly lift: number; // 上の側を持ち上げる画素。負は沈める
  readonly glow: number; // 輪郭の光（0〜1）
  readonly brightness: number;
}

export const NEUTRAL_POSE: FigurePose = { dx: 0, lift: 0, glow: 0, brightness: 1 };

// 「系統の向き」発動の動きの向き。武技は後ろ下から前上（RISING）、大振りは後ろ上から前下（DIAGONAL）、体勢は真下、心気は真上。
// 系統を持たないアクションは前への踏み込みだけとする（FORWARD）。
export type Thrust = 'FORWARD' | 'RISING' | 'DIAGONAL' | 'DOWN' | 'UP';

export function thrustOf(pose: AssetPose | null): Thrust {
  if (pose === 'MARTIAL') return 'RISING';
  if (pose === 'HEAVY') return 'DIAGONAL';
  if (pose === 'STANCE') return 'DOWN';
  if (pose === 'MIND') return 'UP';
  return 'FORWARD';
}

// 発動の動きが前への踏み込みを持つか（武技と系統なし）。
export function thrustsForward(thrust: Thrust): boolean {
  return thrust === 'FORWARD' || thrust === 'RISING' || thrust === 'DIAGONAL';
}

// 「向き」自軍は右、敵軍は左を向く。前へ踏み込む向きの符号。
export function facingOf(side: Side): 1 | -1 {
  return side === 'MINE' ? 1 : -1;
}

// 系統フラグを武技・体勢・心気（召喚を含む）の順に当てはめる。隊列交代のみ・系統なしは構えを持たない（Null）。
export function poseOfFlags(flags: SysFlags): AssetPose | null {
  if (hasFlag(flags, 'FLAG_MARTIAL')) return 'MARTIAL';
  if (hasFlag(flags, 'FLAG_STANCE')) return 'STANCE';
  if (hasFlag(flags, 'FLAG_MIND') || hasFlag(flags, 'FLAG_SUMMON')) return 'MIND';
  return null;
}

// [M-DATA-ASSETMASTER]［構えの選択］「大振り」FLAG_MARTIAL を含み、必要思考ステップ数と防御効率の基礎値がいずれも0のアクション。
export function isHeavy(flags: SysFlags, params: Pick<ActionParams, 'step_thought' | 'def_efficiency'>): boolean {
  return hasFlag(flags, 'FLAG_MARTIAL') && params.step_thought === 0 && params.def_efficiency === 0;
}

// [M-UI-HUD]【立ち絵の動き】「急襲の示し方」FLAG_MARTIAL を含み、大振りでなく、必要思考ステップ数の基礎値が0のアクション。
export function isRush(flags: SysFlags, params: Pick<ActionParams, 'step_thought' | 'def_efficiency'>): boolean {
  return hasFlag(flags, 'FLAG_MARTIAL') && !isHeavy(flags, params) && params.step_thought === 0;
}

// [M-UI-HUD]【立ち絵の動き】「無想の示し方」FLAG_MIND を含み、FLAG_MARTIAL を含まず、必要思考ステップ数とVP加算量の
// 基礎値がいずれも0のアクション。発生中から硬直の終わりまで彩度を MUSO_SATURATION 倍に落とし、発生中の輪郭の光を付けない。
export const MUSO_SATURATION = 0.3; // 暫定値

export function isMuso(flags: SysFlags, params: Pick<ActionParams, 'step_thought' | 'gain_vp'>): boolean {
  return hasFlag(flags, 'FLAG_MIND') && !hasFlag(flags, 'FLAG_MARTIAL') && params.step_thought === 0 && params.gain_vp === 0;
}

// [M-UI-HUD]【立ち絵の動き】「特殊の示し方」クラスIDが ACT_SPEC_ で始まるアクション。輪郭の光を特殊の色とし、発動の時点に一度灯す。
export const SPECIAL_GLOW_RGB = '235, 50, 70'; // 暫定値（深紅）
export const SPECIAL_FLASH = 1; // 暫定値（発動の灯りの光の強さ）
export const SPECIAL_FLASH_MS = 300; // 暫定値
export function isSpecialClass(classId: string): boolean {
  return classId.startsWith('ACT_SPEC_');
}

// [M-DATA-ASSETMASTER]［構えの選択］「打ち据えない手」スタンを持たない武技（大振り・急襲を基とするものを含む）と、武技を含まず
// 自陣全体を対象とする体勢。心気の構えと動きで示す（[M-UI-HUD]【立ち絵の動き】「打ち据えない手の示し方」）。
type UnstruckParams = Partial<Pick<ActionParams, 'stun' | 'target_scope'>>;
export function isUnstruck(flags: SysFlags, params: UnstruckParams): boolean {
  if (hasFlag(flags, 'FLAG_MARTIAL')) {
    return params.stun === false;
  }
  return hasFlag(flags, 'FLAG_STANCE') && params.target_scope === 'PARTY';
}

// アクションが示す構え。打ち据えない手は MIND、大振りと終の一拍は HEAVY、それ以外は系統による（poseOfFlags）。
// 終の一拍は決着の一打であるため、大振りの構えで示す（[M-UI-HUD]【立ち絵の動き】「根源の手の示し方」）。拍止めは武技の構えのまま。
export function poseOfAction(classId: string, flags: SysFlags, params: Pick<ActionParams, 'step_thought' | 'def_efficiency'> & UnstruckParams): AssetPose | null {
  if (isUnstruck(flags, params)) {
    return 'MIND';
  }
  return isHeavy(flags, params) || classId === ROOT_MARTIAL_ID ? 'HEAVY' : poseOfFlags(flags);
}

// [M-DATA-ASSETMASTER]［構えの選択］ユニットが示す構えと構えの段。発生中は構え（STARTUP）、溜めを持つ構えは進捗に従い溜めの段（CHARGE）、発動した後の硬直は
// 終わりまで振り抜き（FOLLOW）、スタン中断による硬直は系統によらずやられ（STAGGER）とし、思考中は構えを示さない（Null）。
// 「スタン中断による硬直の見分け」経過発生ステップ数が必要発生ステップ数の実効値に満たない硬直を中断とみなす。
// chargeStagesOf は構えが持つ溜めの段の数。溜めは構えへ移る動きから始まるため構えの画に代えて示し、n 段なら発生の区間を n に等分し、
// 進捗 (k−1)÷n 以上で k 段目を示す（「溜め」）。
// 大振りは HEAVY の構えとし、大振りの画を持たない姿を武技の画で示すのは画の選び方による（「大振り」「画が無い場合」）。
export function stancePoseOf(unit: Unit, chargeStagesOf: (pose: AssetPose) => number = () => 0): StancePose | null {
  if (unit.last_act === null || (unit.state !== 'STARTUP' && unit.state !== 'RECOVERY')) {
    return null;
  }
  const action = unit.acts.find((candidate) => candidate.instance_id === unit.last_act?.instance_id);
  if (unit.state === 'RECOVERY' && action !== undefined && unit.elapsed_startup < effectiveStepStartup(unit, action)) {
    return { pose: 'STAGGER', phase: null };
  }
  const params = action?.base_params ?? unit.last_act.params;
  const pose = poseOfAction(unit.last_act.class_id, unit.last_act.sys_flags, params);
  if (pose === null) {
    return null;
  }
  if (unit.state === 'RECOVERY') {
    return { pose, phase: 'FOLLOW' };
  }
  // 「急襲の示し方」急襲は発生中に溜めの画を示さず、武技の構えの画を示す
  const stages = isRush(unit.last_act.sys_flags, params) ? 0 : chargeStagesOf(pose);
  const required = action === undefined ? 0 : effectiveStepStartup(unit, action);
  if (stages <= 0 || required <= 0) {
    return { pose, phase: 'STARTUP' };
  }
  // 割り算の端数で境を外さないよう、整数で段を求める
  const stage = Math.min(stages, Math.floor((Math.min(unit.elapsed_startup, required) * stages) / required) + 1);
  return { pose, phase: 'CHARGE', frame: stage };
}

// ステートから定めた構えが発生中のものか（構え、または溜め）。
export function isStartupPose(pose: StancePose | null): boolean {
  return pose?.phase === 'STARTUP' || pose?.phase === 'CHARGE';
}

// 「画の最短の表示」発動の後、振り抜きの画を実時間で示す最短の長さと、構えの画が描かれなかったときに先に示す構えの長さ（暫定値）。
export const FOLLOW_MIN_MS = 300;
export const STANCE_FLASH_MS = 100;
export const SWING_FRAME_MS = 100; // 中割りの1コマを示す長さ（暫定値。振りの GIF の1コマの間に揃える）
export const RETURN_TAIL_MS = 600; // 「戻りのコマ」硬直の明けた後に残りの戻りのコマを合わせて流す長さ（暫定値）

// 契機の時点で記録する画の表示。後に起きた契機が先の表示を置き換える。
// FOLLOW は発動の「画の最短の表示」で、flash は発動の前に構えと溜めのいずれの画も描かれなかったこと、swing は示す中割りのコマの数。
// HIT は「被弾のやられ」で、untilRecoveryEnds は硬直中に被弾したこと（硬直の終わりまでやられを示す）、rise は示す起き上がりの
// コマの数（[M-DATA-ASSETMASTER]［構えの選択］「やられの動き」。演出の簡略化では0）、duringStartup は発生中に被弾したこと
// （短いやられの間に発生中へ移ったかの判定に用いる）。
export type PoseHold =
  | { readonly kind: 'FOLLOW'; readonly pose: AssetPose; readonly start: number; readonly flash: boolean; readonly swing: number }
  | { readonly kind: 'HIT'; readonly start: number; readonly untilRecoveryEnds: boolean; readonly duringStartup: boolean; readonly rise: number };

// 硬直の進捗と、示す起き上がりのコマの数（「硬直の終わりまで示すやられ」）・振り抜きの画の戻りのコマの数（「戻りのコマ」）。
// 進捗は硬直中でなければ Null。
export interface RiseView {
  readonly progress: number | null;
  readonly frames: number;
  readonly returns?: number;
}

const NO_RISE: RiseView = { progress: null, frames: 0 };

// 中割りの始まり（構えの画を先に示すときはその後）。
export function swingStartOf(hold: PoseHold & { kind: 'FOLLOW' }): number {
  return hold.start + (hold.flash ? STANCE_FLASH_MS : 0);
}

// 実時刻で定まる表示の終わり（硬直の終わりまでの分は含まない）。
export function holdEndOf(hold: PoseHold): number {
  if (hold.kind === 'HIT') {
    // 短いやられが起き上がりのコマを持つときは、やられ・起き上がりを流す長さ
    return hold.start + (!hold.untilRecoveryEnds && hold.rise > 0 ? SHORT_HIT_MS : HIT_MS);
  }
  return swingStartOf(hold) + hold.swing * SWING_FRAME_MS + FOLLOW_MIN_MS;
}

// ステートから定めた構えが硬直中のものか（振り抜き、またはスタン中断のやられ）。
export function isRecoveryPose(pose: StancePose | null): boolean {
  return pose?.phase === 'FOLLOW' || pose?.pose === 'STAGGER';
}

const STAGGER_POSE: StancePose = { pose: 'STAGGER', phase: null };

// 硬直の進捗が RISE_FROM に達した後は、コマを n 枚として、進捗が RISE_FROM＋(1−RISE_FROM)×(k−1)÷n 以上の間は k 枚目を示す。
// それより前は Null（元の画のまま）。割り算の端数で境を外さないよう、わずかに足して切り捨てる。
function lateFrameOf(progress: number | null, frames: number): number | null {
  if (frames <= 0 || progress === null || progress < RISE_FROM) {
    return null;
  }
  return Math.min(frames, Math.floor(((progress - RISE_FROM) * frames) / (1 - RISE_FROM) + 1e-9) + 1);
}

// 「硬直の終わりまで示すやられ」硬直の後半に起き上がりのコマを示す。それより前はやられの画。
export function risePoseOf(rise: RiseView): StancePose {
  const frame = lateFrameOf(rise.progress, rise.frames);
  return frame === null ? STAGGER_POSE : { pose: 'STAGGER', phase: 'RISE', frame };
}

// 「戻りのコマ」硬直中の振り抜きの画は、硬直の後半に戻りのコマを示す。それより前は振り抜きの画。
function returnPoseOf(follow: StancePose, rise: RiseView): StancePose {
  const frame = lateFrameOf(rise.progress, rise.returns ?? 0);
  return frame === null ? follow : { pose: follow.pose, phase: 'RETURN', frame };
}

// 「短いやられ」やられの画・起き上がりのコマを SHORT_HIT_MS で等分して順に示す。
function shortHitPoseOf(hold: PoseHold & { kind: 'HIT' }, now: number): StancePose {
  const total = 1 + hold.rise;
  const index = Math.min(total - 1, Math.floor(((now - hold.start) * total) / SHORT_HIT_MS));
  return index === 0 ? STAGGER_POSE : { pose: 'STAGGER', phase: 'RISE', frame: index };
}

// ステートから定めた画（current）に、契機の表示を重ねる。
// 「画の最短の表示」スタン中断のやられへ移ったときは直ちに移った先の画とし、発生中へ移ったときは表示を終えてから替える。
// 表示の間は、思考中や硬直中でも、構え（flash のとき）・中割り・振り抜きの順に示す。
// 「被弾のやられ」被弾の動きの間はステートによらずやられを示し、硬直中の被弾は硬直の終わりまで示す。
// やられの画は被弾した時点から示す。硬直の終わりまで示すやられ（スタン中断・硬直中の被弾）は、硬直の後半に起き上がりのコマを示す。
// 短いやられ（それ以外）は、やられの画・起き上がりのコマを一続きに流す。
export function heldPoseOf(current: StancePose | null, hold: PoseHold | null, now: number, rise: RiseView = NO_RISE): StancePose | null {
  // スタン中断による硬直のやられは硬直の後半に起き上がり、振り抜きの画は硬直の後半に元の姿へ戻る
  const base = current?.pose === 'STAGGER' ? risePoseOf(rise) : current?.phase === 'FOLLOW' ? returnPoseOf(current, rise) : current;
  if (hold === null) {
    return base;
  }
  if (hold.kind === 'HIT') {
    const untilEnd = (hold.untilRecoveryEnds && isRecoveryPose(current)) || current?.pose === 'STAGGER';
    if (untilEnd) {
      return risePoseOf(rise);
    }
    // 表示の間に発生中へ移った場合は、移った先の画へ直ちに替える
    if (now >= holdEndOf(hold) || (isStartupPose(current) && !hold.duringStartup)) {
      return base;
    }
    return hold.rise > 0 ? shortHitPoseOf(hold, now) : STAGGER_POSE;
  }
  // 発生中へ移っても表示を示し切る（必要硬直0の発動の直後に思考0の手へ移ると、中割りと振り抜きが1枚も示されないため）
  if (current?.pose === 'STAGGER' || now >= holdEndOf(hold)) {
    return base;
  }
  const swingStart = swingStartOf(hold);
  if (now < swingStart) {
    return { pose: hold.pose, phase: 'STARTUP' };
  }
  const frame = Math.floor((now - swingStart) / SWING_FRAME_MS) + 1;
  return frame <= hold.swing ? { pose: hold.pose, phase: 'SWING', frame } : { pose: hold.pose, phase: 'FOLLOW' };
}

export interface Breath {
  readonly periodMs: number;
  readonly offsetMs: number; // 位相（0〜周期）
}

// 「呼吸のずれ」周期と位相をユニットIDから定める（FNV-1a に、連番のIDも散るよう murmur3 の仕上げを重ねる）。
// 乱数を用いず、同じユニットは同じ拍子を保つ。
export function breathOf(unitId: string): Breath {
  let hash = 0x811c9dc5;
  for (let i = 0; i < unitId.length; i += 1) {
    hash = Math.imul(hash ^ unitId.charCodeAt(i), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const periodMs = BREATH_PERIOD_MIN_MS + ((hash & 0xffff) / 0xffff) * (BREATH_PERIOD_MAX_MS - BREATH_PERIOD_MIN_MS);
  return { periodMs, offsetMs: ((hash >>> 16) / 0xffff) * periodMs };
}

// 「進捗」経過 ÷ 基準を 0〜1 に収める。基準が0の区間は姿勢を作らない（Null）。
export function progressOf(elapsed: number, required: number): number | null {
  if (required <= 0) {
    return null;
  }
  return Math.min(Math.max(elapsed / required, 0), 1);
}

// 発生中・硬直中の姿勢。演出の簡略化では位置を変えず、光と明るさだけで進捗を示す。
// 発生中は系統の向きと反対へ身構える（「系統の向き」）。武技は身を引きつつ上の側を沈め、大振りは身を引きつつ上の側を持ち上げ、体勢は上の側を持ち上げ、
// 心気は上の側を沈める。系統なしは身を引くだけとする。
export function poseOf(running: RunningCardView | null, side: Side, simplify: boolean): FigurePose {
  if (running === null) {
    return NEUTRAL_POSE;
  }
  const progress = progressOf(running.elapsed, running.required);
  if (progress === null) {
    return NEUTRAL_POSE;
  }
  if (running.phase === 'STARTUP') {
    const thrust = thrustOf(running.system);
    const depth = (max: number): number => (simplify ? 0 : Math.round(progress * max)); // 「画素に揃える」
    const tense = running.system === 'HEAVY' ? heavyTensionOf(progress) : null;
    if (tense !== null) {
      // 「溜めの力み」引きを深め、上の側を持ち上げずに沈める。沈みは演出の簡略化でも行う（[M-UI-CONFIG]）。
      const lean = simplify ? 0 : Math.round(LEAN_MAX * HEAVY_TENSE_FROM + (HEAVY_LEAN_MAX - LEAN_MAX * HEAVY_TENSE_FROM) * tense);
      const lift = Math.round(LIFT_MAX * HEAVY_TENSE_FROM - (LIFT_MAX * HEAVY_TENSE_FROM + HEAVY_SINK) * tense);
      return { dx: lean === 0 ? 0 : -facingOf(side) * lean, lift: simplify ? Math.min(lift, 0) : lift, glow: progress, brightness: 1 };
    }
    const lean = thrustsForward(thrust) ? depth(LEAN_MAX) : 0;
    const lift = thrust === 'FORWARD' ? 0 : depth(LIFT_MAX);
    return {
      dx: lean === 0 ? 0 : -facingOf(side) * lean,
      lift: lift === 0 ? 0 : thrust === 'UP' || thrust === 'RISING' ? -lift : lift,
      glow: running.muso ? 0 : progress, // 「無想の示し方」発生中の輪郭の光を付けない
      brightness: 1,
    };
  }
  return { dx: 0, lift: 0, glow: 0, brightness: RECOVERY_BRIGHTNESS + (1 - RECOVERY_BRIGHTNESS) * progress };
}

// 「大振りの重さ」「溜めの力み」力みの深まり（0〜1）。発生の進捗が HEAVY_TENSE_FROM を越えてから発動までを0から1とし、
// それより前は Null（武技と同じ身構え）。
export function heavyTensionOf(progress: number): number | null {
  if (progress <= HEAVY_TENSE_FROM) {
    return null;
  }
  return Math.min((progress - HEAVY_TENSE_FROM) / (1 - HEAVY_TENSE_FROM), 1);
}

// 「溜めの力み」震えの間隔（ms）。力みが深まるほど短くする。
export function trembleIntervalOf(tension: number): number {
  return HEAVY_TREMBLE_SLOW_MS + (HEAVY_TREMBLE_FAST_MS - HEAVY_TREMBLE_SLOW_MS) * tension;
}
