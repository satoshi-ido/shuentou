// 開発用のシナリオ確認（[M-UI-SCREENS]［開発用のシナリオ確認］）。戦わずに脚本だけを読むための、項目と再生の列を作る。
// 版は、初見または巻き戻した後のステートを仮に作り、本編と同じ条件式の評価で選ぶ。セーブデータは読み書きしない。

import type { ScriptMasterRecord } from '../../data/types.js';
import type { GameMasters } from '../../engine/run/masters.js';
import type { SaveData } from '../../engine/meta/types.js';
import { conditionReader } from '../../engine/script/condition.js';
import { scriptById, scriptsAt } from '../../engine/script/select.js';
import type { ScriptSegment } from '../script-player.js';
import { sceneEntries, sceneJumpData } from './scene-select.js';

type Scripts = Readonly<Record<string, ScriptMasterRecord>>;
type Version = 'FIRST' | 'KNOWN';
export type ReviewKind = 'INTRO' | 'CUE' | 'CLEAR' | 'ECHO' | 'WAKE';

// 1回の提示。data は条件式と画の差分を評価する仮のステートで、保存しない。
export interface ReviewStep {
  readonly kind: ReviewKind;
  readonly sceneId: string;
  readonly caption: string;
  readonly segments: readonly ScriptSegment[];
  readonly data: SaveData;
}

export interface ReviewEntry {
  readonly label: string;
  readonly steps: readonly ReviewStep[];
}

export interface ReviewRow {
  readonly label: string;
  readonly entries: readonly ReviewEntry[];
}

const VERSIONS: readonly Version[] = ['FIRST', 'KNOWN'];
const VERSION_LABEL: Readonly<Record<Version, string>> = { FIRST: '初見', KNOWN: '既知' };
const HEARD_LABEL: Readonly<Record<Version, string>> = { FIRST: '残響を聞いていない', KNOWN: '残響を聞いた' };

// [I-PLAN-TEXT]［プレースホルダの書式］本文が [script_id] のみのレコードは未執筆。
export function isWritten(record: ScriptMasterRecord): boolean {
  return record.lines.some((line) => line.text !== `[${record.script_id}]`);
}

function reviewData(masters: GameMasters, sceneId: string, version: Version): SaveData {
  const data = sceneJumpData(masters, sceneId);
  if (version === 'KNOWN') {
    const sceneIds = Object.keys(masters.scenes).sort();
    data.meta.total_rewind_count = 1;
    data.meta.close_5_10_heard = true;
    data.run.foreknown_scenes = [...sceneIds];
    data.run.forecleared_scenes = [...sceneIds];
    for (const echoId of Object.keys(masters.echoes)) {
      data.meta.echo_unlocked[echoId] = true;
    }
  }
  return data;
}

const readerOf = (data: SaveData, masters: GameMasters) => conditionReader({ data, battle_start_run: null }, masters);

const scriptIdsOf = (steps: readonly ReviewStep[]): string =>
  steps.flatMap((step) => step.segments.flatMap((segment) => segment.records.map((record) => record.script_id))).join('/');

// 版ごとの項目。選ばれる脚本が同じであれば1つにまとめ、脚本が無ければ置かない。
function entriesOf(label: string, versionLabel: Readonly<Record<Version, string>>, stepsOf: (version: Version) => ReviewStep[]): ReviewEntry[] {
  const [first, known] = VERSIONS.map(stepsOf);
  if (scriptIdsOf(first) === scriptIdsOf(known)) {
    return first.length === 0 ? [] : [{ label, steps: first }];
  }
  return VERSIONS.map((version, index) => ({ label: `${label}（${versionLabel[version]}）`, steps: [first, known][index] })).filter(
    (entry) => entry.steps.length > 0,
  );
}

export function reviewRows(masters: GameMasters, scripts: Scripts): ReviewRow[] {
  const scenes = Object.values(masters.scenes).sort((left, right) => left.order - right.order);
  const labels = new Map(sceneEntries(masters).map((entry) => [entry.sceneId, entry.label]));
  const labelOf = (sceneId: string): string => labels.get(sceneId) ?? sceneId;

  const step = (kind: ReviewKind, sceneId: string, caption: string, segments: readonly ScriptSegment[], data: SaveData): ReviewStep[] => {
    const written = segments
      .map((segment) => ({ ...segment, records: segment.records.filter(isWritten) }))
      .filter((segment) => segment.records.length > 0);
    return written.length === 0 ? [] : [{ kind, sceneId, caption, segments: written, data }];
  };

  const introSteps = (index: number, version: Version): ReviewStep[] => {
    const scene = scenes[index];
    const data = reviewData(masters, scene.scene_id, version);
    const read = readerOf(data, masters);
    const previous = scenes[index - 1];
    // アクトの最初のシーンでは、直前のアクト移行の脚本（表題）を先に示す。
    // シーンの脚本が未執筆なら、表題だけを並べない。
    const introRecords = scriptsAt(scripts, 'SCENE_INTRO', scene.scene_id, read);
    const title =
      previous === undefined || previous.act === scene.act || !introRecords.some(isWritten)
        ? []
        : step('INTRO', scene.scene_id, labelOf(scene.scene_id), [{ records: scriptsAt(scripts, 'ACT_TRANSITION', String(previous.act), read), lantern: false }], data);
    const intro = [{ records: introRecords, lantern: false }];
    return [...title, ...step('INTRO', scene.scene_id, `${labelOf(scene.scene_id)} 開幕`, intro, data)];
  };

  const cueSteps = (index: number, version: Version): ReviewStep[] => {
    const { scene_id: sceneId } = scenes[index];
    const data = reviewData(masters, sceneId, version);
    const anchors = Object.values(scripts)
      .filter((record) => record.trigger === 'BATTLE_CUE' && record.anchor?.startsWith(`${sceneId}:`) === true)
      .map((record) => record.anchor);
    return [...new Set(anchors)]
      .sort() // ENEMY_FIRST_ACT → ENEMY_HP_HALF（戦闘で成立する順と同じ）
      .flatMap((anchor) =>
        step('CUE', sceneId, `${labelOf(sceneId)} 戦闘中`, [{ records: scriptsAt(scripts, 'BATTLE_CUE', anchor, readerOf(data, masters)), lantern: false }], data),
      );
  };

  const clearSteps = (index: number, version: Version): ReviewStep[] => {
    const { scene_id: sceneId } = scenes[index];
    // 撃破後の脚本は、次のシーンへ進めた後のステートで選ばれる（[M-PROG-CLEAR]）。
    const data = reviewData(masters, (scenes[index + 1] ?? scenes[index]).scene_id, version);
    const read = readerOf(data, masters);
    const echoes = Object.values(masters.echoes)
      .filter((echo) => echo.trigger_kind === 'A' && echo.trigger_param === sceneId)
      .map((echo) => (echo.script_id === null ? null : scriptById(scripts, echo.script_id, read)))
      .filter((record): record is ScriptMasterRecord => record !== null);
    return step(
      'CLEAR',
      sceneId,
      `${labelOf(sceneId)} 撃破後`,
      [
        { records: scriptsAt(scripts, 'SCENE_CLEAR', sceneId, read), lantern: false },
        { records: echoes, lantern: true },
      ],
      data,
    );
  };

  // 供犠は、加わるアクトの最初のシーンを終えたインターミッションで行うものとして示す。
  const sacrificeSteps = (attendantId: string, name: string, version: Version): ReviewStep[] => {
    const joinAct = masters.attendants[attendantId].join_act;
    const sceneId = (scenes[scenes.findIndex((scene) => scene.act === joinAct) + 1] ?? scenes[0]).scene_id;
    const before = reviewData(masters, sceneId, version);
    const echoes = Object.values(masters.echoes)
      .filter((echo) => echo.trigger_kind === 'D' && echo.attendant_id === attendantId)
      .map((echo) => (echo.script_id === null ? null : scriptById(scripts, echo.script_id, readerOf(before, masters))))
      .filter((record): record is ScriptMasterRecord => record !== null);
    const after = reviewData(masters, sceneId, version);
    after.run.party = after.run.party.filter((slot) => slot.attendant_id !== attendantId);
    after.run.sacrificed = [attendantId];
    after.run.ash_core_count += 1;
    const wake = scriptsAt(scripts, 'SACRIFICE_EXECUTE', attendantId, readerOf(after, masters));
    return [
      ...step('ECHO', sceneId, `${name} 供犠の前の残響`, [{ records: echoes, lantern: true }], before),
      ...step('WAKE', sceneId, `${name} 〈目覚め〉`, [{ records: wake, lantern: true }], after),
    ];
  };

  const rows: ReviewRow[] = [];
  for (const act of [...new Set(scenes.map((scene) => scene.act))]) {
    const indexes = scenes.flatMap((scene, index) => (scene.act === act ? [index] : []));
    const whole = entriesOf('続けて読む', VERSION_LABEL, (version) =>
      indexes.flatMap((index) => [...introSteps(index, version), ...cueSteps(index, version), ...clearSteps(index, version)]),
    );
    if (whole.length === 0) {
      continue;
    }
    rows.push({ label: `アクト${act}`, entries: whole });
    for (const index of indexes) {
      rows.push({
        label: labelOf(scenes[index].scene_id),
        entries: [
          ...entriesOf('開幕', VERSION_LABEL, (version) => introSteps(index, version)),
          ...entriesOf('戦闘中', VERSION_LABEL, (version) => cueSteps(index, version)),
          ...entriesOf('撃破後', VERSION_LABEL, (version) => clearSteps(index, version)),
        ],
      });
    }
  }
  for (const attendant of Object.values(masters.attendants).sort((left, right) => left.attendant_id.localeCompare(right.attendant_id))) {
    const entries = entriesOf('供犠', HEARD_LABEL, (version) => sacrificeSteps(attendant.attendant_id, attendant.display_name, version));
    if (entries.length > 0) {
      rows.push({ label: attendant.display_name, entries });
    }
  }
  return rows.filter((row) => row.entries.length > 0);
}
