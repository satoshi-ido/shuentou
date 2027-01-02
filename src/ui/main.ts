import { createCreatureFactory } from '../engine/creature.js';
// UI のエントリ。論理解像度のステージを表示領域へ合わせ、入力はマウスのみを扱う（[M-UI-VIEWPORT]）。
// 画面は [M-UI-SCREENS] に従い phase から定まり、バトルは探索ワーカー（[I-ENV-WORKER]）と
// 再生ループ（[M-UI-PLAYBACK]）の上で進行する。

import { ACTION_MASTERS } from '../data/generated/action-masters.js';
import { ECHO_MASTERS } from '../data/generated/echo-masters.js';
import { ASSET_MASTERS } from '../data/generated/asset-masters.js';
import { ATTENDANT_MASTERS } from '../data/generated/attendant-masters.js';
import { BREAKERS } from '../data/generated/breaker-masters.js';
import { BOOK_MASTERS } from '../data/generated/book-masters.js';
import { CREATURE_MASTERS } from '../data/generated/creature-masters.js';
import { ENEMY_MASTERS } from '../data/generated/enemy-masters.js';
import { HELP_MASTERS } from '../data/generated/help-masters.js';
import { HERO_INIT_ACTIONS, HERO_INIT_UNIT, HERO_INIT_USES } from '../data/generated/hero-init.js';
import { SCENE_MASTERS } from '../data/generated/scene-masters.js';
import { SCRIPT_MASTERS } from '../data/generated/script-masters.js';
import { STRING_MASTERS } from '../data/generated/string-masters.js';
import type {
  ActionMasterRecord,
  AssetMasterRecord,
  StagedFigure,
  AssetPose,
  AssetPosePhase,
  EnemyMasterRecord,
  HelpMasterRecord,
  SceneMasterRecord,
  ScriptDirective,
  ScriptMasterRecord,
} from '../data/types.js';
import { instruct, resumeBattle, resumeTime, setWatch, startBattle, type AdvanceOptions, type BattleResult } from '../engine/game/battle.js';
import {
  confirmInherits,
  confirmRefill,
  confirmSacrifice,
  enterTransition,
  openSacrificeConfirm,
  settleIntermission,
} from '../engine/game/intermission.js';
import { canRollbackToFirst, canUndo, rollbackBattle, rollbackIntermission, rollbackOrders, instructPoints, rollbackToFirst, undo, undoTo } from '../engine/game/rewind.js';
import { loadGame, newGameSession, peekSave } from '../engine/game/save.js';
import { autosave, type GameContext, type GameSession } from '../engine/game/session.js';
import { executableActions, isAwaitable, isLifePayable, lifePayTakesEffect } from '../engine/decision.js';
import { inheritPool, previewInherit, type InheritPick, type InheritTarget } from '../engine/progress/inherit.js';
import { canEnterTransition, canSettleIntermission, forfeitingSlots } from '../engine/progress/refill.js';
import { canSacrifice } from '../engine/progress/sacrifice.js';
import type { GameMasters } from '../engine/run/masters.js';
import type { BattleCue } from '../engine/cue.js';
import { conditionReader, evaluateCondition } from '../engine/script/condition.js';
import { scriptById, scriptsAt } from '../engine/script/select.js';
import type { ActionInstance, BattleState, SysFlags, Unit, WatchKind } from '../engine/types.js';
import type { RunState } from '../engine/run/state.js';
import type { AwaitedAction } from '../engine/game/advance.js';
import { interrupterOf } from '../engine/watch.js';
import { placeholderHue } from './assets/placeholder.js';
import { assetUrl, assetUrlById, frameCount, pickAsset, swordArts, type AssetCondition, type StancePose } from './assets/resolve.js';
import { AmbientLayer, stopIdle } from './dom/ambient.js';
import { preloadFigures, setFigureLookup, setFigureSource } from './dom/art.js';
import { reviewRows, type ReviewStep } from './dev/scenario-review.js';
import { sceneEntries, sceneJumpData, sceneSelectEnabled } from './dev/scene-select.js';
import { lanternView } from './view/lantern-view.js';
import { AiDecisionClient } from './ai-client.js';
import { captureListeners, materialize, morph } from './dom/morph.js';
import { REWIND_FLIGHT_MS, takeRewindFlight, type RewindIndicator } from './dom/rewind-core.js';
import { glideField } from './dom/field-glide.js';
import { createAiWorkerPort } from './ai-worker-port.js';
import { ClickGuard, PointerStillGuard } from './click-guard.js';
import { loadConfig, saveConfig, type DisplayConfig, type PlaybackSpeed } from './config.js';
import { isBlank, resumeMarkNode, renderBattleScreen, resetActionListScroll, showFallenPlates, showVictoryText, type BattleScreenHandlers, type DefeatView } from './dom/battle-screen.js';
import { renderScriptScreen, type ScriptFigure } from './dom/script-screen.js';
import { EffectLayer, type HitStyle } from './dom/effects.js';
import { GuideLayer } from './dom/guide.js';
import { UndoFx } from './dom/undo-fx.js';
import { changedValues, InstructedLog, intermissionUndoOf, undoPointsOf, type UndoPointView } from './view/undo-view.js';
import { guideOf, GUIDE_SCENE, loadGuide, saveGuide, spendsPp, PASS_SHOWS, type Guide, type GuideSkill } from './view/guide.js';
import { type DownedFigure, FigureMotion } from './dom/figure-motion.js';
import { ForecastTurns } from './dom/forecast-turns.js';
import { ValueChanges } from './dom/value-change.js';
import {
  FALL_MS,
  isHeavy,
  isRush,
  isSpecialClass,
  isUnstruck,
  poseOfAction,
  poseOfFlags,
  progressOf,
  ROOT_COUNTER_ID,
  ROOT_MARTIAL_ID,
  stancePoseOf,
} from './view/figure-motion.js';
import { WebAudioDriver, type AudioCue, type AudioDriver, type BgmHush, type EnsembleOptions, type MonoPart } from './audio/driver.js';
import { CHORDAL, CHORD_RELEASE_SEC, CORRECTION, MONOPHONIC, rateOfCents, readGains, readScore, scaleOfScene, SCENE_SCORES, STAND_IN, VOICE_LEVEL, VOICES, type Score } from './audio/ensemble.js';
import { bgmAssetOf, globalAssetOf, seAssetOf, type UnstruckSound } from './audio/cues.js';
import {
  renderConfigOverlay,
  renderConfirmOverlay,
  renderDictionaryOverlay,
  renderEnding,
  renderFirstSightOverlay,
  renderIntermission,
  renderPreBattle,
  renderRefill,
  FIRST_BATTLE_ORDER,
  renderRollbackOverlay,
  renderUndoPointsOverlay,
  renderSceneSelectOverlay,
  renderScenarioReviewOverlay,
  renderTitle,
  type ConfirmDialog,
  type RollbackTarget,
  type ScreenHandlers,
  syncPoolMore,
} from './dom/screens.js';
import { AWAKE_HOLD_MS, playInherit, playReturn, playSacrifice } from './dom/intermission-fx.js';
import { PARAM_LABEL } from './format.js';
import { PlaybackLoop, stepsPerFrame } from './playback.js';
import { BattleCueTracker } from './script-cues.js';
import { DRAW_SOUND, drawFigureAt, FRAME_CAP_MS, SHEATHE_SOUND, sheatheFigureAt, type SwordSound } from './sword-motion.js';
import { ScriptPlayer, type ScriptSegment } from './script-player.js';
import { changedRows, nextUnplanned, plannedPicks, projectPicks, sameTarget } from './view/inherit-plan.js';
import { actLineup, heroView, inheritOptions, refillView } from './view/intermission-view.js';
import { createStringTable, resolveHelp, type BundleValues } from './text.js';
import { HeldActionOrder } from './view/sort.js';
import { buildBattleView, focusPreview, type BattleView, type UnitNaming } from './view/battle-view.js';
import { pauseReasonText, unitBundleOf } from './view/pause-text.js';
import {
  attendantEpithet,
  attendantName,
  dictionaryEntries,
  firstSightHelps,
  objectiveStringId,
  sceneNumberOf,
  screenOf,
  titleView,
  isLowHp,
  type HeroView,
  type OverlayKind,
} from './view/screen-view.js';
import { applyViewport } from './viewport.js';

const SAVE_KEY = 'shuentou.save';
const CATEGORY_LABEL: Readonly<Record<HelpMasterRecord['category'], string>> = {
  RESOURCE: 'リソース',
  STEP: '歩',
  ACTION: 'アクション',
  PROGRESS: '進行',
  UI: '操作',
};

const viewport = document.getElementById('viewport');
const stage = document.getElementById('stage');
if (viewport === null || stage === null) {
  throw new Error('ステージ要素が見つからない');
}
const stageElement = stage;

const fit = (): void => applyViewport(stageElement, viewport.clientWidth, viewport.clientHeight);
window.addEventListener('resize', fit);
fit();
// 右クリックは取り消し・1階層の遡行に割り当てるため、既定のコンテキストメニューを抑止する。
stageElement.addEventListener('contextmenu', (event) => event.preventDefault());

const actions: Readonly<Record<string, ActionMasterRecord>> = ACTION_MASTERS;
const enemies: Readonly<Record<string, EnemyMasterRecord>> = ENEMY_MASTERS;
const scenes: Readonly<Record<string, SceneMasterRecord>> = SCENE_MASTERS;
const helps: Readonly<Record<string, HelpMasterRecord>> = HELP_MASTERS;
const scripts: Readonly<Record<string, ScriptMasterRecord>> = SCRIPT_MASTERS;
const strings = createStringTable(STRING_MASTERS);

const masters: GameMasters = {
  actions: ACTION_MASTERS,
  enemies: ENEMY_MASTERS,
  scenes: SCENE_MASTERS,
  books: BOOK_MASTERS,
  breakers: BREAKERS,
  creatures: CREATURE_MASTERS,
  attendants: ATTENDANT_MASTERS,
  heroInitActions: HERO_INIT_ACTIONS,
  heroInitUses: HERO_INIT_USES,
  crossIds: [],
  echoes: ECHO_MASTERS,
  helpIds: Object.keys(HELP_MASTERS),
};

// [M-RESOLVE-SUMMON] 召喚が要求するクリーチャーの実体化。採番は解決時のステートが持つ連番を用いる。
const stepDeps = {
  createCreature: createCreatureFactory({ creatures: CREATURE_MASTERS, actions: ACTION_MASTERS }),
};

// [M-DATA-AUDIO-CUE]「打ち据えない手の音」大振りを基とするものの命中は、共通の命中の音のままとする。
function unstruckSoundOf(cue: { readonly classId: string; readonly sysFlags: SysFlags }): UnstruckSound {
  const action = actions[cue.classId];
  const soft = action !== undefined && isUnstruck(cue.sysFlags, action.params);
  return { trigger: soft, hit: soft && !isHeavy(cue.sysFlags, action.params) };
}

// 画面の再描画で消えない演出層。ステージ直下に常置し、画面本体とは別に差し替える。
const screenRoot = document.createElement('div');
screenRoot.className = 'screen-root';
// [M-UI-HUD]【立ち絵の動き】「命中の示し方」型の判定は構えの選択と同じ（打ち据えない手を先に見る）
function hitStyleOf(cue: { readonly classId: string; readonly sysFlags: SysFlags }): HitStyle {
  const action = actions[cue.classId];
  const special = isSpecialClass(cue.classId);
  if (cue.classId === ROOT_COUNTER_ID || cue.classId === ROOT_MARTIAL_ID) {
    return { shape: cue.classId === ROOT_COUNTER_ID ? 'ROOT_COUNTER' : 'ROOT_MARTIAL', special: false }; // 「根源の手の示し方」
  }
  if (action === undefined) {
    return { shape: 'BASIC', special };
  }
  const shape = isUnstruck(cue.sysFlags, action.params)
    ? 'UNSTRUCK'
    : isHeavy(cue.sysFlags, action.params)
      ? 'HEAVY'
      : isRush(cue.sysFlags, action.params)
        ? 'RUSH'
        : 'BASIC';
  return { shape, special };
}
const effects: EffectLayer = new EffectLayer(
  document.createElement('div'),
  () => config.simplifyEffects,
  hitStyleOf,
  (classId): number => figureMotion.impactDelay(classId),
);
// [M-UI-SCRIPT] 脚本の提示の層。文字送りのたびに画面本体を描き直さないよう、別の層に置く。
const scriptRoot = document.createElement('div');
scriptRoot.className = 'script-root';
// [M-UI-SCREENS]「脚本からのつなぎ」［バトルからインターミッションへのつなぎ］溶かして消す前の画面を、描き替えた画面と
// 脚本の上に残す層。入力は受けない。
const bridgeRoot = document.createElement('div');
bridgeRoot.className = 'bridge-root';
const BATTLE_HOST = 'screen-host';
// [M-UI-GUIDE] 操作の誘導の層と、習得の記録（端末ローカル）。
const guideLayer = new GuideLayer(stageElement, screenRoot);
let guideLearned = loadGuide(window.localStorage);
let guideStruck = false; // セインが敵の武技で被弾し、その後まだ時間を進めていないか
let guideUndone = false; // 「取消」で戻った場面か（次の確定操作まで）
let guideShown: Guide | null = null; // 示している誘導
let guidePassShows = 0; // 「見送り」を示した後に、別の操作をした回数
let guideView: BattleView | null = null; // 描いているバトル画面
// [M-REWIND-UNDO]「巻き戻しの示し方」
const undoFx = new UndoFx(stageElement, screenRoot);
const instructedLog = new InstructedLog();
const heldOrder = new HeldActionOrder(); // [M-UI-SORT]「止まっている間の並び」
let undoneInstanceId: string | null = null; // 戻った場面で前に選んだ手。次の確定操作まで示す
// [M-UI-PLAYBACK]「余白の印」静止中かどうかは screenRoot の time-stopped で切り替える（style.css）。
const resumeMark = resumeMarkNode();
stageElement.addEventListener('mousemove', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const blank = target !== null && target.closest(`.${BATTLE_HOST}`) !== null && isBlank(target);
  resumeMark.classList.toggle('on', blank);
  if (blank) {
    const base = stageElement.getBoundingClientRect();
    const scale = base.width / stageElement.offsetWidth || 1;
    resumeMark.style.left = `${(event.clientX - base.left) / scale + 14}px`;
    resumeMark.style.top = `${(event.clientY - base.top) / scale + 12}px`;
  }
});
stageElement.addEventListener('mouseleave', () => resumeMark.classList.remove('on'));
stageElement.append(screenRoot, resumeMark, undoFx.root, guideLayer.root, effects.root, scriptRoot, bridgeRoot);
// [M-UI-SCREENS]［常の動き］灰と火の粉・立ち姿の呼吸。バトルの静止中は粒を止める。
const ambient = new AmbientLayer({
  roots: [scriptRoot, screenRoot],
  request: (callback) => window.requestAnimationFrame(callback),
  simplify: () => config.simplifyEffects,
  frozen: () => isTimeStopped(),
});
// [M-UI-HUD]［立ち絵の動き］消滅猶予の残像は演出層に置く。演出の簡略化は設定を都度引く。
const valueChanges = new ValueChanges(); // [M-UI-HUD]「値の変化の示し方」
const forecastTurns = new ForecastTurns(); // [M-UI-HUD]「通らなくなった手」
const figureMotion: FigureMotion = new FigureMotion(
  effects.root,
  () => config.simplifyEffects,
  () => render(),
  undefined,
  (unitId, pose) => swingFramesOf(unitId, pose),
  (unitId) => downFigureOf(unitId),
  (unitId, pose) => posedFigureOf(unitId, pose),
  (unitId) => riseFramesOf(unitId),
  (unitId, pose) => returnFramesOf(unitId, pose),
  (classId, flags) => {
    const action = actions[classId];
    return action === undefined ? poseOfFlags(flags) : poseOfAction(classId, flags, action.params);
  },
  (classId, flags) => {
    const action = actions[classId];
    return action !== undefined && isRush(flags, action.params) && !isUnstruck(flags, action.params); // 打ち据えない手は一歩を踏み出さない
  },
  (classId, flags) => {
    const action = actions[classId];
    return action !== undefined && isHeavy(flags, action.params) && isUnstruck(flags, action.params);
  },
);

// [M-META-COMMIT]【提示】巻き戻しの保留中（アンドゥ・ロールバックの実行から確定まで）は重低音だけをごく小さく残し、
// 確定とともに直ちに元へ戻す。変わったときだけ伝える。
let bgmHush: BgmHush = 'NONE';
function syncBgmSilence(): void {
  const hush: BgmHush = (session?.data.pending.rewind_pending ?? false) ? 'FAINT' : 'NONE';
  if (hush !== bgmHush) {
    bgmHush = hush;
    audio.hushBgm(hush);
  }
}

// [M-DATA-AUDIO-CUE] 発火契機の受け口。実バトルの進行にのみ与える（未来予測・探索には与えない）。
// [M-DATA-AUDIO-CUE] 発火契機は演出と音響の双方へ配る（探索・未来予測では受け口を与えない）。
// [I-PLAN-ASSETS] 音声の実体を鳴らす。実体の無い資産は鳴らさず、呼び出しの経路は空実装と同じに通す。
const audio: AudioDriver = new WebAudioDriver((assetId) => {
  const url = assetUrlById(ASSET_MASTERS, assetId);
  return url === null ? null : new URL(url, document.baseURI).href;
});

const battleDeps = {
  ...stepDeps,
  onCue: (cue: BattleCue): void => {
    if (cue.kind === 'AP_DECAY') {
      valueChanges.noteDecay(cue.unitId, cue.rateCenti, cue.apBefore, cue.apAfter); // [M-UI-HUD]「減衰の示し方」
      return;
    }
    if (cue.kind === 'VALUE_SET') {
      valueChanges.noteSet(cue); // [M-UI-HUD]「上書きの示し方」
      figureMotion.cue(cue); // [M-UI-HUD]「防壁の殻」「張る動き」
      return;
    }
    let shattered = false;
    if (cue.kind === 'HIT') {
      const struck = session?.data.run.battle_state?.units.find((unit) => unit?.unit_id === cue.unitId);
      // [M-UI-HUD]「蓄積の失われ方」「発生の失われ方」
      const broken =
        cue.stunnedState === 'THOUGHT'
          ? valueChanges.noteThoughtLost(cue.unitId)
          : cue.stunnedState === 'STARTUP' && valueChanges.noteStartupLost(cue.unitId);
      shattered = broken && cue.classId !== ROOT_COUNTER_ID;
      guideStruck ||= struck?.side === 'MINE' && struck.unit_kind === 'MASTER'; // [M-UI-GUIDE]「取消」
    }
    if (cue.kind === 'UNIT_DESTROY') {
      valueChanges.noteFallen(cue.unitId, cue.posIdx); // [M-UI-HUD]「倒れたとき」
    }
    effects.play(cue);
    const missWait = cue.kind === 'MISS' ? figureMotion.impactDelay(cue.classId) : 0;
    const destroyWait = cue.kind === 'UNIT_DESTROY' ? figureMotion.strikeDelay(cue.unitId) : missWait; // 倒れると待ちの記録を除くため先に引く
    figureMotion.cue(cue); // [M-UI-HUD]［立ち絵の動き］
    const strikeWait = cue.kind === 'HIT' ? figureMotion.strikeDelay(cue.unitId) : destroyWait;
    const assetId = seAssetOf(cue, ASSET_MASTERS, (id) => assetUrlById(ASSET_MASTERS, id) !== null, unstruckSoundOf);
    const sound = (): void => {
      if (shattered) {
        playSe('STUN_BREAK'); // [M-DATA-AUDIO-CUE]「砕ける音」
      }
      if (assetId !== null) {
        audio.playSe(cue.kind, assetId);
      }
    };
    // [M-UI-HUD]「武技の打撃の時点」命中・回避と、その命中による消滅の音は、画の反応と同じだけ待たせる
    if (strikeWait > 0) {
      window.setTimeout(sound, strikeWait);
    } else {
      sound();
    }
  },
};

// [M-UI-SCREENS]［開発用のシーン選択］起動時の指定（?scene-select）があるときに限ってタイトルに出す。
const SCENE_SELECT = sceneSelectEnabled(window.location.search);

let config: DisplayConfig = loadConfig(window.localStorage);
audio.setVolumes(config.bgmVolume, config.seVolume); // [M-UI-CONFIG] 起動時の音量
let session: GameSession | null = null;
// [M-UI-SCREENS]［開発用のシナリオ確認］再生中の提示。セッションを持たずに、仮のステートで画の差分と音を選ぶ。
let review: ReviewStep | null = null;
let client: AiDecisionClient | null = null;
let overlay: OverlayKind = 'NONE';
let dialog: ConfirmDialog | null = null;
const dialogGuard = new ClickGuard(); // [M-UI-SCREENS]「脚本に続く確認」
const intermissionGuard = new ClickGuard(); // [M-UI-SCREENS]「脚本に続く継承の場」
const pointerStill = new PointerStillGuard(); // 同「ポインタを動かすまで」
let focusedInstanceId: string | null = null; // 注目中のアクション（判定プレビューの対象）
let battleResult: BattleResult = 'PAUSED';
let notice = ''; // 一度だけ提示するシステム文言（履歴が空である旨など）
// [M-UI-HUD]「敗北の案内」バトルを離れるか、決着の前へ戻るまで残す。
let defeat: Omit<DefeatView, 'canUndo' | 'boardShown'> | null = null;
let defeatBoardShown = false; // 「盤面を見る」を選んだか
let lifePaid = false; // 直前の指示が命を払い切るものか（「自らの消耗で倒れたとき」）
let outcomeTimers: number[] = [];
let firstSightHelpId: string | null = null; // [M-DATA-HELPMASTER] 初出自動提示の対象
// [M-UI-SCRIPT] 提示中の脚本。提示の間、背後の画面は操作を受け付けない。
let script: {
  readonly player: ScriptPlayer;
  readonly hue: number;
  readonly sceneId: string;
  readonly onDone: () => void;
  readonly awakening: boolean;
  // [M-UI-SCRIPT]「勝利の後の二人」勝利の決着から継承の場までに再生する脚本か。
  readonly victory: boolean;
  // [M-UI-SCRIPT]［戦闘中の提示］盤面を残し、戦闘の合奏を鳴らし続ける提示か。
  readonly overBattle: boolean;
} | null = null;
// [M-UI-INTERMISSION]「並び」直前のバトルの決着の時点に、セインと敵マスターがいたマスと、敵マスターの倒れの画。
// 表示のためだけに持ち、ステートに持たせない。再開などで分からないときは Null（両陣の前のマスに置く）。
let refillGlide = false; // 継承の場から補充の画面へ移る描き直しの間だけ真
let refillShown = false; // 直前の描き直しが補充の画面であった（迎え入れ・取消で滑らせる）
let victoryStage: { readonly heroPos: number; readonly foePos: number; readonly foeUrl: string | null; readonly foeStanding?: boolean } | null = null;
let introShown = false; // 現在の PRE_BATTLE で開幕の脚本を提示したか。PRE_BATTLE を離れると戻す。
// [M-UI-SCREENS]［バトル開始前の画面を置かない］「脚本からのつなぎ」に用いる、直前の脚本の提示の控え。
let scriptSkipped = false; // 「飛ばす」で終えたか
let lastScriptNode: HTMLElement | null = null; // 終えた時点の提示
// 同「初出の解説」バトル画面に入った直後の初出の自動提示が残っているか。
let openingHelps = false;
const cueTracker = new BattleCueTracker();
let dueCues: string[] = []; // [S-SCRIPT-TRIGGER]【バトル中の契機】成立して再生を待つ契機の anchor

let currentBgm = ''; // 鳴らしている層の資産ID（同じ資産を鳴らし直さない）
let silencedLayer: string | null = null; // SILENCE で止めた層。状況が変わるまで再開しない
let pulseState = ''; // 重低音の資産と間隔（変わったときだけ伝える）
let ensembleScene: string | null = null; // 戦闘の合奏を鳴らしているシーン
let timeStopped = false; // [M-UI-PLAYBACK]【静止中の演出】を掛けているか
// [M-UI-PLAYBACK]「使えるまで進める」待つ手と、始めた時刻（続けざまの押下でやめないため）。
let awaited: AwaitedAction | null = null;
let awaitedSince = 0;
const AWAIT_CANCEL_GUARD_MS = 400; // 暫定値
let lastPlaySpeed: PlaybackSpeed | null = null; // [M-UI-PLAYBACK]「余白のクリックによる再開」直前に選んでいた PAUSE 以外の再生速度

// SE を1件鳴らす。対応する資産がなければ何もしない。
function playSe(cue: AudioCue): void {
  const assetId = globalAssetOf(cue, ASSET_MASTERS);
  if (assetId !== null) {
    audio.playSe(cue, assetId);
  }
}

// 【戦闘の合奏】譜を、声部（variant）ごとの資産IDと区切りごとの再生の速さへ写す。資産の無い声部は代わりの声部（STAND_IN）の資産で
// 鳴らし（同じ資産を2つの声部で鳴らすため、鍵に「#声部」を付ける）、代わりも無ければ鳴らさない。
function ensembleOf(score: Score, scale: readonly number[]): { parts: Record<string, (number | null)[]>; options: EnsembleOptions } {
  const parts: Record<string, (number | null)[]> = {};
  const gains: Record<string, number[]> = {};
  const mono: Record<string, MonoPart> = {};
  const leads: Record<string, number> = {};
  const lengths: Record<string, number> = {};
  const records: readonly AssetMasterRecord[] = Object.values(ASSET_MASTERS);
  const recordOf = (variant: string): AssetMasterRecord | undefined =>
    records.find((candidate) => candidate.cue === 'ENSEMBLE' && candidate.variant === variant && assetUrlById(ASSET_MASTERS, candidate.asset_id) !== null);
  for (const voice of VOICES) {
    const own = recordOf(voice);
    const standIn = STAND_IN[voice];
    const record = own ?? (standIn === undefined ? undefined : recordOf(standIn));
    if (record === undefined) {
      continue;
    }
    // 和音は根音・3度・5度を、同じ資産を別々の高さで同時に鳴らす（声部の鍵に「#番号」を付ける）。
    // 代わりの声部の資産で鳴らすときは、その声部の鍵を上書きしないよう別の鍵とする。
    const chordal = CHORDAL.includes(voice);
    for (const tone of chordal ? [0, 1, 2] : [0]) {
      const key = chordal ? `${record.asset_id}#${tone}` : own === undefined ? `${record.asset_id}#${voice}` : record.asset_id;
      // 補正は資産を測った値のため、代わりの資産で鳴らすときは、その資産の声部の値を用いる。
      const correction = CORRECTION[own === undefined && standIn !== undefined ? standIn : voice];
      const tuning = rateOfCents(correction?.cents ?? 0);
      parts[key] = readScore(voice, score[voice], tone, scale).map((rate) => (rate === null ? null : rate * tuning));
      leads[key] = correction?.leadSec ?? 0;
      if (correction?.lengthSec !== undefined) {
        lengths[key] = correction.lengthSec;
      }
      gains[key] = readGains(score[voice]).map((gain) => gain * (VOICE_LEVEL[voice] ?? 1));
      const player = MONOPHONIC[voice];
      if (player !== undefined) {
        mono[key] = { player, attackSec: correction?.attackSec ?? 0 };
      } else if (chordal) {
        mono[key] = { player: key, attackSec: 0, releaseSec: CHORD_RELEASE_SEC }; // 和音の3つの音は、それぞれ次の和音の同じ番号の音へ移る
      }
    }
  }
  return { parts, options: { mono, gains, leads, lengths } };
}

// [M-DATA-AUDIO-CUE]【BGM の構成】重低音の間隔（暫定値）。燈の中の声の間は延ばす。
const PULSE_INTERVAL_MS = 1600;
const PULSE_SLOW_INTERVAL_MS = 3200;

// 状況に応じて重ねる層。Null は層を鳴らさない（タイトル・燈の中の声）。
function layerCue(): AudioCue | null {
  if (session === null) {
    // ［開発用のシナリオ確認］本編で同じ脚本を示すときの層に合わせる。
    return review === null || review.kind === 'CUE' || script === null || script.player.view().lantern ? null : 'CALM';
  }
  const screen = screenOf(session.data.run);
  if (screen === 'ENDING') {
    return 'ENDING';
  }
  if (script !== null && !script.overBattle) {
    return script.player.view().lantern ? null : 'CALM';
  }
  switch (screen) {
    case 'BATTLE':
      return null; // バトルは層を重ねず、戦闘の合奏を鳴らす（【戦闘の合奏】）
    case 'INTERMISSION':
    case 'REFILL':
      return 'INTERMISSION';
    default:
      return 'CALM';
  }
}

// [M-DATA-AUDIO-CUE]【BGM の構成】重低音はエンディングまで一定の間隔で鳴らし続け、状況に応じた層を重ねる。
function syncBgm(): void {
  const ending = session !== null && screenOf(session.data.run) === 'ENDING';
  const lantern = script !== null && script.player.view().lantern;
  const pulseAsset = ending ? null : bgmAssetOf('PULSE', null, ASSET_MASTERS);
  const interval = lantern ? PULSE_SLOW_INTERVAL_MS : PULSE_INTERVAL_MS;
  if (pulseState !== `${pulseAsset}/${interval}`) {
    pulseState = `${pulseAsset}/${interval}`;
    audio.setPulse(pulseAsset, interval);
  }

  const cue = layerCue();
  const assetId = cue === null ? null : bgmAssetOf(cue, session?.data.run.current_scene_id ?? review?.sceneId ?? null, ASSET_MASTERS);
  const key = `${cue}/${assetId}`;
  if (silencedLayer !== null && silencedLayer !== key) {
    silencedLayer = null; // 状況が変わったので、止めた層を再開する
  }
  if (silencedLayer === null && (assetId ?? '') !== currentBgm) {
    if (cue === null || assetId === null) {
      audio.silence();
    } else {
      audio.playBgm(cue, assetId);
    }
    currentBgm = assetId ?? '';
  }

  // 【戦闘の合奏】バトルの間、シーンの譜を重低音の拍に合わせて鳴らす。時間停止中も止めない。
  const inBattle =
    session === null ? review?.kind === 'CUE' : screenOf(session.data.run) === 'BATTLE' && (script === null || script.overBattle);
  const sceneId = session?.data.run.current_scene_id ?? review?.sceneId ?? '';
  const score = inBattle ? SCENE_SCORES[sceneId] : undefined;
  const nextEnsembleScene = score === undefined ? null : sceneId;
  if (nextEnsembleScene !== ensembleScene) {
    ensembleScene = nextEnsembleScene;
    if (score === undefined) {
      audio.setEnsemble(null);
    } else {
      const { parts, options } = ensembleOf(score, scaleOfScene(sceneId));
      audio.setEnsemble(parts, options);
    }
  }
}
let selectedAttendantId: string | null = null; // インターミッションの壇で選択中の従者

const ctx: GameContext = {
  masters,
  foeDecision: (state, unit) => (client === null ? { kind: 'PASS' } : client.decisionFor(state, unit)),
  stepDeps: battleDeps,
  persist: (serialized) => window.localStorage.setItem(SAVE_KEY, serialized),
};

function requireSession(): GameSession {
  if (session === null) {
    throw new Error('セッションが存在しない');
  }
  return session;
}

function currentScene(): SceneMasterRecord {
  return scenes[requireSession().data.run.current_scene_id];
}

// [M-DATA-INTERP]［キーの語彙］共通キー。
function commonKeys(): Record<string, string | number> {
  if (session === null) {
    // [M-DATA-INTERP]［ランの開始前］タイトルではランが存在しない。導出元がランに依存しないキーのみを供給する
    // （タイトルから開く辞典の解説が用いる）。
    return { HeroName: HERO_INIT_UNIT.display_name };
  }
  const { run, meta } = session.data;
  const scene = scenes[run.current_scene_id];
  return {
    TotalRewindCount: meta.total_rewind_count,
    PlaythroughCount: meta.playthrough_count,
    SacrificeCount: run.sacrificed.length,
    EnshrinedCount: run.enshrined_count,
    UnenshrinedCount: 14 - run.enshrined_count,
    CoreCount: run.enshrined_count,
    ActNumber: scene.act,
    PartyCount: run.party.length,
    SceneName: scene.display_name,
    SceneNumber: sceneNumberOf(scene.scene_id),
    HeroName: HERO_INIT_UNIT.display_name,
    HeroHp: run.hero_hp,
    HeroHpMax: run.hero_max_hp,
  };
}

const resolveString = (stringId: string): string => strings.resolve(stringId, { common: commonKeys() });

// [M-DATA-STRINGS] 継承の結果。見込み（[M-INHERIT-POOL]［継承・統合パイプライン］）の種別で文言を選ぶ。
function inheritDoneText(attendantId: string, target: InheritTarget): string {
  const { run } = requireSession().data;
  const preview = previewInherit(run, masters, attendantId, target);
  const common = commonKeys();
  if (preview.kind === 'MAX_HP') {
    return strings.resolve('STR_INHERIT_HP_ADD', { common, bundles: { ATTENDANT: attendantBundle(attendantId, preview.add) } });
  }
  if (preview.kind === 'VANISH') {
    return resolveString('STR_INHERIT_VANISH');
  }
  const label = actionName(preview.classId);
  if (preview.kind === 'NEW_SLOT') {
    return strings.resolve('STR_INHERIT_NEW_SLOT', { common, bundles: { ACTION: { ActionName: label } } });
  }
  // ［複数対象の提示］改善項目は1件の文言の中で読点で連ねる。
  const improved = preview.improved.map((key) => PARAM_LABEL[key] ?? (key === 'uses' ? '使用回数' : key)).join('・');
  return strings.resolve('STR_INHERIT_MERGED', {
    common,
    bundles: {
      ACTION: { ActionName: label, ImprovedList: improved },
      ATTENDANT: attendantBundle(attendantId),
    },
  });
}

// [M-INHERIT-POOL]［継承の予定とまとめての確定］予定は画面だけが持ち、セーブデータにも履歴にも残さない。
// committed は、確定した時点の HistoryStack の段数ごとの予定。アンドゥで戻したときに予定を選んだ状態へ戻す。
interface InheritPlanState {
  readonly session: GameSession;
  readonly sceneId: string;
  readonly picks: Map<string, InheritTarget>;
  readonly committed: Map<number, readonly InheritPick[]>;
}
let inheritPlanState: InheritPlanState | null = null;

function inheritPlan(): InheritPlanState {
  const current = requireSession();
  const sceneId = current.data.run.current_scene_id;
  if (inheritPlanState === null || inheritPlanState.session !== current || inheritPlanState.sceneId !== sceneId) {
    inheritPlanState = { session: current, sceneId, picks: new Map(), committed: new Map() };
  }
  return inheritPlanState;
}

function commitInheritPlan(): void {
  const current = requireSession();
  const state = inheritPlan();
  const picks = plannedPicks(current.data.run, masters, state.picks);
  const [first] = picks;
  if (first === undefined) {
    return;
  }
  // 結果の提示は継承の見込み（適用前）から組む（[M-DATA-STRINGS]）。
  notice = picks.length === 1 ? inheritDoneText(first.attendantId, first.target) : resolveString('STR_INHERIT_BATCH_DONE');
  state.committed.set(current.data.run.history_stack.length, picks);
  confirmInherits(current, ctx, picks);
  state.picks.clear();
  selectedAttendantId = nextUnplanned(current.data.run, state.picks, first.attendantId) ?? selectedAttendantId;
  render();
  playSe('INHERIT'); // [M-DATA-AUDIO-CUE] INHERIT：継承の確定時
  playInherit(picks.map((pick) => pick.attendantId), config.simplifyEffects); // [M-UI-INTERMISSION]「継承の演出」
}

// [M-UI-HUD]「回帰の数を示す画面」
function rewindIndicator(): RewindIndicator {
  const { meta, pending } = requireSession().data;
  return {
    count: meta.total_rewind_count,
    pending: pending.rewind_pending,
    flight: !config.simplifyEffects, // 「取消から届く光」
    pendingText: pending.rewind_pending ? resolveString('STR_REWIND_PENDING') : '',
  };
}

function undoPoints(): UndoPointView[] {
  return undoPointsOf(requireSession().data.run.history_stack, instructPoints(requireSession()), instructedLog, {
    unit: naming.displayName,
    action: (action) => actionName(action.master_ref),
  });
}

// [M-REWIND-UNDO] アンドゥを適用し、復元後の姿と「巻き戻しの示し方」を描く。
function applyUndo(rewind: () => void): void {
  notice = '';
  playSe('UI_CANCEL'); // [M-DATA-AUDIO-CUE] UI_CANCEL：アンドゥ実行時
  const before = requireSession().data.run.phase === 'BATTLE' ? guideView : null;
  const ghost = before === null ? null : undoFx.capture();
  const runBefore = requireSession().data.run;
  rewind();
  restoreInheritPlan();
  guideUndone = true;
  const intoBattle = requireSession().data.run.phase === 'BATTLE';
  awaited = null;
  undoneInstanceId = intoBattle ? instructedLog.at(requireSession().data.run.history_stack.length) : null;
  // [M-REWIND-UNDO]【提示】画を徐々に変えず、復元後の姿へ一瞬で替える。立ち絵に残った動き（振り抜きの保持など）も捨てる。
  figureMotion.clear();
  valueChanges.clear();
  forecastTurns.clear();
  const restored = requireSession().data.run.battle_state;
  if (restored !== null) {
    cueTracker.rewindTo(restored.step); // 巻き戻した先より後に再生した契機は、再び通過すれば再生する
  }
  client?.invalidate();
  clearOutcome(); // 決着の前へ戻った場合、決着の提示を残さない
  focusedInstanceId = null;
  // 復元先は確定操作の直前、すなわち《処理8》の時間停止中である。巻き戻した局面を
  // 見直せるよう、再生を続けずその場で静止させる（[M-REWIND-UNDO]・[M-UI-PLAYBACK]）。
  loop.speed = 'PAUSE';
  battleResult = 'PAUSED';
  restartLoopInBattle();
  render();
  if (ghost !== null && before !== null && guideView !== null) {
    undoFx.play(ghost, changedValues(before, guideView));
  } else if (intoBattle) {
    undoFx.play(null, []); // 「直前のバトルへ戻ったとき」
  }
  const runAfter = requireSession().data.run;
  if (runBefore.phase === 'INTERMISSION' && runAfter.phase === 'INTERMISSION' && runAfter.intermission_stage === 'INHERIT') {
    const undone = intermissionUndoOf(runBefore, runAfter);
    undoFx.playIntermission(undone);
    playReturn(undone.returned);
  }
}

function restoreInheritPlan(): void {
  const { run } = requireSession().data;
  if (run.phase !== 'INTERMISSION') {
    return;
  }
  const state = inheritPlan();
  const depth = run.history_stack.length;
  for (const pick of state.committed.get(depth) ?? []) {
    state.picks.set(pick.attendantId, pick.target);
  }
  state.committed.delete(depth);
}

// [M-DATA-INTERP] 従者1名分の文脈束。HpAdd は継承結果の提示でのみ意味を持つ。
function attendantBundle(attendantId: string, hpAdd = 0): BundleValues {
  return {
    AttendantName: attendantName(ATTENDANT_MASTERS, attendantId),
    AttendantEpithet: attendantEpithet(ATTENDANT_MASTERS, attendantId),
    HpAdd: hpAdd,
  };
}
const actionName = (classId: string): string => actions[classId]?.display_name ?? classId;

const naming: UnitNaming = {
  // [M-STATE-UNIT] 仮身はクリーチャーマスタの表示名で示し、役割名を持たない。
  displayName: (unit: Unit) =>
    unit.creature_id !== null
      ? (masters.creatures[unit.creature_id]?.display_name ?? '─')
      : unit.side === 'MINE'
        ? HERO_INIT_UNIT.display_name
        : (enemies[currentScene().enemy_id]?.display_name ?? '─'),
  roleName: (unit: Unit) =>
    unit.unit_kind === 'CREATURE'
      ? null
      : unit.side === 'MINE'
        ? HERO_INIT_UNIT.role_name
        : (enemies[currentScene().enemy_id]?.role_name ?? null),
  actionName: (action: ActionInstance) => actionName(action.master_ref),
  creatureName: (creatureId: string) => masters.creatures[creatureId]?.display_name ?? '─',
  creatureMaxHp: (creatureId: string) => masters.creatures[creatureId]?.max_hp ?? 0,
  actionDescription: (action: ActionInstance) => actions[action.master_ref]?.description ?? null,
  // [S-LOOK-PRINCIPLE]「盤面に置く姿」主人公・敵マスター・仮身。セインの仮身は元の敵の仮身と同じ画を用いる。
  // [M-DATA-ASSETMASTER]［構えの選択］発生中は系統ごとの構えの画を示す。発動の後は「画の最短の表示」を重ねる。
  figure: (unit: Unit) => {
    const owner = figureOwnerOf(unit);
    const chargeStagesOf = (pose: AssetPose) => frameCount(ASSET_MASTERS, owner.kind, owner.id, assetTest(), imagePoseOf(owner.kind, owner.id, pose, 'CHARGE'), 'CHARGE');
    // 「被弾のやられ」起き上がりのコマは硬直の進捗に従う
    const recovery = unit.state === 'RECOVERY' ? progressOf(unit.elapsed_recovery, unit.applied_recovery) : null;
    return figureOf(owner.kind, owner.id, figureMotion.figurePose(unit.unit_id, stancePoseOf(unit, chargeStagesOf), recovery));
  },
  standing: (unit: Unit) => {
    const owner = figureOwnerOf(unit);
    return figureOf(owner.kind, owner.id);
  },
  material: (unit: Unit) => (unit.creature_id === null ? null : (masters.creatures[unit.creature_id]?.material ?? null)),
};

// [S-LOOK-PRINCIPLE]「盤面に置く姿」盤面のユニットの立ち絵の所有者。セインの仮身は元の敵の仮身と同じ画を用いる。
function figureOwnerOf(unit: Unit): { kind: AssetMasterRecord['owner_kind']; id: string | null } {
  return unit.unit_kind === 'CREATURE'
    ? { kind: 'CREATURE', id: unit.creature_id ?? null }
    : unit.side === 'MINE'
      ? { kind: 'HERO', id: null }
      : { kind: 'ENEMY', id: currentScene().enemy_id };
}

// [M-DATA-ASSETMASTER]［構えの選択］「中割り」発動したユニットがその構えで示す中割りのコマの数。
function swingFramesOf(unitId: string, pose: AssetPose): number {
  const unit = session?.data.run.battle_state?.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined) {
    return 0;
  }
  const owner = figureOwnerOf(unit);
  return frameCount(ASSET_MASTERS, owner.kind, owner.id, assetTest(), imagePoseOf(owner.kind, owner.id, pose, 'SWING'), 'SWING');
}

// [M-DATA-ASSETMASTER]［構えの選択］「やられの動き」ユニットが示すやられの起き上がりのコマの数。
function riseFramesOf(unitId: string): number {
  const unit = session?.data.run.battle_state?.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined) {
    return 0;
  }
  const owner = figureOwnerOf(unit);
  return frameCount(ASSET_MASTERS, owner.kind, owner.id, assetTest(), 'STAGGER', 'RISE');
}

// [M-DATA-ASSETMASTER]［構えの選択］「戻り」ユニットがその構えの振り抜きの画で示す戻りのコマの数。
function returnFramesOf(unitId: string, pose: AssetPose): number {
  const unit = session?.data.run.battle_state?.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined) {
    return 0;
  }
  const owner = figureOwnerOf(unit);
  return frameCount(ASSET_MASTERS, owner.kind, owner.id, assetTest(), imagePoseOf(owner.kind, owner.id, pose, 'RETURN'), 'RETURN');
}

// [M-UI-HUD]【立ち絵の動き】「決着の一打」発動の時点のステートで、ユニットがその構えで示す立ち絵。盤面にいなければ Null。
function posedFigureOf(unitId: string, pose: StancePose | null): string | null {
  const unit = session?.data.run.battle_state?.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined) {
    return null;
  }
  const owner = figureOwnerOf(unit);
  return figureOf(owner.kind, owner.id, pose);
}

// [M-DATA-ASSETMASTER]【構えの選択】「目覚めの画」従者の供犠の演出で示す画。実体が無ければ Null（元の立ち絵のまま燃やす）。
function awakeFigureOf(attendantId: string): string | null {
  return assetUrl(pickAsset(ASSET_MASTERS, 'ATTENDANT', attendantId, 'STANDING', assetTest(), { pose: 'AWAKE', phase: null }));
}

// [S-BG-INTERMISSION]「倒れた敵」直前にクリアしたシーン（次のシーンの一つ前）の敵マスターの倒れの画。実体が無ければ Null。
function fallenFoeOf(nextOrder: number): string | null {
  const cleared = Object.values(scenes).find((candidate) => candidate.order === nextOrder - 1);
  if (cleared === undefined) {
    return null;
  }
  return assetUrl(pickAsset(ASSET_MASTERS, 'ENEMY', cleared.enemy_id, 'STANDING', assetTest(), { pose: 'DOWN', phase: null }));
}

// [M-DATA-ASSETMASTER]［構えの選択］「倒れの画」消滅猶予状態へ移ったマスターが示す倒れの画と、その前に流す崩れ落ちのコマ
// （同「崩れ落ち」。1から連なるコマのいずれかに実体が無ければ持たない）。仮身、および倒れの画の実体が無いときは Null。
function downFigureOf(unitId: string): DownedFigure | null {
  const unit = session?.data.run.battle_state?.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined || unit.unit_kind === 'CREATURE') {
    return null;
  }
  const owner = figureOwnerOf(unit);
  const test = assetTest();
  const url = assetUrl(pickAsset(ASSET_MASTERS, owner.kind, owner.id, 'STANDING', test, { pose: 'DOWN', phase: null }));
  if (url === null) {
    return null;
  }
  const frames = frameCount(ASSET_MASTERS, owner.kind, owner.id, test, 'DOWN', 'FALL');
  const falls = Array.from({ length: frames }, (_, index) =>
    assetUrl(pickAsset(ASSET_MASTERS, owner.kind, owner.id, 'STANDING', test, { pose: 'DOWN', phase: 'FALL', frame: index + 1 })),
  ).filter((fall): fall is string => fall !== null);
  return falls.length === 0 ? { url, side: unit.side } : { url, side: unit.side, falls };
}

// ── [I-PLAN-ASSETS]【実体の投入】表示アセットの実体 ──

// 差分の条件式（[M-DATA-ASSETMASTER]【差分の選択】）。ランの開始前は基準の画を用いる。
function assetTest(): AssetCondition | null {
  const source = session ?? (review === null ? null : { data: review.data, battle_start_run: null });
  if (source === null) {
    return null;
  }
  const { run } = source.data;
  const sceneId = artSceneOf(run);
  const seen = sceneId === run.current_scene_id ? source : { ...source, data: { ...source.data, run: { ...run, current_scene_id: sceneId } } };
  return (condition) => evaluateCondition(condition, conditionReader(seen, masters));
}

// ［差分の選択］「クリアの後の評価」進行位置はクリアの時点で次のシーンへ進むため、次のシーンのバトル開始前フェーズへ入るまでは、
// 直前にクリアしたシーンで評価する。シナリオ確認では、確認しているシーンで評価する。
function artSceneOf(run: RunState): string {
  if (session === null && review !== null) {
    return review.sceneId;
  }
  const screen = screenOf(run);
  return screen === 'INTERMISSION' || screen === 'REFILL' ? (previousSceneOf(run)?.scene_id ?? run.current_scene_id) : run.current_scene_id;
}

function previousSceneOf(run: RunState): SceneMasterRecord | undefined {
  const { order } = scenes[run.current_scene_id];
  return Object.values(scenes).find((candidate) => candidate.order === order - 1);
}

// [M-DATA-ASSETMASTER]［構えの選択］「大振り」「画が無い場合」大振り（HEAVY）の画を選べない姿は、同じ構えの段の武技（MARTIAL）の画で示す。
// 溜め・中割り・戻りは、その段を含む動きの画（溜めは構え、中割り・戻りは振り抜き）を HEAVY で選べるかで決め、HEAVY の溜め・中割りが
// 欠けても武技の溜め・中割りへは替えない（HEAVY の構え・振り抜きを示す）。
function imagePoseOf(ownerKind: AssetMasterRecord['owner_kind'], ownerId: string | null, pose: AssetPose, phase: AssetPosePhase | null): AssetPose {
  if (pose !== 'HEAVY') {
    return pose;
  }
  const anchor: AssetPosePhase = phase === 'STARTUP' || phase === 'CHARGE' ? 'STARTUP' : 'FOLLOW';
  return assetUrl(pickAsset(ASSET_MASTERS, ownerKind, ownerId, 'STANDING', assetTest(), { pose, phase: anchor })) === null ? 'MARTIAL' : pose;
}

// 構えの画が無い、または実体が無いときは、構えを示さずに基準の側の画へ戻す（［構えの選択］「選び方」）。
function figureOf(ownerKind: AssetMasterRecord['owner_kind'], ownerId: string | null, stance: StancePose | null = null): string | null {
  const pose = stance === null ? null : { ...stance, pose: imagePoseOf(ownerKind, ownerId, stance.pose, stance.phase) };
  const posedOf = (stance: StancePose) => assetUrl(pickAsset(ASSET_MASTERS, ownerKind, ownerId, 'STANDING', assetTest(), stance));
  // 溜めの画が無いときは、同じ構えの STARTUP の画を示す（同「溜め」）。
  const posed = pose === null ? null : (posedOf(pose) ?? (pose.phase === 'CHARGE' ? posedOf({ pose: pose.pose, phase: 'STARTUP' }) : null));
  return posed ?? assetUrl(pickAsset(ASSET_MASTERS, ownerKind, ownerId, 'STANDING', assetTest()));
}
setFigureLookup(figureOf);

// [S-LOOK-SEIN]「差分 SHEATHED」バトルの外でのセインの画。剣を納めた画の無い外套の版では、その版の基準の画を用いる。
function sheathedHero(): string | null {
  const drawn = pickAsset(ASSET_MASTERS, 'HERO', null, 'STANDING', assetTest());
  return drawn === null ? null : (assetUrlById(ASSET_MASTERS, `${drawn.asset_id}_SHEATHED`) ?? assetUrl(drawn));
}
preloadFigures();

// 同「抜刀と納刀」抜刀・納刀のコマを順に立ち絵に示す。alive が偽になれば（別の画面へ移った・飛ばした）やめ、終えたら done を呼ぶ。
// 音は動きとともに鳴らし、途中でやめたら止める（[M-DATA-AUDIO-CUE]）。
const SWORD_ARTS = swordArts(ASSET_MASTERS);
function playSword(figures: readonly HTMLImageElement[], figureAt: (elapsed: number) => string, last: string, sound: SwordSound, alive: () => boolean, done: () => void): void {
  let sounded = false;
  let before = performance.now();
  let elapsed = 0;
  const step = (): void => {
    if (!alive()) {
      const assetId = sounded ? globalAssetOf(sound.cue, ASSET_MASTERS) : null;
      if (assetId !== null) {
        audio.stopSe(assetId);
      }
      return;
    }
    const now = performance.now();
    elapsed += Math.min(now - before, FRAME_CAP_MS);
    before = now;
    if (!sounded && elapsed >= sound.atMs) {
      sounded = true;
      playSe(sound.cue);
    }
    const url = figureAt(elapsed);
    figures.forEach((figure) => setFigureSource(figure, url));
    if (url === last) {
      done();
    } else {
      window.requestAnimationFrame(step);
    }
  };
  window.requestAnimationFrame(step);
}

// [M-UI-SCRIPT]【画面の構成】「立ち絵」行の立ち絵の asset_id を、描く画と陣へ直す。HERO・ATTENDANT は自陣（左）、
// ENEMY・CREATURE は敵陣（右）。実体の無い画は描かない。
function scriptFiguresOf(assetIds: readonly string[]): ScriptFigure[] {
  return assetIds.flatMap((assetId) => {
    const record = (ASSET_MASTERS as Readonly<Record<string, AssetMasterRecord>>)[assetId];
    const url = assetUrlById(ASSET_MASTERS, assetId);
    if (record === undefined || url === null) {
      return [];
    }
    return [{ url, side: record.owner_kind === 'HERO' || record.owner_kind === 'ATTENDANT' ? 'MINE' : 'FOE' } as const];
  });
}

// 同「場面の人物」人物の画を、行が定める位置に描く。
function stagedFiguresOf(staged: readonly StagedFigure[]): { url: string; x: number; y: number; brightness?: number }[] {
  return staged.flatMap(({ asset_id, ...placing }) => {
    const url = assetUrlById(ASSET_MASTERS, asset_id);
    return url === null ? [] : [{ url, ...placing }];
  });
}

// [M-UI-INTERMISSION]「並び」盤面のマス（0〜3）の中心の x（論理解像度の px）。
function cellCenterX(posIdx: number): number {
  return 160 + 320 * posIdx;
}
const DEFAULT_HERO_POS = 1; // 自陣の中央側
const DEFAULT_FOE_POS = 2; // 敵陣の中央側

// [M-UI-SCRIPT]「勝利の後の二人」行の立ち絵に、セインの立ち姿と敵マスターの倒れの画を決着の時点のマスで加える。
// 行の figures が同じ人物の画を指すときは、その画を描く。
// 行の背景が戦闘背景と別の場所の画（elsewhere）のときは、二人を描かない。
const victoryPairAt = (background: string | null): boolean =>
  background === null || (ASSET_MASTERS as Readonly<Record<string, AssetMasterRecord>>)[background]?.elsewhere !== true;

// [M-UI-SCRIPT]「物を見せる背景」
const textBelowAt = (background: string | null): boolean =>
  background !== null && (ASSET_MASTERS as Readonly<Record<string, AssetMasterRecord>>)[background]?.text_below === true;

function victoryFigures(assetIds: readonly string[], background: string | null): ScriptFigure[] {
  if (!victoryPairAt(background)) {
    return scriptFiguresOf(assetIds);
  }
  const owners = assetIds.map((assetId) => (ASSET_MASTERS as Readonly<Record<string, AssetMasterRecord>>)[assetId]?.owner_kind);
  const stage = victoryStage;
  const extra: ScriptFigure[] = [];
  const hero = stage?.foeStanding === true ? figureOf('HERO', null) : sheathedHero(); // 戦闘中の脚本の確認では抜いた姿
  if (hero !== null && !owners.includes('HERO')) {
    extra.push({ url: hero, side: 'MINE', x: cellCenterX(stage?.heroPos ?? DEFAULT_HERO_POS) });
  }
  if (stage?.foeUrl !== null && stage?.foeUrl !== undefined && !owners.includes('ENEMY')) {
    extra.push({ url: stage.foeUrl, side: 'FOE', x: cellCenterX(stage.foePos), downed: stage.foeStanding !== true });
  }
  return [...extra, ...scriptFiguresOf(assetIds)];
}

// CSS の url() に渡す参照先。相対のままではスタイルシートの位置から解決されるため、文書の位置を基準に絶対化する。
function absoluteUrl(url: string | null): string | null {
  return url === null ? null : new URL(url, document.baseURI).href;
}

function cssUrl(url: string): string {
  return `url("${absoluteUrl(url)}")`;
}

// シーンの戦闘背景（variant が Null の画）。
function sceneBackgroundUrl(sceneId: string): string | null {
  return assetUrl(pickAsset(ASSET_MASTERS, 'SCENE', sceneId, 'BACKGROUND', null));
}

// 画面の背景。インターミッションと補充は直前にクリアしたシーンの戦闘背景を暗くして用いる（[S-BG-INTERMISSION]）。
function screenBackgroundUrl(): string | null {
  if (session === null) {
    return assetUrlById(ASSET_MASTERS, 'ASSET_BG_TITLE');
  }
  const { run } = session.data;
  const scene = scenes[run.current_scene_id];
  const screen = screenOf(run);
  if (screen === 'INTERMISSION' || screen === 'REFILL') {
    const previous = previousSceneOf(run);
    return previous === undefined ? null : sceneBackgroundUrl(previous.scene_id);
  }
  return sceneBackgroundUrl(scene.scene_id);
}

// ── [M-UI-SCRIPT] 脚本の提示 ──

// 発火した時点のステートで条件式を評価する読み取り（[S-SCRIPT-CONDITION]［評価の時点］）。
const readCondition = () => conditionReader(requireSession(), masters);

// 背景のプレースホルダの色相（[I-PLAN-ASSETS]）。シーンごとに定める。
const sceneHue = (sceneId: string): number => placeholderHue(`ASSET_BG_${sceneId}`);

// 発火点のレコード列。燈の中の声（[M-UI-SCRIPT]【燈の中の声】）は SACRIFICE_EXECUTE のレコードである。
function triggerSegment(trigger: ScriptMasterRecord['trigger'], anchor: string | null): ScriptSegment {
  return { records: scriptsAt(scripts, trigger, anchor, readCondition()), lantern: trigger === 'SACRIFICE_EXECUTE' };
}

// 残響マスタの script_id から再生するレコード（版を選んだ後のもの）。燈の中の声として示す。
function echoSegment(echoIds: readonly string[]): ScriptSegment {
  const read = readCondition();
  const records = echoIds
    .map((echoId) => masters.echoes[echoId]?.script_id ?? null)
    .filter((scriptId): scriptId is string => scriptId !== null)
    .map((scriptId) => scriptById(scripts, scriptId, read))
    .filter((record): record is ScriptMasterRecord => record !== null);
  return { records, lantern: true };
}

// 行の提示に伴って実行する演出指示のうち、音と進行に関わるもの。表示に関わるものは描画側が扱う。
function runDirectives(directives: readonly ScriptDirective[]): void {
  if (directives.includes('SILENCE')) {
    // [S-SCRIPT-DIRECTIVE] 層を止める。重低音は止めない。次に状況が変わったときに層を再開する。
    audio.silence();
    const cue = layerCue();
    silencedLayer = `${cue}/${cue === null ? null : bgmAssetOf(cue, session?.data.run.current_scene_id ?? review?.sceneId ?? null, ASSET_MASTERS)}`;
    currentBgm = '';
  }
}

// [S-SCRIPT-DIRECTIVE] FADE_IN の溶けの経過。脚本は描画フレームごとに組み直すため、行を示し始めた時刻を控え、
// 組み直した提示の溶けを経過の分だけ進めて続ける（組み直すたびに溶けを最初から始めない）。
let fadeLine: readonly ScriptDirective[] | null = null;
let fadeStart = 0;

// [M-UI-SCRIPT]［戦闘中の提示］の間、戦闘の UI を消す（style.css の .cue-showing）。
function syncCueShowing(): void {
  screenRoot.classList.toggle('cue-showing', script?.overBattle === true);
}

function drawScript(): void {
  scriptRoot.replaceChildren();
  syncCueShowing();
  syncBgm(); // 脚本の提示（燈の中の声を含む）に応じて重低音と層を合わせる
  if (script === null) {
    return;
  }
  const lanternData = session?.data ?? review?.data;
  // 「残響の画」燈の中の声では、行が背景を指すときだけ画を敷き、戦闘背景で代えない。
  const { background, lantern: voice } = script.player.view();
  const backgroundUrl = absoluteUrl(assetUrlById(ASSET_MASTERS, background) ?? (voice ? null : sceneBackgroundUrl(script.sceneId)));
  const figures = script.victory ? victoryFigures(script.player.view().figures, script.player.view().background) : scriptFiguresOf(script.player.view().figures);
  scriptRoot.append(
    renderScriptScreen(
      script.player.view(),
      {
        hue: script.hue,
        url: backgroundUrl,
        showsObject: textBelowAt(background),
        // [M-UI-SCRIPT]【燈の中の声】〈目覚め〉では、供犠を適用した後のステートの燈を本文の背後に淡く置く。
        lantern: script.awakening && lanternData !== undefined ? lanternView(lanternData.run, masters, lanternData.meta.total_rewind_count) : null,
        figures,
        staged: stagedFiguresOf(script.player.view().staged),
      },
      {
      onAdvance: () => {
        script?.player.click();
        afterScriptInput();
      },
      onSkip: () => {
        if (script !== null) {
          scriptSkipped = true;
          runDirectives(script.player.skip());
        }
        afterScriptInput();
      },
    }),
  );
  if (review !== null) {
    scriptRoot.append(reviewBar(review.caption));
  }
  const directives = script.player.currentDirectives;
  if (directives !== fadeLine) {
    fadeLine = directives;
    fadeStart = performance.now();
  }
  (scriptRoot.firstElementChild as HTMLElement | null)?.style.setProperty('--fade-elapsed', `${Math.round(performance.now() - fadeStart)}ms`);
  ambient.place(); // [M-UI-SCREENS]［常の動き］組み直した脚本へ粒の層と呼吸を移す
}

function finishScript(): void {
  const finished = script;
  script = null;
  lastScriptNode = scriptRoot.firstElementChild instanceof HTMLElement ? scriptRoot.firstElementChild : null;
  scriptRoot.replaceChildren();
  syncCueShowing();
  finished?.onDone();
  if (script === null && onIntermission()) {
    intermissionGuard.start(performance.now());
    pointerStill.start();
  }
}

function onIntermission(): boolean {
  return session !== null && screenOf(session.data.run) === 'INTERMISSION' && overlay === 'NONE';
}

// 脚本を含むすべての画面でポインタの位置を控える。
for (const type of ['mousemove', 'mousedown'] as const) {
  window.addEventListener(type, (event) => pointerStill.moveTo(event.clientX, event.clientY), true);
}

// [M-UI-SCREENS]「脚本に続く継承の場」画面は選択のたびに組み直すため、組み直しても残る器で受ける。
for (const type of ['mousedown', 'click']) {
  screenRoot.addEventListener(
    type,
    (event) => {
      if (onIntermission() && (intermissionGuard.blocks(performance.now()) || pointerStill.blocks())) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

function afterScriptInput(): void {
  if (script === null) {
    return;
  }
  if (script.player.done) {
    finishScript();
    return;
  }
  runDirectives(script.player.currentDirectives);
  drawScript();
}

// 描画フレームごとの文字送り。実時刻を用いない（[M-UI-PLAYBACK] と同じくフレーム同期）。
// 提示が終わった直後に次の提示が始まることがあるため、ループは1本に限る。
let scriptLoopRunning = false;

function scriptFrame(): void {
  if (script !== null) {
    const before = script.player.currentDirectives;
    script.player.tick(config.textSpeed);
    if (script.player.done) {
      finishScript();
    } else {
      if (script.player.currentDirectives !== before) {
        runDirectives(script.player.currentDirectives);
      }
      drawScript();
    }
  }
  if (script === null) {
    scriptLoopRunning = false;
    return;
  }
  window.requestAnimationFrame(scriptFrame);
}

function ensureScriptLoop(): void {
  if (!scriptLoopRunning) {
    scriptLoopRunning = true;
    window.requestAnimationFrame(scriptFrame);
  }
}

// レコード列を1回の提示として再生し、終えたら onDone を呼ぶ。再生するレコードがなければ直ちに呼ぶ。
// awakening は供犠の後の〈目覚め〉の提示であること（寄りの燈を置く。[S-BG-INTERMISSION]「寄りの燈」）。
function playScript(segments: readonly ScriptSegment[], sceneId: string, onDone: () => void, awakening = false, victory = false, overBattle = false): void {
  const player = new ScriptPlayer(
    segments.filter((segment) => segment.records.length > 0),
    overBattle,
    victory ? victoryPairAt : null,
    textBelowAt,
  );
  if (player.done) {
    onDone();
    return;
  }
  scriptSkipped = false;
  script = { player, hue: sceneHue(sceneId), sceneId, onDone, awakening, victory, overBattle };
  runDirectives(player.currentDirectives);
  drawScript();
  ensureScriptLoop();
}

// [M-UI-SCREENS]［開発用のシナリオ確認］選んだ項目の提示を順に再生し、終えたら一覧へ戻る。
function playReview(steps: readonly ReviewStep[], index = 0): void {
  const step = steps[index];
  if (step === undefined) {
    closeReview();
    return;
  }
  review = step;
  const enemyId = scenes[step.sceneId].enemy_id;
  // 戦闘中は立ち姿、撃破後は倒れの画の敵を、既定のマスに置く。
  victoryStage = {
    heroPos: DEFAULT_HERO_POS,
    foePos: DEFAULT_FOE_POS,
    foeUrl: step.kind === 'CUE' ? figureOf('ENEMY', enemyId) : fallenFoeOf(scenes[step.sceneId].order + 1),
    foeStanding: step.kind === 'CUE',
  };
  playScript(step.segments, step.sceneId, () => playReview(steps, index + 1), step.kind === 'WAKE', step.kind === 'CUE' || step.kind === 'CLEAR');
}

function closeReview(): void {
  script = null;
  review = null;
  victoryStage = null;
  scriptRoot.replaceChildren();
  render();
}

// 脚本は描画フレームごとに組み直すため、「飛ばす」と同じく押した時点で受ける。
function reviewBar(caption: string): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'scenario-review-bar';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'script-skip';
  back.textContent = '一覧へ戻る';
  back.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      event.preventDefault();
      closeReview();
    }
  });
  bar.append(back, document.createTextNode(caption));
  return bar;
}

// [S-SCRIPT-TRIGGER] SCENE_INTRO：バトル開始前演出フェーズに入ったとき1度提示する。
function presentIntro(): void {
  if (session === null || session.data.run.phase !== 'PRE_BATTLE') {
    introShown = false;
    return;
  }
  if (introShown || script !== null) {
    return;
  }
  introShown = true;
  const sceneId = session.data.run.current_scene_id;
  // 開幕の脚本が無いときは、呼び出し元の描画がそのままバトルを開始する（描画を入れ子にしない）。
  let immediate = true;
  playScript([triggerSegment('SCENE_INTRO', sceneId)], sceneId, () => {
    if (immediate) {
      return;
    }
    const finished = scriptSkipped ? null : lastScriptNode;
    render();
    if (finished !== null && session?.data.run.phase === 'BATTLE') {
      bridgeScriptOut(finished, true);
    }
  });
  immediate = false;
}

// [M-UI-SCREENS]「脚本からのつなぎ」［バトルからインターミッションへのつなぎ］終えた脚本の提示を、描き替えた画面の上に
// 残し、本文を消して背景を下の画面の明るさへ戻してから溶かす。背景と立ち絵は下の画面と同じ位置に描いてあり
// （[M-UI-SCRIPT]「画面の上の位置」）、動かさない。toBattle はバトル画面へ移るとき（ステップ0で時間停止したときは
// 静止中の明るさへ、進み始めたときは戦域の明るさへ戻す）。
function bridgeScriptOut(node: HTMLElement, toBattle: boolean): void {
  node.classList.remove('fade-in');
  node.classList.add('to-battle');
  node.classList.toggle('to-scene', !toBattle);
  node.classList.toggle('to-running', toBattle && !isTimeStopped());
  if (toBattle && !config.simplifyEffects) {
    drawSword(node);
  }
  fadeAway(node);
}

// [S-LOOK-SEIN]「剣を抜く所」「抜刀と納刀」溶かす前の脚本の提示で、本文が消えてから剣を抜く。
function drawSword(node: HTMLElement): void {
  for (const figure of node.querySelectorAll<HTMLImageElement>('.script-figure.mine .figure-img:not(.breath-upper)')) {
    const art = SWORD_ARTS.find((entry) => entry.sheathed === figure.getAttribute('src') && entry.frames.length > 0);
    if (art === undefined) {
      continue;
    }
    node.classList.add('draws-sword'); // 抜き終えてから溶かす（style.css）
    stopIdle(figure);
    playSword(
      [figure],
      (elapsed) => drawFigureAt(art, elapsed),
      art.drawn,
      DRAW_SOUND,
      () => figure.isConnected,
      () => node.classList.add('drew-sword'),
    );
  }
}

// ［バトルからインターミッションへのつなぎ］決着の盤面の写しを、描き替えた画面の上に残して溶かす。
function bridgeBoardOut(board: HTMLElement): void {
  board.classList.add('bridge-board');
  fadeAway(board);
}

// ［継承の場から従者の補充へのつなぎ］継承の場の写しから、補充の場に描き続ける背景・セイン・従者・灰と火の粉を除き、
// 倒れた敵・名札・見出し・下の欄だけを溶かす。補充の画面の新しく現れる要素は、同じ長さで溶けて現れる。
function bridgeIntermissionOut(node: HTMLElement): void {
  node.classList.add('bridge-im-out');
  screenRoot.firstElementChild?.classList.add('rf-arrive');
  fadeAway(node);
}

function fadeAway(node: HTMLElement): void {
  node.addEventListener('animationend', (event) => {
    if (event.target === node) {
      node.remove();
    }
  });
  bridgeRoot.append(node);
}

// [S-SCRIPT-TRIGGER]【バトル中の契機】表示側の契機判定。成立した契機は再生済みとして控え、再生を待たせる。
// バトル中のセーブからの再開ではセッションが作られる前に歩進するため、シーンはセーブから与える。
const cueAtFor =
  (sceneId: string) =>
  (state: BattleState): boolean => {
    const due = cueTracker.take(state, sceneId, scripts);
    dueCues = due;
    return due.length > 0;
  };

// [M-UI-GUIDE]「取消」被弾した後、誘導を示せる時間停止を待っているか。
function awaitsUndoGuide(sceneId: string): boolean {
  return sceneId === GUIDE_SCENE && guideStruck && !guideLearned.has('UNDO');
}

const advanceOptions = (maxSteps: number, sceneId: string = requireSession().data.run.current_scene_id): AdvanceOptions => ({
  maxSteps: Math.max(maxSteps, 1),
  // [M-UI-PLAYBACK]「再生中に止めない動き出し」1歩進めるときと、「取消」の誘導を待つ間は、すべての動き出しで止める。
  passIdleFoe: loop.speed !== 'PAUSE' && !awaitsUndoGuide(sceneId),
  ...(awaited === null ? {} : { awaited }),
  cueAt: cueAtFor(sceneId),
  cuesRemain: () => cueTracker.remains(sceneId, scripts),
});

function cueSegments(anchors: readonly string[]): ScriptSegment[] {
  return anchors.map((anchor) => triggerSegment('BATTLE_CUE', anchor));
}

// 契機で止まったバトルを、脚本の提示の後に続ける。
function playDueCues(): void {
  const sceneId = requireSession().data.run.current_scene_id;
  const anchors = dueCues;
  dueCues = [];
  playScript(
    cueSegments(anchors),
    sceneId,
    () => {
      battleResult = 'RUNNING';
      runAdvance(() => resumeBattle(requireSession(), ctx, advanceOptions(stepsPerFrame(loop.speed))));
      render();
    },
    false,
    false,
    true,
  );
}

// 勝利の決着：撃破後（SCENE_CLEAR）→ 種別Aの残響 の順に1回の提示とする。未再生の契機は、勝利するステップの手前で止めて
// 戦闘中の提示として再生し終えている（advanceOptions の cuesRemain）。即時型アクションで決着したときに限り、先頭に続ける。
function playClearScripts(clearedSceneId: string): void {
  const current = requireSession();
  const won = current.won_battle_state ?? null;
  const finalCues = won === null ? [] : cueTracker.take(won, clearedSceneId, scripts);
  current.won_battle_state = null;
  const echoes = current.cleared_echoes ?? [];
  current.cleared_echoes = [];
  // [M-UI-SCREENS]［バトルからインターミッションへのつなぎ］「撃破後の脚本から継承の場へ」脚本が無ければ呼び出し元が描く。
  let immediate = true;
  playScript(
    [...cueSegments(finalCues), triggerSegment('SCENE_CLEAR', clearedSceneId), echoSegment(echoes)],
    clearedSceneId,
    () => {
      if (immediate) {
        return;
      }
      const finished = scriptSkipped ? null : lastScriptNode;
      render();
      if (finished !== null) {
        bridgeScriptOut(finished, false);
      }
    },
    false,
    true,
  );
  immediate = false;
}

// [M-UI-INTERMISSION]「確認でのHPの提示」少ないHPのまま次の戦いへ進むときの主人公。幕の移りでは全回復するため示さない。
function lowHpHero(run: RunState): HeroView | null {
  const hero = heroView(run, HERO_INIT_UNIT.display_name, actionName, masters);
  return run.intermission_stage !== 'TRANSITION' && isLowHp(hero) ? hero : null;
}

function openConfirm(
  baseId: string,
  rows: readonly string[],
  onConfirm: () => void,
  bundles: Readonly<Record<string, BundleValues>> = {},
  afterScript = false,
  lowHp: HeroView | null = null,
): void {
  if (afterScript) {
    dialogGuard.start(performance.now());
  }
  dialog = {
    headText: resolveString(`${baseId}_HEAD`),
    bodyText: strings.resolve(baseId, { common: commonKeys(), bundles }),
    rows,
    lowHp,
    buttonText: resolveString(`${baseId}_BTN`),
    onConfirm: () => {
      overlay = 'NONE';
      dialog = null;
      onConfirm();
    },
    afterScript,
  };
  overlay = 'CONFIRM';
  render();
}

// [I-ENV-WORKER] 当該シーンの探索ワーカーを繋ぐ。バトルの進行より先に行う必要がある。
// 決定主体が不在のまま進行させると、敵軍が常にパスとなり時間停止事由が成立しない。
function attachClient(sceneId: string): void {
  resetUndoMarks();
  resetActionListScroll(); // [M-UI-SCROLL]「スクロール位置の保持」バトルの開始で先頭へ戻す
  client?.dispose();
  deferredFoeResume = false;
  client = new AiDecisionClient(
    createAiWorkerPort(),
    sceneId,
    () => {
      if (holdsBattleTime()) {
        deferredFoeResume = true; // 示し終えるまで・重ねて開いた画面を閉じるまで待つ（再生の進行が続きを進める）
        return;
      }
      // 応答後の再開も再生速度に従う（停止中は1ステップのみ進めて静止させる）。
      stepForward(stepsPerFrame(loop.speed));
      render();
    },
    () => session?.pending_step, // [I-ENV-WORKER]「先読み」要求の時点の中断状態を添える
  );
}

// [M-UI-SCREENS]［開発用のシーン選択］「敵マスターの HP を1にして始める」の切り替えと、選んだシーンのバトル開始で一度だけ行う扱い。
let devFoeHpOne = false;
let devFoeHpOnePending = false;

function applyDevFoeHpOne(): void {
  if (!devFoeHpOnePending) {
    return;
  }
  devFoeHpOnePending = false;
  for (const unit of session?.data.run.battle_state?.units ?? []) {
    if (unit !== null && unit.side === 'FOE' && unit.unit_kind === 'MASTER') {
      unit.hp = 1;
    }
  }
}

function startScene(): void {
  const scene = currentScene();
  victoryStage = null;
  attachClient(scene.scene_id);
  clearOutcome();
  guideStruck = false;
  cueTracker.reset(); // ステップ0の生成
  // [M-UI-SCREENS]［バトル開始前の画面を置かない］「開幕の扱い」既定の再生速度で始め、ステップ0で自動時間停止が
  // 成立したときだけ止まる（開幕に限って止めることはしない）。
  loop.speed = config.defaultPlaybackSpeed;
  battleUiPending = true;
  openingHelps = true;
  // ステップ0の生成だけを行い、続きは再生の進行に任せる（「脚本からのつなぎ」の間は進めない）。
  battleWatchDefault = config.watchDefault;
  runAdvance(() =>
    startBattle(requireSession(), ctx, {
      ...advanceOptions(1),
      watchDefault: config.watchDefault,
    }),
  );
  applyDevFoeHpOne();
  loop.start();
  render();
}

// [M-UI-SCREENS]［バトル開始前の画面を置かない］「脚本からのつなぎ」開幕の脚本をバトル画面へ溶かしている間か。
// この間はバトルの時間を進めない。「初出の解説」を提示している間も進めない。
function bridgingIntoBattle(): boolean {
  return bridgeRoot.querySelector(':scope > .script-screen.to-battle:not(.to-scene)') !== null;
}

// [M-UI-SCREENS]「開幕の扱い」バトル画面を示し終えるまで（つなぎが溶け、盤面の立ち絵の画が揃うまで）時間を進めない。
let battleUiPending = false;
// 進めない間に届いた敵軍の応答。示し終えてから続きを進める。
let deferredFoeResume = false;

function battleUiShown(): boolean {
  if (!battleUiPending) {
    return true;
  }
  if (bridgingIntoBattle()) {
    return false;
  }
  for (const image of screenRoot.querySelectorAll<HTMLImageElement>('.board img.figure-img')) {
    if (image.getAttribute('src') === null || !image.complete) {
      return false; // 画が解けて描かれるまで待つ（art.ts setFigureSource）
    }
  }
  battleUiPending = false;
  return true;
}

// [M-UI-SCREENS]［重畳する要素］設定・辞典・確認など、重ねて開いている間はバトルの時間を進めない。
function holdsBattleTime(): boolean {
  return overlay !== 'NONE' || !battleUiShown();
}

// [M-DATA-HELPMASTER]［初出キー］未読の初出解説が残っていれば、次の1件を重ねて提示する。
// [M-UI-SCREENS]［バトル開始前の画面を置かない］「初出の解説」バトル画面に入った直後に重ねる。
function presentFirstSight(): void {
  if (!openingHelps || session === null || session.data.run.phase !== 'BATTLE' || overlay !== 'NONE' || script !== null) {
    return;
  }
  const { run, meta } = session.data;
  const next = firstSightHelps(scenes[run.current_scene_id], helps, meta.help_seen)[0] ?? null;
  firstSightHelpId = next;
  overlay = next === null ? 'NONE' : 'FIRST_SIGHT';
  openingHelps = next !== null;
}

// [M-UI-SCREENS]［バトル開始前の画面を置かない］開幕の脚本を終えたら（無ければ直ちに）バトルを開始する。
function startAfterIntro(): boolean {
  if (session === null || session.data.run.phase !== 'PRE_BATTLE' || !introShown || script !== null || overlay !== 'NONE') {
    return false;
  }
  startScene();
  return true;
}

// [M-UI-GUIDE]「習得の記録」初めから遊ぶ人に誘導を示すため、覚えた操作の記録を消す。
function forgetGuide(): void {
  guidePassShows = 0;
  guideLearned = new Set();
  saveGuide(window.localStorage, guideLearned);
}

const screenHandlers: ScreenHandlers = {
  onOpenSceneSelect: () => {
    overlay = 'SCENE_SELECT';
    render();
  },
  onOpenScenarioReview: () => {
    overlay = 'SCENARIO_REVIEW';
    render();
  },
  onNewGame: () => {
    const existing = window.localStorage.getItem(SAVE_KEY);
    const begin = (): void => {
      forgetGuide();
      session = newGameSession(ctx);
      victoryStage = null;
      render();
    };
    if (existing === null) {
      begin();
      return;
    }
    openConfirm('STR_CONFIRM_NEWGAME', [], begin); // セーブデータ破棄の確認（[M-META-SAVEDATA]）
  },
  onContinue: () => {
    const serialized = window.localStorage.getItem(SAVE_KEY);
    if (serialized === null) {
      return;
    }
    const saved = peekSave(serialized);
    if (saved === null) {
      return; // ［データバージョン］不一致はマイグレーションせず拒否する
    }
    // ［バトル中の保存を行わない］バトル中のセーブは再開処理を伴うため、先にワーカーを繋ぐ。
    const resumesBattle = saved.run.phase === 'BATTLE';
    if (resumesBattle) {
      attachClient(saved.run.current_scene_id);
      loop.speed = config.defaultPlaybackSpeed;
    }
    cueTracker.reset(); // バトル中のセーブからの再開はステップ0の生成直後から
    battleWatchDefault = config.watchDefault;
    const loaded = loadGame(serialized, ctx, {
      ...advanceOptions(stepsPerFrame(config.defaultPlaybackSpeed), saved.run.current_scene_id),
      watchDefault: config.watchDefault,
    });
    if (!loaded.ok) {
      return;
    }
    session = loaded.session;
    victoryStage = null; // [M-UI-INTERMISSION]「並び」再開では決着の時点の位置を持たない
    battleResult = loaded.battle ?? 'PAUSED';
    if (resumesBattle) {
      loop.start();
    }
    render();
  },
  onOpenConfig: () => {
    overlay = 'CONFIG';
    render();
  },
  onOpenDictionary: () => {
    overlay = 'DICTIONARY';
    render();
  },
  onCloseOverlay: () => {
    // ［既読の管理］初出の自動提示を読み終えた時点で既読とし、保存する（[M-META-SAVEDATA]［保存契機］）。
    if (overlay === 'FIRST_SIGHT' && firstSightHelpId !== null) {
      requireSession().data.meta.help_seen[firstSightHelpId] = true;
      autosave(requireSession(), ctx);
      firstSightHelpId = null;
      overlay = 'NONE';
      presentFirstSight();
      render();
      return;
    }
    overlay = 'NONE';
    dialog = null;
    render();
  },
  onConfigChange: (next, redraw = true) => {
    audio.setVolumes(next.bgmVolume, next.seVolume); // [M-UI-CONFIG] 音量設定の適用
    config = next;
    saveConfig(window.localStorage, config);
    if (redraw) {
      render();
    }
  },
  onShowHelp: () => {
    // [M-DATA-HELPMASTER]［随時参照］閲覧は既読状態を書き換えない。既読は初出の自動提示で立てる。
    overlay = 'DICTIONARY';
    render();
  },
  // [M-INHERIT-POOL]［継承の予定とまとめての確定］予定は確定操作ではない。同じ継承先を選び直すと外す。
  onPlanInherit: (attendantId, target: InheritTarget) => {
    const { picks } = inheritPlan();
    if (sameTarget(picks.get(attendantId), target)) {
      picks.delete(attendantId);
      selectedAttendantId = attendantId;
    } else {
      picks.delete(attendantId); // 取消が最後に選んだ予定から外せるよう、挿入順の末尾へ移す
      picks.set(attendantId, target);
      selectedAttendantId = nextUnplanned(requireSession().data.run, picks, attendantId) ?? attendantId;
    }
    render();
  },
  onCommitInherit: () => {
    commitInheritPlan();
  },
  onSelectAttendant: (attendantId) => {
    selectedAttendantId = attendantId;
    render();
  },
  // [M-PROG-SACRIFICE] 種別Dの残響 → 確定ダイアログ → 確定 → 〈目覚め〉 の順に提示する（[M-META-ECHO]・[S-WAKE-DESIGN]）。
  onSacrifice: (attendantId) => {
    const bundles = {
      ATTENDANT: attendantBundle(attendantId),
      SACRIFICE: { PartyCountAfter: requireSession().data.run.party.length - 1 },
    };
    const sceneId = requireSession().data.run.current_scene_id;
    const confirm = (afterScript: boolean): void =>
      openConfirm(
        'STR_CONFIRM_SACRIFICE',
        [],
        () => {
          // [M-UI-INTERMISSION]「供犠の演出」確認を閉じた場で、目覚めの画へ替えて燃やし、燃え尽きてから確定して〈目覚め〉へ進む。
          render();
          // [M-DATA-AUDIO-CUE] SACRIFICE：従者が燃え始めた時。その前に演出を飛ばした場合は鳴らさない。
          const burnSound = window.setTimeout(() => playSe('SACRIFICE'), AWAKE_HOLD_MS);
          playSacrifice(attendantId, awakeFigureOf(attendantId), config.simplifyEffects, () => {
            window.clearTimeout(burnSound);
            confirmSacrifice(requireSession(), ctx, attendantId);
            notice = strings.resolve('STR_SACRIFICE_DONE', { common: commonKeys(), bundles: { ATTENDANT: attendantBundle(attendantId) } });
            playScript([triggerSegment('SACRIFICE_EXECUTE', attendantId)], sceneId, () => render(), true);
            render();
          });
        },
        bundles,
        afterScript,
      );
    const echoId = openSacrificeConfirm(requireSession(), ctx, attendantId);
    if (echoId === null) {
      confirm(false);
      return;
    }
    playScript([echoSegment([echoId])], sceneId, () => confirm(true));
  },
  onSettleIntermission: () => {
    const current = requireSession();
    // ［継承の予定とまとめての確定］予定を残したまま進むと、選んだつもりの継承が失効する。先に実行するかを確かめる。
    if (current.data.run.phase === 'INTERMISSION' && plannedPicks(current.data.run, masters, inheritPlan().picks).length > 0) {
      openConfirm('STR_CONFIRM_INHERIT_PLAN', [], () => commitInheritPlan());
      return;
    }
    // [M-INHERIT-POOL]［継承枠の失効］どの従者の枠が失効するかを明示した確認を1度だけ行う。
    // アクト最終シーンのクリア後は、補充の画面へ進む操作で失効するため、その前に確かめる。
    const forfeited = forfeitingSlots(current.data.run);
    const rows = forfeited.map((slot) =>
      strings.resolve('STR_CONFIRM_FORFEIT_ROW', { common: commonKeys(), bundles: { ATTENDANT: attendantBundle(slot.attendant_id) } }),
    );
    const toRefill = (): void => {
      // [M-UI-SCREENS]［継承の場から従者の補充へのつなぎ］継承の場を描き替えた補充の画面の上に残して溶かす。
      const previous = screenRoot.firstElementChild;
      enterTransition(current, ctx); // アクト移行の段（[M-PROG-REFILL]）へ進む
      refillGlide = true;
      render();
      refillGlide = false;
      if (previous instanceof HTMLElement && previous.classList.contains('screen-intermission')) {
        bridgeIntermissionOut(previous);
      }
    };
    if (canEnterTransition(current.data.run, masters)) {
      if (forfeited.length === 0) {
        toRefill();
        return;
      }
      openConfirm('STR_CONFIRM_FORFEIT', rows, () => {
        render(); // 確認を閉じた継承の場から溶かす
        toRefill();
      });
      return;
    }
    openConfirm(forfeited.length === 0 ? 'STR_CONFIRM_IM_COMMIT' : 'STR_CONFIRM_FORFEIT', rows, () => {
      const settle = (): void => {
        settleIntermission(requireSession(), ctx);
        notice = resolveString('STR_IM_COMMIT_DONE');
        render();
      };
      const { run } = requireSession().data;
      if (run.intermission_stage !== 'TRANSITION') {
        settle();
        return;
      }
      // [S-SCRIPT-TRIGGER] ACT_TRANSITION：アクト移行決済の直前。anchor は移行元アクト番号。
      const fromAct = String(scenes[run.current_scene_id].act - 1);
      playScript([triggerSegment('ACT_TRANSITION', fromAct)], run.current_scene_id, settle);
    }, {}, false, lowHpHero(current.data.run));
  },
  // [M-PROG-REFILL] 補充の確定確認。対象は行として並べる（[M-DATA-STRINGS]［複数対象の提示］）。
  onRefill: (attendantId) => {
    const row = strings.resolve('STR_CONFIRM_REFILL_ROW', {
      common: commonKeys(),
      bundles: { ATTENDANT: attendantBundle(attendantId) },
    });
    openConfirm('STR_CONFIRM_REFILL', [row], () => {
      confirmRefill(requireSession(), ctx, attendantId);
      playSe('RECRUIT'); // [M-DATA-AUDIO-CUE] RECRUIT：候補を迎え入れた時
      notice = resolveString('STR_REFILL_DONE');
      render();
    });
  },
  // [M-REWIND-UNDO]［確認を挟まない］1クリックで即時に適用する。
  // 履歴が空の場合は適用せず、その旨を提示する（[M-STATE-HISTORY]）。
  onUndo: () => {
    if (requireSession().data.run.phase === 'BATTLE') {
      learnGuide('UNDO');
    }
    // ［継承の予定とまとめての確定］予定が残る間は、最後に選んだ予定を外す。巻き戻しには数えない。
    if (requireSession().data.run.phase === 'INTERMISSION') {
      const { picks } = inheritPlan();
      const last = [...picks.keys()].at(-1);
      if (last !== undefined) {
        picks.delete(last);
        selectedAttendantId = last;
        notice = '';
        playSe('UI_CANCEL');
        render();
        return;
      }
    }
    if (!canUndo(requireSession())) {
      notice = resolveString('STR_UNDO_UNAVAILABLE');
      render();
      return;
    }
    applyUndo(() => undo(requireSession(), ctx));
  },
  // [M-REWIND-UNDO]「戻る時点を選ぶ」
  onUndoTo: (index) => {
    overlay = 'NONE';
    deferredFoeResume = false; // 一覧を開いている間に届いた応答は、巻き戻す前のもの
    learnGuide('UNDO');
    applyUndo(() => undoTo(requireSession(), ctx, index));
  },
  // [M-REWIND-ROLLBACK]「入口」過去インターミッションへのロールバックの選択。バトル画面・インターミッション画面・従者補充画面から開く。
  onOpenRollback: () => {
    overlay = 'ROLLBACK';
    render();
  },
  onRollbackBattle: () => {
    openConfirm('STR_CONFIRM_ROLLBACK_BATTLE', [], () => {
      client?.invalidate();
      deferredFoeResume = false; // 確認を開いている間に届いた応答は、巻き戻す前のもの
      // 再開は再生速度に従う（1回の呼び出しで時間停止まで進めきらない）。
      cueTracker.reset(); // ステップ0へ巻き戻す
      resetUndoMarks();
      resetActionListScroll(); // [M-UI-SCROLL]「スクロール位置の保持」再挑戦でも先頭へ戻す
      clearOutcome(); // 決着の提示は、やり直したバトルには残さない
      runAdvance(() => rollbackBattle(requireSession(), ctx, advanceOptions(stepsPerFrame(loop.speed))));
      restartLoopInBattle();
      render();
    });
  },
  // [M-REWIND-ROLLBACK] 過去インターミッションへの復帰。復帰先より後のスナップショットは破棄される。
  onRollbackIntermission: (order) => {
    // ［複数対象の提示］破棄されるインターミッション（復帰先より後の段）を行として並べる。
    // 行の文言は束を持たないため、再走の行き先と同じ表示でどの段かを添える。
    const rows = rollbackTargets()
      .filter((candidate) => candidate.order > order)
      .map((candidate) => `${resolveString('STR_CONFIRM_ROLLBACK_IM_ROW')}：${candidate.sceneNumber} ${candidate.sceneName} の前`);
    if (order === FIRST_BATTLE_ORDER) {
      openConfirm('STR_CONFIRM_ROLLBACK_FIRST', rows, () => {
        leaveBattle();
        rollbackToFirst(requireSession(), ctx);
        inheritPlanState = null;
        resetActionListScroll();
        startScene();
      });
      return;
    }
    openConfirm('STR_CONFIRM_ROLLBACK_IM', rows, () => {
      leaveBattle();
      rollbackIntermission(requireSession(), ctx, order);
      inheritPlanState = null;
      render();
    });
  },
};

// 一度だけ提示するシステム文言を取り出す（取り出したら消える）。
function takeNotice(): string {
  const text = notice;
  notice = '';
  return text;
}

// 時間を進める。自動時間停止中は確定操作2（ステップ進行確定・[M-STATE-HISTORY]）として
// 停止を解いてから進め、停止していない場合はそのまま続きを進める。
function stepForward(maxSteps: number): void {
  const session = requireSession();
  const state = session.data.run.battle_state;
  const steps = Math.max(maxSteps, 1);
  runAdvance(() =>
    state !== null && state.pause_reason !== null
      ? resumeTime(session, ctx, advanceOptions(steps))
      : resumeBattle(session, ctx, advanceOptions(steps)),
  );
}

// バトルの進行を1回行う。決着した場合は勝敗を提示する（[M-PIPE-P5-DISCARD]・[M-DATA-STRINGS]）。
// 勝利の決済では current_scene_id が次のシーンへ進むため、敵の名は進行の前に控える。
function runAdvance(advance: () => BattleResult): BattleResult {
  const sceneId = session?.data.run.current_scene_id ?? '';
  const enemy = session === null ? undefined : enemies[scenes[sceneId]?.enemy_id ?? ''];
  const result = advance();
  battleResult = result;
  if (result !== 'RUNNING' && result !== 'AWAIT_FOE' && result !== 'CUE') {
    awaited = null; // 止まったら、事由によらず待つ手を解く
  }
  if (result === 'CUE') {
    playDueCues();
    return result;
  }
  // [M-DATA-AUDIO-CUE] WATCH_PAUSE：監視条件の立ち上がりエッジによる自動時間停止時。
  const pauseCode = session?.data.run.battle_state?.pause_reason?.code;
  if (pauseCode === 'WATCH_MET' || pauseCode === 'AWAIT_READY') {
    playSe('WATCH_PAUSE');
  }
  if (result === 'WIN' || result === 'LOSS') {
    const disbandMs = figureMotion.disband(); // [M-UI-HUD]「仮身の結びとほどけ」「決着のとき」
    playSe(result === 'WIN' ? 'VICTORY' : 'DEFEAT'); // [M-DATA-AUDIO-CUE] 決着時
    const lossId = lifePaid ? 'STR_RESULT_LOSE_SUICIDE' : 'STR_RESULT_LOSE';
    const text = strings.resolve(result === 'WIN' ? 'STR_RESULT_WIN' : lossId, {
      common: commonKeys(),
      bundles: { ENEMY: { EnemyName: enemy?.display_name ?? '─', EnemyRoleName: enemy?.role_name ?? '─' } },
    });
    showOutcome(result, endsAct(sceneId));
    // 勝利は画面がインターミッションへ移るため一度だけの提示とし、敗北は選ぶまで残す。
    if (result === 'WIN') {
      notice = text;
      showFallenPlates(stageElement, valueChanges); // 決着の直前の盤面を残すため、名札と帯だけを替える
      showVictoryText(stageElement, text); // [M-UI-HUD]「勝利の案内」
      holdFallenFoe(disbandMs, (skipped) => {
        // [M-UI-SCREENS]［バトルからインターミッションへのつなぎ］決着の盤面の写しを、撃破後の脚本（無ければ継承の場）の上で溶かす。
        const board = skipped ? null : (screenRoot.cloneNode(true) as HTMLElement);
        clearOutcome();
        victoryStage = captureVictoryStage();
        figureMotion.clear(); // 倒れの画を次のバトルへ持ち越さない
        valueChanges.clear();
        forecastTurns.clear();
        playClearScripts(sceneId);
        render();
        if (board !== null) {
          bridgeBoardOut(board);
        }
      });
    } else {
      // 「やり直しの案内」戻れる編成があるときだけ、継承を選び直せることを告げる
      const canReorganize = (session?.data.run.im_snapshots.length ?? 0) > 0;
      defeat = { text, note: resolveString(canReorganize ? 'STR_RESULT_RETRY' : 'STR_RESULT_RETRY_FIRST'), canReorganize };
    }
  }
  return result;
}

// [M-UI-HUD]「決着の提示」崩れ落ちの始まりに戦闘の UI を消し、終わりに勝敗の文を現す（style.css の .outcome-*）。
// 「残すHP」アクト最終シーンか。次のシーンが無いか、別のアクトに属する。
function endsAct(sceneId: string): boolean {
  const scene = scenes[sceneId];
  return Object.values(scenes).find((next) => next.order === scene.order + 1)?.act !== scene.act;
}

function showOutcome(result: 'WIN' | 'LOSS', actEnds: boolean): void {
  hideOutcome();
  const fallMs = figureMotion.fallDelay();
  const textMs = fallMs + (figureMotion.hasDowned(result === 'WIN' ? 'FOE' : 'MINE') ? FALL_MS : 0);
  outcomeTimers = [
    window.setTimeout(() => {
      screenRoot.classList.add('outcome-clearing');
      screenRoot.classList.toggle('outcome-dark', result === 'LOSS');
      screenRoot.classList.toggle('outcome-keep-hp', result === 'WIN' && !actEnds);
    }, fallMs),
    window.setTimeout(() => screenRoot.classList.add('outcome-text'), textMs),
  ];
}

function hideOutcome(): void {
  outcomeTimers.forEach((timer) => window.clearTimeout(timer));
  outcomeTimers = [];
  screenRoot.classList.remove('outcome-clearing', 'outcome-dark', 'outcome-keep-hp', 'outcome-text');
}

function clearOutcome(): void {
  defeat = null;
  defeatBoardShown = false;
  lifePaid = false;
  hideOutcome();
}

// [M-UI-HUD]【立ち絵の動き】「倒れの画」勝利の決着では、撃破後の脚本へ移る前に、盤面を止めたまま敵マスターの倒れた姿を示し、
// 決着のステップの発動の動きを再生する（「決着の一打」）。倒れた姿の間・動きの終わり・残りの仮身がほどけ終わる時点の最も遅いものまで待ち、
// セインが剣を納めてから移る（[S-LOOK-SEIN]「抜刀と納刀」）。
// 決着の後のセッションは既にインターミッションにあるため、この間は画面を組み直さず、決着の直前の盤面を残す。
// 盤面の操作は受け付けず、クリックで待たずに移れる。倒れの画も発動の動きも残りの仮身も無ければ直ちに移る。
const FALLEN_HOLD_MS = 1200; // 暫定値
let fallenHold: ((skipped: boolean) => void) | null = null;

// next の skipped は、クリックで待ちを飛ばしたか（［バトルからインターミッションへのつなぎ］「飛ばしたとき」）。
function holdFallenFoe(disbandMs: number, next: (skipped: boolean) => void): void {
  const waitMs = Math.max(disbandMs, figureMotion.playFrozen(), figureMotion.hasDowned('FOE') ? figureMotion.fallDelay() + FALLEN_HOLD_MS : 0);
  if (waitMs <= 0) {
    next(false);
    return;
  }
  const catcher = document.createElement('div');
  catcher.className = 'fallen-hold';
  const finish = (skipped: boolean): void => {
    if (fallenHold !== finish) {
      return;
    }
    fallenHold = null;
    window.clearTimeout(timer);
    catcher.remove();
    next(skipped);
  };
  const timer = window.setTimeout(() => sheatheOnBoard(() => fallenHold === finish, () => finish(false)), waitMs);
  catcher.addEventListener('mousedown', () => finish(true));
  fallenHold = finish;
  stageElement.append(catcher);
}

// [S-LOOK-SEIN]「抜刀と納刀」決着の盤面で、溶かす前にセインが剣を納める。コマの無い外套の版と演出の簡略化では直ちに終える。
function sheatheOnBoard(alive: () => boolean, done: () => void): void {
  const hero = session?.won_battle_state?.units.find((unit) => unit?.side === 'MINE' && unit.unit_kind === 'MASTER') ?? null;
  const art = SWORD_ARTS.find((entry) => entry.drawn === figureOf('HERO', null) && entry.frames.length > 0);
  const figures = hero === null || art === undefined || config.simplifyEffects ? [] : figureMotion.frozenFigures(hero.unit_id);
  if (art === undefined || figures.length === 0) {
    done();
    return;
  }
  playSword(figures, (elapsed) => sheatheFigureAt(art, elapsed), art.sheathed, SHEATHE_SOUND, alive, done);
}

// [M-UI-INTERMISSION]「並び」決着の時点のセインと敵マスターのマス。倒れの画を示しているマスを敵マスターの位置とする。
function captureVictoryStage(): { readonly heroPos: number; readonly foePos: number; readonly foeUrl: string | null } {
  const won = session?.won_battle_state ?? null;
  const heroUnit = won?.units.find((unit): unit is Unit => unit !== null && unit.side === 'MINE' && unit.unit_kind === 'MASTER');
  const foeUnit = won?.units.find((unit): unit is Unit => unit !== null && unit.side === 'FOE' && unit.unit_kind === 'MASTER');
  const downedPos = [0, 1, 2, 3].find((posIdx) => figureMotion.downedAt(posIdx)?.side === 'FOE');
  const foePos = downedPos ?? foeUnit?.pos_idx ?? DEFAULT_FOE_POS;
  const foeUrl = (downedPos === undefined ? null : figureMotion.downedAt(downedPos)?.url) ?? fallenFoeOf(currentScene().order);
  return { heroPos: heroUnit?.pos_idx ?? DEFAULT_HERO_POS, foePos, foeUrl };
}

// 進行中のバトルから離れる：再生ループと探索ワーカーを止める。
function leaveBattle(): void {
  loop.stop();
  client?.dispose();
  client = null;
  battleResult = 'PAUSED';
  clearOutcome();
  focusedInstanceId = null;
  effects.clear();
  resetUndoMarks();
  figureMotion.clear();
  valueChanges.clear();
  forecastTurns.clear();
}


// 時間を進めるときの速さ。PAUSE のときは直前に選んでいた再生速度へ戻す（[M-UI-PLAYBACK]「余白のクリックによる再開」）。
function playSpeed(): PlaybackSpeed {
  const fallback: PlaybackSpeed = config.defaultPlaybackSpeed === 'PAUSE' ? 'X1' : config.defaultPlaybackSpeed;
  return loop.speed === 'PAUSE' ? (lastPlaySpeed ?? fallback) : loop.speed;
}

const battleHandlers: BattleScreenHandlers = {
  onInstruct: (instanceId) => {
    const state = requireSession().data.run.battle_state;
    const unit = state?.units.find(
      (candidate) => candidate !== null && candidate.side === 'MINE' && candidate.acts.some((action) => action.instance_id === instanceId),
    );
    if (state === null || unit === null || unit === undefined) {
      return;
    }
    // 時間が進んでいる間は、描画とクリックの間にステップが進み実行可能でなくなることがある。
    if (!executableActions(state, unit).some((action) => action.instance_id === instanceId)) {
      return;
    }
    focusedInstanceId = null;
    awaited = null;
    learnGuide('CARD');
    guideStruck = false;
    noteOperation(instanceId);
    const instructed = guideView?.columns.flatMap((column) => column.cards).find((card) => card.instanceId === instanceId);
    if (instructed !== undefined && spendsPp(instructed)) {
      learnGuide('MARTIAL');
    }
    playSe('UI_CONFIRM'); // [M-DATA-AUDIO-CUE] UI_CONFIRM：指示確定時
    // 指示後の進行も再生速度に従う（確定だけで時間停止まで進めきらない）。
    runAdvance(() =>
      instruct(requireSession(), ctx, unit.unit_id, instanceId, advanceOptions(stepsPerFrame(loop.speed))),
    );
    render();
  },
  // [M-PIPE-SUICIDE]「命を払い切る指示（主人公）」確認を経て、HPの足りない手を実行する。
  onPayLife: (instanceId) => {
    const find = (): { state: BattleState; unit: Unit; action: Unit['acts'][number] } | null => {
      const state = session?.data.run.battle_state ?? null;
      const unit = state?.units.find((candidate) => candidate?.side === 'MINE' && candidate.unit_kind === 'MASTER') ?? null;
      const action = unit?.acts.find((candidate) => candidate.instance_id === instanceId);
      return state !== null && unit !== null && action !== undefined && isLifePayable(state, unit, action) ? { state, unit, action } : null;
    };
    const target = find();
    if (target === null) {
      return;
    }
    const { state, unit, action } = target;
    openConfirm(
      lifePayTakesEffect(state, unit, action) ? 'STR_CONFIRM_LIFE_EFFECT' : 'STR_CONFIRM_LIFE',
      [],
      () => {
        if (find() !== null) {
          focusedInstanceId = null;
          awaited = null;
          noteOperation(instanceId);
          lifePaid = true;
          runAdvance(() => instruct(requireSession(), ctx, unit.unit_id, instanceId, advanceOptions(stepsPerFrame(loop.speed)), true));
        }
        render();
      },
      { UNIT: { UnitName: HERO_INIT_UNIT.display_name, UnitHp: unit.hp } },
    );
  },
  onCancel: () => {
    focusedInstanceId = null; // 右クリックは注目も解く
    render();
  },
  onToggleWatch: (instanceId, kind: WatchKind) => {
    const state = requireSession().data.run.battle_state;
    setWatch(requireSession(), instanceId, kind, !(state?.watching[instanceId]?.[kind] ?? false));
    render();
  },
  // [M-UI-PLAYBACK]「使えるまで進める」思考を待つカードを待つ手とし、実行できるようになるまで進める。
  onAwait: (instanceId) => {
    if (awaited?.instanceId === instanceId) {
      if (performance.now() - awaitedSince >= AWAIT_CANCEL_GUARD_MS) {
        battleHandlers.onSpeed('PAUSE');
      }
      return;
    }
    const state = requireSession().data.run.battle_state;
    const unit = state?.units.find((candidate) => candidate?.side === 'MINE' && candidate.acts.some((action) => action.instance_id === instanceId)) ?? null;
    const action = unit?.acts.find((candidate) => candidate.instance_id === instanceId);
    if (state === null || unit === null || action === undefined || !isAwaitable(state, unit, action)) {
      return;
    }
    awaited = { unitId: unit.unit_id, instanceId, thought: unit.elapsed_thought };
    awaitedSince = performance.now();
    learnGuide('AWAIT');
    if (isTimeStopped()) {
      guideStruck = false;
      noteOperation(null);
      loop.speed = playSpeed();
      lastPlaySpeed = loop.speed;
      if (battleResult === 'PAUSED') {
        stepForward(stepsPerFrame(loop.speed));
      }
    }
    render();
  },
  // 1歩進める：時間停止を解いて1ステップだけ進め、再び静止させる。
  onResume: () => {
    awaited = null;
    learnGuide('RESUME');
    guideStruck = false;
    noteOperation(null);
    loop.speed = 'PAUSE';
    stepForward(1);
    render();
  },
  // [M-UI-PLAYBACK]「余白のクリックによる再開」設定した再生速度で進める。PAUSE のときは直前に選んでいた再生速度へ戻す。
  onResumeTime: () => {
    if (!isTimeStopped()) {
      return;
    }
    battleHandlers.onSpeed(playSpeed());
  },
  // 再生速度の選択。時間停止中に再生を選んだ場合は、ステップ進行確定として停止を解く。
  onSpeed: (speed) => {
    if (speed === 'PAUSE') {
      awaited = null;
    }
    if (speed !== 'PAUSE' && isTimeStopped()) {
      learnGuide('RESUME');
      guideStruck = false;
      noteOperation(null);
    }
    loop.speed = speed;
    if (speed !== 'PAUSE') {
      lastPlaySpeed = speed;
    }
    if (speed !== 'PAUSE' && battleResult === 'PAUSED') {
      stepForward(stepsPerFrame(speed));
    }
    render();
  },
  // 注目の記録のみ。提示は画面側がその場で描き替えるため再描画しない。
  onFocus: (instanceId) => {
    focusedInstanceId = instanceId;
    syncGuide();
  },
  // バトル画面からも共通の導線（取消・再走・中断・辞典・設定）を開く（[M-UI-SCREENS]［重畳する要素］）。
  onUndo: () => screenHandlers.onUndo(),
  onRollbackBattle: () => screenHandlers.onRollbackBattle(),
  onOpenRollback: () => screenHandlers.onOpenRollback(),
  // [M-UI-HUD]「盤面を見る」
  onShowBoard: () => {
    defeatBoardShown = true;
    hideOutcome();
    render();
  },
  onOpenUndoPoints: () => {
    overlay = 'UNDO_POINTS';
    render();
  },
  // [M-META-SAVEDATA]［バトル中の保存を行わない］中断はタイトルへ戻るのみ。再開は直近の
  // バトル開始時セーブからのロードとなる。
  onQuitBattle: () => {
    openConfirm('STR_CONFIRM_QUIT_BATTLE', [], () => {
      leaveBattle();
      session = null;
      victoryStage = null;
      render();
    });
  },
  onOpenConfig: () => screenHandlers.onOpenConfig(),
  onOpenDictionary: () => screenHandlers.onOpenDictionary(),
};

// バトル開始時に適用した「監視トグルの既定」（[M-UI-HUD]「監視トグルを出すカード」の比べる元）。
let battleWatchDefault = config.watchDefault;

function renderBattle(): HTMLElement | null {
  const state = requireSession().data.run.battle_state;
  if (state === null) {
    return null;
  }
  const view = buildBattleView({
    state,
    deps: stepDeps,
    naming,
    actionsOf: (current, unit) => heldOrder.actionsOf(current, unit, isTimeStopped()),
    watchDefault: battleWatchDefault,
  });
  guideView = view;
  const pauseText =
    state.pause_reason === null
      ? ''
      : pauseReasonText(state, state.pause_reason, {
          strings,
          common: commonKeys(),
          unitName: naming.displayName,
          unitRoleName: naming.roleName,
          actionName,
          interrupterOf: (unit, action) => interrupterOf(state, unit, action, stepDeps),
        });
  const host = document.createElement('div');
  host.className = BATTLE_HOST; // 論理解像度の高さを画面まで伝える器（[M-UI-VIEWPORT]）
  renderBattleScreen(
    host,
    {
      view,
      pauseText,
      noticeText: takeNotice(),
      defeat: defeat === null ? null : { ...defeat, canUndo: canUndo(requireSession()), boardShown: defeatBoardShown },
      undoneInstanceId,
      figureMotion,
      valueChanges,
      forecastTurns,
      focusedInstanceId,
      speed: loop.speed,
      stopped: battleResult === 'PAUSED',
      worldStopped: isTimeStopped(),
      awaitedInstanceId: awaited?.instanceId ?? null,
      rewind: rewindIndicator(),
      canPickUndo: undoPoints().length >= 2,
      focusFor: (id) => focusPreview(state, id, stepDeps, naming),
      // [M-UI-HUD]［判定語彙］相方に関する理由は文言マスタの完結した文。対象ユニットの束を供給する。
      lockText: (stringId, unitId) => {
        const unit = state.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
        return strings.resolve(stringId, {
          common: commonKeys(),
          bundles: unit === undefined ? {} : { UNIT: unitBundleOf(unit, { unitName: naming.displayName, unitRoleName: naming.roleName }) },
        });
      },
    },
    battleHandlers,
  );
  return host;
}

function renderScreen(): HTMLElement {
  if (session === null) {
    // タイトルの提示に必要なのはセーブの有無と周回の終了のみ。ロード（バトル中の再開処理）は行わない。
    const serialized = window.localStorage.getItem(SAVE_KEY);
    return renderTitle(
      { ...titleView(serialized === null ? null : peekSave(serialized)), sceneSelect: SCENE_SELECT },
      (id) => strings.resolve(id),
      screenHandlers,
    );
  }
  const { run, meta } = requireSession().data;
  const scene = scenes[run.current_scene_id];
  switch (screenOf(run)) {
    case 'PRE_BATTLE':
      // [M-UI-SCREENS]［バトル開始前の画面を置かない］開幕の脚本の下地のみ。脚本を終えるとバトルへ移る。
      return renderPreBattle({ sceneName: scene.display_name, sceneNumber: sceneNumberOf(scene.scene_id) });
    case 'BATTLE':
      return renderBattle() ?? renderEnding(screenHandlers);
    case 'INTERMISSION': {
      const selected =
        run.party.find((slot) => slot.attendant_id === selectedAttendantId)?.attendant_id ?? run.party[0]?.attendant_id ?? null;
      // ［継承の予定とまとめての確定］右欄は全員の予定を合わせた姿、資質の見込みはほかの従者の予定を実行した後の姿から組む。
      const plan = inheritPlan().picks;
      const picks = plannedPicks(run, masters, plan);
      const heroNow = heroView(run, HERO_INIT_UNIT.display_name, actionName, masters);
      const heroPlanned = picks.length === 0 ? heroNow : heroView(projectPicks(run, masters, picks), HERO_INIT_UNIT.display_name, actionName, masters);
      const others = projectPicks(run, masters, picks.filter((pick) => pick.attendantId !== selected));
      const plannedLabel = (attendantId: string): string | null => {
        const target = picks.find((pick) => pick.attendantId === attendantId)?.target;
        return target === undefined ? null : target.kind === 'MAX_HP' ? '最大HP加算' : actionName(target.class_id);
      };
      return renderIntermission(
        {
          rewind: rewindIndicator(),
          objectiveStringId: objectiveStringId(scene.order),
          sceneName: scene.display_name,
          sceneNumber: sceneNumberOf(scene.scene_id),
          slots: run.party.map((slot) => ({
            attendantId: slot.attendant_id,
            name: attendantName(ATTENDANT_MASTERS, slot.attendant_id),
            epithet: attendantEpithet(ATTENDANT_MASTERS, slot.attendant_id),
            inheritState: slot.inherit_state,
            canSacrifice: canSacrifice(run, slot.attendant_id),
            plannedLabel: plannedLabel(slot.attendant_id),
          })),
          lineup: actLineup(run, masters).map((attendantId) => ({
            attendantId,
            name: attendantName(ATTENDANT_MASTERS, attendantId),
            epithet: attendantEpithet(ATTENDANT_MASTERS, attendantId),
          })),
          fallenFoe: fallenFoeOf(scene.order),
          heroFigure: sheathedHero(),
          heroX: cellCenterX(victoryStage?.heroPos ?? DEFAULT_HERO_POS),
          foeX: cellCenterX(victoryStage?.foePos ?? DEFAULT_FOE_POS),
          // 選択が失われた場合（供犠・決済）は先頭の従者へ戻す。
          selectedAttendantId: selected,
          hero: heroPlanned,
          heroChanged: changedRows(heroNow, heroPlanned),
          planCount: picks.length,
          planTotal: run.party.filter((slot) => slot.inherit_state === 'UNUSED').length,
          // 継承権を使い切った（または継承できる資質がない）時点で供犠を選べるようにする。
          inheritDone: run.party.every((slot) => slot.inherit_state !== 'UNUSED') || inheritPool(run, masters).length === 0,
          pool: inheritOptions(
            others,
            masters,
            selected,
            HERO_INIT_UNIT.display_name,
            actionName,
            (label) => strings.resolve('STR_INHERIT_NO_IMPROVE', { common: commonKeys(), bundles: { ACTION: { ActionName: label } } }),
            selected === null ? undefined : plan.get(selected),
          ),
          canSettle: canSettleIntermission(run, masters) || canEnterTransition(run, masters),
          isActTransition: canEnterTransition(run, masters),
          noAttendant: run.party.length === 0,
          noticeText: takeNotice(),
        },
        resolveString,
        actionName,
        screenHandlers,
      );
    }
    case 'REFILL':
      return renderRefill(
        refillView(
          run,
          masters,
          HERO_INIT_UNIT.display_name,
          (attendantId) => attendantName(ATTENDANT_MASTERS, attendantId),
          (attendantId) => attendantEpithet(ATTENDANT_MASTERS, attendantId),
          (slotCount, remainCount) =>
            strings.resolve('STR_REFILL_SHORT', { common: commonKeys(), bundles: { REFILL: { SlotCount: slotCount, RemainCount: remainCount } } }),
          takeNotice(),
        ),
        {
          heroX: cellCenterX(victoryStage?.heroPos ?? DEFAULT_HERO_POS),
          heroFigure: sheathedHero(),
          rewind: rewindIndicator(),
        },
        screenHandlers,
        lanternView(run, masters, meta.total_rewind_count),
      );
    default:
      return renderEnding(screenHandlers);
  }
}

// 復帰先の候補：記録済みインターミッションの各段（[M-STATE-IMSNAPSHOT]）。
function rollbackTargets(): RollbackTarget[] {
  if (session === null) {
    return [];
  }
  // [M-STATE-IMSNAPSHOT] order は直前にクリアしたシーンの進行順である。復帰先は次のシーンの前のインターミッションとして示す。
  // 「最初のバトルへのロールバック」1-01 のバトルの始まりを先頭に置く。
  const first = canRollbackToFirst(session, ctx) ? [FIRST_BATTLE_ORDER] : [];
  return [...first, ...rollbackOrders(session)].map((order) => {
    const scene = Object.values(scenes).find((candidate) => candidate.order === order + 1);
    return {
      order,
      sceneNumber: scene === undefined ? String(order) : sceneNumberOf(scene.scene_id),
      sceneName: scene?.display_name ?? '',
    };
  });
}

function renderOverlay(): HTMLElement | null {
  switch (overlay) {
    case 'SCENE_SELECT':
      return renderSceneSelectOverlay(
        sceneEntries(masters),
        (sceneId) => {
          session = { data: sceneJumpData(masters, sceneId), battle_start_run: null };
          victoryStage = null;
          overlay = 'NONE';
          introShown = false;
          if (sceneId === GUIDE_SCENE) {
            forgetGuide();
          }
          devFoeHpOnePending = devFoeHpOne;
          autosave(session, ctx);
          render();
        },
        screenHandlers,
        devFoeHpOne,
        () => {
          devFoeHpOne = !devFoeHpOne;
          render();
        },
      );
    case 'SCENARIO_REVIEW':
      return renderScenarioReviewOverlay(reviewRows(masters, scripts), (entry) => playReview(entry.steps), screenHandlers);
    case 'CONFIG':
      return renderConfigOverlay(config, screenHandlers);
    case 'DICTIONARY':
      return renderDictionaryOverlay(
        dictionaryEntries(helps, session?.data.meta.help_seen ?? {}),
        (helpId) => resolveHelp(helps[helpId], commonKeys()),
        (category) => CATEGORY_LABEL[category],
        screenHandlers,
      );
    case 'UNDO_POINTS':
      return renderUndoPointsOverlay(undoPoints(), screenHandlers);
    case 'ROLLBACK':
      return renderRollbackOverlay(rollbackTargets(), resolveString, screenHandlers);
    case 'CONFIRM':
      return dialog === null ? null : renderConfirmOverlay(dialog, screenHandlers);
    case 'FIRST_SIGHT': {
      if (firstSightHelpId === null) {
        return null;
      }
      const help = resolveHelp(helps[firstSightHelpId], commonKeys());
      return renderFirstSightOverlay(
        {
          ...help,
          leadText: strings.resolve('STR_HELP_FIRST_SIGHT', {
            common: commonKeys(),
            bundles: { HELP: { HelpTitle: help.title, HelpBody: help.body } },
          }),
        },
        screenHandlers,
      );
    }
    default:
      return null;
  }
}

// [M-UI-PLAYBACK]【静止中の演出】バトルの時間が進んでいない間（自動時間停止中・再生速度 PAUSE で静止中）か。
// 再生中の敵軍の応答待ちは一時的な待ちであり、含めない。
function isTimeStopped(): boolean {
  if (session === null || screenOf(session.data.run) !== 'BATTLE' || script !== null) {
    return false;
  }
  return battleResult === 'PAUSED' || (loop.speed === 'PAUSE' && (battleResult === 'RUNNING' || battleResult === 'AWAIT_FOE'));
}

// 静止中は世界（戦闘背景と立ち絵）の彩度と明るさを落とし、層と合奏をこもらせる。変わったときだけ伝える。
function syncTimeStop(): void {
  const stopped = isTimeStopped();
  screenRoot.classList.toggle('time-stopped', stopped);
  // 思考中の呼吸は世界が動く間（敵軍の応答待ちを含む）だけ進める。決着後は止める。
  figureMotion.setStopped(stopped || (battleResult !== 'RUNNING' && battleResult !== 'AWAIT_FOE'));
  if (stopped !== timeStopped) {
    timeStopped = stopped;
    audio.muffleLayers(stopped);
  }
}

// [M-UI-SCREENS]［重畳する要素］描き終えた画面に重ねる。開いている間は下の画面を幕で覆い、キーでも操作させない。
function placeOverlay(node: HTMLElement | null, scrollTop: number): void {
  screenRoot.firstElementChild?.toggleAttribute('inert', node !== null);
  if (node === null) {
    return;
  }
  const scrim = document.createElement('div');
  scrim.className = 'overlay-scrim';
  scrim.addEventListener('mousedown', (event) => {
    // 「閉じ方」初出の解説は、読む前に誤って既読としない。脚本に続く確認は、脚本を送る押下で閉じない。
    if (event.button === 0 && overlay !== 'FIRST_SIGHT' && !(overlay === 'CONFIRM' && dialog?.afterScript === true)) {
      screenHandlers.onCloseOverlay();
    }
  });
  if (overlay === 'CONFIRM' && dialog?.afterScript === true) {
    for (const target of [scrim, node]) {
      for (const type of ['mousedown', 'click']) {
        target.addEventListener(
          type,
          (event) => {
            if (dialogGuard.blocks(performance.now())) {
              event.preventDefault();
              event.stopImmediatePropagation();
            }
          },
          true,
        );
      }
    }
  }
  screenRoot.append(scrim, node);
  const body = node.querySelector('.overlay-body');
  if (body !== null) {
    body.scrollTop = scrollTop;
  }
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && overlay !== 'NONE') {
    event.preventDefault();
    screenHandlers.onCloseOverlay();
  }
});

function render(): void {
  renderFrame();
  if (takeRewindFlight()) {
    undoFx.flyRewind(); // [M-UI-HUD]「取消から届く光」
    window.setTimeout(render, REWIND_FLIGHT_MS + 10); // 止まっている間も、届いた時点で数を増やす
  }
}

function renderFrame(): void {
  if (fallenHold !== null) {
    syncGuide();
    return; // 「倒れの画」勝利の決着の盤面を残す間は組み直さない
  }
  syncBgm(); // [M-DATA-AUDIO-CUE] BGM は段に従う
  stageElement.classList.toggle('simplify-effects', config.simplifyEffects); // [M-UI-HUD]「効果の印」続く間の印を脈打たせない
  syncTimeStop();
  syncBgmSilence();
  presentIntro(); // [S-SCRIPT-TRIGGER] SCENE_INTRO。初出の解説は開幕の脚本を終えてバトル画面に入ってから提示する。
  if (startAfterIntro()) {
    return; // バトルの開始が描き直す
  }
  presentFirstSight(); // [M-DATA-HELPMASTER] 初出の自動提示はバトル画面の描画に先んじる。
  const screenNode = captureListeners(renderScreen);
  const backgroundUrl = screenBackgroundUrl();
  if (backgroundUrl !== null) {
    screenNode.style.setProperty('--screen-image', cssUrl(backgroundUrl));
  }
  const overlayNode = renderOverlay(); // 画面を遷移させず重ねて提示する。同時に開くのは1件に限る。
  // 同じ要素を描き直すときは、中身の位置を保つ。
  const shownOverlay = screenRoot.querySelector('.overlay');
  const overlayScroll = shownOverlay?.className === overlayNode?.className ? (shownOverlay?.querySelector('.overlay-body')?.scrollTop ?? 0) : 0;
  // バトル画面は毎フレーム組み直すため、表示中の画面との差分だけを書き換える（dom/morph.ts）。
  // 他の画面と重畳する要素は組み直した要素で置き換える。
  const current = screenRoot.firstElementChild;
  if (current !== null && current.className === BATTLE_HOST && screenNode.className === BATTLE_HOST) {
    morph(current, screenNode);
    while (current.nextSibling !== null) {
      current.nextSibling.remove();
    }
    placeOverlay(overlayNode, overlayScroll);
    syncGuide();
    return;
  }
  // [M-UI-SCROLL]「継承の一覧の位置」同じ一覧を描き直すときは、送った位置を保つ。
  const keptList = screenRoot.querySelector<HTMLElement>('[data-scroll-keep]');
  const keptTop = keptList?.scrollTop ?? 0;
  screenRoot.replaceChildren(materialize(screenNode));
  const newList = screenRoot.querySelector<HTMLElement>('[data-scroll-keep]');
  if (newList !== null && newList.dataset.scrollKeep === keptList?.dataset.scrollKeep) {
    newList.scrollTop = keptTop;
  }
  syncPoolMore(screenRoot); // [M-UI-INTERMISSION]「続きの印」
  placeOverlay(overlayNode, overlayScroll);
  ambient.place(); // [M-UI-SCREENS]［常の動き］組み直した画面へ粒の層と呼吸を移す
  // [M-UI-INTERMISSION]「従者の補充の場」「迎え入れ」補充の場の人物を、前の位置から滑らせる（演出の簡略化では置き替える）。
  const onRefill = session !== null && screenOf(session.data.run) === 'REFILL';
  glideField(screenRoot, onRefill && (refillGlide || refillShown) && !config.simplifyEffects);
  refillShown = onRefill;
  syncGuide();
}

// [M-UI-GUIDE] 描き終えた画面に合わせて、示す誘導を選び直す。
function syncGuide(): void {
  const run = session?.data.run;
  const shown =
    run?.phase === 'BATTLE' &&
    run.battle_state !== null &&
    run.current_scene_id === GUIDE_SCENE &&
    guideView !== null &&
    script === null &&
    overlay === 'NONE' &&
    defeat === null &&
    fallenHold === null;
  guideShown = shown
    ? guideOf({ view: guideView as BattleView, learned: guideLearned, worldStopped: isTimeStopped(), undone: guideUndone, struck: guideStruck })
    : null;
  guideLayer.show(guideShown, focusedInstanceId);
}

// [M-REWIND-UNDO]「前に選んだ手」確定操作の直前に、いまの深さと指示した手（待って進めたときは Null）を控える。
function noteOperation(instanceId: string | null): void {
  guideUndone = false;
  instructedLog.note(requireSession().data.run.history_stack.length, instanceId);
  // [M-UI-GUIDE]「見送り」手があるまま進めたら習得とする。示しても別の操作をした回数が上限に達したら終える。
  if (instanceId === null) {
    if (guideView?.columns.some((column) => column.cards.some((card) => card.side === 'MINE' && card.executable)) === true) {
      learnGuide('PASS');
    }
  } else if (guideShown?.kind === 'PASS') {
    guidePassShows += 1;
    if (guidePassShows >= PASS_SHOWS) {
      learnGuide('PASS');
    }
  }
  undoneInstanceId = null;
}

function resetUndoMarks(): void {
  guideUndone = false;
  instructedLog.clear();
  awaited = null;
  undoneInstanceId = null;
  undoFx.clear();
  heldOrder.reset();
}

function learnGuide(skill: GuideSkill): void {
  if (!guideLearned.has(skill)) {
    guideLearned.add(skill);
    saveGuide(window.localStorage, guideLearned);
  }
}

// [M-UI-PLAYBACK]「再生ループの再始動」フレームの処理が例外で終わると予約が途切れるため、アンドゥ・ロールバックの
// たびに、バトル中であれば始め直す（動いていれば何もしない）。例外の後に予約を続けることはしない。
function restartLoopInBattle(): void {
  if (session?.data.run.phase === 'BATTLE') {
    loop.start();
  }
}

// [M-UI-PLAYBACK] 歩進は描画フレーム同期。時間停止中・応答待ちの間はステップを進めない。
const loop = new PlaybackLoop(
  { request: (callback) => window.requestAnimationFrame(callback), cancel: (handle) => window.cancelAnimationFrame(handle) },
  (speed) => {
    if (session === null || session.data.run.phase !== 'BATTLE') {
      return false;
    }
    if (deferredFoeResume && !holdsBattleTime()) {
      deferredFoeResume = false;
      stepForward(stepsPerFrame(speed));
      render();
      return true;
    }
    if (stepsPerFrame(speed) > 0 && battleResult === 'RUNNING' && !holdsBattleTime()) {
      runAdvance(() => resumeBattle(requireSession(), ctx, advanceOptions(stepsPerFrame(speed))));
      render();
    }
    return true;
  },
);

render();
