// [I-PLAN-MASTERGEN]［人が書く入力］脚本マスタ（[S-SCRIPT-SCHEMA]）のうち、アクト3の執筆済みの本文。
// 文体は [S-LANG-STYLE]。素材は各シーン項。レコードの組・order・condition は各シーン項の［版と脚本レコード］に従う。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

import { at, DARK_COAT, narrate, record, say, show, stage } from './scripts-acts-1-2.js';

const SEIN_ACT3 = 'ASSET_HERO_STANDING_COAT_ACT3_SHEATHED'; // [S-LOOK-SEIN]「差分 SHEATHED」バトルの外では剣を納める

// [S-BG-SCENE-3-01]「人物の画」。位置は背景の画の座標（画の下端の中央）。
const HUT_VEIN = { asset_id: 'ASSET_VEIN_STANDING_HOODED_SEATED_BARE', x: 480, y: 356, brightness: DARK_COAT };
const HUT_JARS = { asset_id: 'ASSET_JAR_STANDING_ROW', x: 380, y: 360 };
const HUT_REFUGEES = { asset_id: 'ASSET_REFUGEE_STANDING_SEATED', x: 730, y: 398 };
const HUT_THIEVES = { asset_id: 'ASSET_REFUGEE_STANDING_THIEVES', x: 1010, y: 393 };
const jarAt = (x, y) => ({ asset_id: 'ASSET_JAR_STANDING', x, y });
const FORK_VEIN = { asset_id: 'ASSET_VEIN_STANDING_HOODED_JAR', x: 650, y: 414 };
const GATE_QUEUE = { asset_id: 'ASSET_REFUGEE_STANDING_QUEUE', x: 420, y: 398 };

// [S-SCENE-3-01]
const SCENE_3_01 = [
  // 開幕1（縄を結び直すまで）。男が動かない理由も、セインが割って入る理由も書かない（同項［設計注記］）。
  record('SCRIPT_SCENE_3_01_JAR', 'SCENE_INTRO', 'SCENE_3_01', 1, [
    stage([HUT_VEIN, HUT_JARS, HUT_REFUGEES], at('ASSET_BG_3_01_HUT', narrate('シャルムを発って二日目の昼。街道の辻に、巡礼の小屋がある。'))),
    narrate('炉の前に、シャルムから逃れた避難民が詰めている。'),
    narrate('炉の向こうに、黒い外套の男が座っている。頭巾は、炉にも燈にも向かない。'),
    narrate('背から下ろした黒鉄の壺が、縄で括られて並んでいる。'),
    narrate('避難民の男が三人、壺のそばへ寄る。一人が囁く。'),
    say('避難民の男', '燃料の壺だ。王都の聖堂なら買い取る。'),
    stage([HUT_VEIN, HUT_REFUGEES, HUT_THIEVES], narrate('一人が縄を切る。三人は壺を抱えて、戸口へ走る。')),
    narrate('巡礼の男は座ったまま動かない。小屋の誰も、声を上げない。'),
    narrate('セインが立つ。戸口で、最後の一人の手首を掴む。'),
    stage([HUT_VEIN, HUT_REFUGEES, jarAt(1010, 388)], narrate('壺が落ちる。逃げる男は手を振りほどき、街道へ消える。')),
    narrate('先の二人の姿は、もう見えない。'),
    narrate('セインは壺を拾い、切れた縄を結び直す。'),
  ]),
  // 縁の話を聞いた道行きに限る。理由は書かない（[S-CHAR-VEIN-COMPANION]【道行きによる違い】「持ち替える理由」）。
  record(
    'SCRIPT_SCENE_3_01_JAR_KNOWN',
    'SCENE_INTRO',
    'SCENE_3_01',
    2,
    [
      stage([HUT_VEIN, HUT_REFUGEES], at('ASSET_BG_3_01_HUT', narrate('セインは燈を、男から遠い手へ持ち替える。'))),
      narrate('男は気づかない。'),
    ],
    { condition: 'Close510Heard == True' },
  ),
  record('SCRIPT_SCENE_3_01_JAR_CLOSE', 'SCENE_INTRO', 'SCENE_3_01', 3, [
    stage([HUT_VEIN, HUT_REFUGEES, jarAt(400, 362)], at('ASSET_BG_3_01_HUT', narrate('壺を、巡礼の男の足元へ置く。'))),
    narrate('頭巾がわずかに下を向く。男は何も言わない。'),
    narrate('セインも黙って、炉の前へ戻る。'),
    narrate('小屋を発つとき、男はまだ炉の向こうに座っている。'),
  ]),
  record('SCRIPT_SCENE_3_01_PILGRIM', 'SCENE_INTRO', 'SCENE_3_01', 4, [
    stage([FORK_VEIN], at('ASSET_BG_3_01_FORK', narrate('四日の後。王都の外郭の手前で、街道から巡礼路が分かれる。'))),
    narrate('分かれ目の小屋の軒下に、巡礼の男が立っている。'),
    narrate('背の壺は、一つだけ。縄に、セインの結び目がある。'),
    say('男', '中へは入らん。巡礼は街を通らぬ決まりだ。'),
    narrate('男は外郭の壁を見たまま言う。セインは門へ向かう。'),
    stage([], narrate('男は背を向け、巡礼路を北へ歩き出す。数歩で、声だけが届く。')),
    say('男', '下りる日に、また会う。'),
  ]),
  record('SCRIPT_SCENE_3_01_INTRO', 'SCENE_INTRO', 'SCENE_3_01', 5, [
    stage([GATE_QUEUE], at('ASSET_BG_3_01_INTACT', narrate('エルデン王国の王都カルデン。外郭の門をくぐると、内門がある。'))),
    narrate('内門の前に、避難民の列。脇の詰所で、一人ずつ名を記される。'),
    narrate('列は途切れない。中ほどで、老婆がつぶやく。'),
    say('老婆', 'もう封の順を待つしかあるまいよ。'),
    stage([], show(['ASSET_TARGA_STANDING'], at('ASSET_BG_3_01', narrate('大槌が振り下ろされる。詰所と内門の壁が、一撃で砕ける。')))),
    narrate('槌を握るのは、重装門衛隊長タルガ。胸に、王国軍の紋がある。'),
    show([], at('ASSET_BG_3_01_LEDGER', narrate('床に、入城記録の束が散る。表紙に、聖堂の印。'))),
    show(['ASSET_TARGA_STANDING'], at('ASSET_BG_3_01', narrate('タルガは束を踏み、次の壁へ向かう。'))),
    show(['ASSET_BALDES_STANDING', 'ASSET_TARGA_STANDING'], narrate('内門の守将バルデスは動かない。二十年守った門が、砕かれていく。')),
    narrate('バルデスは、足元の一冊を拾う。'),
    show([SEIN_ACT3, 'ASSET_TARGA_STANDING'], narrate('セインは内門へ歩く。タルガが、槌を向ける。')),
  ]),
  record('SCRIPT_SCENE_3_01_CLEAR', 'SCENE_CLEAR', 'SCENE_3_01', 1, [
    narrate('槌の音が止む。内門の壁は、崩れたままだ。'),
    show([SEIN_ACT3, 'ASSET_BALDES_STANDING'], say('バルデス', '用件を聞こう。')),
    say('セイン', '天疵へ降りる隊の裁可を請いに来た。'),
    narrate('バルデスは、拾った一冊を腰帯に挟む。'),
    say('バルデス', '記された者がどこへ送られるのか、確かめる。'),
    say('バルデス', 'それまで、護衛に就く。'),
    show([SEIN_ACT3, 'ASSET_YUNA_STANDING'], narrate('内門の内側で、藍の帯の巫女が待っている。目は、燈から離れない。')),
    say('藍の帯の巫女', '社の床に、熱が届いたの。地脈を伝って、その燈の。'),
    say('藍の帯の巫女', 'だから、降りてきた。……ユナ。'),
    narrate('ユナはセインの後ろにつく。燈を見たまま、歩き出す。'),
  ]),
];

// [S-SCENE-3-02]。咳の理由は書かない（[S-RETAINER-09]）。叙任の行列は画を持たず、文だけで示す。
const SCENE_3_02 = [
  record('SCRIPT_SCENE_3_02_INTRO', 'SCENE_INTRO', 'SCENE_3_02', 1, [
    at('ASSET_BG_3_02', narrate('白亜の階が、大聖堂の扉まで続いている。')),
    show(['ASSET_SIGURD_STANDING'], narrate('階の下に、弓を負った男が待っている。弓兵長シグルド。')),
    show(['ASSET_BALDES_STANDING', 'ASSET_SIGURD_STANDING'], narrate('バルデスの旧い部下だ。内門が砕かれた日に、彼の下へ戻ってきた。')),
    say('バルデス', '上まで行く。後ろを頼む。'),
    say('シグルド', '矢の届く所に、おります。'),
    show([SEIN_ACT3, 'ASSET_ORFE_STANDING'], narrate('もう一人、錬気術師の身なりの男が、一行の前に立つ。')),
    say('オルフェ', '天疵へ降りる隊を組むと聞いて、来ました。'),
    narrate('名は、オルフェ。それ以上は話さない。'),
    narrate('一行は階を上る。途中で、オルフェが短く咳き込む。'),
    narrate('誰も振り返らない。'),
    show(['ASSET_TEODOR_STANDING'], narrate('階の上に、典礼杖を持つ男が立つ。聖務官テオドル。剣は帯びていない。')),
    narrate('その前を、叙任の行列が上っていく。'),
    narrate('テオドルは杖で一人を打ち、名を呼ぶ。打たれた者が、列の後ろへ回る。'),
    narrate('また一人。階の下へ回された者から、順に死んでいく。'),
    narrate('テオドルは死んだ者を見ない。次の名を呼ぶ。'),
    show([SEIN_ACT3, 'ASSET_TEODOR_STANDING'], narrate('セインは足を止めない。杖の先が、セインの前で止まる。')),
    say('テオドル', 'その名は、序列にない。降りよ。'),
  ]),
];

// [S-SCENE-3-03]
const SCENE_3_03 = [
  record('SCRIPT_SCENE_3_03_INTRO', 'SCENE_INTRO', 'SCENE_3_03', 1, [
    at('ASSET_BG_3_03', narrate('大聖堂の地下、公文書庫。帳簿の棚が、天井まで並ぶ。')),
    narrate('討伐隊の請願は、主計長の決裁を経なければ、王の前へ上がらない。'),
    narrate('回廊の突き当たりに、執務室の扉が開いている。'),
    show(['ASSET_MAREN_STANDING'], narrate('銀縁の眼鏡の男が、帳面を抱えて出てくる。主計長マレン。')),
    narrate('マレンは、自らの腕に小刀を走らせる。'),
    narrate('流れた血で、帳面に一行を書く。'),
    narrate('一行書き足すたびに、腕から落ちる血が細くなる。'),
    narrate('腕の傷は、最初の一本のままだ。'),
    show([SEIN_ACT3, 'ASSET_MAREN_STANDING'], narrate('セインが、請願書を差し出す。')),
  ]),
  record('SCRIPT_SCENE_3_03_CUE', 'BATTLE_CUE', 'SCENE_3_03:ENEMY_FIRST_ACT', 1, [
    narrate('マレンは請願書を一瞥し、その端を指で裂く。'),
    narrate('裂いた半分が、足元へ落ちる。'),
    say('マレン', 'この件は歩を割る。'),
    narrate('マレンは、帳面に一行を足す。'),
  ]),
];

// [S-SCENE-3-04]。戦闘中の台詞は同項の本文による。未回帰の道行きでは、いずれの版も再生しない。
const SCENE_3_04 = [
  record('SCRIPT_SCENE_3_04_INTRO', 'SCENE_INTRO', 'SCENE_3_04', 1, [
    at('ASSET_BG_3_04', narrate('王宮の中庭。白い砂を敷いた、円形の闘技場。')),
    narrate('観覧席に、人はいない。'),
    show(['ASSET_ROUD_STANDING'], narrate('闘技場の中央に、黒い胴着の男が立つ。剣聖ロウド。')),
    narrate('踏み込んだ者が、また一人、砂に倒れる。'),
    narrate('同じ太刀筋を、一振りの無駄もなく繰り返す。息は、乱れない。'),
    narrate('斬り伏せた数が増えても、剣の速さは落ちない。'),
    narrate('誰も、踏み込めなくなる。'),
    show(['ASSET_BALDES_STANDING', 'ASSET_SIGURD_STANDING', 'ASSET_ROUD_STANDING'], narrate('バルデスが、前へ出ようとする。')),
    narrate('シグルドが、その肩を掴む。'),
    say('シグルド', '……隊長。'),
    narrate('バルデスは、足を止める。'),
    narrate('ロウドの目が、一行の人数と得物を数える。'),
    say('ロウド', '負ける側だ。'),
    show([SEIN_ACT3, 'ASSET_ROUD_STANDING'], narrate('セインが、砂の上へ出る。')),
  ]),
  record(
    'SCRIPT_SCENE_3_04_CUE_KNOWN',
    'BATTLE_CUE',
    'SCENE_3_04:ENEMY_HP_HALF',
    1,
    [
      narrate('ロウドが剣を引き、セインを見る。'),
      say('ロウド', 'お前の目は、俺が剣を動かす前に、俺の次の手を見ている。'),
      say('ロウド', '同じ道を二度歩く奴の目だ。'),
    ],
    { branchGroup: 'SCENE_3_04_CUE', condition: 'ForeknownAt[SCENE_3_04] == True' },
  ),
  record(
    'SCRIPT_SCENE_3_04_CUE_REWOUND',
    'BATTLE_CUE',
    'SCENE_3_04:ENEMY_HP_HALF',
    1,
    [
      narrate('ロウドが剣を引き、セインを見る。'),
      say('ロウド', 'お前の剣は、同じ相手を何度も斬り直してきた剣だ。'),
      say('ロウド', '俺とは、初めてらしいがな。'),
    ],
    { branchGroup: 'SCENE_3_04_CUE', condition: 'TotalRewindCount >= 1 && ForeknownAt[SCENE_3_04] == False' },
  ),
];

// [S-SCENE-3-05]。マルディスは従者の画で右を向くため、玉座の左脇へ置く。名簿の意味は書かない（3-06 で明かす）。
const THRONE_MARUDIS = { asset_id: 'ASSET_MARUDIS_STANDING', x: 930, y: 372 };
const THRONE_ODERIK = { asset_id: 'ASSET_ODERIK_STANDING', x: 1064, y: 368 };
const SCENE_3_05 = [
  record('SCRIPT_SCENE_3_05_INTRO', 'SCENE_INTRO', 'SCENE_3_05', 1, [
    at('ASSET_BG_3_05', narrate('エルデン王宮、玉座の間。高窓から、夕刻の薄い光が入る。')),
    stage([THRONE_ODERIK], narrate('玉座の前に、緋の王衣の老人が立つ。エルデン王オルデリク。')),
    stage([THRONE_ODERIK, THRONE_MARUDIS], narrate('脇に、王弟マルディスが控えている。')),
    show([SEIN_ACT3], narrate('セインが、裁可を請う。天疵へ降り、主を討つ隊の。')),
    stage([THRONE_MARUDIS], show([SEIN_ACT3, 'ASSET_ODERIK_STANDING'], narrate('王は最後まで聞く。それから、玉座を降りてくる。'))),
    narrate('指揮刀が、振り抜かれる。'),
    narrate('王は、刃の先を見返さない。'),
    narrate('何を斬ったかを確かめないまま、次の一太刀へ移る。'),
    show(['ASSET_YUNA_STANDING', 'ASSET_ODERIK_STANDING'], narrate('ユナは、王の太刀筋をひととおり見届ける。それから、目を伏せる。')),
    narrate('マルディスは、玉座の脇から動かない。'),
    show([SEIN_ACT3, 'ASSET_ODERIK_STANDING'], narrate('セインが、王の前に立つ。')),
  ]),
  record('SCRIPT_SCENE_3_05_CUE', 'BATTLE_CUE', 'SCENE_3_05:ENEMY_HP_HALF', 1, [
    narrate('王は刃を止めない。玉座の脇の弟へ、声だけを向ける。'),
    say('オルデリク', '民の半分を名簿に回して、歩を割った。'),
    say('オルデリク', '何年もつか、お前の表で数え直しておけ。'),
    narrate('マルディスは、動かない。'),
  ]),
];

// [S-SCENE-3-06]。台詞は同項の本文による（咳の一言を除く）。シグルドの生死は書かない（[S-RETAINER-10]）。
const COURT_ORFE = { asset_id: 'ASSET_ORFE_STANDING_FALLEN', x: 190, y: 385 }; // 脱出路の口の前
const COURT_BALDES = { asset_id: 'ASSET_BALDES_STANDING_LAST', x: 350, y: 393 }; // 手前の防壁
const COURT_YUNA = { asset_id: 'ASSET_YUNA_STANDING_FALLEN', x: 640, y: 400 };
const yuna306 = (scriptId, order, line, options) => record(scriptId, 'SCENE_INTRO', 'SCENE_3_06', order, [show([SEIN_ACT3, 'ASSET_YUNA_STANDING'], line)], options);
const SCENE_3_06 = [
  record('SCRIPT_SCENE_3_06_INTRO', 'SCENE_INTRO', 'SCENE_3_06', 1, [
    at('ASSET_BG_3_06', narrate('夜。王都が燃えている。大聖堂の前庭に、橙の光が落ちる。')),
    show(['ASSET_YUNA_STANDING_KNEEL'], narrate('ユナが、石畳へ掌を当てる。すぐに、離す。')),
    narrate('石の下の地脈が、北の穴の方角へ引かれている。'),
    show(['ASSET_ORFE_STANDING'], narrate('オルフェが、咳き込む。')),
    say('オルフェ', '埃のせいです。'),
    narrate('オルフェは笑う。'),
    show(['ASSET_SIGURD_STANDING'], narrate('シグルドが、遠い尖塔を見上げる。広場までを、目で測る。')),
    say('シグルド', '四百歩。'),
    show([], narrate('そのまま、尖塔へ上がっていく。')),
    narrate('前庭の北端に、地下の脱出路へ下りる口がある。'),
    narrate('聖堂の封鎖結界が、その口を塞いでいる。'),
    show(['ASSET_ZEFAL_STANDING'], narrate('大聖堂の扉から、白い法衣の男が降りてくる。枢機卿ゼファル。')),
    show(['ASSET_BALDES_STANDING_LEDGER', 'ASSET_ZEFAL_STANDING'], narrate('バルデスが、腰帯から入城記録を抜く。表紙の聖堂の印を、向ける。')),
    say('バルデス', '内門で記帳された者は、どこへ送られた。'),
    say('ゼファル', '天疵へ。あれは、塞ぐための疵ではない。'),
    narrate('バルデスは、記録を下ろさない。ユナとオルフェが、言葉を失う。'),
    say('ゼファル', '古い名を、虚穴という。'),
    say('ゼファル', '四百年、名簿の順に、あの穴へ注いできた。'),
    say('ゼファル', '天の頂へ還るべき御方のために。'),
    show([SEIN_ACT3, 'ASSET_ZEFAL_STANDING'], narrate('セインだけが、顔を上げる。')),
    narrate('バルデス、ユナ、オルフェ。セインは、三人の顔を順に見る。'),
  ]),
  record(
    'SCRIPT_SCENE_3_06_YUNA_RING',
    'SCENE_INTRO',
    'SCENE_3_06',
    2,
    [
      show([SEIN_ACT3, 'ASSET_YUNA_STANDING'], narrate('ユナが、セインの魂を覗き込む。')),
      say('ユナ', '……輪の傷がある。その燈で、戻ってきたのね。'),
    ],
    { condition: 'TotalRewindCount >= 1' },
  ),
  yuna306('SCRIPT_SCENE_3_06_YUNA_UNKNOWN', 3, say('ユナ', 'でも、この広場は初めて見る顔をしてる。'), {
    branchGroup: 'SCENE_3_06_YUNA',
    condition: 'TotalRewindCount >= 1 && ForeknownAt[SCENE_3_06] == False',
  }),
  yuna306('SCRIPT_SCENE_3_06_YUNA_KNOWN', 3, say('ユナ', 'ねえ、セイン。この広場、何度見たの？'), {
    branchGroup: 'SCENE_3_06_YUNA',
    condition: 'ForeknownAt[SCENE_3_06] == True',
  }),
  yuna306('SCRIPT_SCENE_3_06_YUNA_CLOSE', 4, narrate('セインは答えない。燈火を、掌で覆う。'), { condition: 'TotalRewindCount >= 1' }),
  record('SCRIPT_SCENE_3_06_CUE', 'BATTLE_CUE', 'SCENE_3_06:ENEMY_FIRST_ACT', 1, [
    narrate('光の槍が、ユナを貫く。'),
    narrate('ユナは、もう動かない。'),
    narrate('オルフェが、封鎖結界の前へ走る。'),
    narrate('バルデスは、結界の手前の防壁に就く。'),
  ]),
  record('SCRIPT_SCENE_3_06_CLEAR', 'SCENE_CLEAR', 'SCENE_3_06', 1, [
    stage([COURT_ORFE, COURT_BALDES, COURT_YUNA], at('ASSET_BG_3_06_AFTER', narrate('前庭の北端。封鎖結界が、消えている。'))),
    narrate('結界のあった所に、オルフェが倒れている。'),
    narrate('手前の防壁に、バルデスが立っている。立ったまま、動かない。'),
    narrate('遠い尖塔から、まだ矢が放たれている。'),
    narrate('セインは、脱出路の口へ降りていく。'),
  ]),
];

// [S-RETAINER-03] 種別A の残響（3-03 のクリア後）。共通の本文に、版ごとの結びを挟む。
const echo03 = (scriptId, foreknown, closing) =>
  record(
    scriptId,
    'SCENE_CLEAR',
    null,
    1,
    [
      narrate('マレンの帳面が、床に開いて落ちている。'),
      narrate('罫線の割り付け。勘定科目の並び。カルナ商会の台帳と、寸分違わない。'),
      narrate('燈の中で、芯の火が細く傾く。'),
      at('ASSET_BG_3_03_ECHO', narrate('荷台の上に、台帳が開いている。「封印儀式・供物輸送」の頁。')),
      narrate('荷台に積んだ人数。聖堂の受領証の人数。数は、三分の一ほどに減る。'),
      narrate('残りは毎回、「輸送中の欠損」として締められている。五年分。'),
      narrate('行き先の欄は、最後の頁まで〈天疵〉。'),
      narrate('娘は、台帳を差し出しかける。'),
      narrate(closing),
      narrate('娘は台帳を外套へ戻す。二度と、取り出さない。'),
      narrate('芯の火が、元の細さへ戻る。'),
    ],
    { branchGroup: 'ECHO_03', condition: `ForeknownAt[SCENE_1_02] == ${foreknown}` },
  );
const ECHO_03 = [
  echo03('SCRIPT_ECHO_03_KNOWN', 'True', '目の前の青年は、鐘のほうを見ない。台帳にも、手を伸ばさない。'),
  echo03('SCRIPT_ECHO_03_UNKNOWN', 'False', '目の前の青年が、鐘のほうを見る。'),
];

export const SCRIPTS_ACT_3 = [...SCENE_3_01, ...SCENE_3_02, ...SCENE_3_03, ...SCENE_3_04, ...SCENE_3_05, ...SCENE_3_06, ...ECHO_03];
