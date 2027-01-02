// [V-TEST-BUILD-PROFILES] ビルドプロファイル BP-01〜BP-07 と、その通しプレイ（[V-TEST-NONFUNC] D-10〜D-12）。
//
// 各プロファイルは編成列・供犠スケジュール・継承配分規則・戦闘方針の4項で定義される。探索と重みは
// 方針によらず同一であり（[V-TEST-REFAI]）、方針の違いは継承と補充の選び方に限られる。このため
// 戦闘方針は [V-TEST-REFAI] の維持規則（攻撃型・防御型は体力・リソース生成手段・射程の維持、
// バランス型は［役割充足による選択］）を含み、維持規則が選んだ枠を除く枠に継承配分規則を用いる。
// 継承配分規則が選べない場合は戦闘方針の継承規則で選ぶ。閾値による供犠の独立発動は適用しない。
//
// 読み替え（[V-TEST-BUILD-PROFILES] の文言の解釈）：
// ・編成列：アクト移行の補充では、アクト5の最終編成に名指しされた従者を優先し、残りを従者ID昇順で満たす。
// ・供犠：対象は名指しの従者、無ければ最終編成外の従者01以外を従者ID降順。時機は当該アクト内で
//   ［供犠の実行］の条件（閾値またはボス前）が成立した最初のインターミッションとし、成立しないまま
//   ボス前に至った場合はそこで強制する。複数回はボス側から逆算して配置する。「なし」は一切行わない。
// ・継承配分規則：プール中の最大値を選び、同値はプールの走査順とする。同一インターミッションで全枠が
//   同じ項目を選べば [M-INHERIT-MERGE] により1スロットへ統合される。

import { ACTION_MASTERS } from '../../src/data/generated/action-masters.js';
import { ATTENDANT_MASTERS } from '../../src/data/generated/attendant-masters.js';
import { SCENE_MASTERS } from '../../src/data/generated/scene-masters.js';
import type { ActionParams, AttendantMasterRecord } from '../../src/data/types.js';
import { deriveSysFlags } from '../../src/engine/flags.js';
import {
  confirmInherit,
  confirmRefill,
  confirmSacrifice,
  enterTransition,
  settleIntermission,
} from '../../src/engine/game/intermission.js';
import type { GameContext, GameSession } from '../../src/engine/game/session.js';
import { inheritPool, type InheritTarget } from '../../src/engine/progress/inherit.js';
import { isActTransition, refillCapacity, refillPool } from '../../src/engine/progress/refill.js';
import { sceneByOrder } from '../../src/engine/run/masters.js';
import type { BattleState } from '../../src/engine/types.js';
import { referenceProfile, type EffectiveProfile } from '../../src/ai/profile.js';
import { playSceneWithRetry, type SceneAttempts } from './perturb.js';
import {
  chooseByRole,
  chooseInherit,
  beforeVesselScene,
  chooseMindRefill,
  missingBreaker,
  missingKitBreaker,
  breakerInPool,
  mindShort,
  needsMindRefill,
  createRun,
  HARD_STEP_CAP,
  hpGainSince,
  MASTERS,
  needsBossSacrifice,
  needsHpRaise,
  needsSacrifice,
  playScene,
  ROLE_HP_STALE_INTERMISSIONS,
  type RefPolicy,
  type SceneOutcome,
} from './runner.js';

const RINA = 'ATTENDANT_01';

type ActionRecord = (typeof ACTION_MASTERS)[keyof typeof ACTION_MASTERS];
type ActionTarget = { readonly kind: 'ACTION'; readonly class_id: string };

interface SacrificePlan {
  readonly act: number;
  readonly count: number;
  readonly target?: string; // 名指しの対象（BP-07 の従者01）
}

// 継承配分の入力。start はインターミッション開始時点の手持ちの判定であり、同一インターミッションの
// 全枠で共通に用いる（全枠が同じ項目を選び統合されるため）。
export interface AllocContext {
  readonly attendantId: string;
  readonly pool: readonly InheritTarget[];
  readonly picked: readonly InheritTarget[];
  readonly start: { readonly holdsStance: boolean; readonly holdsSummon: boolean };
  // 次に挑むシーンのアクト。
  readonly act: number;
}

export interface BuildProfile {
  readonly id: string;
  readonly finalParty: readonly string[]; // アクト5の最終編成に名指しされた従者
  readonly sacrifices: readonly SacrificePlan[];
  readonly policy: RefPolicy;
  readonly allocate: (ctx: AllocContext) => InheritTarget | null;
  // 維持規則の［体力の維持］で、戦闘方針によらず体力の途絶（直近の回で最大HP加算なし）も読み替えの対象とする。
  readonly hpStale?: boolean;
}

function recordOf(classId: string): ActionRecord | undefined {
  return ACTION_MASTERS[classId as keyof typeof ACTION_MASTERS];
}

function flagsOf(record: ActionRecord): readonly string[] {
  return deriveSysFlags(record.params as ActionParams);
}

function actions(pool: readonly InheritTarget[]): ActionTarget[] {
  return pool.filter((entry): entry is ActionTarget => entry.kind === 'ACTION');
}

// プール中で pred を満たす項目のうち key が最大のもの（同値は走査順で最初）。
function bestBy(
  pool: readonly InheritTarget[],
  pred: (record: ActionRecord) => boolean,
  key: (record: ActionRecord) => readonly number[],
): ActionTarget | null {
  let best: { entry: ActionTarget; key: readonly number[] } | null = null;
  for (const entry of actions(pool)) {
    const record = recordOf(entry.class_id);
    if (record === undefined || !pred(record)) {
      continue;
    }
    const k = key(record);
    if (best === null || compareKeys(k, best.key) > 0) {
      best = { entry, key: k };
    }
  }
  return best?.entry ?? null;
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return 0;
}

function isMartial(record: ActionRecord): boolean {
  return !record.is_root && record.params.atk > 0 && flagsOf(record).includes('FLAG_MARTIAL');
}

function isStance(record: ActionRecord): boolean {
  return flagsOf(record).includes('FLAG_STANCE');
}

function isMind(record: ActionRecord): boolean {
  return flagsOf(record).includes('FLAG_MIND');
}

// 心気の系統だけを持つアクション。他の系統を併せ持つ特殊アクション（[M-BASE-AR-SPECIAL] の系統の複合）は数えない
// （[V-TEST-BUILD-PROFILES] BP-03）。
function isPureMind(record: ActionRecord): boolean {
  const flags = flagsOf(record);
  return isMind(record) && !flags.some((flag) => flag === 'FLAG_MARTIAL' || flag === 'FLAG_STANCE' || flag === 'FLAG_SUMMON');
}

function isSummon(record: ActionRecord): boolean {
  return flagsOf(record).includes('FLAG_SUMMON');
}

// [A-PROFILE-BONUS] RUSH（急襲系）：FLAG_MARTIAL かつ step_thought == 0 かつ def_efficiency > 0.00。
function isRush(record: ActionRecord): boolean {
  return isMartial(record) && record.params.step_thought === 0 && record.params.def_efficiency > 0;
}

function buffTotal(record: ActionRecord): number {
  return Object.values(record.params.give_buff as Record<string, number>).reduce((sum, value) => sum + value, 0);
}

function maxHp(pool: readonly InheritTarget[]): InheritTarget | null {
  return pool.find((entry) => entry.kind === 'MAX_HP') ?? null;
}

const byAtk = (record: ActionRecord): readonly number[] => [record.params.atk, record.params.dmg_hp];

// [M-DATA-COEFFKEYS] 係数キーと乗算先。向きが減少のキーは 1.00 未満、増加のキーは 1.00 超が改善である。
const DECREASING_KEYS: Readonly<Record<string, readonly (keyof ActionParams)[]>> = {
  thRate: ['step_thought'],
  stRate: ['step_startup'],
  rcRate: ['step_recovery'],
  costRate: ['cost_hp', 'cost_vp', 'cost_pp', 'cost_ap'],
  decayApRate: ['decay_ap'],
};
const INCREASING_KEYS: Readonly<Record<string, readonly (keyof ActionParams)[]>> = {
  deployRate: ['deploy_ap'],
  rangeRate: ['range'],
  atkRate: ['atk'],
  dmgRate: ['dmg_hp', 'dmg_vp', 'dmg_pp', 'dmg_ap'],
  gainVpRate: ['gain_vp'],
  chargePpRate: ['charge_pp'],
  purifyRate: ['purify_rate'],
  stripRate: ['strip_rate'],
  giveSlipRate: ['give_slip'],
  giveSealRate: ['give_seal'],
};

function nonZero(value: unknown): boolean {
  if (typeof value === 'number') {
    return value !== 0;
  }
  if (value !== null && typeof value === 'object') {
    return Object.keys(value).length > 0;
  }
  return false;
}

// BP-04：従者の改善方向の係数が作用する項目の数。usesRate は全アクションの使用回数に作用する。
export function coefficientScore(attendant: AttendantMasterRecord, target: InheritTarget): number {
  const coeffs = attendant.coeffs as Readonly<Record<string, number>>;
  if (target.kind === 'MAX_HP') {
    return (coeffs.hpAddRate ?? 100) > 100 ? 1 : 0;
  }
  const record = recordOf(target.class_id);
  if (record === undefined) {
    return 0;
  }
  const params = record.params as unknown as Record<string, unknown>;
  let score = 0;
  for (const [key, targets] of Object.entries(DECREASING_KEYS)) {
    if ((coeffs[key] ?? 100) < 100 && targets.some((name) => nonZero(params[name]))) {
      score += 1;
    }
  }
  for (const [key, targets] of Object.entries(INCREASING_KEYS)) {
    if ((coeffs[key] ?? 100) > 100 && targets.some((name) => nonZero(params[name]))) {
      score += 1;
    }
  }
  if ((coeffs.giveBuffRate ?? 100) > 100 && nonZero(params.give_buff)) {
    score += 1;
  }
  if ((coeffs.giveDebuffRate ?? 100) > 100 && nonZero(params.give_debuff)) {
    score += 1;
  }
  if ((coeffs.usesRate ?? 100) > 100) {
    score += 1;
  }
  return score;
}

function attendantOf(attendantId: string): AttendantMasterRecord {
  return (ATTENDANT_MASTERS as Readonly<Record<string, AttendantMasterRecord>>)[attendantId];
}

function sameTarget(a: InheritTarget, b: InheritTarget): boolean {
  return a.kind === b.kind && (a.kind === 'MAX_HP' || (b.kind === 'ACTION' && a.class_id === b.class_id));
}

export const BUILD_PROFILES: readonly BuildProfile[] = [
  {
    // 全枠を単一スロットへ統合。対象は継承プール中の最大攻撃力の武技。
    id: 'BP-01',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_03', 'ATTENDANT_05', 'ATTENDANT_10', 'ATTENDANT_11'],
    sacrifices: [],
    policy: 'ATTACK',
    allocate: ({ pool }) => bestBy(pool, isMartial, byAtk),
  },
  {
    // 体勢を保持していなければ全枠を最大展開APの体勢へ。保持していれば与バフ量合計が最大の心気へ。
    id: 'BP-02',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_07', 'ATTENDANT_12', 'ATTENDANT_15'],
    sacrifices: [
      { act: 3, count: 1 },
      { act: 4, count: 2 },
    ],
    policy: 'DEFENSE',
    allocate: ({ pool, start }) => {
      const stance = bestBy(pool, isStance, (record) => [record.params.deploy_ap]);
      if (!start.holdsStance) {
        return stance;
      }
      return bestBy(pool, (record) => isMind(record) && buffTotal(record) > 0, (record) => [buffTotal(record)]) ?? stance;
    },
  },
  {
    // 従者02は常に最大HP加算。他は加算VPが最大の心気へ統合する。
    id: 'BP-03',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_02', 'ATTENDANT_08', 'ATTENDANT_09'],
    sacrifices: [
      { act: 3, count: 1 },
      { act: 5, count: 1 },
    ],
    policy: 'BALANCE',
    allocate: ({ attendantId, pool }) =>
      attendantId === 'ATTENDANT_02' ? maxHp(pool) : bestBy(pool, isPureMind, (record) => [record.params.gain_vp]),
  },
  {
    // 各従者が自身の係数が寄与する項目（心気を除く）を、互いに異なる系統の別スロットへ分散する。
    id: 'BP-04',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_11', 'ATTENDANT_12', 'ATTENDANT_13', 'ATTENDANT_14'],
    sacrifices: [
      { act: 3, count: 2 },
      { act: 4, count: 3 },
    ],
    policy: 'BALANCE',
    allocate: ({ attendantId, pool, picked }) => {
      const attendant = attendantOf(attendantId);
      let best: { target: InheritTarget; score: number } | null = null;
      for (const target of pool) {
        if (target.kind === 'ACTION' && picked.some((entry) => sameTarget(entry, target))) {
          continue;
        }
        // 心気は維持規則（［役割充足による選択］）が補うため、配分の対象としない。
        if (target.kind === 'ACTION' && isMind(recordOf(target.class_id)!)) {
          continue;
        }
        // 他の従者が選んだ項目と同じ系統（inherit_ratio の系統）は除く。除かないと、係数の多くが攻撃・打点に
        // 寄与するため実質的に武技の別スロットへの分散となり、継承の構成が BP-01 と重なる（分別性）。
        if (picked.some((entry) => inheritSystem(entry) === inheritSystem(target))) {
          continue;
        }
        const score = coefficientScore(attendant, target);
        if (score > 0 && (best === null || score > best.score)) {
          best = { target, score };
        }
      }
      return best?.target ?? null;
    },
  },
  {
    // 従者10は常に最大攻撃力の武技へ。召喚を保持していなければ他の1枠で召喚を選ぶ。その他の枠は、アクト3以降は
    // 最大HP加算、アクト2までは BP-01 の規則による。
    id: 'BP-05',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_10'],
    sacrifices: [{ act: 3, count: 2 }],
    policy: 'ATTACK',
    allocate: ({ attendantId, pool, picked, start, act }) => {
      if (attendantId === 'ATTENDANT_10') {
        return bestBy(pool, isMartial, byAtk);
      }
      const summonPicked = picked.some((entry) => entry.kind === 'ACTION' && isSummon(recordOf(entry.class_id)!));
      if (!start.holdsSummon && !summonPicked) {
        const summon = bestBy(pool, isSummon, () => [0]);
        if (summon !== null) {
          return summon;
        }
      }
      return (act >= 3 ? maxHp(pool) : null) ?? bestBy(pool, isMartial, byAtk);
    },
  },
  {
    // 浄化率・剥奪率を持つアクションを優先し、同一インターミッションでは剥奪と浄化を交互に選ぶ。無ければ最大HP加算。
    id: 'BP-06',
    finalParty: ['ATTENDANT_01', 'ATTENDANT_14', 'ATTENDANT_15'],
    sacrifices: [
      { act: 2, count: 1 },
      { act: 3, count: 2 },
      { act: 4, count: 1 },
    ],
    policy: 'DEFENSE',
    // 防御型の維持規則は体力の途絶を判定しないため、最大HPが第4幕まで伸びず、低い到達時HPで 4-06 に詰む。
    hpStale: true,
    // 同一インターミッションで既に剥奪率を持つアクションを選んでいれば剥奪率を持たない側を、選んでいなければ
    // 剥奪率を持つ側を優先する（最初の枠は剥奪側）。交互にしないと浄化率を持つ心気に偏り、BP-03 と重なる。
    allocate: ({ pool, picked }) => {
      const stripPicked = picked.some(
        (entry) => entry.kind === 'ACTION' && (recordOf(entry.class_id)?.params.strip_rate ?? 0) > 0,
      );
      return (
        bestBy(
          pool,
          (record) => record.params.purify_rate > 0 || record.params.strip_rate > 0,
          (record) => [
            stripPicked === record.params.strip_rate > 0 ? 0 : 1,
            Math.max(record.params.purify_rate, record.params.strip_rate),
          ],
        ) ?? maxHp(pool)
      );
    },
  },
  {
    // 全枠を単一の召喚スロットへ統合。プールに召喚が無ければ武技（急襲）へ。
    id: 'BP-07',
    finalParty: ['ATTENDANT_03', 'ATTENDANT_04', 'ATTENDANT_06'],
    sacrifices: [{ act: 2, count: 1, target: RINA }],
    policy: 'ATTACK',
    allocate: ({ pool }) => bestBy(pool, isSummon, () => [0]) ?? bestBy(pool, isRush, byAtk),
  },
];

export function buildProfileOf(id: string): BuildProfile {
  const profile = BUILD_PROFILES.find((entry) => entry.id === id);
  if (profile === undefined) {
    throw new Error(`未知のビルドプロファイル: ${id}`);
  }
  return profile;
}

// ［編成列］補充では最終編成に名指しされた従者を優先し、残りを従者ID昇順で満たす。
export function chooseRefill(profile: BuildProfile, pool: readonly string[]): string {
  return pool.find((attendantId) => profile.finalParty.includes(attendantId)) ?? [...pool].sort()[0];
}

// ［供犠スケジュール］対象：名指し、無ければ最終編成外の従者01以外を従者ID降順。
export function chooseSacrificeTarget(
  profile: BuildProfile,
  plan: SacrificePlan,
  party: readonly string[],
): string | null {
  if (plan.target !== undefined) {
    return party.includes(plan.target) ? plan.target : null;
  }
  const candidates = party.filter((id) => id !== RINA).sort().reverse();
  return candidates.find((id) => !profile.finalParty.includes(id)) ?? candidates[0] ?? null;
}

function sceneOf(sceneId: string) {
  return SCENE_MASTERS[sceneId as keyof typeof SCENE_MASTERS];
}

function actFinalOrder(act: number): number {
  let order = 0;
  for (const scene of Object.values(SCENE_MASTERS)) {
    if (scene.act === act) {
      order = Math.max(order, scene.order);
    }
  }
  return order;
}

const isRanged = (record: ActionRecord): boolean => !record.is_root && record.params.range >= 2 && record.params.atk > 0;

// [V-TEST-REFAI] 戦闘方針の維持規則。インターミッション開始時の判定を保持し、枠ごとに維持の対象を返す
// （該当しなければ null）。攻撃型・防御型の読み替えはそれぞれ1枠に限り、体力 → 壁割り → リソース生成手段 →
// 射程の順に優先する。バランス型は枠ごとに［役割充足による選択］を判定する。
export function maintenanceRules(run: GameSession['data']['run'], policy: RefPolicy, hpStale = false) {
  const hpBase = sceneByOrder(MASTERS, sceneOf(run.current_scene_id).order - 1).hp_bonus_base ?? 0;
  const since = hpGainSince(run);
  let hpGained = false;
  // [V-TEST-REFAI]［体力の維持］攻撃型は途絶（直近の回で最大HP加算なし）も含む。
  let raiseHp = needsHpRaise(run, policy, since) || (hpStale && since >= ROLE_HP_STALE_INTERMISSIONS);
  let needBreaker = missingBreaker(run);
  let needKitBreaker = missingKitBreaker(run);
  const shortMind = mindShort(run, inheritPool(run, MASTERS));
  // ［心気の速さ］は［体力の維持］「心気の出力の優先」（shortMind）に用いない。
  let refillMind = needsMindRefill(run, inheritPool(run, MASTERS));
  let needRange = !holds(run, isRanged);
  return {
    next(pool: readonly InheritTarget[]): InheritTarget | null {
      if (policy === 'BALANCE') {
        return chooseByRole(run, pool, hpBase, !hpGained && since >= ROLE_HP_STALE_INTERMISSIONS);
      }
      if (policy === 'PASSIVE') {
        return null;
      }
      // [V-TEST-REFAI]［壁割りの維持］「5-10 の前の補充」：依代のシーンの直前のシーンに挑む回は体力に先立てる。
      if (needBreaker !== null && beforeVesselScene(run)) {
        const breakerId = needBreaker;
        const breaker = pool.find((entry) => entry.kind === 'ACTION' && entry.class_id === breakerId);
        if (breaker !== undefined) {
          needBreaker = null;
          return breaker;
        }
      }
      // [V-TEST-REFAI]［体力の維持］「心気の出力の優先」：途絶のみで読み替えが成立する回は、心気の出力の不足を先立てる。
      if (raiseHp && refillMind && shortMind && run.hero_max_hp >= hpBase) {
        refillMind = false;
        const mind = chooseMindRefill(pool);
        if (mind !== null) {
          return mind;
        }
      }
      if (raiseHp) {
        raiseHp = false;
        const hp = maxHp(pool);
        if (hp !== null) {
          return hp;
        }
      }
      // [V-TEST-REFAI]［壁割りの維持］
      if (needBreaker !== null || needKitBreaker) {
        const breaker = breakerInPool(needBreaker, needKitBreaker, pool, run.current_scene_id);
        needBreaker = null;
        needKitBreaker = false;
        if (breaker !== null) {
          return breaker;
        }
      }
      if (refillMind) {
        refillMind = false;
        const mind = chooseMindRefill(pool);
        if (mind !== null) {
          return mind;
        }
      }
      if (needRange) {
        needRange = false;
        return bestBy(pool, isRanged, byAtk);
      }
      return null;
    },
    record(target: InheritTarget): void {
      hpGained = hpGained || target.kind === 'MAX_HP';
    },
  };
}

// 当該アクトで実行した供犠の数。再挑戦のロールバックはステートを複製するため、当該アクトの最初の
// インターミッションのスナップショットとの比較で求める。
function sacrificesInAct(run: GameSession['data']['run'], act: number): number {
  const start = run.im_snapshots.find((snapshot) => sceneOf(snapshot.state.current_scene_id).act === act);
  return run.sacrificed.length - (start?.state.sacrificed.length ?? 0);
}

// ［供犠スケジュール］時機：当該アクト内で［供犠の実行］の条件が成立した最初のインターミッション。
// 残りのインターミッション数が残りの供犠数に達した場合は強制する。予定を使い切った後は、追加の閾値または
// ボス前の供犠の条件が成立したインターミッションで供犠する（[V-TEST-BUILD-PROFILES]「供犠の時機」）。アクト移行の段では行わない。
export function scheduledSacrifice(
  profile: BuildProfile,
  run: GameSession['data']['run'],
): string | null {
  if (isActTransition(run, MASTERS)) {
    return null;
  }
  const next = sceneOf(run.current_scene_id);
  const plan = profile.sacrifices.find((entry) => entry.act === next.act);
  // 予定の供犠を使い切った後（予定が無い場合を含む）も、追加の閾値（現在HP × 2 < 最大HP）またはボス前の供犠の
  // 条件が成立したインターミッションで供犠する。
  const thresholdOnly = () =>
    run.hero_hp * 2 < run.hero_max_hp || needsBossSacrifice(run)
      ? chooseSacrificeTarget(profile, { act: next.act, count: 1 }, run.party.map((slot) => slot.attendant_id))
      : null;
  if (plan === undefined) {
    return thresholdOnly();
  }
  const remaining = plan.count - sacrificesInAct(run, next.act);
  if (remaining <= 0) {
    return thresholdOnly();
  }
  const intermissionsLeft = actFinalOrder(next.act) - next.order + 1;
  const due = needsSacrifice(run) || needsBossSacrifice(run) || remaining >= intermissionsLeft;
  if (!due) {
    return null;
  }
  return chooseSacrificeTarget(
    profile,
    plan,
    run.party.map((slot) => slot.attendant_id),
  );
}

function holds(run: GameSession['data']['run'], pred: (record: ActionRecord) => boolean): boolean {
  return run.hero_acts.some((action) => {
    const record = recordOf(action.master_ref);
    return action.uses_left !== 0 && record !== undefined && pred(record);
  });
}

// [V-TEST-BUILD-METRICS] merge_max：単一スロットへ統合された継承枠数 ÷ 当該インターミッションの継承実行回数。
// 最大HP加算は統合の対象外であり（[M-INHERIT-MERGE]）、1枠ずつ数える。
export function mergeMax(picks: readonly InheritTarget[]): number | null {
  if (picks.length === 0) {
    return null;
  }
  const groups: Record<string, number> = {};
  let largest = 0;
  for (const pick of picks) {
    if (pick.kind === 'MAX_HP') {
      largest = Math.max(largest, 1);
      continue;
    }
    groups[pick.class_id] = (groups[pick.class_id] ?? 0) + 1;
    largest = Math.max(largest, groups[pick.class_id]);
  }
  return largest / picks.length;
}

// ビルドプロファイルのインターミッション。継承 → 供犠 → アクト移行時の補充 → 決済の順に行う。
export function playBuildIntermission(
  session: GameSession,
  ctx: GameContext,
  profile: BuildProfile,
  turn: number,
): { readonly mergeMax: number | null; readonly sacrificed: string | null; readonly picks: readonly InheritTarget[] } {
  const run = session.data.run;
  const start = { holdsStance: holds(run, isStance), holdsSummon: holds(run, isSummon) };
  const picks: InheritTarget[] = [];
  const act = sceneOf(run.current_scene_id).act;
  const maintenance = maintenanceRules(run, profile.policy, profile.hpStale);
  for (const member of [...run.party].sort((left, right) => left.attendant_id.localeCompare(right.attendant_id))) {
    if (member.inherit_state !== 'UNUSED') {
      continue;
    }
    const pool = inheritPool(run, MASTERS);
    const target =
      maintenance.next(pool) ??
      profile.allocate({ attendantId: member.attendant_id, pool, picked: picks, start, act }) ??
      chooseInherit(pool, profile.policy, turn, run);
    if (target !== null) {
      confirmInherit(session, ctx, member.attendant_id, target);
      maintenance.record(target);
      picks.push(target);
    }
  }

  const victim = scheduledSacrifice(profile, run);
  if (victim !== null) {
    confirmSacrifice(session, ctx, victim);
  }

  if (isActTransition(run, MASTERS)) {
    enterTransition(session, ctx);
    while (refillCapacity(run, MASTERS) > 0) {
      const pool = refillPool(run, MASTERS);
      if (pool.length === 0) {
        break;
      }
      confirmRefill(session, ctx, chooseRefill(profile, pool));
    }
  }
  settleIntermission(session, ctx);
  return { mergeMax: mergeMax(picks), sacrificed: victim, picks };
}

// [V-TEST-BUILD-METRICS] inherit_ratio の系統。最大HP加算、および FLAG_SUMMON・FLAG_STANCE・FLAG_MIND・FLAG_MARTIAL の
// うちこの順で最初に持つもの。いずれも持たない項目はその他。
export const INHERIT_SYSTEMS = ['MARTIAL', 'STANCE', 'MIND', 'SUMMON', 'OTHER', 'MAX_HP'] as const;
export type InheritSystem = (typeof INHERIT_SYSTEMS)[number];

export function inheritSystem(target: InheritTarget): InheritSystem {
  if (target.kind === 'MAX_HP') {
    return 'MAX_HP';
  }
  const flags = flagsOf(recordOf(target.class_id)!);
  for (const [flag, system] of [
    ['FLAG_SUMMON', 'SUMMON'],
    ['FLAG_STANCE', 'STANCE'],
    ['FLAG_MIND', 'MIND'],
    ['FLAG_MARTIAL', 'MARTIAL'],
  ] as const) {
    if (flags.includes(flag)) {
      return system;
    }
  }
  return 'OTHER';
}

// [V-TEST-BUILD-METRICS] inherit_ratio：実行した継承（継承枠1件を1回）の系統別の比（INHERIT_SYSTEMS の順）。
export function inheritRatio(picks: readonly InheritTarget[]): number[] | null {
  if (picks.length === 0) {
    return null;
  }
  const counts = INHERIT_SYSTEMS.map((system) => picks.filter((pick) => inheritSystem(pick) === system).length);
  return counts.map((count) => count / picks.length);
}

export interface BuildSceneRecord {
  readonly outcome: SceneOutcome;
  // [V-TEST-BUILD-METRICS] sys_ratio の元となる、当該バトルの主人公マスターの系統別実行回数
  // （武技 / 体勢 / 心気 / 召喚：[M-META-MIRRORSTATS] と同一）。
  readonly counts: readonly number[];
  // 当該シーンの直前インターミッションの merge_max（1-01 は null）。
  readonly mergeMaxBefore: number | null;
  // 当該シーンの直前インターミッションで実行した継承（inherit_ratio の元。1-01 は空）。
  readonly picksBefore: readonly InheritTarget[];
  readonly party: readonly string[];
  // 当該シーン開始時の主人公の現在HP・最大HP。
  readonly heroHp: readonly [number, number];
}

export interface BuildRunOutcome {
  readonly profileId: string;
  readonly scenes: readonly BuildSceneRecord[];
  readonly completed: boolean;
}

// [V-TEST-NONFUNC] D-10 ビルドプロファイルで1-01〜lastOrder を通しプレイする。
export function playBuildRun(
  profile: BuildProfile,
  weights: EffectiveProfile = referenceProfile(),
  lastOrder = 30,
): BuildRunOutcome {
  const { session, ctx } = createRun();
  const scenes: BuildSceneRecord[] = [];
  let mergeBefore: number | null = null;
  let picksBefore: readonly InheritTarget[] = [];
  for (let turn = 0; turn < lastOrder; turn += 1) {
    const holder: { state: BattleState | null } = { state: null };
    const party = session.data.run.party.map((slot) => slot.attendant_id);
    const heroHp = [session.data.run.hero_hp, session.data.run.hero_max_hp] as const;
    const outcome = playScene(
      session,
      ctx,
      profile.policy,
      (state) => {
        holder.state = state;
      },
      weights,
      HARD_STEP_CAP,
    );
    const counts = holder.state === null ? [0, 0, 0, 0] : [...holder.state.mirror_tally.counts];
    scenes.push({ outcome, counts, mergeMaxBefore: mergeBefore, picksBefore, party, heroHp });
    if (!outcome.measured || outcome.result !== 'WIN') {
      return { profileId: profile.id, scenes, completed: false };
    }
    if (turn + 1 >= lastOrder) {
      break;
    }
    const intermission = playBuildIntermission(session, ctx, profile, turn);
    mergeBefore = intermission.mergeMax;
    picksBefore = intermission.picks;
  }
  return { profileId: profile.id, scenes, completed: true };
}

export interface BuildRetryRunOutcome {
  readonly profileId: string;
  readonly scenes: readonly SceneAttempts[];
  // 1-01〜lastOrder を突破したか。false のとき、scenes の末尾が詰んだシーン（21件すべてで突破できない）。
  readonly completed: boolean;
  // [V-TEST-BUILD-PROPERTY] 3（分別性）の比較の範囲：各インターミッションで実行した継承（inherit_ratio の元）と
  // merge_max（継承を実行しなかったインターミッションは含めない）。
  readonly picks: readonly InheritTarget[];
  readonly mergeMaxes: readonly number[];
}

// [V-TEST-BUILD-PROPERTY] 1（完走性）の再挑戦込みの通しプレイ。敗北したシーンは重み摂動の次の件へ切り替えて
// バトル開始時ロールバックで再挑戦し（[V-TEST-NONFUNC] D-13 と同じ手段：playSceneWithRetry）、21件すべてで
// 突破できないシーンで打ち切る。
export function playBuildRunWithRetry(profile: BuildProfile, lastOrder = 30): BuildRetryRunOutcome {
  const { session, ctx } = createRun();
  const scenes: SceneAttempts[] = [];
  const picks: InheritTarget[] = [];
  const mergeMaxes: number[] = [];
  for (let turn = 0; turn < lastOrder; turn += 1) {
    const attempt = playSceneWithRetry(session, ctx, profile.policy);
    scenes.push(attempt);
    if (attempt.outcome.result !== 'WIN') {
      return { profileId: profile.id, scenes, completed: false, picks, mergeMaxes };
    }
    if (turn + 1 >= lastOrder) {
      break;
    }
    const intermission = playBuildIntermission(session, ctx, profile, turn);
    picks.push(...intermission.picks);
    if (intermission.mergeMax !== null) {
      mergeMaxes.push(intermission.mergeMax);
    }
  }
  return { profileId: profile.id, scenes, completed: true, picks, mergeMaxes };
}
