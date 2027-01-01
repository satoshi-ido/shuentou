// [M-DATA-ASSETMASTER]【差分の選択】表示する画の選択と、実体の参照先。
// 実体の無い asset_id（path が art/ で始まらないもの、または実体の目録に無いもの）は Null を返し、呼び出し側がプレースホルダを描く（[I-PLAN-ASSETS]）。

import type { SwordArt } from '../sword-motion.js';
import type { AssetMasterRecord, AssetOwnerKind, AssetPose, AssetPosePhase, AssetSlot } from '../../data/types.js';
import { ART_FILES } from './art-manifest.js';

export type AssetCondition = (condition: string) => boolean;

// [M-DATA-ASSETMASTER]［構えの選択］示す構えと構えの段（やられの画 STAGGER は段 Null、起き上がりのコマ RISE）。
// frame は溜め（CHARGE）の段・中割り（SWING）・やられの動きのコマの順。
export interface StancePose {
  readonly pose: AssetPose;
  readonly phase: AssetPosePhase | null;
  readonly frame?: number;
}

// 同じ所有者・スロット・構えのレコードのうち、condition が成立するものを選ぶ。無ければ condition が Null の画
// （構えを持たないときは variant が Null の基準の画）。test が Null（ランの開始前など、条件式を評価できない時点）は
// condition が Null の画を選ぶ。pose は [M-DATA-ASSETMASTER]［構えの選択］の構えと構えの段で、Null は構えを持たない画を選ぶ。
export function pickAsset(
  records: Readonly<Record<string, AssetMasterRecord>>,
  ownerKind: AssetOwnerKind,
  ownerId: string | null,
  slot: AssetSlot,
  test: AssetCondition | null,
  pose: StancePose | null = null,
): AssetMasterRecord | null {
  const owned = recordsOf(records, ownerKind, ownerId, slot).filter(
    (record) =>
      (record.pose ?? null) === (pose?.pose ?? null) &&
      (record.pose_phase ?? null) === (pose?.phase ?? null) &&
      (record.frame ?? null) === (pose?.frame ?? null),
  );
  const matched = test === null ? undefined : owned.find((record) => (record.condition ?? null) !== null && test(record.condition ?? ''));
  const fallback =
    pose === null
      ? owned.find((record) => (record.variant ?? null) === null)
      : owned.find((record) => (record.condition ?? null) === null);
  return matched ?? fallback ?? null;
}

// 所有者・スロットごとのレコードの索引。描画のたびに全レコードを走査すると戦闘の描画が間に合わないため、
// レコードの集合ごとに1度だけ作る。各組の中の順は Object.values の順のまま保つ（選択の結果を変えない）。
const ownerIndexes = new WeakMap<object, Map<string, AssetMasterRecord[]>>();

function recordsOf(
  records: Readonly<Record<string, AssetMasterRecord>>,
  ownerKind: AssetOwnerKind,
  ownerId: string | null,
  slot: AssetSlot,
): readonly AssetMasterRecord[] {
  let index = ownerIndexes.get(records);
  if (index === undefined) {
    index = new Map();
    for (const record of Object.values(records)) {
      const key = `${record.owner_kind}|${record.owner_id}|${record.slot}`;
      const group = index.get(key);
      if (group === undefined) {
        index.set(key, [record]);
      } else {
        group.push(record);
      }
    }
    ownerIndexes.set(records, index);
  }
  return index.get(`${ownerKind}|${ownerId}|${slot}`) ?? [];
}

const ART_FILE_SET: ReadonlySet<string> = new Set(ART_FILES);

// [M-DATA-ASSETMASTER]［構えの選択］「溜め」「中割り」「戻り」「やられの動き」「崩れ落ち」示す溜めの段・中割り・戻り・やられの動き・崩れ落ちのコマの数。順の1から連なるコマを選び、いずれかに
// 実体が無ければ0とする（欠けたコマを飛ばさない）。コマの組は condition ごとに連なるため、1コマ目と condition の違うコマは数えない
// （外套の版のコマが基準の版より少ないとき、足りない分に基準の版のコマを続けない）。
export function frameCount(
  records: Readonly<Record<string, AssetMasterRecord>>,
  ownerKind: AssetOwnerKind,
  ownerId: string | null,
  test: AssetCondition | null,
  pose: AssetPose,
  phase: 'CHARGE' | 'SWING' | 'RETURN' | 'RISE' | 'FALL',
): number {
  let count = 0;
  let condition: string | null = null;
  for (;;) {
    const record = pickAsset(records, ownerKind, ownerId, 'STANDING', test, { pose, phase, frame: count + 1 });
    if (record === null || (count > 0 && (record.condition ?? null) !== condition)) {
      return count;
    }
    if (assetUrl(record) === null) {
      return 0;
    }
    condition = record.condition ?? null;
    count += 1;
  }
}

// 実体のURL（index.html からの相対）。実体の目録（art/manifest.js）に無いもの・プレースホルダの path は Null。
export function assetUrl(record: AssetMasterRecord | null): string | null {
  if (record === null || !record.path.startsWith('art/')) {
    return null;
  }
  return ART_FILE_SET.has(record.path.split('#')[0] ?? '') ? record.path : null;
}

// [S-LOOK-SEIN]「抜刀と納刀」納めた姿の画を持つ外套の版ごとの、抜いた姿・納めた姿・抜刀のコマの画。
export function swordArts(records: Readonly<Record<string, AssetMasterRecord>>): SwordArt[] {
  return Object.keys(records).flatMap((assetId) => {
    const drawn = assetUrlById(records, assetId);
    const sheathed = assetUrlById(records, `${assetId}_SHEATHED`);
    if (drawn === null || sheathed === null) {
      return [];
    }
    const frames: string[] = [];
    for (let order = 1; records[`${assetId}_DRAW_${order}`] !== undefined; order += 1) {
      const frame = assetUrlById(records, `${assetId}_DRAW_${order}`);
      if (frame === null) {
        return [{ drawn, sheathed, frames: [] }]; // 欠けたコマを飛ばさない
      }
      frames.push(frame);
    }
    return [{ drawn, sheathed, frames }];
  });
}

// asset_id で引く（脚本の行の background など）。
export function assetUrlById(records: Readonly<Record<string, AssetMasterRecord>>, assetId: string | null): string | null {
  return assetId === null ? null : assetUrl(records[assetId] ?? null);
}
