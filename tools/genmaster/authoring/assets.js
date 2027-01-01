// [I-PLAN-MASTERGEN]［人が書く入力］表示アセットマスタ（[M-DATA-ASSETMASTER]）。
// 実体は制作せずプレースホルダで全段階を通す（[I-PLAN-ASSETS]）。レコードは本番と同じ形で記述し、
// asset_id・slot・cue の対応を検査対象に置く。範囲は [I-PLAN-MILESTONE]［M4 のマスタ範囲］の敵マスターに合わせる。
// 立ち絵（STANDING）と背景（BACKGROUND）は、審査範囲（[I-PLAN-SUBMISSION]【審査範囲】）の実体を
// 生成AIで制作する（[I-PLAN-ASSETS]【実体の投入】、docs/asset-brief.md）。path は src/ui/public からの相対で実体を指す。

const BASE_ASSETS = [
  // 主人公（owner_kind が HERO のとき owner_id は Null）
  { asset_id: 'ASSET_HERO_PORTRAIT', owner_kind: 'HERO', owner_id: null, slot: 'PORTRAIT', cue: null, path: 'placeholder/portrait/hero' },
  { asset_id: 'ASSET_HERO_PLATE', owner_kind: 'HERO', owner_id: null, slot: 'PLATE', cue: null, path: 'placeholder/plate/hero' },
  // 敵マスター（1-01・1-02）
  { asset_id: 'ASSET_LEF_PORTRAIT', owner_kind: 'ENEMY', owner_id: 'ENEMY_LEF', slot: 'PORTRAIT', cue: null, path: 'placeholder/portrait/lef' },
  { asset_id: 'ASSET_LEF_PLATE', owner_kind: 'ENEMY', owner_id: 'ENEMY_LEF', slot: 'PLATE', cue: null, path: 'placeholder/plate/lef' },
  { asset_id: 'ASSET_DORN_PORTRAIT', owner_kind: 'ENEMY', owner_id: 'ENEMY_DORN', slot: 'PORTRAIT', cue: null, path: 'placeholder/portrait/dorn' },
  { asset_id: 'ASSET_DORN_PLATE', owner_kind: 'ENEMY', owner_id: 'ENEMY_DORN', slot: 'PLATE', cue: null, path: 'placeholder/plate/dorn' },
  // 立ち絵（[S-LOOK-PRINCIPLE] 以下）。主人公の外套の差分は [S-LOOK-SEIN]【外套の差分】の condition で選ぶ。
  { asset_id: 'ASSET_HERO_STANDING', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, path: 'art/standing/hero.png' },
  { asset_id: 'ASSET_HERO_STANDING_COAT_ACT2', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'COAT_ACT2', condition: 'ActNumber == 2', path: 'art/standing/hero-coat-act2.png' },
  // [S-LOOK-SEIN]「差分 SHEATHED」バトルの外で用いる、剣を納めた姿。画面が外套の版の asset_id から引く
  { asset_id: 'ASSET_HERO_STANDING_SHEATHED', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'SHEATHED', path: 'art/standing/hero-sheathed.png' },
  { asset_id: 'ASSET_HERO_STANDING_COAT_ACT2_SHEATHED', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'COAT_ACT2_SHEATHED', path: 'art/standing/hero-coat-act2-sheathed.png' },
  { asset_id: 'ASSET_HERO_STANDING_COAT_ACT3_SHEATHED', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'COAT_ACT3_SHEATHED', path: 'art/standing/hero-coat-act3-sheathed.png' },
  // [S-LOOK-SEIN]「差分 EMBRACE」リナを抱いて膝をつく姿。脚本の staged だけが指す
  { asset_id: 'ASSET_HERO_STANDING_EMBRACE', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'EMBRACE', path: 'art/standing/hero-embrace.png' },
  { asset_id: 'ASSET_RINA_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_01', slot: 'STANDING', cue: null, path: 'art/standing/rina.png' },
  // [S-LOOK-RINA]「CHILDHOOD」・[S-LOOK-RETAINER-02]「差分 GATE」・[S-LOOK-ENEMY-1-01]「差分 HUMAN」残響の記憶の中の人物。脚本の staged だけが指す
  { asset_id: 'ASSET_RINA_STANDING_CHILDHOOD', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_01', slot: 'STANDING', cue: null, variant: 'CHILDHOOD', path: 'art/standing/rina-childhood.png' },
  // [S-LOOK-RINA]「LAID」1-01 で横たえられた姿。脚本の staged が指し、戦闘背景には art/import.js が重ねる
  { asset_id: 'ASSET_RINA_STANDING_LAID', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_01', slot: 'STANDING', cue: null, variant: 'LAID', path: 'art/standing/rina-laid.png' },
  { asset_id: 'ASSET_GARUD_STANDING_GATE', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_02', slot: 'STANDING', cue: null, variant: 'GATE', path: 'art/standing/garud-gate.png' },
  { asset_id: 'ASSET_LEF_STANDING_HUMAN', owner_kind: 'ENEMY', owner_id: 'ENEMY_LEF', slot: 'STANDING', cue: null, variant: 'HUMAN', path: 'art/standing/lef-human.png' },
  { asset_id: 'ASSET_GARUD_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_02', slot: 'STANDING', cue: null, path: 'art/standing/garud.png' },
  { asset_id: 'ASSET_MIREILLE_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_03', slot: 'STANDING', cue: null, path: 'art/standing/mireille.png' },
  { asset_id: 'ASSET_KAI_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_04', slot: 'STANDING', cue: null, path: 'art/standing/kai.png' },
  { asset_id: 'ASSET_SERVIS_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_05', slot: 'STANDING', cue: null, path: 'art/standing/servis.png' },
  { asset_id: 'ASSET_TOTO_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_06', slot: 'STANDING', cue: null, path: 'art/standing/toto.png' },
  { asset_id: 'ASSET_LEF_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_LEF', slot: 'STANDING', cue: null, path: 'art/standing/lef.png' },
  { asset_id: 'ASSET_DORN_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_DORN', slot: 'STANDING', cue: null, path: 'art/standing/dorn.png' },
  { asset_id: 'ASSET_VOLG_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_VOLG', slot: 'STANDING', cue: null, path: 'art/standing/volg.png' },
  { asset_id: 'ASSET_ISH_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_ISH', slot: 'STANDING', cue: null, path: 'art/standing/ish.png' },
  { asset_id: 'ASSET_CALVA_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_CALVA', slot: 'STANDING', cue: null, path: 'art/standing/calva.png' },
  { asset_id: 'ASSET_ASHAL_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_ASHAL', slot: 'STANDING', cue: null, path: 'art/standing/ashal.png' },
  // [S-LOOK-VEIN]「HOODED_LANTERN」1-01 の開幕の脚本だけに描く姿（docs/asset-brief.md 143）。盤面に立たないため構えの画を持たない。
  { asset_id: 'ASSET_VEIN_STANDING_HOODED_LANTERN', owner_kind: 'ENEMY', owner_id: 'ENEMY_VEIN', slot: 'STANDING', cue: null, variant: 'HOODED_LANTERN', path: 'art/standing/vein-hooded-lantern.png' },
  // [S-LOOK-VEIN]「HOODED_SEATED」炉のそばに座る姿。脚本の staged だけが指す
  { asset_id: 'ASSET_VEIN_STANDING_HOODED_SEATED', owner_kind: 'ENEMY', owner_id: 'ENEMY_VEIN', slot: 'STANDING', cue: null, variant: 'HOODED_SEATED', path: 'art/standing/vein-hooded-seated.png' },
  // [S-LOOK-ORBAN] 脚本だけに立つ。盤面に立たないため、構えの画を持たない
  { asset_id: 'ASSET_ORBAN_STANDING', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'ORBAN', path: 'art/standing/orban.png' },
  // アクト3の立ち絵（docs/asset-brief.md 9）。審査範囲の外のため、構えの画は揃うまで基準の画で示す（[I-PLAN-POSES]【盤面の構え】）。
  { asset_id: 'ASSET_HERO_STANDING_COAT_ACT3', owner_kind: 'HERO', owner_id: null, slot: 'STANDING', cue: null, variant: 'COAT_ACT3', condition: 'ActNumber == 3', path: 'art/standing/hero-coat-act3.png' },
  { asset_id: 'ASSET_BALDES_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_07', slot: 'STANDING', cue: null, path: 'art/standing/baldes.png' },
  { asset_id: 'ASSET_YUNA_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_08', slot: 'STANDING', cue: null, path: 'art/standing/yuna.png' },
  { asset_id: 'ASSET_ORFE_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_09', slot: 'STANDING', cue: null, path: 'art/standing/orfe.png' },
  { asset_id: 'ASSET_SIGURD_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_10', slot: 'STANDING', cue: null, path: 'art/standing/sigurd.png' },
  { asset_id: 'ASSET_TARGA_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_TARGA', slot: 'STANDING', cue: null, path: 'art/standing/targa.png' },
  { asset_id: 'ASSET_TEODOR_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_TEODOR', slot: 'STANDING', cue: null, path: 'art/standing/teodor.png' },
  { asset_id: 'ASSET_MAREN_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_MAREN', slot: 'STANDING', cue: null, path: 'art/standing/maren.png' },
  { asset_id: 'ASSET_ROUD_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_ROUD', slot: 'STANDING', cue: null, path: 'art/standing/roud.png' },
  { asset_id: 'ASSET_ODERIK_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_ODERIK', slot: 'STANDING', cue: null, path: 'art/standing/oderik.png' },
  { asset_id: 'ASSET_ZEFAL_STANDING', owner_kind: 'ENEMY', owner_id: 'ENEMY_ZEFAL', slot: 'STANDING', cue: null, path: 'art/standing/zefal.png' },
  // [S-LOOK-VEIN]・[S-BG-SCENE-3-01]「人物の画」3-01 の脚本の staged だけが指す
  { asset_id: 'ASSET_VEIN_STANDING_HOODED_SEATED_BARE', owner_kind: 'ENEMY', owner_id: 'ENEMY_VEIN', slot: 'STANDING', cue: null, variant: 'HOODED_SEATED_BARE', path: 'art/standing/vein-hooded-seated-bare.png' },
  { asset_id: 'ASSET_VEIN_STANDING_HOODED_JAR', owner_kind: 'ENEMY', owner_id: 'ENEMY_VEIN', slot: 'STANDING', cue: null, variant: 'HOODED_JAR', path: 'art/standing/vein-hooded-jar.png' },
  { asset_id: 'ASSET_JAR_STANDING_ROW', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'JAR_ROW', path: 'art/standing/jar-row.png' },
  { asset_id: 'ASSET_JAR_STANDING', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'JAR', path: 'art/standing/jar.png' },
  { asset_id: 'ASSET_REFUGEE_STANDING_SEATED', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'REFUGEE_SEATED', path: 'art/standing/refugee-seated.png' },
  { asset_id: 'ASSET_REFUGEE_STANDING_QUEUE', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'REFUGEE_QUEUE', path: 'art/standing/refugee-queue.png' },
  { asset_id: 'ASSET_REFUGEE_STANDING_THIEVES', owner_kind: 'GLOBAL', owner_id: null, slot: 'STANDING', cue: null, variant: 'REFUGEE_THIEVES', path: 'art/standing/refugee-thieves.png' },
  // [S-LOOK-RETAINER-07]〜[S-LOOK-RETAINER-09]「差分」3-06 の脚本の staged だけが指す
  { asset_id: 'ASSET_BALDES_STANDING_LEDGER', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_07', slot: 'STANDING', cue: null, variant: 'LEDGER', path: 'art/standing/baldes-ledger.png' },
  { asset_id: 'ASSET_BALDES_STANDING_LAST', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_07', slot: 'STANDING', cue: null, variant: 'LAST', path: 'art/standing/baldes-last.png' },
  { asset_id: 'ASSET_YUNA_STANDING_KNEEL', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_08', slot: 'STANDING', cue: null, variant: 'KNEEL', path: 'art/standing/yuna-kneel.png' },
  { asset_id: 'ASSET_YUNA_STANDING_FALLEN', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_08', slot: 'STANDING', cue: null, variant: 'FALLEN', path: 'art/standing/yuna-fallen.png' },
  { asset_id: 'ASSET_ORFE_STANDING_FALLEN', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_09', slot: 'STANDING', cue: null, variant: 'FALLEN', path: 'art/standing/orfe-fallen.png' },
  // [S-LOOK-RETAINER-15] 3-05 では玉座の脇に控える
  { asset_id: 'ASSET_MARUDIS_STANDING', owner_kind: 'ATTENDANT', owner_id: 'ATTENDANT_15', slot: 'STANDING', cue: null, path: 'art/standing/marudis.png' },
  // 仮身（[S-LOOK-SUMMON-ENEMY]）。所有者はクリーチャーマスタ。2-04 の三体は同じ画を用いる。
  { asset_id: 'ASSET_STITCHED_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_STITCHED', slot: 'STANDING', cue: null, path: 'art/standing/stitched.png' },
  { asset_id: 'ASSET_LISTENER_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_LISTENER', slot: 'STANDING', cue: null, path: 'art/standing/listener.png' },
  { asset_id: 'ASSET_ROTTED_FAMILIAR_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_ROTTED_FAMILIAR', slot: 'STANDING', cue: null, path: 'art/standing/rotted-familiar.png' },
  { asset_id: 'ASSET_SHARD_ARM_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_SHARD_ARM_1', slot: 'STANDING', cue: null, path: 'art/standing/shard-arm.png' },
  { asset_id: 'ASSET_SHARD_ARM_2_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_SHARD_ARM_2', slot: 'STANDING', cue: null, path: 'art/standing/shard-arm-2.png' }, // 結晶の鉤腕の画（15b、12-20）
  { asset_id: 'ASSET_SHARD_ARM_3_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_SHARD_ARM_3', slot: 'STANDING', cue: null, path: 'art/standing/shard-arm-3.png' },
  { asset_id: 'ASSET_HOLLOW_ARMOR_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_HOLLOW_ARMOR', slot: 'STANDING', cue: null, path: 'art/standing/hollow-armor.png' },
  { asset_id: 'ASSET_ACOLYTE_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_ACOLYTE', slot: 'STANDING', cue: null, path: 'art/standing/acolyte.png' },
  { asset_id: 'ASSET_BLOOD_SCRIBE_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_BLOOD_SCRIBE', slot: 'STANDING', cue: null, path: 'art/standing/blood-scribe.png' },
  { asset_id: 'ASSET_STROKE_SHADOW_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_STROKE_SHADOW', slot: 'STANDING', cue: null, path: 'art/standing/stroke-shadow.png' },
  { asset_id: 'ASSET_ROYAL_GUARD_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_ROYAL_GUARD', slot: 'STANDING', cue: null, path: 'art/standing/royal-guard.png' },
  { asset_id: 'ASSET_SAINT_IMAGE_1_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_SAINT_IMAGE_1', slot: 'STANDING', cue: null, path: 'art/standing/saint-image-1.png' },
  { asset_id: 'ASSET_SAINT_IMAGE_2_STANDING', owner_kind: 'CREATURE', owner_id: 'CREATURE_SAINT_IMAGE_2', slot: 'STANDING', cue: null, path: 'art/standing/saint-image-2.png' },
  // 背景（[S-BG-PRINCIPLE] 以下）。シーンの戦闘背景は variant を Null とし、演出の画は variant で区別する。
  // elsewhere は、戦闘背景と別の場所を描く画（[M-UI-SCRIPT]「勝利の後の二人」）。
  // text_below は、足元の線より上に見せるべき物を描き、本文を下に積んで上を明るく敷く画（同「物を見せる背景」）。
  { asset_id: 'ASSET_BG_TITLE', owner_kind: 'GLOBAL', owner_id: null, slot: 'BACKGROUND', cue: null, variant: 'TITLE', path: 'art/bg/title.png' },
  { asset_id: 'ASSET_BG_1_01', owner_kind: 'SCENE', owner_id: 'SCENE_1_01', slot: 'BACKGROUND', cue: null, path: 'art/bg/1-01.png' },
  { asset_id: 'ASSET_BG_1_01_OPENING', owner_kind: 'SCENE', owner_id: 'SCENE_1_01', slot: 'BACKGROUND', cue: null, variant: 'OPENING', path: 'art/bg/1-01-opening.png' },
  { asset_id: 'ASSET_BG_1_01_ECHO', owner_kind: 'SCENE', owner_id: 'SCENE_1_01', slot: 'BACKGROUND', cue: null, variant: 'ECHO', elsewhere: true, path: 'art/bg/1-01-echo.png' },
  { asset_id: 'ASSET_BG_1_01_IGNITE', owner_kind: 'SCENE', owner_id: 'SCENE_1_01', slot: 'BACKGROUND', cue: null, variant: 'IGNITE', text_below: true, path: 'art/bg/1-01-ignite.png' },
  { asset_id: 'ASSET_BG_1_02', owner_kind: 'SCENE', owner_id: 'SCENE_1_02', slot: 'BACKGROUND', cue: null, path: 'art/bg/1-02.png' },
  { asset_id: 'ASSET_BG_1_02_HEARTH', owner_kind: 'SCENE', owner_id: 'SCENE_1_02', slot: 'BACKGROUND', cue: null, variant: 'HEARTH', elsewhere: true, path: 'art/bg/1-02-hearth.png' },
  { asset_id: 'ASSET_BG_1_02_GATE', owner_kind: 'SCENE', owner_id: 'SCENE_1_02', slot: 'BACKGROUND', cue: null, variant: 'GATE', elsewhere: true, path: 'art/bg/1-02-gate.png' },
  { asset_id: 'ASSET_BG_1_02_AFTER', owner_kind: 'SCENE', owner_id: 'SCENE_1_02', slot: 'BACKGROUND', cue: null, variant: 'AFTER', elsewhere: true, path: 'art/bg/1-02-after.png' },
  { asset_id: 'ASSET_BG_1_02_PILGRIM', owner_kind: 'SCENE', owner_id: 'SCENE_1_02', slot: 'BACKGROUND', cue: null, variant: 'PILGRIM', elsewhere: true, path: 'art/bg/1-02-pilgrim.png' },
  { asset_id: 'ASSET_BG_2_01', owner_kind: 'SCENE', owner_id: 'SCENE_2_01', slot: 'BACKGROUND', cue: null, path: 'art/bg/2-01.png' },
  { asset_id: 'ASSET_BG_2_01_INN', owner_kind: 'SCENE', owner_id: 'SCENE_2_01', slot: 'BACKGROUND', cue: null, variant: 'INN', elsewhere: true, path: 'art/bg/2-01-inn.png' },
  { asset_id: 'ASSET_BG_2_02', owner_kind: 'SCENE', owner_id: 'SCENE_2_02', slot: 'BACKGROUND', cue: null, path: 'art/bg/2-02.png' },
  { asset_id: 'ASSET_BG_2_03', owner_kind: 'SCENE', owner_id: 'SCENE_2_03', slot: 'BACKGROUND', cue: null, path: 'art/bg/2-03.png' },
  { asset_id: 'ASSET_BG_2_04', owner_kind: 'SCENE', owner_id: 'SCENE_2_04', slot: 'BACKGROUND', cue: null, path: 'art/bg/2-04.png' },
  { asset_id: 'ASSET_BG_2_04_ARCHIVE', owner_kind: 'SCENE', owner_id: 'SCENE_2_04', slot: 'BACKGROUND', cue: null, variant: 'ARCHIVE', elsewhere: true, path: 'art/bg/2-04-archive.png' },
  { asset_id: 'ASSET_BG_2_04_SKETCH', owner_kind: 'SCENE', owner_id: 'SCENE_2_04', slot: 'BACKGROUND', cue: null, variant: 'SKETCH', text_below: true, path: 'art/bg/2-04-sketch.png' },
  { asset_id: 'ASSET_BG_2_04_AFTER', owner_kind: 'SCENE', owner_id: 'SCENE_2_04', slot: 'BACKGROUND', cue: null, variant: 'AFTER', path: 'art/bg/2-04-after.png' },
  { asset_id: 'ASSET_BG_2_04_AFTER_UNKNOWN', owner_kind: 'SCENE', owner_id: 'SCENE_2_04', slot: 'BACKGROUND', cue: null, variant: 'AFTER_UNKNOWN', elsewhere: true, path: 'art/bg/2-04-after-unknown.png' },
  { asset_id: 'ASSET_BG_3_01_HUT', owner_kind: 'SCENE', owner_id: 'SCENE_3_01', slot: 'BACKGROUND', cue: null, variant: 'HUT', elsewhere: true, path: 'art/bg/3-01-hut.png' },
  { asset_id: 'ASSET_BG_3_01_FORK', owner_kind: 'SCENE', owner_id: 'SCENE_3_01', slot: 'BACKGROUND', cue: null, variant: 'FORK', elsewhere: true, path: 'art/bg/3-01-fork.png' },
  { asset_id: 'ASSET_BG_3_01', owner_kind: 'SCENE', owner_id: 'SCENE_3_01', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-01.png' },
  { asset_id: 'ASSET_BG_3_01_INTACT', owner_kind: 'SCENE', owner_id: 'SCENE_3_01', slot: 'BACKGROUND', cue: null, variant: 'INTACT', path: 'art/bg/3-01-intact.png' }, // 砕かれる前。列が並ぶ行に用いる
  { asset_id: 'ASSET_BG_3_01_LEDGER', owner_kind: 'SCENE', owner_id: 'SCENE_3_01', slot: 'BACKGROUND', cue: null, variant: 'LEDGER', text_below: true, path: 'art/bg/3-01-ledger.png' },
  { asset_id: 'ASSET_BG_3_02', owner_kind: 'SCENE', owner_id: 'SCENE_3_02', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-02.png' },
  { asset_id: 'ASSET_BG_3_03', owner_kind: 'SCENE', owner_id: 'SCENE_3_03', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-03.png' },
  { asset_id: 'ASSET_BG_3_03_ECHO', owner_kind: 'SCENE', owner_id: 'SCENE_3_03', slot: 'BACKGROUND', cue: null, variant: 'ECHO', elsewhere: true, text_below: true, path: 'art/bg/3-03-echo.png' },
  { asset_id: 'ASSET_BG_3_04', owner_kind: 'SCENE', owner_id: 'SCENE_3_04', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-04.png' },
  { asset_id: 'ASSET_BG_3_05', owner_kind: 'SCENE', owner_id: 'SCENE_3_05', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-05.png' },
  { asset_id: 'ASSET_BG_3_06', owner_kind: 'SCENE', owner_id: 'SCENE_3_06', slot: 'BACKGROUND', cue: null, path: 'art/bg/3-06.png' },
  { asset_id: 'ASSET_BG_3_06_AFTER', owner_kind: 'SCENE', owner_id: 'SCENE_3_06', slot: 'BACKGROUND', cue: null, variant: 'AFTER', path: 'art/bg/3-06-after.png' },
  // 系統アイコン5種（心気・武技・体勢・召喚・隊列交代）。SVG のシンボル集合1ファイル（src/ui/public/art/icons.svg）を指す。
  { asset_id: 'ASSET_ICON_MIND', owner_kind: 'GLOBAL', owner_id: null, slot: 'ICON', cue: null, variant: 'MIND', path: 'art/icons.svg#mind' },
  { asset_id: 'ASSET_ICON_MARTIAL', owner_kind: 'GLOBAL', owner_id: null, slot: 'ICON', cue: null, variant: 'MARTIAL', path: 'art/icons.svg#martial' },
  { asset_id: 'ASSET_ICON_STANCE', owner_kind: 'GLOBAL', owner_id: null, slot: 'ICON', cue: null, variant: 'STANCE', path: 'art/icons.svg#stance' },
  { asset_id: 'ASSET_ICON_SUMMON', owner_kind: 'GLOBAL', owner_id: null, slot: 'ICON', cue: null, variant: 'SUMMON', path: 'art/icons.svg#summon' },
  { asset_id: 'ASSET_ICON_SWAP', owner_kind: 'GLOBAL', owner_id: null, slot: 'ICON', cue: null, variant: 'SWAP', path: 'art/icons.svg#swap' },
  // BGM（[M-DATA-AUDIO-CUE]【BGM の構成】）。重低音の一打（PULSE）と、状況に応じて重ねる層。バトルは層を
  // 重ねず戦闘の合奏を一打ずつ鳴らす。INTERMISSION・CALM・ENDING・ENSEMBLE は GLOBAL が持つ。
  { asset_id: 'ASSET_BGM_PULSE', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'PULSE', path: 'art/audio/bgm-pulse.mp3' },
  { asset_id: 'ASSET_BGM_CALM', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'CALM', path: 'art/audio/bgm-calm.mp3' },
  // 戦闘の合奏の一打（[M-DATA-AUDIO-CUE]【戦闘の合奏】）。variant で声部を区別する。打弦・弦・鐘は D の一音。
  { asset_id: 'ASSET_BGM_ENSEMBLE_DRUM_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'DRUM_HIGH', path: 'art/audio/bgm-ensemble-drum-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_DRUM_LOW', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'DRUM_LOW', path: 'art/audio/bgm-ensemble-drum-low.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_DRUM_BASS', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'DRUM_BASS', path: 'art/audio/bgm-ensemble-drum-bass.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_TAMBOURINE', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'TAMBOURINE', path: 'art/audio/bgm-ensemble-tambourine.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_RATTLE', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'RATTLE', path: 'art/audio/bgm-ensemble-rattle.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_CLAPPER', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'CLAPPER', path: 'art/audio/bgm-ensemble-clapper.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_HANDBELL', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'HANDBELL', path: 'art/audio/bgm-ensemble-handbell.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_BASS', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'BASS', path: 'art/audio/bgm-ensemble-bass.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_DULCIMER', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'DULCIMER', path: 'art/audio/bgm-ensemble-dulcimer.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_DULCIMER_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'DULCIMER_HIGH', path: 'art/audio/bgm-ensemble-dulcimer-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_SHAWM', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'SHAWM', path: 'art/audio/bgm-ensemble-shawm.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_SHAWM_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'SHAWM_HIGH', path: 'art/audio/bgm-ensemble-shawm-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_TRUMPET', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'TRUMPET', path: 'art/audio/bgm-ensemble-trumpet.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_TRUMPET_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'TRUMPET_HIGH', path: 'art/audio/bgm-ensemble-trumpet-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_RECORDER', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'RECORDER', path: 'art/audio/bgm-ensemble-recorder.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_RECORDER_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'RECORDER_HIGH', path: 'art/audio/bgm-ensemble-recorder-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_ORGAN', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'ORGAN', path: 'art/audio/bgm-ensemble-organ.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_ORGAN_HIGH', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'ORGAN_HIGH', path: 'art/audio/bgm-ensemble-organ-high.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_STRINGS', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'STRINGS', path: 'art/audio/bgm-ensemble-strings.mp3' },
  { asset_id: 'ASSET_BGM_ENSEMBLE_BELL', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENSEMBLE', variant: 'BELL', path: 'art/audio/bgm-ensemble-bell.mp3' },
  { asset_id: 'ASSET_BGM_ENDING', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'ENDING', path: 'art/audio/bgm-ending.mp3' },
  { asset_id: 'ASSET_BGM_INTERMISSION', owner_kind: 'GLOBAL', owner_id: null, slot: 'BGM', cue: 'INTERMISSION', path: 'art/audio/bgm-intermission.mp3' },
  // SE（発火契機ごとに1件）
  { asset_id: 'ASSET_SE_HIT', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'HIT', path: 'art/audio/se-hit.mp3' },
  // [M-DATA-AUDIO-CUE] 根源の手の専用の命中の音（[M-UI-HUD]「根源の手の示し方」）。実体の無い間は ASSET_SE_HIT を鳴らす。
  { asset_id: 'ASSET_SE_HIT_ROOT_COUNTER', owner_kind: 'ACTION', owner_id: 'ACT_ROOT_COUNTER', slot: 'SE', cue: 'HIT', path: 'art/audio/se-hit-root-counter.mp3' },
  { asset_id: 'ASSET_SE_HIT_ROOT_MARTIAL', owner_kind: 'ACTION', owner_id: 'ACT_ROOT_MARTIAL', slot: 'SE', cue: 'HIT', path: 'art/audio/se-hit-root-martial.mp3' },
  // [M-DATA-AUDIO-CUE]「打ち据えない手の音」「砕ける音」。
  { asset_id: 'ASSET_SE_HIT_UNSTRUCK', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'HIT', variant: 'UNSTRUCK', path: 'art/audio/se-hit-unstruck.mp3' },
  { asset_id: 'ASSET_SE_STUN_BREAK', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'STUN_BREAK', path: 'art/audio/se-stun-break.mp3' },
  { asset_id: 'ASSET_SE_MISS', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'MISS', path: 'art/audio/se-miss.mp3' },
  { asset_id: 'ASSET_SE_UNIT_DESTROY', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'UNIT_DESTROY', path: 'art/audio/se-unit-destroy.mp3' },
  { asset_id: 'ASSET_SE_WATCH_PAUSE', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'WATCH_PAUSE', path: 'art/audio/se-watch-pause.mp3' },
  { asset_id: 'ASSET_SE_UI_CONFIRM', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'UI_CONFIRM', path: 'art/audio/se-ui-confirm.mp3' },
  { asset_id: 'ASSET_SE_UI_CANCEL', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'UI_CANCEL', path: 'art/audio/se-ui-cancel.mp3' },
  { asset_id: 'ASSET_SE_INHERIT', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'INHERIT', path: 'art/audio/se-inherit.mp3' },
  { asset_id: 'ASSET_SE_SACRIFICE', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'SACRIFICE', path: 'art/audio/se-sacrifice.mp3' },
  { asset_id: 'ASSET_SE_RECRUIT', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'RECRUIT', path: 'art/audio/se-recruit.mp3' },
  { asset_id: 'ASSET_SE_VICTORY', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'VICTORY', path: 'art/audio/se-victory.mp3' },
  { asset_id: 'ASSET_SE_DEFEAT', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'DEFEAT', path: 'art/audio/se-defeat.mp3' },
  { asset_id: 'ASSET_SE_SWORD_DRAW', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'SWORD_DRAW', path: 'art/audio/se-sword-draw.mp3' },
  { asset_id: 'ASSET_SE_SWORD_SHEATHE', owner_kind: 'GLOBAL', owner_id: null, slot: 'SE', cue: 'SWORD_SHEATHE', path: 'art/audio/se-sword-sheathe.mp3' },
  // アクションの発動時（[M-DATA-AUDIO-CUE] ACTION_TRIGGER）。系統ごとに1件を置き、代表のアクションを所有者とする（src/ui/audio/cues.ts）。
  { asset_id: 'ASSET_SE_ACTION_MIND', owner_kind: 'ACTION', owner_id: 'ACT_MIND_AR3', slot: 'SE', cue: 'ACTION_TRIGGER', path: 'art/audio/se-action-mind.mp3' },
  { asset_id: 'ASSET_SE_ACTION_MARTIAL', owner_kind: 'ACTION', owner_id: 'ACT_SLASH_AR3', slot: 'SE', cue: 'ACTION_TRIGGER', path: 'art/audio/se-action-martial.mp3' },
  { asset_id: 'ASSET_SE_ACTION_STANCE', owner_kind: 'ACTION', owner_id: 'ACT_GUARD_AR3', slot: 'SE', cue: 'ACTION_TRIGGER', path: 'art/audio/se-action-stance.mp3' },
  { asset_id: 'ASSET_SE_ACTION_SUMMON', owner_kind: 'ACTION', owner_id: 'ACT_SUMMON_AR4', slot: 'SE', cue: 'ACTION_TRIGGER', path: 'art/audio/se-action-summon.mp3' },
  { asset_id: 'ASSET_SE_ACTION_SWAP', owner_kind: 'ACTION', owner_id: 'ACT_SWAP_SINGLE', slot: 'SE', cue: 'ACTION_TRIGGER', path: 'art/audio/se-action-swap.mp3' },
];

// 盤面の構え（[S-LOOK-PRINCIPLE]【盤面の構え】・[M-DATA-ASSETMASTER]［構えの選択］）。審査範囲の盤面に立つ姿
// （セイン・敵マスター・仮身）の立ち絵ごとに、系統ごとの構え（STARTUP）と振り抜き（FOLLOW）の画の計6件と、大振りの構えと振り抜き
// （HEAVY。実体の無い姿は武技の画で示す：同「大振り」「画が無い場合」）の2件と、
// スタン中断による硬直に示すやられ（STAGGER、段を持たない）の画1件を置く。セインと敵マスターは、HPが0になってから示す
// 倒れ（DOWN、段を持たない）の画1件も置く（仮身は持たない）。下記 MOTIONS に挙げた構えは、溜め（CHARGE）と中割り（SWING）の画も置く。
// asset_id・variant・path は元の画に構えの名（振り抜きは _FOLLOW も）を添え、condition は元の画のものを引き継ぐ
// （外套の版ごとに構えを持つ）。
const POSES = ['MARTIAL', 'HEAVY', 'STANCE', 'MIND'];
const POSE_PHASES = [
  { phase: 'STARTUP', suffix: '' },
  { phase: 'FOLLOW', suffix: '_FOLLOW' },
];
const POSED_OWNER_KINDS = ['HERO', 'ENEMY', 'CREATURE'];
const DOWN_OWNER_KINDS = ['HERO', 'ENEMY'];
// 溜め（CHARGE）・中割り（SWING）・戻り（RETURN）を持つ構えの画と、溜めの段の数・中割りのコマの数・戻りのコマの数（ret。省略は0）。
// いずれも任意であり、ここに挙げた構えだけが持つ。asset_id・variant・path は構えの画に _CHARGE_<段>・_SWING_<順>・_RETURN_<順> を
// 添える（art/import.js が取り込み元の GIF から作る）。
const MOTIONS = {
  ASSET_HERO_STANDING_MARTIAL: { charge: 3, swing: 3, ret: 22 }, // 切り上げの振りの GIF と、振り抜きから前で下ろして戻る戻りの GIF（12-14）
  ASSET_HERO_STANDING_STANCE: { charge: 6, swing: 7, ret: 20 }, // 受けへまっすぐ入る振り（溜めで刃を起こし、振りで垂らす）と顔を隠す受けの戻りの GIF（12-15）
  ASSET_HERO_STANDING_MIND: { charge: 9, swing: 9, ret: 26 },
  ASSET_HERO_STANDING_HEAVY: { charge: 10, swing: 6 }, // 頭上の弧の振りの GIF 1本から作る（12-12）。大振りは硬直を持たないため、戻りのコマを持たない
  ASSET_HERO_STANDING_COAT_ACT2_HEAVY: { charge: 10, swing: 4 }, // 外套の差分の頭上の弧の振りの GIF 1本（4本目）から作る（12-16）。ランタンの手が空に描かれた2コマは用いない（12-23）
  ASSET_HERO_STANDING_COAT_ACT2_MARTIAL: { charge: 4, swing: 3, ret: 29 },
  ASSET_HERO_STANDING_COAT_ACT2_STANCE: { charge: 12, swing: 6, ret: 29 },
  ASSET_HERO_STANDING_COAT_ACT2_MIND: { charge: 10, swing: 11, ret: 27 },
  ASSET_LEF_STANDING_MARTIAL: { charge: 7, swing: 3, ret: 28 }, // 切り上げの振り（鉤の爪を後上へ掲げる。12-15）と戻りの GIF（12-14）
  ASSET_LEF_STANDING_HEAVY: { charge: 9, swing: 3 }, // 頭上の弧の振りの GIF 1本から作る（12-15）。構えは両腕を肩の上へ担いだコマ
  ASSET_LEF_STANDING_STANCE: { charge: 12, swing: 10, ret: 27 },
  ASSET_LEF_STANDING_MIND: { charge: 15, swing: 10, ret: 23 }, // 戻りは、灯の炎が崩れた2コマを用いない（12-23）
  ASSET_DORN_STANDING_MARTIAL: { charge: 11, swing: 3, ret: 29 }, // 切り上げの振りと戻りの GIF（12-14）
  ASSET_DORN_STANDING_HEAVY: { charge: 10, swing: 5 }, // 頭上の弧の振りの GIF 1本から作る（12-14）。止めでは竿を前へ傾ける
  ASSET_DORN_STANDING_STANCE: { charge: 7, swing: 6, ret: 28 }, // 受けへ入る振り（溜めで手を胸へ上げ、振りで顔の前へ上げて刃を垂らす）と戻りの GIF（12-16）
  ASSET_DORN_STANDING_MIND: { charge: 17, swing: 9, ret: 28 },
  ASSET_VOLG_STANDING_MARTIAL: { charge: 10, swing: 3, ret: 24 }, // 切り上げの振りと戻りの GIF（12-15）。止めは戻りの途中の少し上向きの姿とする（12-26）
  ASSET_VOLG_STANDING_HEAVY: { charge: 10, swing: 5 }, // 頭上の弧の振りの GIF 1本から作る（12-15）。構えは肩越しに振りかぶったコマ
  ASSET_VOLG_STANDING_STANCE: { charge: 13, swing: 6, ret: 26 },
  ASSET_VOLG_STANDING_MIND: { charge: 8, swing: 16, ret: 23 },
  ASSET_STITCHED_STANDING_MARTIAL: { charge: 7, swing: 4, ret: 29 }, // 引いた拳を前へ、少し上向きに打ち抜く振りと戻りの GIF（12-26）
  ASSET_STITCHED_STANDING_HEAVY: { charge: 6, swing: 5 }, // 頭上の弧の振りの GIF 1本から作る（12-16）。構えは握り合わせた両腕を後ろ低くへ引いたコマ
  ASSET_STITCHED_STANDING_STANCE: { charge: 14, swing: 4, ret: 27 },
  ASSET_STITCHED_STANDING_MIND: { charge: 16, swing: 11, ret: 27 },
  ASSET_ISH_STANDING_MARTIAL: { charge: 10, swing: 3, ret: 28 }, // 下からの切り上げの振りと、その振り抜きからの戻りの GIF（12-18）
  ASSET_ISH_STANDING_HEAVY: { charge: 10, swing: 5 }, // 楽器を肩に担いで溜め、振り下ろし始めに両手で棹を握って叩きつける振りの GIF 1本から、桃色の弧を塗り消して作る（12-18）
  ASSET_ISH_STANDING_STANCE: { charge: 8, swing: 6, ret: 22 }, // 受けへまっすぐ入る振りと顔を隠す受けの戻りの GIF（(d)、12-17）
  ASSET_ISH_STANDING_MIND: { charge: 11, swing: 15, ret: 20 },
  ASSET_LISTENER_STANDING_MARTIAL: { charge: 10, swing: 3, ret: 20 }, // 下からの切り上げの振りの GIF と、その振り抜きから戻る GIF（12-18）
  ASSET_LISTENER_STANDING_HEAVY: { charge: 10, swing: 4 }, // 袖を頭上へ振りかぶって溜め、前の地面へ叩きつける。溜めと振り始めは4本目、振り下ろしは3本目の GIF から取り、1本につないだ複製で作る（12-23）
  ASSET_LISTENER_STANDING_STANCE: { charge: 13, swing: 7, ret: 14 },
  ASSET_LISTENER_STANDING_MIND: { charge: 12, swing: 9, ret: 16 },
  ASSET_CALVA_STANDING_MARTIAL: { charge: 7, swing: 4, ret: 29 }, // 霧をまとった手を前へ、少し上向きに突き出す振りと戻りの GIF（12-26）
  ASSET_CALVA_STANDING_HEAVY: { charge: 10, swing: 5 }, // 霧を足元に溜めて屈み、腕を後ろ上へ掲げて黒い霧の弧ごと前の地面へ叩きつける振りの GIF 1本から作る（12-19）
  ASSET_CALVA_STANDING_STANCE: { charge: 11, swing: 16, ret: 27 },
  ASSET_CALVA_STANDING_MIND: { charge: 14, swing: 10, ret: 23 },
  ASSET_ASHAL_STANDING_MARTIAL: { charge: 10, swing: 5, ret: 29 }, // 下からの切り上げ（手前の結晶の腕一本）の振りと、その振り抜きからの戻りの GIF（12-20）
  ASSET_ASHAL_STANDING_HEAVY: { charge: 10, swing: 5 }, // 背中の結晶の腕二本を拳にして後ろへ引き絞り、頭上を越えて前の地面へ叩きつける振りの GIF 1本から、叩きつけた後の土ぼこりと弧の残りを塗り消して作る（12-20）
  ASSET_SHARD_ARM_STANDING_HEAVY: { charge: 10, swing: 4 }, // 拳を肘の上へ振りかぶり、左の地面へ叩きつける振りの GIF 1本から作る（12-20）
  ASSET_ASHAL_STANDING_STANCE: { charge: 8, swing: 10, ret: 21 },
  ASSET_ASHAL_STANDING_MIND: { charge: 9, swing: 7, ret: 3 },
  ASSET_ROTTED_FAMILIAR_STANDING_MARTIAL: { charge: 10, swing: 4, ret: 28 }, // 低く沈んでから前上へ跳ね上げる下からの切り上げの振りの GIF（白い弧、12-19）。戻りは前足をその場で下ろす GIF から作り直した（12-20）
  ASSET_ROTTED_FAMILIAR_STANDING_STANCE: { charge: 12, swing: 10, ret: 22 },
  ASSET_ROTTED_FAMILIAR_STANDING_MIND: { charge: 10, swing: 12, ret: 23 },
  ASSET_SHARD_ARM_STANDING_MARTIAL: { charge: 10, swing: 5, ret: 28 }, // 下からの切り上げの振りの GIF（t15 の4本目、12-20）と、その振り抜きからの戻り（r15）。戻りは振り抜きが変わったため作り直す
  ASSET_SHARD_ARM_2_STANDING_MARTIAL: { charge: 10, swing: 4, ret: 27 }, // 前腕を右下へ折り返した構えから左へすくい上げる振りの GIF（t15b の短い依頼文の1本目）と、その戻り（r15b、12-20）
  ASSET_SHARD_ARM_STANDING_STANCE: { charge: 15, swing: 8, ret: 20 },
  ASSET_SHARD_ARM_2_STANDING_STANCE: { charge: 15, swing: 6, ret: 28 }, // 前腕を寝かせて鉤を真上へ立てる振り（s15b）と戻り（sr15b、12-20）
  ASSET_SHARD_ARM_STANDING_MIND: { charge: 10, swing: 13, ret: 27 },
  ASSET_SHARD_ARM_3_STANDING_MARTIAL: { charge: 10, swing: 5, ret: 28 }, // 手首を右へ折った構えから、前腕を根元から左へ倒しつつ爪で掻き上げる振りの GIF（t15a の2本目、12-20）。戻りは振り抜きが変わったため作り直す
  ASSET_SHARD_ARM_3_STANDING_STANCE: { charge: 8, swing: 9, ret: 28 },
  ASSET_SHARD_ARM_3_STANDING_MIND: { charge: 10, swing: 9, ret: 28 },
  ASSET_SHARD_ARM_2_STANDING_MIND: { charge: 10, swing: 10, ret: 28 }, // 鉤を輪に巻いて紫の光を溜める振り（k15b の2本目）と戻り（kr15b の2本目、12-20）
  ASSET_SHARD_ARM_2_STANDING_HEAVY: { charge: 10, swing: 3 }, // 真上へ振りかぶって鉤を左の地面へ突き立てる振りの GIF（139b、12-20）
  ASSET_TARGA_STANDING_MARTIAL: { charge: 9, swing: 5, ret: 28 }, // 後ろ低くへ引いた大槌を、少し上向きに前へ振り抜く振りの GIF（12-26。柄が崩れた1コマは用いない）と、その振り抜きからの戻りの GIF（12-31）
  ASSET_TARGA_STANDING_STANCE: { charge: 9, swing: 7, ret: 23 }, // 大槌の柄を胸の前へ引き寄せ、額の前へ横たえて受ける振りの GIF と、その受けからの戻りの GIF（12-31）。大きさや向きの崩れた大槌の頭は、武技の戻りの GIF の頭に置き換えた
  ASSET_TARGA_STANDING_MIND: { charge: 8, swing: 9, ret: 19 }, // 大槌を地面に着けて柄を片手で支え、拳を胸に当ててうつむき、顔を上げて手のひらを掲げる振りの GIF（12-31）。短くなった柄と太くなった頭は直した。その放ちからの戻りの GIF（12-31。手が柄を離れて宙へ伸びる4コマは用いない）
  ASSET_TARGA_STANDING_HEAVY: { charge: 9, swing: 4 }, // 大槌を頭の後ろへ担ぎ上げ、前の地面へ叩きつける大振りの GIF（12-31）。大きくなった頭と短くなった柄は直し、描き込まれた白い弧と土ぼこりは消した
  ASSET_HOLLOW_ARMOR_STANDING_MARTIAL: { charge: 10, swing: 6, ret: 20 },
  ASSET_HOLLOW_ARMOR_STANDING_STANCE: { charge: 7, swing: 4, ret: 17 },
  ASSET_HOLLOW_ARMOR_STANDING_MIND: { charge: 11, swing: 5, ret: 18 },
  ASSET_HOLLOW_ARMOR_STANDING_HEAVY: { charge: 9, swing: 6 },
  ASSET_TEODOR_STANDING_MARTIAL: { charge: 7, swing: 6, ret: 22 },
  ASSET_TEODOR_STANDING_STANCE: { charge: 7, swing: 6, ret: 19 },
  ASSET_TEODOR_STANDING_MIND: { charge: 9, swing: 7, ret: 21 },
  ASSET_TEODOR_STANDING_HEAVY: { charge: 9, swing: 6 },
  ASSET_ACOLYTE_STANDING_MARTIAL: { charge: 7, swing: 6, ret: 19 },
  ASSET_ACOLYTE_STANDING_STANCE: { charge: 11, swing: 5, ret: 24 },
  ASSET_ACOLYTE_STANDING_MIND: { charge: 11, swing: 6, ret: 14 },
  ASSET_ACOLYTE_STANDING_HEAVY: { charge: 8, swing: 5 },
  ASSET_MAREN_STANDING_MARTIAL: { charge: 6, swing: 5, ret: 21 },
  ASSET_MAREN_STANDING_STANCE: { charge: 7, swing: 6, ret: 15 },
  ASSET_MAREN_STANDING_MIND: { charge: 10, swing: 6, ret: 18 },
  ASSET_MAREN_STANDING_HEAVY: { charge: 9, swing: 7 },
  ASSET_BLOOD_SCRIBE_STANDING_MARTIAL: { charge: 6, swing: 5, ret: 19 },
  ASSET_BLOOD_SCRIBE_STANDING_STANCE: { charge: 10, swing: 5, ret: 19 },
  ASSET_BLOOD_SCRIBE_STANDING_MIND: { charge: 9, swing: 8, ret: 19 },
  ASSET_BLOOD_SCRIBE_STANDING_HEAVY: { charge: 8, swing: 6 },
  ASSET_ROUD_STANDING_MARTIAL: { charge: 10, swing: 5, ret: 13 },
  ASSET_ROUD_STANDING_STANCE: { charge: 7, swing: 5, ret: 19 },
  ASSET_ROUD_STANDING_MIND: { charge: 7, swing: 10, ret: 18 },
  ASSET_ROUD_STANDING_HEAVY: { charge: 6, swing: 6 },
  ASSET_STROKE_SHADOW_STANDING_MARTIAL: { charge: 9, swing: 5, ret: 22 },
  ASSET_STROKE_SHADOW_STANDING_STANCE: { charge: 7, swing: 8, ret: 24 },
  ASSET_STROKE_SHADOW_STANDING_MIND: { charge: 7, swing: 10, ret: 20 },
  ASSET_STROKE_SHADOW_STANDING_HEAVY: { charge: 9, swing: 6 },
  ASSET_ODERIK_STANDING_MARTIAL: { charge: 9, swing: 5, ret: 19 },
  ASSET_ODERIK_STANDING_STANCE: { charge: 8, swing: 6, ret: 23 },
  ASSET_ODERIK_STANDING_MIND: { charge: 7, swing: 10, ret: 14 },
  ASSET_ODERIK_STANDING_HEAVY: { charge: 9, swing: 5 },
  ASSET_ROYAL_GUARD_STANDING_MARTIAL: { charge: 7, swing: 5, ret: 24 },
  ASSET_ROYAL_GUARD_STANDING_STANCE: { charge: 10, swing: 6, ret: 21 },
  ASSET_ROYAL_GUARD_STANDING_MIND: { charge: 12, swing: 8, ret: 17 },
  ASSET_ROYAL_GUARD_STANDING_HEAVY: { charge: 7, swing: 5 },
  ASSET_ZEFAL_STANDING_MARTIAL: { charge: 6, swing: 6, ret: 21 },
  ASSET_ZEFAL_STANDING_STANCE: { charge: 8, swing: 6, ret: 20 },
  ASSET_ZEFAL_STANDING_MIND: { charge: 7, swing: 11, ret: 9 },
  ASSET_ZEFAL_STANDING_HEAVY: { charge: 9, swing: 5 },
  ASSET_SAINT_IMAGE_1_STANDING_MARTIAL: { charge: 7, swing: 5, ret: 18 },
  ASSET_SAINT_IMAGE_1_STANDING_STANCE: { charge: 9, swing: 6, ret: 21 },
  ASSET_SAINT_IMAGE_1_STANDING_MIND: { charge: 7, swing: 9, ret: 20 },
  ASSET_SAINT_IMAGE_1_STANDING_HEAVY: { charge: 11, swing: 6 },
  ASSET_SAINT_IMAGE_2_STANDING_MARTIAL: { charge: 8, swing: 5, ret: 23 },
  ASSET_SAINT_IMAGE_2_STANDING_STANCE: { charge: 9, swing: 6, ret: 20 },
  ASSET_SAINT_IMAGE_2_STANDING_MIND: { charge: 9, swing: 6, ret: 17 },
  ASSET_SAINT_IMAGE_2_STANDING_HEAVY: { charge: 14, swing: 6 },
  ASSET_HERO_STANDING_COAT_ACT3_MARTIAL: { charge: 6, swing: 6, ret: 24 },
  ASSET_HERO_STANDING_COAT_ACT3_STANCE: { charge: 11, swing: 6, ret: 23 },
  ASSET_HERO_STANDING_COAT_ACT3_MIND: { charge: 9, swing: 7, ret: 20 },
  ASSET_HERO_STANDING_COAT_ACT3_HEAVY: { charge: 11, swing: 6 },
};

// やられの動き（起き上がりのコマ RISE）を持つ元の立ち絵と、そのコマの数。任意であり、ここに挙げた立ち絵だけが持つ。
// asset_id・variant・path はやられの画に _RISE_<順> を添える（art/import.js が取り込み元の <立ち絵のID>_STAGGER.gif から作る）。
const STAGGER_MOTIONS = {
  ASSET_HERO_STANDING: { rise: 22 },
  ASSET_HERO_STANDING_COAT_ACT2: { rise: 22 },
  ASSET_LEF_STANDING: { rise: 20 },
  ASSET_DORN_STANDING: { rise: 27 },
  ASSET_VOLG_STANDING: { rise: 24 },
  ASSET_ISH_STANDING: { rise: 19 },
  ASSET_STITCHED_STANDING: { rise: 14 },
  ASSET_LISTENER_STANDING: { rise: 16 },
  ASSET_CALVA_STANDING: { rise: 16 },
  ASSET_ASHAL_STANDING: { rise: 22 },
  ASSET_ROTTED_FAMILIAR_STANDING: { rise: 11 },
  ASSET_SHARD_ARM_STANDING: { rise: 24 },
  ASSET_SHARD_ARM_2_STANDING: { rise: 24 }, // 鉤が砕けた姿から生え直すやられの GIF（119b、12-20）
  ASSET_SHARD_ARM_3_STANDING: { rise: 26 },
  ASSET_TARGA_STANDING: { rise: 16 }, // 立ち絵から後ろへのけぞる GIF を逆順に用いる（12-31）。描き込まれた閃光と火花は消した
  ASSET_HOLLOW_ARMOR_STANDING: { rise: 16 },
  ASSET_TEODOR_STANDING: { rise: 12 }, // 立ち絵から後ろへのけぞる GIF を逆順に用いる（01-01）
  ASSET_ACOLYTE_STANDING: { rise: 14 },
  ASSET_MAREN_STANDING: { rise: 11 },
  ASSET_BLOOD_SCRIBE_STANDING: { rise: 13 },
  ASSET_ROUD_STANDING: { rise: 19 },
  ASSET_STROKE_SHADOW_STANDING: { rise: 17 },
  ASSET_ODERIK_STANDING: { rise: 19 },
  ASSET_ROYAL_GUARD_STANDING: { rise: 13 }, // 立ち絵から後ろへのけぞる GIF を逆順に用いる（01-01）
  ASSET_ZEFAL_STANDING: { rise: 15 },
  ASSET_SAINT_IMAGE_1_STANDING: { rise: 11 }, // 立ち絵から後ろへのけぞる GIF を逆順に用いる（01-01）
  ASSET_SAINT_IMAGE_2_STANDING: { rise: 14 },
  ASSET_HERO_STANDING_COAT_ACT3: { rise: 17 },
};

// 崩れ落ち（FALL）を持つ元の立ち絵と、そのコマの数。任意であり、ここに挙げた立ち絵だけが持つ（倒れの画を持つセインと敵マスターに限る）。
// asset_id・variant・path は倒れの画に _FALL_<順> を添える（art/import.js が取り込み元の <立ち絵のID>_DOWN_FALL.gif から作る）。
const DOWN_MOTIONS = { ASSET_TARGA_STANDING: { fall: 20 }, ASSET_HERO_STANDING: { fall: 23 }, ASSET_HERO_STANDING_COAT_ACT2: { fall: 24 }, ASSET_LEF_STANDING: { fall: 17 }, ASSET_DORN_STANDING: { fall: 23 }, ASSET_VOLG_STANDING: { fall: 22 }, ASSET_ISH_STANDING: { fall: 22 }, ASSET_CALVA_STANDING: { fall: 18 }, ASSET_ASHAL_STANDING: { fall: 24 }, ASSET_HERO_STANDING_COAT_ACT3: { fall: 21 }, ASSET_TEODOR_STANDING: { fall: 15 }, ASSET_MAREN_STANDING: { fall: 18 }, ASSET_ROUD_STANDING: { fall: 21 }, ASSET_ODERIK_STANDING: { fall: 18 }, ASSET_ZEFAL_STANDING: { fall: 17 } };

// 脚本の提示だけに描く立ち絵（[M-UI-SCRIPT]【画面の構成】「立ち絵」）。盤面に立たないため構えの画を展開しない。
const SCRIPT_ONLY = ['ASSET_HERO_STANDING_SHEATHED', 'ASSET_HERO_STANDING_COAT_ACT2_SHEATHED', 'ASSET_HERO_STANDING_COAT_ACT3_SHEATHED', 'ASSET_VEIN_STANDING_HOODED_LANTERN', 'ASSET_VEIN_STANDING_HOODED_SEATED', 'ASSET_VEIN_STANDING_HOODED_SEATED_BARE', 'ASSET_VEIN_STANDING_HOODED_JAR', 'ASSET_HERO_STANDING_EMBRACE', 'ASSET_RINA_STANDING_CHILDHOOD', 'ASSET_RINA_STANDING_LAID', 'ASSET_GARUD_STANDING_GATE', 'ASSET_LEF_STANDING_HUMAN', 'ASSET_BALDES_STANDING_LEDGER', 'ASSET_BALDES_STANDING_LAST', 'ASSET_YUNA_STANDING_KNEEL', 'ASSET_YUNA_STANDING_FALLEN', 'ASSET_ORFE_STANDING_FALLEN'];

function poseRecord(base, pose, phase, name) {
  return {
    ...base,
    asset_id: `${base.asset_id}_${name}`,
    variant: base.variant === undefined ? name : `${base.variant}_${name}`,
    pose,
    pose_phase: phase,
    path: base.path.replace(/\.png$/, `-${name.toLowerCase().replace(/_/g, '-')}.png`),
  };
}

function motionRecords(base, pose) {
  const motion = MOTIONS[`${base.asset_id}_${pose}`];
  if (motion === undefined) {
    return [];
  }
  return [
    ...Array.from({ length: motion.charge }, (_, i) => ({ ...poseRecord(base, pose, 'CHARGE', `${pose}_CHARGE_${i + 1}`), frame: i + 1 })),
    ...Array.from({ length: motion.swing }, (_, i) => ({ ...poseRecord(base, pose, 'SWING', `${pose}_SWING_${i + 1}`), frame: i + 1 })),
    ...Array.from({ length: motion.ret ?? 0 }, (_, i) => ({ ...poseRecord(base, pose, 'RETURN', `${pose}_RETURN_${i + 1}`), frame: i + 1 })),
  ];
}

function staggerRecords(base) {
  const motion = STAGGER_MOTIONS[base.asset_id];
  if (motion === undefined) {
    return [];
  }
  return [
    ...Array.from({ length: motion.rise }, (_, i) => ({ ...poseRecord(base, 'STAGGER', 'RISE', `STAGGER_RISE_${i + 1}`), frame: i + 1 })),
  ];
}

function downRecords(base) {
  if (!DOWN_OWNER_KINDS.includes(base.owner_kind)) {
    return [];
  }
  const motion = DOWN_MOTIONS[base.asset_id];
  return [
    poseRecord(base, 'DOWN', null, 'DOWN'),
    ...Array.from({ length: motion?.fall ?? 0 }, (_, i) => ({ ...poseRecord(base, 'DOWN', 'FALL', `DOWN_FALL_${i + 1}`), frame: i + 1 })),
  ];
}

function poseRecords(base) {
  return [
    ...POSES.flatMap((pose) => [
      ...POSE_PHASES.map(({ phase, suffix }) => poseRecord(base, pose, phase, `${pose}${suffix}`)),
      ...motionRecords(base, pose),
    ]),
    poseRecord(base, 'STAGGER', null, 'STAGGER'),
    ...staggerRecords(base),
    ...downRecords(base),
  ];
}

// [S-LOOK-SEIN]「差分 SHEATHED」「抜刀と納刀」抜刀のコマを持つ外套の版と、そのコマの数。任意であり、画面が asset_id の _DRAW_<順> で引く
// （art/import.js が取り込み元の <立ち絵のID>_DRAW.gif から作る）。盤面の画の選択に現れないよう、condition は持たせない。
const DRAW_MOTIONS = { ASSET_HERO_STANDING: 16, ASSET_HERO_STANDING_COAT_ACT2: 16, ASSET_HERO_STANDING_COAT_ACT3: 16 };

function drawRecords(base) {
  return Array.from({ length: DRAW_MOTIONS[base.asset_id] ?? 0 }, (_, i) => {
    const record = poseRecord(base, null, null, `DRAW_${i + 1}`);
    delete record.condition;
    return record;
  });
}

export const ASSETS = [
  ...BASE_ASSETS,
  ...BASE_ASSETS.flatMap(drawRecords),
  ...BASE_ASSETS.filter((record) => record.slot === 'STANDING' && POSED_OWNER_KINDS.includes(record.owner_kind) && !SCRIPT_ONLY.includes(record.asset_id)).flatMap(poseRecords),
  // [M-DATA-ASSETMASTER]【構えの選択】「目覚めの画」従者の立ち絵ごとに1枚。実体の無い従者は元の立ち絵を用いる。
  ...BASE_ASSETS.filter((record) => record.slot === 'STANDING' && record.owner_kind === 'ATTENDANT' && !SCRIPT_ONLY.includes(record.asset_id)).map((base) => poseRecord(base, 'AWAKE', null, 'AWAKE')),
];
