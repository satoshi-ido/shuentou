# 音声の生成の指示書（審査範囲・アクト3・アクト4）

[I-PLAN-ASSETS]【実体の投入】に従い、審査範囲（アクト1・2、1-01〜2-04）で鳴る音声の実体を生成AIで制作するための指示書である。アクト3で新しく要る音は、3-06 の旋律のオルガン2件だけで、ほかは審査範囲の音を用いる（2026-12-25）。アクト4で新しく要る音は、戦闘の合奏の4件だけである（2027-01-02。本書 3 の「アクト4の4件」）。合本には含めない。発火の契機は [M-DATA-AUDIO-CUE]、資産の割り当ては表示アセットマスタ（`tools/genmaster/authoring/assets.js`）に従う。画像の指示書（`docs/asset-brief.md`）と同じ手順で取り込む。

## 1. ツールの選び方

ツールは人が選ぶ。生成を始める日に利用規約を確かめ、次の3点を満たすものに限る（[I-PLAN-SUBMISSION]【AIの使用の開示】）。確かめた日付と根拠の条文は `docs/ai-usage.md` に記録する。

1. 生成物を商用で利用できる（無料の版では商用利用を認めないツールが多い。有料の版の条件を確かめる）。
2. 生成物の権利が利用者に帰属するか、利用者に利用を許す旨が明示されている。
3. 学習データの扱いが説明されている。権利者との訴訟を抱えるツールは、権利の保証の説明が難しくなる。

候補の例（いずれも規約は変わりうるため、生成の日に確かめる）：

| ツール | 用途 | 確かめる点 |
| :---- | :---- | :---- |
| ElevenLabs（Music・Sound Effects） | BGM と SE の両方 | 有料の版での商用利用。音楽の学習データについての説明 |
| Stable Audio（Stability AI） | BGM と SE | 商用利用に要るライセンスの種類 |
| Suno・Udio | BGM | 有料の版での権利の帰属。権利者との訴訟の状況 |

1つのツールで BGM と SE の両方を作れると、記録が簡単になる。

**決定**：Stable Audio（Stability AI）を用い、BGM と SE の両方を作る。

- 生成を始める日に、Stable Audio の利用規約とライセンスの条文で、用いるプランが商用での利用を認めること、生成物の権利の扱い、学習データについての説明を確かめ、`docs/ai-usage.md` に記録する。無料の版で作ったものは、商用の条件を満たすプランで作り直す。2026-12-26 に確かめ、無料の版にも商用ライセンスが付くため、作り直しは要らない。
- 依頼文は英語で書く（本書 6）。3・4 の日本語の依頼文は、狙いを人が確かめるためのものとして残す。

## 2. 共通の決まり

- **形式**：MP3（192kbps 以上）。ツールが MP3 を出せない場合は、生成を進める前に Claude Code に相談する（取り込みの道具は MP3 のみを扱う）。
- **歌**：歌詞のある歌を入れない（作中の言葉と食い違うため）。声は、言葉を持たない合唱やハミングに限る。
- **既存の作品**：依頼文に作曲家名・作品名・ゲーム名を入れない。「〇〇風」と書かない。
- **保存**：リポジトリの中の `art-src\` に、`asset_id` に `.mp3` を付けた名前で置く（例：`ASSET_BGM_PULSE.mp3`）。
- **記録**：生成した日付・ツール・依頼文を `art-src\log.txt` に1行ずつ残す。

## 3. BGM（重低音1件・層2件・戦闘の合奏17件。アクト3で3件、アクト4で4件を加える）

BGM は、一定の間隔で鳴り続ける重低音の一打を土台とする（[M-DATA-AUDIO-CUE]【BGM の構成】）。重低音は曲ではなく一打の音とし、プログラムが 1.6 秒ごとに鳴らす。バトル中は、フレームドラム・大太鼓・鳴子・拍子木・低い撥弦・ハンマーダルシマー・ショーム・ナチュラルトランペット・リコーダー・低い弦・聖堂の大鐘の一打を、プログラムが重低音の拍に合わせて譜どおりに鳴らす（【戦闘の合奏】）。バトル以外の画面では、打楽器を持たない持続音の層を重ねる。

- **調**：すべて **D**（重低音の音高を D とし、層は D の短調か、D を主音とする旋法）。
- **重低音**：1〜2 秒の一打。頭に無音を入れず、余韻は 1 秒以内に収める。拍子の感じを持たない、深い低音とする。ノートPCや小さなスピーカーは 100Hz より低い音をほとんど鳴らせないため、低い基音（D2 付近）だけにせず、100〜300Hz の倍音と、打った瞬間の短い打撃の立ち上がりを含める。生成した音は、ノートPCのスピーカーでも聞こえることを確かめて採る。
- **層**：60〜120 秒。打楽器・拍・はっきりしたテンポを持たない。終わりから始まりへ切れ目なくつながる（ループする）もの。旋律はゆるやかにとどめ、重低音の拍の上に漂うようにする。
- **戦闘の合奏**：曲ではなく一打の音を14用意する。打楽器は 0.1〜0.3 秒（響きを長く残さない）、打弦と低い撥弦は 1〜1.5 秒、ショームは約 1.5 秒、ナチュラルトランペットは約 2 秒、低い弦は 1.5〜2 秒、鐘は 3 秒前後とし、頭に無音を入れない。打弦・撥弦・管・低い弦・鐘は **D の高さ**で作る（プログラムが再生の速さを変えて音階の各音にするため、元の音の高さが D からずれていると旋律全体がずれる。ずれていた場合は Claude Code が測って補正する）。
- **音量**：層どうしの音量差を小さくする。重低音は、層の上でも聞こえ、層を覆わない大きさとする。

| asset_id | 鳴る状況 | 狙い |
| :---- | :---- | :---- |
| `ASSET_BGM_PULSE` | エンディングを除くすべての画面で、1.6 秒ごと（燈の中の声の間は 3.2 秒ごと） | 作中の時を刻む確定した法則。心拍とも鐘ともつかない、深く乾いた低音の一打 |
| `ASSET_BGM_CALM` | バトル開始前・脚本の提示 | 灰の降る静けさ。かすかな弦の持続音と、遠い風 |
| `ASSET_BGM_INTERMISSION` | インターミッション・従者補充 | 燈を見つめる時間。温かいが寂しい、柔らかな持続音と、まばらな撥弦 |
| `ASSET_BGM_ENSEMBLE_DRUM_HIGH` | バトル中、戦闘の合奏の譜どおり | フレームドラムの縁を叩いた、乾いた高い一打。中世の行軍を思わせる、鋭く短い音 |
| `ASSET_BGM_ENSEMBLE_DRUM_LOW` | 同上 | 同じフレームドラムの中央を叩いた、低めの一打。高い一打と噛み合わせる |
| `ASSET_BGM_ENSEMBLE_DRUM_BASS` | 同上 | 管弦楽の大太鼓の、深く短い一打。拍の頭を支える |
| `ASSET_BGM_ENSEMBLE_TAMBOURINE` | 同上（いまはどの譜でも鳴らさない） | 小さなタンバリンの、細かな金物の一打。乾いて短く、0.15秒ほどで消える |
| `ASSET_BGM_ENSEMBLE_RATTLE` | 同上（2-02 から 2-04。タンバリンに替える） | 鳴子（紐で緩く束ねた木片。中世の病者が人に近づくことを知らせた道具）の一打。数枚の木片が僅かにずれて当たる、乾いて低くこもった音。拍子木より鈍く、金物の響きを持たない。0.2秒ほどで消える。設定する長さは1秒 |
| `ASSET_BGM_ENSEMBLE_CLAPPER` | 同上（2-04） | 硬い木の板を打ち合わせた、乾いた鋭い一打。0.1秒ほど |
| `ASSET_BGM_ENSEMBLE_BASS` | 同上（1-02・2-03・2-04） | テオルボ（低音の大きなリュート）の低い一音。**D（D2）** の高さ。指で強く弾いた硬い立ち上がりと、張りのある短い余韻。小さなスピーカーでも聞こえるよう、中音域の倍音をはっきり含める |
| `ASSET_BGM_ENSEMBLE_DULCIMER` | 同上（いまはどの譜でも鳴らさない） | ハンマーダルシマーの一音。**D（D4）** の高さ。弦を叩いた硬い立ち上がりと、弦の余韻 |
| `ASSET_BGM_ENSEMBLE_DULCIMER_HIGH` | 同上（いまはどの譜でも鳴らさない） | 同じくハンマーダルシマーの高い一音。**D（D5）** の高さ。明るく短い余韻 |
| `ASSET_BGM_ENSEMBLE_SHAWM` | 同上（いまはどの譜でも鳴らさない） | 低いショーム（中世の二枚リードの管楽器）の一音。**D（D4）** の高さ。暗く荒い、張りのある音で、強さを保ったまま約1.5秒延ばして自然に切る。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_SHAWM_HIGH` | 同上（いまはどの譜でも鳴らさない） | 同じくショームの高い一音。**D（D5）** の高さ。張りがあり耳に刺さらない音で、約1.5秒延ばして自然に切る。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_TRUMPET` | 同上（1-02 の旋律） | ナチュラルトランペット（弁を持たないバロックの金管）の一音。**D（D4）** の高さ。明るく開いた、気高い音。吹き始めから音量が満ち、膨らみもビブラートも持たず、同じ強さのまま約2秒延ばして自然に切る（短く吹いて減衰する音は採らない）。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_TRUMPET_HIGH` | 同上（1-02 の旋律） | 同じくナチュラルトランペットの高い一音。**D（D5）** の高さ。輝きがあり耳に刺さらない音。吹き始めから音量が満ち、同じ強さのまま約2秒延ばして自然に切る（短く吹いて減衰する音は採らない）。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_RECORDER` | 同上（いまはどの譜でも鳴らさない） | リコーダー（木の縦笛）の一音。**D（D4）** の高さ。息の混じる、か細く澄んだ音。吹き始めてすぐに音量が満ち、膨らみもビブラートも持たず、同じ強さのまま約2.5秒延ばして自然に切る。設定する長さは3秒。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_RECORDER_HIGH` | 同上（2-04 の旋律） | 同じくリコーダーの高い一音。**D（D5）** の高さ。息の混じる澄んだ音で、耳に刺さらない。ほかは低い一音と同じ。設定する長さは3秒 |
| `ASSET_BGM_ENSEMBLE_STRINGS` | 同上 | 低い弦楽合奏（チェロ・コントラバス）の持続音の一音。**D（D3）** の高さ。弓で弾き始めてすぐに音量が満ち、同じ強さのまま約2.5秒延ばして自然に切る（すぐに弱まる音は採らない）。設定する長さは3秒。プログラムが3つの高さで同時に鳴らし、和音にする |
| `ASSET_BGM_ENSEMBLE_BELL` | 同上 | 聖堂の大鐘の一打。**D（D2）** 付近の低い響きと、長い余韻 |
| `ASSET_BGM_ENSEMBLE_ORGAN` | バトル中、戦闘の合奏の譜どおり（3-06 の旋律） | 小型のパイプオルガンの一音。**D（D4）** の高さ。硬く冷たい澄んだ音。頭から音量が満ち、同じ強さのまま約2.5秒延ばして自然に切る。設定する長さは3秒。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_ORGAN_HIGH` | 同上 | 同じくパイプオルガンの高い一音。**D（D5）** の高さ。澄んで耳に刺さらない音。ほかは低い一音と同じ。設定する長さは3秒 |
| `ASSET_BGM_ENSEMBLE_HANDBELL` | バトル中、戦闘の合奏の譜どおり（3-03 から 3-06） | 聖堂の祭壇で鳴らす、小さな真鍮の手鐘の一打。**D（D6）** の高さ。冷たく澄み、耳に刺さらない音。振り鳴らさず一度だけ打ち、1秒ほどで自然に消える。設定する長さは2秒 |
| `ASSET_BGM_ENSEMBLE_STONE` | バトル中、戦闘の合奏の譜どおり（アクト4の中盤から。4-04 の見込み） | 石工の鑿で、墓石を一度だけ打った音。硬く乾いて冷たく、金物の響きを長く残さない。拍子木（木の板）より重く、手鐘のような音の高さを持たない。0.2秒ほどで消える。設定する長さは1秒 |
| `ASSET_BGM_ENSEMBLE_DRUM_MUFFLED` | バトル中、戦闘の合奏の譜どおり（4-05 から 4-08） | 黒い布で覆った、葬列の低い太鼓の一打。柔らかくこもり、重く沈む。皮の張った高い響きを持たない。0.25秒ほどで消える。細かく続けて打つため、余韻を残さない。小さなスピーカーでも聞こえるよう、打った瞬間の鈍い当たりを含める。設定する長さは1秒 |
| `ASSET_BGM_ENSEMBLE_CHOIR` | バトル中、戦闘の合奏の譜どおり（4-08 ゾル＝ヴォドの旋律） | 言葉のない低い合唱の一音。**D（D3）** の高さ。核に溜まった五百年分の魂の声。大勢が口を丸く開き、静かに「オー」と延ばす。歌い上げず、脅かさない。頭から音量が満ち、同じ強さのまま約2.5秒延ばして自然に切る。設定する長さは3秒。石の広間の短い響き |
| `ASSET_BGM_ENSEMBLE_CHOIR_HIGH` | バトル中、戦闘の合奏の譜どおり（4-08 ゾル＝ヴォドの旋律） | 同じく言葉のない合唱の高い一音。**D（D4）** の高さ。男女の低い声が同じ高さで重なる。澄んで耳に刺さらない。ほかは低い一音と同じ。設定する長さは3秒 |

- **手鐘**（2026-12-25 に受け取り済み）：測ると、求めた D6 より高い約 3560Hz で鳴る。澄んだ一打で、約0.5秒で大きく引くため作り直さず、再生のときに D7 まで下げる。
- **オルガンの2件**（2026-12-25 に受け取り済み）：測ると、求めた高さより1オクターブ低い。`ORGAN` は D3（147Hz）に D4 が重なり、`ORGAN_HIGH` は D4（294Hz）に D3・D2 の低い管が重なる。高さのずれは数セントで、頭から約0.1秒で音量が満ち、約1.9秒まで同じ強さを保つ。低い管の重なる厚い音は聖堂の権威に合うため作り直さず、旋律を1オクターブ低い音域で書く。3-06 の旋律は `ORGAN_HIGH` だけで弾き、`ORGAN` はいまはどの譜でも鳴らさない。

- **アクト4の4件**（2027-01-02 に依頼。未着）：ほかの声部（太鼓・大鐘・低い弦・低い撥弦）と SE、バトル以外の層は、今の音を用いる。
  - **布太鼓と合唱**：[M-DATA-AUDIO-CUE]「打楽器とアクトの主題」の「act 4 の布太鼓」と、「主導する声部」の「act 4 以降の候補」による。合唱は候補であり、旋律を作るときに、弦の和音と低音に埋もれないかを測って確かめる。
  - **石を打つ音**：合本は act 3 以降の中盤のシーンに小さな打楽器を足すと定めるが、act 4 の楽器は定めていない。act 4 の主題（五百年分の死者の墓標）に合わせ、本書で仮に決めた。鳴らす譜を作るときに、始まるシーンとともに合本へ書き戻す。
- エンディングの曲（`ASSET_BGM_ENDING`）は審査範囲の外であり、本書の対象としない。

## 4. SE（22件）

- **長さ**：0.2〜1.5秒。頭に無音を入れない。
- **用途**：バトル中に頻繁に重なって鳴るため、耳に刺さる高音を避け、短く切る。

| asset_id | 鳴る時点 | 依頼文（そのまま送る） |
| :---- | :---- | :---- |
| `ASSET_SE_HIT` | 武技が命中した | 剣が鎧ごと相手を打つ、短く重い打撃音。0.4秒程度。 |
| `ASSET_SE_MISS` | 武技が防壁の殻に止められた | 薄く張った膜を軽く叩いたような、中空で軽く明るい一打に、紙がはためくような短い震えを添えた音。低音・響き・うなりを持たない（低音は命中の音の領域）。一打の後の震えが0.3秒いっぱい続いて消える。戦いの太鼓に埋もれない、はっきり聞こえる大きさとする（音の高さで命中の音と分け、大きさでは分けない）。 |
| `ASSET_SE_HIT_ROOT_COUNTER` | 拍止めが命中した（相手の溜めを断った） | こもった低い太鼓の一打に、張った弦が切れる乾いた音を重ねた、短い音。打撃の重さは控えめにし、「断たれた」ことが耳で分かるようにする。0.4秒程度。 |
| `ASSET_SE_HIT_ROOT_MARTIAL` | 終の一拍が命中した（決着の一撃） | 重い刃が一息に振り抜かれ、深く響く鐘のような低い余韻が残る音。命中の音よりはっきり重く、戦いの終わりを告げるように。1.2秒程度。 |
| `ASSET_SE_HIT_UNSTRUCK` | 歌や術など、体を打ち据えない手が命中した（柔らかな輪や波紋の印とともに） | 念が水面の波紋のように広がって届く、息の混じる柔らかな音。金属・打撃・低い衝撃を持たず、中ほどの高さで太鼓に埋もれない。0.4秒程度。 |
| `ASSET_SE_STUN_BREAK` | 命中で相手の技が中断された、または溜めた思考が失われた（帯が割れて落ちる動きとともに。命中の音に重なる） | 薄い焼き物がぱきりと割れ、乾いた欠片がいくつか落ちる音。低音ときらめく高音を持たない。0.5秒程度。 |
| `ASSET_SE_UNIT_DESTROY` | ユニットが倒れた | 人が崩れ落ち、灰が舞うような、低く短い音。1秒程度。 |
| `ASSET_SE_WATCH_PAUSE` | 監視の条件が成り立ち、時間が止まった | 時間が止まったことを知らせる、澄んだ小さな鈴の一打と、残響。0.8秒程度。 |
| `ASSET_SE_UI_CONFIRM` | 指示を確定した | 小さな鉄の留め金が掛かるような、乾いた短い決定音。0.2秒程度。 |
| `ASSET_SE_UI_CANCEL` | 取消（アンドゥ）を行った | 布が擦れて引き戻されるような、柔らかく短い音。0.3秒程度。 |
| `ASSET_SE_ACTION_MIND` | 心気を発動した | 深い呼吸とともに、小さな炎がふっと立ち上がる音。0.6秒程度。 |
| `ASSET_SE_ACTION_MARTIAL` | 武技を発動した | 剣を振りかぶる、鋭く短い金属の擦過音。0.4秒程度。 |
| `ASSET_SE_ACTION_STANCE` | 体勢を発動した | 盾と鎧を構え直す、重い金属の擦れと軽い衝撃音。0.5秒程度。 |
| `ASSET_SE_ACTION_SUMMON` | 召喚を発動した | 黒い煙が渦を巻き、何かが形を結ぶ、低く不気味な音。1秒程度。 |
| `ASSET_SE_ACTION_SWAP` | 隊列交代を行った | 外套の翻りと、素早い足音が二つ。0.4秒程度。 |
| `ASSET_SE_INHERIT` | 継承を確定した（光の糸が従者に届き、粒が燈へ流れる） | 細い弦を弓で静かに撫でた、澄んだ一筋の音が昇り、0.4秒の所で小さな灯がともるように温かく開き、柔らかなきらめきになって消える。1.1秒程度。 |
| `ASSET_SE_SACRIFICE` | 供犠を確定し、従者が燃え始めた（目覚めの画の一呼吸の後） | 炎が足元から静かに燃え上がり、熾が吸い込まれるように細くなって消える。爆発や激しい炎にせず、悲しみと静けさを持たせる。奥に低い D の響きをかすかに敷く。1.5秒程度。 |
| `ASSET_SE_RECRUIT` | 補充で従者を迎え入れた | 小さな灯が芯に移る柔らかな音に、低く温かい鈴の一打を添える。継承の音より短く控えめにする。0.6秒程度。 |
| `ASSET_SE_VICTORY` | 戦闘に勝利した | 低い弦と遠い鐘が一度だけ重なって開き、静かに引く。華やかなファンファーレにせず、息をつく安堵とする。最後の命中の音に重なるため、立ち上がりは柔らかくする。2秒程度。 |
| `ASSET_SE_DEFEAT` | 戦闘に敗北した | 灯が吹き消される息の音に、低い弦が沈んでいく響きが続く。脅かす音にしない。2秒程度。 |
| `ASSET_SE_SWORD_DRAW` | 開幕の脚本を読み終え、セインが剣を抜く（抜く動きは0.4秒） | 刃が革の鞘から一息に抜ける、滑らかな金属の音。最後に短く柔らかく響く。武技の発動の音より澄んで、戦いの始まる合図とする。0.5秒程度。 |
| `ASSET_SE_SWORD_SHEATHE` | 勝利の後、セインが剣を鞘に納める（納める動きは0.7秒。勝利の音の余韻に重なる） | 刃が革の鞘へゆっくり滑り込み、最後に鍔が小さく鳴る、控えめな音。戦いの終わる区切りとする。0.8秒程度。 |

- **MISS の作り直し**（2026-12-21）：12-14 の依頼文で作った MISS は、「鈍く重い衝撃」に従って低音（250Hz 未満）が全体の 85% を占め、命中の音（90%）と同じ低い一打になって聞き分けにくかった（10-20 の旧い MISS は中音域が主で短かった）。重い低音を持たない中音域の中空のノックとし、命中の音より小さく短くする依頼文に改めた。その依頼文の1本目も、刃・壁・ノックの語から重い衝撃として作られ、低音がほぼすべてを占めて命中の音より大きく長くなった。重い出来事から低音を引くのでなく、薄い膜を軽く叩く軽い音そのものを書く依頼文に改めた。
- **MISS の作り直し（2回目）**（2026-12-21）：「命中の音よりずっと小さく短く」とした依頼文の1本は、低音を持たず命中の音と聞き分けられたが、0.1秒ほどの小さなクリックとなり（最も大きい0.3秒の音量 −16.5dB。命中の音 −11.3dB、戦闘の太鼓 −9〜−11dB）、構えで止めた場面でも戦闘中に聞こえなかった。音の頭が既に最大振幅にあり、音量を上げる加工では補えない。命中の音とは音の高さで分け、大きさと長さでは下げない依頼文に改めた。
- **拍止めの命中の音の依頼文**（2026-12-21）：「心臓の鼓動」と「張った弦が断ち切られる」を並べた依頼文は、生成の内容の検査で止められた（身体への暴力と読まれたと見る）。楽器の語（こもった太鼓、ギターの弦が切れる）だけで書く依頼文に改めた。
- **拍止めの命中の音の作り直し**（2026-12-21）：楽器の語で書いた依頼文の1本目は、0.18秒の無音の後に始まり、低音が全体のほとんどを占めて、命中の音（ASSET_SE_HIT）と同じ低い一打になった（弦の音がほぼ聞こえない）。弦の切れる音を主とし、太鼓を下に添える順に書き、音の頭の無音を許さない依頼文に改めた。

- **リコーダー**（2026-12-23）：高い一音は D5 で鳴り、約2秒のあいだほぼ同じ大きさで続く（約8セント高い分は再生のときに直す）。低い一音は、依頼した D4 ではなく D5 で鳴った。2-04 の旋律を A4〜G5 に収めて高い一音だけで吹かせるため、作り直さない。
- **鳴子**（2026-12-23）：届いた素材は、木片の打が約0.2〜0.7秒に散らばって鳴る。低めの中音域が主で、狙いの鈍い音である。鳴子は木片が続けて当たる道具であり、一打だけを切り出すと不自然なため（利用者の指摘）、続けて当たる初めの2打（0.287秒からの0.19秒）を単位として鳴らし、作り直さない。後の3打は合奏の刻みから0.02〜0.04秒外れ、太鼓とずれて散らかって聞こえたため用いない。
- **低い弦の作り直し**（2026-12-22）：今の素材は約0.3秒で最も大きくなった後すぐに弱まり、約1.1秒でほぼ消える。1拍は1.6秒のため、和音が拍の後半で途切れる。約20セント低い点は、再生のときに直している。延びる長さと高さを指定した依頼文に替え、同日に作り直した。新しい素材は約0.1秒で立ち上がり、約2秒のあいだほぼ同じ大きさで続く。高さのずれは約9セントで、再生のときに直す。

## 5. 受け渡しの後

Claude Code が次を行う。

1. `art-src\` の音声を `pnpm art art-src` で `src/ui/public/art/audio/` に取り込む。
2. 配布版で、重低音と場面ごとの層、SE を鳴らし、音量の差、ループのつなぎ目、重ねたときの拍と調のぶつかりを確かめる。
3. `docs/ai-usage.md` の「表示アセット・音声」の表に、`asset_id` ごとの行を書く。

## 6. Stable Audio 向けの依頼文

Stable Audio には、次の英語の依頼文をそのまま送る。楽器・雰囲気・テンポを並べる書き方とし、作曲家名・作品名を含めない。

- **長さの指定**：層は生成画面で 90 秒前後、重低音と SE は 1〜2 秒に設定する（生成後に余分な無音を切ってよい）。
- **ループ**：層はつなぎ目が目立たないものを選ぶ。何度か生成して、終わりと始まりの音量と響きが近いものを採る。
- **確かめ方**：層を選ぶときは、重低音と重ねて鳴らし、拍や調がぶつからないものを採る（Claude Code が取り込んだ後に配布版で重ねて確かめる）。
- **書き出し**：MP3 で書き出す。

### BGM

重低音と層の依頼文。層には必ず `no drums, no percussion, no beat` と `D minor`（または `D dorian`）を含める。

| asset_id | Prompt |
| :---- | :---- |
| `ASSET_BGM_PULSE` | Single deep thump in low D, like a slow heartbeat or a large muffled drum, with a clear attack and audible low-mid harmonics so it is heard on small laptop speakers, one hit only, dry, short decay under one second, no melody, no music, sound effect |
| `ASSET_BGM_CALM` | Dark fantasy ambient layer, quiet ash falling, faint sustained strings and distant wind, D minor, no drums, no percussion, no beat, free tempo, slow evolving drone, instrumental, seamless loop |
| `ASSET_BGM_INTERMISSION` | Dark fantasy ambient layer, gazing at a small lantern flame in the dark, warm but lonely, soft sustained strings with sparse plucked notes, D minor, no drums, no percussion, no beat, free tempo, instrumental, seamless loop |
| `ASSET_BGM_ENSEMBLE_DRUM_HIGH` | Single dry rim hit on a medieval frame drum, high and sharp, very short, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_DRUM_LOW` | Single hit in the center of a medieval frame drum, lower and rounder, short, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_DRUM_BASS` | Single hit on an orchestral bass drum, deep and short, tight decay, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_TAMBOURINE` | Single short tap on a small medieval tambourine, crisp bright metal jingles, dry, very short decay, starts immediately with no silence, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_RATTLE` | Single short shake of a medieval wooden clapper rattle, a few loose worn wooden slats tied with cord knocking together almost at once, dry hollow bony clatter, dull and low-mid, no metal, no jingles, about 0.2 seconds, starts immediately with no silence, no reverb, one shake only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_CLAPPER` | Single sharp clack of two hard wooden slats struck together, dry and bright, very short, starts immediately with no silence, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_BASS` | Single low plucked note on a theorbo, large baroque bass lute, pitch D2, firm finger pluck with a punchy attack, strong mid harmonics clearly heard on small speakers, tight decay of about one second, starts immediately with no silence, dry, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_DULCIMER` | Single struck hammered dulcimer note, medieval European folk instrument, pitch D4, crisp attack with ringing string decay, one note only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_DULCIMER_HIGH` | Single struck hammered dulcimer note, medieval European folk instrument, pitch D5, bright crisp attack with short ringing decay, one note only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_SHAWM` | Single sustained note on a tenor shawm, medieval double reed wind instrument, pitch D4, dark rich reedy tone, strong and steady, held for about 1.5 seconds then a natural release, short stone hall reverb, solemn, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_SHAWM_HIGH` | Single sustained note on a medieval shawm, double reed wind instrument, pitch D5, full reedy tone, steady, held for about 1.5 seconds then a natural release, short stone hall reverb, solemn, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_TRUMPET` | Single sustained note on a baroque natural trumpet, valveless brass, pitch D4, bright open noble tone, one long held note like the final held note of a fanfare, starts at full volume immediately with a clean attack and no swell, sustained at the same loudness for the full two seconds with no fading and no vibrato, then a short natural release, short stone hall reverb, heroic, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_TRUMPET_HIGH` | Single sustained note on a baroque natural trumpet, valveless brass, pitch D5, bright ringing tone that is not piercing, one long held note like the final held note of a fanfare, starts at full volume immediately with a clean attack and no swell, sustained at the same loudness for the full two seconds with no fading and no vibrato, then a short natural release, short stone hall reverb, heroic, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_RECORDER` | Single sustained note on a wooden tenor recorder, medieval fipple flute, pitch D4, soft fragile breathy tone like a lonely child quietly praying, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell and no vibrato, then a short natural release, short stone hall reverb, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_RECORDER_HIGH` | Single sustained note on a wooden alto recorder, medieval fipple flute, pitch D5, soft clear breathy tone that is not shrill, like a lonely child quietly praying, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell and no vibrato, then a short natural release, short stone hall reverb, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_STRINGS` | Single sustained note D3 (146.8 Hz) in the key of D, exactly in tune, low string section (cellos), one long steady bow stroke, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell and no vibrato, then a short natural release, warm and dark, one note only, no melody, no music |
| `ASSET_BGM_ENSEMBLE_BELL` | Single strike of a huge cathedral bell, low pitch around D2, deep resonant hum, long decay about three seconds, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_ORGAN` | Single sustained note on a small medieval pipe organ, one principal pipe, pitch D4, clear cold solemn tone, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell, no tremolo and no vibrato, then a short natural release, short stone hall reverb, one note only, no chord, no pedal bass, no melody, no music |
| `ASSET_BGM_ENSEMBLE_ORGAN_HIGH` | Single sustained note on a small medieval pipe organ, one principal pipe, pitch D5, clear cold solemn tone that is not shrill, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell, no tremolo and no vibrato, then a short natural release, short stone hall reverb, one note only, no chord, no pedal bass, no melody, no music |
| `ASSET_BGM_ENSEMBLE_HANDBELL` | Single strike of a small medieval brass altar hand bell, one clear pure ding, pitch D6, cold and solemn, not shrill, starts immediately with no silence, natural decay fading out within about one second, short stone hall reverb, one hit only, no shaking, no repeated ringing, no jingles, no melody, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_STONE` | Single strike of a stonemason's iron chisel on a thick gravestone, one hard dry stony chip with a faint short grit of stone dust, cold and heavy, middle frequencies, no clear pitch, no metallic ringing, no wood, about 0.2 seconds, starts immediately with no silence, very short stone hall reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_DRUM_MUFFLED` | Single hit on a low funeral procession drum covered with thick black cloth, soft muffled heavy thud, dark and mournful, a dull felt-like attack with low-mid harmonics so it is heard on small speakers, no bright skin tone, no snare rattle, very short tight decay of about 0.25 seconds, starts immediately with no silence, dry, no reverb, one hit only, no music, sound effect |
| `ASSET_BGM_ENSEMBLE_CHOIR` | Single sustained note sung by a large low male choir, wordless dark open "oh" vowel, pitch D3, all voices in unison, many distant weary souls singing together, solemn and hollow, not operatic, no lyrics, no words, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell and no vibrato, then a short natural release, short stone hall reverb, one note only, no chord, no harmony, no instruments, no melody |
| `ASSET_BGM_ENSEMBLE_CHOIR_HIGH` | Single sustained note sung by a large mixed choir of tenors and low altos, wordless dark open "oh" vowel, pitch D4, all voices in unison, many distant weary souls singing together, solemn and hollow, not shrill, not operatic, no lyrics, no words, one long held note, starts immediately with no silence and reaches full volume quickly, held at the same loudness for the full two and a half seconds with no fading, no swell and no vibrato, then a short natural release, short stone hall reverb, one note only, no chord, no harmony, no instruments, no melody |

### SE

| asset_id | Prompt |
| :---- | :---- |
| `ASSET_SE_HIT` | Sword striking armor and flesh, short heavy impact, single hit, game sound effect, no music |
| `ASSET_SE_HIT_ROOT_COUNTER` | Loud bright metallic twang of a tight guitar string breaking, sharp and clear, with a soft low drum thump underneath, the string twang is the main sound, about 0.4 seconds, the sound begins at the very first instant with no silence or lead-in, game sound effect, no music |
| `ASSET_SE_HIT_ROOT_MARTIAL` | One heavy blade swept through in a single stroke, followed by a deep resonant bell-like low tail, clearly heavier than a normal hit, about 1.2 seconds, starts immediately with no silence, game sound effect, no music |
| `ASSET_SE_MISS` | Clear hollow tap on a thin taut drumhead, light and bright, mid and high frequencies only, no bass, no boom, no rumble, followed by a papery flutter that rings on and fades out over the whole 0.3 seconds, loud and clearly audible over battle drums, starts immediately with no silence, game sound effect, no music |
| `ASSET_SE_HIT_UNSTRUCK` | Soft airy pulse spreading outward like a ripple on water, breathy hollow tone in the middle range, eerie and gentle, no metal, no impact, no bass, clearly audible over battle drums, about 0.4 seconds, starts immediately with no silence, game sound effect, no music |
| `ASSET_SE_STUN_BREAK` | Thin clay plate cracking with one dry snap, then a few small brittle pieces falling, middle frequencies, no bass, no glass, no sparkle, about 0.5 seconds, starts immediately with no silence, game sound effect, no music |
| `ASSET_SE_UNIT_DESTROY` | Low short thud of heavy armor hitting a stone floor right at the start, then a soft whoosh of dust and ash, starts immediately with no silence, game sound effect, no music |
| `ASSET_SE_WATCH_PAUSE` | Single clear small bell chime with soft reverb, time stops, game UI sound effect, no music |
| `ASSET_SE_UI_CONFIRM` | Small iron latch clicking shut, short dry click, game UI sound effect, no music |
| `ASSET_SE_UI_CANCEL` | Very short soft cloth flick pulled back, under 0.3 seconds, starts immediately with no silence, game UI sound effect, no music |
| `ASSET_SE_ACTION_MIND` | Small flame flaring up with a soft breathy whoosh, starts immediately with no silence, short, game sound effect, no music |
| `ASSET_SE_ACTION_MARTIAL` | Raising a sword, sharp short metallic scrape, game sound effect, no music |
| `ASSET_SE_ACTION_STANCE` | Shield and armor being braced, heavy metal clank with a light thump, game sound effect, no music |
| `ASSET_SE_ACTION_SUMMON` | Black smoke swirling as something takes shape, low eerie rumble, game sound effect, no music |
| `ASSET_SE_ACTION_SWAP` | Cloak flapping and two quick footsteps, short movement sound, game sound effect, no music |
| `ASSET_SE_INHERIT` | A thin glassy bowed string tone rising softly like a thread of light being drawn, blooming into a warm gentle glow at about 0.4 seconds, then a few soft shimmering sparkles fading out, tender and solemn, key of D, about 1.1 seconds in total, starts immediately with no silence, game sound effect, no melody, no music |
| `ASSET_SE_SACRIFICE` | A quiet flame catching and rising slowly, soft burning with delicate ember crackles, then the fire is drawn inward and thins away into silence, a faint low hum in D underneath, sorrowful and hushed, no explosion, no roar, about 1.5 seconds in total, starts immediately with no silence, game sound effect, no melody, no music |
| `ASSET_SE_RECRUIT` | A small lantern wick catching light with a soft puff, together with one low warm muted bell note in D, gentle and welcoming, about 0.6 seconds in total, starts immediately with no silence, game sound effect, no melody, no music |
| `ASSET_SE_VICTORY` | One warm open chord of low strings with a distant church bell, D and A, soft attack, quiet relief after a battle, solemn and not triumphant, no fanfare, no brass, no drums, ringing and fading out over about 2 seconds, starts immediately with no silence, game sound effect, no melody, no music |
| `ASSET_SE_DEFEAT` | A flame blown out with a short soft breath of air, followed by a low cello tone in D sinking slightly in pitch and fading into emptiness, sorrowful and quiet, no jump scare, no drums, about 2 seconds in total, starts immediately with no silence, game sound effect, no melody, no music |
| `ASSET_SE_SWORD_DRAW` | Longsword drawn from a leather scabbard, one smooth quick metallic slide, ending in a soft short ring, about 0.5 seconds, starts immediately with no silence, dry, one sound only, game sound effect, no music |
| `ASSET_SE_SWORD_SHEATHE` | Longsword slowly slid back into a leather scabbard, quiet soft metallic slide, ending in one small gentle click, about 0.8 seconds, starts immediately with no silence, dry, one sound only, game sound effect, no music |
