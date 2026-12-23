// [A-SEARCH-MOVEGEN] 候補手の生成規則。[A-TIE-BREAK] の優先度1（アクション区分）・
// 優先度4（所持アクション配列インデックス昇順）を実装する。優先度2・3（ユニット種別・マス配置idx）
// は同時手（joint action）の組の順序として探索器が扱う（[A-SEARCH-ROOT]［joint action の規則］）。
// [A-PROFILE-BONUS] アクション種別ボーナスのタグ判定もここに置く。

import { ACTION_MASTERS } from '../data/generated/action-masters.js';
import { executableActions, isInstant } from '../engine/decision.js';
import { defenseFromApAndEfficiency } from '../engine/calc.js';
import { currentDefense } from '../engine/defense.js';
import {
  effectiveAtk,
  effectiveCostPp,
  effectiveRange,
  effectiveStepRecovery,
  effectiveStepStartup,
  effectiveStepThought,
  effectiveChargePpCenti,
  effectiveGainVp,
} from '../engine/effective.js';
import { hasFlag } from '../engine/flags.js';
import { roundDiv } from '../num/helpers.js';
import { partnerOf } from '../engine/resolve/partner.js';
import type { ActionInstance, BattleState, Unit } from '../engine/types.js';
import { ROOT_COUNTER_ID } from './constants.js';
import { actionBonusOf, type ActionTag, type EffectiveProfile } from './profile.js';

const SPECIAL_PREFIX = 'ACT_SPEC_';
const isSpecialMove = (move: AiMove): boolean => move.kind === 'ACT' && move.action.master_ref.startsWith(SPECIAL_PREFIX);

// WAIT は待機手（[A-SEARCH-MOVEGEN]）。適用・約定・発射は [A-SEARCH-NODE]［待機手の約定］に従い、探索器が扱う。
export type AiMove =
  | { readonly kind: 'PASS' }
  | { readonly kind: 'ACT'; readonly action: ActionInstance }
  | { readonly kind: 'WAIT'; readonly action: ActionInstance };

// [A-TIE-BREAK] 優先度1：瞬動(0) → 即発(1) → 通常(2)。待機手・パスは別枠でこの順に末尾へ置く。
function categoryRank(action: ActionInstance): number {
  if (isInstant(action)) {
    return action.base_params.step_recovery === 0 ? 0 : 1;
  }
  return 2;
}

export function isRootAction(action: ActionInstance): boolean {
  return (ACTION_MASTERS as Readonly<Record<string, { readonly is_root: boolean }>>)[action.master_ref]?.is_root === true;
}

// [A-SEARCH-NODE]［待機手の約定］［発射］の対象である相手陣営のマスター。武技は射程内のすべての敵ユニットへ
// 個別に判定する（[M-RESOLVE-MARTIAL]）ため、前列・後列を問わない。
export function opposingMaster(state: BattleState, unit: Unit): Unit | null {
  return state.units.find((u): u is Unit => u !== null && u.side !== unit.side && u.unit_kind === 'MASTER') ?? null;
}

// [A-SEARCH-MOVEGEN]「待機手」必要思考のみが未充足の武技（マスター根源武技を除く）で、発射の条件のうち
// 実行可能であること以外が成立するもの。所持アクション配列の順。
function waitableActions(state: BattleState, unit: Unit, executable: readonly ActionInstance[]): ActionInstance[] {
  const matured: Unit = { ...unit, elapsed_thought: Number.MAX_SAFE_INTEGER };
  const whenMatured = executableActions(state, matured).map((action) => action.instance_id);
  // 発射の条件は [A-SEARCH-NODE]［待機手の約定］による。
  const master = opposingMaster(state, unit);
  // 心気（FLAG_MIND）は命中の条件を持たず、PPの不足でPPを要するアクションをいずれも実行できない間に限り、
  // 必要思考のみが未充足であれば待機手を生成する。
  const ppCosts = unit.acts.filter((action) => !isRootAction(action) && action.base_params.cost_pp > 0).map((action) => effectiveCostPp(unit, action));
  const ppStarved = ppCosts.length > 0 && unit.pp < Math.min(...ppCosts);
  return unit.acts.filter(
    (action) =>
      !isRootAction(action) &&
      !executable.includes(action) &&
      whenMatured.includes(action.instance_id) &&
      ((hasFlag(action.sys_flags, 'FLAG_MIND') && ppStarved) ||
        (hasFlag(action.sys_flags, 'FLAG_MARTIAL') &&
          master !== null &&
          effectiveAtk(unit, action) >= currentDefense(master) &&
          Math.abs(master.pos_idx - unit.pos_idx) <= effectiveRange(unit, action))),
  );
}

// [A-SEARCH-MOVEGEN]「拍止め」の残り：相手陣営のマスターが思考中のとき、その根源武技の発動までのステップ数。
// 思考中でなければ null（規則を適用しない）。
function rootLeft(state: BattleState, unit: Unit): number | null {
  const rival = opposingMaster(state, unit);
  const root = rival?.acts.find(isRootAction);
  if (rival === null || root === undefined || rival.state !== 'THOUGHT') {
    return null;
  }
  return Math.max(effectiveStepThought(rival, root) - rival.elapsed_thought, 0) + effectiveStepStartup(rival, root);
}

function counterOf(unit: Unit | null): ActionInstance | undefined {
  return unit?.acts.find((action) => action.master_ref === ROOT_COUNTER_ID);
}

// 拍止めの必要思考実効値 + 必要発生実効値（撃った後に再び撃てるようになり、着弾するまで）。
function counterLead(unit: Unit, counter: ActionInstance): number {
  return effectiveStepThought(unit, counter) + effectiveStepStartup(unit, counter);
}

// 温存の条件：思考中で、待てば拍止めが根源武技の発動より前のステップに着弾する（同じステップでは止まらない）。
function counterInTime(unit: Unit, counter: ActionInstance, left: number): boolean {
  return (
    unit.state === 'THOUGHT' &&
    Math.max(effectiveStepThought(unit, counter) - unit.elapsed_thought, 0) + effectiveStepStartup(unit, counter) < left
  );
}

// 通る中断：相手陣営のマスターへ通り、根源武技の発動より前に着弾するスタン付与の武技（拍止め・根源武技を除く）。
// 着弾すれば相手の思考を中断するため、温存で除かない。
function interruptsRoot(state: BattleState, unit: Unit, action: ActionInstance, left: number): boolean {
  const rival = opposingMaster(state, unit);
  return (
    rival !== null &&
    hasFlag(action.sys_flags, 'FLAG_MARTIAL') &&
    action.base_params.stun &&
    action.master_ref !== ROOT_COUNTER_ID &&
    !isRootAction(action) &&
    effectiveAtk(unit, action) >= currentDefense(rival) &&
    Math.abs(rival.pos_idx - unit.pos_idx) <= effectiveRange(unit, action) &&
    effectiveStepStartup(unit, action) < left &&
    !preempted(state, unit, action)
  );
}

// [A-SEARCH-MOVEGEN]「先に当たる打撃」：相手陣営のユニットの発生中のスタン付与の武技で、実行者を射程に収め、
// 当該武技の発生中の防御力を破り、当該武技の着弾より前のステップに着弾するもの。
function preempted(state: BattleState, unit: Unit, action: ActionInstance): boolean {
  const startup = effectiveStepStartup(unit, action);
  const defense = defenseFromApAndEfficiency(unit.ap, action.base_params.def_efficiency);
  return state.units.some((other) => {
    if (other === null || other.side === unit.side || other.state !== 'STARTUP') {
      return false;
    }
    const current = other.acts.find((owned) => owned.instance_id === other.last_act?.instance_id);
    return (
      current !== undefined &&
      hasFlag(current.sys_flags, 'FLAG_MARTIAL') &&
      current.base_params.stun &&
      Math.abs(other.pos_idx - unit.pos_idx) <= effectiveRange(other, current) &&
      effectiveAtk(other, current) >= defense &&
      effectiveStepStartup(other, current) - other.elapsed_startup < startup
    );
  });
}

// [A-SEARCH-MOVEGEN]「拍止め」【温存】「通る中断の補充」：PPだけが足りずに撃てない通る中断を持つとき、
// そのPPを1回で賄う心気は、心気の発生・硬直と通る中断の必要思考・発生を足した歩数が残りより小さければ除かない。
function feedsInterrupt(state: BattleState, unit: Unit, action: ActionInstance, left: number): boolean {
  if (
    !hasFlag(action.sys_flags, 'FLAG_MIND') ||
    action.base_params.target_scope !== 'SELF' ||
    effectiveCostPp(unit, action) > 0
  ) {
    return false;
  }
  const newVp = unit.vp + effectiveGainVp(unit, action);
  const newPp = Math.max(unit.pp, roundDiv(newVp * effectiveChargePpCenti(unit, action), 100));
  const lead = effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action);
  return unit.acts.some((candidate) => {
    if (candidate === action || candidate.uses_left === 0 || candidate.seal_accum >= 100) {
      return false;
    }
    const cost = effectiveCostPp(unit, candidate);
    if (cost <= unit.pp || cost > newPp) {
      return false;
    }
    // 心気の後の状態（PPを得て、思考を初めから数える）で通る中断の条件と歩数を判定する。
    const after: Unit = { ...unit, pp: newPp, elapsed_thought: 0 };
    return (
      interruptsRoot(state, after, candidate, left) &&
      lead + effectiveStepThought(after, candidate) + effectiveStepStartup(after, candidate) < left
    );
  });
}

// [A-SEARCH-MOVEGEN]「効果のない心気」：自分にかける心気のみの手で、生成の時点の資源で解決しても
// VP・PP・被バフ量・不利状態のいずれも変わらないものは、候補手（待機手を含む）から除く。
export function isIdleMind(unit: Unit, action: ActionInstance): boolean {
  const flags = action.sys_flags;
  if (!hasFlag(flags, 'FLAG_MIND') || action.base_params.target_scope !== 'SELF') {
    return false;
  }
  for (const other of ['FLAG_SUMMON', 'FLAG_SWAP', 'FLAG_MARTIAL', 'FLAG_STANCE'] as const) {
    if (hasFlag(flags, other)) {
      return false;
    }
  }
  if (effectiveGainVp(unit, action) !== 0) {
    return false;
  }
  if (roundDiv(unit.vp * effectiveChargePpCenti(unit, action), 100) > unit.pp) {
    return false;
  }
  for (const [id, value] of Object.entries(action.base_params.give_buff)) {
    if ((value as number) > unit.buff[id as keyof typeof unit.buff]) {
      return false;
    }
  }
  if (action.base_params.purify_rate !== 0) {
    if (unit.slip !== 0 || Object.values(unit.debuff).some((value) => value !== 0)) {
      return false;
    }
    if (unit.acts.some((owned) => owned.seal_accum !== 0)) {
      return false;
    }
  }
  return true;
}

// [A-SEARCH-MOVEGEN]「拍止め」：発射・温存・相方の隊列交代の規則。発射の時機であれば拍止めのみを返す。
// forced は、返した手のみを候補手とし、パスと待機手を加えないこと（拍止めの発射と通る中断の撃ち切り）を示す。
function applyCounterRules(
  state: BattleState,
  unit: Unit,
  actions: readonly ActionInstance[],
): { readonly actions: readonly ActionInstance[]; readonly forced: boolean } {
  const left = rootLeft(state, unit);
  const counter = counterOf(unit);
  if (left === null) {
    return { actions: actions.filter((action) => action !== counter), forced: false };
  }
  let result = actions;
  if (counter !== undefined) {
    const lead = counterLead(unit, counter);
    if (result.includes(counter)) {
      if (left <= lead) {
        return { actions: [counter], forced: true };
      }
      result = result.filter((action) => action !== counter);
    }
    // 【温存】「通る中断の撃ち切り」：待っても拍止めが間に合わないとき、通る中断があればそれのみとし、
    // パスと待機手を含めない。
    if (unit.state === 'THOUGHT' && !counterInTime(unit, counter, left)) {
      const interrupts = result.filter((action) => interruptsRoot(state, unit, action, left));
      if (interrupts.length > 0) {
        return { actions: interrupts, forced: true };
      }
    }
    if (counterInTime(unit, counter, left)) {
      result = result.filter(
        (action) =>
          effectiveStepStartup(unit, action) + effectiveStepRecovery(unit, action) + lead < left ||
          interruptsRoot(state, unit, action, left) ||
          feedsInterrupt(state, unit, action, left),
      );
    }
  }
  const partner = partnerOf(state.units, unit);
  const held = counterOf(partner);
  if (partner !== null && held !== undefined && counterInTime(partner, held, left) && counterLead(partner, held) >= left) {
    result = result.filter((action) => !hasFlag(action.sys_flags, 'FLAG_SWAP'));
  }
  return { actions: result, forced: false };
}

// [A-SEARCH-MOVEGEN] 常に「パス」を1候補として含める（拍止めの発射と通る中断の撃ち切りを除く）。実行可能アクションの列は
// executableActions（[M-PIPE-SUICIDE] を含む実行可否判定）をそのまま用いる。
// waitMoves は実効プロファイルの waitMoves（敵軍AI・参照プレイヤーAIの双方で真）。
export function generateMoves(state: BattleState, unit: Unit, waitMoves = false): readonly AiMove[] {
  // [A-SEARCH-MOVEGEN]「再交代」[A-PROFILE-BONUS]［再交代の減点］の再交代に当たる隊列交代は選ばない。
  const ruled = applyCounterRules(state, unit, executableActions(state, unit));
  const allowed = ruled.actions.filter((action) => !isIdleMind(unit, action) && !isReswap(state, unit, { kind: 'ACT', action }));
  // [A-SEARCH-MOVEGEN]「先に当たる打撃」がある武技は、候補手からも待機手からも除く。
  const actions = allowed.filter((action) => !(hasFlag(action.sys_flags, 'FLAG_MARTIAL') && preempted(state, unit, action)));
  // 拍止めが残るのは発射の時機に限られ、そのとき候補手は拍止めのみとする。
  const counter = counterOf(unit);
  if (counter !== undefined && actions.includes(counter)) {
    return [{ kind: 'ACT', action: counter }];
  }
  // Array#sort は安定ソート（ES2019+）であるため、同ランク内は元の配列インデックス順を保つ。
  const sorted = [...actions].sort((a, b) => categoryRank(a) - categoryRank(b));
  const moves: AiMove[] = sorted.map((action) => ({ kind: 'ACT', action }));
  // 「通る中断の撃ち切り」：撃てる通る中断が残るときは、それのみを候補手とする。
  if (ruled.forced && moves.length > 0) {
    return moves;
  }
  if (waitMoves) {
    for (const action of waitableActions(state, unit, allowed).filter((candidate) => !isIdleMind(unit, candidate))) {
      moves.push({ kind: 'WAIT', action });
    }
  }
  moves.push({ kind: 'PASS' });
  return moves;
}

// [A-PROFILE-BONUS] 手のタグ判定。
export function tagsOf(move: AiMove): readonly ActionTag[] {
  // [A-PROFILE-BONUS] WAIT はHPダメージか削る効果を持つ武技（拍止めを除く）を待つ待機手であり、上書きがなければ PASS の値に
  // 従う（actionBonusOf）。［削る武技の待機手］削る武技を待つ待機手は、待つ武技の STRIP_* も持つ。
  // 心気・拍止めを待つ待機手は、発射まで局面を変えないパスと同じく PASS とする。
  if (move.kind === 'PASS') {
    return ['PASS'];
  }
  if (move.kind === 'WAIT') {
    const waited = move.action.base_params;
    const martial = hasFlag(move.action.sys_flags, 'FLAG_MARTIAL') && move.action.master_ref !== ROOT_COUNTER_ID;
    const strips: ActionTag[] = [];
    if (martial && waited.dmg_vp > 0) strips.push('STRIP_VP');
    if (martial && waited.dmg_pp > 0) strips.push('STRIP_PP');
    if (martial && waited.dmg_ap > 0) strips.push('STRIP_AP');
    return martial && (waited.dmg_hp > 0 || strips.length > 0) ? ['WAIT', ...strips] : ['PASS'];
  }
  const params = move.action.base_params;
  const flags = move.action.sys_flags;
  const tags: ActionTag[] = [];
  if (flags.includes('FLAG_MIND')) tags.push('MIND');
  if (flags.includes('FLAG_MARTIAL')) tags.push('MARTIAL');
  if (flags.includes('FLAG_STANCE')) tags.push('STANCE');
  if (flags.includes('FLAG_SUMMON')) tags.push('SUMMON');
  if (flags.includes('FLAG_SWAP')) tags.push('SWAP');
  if (flags.includes('FLAG_MARTIAL') && params.step_thought === 0 && params.def_efficiency > 0) {
    tags.push('RUSH');
  }
  if (flags.includes('FLAG_MARTIAL') && params.def_efficiency === 0) {
    tags.push('HEAVY');
  }
  if (params.interfere_pos !== 'NONE') tags.push('INTERFERE');
  if (params.dmg_vp > 0) tags.push('STRIP_VP');
  if (params.dmg_pp > 0) tags.push('STRIP_PP');
  if (params.dmg_ap > 0) tags.push('STRIP_AP');
  if (Object.keys(params.give_debuff).length > 0) tags.push('DEBUFF');
  if (params.give_seal > 0) tags.push('SEAL');
  if (params.give_slip > 0) tags.push('SLIP');
  if (params.initial_copy_val > 0) tags.push('COPY');
  if (params.cost_hp > 0) tags.push('SELF_HARM');
  // 特殊アクション（[M-BASE-AR-SPECIAL]）は class_id の接頭辞 ACT_SPEC_ で見分ける。変則（ACT_VARIANT_）は含まない。
  if (isSpecialMove(move)) tags.push('SPECIAL');
  return tags;
}

// [A-PROFILE-BONUS] action_bonus_of(mv) = Σ bonus.get(tag, 0)。
export function moveBonusOf(move: AiMove, prof: EffectiveProfile): number {
  let total = 0;
  for (const tag of tagsOf(move)) {
    total += actionBonusOf(prof, tag);
  }
  return total;
}

// [A-PROFILE-BONUS]「特殊の選好の条件」：VP・PP を削る特殊アクションと、HPダメージ係数を持たず VP・PP を削る武技（変則）
// などの手は、着弾の時点で削る相手がいない見込みのとき、根で選ばれない（詰みの筋を除く。[A-SEARCH-ALGORITHM]#3）。
// 特殊アクションは SPECIAL の加点も受けない。射程内の相手は武技の解決
// （[M-RESOLVE-MARTIAL]）と同じく、相手陣の全ユニットのうち実効射程の内にあるものとする。
// 着弾の時点で削る相手がいない見込み：射程内の相手のいずれも、いま削る資源を持たず、かつ当該の手の発生が満ちるまでに
// 解決する発生中のアクションで削る資源を得ない（VP は VP加算を持つアクション、PP は PP充填効率を持つ心気。全体の
// アクションは相方も得る）。
export function isIdleStrip(state: BattleState, unit: Unit, move: AiMove): boolean {
  if (move.kind !== 'ACT') {
    return false;
  }
  const params = move.action.base_params;
  if (!isSpecialMove(move) && params.dmg_hp > 0) {
    return false; // HPダメージを与える手は、削る相手がいなくても無駄にならない
  }
  if (params.dmg_vp <= 0 && params.dmg_pp <= 0) {
    return false;
  }
  const range = effectiveRange(unit, move.action);
  const landing = effectiveStepStartup(unit, move.action);
  const opposing = unit.side === 'MINE' ? [2, 3] : [0, 1];
  const targets = opposing
    .map((idx) => state.units[idx])
    .filter((target): target is Unit => target !== null && target !== undefined && Math.abs(unit.pos_idx - target.pos_idx) <= range);
  return !targets.some((target) => {
    if ((params.dmg_vp > 0 && target.vp > 0) || (params.dmg_pp > 0 && target.pp > 0)) {
      return true;
    }
    return opposing.some((idx) => {
      const giver = state.units[idx];
      if (giver === null || giver === undefined || giver.state !== 'STARTUP' || giver.last_act === null) {
        return false;
      }
      const act = giver.last_act;
      if (giver !== target && (act.params.target_scope !== 'PARTY' || partnerOf(state.units, giver) !== target)) {
        return false;
      }
      if (act.params.step_startup - giver.elapsed_startup > landing) {
        return false; // 着弾の後に解決する
      }
      const givesVp = act.params.gain_vp > 0;
      const givesPp = hasFlag(act.sys_flags, 'FLAG_MIND') && act.params.charge_pp > 0;
      return (params.dmg_vp > 0 && givesVp) || (params.dmg_pp > 0 && givesPp);
    });
  });
}

// [A-PROFILE-BONUS]「特殊の選好の条件」の「削る選好」：STRIP_VP・STRIP_PP・STRIP_AP を持つ手（待機手を含む）は、射程内の
// 相手のいずれも当該の資源を持たないとき、当該タグの加点を受けない。射程内の相手は isIdleStrip と同じ定めとする。
function idleStripTags(state: BattleState, unit: Unit, move: AiMove): ActionTag[] {
  if (move.kind === 'PASS') {
    return [];
  }
  const tags = tagsOf(move);
  const range = effectiveRange(unit, move.action);
  const opposing = unit.side === 'MINE' ? [2, 3] : [0, 1];
  const inRange = opposing
    .map((idx) => state.units[idx])
    .filter((target): target is Unit => target !== null && target !== undefined && Math.abs(unit.pos_idx - target.pos_idx) <= range);
  const idle: ActionTag[] = [];
  if (tags.includes('STRIP_VP') && !inRange.some((target) => target.vp > 0)) idle.push('STRIP_VP');
  if (tags.includes('STRIP_PP') && !inRange.some((target) => target.pp > 0)) idle.push('STRIP_PP');
  if (tags.includes('STRIP_AP') && !inRange.some((target) => target.ap > 0)) idle.push('STRIP_AP');
  return idle;
}

// 加点を打ち消す値：削る相手のいない削りの特殊の SPECIAL と、削る相手のいない削る選好（STRIP_*）。
export function idleSpecialRefundOf(state: BattleState, unit: Unit, move: AiMove, prof: EffectiveProfile): number {
  const special = isSpecialMove(move) && isIdleStrip(state, unit, move) ? -actionBonusOf(prof, 'SPECIAL') : 0;
  return special - idleStripTags(state, unit, move).reduce((sum, tag) => sum + actionBonusOf(prof, tag), 0);
}

// 隊列交代の後に他のアクションを実行していない思考中のユニット（経過したステップ数を問わない）。
function unmovedSinceSwap(unit: Unit | null): boolean {
  return (
    unit !== null &&
    unit.state === 'THOUGHT' &&
    unit.last_act !== null &&
    hasFlag(unit.last_act.sys_flags, 'FLAG_SWAP')
  );
}

// [A-PROFILE-BONUS]［再交代の減点］再交代：交代の後に他のアクションを実行していないユニット（実行者または相方）を
// 含む組の隊列交代。交代と戻しの繰り返しは局面を変えずにパスの減点を回避し、相方の経過思考を0へ戻し続けるため、
// パスより1だけ大きい減点を課して、評価がパスを上回る場合に限り選ばれるようにする。
export function isReswap(state: BattleState, unit: Unit, move: AiMove): boolean {
  if (move.kind !== 'ACT' || !hasFlag(move.action.sys_flags, 'FLAG_SWAP')) {
    return false;
  }
  return unmovedSinceSwap(unit) || unmovedSinceSwap(partnerOf(state.units, unit));
}

// 再交代の減点 = 当該プロファイルの PASS の値 − 1（プロファイルの上書きを含む）。
export function reswapPenaltyOf(state: BattleState, unit: Unit, move: AiMove, prof: EffectiveProfile): number {
  return isReswap(state, unit, move) ? actionBonusOf(prof, 'PASS') - 1 : 0;
}
