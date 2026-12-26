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
// 体勢C：必要発生180（壁が立つまで長く溜め、その間に打たれれば中断する）。
const stanceC = (class_id, display_name, override = {}) => ({
  class_id,
  display_name,
  base: 'STANCE/BASIC',
  ar_mult: 400,
  override: { ...override, step_startup: 180 },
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

// [M-TMPL-CREATURE-PRINCIPLE]［アクト1・2 の仮身の変則枠と特殊アクション］（2026-12-19）。
// 武技（変則）：武技（基本）の式で、スタンなし・HPダメージ0・攻撃力は重撃の式・効果1つ（[M-BASE-AR-MARTIAL]「変則」）。
// AR は ar_summon * 4.0、PPコストは仮身の武技（基本）と同じ（［固有の特殊枠］「PPコスト」）。基礎使用回数は3回（[M-BASE-USES]）。
const martialVariant = (class_id, display_name, extra) => ({
  class_id,
  display_name,
  base: 'MARTIAL/BASIC',
  ar_mult: 400,
  extras: [extra],
  atk_from: 'MARTIAL/HEAVY',
  override: { stun: false, dmg_hp: 0 },
  cost_pp_basic: true,
  base_uses: 300,
});
// 射程3の打撃。届く代わりに AR ×1.0 の軽い打撃とし、スタンを持たない。
// 削る効果を加えるときは、HPダメージ係数を 0.70 倍とする（［型から外れるアクションの利点と欠点］「欠点の付け方」）。
const longReach = (class_id, display_name, extras = []) => ({
  class_id,
  display_name,
  base: 'MARTIAL/BASIC',
  ar_mult: 100,
  extras,
  ...(extras.length > 0 ? { dmg_hp_rate: 70 } : {}),
  override: { range: 3, stun: false },
});

// [M-TMPL-CREATURE-PRINCIPLE]［仮身の役割］（2026-12-22）仮身の固有の手は、短期的な攻撃・短期的な防御・長期的な成長のいずれか1つに属し、
// 召喚元の固有の手が残りの2つを受け持つ。2-01 の使役体は攻撃、2-02 の聴き手の影と 2-04 の小腕は防御とする。
const SPECIALS = {
  // 骸の念撒き：武技（重撃）を基とし、射程3で後列まで届く大振り（攻撃）。ヴォルグが防御（死骸の盾）と成長（召喚）を受け持つ。
  // HPダメージ係数は 1.00 とする（重撃の式では 3.08。2-01 の消耗を抑える。上の BASE_OVERRIDES の最大HPと合わせて定めた）。
  CREATURE_STITCHED: martial('ACT_SPEC_THROW_STITCHED', '骸の念撒き', { base: 'MARTIAL/HEAVY', override: { range: 3, dmg_hp: 100 } }),
  // 黙しの帳：味方全体の壁（防御）。イシュが攻撃（萎えの旋律）と成長（終わらない歌）を受け持つ。
  // 聴き手の影は PP がコストちょうどまでしかたまらず、ほとんど撃てなかったため（［撃てない理由］(b)）、息吹と同じ HP で払う。
  CREATURE_LISTENER: { ...stanceA('ACT_SPEC_WALL_LISTENER', '黙しの帳', { target_scope: 'PARTY' }), ar_mult: 250, cost_hp_mind: 100 },
  // 腐汁吐き・鉤の念薙ぎは、PP に代えて息吹と同じ HP で払う（PP を積む前に使い魔・鉤腕が討たれ、撃たれなかったため）。
  CREATURE_ROTTED_FAMILIAR: { ...longReach('ACT_SPEC_REACH_ROTTED_FAMILIAR', '腐汁吐き'), cost_hp_mind: 100 },
  // 虚穴の招来（召喚（特殊））が呼ぶ小腕は、特殊アクション3個を持つ（[M-BASE-AR-SPECIAL]「召喚（特殊）」）。
  // 3つとも味方全体の壁（防御）とし、張り方を変える：すぐ張れて崩れやすい殻、長く保つが動けない根籠もり、溜めてから立つ層壁。
  CREATURE_SHARD_ARM_1: [
    // 小腕は心気の前に討たれて PP をためられないため、HP で払う。息吹（HP 12）と同じでは最大HP 15 をほぼ失うため、その4分の1とする。
    { ...stanceA('ACT_SPEC_WALL_SHARD_ARM_1', '結晶の殻', { target_scope: 'PARTY' }), cost_hp_mind: 25 },
    { ...stanceB('ACT_SPEC_WALL_LONG_SHARD_ARM_1', '結晶の根籠もり', { target_scope: 'PARTY' }), cost_hp_mind: 25 },
    { ...stanceC('ACT_SPEC_WALL_SLOW_SHARD_ARM_1', '結晶の層壁', { target_scope: 'PARTY' }), cost_hp_mind: 25 },
  ],
  CREATURE_SHARD_ARM_2: { ...longReach('ACT_SPEC_REACH_SHARD_ARM_2', '鉤の念薙ぎ'), cost_hp_mind: 100 },
  // 結晶の雪崩：武技（重撃）と体勢の複合。打ち下ろした後に壁を張る（[M-RESOLVE-ORDER] Step 4 → Step 5）。
  CREATURE_SHARD_ARM_3: {
    class_id: 'ACT_SPEC_AVALANCHE_SHARD_ARM_3',
    display_name: '結晶の雪崩',
    base: 'MARTIAL/HEAVY',
    ar_mult: 100,
    compose: { from: 'STANCE/BASIC', keys: ['deploy_ap'] },
    override: { stun: false },
    cost_pp_basic: true,
  },
  // アクト3（2026-12-24）：3-01・3-02・3-04・3-05 は防御、3-03・3-06 は攻撃とする（[M-TMPL-CREATURE-PRINCIPLE]［アクト3 の仮身の特殊アクション］）。
  // PP をためる前に討たれるため、壁と取り立ては息吹の半分の HP で払う。
  CREATURE_HOLLOW_ARMOR: { ...stanceC('ACT_SPEC_WALL_HOLLOW_ARMOR', '門の居座り', { target_scope: 'PARTY' }), ar_mult: 100, cost_hp_mind: 50 },
  CREATURE_ACOLYTE: { ...stanceB('ACT_SPEC_WALL_ACOLYTE', '列の踏み止まり', { target_scope: 'PARTY' }), ar_mult: 100, cost_hp_mind: 50 },
  // 血の取り立て：武技と心気の複合。相手を傷つけ、取り立てた血を味方全体の VP に記す。基とする系統は武技（攻撃）。
  CREATURE_BLOOD_SCRIBE: {
    class_id: 'ACT_SPEC_COLLECT_BLOOD_SCRIBE',
    display_name: '血の取り立て',
    base: 'MARTIAL/BASIC',
    ar_mult: 100,
    compose: { from: 'MIND/BASIC', keys: ['gain_vp'] },
    override: { stun: false, target_scope: 'PARTY' },
    cost_hp_mind: 50,
  },
  // 影の受け流し：体勢と武技の複合。壁を張りながら、隣り合う相手を傷つける。基とする系統は体勢（防御）。
  CREATURE_STROKE_SHADOW: {
    class_id: 'ACT_SPEC_PARRY_STROKE_SHADOW',
    display_name: '影の受け流し',
    base: 'STANCE/BASIC',
    ar_mult: 200,
    compose: { from: 'MARTIAL/BASIC', keys: ['range', 'atk', 'dmg_hp'] },
    override: {},
    cost_hp_mind: 50,
  },
  CREATURE_ROYAL_GUARD: { ...stanceA('ACT_SPEC_WALL_ROYAL_GUARD', '身代わりの構え', { target_scope: 'PARTY' }), ar_mult: 100, cost_hp_mind: 50 },
  CREATURE_SAINT_IMAGE_1: { ...martial('ACT_SPEC_CRUSH_SAINT_IMAGE_1', '聖光の裁き', { base: 'MARTIAL/HEAVY' }), cost_hp_mind: 50 },
  CREATURE_SAINT_IMAGE_2: { ...martial('ACT_SPEC_THROW_SAINT_IMAGE_2', '光槍の顕し射ち', { override: { range: 3 } }), cost_hp_mind: 50 },
  CREATURE_ASH_KNIGHT: martial('ACT_SPEC_SLIP_ASH_KNIGHT', '灰被せ', { extras: ['give_slip'] }),
  CREATURE_STONE_COURIER: mind('ACT_SPEC_SELFBUFF_STONE_COURIER', '石の早報せ', { give_buff: { step_startup: DEC } }),
  CREATURE_HUNG_FOLLOWER: martial('ACT_SPEC_INTERFERE_HUNG_FOLLOWER', '縄の呼び寄せ', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_BELL_CHILD: martial('ACT_SPEC_DEBUFF_STEP_RECOVERY_BELL_CHILD', '鐘の残響', { override: { give_debuff: { step_recovery: DEC } } }),
  CREATURE_FERRY_SHADE: martial('ACT_SPEC_DRAIN_VP_FERRY_SHADE', '渡し賃', { extras: ['dmg_vp'] }),
  CREATURE_FLESH_BUD: stanceB('ACT_SPEC_WALL_FLESH_BUD', '芽の根張り'),
  CREATURE_GATE_REMNANT: martial('ACT_SPEC_INTERFERE_GATE_REMNANT', '番人の拒絶', { override: { interfere_pos: 'PUSH' } }),
  CREATURE_CORE_SHARD_1: martial('ACT_SPEC_DRAIN_PP_CORE_SHARD_1', '欠片の熱', { extras: ['dmg_pp'] }),
  CREATURE_CORE_SHARD_2: martial('ACT_SPEC_CRUSH_CORE_SHARD_2', '熱の呑み込み', { base: 'MARTIAL/HEAVY' }),
  CREATURE_FALLEN_VESSEL_1: martial('ACT_SPEC_DEBUFF_STEP_STARTUP_FALLEN_VESSEL_1', '泥の纏わり', { override: { give_debuff: { step_startup: DEC } } }),
  CREATURE_FALLEN_VESSEL_2: martial('ACT_SPEC_DRAIN_PP_FALLEN_VESSEL_2', '影の吸い', { extras: ['dmg_pp'] }),
  CREATURE_FALLEN_VESSEL_3: martial('ACT_SPEC_INTERFERE_FALLEN_VESSEL_3', '白い手の招き', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_FALLEN_VESSEL_4: stanceB('ACT_SPEC_WALL_FALLEN_VESSEL_4', '外殻の籠もり'),
  CREATURE_FALLEN_VESSEL_5: martial('ACT_SPEC_RUSH_FALLEN_VESSEL_5', 'ちぐはぐな念', { base: 'MARTIAL/RUSH' }),
  CREATURE_FALLEN_VESSEL_6: martial('ACT_SPEC_DRAIN_VP_FALLEN_VESSEL_6', '名の剥ぎ取り', { extras: ['dmg_vp'] }),
  CREATURE_FALLEN_VESSEL_7: martial('ACT_SPEC_SLIP_FALLEN_VESSEL_7', '伸びる髪の絡み', { extras: ['give_slip'] }),
  CREATURE_FALLEN_VESSEL_8: martial('ACT_SPEC_CRUSH_FALLEN_VESSEL_8', '似姿の念', { base: 'MARTIAL/HEAVY' }),
  CREATURE_REFLECTION: martial('ACT_SPEC_RUSH_REFLECTION', '鏡の閃き', { base: 'MARTIAL/RUSH' }),
  CREATURE_RIM_DEATH_1: martial('ACT_SPEC_INTERFERE_RIM_DEATH_1', '縁の引き戻し', { override: { range: 2, interfere_pos: 'PULL' } }),
  CREATURE_RIM_DEATH_2: martial('ACT_SPEC_STRIP_AP_RIM_DEATH_2', '縁の締め', { extras: ['dmg_ap'] }),
  CREATURE_RIM_DEATH_3: martial('ACT_SPEC_CRUSH_RIM_DEATH_3', '縁切りの呪い', { base: 'MARTIAL/HEAVY' }),
};

const BASE_OVERRIDES = {
  // アクト3（2026-12-24）：敵マスターの後ろに残る仮身の壁を主人公が破れるよう、基準式の約4分の1とする（［個別の上書き］「アクト3 の仮身の最大HPの理由」）。
  CREATURE_HOLLOW_ARMOR: { max_hp: 13 },
  CREATURE_ACOLYTE: { max_hp: 19 },
  CREATURE_BLOOD_SCRIBE: { max_hp: 27 },
  CREATURE_STROKE_SHADOW: { max_hp: 33 },
  CREATURE_ROYAL_GUARD: { max_hp: 39 },
  CREATURE_SAINT_IMAGE_1: { max_hp: 30 },
  // 光槍の聖像は召喚の AR 60 の手では息吹（HP 209）を払えず、何も撃てないため、所持アクションを AR 20 から求める。
  CREATURE_SAINT_IMAGE_2: { max_hp: 30, act_ar_summon: 20 },
  // 2026-12-22：攻撃の役割（［仮身の役割］）に替えた後、標準の HP 15 では 2-01 の消耗が 19% から 36% に増え、後のシーンの供犠が増えた。
  // 12 では 2-01 が早く決着し、ヴォルグの死骸の盾が一度も撃たれないため、13 とし、骸の念撒きの HPダメージ係数を下げる（SPECIALS）。
  // 2026-12-25：2-01・2-02 のダメージを 1.5 倍としたため、使役体を 22、聴き手の影を 30 とする（[M-DATA-CREATUREID]「2-01・2-02 の仮身の最大HPの理由」）。
  CREATURE_STITCHED: { max_hp: 22 },
  // 2026-12-22：防御の役割に合わせ、VP を削る変則枠（聞き咎め）を外す（［仮身の役割］）。
  CREATURE_LISTENER: { max_hp: 30 },
  CREATURE_ROTTED_FAMILIAR: {
    act_ar_summon: 6,
    variant: martialVariant('ACT_VARIANT_STRIP_VP_ROTTED_FAMILIAR', '腐れの吐息', 'dmg_vp'),
    // 温存を問う大振り：[M-TMPL-ENEMY-1-01]【温存を問う大振り】と同じ型。HPダメージ係数は 4.00（L8 の実効で約34）。
    // 2026-12-19 から武技（重撃）の個別定義として重撃の行に代える（[M-TMPL-CREATURE-PRINCIPLE]）。
    heavy: {
      class_id: 'ACT_HEAVY_MIRE_FAMILIAR',
      display_name: '腐れの澱み',
      base: 'MARTIAL/HEAVY',
      ar_mult: 100,
      override: { step_startup: 180, dmg_hp: 400, stun: false },
      base_uses: 300,
    },
  },
  // 2026-12-19：小腕の武技（基本）・急襲の削る効果と、心気・武技の2系統への限定を外す（[M-TMPL-ENEMY-SPECIAL]［2-04 の削る打撃の組み合わせ］）。
  // 2026-12-20：虚穴の招来の欠点として、小腕は武技・体勢の基本の手を持たず、心気（基本・無想）・特殊アクション3個・隊列交代だけを持つ
  // （[M-BASE-AR-SPECIAL]「召喚（特殊）」）。心気は、特殊アクションのPPコストを賄うために残す。3つの手を撃ち切った後は、心気を積むだけの壁となる。
  CREATURE_SHARD_ARM_1: { max_hp: 35, systems: ['MIND'] },
  CREATURE_SHARD_ARM_2: { max_hp: 165, variant: martialVariant('ACT_VARIANT_STRIP_VP_SHARD_ARM_2', '鉤の念掠め', 'dmg_vp') },
  // 2026-12-24：腕3体の最大HPは、[M-DATA-CREATUREID]「2-04 の仮身の最大HPの理由」による。
  CREATURE_SHARD_ARM_3: {
    max_hp: 220,
    variant: martialVariant('ACT_VARIANT_STRIP_PP_SHARD_ARM_3', '結晶の吸い上げ', 'dmg_pp'),
    // 結晶の重圧：武技（重撃）の個別定義として重撃の行に代える（[M-TMPL-CREATURE-PRINCIPLE]）。
    heavy: { class_id: 'ACT_HEAVY_CRUSH_SHARD_ARM_3', display_name: '結晶の重圧', base: 'MARTIAL/HEAVY', ar_mult: 400, override: { stun: false }, cost_pp_basic: true },
  },
};

// 個別の上書きに、仮身ごとの特殊枠を合わせる（腐れた使い魔は上の個別定義を用いる）。
export const CREATURE_OVERRIDES = Object.fromEntries(
  [...Object.keys(SPECIALS), ...Object.keys(BASE_OVERRIDES).filter((id) => SPECIALS[id] === undefined)].map((id) => [
    id,
    { ...(SPECIALS[id] === undefined ? {} : { special: SPECIALS[id] }), ...BASE_OVERRIDES[id] },
  ]),
);
