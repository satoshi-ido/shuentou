// [I-PLAN-MASTERGEN]［人が書く入力］文言マスタ（[M-DATA-STRINGMASTER]）。
// 要求集合の正本は [M-DATA-STRINGS]・[M-DATA-PAUSE-REASON]・[M-UI-OBJECTIVE]。
// 本文（text）、確認ダイアログの見出し（head）と決定ボタン名（button）を記す。未執筆の入力は、
// [I-PLAN-TEXT]［プレースホルダの書式］に従って生成器が組み立てる。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

// context は [M-DATA-INTERP]［文脈束］の語彙。keys はプレースホルダの組み立てにのみ用い、
// 束の代表キー（生成器の BUNDLE_KEYS）以外に本文が用いるキーを列挙する。
// 呼称の置換対象語（天疵）は古名のまま書き、表示時に [S-NAMING-SCHEMA] が置換する（[M-UI-OBJECTIVE]【呼称】）。
export const STRINGS = [
  // ［継承・供犠・インターミッション決済］
  {
    string_id: 'STR_CONFIRM_FORFEIT',
    context: [],
    confirm: true,
    text: 'まだ継承していない従者がいる。このまま進むと、次の従者の継承枠は失われる。',
    head: '継承枠の失効',
    button: '失効させて進む',
  },
  { string_id: 'STR_CONFIRM_FORFEIT_ROW', context: ['ATTENDANT'], text: '{AttendantName}〈{AttendantEpithet}〉の継承枠' },
  {
    string_id: 'STR_CONFIRM_INHERIT_PLAN',
    context: [],
    confirm: true,
    text: '選んだ継承が、まだ実行されていない。ここで受け継ぐ。',
    head: '継承の予定',
    button: '継承する',
  },
  { string_id: 'STR_INHERIT_NO_IMPROVE', context: ['ACTION'], text: 'この継承では、{ActionName}の性能は何も変わらない。' },
  {
    string_id: 'STR_CONFIRM_SACRIFICE',
    context: ['ATTENDANT', 'SACRIFICE'],
    confirm: true,
    text: '{AttendantName}の魂を焚き、{HeroName}の傷を癒す。焚かれた魂は、二度と戻らない。同行する従者は{PartyCountAfter}名になる。',
    head: '供犠',
    button: '捧げる',
  },
  { string_id: 'STR_LOCK_NO_ATTENDANT', context: [], text: '同行する従者がいないため、継承も供犠も行えない。' },
  {
    string_id: 'STR_CONFIRM_IM_COMMIT',
    context: [],
    confirm: true,
    text: 'この編成で、次の戦いへ向かう。',
    head: '編成の確定',
    button: '向かう',
  },
  {
    string_id: 'STR_INHERIT_HP_ADD',
    context: ['ATTENDANT'],
    keys: ['HpAdd'],
    text: '{AttendantName}を介して、{HeroName}の最大HPが{HpAdd}増えた。',
  },
  { string_id: 'STR_INHERIT_VANISH', context: [], text: '使用回数が残らず、受け継いだ技は形にならなかった。' },
  { string_id: 'STR_INHERIT_NEW_SLOT', context: ['ACTION'], text: '{ActionName}を新たに得た。' },
  {
    string_id: 'STR_INHERIT_MERGED',
    context: ['ACTION', 'ATTENDANT'],
    keys: ['ImprovedList'],
    text: '{AttendantName}の資質が{ActionName}に重なった。改善：{ImprovedList}',
  },
  { string_id: 'STR_INHERIT_BATCH_DONE', context: [], text: '選んだものを、まとめて受け継いだ。' },
  { string_id: 'STR_SACRIFICE_DONE', context: ['ATTENDANT'], text: '{AttendantName}を焚いた。{HeroName}の傷が癒えた。' },
  { string_id: 'STR_IM_COMMIT_DONE', context: [], text: '次の戦いへ向かう。' },
  // ［従者補充］
  {
    string_id: 'STR_CONFIRM_REFILL',
    context: [],
    confirm: true,
    text: '次の者を同行させる。',
    head: '従者の補充',
    button: '同行させる',
  },
  { string_id: 'STR_CONFIRM_REFILL_ROW', context: ['ATTENDANT'], text: '{AttendantName}〈{AttendantEpithet}〉' },
  {
    string_id: 'STR_REFILL_SHORT',
    context: ['REFILL'],
    text: 'この幕で迎えられるのは、あと{RemainCount}人。空いた枠は、この幕のあいだ埋まらない。',
  },
  { string_id: 'STR_REFILL_DONE', context: [], text: '新たな魂が芯に結ばれた。{HeroName}の傷が癒えた。' },
  // ［巻き戻し］
  {
    string_id: 'STR_CONFIRM_ROLLBACK_BATTLE',
    context: [],
    confirm: true,
    text: 'この戦いを、始まりからやり直す。',
    head: '戦いの再走',
    button: 'やり直す',
  },
  {
    string_id: 'STR_CONFIRM_ROLLBACK_IM',
    context: [],
    confirm: true,
    text: '選んだインターミッションまで戻り、継承と編成をやり直す。それより後の記録は失われる。',
    head: '編成の再走',
    button: 'やり直す',
  },
  {
    string_id: 'STR_CONFIRM_ROLLBACK_FIRST',
    context: [],
    confirm: true,
    text: '最初の戦いの始まりまで戻り、そこからやり直す。それより後の記録は失われる。',
    head: '最初の戦いへの再走',
    button: 'やり直す',
  },
  { string_id: 'STR_CONFIRM_ROLLBACK_IM_ROW', context: [], text: '失われるインターミッション' },
  { string_id: 'STR_REWIND_PENDING', context: [], text: '燈火が揺らいでいる。次の操作を確定したとき、この巻き戻しは燈に刻まれる。' },
  { string_id: 'STR_UNDO_UNAVAILABLE', context: [], text: '取り消せる操作がない。' },
  { string_id: 'STR_ROLLBACK_EMPTY', context: [], text: '戻れる編成がまだ無い。' },
  // ［バトル・結果］
  { string_id: 'STR_RESULT_WIN', context: ['ENEMY'], text: '{EnemyName}を討った。' },
  { string_id: 'STR_RESULT_LOSE', context: ['ENEMY'], text: '{EnemyName}に敗れた。' },
  { string_id: 'STR_RESULT_RETRY', context: [], text: '戦いの始まりからやり直せる。再走：編成なら、継承を選び直せる。' },
  { string_id: 'STR_RESULT_RETRY_FIRST', context: [], text: '戦いの始まりからやり直せる。' },
  { string_id: 'STR_RESULT_LOSE_SUICIDE', context: [], text: '自らの消耗に耐えきれず、倒れた。' },
  { string_id: 'STR_LOCK_NO_PARTNER', context: [], text: '入れ替わる相方がいない' },
  { string_id: 'STR_LOCK_PARTNER_STARTUP', context: ['UNIT'], text: '{UnitName}が発生中' },
  { string_id: 'STR_LOCK_PARTNER_RECOVERY', context: ['UNIT'], text: '{UnitName}が硬直中' },
  { string_id: 'STR_SACRAMENT_AWAKEN', context: [], text: '燈の底で、〈復輪の秘蹟〉が目を覚ました。' },
  // ［命を払い切る指示］
  {
    string_id: 'STR_CONFIRM_LIFE',
    context: ['UNIT'],
    confirm: true,
    text: 'HPが足りない。実行すると残りのHP {UnitHp}をすべて払い、{HeroName}は倒れる。技は出ない。',
    head: '命を払う',
    button: '命を払う',
  },
  {
    string_id: 'STR_CONFIRM_LIFE_EFFECT',
    context: ['UNIT'],
    confirm: true,
    text: 'HPが足りない。実行すると残りのHP {UnitHp}をすべて払い、{HeroName}は倒れる。技の効果は出る。',
    head: '命を払う',
    button: '命を払う',
  },
  // ［セーブ・タイトル］
  {
    string_id: 'STR_CONFIRM_QUIT_BATTLE',
    context: [],
    confirm: true,
    text: '戦いを中断して、タイトルへ戻る。再開すると、この戦いの始まりからになる。',
    head: '中断',
    button: '中断する',
  },
  { string_id: 'STR_TITLE_RUN_CLOSED', context: [], text: 'この周回は終わっている。続きからは始められない。' },
  {
    string_id: 'STR_CONFIRM_NEWGAME',
    context: [],
    confirm: true,
    text: 'いまの記録を消して、最初から始める。',
    head: 'ニューゲーム',
    button: '最初から始める',
  },
  // ［目的表示］[M-UI-OBJECTIVE]
  { string_id: 'STR_OBJECTIVE_KALDEN', context: [], text: '王都カルデンで、討伐隊の裁可を得る' },
  { string_id: 'STR_OBJECTIVE_VOID_LORD', context: [], text: '天疵の底に棲む主を討つ' },
  { string_id: 'STR_OBJECTIVE_VEIN', context: [], text: '天の座の主を討つ' },
  // ［解説の初出自動提示］[M-DATA-HELPMASTER]
  { string_id: 'STR_HELP_FIRST_SIGHT', context: ['HELP'], text: 'この戦いでは〈{HelpTitle}〉が現れる。' },
  // ［自動時間停止の事由文言］[M-DATA-PAUSE-REASON]
  { string_id: 'STR_PAUSE_STEP0_READY', context: [], text: '戦いが始まった。最初の指示を選ぶ。' },
  {
    string_id: 'STR_PAUSE_ENEMY_START',
    context: ['UNIT', 'ACTION', 'PAUSE'],
    text: '{UnitName}が{ActionName}の構えに入った。発動まで{RemainingSteps}歩。',
  },
  { string_id: 'STR_PAUSE_ENEMY_IMMEDIATE', context: ['UNIT', 'ACTION'], text: '{UnitName}が{ActionName}を即座に放った。' },
  { string_id: 'STR_PAUSE_WATCH_MET', context: ['UNIT', 'ACTION', 'PAUSE'], text: '{UnitName}の{ActionName}をいま出せば、{WatchLabel}。ただし、敵が先に次の手を出せば、変わりうる。' },
  // [M-DATA-PAUSE-REASON]「割り込まれうる手」命中の事由に、発動の前に中断しうる敵の手の名を添える。
  { string_id: 'STR_PAUSE_WATCH_RISK', context: ['UNIT', 'ACTION', 'PAUSE'], text: '{UnitName}の{ActionName}をいま出せば、{WatchLabel}。' },
  { string_id: 'STR_PAUSE_RISK_BY', context: ['UNIT', 'ACTION'], text: 'ただし、{UnitName}の{ActionName}に割り込まれうる。' },
  // 同「複数あるとき」ほかの手でも割り込まれうるときは、名を1つに言い切らない。
  { string_id: 'STR_PAUSE_RISK_BY_MANY', context: ['UNIT', 'ACTION'], text: 'ただし、{UnitName}の{ActionName}などに割り込まれうる。' },
  // [M-DATA-PAUSE-REASON]『スタン』の事由はユニットを主語に、中断されずに放てるようになったことを示す。
  { string_id: 'STR_PAUSE_WATCH_STUN', context: ['UNIT', 'ACTION'], text: '{UnitName}は{ActionName}を中断されずに放てる。' },
  // [M-DATA-PAUSE-REASON]「待つ手の事由」
  { string_id: 'STR_PAUSE_AWAIT_LOST', context: ['UNIT', 'ACTION'], text: '{UnitName}は攻撃を受けて思考が途切れ、{ActionName}は待ち直しとなった。' },
  { string_id: 'STR_PAUSE_AWAIT_BARRED', context: ['UNIT', 'ACTION'], text: '{UnitName}は{ActionName}を使えなくなった。' },
  { string_id: 'STR_PAUSE_AWAIT_READY', context: ['UNIT', 'ACTION'], text: '{UnitName}は{ActionName}を使えるようになった。' },
  { string_id: 'STR_PAUSE_MANUAL', context: [], text: '時を止めた。' },
  // ［監視条件ラベル］[M-DATA-PAUSE-REASON]。いずれも context は空配列である。
  // [M-DATA-PAUSE-REASON]「STR_WATCH_STUN の本文は『中断なし』とする」。
  { string_id: 'STR_WATCH_STUN', context: [], text: '中断なし' },
  { string_id: 'STR_WATCH_HIT_FRONT', context: [], text: '前列の敵に当たる' },
  { string_id: 'STR_WATCH_HIT_BACK', context: [], text: '後列の敵に当たる' },
  { string_id: 'STR_WATCH_HIT_BOTH', context: [], text: '前列と後列の敵に当たる' },
  { string_id: 'STR_WATCH_EVADE_FRONT', context: [], text: '前列からの攻撃をしのげる' },
  { string_id: 'STR_WATCH_EVADE_BACK', context: [], text: '後列からの攻撃をしのげる' },
  { string_id: 'STR_WATCH_NA', context: [], text: '対象外' },
  { string_id: 'STR_WATCH_IDLE', context: [], text: '待機' },
];
