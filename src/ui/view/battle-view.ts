// [M-UI-HUD] 盤面HUDのビューモデル。BattleState と表示専用の値（タイムライン・監視の充足状態）から
// 描画に必要な文字列・数値を組み立てる。HUD は BattleState に含まれず、[M-CORE-DETERMINISM] の対象外である。

import { currentDefense, currentDefenseEfficiencyCenti } from '../../engine/defense.js';
import { isAwaitable, isInstant, isLifePayable } from '../../engine/decision.js';
import { distance, opposingUnits } from '../../engine/resolve/martial.js';
import { partnerOf, partnerSlotOf } from '../../engine/resolve/partner.js';
import {
  effectiveAtk,
  effectiveChargePpCenti,
  effectiveCostAp,
  effectiveCostHp,
  effectiveCostPp,
  effectiveCostVp,
  effectiveDecayApRateCenti,
  effectiveDeployAp,
  effectiveDmgApCenti,
  effectiveDmgHpCenti,
  effectiveDmgPpCenti,
  effectiveDmgVpCenti,
  effectiveGainVp,
  effectiveRange,
  effectiveStepRecovery,
  effectiveStepStartup,
  effectiveStepThought,
} from '../../engine/effective.js';
import { defenseFromApAndEfficiency, levelApDamage, levelHpDamage, levelPpDamage, levelVpDamage } from '../../engine/calc.js';
import { effectsOfParams, type HitEffect } from '../../engine/cue.js';
import { roundDiv } from '../../num/helpers.js';
import { hasFlag } from '../../engine/flags.js';
import { isIdleMind } from '../../engine/idle-mind.js';
import { PARAM_IDS, type ParamId } from '../../engine/params.js';
import type { StepDeps } from '../../engine/pipeline/step.js';
import { simulateTimeline, timelineSpan, type Timeline } from '../../engine/timeline.js';
import type { ActionInstance, BattleState, PauseReason, Side, Unit, WatchKind } from '../../engine/types.js';
import { WATCH_KINDS } from '../../engine/types.js';
import { defaultWatchFlags, evaluateActionWatch, lateFor, lateRunning, plannedState, runningFate, watchFlagsFor, type LateFor, type RunningFate, type WatchDefaultMode, type WatchStatus } from '../../engine/watch.js';
import { correctionSign, formatCenti, formatFactor, formatHp, formatSteps, formatUses, PARAM_LABEL, SYMBOL, WATCH_SYMBOL } from '../format.js';
import type { AssetPose, CreatureMaterial } from '../../data/types.js';
import type { SystemIcon } from '../assets/placeholder.js';
import { isMuso, isSpecialClass, poseOfAction, ROOT_COUNTER_ID, ROOT_MARTIAL_ID } from './figure-motion.js';
import { previewOf, type ActionPreview } from './preview.js';
import { activationRank, sortedActions } from './sort.js';
import { summonOmensOf, type SummonOmen } from './summon-omen.js';

export interface ChipView {
  readonly kind: 'SLIP' | 'BUFF' | 'DEBUFF';
  readonly label: string;
  readonly value: string; // 小数第2位まで（[M-UI-HUD]［数値書式］2）
  readonly sign: '+' | '−' | '';
}

export interface RunningCardView {
  readonly instanceId: string | null;
  readonly name: string;
  readonly phase: 'STARTUP' | 'RECOVERY';
  readonly system: AssetPose | null; // 実行中のアクションの系統（[M-UI-HUD]【立ち絵の動き】「系統の向き」）
  readonly muso: boolean; // 実行中のアクションが無想であること（[M-UI-HUD]【立ち絵の動き】「無想の示し方」）
  readonly special: boolean; // 実行中のアクションが特殊枠のアクションであること（同「特殊の示し方」）
  readonly effects: readonly HitEffect[]; // 実行中のアクションが持つHP以外の効果（同「効果の印」「溜めの予告」）
  readonly stateLabel: '発生中' | '硬直中';
  readonly steps: string; // 経過 / 基準（残N）
  readonly elapsed: number;
  readonly required: number;
  readonly atk: number;
  readonly defense: number;
}

export interface PlateView {
  readonly unitId: string;
  readonly side: Side;
  readonly posIdx: number;
  readonly name: string;
  readonly roleName: string | null;
  readonly isMaster: boolean;
  readonly hp: string; // 現在HP / 最大HP
  readonly hpValue: number;
  readonly hpMax: number;
  readonly vp: number;
  readonly pp: number;
  readonly ap: number;
  readonly defense: number; // 実効防御力（[M-CALC-EFFECTIVE]）
  readonly defenseEfficiencyCenti: number; // 現在の防御効率（[M-UI-HUD]「上書きの示し方」の防の式に用いる）
  readonly thought: number; // 思考中ステートの蓄積ステップ数
  readonly rootOmen: number; // [M-UI-HUD]「終の一拍の前触れ」の強さ（0〜100。0は示さない）
  readonly chips: readonly ChipView[];
  readonly running: RunningCardView | null;
  readonly figure: string | null; // 立ち絵の実体のURL。Null はプレースホルダ
  readonly standing: string | null; // 構えを持たない元の立ち絵の実体のURL（[M-UI-HUD]「防壁の殻」「位置」）
  readonly isCreature: boolean;
  readonly material: CreatureMaterial | null; // 仮身の材（[M-UI-HUD]「仮身の結びとほどけ」）。セインの仮身は KI。仮身でなければ Null
  readonly ki: number; // [M-UI-HUD]「身を満たす気」の残りの割合（0〜1）
  readonly wall: WallView | null; // [M-UI-HUD]「防壁の殻」。現在APが0なら Null
}

// [M-UI-HUD]「防壁の殻」「高さ」。プレートの上端から立ち絵の表示枠の上端までの高さに対する割合（0〜1）。
// 示すのは現在APの厚さだけとする（「示す値」）。
export interface WallView {
  readonly height: number;
}

// ［実効消費コスト］払えないリソースは short で示し、一覧上で見分けられるようにする。
export interface CostView {
  readonly label: string;
  readonly value: number;
  readonly short: boolean;
}

export interface WatchToggleView {
  readonly kind: WatchKind;
  readonly symbol: string;
  readonly on: boolean;
  readonly status: WatchStatus;
}

// [M-UI-HUD]「効き目の示し方」アクションが何をどれだけ起こすかの1件。
export interface EffectView {
  readonly kind: 'HIT' | 'WALL' | 'MIND' | 'BUFF' | 'SUMMON' | 'DEFENSE';
  readonly cap: string;
  readonly parts: readonly string[];
}

export interface ActionCardView {
  readonly instanceId: string;
  readonly unitId: string;
  readonly side: Side;
  readonly name: string;
  readonly description: string | null; // [M-STATE-ACTIONMASTER] 効果説明
  readonly effects: readonly EffectView[]; // [M-UI-HUD]「効き目の示し方」
  readonly icon: SystemIcon | null;
  readonly rank: 0 | 1 | 2 | 3;
  readonly executable: boolean;
  readonly awaitable: boolean; // [M-UI-PLAYBACK]「使えるまで進める」思考の蓄積だけが足りない自軍の手
  readonly lifePay: boolean; // [M-PIPE-SUICIDE]「命を払い切る指示（主人公）」
  readonly running: boolean; // 実行中（発生中・硬直中の実行対象）
  readonly sealed: boolean; // 封印蓄積値が 1.00 に達している
  readonly isCopy: boolean; // ［写し］コピーで得たインスタンス
  readonly thoughtProgress: number; // 思考蓄積の充足率（0〜100、必要思考0は100）
  readonly rootImminent: boolean; // [M-UI-HUD]「終の一拍の前触れ」「直前」
  readonly uses: string;
  readonly stepThought: number;
  readonly stepStartup: number;
  readonly stepRecovery: number;
  readonly costs: readonly CostView[];
  readonly range: number | null;
  readonly atk: number | null;
  readonly harm: string | null; // [M-UI-HUD]「削る量」命中した対象から削る量（武技でなければ null）
  readonly gain: string | null; // [M-UI-HUD]「得る気」「得る守り」使った後のPPと防御力（どちらも得なければ null）
  readonly harmBlocked: boolean; // [M-UI-HUD]「防がれる手」
  readonly outOfRange: boolean; // [M-UI-HUD]「届かない手」
  readonly idle: boolean; // [M-UI-HUD]「何も得られない心気のカード」
  readonly seal: string | null; // 封印蓄積値（0.00 は描画しない）
  readonly watch: readonly WatchToggleView[];
  readonly watchChanged: boolean; // [M-UI-HUD]「監視トグルを出すカード」監視のON/OFFを初めの状態から変えたカード
}

// [M-FIELD-GRID] 盤面の4マス。マスごとに、ユニットプレート・実行中カード・アクション一覧を縦に並べる。
export interface BoardColumnView {
  readonly posIdx: number;
  readonly plate: PlateView | null; // 空きマスは Null
  readonly cards: readonly ActionCardView[];
}

export interface SummonOmenView extends SummonOmen {
  readonly names: readonly string[];
}

export interface BattleView {
  readonly step: number;
  readonly plates: readonly PlateView[];
  readonly columns: readonly BoardColumnView[];
  // 発生中アクションの着弾予測。戦域の対象マスへ重ねて示す。
  readonly stamps: readonly ForecastStamp[];
  readonly omens: readonly SummonOmenView[]; // 「召喚の前触れ」
  readonly cards: readonly ActionCardView[];
  readonly cardsUnitId: string | null;
  readonly timeline: Timeline;
  readonly preview: ActionPreview | null;
  readonly previewFireStep: number | null; // preview の発動（中断は成立）のステップ
  // 選択中・実行中の見込みをユニットプレートへ反映する値。
  readonly previewInstanceId: string | null; // preview の対象のアクション
  readonly pauseReason: PauseReason | null;
  readonly instructable: boolean;
}

function iconOf(action: ActionInstance): SystemIcon | null {
  return iconOfFlags(action.sys_flags);
}

// 系統フラグから系統の印（[M-UI-INTERMISSION]「資質の詳細」も同じ印を用いる）。
export function iconOfFlags(flags: ActionInstance['sys_flags']): SystemIcon | null {
  if (hasFlag(flags, 'FLAG_MARTIAL')) return 'MARTIAL';
  if (hasFlag(flags, 'FLAG_STANCE')) return 'STANCE';
  if (hasFlag(flags, 'FLAG_MIND')) return 'MIND';
  if (hasFlag(flags, 'FLAG_SUMMON')) return 'SUMMON';
  if (hasFlag(flags, 'FLAG_SWAP')) return 'SWAP';
  return null;
}

// ［補正チップ］被スリップ量 → 被バフ量 → 被デバフ量の順、各群は [M-STATE-PARAMIDS] の行順。
function chipsOf(unit: Unit): ChipView[] {
  const chips: ChipView[] = [];
  if (unit.slip !== 0) {
    chips.push({ kind: 'SLIP', label: '灼け', value: formatCenti(unit.slip), sign: '' });
  }
  for (const kind of ['BUFF', 'DEBUFF'] as const) {
    const source = kind === 'BUFF' ? unit.buff : unit.debuff;
    for (const id of PARAM_IDS) {
      const value = source[id as ParamId];
      if (value !== 0) {
        chips.push({ kind, label: PARAM_LABEL[id] ?? id, value: formatCenti(value), sign: correctionSign(id, kind) });
      }
    }
  }
  return chips;
}

function runningOf(unit: Unit, actionName: (action: ActionInstance) => string): RunningCardView | null {
  if (unit.state !== 'STARTUP' && unit.state !== 'RECOVERY') {
    return null;
  }
  const action = unit.acts.find((candidate) => candidate.instance_id === unit.last_act?.instance_id);
  const startup = unit.state === 'STARTUP';
  const elapsed = startup ? unit.elapsed_startup : unit.elapsed_recovery;
  const required = startup ? (action === undefined ? 0 : effectiveStepStartup(unit, action)) : unit.applied_recovery;
  return {
    instanceId: unit.last_act?.instance_id ?? null,
    name: action === undefined ? (unit.last_act?.class_id ?? '─') : actionName(action),
    phase: startup ? 'STARTUP' : 'RECOVERY',
    system: unit.last_act === null ? null : poseOfAction(unit.last_act.class_id, unit.last_act.sys_flags, action?.base_params ?? unit.last_act.params),
    muso: unit.last_act !== null && isMuso(unit.last_act.sys_flags, action?.base_params ?? unit.last_act.params),
    special: unit.last_act !== null && isSpecialClass(unit.last_act.class_id),
    effects: action === undefined ? [] : effectsOfParams(action.base_params),
    stateLabel: startup ? '発生中' : '硬直中',
    steps: formatSteps(elapsed, required),
    elapsed,
    required,
    atk: action === undefined ? 0 : effectiveAtk(unit, action),
    defense: currentDefense(unit),
  };
}

export interface UnitNaming {
  readonly displayName: (unit: Unit) => string;
  readonly roleName: (unit: Unit) => string | null;
  readonly actionName: (action: ActionInstance) => string;
  // [M-STATE-ACTIONMASTER] 効果説明（UI表示専用）。未執筆のレコードはプレースホルダ（[I-PLAN-TEXT]）。
  // [M-DATA-CREATUREMASTER] 召喚で配置される仮身の表示名。
  readonly creatureName?: (creatureId: string) => string;
  readonly creatureMaxHp?: (creatureId: string) => number;
  readonly actionDescription?: (action: ActionInstance) => string | null;
  // [I-PLAN-ASSETS] 盤面の立ち絵の実体（表示アセットマスタの STANDING）。Null はプレースホルダの人形。
  readonly figure?: (unit: Unit) => string | null;
  // [M-UI-HUD]「防壁の殻」「位置」構えを持たない元の立ち絵の実体。無ければ figure を用いる。
  readonly standing?: (unit: Unit) => string | null;
  // [M-DATA-CREATUREMASTER] 仮身の材。
  readonly material?: (unit: Unit) => CreatureMaterial | null;
}

// [M-UI-HUD]「防壁の殻」「高さ」張った防壁の残りの割合（現在AP ÷ 直近の展開AP）。直近の展開APが 0 のときは 1。
function wallOf(unit: Unit): WallView | null {
  if (unit.ap <= 0) {
    return null;
  }
  return { height: unit.deployed_ap <= 0 ? 1 : Math.min(unit.ap / unit.deployed_ap, 1) };
}

// [M-UI-HUD]「身を満たす気」「高さ」直近の充填PPに対する残りの割合。充填の記録が無いPPは満ちたものとする。
function kiOf(unit: Unit): number {
  if (unit.pp <= 0 || unit.hp <= 0) {
    return 0;
  }
  return unit.charged_pp <= 0 ? 1 : Math.min(unit.pp / unit.charged_pp, 1);
}

function plateOf(unit: Unit, naming: UnitNaming): PlateView {
  return {
    unitId: unit.unit_id,
    side: unit.side,
    posIdx: unit.pos_idx,
    name: naming.displayName(unit),
    roleName: naming.roleName(unit),
    isMaster: unit.unit_kind === 'MASTER',
    hp: formatHp(unit.hp, unit.max_hp),
    hpValue: Math.max(unit.hp, 0),
    hpMax: unit.max_hp,
    vp: unit.vp,
    pp: unit.pp,
    ap: unit.ap,
    defense: currentDefense(unit),
    defenseEfficiencyCenti: currentDefenseEfficiencyCenti(unit),
    thought: unit.elapsed_thought,
    rootOmen: rootOmenOf(unit),
    chips: chipsOf(unit),
    running: runningOf(unit, naming.actionName),
    figure: naming.figure?.(unit) ?? null,
    standing: (naming.standing ?? naming.figure)?.(unit) ?? null,
    isCreature: unit.unit_kind === 'CREATURE',
    material: unit.unit_kind !== 'CREATURE' ? null : unit.side === 'MINE' ? 'KI' : (naming.material?.(unit) ?? null),
    ki: kiOf(unit),
    wall: wallOf(unit),
  };
}

// [M-UI-HUD]「勝敗を決めるHPの帯」今の幅と、減る前の幅（いずれも百分率）。マスターでなければ null。
export function hpBarOf(plate: Pick<PlateView, 'isMaster' | 'hpValue' | 'hpMax'>, amount: number): { readonly now: number; readonly from: number } | null {
  if (!plate.isMaster) {
    return null;
  }
  const percent = (hp: number): number => Math.min((hp * 100) / plate.hpMax, 100);
  return { now: percent(plate.hpValue), from: percent(plate.hpValue - Math.min(amount, 0)) };
}

// [M-UI-HUD]「終の一拍の前触れ」。マスターが思考中のまま、拍止めの必要思考に達してから終の一拍の必要思考に達するまでの
// 進みを 10〜100 の10刻みで返す（毎フレームの描き替えを抑える）。示さないときは 0。
export const ROOT_OMEN_IMMINENT_PERCENT = 90; // 終の一拍の必要思考に対する割合。これ以上でカードも明滅させる

function rootOmenOf(unit: Unit): number {
  if (unit.unit_kind !== 'MASTER' || unit.state !== 'THOUGHT') {
    return 0;
  }
  const strike = unit.acts.find((action) => action.master_ref === ROOT_MARTIAL_ID);
  const counter = unit.acts.find((action) => action.master_ref === ROOT_COUNTER_ID);
  if (strike === undefined || counter === undefined || strike.uses_left === 0) {
    return 0;
  }
  const from = effectiveStepThought(unit, counter);
  const to = effectiveStepThought(unit, strike);
  if (unit.elapsed_thought < from || to <= from) {
    return 0;
  }
  const ratio = Math.min((unit.elapsed_thought - from) / (to - from), 1);
  return 10 + Math.floor(ratio * 9) * 10;
}

// 敵のマスターの終の一拍が、必要思考の9割に達したか（カードの明滅）。
function rootImminentOf(unit: Unit, action: ActionInstance): boolean {
  return (
    unit.side === 'FOE' &&
    action.master_ref === ROOT_MARTIAL_ID &&
    rootOmenOf(unit) > 0 &&
    unit.elapsed_thought * 100 >= effectiveStepThought(unit, action) * ROOT_OMEN_IMMINENT_PERCENT
  );
}

// 実効消費コストと、そのリソースが現在値で払えるかどうか。
// HPのみ支払い後に残る必要があり（[M-PIPE-SUICIDE] 自滅の禁止）、他は同値まで払える。
function costsOf(unit: Unit, action: ActionInstance): CostView[] {
  const entries: CostView[] = [
    { label: 'HP', value: effectiveCostHp(unit, action), short: unit.hp <= effectiveCostHp(unit, action) },
    { label: 'VP', value: effectiveCostVp(unit, action), short: unit.vp < effectiveCostVp(unit, action) },
    { label: 'PP', value: effectiveCostPp(unit, action), short: unit.pp < effectiveCostPp(unit, action) },
    { label: 'AP', value: effectiveCostAp(unit, action), short: unit.ap < effectiveCostAp(unit, action) },
  ];
  return entries.filter((entry) => entry.value !== 0); // ［数値書式］8 既定値の非描画
}

const SEAL_LIMIT_CENTI = 100;

const INTERFERE_LABEL = { PUSH: '斥け', PULL: '招き', BOTH: '斥け／招き' } as const;

// [M-UI-HUD]「命中時の効果」[M-RESOLVE-MARTIAL] の解決順に、命中した対象それぞれへ及ぶ効果を実効値で並べる。
// ダメージはレベル補正後の値とする。既定値のものは描画しない（［数値書式］8）。
function hitEffectsOf(state: BattleState, unit: Unit, action: ActionInstance): string[] {
  if (!hasFlag(action.sys_flags, 'FLAG_MARTIAL')) {
    return [];
  }
  return [...damagePartsOf(state, unit, action), ...hitExtrasOf(action.base_params)];
}

// 命中した対象から削る量。HP・VP・PP・AP の順に、0 でないものだけを並べる。
function damagePartsOf(state: BattleState, unit: Unit, action: ActionInstance): string[] {
  return damageTexts(
    {
      dmg_hp: effectiveDmgHpCenti(unit, action),
      dmg_vp: effectiveDmgVpCenti(unit, action),
      dmg_pp: effectiveDmgPpCenti(unit, action),
      dmg_ap: effectiveDmgApCenti(unit, action),
    },
    state.scene_level,
  );
}

type DamageCoefficients = Pick<ActionInstance['base_params'], 'dmg_hp' | 'dmg_vp' | 'dmg_pp' | 'dmg_ap'>;

function damageTexts(centi: DamageCoefficients, level: number): string[] {
  const damages: readonly [string, number][] = [
    ['HP', levelHpDamage(centi.dmg_hp, level)],
    ['VP', levelVpDamage(centi.dmg_vp)],
    ['PP', levelPpDamage(centi.dmg_pp, level)],
    ['AP', levelApDamage(centi.dmg_ap)],
  ];
  return damages.filter(([, value]) => value !== 0).map(([label, value]) => `${label} −${value}`);
}

// [M-UI-HUD]「削る量」カードの攻撃力の後ろに添える語。何も削らない武技は、命中時の効果の先頭の語を示す。
function harmText(damages: readonly string[], params: ActionInstance['base_params']): string | null {
  return damages.length > 0 ? damages.join(' ') : (hitExtrasOf(params)[0] ?? null);
}

// [M-UI-HUD]「削る量」バトルの外では、補正の無い基礎値から、次に挑むシーンのレベルで求める。
export function baseDamagesOf(params: ActionInstance['base_params'], level: number): string[] {
  return damageTexts(params, level);
}

export function baseHarmOf(params: ActionInstance['base_params'], level: number): string | null {
  return harmText(baseDamagesOf(params, level), params);
}

// 命中時の効果のうち、ダメージを除く部分（中断・封印・灼け・デバフ・剥奪・写し・位置干渉）。
// ダメージはシーンのレベルで変わるため、バトルの外（[M-UI-INTERMISSION]「資質の詳細」）ではこれだけを示す。
function hitExtrasOf(params: ActionInstance['base_params']): string[] {
  const parts: string[] = [];
  if (params.stun) {
    parts.push('中断');
  }
  if (params.give_seal !== 0) {
    parts.push(`封印 +${formatCenti(params.give_seal)}`);
  }
  if (params.give_slip !== 0) {
    parts.push(`灼け ${formatCenti(params.give_slip)}`);
  }
  for (const id of PARAM_IDS) {
    const value = params.give_debuff[id] ?? 0;
    if (value !== 0) {
      parts.push(`${PARAM_LABEL[id] ?? id} ${correctionSign(id, 'DEBUFF')}${formatCenti(value)}`);
    }
  }
  if (params.strip_rate !== 0) {
    parts.push(`剥奪 ${params.strip_rate}%`);
  }
  if (params.initial_copy_val !== 0) {
    parts.push(`写し ${formatCenti(params.initial_copy_val)}`);
  }
  if (params.interfere_pos !== 'NONE') {
    parts.push(INTERFERE_LABEL[params.interfere_pos]);
  }
  return parts;
}

interface EffectValues {
  readonly hit: readonly string[]; // 命中時の効果。武技でなければ空
  readonly deployAp: number;
  readonly decayCenti: number;
  readonly gainVp: number;
  readonly chargeCenti: number;
  readonly stepsWhileActing: number; // 必要発生＋必要硬直
}

// [M-UI-HUD]「効き目の示し方」の順に、既定値でないものを並べる。
function effectsOfValues(params: ActionInstance['base_params'], values: EffectValues, creatureName: (id: string) => string): EffectView[] {
  const effects: EffectView[] = [];
  const add = (kind: EffectView['kind'], cap: string, parts: readonly string[]): void => {
    if (parts.length > 0) {
      effects.push({ kind, cap, parts });
    }
  };
  add('HIT', '命中時', values.hit);
  if (values.deployAp !== 0) {
    const wall = [`${SYMBOL.ap} ${values.deployAp}`];
    if (params.target_scope === 'PARTY') {
      wall.push('自陣の全員');
    }
    if (values.decayCenti !== 0) {
      wall.push(`着地で ×${formatFactor((100 - values.decayCenti) / 100)}`);
    }
    add('WALL', '壁', wall);
  }
  add('MIND', '気', [
    ...(values.gainVp === 0 ? [] : [`${SYMBOL.vp} +${values.gainVp}`]),
    ...(values.chargeCenti === 0 ? [] : [`${SYMBOL.pp} = ${SYMBOL.vp}×${formatFactor(values.chargeCenti / 100)}`]),
  ]);
  add(
    'BUFF',
    '付与',
    PARAM_IDS.filter((id) => (params.give_buff[id] ?? 0) !== 0).map(
      (id) => `${PARAM_LABEL[id] ?? id} ${correctionSign(id, 'BUFF')}${formatCenti(params.give_buff[id] ?? 0)}`,
    ),
  );
  add('SUMMON', '仮身', params.summon_id === null ? [] : [creatureName(params.summon_id)]);
  if (params.def_efficiency !== 100 && values.stepsWhileActing > 0) {
    add('DEFENSE', '発・硬の間', [`${SYMBOL.defense} ×${formatFactor(params.def_efficiency / 100)}`]);
  }
  return effects;
}

function cardEffectsOf(state: BattleState, unit: Unit, action: ActionInstance, naming: UnitNaming): EffectView[] {
  return effectsOfValues(
    action.base_params,
    {
      hit: hitEffectsOf(state, unit, action),
      deployAp: effectiveDeployAp(unit, action),
      decayCenti: effectiveDecayApRateCenti(unit, action),
      gainVp: effectiveGainVp(unit, action),
      chargeCenti: effectiveChargePpCenti(unit, action),
      stepsWhileActing: effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action),
    },
    (id) => naming.creatureName?.(id) ?? '─',
  );
}

// [M-UI-INTERMISSION]「説明の帯」バトルの外では補正が無いため基礎値で示し、レベルで変わるダメージを除く。
export function baseEffectsOf(params: ActionInstance['base_params'], martial: boolean, creatureName: (id: string) => string): EffectView[] {
  return effectsOfValues(
    params,
    {
      hit: martial ? hitExtrasOf(params) : [],
      deployAp: params.deploy_ap,
      decayCenti: params.decay_ap,
      gainVp: params.gain_vp,
      chargeCenti: params.charge_pp,
      stepsWhileActing: params.step_startup + params.step_recovery,
    },
    creatureName,
  );
}

// [M-UI-HUD]「防がれる手」射程内の相手がいて、そのすべての現在の防御力が攻撃力を上回る。
function blockedNow(state: BattleState, unit: Unit, action: ActionInstance): boolean {
  const targets = opposingUnits(state.units, unit.side).filter((target) => distance(unit.pos_idx, target.pos_idx) <= effectiveRange(unit, action));
  return targets.length > 0 && targets.every((target) => effectiveAtk(unit, action) < currentDefense(target));
}

// 「届かない手」相手がいて、そのいずれも射程内にいない。
function outOfRangeNow(state: BattleState, unit: Unit, action: ActionInstance): boolean {
  const foes = opposingUnits(state.units, unit.side);
  return foes.length > 0 && foes.every((target) => distance(unit.pos_idx, target.pos_idx) > effectiveRange(unit, action));
}

// 「いま出せば当たる手」発動の時点で命中すると監視が判定した手は、今は防がれていても、防がれる手・届かない手として示さない。
function hitsIfUsedNow(state: BattleState, action: ActionInstance): boolean {
  const met = state.watch_prev_met[action.instance_id];
  return met !== undefined && (met.HIT_FRONT || met.HIT_BACK);
}

// [M-UI-HUD]「得る守り」発動後の防御力。武技を兼ねる手は削る量を示すため、添えない。
function wallText(deployAp: number, efficiencyCenti: number, martial: boolean): string | null {
  return martial || deployAp === 0 ? null : `${SYMBOL.defense} ${defenseFromApAndEfficiency(deployAp, efficiencyCenti)}`;
}

function joinGains(...parts: readonly (string | null)[]): string | null {
  const shown = parts.filter((part) => part !== null);
  return shown.length === 0 ? null : shown.join(' ');
}

function gainTextOf(unit: Unit, action: ActionInstance): string | null {
  const martial = hasFlag(action.sys_flags, 'FLAG_MARTIAL');
  return joinGains(chargeTextOf(unit, action), wallText(effectiveDeployAp(unit, action), action.base_params.def_efficiency, martial));
}

// [M-UI-HUD]「得る気」いま使ったときの、コストを払って発動した後のPP（[M-RESOLVE-MIND]#2〜#4）。
function chargeTextOf(unit: Unit, action: ActionInstance): string | null {
  const chargeCenti = effectiveChargePpCenti(unit, action);
  if (!hasFlag(action.sys_flags, 'FLAG_MIND') || chargeCenti === 0) {
    return null;
  }
  const vp = Math.max(unit.vp - effectiveCostVp(unit, action), 0) + effectiveGainVp(unit, action);
  const pp = Math.max(unit.pp - effectiveCostPp(unit, action), 0);
  return `${SYMBOL.pp} ${Math.max(pp, roundDiv(vp * chargeCenti, 100))}`;
}

export function baseGainOf(params: ActionInstance['base_params']): string | null {
  return joinGains(baseChargeOf(params), wallText(params.deploy_ap, params.def_efficiency, params.range > 0));
}

// バトルの外ではVPが定まらないため、式で示す。
function baseChargeOf(params: ActionInstance['base_params']): string | null {
  if (params.charge_pp === 0 || params.range > 0) {
    return null;
  }
  const gain = params.gain_vp === 0 ? '' : `${SYMBOL.vp} +${params.gain_vp} `;
  return `${gain}${SYMBOL.pp}=${SYMBOL.vp}×${formatFactor(params.charge_pp / 100)}`;
}

// 初めの状態は、ステップ0では設定の既定、途中で加わったインスタンスでは系統別の既定（[M-UI-WATCH]）。
function watchChangedOf(state: BattleState, action: ActionInstance, mode: WatchDefaultMode): boolean {
  const flags = state.watching[action.instance_id];
  if (flags === undefined) {
    return false;
  }
  return [watchFlagsFor(action, mode), defaultWatchFlags(action)].every((initial) => WATCH_KINDS.some((kind) => flags[kind] !== initial[kind]));
}

function cardOf(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps, naming: UnitNaming, watchDefault: WatchDefaultMode): ActionCardView {
  const rank = activationRank(state, unit, action);
  const martial = hasFlag(action.sys_flags, 'FLAG_MARTIAL');
  const thought = effectiveStepThought(unit, action);
  const running = unit.state !== 'THOUGHT' && unit.last_act?.instance_id === action.instance_id;
  return {
    instanceId: action.instance_id,
    unitId: unit.unit_id,
    side: unit.side,
    name: naming.actionName(action),
    description: naming.actionDescription?.(action) ?? null,
    effects: cardEffectsOf(state, unit, action, naming),
    icon: iconOf(action),
    rank,
    executable: rank === 0 && unit.side === 'MINE',
    awaitable: unit.side === 'MINE' && isAwaitable(state, unit, action),
    lifePay: isLifePayable(state, unit, action),
    running,
    sealed: action.seal_accum >= SEAL_LIMIT_CENTI,
    isCopy: action.is_copy,
    rootImminent: rootImminentOf(unit, action),
    thoughtProgress: thought === 0 ? 100 : Math.min(Math.round((unit.elapsed_thought * 100) / thought), 100),
    uses: formatUses(action.uses_left, action.uses_initial),
    stepThought: thought,
    stepStartup: effectiveStepStartup(unit, action),
    stepRecovery: effectiveStepRecovery(unit, action),
    costs: costsOf(unit, action),
    range: martial ? effectiveRange(unit, action) : null,
    atk: martial ? effectiveAtk(unit, action) : null,
    harm: martial ? harmText(damagePartsOf(state, unit, action), action.base_params) : null,
    gain: gainTextOf(unit, action),
    harmBlocked: martial && !hitsIfUsedNow(state, action) && blockedNow(state, unit, action),
    outOfRange: martial && !hitsIfUsedNow(state, action) && outOfRangeNow(state, unit, action),
    idle: unit.side === 'MINE' && !running && isIdleMind(unit, action),
    seal: action.seal_accum === 0 ? null : formatCenti(action.seal_accum),
    // [M-UI-WATCH] 監視トグルは自軍アクションに対して設ける。敵軍のカードは提示のみで切り替えを持たない。
    watch: unit.side === 'MINE' ? watchTogglesOf(state, unit, action, deps) : [],
    watchChanged: unit.side === 'MINE' && watchChangedOf(state, action, watchDefault),
  };
}

function watchTogglesOf(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps): WatchToggleView[] {
  const evaluation = evaluateActionWatch(state, unit, action, deps);
  return WATCH_KINDS.map((kind) => ({
    kind,
    symbol: WATCH_SYMBOL[kind],
    on: state.watching[action.instance_id]?.[kind] ?? false,
    status: evaluation[kind].status,
  }));
}

// ［判定プレビュー］任意のアクションインスタンスに対する見込み。カードのホバーなど、
// 画面側が随時に問い合わせるための入口であり、ビュー全体の再構築を伴わない。
function ownerOf(state: BattleState, instanceId: string): { unit: Unit; action: ActionInstance } | null {
  for (const unit of state.units) {
    if (unit === null) {
      continue;
    }
    const action = unit.acts.find((candidate) => candidate.instance_id === instanceId);
    if (action !== undefined) {
      return { unit, action };
    }
  }
  return null;
}

// ［判定プレビュー］戦域の各マスへ重ねる着弾の見込み。発生中アクションについては常に、
// 選択中・注目中のアクションについては仮定として示す。体勢と心気は、実行するユニット自身のマスに
// 発動後の値（effects）を示す（「戦域への提示」）。
export interface ForecastStamp {
  readonly unitId: string; // 攻撃側
  readonly side: Side; // 攻撃側の陣営
  readonly posIdx: number; // 提示するマス
  // OUT・CANCEL は、仮定のもとで着弾しなくなる札（「着弾しなくなる札」）。LATE は「終の一拍に間に合わない手」。
  readonly kind: 'HIT' | 'MISS' | 'INTERRUPT' | 'STANCE' | 'MIND' | 'SWAP' | 'SUMMON' | 'VANISH' | 'THOUGHT_LOST' | 'OUT' | 'CANCEL' | 'LATE';
  readonly running: boolean; // 発生中の実行アクション（仮定ではない）
  readonly actionName: string;
  readonly atk: number;
  readonly defense: number; // 対象の実効防御力（中断は自身の防御力）
  readonly damage: number;
  readonly hpBefore: number;
  readonly hpAfter: number;
  readonly fireStep: number; // 発動（中断は成立）のステップ
  readonly effects?: readonly StampEffect[]; // 体勢・心気の発動後の値
  readonly posIdxAfter?: number; // 隊列交代の後の位置
  readonly thoughtLost?: number; // 隊列交代・召喚・「思考を失う被弾」で失う経過思考（0 は省略）
  readonly startupLost?: number; // 「発生を失う見込み」発生中の手が中断される時点の経過発生（示さないときは省略）
  readonly creatureName?: string; // 召喚で配置される、または撤去される（VANISH）クリーチャーの表示名
  readonly mainEffect?: string; // HPを削らない武技の命中で、ダメージに代えて示す語
  // 「注目中の仮定を映す札」仮定で変わった札に添える、素の見込み。from が Null の札は新たに生じる。省略は変わらない札。
  readonly change?: { readonly from: Pick<ForecastStamp, 'kind' | 'damage'> | null };
}

export interface StampEffect {
  readonly key: 'DEF' | 'VP' | 'PP';
  readonly before: number;
  readonly after: number;
}

function isRunning(unit: Unit, action: ActionInstance): boolean {
  return unit.state === 'STARTUP' && unit.last_act?.instance_id === action.instance_id;
}

// ［判定プレビュー］「提示の順序」発動するステップ。実行中は経過発生ステップ数を差し引く。
export function fireStepOf(state: BattleState, unit: Unit, action: ActionInstance, preview: ActionPreview): number {
  if (preview.kind === 'INTERRUPT') {
    return state.step + preview.steps;
  }
  const startup = effectiveStepStartup(unit, action);
  return state.step + Math.max(isRunning(unit, action) ? startup - unit.elapsed_startup : startup, 0);
}

// 「思考を失う被弾」「発生を失う見込み」これに満たない喪失は示さない（暫定値）。
const SHOWN_LOSS = 10;

function forecastOf(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  preview: ActionPreview,
  naming: UnitNaming,
): ForecastStamp[] {
  const martial = hasFlag(action.sys_flags, 'FLAG_MARTIAL');
  if (!martial && !['INTERRUPT', 'STANCE', 'MIND', 'SWAP', 'SUMMON'].includes(preview.kind)) {
    return [];
  }
  const base = {
    unitId: unit.unit_id,
    side: unit.side,
    running: isRunning(unit, action),
    actionName: naming.actionName(action),
    atk: martial ? effectiveAtk(unit, action) : 0,
    fireStep: fireStepOf(state, unit, action, preview),
  };
  const self = { ...base, posIdx: unit.pos_idx, defense: currentDefense(unit), damage: 0, hpBefore: unit.hp, hpAfter: unit.hp };
  // 中断が予測される場合は着弾・発動しない。成立位置は実行するユニット自身のマスに示す（[M-UI-HUD]［判定プレビュー］）。
  if (preview.kind === 'INTERRUPT') {
    const startupLost = base.running ? unit.elapsed_startup + preview.steps : 0;
    return [{ ...self, kind: 'INTERRUPT', ...(startupLost >= SHOWN_LOSS ? { startupLost } : {}) }];
  }
  if (preview.kind === 'STANCE') {
    return [{ ...self, kind: 'STANCE', effects: [{ key: 'DEF', before: preview.defenseBefore, after: preview.defenseAfter }] }];
  }
  if (preview.kind === 'MIND') {
    const vp = { key: 'VP' as const, before: preview.vpBefore, after: preview.vpBefore + preview.gainVp };
    const pp = { key: 'PP' as const, before: preview.ppBefore, after: preview.raises ? preview.targetPp : preview.ppBefore };
    return [{ ...self, kind: 'MIND', effects: [vp, pp] }];
  }
  if (preview.kind === 'SWAP') {
    // 「召喚と隊列交代の札」入れ替わる二人それぞれのマスへ、移る先と失う思考を示す。
    return [unit, partnerOf(state.units, unit)].flatMap((mover) =>
      mover === null
        ? []
        : [
            {
              ...self,
              kind: 'SWAP' as const,
              posIdx: mover.pos_idx,
              posIdxAfter: partnerSlotOf(mover.pos_idx),
              ...(mover.state === 'THOUGHT' && mover.elapsed_thought > 0 ? { thoughtLost: mover.elapsed_thought } : {}),
            },
          ],
    );
  }
  if (preview.kind === 'SUMMON') {
    // 「召喚と隊列交代の札」現れるマスへ示す。撤去される既存のクリーチャー（[M-RESOLVE-SUMMON]）は、その上に「消える」と示す。
    const at = { ...self, posIdx: partnerSlotOf(unit.pos_idx) };
    const summon: ForecastStamp = { ...at, kind: 'SUMMON', creatureName: naming.creatureName?.(preview.creatureId) ?? '─' };
    const old = state.units[at.posIdx] ?? null;
    const vanish: ForecastStamp[] = old === null ? [] : [{ ...at, kind: 'VANISH', creatureName: naming.displayName(old) }];
    // 召喚した者が直ちに思考へ戻るときは、その者のマスへ失う思考を示す（[M-PIPE-INSTANT]#4）。
    const forgets = isInstant(action) && effectiveStepRecovery(unit, action) === 0 && unit.state === 'THOUGHT' && unit.elapsed_thought > 0;
    const lost: ForecastStamp[] = forgets ? [{ ...self, kind: 'THOUGHT_LOST', thoughtLost: unit.elapsed_thought }] : [];
    return [...vanish, summon, ...lost];
  }
  if (preview.kind !== 'MARTIAL') {
    return [];
  }
  const mainEffect = hitEffectsOf(state, unit, action).find((part) => !part.startsWith(`${SYMBOL.hp} `));
  // 見込みは発動ステップの開始時点の値（preview）。提示するマスは、対象ユニットの現在のマスとする。
  return preview.targets.flatMap((target) => {
    const victim = state.units.find((candidate) => candidate?.unit_id === target.unitId);
    if (victim === null || victim === undefined) {
      return [];
    }
    return [
      {
        ...base,
        posIdx: victim.pos_idx,
        kind: target.hit ? ('HIT' as const) : ('MISS' as const),
        defense: target.defense,
        damage: target.damage ?? 0,
        ...(target.hit && (target.damage ?? 0) === 0 && mainEffect !== undefined ? { mainEffect } : {}),
        hpBefore: target.hpBefore,
        hpAfter: target.hpAfter,
        ...(target.hpAfter > 0 && target.thoughtLost >= SHOWN_LOSS ? { thoughtLost: target.thoughtLost } : {}),
      },
    ];
  });
}

// 発生中のユニットの札。発生中でなければ空。発動の前に実行者が倒れる、または決着するなら「不発」とする。
function runningStampsOf(
  state: BattleState,
  unit: Unit,
  deps: StepDeps,
  naming: UnitNaming,
  known: RunningForecast | null = runningForecastOf(state, unit, deps),
): ForecastStamp[] {
  if (known === null) {
    return [];
  }
  const stamps = forecastOf(state, unit, known.action, known.preview, naming);
  return known.fate.kind === 'GONE' ? cancelled(stamps) : stamps;
}

// 発生中のアクションの見込みと行く末。どちらも発動までの展開を要するため、1回の組み立てで1度だけ求めて使い回す。
interface RunningForecast {
  readonly action: ActionInstance;
  readonly preview: ActionPreview;
  readonly fate: RunningFate;
}

function runningForecastOf(state: BattleState, unit: Unit, deps: StepDeps): RunningForecast | null {
  const action = unit.state === 'STARTUP' ? unit.acts.find((candidate) => isRunning(unit, candidate)) : undefined;
  if (action === undefined) {
    return null;
  }
  const fate = runningFate(state, unit, action, deps);
  return { action, preview: previewOf(state, unit, action, deps, fate), fate };
}

function cancelled(stamps: readonly ForecastStamp[]): ForecastStamp[] {
  // 不発なら召喚による撤去も思考の喪失も起こらない
  return stamps
    .filter((stamp) => stamp.kind !== 'VANISH' && stamp.kind !== 'THOUGHT_LOST')
    .map(({ startupLost, ...stamp }) => {
      void startupLost; // 「発生を失う見込み」倒れるときは示さない
      return { ...stamp, kind: 'CANCEL' as const, damage: 0 };
    });
}

// ［判定プレビュー］「不発の見込み」発動の前に実行者が倒れるか、決着するか。発生中でない手は、指示確定したものと仮定して判定する。
function isDoomed(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps): boolean {
  if (isRunning(unit, action)) {
    return runningFate(state, unit, action, deps).kind === 'GONE';
  }
  const planned = plannedState(state, unit.unit_id, action.instance_id, deps);
  const actor = planned?.units.find((candidate) => candidate?.unit_id === unit.unit_id);
  const running = actor?.acts.find((candidate) => candidate.instance_id === action.instance_id);
  if (planned === null || actor === null || actor === undefined || running === undefined || !isRunning(actor, running)) {
    return false; // 即時型はその場で発動する
  }
  return runningFate(planned, actor, running, deps).kind === 'GONE';
}

// ［判定プレビュー］「注目中の仮定を映す札」planUnitId が planInstanceId を指示確定したと仮定したときの、他のユニットの発生中の札。
function plannedStampsOf(state: BattleState, planUnitId: string, planInstanceId: string, deps: StepDeps, naming: UnitNaming): ForecastStamp[] {
  const planned = plannedState(state, planUnitId, planInstanceId, deps);
  const posOf = (unitId: string) => state.units.find((candidate) => candidate?.unit_id === unitId)?.pos_idx;
  return state.units.flatMap((unit) => {
    if (unit === null || unit.unit_id === planUnitId || unit.state !== 'STARTUP') {
      return [];
    }
    const base = runningStampsOf(state, unit, deps, naming);
    const action = unit.acts.find((candidate) => isRunning(unit, candidate));
    const actor = planned?.units.find((candidate) => candidate?.unit_id === unit.unit_id) ?? null;
    const lost = (kind: 'OUT' | 'CANCEL', stamps: readonly ForecastStamp[]): ForecastStamp[] =>
      stamps.map((stamp) => (stamp.kind === 'CANCEL' ? stamp : { ...stamp, kind, damage: 0, change: { from: { kind: stamp.kind, damage: stamp.damage } } }));
    if (action === undefined || planned === null || actor === null || actor.state === 'PENDING_DISCARD') {
      return lost('CANCEL', base); // 即時型で決着する、または実行者が倒れる
    }
    const first = base[0];
    const from = first === undefined ? null : { kind: first.kind, damage: first.damage };
    const interrupted = (steps: number): ForecastStamp[] => {
      const self = forecastOf(state, unit, action, { kind: 'INTERRUPT', steps }, naming);
      return first?.kind === 'INTERRUPT' ? self : self.map((stamp) => ({ ...stamp, change: { from } }));
    };
    if (!isRunning(actor, action)) {
      return interrupted(0); // 即時型のスタンでその場で中断される
    }
    const fate = runningFate(planned, actor, action, deps);
    if (fate.kind === 'GONE') {
      return lost('CANCEL', base);
    }
    if (fate.kind === 'INTERRUPTED') {
      return interrupted(fate.steps);
    }
    // 札は対象のユニットがいま立っているマスに示す（「提示するマス」）
    const actorAction = actor.acts.find((candidate) => candidate.instance_id === action.instance_id) ?? action;
    const next = forecastOf(planned, actor, actorAction, previewOf(planned, actor, actorAction, deps), naming).map((stamp) => {
      const victimId = planned.units.find((candidate) => candidate?.pos_idx === stamp.posIdx)?.unit_id;
      const posIdx = (victimId === undefined ? undefined : posOf(victimId)) ?? stamp.posIdx;
      const before = base.find((candidate) => candidate.posIdx === posIdx) ?? (first?.kind === 'INTERRUPT' ? first : undefined);
      const same = before !== undefined && before.kind === stamp.kind && before.damage === stamp.damage;
      return same ? { ...stamp, posIdx } : { ...stamp, posIdx, change: { from: before === undefined ? null : { kind: before.kind, damage: before.damage } } };
    });
    const missing = base.filter((stamp) => stamp.kind !== 'INTERRUPT' && !next.some((candidate) => candidate.posIdx === stamp.posIdx));
    return [...next, ...lost('OUT', missing)];
  });
}

// ［判定プレビュー］提示の対象は「選択中または実行中のアクション」であり、選択できるのは
// その時点で実行可能な自軍アクションに限る。コスト不足・思考蓄積待ち・封印・敵軍の手札は対象にしない。
export function isPreviewTarget(state: BattleState, unit: Unit, action: ActionInstance): boolean {
  if (unit.state === 'STARTUP' && unit.last_act?.instance_id === action.instance_id) {
    return true; // 実行中（発生中）のアクション
  }
  return unit.side === 'MINE' && activationRank(state, unit, action) === 0;
}

// ［判定プレビュー］ユニットプレートへ反映する見込み値。現在値と異なる項目だけを持つ。
export interface PlateDelta {
  readonly unitId: string;
  readonly tone: 'SELF' | 'DAMAGE'; // 実行側の増減か、被弾側の減少か
  readonly hp: number | null;
  readonly vp: number | null;
  readonly pp: number | null;
  readonly ap: number | null;
}

function changed(before: number, after: number): number | null {
  return before === after ? null : after;
}

// 実行側は実効消費コストの支払い後。コストは指示確定の時点で支払うため（[M-PIPE-P8-DECISION]）、
// 通常アクションでも即座に反映する。発動時に生じる効果（心気の加算VP・充填後PP目標値）は、
// 即時型アクションに限り反映する。実行中アクションのコストは支払い済みのため重ねて差し引かない。
function actorDelta(
  unit: Unit,
  action: ActionInstance,
  preview: ActionPreview,
  running: boolean,
  instant: boolean,
): PlateDelta | null {
  const hp = running ? unit.hp : unit.hp - effectiveCostHp(unit, action);
  let vp = running ? unit.vp : unit.vp - effectiveCostVp(unit, action);
  let pp = running ? unit.pp : unit.pp - effectiveCostPp(unit, action);
  const ap = running ? unit.ap : unit.ap - effectiveCostAp(unit, action);
  if (instant && preview.kind === 'MIND') {
    vp += preview.gainVp;
    pp = preview.raises ? preview.targetPp : pp;
  }
  const delta: PlateDelta = {
    unitId: unit.unit_id,
    tone: 'SELF',
    hp: changed(unit.hp, hp),
    vp: changed(unit.vp, vp),
    pp: changed(unit.pp, pp),
    ap: changed(unit.ap, ap),
  };
  return delta.hp === null && delta.vp === null && delta.pp === null && delta.ap === null ? null : delta;
}

// 対象側は着弾の見込みによるHPの推移。
function targetDeltas(stamps: readonly ForecastStamp[], state: BattleState): PlateDelta[] {
  return stamps.flatMap((stamp) => {
    const victim = state.units[stamp.posIdx];
    if (stamp.kind !== 'HIT' || victim === null || victim === undefined) {
      return [];
    }
    return [{ unitId: victim.unit_id, tone: 'DAMAGE' as const, hp: stamp.hpAfter, vp: null, pp: null, ap: null }];
  });
}

function plateDeltasOf(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  preview: ActionPreview,
  stamps: readonly ForecastStamp[],
): PlateDelta[] {
  // 中断が見込まれる場合も、コストは指示確定の時点で支払い、戻らないため反映する（[M-UI-HUD]「中断の見込みでのコスト」）。
  const running = unit.state === 'STARTUP' && unit.last_act?.instance_id === action.instance_id;
  const instant = isInstant(action);
  const actor = actorDelta(unit, action, preview, running, instant);
  // 通常アクションの着弾は発動時であり、指示の時点では確定しない。対象側は即時型に限り反映する。
  return [...(actor === null ? [] : [actor]), ...(instant ? targetDeltas(stamps, state) : [])];
}

// [M-UI-HUD]［判定語彙］実行できない理由。数値・記号で示すものと、文言マスタに属する
// 完結した文（相方に関する理由）とを分ける。
export type LockReason =
  | { readonly kind: 'RUNNING'; readonly stateLabel: '発生中' | '硬直中' }
  | { readonly kind: 'SEALED'; readonly seal: string }
  | { readonly kind: 'NO_USES' }
  | { readonly kind: 'THOUGHT'; readonly elapsed: number; readonly required: number }
  // HPコストは支払い後に残る必要がある（[M-PIPE-SUICIDE]）。strict はその区別。
  | { readonly kind: 'COST'; readonly label: string; readonly need: number; readonly have: number; readonly strict: boolean }
  | { readonly kind: 'INSTANT_USED' }
  | { readonly kind: 'PARTNER'; readonly stringId: string; readonly unitId: string | null };

export interface LockView {
  readonly reasons: readonly LockReason[];
}

const PARTNER_STRING_ID = {
  ABSENT: 'STR_LOCK_NO_PARTNER',
  STARTUP: 'STR_LOCK_PARTNER_STARTUP',
  RECOVERY: 'STR_LOCK_PARTNER_RECOVERY',
} as const;

// 実行できない理由を、[M-PIPE-P8-ORDER]・[M-PIPE-SUICIDE] の実行可否判定と同じ順で列挙する。
export function lockReasonsOf(state: BattleState, unit: Unit, action: ActionInstance): LockReason[] {
  const reasons: LockReason[] = [];
  if (unit.state === 'STARTUP' || unit.state === 'RECOVERY') {
    reasons.push({ kind: 'RUNNING', stateLabel: unit.state === 'STARTUP' ? '発生中' : '硬直中' });
  }
  if (action.uses_left === 0) {
    reasons.push({ kind: 'NO_USES' });
  }
  if (action.seal_accum >= SEAL_LIMIT_CENTI) {
    reasons.push({ kind: 'SEALED', seal: formatCenti(action.seal_accum) });
  }
  const thought = effectiveStepThought(unit, action);
  if (unit.elapsed_thought < thought) {
    reasons.push({ kind: 'THOUGHT', elapsed: unit.elapsed_thought, required: thought });
  }
  for (const cost of costsOf(unit, action)) {
    if (cost.short) {
      reasons.push({ kind: 'COST', label: cost.label, need: cost.value, have: resourceOf(unit, cost.label), strict: cost.label === 'HP' });
    }
  }
  if (isInstant(action) && (state.instant_used[unit.unit_id] ?? []).includes(action.master_ref)) {
    reasons.push({ kind: 'INSTANT_USED' });
  }
  // ［判定語彙］相方に関する理由（隊列交代）。文言マスタの完結した文で示す。
  if (hasFlag(action.sys_flags, 'FLAG_SWAP')) {
    const partner = partnerOf(state.units, unit);
    if (partner === null) {
      reasons.push({ kind: 'PARTNER', stringId: PARTNER_STRING_ID.ABSENT, unitId: null });
    } else if (partner.state === 'STARTUP' || partner.state === 'RECOVERY') {
      reasons.push({
        kind: 'PARTNER',
        stringId: partner.state === 'STARTUP' ? PARTNER_STRING_ID.STARTUP : PARTNER_STRING_ID.RECOVERY,
        unitId: partner.unit_id,
      });
    }
  }
  return reasons;
}

function resourceOf(unit: Unit, label: string): number {
  switch (label) {
    case 'HP':
      return unit.hp;
    case 'VP':
      return unit.vp;
    case 'PP':
      return unit.pp;
    default:
      return unit.ap;
  }
}

export interface FocusPreview {
  readonly preview: ActionPreview | null;
  readonly fireStep: number | null; // 発動（中断は成立）のステップ
  readonly stamps: readonly ForecastStamp[];
  // 「注目中の仮定を映す札」他のユニットの発生中のアクションの、仮定のもとでの札。仮定を置かない注目では Null（素の札のまま）。
  readonly runningStamps: readonly ForecastStamp[] | null;
  // ユニットプレートへ反映する見込み値（実行側の消費・対象側のHP推移）。
  readonly deltas: readonly PlateDelta[];
  readonly arrival: PlateView | null; // 「名札への反映」即時型の召喚で配置されるクリーチャー
  readonly thoughtLosses: readonly string[]; // 「名札への反映」その場で経過思考を失うユニット
  // [M-UI-TIMELINE]「注目中のアクションの仮定展開」。提示できない場合は Null。
  readonly timeline: Timeline | null;
  // 自軍の実行できないアクションに注目した場合の理由。実行可能・敵軍の手札では Null。
  readonly lock: LockView | null;
}

// 注目中のアクション1件に対する提示（判定プレビューと戦域の着弾予測）。ホバーのたびに
// ビュー全体を組み直さないための入口であり、見込みの計算は1回に限る。
// 「名札への反映」押したその場で確定する、召喚で現れるクリーチャーと、失われる経過思考。
function instantOutcome(
  state: BattleState,
  unit: Unit,
  action: ActionInstance,
  preview: ActionPreview,
  deps: StepDeps,
  naming: UnitNaming,
): Pick<FocusPreview, 'arrival' | 'thoughtLosses'> {
  const planned = isInstant(action) ? plannedState(state, unit.unit_id, action.instance_id, deps) : null;
  if (planned === null) {
    return { arrival: null, thoughtLosses: [] };
  }
  const arrived = preview.kind === 'SUMMON' ? (planned.units[partnerSlotOf(unit.pos_idx)] ?? null) : null;
  const thoughtLosses = state.units.flatMap((before) => {
    if (before === null || before.state !== 'THOUGHT' || before.elapsed_thought === 0) {
      return [];
    }
    const after = planned.units.find((candidate) => candidate?.unit_id === before.unit_id);
    return after?.state === 'THOUGHT' && after.elapsed_thought === 0 ? [before.unit_id] : [];
  });
  return { arrival: arrived === null ? null : plateOf(arrived, naming), thoughtLosses };
}

// 「終の一拍に間に合わない手」主人公のマスへ重ねる札。
function lateStampsOf(state: BattleState, late: LateFor | null, naming: UnitNaming): ForecastStamp[] {
  const hero = state.units.find((unit) => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER') ?? null;
  if (late === null || hero === null) {
    return [];
  }
  return [
    {
      unitId: late.foe.unit_id,
      side: 'FOE',
      posIdx: hero.pos_idx,
      kind: 'LATE',
      running: false,
      actionName: naming.actionName(late.action),
      atk: 0,
      defense: 0,
      damage: late.hp,
      hpBefore: late.hp,
      hpAfter: 0,
      fireStep: state.step + late.steps,
    },
  ];
}

// 「出した後の手」クリーチャーの手に注目している間の、その手を指示確定したと仮定した札。主人公の手に注目している間は stamps が持つ。
function plannedLateOf(state: BattleState, unit: Unit, action: ActionInstance, deps: StepDeps, naming: UnitNaming): ForecastStamp[] {
  const planned = unit.unit_kind === 'MASTER' ? null : plannedState(state, unit.unit_id, action.instance_id, deps);
  return planned === null ? [] : lateStampsOf(state, lateRunning(planned, ROOT_MARTIAL_ID, deps), naming);
}

export function focusPreview(state: BattleState, instanceId: string, deps: StepDeps, naming: UnitNaming): FocusPreview {
  const owner = ownerOf(state, instanceId);
  if (owner === null) {
    return { preview: null, fireStep: null, stamps: [], runningStamps: null, deltas: [], arrival: null, thoughtLosses: [], timeline: null, lock: null };
  }
  if (!isPreviewTarget(state, owner.unit, owner.action)) {
    // 見込みは提示しない。自軍のアクションに限り、実行できない理由を示す（[M-UI-HUD]［判定語彙］）。
    const lock = owner.unit.side === 'MINE' ? { reasons: lockReasonsOf(state, owner.unit, owner.action) } : null;
    return { preview: null, fireStep: null, stamps: [], runningStamps: null, deltas: [], arrival: null, thoughtLosses: [], timeline: null, lock };
  }
  const preview = previewOf(state, owner.unit, owner.action, deps);
  const doomed = isDoomed(state, owner.unit, owner.action, deps);
  const forecast = forecastOf(state, owner.unit, owner.action, preview, naming);
  const stamps = doomed ? cancelled(forecast) : forecast;
  // 実行中アクションは既に展開へ現れているため、仮定展開を重ねない。
  const running = owner.unit.state !== 'THOUGHT' && owner.unit.last_act?.instance_id === owner.action.instance_id;
  const plan = running ? null : { unitId: owner.unit.unit_id, instanceId: owner.action.instance_id };
  return {
    preview: doomed ? { kind: 'CANCEL' } : preview,
    fireStep: fireStepOf(state, owner.unit, owner.action, preview),
    stamps: plan === null ? stamps : [...stamps, ...lateStampsOf(state, lateFor(state, owner.unit, owner.action, ROOT_MARTIAL_ID, deps), naming)],
    runningStamps: plan === null ? null : [...plannedStampsOf(state, plan.unitId, plan.instanceId, deps, naming), ...plannedLateOf(state, owner.unit, owner.action, deps, naming)],
    deltas: plateDeltasOf(state, owner.unit, owner.action, preview, stamps),
    ...(plan === null || doomed ? { arrival: null, thoughtLosses: [] } : instantOutcome(state, owner.unit, owner.action, preview, deps, naming)),
    timeline: plan === null ? null : simulateTimeline(state, timelineSpan(state), deps, plan),
    lock: null,
  };
}

export interface BattleViewOptions {
  readonly state: BattleState;
  readonly deps: StepDeps;
  readonly naming: UnitNaming;
  // アクション一覧を表示する自軍ユニット（既定は前列側の自軍ユニット）。
  readonly cardsUnitId?: string | null;
  // [M-UI-SORT] カードの並び（既定は表示順序の安定ソート）。
  readonly actionsOf?: (state: BattleState, unit: Unit) => ActionInstance[];
  readonly watchDefault?: WatchDefaultMode; // バトル開始時に適用した「監視トグルの既定」
}

function mineUnits(state: BattleState): Unit[] {
  return state.units.filter((unit): unit is Unit => unit !== null && unit.side === 'MINE');
}

export function buildBattleView(options: BattleViewOptions): BattleView {
  const { state, deps, naming } = options;
  const actionsOf = options.actionsOf ?? sortedActions;
  const units = state.units.filter((unit): unit is Unit => unit !== null);
  const columns: BoardColumnView[] = [0, 1, 2, 3].map((posIdx) => {
    const unit = units.find((candidate) => candidate.pos_idx === posIdx);
    return {
      posIdx,
      plate: unit === undefined ? null : plateOf(unit, naming),
      cards: unit === undefined ? [] : actionsOf(state, unit).map((action) => cardOf(state, unit, action, deps, naming, options.watchDefault ?? 'BY_SYSTEM')),
    };
  });
  const plates = columns.flatMap((column) => (column.plate === null ? [] : [column.plate]));
  const mine = mineUnits(state);
  const cardsUnit = mine.find((unit) => unit.unit_id === options.cardsUnitId) ?? [...mine].sort((a, b) => b.pos_idx - a.pos_idx)[0];
  // 「何も注目していないとき」カードを示す自軍ユニットの、発生中のアクションの見込みを示す。
  const running =
    cardsUnit === undefined ? undefined : cardsUnit.acts.find((action) => isRunning(cardsUnit, action));
  // 発生中のユニットについては、注目によらず常に着弾の見込みを戦域へ示す。
  const forecasts = units.map((unit) => ({ unit, forecast: runningForecastOf(state, unit, deps) }));
  const stamps = [...forecasts.flatMap(({ unit, forecast }) => runningStampsOf(state, unit, deps, naming, forecast)), ...lateStampsOf(state, lateRunning(state, ROOT_MARTIAL_ID, deps), naming)];
  const runningForecast = forecasts.find(({ unit }) => unit === cardsUnit)?.forecast ?? null;
  const preview = runningForecast === null ? null : runningForecast.fate.kind === 'GONE' ? ({ kind: 'CANCEL' } as const) : runningForecast.preview;
  return {
    step: state.step,
    plates,
    columns,
    stamps,
    omens: summonOmensOf(state, naming.creatureMaxHp ?? (() => 0)).map((omen) => ({ ...omen, names: omen.creatureIds.map((id) => naming.creatureName?.(id) ?? '─') })),
    cards: cardsUnit === undefined ? [] : (columns.find((column) => column.posIdx === cardsUnit.pos_idx)?.cards ?? []),
    cardsUnitId: cardsUnit?.unit_id ?? null,
    timeline: simulateTimeline(state, timelineSpan(state), deps),
    preview,
    previewInstanceId: running?.instance_id ?? null,
    previewFireStep: preview === null || cardsUnit === undefined || running === undefined ? null : fireStepOf(state, cardsUnit, running, preview),
    pauseReason: state.pause_reason,
    instructable: columns.some((column) => column.cards.some((card) => card.executable)),
  };
}
