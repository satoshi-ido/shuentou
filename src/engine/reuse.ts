// [A-SEARCH-REUSE] 再探索の抑制。盤面ハッシュの一致の判定を行い、
// 抑制が成立する決定点では探索を行わずパスを返す。記録は BattleState の ai_reuse に保持する。

import type { BattleState, ReuseRecord, Unit } from './types.js';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
// 盤面ハッシュに含めない項目：進行（step）・監視系・停止事由・抑制記録そのもの。
const EXCLUDED_KEYS: readonly string[] = ['step', 'watching', 'watch_prev_met', 'pause_reason', 'ai_reuse'];

// アクションの静的パラメータと系統フラグはバトル中に書き換えず、替えるときは新しいオブジェクトへ差し替える（clone.ts）。
// 盤面の文字列の大半を占めるため、オブジェクトごとに1度だけ文字列にする。覚え書きは値を変えず、BattleState には含めない。
const staticTexts = new WeakMap<object, string>();

function isStaticKey(key: string): boolean {
  return key === 'base_params' || key === 'merge_params' || key === 'params' || key === 'sys_flags';
}

function staticJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return canonicalJson(value);
  }
  const known = staticTexts.get(value);
  if (known !== undefined) {
    return known;
  }
  const text = canonicalJson(value);
  staticTexts.set(value, text);
  return text;
}

// キーを辞書順に並べた JSON 文字列。[I-STATE-JSON] により値は真偽値・整数・文字列・配列・素のオブジェクト・null に限る。
// 毎ステップ敵軍のユニットごとに求めるため、途中の配列を作らずに文字列へ足していく。
function canonicalJson(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value); // 整数と真偽値は JSON と同じ表記になる
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  let text = '';
  if (Array.isArray(value)) {
    for (const item of value) {
      text += `${text === '' ? '' : ','}${canonicalJson(item)}`;
    }
    return `[${text}]`;
  }
  const source = value as Record<string, unknown>;
  for (const key of Object.keys(source).sort()) {
    text += `${text === '' ? '' : ','}"${key}":${isStaticKey(key) ? staticJson(source[key]) : canonicalJson(source[key])}`;
  }
  return `{${text}}`;
}

// [A-SEARCH-REUSE]［盤面ハッシュ］UTF-8 バイト列への FNV-1a（32bit）。
export function boardHash(state: BattleState): number {
  const source: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (!EXCLUDED_KEYS.includes(key)) {
      source[key] = value;
    }
  }
  const bytes = new TextEncoder().encode(canonicalJson(source));
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < bytes.length; index += 1) {
    hash = Math.imul(hash ^ bytes[index], FNV_PRIME);
  }
  return hash >>> 0;
}

// [A-SEARCH-REUSE]［記録と適用］抑制が成立する（探索せずパスを返す）かどうか。盤面ハッシュが記録と一致する場合に限る
// （同一ステップ内の再問い合わせ）。惰性は M9 で廃した（同項「惰性の廃止」）。
export function isSearchSuppressed(state: BattleState, unit: Unit): boolean {
  const record = state.ai_reuse[unit.unit_id];
  return record !== undefined && record.hash === boardHash(state);
}

// 探索の結果がパスなら記録を更新し、行動の確定または抑制不成立なら記録を削除する。
export function updateReuse(state: BattleState, unit: Unit, keep: boolean): void {
  if (!keep) {
    delete state.ai_reuse[unit.unit_id];
    return;
  }
  const record: ReuseRecord = { hash: boardHash(state) };
  state.ai_reuse[unit.unit_id] = record;
}
