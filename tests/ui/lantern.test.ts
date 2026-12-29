// [S-LOOK-LANTERN]・[S-BG-INTERMISSION] 燈の受け口と芯の四つの状態、煤の層。

import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeDom, type FakeElement } from './fake-dom.js';
import { ART_FILES } from '../../src/ui/assets/art-manifest.js';
import { renderLantern } from '../../src/ui/dom/lantern.js';
import { sootOf, type LanternView } from '../../src/ui/view/lantern-view.js';

beforeAll(() => {
  installFakeDom();
});

describe('[S-LOOK-LANTERN] 燈', () => {
  it('受け口は五つで、状態ごとの数だけ描き分ける', () => {
    const view: LanternView = { closed: 3, empty: 0, souls: 1, ash: 1, soot: 'NONE', rings: 0 };
    const root = renderLantern(view) as unknown as FakeElement;
    const sockets = root.findAll('lantern-socket').map((node) => node.className.split(' ').find((name) => name.startsWith('socket-')));
    expect(sockets).toEqual(['socket-soul', 'socket-ash', 'socket-closed', 'socket-closed', 'socket-closed']);
  });

  it('煤の層は浅い・深い・皆無が見分けられる', () => {
    expect(sootOf(0)).toEqual({ soot: 'NONE', rings: 0 });
    expect(sootOf(3)).toEqual({ soot: 'RINGS', rings: 3 });
    expect(sootOf(42)).toEqual({ soot: 'COVERED', rings: 0 });
    expect(sootOf(300)).toEqual({ soot: 'BURIED', rings: 0 });
  });
});

describe('[S-LOOK-LANTERN] 燈のドット絵', () => {
  it('枠・燈火・受け口を、火の揺らぐ層と揺らがない層に分けて描く', () => {
    const root = renderLantern({ closed: 4, empty: 1, souls: 0, ash: 0, soot: 'NONE', rings: 0 }) as unknown as FakeElement;
    expect(root.findAll('lantern-flame')).toHaveLength(1);
    expect(root.findAll('lantern-halo')).toHaveLength(1);
    expect(root.findAll('lantern-socket')).toHaveLength(5);
  });

  it('受け口を五つより多く描かない', () => {
    const root = renderLantern({ closed: 0, empty: 0, souls: 4, ash: 3, soot: 'BURIED', rings: 0 }) as unknown as FakeElement;
    expect(root.findAll('lantern-socket')).toHaveLength(5);
  });

  it('従者の補充と〈目覚め〉で、大きさの違う外側の画を用いる', () => {
    const view: LanternView = { closed: 4, empty: 1, souls: 0, ash: 0, soot: 'NONE', rings: 0 };
    for (const file of ['art/ui/lantern.png', 'art/ui/lantern-near.png', 'art/ui/logo-title.png']) {
      expect(ART_FILES).toContain(file);
    }
    const images = (size?: 'NEAR') => (renderLantern(view, size) as unknown as FakeElement).children.filter((child) => child.tagName === 'image');
    expect(images()).toHaveLength(1);
    expect(images('NEAR')).toHaveLength(1);
  });
});
