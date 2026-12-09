// [I-ENV-WORKER] 探索ワーカーへの要求と応答の管理（メインスレッド側）。
// 決定が未応答の間は AWAIT を返し、応答が届いた時点で同じ地点から進行を再開する。
// 要求には単調増加の要求IDを付し、アンドゥ・ロールバックで局面が変わった場合は古い応答を破棄する。
// 「先読み」：ワーカーが先に探索した決定点の結果を保持し、局面（ステップ・決定主体・盤面ハッシュ）が一致すれば
// 要求を送らずに用いる。一致しなければ通常の要求を送る。結果は局面で照合するため、道筋が外れた後の結果は
// 用いられないまま残る。アンドゥ・ロールバックの時点で捨てる。

import type { AiDecisionRequest, AiWorkerMessage } from '../engine/ai-request.js';
import type { Decision, DecisionProvider, ResolvedDecision } from '../engine/decision.js';
import type { PendingStep } from '../engine/game/advance.js';
import { boardHash } from '../engine/reuse.js';
import type { BattleState, Unit } from '../engine/types.js';

// Worker のうち本クライアントが用いる部分。テストでは同期の代替を差し込む。
export interface AiWorkerPort {
  postMessage(message: AiDecisionRequest): void;
  onmessage: ((event: { data: AiWorkerMessage }) => void) | null;
  terminate?(): void;
}

interface PendingEntry {
  readonly requestId: number;
  readonly hash: number;
  decision: ResolvedDecision | null;
}

function keyOf(step: number, unitId: string, hash: number): string {
  return `${step}:${unitId}:${hash}`;
}

export class AiDecisionClient {
  private nextRequestId = 1;
  private entries: Record<string, PendingEntry> = {};
  // 受け取る先読みの起点の要求IDの下限。アンドゥ・ロールバックより前の要求に続く先読みは受け取らない。
  private minSeedRequestId = 1;
  private speculated: Record<string, ResolvedDecision> = {};
  // ワーカーが探索中の先読みの決定点。この局面では要求を送らずに結果を待つ。
  private speculating: string | null = null;
  // 先読みの結果を待って中断しているとき true。届いた時点で進行を再開する。
  private waitingSpeculation = false;

  constructor(
    private readonly port: AiWorkerPort,
    private readonly sceneId: string,
    private readonly onResponse: () => void,
    // 要求の時点の《処理8》の中断状態。与えたときワーカーに先読みを求める。
    private readonly pendingOf: () => PendingStep | null | undefined = () => undefined,
  ) {
    port.onmessage = (event) => this.receive(event.data);
  }

  private receive(message: AiWorkerMessage): void {
    if (message.kind === 'SPEC_START' || message.kind === 'SPEC') {
      if (message.seedRequestId < this.minSeedRequestId) {
        return; // アンドゥ・ロールバックより前の起点による先読みは捨てる
      }
      const key = keyOf(message.step, message.unitId, message.hash);
      if (message.kind === 'SPEC_START') {
        this.speculating = key;
        return;
      }
      this.speculated[key] = message.decision;
      if (this.speculating === key) {
        this.speculating = null;
      }
      if (this.waitingSpeculation) {
        this.waitingSpeculation = false;
        this.onResponse();
      }
      return;
    }
    // 応答の照合：要求IDが現在の要求と一致しないものは破棄する（局面が変わった場合を含む）。
    const entry = this.entries[message.unitId];
    if (entry === undefined || entry.requestId !== message.requestId) {
      return;
    }
    entry.decision = message.decision;
    this.onResponse();
  }

  // [M-PIPE-P8-ORDER] の決定主体。未応答なら AWAIT を返し、要求がなければ送る。
  readonly decisionFor: DecisionProvider = (state: BattleState, unit: Unit): Decision => {
    const hash = boardHash(state);
    const entry = this.entries[unit.unit_id];
    if (entry !== undefined && entry.hash === hash) {
      if (entry.decision === null) {
        return { kind: 'AWAIT' }; // 要求済み・未応答
      }
      const decision = entry.decision;
      delete this.entries[unit.unit_id];
      return decision;
    }
    const key = keyOf(state.step, unit.unit_id, hash);
    const speculated = this.speculated[key];
    if (speculated !== undefined) {
      delete this.speculated[key];
      return speculated;
    }
    if (this.speculating === key) {
      this.waitingSpeculation = true;
      return { kind: 'AWAIT' }; // ワーカーが探索中：結果を待つ
    }
    const requestId = this.nextRequestId;
    this.nextRequestId += 1;
    this.entries[unit.unit_id] = { requestId, hash, decision: null };
    this.pruneSpeculation(state.step);
    const pending = this.pendingOf();
    this.port.postMessage({
      requestId,
      sceneId: this.sceneId,
      unitId: unit.unit_id,
      state,
      ...(pending === undefined || pending === null ? {} : { pending }),
    });
    return { kind: 'AWAIT' };
  };

  // 過ぎたステップの先読みの結果を捨てる（局面で照合するため、再び用いられることはない）。
  private pruneSpeculation(step: number): void {
    for (const key of Object.keys(this.speculated)) {
      if (Number(key.slice(0, key.indexOf(':'))) < step) {
        delete this.speculated[key];
      }
    }
  }

  private dropSpeculation(): void {
    this.minSeedRequestId = this.nextRequestId;
    this.speculated = {};
    this.speculating = null;
    this.waitingSpeculation = false;
  }

  // 進行中の要求を無効化する（アンドゥ・ロールバック時）。探索は中断せず、応答を破棄する。
  invalidate(): void {
    this.entries = {};
    this.dropSpeculation();
  }

  dispose(): void {
    this.port.onmessage = null;
    this.port.terminate?.();
  }
}
