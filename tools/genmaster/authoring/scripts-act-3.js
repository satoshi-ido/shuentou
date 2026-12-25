// [I-PLAN-MASTERGEN]［人が書く入力］脚本マスタ（[S-SCRIPT-SCHEMA]）のうち、アクト3の執筆済みの本文。
// 文体は [S-LANG-STYLE]。素材は各シーン項。レコードの組・order・condition は各シーン項の［版と脚本レコード］に従う。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

import { at, narrate, record, say, show, stage } from './scripts-acts-1-2.js';

const SEIN_ACT3 = 'ASSET_HERO_STANDING_COAT_ACT3';

// [S-BG-SCENE-3-01]「人物の画」。位置は背景の画の座標（画の下端の中央）。
const HUT_VEIN = { asset_id: 'ASSET_VEIN_STANDING_HOODED_SEATED_BARE', x: 480, y: 356 };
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
    stage([GATE_QUEUE], at('ASSET_BG_3_01', narrate('エルデン王国の王都カルデン。外郭の門をくぐると、内門がある。'))),
    narrate('内門の前に、避難民の列。脇の詰所で、一人ずつ名を記される。'),
    narrate('列は途切れない。中ほどで、老婆がつぶやく。'),
    say('老婆', 'もう封の順を待つしかあるまいよ。'),
    stage([], show(['ASSET_TARGA_STANDING'], narrate('大槌が振り下ろされる。詰所と内門の壁が、一撃で砕ける。'))),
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

export const SCRIPTS_ACT_3 = [...SCENE_3_01, ...SCENE_3_02];
