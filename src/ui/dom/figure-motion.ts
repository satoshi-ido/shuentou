// [M-UI-HUD]［立ち絵の動き］盤面の立ち絵を動かす。画面は歩進のたびに組み直されるため、思考中の呼吸と
// 一回の動き（発動・被弾・消滅猶予）の進み具合と、マスターの倒れの画をここに持ち、組み直した要素へ同じ時点から掛け直す。
// 「画の最短の表示」発動の後に示す構え・振り抜きの画も、実時刻とともにここに持つ。
// 一回の動きは実時間で再生し、ステップの歩進を待たせない。静止中も止めずに流し切る（「静止中」）。
// 一回の動きの時刻は、「止めと揺れ」の止めの間だけ止まる動きの時計（motionNow）で測る。
// 演出は BattleState に含まれず、[M-CORE-DETERMINISM] の対象外である（[M-UI-HUD]［更新と決定論］）。

import type { AssetPose, CreatureMaterial } from '../../data/types.js';
import type { BattleCue } from '../../engine/cue.js';
import { hasFlag } from '../../engine/flags.js';
import type { Side, SysFlags } from '../../engine/types.js';
import type { StancePose } from '../assets/resolve.js';
import { figureNode, figureReachOf, setFigureSource } from './art.js';
import type { PlateView } from '../view/battle-view.js';
import {
  BREATH,
  breathOf,
  DUST_GAP,
  DUST_MS,
  HEAVY_BACK_MS,
  HEAVY_DIP,
  HEAVY_STAY_MS,
  HEAVY_STEP,
  MUSO_SATURATION,
  SPECIAL_FLASH,
  SPECIAL_FLASH_MS,
  SPECIAL_GLOW_RGB,
  isSpecialClass,
  RUSH_BACK_MS,
  RUSH_MS,
  RUSH_STEP,
  HEAVY_TREMBLE,
  heavyTensionOf,
  HIT_STOP_MS,
  progressOf,
  SHAKE,
  SHAKE_MS,
  STUN_JOLT,
  STUN_JOLT_MS,
  ROOT_COUNTER_FREEZE_MS,
  ROOT_COUNTER_ID,
  ROOT_HIT_STOP_MS,
  ROOT_MARTIAL_DIM,
  ROOT_MARTIAL_DIM_MS,
  ROOT_MARTIAL_ID,
  trembleIntervalOf,
  FADE_MS,
  APPEAR_MS,
  REPLACE_MS,
  UNRAVEL_MS,
  FALL_MS,
  SLIDE_MS,
  CELL_PX,
  fallFrameOf,
  FIGURE_PIXEL,
  facingOf,
  heldPoseOf,
  BLOCK_FLASH_MS,
  BLOCK_REASON_MS,
  WALL_BREAK_MS,
  KI_SHIFT_MS,
  kiLevelOf,
  WALL_RAISE_MS,
  HIT_MS,
  holdEndOf,
  isStartupPose,
  LAPSE_MS,
  lapsePoseOf,
  strikeAtOf,
  LUNGE,
  LUNGE_MS,
  poseOf,
  poseOfFlags,
  type PoseHold,
  PUSH,
  swingStartOf,
  SWING_FRAME_MS,
  RETURN_TAIL_MS,
  STRIKE_DIP,
  type Thrust,
  THRUST_LIFT,
  thrustOf,
  thrustsForward,
} from '../view/figure-motion.js';
import { EASE_IN_OUT, EASE_OUT, easedSteps, easeOut } from './easing.js';

type ShotKind = 'LUNGE' | 'HIT';

// [M-UI-HUD]【立ち絵の動き】「倒れの画」撤去されたマスターのマスに置く倒れの画。
// falls は倒れの画の前に流す崩れ落ちのコマ（同「崩れ落ち」）の参照先で、順の1から並べる。持たなければ省く。
export interface DownedFigure {
  readonly url: string;
  readonly side: Side;
  readonly falls?: readonly string[];
}

// [M-UI-HUD]【立ち絵の動き】「決着の一打」発動の時点に定めた、最短の表示の各段の画（at は実時刻）。
// 勝利の決着では盤面を組み直さないため、止めた盤面の立ち絵をこの画で替えていく。
interface ReelFrame {
  readonly at: number;
  readonly url: string;
}

// [M-UI-HUD]【立ち絵の動き】「大振りの重さ」発動の一歩の時刻（start からの経過 ms）。中割りの1枚目に替わる時点から踏み出し、
// 打撃の時点（中割りの2枚目に替わる時点。2枚に満たなければ振り抜きの画に替わる時点）に踏み出し終え、振り抜きの画を示した後
// HEAVY_STAY_MS 置いてから HEAVY_BACK_MS で戻る。
interface HeavyStrike {
  readonly stepFrom: number;
  readonly impact: number;
  readonly backFrom: number;
  readonly end: number;
}

interface Shot {
  readonly kind: ShotKind;
  readonly start: number; // 実時刻（ms）
  readonly thrust: Thrust; // 発動の動きの向き（「系統の向き」）。被弾は FORWARD とする
  readonly heavy?: HeavyStrike; // 大振りの発動
  readonly rush?: true; // 急襲の発動（前への踏み込みに代えて一歩を踏み出す。「急襲の示し方」）
}

// [M-UI-HUD]【立ち絵の動き】「急襲の示し方」踏み出した一歩。start は発動の時刻、backFrom は戻り始めた時刻（戻る前は Null）、
// last は戻り始める直前の位置（画素）。
interface RushStep {
  readonly start: number;
  backFrom: number | null;
  last: number;
}

const SHOT_MS: Readonly<Record<ShotKind, number>> = { LUNGE: LUNGE_MS, HIT: HIT_MS };

function shotMs(shot: Shot): number {
  return shot.heavy?.end ?? SHOT_MS[shot.kind];
}
const TIMER_SLACK_MS = 1; // 予約は僅かに早く着くことがあるため、時点を過ぎてから描き直す
const HIT_TINT = 'sepia(0.9) saturate(4) hue-rotate(-35deg)'; // 被弾の赤み
const STEP_EASING = easedSteps; // 「画素に揃える」1画素ずつの段を緩急の曲線に沿った時刻に置く（[M-UI-SCREENS]［動きの緩急］）

// 描画環境が Web Animations を持たない場合（検査環境など）は動かさない。
function canAnimate(node: HTMLElement): boolean {
  return typeof node.animate === 'function';
}

function px(pixels: number): string {
  return `${pixels * FIGURE_PIXEL}px`;
}

// 「系統の向き」発動の上下の動き。腰で分けた上の側の写しだけを dy 画素（正は下）動かして戻す。
// 武技は踏み込みと同じ拍子で持ち上げ、大振りは踏み込みと同じ拍子で沈め、体勢は沈め、心気は持ち上げる。
function thrustKeyframes(dy: number): Keyframe[] {
  const steps = Math.abs(dy);
  const moved = `translateY(${px(dy)})`;
  return [
    { transform: 'translateY(0px)', easing: STEP_EASING(steps) },
    { transform: moved, offset: 0.4 },
    { transform: moved, offset: 0.6, easing: STEP_EASING(steps) },
    { transform: 'translateY(0px)' },
  ];
}

// 発動の上の側の動き（画素。正は下）。系統なしは動かさない。
function thrustDy(thrust: Thrust): number {
  if (thrust === 'RISING') return -STRIKE_DIP;
  if (thrust === 'DIAGONAL') return STRIKE_DIP;
  if (thrust === 'DOWN') return THRUST_LIFT;
  if (thrust === 'UP') return -THRUST_LIFT;
  return 0;
}

// 立ち絵を腰の高さで上下に分け、上の側の写しを返す（「足元を地面から離さない」上下の動きは上の側だけに掛ける）。
// 下の側は境から seam 画素上まで描き、上の側を持ち上げて空く行を埋める（分ける高さは style.css の --breath-cut）。
// 分けてあれば同じ写しを返し、埋める幅だけを広げる。
function splitUpper(shot: HTMLElement, seam: number): HTMLElement | null {
  const width = Math.max(seam, Number(shot.dataset.seam ?? 0));
  if (shot.querySelector(':scope > .breath-upper') === null) {
    const body = shot.firstElementChild;
    if (!(body instanceof HTMLElement) || !canAnimate(body)) {
      return null;
    }
    const upper = body.cloneNode(true) as HTMLElement;
    body.classList.add('breath-lower');
    upper.classList.add('breath-upper');
    shot.classList.add('breathing');
    shot.append(upper);
  }
  shot.dataset.seam = String(width);
  shot.style.setProperty('--seam', px(width));
  return shot.querySelector<HTMLElement>(':scope > .breath-upper');
}

// 一回の動きを、その経過の時点から掛ける。前への踏み込みと被弾は立ち絵の器へ、上下の動きは上の側の写しへ掛ける。
// 武技は両方を同じ拍子で掛け、後ろ上から前下へ打ち込む動きとする。
// paused は「止めと揺れ」の止めの間であること。経過の時点の姿で止めて掛ける。
function playShot(shot: HTMLElement, side: Side, entry: Shot, elapsed: number, simplify: boolean, paused: boolean): void {
  if (entry.heavy !== undefined) {
    playHeavy(shot, side, entry.heavy, elapsed, paused);
    return;
  }
  const dy = entry.kind === 'LUNGE' ? thrustDy(entry.thrust) : 0;
  if (dy !== 0) {
    const upper = splitUpper(shot, Math.max(-dy, 1));
    if (upper !== null) {
      const thrust = upper.animate(thrustKeyframes(dy), { duration: LUNGE_MS, composite: 'add' });
      thrust.currentTime = elapsed;
      if (paused) {
        thrust.pause();
      }
    }
  }
  if (entry.kind === 'LUNGE' && (!thrustsForward(entry.thrust) || entry.rush === true)) {
    return;
  }
  const animation = shot.animate(shotKeyframes(entry.kind, side, simplify), {
    duration: SHOT_MS[entry.kind],
    composite: 'add',
  });
  animation.currentTime = elapsed;
  if (paused) {
    animation.pause();
  }
}

// 「大振りの重さ」「一歩」「沈み」打撃の時点へ向けて一歩踏み出しつつ上の側を沈め、振り抜きの後に元へ戻す。
function playHeavy(shot: HTMLElement, side: Side, strike: HeavyStrike, elapsed: number, paused: boolean): void {
  const at = (ms: number): number => Math.min(Math.max(ms / strike.end, 0), 1);
  const track = (node: HTMLElement, from: string, to: string, steps: number): void => {
    const keyframes: Keyframe[] = [
      { transform: from, offset: 0 },
      { transform: from, offset: at(strike.stepFrom), easing: STEP_EASING(steps) },
      { transform: to, offset: at(strike.impact) },
      { transform: to, offset: at(strike.backFrom), easing: STEP_EASING(steps) },
      { transform: from, offset: 1 },
    ];
    const animation = node.animate(keyframes, { duration: strike.end, composite: 'add' });
    animation.currentTime = elapsed;
    if (paused) {
      animation.pause();
    }
  };
  const upper = splitUpper(shot, 1);
  if (upper !== null) {
    track(upper, 'translateY(0px)', `translateY(${px(HEAVY_DIP)})`, HEAVY_DIP);
  }
  track(shot, 'translateX(0px)', `translateX(${px(HEAVY_STEP * facingOf(side))})`, HEAVY_STEP);
}

function shotKeyframes(kind: ShotKind, side: Side, simplify: boolean): Keyframe[] {
  const facing = facingOf(side);
  if (kind === 'LUNGE') {
    const forward = `translateX(${px(LUNGE * facing)})`;
    return [
      { transform: 'translateX(0px)', easing: STEP_EASING(LUNGE) },
      { transform: forward, offset: 0.4 },
      { transform: forward, offset: 0.6, easing: STEP_EASING(LUNGE) },
      { transform: 'translateX(0px)' },
    ];
  }
  const pushed = `translateX(${simplify ? '0px' : px(-PUSH * facing)})`;
  return [
    { transform: pushed, filter: HIT_TINT },
    { transform: pushed, filter: HIT_TINT, offset: 0.5, easing: STEP_EASING(PUSH) },
    { transform: 'translateX(0px)', filter: 'none' },
  ];
}

// [M-UI-HUD]「身を満たす気」光が届く高さ（人物の背丈に対する割合）。from から to へ KI_SHIFT_MS で動く。
export interface KiFill {
  readonly from: number;
  readonly to: number;
  readonly elapsedMs: number;
}

interface FillRecord {
  readonly from: number;
  readonly to: number;
  readonly at: number;
}

// 組み直した光を、動きの続きから満たす。止まっている間に組み直さなくても流し切るよう、動きは要素に持たせる。
export function fillKi(rim: HTMLElement, { from, to, elapsedMs }: KiFill): void {
  rim.style.setProperty('--ki', String(to));
  if (elapsedMs < KI_SHIFT_MS && canAnimate(rim)) {
    const animation = rim.animate([{ '--ki': String(from) }, { '--ki': String(to) }] as Keyframe[], { duration: KI_SHIFT_MS, easing: EASE_OUT });
    animation.currentTime = elapsedMs;
  }
}

export class FigureMotion {
  private shots: Record<string, Shot[]> = {};
  private walls: Record<string, FillRecord> = {}; // [M-UI-HUD]「防壁の殻」「縮む動き」直近の高さと、替わる前の高さ・替わった時刻
  private ki: Record<string, FillRecord> = {}; // [M-UI-HUD]「身を満たす気」直近の高さと、替わる前の高さ・替わった時刻
  private raises: Record<string, number> = {}; // [M-UI-HUD]「防壁の殻」「張る動き」を始めた時刻（ユニットごと）
  private blocks: Record<string, number> = {}; // [M-UI-HUD]「防壁の殻」「受け止めの光」を始めた時刻（ユニットごと）
  private reasons: Record<string, { readonly start: number; readonly atk: number; readonly defense: number }> = {}; // [M-UI-HUD]「防がれた理由」
  private breaks: Record<string, { readonly start: number; readonly from: number; readonly to: number }> = {}; // [M-UI-HUD]「砕ける破片」
  private holds: Record<string, PoseHold> = {};
  private lapses: Record<string, { readonly start: number; readonly rise: number }> = {}; // 「思考を失ったときのやられ」の始まりと起き上がりのコマの数
  private shown: Record<string, StancePose | null> = {}; // 直前に描いた構え（「構えの画が描かれなかった」の判定に用いる）
  private downed: Record<number, DownedFigure> = {}; // 配置位置ごとの倒れの画（撤去の後も示す）
  private fallStarts: Record<number, number> = {}; // 配置位置ごとの、崩れ落ちを流し始めた動きの時刻（崩れ落ちを流すものに限る）
  private reels: Record<string, ReelFrame[]> = {}; // ユニットごとの最短の表示の各段の画（「決着の一打」）
  private standIns: Record<string, HTMLElement> = {}; // 「決着のとき」振り切るまで動きを続ける仮身の写し
  private frozenTimers: number[] = []; // 止めた盤面で画を替える予約
  private clock = 0; // 世界が動いていた時間の累計（ms）。思考中の呼吸の位相に用いる
  private resumedAt: number | null = null; // 動き始めた実時刻。静止中は Null
  // 一回の動きの時計。「止めと揺れ」の止めの間だけ止まる（静止中は止めない。「静止中」）。
  private motionClock = 0;
  private motionResumedAt: number | null;
  // 動きの時計の時刻（at）に行う、画の替えの予約。止めに入ったら実時間の予約を解き、明けたら残りの時間で予約し直す。
  private deadlines: { at: number; run: () => void; timer: ReturnType<typeof setTimeout> | null }[] = [];
  private ghosts = new Set<Animation>(); // 薄れている残像（「消滅猶予」）の動き
  private stoppedAt: number | null = null; // 止めに入った実時刻。動いている間は Null
  private catchUpTimers: ReturnType<typeof setTimeout>[] = []; // 止めの間に最短の表示を追いつかせる描き直しの予約
  // 「戻りのコマ」硬直の明けた後に続けて示す残りの戻りのコマ（構え・始めた時刻（followNow の時計）・最初のコマ・枚数）
  private tails: Record<string, { pose: AssetPose; start: number; from: number; count: number }> = {};
  // 「大振りの重さ」「止めと揺れ」大振りと武技の打撃の時刻（動きの時計）。発動したアクションのクラスIDごとに、同じステップの命中の契機が引く。
  private impacts: Record<string, number> = {};
  // 「武技の打撃の時点」武技の構えで打たれたユニットが反応を示し始める時刻（動きの時計）と、それまで描き続ける画
  private struck: Record<string, { readonly at: number; readonly shown: StancePose | null }> = {};
  private standing: Record<number, string> = {}; // 配置位置ごとの、崩れ落ちが始まるまで示す画
  private rushes: Record<string, RushStep> = {}; // ユニットごとの急襲の一歩（「急襲の示し方」）
  // 「仮身の結びとほどけ」盤面に描いた仮身の材と陣営（消滅猶予で撤去された後にほどくため覚える）
  private releases: Record<string, { readonly at: number; readonly run: () => void }> = {}; // 打撃の時点を待つ仮身の写しを、ほどき始める時刻（動きの時計）
  private wounds = new Set<string>(); // 「打たれて倒れたとき」直前の描画の後に、命中でHPダメージを受けたユニット
  private bodies: Record<string, { readonly material: CreatureMaterial; readonly side: Side }> = {};
  private known = new Set<string>(); // 盤面に描いたことのあるユニット
  private summonsPending = 0; // 召喚の発動の後、まだ盤面に現れていない仮身の数
  private appears: Record<string, number> = {}; // 出現を始めた動きの時刻（ユニットごと）
  // 「立ち位置の入れ替え」直前に描いたマスと陣営（ユニットごと）、隊列交代を発動した陣営、滑りの始まり（実時刻）と元のマスまでの距離
  private cells: Record<string, number> = {};
  private sides: Record<string, Side> = {};
  private swapSides = new Set<Side>();
  private departures: Record<number, number> = {}; // 「倒れた者の後への前進」倒れた仮身のマス → 消え終わる実時間
  private slides: Record<string, { readonly start: number; readonly from: number; readonly front: boolean; readonly follows?: boolean }> = {}; // from は画素（ドット）
  private touched = 0; // 契機と一回の動きが立ち絵に触れた回数（stillKey）
  private hitStopping = false; // 「止めと揺れ」盤面の描画を止めている間

  // onPoseChange は最短の表示の段が替わる時刻に呼ぶ。静止中は画面が組み直されないため、入口が描き直す。
  // swingFramesOf は、ユニットがその構えで示す中割りのコマの数（[M-DATA-ASSETMASTER]［構えの選択］「中割り」）。
  // downFigureOf は、消滅猶予状態へ移ったユニットが示す倒れの画（同「倒れの画」）。マスターでない、または実体が無ければ Null。
  // figureUrlOf は、ユニットがその構えで示す立ち絵の参照先（「決着の一打」で、止めた盤面の画を替えるのに用いる）。Null は基準の画。
  // riseFramesOf は、ユニットが示すやられの起き上がりのコマの数（同「やられの動き」）。
  // returnFramesOf は、ユニットがその構えの振り抜きの画で示す戻りのコマの数（同「戻り」）。
  constructor(
    private readonly ghostLayer: HTMLElement,
    private readonly simplify: () => boolean,
    private readonly onPoseChange: () => void = () => undefined,
    private readonly now: () => number = () => performance.now(),
    private readonly swingFramesOf: (unitId: string, pose: AssetPose) => number = () => 0,
    private readonly downFigureOf: (unitId: string) => DownedFigure | null = () => null,
    private readonly figureUrlOf: (unitId: string, pose: StancePose | null) => string | null = () => null,
    private readonly riseFramesOf: (unitId: string) => number = () => 0,
    private readonly returnFramesOf: (unitId: string, pose: AssetPose) => number = () => 0,
    // 発動したアクションが示す構え（大振りは HEAVY：[M-DATA-ASSETMASTER]［構えの選択］「大振り」）
    private readonly actionPoseOf: (classId: string, flags: SysFlags) => AssetPose | null = (_, flags) => poseOfFlags(flags),
    private readonly isRushOf: (classId: string, flags: SysFlags) => boolean = () => false,
    // 大振りを基とし、打ち据えない手として心気の構えで示すアクション（「打ち据えない手の示し方」：止めと揺れだけを残す）
    private readonly isUnstruckHeavyOf: (classId: string, flags: SysFlags) => boolean = () => false,
  ) {
    this.motionResumedAt = this.now();
  }

  // 一回の動きの時計の時刻（ms）。
  private motionNow(): number {
    return this.motionClock + (this.motionResumedAt === null ? 0 : this.now() - this.motionResumedAt);
  }

  // 動きの時計の時刻 at に run を行う。止めの間は予約だけ覚え、明けたときに実時間で予約する。
  private schedule(at: number, run: () => void): void {
    const deadline: { at: number; run: () => void; timer: ReturnType<typeof setTimeout> | null } = { at, run, timer: null };
    this.deadlines.push(deadline);
    this.arm(deadline);
  }

  private arm(deadline: { at: number; run: () => void; timer: ReturnType<typeof setTimeout> | null }): void {
    if (this.motionResumedAt === null) {
      return;
    }
    deadline.timer = setTimeout(
      () => {
        this.deadlines = this.deadlines.filter((candidate) => candidate !== deadline);
        deadline.run();
      },
      Math.max(0, deadline.at - this.motionNow()),
    );
  }

  // 「倒れた者の後への前進」「止めとの関係」仮身のほどけが止まっていた長さだけ、待っている者の歩き出しも遅らせる。
  private postponeAdvance(stoppedAt: number): void {
    const length = this.now() - stoppedAt;
    for (const [cell, at] of Object.entries(this.departures)) {
      if (at > stoppedAt) {
        this.departures[Number(cell)] = at + length;
      }
    }
    for (const [unitId, slide] of Object.entries(this.slides)) {
      if (slide.follows === true && slide.start > stoppedAt) {
        this.slides[unitId] = { ...slide, start: slide.start + length };
      }
    }
  }

  // 「止めと揺れ」の止めの間は、一回の動きの時計を止める。
  private applyMotionStop(): void {
    const stopped = this.hitStopping;
    if (stopped && this.motionResumedAt !== null) {
      this.motionClock = this.motionNow();
      this.motionResumedAt = null;
      this.stoppedAt = this.now();
      // 「画の最短の表示」でステートより遅れて示している画（先の表示・中割り・最短の振り抜き）は、止めの間もそのまま順に示し、
      // ステートから定まる姿に達した時点で止める（figurePose）。コマが替わる時刻ごとに実時間で描き直させる。
      for (const hold of Object.values(this.holds)) {
        const swingStart = swingStartOf(hold);
        const changes = [...Array.from({ length: hold.swing + 1 }, (_, frame) => swingStart + frame * SWING_FRAME_MS), holdEndOf(hold)];
        for (const at of changes.filter((candidate) => candidate > this.motionClock)) {
          this.catchUpTimers.push(setTimeout(this.onPoseChange, at - this.motionClock));
        }
      }
      for (const tail of Object.values(this.tails)) {
        for (let index = 1; index <= tail.count; index += 1) {
          const at = tail.start + (index * RETURN_TAIL_MS) / tail.count;
          if (at > this.motionClock) {
            this.catchUpTimers.push(setTimeout(this.onPoseChange, at - this.motionClock));
          }
        }
      }
      for (const deadline of this.deadlines) {
        if (deadline.timer !== null) {
          clearTimeout(deadline.timer);
          deadline.timer = null;
        }
      }
      this.ghosts.forEach((ghost) => ghost.pause());
    } else if (!stopped && this.motionResumedAt === null) {
      this.postponeAdvance(this.stoppedAt ?? this.now());
      // 止めの間に追いつく途中だった最短の表示は、止めの間に進めた分だけ始まりを早め、続きから流す
      const caughtUp = this.stoppedAt === null ? 0 : this.now() - this.stoppedAt;
      for (const [unitId, hold] of Object.entries(this.holds)) {
        this.holds[unitId] = { ...hold, start: hold.start - caughtUp };
      }
      for (const tail of Object.values(this.tails)) {
        tail.start -= caughtUp;
      }
      this.clearCatchUp();
      this.motionResumedAt = this.now();
      this.deadlines.forEach((deadline) => this.arm(deadline));
      this.ghosts.forEach((ghost) => ghost.play());
    }
  }

  private clearCatchUp(): void {
    this.catchUpTimers.forEach((timer) => clearTimeout(timer));
    this.catchUpTimers = [];
    this.stoppedAt = null;
  }

  // 最短の表示（FOLLOW の表示）を測る時刻。止めの間も、ステートの姿に追いつくまで実時間で進める。
  private followNow(): number {
    return this.stoppedAt === null ? this.motionNow() : this.motionClock + (this.now() - this.stoppedAt);
  }

  // 「静止中」思考中の呼吸を止め、動き始めたら同じ位相から続ける。
  setStopped(stopped: boolean): void {
    const now = this.now();
    if (stopped && this.resumedAt !== null) {
      this.clock += now - this.resumedAt;
      this.resumedAt = null;
    } else if (!stopped && this.resumedAt === null) {
      this.resumedAt = now;
    }
  }

  private phase(): number {
    return this.clock + (this.resumedAt === null ? 0 : this.now() - this.resumedAt);
  }

  // 「思考中」の呼吸。立ち絵を腰の高さで上下に分け、上の側の写しだけを持ち上げる（splitUpper）。
  private breathe(shot: HTMLElement, unitId: string): void {
    const upper = splitUpper(shot, BREATH);
    if (upper === null) {
      return;
    }
    const breath = breathOf(unitId); // 「呼吸のずれ」
    const animation = upper.animate(
      [
        { transform: 'translateY(0px)', easing: STEP_EASING(1) },
        { transform: `translateY(${px(-BREATH)})`, offset: 0.5, easing: STEP_EASING(1) },
        { transform: 'translateY(0px)' },
      ],
      { duration: breath.periodMs, iterations: Infinity },
    );
    animation.currentTime = this.phase() + breath.offsetMs;
    if (this.resumedAt === null) {
      animation.pause();
    }
  }

  // [M-DATA-AUDIO-CUE] 発火契機。発動は系統の向きの動き（武技は踏み込みと上の側の沈み、体勢は沈み、心気は持ち上げ）、命中は被弾、消滅猶予への遷移は薄れて消える残像とする。
  // スタン中断は発動の契機を伴わないため、踏み込みを行わない（「スタン中断」）。
  // 倒れの画を持つマスターは、薄れさせずに倒れの画へ替える（「倒れの画」。演出の簡略化でも行う）。
  cue(cue: BattleCue): void {
    this.touched += 1;
    if (cue.kind === 'VALUE_SET' && cue.key === 'AP' && cue.after > 0) {
      this.raises[cue.unitId] = this.now(); // [M-UI-HUD]「防壁の殻」「張る動き」体勢の展開
    }
    if (cue.kind === 'AP_DECAY' || cue.kind === 'VALUE_SET') {
      return; // 減衰・上書きは名札の値の変化で示す（[M-UI-HUD]「値の変化の示し方」）
    }
    if (cue.kind === 'UNIT_DESTROY') {
      const down = this.downFigureOf(cue.unitId);
      const wait = this.strikeDelay(cue.unitId);
      const reel = this.wounds.has(cue.unitId) ? this.staggerUrlOf(cue.unitId) : null; // 「打たれて倒れたとき」
      if (down === null) {
        this.departures[cue.posIdx] = this.now() + wait + (this.simplify() ? FADE_MS : UNRAVEL_MS);
      }
      if (down === null && wait > 0) {
        this.strikeOut(cue.unitId, wait, reel); // 「武技の打撃の時点」それまでは直前の姿で立たせておく
      } else if (down === null) {
        this.fadeOut(cue.unitId, reel);
      } else {
        this.fall(cue.unitId, cue.posIdx, down);
      }
      return;
    }
    if (cue.kind === 'HIT' && (cue.dmgHp ?? 0) > 0) {
      this.wounds.add(cue.unitId);
    }
    const swaps = cue.kind === 'ACTION_TRIGGER' && hasFlag(cue.sysFlags, 'FLAG_SWAP');
    if (!swaps && (this.appears[cue.unitId] ?? 0) > this.motionNow()) {
      delete this.appears[cue.unitId]; // 「召喚による置き換え」「待たないもの」
      this.schedule(this.motionNow(), this.onPoseChange);
    }
    const slide = this.slides[cue.unitId];
    if (slide !== undefined && slide.start > this.now()) {
      this.slides[cue.unitId] = { ...slide, start: this.now() }; // 「倒れた者の後への前進」「待たないとき」
      this.schedule(this.motionNow(), this.onPoseChange);
    }
    if (cue.kind === 'MISS') {
      const wait = this.impactDelay(cue.classId); // 「武技の打撃の時点」受け止めの光も得物が届く時点から
      this.blocks[cue.unitId] = this.now() + wait; // [M-UI-HUD]「防壁の殻」「受け止めの光」
      if (cue.posIdx >= 2 && cue.atk !== undefined && cue.defense !== undefined) {
        this.reasons[cue.unitId] = { start: this.now() + wait, atk: cue.atk, defense: cue.defense }; // 「防がれた理由」敵が受け止めたときに限る
      }
      if (wait > 0) {
        this.schedule(this.motionNow() + wait + TIMER_SLACK_MS, this.onPoseChange);
      }
      return;
    }
    if (cue.kind === 'ACTION_TRIGGER' && hasFlag(cue.sysFlags, 'FLAG_SWAP')) {
      const side = this.sides[cue.unitId];
      if (side !== undefined) {
        this.swapSides.add(side); // 「立ち位置の入れ替え」「繋がりの糸」次に入れ替わる両者を糸で結ぶ
      }
    }
    if (cue.kind === 'ACTION_TRIGGER' && hasFlag(cue.sysFlags, 'FLAG_SUMMON')) {
      this.summonsPending += 1; // 「仮身の結びとほどけ」「出現の契機」次に盤面へ加わる仮身を結ぶ
      const old = this.replacedBy(null, this.sides[cue.unitId]);
      const cell = old === null ? undefined : this.cells[old];
      if (cell !== undefined && !this.simplify()) {
        this.departures[cell] = this.now() + REPLACE_MS; // 「術者の移動」前の仮身のマスへ移る術者は、消え終わる時点に着く
      }
    }
    // 構え・やられの画への替えは系統とスタン中断の提示であり、簡略化でも行う
    const pose = this.actionPoseOf(cue.classId, cue.sysFlags);
    // 「武技の打撃の時点」武技の構えで示す手（急襲を含み、拍止めを除く）。大振りの時点は「大振りの重さ」による
    const swung = pose === 'MARTIAL' && cue.classId !== ROOT_COUNTER_ID;
    const reactAt = cue.kind === 'HIT' && (swung || pose === 'HEAVY') ? Math.max(this.motionNow(), this.impacts[cue.classId] ?? 0) : this.motionNow();
    let heavy: HeavyStrike | undefined;
    if (cue.kind === 'ACTION_TRIGGER') {
      const hold = this.holdFollow(cue.unitId, pose);
      if (pose === 'HEAVY' && hold !== null) {
        heavy = heavyStrikeOf(hold);
        this.impacts[cue.classId] = hold.start + heavy.impact;
        this.schedule(hold.start + heavy.impact, () => this.dust(cue.unitId));
      } else if (swung && hold !== null) {
        this.impacts[cue.classId] = strikeAtOf(hold);
      }
    } else {
      if (reactAt > this.motionNow()) {
        this.awaitStrike(cue.unitId, reactAt);
      }
      if (cue.stunnedState !== undefined) {
        // 「被弾のやられ」画を替えるのはスタンが効いたときに限り、先の発動の表示を除く。中断のやられはステートから定まる
        delete this.holds[cue.unitId];
        delete this.reels[cue.unitId];
        this.lapse(cue.unitId, reactAt); // 「思考を失ったときのやられ」「やられの最短の表示」
      }
      // 「止めと揺れ」大振りが命中したときは、打撃の時点に盤面を止めて揺らす（回避では行わない）
      const impact = pose === 'HEAVY' ? this.impacts[cue.classId] : undefined;
      if (impact !== undefined) {
        // 終の一拍は大振りの構えで示し、打撃の時点の止めを根源の手の長さで1回だけ行う（「根源の手の示し方」）
        const stopMs = cue.classId === ROOT_MARTIAL_ID ? ROOT_HIT_STOP_MS : HIT_STOP_MS;
        // 止めは反応が現れてから掛ける。時計が打撃の時点の手前で止まると、赤みとやられが止めの間に現れないため
        this.schedule(Math.max(impact, this.motionNow()) + TIMER_SLACK_MS, () => this.hitStop(stopMs));
      } else if (cue.kind === 'HIT' && cue.classId === ROOT_MARTIAL_ID) {
        this.hitStop(ROOT_HIT_STOP_MS); // 打撃の時点を求められなかったときは、命中の時点に止める
      } else if (cue.kind === 'HIT' && this.isUnstruckHeavyOf(cue.classId, cue.sysFlags)) {
        this.hitStop(); // 「打ち据えない手の示し方」心気の構えで示す大振りは、命中の時点に止めて揺らす
      }
      if (cue.kind === 'HIT' && cue.stunned === true) {
        // 「命中の示し方」「スタン」大振りと武技は打撃の時点に合わせる
        this.schedule(Math.max(impact ?? 0, reactAt), () => this.stunJolt(cue.unitId));
      }
    }
    if (cue.kind === 'ACTION_TRIGGER' && isSpecialClass(cue.classId)) {
      this.specialFlash(cue.unitId); // 「特殊の示し方」発動の灯り（演出の簡略化でも行う）
    }
    // 「根源の手の示し方」（色抜き・暗転は演出の簡略化でも行う）
    if (cue.kind === 'ACTION_TRIGGER' && cue.classId === ROOT_MARTIAL_ID) {
      this.rootDim(cue.unitId);
    }
    if (cue.kind === 'HIT' && cue.classId === ROOT_COUNTER_ID) {
      this.rootFreeze(cue.unitId);
    }
    if (cue.kind === 'ACTION_TRIGGER' && this.simplify()) {
      return; // 演出の簡略化では踏み込まない
    }
    const rush = cue.kind === 'ACTION_TRIGGER' && this.isRushOf(cue.classId, cue.sysFlags);
    if (rush) {
      this.rushes[cue.unitId] = { start: this.motionNow(), backFrom: null, last: RUSH_STEP };
    }
    const kind: ShotKind = cue.kind === 'ACTION_TRIGGER' ? 'LUNGE' : 'HIT';
    const now = this.motionNow();
    // 打撃の時点を待つ被弾は始まりを先に置く（経過が負の間は動きが現れない）
    const start = cue.kind === 'HIT' ? reactAt : now;
    const live = (this.shots[cue.unitId] ?? []).filter((shot) => now - shot.start < shotMs(shot));
    const thrust: Thrust = cue.kind === 'ACTION_TRIGGER' ? thrustOf(pose) : 'FORWARD';
    const entry: Shot = heavy !== undefined ? { kind, start, thrust, heavy } : rush ? { kind, start, thrust, rush } : { kind, start, thrust };
    this.shots[cue.unitId] = [...live, entry];
  }

  // 「大振りの重さ」「土煙」打撃の時点に、立ち絵の不透明な範囲の向きの側の端から DUST_GAP 先の足元の高さに、灰色の粒を
  // 地面に沿って左右と斜め上へ散らし、DUST_MS で薄れさせる。命中・回避によらず出す。演出の簡略化では散らさずにその場で薄れさせる。
  private dust(unitId: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    const pose = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"]`);
    const shot = pose?.querySelector<HTMLElement>('.shot') ?? null;
    const image = shot?.querySelector<HTMLImageElement>('img.figure-img') ?? null;
    if (pose === null || shot === null || image === null || typeof this.ghostLayer.animate !== 'function') {
      return;
    }
    const side: Side = pose.dataset.side === 'MINE' ? 'MINE' : 'FOE';
    const facing = facingOf(side);
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const rect = image.getBoundingClientRect();
    const reach = figureReachOf(image.dataset.figureWant ?? image.getAttribute('src'), side, false) ?? 0;
    const centerX = (rect.left + rect.width / 2 - layer.left) / scale;
    const x = centerX + facing * (reach + DUST_GAP) * FIGURE_PIXEL;
    const y = (rect.bottom - layer.top) / scale;
    const simplify = this.simplify();
    for (const [index, [vx, vy]] of DUST_SPREAD.entries()) {
      const grain = document.createElement('div');
      grain.className = `dust-grain${index % 2 === 0 ? '' : ' dust-grain-light'}`;
      grain.style.left = `${x}px`;
      grain.style.top = `${y - FIGURE_PIXEL}px`;
      this.ghostLayer.append(grain);
      const to = simplify ? 'translate(0px, 0px)' : `translate(${vx * facing * FIGURE_PIXEL}px, ${vy * FIGURE_PIXEL}px)`;
      const animation = grain.animate(
        [
          { transform: 'translate(0px, 0px)', opacity: 1 },
          { transform: to, opacity: 0 },
        ],
        { duration: DUST_MS, easing: 'ease-out', fill: 'forwards' },
      );
      this.ghosts.add(animation);
      if (this.motionResumedAt === null) {
        animation.pause();
      }
      animation.addEventListener('finish', () => {
        this.ghosts.delete(animation);
        grain.remove();
      });
    }
  }

  // 「特殊の示し方」発動の時点に輪郭の光を特殊の色で SPECIAL_FLASH まで灯し、SPECIAL_FLASH_MS で薄れさせる。一回の動きとして扱う。
  private specialFlash(unitId: string): void {
    this.touched += 1;
    if (typeof document === 'undefined') {
      return;
    }
    const shot = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"] .shot`);
    if (shot === null || !canAnimate(shot)) {
      return;
    }
    const glow = (strength: number): string => `drop-shadow(0 0 ${px(strength * 10)} rgba(${SPECIAL_GLOW_RGB}, ${strength * 0.9}))`;
    const flash = shot.animate([{ filter: glow(SPECIAL_FLASH) }, { filter: glow(0) }], { duration: SPECIAL_FLASH_MS, easing: 'ease-out' });
    this.ghosts.add(flash);
    if (this.motionResumedAt === null) {
      flash.pause();
    }
    flash.addEventListener('finish', () => this.ghosts.delete(flash));
  }

  // 「武技の打撃の時点」対象の反応を at まで待たせ、その間は命中の直前に描いていた画を保つ。先に待つ命中があれば早い方に従う。
  private awaitStrike(unitId: string, at: number): void {
    const waiting = this.struck[unitId];
    if (waiting !== undefined && waiting.at > this.motionNow()) {
      return;
    }
    this.struck[unitId] = { at, shown: this.shown[unitId] ?? null };
    this.schedule(at + TIMER_SLACK_MS, this.onPoseChange);
  }

  // 「武技の打撃の時点」そのユニットが反応を示し始めるまでの残りの実時間（ms）。待たないときは 0。
  // 命中・砕ける・消滅の音を同じだけ待たせるのにも用いる（[M-DATA-AUDIO-CUE]）。
  strikeDelay(unitId: string): number {
    return Math.max(0, (this.struck[unitId]?.at ?? 0) - this.motionNow());
  }

  // 「命中の示し方」大振りと武技の打撃の時点までの実時間（ミリ秒）。打撃の時点を持たない手は 0。
  impactDelay(classId: string): number {
    const impact = this.impacts[classId];
    return impact === undefined ? 0 : Math.max(0, impact - this.motionNow());
  }

  // 「命中の示し方」「スタン」対象の人物を左右に一瞬ぐらつかせる。演出の簡略化では行わない。
  private stunJolt(unitId: string): void {
    this.touched += 1;
    if (this.simplify() || typeof document === 'undefined') {
      return;
    }
    const pose = document.querySelector<HTMLElement>(`.board .pose[data-unit-id="${unitId}"]`);
    if (pose === null || typeof pose.animate !== 'function') {
      return;
    }
    const jolt = pose.animate(
      [
        { translate: '0px 0px' },
        { translate: `${px(STUN_JOLT)} 0px`, offset: 0.25 },
        { translate: `${px(-STUN_JOLT)} 0px`, offset: 0.6 },
        { translate: '0px 0px' },
      ],
      { duration: STUN_JOLT_MS, easing: STEP_EASING(4) },
    );
    this.ghosts.add(jolt);
    if (this.motionResumedAt === null) {
      jolt.pause();
    }
    jolt.addEventListener('finish', () => this.ghosts.delete(jolt));
  }

  // 「大振りの重さ」「止めと揺れ」盤面の描画を HIT_STOP_MS 止め、その後に盤面の人物を上下に SHAKE 画素、SHAKE_MS 揺らす。
  // 止めは一回の動きの時計を止めて行い、ステップの歩進を待たせない。演出の簡略化では揺らさない（止めは行う）。
  private hitStop(stopMs: number = HIT_STOP_MS): void {
    this.hitStopping = true;
    this.applyMotionStop();
    setTimeout(() => {
      this.hitStopping = false;
      this.touched += 1;
      this.applyMotionStop();
      this.onPoseChange();
      if (this.simplify() || typeof document === 'undefined') {
        return;
      }
      // 人物（各マスの .pose）だけを揺らし、名札・構えの表示・アクションリストは揺らさない。
      // .pose の transform（左右の位置）と .shot の一回の動きを上書きしないよう、translate の性質で揺らす。
      for (const pose of document.querySelectorAll<HTMLElement>('.board .pose')) {
        if (typeof pose.animate !== 'function') {
          continue;
        }
        const shake = pose.animate(
          [
            { translate: '0px 0px' },
            { translate: `0px ${px(SHAKE)}`, offset: 0.25 },
            { translate: `0px ${px(-SHAKE)}`, offset: 0.5 },
            { translate: `0px ${px(SHAKE / 2)}`, offset: 0.75 },
            { translate: '0px 0px' },
          ],
          { duration: SHAKE_MS, easing: STEP_EASING(4) },
        );
        // 一回の動きとして、「止めと揺れ」の止めの間は途中で止める
        this.ghosts.add(shake);
        if (this.motionResumedAt === null) {
          shake.pause();
        }
        shake.addEventListener('finish', () => this.ghosts.delete(shake));
      }
    }, stopMs);
  }

  // 「根源の手の示し方」一つの要素の filter を一回の動きとして変える（「止めと揺れ」の止めの間は途中で止める）。
  private filterPulse(node: HTMLElement, keyframes: Keyframe[], duration: number): void {
    this.touched += 1;
    if (typeof node.animate !== 'function') {
      return;
    }
    const pulse = node.animate(keyframes, { duration, easing: 'linear' });
    this.ghosts.add(pulse);
    if (this.motionResumedAt === null) {
      pulse.pause();
    }
    pulse.addEventListener('finish', () => this.ghosts.delete(pulse));
  }

  // 「拍止め」対象の人物の色を一瞬抜いて止める。人物の .pose は自前の filter を持つため、子の .shot に掛ける。
  private rootFreeze(unitId: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    const shot = document.querySelector<HTMLElement>(`.board .pose[data-unit-id="${unitId}"] .shot`);
    if (shot === null) {
      return;
    }
    const drained = 'grayscale(1) brightness(1.5)';
    this.filterPulse(shot, [{ filter: drained }, { filter: drained, offset: 0.7 }, { filter: 'none' }], ROOT_COUNTER_FREEZE_MS);
  }

  // 「終の一拍」戦域の背景と打つ者の味方の人物を暗くし、打つ者と相手の陣を残す。
  private rootDim(unitId: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    const side = this.sides[unitId];
    const dim = `brightness(${ROOT_MARTIAL_DIM})`;
    const frames: Keyframe[] = [{ filter: 'none' }, { filter: dim, offset: 0.15 }, { filter: dim, offset: 0.75 }, { filter: 'none' }];
    const targets: HTMLElement[] = [];
    const background = document.querySelector<HTMLElement>('.field-bg');
    if (background !== null) {
      targets.push(background);
    }
    for (const pose of document.querySelectorAll<HTMLElement>('.board .pose')) {
      const id = pose.dataset.unitId;
      if (id === undefined || id === unitId || side === undefined || this.sides[id] !== side) {
        continue;
      }
      const shot = pose.querySelector<HTMLElement>('.shot');
      if (shot !== null) {
        targets.push(shot);
      }
    }
    for (const node of targets) {
      this.filterPulse(node, frames, ROOT_MARTIAL_DIM_MS);
    }
  }

  // 「画の最短の表示」発動の時点を記録し、段が替わる時刻に描き直しを求める。系統の無い発動は先の表示を除く。
  // 中割りは動きであるため、演出の簡略化では示さない。
  private holdFollow(unitId: string, pose: AssetPose | null): PoseHold | null {
    if (pose === null) {
      delete this.holds[unitId];
      delete this.reels[unitId];
      return null;
    }
    delete this.struck[unitId]; // 「武技の打撃の時点」待つ間に自ら発動したときは、待たずに発動の動きへ替える
    const start = this.motionNow();
    const flash = !isStartupPose(this.shown[unitId] ?? null);
    const swing = this.simplify() ? 0 : this.swingFramesOf(unitId, pose);
    const hold = { pose, start, flash, swing };
    this.holds[unitId] = hold;
    const swingStart = swingStartOf(hold);
    for (let frame = 0; frame <= swing; frame += 1) {
      const at = swingStart + frame * SWING_FRAME_MS;
      if (at > start) {
        this.schedule(at, this.onPoseChange);
      }
    }
    this.schedule(holdEndOf(hold), this.onPoseChange);
    this.reels[unitId] = this.reelOf(unitId, hold);
    return hold;
  }

  // 「決着の一打」最短の表示の各段（構えの画の先の表示・中割り・振り抜き）の画を、発動の時点のステートで定める。
  private reelOf(unitId: string, hold: PoseHold): ReelFrame[] {
    const swingStart = swingStartOf(hold);
    const stages: [number, StancePose][] = [
      ...(hold.flash ? [[hold.start, { pose: hold.pose, phase: 'STARTUP' }] as [number, StancePose]] : []),
      ...Array.from({ length: hold.swing }, (_, index): [number, StancePose] => [
        swingStart + index * SWING_FRAME_MS,
        { pose: hold.pose, phase: 'SWING', frame: index + 1 },
      ]),
      [swingStart + hold.swing * SWING_FRAME_MS, { pose: hold.pose, phase: 'FOLLOW' }],
    ];
    // [M-UI-HUD]【立ち絵の動き】「勝利」振り抜きの画の最短の表示を終えたら、戻りのコマを RETURN_TAIL_MS で等分して流し、
    // 基準の画へ戻す（「戻りのコマ」の流し方と同じ）。演出の簡略化では戻りのコマを示さず、基準の画へ替える。
    const end = holdEndOf(hold);
    const returns = this.simplify() ? 0 : this.returnFramesOf(unitId, hold.pose);
    const tail: [number, StancePose | null][] = [
      ...Array.from({ length: returns }, (_, index): [number, StancePose] => [
        end + (index * RETURN_TAIL_MS) / returns,
        { pose: hold.pose, phase: 'RETURN', frame: index + 1 },
      ]),
      [returns === 0 ? end : end + RETURN_TAIL_MS, null],
    ];
    return [...stages, ...tail].flatMap(([at, stance]) => {
      const url = this.figureUrlOf(unitId, stance);
      return url === null ? [] : [{ at, url }];
    });
  }

  // 「決着の一打」勝利の決着で止めた盤面（決着の直前に描いた盤面）に、決着のステップの発動の動きを決着の時点から再生する。
  // 立ち絵は発動の時点に定めた画で替え、系統の向きの動きを掛ける。返すのは、動きが終わるまでの残りの実時間（ms）。
  playFrozen(): number {
    const now = this.motionNow();
    let remaining = 0;
    for (const [unitId, hold] of Object.entries(this.holds)) {
      const reel = this.reels[unitId];
      // 戻りのコマを流し終えて基準の画へ戻るまでを、動きの終わりとする（「勝利」）
      const reelEnd = Math.max(holdEndOf(hold), reel?.at(-1)?.at ?? 0);
      if (reel === undefined || now >= reelEnd) {
        continue;
      }
      remaining = Math.max(remaining, reelEnd - now);
      if (typeof document !== 'undefined' && this.standIns[unitId] === undefined) {
        this.replay(unitId, reel, now); // 描画環境を持たない場合（検査環境など）は残りの時間だけを返す
      }
    }
    return remaining;
  }

  // [S-LOOK-SEIN]「抜刀と納刀」勝利の決着で止めた盤面の立ち絵の動きを解き、画を替えられる立ち絵を返す（描かれていなければ空）。
  frozenFigures(unitId: string): readonly HTMLImageElement[] {
    const pose = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"]`);
    const shot = pose?.querySelector<HTMLElement>('.shot') ?? null;
    if (pose === null || shot === null) {
      return [];
    }
    this.settle(pose, shot);
    return [...shot.querySelectorAll<HTMLImageElement>('img.figure-img')];
  }

  // 呼吸の写しを除き、溜めの光と明るさを解いて、一枚の立ち絵に戻す。
  private settle(pose: HTMLElement, shot: HTMLElement): void {
    this.touched += 1;
    for (const node of [pose, shot, ...shot.querySelectorAll<HTMLElement>('*')]) {
      if (typeof node.getAnimations === 'function') {
        node.getAnimations().forEach((animation) => animation.cancel());
      }
    }
    shot.querySelectorAll('.breath-upper').forEach((node) => node.remove());
    shot.querySelectorAll('.breath-lower').forEach((node) => node.classList.remove('breath-lower'));
    shot.classList.remove('breathing');
    applyStill(pose);
    shot.style.removeProperty('--seam');
    delete shot.dataset.seam;
  }

  // 「決着の一打」描かれている立ち絵に、発動の時点に定めた画と系統の向きの動きを、いまの時点から終わりまで掛ける。
  private replay(unitId: string, reel: readonly ReelFrame[], now: number): void {
    const pose = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"]`);
    const shot = pose?.querySelector<HTMLElement>('.shot') ?? null;
    if (pose === null || shot === null) {
      return;
    }
    this.settle(pose, shot);
    // 体勢・心気の動きで上下に分けた写しも同じ画へ替えるため、替える時点の画をすべて替える
    const swap = (url: string): void =>
      shot.querySelectorAll<HTMLImageElement>('img.figure-img').forEach((image) => setFigureSource(image, url));
    const past = reel.filter((frame) => frame.at <= now).at(-1);
    if (past !== undefined) {
      swap(past.url);
    }
    for (const frame of reel.filter((candidate) => candidate.at > now)) {
      this.frozenTimers.push(window.setTimeout(() => swap(frame.url), frame.at - now));
    }
    if (canAnimate(shot)) {
      for (const entry of this.shots[unitId] ?? []) {
        const elapsed = now - entry.start;
        if (entry.kind === 'LUNGE' && elapsed < shotMs(entry)) {
          playShot(shot, pose.dataset.side === 'MINE' ? 'MINE' : 'FOE', entry, elapsed, false, false);
        }
      }
    }
  }

  // 「思考を失ったときのやられ」起き上がりのコマは動きであるため、演出の簡略化では示さない。
  private lapse(unitId: string, start: number): void {
    const rise = this.simplify() ? 0 : this.riseFramesOf(unitId);
    this.lapses[unitId] = { start, rise };
    delete this.tails[unitId];
    for (let index = 1; index <= rise + 1; index += 1) {
      this.schedule(start + (index * LAPSE_MS) / (rise + 1), this.onPoseChange);
    }
  }

  // 「やられの最短の表示」発生中へ移っても示し切り、次の手が発動すれば（発動の表示がある）直ちにやめる。
  // スタン中断による硬直の間（pose がやられ）は、硬直の進捗から定まるコマより先へは進めない。
  private lapsePose(unitId: string, current: StancePose | null, pose: StancePose | null): StancePose | null {
    const lapse = this.lapses[unitId];
    if (lapse === undefined) {
      return null;
    }
    const timed = this.holds[unitId] === undefined ? lapsePoseOf(this.motionNow() - lapse.start, lapse.rise) : null;
    if (timed === null) {
      delete this.lapses[unitId];
      return null;
    }
    return current?.pose === 'STAGGER' && (pose?.frame ?? 0) < (timed.frame ?? 0) ? pose : timed;
  }

  // ステートから定めた構え（current）に契機の表示を重ねた、いま描く構え。描いた構えを覚える。
  // recoveryProgress は硬直の進捗（硬直中でなければ Null）。起き上がりのコマを硬直の後半に示すのに用いる。
  figurePose(unitId: string, current: StancePose | null, recoveryProgress: number | null = null): StancePose | null {
    // 起き上がりのコマ・戻りのコマは動きであるため、演出の簡略化では示さない
    const late = this.simplify() || recoveryProgress === null;
    const rise = late ? 0 : this.riseFramesOf(unitId);
    const returns = late || current?.phase !== 'FOLLOW' ? 0 : this.returnFramesOf(unitId, current.pose);
    const view = { progress: recoveryProgress, frames: rise, returns };
    const waiting = this.struck[unitId];
    if (waiting !== undefined && this.holds[unitId] === undefined && this.motionNow() < waiting.at) {
      return waiting.shown; // 「武技の打撃の時点」相手の得物が前へ出るまで、命中の直前の画を保つ
    }
    const hold = this.holds[unitId] ?? null;
    const pose = heldPoseOf(current, hold, this.followNow(), view);
    // 止めの間、最短の表示がステートから定まる姿に達したら、そこで止める（以後はステートの姿を示す）
    if (this.stoppedAt !== null && hold !== null && samePose(pose, heldPoseOf(current, null, this.motionNow(), view))) {
      delete this.holds[unitId];
    }
    const shown = this.lapsePose(unitId, current, pose) ?? this.returnTailPose(unitId, pose);
    this.shown[unitId] = shown;
    return shown;
  }

  // [M-UI-HUD]【立ち絵の動き】「戻りのコマ」硬直の明けた時点（基準の画へ戻る時点）で示していない戻りのコマが残っていれば、
  // 残りを合わせて RETURN_TAIL_MS で等分して順に示してから基準の画へ戻す。表示の間に基準の画以外の姿へ移れば直ちに替える。
  private returnTailPose(unitId: string, pose: StancePose | null): StancePose | null {
    const tail = this.tails[unitId];
    if (tail !== undefined) {
      const index = pose === null ? Math.floor(((this.followNow() - tail.start) * tail.count) / RETURN_TAIL_MS) : tail.count;
      if (index >= tail.count) {
        delete this.tails[unitId];
        return pose;
      }
      return { pose: tail.pose, phase: 'RETURN', frame: tail.from + index };
    }
    const previous = this.shown[unitId] ?? null;
    if (pose !== null || previous === null || (previous.phase !== 'FOLLOW' && previous.phase !== 'RETURN') || this.simplify()) {
      return pose;
    }
    const total = this.returnFramesOf(unitId, previous.pose);
    const from = previous.phase === 'RETURN' ? (previous.frame ?? 0) + 1 : 1;
    if (from > total) {
      return pose;
    }
    const start = this.followNow();
    const count = total - from + 1;
    this.tails[unitId] = { pose: previous.pose, start, from, count };
    for (let index = 1; index <= count; index += 1) {
      this.scheduleLag(start + (index * RETURN_TAIL_MS) / count);
    }
    return { pose: previous.pose, phase: 'RETURN', frame: from };
  }

  // 最短の表示（ステートより遅れて示す画）の描き直しを、時刻 at（followNow の時計）に予約する。
  private scheduleLag(at: number): void {
    if (this.stoppedAt === null) {
      this.schedule(at, this.onPoseChange);
    } else {
      this.catchUpTimers.push(setTimeout(this.onPoseChange, Math.max(0, at - this.followNow())));
    }
  }

  // 「倒れの画」撤去されたマスターのマスに置く倒れの画。無ければ Null。
  downedAt(posIdx: number): DownedFigure | null {
    return this.downed[posIdx] ?? null;
  }

  // 「崩れ落ち」そのマスにいま示す画。崩れ落ちを流している間はそのコマ、流し終えた後は倒れの画。倒れの画が無ければ Null。
  downedUrlAt(posIdx: number): string | null {
    const down = this.downed[posIdx];
    if (down === undefined) {
      return null;
    }
    const start = this.fallStarts[posIdx];
    if (start !== undefined && this.motionNow() < start) {
      return this.standing[posIdx] ?? down.url; // 「武技の打撃の時点」相手の得物が前へ出るまで立たせておく
    }
    const falls = down.falls ?? [];
    const frame = start === undefined ? null : fallFrameOf(this.motionNow() - start, falls.length);
    return frame === null ? down.url : (falls[frame] ?? down.url);
  }

  // その陣営に倒れの画を示しているマスターがいるか（勝利の決着で倒れた姿を示す間を置くかに用いる）。
  hasDowned(side: Side): boolean {
    return Object.values(this.downed).some((down) => down.side === side);
  }

  // 「武技の打撃の時点」倒れるマスターの崩れ落ちが始まるまでの残りの実時間（ms）。待たないときは 0。
  fallDelay(): number {
    return Math.max(0, ...Object.values(this.fallStarts).map((start) => start - this.motionNow()));
  }

  // バトルを離れるとき、およびアンドゥ・ロールバックで、残った動きと倒れの画を捨てる。
  // [M-UI-HUD]「防壁の殻」「受け止めの光」示している最中なら、始めてからの経過（ミリ秒）と簡略化の有無。描き直した殻で続きから光らせる。
  blockFlashOf(unitId: string): { readonly elapsedMs: number; readonly simplify: boolean } | null {
    return this.shellLightOf(this.blocks, unitId, BLOCK_FLASH_MS);
  }

  // [M-UI-HUD]「身を満たす気」光が届く高さと「増減の動き」の途中。光を示さないときは Null。
  // 初めて示すユニットと演出の簡略化では動かさない。動きの途中で替わったときは、その時点の高さから続ける。
  kiOf(unitId: string, ratio: number): KiFill | null {
    const to = kiLevelOf(ratio);
    const fill = this.fillOf(this.ki, unitId, to, false);
    return to === 0 && fill.elapsedMs >= KI_SHIFT_MS ? null : fill;
  }

  // [M-UI-HUD]「防壁の殻」「縮む動き」殻の高さと、減った後の動きの途中。殻が無く、縮み切ってもいるときは Null。
  // 増えたときは「張る動き」が示すため、直ちにいまの高さとする。
  wallFillOf(unitId: string, height: number): KiFill | null {
    const known = this.walls[unitId];
    if (known !== undefined && height < known.to && this.raises[unitId] === undefined && !this.simplify()) {
      this.breaks[unitId] = { start: this.now(), from: known.to, to: height }; // 「砕ける破片」
    }
    const fill = this.fillOf(this.walls, unitId, height, this.raises[unitId] !== undefined || (known !== undefined && height > known.to));
    return height === 0 && fill.elapsedMs >= KI_SHIFT_MS ? null : fill;
  }

  // [M-UI-HUD]「防壁の殻」「砕ける破片」失われた高さの範囲と、砕けてからの経過（ミリ秒）。
  wallBreakOf(unitId: string): { readonly from: number; readonly to: number; readonly elapsedMs: number } | null {
    const entry = this.breaks[unitId];
    const elapsedMs = entry === undefined ? WALL_BREAK_MS : this.now() - entry.start;
    if (entry === undefined || elapsedMs >= WALL_BREAK_MS) {
      delete this.breaks[unitId];
      return null;
    }
    return { from: entry.from, to: entry.to, elapsedMs };
  }

  // [M-UI-HUD]「受け止めの光」「防がれた理由」受け止めた攻撃力と防御力。示す間のほかは Null。
  blockReasonOf(unitId: string): { readonly atk: number; readonly defense: number; readonly elapsedMs: number } | null {
    const entry = this.reasons[unitId];
    if (entry === undefined) {
      return null;
    }
    const elapsedMs = this.now() - entry.start;
    if (elapsedMs >= BLOCK_REASON_MS) {
      delete this.reasons[unitId];
      return null;
    }
    return elapsedMs < 0 ? null : { atk: entry.atk, defense: entry.defense, elapsedMs };
  }

  private fillOf(store: Record<string, FillRecord>, unitId: string, to: number, snap: boolean): KiFill {
    const now = this.now();
    const known = store[unitId];
    if (known === undefined || snap) {
      store[unitId] = { from: to, to, at: now - KI_SHIFT_MS };
    } else if (known.to !== to) {
      const share = easeOut(Math.min((now - known.at) / KI_SHIFT_MS, 1));
      store[unitId] = { from: known.from + (known.to - known.from) * share, to, at: now };
    }
    const { from, at } = store[unitId];
    return { from, to, elapsedMs: this.simplify() ? KI_SHIFT_MS : Math.min(now - at, KI_SHIFT_MS) };
  }

  // [M-UI-HUD]「防壁の殻」「張る動き」体勢でAPを得てからの経過（ミリ秒）と簡略化の有無。描き直した殻で続きから伸ばす。
  wallRaiseOf(unitId: string): { readonly elapsedMs: number; readonly simplify: boolean } | null {
    return this.shellLightOf(this.raises, unitId, WALL_RAISE_MS);
  }

  private shellLightOf(starts: Record<string, number>, unitId: string, lengthMs: number): { readonly elapsedMs: number; readonly simplify: boolean } | null {
    const start = starts[unitId];
    if (start === undefined) {
      return null;
    }
    const elapsedMs = this.now() - start;
    if (elapsedMs < 0) {
      return null; // 「武技の打撃の時点」まだ得物が届いていない
    }
    if (elapsedMs >= lengthMs) {
      delete starts[unitId];
      return null;
    }
    return { elapsedMs, simplify: this.simplify() };
  }

  clear(): void {
    this.touched += 1;
    this.blocks = {};
    this.reasons = {};
    this.breaks = {};
    this.raises = {};
    this.ki = {};
    this.walls = {};
    this.frozenTimers.forEach((timer) => clearTimeout(timer));
    this.frozenTimers = [];
    Object.values(this.standIns).forEach((standIn) => standIn.remove());
    this.standIns = {};
    this.deadlines.forEach((deadline) => {
      if (deadline.timer !== null) {
        clearTimeout(deadline.timer);
      }
    });
    this.deadlines = [];
    this.catchUpTimers.forEach((timer) => clearTimeout(timer));
    this.catchUpTimers = [];
    this.fallStarts = {};
    this.reels = {};
    this.downed = {};
    this.shots = {};
    this.impacts = {};
    this.struck = {};
    this.wounds.clear();
    this.releases = {};
    this.standing = {};
    this.rushes = {};
    this.bodies = {};
    this.known = new Set();
    this.summonsPending = 0;
    this.appears = {};
    this.cells = {};
    this.sides = {};
    this.swapSides = new Set();
    this.slides = {};
    this.departures = {};
    this.holds = {};
    this.lapses = {};
    this.shown = {};
    this.tails = {};
  }

  // 動きの途中になく、組み直しても前の描画と同じ姿になる立ち絵の、姿を定める値をすべて並べた鍵。途中にあるときは Null。
  // 呼吸と溜めの力みは時計に揃えて回り続けるため、時計が止まる・動き出すときと間隔が替わるときだけ組み直せば足りる。
  // 契機が立ち絵に直に掛ける動き（touched）は、これまでどおり次の描画で組み直す。
  stillKey(plate: PlateView, ki: KiFill | null): string | null {
    const unitId = plate.unitId;
    const now = this.motionNow();
    if (
      (this.shots[unitId] ?? []).some((entry) => now - entry.start < shotMs(entry)) ||
      this.rushes[unitId] !== undefined ||
      this.slides[unitId] !== undefined ||
      this.appears[unitId] !== undefined ||
      this.cells[unitId] !== plate.posIdx ||
      !this.known.has(unitId) ||
      (ki !== null && ki.elapsedMs < KI_SHIFT_MS)
    ) {
      return null;
    }
    const running = plate.running;
    const simplify = this.simplify();
    const tension = running?.phase === 'STARTUP' && running.system === 'HEAVY' ? heavyTensionOf(progressOf(running.elapsed, running.required) ?? 0) : null;
    return JSON.stringify([
      this.touched,
      unitId,
      plate.posIdx,
      plate.side,
      plate.isCreature,
      plate.material,
      plate.figure,
      plate.standing,
      ki?.to ?? null,
      running === null,
      running?.muso === true,
      running?.special === true,
      poseOf(running, plate.side, simplify),
      tension === null ? null : trembleIntervalOf(tension),
      simplify,
      this.resumedAt === null,
      this.motionResumedAt === null,
    ]);
  }

  // 組み直しを省いた立ち絵についても、描き直しのたびに行う記録と予約の消化は行う。
  keep(plate: PlateView): void {
    this.releaseDue();
    this.wounds.delete(plate.unitId);
    this.sides[plate.unitId] = plate.side;
  }

  // 組み直した立ち絵の器へ、姿勢と動きを掛ける。器は .pose > .shot > 立ち絵 の入れ子とする。
  attach(pose: HTMLElement, plate: PlateView): void {
    const simplify = this.simplify();
    const target = poseOf(plate.running, plate.side, simplify);
    this.releaseDue();
    this.wounds.delete(plate.unitId);
    pose.dataset.unitId = plate.unitId;
    pose.dataset.side = plate.side;
    pose.style.setProperty('--pose-x', px(target.dx));
    pose.style.setProperty('--pose-glow', String(target.glow));
    pose.style.setProperty('--pose-bright', String(target.brightness));
    // 「無想の示し方」彩度は動きではなく種類の提示であるため、演出の簡略化でも落とす
    pose.style.setProperty('--pose-sat', String(plate.running?.muso === true ? MUSO_SATURATION : 1));
    // 「特殊の示し方」輪郭の光の色を特殊の色とする。色は種類の提示であるため、演出の簡略化でも行う
    if (plate.running?.special === true) {
      pose.style.setProperty('--glow-rgb', SPECIAL_GLOW_RGB);
    } else {
      pose.style.removeProperty('--glow-rgb');
    }

    const shot = pose.querySelector<HTMLElement>('.shot');
    if (shot === null || !canAnimate(shot)) {
      return;
    }
    if (plate.running === null && !simplify) {
      this.breathe(shot, plate.unitId);
    }
    // 「大振りの重さ」「溜めの力み」立ち絵を左右に震わせ、力みが深まるほど間隔を詰める。乱数を用いず進捗から定まる間隔でくり返す。
    // 演出の簡略化では震わせない。
    const running = plate.running;
    const tension = running?.phase === 'STARTUP' && running.system === 'HEAVY' ? heavyTensionOf(progressOf(running.elapsed, running.required) ?? 0) : null;
    if (tension !== null && !simplify) {
      const interval = trembleIntervalOf(tension);
      const shake = (dx: number): string => `translateX(${px(dx)})`;
      const tremble = shot.animate(
        [
          { transform: shake(0), easing: STEP_EASING(1) },
          { transform: shake(HEAVY_TREMBLE), offset: 0.25, easing: STEP_EASING(1) },
          { transform: shake(0), offset: 0.5, easing: STEP_EASING(1) },
          { transform: shake(-HEAVY_TREMBLE), offset: 0.75, easing: STEP_EASING(1) },
          { transform: shake(0) },
        ],
        { duration: interval * 4, iterations: Infinity, composite: 'add' },
      );
      tremble.currentTime = this.motionNow();
      if (this.motionResumedAt === null) {
        tremble.pause();
      }
    }
    // 「系統の向き」発生中の身構えの上下（大振り・体勢は持ち上げ、武技・心気は沈め）は、腰で分けた上の側だけに掛ける
    if (target.lift !== 0) {
      splitUpper(shot, Math.max(target.lift, 1))?.style.setProperty('translate', `0 ${px(-target.lift)}`);
    }
    this.placeRush(shot, plate, simplify);
    this.slide(pose, shot, plate, simplify);
    this.weave(pose, shot, plate, simplify);
    const now = this.motionNow();
    for (const entry of this.shots[plate.unitId] ?? []) {
      const elapsed = now - entry.start;
      if (elapsed < shotMs(entry)) {
        playShot(shot, plate.side, entry, elapsed, simplify, this.motionResumedAt === null);
      }
    }
  }

  // [M-UI-HUD]【立ち絵の動き】「急襲の示し方」発動から RUSH_MS で向きの側へ一歩踏み出し、硬直の間その位置にとどまる。
  // 戻りのコマを示す間は、示すコマに応じて元の位置へ近づけ（n 枚のうち k 枚目で一歩の (n−k)/n）、最後のコマで元の位置に着く。
  // 戻りのコマを示さないときは、硬直の明けた時点から RUSH_BACK_MS で戻る。位置は器（.shot）の translate に持たせ、
  // 被弾の押し（transform）はその位置から掛かる。演出の簡略化では位置を変えない。
  private placeRush(shot: HTMLElement, plate: PlateView, simplify: boolean): void {
    const rush = this.rushes[plate.unitId];
    if (rush === undefined) {
      return;
    }
    if (simplify) {
      delete this.rushes[plate.unitId];
      return;
    }
    const facing = facingOf(plate.side);
    const at = (pixels: number): string => `${px(pixels * facing)} 0`;
    const paused = this.motionResumedAt === null;
    const move = (from: number, to: number, duration: number, elapsed: number): void => {
      shot.style.translate = at(to);
      if (from === to || typeof shot.animate !== 'function') {
        return;
      }
      const animation = shot.animate([{ translate: at(from), easing: STEP_EASING(Math.abs(to - from)) }, { translate: at(to) }], { duration });
      animation.currentTime = elapsed;
      if (paused) {
        animation.pause();
      }
    };
    const now = this.motionNow();
    const shown = this.shown[plate.unitId] ?? null;
    if (shown?.phase === 'RETURN') {
      const total = Math.max(this.returnFramesOf(plate.unitId, shown.pose), 1);
      rush.last = Math.round((RUSH_STEP * (total - Math.min(shown.frame ?? 1, total))) / total);
      move(rush.last, rush.last, 0, 0);
      return;
    }
    if (now - rush.start < RUSH_MS) {
      move(0, RUSH_STEP, RUSH_MS, now - rush.start);
      return;
    }
    if (rush.backFrom === null && plate.running?.phase === 'RECOVERY') {
      move(rush.last, rush.last, 0, 0);
      return;
    }
    rush.backFrom ??= now;
    const elapsed = now - rush.backFrom;
    if (elapsed >= RUSH_BACK_MS) {
      delete this.rushes[plate.unitId];
      shot.style.removeProperty('translate');
      return;
    }
    move(rush.last, 0, RUSH_BACK_MS, elapsed);
  }

  // [M-UI-HUD]【立ち絵の動き】「立ち位置の入れ替え」バトルの進行中にマスが替わったユニットを、元のマスから新しいマスへ
  // 地面に沿って横へ画素の単位で滑らせる。前へ出る者を手前に、下がる者を奥に描く。滑りはステートより遅れて示す動きであるため、
  // 静止中も実時間で流し切る（「静止中」）。バトル開始時の配置とアンドゥ・ロールバック（clear）の後は、直前のマスを持たないため滑らせない。
  // 召喚複合技で新たに配置された仮身も直前のマスを持たず、「仮身の結びとほどけ」で現す。演出の簡略化では滑らせず、両者を一度灯す。
  private slide(pose: HTMLElement, shot: HTMLElement, plate: PlateView, simplify: boolean): void {
    const unitId = plate.unitId;
    const previous = this.cells[unitId];
    this.cells[unitId] = plate.posIdx;
    this.sides[unitId] = plate.side;
    if (previous !== undefined && previous !== plate.posIdx) {
      // 「倒れた者の後への前進」倒れた仮身が消え終わる時点に着くよう、それまで元のマスに立たせる
      const start = Math.max(this.now(), (this.departures[plate.posIdx] ?? 0) - (simplify ? 0 : SLIDE_MS));
      this.slides[unitId] = { start, from: Math.round(((previous - plate.posIdx) * cellWidth()) / FIGURE_PIXEL), front: plate.posIdx === 1 || plate.posIdx === 2, follows: start > this.now() };
      if (this.swapSides.has(plate.side)) {
        const side = plate.side;
        setTimeout(() => this.bond(side), 0); // 両者を描き終えてから、両者の位置で糸を張る
      }
    }
    const slide = this.slides[unitId];
    if (slide === undefined) {
      return;
    }
    const elapsed = this.now() - slide.start;
    if (elapsed >= SLIDE_MS) {
      delete this.slides[unitId];
      return;
    }
    const className = slide.front ? 'pose-slide-front' : 'pose-slide-back';
    if (!simplify || elapsed < 0) {
      pose.classList.add(className);
      setTimeout(() => pose.classList.remove(className), (simplify ? 0 : SLIDE_MS) - elapsed);
      this.shift(pose, slide, elapsed, simplify);
    }
    if (simplify) {
      for (const body of bodiesOf(shot)) {
        const glow = body.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)', offset: 0.4 }, { filter: 'brightness(1)' }], { duration: SLIDE_MS, delay: Math.max(0, -elapsed) });
        glow.currentTime = Math.max(0, elapsed);
      }
      return;
    }
  }

  // 元のマスからの滑りを1つの要素に掛ける。始まるまで（elapsed が負の間）は元のマスに置く。簡略化では置くだけで滑らせない。
  private shift(node: HTMLElement | SVGElement, slide: { readonly from: number }, elapsed: number, simplify: boolean): void {
    const from = `${px(slide.from)} 0`;
    if (simplify) {
      node.animate([{ translate: from }, { translate: from }], { duration: -elapsed });
      return;
    }
    const wait = Math.max(0, -elapsed);
    const animation = node.animate([{ translate: from, easing: STEP_EASING(Math.abs(slide.from)) }, { translate: '0px 0' }], {
      duration: SLIDE_MS,
      ...(wait > 0 ? { delay: wait, fill: 'backwards' as const } : {}),
    });
    animation.currentTime = Math.max(0, elapsed);
  }

  // 「倒れた者の後への前進」「ともに動かすもの」立ち絵の外に置く殻と足元の印などを、待って前へ出る者とともに動かす。
  // 描き直しのたびに動きを付け直すため、丸ごと置き換える印（名に animation を含む変数。morph.ts）を付ける。
  carry(unitId: string, nodes: readonly (HTMLElement | SVGElement)[]): void {
    const slide = this.slides[unitId];
    const simplify = this.simplify();
    const elapsed = slide === undefined ? SLIDE_MS : this.now() - slide.start;
    if (slide === undefined || slide.follows !== true || elapsed >= (simplify ? 0 : SLIDE_MS)) {
      return;
    }
    for (const node of nodes) {
      node.style.setProperty('--carry-animation-at', `${Math.round(elapsed)}ms`);
      this.shift(node, slide, elapsed, simplify);
    }
  }

  // 「立ち位置の入れ替え」「繋がりの糸」隊列交代で入れ替わる両者の胸元を、滑る間、細い光の糸で結ぶ。両者は互いの位置へ
  // 等しく滑るため、糸の両端は中ほどで重なり、また離れる。片方が新たに配置された仮身のとき（召喚複合技）は張らない。
  private bond(side: Side): void {
    this.swapSides.delete(side);
    const now = this.now();
    const pair = Object.entries(this.slides).filter(([unitId, slide]) => this.sides[unitId] === side && now - slide.start < SLIDE_MS);
    if (pair.length !== 2 || typeof document === 'undefined') {
      return;
    }
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const chests = pair.map(([unitId, slide]) => {
      const image = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"] img.figure-img`);
      if (image === null) {
        return null;
      }
      const rect = image.getBoundingClientRect();
      // 描いた時点の位置（滑りの途中）から、元のマスでの位置へ戻して測る
      const progress = Math.min((now - slide.start) / SLIDE_MS, 1);
      const from = slide.from * FIGURE_PIXEL;
      const x = (rect.left - layer.left) / scale + rect.width / scale / 2 - from * (1 - progress);
      return { x: x + from, y: (rect.top - layer.top) / scale + (rect.height / scale) * 0.4, start: slide.start };
    });
    const [first, second] = chests;
    if (first === null || second === null || first === undefined || second === undefined) {
      return;
    }
    const left = Math.min(first.x, second.x);
    const width = Math.abs(first.x - second.x);
    const middle = left + width / 2;
    const thread = document.createElement('div');
    thread.className = `swap-thread swap-thread-${side.toLowerCase()}`;
    thread.style.top = `${Math.round((first.y + second.y) / 2)}px`;
    this.ghostLayer.append(thread);
    const animation = thread.animate(
      [
        { left: `${left}px`, width: `${width}px`, opacity: 1 },
        { left: `${middle}px`, width: '0px', opacity: 1, offset: 0.5 },
        { left: `${left}px`, width: `${width}px`, opacity: 0 },
      ],
      { duration: SLIDE_MS, fill: 'forwards', easing: EASE_IN_OUT },
    );
    animation.currentTime = now - Math.min(first.start, second.start);
    animation.addEventListener('finish', () => thread.remove());
  }

  // 「倒れの画」倒れの画を覚え、描かれている立ち絵をその場で替える。撤去の後の描画は、空いたマスに覚えた画を置く
  // （battle-screen.ts）。勝利の決着では画面を組み直さずに止めるため、その場の替えがそのまま残る。
  // 「崩れ落ち」崩れ落ちのコマを持てば、移った時点から流し、コマが替わる時刻ごとにそのマスの画をその場で替える
  // （止めた盤面も組み直した盤面も同じく替わる）。崩れ落ちは動きであるため、演出の簡略化では流さない。
  // 一回の動きとして実時間で流し、静止中も止めない（「静止中」）。「止めと揺れ」の止めの間は途中で止める。アンドゥ・ロールバック（clear）の後は契機が無いため流さない。
  private fall(unitId: string, posIdx: number, down: DownedFigure): void {
    this.downed[posIdx] = down;
    const wait = this.strikeDelay(unitId);
    const start = this.motionNow() + wait;
    if (wait > 0) {
      const url = this.figureUrlOf(unitId, this.struck[unitId]?.shown ?? null);
      if (url !== null) {
        this.standing[posIdx] = url;
      }
      this.schedule(start, () => this.swapDowned(posIdx));
    }
    delete this.struck[unitId];
    delete this.holds[unitId];
    delete this.lapses[unitId];
    delete this.shots[unitId];
    delete this.rushes[unitId];
    delete this.reels[unitId];
    const frames = this.simplify() ? 0 : (down.falls?.length ?? 0);
    if (frames > 0) {
      this.fallStarts[posIdx] = start;
      for (let frame = 1; frame <= frames; frame += 1) {
        this.schedule(start + (frame * FALL_MS) / frames, () => this.swapDowned(posIdx));
      }
    } else if (wait > 0) {
      this.fallStarts[posIdx] = start;
    } else {
      delete this.fallStarts[posIdx];
    }
    if (typeof document === 'undefined') {
      return; // 描画環境を持たない場合（検査環境など）は覚えるだけとする
    }
    const pose = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"]`);
    const shot = pose?.querySelector<HTMLElement>('.shot') ?? null;
    if (pose === null || shot === null) {
      return;
    }
    for (const node of [pose, shot, ...shot.querySelectorAll<HTMLElement>('*')]) {
      if (typeof node.getAnimations === 'function') {
        node.getAnimations().forEach((animation) => animation.cancel());
      }
    }
    applyStill(pose);
    shot.classList.remove('breathing');
    shot.replaceChildren(downedNode(down, posIdx, this.downedUrlAt(posIdx) ?? down.url));
  }

  // 「崩れ落ち」そのマスに描かれている倒れの画を、いま示す画へ替える。
  private swapDowned(posIdx: number): void {
    const url = this.downedUrlAt(posIdx);
    if (url === null || typeof document === 'undefined') {
      return;
    }
    document
      .querySelectorAll<HTMLImageElement>(`img.figure-downed[data-pos="${posIdx}"]`)
      .forEach((image) => setFigureSource(image, url));
  }

  // 「消滅猶予」盤面からの撤去は同じステップのうちに済むため、撤去前の姿を残像として写し、薄れさせる。
  // [M-UI-HUD]【立ち絵の動き】「仮身の結びとほどけ」召喚の発動の後に盤面へ新たに加わった仮身を、足元から上へ画素の単位で現し、
  // 材の粒を現れる境へ集める。バトル開始時の配置と、アンドゥ・ロールバック（clear）の後の組み直しは結ばない。
  // 描き直しごとに経過の時点から掛け直す。演出の簡略化、および粒の姿を定めていない材（CORE・VESSEL）は直ちに現す。
  private weave(pose: HTMLElement, shot: HTMLElement, plate: PlateView, simplify: boolean): void {
    const unitId = plate.unitId;
    if (plate.material !== null) {
      this.bodies[unitId] = { material: plate.material, side: plate.side };
    }
    if (!this.known.has(unitId)) {
      this.known.add(unitId);
      if (plate.isCreature && this.summonsPending > 0) {
        this.summonsPending -= 1;
        const wait = this.unravelReplaced(unitId, plate.side, simplify);
        if (!simplify && plate.material !== null && woven(plate.material)) {
          const start = this.motionNow() + wait;
          this.appears[unitId] = start;
          const material = plate.material;
          const gather = (): void => {
            if (this.appears[unitId] === start) {
              this.particles(unitId, material, plate.side, 'GATHER');
            }
          };
          if (wait > 0) {
            this.schedule(start, gather);
          } else {
            setTimeout(gather, 0);
          }
        }
      }
    }
    const start = this.appears[unitId];
    if (start === undefined) {
      return;
    }
    const elapsed = this.motionNow() - start;
    if (elapsed >= APPEAR_MS || simplify) {
      delete this.appears[unitId];
      return;
    }
    // 境は立ち絵の画の高さで動かす（器は画より高いことがある）。呼吸で分けた写しにも同じく掛ける
    for (const body of bodiesOf(shot)) {
      const animation = body.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)' }], {
        duration: APPEAR_MS,
        easing: STEP_EASING(figureDotsOf(pose)),
        ...(elapsed < 0 ? { delay: -elapsed, fill: 'backwards' as const } : {}), // 「召喚による置き換え」前の仮身が消えるまで現さない
      });
      animation.currentTime = Math.max(0, elapsed);
      if (this.motionResumedAt === null) {
        animation.pause();
      }
    }
  }

  // 「召喚による置き換え」置き換わる前の仮身。陣に仮身は1体までのため、倒れて消えつつあるもの（standIns）を除く、同じ陣の別の仮身である。
  private replacedBy(unitId: string | null, side: Side | undefined): string | null {
    return Object.keys(this.bodies).find((id) => id !== unitId && this.bodies[id]?.side === side && this.standIns[id] === undefined) ?? null;
  }

  // 「召喚による置き換え」召喚で撤去された前の仮身を、描き直す前の盤面から写してほどく。新たな仮身が結び始めるまでの長さを返す。
  private unravelReplaced(unitId: string, side: Side, simplify: boolean): number {
    const old = this.replacedBy(unitId, side);
    const body = old === null ? undefined : this.bodies[old];
    if (old === null || body === undefined) {
      return 0;
    }
    delete this.bodies[old];
    if (simplify || !woven(body.material)) {
      return 0;
    }
    if (typeof document !== 'undefined') {
      this.unravel(old, body.material, body.side, REPLACE_MS);
    }
    return REPLACE_MS;
  }

  // 「仮身の結びとほどけ」消滅猶予へ移った仮身の写しを、足元から上へ画素の単位で消してゆき、消える境から材の粒を出す。
  private unravel(unitId: string, material: CreatureMaterial, side: Side, duration = UNRAVEL_MS, stagger: string | null = null): void {
    const source = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"] .shot`);
    if (source === null || !canAnimate(source)) {
      return;
    }
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const rect = source.getBoundingClientRect();
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.querySelector('.ki-rim')?.remove(); // 「身を満たす気」倒れたユニットには示さない
    staggerGhost(ghost, stagger);
    ghost.classList.add('figure-ghost');
    ghost.style.left = `${(rect.left - layer.left) / scale}px`;
    ghost.style.top = `${(rect.top - layer.top) / scale}px`;
    ghost.style.width = `${rect.width / scale}px`;
    ghost.style.height = `${rect.height / scale}px`;
    this.ghostLayer.append(ghost);
    // 決着で盤面を組み直さずに止めた場合も元の姿が残らないよう、写した元を隠す（組み直しでは撤去される）
    source.style.visibility = 'hidden';
    clearAround(source);
    const dots = figureDotsOf(source.closest<HTMLElement>('.pose') ?? source);
    const unravels = bodiesOf(ghost).map((body) =>
      body.animate([{ clipPath: 'inset(0 0 0% 0)' }, { clipPath: 'inset(0 0 100% 0)' }], {
        duration,
        easing: STEP_EASING(dots),
        fill: 'forwards',
      }),
    );
    for (const animation of unravels) {
      this.ghosts.add(animation);
      if (this.motionResumedAt === null) {
        animation.pause(); // 「止めと揺れ」の止めの間は、ほどけの途中で止める
      }
      animation.addEventListener('finish', () => this.ghosts.delete(animation));
    }
    const last = unravels.at(-1);
    if (last === undefined) {
      ghost.remove();
    } else {
      last.addEventListener('finish', () => ghost.remove());
    }
    this.particles(unitId, material, side, 'SCATTER', ghost, duration);
  }

  // 「仮身の結びとほどけ」材の粒。境は足元から上へ上がり、k 番目の粒は境がその高さを過ぎる時点に出す（ほどけ）、
  // またはその時点に境へ着く（結び）。乱数を用いず、決まった配置で出す。
  private particles(unitId: string, material: CreatureMaterial, side: Side, mode: 'GATHER' | 'SCATTER', ghost?: HTMLElement, duration = APPEAR_MS): void {
    if (typeof document === 'undefined' || typeof this.ghostLayer.animate !== 'function') {
      return;
    }
    const anchor = ghost ?? document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"] .shot`);
    const image = anchor?.querySelector<HTMLElement>('img.figure-img') ?? anchor ?? null;
    if (image === null) {
      return;
    }
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const rect = image.getBoundingClientRect();
    const width = rect.width / scale;
    const height = rect.height / scale;
    const centerX = (rect.left - layer.left) / scale + width / 2;
    const bottom = (rect.bottom - layer.top) / scale;
    const facing = facingOf(side);
    const ember = side === 'MINE';
    MOTE_XS.forEach((fraction, index) => {
      const at = ((index + 0.5) * duration) / MOTE_XS.length; // 境がこの粒の高さを過ぎる時刻
      const rise = Math.round((at / duration) * height / FIGURE_PIXEL) * FIGURE_PIXEL;
      const mote = moteOf(material, index, facing, rise, ember);
      const node = document.createElement('div');
      node.className = 'mote';
      node.style.left = `${Math.round((centerX + fraction * width) / FIGURE_PIXEL) * FIGURE_PIXEL}px`;
      node.style.top = `${bottom - rise}px`;
      node.style.width = px(mote.size);
      node.style.height = px(mote.size);
      node.style.opacity = '0'; // 出す時点（ほどけ）まで、または動きを終えた後は見せない
      this.ghostLayer.append(node);
      const frames = mode === 'SCATTER' ? mote.frames : [...mote.frames].reverse().map((frame) => ({ ...frame, offset: frame.offset === undefined ? undefined : 1 - frame.offset }));
      // [M-UI-SCREENS]［動きの緩急］緩急は区間ごとに付ける。途中で止まる粒（屍・結晶）を、動き全体の緩急で速いまま止めないため
      const easing = mode === 'SCATTER' ? mote.easing : 'ease-out';
      const animation = node.animate(
        frames.map(({ dx, dy, opacity, color, offset }) => ({
          transform: `translate(${dx}px, ${dy}px)`,
          opacity,
          backgroundColor: color,
          easing,
          ...(offset === undefined ? {} : { offset }),
        })),
        { duration: mote.ms, delay: mode === 'SCATTER' ? at : at - mote.ms, fill: mode === 'SCATTER' ? 'none' : 'backwards' },
      );
      this.ghosts.add(animation);
      if (this.motionResumedAt === null) {
        animation.pause();
      }
      animation.addEventListener('finish', () => {
        this.ghosts.delete(animation);
        node.remove();
      });
    });
  }

  // 「仮身の結びとほどけ」「決着のとき」決着で撤去される両陣の残りの仮身を、消滅猶予と同じくほどいて消す。
  // 撤去は消滅猶予を経ず契機（UNIT_DESTROY）を伴わないため、決着の側から呼ぶ。描き直す前の盤面から写す。
  // 消し終わるまでの長さを返す（仮身が無ければ 0）。
  disband(): number {
    let length = 0;
    const fallMs = this.fallDelay(); // マスターの崩れ落ちと同じ時点に始める（「武技の打撃の時点」）
    for (const unitId of Object.keys(this.bodies)) {
      const strikeMs = Math.max(this.strikeRemaining(unitId), fallMs);
      if (this.standIns[unitId] !== undefined) {
        length = Math.max(length, strikeMs + Math.max(UNRAVEL_MS, FADE_MS));
        continue; // 既に写しを置き、ほどけるのを待っている
      }
      if (strikeMs > 0) {
        this.strikeOut(unitId, strikeMs);
      } else {
        this.fadeOut(unitId);
      }
      length = Math.max(length, strikeMs + Math.max(UNRAVEL_MS, FADE_MS));
    }
    return length;
  }

  // 「決着のとき」発動の動き（振り抜きの画の最短の表示まで）が終わるまでの残りの実時間（ms）。動きの途中でなければ 0。
  private strikeRemaining(unitId: string): number {
    const hold = this.holds[unitId];
    return hold === undefined || this.reels[unitId] === undefined ? 0 : Math.max(0, holdEndOf(hold) - this.motionNow());
  }

  // 「決着のとき」動きの途中の仮身を、振り切ってからほどく。敗北では盤面が仮身の居ない姿に描き直されるため、
  // マスごと写した代わりを残像の層に置き、そこで動きを続ける。
  private strikeOut(unitId: string, strikeMs: number, reel: string | null = null): void {
    const hold = this.holds[unitId];
    const frames = this.reels[unitId];
    const pose = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"]`);
    const cell = pose?.closest<HTMLElement>('.cell') ?? null;
    const column = cell?.closest<HTMLElement>('.bcol') ?? null;
    if (pose === null || cell === null || column === null) {
      if (typeof document !== 'undefined') {
        this.fadeOut(unitId, reel); // 写しを作れないときは待たずにほどく
      }
      return;
    }
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const rect = cell.getBoundingClientRect();
    const standIn = column.cloneNode(false) as HTMLElement;
    standIn.classList.add('figure-stand-in');
    standIn.style.left = `${(rect.left - layer.left) / scale}px`;
    standIn.style.top = `${(rect.top - layer.top) / scale}px`;
    standIn.style.width = `${rect.width / scale}px`;
    const field = cell.cloneNode(false) as HTMLElement;
    field.style.height = `${rect.height / scale}px`;
    const ground = document.createElement('div');
    ground.className = 'ground';
    field.append(pose.cloneNode(true), ground);
    standIn.append(field);
    clearAround(pose);
    pose.style.visibility = 'hidden';
    delete pose.dataset.unitId; // 以後、この仮身の立ち絵は代わりの側を指す
    this.ghostLayer.append(standIn);
    this.standIns[unitId] = standIn;
    this.replay(unitId, hold === undefined || frames === undefined ? [] : frames.filter((frame) => frame.at < holdEndOf(hold)), this.motionNow()); // 戻りのコマは示さない
    const run = (): void => {
      if (this.standIns[unitId] !== standIn) {
        return; // 描き直しが先に済ませた
      }
      delete this.releases[unitId];
      this.fadeOut(unitId, reel);
      standIn.remove();
      delete this.standIns[unitId];
    };
    this.releases[unitId] = { at: this.motionNow() + strikeMs, run };
    this.frozenTimers.push(window.setTimeout(run, strikeMs));
  }

  // 「武技の打撃の時点」同じ命中で打たれた者どうしの反応が描画をまたいでずれないよう、時点を過ぎた写しは描き直しの中でほどき始める。
  // 予約だけに頼ると、描き直しに時間がかかったときに、その分だけ仮身が遅れる。
  private releaseDue(): void {
    for (const release of Object.values(this.releases)) {
      if (release.at <= this.motionNow()) {
        release.run();
      }
    }
  }

  // 「打たれて倒れたとき」やられの画の参照先。持たなければ Null（基準の画へ戻る選択も持たないものとして扱う）。
  private staggerUrlOf(unitId: string): string | null {
    const url = this.figureUrlOf(unitId, { pose: 'STAGGER', phase: null });
    return url === this.figureUrlOf(unitId, null) ? null : url;
  }

  // stagger は、消し始める時点に替えるやられの画。Null は直前の姿のまま消す。
  private fadeOut(unitId: string, stagger: string | null = null): void {
    const body = this.bodies[unitId];
    delete this.bodies[unitId];
    if (typeof document === 'undefined') {
      return;
    }
    if (body !== undefined && !this.simplify() && woven(body.material)) {
      this.unravel(unitId, body.material, body.side, UNRAVEL_MS, stagger);
      return;
    }
    const source = document.querySelector<HTMLElement>(`.pose[data-unit-id="${unitId}"] .shot`);
    if (source === null || !canAnimate(source)) {
      return;
    }
    const layer = this.ghostLayer.getBoundingClientRect();
    const scale = this.ghostLayer.offsetWidth > 0 ? layer.width / this.ghostLayer.offsetWidth : 1;
    const rect = source.getBoundingClientRect();
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.querySelector('.ki-rim')?.remove(); // 「身を満たす気」倒れたユニットには示さない
    staggerGhost(ghost, stagger);
    ghost.classList.add('figure-ghost');
    ghost.style.left = `${(rect.left - layer.left) / scale}px`;
    ghost.style.top = `${(rect.top - layer.top) / scale}px`;
    ghost.style.width = `${rect.width / scale}px`;
    ghost.style.height = `${rect.height / scale}px`;
    this.ghostLayer.append(ghost);
    // 決着で盤面を組み直さずに止めた場合も元の姿が残らないよう、写した元を隠す（組み直しでは撤去される）
    source.style.visibility = 'hidden';
    clearAround(source);
    const animation = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
    this.ghosts.add(animation);
    if (this.motionResumedAt === null) {
      animation.pause(); // 「止めと揺れ」の止めの間は、薄れの途中で止める
    }
    animation.addEventListener('finish', () => {
      this.ghosts.delete(animation);
      ghost.remove();
    });
  }
}

// 「仮身の結びとほどけ」粒の姿を定めた材か（CORE・VESSEL はアクト4・5の画の投入まで定めない）。
function woven(material: CreatureMaterial): boolean {
  return material === 'KI' || material === 'MIASMA' || material === 'CORPSE' || material === 'CRYSTAL';
}

// 「決着のとき」止めた盤面で、消えた仮身のマスに防壁の殻と足元の印だけが残らないよう取り除く（組み直しでは撤去される）。
function clearAround(source: HTMLElement): void {
  const cell = source.closest<HTMLElement>('.cell');
  cell?.querySelectorAll('.wall-shell').forEach((shell) => shell.remove());
  cell?.querySelector('.ground')?.replaceChildren();
}

// 「打たれて倒れたとき」写した立ち絵を、呼吸で分けた写しを除いて一枚に戻し、やられの画へ替える。
function staggerGhost(ghost: HTMLElement, url: string | null): void {
  if (url === null) {
    return;
  }
  ghost.querySelectorAll('.breath-upper').forEach((node) => node.remove());
  ghost.querySelectorAll('.breath-lower').forEach((node) => node.classList.remove('breath-lower'));
  ghost.classList.remove('breathing');
  ghost.querySelectorAll<HTMLImageElement>('img.figure-img').forEach((image) => setFigureSource(image, url));
}

// 立ち絵の器（.shot）の中の画（呼吸で分けた写しを含む）。境は画の高さで動かすため、器ではなく画に掛ける。
function bodiesOf(shot: HTMLElement): HTMLElement[] {
  return [...shot.children].filter((child): child is HTMLElement => typeof (child as HTMLElement).animate === 'function');
}

// 「立ち位置の入れ替え」盤面のマスの幅（px）。組み直す前の盤面のマスで測り、測れなければ CELL_PX とする。
function cellWidth(): number {
  const cell = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.board .cell');
  return cell !== null && cell.offsetWidth > 0 ? cell.offsetWidth : CELL_PX;
}

// 立ち絵の高さ（ドット）。境を1ドットずつ動かす段の数に用いる。読めなければ 96 とする。
function figureDotsOf(node: HTMLElement): number {
  const value = Number(node.querySelector<HTMLElement>('img.figure-img')?.style.getPropertyValue('--figure-dots'));
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 96;
}

// 「仮身の結びとほどけ」粒を出す横の位置（立ち絵の幅に対する中心からの割合）。乱数を用いない。
const MOTE_XS = [-0.18, 0.12, -0.06, 0.2, -0.22, 0.04, 0.16, -0.12, 0.08, -0.2, 0.0, 0.22, -0.1, 0.14];

interface MoteFrame {
  readonly dx: number;
  readonly dy: number;
  readonly opacity: number;
  readonly color: string;
  readonly offset?: number;
}

// 「仮身の結びとほどけ」材ごとの粒（ほどけの向き。結びは逆にたどる）。rise は境から地面までの高さ（px）。
// 気は光の粒が地へ沈み、瘴気は黒い煙が相手と反対の側へ流れて薄れ、骸は暗い欠片が地へ落ちて積もり、
// 結晶は欠片が割れ落ちて地で黒い煙になる。セインの仮身（ember）の気は燈火の色とする。
function moteOf(material: CreatureMaterial, index: number, facing: number, rise: number, ember: boolean): { size: number; ms: number; easing: string; frames: MoteFrame[] } {
  const drift = ((index % 3) - 1) * FIGURE_PIXEL; // 左右へのわずかな散り
  const smoke = index % 2 === 0 ? 'rgba(92, 76, 108, 0.9)' : 'rgba(124, 106, 140, 0.8)';
  if (material === 'KI') {
    const light = ember ? (index % 2 === 0 ? '#ffb46a' : '#ffd9a0') : index % 2 === 0 ? '#dfe8ff' : '#b8c8ee';
    return { size: 3, ms: 450, easing: 'ease-in', frames: [{ dx: 0, dy: 0, opacity: 1, color: light }, { dx: drift, dy: rise, opacity: 0, color: light }] };
  }
  if (material === 'MIASMA') {
    const away = -facing * (6 + (index % 3) * 3) * FIGURE_PIXEL;
    return { size: 4, ms: 600, easing: 'ease-out', frames: [{ dx: 0, dy: 0, opacity: 0.9, color: smoke }, { dx: away, dy: -(8 + (index % 4) * 3) * FIGURE_PIXEL, opacity: 0, color: smoke }] };
  }
  if (material === 'CORPSE') {
    const flesh = index % 2 === 0 ? '#7a6452' : '#a08670';
    return {
      size: 4,
      ms: 800,
      easing: EASE_IN_OUT,
      frames: [
        { dx: 0, dy: 0, opacity: 1, color: flesh },
        { dx: drift, dy: rise, opacity: 1, color: flesh, offset: 0.4 },
        { dx: drift, dy: rise, opacity: 0, color: flesh },
      ],
    };
  }
  const shard = index % 2 === 0 ? '#8a6cb4' : '#c3aae6';
  return {
    size: 4,
    ms: 800,
    easing: EASE_IN_OUT,
    frames: [
      { dx: 0, dy: 0, opacity: 1, color: shard },
      { dx: drift, dy: rise, opacity: 1, color: shard, offset: 0.4 },
      { dx: drift - facing * 4 * FIGURE_PIXEL, dy: rise - 8 * FIGURE_PIXEL, opacity: 0, color: smoke },
    ],
  };
}

// 「大振りの重さ」「一歩」発動の時点の最短の表示から、一歩の時刻を定める。
function heavyStrikeOf(hold: PoseHold): HeavyStrike {
  const swingFrom = swingStartOf(hold) - hold.start;
  const followAt = swingFrom + hold.swing * SWING_FRAME_MS;
  // 中割りが2枚に満たない画では、振り抜きの画に替わる時点に一度に踏み出す
  const [stepFrom, impact] = hold.swing >= 2 ? [swingFrom, swingFrom + SWING_FRAME_MS] : [followAt, followAt];
  const backFrom = followAt + HEAVY_STAY_MS;
  return { stepFrom, impact, backFrom, end: backFrom + HEAVY_BACK_MS };
}

// 「土煙」粒の散る向き（画素。x は向きの側を正、y は下を正）。地面に沿って左右と斜め上へ散らす。乱数を用いない。
const DUST_SPREAD: readonly (readonly [number, number])[] = [
  [15, 0],
  [11, -6],
  [6, -11],
  [-5, -9],
  [-11, -3],
  [-15, 0],
  [20, -3],
];

function samePose(a: StancePose | null, b: StancePose | null): boolean {
  return a === null || b === null ? a === b : a.pose === b.pose && a.phase === b.phase && (a.frame ?? null) === (b.frame ?? null);
}

// 「倒れの画」位置・明るさ・輪郭の光を進捗0の姿勢（元の位置、元の明るさ、光なし）とする。
function applyStill(pose: HTMLElement): void {
  pose.style.setProperty('--pose-x', '0px');
  pose.style.setProperty('--pose-glow', '0');
  pose.style.setProperty('--pose-bright', '1');
  pose.style.setProperty('--pose-sat', '1');
  pose.style.removeProperty('--glow-rgb');
}

// 倒れの画の立ち絵。空いたマスにも置くため、陣営の縁の光と大きさは器によらず画に持たせる（style.css）。
// url は示す画（崩れ落ちの間はそのコマ）。崩れ落ちのコマを替えるため、配置位置を data-pos に持たせる。
export function downedNode(down: DownedFigure, posIdx: number, url: string = down.url): HTMLElement {
  const node = figureNode(`figure figure-downed ${down.side === 'MINE' ? 'mine' : 'foe'}`, url);
  node.dataset.pos = String(posIdx);
  return node;
}
