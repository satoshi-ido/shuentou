// [M-UI-SCREENS] タイトル・バトル開始前演出・インターミッション・従者補充・エンディングの描画と、
// 重畳する要素（設定・辞典・確認ダイアログ）。同時に開く重畳は1件に限る。

import type { UndoPointView } from '../view/undo-view.js';
import { renderRewindCore, type RewindIndicator } from './rewind-core.js';
import type { HelpMasterRecord } from '../../data/types.js';
import type { InheritTarget } from '../../engine/progress/inherit.js';
import type { WatchDefaultMode } from '../../engine/watch.js';
import { PLAYBACK_SPEED_LABELS, PLAYBACK_SPEEDS, WATCH_DEFAULT_MODES, type DisplayConfig, type TextSpeed } from '../config.js';
import { roundDiv } from '../../num/helpers.js';
import { formatCost, PARAM_LABEL, STEP_ARROW, SYMBOL } from '../format.js';
import { ambientSlot, idle } from './ambient.js';
import { figureNode, figureUrl } from './art.js';
import { systemIconNode } from './icons.js';
import { renderLantern } from './lantern.js';
import type { LanternView } from '../view/lantern-view.js';
import type { SystemIcon } from '../assets/placeholder.js';
import { cannotGather, HERO_MAX_HP_CHANGE, isLowHp, unpayableHpOf } from '../view/screen-view.js';
import type {
  DictionaryEntry,
  HeroView,
  InheritOptionView,
  IntermissionView,
  LineupPlaceView,
  PartySlotView,
  PreBattleView,
  RefillCandidateView,
  RefillView,
  TitleView,
} from '../view/screen-view.js';

export interface ScreenHandlers {
  readonly onNewGame: () => void;
  readonly onContinue: () => void;
  readonly onOpenConfig: () => void;
  readonly onOpenDictionary: () => void;
  readonly onCloseOverlay: () => void;
  // redraw を false とすると、画面を描き直さずに設定だけを改める（音量のつまみを引く間）。
  readonly onConfigChange: (config: DisplayConfig, redraw?: boolean) => void;
  readonly onShowHelp: (helpId: string) => void;
  // [M-INHERIT-POOL]［継承の予定とまとめての確定］予定を付け替える（同じ継承先なら外す）。
  readonly onPlanInherit: (attendantId: string, target: InheritTarget) => void;
  readonly onCommitInherit: () => void;
  readonly onSacrifice: (attendantId: string) => void;
  readonly onSelectAttendant: (attendantId: string) => void;
  readonly onSettleIntermission: () => void;
  readonly onRefill: (attendantId: string) => void;
  readonly onUndo: () => void;
  readonly onRollbackBattle: () => void;
  readonly onRollbackIntermission: (order: number) => void;
  // [M-REWIND-ROLLBACK]「入口」過去インターミッションへのロールバックの選択を開く。
  readonly onOpenRollback: () => void;
  readonly onUndoTo: (index: number) => void;
  readonly onOpenSceneSelect?: () => void; // 開発用のシーン選択（[M-UI-SCREENS]［開発用のシーン選択］）
  readonly onOpenScenarioReview?: () => void; // 同［開発用のシナリオ確認］
}

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

// [M-REWIND-ROLLBACK]「入口」インターミッション画面・従者補充画面の「再走：編成」。バトル画面と同じ名と説明とする。
function rollbackButton(handlers: ScreenHandlers): HTMLButtonElement {
  const node = button('rbtn', '再走：編成', handlers.onOpenRollback);
  node.title = '再走（編成・継承）：過去のインターミッションへ戻る';
  return node;
}

function button(className: string, text: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = text;
  node.disabled = disabled;
  node.addEventListener('click', onClick);
  return node;
}

function screenRoot(kind: string, title: string): HTMLElement {
  const root = element('div', `screen screen-${kind.toLowerCase()}`);
  root.append(element('h1', 'screen-title', title));
  return root;
}

// 共通の導線：設定・辞典はタイトル・バトル・インターミッション・従者補充のいずれからも開く。
function overlayBar(handlers: ScreenHandlers): HTMLElement {
  const bar = element('div', 'overlay-bar');
  bar.append(button('menu', '設定', handlers.onOpenConfig));
  bar.append(button('menu', '辞典', handlers.onOpenDictionary));
  return bar;
}

export function renderTitle(view: TitleView, strings: (id: string) => string, handlers: ScreenHandlers): HTMLElement {
  const root = element('div', 'screen screen-title');
  const heading = element('h1', 'screen-title');
  const logo = document.createElement('img'); // [S-BG-TITLE]「題字のロゴ」
  logo.className = 'title-logo';
  logo.src = 'art/ui/logo-title.png';
  logo.alt = '終焉燈';
  heading.append(logo);
  root.append(heading);
  root.prepend(ambientSlot('SPARKS')); // [M-UI-SCREENS]［常の動き］
  root.append(button('primary', 'ニューゲーム', handlers.onNewGame));
  root.append(button('primary', 'つづきから', handlers.onContinue, !view.hasSave || view.runClosed));
  if (view.runClosed) {
    root.append(element('p', 'notice', strings('STR_TITLE_RUN_CLOSED')));
  }
  if (view.sceneSelect === true && handlers.onOpenSceneSelect !== undefined) {
    root.append(button('menu dev-scene-select', '開発用：シーン選択', handlers.onOpenSceneSelect));
  }
  if (view.sceneSelect === true && handlers.onOpenScenarioReview !== undefined) {
    root.append(button('menu dev-scene-select', '開発用：シナリオ確認', handlers.onOpenScenarioReview));
  }
  root.append(overlayBar(handlers));
  return root;
}

// [M-UI-SCREENS]［開発用のシーン選択］選んだシーンのバトル開始前演出から始める。
// foeHpOne は「敵マスターの HP を1にして始める」の切り替え（onToggleFoeHpOne で反転する）。
export function renderSceneSelectOverlay(
  entries: readonly { readonly sceneId: string; readonly label: string }[],
  onPick: (sceneId: string) => void,
  handlers: ScreenHandlers,
  foeHpOne = false,
  onToggleFoeHpOne: () => void = () => undefined,
): HTMLElement {
  const lead = element('p', 'notice', '主人公は初期の能力のまま、従者はそのアクトまでに加わる者を定員まで入れて始める。今のセーブは上書きされる。');
  const toggle = element('label', 'scene-select-toggle');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = foeHpOne;
  box.addEventListener('change', onToggleFoeHpOne);
  toggle.append(box, document.createTextNode(' 敵マスターの HP を1にして始める（勝利の後の移りを確かめる）'));
  const grid = element('div', 'scene-select-grid');
  for (const entry of entries) {
    grid.append(button('scene-select-item', entry.label, () => onPick(entry.sceneId)));
  }
  return overlayFrame('scene-select', '開発用：シーン選択', [lead, toggle, grid], [button('menu', '閉じる', handlers.onCloseOverlay)]);
}

// [M-UI-SCREENS]［開発用のシナリオ確認］選んだ項目の脚本だけを再生する。
export function renderScenarioReviewOverlay<Entry extends { readonly label: string }>(
  rows: readonly { readonly label: string; readonly entries: readonly Entry[] }[],
  onPick: (entry: Entry) => void,
  handlers: ScreenHandlers,
): HTMLElement {
  const body = [element('p', 'notice', '戦わずに脚本だけを読む。セーブは読み書きしない。')];
  for (const row of rows) {
    const line = element('div', 'scenario-review-row');
    line.append(element('span', 'scenario-review-label', row.label));
    for (const entry of row.entries) {
      line.append(button('scene-select-item', entry.label, () => onPick(entry)));
    }
    body.push(line);
  }
  return overlayFrame('scenario-review', '開発用：シナリオ確認', body, [button('menu', '閉じる', handlers.onCloseOverlay)]);
}

// [M-UI-SCREENS]［バトル開始前の画面を置かない］バトル開始前演出フェーズは開幕の脚本の下地のみを描く。
export function renderPreBattle(view: PreBattleView): HTMLElement {
  return screenRoot('pre-battle', `${view.sceneNumber} ${view.sceneName}`);
}

// [M-INHERIT-MERGE]［UI要件］確定前のプレビュー。統合後の実効値と改善項目を示す。
// カード上に値として現れる改善項目。これ以外は名称を添えて示す。
const VISIBLE_IMPROVE_KEYS: readonly string[] = [
  'step_thought',
  'step_startup',
  'step_recovery',
  'cost_hp',
  'cost_vp',
  'cost_pp',
  'cost_ap',
  'range',
  'atk',
  'uses',
  'hp_add',
];

const INHERIT_KIND_LABEL: Readonly<Record<InheritOptionView['kind'], string>> = {
  MAX_HP: '最大HPに加算',
  NEW_SLOT: '新しいアクションとして加わる',
  MERGE: '既存のアクションへ統合',
  VANISH: '実効初期使用回数0により消滅',
};

// 主人公の現状（または受け継いだ後の姿）。changedInstanceId の行を強調する。
// [M-UI-INTERMISSION]「資質の詳細」「系統の印」アクションカードと同じ系統の印。系統の無い手は置かない。
const SYSTEM_MARK_CLASS: Readonly<Record<SystemIcon, string>> = {
  MIND: 'mind',
  MARTIAL: 'martial',
  STANCE: 'stance',
  SUMMON: 'summon',
  SWAP: 'swap',
};

function systemMark(icon: SystemIcon | null | undefined): HTMLElement | null {
  if (icon === null || icon === undefined) {
    return null;
  }
  const mark = element('b', `sys-mark ${SYSTEM_MARK_CLASS[icon]}`);
  mark.append(systemIconNode(icon));
  return mark;
}

// [M-UI-INTERMISSION]「続きの印」説明の帯の上端 edge より下に、全部または一部が隠れている資質の数。端数の 1px は数えない。
export function hiddenBelow(bottoms: readonly number[], edge: number): number {
  return bottoms.filter((bottom) => bottom > edge + 1).length;
}

// 画面へ差し込み、一覧の位置を戻した後と、一覧を送るたびに呼ぶ。
export function syncPoolMore(root: ParentNode): void {
  const more = root.querySelector<HTMLElement>('.pool-more');
  const band = more?.parentElement;
  if (more === null || band === null || band === undefined) {
    return;
  }
  const cards = [...root.querySelectorAll<HTMLElement>('.pool > .inherit-card')];
  const count = hiddenBelow(cards.map((card) => card.getBoundingClientRect().bottom), band.getBoundingClientRect().top);
  more.replaceChildren(...(count === 0 ? [] : [element('span', '', `▾ 下にあと ${count} 件`)]));
}

const DETAIL_HINT = '資質や所持アクションに乗せると、その手の説明が出る';

function hpBar(hero: Pick<HeroView, 'hp' | 'maxHp'>): HTMLElement {
  const bar = element('div', 'hp-carry-bar');
  const fill = element('i', '');
  fill.style.width = `${hero.maxHp > 0 ? (hero.hp / hero.maxHp) * 100 : 0}%`;
  bar.append(fill);
  return bar;
}

// [M-UI-INTERMISSION]「HPの持ち越し」今のHPが最大HPのどれだけかを帯で示し、次の戦いでの扱いを添える。
// 「供犠の予告」供犠は継承を終えるまで現れないため、HPを戻す手があることを継承の段で先に示す。
function hpCarry(hero: HeroView, view: IntermissionView): HTMLElement {
  const { isActTransition } = view;
  const carry = element('div', `hp-carry${isLowHp(hero) && !isActTransition ? ' low' : ''}`);
  carry.append(hpBar(hero), element('span', '', isActTransition ? '幕が移るとき、全回復する' : `HP ${hero.hp} のまま、次の戦いへ進む`));
  if (!isActTransition && !view.inheritDone && !view.noAttendant && hero.hp < hero.maxHp) {
    carry.append(element('span', 'hp-carry-sac', '継承の後、従者を一人捧げれば、全回復できる'));
  }
  return carry;
}

function heroBodyContent(hero: HeroView, changed: readonly string[], view: IntermissionView): HTMLElement[] {
  const rows = element('div', 'imrows');
  const hp = element('div', `imrow${changed.includes(HERO_MAX_HP_CHANGE) ? ' changed' : ''}`);
  hp.append(element('span', 'k', SYMBOL.hp));
  hp.append(element('span', 'v num', `${hero.hp} / ${hero.maxHp}`));
  rows.append(hp, hpCarry(hero, view));
  const count = element('div', 'imrow');
  count.append(element('span', 'k', '所持アクション'));
  count.append(element('span', 'v num', String(hero.acts.length)));
  rows.append(count);

  const acts = element('div', 'hero-acts');
  // [M-INHERIT-POOL]［継承の予定とまとめての確定］「見込み」変わる手は、欄の外に隠れないよう先頭に並べる。
  const ordered = [...hero.acts.filter((act) => changed.includes(act.instanceId)), ...hero.acts.filter((act) => !changed.includes(act.instanceId))];
  for (const act of ordered) {
    // 「払えない手」幕が移るときは全回復するため示さない
    const unpayable = !view.isActTransition && unpayableHpOf(hero, act) > 0;
    const card = element('div', `hero-act${changed.includes(act.instanceId) ? ' changed' : ''}${unpayable ? ' unpayable' : ''}`);
    card.dataset.instanceId = act.instanceId;
    const head = element('div', 'hero-act-head');
    const heroMark = systemMark(act.icon);
    if (heroMark !== null) {
      head.append(heroMark);
    }
    head.append(element('b', 'nm', act.name));
    head.append(element('span', 'uses num', `${SYMBOL.remaining} ${act.uses}`));
    card.append(head);
    const metrics = element('div', 'hero-act-metrics num');
    metrics.append(
      element(
        'span',
        'st-flow',
        `${SYMBOL.stepThought}${act.steps.thought} ${STEP_ARROW} ${SYMBOL.stepStartup}${act.steps.startup} ${STEP_ARROW} ${SYMBOL.stepRecovery}${act.steps.recovery}`,
      ),
    );
    for (const cost of act.costs) {
      metrics.append(element('span', `cst${unpayable && cost.label === 'HP' ? ' cst-short' : ''}`, formatCost(cost)));
    }
    if (act.range !== null) {
      const harm = act.harm ? ` → ${act.harm}` : '';
      metrics.append(element('span', 'rng', `${SYMBOL.range} ${act.range} / ${SYMBOL.atk} ${act.atk ?? 0}${harm}`));
    }
    if (act.gain) {
      metrics.append(element('span', 'gain-val', `→ ${act.gain}`));
    }
    card.append(metrics);
    acts.append(card);
  }
  return [rows, acts];
}

function inheritOption(
  option: InheritOptionView,
  index: number,
  enabled: boolean,
  isActTransition: boolean,
  strings: (id: string) => string,
  onPick: () => void,
): HTMLElement {
  // 従者特性係数で基礎値から改善した値は、その値自体を強調して示す（[M-DATA-INSTANTIATE]・[M-INHERIT-MERGE]［UI要件］）。
  const improved = (key: string): string => (option.boosted.includes(key) ? ' boost' : '');
  const card = element('div', `inherit-card${enabled ? '' : ' disabled'}${option.planned ? ' planned' : ''}`);
  card.dataset.index = String(index);
  const head = element('div', 'inherit-head');
  const mark = systemMark(option.icon);
  if (mark !== null) {
    head.append(mark);
  }
  head.append(element('b', 'nm', option.label));
  if (option.uses !== null) {
    head.append(element('span', `uses num${improved('uses')}`, `${SYMBOL.remaining} ${option.uses}`));
  }
  card.append(head);

  const metrics = element('div', 'inherit-metrics num');
  if (option.steps !== null) {
    const flow = element('span', 'st-flow');
    flow.append(element('span', improved('step_thought').trim(), `${SYMBOL.stepThought}${option.steps.thought}`));
    flow.append(element('i', 'arrow', STEP_ARROW));
    flow.append(element('span', improved('step_startup').trim(), `${SYMBOL.stepStartup}${option.steps.startup}`));
    flow.append(element('i', 'arrow', STEP_ARROW));
    flow.append(element('span', improved('step_recovery').trim(), `${SYMBOL.stepRecovery}${option.steps.recovery}`));
    metrics.append(flow);
  }
  for (const cost of option.costs) {
    metrics.append(
      element('span', `cst cst-${cost.label.toLowerCase()}${improved(`cost_${cost.label.toLowerCase()}`)}`, formatCost(cost)),
    );
  }
  if (option.range !== null) {
    const range = element('span', 'rng');
    range.append(element('span', improved('range').trim(), `${SYMBOL.range} ${option.range}`));
    range.append(document.createTextNode(' / '));
    range.append(element('span', improved('atk').trim(), `${SYMBOL.atk} ${option.atk ?? 0}`));
    if (option.harm) {
      range.append(document.createTextNode(` → ${option.harm}`));
    }
    metrics.append(range);
  }
  if (option.gain) {
    metrics.append(element('span', 'gain-val', `→ ${option.gain}`)); // [M-UI-HUD]「得る気」
  }
  if (option.hpAdd !== null) {
    metrics.append(element('span', `hp-add${improved('hp_add')}`, `最大HP +${option.hpAdd}`));
  }
  card.append(metrics);

  const outcome = element('div', 'inherit-outcome');
  if (option.planned) {
    outcome.append(element('span', 'plan-mark', '予定'));
  }
  // [M-UI-INTERMISSION]「最大HP加算のカード」アクトの移行では続けて全回復するため、増えない旨を示さない。
  outcome.append(
    option.kind === 'MAX_HP' && !isActTransition ? element('span', 'kind no-heal', '今のHPは増えない') : element('span', 'kind', INHERIT_KIND_LABEL[option.kind]),
  );
  if (option.kind === 'MERGE') {
    // [M-INHERIT-MERGE]［UI要件］統合で何項目が改善するかを示す。0件はその旨を明示する。
    outcome.append(
      element(
        'span',
        option.improved.length === 0 ? 'improve none' : 'improve',
        option.improved.length === 0
          ? option.noImproveText
          : `（改善：${option.improved.map((key) => PARAM_LABEL[key] ?? (key === 'uses' ? '使用回数' : key)).join(' / ')}）`,
      ),
    );
  }
  // 係数の改善のうち、カードに値として現れない項目は名称を添えて示す。
  const hidden = option.boosted.filter((key) => !VISIBLE_IMPROVE_KEYS.includes(key));
  if (hidden.length > 0) {
    outcome.append(element('span', 'improve', `（他：${hidden.map((key) => PARAM_LABEL[key] ?? key).join(' / ')}）`));
  }
  card.append(outcome);

  if (enabled) {
    card.addEventListener('click', onPick);
  }
  return card;
}

// [M-PROG-SACRIFICE] 供犠の提示。全員の継承を終えた後、資質一覧に代えて左欄へ置く。
function sacrificeContent(
  view: IntermissionView,
  selected: PartySlotView | undefined,
  handlers: ScreenHandlers,
): HTMLElement {
  // [M-UI-INTERMISSION]「供犠を行えないとき」供犠は1回のインターミッションにつき1回まで。
  if (view.slots.every((slot) => !slot.canSacrifice)) {
    return element('p', 'notice sac-closed', 'この場で行えることは終わった。右上の「確定して進む」で先へ進む。');
  }
  const sac = element('div', 'sac');
  sac.append(element('h3', '', '⚠ 供犠（くぎ）'));
  sac.append(
    element('p', '', `同行従者1名を消滅させ、${view.hero.name}の現在HPを最新の最大HPまで全回復する。消滅した枠は幕が移るまで空き枠のままとなる。`),
  );
  if (view.isActTransition) {
    // [M-UI-INTERMISSION]「幕の変わり目の供犠」アクトの移行の全回復ボーナス（[M-PROG-REFILL]）を先に知らせる。
    sac.append(element('p', 'sac-free', `幕が移るとき、${view.hero.name}のHPは供犠をしなくても全回復する。`));
  } else {
    // [M-UI-INTERMISSION]「供犠で失う継承」
    const rest = view.slots.length - 1;
    const text = rest > 0 ? `戦いの後に継承できる者は、あと${rest}人になる。` : '戦いの後の継承ができなくなる。';
    sac.append(element('p', 'sac-loss', `この幕のあいだ、${text}`));
  }
  const rows = element('div', 'imrows');
  const hp = element('div', 'imrow');
  hp.append(element('span', 'k', '現在HP回復'));
  hp.append(element('span', 'v ch num', `${view.hero.hp} → ${view.hero.maxHp}`));
  rows.append(hp);
  const party = element('div', 'imrow');
  party.append(element('span', 'k', '同行従者数'));
  party.append(element('span', 'v ch num', `${view.slots.length} → ${Math.max(view.slots.length - 1, 0)}`));
  rows.append(party);
  sac.append(rows);
  sac.append(
    button(
      'sacbtn',
      selected === undefined ? '壇の従者を選ぶ' : `${selected.name}を捧げるか、決める`,
      () => (selected === undefined ? undefined : handlers.onSacrifice(selected.attendantId)),
      selected === undefined || !selected.canSacrifice,
    ),
  );
  return sac;
}

// [M-INHERIT-POOL] 継承の段。UIプロトタイプに倣い、見出し・目的表示・従者の壇・2欄の順に並べる。
const INHERIT_STATE_LABEL: Readonly<Record<PartySlotView['inheritState'], string>> = {
  UNUSED: '継承枠あり',
  SPENT: '継承済み',
  FORFEITED: '枠を失効',
};

// 従者の立ち絵（[S-LOOK-PRINCIPLE]）。実体が無ければプレースホルダの人形。
function attendantFigure(attendantId: string): HTMLElement {
  return figureNode('figure', figureUrl('ATTENDANT', attendantId));
}

// 壇に並ぶ従者1名の立ち絵。クリックで選択し、継承先・供犠の対象とする。
function partyMember(slot: PartySlotView, selected: boolean, handlers: ScreenHandlers): HTMLElement {
  const node = element('div', `pm${selected ? ' sel' : ''}`);
  node.dataset['attendantId'] = slot.attendantId; // 継承と供犠の演出（[M-UI-INTERMISSION]）が対象の立ち絵を引く
  node.append(idle(attendantFigure(slot.attendantId), slot.attendantId)); // [M-UI-SCREENS]［常の動き］「立ち姿の呼吸」
  node.addEventListener('click', () => handlers.onSelectAttendant(slot.attendantId));
  return node;
}

const FIELD_WIDTH = 1280; // 論理解像度の場の横幅

// [M-UI-SCREENS]［継承の場から従者の補充へのつなぎ］場の人物に、描き直しをまたいで同じ者と分かる鍵と x を持たせる（dom/field-glide.ts）。
function fieldKey(node: HTMLElement, key: string, x: number): void {
  node.dataset.fieldKey = key;
  node.dataset.fieldX = String(x);
}
const MASTER_CLEARANCE = 100; // [M-UI-INTERMISSION]「並び」「従者」セインの左右に従者を置かない幅（暫定値）
const INHERIT_PARTY_END = 700; // [M-UI-INTERMISSION]「並び」「従者」倒れた敵（x 800 以上）の手前（暫定値）
const TIGHT_PLATES_FROM = 4; // [M-UI-INTERMISSION]「名札」名札を細くする人数

// [M-UI-INTERMISSION]「並び」「従者」場の左端から倒れた敵の手前までの、セインの左右を除いた残りの幅に、従者を等間隔に置く x。
export function attendantXs(count: number, heroX: number): number[] {
  return spreadXs(count, 0, INHERIT_PARTY_END, [heroX]);
}

// 場の [from, to) の幅から、blocked の各中心の左右 MASTER_CLEARANCE を除いた残りの幅に、count 人を等間隔に置く x。
export function spreadXs(count: number, from: number, to: number, blockedCenters: readonly number[]): number[] {
  const blocked = blockedCenters
    .map((center) => [Math.max(from, center - MASTER_CLEARANCE), Math.min(to, center + MASTER_CLEARANCE)] as const)
    .filter(([start, end]) => start < end)
    .sort((left, right) => left[0] - right[0]);
  const free: (readonly [number, number])[] = [];
  let cursor = from;
  for (const [start, end] of blocked) {
    if (start > cursor) {
      free.push([cursor, start]);
    }
    cursor = Math.max(cursor, end);
  }
  if (cursor < to) {
    free.push([cursor, to]);
  }
  const total = free.reduce((sum, [start, end]) => sum + end - start, 0);
  return Array.from({ length: count }, (_, index) => {
    let offset = roundDiv(total * (2 * index + 1), 2 * count); // 残りの幅を等分した各枠の中心
    for (const [start, end] of free) {
      if (offset <= end - start) {
        return start + offset;
      }
      offset -= end - start;
    }
    return to;
  });
}

// [M-UI-INTERMISSION]「供犠した従者の場所」名と二つ名だけを沈めた字で残す。選べる対象にしない。
function lostPlate(place: LineupPlaceView): HTMLElement {
  const node = element('div', 'pm-lost');
  const name = element('div', 'pmn', place.name);
  if (place.epithet !== '') {
    name.append(element('span', 'pmt', `〈${place.epithet}〉`));
  }
  node.append(name);
  return node;
}

// [S-BG-INTERMISSION]「名札」場の下の帯に、立ち絵の真下へ置く名札。クリックで同じ従者を選ぶ。
function partyPlate(slot: PartySlotView, selected: boolean, handlers: ScreenHandlers): HTMLElement {
  const plate = element('div', `pmp${selected ? ' sel' : ''}`);
  plate.dataset['attendantId'] = slot.attendantId; // 取消の示し方（[M-REWIND-UNDO]「継承の場での示し方」）が名札を引く
  // 帯を低く保つため、名と二つ名を1行に収める。
  const name = element('div', 'pmn', slot.name);
  name.append(element('span', 'pmt', `〈${slot.epithet}〉`));
  plate.append(name);
  plate.append(
    slot.plannedLabel === null
      ? element('div', 'pms', INHERIT_STATE_LABEL[slot.inheritState])
      : element('div', 'pms planned', `予定：${slot.plannedLabel}`),
  );
  plate.addEventListener('click', () => handlers.onSelectAttendant(slot.attendantId));
  return plate;
}

export function renderIntermission(
  view: IntermissionView,
  strings: (id: string) => string,
  actionName: (classId: string) => string,
  handlers: ScreenHandlers,
): HTMLElement {
  const root = element('div', 'screen screen-intermission im');

  const head = element('div', 'imhead');
  head.append(element('h2', 'im-title', '継承・編成'));
  head.append(element('span', 'sub', `次は ${view.sceneNumber} ${view.sceneName}`));
  head.append(element('span', 'spacer'));
  head.append(button('rbtn util', '辞典', handlers.onOpenDictionary));
  head.append(button('rbtn util', '設定', handlers.onOpenConfig));
  // [M-UI-HUD]「回帰の数を示す画面」取消の隣に置く
  head.append(renderRewindCore(view.rewind));
  head.append(button('rbtn btn-undo', '⟲ 取消', handlers.onUndo));
  head.append(rollbackButton(handlers)); // [M-REWIND-ROLLBACK]「入口」
  head.append(button('primary', '確定して進む', handlers.onSettleIntermission, !view.canSettle));
  root.append(head);

  // [M-UI-OBJECTIVE] 目的表示。提示しない段でも行の高さを保つ。
  const objective = element('div', `objbar${view.objectiveStringId === null ? ' objbar-idle' : ''}`);
  objective.setAttribute('role', 'status');
  objective.textContent = view.objectiveStringId === null ? '' : strings(view.objectiveStringId);
  root.append(objective);

  // [S-BG-INTERMISSION]「寄りの燈」継承だけのインターミッションでは燈の数が動かないため、寄りの燈を置かない。
  const field = element('div', 'imfield');
  // [M-UI-INTERMISSION]「並び」セインと倒れた敵を決着の時点のマスに手前に置き、従者をセインの周りに集めてその奥に並べる。
  // 全員を盤面のマスターと同じ倍率で描く。
  const stage = element('div', 'imstage');
  stage.append(ambientSlot('FULL')); // [M-UI-SCREENS]［常の動き］背景の上、人物の後ろ
  const hero = element('div', 'im-hero');
  hero.style.left = `${view.heroX}px`;
  fieldKey(hero, 'HERO', view.heroX);
  hero.append(idle(figureNode('figure figure-im-hero', view.heroFigure), 'HERO'));
  // 立ち絵と名札は同じ x に置き、名札を立ち絵の真下に揃える。
  // 供犠した従者の場所も数え、残る従者を寄せない（「供犠した従者の場所」）。
  const xs = attendantXs(view.lineup.length, view.heroX);
  const party = element('div', 'party');
  const plates = element('div', `implates-party${view.lineup.length >= TIGHT_PLATES_FROM ? ' tight' : ''}`);
  view.lineup.forEach((place, index) => {
    const slot = view.slots.find((entry) => entry.attendantId === place.attendantId);
    if (slot === undefined) {
      const lost = lostPlate(place);
      lost.style.left = `${xs[index] ?? 0}px`;
      plates.append(lost);
      return;
    }
    const selected = slot.attendantId === view.selectedAttendantId;
    const member = partyMember(slot, selected, handlers);
    const plate = partyPlate(slot, selected, handlers);
    member.style.left = `${xs[index] ?? 0}px`;
    plate.style.left = `${xs[index] ?? 0}px`;
    fieldKey(member, slot.attendantId, xs[index] ?? 0);
    party.append(member);
    plates.append(plate);
  });
  if (view.noAttendant) {
    // [M-PROG-NOATTENDANT] 同行従者0人では継承・供犠を行えない。
    plates.append(element('div', 'pm-empty', strings('STR_LOCK_NO_ATTENDANT')));
  }
  stage.append(party);
  stage.append(hero);
  // [M-UI-INTERMISSION]「倒れた敵」背景の一部として置き、選べる対象にはしない。
  const foe = element('div', 'im-fallen-foe');
  foe.style.left = `${view.foeX}px`;
  if (view.fallenFoe !== null) {
    foe.append(figureNode('figure figure-fallen-foe', view.fallenFoe));
  }
  stage.append(foe);
  field.append(stage);
  root.append(field);
  const plateBand = element('div', 'implates');
  plateBand.append(plates);
  root.append(plateBand);

  const grid = element('div', 'imgrid');
  const selected = view.slots.find((slot) => slot.attendantId === view.selectedAttendantId);

  // [M-INHERIT-POOL] [M-PROG-SACRIFICE] 左欄は継承の段では資質一覧、全員の継承を終えた後は供犠とする。
  const leftColumn = element('div', 'imcol');
  const pool = view.inheritDone ? null : element('div', 'pool');
  if (pool !== null) {
    leftColumn.dataset.scrollKeep = `POOL:${view.sceneNumber}`; // [M-UI-SCROLL]「継承の一覧の位置」
  }
  if (pool === null) {
    leftColumn.append(sacrificeContent(view, selected, handlers));
  } else {
    // [M-INHERIT-POOL]［継承の予定とまとめての確定］予定を選んだ後、全員分を1回で確定する。
    const planBar = element('div', 'plan-bar');
    planBar.append(
      element('h3', '', selected === undefined ? '継承できる資質' : `継承できる資質 ─ ${selected.name}を介して受け継ぐ場合`),
    );
    if (view.planTotal > 0) {
      planBar.append(
        button(
          'primary plan-commit',
          view.planTotal === 1 ? '継承する' : `継承する（${view.planCount} / ${view.planTotal}人）`,
          handlers.onCommitInherit,
          view.planCount === 0,
        ),
      );
    }
    leftColumn.append(planBar);
    const canInheritNow = selected !== undefined && selected.inheritState === 'UNUSED';
    view.pool.forEach((option, index) => {
      pool.append(
        inheritOption(option, index, canInheritNow, view.isActTransition, strings, () =>
          selected === undefined ? undefined : handlers.onPlanInherit(selected.attendantId, option.target),
        ),
      );
    });
    if (view.pool.length === 0) {
      pool.append(element('p', 'notice', selected?.inheritState === 'SPENT' ? 'この従者は継承を終えている' : '継承できる資質がない'));
    }
    leftColumn.append(pool);
  }
  // [M-UI-INTERMISSION]「資質の詳細」「説明の帯」乗せている手の名と効果の説明。
  const detailBand = element('div', 'im-detail');
  const detailName = element('b', 'im-detail-name');
  const detailText = element('span', 'im-detail-text', DETAIL_HINT);
  detailBand.append(detailName, detailText);
  if (pool !== null) {
    detailBand.append(element('div', 'pool-more'));
    leftColumn.addEventListener('scroll', () => syncPoolMore(leftColumn));
  }
  leftColumn.append(detailBand);
  const showDetail = (name: string | null, text: string | null | undefined): void => {
    detailName.textContent = name ?? '';
    detailText.textContent = name === null ? DETAIL_HINT : (text ?? '（説明なし）');
    detailBand.className = name === null ? 'im-detail' : 'im-detail shown';
  };
  grid.append(leftColumn);

  const heroColumn = element('div', 'imcol');
  const heroTitle = view.planCount === 0 ? `${view.hero.name}の現状` : `${view.hero.name} ─ 予定をすべて受け継いだ後`;
  const heroHead = element('h3', '', heroTitle);
  heroColumn.append(heroHead);
  const heroBody = element('div', 'hero-body');
  heroColumn.append(heroBody);
  heroBody.append(...heroBodyContent(view.hero, view.heroChanged, view));

  if (view.noticeText !== '') {
    heroColumn.append(element('p', 'notice', view.noticeText));
  }
  grid.append(heroColumn);
  root.append(grid);

  // [M-INHERIT-MERGE]［UI要件］資質に注目している間、右欄を受け継いだ後の姿へ差し替える。
  // 要素の入れ替えに影響されないよう、ポインタの位置から注目を決める。
  let focusedLabel: string | null = null;
  const showHero = (option: InheritOptionView | null): void => {
    const label = option?.label ?? null;
    if (label === focusedLabel) {
      return;
    }
    focusedLabel = label;
    heroHead.textContent = option === null ? heroTitle : `${view.hero.name} ─ ${option.label}を受け継いだ後`;
    heroBody.replaceChildren(
      ...(option === null
        ? heroBodyContent(view.hero, view.heroChanged, view)
        : heroBodyContent(option.heroAfter, option.changedInstanceId === null ? [] : [option.changedInstanceId], view)),
    );
  };
  pool?.addEventListener('mousemove', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.inherit-card') : null;
    const index = target instanceof HTMLElement ? Number(target.dataset.index ?? '-1') : -1;
    const option = view.pool[index] ?? null;
    showHero(option);
    showDetail(option?.label ?? null, option?.detail);
  });
  pool?.addEventListener('mouseleave', () => {
    showHero(null);
    showDetail(null, null);
  });
  // 右欄の所持アクション：統合先の今の手と受け継ぐ手を見比べられるよう、同じ帯に説明を出す。
  heroBody.addEventListener('mousemove', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.hero-act') : null;
    const id = target instanceof HTMLElement ? (target.dataset.instanceId ?? null) : null;
    const act = view.hero.acts.find((candidate) => candidate.instanceId === id) ?? null;
    showDetail(act?.name ?? null, act?.detail);
  });
  heroBody.addEventListener('mouseleave', () => showDetail(null, null));
  return root;
}

// 壇に並ぶ1人分。状態（継続・空き枠・候補・迎え入れた）だけを担い、係数はカードが持つ。
// 補充候補1名分のカード。迎え入れ済みは選択中として示し、押せなくする。
function refillCandidate(candidate: RefillCandidateView, enabled: boolean, onPick: () => void): HTMLElement {
  const card = button(`cand${candidate.joined ? ' picked' : ''}`, '', onPick, candidate.joined || !enabled);
  card.textContent = '';
  card.dataset.attendant = candidate.attendantId;
  card.append(element('span', 'mk', candidate.joined ? '迎え入れた' : ''));
  card.append(element('div', 'nm', candidate.name));
  card.append(element('div', 'ttl', `〈${candidate.epithet}〉`));
  const strengths = element('div', 'cf');
  for (const strength of candidate.strengths) {
    strengths.append(element('span', 'cgain', strength));
  }
  card.append(strengths);
  return card;
}

// [M-PROG-REFILL] アクト移行の段。UIプロトタイプに倣い、見出し・壇・（移行の決済／補充候補）の順に並べる。
// lantern は補充の画面に寄りで置く燈（[S-BG-INTERMISSION]「寄りの燈」）。迎え入れるたびにステートから描き直す。
// [M-UI-INTERMISSION]「従者の補充の場」場の左の側（同行する者）と右の側（補充の候補）の範囲。間に寄りの燈を置く。
const REFILL_PARTY_END = 560;
const REFILL_POOL_START = 720;

export interface RefillStage {
  readonly heroX: number; // 継承の場と同じセインの位置（[M-UI-INTERMISSION]「セインと倒れた敵の位置」）
  readonly heroFigure: string | null;
  readonly rewind: RewindIndicator;
}

// [S-ACT-TITLECARD]「プレイヤーに示す呼び名」アクトを「第一幕」のように漢数字の幕で呼ぶ。
function actName(act: number): string {
  return `第${'〇一二三四五六七八九'[act] ?? String(act)}幕`;
}

export function renderRefill(view: RefillView, stageView: RefillStage, handlers: ScreenHandlers, lantern: LanternView): HTMLElement {
  const root = element('div', 'screen screen-refill rf');

  const head = element('div', 'imhead');
  head.append(element('h2', 'im-title', '従者の補充'));
  head.append(element('span', 'sub', `${actName(view.fromAct)}を越えて ─ ${actName(view.toAct)}へ新たに同行する従者を選ぶ。`));
  head.append(element('span', 'spacer'));
  head.append(button('rbtn util', '辞典', handlers.onOpenDictionary));
  head.append(button('rbtn util', '設定', handlers.onOpenConfig));
  head.append(renderRewindCore(stageView.rewind));
  head.append(button('rbtn btn-undo', '⟲ 取消', handlers.onUndo));
  head.append(rollbackButton(handlers)); // [M-REWIND-ROLLBACK]「入口」
  head.append(button('primary', '補充を確定して進む', handlers.onSettleIntermission, !view.canSettle));
  root.append(head);
  root.append(element('div', 'objbar objbar-idle')); // 継承の場と同じ高さの帯を保つ（[S-BG-INTERMISSION]「画面の上の位置」）

  // [M-UI-INTERMISSION]「従者の補充の場」継承の場と同じ背景・高さ・倍率で、セインを同じ位置に置き、
  // 左の側に同行する者（生き残り・迎え入れた者・空いた遺芯の枠）、右の側に補充の候補を並べる。操作の正はカード側にある。
  const field = element('div', 'imfield refill-field');
  field.append(renderLantern(lantern)); // 燈は背景に描き込まず、人物の後ろの層として重ねる
  const stage = element('div', 'imstage');
  stage.append(ambientSlot('FULL')); // [M-UI-SCREENS]［常の動き］
  const hero = element('div', 'im-hero');
  hero.style.left = `${stageView.heroX}px`;
  fieldKey(hero, 'HERO', stageView.heroX);
  hero.append(idle(figureNode('figure figure-im-hero', stageView.heroFigure), 'HERO'));
  const party = element('div', 'party');
  const plates = element('div', 'implates-party');
  const joined = view.pool.filter((candidate) => candidate.joined);
  const waiting = view.pool.filter((candidate) => !candidate.joined);
  const members: { kind: string; label: string; tag: string; attendantId?: string }[] = [
    ...view.survivors.map((survivor) => ({ kind: 'alive', label: survivor.name, tag: '継続', attendantId: survivor.attendantId })),
    ...joined.map((candidate) => ({ kind: 'alive picked', label: candidate.name, tag: '迎え入れた', attendantId: candidate.attendantId })),
    ...Array.from({ length: view.remainCount }, () => ({ kind: 'slot', label: '遺芯（空）', tag: '未装填' })),
  ];
  const place = (member: { kind: string; label: string; tag: string; attendantId?: string }, x: number, slotIndex: number): void => {
    const node = element('div', `pm rfig ${member.kind}`);
    node.style.left = `${x}px`;
    const plate = element('div', `pmp rfig-plate ${member.kind}`);
    plate.style.left = `${x}px`;
    plate.append(element('div', 'pmn', member.label));
    plate.append(element('div', 'pms', member.tag));
    if (member.attendantId === undefined) {
      node.append(element('div', 'rf-core')); // 空いた遺芯の枠：人物を描かず足元の淡い光で示す
      fieldKey(node, `SLOT_${slotIndex}`, x);
    } else {
      node.dataset.attendant = member.attendantId;
      plate.dataset.attendant = member.attendantId;
      node.append(member.kind === 'dead' ? attendantFigure(member.attendantId) : idle(attendantFigure(member.attendantId), member.attendantId));
      fieldKey(node, member.attendantId, x);
    }
    party.append(node);
    plates.append(plate);
  };
  const partyXs = spreadXs(members.length, 0, REFILL_PARTY_END, [stageView.heroX]);
  let slotIndex = 0;
  members.forEach((member, index) => {
    place(member, partyXs[index] ?? 0, member.attendantId === undefined ? slotIndex++ : -1);
  });
  const poolXs = spreadXs(waiting.length, REFILL_POOL_START, FIELD_WIDTH, []);
  waiting.forEach((candidate, index) => {
    place({ kind: 'dead', label: candidate.name, tag: view.remainCount > 0 ? '戦死・魂を迎えられる' : '戦死', attendantId: candidate.attendantId }, poolXs[index] ?? 0, -1);
  });
  stage.append(party);
  stage.append(hero);
  field.append(stage);
  root.append(field);
  const plateBand = element('div', 'implates');
  plateBand.append(plates);
  root.append(plateBand);

  const grid2 = element('div', 'refill-body');
  const side = element('div', 'refill-side');
  side.append(element('h3', 'refill-h3', '移行の決済'));
  const rows = element('div', 'refill-rows');
  const row = (key: string, value: string, change: boolean): void => {
    const line = element('div', 'refill-row');
    line.append(element('span', 'k', key));
    line.append(element('span', `v num${change ? ' ch' : ''}`, value));
    rows.append(line);
  };
  row('移行', `${actName(view.fromAct)} → ${actName(view.toAct)}`, true);
  row('従者定員', `${view.capacityBefore} → ${view.capacityAfter}`, true);
  row('継続する生存従者', `${view.survivors.length} 名`, false);
  row('従者の補充', view.remainCount > 0 ? `あと${view.remainCount}人迎えられる` : view.slotCount > 0 ? '迎え終えた' : '空いた枠は無い', view.slotCount > 0);
  row('全回復ボーナス', `${view.heroHpBefore} → ${view.heroHpAfter}`, true);
  row('遺芯に迎えた従者', `${view.enshrinedBefore} → ${view.enshrinedAfter}`, false);
  side.append(rows);

  side.append(element('h3', 'refill-h3', '継続する生存従者'));
  if (view.survivors.length === 0) {
    // [M-PROG-NOATTENDANT] 同行従者0人でも移行は成立する。
    side.append(element('p', 'notice', '継続する生存従者はいない'));
  }
  for (const survivor of view.survivors) {
    const line = element('div', 'survivor');
    line.append(element('span', 'nm', `${survivor.name}〈${survivor.epithet}〉`));
    line.append(element('span', 'tag', '継続'));
    side.append(line);
  }
  // 補充可能数を残したまま決済へ進もうとしていることを、先に知らせる。
  if (view.shortText !== '') {
    side.append(element('p', 'notice', view.shortText));
  }
  if (view.noticeText !== '') {
    side.append(element('p', 'notice', view.noticeText));
  }
  grid2.append(side);

  const main = element('div', 'refill-main');
  main.append(element('h3', 'refill-h3', '補充候補プール'));
  const grid = element('div', 'cand-grid');
  for (const candidate of view.pool) {
    grid.append(refillCandidate(candidate, view.remainCount > 0, () => handlers.onRefill(candidate.attendantId)));
  }
  if (view.pool.length === 0) {
    grid.append(element('p', 'notice', '補充候補は存在しない'));
  }
  main.append(grid);
  grid2.append(main);
  root.append(grid2);

  // 場とカードの相互強調（[M-UI-HUD]［注目の連動］と同じ手法）。場は装飾であり、操作の正はカードにある。
  const highlight = (attendantId: string | null): void => {
    for (const node of root.querySelectorAll('.rfig, .rfig-plate, .cand')) {
      const own = node instanceof HTMLElement ? (node.dataset.attendant ?? null) : null;
      node.classList.toggle('hl', attendantId !== null && own === attendantId);
    }
  };
  root.addEventListener('mousemove', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.cand, .rfig, .rfig-plate') : null;
    highlight(target instanceof HTMLElement ? (target.dataset.attendant ?? null) : null);
  });
  root.addEventListener('mouseleave', () => highlight(null));
  return root;
}

export function renderEnding(handlers: ScreenHandlers): HTMLElement {
  // [M-END-SEQUENCE]・[S-EPILOGUE] の演出は脚本マスタの投入後に接続する。
  const root = screenRoot('ending', 'エンディング');
  root.prepend(ambientSlot('SPARKS')); // [M-UI-SCREENS]［常の動き］
  root.append(element('p', 'notice', '［エンディング演出は脚本マスタの投入後に接続する］'));
  root.append(overlayBar(handlers));
  return root;
}

// ── 重畳する要素 ──

// [M-UI-SCREENS]［重畳する要素］「枠の構成」見出し・中身・ボタンの順に並べ、中身だけを動かす。
function overlayFrame(kind: string, title: string, body: readonly HTMLElement[], actions: readonly HTMLElement[], head: readonly HTMLElement[] = []): HTMLElement {
  const root = element('div', `overlay overlay-${kind}`);
  root.append(...head, element('h2', 'overlay-title', title));
  const content = element('div', 'overlay-body');
  content.append(...body);
  const foot = element('div', 'overlay-actions');
  foot.append(...actions);
  root.append(content, foot);
  return root;
}

const TEXT_SPEEDS: readonly TextSpeed[] = ['SLOW', 'NORMAL', 'FAST', 'INSTANT'];

// [M-UI-CONFIG]［選択肢の表示名］列挙値の識別子を画面に出さない。
const TEXT_SPEED_LABELS: Readonly<Record<TextSpeed, string>> = { SLOW: '遅い', NORMAL: '普通', FAST: '速い', INSTANT: '瞬時' };
const WATCH_DEFAULT_LABELS: Readonly<Record<WatchDefaultMode, string>> = {
  BY_SYSTEM: '既定の条件',
  ALL_OFF: 'すべて切る',
  ALL_ON: 'すべて入れる',
};
const SIMPLIFY_LABELS: Readonly<Record<'OFF' | 'ON', string>> = { OFF: 'しない', ON: 'する' };

// [M-UI-CONFIG] 表示・音響設定。端末ローカル設定であり、セーブデータに含めない。
// [M-DATA-HELPMASTER] 解説の初出自動提示。読み終えたら閉じ、次の1件へ進む。
export function renderFirstSightOverlay(
  help: { readonly title: string; readonly body: string; readonly leadText: string },
  handlers: ScreenHandlers,
): HTMLElement {
  return overlayFrame(
    'first-sight',
    help.title,
    [element('p', 'help-body', help.body)],
    [button('primary', '読み終えた', handlers.onCloseOverlay)],
    [element('p', 'first-sight-lead', help.leadText)],
  );
}

export function renderConfigOverlay(config: DisplayConfig, handlers: ScreenHandlers): HTMLElement {
  const rows: HTMLElement[] = [];
  // つまみを引く間は枠を描き直さない（描き直すと、つかんでいるつまみが失われる）。以後の変更は最新の値に重ねる。
  let latest = config;

  const volume = (label: string, value: number, apply: (next: number) => DisplayConfig): HTMLElement => {
    const row = element('div', 'config-row');
    row.append(element('span', 'config-label', label));
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.value = String(value);
    const shown = element('span', 'config-value num', String(value));
    input.addEventListener('input', () => {
      latest = apply(Number(input.value));
      shown.textContent = input.value;
      handlers.onConfigChange(latest, false);
    });
    row.append(input, shown);
    return row;
  };
  rows.push(volume('BGM音量', config.bgmVolume, (next) => ({ ...latest, bgmVolume: next })));
  rows.push(volume('SE音量', config.seVolume, (next) => ({ ...latest, seVolume: next })));

  const choice = <T extends string>(
    label: string,
    values: readonly T[],
    labels: Readonly<Record<T, string>>,
    current: T,
    apply: (next: T) => DisplayConfig,
  ): HTMLElement => {
    const row = element('div', 'config-row');
    row.append(element('span', 'config-label', label));
    for (const value of values) {
      row.append(button(`config-choice${value === current ? ' config-on' : ''}`, labels[value], () => handlers.onConfigChange(apply(value))));
    }
    return row;
  };
  rows.push(choice('バトル再生速度の既定', PLAYBACK_SPEEDS, PLAYBACK_SPEED_LABELS, config.defaultPlaybackSpeed, (next) => ({ ...latest, defaultPlaybackSpeed: next })));
  rows.push(choice('テキスト送り速度', TEXT_SPEEDS, TEXT_SPEED_LABELS, config.textSpeed, (next) => ({ ...latest, textSpeed: next })));

  rows.push(
    choice('演出の簡略化', ['OFF', 'ON'] as const, SIMPLIFY_LABELS, config.simplifyEffects ? 'ON' : 'OFF', (next) => ({
      ...latest,
      simplifyEffects: next === 'ON',
    })),
  );

  // [M-UI-CONFIG]「監視トグルの既定」BY_SYSTEM は系統別の既定（[M-UI-WATCH]［既定の監視条件］）。
  rows.push(
    choice('監視トグルの既定', WATCH_DEFAULT_MODES, WATCH_DEFAULT_LABELS, config.watchDefault, (next) => ({ ...latest, watchDefault: next })),
  );

  return overlayFrame('config', '設定', rows, [button('primary', '閉じる', handlers.onCloseOverlay)]);
}

// [M-DATA-HELPMASTER]［随時参照］辞典。随時参照は既読状態を書き換えない。
export function renderDictionaryOverlay(
  entries: readonly DictionaryEntry[],
  resolve: (helpId: string) => { readonly title: string; readonly body: string },
  categoryLabel: (category: HelpMasterRecord['category']) => string,
  handlers: ScreenHandlers,
): HTMLElement {
  const items: HTMLElement[] = [];
  const headings: HTMLElement[] = [];
  let current: HelpMasterRecord['category'] | null = null;
  for (const entry of entries) {
    if (entry.category !== current) {
      current = entry.category;
      const heading = element('h3', 'dict-category', categoryLabel(entry.category));
      headings.push(heading);
      items.push(heading);
    }
    const resolved = resolve(entry.helpId);
    const item = element('div', 'dict-entry');
    item.append(element('div', 'dict-title', resolved.title));
    item.append(element('div', 'dict-body', resolved.body));
    items.push(item);
  }
  const root = overlayFrame('dictionary', '辞典', items, [button('primary', '閉じる', handlers.onCloseOverlay)]);
  // 「辞典の分類」押すとその分類の先頭へ移る。
  const nav = element('div', 'dict-nav');
  const body = root.querySelector<HTMLElement>('.overlay-body');
  for (const heading of headings) {
    nav.append(
      button('config-choice', heading.textContent ?? '', () => {
        if (body !== null) {
          body.scrollTop = heading.offsetTop;
        }
      }),
    );
  }
  body?.before(nav);
  return root;
}

// [M-REWIND-ROLLBACK]［過去インターミッションへのロールバック］復帰先の選択。
// 復帰先より後のインターミッションのスナップショットは破棄される（[M-STATE-IMSNAPSHOT]）。
export const FIRST_BATTLE_ORDER = 0; // 「最初のバトルへのロールバック」を表す order

export interface RollbackTarget {
  readonly order: number;
  readonly sceneNumber: string;
  readonly sceneName: string;
}

export function renderRollbackOverlay(targets: readonly RollbackTarget[], strings: (id: string) => string, handlers: ScreenHandlers): HTMLElement {
  const rows =
    targets.length === 0
      ? [element('p', 'notice', strings('STR_ROLLBACK_EMPTY'))]
      : targets.map((target) =>
          button('rollback-target', `${target.sceneNumber} ${target.sceneName} の${target.order === FIRST_BATTLE_ORDER ? '始まり' : '前'}へ`, () => handlers.onRollbackIntermission(target.order)),
        );
  return overlayFrame('rollback', '再走（編成・継承）', rows, [button('menu', '閉じる', handlers.onCloseOverlay)]);
}

// [M-REWIND-UNDO]「戻る時点を選ぶ」指示した手を新しい順に並べ、選んだ手の直前へ戻す。
export function renderUndoPointsOverlay(points: readonly UndoPointView[], handlers: ScreenHandlers): HTMLElement {
  const rows = points.map((point) => {
    const row = button('rollback-target undo-point', '', () => handlers.onUndoTo(point.index));
    row.append(
      element('span', 'up-step num', `歩 ${point.step}`),
      element('span', 'up-act', `${point.unitName}「${point.actionName}」の前`),
      element('span', 'up-hp num', point.hp.map((entry) => `${entry.name} HP ${entry.value} / ${entry.max}`).join('　')),
    );
    return row;
  });
  return overlayFrame('undo-points', '戻る時点を選ぶ', rows, [button('menu', '閉じる', handlers.onCloseOverlay)]);
}

export interface ConfirmDialog {
  readonly headText: string;
  readonly bodyText: string;
  readonly rows: readonly string[]; // ［複数対象の提示］見出し＋行の反復
  readonly lowHp: HeroView | null; // [M-UI-INTERMISSION]「確認でのHPの提示」少ないHPのまま次の戦いへ進むときの主人公
  readonly buttonText: string;
  readonly onConfirm: () => void;
  readonly afterScript: boolean; // 脚本に続けて開いた確認（[M-UI-SCREENS]「脚本に続く確認」）
}

function lowHpNotice(hero: HeroView): HTMLElement {
  const box = element('div', 'confirm-hp');
  const line = element('div', 'confirm-hp-line');
  line.append(element('span', 'k', SYMBOL.hp), hpBar(hero), element('span', 'v num', `${hero.hp} / ${hero.maxHp}`));
  box.append(line);
  const unpayable = hero.acts.filter((act) => unpayableHpOf(hero, act) > 0);
  if (unpayable.length > 0) {
    const row = element('div', 'confirm-hp-acts');
    row.append(element('span', 'k', 'HPが足りない手'));
    for (const act of unpayable) {
      const item = element('span', 'act', act.name);
      item.append(element('span', 'cst cst-short num', formatCost({ label: 'HP', value: unpayableHpOf(hero, act) })));
      row.append(item);
    }
    box.append(row);
  }
  if (cannotGather(hero)) {
    box.append(element('p', 'confirm-hp-dry', 'PPを得る手が、ひとつも使えない'));
  }
  return box;
}

// 継承枠の失効の確認（行を持つ）では、失効を告げるボタンの文を残す（「確認でのHPの提示」）。
export function renderConfirmOverlay(dialog: ConfirmDialog, handlers: ScreenHandlers): HTMLElement {
  return overlayFrame(
    'confirm',
    dialog.headText,
    [
      element('p', 'confirm-body', dialog.bodyText),
      ...dialog.rows.map((row) => element('p', 'confirm-row', row)),
      ...(dialog.lowHp === null ? [] : [lowHpNotice(dialog.lowHp)]),
    ],
    [button('menu', 'やめる', handlers.onCloseOverlay), button('primary', dialog.lowHp === null || dialog.rows.length > 0 ? dialog.buttonText : `HP ${dialog.lowHp.hp} のまま向かう`, dialog.onConfirm)],
  );
}
