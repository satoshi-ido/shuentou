import { describe, expect, it } from 'vitest';
import { CLICK_GUARD_MS, ClickGuard, POINTER_STILL_PX, PointerStillGuard } from '../../src/ui/click-guard.js';

describe('[M-UI-SCREENS]「脚本に続く確認」', () => {
  it('開いた直後の押下を受け付けず、連打の間は延ばし、間が空けば受け付ける', () => {
    const guard = new ClickGuard();
    expect(guard.blocks(0)).toBe(false); // 始めていなければ妨げない
    guard.start(1000);
    expect(guard.blocks(1000 + CLICK_GUARD_MS - 1)).toBe(true);
    expect(guard.blocks(1000 + CLICK_GUARD_MS + 1)).toBe(true); // 直前の押下から数え直す
    expect(guard.blocks(1000 + CLICK_GUARD_MS * 2 + 1)).toBe(false);
  });
});

describe('[M-UI-SCREENS]「脚本に続く継承の場」「ポインタを動かすまで」', () => {
  it('始めた位置から動くまで受け付けず、一度動けば元の位置へ戻っても受け付ける', () => {
    const guard = new PointerStillGuard();
    guard.moveTo(640, 600);
    expect(guard.blocks()).toBe(false); // 始めていなければ妨げない
    guard.start();
    guard.moveTo(640 + POINTER_STILL_PX, 600);
    expect(guard.blocks()).toBe(true); // 手の揺れでは解かない
    guard.moveTo(640 + POINTER_STILL_PX + 1, 600);
    expect(guard.blocks()).toBe(false);
    guard.moveTo(640, 600);
    expect(guard.blocks()).toBe(false);
  });
});
