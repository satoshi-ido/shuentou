import { describe, expect, it } from 'vitest';
import { lockGroup } from '../../src/ui/dom/battle-screen.js';

// 判定欄の見出し。押せば何かが起こる手を「実行不可」と示さない。
describe('実行できない手の見出し', () => {
  const screen = { lockText: () => '', awaitedInstanceId: null };
  const card = (part: { awaitable?: boolean; lifePay?: boolean }): Parameters<typeof lockGroup>[1] => ({ instanceId: 'A1', awaitable: false, lifePay: false, ...part });

  it('[M-PIPE-SUICIDE]「見出し」HPだけが足りない手は、押すと命を払うか確かめることを示す', () => {
    const group = lockGroup([{ kind: 'COST', label: 'HP', need: 2, have: 2, strict: true }], card({ lifePay: true }), screen);
    expect(group.cap).toBe('HPが足りない ─ 押すと、命を払うか確かめる');
    expect(group.capTone).toBe('life');
    expect(group.rows[0].value).toContain('必要 2 / 現在 2');
  });

  it('[M-UI-PLAYBACK]「待てるカードの見出し」待てる手は進むことを示し、ほかは「実行不可」とする', () => {
    expect(lockGroup([], card({ awaitable: true }), screen).cap).toContain('使えるまで進む');
    expect(lockGroup([], card({ awaitable: true }), { ...screen, awaitedInstanceId: 'A1' }).cap).toBe('');
    expect(lockGroup([], card({}), screen).cap).toBe('実行不可');
  });
});
