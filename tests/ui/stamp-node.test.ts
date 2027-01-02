// [M-UI-HUD]［判定プレビュー］「札の置き方」小さな行は、変わる値、発動のステップの順に1項目ずつ分ける。

import { beforeAll, describe, expect, it } from 'vitest';
import { stampNode, stepsLeftSpan } from '../../src/ui/dom/battle-screen.js';
import type { ForecastStamp } from '../../src/ui/view/battle-view.js';
import { installFakeDom, type FakeElement } from './fake-dom.js';

beforeAll(() => {
  installFakeDom();
});

const base: ForecastStamp = {
  unitId: 'U1',
  side: 'MINE',
  posIdx: 2,
  kind: 'HIT',
  running: false,
  actionName: '大振り・二',
  atk: 37,
  defense: 0,
  damage: 36,
  hpBefore: 54,
  hpAfter: 18,
  fireStep: 337,
};

function subLines(stamp: Partial<ForecastStamp>): string[] {
  const node = stampNode({ ...base, ...stamp }) as unknown as FakeElement;
  return node.children.filter((child) => child.className.split(' ').includes('sub')).map((child) => child.text());
}

describe('「まだ出していない手の見込み」', () => {
  it('指示していない手の札だけに、見分ける印を付ける', () => {
    const classesOf = (planned?: boolean): string[] => (stampNode(base, planned) as unknown as FakeElement).className.split(' ');
    expect(classesOf(true)).toContain('stamp-planned');
    expect(classesOf()).not.toContain('stamp-planned');
  });

  it('自軍の命中は見出しも分け、敵の手の被弾は変えない', () => {
    const headingOf = (stamp: Partial<ForecastStamp>, planned: boolean): string =>
      (stampNode({ ...base, ...stamp }, planned) as unknown as FakeElement).children[0]!.text();
    expect(headingOf({}, true)).toBe('命中見込み');
    expect(headingOf({ running: true }, false)).toBe('命中（発生中）');
    expect(headingOf({ side: 'FOE' }, true)).toBe('被弾');
  });
});

describe('着弾予測の札の小さな行', () => {
  it('命中は、HPの変化と発動のステップを別の行に示す', () => {
    expect(subLines({})).toEqual(['HP 54 → 18', '歩 337 発動']);
  });

  it('心気と体勢は、変わる値ごとに行を分ける', () => {
    const effects = [
      { key: 'VP', before: 1, after: 4 },
      { key: 'PP', before: 0, after: 7 },
    ] as const;
    expect(subLines({ kind: 'MIND', effects })).toEqual(['VP 1 → 4', 'PP 0 → 7', '歩 337 発動']);
  });

  it('中断は、中断される手と成立のステップを別の行に示す', () => {
    expect(subLines({ kind: 'INTERRUPT' })).toEqual(['〈大振り・二〉', '歩 337 に中断']);
  });
});

describe('「思考を失う被弾」', () => {
  it('被弾の札に、失う思考を発動のステップの前へ添える', () => {
    expect(subLines({ side: 'FOE', thoughtLost: 160 })).toEqual(['HP 54 → 18', '思考 160 → 0', '歩 337 発動']);
    expect(subLines({ side: 'FOE' })).toEqual(['HP 54 → 18', '歩 337 発動']);
  });
});

describe('［実行中カード］「実行中カードの残り」', () => {
  it('残ステップ数を、使用回数の「残」と異なる語で示す', () => {
    expect((stepsLeftSpan(64) as unknown as FakeElement).text().replace(/\s+/g, '')).toBe('あと64歩');
  });
});
