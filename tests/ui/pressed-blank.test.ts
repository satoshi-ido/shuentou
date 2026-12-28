// [M-UI-PLAYBACK]「余白のクリックによる再開」カードを押したクリックが、再開を兼ねないこと。

import { beforeAll, describe, expect, it } from 'vitest';
import { FakeElement, installFakeDom } from './fake-dom.js';

let pressedBlank: (path: readonly EventTarget[]) => boolean;

beforeAll(async () => {
  installFakeDom();
  ({ pressedBlank } = await import('../../src/ui/dom/battle-screen.js'));
});

function pathOf(...classes: string[]): { nodes: FakeElement[]; path: EventTarget[] } {
  const nodes = classes.map((name) => {
    const node = new FakeElement('div');
    node.className = name;
    return node;
  });
  nodes.slice(1).forEach((node, index) => node.append(nodes[index]));
  return { nodes, path: nodes as unknown as EventTarget[] };
}

describe('[M-UI-PLAYBACK] 余白のクリックによる再開', () => {
  it('カードの中の要素を押したときは、描き直しで木から外れた後でも余白とみなさない', () => {
    const { nodes, path } = pathOf('harm-val', 'action-metrics num', 'action-card card-rank0', 'blist');
    nodes[0].parent = null; // 指示の描き直しで外れた状態
    expect(pressedBlank(path)).toBe(false);
  });

  it('カードとボタン以外を押したときは余白とみなす', () => {
    expect(pressedBlank(pathOf('figure', 'board').path)).toBe(true);
  });
});
