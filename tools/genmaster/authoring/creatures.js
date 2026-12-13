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
// special は仮身ごとの特殊枠（下の SPECIALS。召喚元に応じた個別定義は BASE_OVERRIDES に置く）（[M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の仮身の連携］）。
// ar_mult は所持アクションを求める AR に対する百分率。
// [M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］仮身ごとの特殊枠。共通の型を置かず、仮身ごとに性能と使い手から定める。
// 各手は系統ごとの欠点（[M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］）を持つ。アクト3〜5 は仮の値（同アクトの再測定で定める）。
const DEC = 33;
const NO_STUN = { stun: false }; // 武技の欠点
const martial = (class_id, display_name, extra = {}) => ({
  class_id,
  display_name,
  base: extra.base ?? 'MARTIAL/BASIC',
  ar_mult: 400,
  extras: extra.extras ?? [],
  override: { ...(extra.override ?? {}), ...NO_STUN },
  cost_pp_basic: true,
});
// 体勢A：発生0・硬直1・AP減衰率1.0（すぐ張れるが壁はすぐ消える）。体勢B：硬直550（壁は長く保つが動けない）。
const stanceA = (class_id, display_name, override = {}) => ({
  class_id,
  display_name,
  base: 'STANCE/BASIC',
  ar_mult: 400,
  override: { ...override, step_startup: 0, step_recovery: 1, decay_ap: 100 },
  cost_pp_basic: true,
});
const stanceB = (class_id, display_name, override = {}) => ({
  class_id,
  display_name,
  base: 'STANCE/BASIC',
  ar_mult: 400,
  override: { ...override, step_recovery: 550 },
  cost_pp_basic: true,
});
// 心気の欠点：PP充填効率0。
const mind = (class_id, display_name, override = {}) => ({
  class_id,
  display_name,
  base: 'MIND/BASIC',
  ar_mult: 150, // 心気（特殊）は ar_summon * 1.5（[M-TMPL-CREATURE-PRINCIPLE]）
  override: { ...override, charge_pp: 0 },
});

const SPECIALS = {
  CREATURE_STITCHED: stanceA('ACT_SPEC_WALL_STITCHED', '肉継ぎ', { target_scope: 'PARTY' }),
  CREATURE_LISTENER: martial('ACT_SPEC_DEBUFF_STEP_THOUGHT_LISTENER', '聞き咎め', { override: { give_debuff: { step_thought: 15 } } }), // ［固有の特殊枠］「聞き咎めの幅」
  CREATURE_SHARD_ARM_1: martial('ACT_SPEC_STRIP_AP_SHARD_ARM_1', '棘撒き', { extras: ['dmg_ap'] }),
  CREATURE_SHARD_ARM_2: martial('ACT_SPEC_INTERFERE_SHARD_ARM_2', '鉤引き', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_SHARD_ARM_3: martial('ACT_SPEC_CRUSH_SHARD_ARM_3', '圧し潰し', { base: 'MARTIAL/HEAVY' }),
  CREATURE_HOLLOW_ARMOR: stanceB('ACT_SPEC_WALL_HOLLOW_ARMOR', '門の居座り'),
  CREATURE_ACOLYTE: martial('ACT_SPEC_INTERFERE_ACOLYTE', '列の押し出し', { override: { interfere_pos: 'PUSH' } }),
  CREATURE_BLOOD_SCRIBE: martial('ACT_SPEC_DEBUFF_COST_HP_BLOOD_SCRIBE', '血の取り立て', { override: { give_debuff: { cost_hp: DEC } } }),
  CREATURE_STROKE_SHADOW: martial('ACT_SPEC_RUSH_STROKE_SHADOW', '影の抜き打ち', { base: 'MARTIAL/RUSH' }),
  CREATURE_ROYAL_GUARD: stanceA('ACT_SPEC_WALL_ROYAL_GUARD', '身代わりの構え', { target_scope: 'PARTY' }),
  CREATURE_SAINT_IMAGE_1: martial('ACT_SPEC_CRUSH_SAINT_IMAGE_1', '聖槍の突き下ろし', { base: 'MARTIAL/HEAVY' }),
  CREATURE_SAINT_IMAGE_2: martial('ACT_SPEC_THROW_SAINT_IMAGE_2', '光槍の投擲', { override: { range: 3 } }),
  CREATURE_ASH_KNIGHT: martial('ACT_SPEC_SLIP_ASH_KNIGHT', '灰被せ', { extras: ['give_slip'] }),
  CREATURE_STONE_COURIER: mind('ACT_SPEC_SELFBUFF_STONE_COURIER', '石の早報せ', { give_buff: { step_startup: DEC } }),
  CREATURE_HUNG_FOLLOWER: martial('ACT_SPEC_INTERFERE_HUNG_FOLLOWER', '縄の引き寄せ', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_BELL_CHILD: martial('ACT_SPEC_DEBUFF_STEP_RECOVERY_BELL_CHILD', '鐘の残響', { override: { give_debuff: { step_recovery: DEC } } }),
  CREATURE_FERRY_SHADE: martial('ACT_SPEC_DRAIN_VP_FERRY_SHADE', '渡し賃', { extras: ['dmg_vp'] }),
  CREATURE_FLESH_BUD: stanceB('ACT_SPEC_WALL_FLESH_BUD', '芽の根張り'),
  CREATURE_GATE_REMNANT: martial('ACT_SPEC_INTERFERE_GATE_REMNANT', '番人の締め出し', { override: { interfere_pos: 'PUSH' } }),
  CREATURE_CORE_SHARD_1: martial('ACT_SPEC_DRAIN_PP_CORE_SHARD_1', '欠片の熱', { extras: ['dmg_pp'] }),
  CREATURE_CORE_SHARD_2: martial('ACT_SPEC_CRUSH_CORE_SHARD_2', '塊の呑み込み', { base: 'MARTIAL/HEAVY' }),
  CREATURE_FALLEN_VESSEL_1: martial('ACT_SPEC_DEBUFF_STEP_STARTUP_FALLEN_VESSEL_1', '泥の纏わり', { override: { give_debuff: { step_startup: DEC } } }),
  CREATURE_FALLEN_VESSEL_2: martial('ACT_SPEC_DRAIN_PP_FALLEN_VESSEL_2', '影の吸い', { extras: ['dmg_pp'] }),
  CREATURE_FALLEN_VESSEL_3: martial('ACT_SPEC_INTERFERE_FALLEN_VESSEL_3', '白い手の掴み', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_FALLEN_VESSEL_4: stanceB('ACT_SPEC_WALL_FALLEN_VESSEL_4', '外殻の籠もり'),
  CREATURE_FALLEN_VESSEL_5: martial('ACT_SPEC_RUSH_FALLEN_VESSEL_5', 'ちぐはぐな踏み出し', { base: 'MARTIAL/RUSH' }),
  CREATURE_FALLEN_VESSEL_6: martial('ACT_SPEC_DRAIN_VP_FALLEN_VESSEL_6', '名の剥ぎ取り', { extras: ['dmg_vp'] }),
  CREATURE_FALLEN_VESSEL_7: martial('ACT_SPEC_SLIP_FALLEN_VESSEL_7', '伸びる髪の絡み', { extras: ['give_slip'] }),
  CREATURE_FALLEN_VESSEL_8: martial('ACT_SPEC_CRUSH_FALLEN_VESSEL_8', '似姿の一撃', { base: 'MARTIAL/HEAVY' }),
  CREATURE_REFLECTION: martial('ACT_SPEC_RUSH_REFLECTION', '鏡の踏み込み', { base: 'MARTIAL/RUSH' }),
  CREATURE_RIM_DEATH_1: martial('ACT_SPEC_INTERFERE_RIM_DEATH_1', '縁の引き戻し', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_RIM_DEATH_2: martial('ACT_SPEC_STRIP_AP_RIM_DEATH_2', '縁の締め', { extras: ['dmg_ap'] }),
  CREATURE_RIM_DEATH_3: martial('ACT_SPEC_CRUSH_RIM_DEATH_3', '縁の断ち', { base: 'MARTIAL/HEAVY' }),
};

const BASE_OVERRIDES = {
  CREATURE_LISTENER: { max_hp: 20 },
  CREATURE_ROTTED_FAMILIAR: {
    act_ar_summon: 6,
    // 温存を問う大振り：[M-TMPL-ENEMY-1-01]【温存を問う大振り】と同じ型。HPダメージ係数は 4.00（L8 の実効で約34）。
    special: {
      class_id: 'ACT_SPEC_GREAT_SWING_FAMILIAR',
      display_name: '腐れ腕の叩きつけ',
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

// 個別の上書きに、仮身ごとの特殊枠を合わせる（腐れた使い魔は上の個別定義を用いる）。
export const CREATURE_OVERRIDES = Object.fromEntries(
  [...Object.keys(SPECIALS), ...Object.keys(BASE_OVERRIDES).filter((id) => SPECIALS[id] === undefined)].map((id) => [
    id,
    { ...(SPECIALS[id] === undefined ? {} : { special: SPECIALS[id] }), ...BASE_OVERRIDES[id] },
  ]),
);
