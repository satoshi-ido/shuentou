// [I-ENV-WORKER] 探索ワーカーのエントリ。メインスレッドから BattleState を受け取り、決定を返す。
// 探索器・評価器（[A-DESIGN-LAYERS] Layer 3・Layer 2）をこのスレッドで実行する。

import { AI_PROFILE_MASTERS } from '../data/generated/ai-profile-masters.js';
import { BOOK_MASTERS } from '../data/generated/book-masters.js';
import { CREATURE_MASTERS } from '../data/generated/creature-masters.js';
import { ACTION_MASTERS } from '../data/generated/action-masters.js';
import { ENEMY_MASTERS } from '../data/generated/enemy-masters.js';
import { SCENE_MASTERS } from '../data/generated/scene-masters.js';
import type { AiProfileRecord, BookMasterRecord, EnemyMasterRecord, SceneMasterRecord } from '../data/types.js';
import type { AiDecisionRequest, AiDecisionResponse, AiWorkerMessage } from '../engine/ai-request.js';
import type { DecisionProvider, ResolvedDecision } from '../engine/decision.js';
import { advanceUntilPause, leavePauseState, reuseProvider, type AdvanceEnv, type PendingHolder } from '../engine/game/advance.js';
import { boardHash } from '../engine/reuse.js';
import type { MirrorStats } from '../engine/run/state.js';
import { cloneState } from '../engine/run/snapshot.js';
import { createCreatureFactory } from '../engine/creature.js';
import type { StepDeps } from '../engine/pipeline/step.js';
import type { BattleState, Unit } from '../engine/types.js';
import { buildEffectiveProfile, type EffectiveProfile } from '../ai/profile.js';
import { decideActionDetailed } from '../ai/search.js';

// [M-RESOLVE-SUMMON] 探索中の召喚もマスタから実体化する。joint_action のシーン（[A-DIFF-CONFIG]）は
// クリーチャーの手を含めて評価するため、探索木の内部でもクリーチャーを生成できなければならない。
const deps: StepDeps = {
  createCreature: createCreatureFactory({ creatures: CREATURE_MASTERS, actions: ACTION_MASTERS }),
};

// [A-PROFILE-RESOLVE] 構築のタイミングはバトル開始時であり、以降マスタを再参照しない。
// ワーカーはシーンごとに1度だけ構築し、同一バトル中は同じ実効プロファイルを用いる。
const profileCache: Record<string, EffectiveProfile> = {};
const scenes: Readonly<Record<string, SceneMasterRecord>> = SCENE_MASTERS;
const enemies: Readonly<Record<string, EnemyMasterRecord>> = ENEMY_MASTERS;
const profiles: Readonly<Record<string, AiProfileRecord>> = AI_PROFILE_MASTERS;
const books: Readonly<Record<string, BookMasterRecord>> = BOOK_MASTERS;

function profileOf(sceneId: string, mirrorStats: MirrorStats | null): EffectiveProfile {
  const cached = profileCache[sceneId];
  if (cached !== undefined) {
    return cached;
  }
  const scene = scenes[sceneId];
  if (scene === undefined) {
    throw new Error(`未知のシーンID: ${sceneId}`);
  }
  const enemy = enemies[scene.enemy_id];
  if (enemy === undefined) {
    throw new Error(`未知の敵マスターID: ${scene.enemy_id}`);
  }
  if (enemy.ai_profile_id === null) {
    throw new Error(`AIを実行しない敵マスター: ${enemy.enemy_id}`);
  }
  const record = profiles[enemy.ai_profile_id];
  if (record === undefined) {
    throw new Error(`未知のAIプロファイルID: ${enemy.ai_profile_id}`);
  }
  const profile = buildEffectiveProfile({ scene, enemy, profile: record, mirrorStats });
  if (record.dynamic_weight === null) {
    // [A-MIRROR-5-09] 動的重みは鏡像統計に依存するため、周回をまたいで使い回さない。
    profileCache[sceneId] = profile;
  }
  return profile;
}

function unitOf(state: BattleState, unitId: string): Unit {
  const unit = state.units.find((candidate): candidate is Unit => candidate !== null && candidate.unit_id === unitId);
  if (unit === undefined) {
    throw new Error(`ユニットが見つからない: ${unitId}`);
  }
  return unit;
}

// 1件の要求を処理する。探索は常に完走させ、実時間に起因する打ち切りを発生させない（[I-ENV-WORKER]）。
export function handleRequest(request: AiDecisionRequest): AiDecisionResponse {
  const unit = unitOf(request.state, request.unitId);
  const result = decideActionDetailed(request.state, unit, profileOf(request.sceneId, request.state.mirror_snapshot), deps);
  return {
    kind: 'RESPONSE',
    requestId: request.requestId,
    unitId: request.unitId,
    decision: result.decision,
    nodesConsumed: result.nodesConsumed,
  };
}

// [I-ENV-WORKER]「先読み」で起点から進めるステップ数の防護。探索の結果には関与しない。
const SPECULATION_MAX_STEPS = 1200;

function keyOf(step: number, unitId: string, hash: number): string {
  return `${step}:${unitId}:${hash}`;
}

// [I-ENV-WORKER]「先読み」要求に応答した後、その決定を適用した局面から、主人公側の新たな指示が無いものとして
// バトルを進め、次の敵軍の決定点を1つずつ探索する。進め方はメインスレッドと同じ中核（advanceUntilPause）による。
// 時間停止は指示を伴わない解除として越え、決着で止める。
export class Speculation {
  private readonly state: BattleState;
  private readonly holder: PendingHolder;
  private readonly known: Record<string, ResolvedDecision> = {};
  private readonly env: AdvanceEnv;
  private readonly startStep: number;
  private readonly sceneId: string;
  private awaiting: string | null = null;
  // 次に探索する決定点（未探索）。null は未確定、false は先が無い（決着・上限）。
  private nextPoint: { step: number; unitId: string; hash: number } | null | false = null;
  // 結果に添える起点の要求ID。道筋の上の要求に答えたときは、その要求IDに改める。
  seedRequestId: number;

  constructor(
    request: AiDecisionRequest,
    answer: ResolvedDecision,
    private readonly post: (message: AiWorkerMessage) => void,
  ) {
    this.state = cloneState(request.state);
    this.holder = { pending_step: cloneState(request.pending ?? null) };
    this.startStep = request.state.step;
    this.sceneId = request.sceneId;
    this.seedRequestId = request.requestId;
    this.known[keyOf(request.state.step, request.unitId, boardHash(request.state))] = answer;
    const scene = scenes[request.sceneId];
    const enemy = scene === undefined ? undefined : enemies[scene.enemy_id];
    if (scene === undefined || enemy === undefined) {
      throw new Error(`未知のシーンID: ${request.sceneId}`);
    }
    const bookLength = enemy.book_id === null ? 0 : (books[enemy.book_id]?.steps.length ?? 0);
    const lookup: DecisionProvider = (state, unit) => {
      const known = this.known[keyOf(state.step, unit.unit_id, boardHash(state))];
      if (known !== undefined) {
        return known;
      }
      this.awaiting = unit.unit_id;
      return { kind: 'AWAIT' };
    };
    this.env = { sceneId: request.sceneId, deferred: scene.deferred_decision, foeDecision: reuseProvider(bookLength, lookup), stepDeps: deps };
  }

  // 次の未探索の決定点まで進める（探索はしない）。先が無ければ false。
  private peek(): { step: number; unitId: string; hash: number } | false {
    if (this.nextPoint !== null) {
      return this.nextPoint;
    }
    this.awaiting = null;
    let result = advanceUntilPause(this.state, this.env, this.holder, {});
    // 時間停止は、指示を伴わない解除（確定操作2）として越える。
    while (result === 'PAUSED' && this.state.step - this.startStep <= SPECULATION_MAX_STEPS) {
      leavePauseState(this.state, this.env.deferred, this.holder);
      result = advanceUntilPause(this.state, this.env, this.holder, {});
    }
    const unitId = this.awaiting;
    this.nextPoint =
      result !== 'AWAIT_FOE' || unitId === null || this.state.step - this.startStep > SPECULATION_MAX_STEPS
        ? false
        : { step: this.state.step, unitId, hash: boardHash(this.state) };
    return this.nextPoint;
  }

  // 要求の局面がこの道筋の上にあれば、その決定を返す（探索済みならその結果、次の決定点なら探索して道筋を進める）。
  // 道筋の外なら null。
  answerOnPath(request: AiDecisionRequest): AiDecisionResponse | null {
    const key = keyOf(request.state.step, request.unitId, boardHash(request.state));
    const known = this.known[key];
    const point = known === undefined ? this.peek() : false;
    if (known === undefined && (point === false || keyOf(point.step, point.unitId, point.hash) !== key)) {
      return null;
    }
    const response = known === undefined ? handleRequest(request) : { kind: 'RESPONSE' as const, requestId: request.requestId, unitId: request.unitId, decision: known, nodesConsumed: 0 };
    if (known === undefined) {
      this.known[key] = response.decision;
      this.nextPoint = null;
    }
    this.seedRequestId = request.requestId;
    return response;
  }

  // 次の決定点まで進めて1件探索する。続ける余地があれば true を返す。
  advance(): boolean {
    const point = this.peek();
    if (point === false) {
      return false;
    }
    const key = { seedRequestId: this.seedRequestId, ...point };
    this.post({ kind: 'SPEC_START', ...key });
    const { decision } = handleRequest({ requestId: this.seedRequestId, sceneId: this.sceneId, unitId: point.unitId, state: cloneState(this.state) });
    this.known[keyOf(point.step, point.unitId, point.hash)] = decision;
    this.nextPoint = null;
    this.post({ kind: 'SPEC', ...key, decision });
    return true;
  }
}

// ワーカースレッドとしての配線。テストからは handleRequest・Speculation を直接呼ぶ。
// 先読みは決定点1つずつに区切り、その間に届いた要求を先に処理する。要求の局面が先読みの道筋の上にあれば
// 道筋を保ったまま答え、道筋の外であれば先読みを取りやめて新たな起点から始める。
declare const self:
  | { onmessage: ((event: { data: AiDecisionRequest }) => void) | null; postMessage: (message: AiWorkerMessage) => void }
  | undefined;

if (typeof self !== 'undefined' && self !== null) {
  const port = self;
  let generation = 0;
  let current: Speculation | null = null;
  const post = (message: AiWorkerMessage): void => port.postMessage(message);
  // 区切りの後に届いた要求を先に処理するため、メッセージの順で続きを積む（入れ子の setTimeout の遅延を避ける）。
  const channel = new MessageChannel();
  let next: (() => void) | null = null;
  channel.port1.onmessage = () => {
    const run = next;
    next = null;
    run?.();
  };
  const continueLater = (expected: number, speculation: Speculation): void => {
    next = () => {
      if (expected === generation && speculation.advance()) {
        continueLater(expected, speculation);
      }
    };
    channel.port2.postMessage(null);
  };
  port.onmessage = (event) => {
    const request = event.data;
    const onPath = request.pending !== undefined && current !== null ? current.answerOnPath(request) : null;
    if (onPath !== null) {
      post(onPath);
      return; // 道筋を保つ（先読みの続きは積まれたまま）
    }
    generation += 1;
    const response = handleRequest(request);
    post(response);
    current = request.pending !== undefined ? new Speculation(request, response.decision, post) : null;
    if (current !== null) {
      continueLater(generation, current);
    }
  };
}
