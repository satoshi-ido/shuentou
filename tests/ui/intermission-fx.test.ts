// [M-UI-INTERMISSION]「供犠の演出」「セインの燈の位置」

import { describe, expect, it } from 'vitest';
import { ART_FILES, STANDING_HEIGHTS } from '../../src/ui/assets/art-manifest.js';
import { HERO_LANTERNS, playInherit, playSacrifice } from '../../src/ui/dom/intermission-fx.js';

describe('intermission-fx', () => {
  it('演出を描けない環境では、供犠はただちに〈目覚め〉へ進み、継承は何もしない', () => {
    let done = 0;
    playSacrifice('ATTENDANT_01', null, false, () => {
      done += 1;
    });
    expect(done).toBe(1);
    expect(() => playInherit(['ATTENDANT_01'], false)).not.toThrow();
  });

  it('セインの燈の位置は、実在する立ち絵の画の内を指す', () => {
    for (const [path, [x, y]] of Object.entries(HERO_LANTERNS)) {
      expect(ART_FILES).toContain(path);
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(STANDING_HEIGHTS[path] ?? 96);
    }
  });
});
