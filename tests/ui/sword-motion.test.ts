import { describe, expect, it } from 'vitest';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import type { AssetMasterRecord } from '../../src/data/types.js';
import { assetUrlById, pickAsset, swordArts } from '../../src/ui/assets/resolve.js';
import { DRAW_DELAY_MS, DRAW_MS, drawFigureAt, SHEATHE_MS, sheatheFigureAt } from '../../src/ui/sword-motion.js';

const art = { drawn: 'D', sheathed: 'S', frames: ['1', '2', '3', '4'] };

describe('[S-LOOK-SEIN]「抜刀と納刀」', () => {
  it('開幕の脚本を読み終えた後、本文が消えてからコマを順に示して抜いた姿で終わる', () => {
    expect(drawFigureAt(art, 0)).toBe('S');
    expect(drawFigureAt(art, DRAW_DELAY_MS)).toBe('1');
    expect(drawFigureAt(art, DRAW_DELAY_MS + DRAW_MS - 1)).toBe('4');
    expect(drawFigureAt(art, DRAW_DELAY_MS + DRAW_MS)).toBe('D');
  });

  it('勝利の後は、同じコマを逆に示して納めた姿で終わる', () => {
    expect(sheatheFigureAt(art, 0)).toBe('4');
    expect(sheatheFigureAt(art, SHEATHE_MS - 1)).toBe('1');
    expect(sheatheFigureAt(art, SHEATHE_MS)).toBe('S');
  });

  it('抜刀のコマは1から欠けずに実体を持ち、盤面の画の選択に現れない', () => {
    const assets: Readonly<Record<string, AssetMasterRecord>> = ASSET_MASTERS;
    const act1 = swordArts(assets).find((entry) => entry.drawn === assetUrlById(assets, 'ASSET_HERO_STANDING'));
    const count = Object.keys(assets).filter((id) => /^ASSET_HERO_STANDING_DRAW_\d+$/.test(id)).length;
    expect(count).toBeGreaterThan(0);
    expect(act1?.frames).toHaveLength(count);
    expect(pickAsset(assets, 'HERO', null, 'STANDING', () => false)?.asset_id).not.toMatch(/_DRAW_/);
  });
});
