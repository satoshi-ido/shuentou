// [M-UI-HUD]「決着の提示」「敗北の案内」敗北の画面に並べるボタン。

import { beforeAll, describe, expect, it } from 'vitest';
import { renderDefeat, type BattleScreenHandlers, type DefeatView } from '../../src/ui/dom/battle-screen.js';
import { installFakeDom, type FakeElement } from './fake-dom.js';

beforeAll(() => {
  installFakeDom();
});

const base: DefeatView = { text: 'レフに敗れた。', note: '戦いの始まりからやり直せる。', canUndo: true, canReorganize: true, boardShown: false };

function buttonsOf(defeat: Partial<DefeatView>, canPickUndo: boolean, pressed: string[] = []): FakeElement[] {
  const handlers = Object.fromEntries(
    ['onUndo', 'onOpenUndoPoints', 'onRollbackBattle', 'onOpenRollback', 'onShowBoard'].map((name) => [name, () => pressed.push(name)]),
  ) as unknown as BattleScreenHandlers;
  const node = renderDefeat({ ...base, ...defeat }, canPickUndo, handlers) as unknown as FakeElement;
  return node.children.find((child) => child.className === 'outcome-actions')?.children ?? [];
}

const labels = (nodes: FakeElement[]): string[] => nodes.map((node) => node.text());

describe('[M-UI-HUD] 敗北の案内', () => {
  it('取消・戻る時点・2つの再走・盤面を見る、の順に並べ、それぞれの操作へつなぐ', () => {
    const pressed: string[] = [];
    const nodes = buttonsOf({}, true, pressed);
    expect(labels(nodes)).toEqual(['⟲ 取消', '▾', '再走：戦闘', '再走：編成', '盤面を見る']);
    nodes.forEach((node) => node.dispatch('mousedown', { button: 0, preventDefault: () => undefined }));
    expect(pressed).toEqual(['onUndo', 'onOpenUndoPoints', 'onRollbackBattle', 'onOpenRollback', 'onShowBoard']);
  });

  it('戻れる編成が無ければ「再走：編成」を、選べる時点が無ければ「▾」を置かない', () => {
    expect(labels(buttonsOf({ canReorganize: false }, false))).toEqual(['⟲ 取消', '再走：戦闘', '盤面を見る']);
  });

  it('取り消せる操作が無ければ「取消」を押せないものとする', () => {
    expect(buttonsOf({ canUndo: false }, false)[0]?.disabled).toBe(true);
  });
});
