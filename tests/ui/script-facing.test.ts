// [M-UI-SCRIPT]「味方と向き合う」自陣の二人だけの行では、セインを相手のほうへ裏返す。

import { describe, expect, it } from 'vitest';
import * as scripts from '../../src/data/generated/script-masters.js';
import { turnedFigure, type ScriptFigure } from '../../src/ui/dom/script-screen.js';

const mine = (url: string): ScriptFigure => ({ url, side: 'MINE' });
const foe = (url: string): ScriptFigure => ({ url, side: 'FOE' });

function turnedOf(figures: readonly ScriptFigure[]): boolean[] {
  const turned = turnedFigure(figures);
  return figures.map((figure) => figure === turned);
}

describe('「味方と向き合う」', () => {
  it('セインと味方だけのときに限り、セインを裏返す', () => {
    expect(turnedOf([mine('hero.png'), mine('garud.png')])).toEqual([true, false]);
    expect(turnedOf([mine('hero.png')])).toEqual([false]);
    expect(turnedOf([mine('hero.png'), foe('dorn.png')])).toEqual([false, false]);
    expect(turnedOf([mine('hero.png'), mine('toto.png'), foe('ish.png')])).toEqual([false, false, false]);
  });

  it('脚本の行は、セインを先に挙げる', () => {
    const records = Object.values(scripts).flatMap((table) => Object.values(table as unknown as Record<string, { lines?: readonly { figures?: readonly string[] }[] }>));
    const rows = records.flatMap((record) => record.lines ?? []).flatMap((line) => (line.figures === undefined ? [] : [line.figures]));
    const withHero = rows.filter((figures) => figures.length >= 2 && figures.some((id) => id.startsWith('ASSET_HERO_')));
    expect(withHero.length).toBeGreaterThan(20);
    expect(withHero.filter((figures) => !figures[0]?.startsWith('ASSET_HERO_'))).toEqual([]);
  });
});
