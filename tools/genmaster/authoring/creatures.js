// [I-PLAN-MASTERGEN]［人が書く入力］クリーチャーの造形（[M-DATA-CREATUREID]【レコード一覧】）。
// シーンごとに、敵マスターの召喚の帯（ARの昇順）へ割り当てる creature_id と表示名、仮身の材（material）を並べる。
// 材は [M-DATA-CREATUREID]【レコード一覧】の material 列（[M-UI-HUD]【立ち絵の動き】「仮身の結びとほどけ」に用いる）。
// 帯の数と ids の数が一致しない入力は生成器が棄却する。

const one = (id, name, material) => ({ ids: [id], names: [name], material });

export const CREATURE_FORMS = {
  SCENE_2_01: one('CREATURE_STITCHED', '縫い合わせの使役体', 'CORPSE'),
  SCENE_2_02: one('CREATURE_LISTENER', '聴き手の影', 'MIASMA'),
  SCENE_2_03: one('CREATURE_ROTTED_FAMILIAR', '腐れた使い魔', 'MIASMA'),
  // _3 は召喚（特殊）虚穴の招来が呼ぶ結晶の大腕。
  SCENE_2_04: {
    material: 'CRYSTAL',
    ids: ['CREATURE_SHARD_ARM_1', 'CREATURE_SHARD_ARM_2', 'CREATURE_SHARD_ARM_3'],
    names: ['結晶の小腕', '結晶の鉤腕', '結晶の大腕'],
  },
  SCENE_3_01: one('CREATURE_HOLLOW_ARMOR', '空鎧の門衛', 'MIASMA'),
  SCENE_3_02: one('CREATURE_ACOLYTE', '列の侍祭', 'KI'),
  SCENE_3_03: one('CREATURE_BLOOD_SCRIBE', '血の書記', 'KI'),
  SCENE_3_04: one('CREATURE_STROKE_SHADOW', '太刀筋の影', 'KI'),
  SCENE_3_05: one('CREATURE_ROYAL_GUARD', '王の近衛', 'KI'),
  SCENE_3_06: { material: 'KI', ids: ['CREATURE_SAINT_IMAGE_1', 'CREATURE_SAINT_IMAGE_2'], names: ['槍持つ聖像', '光槍の聖像'] },
  SCENE_4_01: one('CREATURE_ASH_KNIGHT', '灰の騎士', 'CORE'),
  SCENE_4_02: one('CREATURE_STONE_COURIER', '石の伝令', 'CORE'),
  SCENE_4_03: one('CREATURE_HUNG_FOLLOWER', '吊られた後続', 'CORE'),
  SCENE_4_04: one('CREATURE_BELL_CHILD', '鐘の子', 'CORE'),
  SCENE_4_05: one('CREATURE_FERRY_SHADE', '渡しを待つ影', 'CORE'),
  SCENE_4_06: one('CREATURE_FLESH_BUD', '肉の芽', 'CORE'),
  SCENE_4_07: one('CREATURE_GATE_REMNANT', '番人の残骸', 'CORE'),
  SCENE_4_08: { material: 'CORE', ids: ['CREATURE_CORE_SHARD_1', 'CREATURE_CORE_SHARD_2'], names: ['核の欠片', '核の塊'] },
  // 5-01〜5-08 の伏せる器は、シーンの順に _1〜_8 とし、表示名に術者（第N のエルナ）の数を付ける。
  SCENE_5_01: one('CREATURE_FALLEN_VESSEL_1', '第七の伏せる器', 'VESSEL'),
  SCENE_5_02: one('CREATURE_FALLEN_VESSEL_2', '第十九の伏せる器', 'VESSEL'),
  SCENE_5_03: one('CREATURE_FALLEN_VESSEL_3', '第四十四の伏せる器', 'VESSEL'),
  SCENE_5_04: one('CREATURE_FALLEN_VESSEL_4', '第八十の伏せる器', 'VESSEL'),
  SCENE_5_05: one('CREATURE_FALLEN_VESSEL_5', '第百三十の伏せる器', 'VESSEL'),
  SCENE_5_06: one('CREATURE_FALLEN_VESSEL_6', '第二百の伏せる器', 'VESSEL'),
  SCENE_5_07: one('CREATURE_FALLEN_VESSEL_7', '第二百九十九の伏せる器', 'VESSEL'),
  SCENE_5_08: one('CREATURE_FALLEN_VESSEL_8', '第三百の伏せる器', 'VESSEL'),
  SCENE_5_09: one('CREATURE_REFLECTION', '映り身', 'KI'),
  SCENE_5_10: {
    ids: ['CREATURE_RIM_DEATH_1', 'CREATURE_RIM_DEATH_2', 'CREATURE_RIM_DEATH_3'],
    names: ['三度目の縁', '六度目の縁', '九度目の縁'],
    material: 'CORE',
  },
};

// [M-DATA-CREATUREID]【個別の上書き】標準基準式（[M-TMPL-CREATURE-PRINCIPLE]）に代える値。
// max_hp は最大HPを、act_ar_summon は所持アクションを求める AR（召喚の AR に代える）を上書きする。
// special は特殊枠（既定は爪牙）を、召喚元に応じた個別定義に替える（[M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の仮身の連携］）。
// ar_mult は所持アクションを求める AR に対する百分率。
export const CREATURE_OVERRIDES = {
  CREATURE_LISTENER: { max_hp: 20 },
  CREATURE_ROTTED_FAMILIAR: {
    act_ar_summon: 6,
    // 温存を問う大振り：[M-TMPL-ENEMY-1-01]【温存を問う大振り】と同じ型。HPダメージ係数は 4.00（L8 の実効で約34）。
    special: {
      class_id: 'ACT_SPEC_GREAT_SWING_FAMILIAR',
      display_name: '大振り',
      base: 'MARTIAL/HEAVY',
      ar_mult: 100,
      override: { step_startup: 180, dmg_hp: 400, stun: false },
      base_uses: 300,
    },
  },
  // [M-TMPL-ENEMY-SPECIAL]［2-04 の削る打撃の組み合わせ］小腕の武技（基本）・急襲が小さく PP を削る。
  CREATURE_SHARD_ARM_1: {
    max_hp: 30,
    strip: { extra: 'dmg_pp', dmg_hp_rate: 70, names: { 'MARTIAL/BASIC': '結晶の爪', 'MARTIAL/RUSH': '結晶の刺し' } },
  },
  CREATURE_SHARD_ARM_2: { max_hp: 71 },
  // [M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］召喚の特殊（虚穴の招来）が呼ぶ仮身は、心気と武技の2系統のみを持つ。
  CREATURE_SHARD_ARM_3: { systems: ['MIND', 'MARTIAL'] },
};
