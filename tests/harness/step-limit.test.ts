// [V-TEST-NONFUNC]［決着上限の打ち切り］打ち切りは時間停止の成否・観測の有無によらず同じステップで行う。

import { describe, expect, it } from 'vitest';
import { createRun, playScene, type StepObserver } from './runner.js';

const ABORT_AT = 1343; // 1-01（バランス型・無摂動）は1344歩で勝利する（[M-TMPL-ENEMY-1-01]「必要発生を 185 とする理由」の 2026-12-29 測定）
const observe: StepObserver = () => undefined;

function play(observer: StepObserver | undefined, abortAt: number) {
  const { session, ctx } = createRun();
  const { result, steps } = playScene(session, ctx, 'BALANCE', observer, undefined, abortAt);
  return { won: result === 'WIN', settled: result === 'WIN' || result === 'LOSS', steps };
}

describe('[V-TEST-NONFUNC]［決着上限の打ち切り］', () => {
  it('上限を1歩でも超える決着は通さない', { timeout: 600_000 }, () => {
    const plain = play(undefined, ABORT_AT);
    expect(plain).toMatchObject({ won: false, settled: false });
    expect(plain.steps).toBeGreaterThanOrEqual(ABORT_AT);
  });

  it('観測の有無で打ち切りのステップが変わらない', { timeout: 600_000 }, () => {
    expect(play(observe, 200)).toEqual(play(undefined, 200));
  });

  it('上限のステップでの決着は通す', { timeout: 600_000 }, () => {
    expect(play(undefined, ABORT_AT + 1)).toEqual({ won: true, settled: true, steps: ABORT_AT + 1 });
  });
});
