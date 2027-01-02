// [M-UI-HUD] 系統アイコンと燈の印のシンボル集合（src/ui/public/art/icons.svg）。

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('icons.svg', () => {
  const svg = readFileSync('src/ui/public/art/icons.svg', 'utf8');

  it('コメントに -- を含まない（XML では誤りとなり、全てのシンボルが描かれなくなる）', () => {
    for (const [, body] of svg.matchAll(/<!--([\s\S]*?)-->/g)) {
      expect(body).not.toContain('--');
    }
  });

  it('系統アイコン5種と燈の印・マウスの絵を持つ', () => {
    expect([...svg.matchAll(/<symbol id="([a-z]+)"/g)].map((match) => match[1])).toEqual(['mind', 'martial', 'stance', 'summon', 'swap', 'lantern', 'mouse']);
  });
});
