// [I-PLAN-MASTERGEN] 構成テンプレート（[M-TMPL-ENEMY] 配下・[M-TMPL-CREATURE-PRINCIPLE]）の展開器。
// 各テンプレートの構成リストを1行ずつ、[M-DATA-ENEMYMASTER]［テンプレートとレコードの関係］の
// 手続き（L の代入 → 基準式 → 個別上書き）でアクションマスタのレコードへ変換する。
// 決定論層につき浮動小数演算・除算演算子を用いない（[I-ENV-TOOLING]［禁止事項の検査規則］）。

import { floorDiv, roundDiv } from '../../src/num/helpers.ts';
import {
  blankParams,
  breakerDmgHp,
  buildRecord,
  classId,
  componentParams,
  creatureMaxHp,
  martialExtra,
  placeholderText,
  rootCounterRecord,
  rootMartialRecord,
  swapSingleRecord,
  tieredName,
  USES_BASIC,
  USES_HEAVY,
  USES_SPECIAL,
  VARIANT_DISPLAY,
} from './lib.js';

// [M-TMPL-ENEMY-PRINCIPLE]［敵マスターの基本型所持構成］各テンプレートに共通する基底。
// マスター根源武技は配列末尾に置くため本表に含めない。
const BASE_KIT = [
  ['MIND', 'BASIC', 100],
  ['MIND', 'MUSOU', 100],
  ['MARTIAL', 'BASIC', 100],
  ['MARTIAL', 'HEAVY', 100],
  ['STANCE', 'BASIC', 100],
];

// 各テンプレートの追加枠。特殊枠は人が書く入力（authoring/enemies.js）が与える。
const EXTRA_SLOTS = {
  // [M-TMPL-ENEMY-1-01]
  E1_01: [
    ['MARTIAL', 'BASIC', 200],
    ['STANCE', 'BASIC', 200],
  ],
  // [M-TMPL-ENEMY-1-02]
  E1_02: [
    ['MARTIAL', 'BASIC', 200],
    ['MARTIAL', 'BASIC', 300],
    ['MARTIAL', 'RUSH', 100],
    ['STANCE', 'BASIC', 200],
  ],
  // [M-TMPL-ENEMY-NORMAL] 4つ目の要素 upper は「または」の上位の値（AR倍率の百分率）。上位を選ぶ行は upper_picks が決める。
  NORMAL: [
    ['MARTIAL', 'BASIC', 200, { upper: 400 }],
    ['MARTIAL', 'RUSH', 100],
    ['STANCE', 'BASIC', 200, { upper: 400 }],
    ['SUMMON', 'BASIC', 100, { upper: 300 }],
  ],
  // [M-TMPL-ENEMY-BOSS] 召喚の2行は、召喚（特殊）を持つときは1行目が、持たないときは2行目が上位を選ぶ行となる。
  BOSS: [
    ['MARTIAL', 'BASIC', 200, { upper: 400 }],
    ['MARTIAL', 'BASIC', 300],
    ['MARTIAL', 'RUSH', 100],
    ['MARTIAL', 'RUSH', 300],
    ['MARTIAL', 'HEAVY', 300],
    ['STANCE', 'BASIC', 200, { upper: 400 }],
    ['STANCE', 'BASIC', 300],
    ['SUMMON', 'BASIC', 100, { upper: 300, summon_row: 1 }],
    ['SUMMON', 'BASIC', 200, { upper: 300, summon_row: 2 }],
  ],
  // [M-TMPL-ENEMY-MIRROR] 主人公初期キットの構成を倍率で写す。
  MIRROR: [
    ['MARTIAL', 'BASIC', 200],
    ['MARTIAL', 'HEAVY', 500],
    ['STANCE', 'BASIC', 200],
    ['SUMMON', 'BASIC', 100],
  ],
  // [M-TMPL-ENEMY-FINAL]
  FINAL: [
    ['MARTIAL', 'BASIC', 200],
    ['MARTIAL', 'BASIC', 300],
    ['MARTIAL', 'BASIC', 400],
    ['MARTIAL', 'RUSH', 100],
    ['MARTIAL', 'RUSH', 300],
    ['MARTIAL', 'HEAVY', 300],
    ['STANCE', 'BASIC', 200],
    ['STANCE', 'BASIC', 300],
    ['STANCE', 'BASIC', 400],
    ['SUMMON', 'BASIC', 100],
    ['SUMMON', 'BASIC', 200],
    ['SUMMON', 'BASIC', 300],
  ],
};

// [M-DATA-CLASSID]［生成クラスIDの命名］変種名は構成テンプレートの行が指す変種である。
const VARIANT_NAME = {
  'MIND/BASIC': 'MIND',
  'MIND/MUSOU': 'MUSOU',
  'MARTIAL/BASIC': 'SLASH',
  'MARTIAL/RUSH': 'RUSH',
  'MARTIAL/HEAVY': 'HEAVY',
  'STANCE/BASIC': 'GUARD',
  'SUMMON/BASIC': 'SUMMON',
};

// [M-STATE-ACTIONMASTER]［表示名の付け方］共有のレコードは変種ごとの名に段を添える。
const sharedDisplayName = (key, arTenths) => tieredName(VARIANT_DISPLAY[key], arTenths);

// [M-BASE-USES] 基礎使用回数。6回＝単一効果の基本型、3回＝重撃・急襲・無想・召喚（基本）。
const BASE_USES = {
  'MIND/BASIC': USES_BASIC,
  'MIND/MUSOU': USES_HEAVY,
  'MARTIAL/BASIC': USES_BASIC,
  'MARTIAL/RUSH': USES_HEAVY,
  'MARTIAL/HEAVY': USES_HEAVY,
  'STANCE/BASIC': USES_BASIC,
  'SUMMON/BASIC': USES_HEAVY,
};

// 所持アクション配列の並び。追加枠は同変種の基本型の直後に置く（[M-TMPL-ENEMY-1-02] の構成順）。
const VARIANT_ORDER = [
  'MIND/BASIC',
  'MIND/MUSOU',
  'MARTIAL/BASIC',
  'MARTIAL/RUSH',
  'MARTIAL/HEAVY',
  'STANCE/BASIC',
  'SUMMON/BASIC',
];

function variantKey(component, variant) {
  return `${component}/${variant}`;
}

// AR ≒ L * n。arMultCenti は n の centi 表記であり、AR は 1/10 単位の整数で返す。
export function arTenthsOf(level, arMultCenti) {
  const product = level * arMultCenti;
  if (product % 10 !== 0) {
    throw new Error(`AR が 1/10 単位に収まらない: L=${level} × ${arMultCenti}`);
  }
  return floorDiv(product, 10);
}

// AR ≒ ar_summon * n（[M-TMPL-CREATURE-PRINCIPLE]）。基準が 1/10 単位の AR である点が arTenthsOf と異なる。
function scaleArTenths(arTenths, arMultCenti) {
  const product = arTenths * arMultCenti;
  if (product % 100 !== 0) {
    throw new Error(`AR が 1/10 単位に収まらない: AR=${arTenths} × ${arMultCenti}`);
  }
  return floorDiv(product, 100);
}

// [M-BASE-PRINCIPLE] 個別上書き。基礎値が既存レコードと相違する場合に限り所持者キーを付す
// （[M-DATA-CLASSID]［上書きによる分岐］）。相違しない上書きはクラスIDを分岐させない。
function applyOverride(params, override) {
  if (override === undefined) {
    return { params, changed: false };
  }
  const next = { ...params };
  let changed = false;
  for (const key of Object.keys(override)) {
    if (!(key in next)) {
      throw new Error(`未知の上書きキー: ${key}`);
    }
    // 関数は基準式の値からの相対の上書き（［型から外れるアクションの利点と欠点］の行ごとに異なる増減）。
    const value = typeof override[key] === 'function' ? override[key](next[key]) : override[key];
    if (JSON.stringify(next[key]) !== JSON.stringify(value)) {
      changed = true;
    }
    next[key] = value;
  }
  return { params: next, changed };
}

// 基本型の1行を展開する。summonIdOf は SUMMON 行の summon_id を解決する。
function expandBasicRow(row, level, ownerKey, summonIdOf, ownedNames = {}) {
  const [component, variant, arMultCenti, options = {}] = row;
  const key = variantKey(component, variant);
  const arTenths = arTenthsOf(level, arMultCenti);
  const summonId = component === 'SUMMON' ? summonIdOf(arTenths) : null;
  let base = componentParams(key, arTenths, summonId);
  // 追加パラメータ（[M-BASE-AR-MARTIAL]）。基本型の基礎値と相違するため、所持者のキーを付けて分岐させる。
  for (const extra of options.extras ?? []) {
    base = { ...base, [extra]: martialExtra(key, arTenths, extra) };
  }
  // [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］dmg_hp_rate：HPダメージ係数に掛ける百分率（削る効果の欠点）。
  if (options.dmg_hp_rate !== undefined) {
    base = { ...base, dmg_hp: roundDiv(base.dmg_hp * options.dmg_hp_rate, 100) };
  }
  const { params, changed: overridden } = applyOverride(base, options.override);
  const changed = overridden || (options.extras ?? []).length > 0 || options.dmg_hp_rate !== undefined;
  const baseName = classId(VARIANT_NAME[key], arTenths);
  // [M-DATA-CLASSID]【召喚の分岐】召喚（基本）は summon_id が所持者ごとに異なるため、常に所持者のキーを付ける。
  const classIdValue = changed || component === 'SUMMON' ? `${baseName}_${ownerKey}` : baseName;
  const baseUses = options.base_uses ?? BASE_USES[key];
  return {
    component,
    variant,
    arMultCenti,
    arTenths,
    classId: classIdValue,
    key,
    owned: classIdValue !== baseName,
    // 持ち主ごとのレコードは人が付けた名（段は後で、同じ持ち主の同じ変種が複数あるときに添える）。未命名は未執筆の書式。
    record: buildRecord(
      classIdValue,
      options.display_name ??
        (classIdValue !== baseName
          ? (ownedNames[classIdValue] ?? ownedNames[key] ?? placeholderText(classIdValue, []))
          : sharedDisplayName(key, arTenths)),
      baseUses,
      true,
      params,
    ),
  };
}

// 特殊型の1行を展開する。[M-BASE-AR-SPECIAL] により基準式の拘束を受けず、
// 下地（base）の算出結果へ、追加パラメータ（extras）・内包コンポーネント（compose）・
// 個別定義（override）を順に重ねた値をそのままレコードとする。
function expandSpecialRow(row, level, summonIdOf) {
  const arTenths = arTenthsOf(level, row.ar_mult);
  // [M-BASE-AR-SUMMON] ar_summon は既定で召喚アクション自身のARを引き継ぎ、ar_summon_mult で個別に与える。
  // 召喚の各値（VPコスト・summon_id）は ar_summon から算出する。
  const summonTenths = row.ar_summon_mult === undefined ? arTenths : arTenthsOf(level, row.ar_summon_mult);
  const summonId = row.base === 'SUMMON/BASIC' ? summonIdOf(summonTenths) : null;
  const baseTenths = row.base === 'SUMMON/BASIC' ? summonTenths : arTenths;
  let base = row.blank === true ? blankParams() : componentParams(row.base, baseTenths, summonId);
  for (const key of row.extras ?? []) {
    base = { ...base, [key]: martialExtra(row.base, arTenths, key) };
  }
  if (row.breaker !== undefined) {
    // [M-GUARD-BREAKER] 壁割り担当は要求基礎攻撃力と、それに見合うHPダメージ係数を併せ持つ。
    base = { ...base, atk: row.breaker, dmg_hp: Math.max(base.dmg_hp, breakerDmgHp(row.breaker)) };
  }
  if (row.compose !== undefined) {
    // [M-BASE-AR-COMPOSITE] 内包する各コンポーネントのパラメータ基礎値を個別に取り込む。
    const other = componentParams(row.compose.from, arTenths, null);
    for (const key of row.compose.keys) {
      base = { ...base, [key]: other[key] };
    }
  }
  if (row.dmg_hp_rate !== undefined) {
    // ［型から外れるアクションの利点と欠点］削る効果の欠点（basic 行の dmg_hp_rate と同じ）。
    base = { ...base, dmg_hp: roundDiv(base.dmg_hp * row.dmg_hp_rate, 100) };
  }
  if (row.atk_from !== undefined) {
    // [M-BASE-AR-MARTIAL]「変則」攻撃力は同ARの武技（重撃）の式による。
    base = { ...base, atk: componentParams(row.atk_from, arTenths, null).atk };
  }
  const { params } = applyOverride(base, row.override);
  if (row.cost_hp_mind !== undefined) {
    // [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］「HPで払う特殊」PP・VP に代えて、持ち主の心気（基本）の HPコストに cost_hp_mind（百分率）を掛けた HP を払う。
    params.cost_pp = 0;
    params.cost_vp = 0;
    params.cost_hp = roundDiv(componentParams('MIND/BASIC', arTenthsOf(level, 100), null).cost_hp * row.cost_hp_mind, 100);
  }
  return {
    component: row.component,
    variant: row.variant_kind ?? 'SPECIAL',
    arMultCenti: row.ar_mult,
    arTenths,
    key: row.blank === true ? null : row.base, // 下地の基準式（[M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］の比べる相手）
    classId: row.class_id,
    record: buildRecord(
      row.class_id,
      row.display_name,
      row.base_uses ?? USES_SPECIAL,
      row.inheritable ?? true,
      params,
      row.manual_sys_flag ?? null,
    ),
  };
}

// [M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の仮身の連携］仮身の特殊枠の個別定義。
// base の基準式を ar_mult（ar_summon に対する百分率）の AR で引き、extras の追加パラメータと override を重ねる。
function expandCreatureSpecial(special, arSummonTenths) {
  const arTenths = scaleArTenths(arSummonTenths, special.ar_mult);
  let base = componentParams(special.base, arTenths, null);
  for (const key of special.extras ?? []) {
    base = { ...base, [key]: martialExtra(special.base, arTenths, key) };
  }
  if (special.compose !== undefined) {
    // [M-BASE-AR-COMPOSITE] 内包する各コンポーネントのパラメータ基礎値を個別に取り込む。
    const other = componentParams(special.compose.from, arTenths, null);
    for (const key of special.compose.keys) {
      base = { ...base, [key]: other[key] };
    }
  }
  if (special.dmg_hp_rate !== undefined) {
    // [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］削る効果を加えた打撃は、HPダメージを浅くする。
    base = { ...base, dmg_hp: roundDiv(base.dmg_hp * special.dmg_hp_rate, 100) };
  }
  if (special.atk_from !== undefined) {
    // [M-BASE-AR-MARTIAL]「変則」攻撃力は同ARの武技（重撃）の式による。
    base = { ...base, atk: componentParams(special.atk_from, arTenths, null).atk };
  }
  const { params } = applyOverride(base, special.override);
  // [M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］PPコストは、仮身の心気1回で届くよう、仮身の武技（基本）（AR ×1.0）と同じとする。
  if (special.cost_pp_basic) {
    params.cost_pp = componentParams('MARTIAL/BASIC', arSummonTenths, null).cost_pp;
  }
  if (special.cost_hp_mind !== undefined) {
    // [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］「HPで払う特殊」PP・VP に代えて、持ち主の心気（基本）の HPコストに cost_hp_mind（百分率）を掛けた HP を払う。
    params.cost_pp = 0;
    params.cost_vp = 0;
    params.cost_hp = roundDiv(componentParams('MIND/BASIC', arSummonTenths, null).cost_hp * special.cost_hp_mind, 100);
  }
  return {
    classId: special.class_id,
    arTenths,
    key: special.base,
    record: buildRecord(special.class_id, special.display_name, special.base_uses ?? USES_SPECIAL, true, params),
  };
}

function sortBasicRows(rows) {
  return [...rows].sort((left, right) => {
    const leftKey = VARIANT_ORDER.indexOf(variantKey(left.component, left.variant));
    const rightKey = VARIANT_ORDER.indexOf(variantKey(right.component, right.variant));
    if (leftKey !== rightKey) {
      return leftKey - rightKey;
    }
    return left.arTenths - right.arTenths;
  });
}

// [M-TMPL-VESSEL]［所持アクション］2件を交互に固定周期で実行する終端オブジェクト。
// 基準式の拘束を受けず、本項の掲載値をそのままレコードとする。
function expandVessel() {
  const refuseParams = blankParams();
  refuseParams.step_startup = 1;
  refuseParams.step_recovery = 1;
  refuseParams.range = 1; // FLAG_MARTIAL の自動付与条件（[M-STATE-FLAGS]）
  const refuse = buildRecord('ACT_VESSEL_REFUSE', '拒む', -1, false, refuseParams);

  const breathParams = blankParams();
  breathParams.step_startup = 1;
  breathParams.step_recovery = 1;
  const breath = buildRecord('ACT_VESSEL_BREATH', '息を吹く', -1, false, breathParams, 'FLAG_MIND');

  const acts = [refuse.class_id, breath.class_id];
  return { rows: [], records: [refuse, breath], acts };
}

// [M-TMPL-ENEMY-NORMAL]・[M-TMPL-ENEMY-BOSS]「または」の行を、upper_picks（上位の値を選ぶ系統）に従って一つの値に決める。
// 心気でない特殊枠の系統は、上位の値を選ぶ系統に必ず含まれる（同じ系統の基本の低い値を持たないため）。
// 通常敵は1系統、ボスは異なる2系統を選ぶ。ボスの召喚は、召喚（特殊）を持つときは1行目（L * 1.0 → L * 3.0）、
// 持たないときは2行目（L * 2.0 → L * 3.0）が上位を選ぶ行となる。
function resolveUpperPicks(entry, templateSlots) {
  const hasUpper = templateSlots.some((row) => row[3]?.upper !== undefined);
  if (!hasUpper) {
    return templateSlots;
  }
  const picks = entry.upper_picks ?? [];
  const expected = entry.template === 'BOSS' ? 2 : 1;
  if (picks.length !== expected || picks.some((pick, index) => picks.indexOf(pick) !== index)) {
    throw new Error(`上位の値を選ぶ系統の数が合わない: ${entry.enemy_id}（${picks.join(', ')}）`);
  }
  // free_system：上位の値の選択に関わらない特殊アクション（[M-TMPL-CREATURE-PRINCIPLE]［仮身の役割］で召喚元に加えた壁）。
  const specialSystems = (entry.specials ?? []).filter((row) => row.free_system !== true).map((row) => row.component).filter((component) => component !== 'MIND');
  for (const system of specialSystems) {
    if (!picks.includes(system)) {
      throw new Error(`特殊枠の系統が上位の値を選んでいない: ${entry.enemy_id}（${system}）`);
    }
  }
  const summonRow = specialSystems.includes('SUMMON') ? 1 : 2;
  return templateSlots.map((row) => {
    const [component, variant, arMultCenti, options] = row;
    if (options?.upper === undefined) {
      return row;
    }
    const { upper, summon_row: rowNo, ...rest } = options;
    const chosen = picks.includes(component) && (rowNo === undefined || rowNo === summonRow);
    return [component, variant, chosen ? upper : arMultCenti, rest];
  });
}

// 敵マスターの構成テンプレートを展開する。
// 戻り値の rows は [A-BOOK-SCHEMA]［テンプレートとレコードの関係］のセレクタ照合に用いる。
export function expandEnemyTemplate(entry, level, summonIdOf) {
  if (entry.template === 'VESSEL') {
    return expandVessel();
  }
  const templateSlots = EXTRA_SLOTS[entry.template];
  if (templateSlots === undefined) {
    throw new Error(`未知のテンプレート種別: ${entry.template}`);
  }
  const slots = resolveUpperPicks(entry, templateSlots);
  const ownerKey = entry.enemy_id.replace(/^ENEMY_/, '');
  // stance_override・martial_override・rush_override・heavy_override・summon_override：当該敵マスターの体勢（基本）・武技（基本）・武技（急襲）・武技（重撃）・召喚（基本）の全行
  // （共通基底・追加枠）に重ねる個別定義（[M-TMPL-ENEMY-1-01]【温存を問う大振り】・[M-TMPL-ENEMY-1-02]）。base_uses は基礎使用回数を、その他のキーはパラメータを上書きする。
  // 値が変わる行のクラスIDには所持者のキーが付く（[M-DATA-CLASSID]）。ar_mult を挙げた定義は、その AR倍率（百分率）の行だけに重ねる
  // （レフの掠め爪は武技（基本）AR6 だけを変え、AR3 は基本型のまま継承させる）。定義は配列で複数を挙げられ、当てはまるものを順に重ねる
  // （ドルンの崩れ構えは、AP減衰率を全行に、利点を AR4・AR8 で別々に重ねる）。
  const variantOverrides = [
    ['STANCE', 'BASIC', entry.stance_override],
    ['MARTIAL', 'BASIC', entry.martial_override],
    ['MARTIAL', 'RUSH', entry.rush_override],
    ['MARTIAL', 'HEAVY', entry.heavy_override],
    ['SUMMON', 'BASIC', entry.summon_override],
  ].flatMap(([c, v, o]) => (o === undefined ? [] : (Array.isArray(o) ? o : [o]).map((one) => [c, v, one])));
  const withVariantOverride = (row) => {
    const hits = variantOverrides.filter(
      ([c, v, o]) => row[0] === c && row[1] === v && (o.ar_mult === undefined || o.ar_mult === row[2]),
    );
    if (hits.length === 0) {
      return row;
    }
    const [component, variant, arMultCenti, options = {}] = row;
    const { base_uses: baseUses, ...rest } = Object.assign({}, ...hits.map((hit) => hit[2]));
    const override = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== 'ar_mult'));
    return [
      component,
      variant,
      arMultCenti,
      {
        ...options,
        ...(baseUses === undefined ? {} : { base_uses: baseUses }),
        override: { ...(options.override ?? {}), ...override },
      },
    ];
  };
  // [M-TMPL-ENEMY-SPECIAL]［2-02・2-03 の削る打撃］extra_strip：追加枠の武技（基本）・武技（急襲）に解放する機構の
  // 削る効果（dmg_vp / dmg_pp）を加える。共通基底の行は変えない。
  const withExtraStrip = (row) => {
    const [component, variant, arMultCenti, options = {}] = row;
    const stripVariants = entry.extra_strip_variants ?? ['BASIC', 'RUSH'];
    if (entry.extra_strip === undefined || component !== 'MARTIAL' || !stripVariants.includes(variant)) {
      return row;
    }
    return [
      component,
      variant,
      arMultCenti,
      { ...options, extras: [...(options.extras ?? []), entry.extra_strip], dmg_hp_rate: entry.strip_dmg_hp_rate },
    ];
  };
  const basic = sortBasicRows(
    [...BASE_KIT, ...slots.map(withExtraStrip), ...(entry.overrides ?? [])]
      .map(withVariantOverride)
      .map((row) => expandBasicRow(row, level, ownerKey, summonIdOf, entry.owned_display_names)),
  );
  // [M-STATE-ACTIONMASTER]［表示名の付け方］同じ持ち主が同じ変種の持ち主ごとのレコードを同じ名で複数持つときは段を添える。
  // クラスIDごとに名を付けたレコード（呼ぶ仮身が違う召喚など）は段を添えない。
  const byClass = (row) => entry.owned_display_names?.[row.classId];
  for (const row of basic) {
    const named = entry.owned_display_names?.[row.key];
    const sameName = (other) => other.owned && other.key === row.key && byClass(other) === undefined;
    if (row.owned && byClass(row) === undefined && named !== undefined && basic.filter(sameName).length > 1) {
      row.record.display_name = tieredName(named, row.arTenths);
    }
  }
  const specials = (entry.specials ?? []).map((row) => expandSpecialRow(row, level, summonIdOf));
  const rows = [...basic, ...specials];
  // [M-TMPL-ENEMY-PRINCIPLE] 拍止めは審査範囲の敵マスターに限り、マスター根源武技の直前に置く（[M-GUARD-ROOTWAIT]）。
  const counter = entry.root_counter === true ? [rootCounterRecord()] : [];
  const records = [...rows.map((row) => row.record), ...counter, rootMartialRecord()];
  const acts = [...rows.map((row) => row.classId), ...counter.map((record) => record.class_id), 'ACT_ROOT_MARTIAL'];
  return { rows, records, acts };
}

// [M-TMPL-CREATURE-PRINCIPLE] 所持アクション配列構成。配列インデックス0は隊列交代（単体）で固定する。
const CREATURE_SLOTS = [
  ['MIND', 'BASIC', 100],
  ['MIND', 'MUSOU', 100],
  ['MARTIAL', 'BASIC', 100],
  ['MARTIAL', 'BASIC', 200],
  ['MARTIAL', 'RUSH', 100],
  ['MARTIAL', 'HEAVY', 100],
  ['STANCE', 'BASIC', 100],
  ['STANCE', 'BASIC', 200],
];

// ar_summon（1/10 単位）を基準に、クリーチャー1体分のレコードとアクション一式を展開する。
// 特殊枠は造形〈眷属〉の共通枠として武技（特殊）`AR ≒ ar_summon * 4.0` を置き、
// 追加パラメータにAPダメージを持たせる（[M-BASE-AR-MARTIAL]［追加パラメータ］）。
// special を与えたときは、特殊枠を召喚元に応じた個別定義に替える（[M-DATA-CREATUREID]［個別の上書き］）。
// systems は所持する系統（[M-TMPL-ENEMY-SPECIAL]［特殊枠の欠点］召喚：呼ばれる仮身は1〜2系統のみ）。null は全系統。
// strip は武技（基本）・武技（急襲）に加える削る効果（{ extra, dmg_hp_rate, names }）。値が変わる行のクラスIDには仮身のキーを付ける。
export function expandCreature(creatureId, displayName, arSummonTenths, special = null, systems = null, strip = null, heavy = null, variantSlot = null) {
  const ownerKey = creatureId.replace(/^CREATURE_/, '');
  const rows = CREATURE_SLOTS.filter((row) => systems === null || systems.includes(row[0])).map((row) => {
    const [component, variant, arMultCenti] = row;
    // [M-TMPL-CREATURE-PRINCIPLE]「2026-12-19 の改定」武技（重撃）の個別定義（腐れの澱み・結晶の重圧）は重撃の行に代える。
    if (heavy !== null && component === 'MARTIAL' && variant === 'HEAVY') {
      const own = expandCreatureSpecial(heavy, arSummonTenths);
      return own;
    }
    const key = variantKey(component, variant);
    const arTenths = scaleArTenths(arSummonTenths, arMultCenti);
    let params = componentParams(key, arTenths, null);
    const baseName = classId(VARIANT_NAME[key], arTenths);
    if (strip !== null && component === 'MARTIAL' && (variant === 'BASIC' || variant === 'RUSH')) {
      params = { ...params, [strip.extra]: martialExtra(key, arTenths, strip.extra) };
      params = { ...params, dmg_hp: roundDiv(params.dmg_hp * strip.dmg_hp_rate, 100) };
      const owned = `${baseName}_${ownerKey}`;
      return { classId: owned, arTenths, key, record: buildRecord(owned, tieredName(strip.names[key], arTenths), BASE_USES[key], true, params) };
    }
    return {
      classId: baseName,
      arTenths,
      key,
      record: buildRecord(baseName, sharedDisplayName(key, arTenths), BASE_USES[key], true, params),
    };
  });

  // [M-TMPL-CREATURE-PRINCIPLE]［固有の特殊枠］特殊枠は仮身ごとに定め、共通の型を置かない。
  if (special === null) {
    throw new Error('仮身の特殊枠が定められていない');
  }
  // 変則枠（あれば）と特殊アクション（召喚（特殊）が呼ぶ仮身は3個。[M-BASE-AR-SPECIAL]「召喚（特殊）」）。
  const extras = [...(variantSlot === null ? [] : [variantSlot]), ...(Array.isArray(special) ? special : [special])].map((one) =>
    expandCreatureSpecial(one, arSummonTenths),
  );

  const swap = swapSingleRecord();
  const acts = ['ACT_SWAP_SINGLE', ...rows.map((row) => row.classId), ...extras.map((one) => one.classId)];
  const records = [swap, ...rows.map((row) => row.record), ...extras.map((one) => one.record)];
  return {
    record: {
      creature_id: creatureId,
      display_name: displayName,
      max_hp: creatureMaxHp(arSummonTenths),
      acts,
    },
    rows: [...rows, ...extras],
    records,
  };
}
