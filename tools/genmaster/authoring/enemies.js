// [I-PLAN-MASTERGEN]［人が書く入力］敵マスタ（[M-DATA-ENEMYMASTER]）。
// 範囲は [I-PLAN-MILESTONE] M5（1-01〜5-11 の31体）。
//
// 各レコードが与えるのは、テンプレート種別（[M-TMPL-ENEMY] 配下）・特殊枠の内容
// （[M-BASE-AR-SPECIAL]）・個別上書き（[M-BASE-PRINCIPLE]）・表示名であり、
// AR値および基礎値の算出は生成器（templates.js・lib.js）が担う。
//
// max_hp の正本は [M-DATA-SCENES]「敵マスター HP」列、ai_profile_id は [A-PROFILE-TABLE]「適用」列、
// book_id は [A-BOOK-TABLE]［定跡の割当］による。
// display_name / role_name は [S-ENEMY-1-01]〜[S-ENEMY-VESSEL] の見出しを
// 「固有名 / 分類名」へ分解したものである（[M-TMPL-VESSEL]［ユニット定義］「リナ / 第三百一の依代」に倣う）。
//
// ［特殊枠の選択］[M-TMPL-ENEMY-SPECIAL] の規則による。
//   * 当該シーンの unlock が解放する機構を体現する1本を置く。
//   * unlock が空、または解放要素が既存アクションの改変（BUFF_* / DEBUFF_*）にとどまる場合は
//     [A-PROFILE-TABLE] の action_bonus が加点する系統に合わせる。
//   * ［確定している割当］（壁割り・2-01・2-04・封印・最終ボス）が上記に優先する。
// ［与バフ・与デバフの担い手］[M-RESOLVE-ORDER] により、与バフ量は Step 3（FLAG_MIND）で自己へ、
//   与デバフ量は Step 4（FLAG_MARTIAL）で被弾側へ適用される。したがって DEBUFF_* を解放する
//   シーンの特殊枠は必ず射程を持つ（複合を含む）。

// [M-STATE-PARAMIDS]「標準付与量」列。減少型 0.33 / 増加型 0.50（centi）。
const DEC = 33;
const INC = 50;

// [M-BASE-AR-MARTIAL]「変則」武技（変則）：武技（基本）`AR ≒ L * 2.0` の式で、スタンなし・HPダメージ0・
// 攻撃力は同ARの武技（重撃）の式・効果1つ。基礎使用回数は3回（[M-BASE-USES]）。2026-12-19 に設けた変則枠。
const martialVariant = (class_id, display_name, extra) => ({
  component: 'MARTIAL',
  base: 'MARTIAL/BASIC',
  variant_kind: 'VARIANT',
  ar_mult: 200,
  class_id,
  display_name,
  extras: [extra],
  atk_from: 'MARTIAL/HEAVY',
  override: { stun: false, dmg_hp: 0 },
  base_uses: 300,
});

export const ENEMIES = [
  {
    // [M-TMPL-ENEMY-1-01]
    enemy_id: 'ENEMY_LEF',
    display_name: 'レフ',
    role_name: '祠守',
    scene_id: 'SCENE_1_01',
    max_hp: 12,
    template: 'E1_01',
    ai_profile_id: 'PROFILE_FRENZY',
    book_id: null, // [A-BOOK-TABLE] B-01 は欠番（開幕の手を定跡で固定しない）
    // [M-TMPL-ENEMY-1-01]【温存を問う大振り】武技（重撃）の必要発生を180・HPダメージ係数を9.00・PPコストを1 とする。PP を残した主人公は
    // 溜めを見てから断て、使い切った主人公は心気で補ってからでは間に合わない。PPコスト1 では、PP0 で始まるレフは開幕に撃てない。
    heavy_override: { step_startup: 180, dmg_hp: 900, cost_pp: 1, atk: 12 }, // 欠点：低い攻撃力（［型から外れるアクションの利点と欠点］）
    // [M-TMPL-ENEMY-1-01]【温存を問う大振り】「掠め爪」武技（基本）の PPコストを1 とし、溜めを断った後にも大振りの PP を残す。
    martial_override: { ar_mult: 200, cost_pp: 1, dmg_hp: 80 }, // AR6 の行だけ。欠点：低いHPダメージ係数（［型から外れるアクションの利点と欠点］）
    // [M-STATE-ACTIONMASTER]［表示名の付け方］持ち主ごとのレコードの名（キーは変種）。
    owned_display_names: { 'MARTIAL/HEAVY': '爪落とし', 'MARTIAL/BASIC': '掠め爪' },
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      {
        // [M-TMPL-ENEMY-SPECIAL]［1-01・1-02 の特殊枠］武技（重撃）の溜めを断つ速い返し。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_RIPOSTE_LEF',
        display_name: '返し刃',
        base_uses: 300,
        override: { dmg_hp: 300, step_recovery: 120, def_efficiency: 0 }, // [M-TMPL-ENEMY-SPECIAL]［1-01・1-02 の特殊枠］弱み：長い硬直と防御効率0
      },
    ],
  },
  {
    // [M-TMPL-ENEMY-1-02]
    enemy_id: 'ENEMY_DORN',
    display_name: 'ドルン',
    role_name: '辺境伯',
    scene_id: 'SCENE_1_02',
    max_hp: 22,
    template: 'E1_02',
    ai_profile_id: 'PROFILE_ASSAULT',
    book_id: 'B-02',
    // [M-TMPL-ENEMY-1-02]【崩れる壁】体勢（基本）の AP減衰率を 0.70 とし、硬直明けの残りAPを主人公初期キットの
    // 武技（基本）AR6 の攻撃力8以下とする（硬直中の防御力は変えない）。
    // 速い衰えの利点は、AR4 では必要硬直の短縮、AR8 では PPコスト−1 とする（使用回数が有限のアクションは PPコストを0 にしない）。
    stance_override: [{ decay_ap: 70 }, { ar_mult: 100, step_recovery: (recovery) => recovery - 25 }, { ar_mult: 200, cost_pp: (pp) => pp - 1 }],
    // [M-STATE-ACTIONMASTER]［表示名の付け方］持ち主ごとのレコードの名（キーは変種）。
    owned_display_names: { 'STANCE/BASIC': '崩れ構え', 'MARTIAL/RUSH': '号令突撃' },
    // [M-TMPL-ENEMY-1-02]【急襲の圧力】武技（急襲）の APコストを1・PPコストを0とし、崩れる壁の残りAPで体勢1回につき
    // 急襲を2回撃てるようにする。APコストを0にしないことで、APを持たないバトル開始時には撃てない。
    rush_override: { cost_ap: 1, cost_pp: 0, base_uses: 500, dmg_hp: 50 }, // 欠点：軽いHPダメージ
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      {
        // [M-TMPL-ENEMY-SPECIAL]［1-01・1-02 の特殊枠］溜めの長い大振り。中断されなければ重い。
        component: 'MARTIAL',
        base: 'MARTIAL/HEAVY',
        ar_mult: 100,
        class_id: 'ACT_SPEC_CLEAVE_DORN',
        display_name: '断ち割り',
        base_uses: 300,
        // 攻撃力は継承しうる体勢（レフの体勢 AR3・AR6）の硬直中の防御力 32・46 を上回る。
        // 溜めは主人公の武技（重撃）AR7 の発生154に応じて着弾が先立つ長さとし（応手は1歩遅れる）、打点を抑える。
        override: { dmg_hp: 300, atk: 48, step_startup: 170, step_recovery: 120 }, // ［特殊枠の欠点］例外：スタンを残し、長い硬直
      },
    ],
  },
  {
    enemy_id: 'ENEMY_VOLG',
    owned_display_names: { 'SUMMON/BASIC': '死骸縫い' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］
    display_name: 'ヴォルグ',
    role_name: '腑分け師',
    scene_id: 'SCENE_2_01',
    max_hp: 26, // [M-DATA-SCENES]「2-01〜2-03 のレベルと敵マスター HP の理由」
    ar_level: 4, // 同上。所持アクションの AR はシーンのレベル 6 でなく 4 から求める
    template: 'NORMAL',
    upper_picks: ['STANCE'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_COMMANDER',
    book_id: null,
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      {
        // [M-TMPL-ENEMY-SPECIAL]［2-01・2-04 の特殊枠］体勢（基本）を下地とする体勢（特殊）。味方全体（起こした死骸を含む）
        // へ壁を張る（[M-RESOLVE-STANCE]#3）。体勢（特殊）を持つため、体勢（基本）は上位の値（L * 4.0）となる。
        component: 'STANCE',
        base: 'STANCE/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_CORPSE_WALL_VOLG',
        display_name: '死骸の盾',
        // [M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］体勢B：必要硬直550。壁を長く保つ間、ヴォルグは動けず、起こした死骸が戦う。
        // PPコストは、最初の心気1回（PP 2）で届くよう 2 とする（式では 3。[M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］）。
        override: { target_scope: 'PARTY', step_recovery: 550, cost_pp: 2 },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ISH',
    owned_display_names: { 'SUMMON/BASIC': '影の呼び声', 'MARTIAL/RUSH': 'かすれ歌' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］
    display_name: 'イシュ',
    role_name: '囁き',
    scene_id: 'SCENE_2_02',
    max_hp: 21, // [M-DATA-SCENES]「2-01〜2-03 のレベルと敵マスター HP の理由」
    ar_level: 6, // 同上。所持アクションの AR はシーンのレベル 9 でなく 6 から求める
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_DRAIN_VP',
    book_id: null,
    // 2026-12-19：追加枠の急襲は新しいテンプレートどおり削る効果を持たない（[M-TMPL-ENEMY-NORMAL]）。
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      // 変則枠（unlock: STRIP_VP。[A-PROFILE-BONUS] STRIP_VP は dmg_vp > 0 で判定される）
      // [M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の削る打撃］「萎えの旋律の攻撃力」例外：攻撃力を重撃の式によらず、
      // 武技（基本）の式のままとし、体勢の壁で外せる手とする（2-02 は防ぐ時機を、2-03 は使い切る時機を問う）。
      // 同「萎えの旋律の射程」例外：射程を1に代えて2とする（イシュの急襲・終わらない歌と同じ）。射程1では、後列のイシュから届かなかった。
      // 同「萎えの旋律のコスト」例外：PP 4 に代えて VP 1 を払う。イシュは召喚の後に PP をためられず、PPコストでは撃てなかった。
      { ...martialVariant('ACT_VARIANT_STRIP_VP_ISH', '萎えの旋律', 'dmg_vp'), atk_from: undefined, override: { stun: false, dmg_hp: 0, range: 2, cost_pp: 0, cost_vp: 1 } },
      {
        // [M-TMPL-ENEMY-SPECIAL]［2-01・2-04 の特殊枠］「2026-12-19 の改定後の割当」特殊アクション：心気と武技の複合。
        // 自分の VP を積みつつ（PP は充填しない）、射程2で相手の HP を削る。スタンはない。
        // 同「終わらない歌と萎えの旋律の役割」（2026-12-22）：VP を削る役は萎えの旋律だけが持つ。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_ENDLESS_SONG_ISH',
        display_name: '終わらない歌',
        compose: { from: 'MIND/BASIC', keys: ['gain_vp'] },
        override: { range: 2, stun: false, charge_pp: 0 },
        cost_hp_mind: 50, // PP 4 はイシュが心気を撃たずに届かないため HP で払う。息吹（HP 7）と同じでは最大HP 14（当時）の半分を失い、2-02 が 1033→317 歩に縮んだため、その半分とする
        base_uses: 100,
      },
    ],
  },
  {
    enemy_id: 'ENEMY_CALVA',
    owned_display_names: { 'SUMMON/BASIC': '使い魔の召し出し', 'MARTIAL/RUSH': '爛れの手' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］
    display_name: 'カルヴァ',
    role_name: '腐術師',
    scene_id: 'SCENE_2_03',
    max_hp: 60, // [M-DATA-SCENES]「2-03・2-04 の敵マスター HP を 60・90 とする理由」
    ar_level: 8, // 同上。所持アクションの AR はシーンのレベル 12 でなく 8 から求める
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_DRAIN_PP',
    book_id: null,
    // 2026-12-19：追加枠の急襲は新しいテンプレートどおり削る効果を持たない（[M-TMPL-ENEMY-NORMAL]）。
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      // 変則枠（unlock: STRIP_PP）
      // 同「腐蝕の結界と腐る術式の役割」例外：PPコストを基本型の5に代えて2とする。カルヴァは PP を2までしかためず、5 では一度も撃てなかった。
      { ...martialVariant('ACT_VARIANT_STRIP_PP_CALVA', '腐る術式', 'dmg_pp'), override: { stun: false, dmg_hp: 0, cost_pp: 2 } },
      {
        // ［2-01・2-04 の特殊枠］「2026-12-19 の改定後の割当」特殊アクション：体勢と武技の複合。
        // 射程1で相手の HP を削り、自分に壁を張る（[M-RESOLVE-ORDER] Step 4 → Step 5）。スタンはない。
        // 「腐蝕の結界と腐る術式の役割」（2026-12-22）：PP を削る役は腐る術式だけが持つ。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_ROT_BARRIER_CALVA',
        display_name: '腐蝕の結界',
        compose: { from: 'STANCE/BASIC', keys: ['deploy_ap'] },
        override: { stun: false },
        cost_hp_mind: 100, // PP 5 はカルヴァが心気を撃たずに届かず、一度も撃たれなかったため HP で払う。息吹の半分（HP 5）では、初見の代理が 2-03 を供犠2回でも決着上限までに倒せなかった（［削る打撃の検証］）ため、息吹と同じ HP 10 とする
        base_uses: 100,
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ASHAL',
    owned_display_names: { 'SUMMON/BASIC': '小腕の芽吹き', ACT_SUMMON_AR18_ASHAL: '鉤腕の芽吹き', ACT_SUMMON_AR27_ASHAL: '大腕の芽吹き' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］
    display_name: 'アシャル',
    role_name: '虚穴の使徒',
    scene_id: 'SCENE_2_04',
    max_hp: 90, // [M-DATA-SCENES]「2-03・2-04 の敵マスター HP を 60・90 とする理由」
    ar_level: 9, // 同「アクションの基準レベルを 9 とする理由」所持アクションの AR はシーンのレベル 12 でなく 9 から求める
    template: 'BOSS',
    upper_picks: ['SUMMON', 'MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    // [M-TMPL-ENEMY-SPECIAL]「鉤腕の芽吹きのコスト」式の VP 5 では大腕（VP 6）と同時に届き、一度も呼ばれない。VP を下げ、
    // 最初の心気でたまる PP 6 では払えない PP 7 を添えて、呼んだばかりの小腕を置き換えさせない。
    summon_override: { ar_mult: 200, cost_vp: 3, cost_pp: 7 },
    ai_profile_id: 'PROFILE_SURGE',
    book_id: 'B-03',
    // 2026-12-19：追加枠の武技（基本）・急襲の削る効果を外し、変則枠2個（VP・PP を削る武技（変則））に移す
    // （[M-TMPL-ENEMY-SPECIAL]［2-01・2-04 の特殊枠］「2026-12-19 の改定後の割当」）。祈りは除く。
    root_counter: true, // [M-GUARD-ROOTWAIT] 審査範囲の敵マスター
    specials: [
      // [M-TMPL-ENEMY-SPECIAL]「虚ろ語りと虚穴の渇きの射程」例外：射程を1に代えて2とする。射程1では、後列のアシャルから届かなかった。
      { ...martialVariant('ACT_VARIANT_STRIP_VP_ASHAL', '虚ろ語り', 'dmg_vp'), override: { stun: false, dmg_hp: 0, range: 2 } },
      { ...martialVariant('ACT_VARIANT_STRIP_PP_ASHAL', '虚穴の渇き', 'dmg_pp'), override: { stun: false, dmg_hp: 0, range: 2 } },
      {
        // 特殊アクション：召喚（特殊）。特殊アクション3個を持つ結晶の小腕を呼ぶ（[M-BASE-AR-SPECIAL]「召喚（特殊）」）。
        component: 'SUMMON',
        base: 'SUMMON/BASIC',
        ar_mult: 100,
        class_id: 'ACT_SPEC_SWARM_ASHAL',
        display_name: '虚穴の招来',
        cost_hp_mind: 100, // アシャルは VP を積まないため、息吹と同じ HP で払う
      },
    ],
  },
  {
    enemy_id: 'ENEMY_TARGA',
    owned_display_names: { 'SUMMON/BASIC': '空鎧起こし' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'タルガ',
    role_name: '砕き',
    scene_id: 'SCENE_3_01',
    max_hp: 25,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_WALLBREAK',
    book_id: null,
    specials: [
      {
        // unlock: STRIP_AP
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_STRIP_AP_TARGA',
        display_name: '砕きの一撃',
        extras: ['dmg_ap'],
      },
    ],
  },
  {
    enemy_id: 'ENEMY_TEODOR',
    owned_display_names: { 'SUMMON/BASIC': '侍祭の列呼び' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'テオドル',
    role_name: '聖務官',
    scene_id: 'SCENE_3_02',
    max_hp: 38,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_USHER',
    book_id: null,
    specials: [
      {
        // unlock: INTERFERE（[M-RESOLVE-INTERFERE]。位置干渉の初出シーン）
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_INTERFERE_TEODOR',
        display_name: '階の突き落とし',
        override: { interfere_pos: 'PUSH' },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_MAREN',
    owned_display_names: { 'SUMMON/BASIC': '血の記帳' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'マレン',
    role_name: '主計長',
    scene_id: 'SCENE_3_03',
    max_hp: 54,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_TALLY',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_COST_HP。PROFILE_TALLY の action_bonus は SELF_HARM（cost_hp > 0）＝心気系統。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_BUFF_COST_HP_MAREN',
        display_name: '帳尻の秤',
        override: { give_buff: { cost_hp: DEC } },
        cost_hp_mind: 100, // 最大HPを下げた後、AR×1.5 の式の HP では自らの HP をほぼ使い切るため、息吹と同じとする
      },
      {
        // [M-TMPL-CREATURE-PRINCIPLE]［仮身の役割］仮身が攻撃を担うため、召喚元が防御を受け持つ。
        component: 'STANCE',
        base: 'STANCE/BASIC',
        ar_mult: 200,
        free_system: true,
        class_id: 'ACT_SPEC_WALL_MAREN',
        display_name: '血の担保',
        override: { target_scope: 'PARTY', step_startup: 0, step_recovery: 1, decay_ap: 100 },
        cost_hp_mind: 50,
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ROUD',
    owned_display_names: { 'SUMMON/BASIC': '太刀筋の写し' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ロウド',
    role_name: '剣聖',
    scene_id: 'SCENE_3_04',
    max_hp: 64,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_EXECUTION',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_COST_PP。PROFILE_EXECUTION の action_bonus は HEAVY（def_efficiency == 0）。
        // 与バフ量を併せ持つ複合特殊アクション（[M-BASE-AR-COMPOSITE]）である。
        component: 'MARTIAL',
        base: 'MARTIAL/HEAVY',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BUFF_COST_PP_ROUD',
        display_name: '剣聖の省き手',
        // 与バフ量は [M-RESOLVE-ORDER] Step 3（FLAG_MIND）で解決されるため、本アクションは心気を内包する
        // 複合特殊アクションである（[M-BASE-AR-COMPOSITE]）。心気コンポーネントの基礎値を併せて取り込む。
        compose: { from: 'MIND/BASIC', keys: ['gain_vp', 'charge_pp'] },
        override: { give_buff: { cost_pp: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ODERIK',
    owned_display_names: { 'SUMMON/BASIC': '近衛の招集' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'オルデリク',
    role_name: 'エルデン王',
    scene_id: 'SCENE_3_05',
    max_hp: 76,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_RELENTLESS',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_STEP_RECOVERY。PROFILE_RELENTLESS の action_bonus は PASS のみで系統を指さないため、
        // 与バフ量の担い手である心気系統（[M-BASE-AR-MIND]［与バフ量］）に置く。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_BUFF_STEP_RECOVERY_ODERIK',
        display_name: '王の号令',
        override: { give_buff: { step_recovery: DEC } },
        cost_hp_mind: 100, // 帳尻の秤と同じ理由
      },
      {
        // [M-TMPL-CREATURE-PRINCIPLE]［仮身の役割］近衛が防御を担うため、王が攻撃を受け持つ。後ろの列まで届く。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_REACH_ODERIK',
        display_name: '王の裁断',
        override: { range: 3, stun: false },
        cost_hp_mind: 50, // PP 13 はオデリクがためきれず、一度も撃たれなかったため HP で払う
      },
    ],
  },
  {
    // [M-GUARD-BREAKER] 4-01〜4-08 の壁割り担当（要求基礎攻撃力 110 以上）。
    enemy_id: 'ENEMY_ZEFAL',
    owned_display_names: { ACT_SUMMON_AR20_ZEFAL: '聖像の顕し', ACT_SUMMON_AR60_ZEFAL: '光槍の顕し' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ゼファル',
    role_name: '枢機卿',
    scene_id: 'SCENE_3_06',
    max_hp: 120,
    template: 'BOSS',
    upper_picks: ['MARTIAL', 'SUMMON'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    // 式の VP 9 では光槍の聖像が一度も呼ばれないため、VP 6 と PP 7 を払う（[M-TMPL-CREATURE-PRINCIPLE]［アクト3 の仮身の特殊アクション］）。
    summon_override: { ar_mult: 300, cost_vp: 6, cost_pp: 7 },
    ai_profile_id: 'PROFILE_COMMANDER_BUFF',
    book_id: 'B-04',
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BREAK_ZEFAL',
        display_name: '枢機卿の断罪',
        breaker: 110,
        // [M-GUARD-BREAKER]［到達の要求］カバー区間の worst_distance（2）を満たす射程。
        override: { range: 3 },
      },
      {
        // [A-BOOK-TABLE] B-04 ① のセレクタ {MIND, SPECIAL, 1.5} が指す自己バフの心気（特殊）。
        // [M-DATA-UNLOCKKEYS]「未出のキーを先取りしてはならない」により、与バフ量は
        // 3-03・3-04・3-05 が解放済みの cost_hp / cost_pp / step_recovery に限る。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_SELFBUFF_ZEFAL',
        display_name: '聖別の祈り',
        override: { give_buff: { cost_pp: DEC, step_recovery: DEC } },
        cost_hp_mind: 100, // 帳尻の秤と同じ理由
      },
      {
        // [M-TMPL-CREATURE-PRINCIPLE]［仮身の役割］仮身が攻撃を担うため、召喚元が防御を受け持つ。
        component: 'STANCE',
        base: 'STANCE/BASIC',
        ar_mult: 200,
        free_system: true,
        class_id: 'ACT_SPEC_WALL_ZEFAL',
        display_name: '聖堂の帳',
        override: { target_scope: 'PARTY', step_startup: 180 },
        cost_hp_mind: 50, // PP は枢機卿の断罪と光槍の召喚に費やし、PP 13 では撃たれないため HP で払う
      },
    ],
  },
  {
    enemy_id: 'ENEMY_HAUSEN',
    owned_display_names: { 'SUMMON/BASIC': '灰騎士の呼集' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ハウゼン',
    role_name: '初代討伐長',
    scene_id: 'SCENE_4_01',
    max_hp: 235,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_INITIATIVE',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_STEP_THOUGHT。PROFILE_INITIATIVE の action_bonus は RUSH。
        component: 'MARTIAL',
        base: 'MARTIAL/RUSH',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BUFF_STEP_THOUGHT_HAUSEN',
        display_name: '先駆けの号',
        // 与バフ量は [M-RESOLVE-ORDER] Step 3（FLAG_MIND）で解決されるため、本アクションは心気を内包する
        // 複合特殊アクションである（[M-BASE-AR-COMPOSITE]）。心気コンポーネントの基礎値を併せて取り込む。
        compose: { from: 'MIND/BASIC', keys: ['gain_vp', 'charge_pp'] },
        override: { give_buff: { step_thought: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_OREIN',
    owned_display_names: { 'SUMMON/BASIC': '伝令の石起こし' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'オレイン',
    role_name: '囁きの伝令',
    scene_id: 'SCENE_4_02',
    max_hp: 309,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_AMBUSH',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_STEP_STARTUP。PROFILE_AMBUSH の action_bonus は HEAVY。
        component: 'MARTIAL',
        base: 'MARTIAL/HEAVY',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BUFF_STEP_STARTUP_OREIN',
        display_name: '囁く岩の報せ',
        // 与バフ量は [M-RESOLVE-ORDER] Step 3（FLAG_MIND）で解決されるため、本アクションは心気を内包する
        // 複合特殊アクションである（[M-BASE-AR-COMPOSITE]）。心気コンポーネントの基礎値を併せて取り込む。
        compose: { from: 'MIND/BASIC', keys: ['gain_vp', 'charge_pp'] },
        override: { give_buff: { step_startup: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_SERG',
    owned_display_names: { 'SUMMON/BASIC': '後続の吊り下ろし' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'セルグ',
    role_name: '逆さの森の守人',
    scene_id: 'SCENE_4_03',
    max_hp: 389,
    template: 'NORMAL',
    upper_picks: ['STANCE'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_DEFENSE_STRONG',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_DECAY_AP, BUFF_DEPLOY_AP。PROFILE_DEFENSE_STRONG の action_bonus は STANCE。
        // [M-GUARD-ASYM] が 4-03 の実効壁を 104（= round(69 × 1.50)）と確定するため、
        // 本アクションの展開APは基本型体勢 AR56 と同値の 69 を上限とする個別定義を置く
        // （[M-BASE-AR-SPECIAL]）。壁の最大値は基本型体勢と並び 69 のままである。
        component: 'STANCE',
        base: 'STANCE/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BUFF_WALL_SERG',
        display_name: '逆さの守り',
        // 与バフ量は [M-RESOLVE-ORDER] Step 3（FLAG_MIND）で解決されるため、本アクションは心気を内包する
        // 複合特殊アクションである（[M-BASE-AR-COMPOSITE]）。心気コンポーネントの基礎値を併せて取り込む。
        compose: { from: 'MIND/BASIC', keys: ['gain_vp', 'charge_pp'] },
        override: { deploy_ap: 69, give_buff: { decay_ap: DEC, deploy_ap: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_RIIN',
    owned_display_names: { 'SUMMON/BASIC': '鐘の子呼び' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'リィン',
    role_name: '沈鐘の唱者',
    scene_id: 'SCENE_4_04',
    max_hp: 454,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_EFFICIENCY',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_GAIN_VP, BUFF_CHARGE_PP。PROFILE_EFFICIENCY の action_bonus は MIND。
        // [M-GUARD-ASYM] が 4-04 の実効壁を 110（= round(73 × 1.50)）と定めるため、
        // 展開APバフ（4-03 で解放済み）を本アクションが併せ持つ。壁の基礎値は基本型体勢 AR62 の 73 である。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_BUFF_TIDE_RIIN',
        display_name: '沈鐘の唱和',
        override: { give_buff: { gain_vp: INC, charge_pp: INC, deploy_ap: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_GRAVE',
    owned_display_names: { 'SUMMON/BASIC': '渡しの影招き' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'グレイヴ',
    role_name: '渡し守',
    scene_id: 'SCENE_4_05',
    max_hp: 521,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_SNIPE',
    book_id: null,
    specials: [
      {
        // unlock: BUFF_RANGE, BUFF_ATK。PROFILE_SNIPE の action_bonus は空であり系統を指さないため、
        // 与バフ量の担い手である心気系統に置く。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_BUFF_AIM_GRAVE',
        display_name: '渡しの見定め',
        override: { give_buff: { range: INC, atk: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_VOD_RIA',
    owned_display_names: { 'SUMMON/BASIC': '肉の芽ぐみ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ヴォド＝リア',
    role_name: '喰らう環',
    scene_id: 'SCENE_4_06',
    max_hp: 568,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        // unlock: DEBUFF_COST_HP。PROFILE_CURSE の action_bonus は DEBUFF。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_COST_HP_VOD_RIA',
        display_name: '喰らう環',
        override: { give_debuff: { cost_hp: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ZOL_NA',
    owned_display_names: { 'SUMMON/BASIC': '残骸の番立て' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ゾル＝ナ',
    role_name: '門前の三十一番',
    scene_id: 'SCENE_4_07',
    max_hp: 616,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        // unlock: DEBUFF_COST_PP
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_COST_PP_ZOL_NA',
        display_name: '門前の枷',
        override: { give_debuff: { cost_pp: DEC } },
      },
    ],
  },
  {
    // [M-GUARD-BREAKER] 5-01〜5-10 の壁割り担当（要求基礎攻撃力 152 以上）。
    enemy_id: 'ENEMY_ZOL_VOD',
    owned_display_names: { ACT_SUMMON_AR39_ZOL_VOD: '核の欠け落とし', ACT_SUMMON_AR78_ZOL_VOD: '核の塊起こし' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ゾル＝ヴォド',
    role_name: '虚穴の主',
    scene_id: 'SCENE_4_08',
    max_hp: 1468,
    template: 'BOSS',
    upper_picks: ['MARTIAL', 'STANCE'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_BULWARK',
    book_id: 'B-05',
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_BREAK_ZOL_VOD',
        display_name: '深核の顎',
        breaker: 152,
        // [M-GUARD-BREAKER]［到達の要求］カバー区間の worst_distance（2）を満たす射程。
        override: { range: 3 },
      },
      {
        // [A-BOOK-TABLE] B-05 ① のセレクタ {MIND, SPECIAL, 1.5}。PP充填を確保してから
        // ②（体勢 AR117 / コストPP39）を展開する運用を定跡が担う。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_SELFBUFF_ZOL_VOD',
        display_name: '深核の呼吸',
        override: { give_buff: { charge_pp: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_007',
    owned_display_names: { 'SUMMON/BASIC': '第七の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第七のエルナ',
    role_name: '物言わぬ',
    scene_id: 'SCENE_5_01',
    max_hp: 640,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_STEP_RECOVERY_ERNA_007',
        display_name: '物言わぬ滞り',
        override: { give_debuff: { step_recovery: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_019',
    owned_display_names: { 'SUMMON/BASIC': '第十九の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第十九のエルナ',
    role_name: '数えるもの',
    scene_id: 'SCENE_5_02',
    max_hp: 767,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_STEP_THOUGHT_ERNA_019',
        display_name: '数える停滞',
        override: { give_debuff: { step_thought: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_044',
    owned_display_names: { 'SUMMON/BASIC': '第四十四の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第四十四のエルナ',
    role_name: '手だけの',
    scene_id: 'SCENE_5_03',
    max_hp: 901,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_STEP_STARTUP_ERNA_044',
        display_name: '手だけの遅れ',
        override: { give_debuff: { step_startup: DEC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_080',
    owned_display_names: { 'SUMMON/BASIC': '第八十の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第八十のエルナ',
    role_name: '脱げぬ',
    scene_id: 'SCENE_5_04',
    max_hp: 1014,
    template: 'NORMAL',
    upper_picks: ['STANCE'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_DEFENSE',
    book_id: null,
    specials: [
      {
        // unlock: DEBUFF_DECAY_AP, DEBUFF_DEPLOY_AP。PROFILE_DEFENSE の action_bonus は STANCE。
        // 与デバフ量は [M-RESOLVE-ORDER] Step 4（FLAG_MARTIAL）でのみ適用されるため、
        // 体勢と武技を内包する複合特殊アクションとする（[M-BASE-AR-COMPOSITE]）。
        component: 'STANCE',
        base: 'STANCE/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_WALL_ERNA_080',
        display_name: '剥がれる鎧',
        compose: { from: 'MARTIAL/BASIC', keys: ['range', 'atk', 'dmg_hp', 'stun', 'strip_rate'] },
        override: { give_debuff: { decay_ap: DEC, deploy_ap: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_130',
    owned_display_names: { 'SUMMON/BASIC': '第百三十の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第百三十のエルナ',
    role_name: '息をする',
    scene_id: 'SCENE_5_05',
    max_hp: 1131,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_TIDE_ERNA_130',
        display_name: '息をする枯れ',
        override: { give_debuff: { gain_vp: INC, charge_pp: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_200',
    owned_display_names: { 'SUMMON/BASIC': '第二百の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第二百のエルナ',
    role_name: '名を呼ぶ',
    scene_id: 'SCENE_5_06',
    max_hp: 1222,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_CURSE',
    book_id: null,
    specials: [
      {
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_DEBUFF_AIM_ERNA_200',
        display_name: '名を呼ぶ鈍り',
        override: { give_debuff: { range: INC, atk: INC } },
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_299',
    owned_display_names: { 'SUMMON/BASIC': '第二百九十九の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第二百九十九のエルナ',
    role_name: '灰の',
    scene_id: 'SCENE_5_07',
    max_hp: 1314,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_ASHBLIGHT',
    book_id: null,
    specials: [
      {
        // unlock: SLIP
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_SLIP_ERNA_299',
        display_name: '灰蝕',
        extras: ['give_slip'],
      },
    ],
  },
  {
    enemy_id: 'ENEMY_ERNA_300',
    owned_display_names: { 'SUMMON/BASIC': '第三百の器伏せ' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: '第三百のエルナ',
    role_name: '倣うもの',
    scene_id: 'SCENE_5_08',
    max_hp: 1377,
    template: 'NORMAL',
    upper_picks: ['MARTIAL'], // [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」で上位の値を選ぶ系統
    ai_profile_id: 'PROFILE_MIMIC',
    book_id: null,
    specials: [
      {
        // unlock: COPY
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 200,
        class_id: 'ACT_SPEC_COPY_ERNA_300',
        display_name: '倣い',
        extras: ['initial_copy_val'],
      },
    ],
  },
  {
    // [M-TMPL-ENEMY-MIRROR] 主人公初期キットの構成を倍率で写した専用構成。
    enemy_id: 'ENEMY_MIRROR_SEIN',
    owned_display_names: { 'SUMMON/BASIC': '映り身の呼び出し' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'セイン',
    role_name: '写し身',
    scene_id: 'SCENE_5_09',
    max_hp: 1441,
    template: 'MIRROR',
    ai_profile_id: 'PROFILE_MIRROR',
    book_id: 'B-06',
    specials: [
      {
        // [M-TMPL-ENEMY-MIRROR]［封印手段の到達性条件］与封印量 12.00・基礎攻撃力 152 以上。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 400,
        class_id: 'ACT_SPEC_SEAL_MIRROR',
        display_name: '写し身の封',
        override: { give_seal: 1200, atk: 152 },
      },
    ],
  },
  {
    // [M-TMPL-ENEMY-FINAL] 全系統の最高峰AR技を搭載する。
    enemy_id: 'ENEMY_VEIN',
    owned_display_names: { ACT_SUMMON_AR68_VEIN: '三度目の縁返り', ACT_SUMMON_AR136_VEIN: '六度目の縁返り', ACT_SUMMON_AR204_VEIN: '九度目の縁返り' }, // [M-STATE-ACTIONMASTER]［表示名の付け方］呼ぶ仮身に合わせる
    display_name: 'ヴェイン',
    role_name: '黒衣の巡礼者',
    scene_id: 'SCENE_5_10',
    max_hp: 6506,
    template: 'FINAL',
    ai_profile_id: 'PROFILE_TERMINUS',
    book_id: 'B-07',
    specials: [
      {
        // [A-BOOK-TABLE] B-07 ① のセレクタ {MIND, SPECIAL, 1.5}。
        component: 'MIND',
        base: 'MIND/BASIC',
        ar_mult: 150,
        class_id: 'ACT_SPEC_MIND_VEIN',
        display_name: '復輪の呼気',
        override: { give_buff: { charge_pp: INC, atk: INC } },
      },
      {
        // [M-TMPL-ENEMY-FINAL]「基礎攻撃力は、5-10 においてプレイヤーが到達しうる実効防壁の上限以上」。
        // 上限の算出は tests/audit の [M-TMPL-ENEMY-FINAL] 検査が実データから再計算して照合する。
        component: 'MARTIAL',
        base: 'MARTIAL/BASIC',
        ar_mult: 400,
        class_id: 'ACT_SPEC_TERMINUS_VEIN',
        display_name: '終焉の刃',
        override: { atk: 355 },
      },
      {
        // [M-DATA-CLASSID]［予約クラスID］ACT_REMNANT。基礎初期使用回数 0.15。
        // [M-STATE-FLAGS-EXCEPTION]「FLAG_MIND を付与。効果を持たない空振りアクションである」。
        // 本行は AR 倍率を持たない固有枠であり、[A-BOOK-SCHEMA] のセレクタ照合の対象としない
        // （B-07 ① の {MIND, SPECIAL, 1.5} が ACT_SPEC_MIND_VEIN へ一意に解決されるため）。
        component: 'REMNANT',
        base: 'MIND/BASIC',
        ar_mult: 100,
        class_id: 'ACT_REMNANT',
        display_name: '復輪の残滓',
        base_uses: 15,
        manual_sys_flag: 'FLAG_MIND',
        blank: true,
      },
    ],
  },
  {
    // [M-TMPL-VESSEL] 主人公へダメージを与えない終端オブジェクト。
    // AI無効・固定行動周期であり、静的監査・非機能テストから除外する。
    enemy_id: 'ENEMY_VESSEL',
    display_name: 'リナ',
    role_name: '第三百一の依代',
    scene_id: 'SCENE_5_11',
    max_hp: 1,
    template: 'VESSEL',
    ai_profile_id: null,
    book_id: null,
    audit_exempt: true,
    specials: [],
  },
];
