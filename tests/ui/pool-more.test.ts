// [M-UI-INTERMISSION]「続きの印」説明の帯に隠れている資質の数。

import { describe, expect, it } from 'vitest';
import { hiddenBelow } from '../../src/ui/dom/screens.js';

describe('[M-UI-INTERMISSION] 続きの印', () => {
  it('帯の上にすべて収まれば 0 とし、端数のはみ出しは数えない', () => {
    expect(hiddenBelow([509, 577, 645, 648.6], 648)).toBe(0);
  });

  it('全部または一部が隠れている資質を数える', () => {
    expect(hiddenBelow([509, 600, 668, 736], 648)).toBe(2);
  });
});
