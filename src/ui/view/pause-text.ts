// [M-DATA-PAUSE-REASON] 自動時間停止の事由文言。事由コードに対応する文言マスタのレコードへ、
// 当該事由が供給する束（UNIT / ACTION / PAUSE）を渡して解決する。

import type { Interrupter } from '../../engine/watch.js';
import type { ActionInstance, BattleState, PauseReason, PauseReasonCode, Unit, WatchKind } from '../../engine/types.js';
import type { BundleValues, StringTable, TextContext } from '../text.js';

// [M-DATA-PAUSE-REASON] 事由コードと文言IDの対応（コード名から機械的に合成しない）。
export const PAUSE_REASON_STRING_ID: Readonly<Record<PauseReasonCode, string>> = {
  STEP0_READY: 'STR_PAUSE_STEP0_READY',
  ENEMY_START: 'STR_PAUSE_ENEMY_START',
  ENEMY_IMMEDIATE: 'STR_PAUSE_ENEMY_IMMEDIATE',
  AWAIT_LOST: 'STR_PAUSE_AWAIT_LOST',
  AWAIT_BARRED: 'STR_PAUSE_AWAIT_BARRED',
  WATCH_MET: 'STR_PAUSE_WATCH_MET',
  AWAIT_READY: 'STR_PAUSE_AWAIT_READY',
  MANUAL_PAUSE: 'STR_PAUSE_MANUAL',
};

// [M-DATA-PAUSE-REASON]［監視条件ラベル］監視条件と非対象状態に対応する文言ID。
export const WATCH_LABEL_STRING_ID: Readonly<Record<WatchKind | 'HIT_BOTH' | 'NA' | 'IDLE', string>> = {
  STUN: 'STR_WATCH_STUN',
  HIT_FRONT: 'STR_WATCH_HIT_FRONT',
  HIT_BACK: 'STR_WATCH_HIT_BACK',
  HIT_BOTH: 'STR_WATCH_HIT_BOTH',
  EVADE_FRONT: 'STR_WATCH_EVADE_FRONT',
  EVADE_BACK: 'STR_WATCH_EVADE_BACK',
  NA: 'STR_WATCH_NA',
  IDLE: 'STR_WATCH_IDLE',
};

export interface UnitTextSources {
  readonly unitName: (unit: Unit) => string;
  readonly unitRoleName: (unit: Unit) => string | null;
}

export interface PauseTextSources extends UnitTextSources {
  readonly strings: StringTable;
  readonly common: BundleValues;
  readonly actionName: (classId: string) => string;
  // 「割り込まれうる手」いま指示した手を、その発動の前に中断しうる敵の手（なければ Null）。
  readonly interrupterOf: (unit: Unit, action: ActionInstance) => Interrupter | null;
}

function unitOf(state: BattleState, unitId: string | null): Unit | undefined {
  if (unitId === null) {
    return undefined;
  }
  return state.units.find((unit): unit is Unit => unit !== null && unit.unit_id === unitId);
}

// [M-DATA-INTERP]［文脈束］UNIT。停止事由のほか、相方に関する文言（[M-UI-HUD]［判定語彙］）でも用いる。
export function unitBundleOf(unit: Unit, sources: UnitTextSources): BundleValues {
  return {
    UnitName: sources.unitName(unit),
    UnitRoleName: sources.unitRoleName(unit) ?? '',
    UnitHp: unit.hp,
    UnitHpMax: unit.max_hp,
    UnitVp: unit.vp,
    UnitPp: unit.pp,
    UnitAp: unit.ap,
  };
}

// 「両列への命中」停止の時点で前列命中と後列命中がともに成り立つ手は、両方に当たることを示す。
function watchLabelOf(state: BattleState, kind: WatchKind, instanceId: string | null): WatchKind | 'HIT_BOTH' {
  const met = instanceId === null ? undefined : state.watch_prev_met[instanceId];
  const hits = kind === 'HIT_FRONT' || kind === 'HIT_BACK';
  return hits && met?.HIT_FRONT === true && met.HIT_BACK ? 'HIT_BOTH' : kind;
}

export function pauseReasonText(state: BattleState, reason: PauseReason, sources: PauseTextSources): string {
  const bundles: NonNullable<TextContext['bundles']> = {};
  const unit = unitOf(state, reason.unit_id);
  if (reason.unit_id !== null && unit === undefined) {
    return ''; // ［停止事由レコード］「設定」停止中に事由のユニットが盤面からいなくなった（仮身の召喚し直しなど）
  }
  if (unit !== undefined) {
    bundles.UNIT = unitBundleOf(unit, sources);
  }
  if (reason.instance_id !== null) {
    const action = unit?.acts.find((candidate) => candidate.instance_id === reason.instance_id);
    const classId = action?.master_ref ?? unit?.last_act?.class_id ?? reason.instance_id;
    bundles.ACTION = { ActionName: sources.actionName(classId) };
  }
  if (reason.watch_kind !== null || reason.remaining_steps !== null) {
    bundles.PAUSE = {
      WatchLabel: reason.watch_kind === null ? '' : sources.strings.resolve(WATCH_LABEL_STRING_ID[watchLabelOf(state, reason.watch_kind, reason.instance_id)]),
      RemainingSteps: reason.remaining_steps ?? 0,
    };
  }
  // 「割り込まれうる手」命中の事由に、発動の前に中断しうる敵の手の名を添える。
  if (reason.watch_kind === 'HIT_FRONT' || reason.watch_kind === 'HIT_BACK') {
    const action = unit?.acts.find((candidate) => candidate.instance_id === reason.instance_id);
    const by = unit === undefined || action === undefined ? null : sources.interrupterOf(unit, action);
    if (by !== null) {
      const foe = { UNIT: unitBundleOf(by.unit, sources), ACTION: { ActionName: sources.actionName(by.action.master_ref) } };
      return (
        sources.strings.resolve('STR_PAUSE_WATCH_RISK', { common: sources.common, bundles }) +
        sources.strings.resolve(by.others ? 'STR_PAUSE_RISK_BY_MANY' : 'STR_PAUSE_RISK_BY', { common: sources.common, bundles: foe })
      );
    }
  }
  // 『スタン』の事由は、中断を受けたように読めないよう、ユニットを主語とする専用の文言で示す。
  const stringId = reason.code === 'WATCH_MET' && reason.watch_kind === 'STUN' ? 'STR_PAUSE_WATCH_STUN' : PAUSE_REASON_STRING_ID[reason.code];
  return sources.strings.resolve(stringId, { common: sources.common, bundles });
}
