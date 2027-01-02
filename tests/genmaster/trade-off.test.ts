// [M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］
// 基準式（[M-BASE-AR]）から外れる値を持つアクションを、同じ系統・同じARの基準式と比べる。
// 1. 利点と欠点をともに持つ。 2. 打撃の効率が基準の 0.5〜2.0 倍に収まる。外れるものは理由とともに例外に挙げる。
// アクト3以降は難しさの調整が済んでいないため対象としない（[I-PLAN-MILESTONE]）。
import { describe, expect, it } from 'vitest';
import { CREATURE_FORMS, CREATURE_OVERRIDES } from '../../tools/genmaster/authoring/creatures.js';
import { ENEMIES } from '../../tools/genmaster/authoring/enemies.js';
import { SCENES } from '../../tools/genmaster/authoring/scenes.js';
import { componentParams } from '../../tools/genmaster/lib.js';
import { expandCreature, expandEnemyTemplate } from '../../tools/genmaster/templates.js';

const LAST_ACT = 2;
const MIN_EFFICIENCY = 0.5;
const MAX_EFFICIENCY = 2;

// 効率が範囲を外れてよいアクションと、その理由。
const EFFICIENCY_EXEMPT: Readonly<Record<string, string>> = {
  ACT_HEAVY_AR3_LEF: '[M-TMPL-ENEMY-1-01]【温存を問う大振り】溜めを見てから断てる一撃。攻撃力は基準の半分で、防がれやすい',
  ACT_SPEC_RIPOSTE_LEF: '[M-TMPL-ENEMY-SPECIAL]［1-01・1-02 の特殊枠］溜めを断つ返し。長い硬直と防御効率0を欠点とする',
  ACT_SPEC_CLEAVE_DORN: '[M-TMPL-ENEMY-SPECIAL]［1-01・1-02 の特殊枠］溜めを断たれなければ重い一撃。長い硬直を欠点とする',
  ACT_SPEC_THROW_STITCHED: '[M-DATA-CREATUREID]［個別の上書き］「CREATURE_STITCHED の理由」2-01 の主人公の消耗を抑えるため、HPダメージ係数を下げた',
};

type Params = ReturnType<typeof componentParams>;
interface Row {
  readonly classId: string;
  readonly key: string | null;
  readonly arTenths: number;
  readonly record: { readonly base_uses: number; readonly params: Params };
}

const HIGHER = [
  'def_efficiency', 'deploy_ap', 'gain_vp', 'charge_pp', 'purify_rate', 'range', 'atk', 'dmg_hp', 'dmg_vp', 'dmg_pp', 'dmg_ap',
  'give_seal', 'give_slip', 'strip_rate', 'initial_copy_val',
] as const;
const LOWER = ['cost_hp', 'cost_vp', 'cost_pp', 'cost_ap', 'step_thought', 'step_startup', 'step_recovery', 'decay_ap'] as const;
// [M-BASE-USES] 比べる相手の基礎使用回数（centi）。特殊アクションと変則は、それぞれの区分の回数と比べる。
const FAMILY_USES: Readonly<Record<string, number>> = {
  'MIND/BASIC': 600, 'MIND/MUSOU': 300, 'MARTIAL/BASIC': 600, 'MARTIAL/RUSH': 300, 'MARTIAL/HEAVY': 300, 'STANCE/BASIC': 600, 'SUMMON/BASIC': 300,
};

function usesOf(row: Row): number {
  return row.classId.startsWith('ACT_SPEC_') ? 100 : row.classId.startsWith('ACT_VARIANT_') ? 300 : FAMILY_USES[row.key!]!;
}

// アクト LAST_ACT までの敵マスターと、呼ぶクリーチャーの所持アクション。同じアクションは1件にまとめる。
function reviewedRows(): Row[] {
  const rows = new Map<string, Row>();
  for (const entry of ENEMIES) {
    const scene = SCENES.find((candidate) => candidate.scene_id === entry.scene_id)!;
    if (scene.act > LAST_ACT) {
      continue;
    }
    const bands: number[] = [];
    const level = ('ar_level' in entry ? (entry.ar_level as number | undefined) : undefined) ?? scene.level;
    const own = expandEnemyTemplate(entry, level, (arTenths: number) => {
      if (!bands.includes(arTenths)) {
        bands.push(arTenths);
      }
      return 'CREATURE_PENDING';
    }).rows as Row[];
    const summoned = bands
      .sort((left, right) => left - right)
      .flatMap((band, index) => {
        const id = (CREATURE_FORMS as Record<string, { ids: string[] }>)[entry.scene_id]!.ids[index]!;
        const o = (CREATURE_OVERRIDES as Record<string, Record<string, unknown>>)[id] ?? {};
        const ar = o.act_ar_summon === undefined ? band : (o.act_ar_summon as number) * 10;
        const of = (key: string) => (o[key] ?? null) as null;
        return expandCreature(id, id, ar, of('special'), of('systems'), of('strip'), of('heavy'), of('variant')).rows as Row[];
      });
    for (const row of [...own, ...summoned]) {
      rows.set(row.classId, row);
    }
  }
  return [...rows.values()];
}

// 同じ系統・同じARの基準式と比べた利点と欠点。
export function tradeOff(row: Row): { readonly pros: string[]; readonly cons: string[] } {
  const own = row.record.params;
  const base = componentParams(row.key, row.arTenths, own.summon_id);
  const pros: string[] = [];
  const cons: string[] = [];
  const judge = (name: string, better: number) => {
    if (better !== 0) {
      (better > 0 ? pros : cons).push(name);
    }
  };
  HIGHER.forEach((key) => judge(key, own[key] - base[key]));
  LOWER.forEach((key) => judge(key, base[key] - own[key]));
  judge('stun', Number(own.stun) - Number(base.stun));
  judge('give_buff', Object.keys(own.give_buff).length);
  judge('give_debuff', Object.keys(own.give_debuff).length);
  judge('interfere_pos', own.interfere_pos === 'NONE' ? 0 : 1);
  judge('target_scope', own.target_scope === base.target_scope ? 0 : 1);
  judge('base_uses', row.record.base_uses - usesOf(row));
  return { pros, cons };
}

const cycle = (params: Params): number => params.step_thought + params.step_startup + params.step_recovery;

// 打撃の効率：（攻撃力 × HPダメージ係数）÷ 1回に要する歩数（思考＋発生＋硬直）の、基準式に対する倍率。HPを削らない手は null。
function efficiencyOf(row: Row): number | null {
  const own = row.record.params;
  const base = componentParams(row.key, row.arTenths, own.summon_id);
  return own.dmg_hp === 0 || base.dmg_hp === 0 ? null : (own.atk * own.dmg_hp * cycle(base)) / (base.atk * base.dmg_hp * cycle(own));
}

describe('[M-TMPL-ENEMY-SPECIAL]［型から外れるアクションの利点と欠点］アクト1・2', () => {
  const rows = reviewedRows().filter((row) => row.key !== null);
  const deviating = rows.filter((row) => tradeOff(row).pros.length + tradeOff(row).cons.length > 0);

  it('比べる対象を取りこぼさない（各シーンの特殊アクションを含む）', () => {
    expect(rows.length).toBeGreaterThan(60);
    expect(deviating.map((row) => row.classId)).toEqual(expect.arrayContaining(['ACT_SPEC_RIPOSTE_LEF', 'ACT_RUSH_AR4_DORN', 'ACT_SPEC_WALL_SHARD_ARM_1']));
  });

  it('基準式から外れるアクションは、利点と欠点をともに持つ', () => {
    const oneSided = deviating.map((row) => [row.classId, tradeOff(row)] as const).filter(([, { pros, cons }]) => pros.length === 0 || cons.length === 0);
    expect(oneSided).toEqual([]);
  });

  it('打撃の効率は基準の 0.5〜2.0 倍に収まる。外れるのは理由を付けた例外に限る', () => {
    const outside = rows
      .map((row) => [row.classId, efficiencyOf(row)] as const)
      .filter(([, rate]) => rate !== null && (rate < MIN_EFFICIENCY || rate > MAX_EFFICIENCY))
      .map(([id]) => id);
    expect(outside.sort()).toEqual(Object.keys(EFFICIENCY_EXEMPT).sort());
  });

  it('片方だけの手と、飛び抜けた効率の手を見つける（検査そのものの確かめ）', () => {
    const slash = rows.find((row) => row.classId === 'ACT_SLASH_AR8')!;
    const change = (params: Partial<Params>): Row => ({ ...slash, record: { ...slash.record, params: { ...slash.record.params, ...params } } });
    expect(tradeOff(slash)).toEqual({ pros: [], cons: [] });
    expect(tradeOff(change({ range: 2 }))).toEqual({ pros: ['range'], cons: [] });
    expect(tradeOff(change({ stun: false }))).toEqual({ pros: [], cons: ['stun'] });
    expect(efficiencyOf(slash)).toBe(1);
    expect(efficiencyOf(change({ dmg_hp: slash.record.params.dmg_hp * 3 }))).toBe(3);
  });
});
