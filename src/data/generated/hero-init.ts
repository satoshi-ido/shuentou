// このファイルは tools/genmaster により生成される（[I-PLAN-MASTERGEN]）。
// 生成後のファイルを人が編集しない。
export const HERO_INIT_ACTIONS = [
  "ACT_MIND_AR3",
  "ACT_SLASH_AR3",
  "ACT_SLASH_AR6",
  "ACT_HEAVY_AR7",
  "ACT_ROOT_COUNTER",
  "ACT_ROOT_MARTIAL"
] as const satisfies readonly string[];

export const HERO_INIT_USES = {
  "ACT_MIND_AR3": 20,
  "ACT_SLASH_AR3": 20,
  "ACT_SLASH_AR6": 20,
  "ACT_HEAVY_AR7": 12
} as const satisfies Readonly<Record<string, number>>;

export const HERO_INIT_UNIT = {
  "display_name": "セイン",
  "role_name": "マスター",
  "max_hp": 60
} as const;
