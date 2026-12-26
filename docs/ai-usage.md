# 生成AIの使用の記録

[I-PLAN-SUBMISSION]【AIの使用の開示】に従い、応募時に開示するため、生成AIの使用を成果物の種類ごとに記録する。合本には含めない。

記録の開始：2026-10-19

## コード・テスト・ツール

| 項目 | 内容 |
| :---- | :---- |
| 使用したツール | Claude Code（Anthropic） |
| 使用したモデル | Claude Opus 5、Claude Opus 5.5、Claude Sonnet 5 |
| 期間 | 2026-09-13（最初のコミット）から継続中 |
| 個々の変更の辿り方 | コミットの `Co-Authored-By` 行 |

2026-12-08 時点の集計（全913コミット。括弧内はそのうち `docs:` コミット）：

| `Co-Authored-By` | コミット数 |
| :---- | ----: |
| Claude Opus 5 | 160（38） |
| Claude Opus 5.5 | 356（23） |
| Claude Sonnet 5 | 8（0） |
| なし | 389（376） |

2026-10-19 時点の集計（全361コミット）は、Claude Opus 5 が 160、Claude Opus 5.5 が 59、Claude Sonnet 5 が 8、なしが 134 だった。

`Co-Authored-By` 行を持たないコミットのうち、`docs:` コミットは人が行ったものである。生成AIが起草した合本の変更を人が確かめてコミットしたものを含むため、下記「設計文書」で別に扱う。

## 設計文書

| 項目 | 内容 |
| :---- | :---- |
| 対象 | `docs/終焉燈.md` |
| 使用したツール・モデル | 最初の起草は Claude（Anthropic）と Gemini（Google）。モデルとバージョンは未確認。2026-10-19 以降は Claude Code（モデルは各コミットの `Co-Authored-By` 行） |
| 生成AIによる起草を含む `docs:` コミット | 2026-10-19 以降の `docs: [I-PLAN-MILESTONE]…` ほか、Claude Code の会話で起草したもの。以後、該当するコミットを本表に追記する |

## 文言・解説・脚本

| レコード群 | 執筆の手段 | 使用したツール・モデル | 備考 |
| :---- | :---- | :---- | :---- |
| 脚本：アクト1・2（`tools/genmaster/authoring/scripts-acts-1-2.js`） | 生成AIが合本の散文を `lines` へ書き起こした。〈目覚め〉の台詞は合本の本文をそのまま用いた。2026-12-23 に、作者が示した文体の方針に沿って、生成AIが地の文を書き直し、台詞6か所を改めた | Claude Code（Claude Opus 5.5、書き直しは Claude Opus 5.6） | 残響 `SCRIPT_ECHO_01`・`SCRIPT_ECHO_02` は、合本の要約から台詞と地の文を生成AIが新たに書いた |
| 脚本：アクト3（`tools/genmaster/authoring/scripts-act-3.js`。2026-12-25 の時点で 3-01〜3-06 と従者03の残響） | 生成AIが合本の散文を `lines` へ書き起こした。合本に台詞の無い箇所（3-01 の撃破後のバルデスとユナ、3-02 の全台詞、3-04 の開幕の台詞、3-06 のオルフェの一言）は、台詞を生成AIが新たに書いた | Claude Code（Claude Opus 5.6） | |
| 脚本：アクト表題カード | 合本の確定文字列をそのまま用いた | ─ | |
| 文言マスタ（`tools/genmaster/authoring/strings.js`） | 生成AIが全件を執筆した。監視条件ラベル「中断なし」など、合本が本文を定めるものはその文字列を用いた | Claude Code（Claude Opus 5.5） | |
| アクションの効果説明（`tools/genmaster/authoring/action-descriptions.js`） | 生成AIが合本の基準式と各アクションのパラメータから執筆した。審査範囲に現れるものを先に書き、334件中304件 | Claude Code（Claude Opus 5.5） | 表示名は合本と生成器の入力のものを用いた |
| 解説マスタ（`tools/genmaster/authoring/helps.js`） | 生成AIが合本の機構の定義から全件を執筆した。機構キーを持つ11件の表題は合本の表の文字列を用いた | Claude Code（Claude Opus 5.5） | |

## 表示アセット・音声

制作したものから `asset_id` ごとに、制作の手段（手作業・生成AI・素材集）、使用したツール、利用規約上の権利の根拠を記録する。

| `asset_id` | 制作の手段 | 使用したツール | 権利の根拠 |
| :---- | :---- | :---- | :---- |
| `ASSET_BGM_PULSE` | 生成AI（`docs/audio-brief.md` のプロンプト） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_CALM` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_INTERMISSION` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_DRUM_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_DRUM_LOW` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_DRUM_BASS` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_TAMBOURINE` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_RATTLE` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_CLAPPER` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_HANDBELL` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_BASS` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_DULCIMER` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_DULCIMER_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_SHAWM` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_SHAWM_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_TRUMPET` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_TRUMPET_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_RECORDER` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_RECORDER_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_ORGAN` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_ORGAN_HIGH` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_STRINGS` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_BGM_ENSEMBLE_BELL` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_HIT` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_MISS` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_UNIT_DESTROY` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_WATCH_PAUSE` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_UI_CONFIRM` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_UI_CANCEL` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_INHERIT` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_SACRIFICE` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_RECRUIT` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_VICTORY` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_DEFEAT` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_ACTION_MIND` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_ACTION_MARTIAL` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_ACTION_STANCE` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_ACTION_SUMMON` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_SE_ACTION_SWAP` | 生成AI（同上） | Stable Audio | Stability AI 利用規約（2026-09-30 発効）が生成物の権利を利用者へ移転し、無料版を含む全プランに商用ライセンスが付く（料金表・FAQ）。無料版を使用、生成は同日より後。2026-12-26 確認 |
| `ASSET_HERO_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_14`・`_SWING_1`〜`_SWING_6`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りの GIF。`ASSET_HERO_STANDING` を `art/stage.js` で横長の画面に置いた画を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_7`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_9`・`_SWING_1`〜`_SWING_9`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_HEAVY`・`_CHARGE_1`〜`_CHARGE_13`・`_SWING_1`〜`_SWING_6`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の大振りの GIF。`ASSET_HERO_STANDING` を `art/stage.js` で横長の画面に置いた画を添付して溜めの GIF を生成し、その最後のコマを添付して振りの GIF を生成した。`art/import.js` が2本のコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_STAGGER`・`_RISE_1`〜`_RISE_22` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_MARTIAL_RETURN_1`〜`_RETURN_21` | 生成AI（`docs/asset-brief.md` 5.8 の戻りの GIF。振りの GIF の振り抜きのコマと `ASSET_HERO_STANDING` を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_STANCE_RETURN_1`〜`_RETURN_20` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_MIND_RETURN_1`〜`_RETURN_26` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_DOWN`・`_FALL_1`〜`_FALL_23` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。やられの GIF のやられのコマを添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、`ASSET_HERO_STANDING_STAGGER` に合わせて縮めた。倒れの画は最後のコマから作った） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_7`・`_SWING_1`〜`_SWING_3`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りの GIF。`ASSET_LEF_STANDING` を `art/stage.js` で横長の画面に置いた画を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、止めを前へ向けた GIF で作り直した） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_10`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_15`・`_SWING_1`〜`_SWING_10`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_STAGGER`・`_RISE_1`〜`_RISE_20` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_21`・`_SWING_1`〜`_SWING_7`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りの GIF。`ASSET_DORN_STANDING` を `art/stage.js` で横長の画面に置いた画を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_7`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_17`・`_SWING_1`〜`_SWING_9`・`_FOLLOW` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_STAGGER`・`_RISE_1`〜`_RISE_27` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_MARTIAL_RETURN_1`〜`_RETURN_28` | 生成AI（`docs/asset-brief.md` 5.8 の戻りの GIF。振りの GIF の振り抜きのコマと `ASSET_LEF_STANDING` を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、新しい止めから戻る GIF で作り直した） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_STANCE_RETURN_1`〜`_RETURN_27` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LEF_STANDING_MIND_RETURN_1`〜`_RETURN_25` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_MARTIAL_RETURN_1`〜`_RETURN_28` | 生成AI（`docs/asset-brief.md` 5.8 の戻りの GIF。振りの GIF の振り抜きのコマと `ASSET_DORN_STANDING` を添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_STANCE_RETURN_1`〜`_RETURN_28` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_MIND_RETURN_1`〜`_RETURN_28` | 生成AI（同上） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING_DOWN`・`_FALL_1`〜`_FALL_23` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。やられの GIF のやられのコマを添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、`ASSET_DORN_STANDING_STAGGER` に合わせて縮めた。倒れの画は最後のコマから作った） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_BG_1_02_PILGRIM` | 生成AI（`docs/asset-brief.md` 6.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_LEF_STANDING_DOWN`・`_FALL_1`〜`_FALL_23` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。やられの GIF のやられのコマを添付して1本の GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、`ASSET_LEF_STANDING_STAGGER` に合わせて縮めた。倒れの画は最後のコマから作った） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_5`・`_RETURN_1`〜`_RETURN_29`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ASHAL_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、止めと直前の2コマの結晶の腕を前へ向け、弧を描き直した。Claude Code のスクリプトによる。戻りは、新しい止めから戻る GIF で作り直した） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_8`・`_SWING_1`〜`_SWING_10`・`_RETURN_1`〜`_RETURN_21`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ASHAL_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_9`・`_SWING_1`〜`_SWING_7`・`_RETURN_1`〜`_RETURN_3`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ASHAL_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING_STAGGER`・`_RISE_1`〜`_RISE_22` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_ASHAL_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ASHAL_STANDING_DOWN`・`_FALL_1`〜`_FALL_24` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。`ASSET_ASHAL_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_CALVA_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_CALVA_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_7`・`_SWING_1`〜`_SWING_4`・`_RETURN_1`〜`_RETURN_29`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_CALVA_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、振りを止めが前を向く GIF で作り直し、霧の濃淡を Claude Code のスクリプトで整えた。戻りも、新しい止めから戻る GIF で作り直し、霧の色と先を同じく整えた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_CALVA_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_11`・`_SWING_1`〜`_SWING_16`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_CALVA_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_CALVA_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_14`・`_SWING_1`〜`_SWING_10`・`_RETURN_1`〜`_RETURN_23`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_CALVA_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_CALVA_STANDING_STAGGER`・`_RISE_1`〜`_RISE_16` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_CALVA_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_CALVA_STANDING_DOWN`・`_FALL_1`〜`_FALL_18` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。`ASSET_CALVA_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_DORN_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_GARUD_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_HERO_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ISH_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ISH_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_16`・`_SWING_1`〜`_SWING_11`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ISH_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ISH_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_17`・`_SWING_1`〜`_SWING_10`・`_RETURN_1`〜`_RETURN_22`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ISH_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ISH_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_11`・`_SWING_1`〜`_SWING_15`・`_RETURN_1`〜`_RETURN_20`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ISH_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ISH_STANDING_STAGGER`・`_RISE_1`〜`_RISE_19` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_ISH_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ISH_STANDING_DOWN`・`_FALL_1`〜`_FALL_22` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。`ASSET_ISH_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_KAI_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_LEF_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ORBAN_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた。取り込みの前に、Claude Code がスクリプトで首から下を縦に1.055倍に伸ばした） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VEIN_STANDING_HOODED_LANTERN` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた。取り込みの前に、Claude Code がスクリプトで外套の下の部分を縦に伸ばした） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VEIN_STANDING_HOODED_SEATED` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_HERO_STANDING_EMBRACE` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_RINA_STANDING_CHILDHOOD` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_LEF_STANDING_HUMAN` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた。取り込みの前に、Claude Code がスクリプトで首から下だけを1.1倍に拡大して頭と継いだ） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_GARUD_STANDING_GATE` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_LISTENER_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_LISTENER_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_11`・`_SWING_1`〜`_SWING_8`・`_RETURN_1`〜`_RETURN_18`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_LISTENER_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LISTENER_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_13`・`_SWING_1`〜`_SWING_7`・`_RETURN_1`〜`_RETURN_14`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_LISTENER_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LISTENER_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_9`・`_RETURN_1`〜`_RETURN_16`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_LISTENER_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_LISTENER_STANDING_STAGGER`・`_RISE_1`〜`_RISE_16` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_LISTENER_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_MIREILLE_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_RINA_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ROTTED_FAMILIAR_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ROTTED_FAMILIAR_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_14`・`_SWING_1`〜`_SWING_7`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ROTTED_FAMILIAR_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ROTTED_FAMILIAR_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_10`・`_RETURN_1`〜`_RETURN_22`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ROTTED_FAMILIAR_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ROTTED_FAMILIAR_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_12`・`_RETURN_1`〜`_RETURN_23`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_ROTTED_FAMILIAR_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_ROTTED_FAMILIAR_STANDING_STAGGER`・`_RISE_1`〜`_RISE_11` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_ROTTED_FAMILIAR_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SERVIS_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SHARD_ARM_2_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SHARD_ARM_2_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_12`・`_RETURN_1`〜`_RETURN_24`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_2_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_2_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_15`・`_SWING_1`〜`_SWING_8`・`_RETURN_1`〜`_RETURN_20`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_2_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_2_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_13`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_2_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_2_STANDING_STAGGER`・`_RISE_1`〜`_RISE_24` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_SHARD_ARM_2_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_3_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SHARD_ARM_3_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_11`・`_SWING_1`〜`_SWING_5`・`_RETURN_1`〜`_RETURN_28`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_3_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_3_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_8`・`_SWING_1`〜`_SWING_9`・`_RETURN_1`〜`_RETURN_28`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_3_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_3_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_9`・`_RETURN_1`〜`_RETURN_28`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_3_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_3_STANDING_STAGGER`・`_RISE_1`〜`_RISE_26` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_SHARD_ARM_3_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SHARD_ARM_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_12`・`_RETURN_1`〜`_RETURN_24`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_15`・`_SWING_1`〜`_SWING_8`・`_RETURN_1`〜`_RETURN_20`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_13`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_SHARD_ARM_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_SHARD_ARM_STANDING_STAGGER`・`_RISE_1`〜`_RISE_24` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_SHARD_ARM_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_STITCHED_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_STITCHED_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_7`・`_SWING_1`〜`_SWING_4`・`_RETURN_1`〜`_RETURN_29`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_STITCHED_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、振りを止めが前を向く GIF で作り直し、打つ腕の角度を Claude Code のスクリプトで少し上げた。戻りも、新しい止めから戻る GIF で作り直した） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_STITCHED_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_14`・`_SWING_1`〜`_SWING_4`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_STITCHED_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_STITCHED_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_16`・`_SWING_1`〜`_SWING_11`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_STITCHED_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_STITCHED_STANDING_STAGGER`・`_RISE_1`〜`_RISE_14` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_STITCHED_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_TOTO_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VOLG_STANDING` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VOLG_STANDING_MARTIAL`・`_CHARGE_1`〜`_CHARGE_14`・`_SWING_1`〜`_SWING_6`・`_RETURN_1`〜`_RETURN_22`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_VOLG_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_VOLG_STANDING_STANCE`・`_CHARGE_1`〜`_CHARGE_16`・`_SWING_1`〜`_SWING_6`・`_RETURN_1`〜`_RETURN_26`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_VOLG_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_VOLG_STANDING_MIND`・`_CHARGE_1`〜`_CHARGE_8`・`_SWING_1`〜`_SWING_16`・`_RETURN_1`〜`_RETURN_23`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_VOLG_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_VOLG_STANDING_STAGGER`・`_RISE_1`〜`_RISE_24` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_VOLG_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_VOLG_STANDING_DOWN`・`_FALL_1`〜`_FALL_22` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。`ASSET_VOLG_STANDING` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2` | 生成AI（`docs/asset-brief.md` の立ち絵の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2_MARTIAL`・`_CHARGE_1`〜`_CHARGE_4`・`_SWING_1`〜`_SWING_3`・`_RETURN_1`〜`_RETURN_29`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_HERO_STANDING_COAT_ACT2` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた。2026-12-26 に、振りを止めが前を向く GIF で作り直し、外套に無い頭巾の膨らみを Claude Code のスクリプトで削った。戻りも、新しい止めから戻る GIF で作り直した） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2_STANCE`・`_CHARGE_1`〜`_CHARGE_12`・`_SWING_1`〜`_SWING_6`・`_RETURN_1`〜`_RETURN_29`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_HERO_STANDING_COAT_ACT2` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2_MIND`・`_CHARGE_1`〜`_CHARGE_10`・`_SWING_1`〜`_SWING_11`・`_RETURN_1`〜`_RETURN_27`・`_FOLLOW` | 生成AI（`docs/asset-brief.md` 5.8 の振りと戻りの GIF。`ASSET_HERO_STANDING_COAT_ACT2` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2_STAGGER`・`_RISE_1`〜`_RISE_22` | 生成AI（`docs/asset-brief.md` 5.8 のやられの GIF（起き上がりを含む）。`ASSET_HERO_STANDING_COAT_ACT2` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT2_DOWN`・`_FALL_1`〜`_FALL_24` | 生成AI（`docs/asset-brief.md` 5.8 の崩れ落ちの GIF。`ASSET_HERO_STANDING_COAT_ACT2` を添付して GIF を生成し、`art/import.js` がコマを取り出して背景を抜き、縮めた） | Gemini（Google） | Google 利用規約（2026-07-30 発効）「Google won’t claim ownership over that content」。有料版を使用。2026-12-26 確認 |
| `ASSET_BG_1_01`・`ASSET_BG_1_01_ECHO`・`ASSET_BG_1_01_IGNITE`・`ASSET_BG_1_01_OPENING`・`ASSET_BG_1_02`・`ASSET_BG_1_02_AFTER`・`ASSET_BG_1_02_GATE`・`ASSET_BG_1_02_HEARTH`・`ASSET_BG_2_01`・`ASSET_BG_2_01_INN`・`ASSET_BG_2_02`・`ASSET_BG_2_03`・`ASSET_BG_2_04`・`ASSET_BG_2_04_AFTER`・`ASSET_BG_2_04_AFTER_UNKNOWN`・`ASSET_BG_2_04_ARCHIVE`・`ASSET_BG_2_04_SKETCH`・`ASSET_BG_TITLE` | 生成AI（`docs/asset-brief.md` の背景の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_HERO_STANDING_COAT_ACT3` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BALDES_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_YUNA_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ORFE_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SIGURD_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_TARGA_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_TEODOR_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_MAREN_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ROUD_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ODERIK_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ZEFAL_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VEIN_STANDING_HOODED_SEATED_BARE` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_VEIN_STANDING_HOODED_JAR` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_JAR_STANDING_ROW` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_JAR_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_REFUGEE_STANDING_SEATED` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_REFUGEE_STANDING_QUEUE` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_01_HUT` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_01` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_02` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた。取り込みの前に、Claude Code がスクリプトで画を上へずらし、下端を床の折り返しで継いだ） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_03` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた。取り込みの前に、Claude Code がスクリプトで画を上へずらし、下端を床の折り返しで継いだ） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_04` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた。取り込みの前に、Claude Code がスクリプトで画を上へずらし、下端を床の折り返しで継いだ） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_05` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_06` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた。取り込みの前に、Claude Code がスクリプトで画を上へずらし、下端を床の折り返しで継いだ） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BALDES_STANDING_LAST` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BALDES_STANDING_LEDGER` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_YUNA_STANDING_KNEEL` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_YUNA_STANDING_FALLEN` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ORFE_STANDING_FALLEN` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_MARUDIS_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_REFUGEE_STANDING_THIEVES` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_HOLLOW_ARMOR_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ACOLYTE_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BLOOD_SCRIBE_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた。取り込みの前に、Claude Code がスクリプトで明るさを1.5倍にした） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_STROKE_SHADOW_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_ROYAL_GUARD_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SAINT_IMAGE_1_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SAINT_IMAGE_2_STANDING` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた。取り込みの前に、Claude Code がスクリプトで光の槍の後ろの端を短くした） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_01_FORK` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_01_LEDGER` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_03_ECHO` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BG_3_06_AFTER` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が 16:9 に切り出して 640×360 に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_KAI_STANDING_AWAKE` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_SERVIS_STANDING_AWAKE` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_TOTO_STANDING_AWAKE` | 生成AI（`docs/asset-brief.md` 9.3 の依頼文。`art/import.js` が背景を抜いて人物ごとの背丈に縮めた） | ChatGPT（OpenAI） | OpenAI 利用規約（2026-01-01 発効）が、出力の所有を利用者に認め、権利を譲渡する（プランによる区別の記載なし）。2026-12-26 確認 |
| `ASSET_BGM_ENDING` | 生成AI | Suno | Suno 利用規約（2026-09-03 発効）が、有料版の利用者へ出力の権利を譲渡し、Suno の画面から正規にダウンロードした出力の商用利用を、解約の後も認める。有料版で生成（ファイルの日付は 2026-10-25）。2026-12-26 確認 |
| `ASSET_ICON_MARTIAL`・`ASSET_ICON_MIND`・`ASSET_ICON_STANCE`・`ASSET_ICON_SUMMON`・`ASSET_ICON_SWAP` | 生成AI（Claude Code が SVG のシンボル集合 `src/ui/public/art/icons.svg` をコードとして書いた。コミット 3233f65） | Claude Code（Claude Opus 5.5） | Anthropic 消費者向け利用規約（2025-10-08 発効）が、出力の権利を利用者に譲渡する。2026-12-26 確認 |
| 燈の印（`src/ui/public/art/icons.svg` の `lantern`） | 生成AI（Claude Code が SVG のドット絵をコードとして書いた） | Claude Code（Claude Opus 5.6） | Anthropic 消費者向け利用規約（2025-10-08 発効）が、出力の権利を利用者に譲渡する。2026-12-26 確認 |
| マウスの絵（`src/ui/public/art/icons.svg` の `mouse`） | 生成AI（Claude Code が SVG のドット絵をコードとして書いた） | Claude Code（Claude Opus 5.6） | Anthropic 消費者向け利用規約（2025-10-08 発効）が、出力の権利を利用者に譲渡する。2026-12-26 確認 |
