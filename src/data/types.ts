// [M-STATE-ACTIONMASTER] [M-STATE-ACTION] [M-DATA-ENEMYMASTER]
// 内部表現は centi（[I-NUM-FIXEDPOINT]）。コメントの「centi」はその対象を示す。
// フィールド名は [V-AUDIT-SCRIPT]／[M-STATE-ACTIONMASTER] が参照するキー名に合わせる。

export type TargetScope = 'SELF' | 'PARTY';
export type InterferePos = 'NONE' | 'PUSH' | 'PULL' | 'BOTH';

// [M-STATE-ACTION]［静的パラメータ］。uses_initial は実体化時に base_uses から
// 確定する値であり（M-DATA-INSTANTIATE）、マスタ側の params には含めない。
export interface ActionParams {
  readonly def_efficiency: number; // centi。規定値 100
  readonly target_scope: TargetScope;
  readonly cost_hp: number;
  readonly cost_vp: number;
  readonly cost_pp: number;
  readonly cost_ap: number;
  readonly step_thought: number;
  readonly step_startup: number;
  readonly step_recovery: number;
  readonly decay_ap: number; // centi（0〜100）
  readonly is_swap: boolean;
  readonly summon_id: string | null;
  readonly deploy_ap: number;
  readonly gain_vp: number;
  readonly charge_pp: number; // centi
  readonly purify_rate: number; // centi（0〜100）
  readonly give_buff: Readonly<Record<string, number>>; // パラメータID -> centi
  readonly range: number;
  readonly atk: number;
  readonly dmg_hp: number; // centi
  readonly dmg_vp: number; // centi
  readonly dmg_pp: number; // centi
  readonly dmg_ap: number; // centi
  readonly stun: boolean;
  readonly give_seal: number; // centi
  readonly give_slip: number; // centi
  readonly give_debuff: Readonly<Record<string, number>>; // パラメータID -> centi
  readonly strip_rate: number; // centi（0〜100）
  readonly initial_copy_val: number; // centi
  readonly interfere_pos: InterferePos;
}

// [M-STATE-ACTIONMASTER]
export interface ActionMasterRecord {
  readonly class_id: string; // 体系は [M-DATA-CLASSID]
  readonly display_name: string;
  readonly description?: string;
  readonly base_uses: number; // centi。無限は -1（センチ換算しないセンチネル、[I-STATE-JSON]）
  readonly inheritable: boolean;
  readonly is_root: boolean;
  readonly manual_sys_flag: string | null;
  readonly params: ActionParams;
}

// [M-DATA-SCENEMASTER]
export interface SceneMasterRecord {
  readonly scene_id: string;
  readonly display_name: string;
  readonly act: number;
  readonly order: number;
  readonly attendant_capacity: number;
  readonly unlock: readonly string[]; // 語彙は [M-DATA-UNLOCKKEYS]
  readonly level: number;
  readonly enemy_id: string;
  readonly hp_bonus_base: number | null;
  readonly max_depth: number | null;
  readonly node_limit: number | null;
  readonly joint_action: boolean;
  readonly deferred_decision: boolean;
  readonly eval_mask: readonly string[] | null;
  readonly expected_length: number | null;
}

// [M-DATA-COEFFKEYS]
export type CoeffKey =
  | 'thRate'
  | 'stRate'
  | 'rcRate'
  | 'costRate'
  | 'decayApRate'
  | 'deployRate'
  | 'rangeRate'
  | 'atkRate'
  | 'dmgRate'
  | 'gainVpRate'
  | 'chargePpRate'
  | 'purifyRate'
  | 'stripRate'
  | 'giveBuffRate'
  | 'giveDebuffRate'
  | 'giveSlipRate'
  | 'giveSealRate'
  | 'usesRate'
  | 'hpAddRate';

// [M-DATA-ATTENDANTMASTER] coeffs は centi。未記載のキーは ×1.00。
export interface AttendantMasterRecord {
  readonly attendant_id: string;
  readonly display_name: string;
  readonly epithet: string;
  readonly join_act: number;
  readonly is_fixed: boolean;
  readonly coeffs: Readonly<Partial<Record<CoeffKey, number>>>;
}

// [A-BOOK-SCHEMA] 定跡手（steps の要素）。
export interface BookStepRecord {
  readonly kind: 'FIXED' | 'DYNAMIC';
  readonly class_id: string | null; // kind == FIXED のとき非 null
  readonly resolver: 'MIRROR_FIRST_SYSTEM' | null; // kind == DYNAMIC のとき非 null
  readonly resolved_by_system: Readonly<Record<string, string | null>> | null;
  readonly can_wait: boolean;
}

// [A-BOOK-SCHEMA] 定跡マスタのレコード。
export interface BookMasterRecord {
  readonly book_id: string; // `B-NN`
  readonly steps: readonly BookStepRecord[];
}

// [M-DATA-ENEMYMASTER]
export interface EnemyMasterRecord {
  readonly enemy_id: string; // 体系は [M-DATA-ENEMYID]
  readonly display_name: string;
  readonly role_name: string | null;
  readonly max_hp: number;
  readonly acts: readonly string[]; // アクションマスタの class_id。順序有意
  readonly ai_profile_id: string | null;
  readonly book_id: string | null; // `B-NN` 形式。省略時は定跡なし
  readonly fixed_cycle: readonly string[] | null; // ai_profile_id が null のときのみ非 null
  readonly audit_exempt: boolean;
}

// [M-DATA-CREATUREMASTER] 召喚によって実体化するクリーチャー1体分の定義データ。
// [M-DATA-CREATUREMASTER] 仮身を結んだ材の区分（[M-UI-HUD]【立ち絵の動き】「仮身の結びとほどけ」）。
export type CreatureMaterial = 'KI' | 'MIASMA' | 'CORPSE' | 'CRYSTAL' | 'CORE' | 'VESSEL';

export interface CreatureMasterRecord {
  readonly creature_id: string; // 体系は [M-DATA-CREATUREID]
  readonly display_name: string;
  readonly material: CreatureMaterial;
  readonly max_hp: number;
  readonly acts: readonly string[]; // 配列インデックス0は隊列交代（単体）で固定する
}

// [M-INHERIT-POOL]［壁割り手段の常設］[M-GUARD-BREAKER] の担当表。order は担当シーンの進行順。
export interface BreakerRecord {
  readonly class_id: string;
  readonly order: number; // 担当シーンの [M-DATA-SCENEMASTER] order
}

// [A-PROFILE-SCHEMA] AIプロファイルマスタのレコード。weight_mult は centi（既定100）、
// action_bonus は評価値と同じ固定小数。既定値と同値のエントリは置かない。
export interface AiProfileRecord {
  readonly profile_id: string; // 体系は [A-PROFILE-ID]
  readonly display_name: string;
  readonly weight_mult: Readonly<Record<string, number>>;
  readonly action_bonus: Readonly<Record<string, number>>;
  readonly dynamic_weight: 'MIRROR_STATS' | null;
}

// [M-DATA-INTERP]［文脈束］
export type ContextBundle = 'ACTION' | 'UNIT' | 'ATTENDANT' | 'ENEMY' | 'PAUSE' | 'SACRIFICE' | 'REFILL' | 'HELP';

// [M-DATA-STRINGMASTER]
export interface StringMasterRecord {
  readonly string_id: string; // STR_ を接頭とする
  readonly text: string; // 補間記法は [M-DATA-INTERP]
  readonly context: readonly ContextBundle[]; // 本文が用いる束のみを列挙する
}

// [M-DATA-HELPMASTER]
export type HelpCategory = 'RESOURCE' | 'STEP' | 'ACTION' | 'PROGRESS' | 'UI';

export interface HelpMasterRecord {
  readonly help_id: string; // HELP_ を接頭とする
  readonly title: string;
  readonly body: string; // 実効値キーを認めない
  readonly unlock_key: string | null; // 語彙は [M-DATA-UNLOCKKEYS]
  readonly category: HelpCategory;
  readonly order: number; // 同一 category 内の並び順
}

// [S-ECHO-SCHEMA] 残響マスタ。trigger_kind は [M-META-ECHO]［トリガー種別と判定タイミング］の種別。
export type EchoTriggerKind = 'A' | 'B' | 'C' | 'D';

export interface EchoMasterRecord {
  readonly echo_id: string; // 体系は [S-ECHO-ID]
  readonly attendant_id: string;
  readonly trigger_kind: EchoTriggerKind;
  readonly trigger_param: string | number | null; // 種別AはシーンID、種別Cは閾値、種別B・Dは Null
  readonly script_id: string | null; // Null は［本文を持たない開示］
}

// [M-DATA-ASSETMASTER]
export type AssetOwnerKind = 'HERO' | 'ATTENDANT' | 'ENEMY' | 'CREATURE' | 'ACTION' | 'SCENE' | 'SCRIPT' | 'GLOBAL';
export type AssetSlot = 'PORTRAIT' | 'STANDING' | 'PLATE' | 'ICON' | 'BACKGROUND' | 'BGM' | 'SE';
export type AssetPose = 'MARTIAL' | 'HEAVY' | 'STANCE' | 'MIND' | 'STAGGER' | 'DOWN' | 'AWAKE';
export type AssetPosePhase = 'STARTUP' | 'CHARGE' | 'SWING' | 'FOLLOW' | 'RETURN' | 'RISE' | 'FALL';
// [M-DATA-AUDIO-CUE]
export type AudioCueKey =
  | 'PULSE'
  | 'INTERMISSION'
  | 'CALM'
  | 'ENSEMBLE'
  | 'ENDING'
  | 'SCRIPT'
  | 'ACTION_TRIGGER'
  | 'HIT'
  | 'MISS'
  | 'UNIT_DESTROY'
  | 'WATCH_PAUSE'
  | 'UI_CONFIRM'
  | 'UI_CANCEL'
  | 'INHERIT'
  | 'SACRIFICE'
  | 'RECRUIT'
  | 'STUN_BREAK'
  | 'VICTORY'
  | 'DEFEAT'
  | 'SWORD_DRAW'
  | 'SWORD_SHEATHE';

export interface AssetMasterRecord {
  readonly asset_id: string; // ASSET_ を接頭とする
  readonly owner_kind: AssetOwnerKind;
  readonly owner_id: string | null; // owner_kind が HERO・GLOBAL のとき Null
  readonly slot: AssetSlot;
  readonly cue: AudioCueKey | null; // slot が BGM・SE のとき非Null
  readonly variant?: string | null; // 同じ所有者・スロットの差分を区別する名（UPPER_SNAKE）。基準の画は Null
  readonly condition?: string | null; // 差分を選ぶ条件式（[S-SCRIPT-CONDITION]）。基準の画は Null
  readonly elsewhere?: boolean; // 戦闘背景と別の場所を描く演出の画（BACKGROUND の差分に限る。[M-UI-SCRIPT]「勝利の後の二人」）
  readonly text_below?: boolean; // 足元の線より上に見せるべき物を描き、本文を下に積んで上を明るく敷く画（BACKGROUND の差分に限る。[M-UI-SCRIPT]「物を見せる背景」）
  readonly pose?: AssetPose | null; // 実行中アクションに応じて示す系統ごとの構えと、スタン中断による硬直のやられ（[M-DATA-ASSETMASTER]［構えの選択］）。従者の供犠の演出で示す目覚めの画（AWAKE。pose_phase は Null）。STANDING に限る
  readonly pose_phase?: AssetPosePhase | null; // 構えの段。pose が系統の構えのとき非Null（STARTUP 構え／CHARGE 溜め／SWING 中割り／FOLLOW 振り抜き／RETURN 戻り）、STAGGER のとき Null（やられの画）・RISE（起き上がりのコマ）、DOWN のとき Null（倒れの画）・FALL（崩れ落ちのコマ）
  readonly frame?: number | null; // コマの順。pose_phase が CHARGE（溜めの段）・SWING（中割り）・RETURN（戻りのコマ）・RISE（起き上がりのコマ）・FALL（崩れ落ちのコマ）のとき1以上、それ以外のとき Null
  readonly path: string;
}

// [S-SCRIPT-TRIGGER] 発火トリガーの語彙。
export type ScriptTrigger =
  | 'SCENE_INTRO'
  | 'SCENE_CLEAR'
  | 'INTERMISSION_ENTER'
  | 'SACRIFICE_CONFIRM'
  | 'SACRIFICE_EXECUTE'
  | 'ACT_TRANSITION'
  | 'SACRAMENT_AWAKEN'
  | 'ENDING'
  | 'EPILOGUE'
  | 'BATTLE_DEFEAT'
  | 'BATTLE_CUE'
  | 'NEWGAME_INTRO';

// [S-SCRIPT-DIRECTIVE] 演出指示の語彙。
export type ScriptDirective =
  | 'WAIT_INPUT'
  | 'FADE_IN'
  | 'FADE_OUT'
  | 'SILENCE'
  | 'PORTRAIT_ROLL'
  | 'BLACKOUT_TO_1_01'
  | 'ACT_TITLE_CARD';

// [S-SCRIPT-SCHEMA]［行（lines の要素）］
export interface ScriptLineRecord {
  readonly speaker: string | null; // Null は地の文
  readonly text: string;
  readonly directives: readonly ScriptDirective[];
  readonly background?: string | null; // BACKGROUND スロットの asset_id。省略した行は直前の背景を保つ
  readonly figures?: readonly string[] | null; // STANDING スロットの asset_id。描き方は [M-UI-SCRIPT]【画面の構成】「立ち絵」
  readonly staged?: readonly StagedFigure[] | null; // 背景の決まった位置に置く人物。描き方は同「場面の人物」
}

// [S-SCRIPT-SCHEMA]「場面の人物」画の下端の中央を置く位置を、背景の画（1280×720）の座標で書く。
export interface StagedFigure {
  readonly asset_id: string;
  readonly x: number;
  readonly y: number;
  readonly brightness?: number; // 画の明るさ（％）。省略時は立ち絵と同じ（[M-UI-SCRIPT]「黒い外套の見え方」）
}

// [S-SCRIPT-SCHEMA] 脚本マスタのレコード。
export interface ScriptMasterRecord {
  readonly script_id: string; // 体系は [S-SCRIPT-ID]
  readonly trigger: ScriptTrigger;
  readonly anchor: string | null; // 型は [S-SCRIPT-TRIGGER] の対応表による
  readonly order: number; // 同一の (trigger, anchor) 内の再生順
  readonly branch_group: string | null;
  readonly condition: string | null; // 文法は [S-SCRIPT-CONDITION]。Null は恒真
  readonly replay_on_rollback: boolean;
  readonly lines: readonly ScriptLineRecord[]; // 空配列を認めない
}
