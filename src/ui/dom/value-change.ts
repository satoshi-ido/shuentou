// [M-UI-HUD]「値の変化の示し方」ユニットプレートの HP・VP・PP・AP と実効防御力の増減を、再描画をまたいで保つ器。
// 直前の描画との差を変化とし、最初の描画と時間を戻した描画では示さない。同じステップの描き直しでも、値が変わっていれば
// 示す（時間停止の契機となったステップの中で値が変わり、そのステップで静止したときも、静止の間に示すため）。

import type { ValueSet } from '../../engine/cue.js';
import type { PlateView } from '../view/battle-view.js';
import { formatFactor, SYMBOL } from '../format.js';

export type ValueKey = 'HP' | 'VP' | 'PP' | 'AP' | 'DEF';

// 浮かべた増減が消えるまでの時間（暫定値 0.8 秒）。数字を明るくする 0.5 秒はこの内に収まる。
export const VALUE_CHANGE_MS = 800;

// [M-UI-HUD]「上書きの示し方」「壁が減ったとき」防御力の前後の値を示す長さ（暫定値）。CSS の .val-drop と揃える。
export const DEFENSE_DROP_MS = 1200;

// [M-UI-HUD]「蓄積の失われ方」「発生の失われ方」これに満たない蓄積・経過を失っても示さない（暫定値）。
export const THOUGHT_LOSS_MIN = 10;

// [M-UI-HUD]「倒れたとき」仮身の名札を残す長さ（ほどける 0.6 秒＋薄れる 0.2 秒。暫定値）。CSS の .plate-fallen.fading と揃える。
export const FALLEN_PLATE_MS = 800;

// 倒れて撤去されたユニットの、HPを 0 とした名札。fadeMs はマスターでは null（盤面が残る間は示し続ける）。
export interface FallenPlate {
  readonly plate: PlateView;
  readonly fadeMs: number | null;
}

// 失った思考の蓄積と、失ってからの経過。
export interface ThoughtLoss {
  readonly amount: number;
  readonly elapsedMs: number;
}

// 中断で失った発生の経過。required は断たれた時点の必要発生。
export interface StartupLoss extends ThoughtLoss {
  readonly required: number;
}

// 浮かべる変化の一片。起きた順に並べる。
// ADD：前の値への加算・減算（[M-UI-HUD]「値の変化の示し方」）。隣り合う ADD は足し合わせる。
// MUL：AP の減衰の掛ける数（同「減衰の示し方」）。隣り合う MUL は掛け合わせる。
// SET：前の値を捨てた上書き（同「上書きの示し方」）。label は `=37`・`=6×0.67` の形。前の一片をすべて捨てる。
export type ChangeToken =
  | { readonly kind: 'ADD'; readonly amount: number }
  | { readonly kind: 'MUL'; readonly factor: number }
  | { readonly kind: 'SET'; readonly label: string }
  // DROP：壁が減って下がった防御力の前後の値（同「壁が減ったとき」）。前の一片をすべて捨てる。
  | { readonly kind: 'DROP'; readonly from: number; readonly to: number }
  // RENEW：召喚で置き換わった仮身の、前後のHP（【立ち絵の動き】「召喚による置き換え」）。前の一片をすべて捨てる。
  | { readonly kind: 'RENEW'; readonly from: number; readonly to: number };

export interface ValueChange {
  readonly amount: number; // 一片の ADD の合計
  readonly factor: number | null; // 一片の MUL の積。MUL を含まなければ null
  readonly tokens: readonly ChangeToken[]; // 示す順の一片
  readonly down: boolean; // 減りの色で示すか（値が下がった、または減衰を含む）
  readonly elapsedMs: number; // 出し直してからの経過
}

interface Active {
  readonly tokens: readonly ChangeToken[];
  readonly net: number; // 浮かべている間の値の差の合計（色を決める）
  readonly start: number;
}

// エンジンの通知から控えた、差の中に含まれる減衰・上書き。
type PendingOp =
  | { readonly kind: 'MUL'; readonly factor: number; readonly before: number; readonly after: number }
  | { readonly kind: 'SET'; readonly label: string; readonly before: number; readonly after: number };

function push(tokens: ChangeToken[], token: ChangeToken): void {
  if (token.kind === 'SET' || token.kind === 'DROP' || token.kind === 'RENEW') {
    tokens.length = 0; // 上書きは前の値を捨てる
    tokens.push(token);
    return;
  }
  const last = tokens[tokens.length - 1];
  if (token.kind === 'ADD' && token.amount === 0) {
    return;
  }
  if (last?.kind === 'ADD' && token.kind === 'ADD') {
    tokens[tokens.length - 1] = { kind: 'ADD', amount: last.amount + token.amount };
    if (last.amount + token.amount === 0) {
      tokens.pop();
    }
    return;
  }
  if (last?.kind === 'MUL' && token.kind === 'MUL') {
    tokens[tokens.length - 1] = { kind: 'MUL', factor: last.factor * token.factor };
    return;
  }
  tokens.push(token);
}

function valuesOf(plate: PlateView): Readonly<Record<ValueKey, number>> {
  return { HP: plate.hpValue, VP: plate.vp, PP: plate.pp, AP: plate.ap, DEF: plate.defense };
}

const KEYS: readonly ValueKey[] = ['HP', 'VP', 'PP', 'AP', 'DEF'];

function lifeOf(tokens: readonly ChangeToken[]): number {
  return tokens[0]?.kind === 'DROP' || tokens[0]?.kind === 'RENEW' ? DEFENSE_DROP_MS : VALUE_CHANGE_MS;
}

export class ValueChanges {
  private lastStep: number | null = null;
  private last: Record<string, number> = {};
  private active: Record<string, Active> = {};
  private pending: Record<string, PendingOp[]> = {};
  private thoughts: Record<string, number> = {}; // 直前の描画の思考の蓄積
  private lost: Record<string, { readonly amount: number; readonly start: number }> = {};
  private startups: Record<string, { readonly elapsed: number; readonly required: number }> = {}; // 直前の描画の発生の経過
  private cut: Record<string, { readonly amount: number; readonly required: number; readonly start: number }> = {};

  private plates: Record<string, PlateView> = {}; // 直前の描画の名札
  private fallen: Record<number, { readonly plate: PlateView; readonly start: number }> = {};

  constructor(private readonly now: () => number = () => performance.now()) {}

  // [M-UI-HUD]「減衰の示し方」エンジンの減衰の通知（AP_DECAY）を、次の描画の差に含まれる減衰として控える。
  noteDecay(unitId: string, rateCenti: number, apBefore: number, apAfter: number): void {
    (this.pending[`${unitId}:AP`] ??= []).push({ kind: 'MUL', factor: (100 - rateCenti) / 100, before: apBefore, after: apAfter });
  }

  // [M-UI-HUD]「上書きの示し方」エンジンの上書きの通知（VALUE_SET）を控える。PP 充填は式（加算後VP × 充填効率）で示し、式の中の VP は値の名で示す（「式の中の値」）。
  noteSet(set: ValueSet): void {
    const label =
      set.base !== null && set.rateCenti !== null ? `=${SYMBOL.vp}\u00d7${formatFactor(set.rateCenti / 100)}` : `=${set.after}`;
    (this.pending[`${set.unitId}:${set.key}`] ??= []).push({ kind: 'SET', label, before: set.before, after: set.after });
  }

  // [M-UI-HUD]「蓄積の失われ方」思考中のユニットがスタンを受けた通知で、直前に描いた蓄積を失った量として控える。
  // 示すとき（失った量が下限以上）に真を返す（[M-DATA-AUDIO-CUE]「砕ける音」を重ねる）。
  noteThoughtLost(unitId: string): boolean {
    const amount = this.thoughts[unitId] ?? 0;
    if (amount < THOUGHT_LOSS_MIN) {
      return false;
    }
    this.lost[unitId] = { amount, start: this.now() };
    return true;
  }

  // [M-UI-HUD]「発生の失われ方」発生中のユニットが中断された通知で、直前に描いた経過を失った量として控える。
  noteStartupLost(unitId: string): boolean {
    const startup = this.startups[unitId];
    if (startup === undefined || startup.elapsed < THOUGHT_LOSS_MIN) {
      return false;
    }
    this.cut[unitId] = { amount: startup.elapsed, required: startup.required, start: this.now() };
    return true;
  }

  // [M-UI-HUD]「倒れたとき」消滅猶予への遷移の通知で、直前に描いた名札をHP 0 として残し、最後の減りを浮かべる。
  noteFallen(unitId: string, posIdx: number): void {
    const plate = this.plates[unitId];
    if (plate === undefined) {
      return;
    }
    const start = this.now();
    this.fallen[posIdx] = { plate: { ...plate, posIdx, hp: plate.hp.replace(/^\d+/, '0'), hpValue: 0, running: null }, start };
    if (plate.hpValue > 0) {
      this.active[`${unitId}:HP`] = { tokens: [{ kind: 'ADD', amount: -plate.hpValue }], net: -plate.hpValue, start };
    }
  }

  // そのマスに残している、倒れた者の名札。
  fallenAt(posIdx: number): FallenPlate | null {
    const entry = this.fallen[posIdx];
    if (entry === undefined) {
      return null;
    }
    if (entry.plate.isMaster) {
      return { plate: entry.plate, fadeMs: null };
    }
    const fadeMs = this.now() - entry.start;
    if (fadeMs >= FALLEN_PLATE_MS) {
      delete this.fallen[posIdx];
      return null;
    }
    return { plate: entry.plate, fadeMs };
  }

  // 示している最中の、失った発生の経過。
  startupLossOf(unitId: string): StartupLoss | null {
    const running = this.cut[unitId];
    if (running === undefined) {
      return null;
    }
    const elapsedMs = this.now() - running.start;
    if (elapsedMs >= VALUE_CHANGE_MS) {
      delete this.cut[unitId];
      return null;
    }
    return { amount: running.amount, required: running.required, elapsedMs };
  }

  // 示している最中の、失った蓄積。
  thoughtLossOf(unitId: string): ThoughtLoss | null {
    const running = this.lost[unitId];
    if (running === undefined) {
      return null;
    }
    const elapsedMs = this.now() - running.start;
    if (elapsedMs >= VALUE_CHANGE_MS) {
      delete this.lost[unitId];
      return null;
    }
    return { amount: running.amount, elapsedMs };
  }

  // 描画のたびに、そのときのステップとプレートを渡す。ステップが戻っていなければ差を変化として記録する。
  observe(step: number, plates: readonly PlateView[]): void {
    const forward = this.lastStep !== null && step >= this.lastStep;
    if (this.lastStep !== null && step < this.lastStep) {
      this.active = {}; // 時間を戻したときは浮かべている増減も捨てる
      this.lost = {};
      this.cut = {};
      this.fallen = {};
    }
    const pending = forward ? this.pending : {};
    this.pending = {};
    const now = this.now();
    const next: Record<string, number> = {};
    this.thoughts = {};
    this.startups = {};
    for (const plate of plates) {
      this.thoughts[plate.unitId] = plate.running === null ? plate.thought : 0;
      if (plate.running?.phase === 'STARTUP') {
        this.startups[plate.unitId] = { elapsed: plate.running.elapsed, required: plate.running.required };
      }
      const values = valuesOf(plate);
      for (const key of KEYS) {
        const id = `${plate.unitId}:${key}`;
        const value = values[key];
        next[id] = value;
        const before = this.last[id];
        const ops = pending[id];
        if (!forward || before === undefined || (before === value && ops === undefined)) {
          continue;
        }
        const running = this.active[id];
        const live = running !== undefined && now - running.start < lifeOf(running.tokens);
        const tokens: ChangeToken[] = live ? [...running.tokens] : [];
        if (key === 'DEF') {
          // [M-UI-HUD]「上書きの示し方」防御力は AP と防御効率から求め直す値であり、前の値に足さない。式で示す。
          const wallFell = plate.ap < (this.last[`${plate.unitId}:AP`] ?? plate.ap);
          const shown = tokens[0];
          push(
            tokens,
            wallFell && value < before
              ? { kind: 'DROP', from: shown?.kind === 'DROP' ? shown.from : before, to: value } // 「壁が減ったとき」
              : { kind: 'SET', label: `=${SYMBOL.ap}\u00d7${formatFactor(plate.defenseEfficiencyCenti / 100)}` },
          );
        } else {
          // 減衰・上書きの前後の値から、その間に起きた増減（被弾・コストなど）を分け、起きた順に並べる。
          let at = before;
          for (const op of ops ?? []) {
            push(tokens, { kind: 'ADD', amount: op.before - at });
            push(tokens, op.kind === 'MUL' ? { kind: 'MUL', factor: op.factor } : { kind: 'SET', label: op.label });
            at = op.after;
          }
          push(tokens, { kind: 'ADD', amount: value - at });
        }
        this.active[id] = { tokens, net: (live ? running.net : 0) + value - before, start: now };
      }
    }
    if (forward) {
      this.noteReplaced(plates);
    }
    this.last = next;
    this.plates = Object.fromEntries(plates.map((plate) => [plate.unitId, plate]));
    this.lastStep = step;
  }

  // 「召喚による置き換え」同じ陣の仮身が、倒れずに別の仮身に替わったとき、前の仮身のHPが減っていれば前後のHPを示す。
  private noteReplaced(plates: readonly PlateView[]): void {
    for (const plate of plates) {
      if (!plate.isCreature || this.plates[plate.unitId] !== undefined) {
        continue;
      }
      const old = Object.values(this.plates).find((before) => before.isCreature && before.side === plate.side);
      const fell = Object.values(this.fallen).some((entry) => entry.plate.unitId === old?.unitId);
      if (old !== undefined && !fell && old.hpValue < old.hpMax) {
        this.active[`${plate.unitId}:HP`] = { tokens: [{ kind: 'RENEW', from: old.hpValue, to: plate.hpValue }], net: 0, start: this.now() };
      }
    }
  }

  // 示している最中の変化。一片が空になったもの（足し合わせて 0 となった増減）は示さない。
  changeOf(unitId: string, key: ValueKey): ValueChange | null {
    const id = `${unitId}:${key}`;
    const running = this.active[id];
    if (running === undefined) {
      return null;
    }
    const elapsedMs = this.now() - running.start;
    if (elapsedMs >= lifeOf(running.tokens)) {
      delete this.active[id];
      return null;
    }
    if (running.tokens.length === 0) {
      return null;
    }
    const amount = running.tokens.reduce((sum, token) => sum + (token.kind === 'ADD' ? token.amount : 0), 0);
    const muls = running.tokens.filter((token) => token.kind === 'MUL');
    const factor = muls.length === 0 ? null : muls.reduce((product, token) => product * token.factor, 1);
    const down = running.net < 0 || (running.net === 0 && factor !== null);
    return { amount, factor, tokens: running.tokens, down, elapsedMs };
  }

  // バトルを離れるとき、およびアンドゥ・ロールバックで、記録を捨てる（次の描画を最初の描画として扱う）。
  clear(): void {
    this.lastStep = null;
    this.last = {};
    this.active = {};
    this.pending = {};
    this.thoughts = {};
    this.lost = {};
    this.startups = {};
    this.cut = {};
    this.plates = {};
    this.fallen = {};
  }
}
