// [I-PLAN-MASTERGEN]［人が書く入力］脚本マスタ（[S-SCRIPT-SCHEMA]）。
// 要求集合の正本は [S-SCRIPT-RECORDS]、発火点は [S-SCRIPT-TRIGGER]、表示条件は [S-SCRIPT-CONDITION]。
// 範囲は [I-PLAN-TEXT]［執筆時点］が M5 に置く全件。審査範囲（アクト1・2）の本文は
// scripts-acts-1-2.js に置く（[I-PLAN-SUBMISSION]【審査範囲】）。アクト3の執筆済みの本文は scripts-act-3.js に置く。
//
// それ以外の本文は [I-PLAN-TEXT]［プレースホルダの書式］に従い未執筆とし、lines を1行・speaker を Null・
// directives を WAIT_INPUT のみとする。例外はアクト表題カードであり、提示する文字列が
// [S-ACT-TITLECARD] に確定しているため本文を書き、同項が定める directives を用いる。
//
// `SCRIPT_SCENE_<シーン番号>_INTRO` の31件は全シーンに対して一様であるため、
// 生成器がシーンマスタの入力から展開する（本ファイルには置かない）。

import { SCRIPTS_ACTS_1_2 } from './scripts-acts-1-2.js';
import { SCRIPTS_ACT_3 } from './scripts-act-3.js';

// [S-SCRIPT-CONDITION] INTACT / REWOUND の対は total_rewind_count による二択である
// （[S-SCRIPT-RECORDS] が SCRIPT_END_C2_TAIL_* について明示する分岐条件に揃える）。
const INTACT = 'TotalRewindCount == 0';
const REWOUND = 'TotalRewindCount > 0';

// [S-ACT-TITLECARD] アクト4の表題は 3-06 クリア後にしか表示されないため、新称 `虚穴` で直接記述する。
const ACT_TITLE_DIRECTIVES = ['FADE_IN', 'ACT_TITLE_CARD', 'WAIT_INPUT'];

// background：表題の背景。省略時はシーンの背景（[S-ACT-TITLECARD]「第一幕の表題の画」）。
function actTitle(number, trigger, anchor, text, background) {
  return {
    script_id: `SCRIPT_ACT_TITLE_${number}`,
    trigger,
    anchor,
    order: 1,
    branch_group: null,
    condition: null,
    replay_on_rollback: true,
    lines: [{ speaker: null, text, directives: ACT_TITLE_DIRECTIVES, ...(background === undefined ? {} : { background }) }],
  };
}

// 残響・交差残響が相乗りするレコードの anchor は Null とする（[S-SCRIPT-TRIGGER]）。
// 種別A の残響は SCENE_CLEAR、種別D は SACRIFICE_CONFIRM に相乗りする。
function ridealong(scriptId, trigger) {
  return { script_id: scriptId, trigger, anchor: null, order: 1, branch_group: null, condition: null, replay_on_rollback: true };
}

// [S-RETAINER-03]・[S-RETAINER-05]［版と脚本レコード］既知版と初見版を branch_group で切り替える。
function echoVersions(number, trigger, knownVariable) {
  const version = (suffix, value) => ({
    ...ridealong(`SCRIPT_ECHO_${number}_${suffix}`, trigger),
    branch_group: `ECHO_${number}`,
    condition: `${knownVariable} == ${value}`,
  });
  return [version('KNOWN', 'True'), version('UNKNOWN', 'False')];
}

// [M-META-ECHO]［トリガー種別と判定タイミング］種別A の対象従者。02 は scripts-acts-1-2.js に置き、
// 版を持つ 03 は下の echoVersions で置く。
const ECHO_A_ATTENDANTS = ['04', '06', '07', '10', '11', '12', '13', '14', '15'];

// [S-CROSS-02-03]〜[S-CROSS-12-13]。IDの形式は [S-CROSS-ID]。
const CROSS_PAIRS = ['02_03', '03_05', '03_15', '04_06', '07_15', '10_11', '11_12', '12_13'];

export const SCRIPTS = [
  // ［SCENE_INTRO］
  actTitle(1, 'SCENE_INTRO', 'SCENE_1_01', '第一幕　灰の村', 'ASSET_BG_1_01_OPENING'),
  ...SCRIPTS_ACTS_1_2,
  ...SCRIPTS_ACT_3,
  // 種別A の残響（[M-META-ECHO]）。
  ...ECHO_A_ATTENDANTS.map((number) => ridealong(`SCRIPT_ECHO_${number}`, 'SCENE_CLEAR')),
  ...echoVersions('03', 'SCENE_CLEAR', 'ForeknownAt[SCENE_1_02]'),

  // ［INTERMISSION_ENTER］交差残響（[S-CROSS-DESIGN]）と種別C の残響（従者08）。
  ...CROSS_PAIRS.map((pair) => ridealong(`SCRIPT_CROSS_${pair}`, 'INTERMISSION_ENTER')),
  ...['0010', '0050', '0200'].map((threshold) => ridealong(`SCRIPT_ECHO_08_${threshold}`, 'INTERMISSION_ENTER')),

  // ［SACRIFICE_CONFIRM］種別D の残響（[S-RETAINER-09]。[S-RETAINER-01] は scripts-acts-1-2.js に置く）。
  ridealong('SCRIPT_ECHO_09', 'SACRIFICE_CONFIRM'),

  // ［ACT_TRANSITION］anchor は移行元アクト番号（[S-ACT-TITLECARD]）。
  actTitle(2, 'ACT_TRANSITION', '1', '第二幕　崩れる都'),
  actTitle(3, 'ACT_TRANSITION', '2', '第三幕　裏切りの環'),
  actTitle(4, 'ACT_TRANSITION', '3', '第四幕　虚穴'),
  actTitle(5, 'ACT_TRANSITION', '4', '第五幕　終わらない黄昏'),
  ...echoVersions('05', 'ACT_TRANSITION', 'ForeclearedAt[SCENE_2_04]'),

  // ［ENDING］anchor は分岐記号（[M-END-BRANCH]）。
  { script_id: 'SCRIPT_END_A', trigger: 'ENDING', anchor: 'a', order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  { script_id: 'SCRIPT_END_B', trigger: 'ENDING', anchor: 'b', order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  { script_id: 'SCRIPT_END_C1', trigger: 'ENDING', anchor: 'c-1', order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  { script_id: 'SCRIPT_END_C2', trigger: 'ENDING', anchor: 'c-2', order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  { script_id: 'SCRIPT_END_D', trigger: 'ENDING', anchor: 'd', order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  {
    // [S-END-C2]（total_rewind_count による分岐）
    script_id: 'SCRIPT_END_C2_TAIL_INTACT',
    trigger: 'ENDING',
    anchor: 'c-2',
    order: 2,
    branch_group: 'END_C2_TAIL',
    condition: INTACT,
    replay_on_rollback: true,
  },
  {
    script_id: 'SCRIPT_END_C2_TAIL_REWOUND',
    trigger: 'ENDING',
    anchor: 'c-2',
    order: 2,
    branch_group: 'END_C2_TAIL',
    condition: REWOUND,
    replay_on_rollback: true,
  },

  // ［EPILOGUE］[S-EPILOGUE] が b・c-1・c-2・d に共通の提示順を保持し、各分岐は差分のみを持つ。
  // 6件を分岐ごとに複製しないため anchor は Null とする。
  { script_id: 'SCRIPT_EPILOGUE_OPEN', trigger: 'EPILOGUE', anchor: null, order: 1, branch_group: null, condition: null, replay_on_rollback: true },
  { script_id: 'SCRIPT_EPILOGUE_COUNT', trigger: 'EPILOGUE', anchor: null, order: 2, branch_group: null, condition: null, replay_on_rollback: true },
  {
    // [S-REVEAL-STAGES-FOREKNOWN] 既知感演出の表示条件による二択。
    script_id: 'SCRIPT_EPILOGUE_INTACT',
    trigger: 'EPILOGUE',
    anchor: null,
    order: 3,
    branch_group: 'EPILOGUE_FOREKNOWN',
    condition: INTACT,
    replay_on_rollback: true,
  },
  {
    script_id: 'SCRIPT_EPILOGUE_REWOUND',
    trigger: 'EPILOGUE',
    anchor: null,
    order: 3,
    branch_group: 'EPILOGUE_FOREKNOWN',
    condition: REWOUND,
    replay_on_rollback: true,
  },
  {
    // [S-EPILOGUE]【交差残響の反映】締めの直前へ挿入する。
    script_id: 'SCRIPT_EPILOGUE_CROSS',
    trigger: 'EPILOGUE',
    anchor: null,
    order: 4,
    branch_group: null,
    condition: 'CrossUnlockedAny == True',
    replay_on_rollback: true,
  },
  { script_id: 'SCRIPT_EPILOGUE_CLOSE', trigger: 'EPILOGUE', anchor: null, order: 5, branch_group: null, condition: null, replay_on_rollback: true },

  // ［NEWGAME_INTRO］[M-META-NEWGAMEPLUS]
  { script_id: 'SCRIPT_NEWGAME_INTRO', trigger: 'NEWGAME_INTRO', anchor: null, order: 1, branch_group: null, condition: null, replay_on_rollback: true },
];
