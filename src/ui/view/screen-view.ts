// [M-UI-SCREENS] 画面一覧と重畳。各画面への遷移条件は規定元に従い、本モジュールは提示に必要な値を組み立てる。
// 重畳する要素（設定・辞典・確認ダイアログ）は画面を遷移させず、同時に開くのは1件に限る。

import type { AttendantMasterRecord, HelpMasterRecord, SceneMasterRecord } from '../../data/types.js';
import type { InheritTarget } from '../../engine/progress/inherit.js';
import type { SaveData } from '../../engine/meta/types.js';
import type { RunState } from '../../engine/run/state.js';
import type { SystemIcon } from '../assets/placeholder.js';

export type ScreenKind = 'TITLE' | 'PRE_BATTLE' | 'BATTLE' | 'INTERMISSION' | 'REFILL' | 'ENDING';
export type OverlayKind = 'NONE' | 'CONFIG' | 'DICTIONARY' | 'CONFIRM' | 'ROLLBACK' | 'UNDO_POINTS' | 'FIRST_SIGHT' | 'SCENE_SELECT' | 'SCENARIO_REVIEW';

// [M-UI-SCREENS] 画面は phase から定まる。従者補充は INTERMISSION のうちアクト移行の段（[M-PROG-REFILL]）。
export function screenOf(run: RunState): ScreenKind {
  switch (run.phase) {
    case 'PRE_BATTLE':
      return 'PRE_BATTLE';
    case 'BATTLE':
      return 'BATTLE';
    case 'ENDING':
      return 'ENDING';
    default:
      return run.intermission_stage === 'TRANSITION' ? 'REFILL' : 'INTERMISSION';
  }
}

// [M-UI-OBJECTIVE]［表示区間］進行位置は次に遷移するシーンの order（2〜31）。
// 2（1-02 の宣告より前）と 31（5-11）は非表示。2-01〜3-05 は中間目的を、3-06〜4-08 は建前①を、5-01〜5-10 は建前②を示す。
export const OBJECTIVE_KALDEN = 'STR_OBJECTIVE_KALDEN';
export const OBJECTIVE_VOID_LORD = 'STR_OBJECTIVE_VOID_LORD';
export const OBJECTIVE_VEIN = 'STR_OBJECTIVE_VEIN';

export function objectiveStringId(order: number): string | null {
  if (order >= 3 && order <= 11) {
    return OBJECTIVE_KALDEN;
  }
  if (order >= 12 && order <= 20) {
    return OBJECTIVE_VOID_LORD;
  }
  if (order >= 21 && order <= 30) {
    return OBJECTIVE_VEIN;
  }
  return null; // 進行位置 2：建前①の一次の提示（1-02 開幕の宣告）より前。31：5-11 に建前が存在しない
}

export interface TitleView {
  readonly hasSave: boolean;
  readonly runClosed: boolean; // 周回終了済みのセーブでは進行を再開できない（STR_TITLE_RUN_CLOSED）
  readonly sceneSelect?: boolean; // 開発用のシーン選択を出すか（起動時の指定による）
}

export function titleView(save: SaveData | null): TitleView {
  return { hasSave: save !== null, runClosed: save !== null && save.run.phase === 'ENDING' };
}

// [M-UI-SCREENS]［バトル開始前の画面を置かない］開幕の脚本の下地に添えるシーン名。
export interface PreBattleView {
  readonly sceneName: string;
  readonly sceneNumber: string;
}

export function sceneNumberOf(sceneId: string): string {
  return sceneId.replace('SCENE_', '').replace('_', '-');
}

export function firstSightHelps(
  scene: SceneMasterRecord,
  helps: Readonly<Record<string, HelpMasterRecord>>,
  helpSeen: Readonly<Record<string, boolean>>,
): string[] {
  return Object.values(helps)
    .filter((help) => help.unlock_key !== null && scene.unlock.includes(help.unlock_key) && helpSeen[help.help_id] !== true)
    .map((help) => help.help_id)
    .sort();
}

export interface PartySlotView {
  readonly attendantId: string;
  readonly name: string;
  readonly epithet: string;
  readonly inheritState: 'UNUSED' | 'SPENT' | 'FORFEITED';
  readonly canSacrifice: boolean;
  // [M-INHERIT-POOL]［継承の予定とまとめての確定］予定している継承先の名。無ければ Null。
  readonly plannedLabel: string | null;
}

// [M-INHERIT-MERGE]［UI要件］継承対象1件分のプレビュー。選択中の従者の係数を適用した後の値を持つ。
export interface InheritOptionView {
  readonly target: InheritTarget;
  readonly label: string;
  readonly kind: 'MAX_HP' | 'NEW_SLOT' | 'MERGE' | 'VANISH';
  readonly steps: { readonly thought: number; readonly startup: number; readonly recovery: number } | null;
  readonly costs: readonly { readonly label: string; readonly value: number }[];
  readonly range: number | null;
  readonly atk: number | null;
  readonly harm?: string | null; // [M-UI-HUD]「削る量」次に挑むシーンのレベルで求めた量
  readonly gain?: string | null; // [M-UI-HUD]「得る気」バトルの外では式
  readonly uses: number | null; // 実効初期使用回数
  readonly hpAdd: number | null; // 最大HP加算
  // 従者特性係数により基礎値から改善した項目。当該の値を強調して示す。
  readonly boosted: readonly string[];
  // 統合による改善項目（パラメータID）。
  readonly improved: readonly string[];
  // 改善が0件である旨（STR_INHERIT_NO_IMPROVE）。0件でなければ空文字。
  readonly noImproveText: string;
  // 選択中の従者の予定か。
  readonly planned: boolean;
  // [M-INHERIT-MERGE]［UI要件］受け継いだ後の主人公と、変化する所持アクション。
  readonly heroAfter: HeroView;
  readonly changedInstanceId: string | null;
  // [M-UI-INTERMISSION]「資質の詳細」系統の印と、説明の帯に示す効果の説明。
  readonly icon: SystemIcon | null;
  readonly detail: string | null;
}

// 主人公の変化のうち、所持アクションのインスタンスIDでは指せないものを指す擬似ID。
export const HERO_MAX_HP_CHANGE = '#MAX_HP';
export const NEW_SLOT_INSTANCE_ID = '#NEW_SLOT';

// 主人公の所持アクション1件分（インターミッションでは補正が存在しないため基礎値をそのまま示す）。
export interface HeroActionView {
  readonly instanceId: string;
  readonly name: string;
  readonly steps: { readonly thought: number; readonly startup: number; readonly recovery: number };
  readonly costs: readonly { readonly label: string; readonly value: number }[];
  readonly range: number | null;
  readonly atk: number | null;
  readonly harm?: string | null; // [M-UI-HUD]「削る量」次に挑むシーンのレベルで求めた量
  readonly gain?: string | null; // [M-UI-HUD]「得る気」バトルの外では式
  readonly uses: string; // 残り / 実効初期（無限は ∞）
  readonly icon?: SystemIcon | null; // [M-UI-INTERMISSION]「資質の詳細」
  readonly detail?: string | null;
  readonly gathers?: boolean; // [M-UI-INTERMISSION]「PPを得る手が無いとき」使用回数が残り、VPを積んでPPを引き上げる手か
}

export interface HeroView {
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly acts: readonly HeroActionView[];
}

const LOW_HP_DIVISOR = 4;

// [M-UI-INTERMISSION]「HPの持ち越し」今のHPが最大HPの4分の1以下か。
export function isLowHp(hero: Pick<HeroView, 'hp' | 'maxHp'>): boolean {
  return hero.hp * LOW_HP_DIVISOR <= hero.maxHp;
}

// 「払えない手」HPコストが今のHP以上の手の、そのコスト（払った後にHPが残らない）。払える手は 0。
export function unpayableHpOf(hero: Pick<HeroView, 'hp'>, act: Pick<HeroActionView, 'costs'>): number {
  const cost = act.costs.find((entry) => entry.label === 'HP')?.value ?? 0;
  return cost >= hero.hp ? cost : 0;
}

// 「PPを得る手が無いとき」払える手のうちに、PPを得られる手が1つも無いか。
export function cannotGather(hero: Pick<HeroView, 'hp' | 'acts'>): boolean {
  return !hero.acts.some((act) => act.gathers === true && unpayableHpOf(hero, act) === 0);
}

export interface LineupPlaceView {
  readonly attendantId: string;
  readonly name: string;
  readonly epithet: string;
}

export interface IntermissionView {
  // [M-UI-HUD]「回帰の数を示す画面」
  readonly rewind: { readonly count: number; readonly pending: boolean; readonly flight?: boolean; readonly pendingText: string };
  readonly objectiveStringId: string | null;
  readonly sceneName: string; // 次に遷移するシーン
  readonly sceneNumber: string;
  readonly slots: readonly PartySlotView[];
  // [M-UI-INTERMISSION]「供犠した従者の場所」その幕の並び。slots に居ない者は供犠した従者であり、場所を空けて名だけを残す。
  readonly lineup: readonly LineupPlaceView[];
  // [S-BG-INTERMISSION]「倒れた敵」直前にクリアしたシーンの敵マスターの倒れの画。実体が無ければ Null（置かない）。
  // 供犠した従者は場に描かない（同「供犠した従者」）。
  readonly fallenFoe: string | null;
  // [S-BG-INTERMISSION]「並び」自陣の側に置くセインの立ち絵。実体が無ければ Null（プレースホルダ）。
  readonly heroFigure: string | null;
  // [M-UI-INTERMISSION]「並び」セインと倒れた敵を置くマスの中心（論理解像度の px）。決着の時点のマスから求める。
  readonly heroX: number;
  readonly foeX: number;
  // 壇で選択中の従者。継承先・供犠の対象となる。
  readonly selectedAttendantId: string | null;
  // 予定があるときは、全員の予定を合わせた姿とする。
  readonly hero: HeroView;
  // 予定によって今の姿から変わる行（所持アクションのインスタンスID または HERO_MAX_HP_CHANGE）。
  readonly heroChanged: readonly string[];
  // 予定のある従者の数と、継承枠の残る従者の数。
  readonly planCount: number;
  readonly planTotal: number;
  // 同行従者全員の継承権を使い切った（または継承できる資質がない）か。供犠はこの後に提示する。
  readonly inheritDone: boolean;
  readonly pool: readonly InheritOptionView[];
  readonly canSettle: boolean;
  readonly isActTransition: boolean;
  // [M-PROG-NOATTENDANT] 同行従者0人では継承・供犠を行えない（STR_LOCK_NO_ATTENDANT）。
  readonly noAttendant: boolean;
  // 一度だけ提示するシステム文言（アンドゥ履歴が空である旨など）。提示がなければ空文字。
  readonly noticeText: string;
}

// 補充候補1名分。係数は、数値でなく従者の強みを表す語で示す（[M-DATA-COEFFKEYS]「係数の値を画面に出さないこと」）。
export interface RefillCandidateView {
  readonly attendantId: string;
  readonly name: string;
  readonly epithet: string;
  readonly strengths: readonly string[];
  // 当該の移行で既に迎え入れたか（[M-PROG-REFILL] 補充は確定操作であり取り消しはアンドゥによる）。
  readonly joined: boolean;
}

export interface RefillView {
  readonly fromAct: number;
  readonly toAct: number;
  readonly capacityBefore: number; // 前アクトの従者定員
  readonly capacityAfter: number; // 新アクトの従者定員
  readonly survivors: readonly { readonly attendantId: string; readonly name: string; readonly epithet: string }[];
  readonly slotCount: number; // 補充可能数（定員 − 継続する生存従者数）
  readonly filledCount: number; // うち迎え入れた人数
  readonly remainCount: number; // 残りの補充可能数
  readonly heroName: string;
  readonly heroHpBefore: number; // 全回復ボーナスの適用前（インターミッション開始時）
  readonly heroHpAfter: number;
  readonly enshrinedBefore: number; // [M-PROG-SACRIFICE] EnshrinedCount
  readonly enshrinedAfter: number;
  readonly pool: readonly RefillCandidateView[];
  // 補充可能数を残している旨（STR_REFILL_SHORT）。残っていなければ空文字。
  readonly shortText: string;
  // 一度だけ提示するシステム文言（補充の完了など）。提示がなければ空文字。
  readonly noticeText: string;
  readonly canSettle: boolean;
}

export function attendantName(attendants: Readonly<Record<string, AttendantMasterRecord>>, attendantId: string): string {
  return attendants[attendantId]?.display_name ?? attendantId;
}

export function attendantEpithet(attendants: Readonly<Record<string, AttendantMasterRecord>>, attendantId: string): string {
  return attendants[attendantId]?.epithet ?? '';
}

// [M-DATA-HELPMASTER]［随時参照］辞典は分類ごとに表示順で並べる。
export interface DictionaryEntry {
  readonly helpId: string;
  readonly category: HelpMasterRecord['category'];
  readonly order: number;
  readonly seen: boolean;
}

export const DICTIONARY_CATEGORIES: readonly HelpMasterRecord['category'][] = ['RESOURCE', 'STEP', 'ACTION', 'PROGRESS', 'UI'];

export function dictionaryEntries(
  helps: Readonly<Record<string, HelpMasterRecord>>,
  helpSeen: Readonly<Record<string, boolean>>,
): DictionaryEntry[] {
  return Object.values(helps)
    .map((help) => ({ helpId: help.help_id, category: help.category, order: help.order, seen: helpSeen[help.help_id] === true }))
    .sort((a, b) => {
      const category = DICTIONARY_CATEGORIES.indexOf(a.category) - DICTIONARY_CATEGORIES.indexOf(b.category);
      return category !== 0 ? category : a.order - b.order;
    });
}
