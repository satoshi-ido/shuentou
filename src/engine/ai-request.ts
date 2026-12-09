// [I-ENV-WORKER] 探索ワーカーとの転送形式。BattleState は [I-STATE-JSON] に適合するため、
// 構造化複製でそのまま転送できる。要求には単調増加の要求IDを付し、応答の照合に用いる。

import type { ResolvedDecision } from './decision.js';
import type { PendingStep } from './game/advance.js';
import type { BattleState } from './types.js';

export interface AiDecisionRequest {
  readonly requestId: number;
  readonly sceneId: string; // 実効プロファイルの構築元（[A-PROFILE-RESOLVE]）
  readonly unitId: string;
  readonly state: BattleState;
  // [I-ENV-WORKER]「先読み」要求の時点の《処理8》の中断状態。与えられたとき、ワーカーは応答の後に
  // この地点から先読みを行う。省略時は先読みを行わない。
  readonly pending?: PendingStep;
}

export interface AiDecisionResponse {
  readonly kind?: 'RESPONSE';
  readonly requestId: number;
  readonly unitId: string;
  readonly decision: ResolvedDecision;
  // [D-01b] 1決定あたりの実測記録に用いる。実時間は含めない（[A-CORE-DETERMINISM]#2）。
  readonly nodesConsumed: number;
}

// [I-ENV-WORKER]「先読み」の決定点。step・unitId・hash（盤面ハッシュ）で局面を照合する。
// seedRequestId は先読みの起点となった要求の要求ID。
export interface AiSpeculationKey {
  readonly seedRequestId: number;
  readonly step: number;
  readonly unitId: string;
  readonly hash: number;
}

// 先読みの探索を始める通知。メインスレッドは同じ決定点で要求を送らずに結果を待つ。
export interface AiSpeculationStart extends AiSpeculationKey {
  readonly kind: 'SPEC_START';
}

// 先読みの探索の結果。
export interface AiSpeculationResult extends AiSpeculationKey {
  readonly kind: 'SPEC';
  readonly decision: ResolvedDecision;
}

export type AiWorkerMessage = AiDecisionResponse | AiSpeculationStart | AiSpeculationResult;
