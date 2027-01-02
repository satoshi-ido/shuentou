// [M-DATA-AUDIO-CUE] 発火契機と音声資産の対応。[I-PLAN-ASSETS]［空実装に対しても検査する経路］

import { describe, expect, it } from 'vitest';
import { ASSET_MASTERS } from '../../src/data/generated/asset-masters.js';
import type { ActionCue, BattleCue } from '../../src/engine/cue.js';
import { bgmAssetOf, globalAssetOf, seAssetOf } from '../../src/ui/audio/cues.js';
import { RecordingAudioDriver } from '../../src/ui/audio/driver.js';

const trigger = (flags: ActionCue['sysFlags']): BattleCue => ({
  kind: 'ACTION_TRIGGER',
  unitId: 'U0000',
  posIdx: 2,
  classId: 'ACT_TEST',
  sysFlags: flags,
});

describe('[M-DATA-AUDIO-CUE] 契機と資産の対応', () => {
  it('発動は系統ごとの資産を引く', () => {
    expect(seAssetOf(trigger(['FLAG_MARTIAL']), ASSET_MASTERS)).toBe('ASSET_SE_ACTION_MARTIAL');
    expect(seAssetOf(trigger(['FLAG_MIND']), ASSET_MASTERS)).toBe('ASSET_SE_ACTION_MIND');
    expect(seAssetOf(trigger(['FLAG_STANCE']), ASSET_MASTERS)).toBe('ASSET_SE_ACTION_STANCE');
    expect(seAssetOf(trigger([]), ASSET_MASTERS)).toBeNull(); // 系統を持たないアクションは鳴らさない
  });

  it('命中・回避・消滅は共通の資産を引く', () => {
    expect(seAssetOf({ kind: 'HIT', unitId: 'U1', posIdx: 1, classId: 'A', sysFlags: [] }, ASSET_MASTERS)).toBe('ASSET_SE_HIT');
    expect(seAssetOf({ kind: 'MISS', unitId: 'U1', posIdx: 1, classId: 'A', sysFlags: [] }, ASSET_MASTERS)).toBe('ASSET_SE_MISS');
    expect(seAssetOf({ kind: 'UNIT_DESTROY', unitId: 'U1', posIdx: 1 }, ASSET_MASTERS)).toBe('ASSET_SE_UNIT_DESTROY');
  });

  it('根源の手の命中は専用の音を引き、実体が無ければ共通の命中の音に戻す（[M-UI-HUD]「根源の手の示し方」）', () => {
    const rootHit = (classId: string): BattleCue => ({ kind: 'HIT', unitId: 'U1', posIdx: 1, classId, sysFlags: ['FLAG_MARTIAL'] });
    expect(seAssetOf(rootHit('ACT_ROOT_COUNTER'), ASSET_MASTERS)).toBe('ASSET_SE_HIT_ROOT_COUNTER');
    expect(seAssetOf(rootHit('ACT_ROOT_MARTIAL'), ASSET_MASTERS)).toBe('ASSET_SE_HIT_ROOT_MARTIAL');
    expect(seAssetOf(rootHit('ACT_ROOT_MARTIAL'), ASSET_MASTERS, () => false)).toBe('ASSET_SE_HIT');
    // 発動の音は系統の音のまま
    expect(seAssetOf({ kind: 'ACTION_TRIGGER', unitId: 'U1', posIdx: 1, classId: 'ACT_ROOT_MARTIAL', sysFlags: ['FLAG_MARTIAL'] }, ASSET_MASTERS)).toBe('ASSET_SE_ACTION_MARTIAL');
  });

  it('「打ち据えない手の音」発動は心気の音、命中は専用の音を引き、実体が無ければ共通の音に戻す', () => {
    const cue = (kind: 'ACTION_TRIGGER' | 'HIT'): BattleCue => ({ kind, unitId: 'U1', posIdx: 1, classId: 'A', sysFlags: ['FLAG_MARTIAL'] });
    const soft = () => ({ trigger: true, hit: true });
    const heavy = () => ({ trigger: true, hit: false });
    const has = (): boolean => true;
    expect(seAssetOf(cue('ACTION_TRIGGER'), ASSET_MASTERS, has, soft)).toBe('ASSET_SE_ACTION_MIND');
    expect(seAssetOf(cue('HIT'), ASSET_MASTERS, has, soft)).toBe('ASSET_SE_HIT_UNSTRUCK');
    expect(seAssetOf(cue('HIT'), ASSET_MASTERS, () => false, soft)).toBe('ASSET_SE_HIT');
    expect(seAssetOf(cue('HIT'), ASSET_MASTERS, has, heavy)).toBe('ASSET_SE_HIT');
    // 自陣全体を対象とする体勢は、体勢の音のまま
    expect(seAssetOf(trigger(['FLAG_STANCE']), ASSET_MASTERS, has, soft)).toBe('ASSET_SE_ACTION_STANCE');
    expect(globalAssetOf('HIT', ASSET_MASTERS)).toBe('ASSET_SE_HIT');
    expect(globalAssetOf('STUN_BREAK', ASSET_MASTERS)).toBe('ASSET_SE_STUN_BREAK');
  });

  it('操作と自動時間停止の契機も資産を持つ', () => {
    expect(globalAssetOf('UI_CONFIRM', ASSET_MASTERS)).toBe('ASSET_SE_UI_CONFIRM');
    expect(globalAssetOf('UI_CANCEL', ASSET_MASTERS)).toBe('ASSET_SE_UI_CANCEL');
    expect(globalAssetOf('WATCH_PAUSE', ASSET_MASTERS)).toBe('ASSET_SE_WATCH_PAUSE');
  });

  it('インターミッションの層は共通の資産を選ぶ', () => {
    expect(bgmAssetOf('INTERMISSION', 'SCENE_1_01', ASSET_MASTERS)).toBe('ASSET_BGM_INTERMISSION');
  });

  // [M-DATA-AUDIO-CUE]【BGM の構成】重低音の一打と、バトル以外の層は共通の資産を選ぶ。
  it('重低音・CALM・ENDING は共通の資産を選ぶ', () => {
    expect(bgmAssetOf('PULSE', null, ASSET_MASTERS)).toBe('ASSET_BGM_PULSE');
    expect(bgmAssetOf('CALM', 'SCENE_2_04', ASSET_MASTERS)).toBe('ASSET_BGM_CALM');
    expect(bgmAssetOf('ENDING', null, ASSET_MASTERS)).toBe('ASSET_BGM_ENDING');
  });

  it('抜刀と納刀の音は共通の資産を選び、途中で止められる', () => {
    expect(globalAssetOf('SWORD_DRAW', ASSET_MASTERS)).toBe('ASSET_SE_SWORD_DRAW');
    expect(globalAssetOf('SWORD_SHEATHE', ASSET_MASTERS)).toBe('ASSET_SE_SWORD_SHEATHE');
    const driver = new RecordingAudioDriver();
    driver.playSe('SWORD_SHEATHE', 'ASSET_SE_SWORD_SHEATHE');
    driver.stopSe('ASSET_SE_SWORD_SHEATHE');
    expect(driver.events.map((event) => event.kind)).toEqual(['SE', 'STOP_SE']);
  });

  it('[M-UI-CONFIG] 音量設定は以後の再生に適用される', () => {
    const driver = new RecordingAudioDriver();
    driver.setVolumes(40, 10);
    driver.playBgm('CALM', 'ASSET_BGM_CALM');
    driver.playSe('HIT', 'ASSET_SE_HIT');
    expect(driver.events).toEqual([
      { kind: 'BGM', cue: 'CALM', assetId: 'ASSET_BGM_CALM', volume: 40 },
      { kind: 'SE', cue: 'HIT', assetId: 'ASSET_SE_HIT', volume: 10 },
    ]);
  });
});
