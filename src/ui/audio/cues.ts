// [M-DATA-AUDIO-CUE] 発火契機と音声資産の対応。[M-DATA-ASSETMASTER] の cue 欄から引く。
// 音源を持たない段階（[I-PLAN-ASSETS]）でも、契機から資産IDまでの経路は本番と同じ形で通す。

import type { AssetMasterRecord } from '../../data/types.js';
import type { ActionCue, BattleCue } from '../../engine/cue.js';
import { hasFlag } from '../../engine/flags.js';
import type { AudioCue } from './driver.js';

// 系統別の発動音。[M-DATA-ASSETMASTER] は ACTION_TRIGGER を系統ごとに持つ。
const TRIGGER_ASSET: Readonly<Record<string, string>> = {
  FLAG_MARTIAL: 'ASSET_SE_ACTION_MARTIAL',
  FLAG_MIND: 'ASSET_SE_ACTION_MIND',
  FLAG_STANCE: 'ASSET_SE_ACTION_STANCE',
  FLAG_SUMMON: 'ASSET_SE_ACTION_SUMMON',
  FLAG_SWAP: 'ASSET_SE_ACTION_SWAP',
};

// 「打ち据えない手の音」発動を心気の音に、命中を専用の音に替えるか。
export interface UnstruckSound {
  readonly trigger: boolean;
  readonly hit: boolean;
}

// 契機1件に対応する SE の資産ID。対応する資産がなければ鳴らさない。
// HIT は、発動元のアクションが専用の音（owner_kind ACTION）を持ち、その実体があれば優先する（根源の手）。
export function seAssetOf(
  cue: BattleCue,
  assets: Readonly<Record<string, AssetMasterRecord>>,
  available: (assetId: string) => boolean = () => true,
  unstruckOf: (cue: ActionCue) => UnstruckSound = () => ({ trigger: false, hit: false }),
): string | null {
  if (cue.kind === 'HIT') {
    const own = Object.values(assets).find(
      (record) => record.slot === 'SE' && record.cue === 'HIT' && record.owner_kind === 'ACTION' && record.owner_id === cue.classId,
    );
    if (own !== undefined && available(own.asset_id)) {
      return own.asset_id;
    }
    const soft = Object.values(assets).find((record) => record.slot === 'SE' && record.cue === 'HIT' && record.variant === 'UNSTRUCK');
    if (soft !== undefined && unstruckOf(cue).hit && available(soft.asset_id)) {
      return soft.asset_id;
    }
  }
  if (cue.kind === 'ACTION_TRIGGER') {
    if (hasFlag(cue.sysFlags, 'FLAG_MARTIAL') && unstruckOf(cue).trigger) {
      return assetIdOf(TRIGGER_ASSET.FLAG_MIND ?? '', assets);
    }
    for (const flag of ['FLAG_MARTIAL', 'FLAG_MIND', 'FLAG_STANCE', 'FLAG_SUMMON', 'FLAG_SWAP'] as const) {
      if (hasFlag(cue.sysFlags, flag)) {
        return assetIdOf(TRIGGER_ASSET[flag] ?? '', assets);
      }
    }
    return null; // 系統を持たないアクション（パス等）は鳴らさない
  }
  if (cue.kind === 'AP_DECAY' || cue.kind === 'VALUE_SET') {
    return null; // 演出のみの通知（[M-UI-HUD]「値の変化の示し方」）。音を持たない
  }
  return globalAssetOf(cue.kind, assets);
}

// GLOBAL な契機（HIT・MISS・UNIT_DESTROY・WATCH_PAUSE・UI_CONFIRM・UI_CANCEL）の資産ID。
export function globalAssetOf(cue: AudioCue, assets: Readonly<Record<string, AssetMasterRecord>>): string | null {
  const found = Object.values(assets).find((record) => record.slot === 'SE' && record.cue === cue && record.owner_kind === 'GLOBAL' && (record.variant ?? null) === null);
  return found?.asset_id ?? null;
}

// BGM の資産ID。シーンに紐づく BATTLE は当該シーンのレコードを、それ以外は GLOBAL を引く。
// 毎フレーム問い合わせるため、アセットの一覧ごとに見つけた結果を覚える。一覧は起動の後に変わらない。
const bgmFound = new WeakMap<Readonly<Record<string, AssetMasterRecord>>, Map<string, string | null>>();

export function bgmAssetOf(
  cue: AudioCue,
  sceneId: string | null,
  assets: Readonly<Record<string, AssetMasterRecord>>,
): string | null {
  const known = bgmFound.get(assets) ?? new Map<string, string | null>();
  bgmFound.set(assets, known);
  const key = `${cue}/${sceneId ?? ''}`;
  const cached = known.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const assetId = findBgmAsset(cue, sceneId, assets);
  known.set(key, assetId);
  return assetId;
}

function findBgmAsset(cue: AudioCue, sceneId: string | null, assets: Readonly<Record<string, AssetMasterRecord>>): string | null {
  const found = Object.values(assets).find(
    (record) =>
      record.slot === 'BGM' && record.cue === cue && (record.owner_kind !== 'SCENE' || record.owner_id === sceneId),
  );
  return found?.asset_id ?? null;
}

function assetIdOf(assetId: string, assets: Readonly<Record<string, AssetMasterRecord>>): string | null {
  return assets[assetId] === undefined ? null : assetId;
}
