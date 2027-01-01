// [S-LOOK-PRINCIPLE]【盤面の大きさ】立ち絵の表示の大きさ（ドット）。正本の表は人物の背丈で定める。
//   height：取り込みで、元の立ち絵の不透明な範囲の高さをこの値に縮める（構えの画は元の立ち絵と同じ倍率）。
//           掲げた持ち物・立ち昇る煙が頭より上へ出る画は、生成した画で測った「範囲の高さ ÷ 背丈」を背丈に掛けた値とする。
//   wide：一枚に数人を描く画。幅の上限（art/import.js の POSE_MAX）を当てはめない。
//   body：背丈（省略時は height）。思考中の呼吸で立ち絵を分ける腰の高さ（背丈の下から55%）に用いる。
// 画を作り直したら測り直す。表に無い立ち絵は 64×96 の枠に収める。

export const FIGURE_HEIGHTS = {
  ASSET_HERO_STANDING: { height: 92 },
  ASSET_HERO_STANDING_COAT_ACT2: { height: 92 },
  ASSET_HERO_STANDING_SHEATHED: { height: 92 }, // 剣を納めた姿（[S-LOOK-SEIN]）。art-src/sheathed/ の画を取り込む
  ASSET_HERO_STANDING_COAT_ACT2_SHEATHED: { height: 92 },
  ASSET_HERO_STANDING_COAT_ACT3_SHEATHED: { height: 92 },
  ASSET_RINA_STANDING: { height: 82 },
  ASSET_GARUD_STANDING: { height: 102, body: 96 }, // 肩に担いだ大斧
  ASSET_MIREILLE_STANDING: { height: 86 },
  ASSET_KAI_STANDING: { height: 82 },
  ASSET_SERVIS_STANDING: { height: 84 },
  ASSET_TOTO_STANDING: { height: 68 },
  ASSET_VEIN_STANDING_HOODED_LANTERN: { height: 96 }, // 頭巾の先まで（[S-LOOK-VEIN]）。外套だけを縦に伸ばした art-src/keys/ASSET_VEIN_STANDING_HOODED_LANTERN.fixed.png を取り込む
  ASSET_HERO_STANDING_EMBRACE: { height: 55 }, // 膝をついた高さ（[S-LOOK-SEIN]）
  ASSET_VEIN_STANDING_HOODED_SEATED: { height: 55 }, // 座った高さ（[S-LOOK-VEIN]）
  ASSET_RINA_STANDING_CHILDHOOD: { height: 36 }, // しゃがんだリナの高さ（[S-LOOK-RINA]）
  ASSET_RINA_STANDING_LAID: { height: 17 }, // 横たわった厚み。頭から靴底までが 82 ドットになる（[S-LOOK-RINA]）
  ASSET_GARUD_STANDING_GATE: { height: 96 },
  ASSET_LEF_STANDING_HUMAN: { height: 95 }, // 首から下だけを 1.1 倍にした art-src/keys/ASSET_LEF_STANDING_HUMAN.fixed.png を取り込む（[S-LOOK-ENEMY-1-01]「差分 HUMAN」）
  ASSET_ORBAN_STANDING: { height: 90 }, // 脚本だけに立つ（[S-LOOK-ORBAN]）。首から下を縦に 1.055 倍にした art-src/keys/ASSET_ORBAN_STANDING.fixed.png を取り込む
  ASSET_LEF_STANDING: { height: 84 },
  ASSET_DORN_STANDING: { height: 104, body: 89 }, // 軍旗の穂先。背丈 92 では上限の 104 を越えるため、上限に収める
  ASSET_VOLG_STANDING: { height: 96 },
  ASSET_ISH_STANDING: { height: 92 },
  ASSET_CALVA_STANDING: { height: 91, body: 86 }, // 指先の煙
  ASSET_ASHAL_STANDING: { height: 96, body: 74 }, // 結晶の腕
  ASSET_STITCHED_STANDING: { height: 91, body: 88 }, // 輪郭の煙
  ASSET_LISTENER_STANDING: { height: 56, body: 50 }, // 座った姿。輪郭の煙
  ASSET_ROTTED_FAMILIAR_STANDING: { height: 32 },
  ASSET_SHARD_ARM_STANDING: { height: 60 },
  ASSET_SHARD_ARM_2_STANDING: { height: 70 }, // 結晶の鉤腕（15b）
  ASSET_SHARD_ARM_3_STANDING: { height: 84 },
  // アクト3（docs/asset-brief.md 9）
  ASSET_HERO_STANDING_COAT_ACT3: { height: 92 },
  ASSET_VEIN_STANDING_HOODED_SEATED_BARE: { height: 46 }, // 座った高さ。頭巾の大きさを立ち姿とそろえる
  ASSET_VEIN_STANDING_HOODED_JAR: { height: 96 }, // 頭巾の先まで
  ASSET_JAR_STANDING_ROW: { height: 14 }, // 背に負った壺とそろえる
  ASSET_JAR_STANDING: { height: 14 },
  ASSET_REFUGEE_STANDING_SEATED: { height: 47, wide: true },
  ASSET_REFUGEE_STANDING_QUEUE: { height: 82, wide: true },
  ASSET_BALDES_STANDING: { height: 96 },
  ASSET_YUNA_STANDING: { height: 83 },
  ASSET_ORFE_STANDING: { height: 92 },
  ASSET_SIGURD_STANDING: { height: 99, body: 96 }, // 弓の先
  ASSET_TARGA_STANDING: { height: 96 },
  ASSET_TEODOR_STANDING: { height: 100, body: 96 }, // 杖の輪
  ASSET_MAREN_STANDING: { height: 92 },
  ASSET_ROUD_STANDING: { height: 92 },
  ASSET_ODERIK_STANDING: { height: 96 }, // 冠を含む
  ASSET_ZEFAL_STANDING: { height: 100, body: 86 }, // 司教冠
  ASSET_REFUGEE_STANDING_THIEVES: { height: 69, wide: true },
  ASSET_BALDES_STANDING_LEDGER: { height: 96 },
  ASSET_BALDES_STANDING_LAST: { height: 91 }, // 頭を垂れた高さ
  ASSET_YUNA_STANDING_KNEEL: { height: 48 }, // 片膝をついた高さ
  ASSET_YUNA_STANDING_FALLEN: { height: 17 }, // 横たわった厚み
  ASSET_ORFE_STANDING_FALLEN: { height: 17 },
  ASSET_MARUDIS_STANDING: { height: 92 },
  ASSET_HOLLOW_ARMOR_STANDING: { height: 94, body: 92 }, // 槍の先
  ASSET_ACOLYTE_STANDING: { height: 88 },
  ASSET_BLOOD_SCRIBE_STANDING: { height: 87 }, // 暗い書棚に沈まないよう、明るさを 1.5 倍にした art-src/keys/ASSET_BLOOD_SCRIBE_STANDING.fixed.png を取り込む
  ASSET_STROKE_SHADOW_STANDING: { height: 92 },
  ASSET_ROYAL_GUARD_STANDING: { height: 103, body: 92 }, // 斧槍の先
  ASSET_SAINT_IMAGE_1_STANDING: { height: 95, body: 92 }, // 槍の先
  ASSET_SAINT_IMAGE_2_STANDING: { height: 92 },
};
