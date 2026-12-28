// [I-ENV-WORKER] ワーカー連携（要求ID・応答の照合・要求の無効化）と、応答待ちからの進行再開。

import { describe, expect, it } from 'vitest';
import type { AiDecisionRequest, AiDecisionResponse, AiWorkerMessage } from '../../src/engine/ai-request.js';
import { instruct, resumeBattle, startBattle } from '../../src/engine/game/battle.js';
import { newGameSession } from '../../src/engine/game/save.js';
import type { GameContext } from '../../src/engine/game/session.js';
import { undo } from '../../src/engine/game/rewind.js';
import { AiDecisionClient, type AiWorkerPort } from '../../src/ui/ai-client.js';
import { handleRequest, Speculation } from '../../src/worker/ai-worker.js';
import { createContext } from '../engine/game-fixtures.js';
import { findUnit } from '../ai/fixtures.js';

// 応答を手動で流す代替ポート。postMessage された要求を保持し、deliver で1件ずつ応答する。
class FakePort implements AiWorkerPort {
  onmessage: ((event: { data: AiWorkerMessage }) => void) | null = null;
  readonly requests: AiDecisionRequest[] = [];

  postMessage(message: AiDecisionRequest): void {
    this.requests.push(message);
  }

  deliverAll(): number {
    const pending = this.requests.splice(0, this.requests.length);
    for (const request of pending) {
      this.onmessage?.({ data: handleRequest(request) });
    }
    return pending.length;
  }

  deliver(response: AiDecisionResponse): void {
    this.onmessage?.({ data: response });
  }
}

function setup() {
  const port = new FakePort();
  let resumed = 0;
  const base = createContext({ saves: [] });
  const client = new AiDecisionClient(port, 'SCENE_1_01', () => {
    resumed += 1;
  });
  const ctx: GameContext = { ...base, foeDecision: client.decisionFor };
  return { port, client, ctx, session: newGameSession(ctx), responses: () => resumed };
}

describe('[I-ENV-WORKER] 探索ワーカーとの往復', () => {
  it('未応答の間は AWAIT_FOE で中断し、応答後に同じ地点から再開する', () => {
    const { port, ctx, session, responses } = setup();
    expect(startBattle(session, ctx)).toBe('AWAIT_FOE');
    expect(port.requests).toHaveLength(1);
    expect(port.requests[0]).toMatchObject({ requestId: 1, sceneId: 'SCENE_1_01' });

    let result = 'AWAIT_FOE';
    for (let i = 0; i < 400 && result === 'AWAIT_FOE'; i += 1) {
      port.deliverAll();
      result = resumeBattle(session, ctx);
    }
    expect(result).toBe('PAUSED');
    expect(responses()).toBeGreaterThan(0);
    const state = session.data.run.battle_state!;
    expect(state.step).toBe(147); // 敵の心気（基本）AR3 の発生遷移で時間停止する（レフは定跡を持たず探索で選ぶ）
    expect(findUnit(state, 'FOE').last_act?.class_id).toBe('ACT_MIND_AR3');
  });

  it('要求IDが一致しない応答は破棄する', () => {
    const { port, ctx, session } = setup();
    startBattle(session, ctx);
    const unitId = port.requests[0].unitId;
    port.deliver({ requestId: 999, unitId, decision: { kind: 'PASS' }, nodesConsumed: 0 });
    expect(resumeBattle(session, ctx)).toBe('AWAIT_FOE');
    expect(session.data.run.battle_state?.step).toBe(0); // 破棄されたため進んでいない
    expect(port.deliverAll()).toBe(1);
    resumeBattle(session, ctx);
    expect(session.data.run.battle_state?.step).toBeGreaterThan(0);
  });

  it('アンドゥで局面が変わると進行中の要求の応答を破棄し、要求し直す', () => {
    const { port, client, ctx, session } = setup();
    let result = startBattle(session, ctx);
    for (let i = 0; i < 400 && result === 'AWAIT_FOE'; i += 1) {
      port.deliverAll();
      result = resumeBattle(session, ctx);
    }
    expect(result).toBe('PAUSED');
    const state = session.data.run.battle_state!;
    const hero = findUnit(state, 'MINE');
    const mind = hero.acts.find((a) => a.master_ref === 'ACT_MIND_AR3')!;
    // 指示確定 → アンドゥで停止時点へ戻す。
    instruct(session, ctx, hero.unit_id, mind.instance_id);
    undo(session, ctx);
    client.invalidate();
    expect(session.pending_step?.atTurn).toBe(true); // 要求の中断状態は残らず、指示できる時点へ戻る
    expect(resumeBattle(session, ctx)).not.toBe('WIN');
  });
});

// [I-ENV-WORKER]「先読み」要求に応答した後、ワーカーが先に探索した結果をメインスレッドが用いる。
// 先読みは探索の結果を変えないため、先読みの有無で進行が一致する。
class SpeculatingPort implements AiWorkerPort {
  onmessage: ((event: { data: AiWorkerMessage }) => void) | null = null;
  readonly requests: AiDecisionRequest[] = [];
  speculated = 0;
  sent = 0;

  postMessage(message: AiDecisionRequest): void {
    this.sent += 1;
    this.requests.push(message);
  }

  // 要求に応答し、続けて先読みを時間停止・決着まで（または limit 件まで）進めて結果を流す。
  deliverAll(limit = Number.MAX_SAFE_INTEGER): void {
    const pending = this.requests.splice(0, this.requests.length);
    for (const request of pending) {
      const response = handleRequest(request);
      this.onmessage?.({ data: response });
      if (request.pending !== undefined) {
        const speculation = new Speculation(request, response.decision, (message) => {
          if (message.kind === 'SPEC') {
            this.speculated += 1;
          }
          this.onmessage?.({ data: message });
        });
        for (let i = 0; i < limit && speculation.advance(); i += 1) {
          // 1決定点ずつ進める
        }
      }
    }
  }
}

function playToPause(speculate: boolean, limit?: number) {
  const port = new SpeculatingPort();
  const base = createContext({ saves: [] });
  let session: ReturnType<typeof newGameSession> | null = null;
  const client = new AiDecisionClient(port, 'SCENE_1_01', () => undefined, speculate ? () => session?.pending_step : undefined);
  const ctx: GameContext = { ...base, foeDecision: client.decisionFor };
  session = newGameSession(ctx);
  let result = startBattle(session, ctx);
  for (let i = 0; i < 400 && result === 'AWAIT_FOE'; i += 1) {
    port.deliverAll(limit);
    result = resumeBattle(session, ctx);
  }
  return { result, state: session.data.run.battle_state!, requests: port.requests, port };
}

describe('[I-ENV-WORKER] 先読み', () => {
  it('先読みの有無で、時間停止までの進行と盤面が一致し、要求の数が減る', () => {
    const plain = playToPause(false);
    const ahead = playToPause(true);
    expect(ahead.result).toBe(plain.result);
    expect(ahead.state.step).toBe(plain.state.step);
    expect(JSON.stringify(ahead.state)).toBe(JSON.stringify(plain.state));
    expect(ahead.port.speculated).toBeGreaterThan(0);
    expect(ahead.port.sent).toBeLessThan(plain.port.sent);
  });

  it('先読みが途中で止まっても（探索中の決定点を含め）、要求し直して同じ進行になる', () => {
    const plain = playToPause(false);
    const partial = playToPause(true, 2);
    expect(partial.result).toBe(plain.result);
    expect(JSON.stringify(partial.state)).toBe(JSON.stringify(plain.state));
  });
});
