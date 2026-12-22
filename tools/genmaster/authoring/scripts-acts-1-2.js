// [I-PLAN-MASTERGEN]［人が書く入力］脚本マスタ（[S-SCRIPT-SCHEMA]）のうち、
// 審査範囲（[I-PLAN-SUBMISSION]【審査範囲】、アクト1・2）に現れるレコードの本文。
// 素材は [S-SCENE-1-01]〜[S-SCENE-2-04]・[S-RETAINER-01]・[S-RETAINER-02]・[S-WAKE-01]〜[S-WAKE-03]。
// レコードの組・order・condition は各シーン項の［版と脚本レコード］と [S-SCRIPT-RECORDS] に従う。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

// 行は既定で入力を待つ（[S-SCRIPT-DIRECTIVE] WAIT_INPUT）。
const narrate = (text) => ({ speaker: null, text, directives: ['WAIT_INPUT'] });
const say = (speaker, text) => ({ speaker, text, directives: ['WAIT_INPUT'] });
// [S-SCRIPT-SCHEMA]「背景」この行から背景を切り替える（docs/asset-brief.md の差分の画）。省略した行は直前の背景を保つ。
const at = (background, line) => ({ ...line, background });
// [S-SCRIPT-SCHEMA]「立ち絵」この行から立ち絵を差し替える（[M-UI-SCRIPT]【画面の構成】「立ち絵」）。省略した行は直前の立ち絵を保つ。
// 本文が述べる姿と食い違う画（膝をつくセインなど）は指さない。SCENE_INTRO の最後の行はバトル開始時の配置（セインと敵マスター）に揃える。
const show = (figures, line) => ({ ...line, figures });
const SEIN = 'ASSET_HERO_STANDING';
const SEIN_ACT2 = 'ASSET_HERO_STANDING_COAT_ACT2';

function record(scriptId, trigger, anchor, order, lines, { branchGroup = null, condition = null } = {}) {
  return {
    script_id: scriptId,
    trigger,
    anchor,
    order,
    branch_group: branchGroup,
    condition,
    replay_on_rollback: true,
    lines,
  };
}

// [S-SCENE-1-01]
const SCENE_1_01 = [
  record(
    'SCRIPT_SCENE_1_01_PRE',
    'SCENE_INTRO',
    'SCENE_1_01',
    2,
    [
      at('ASSET_BG_1_01_OPENING', narrate('赤黒い炎が、まだくすぶっている。グレンフィルの村は、もう村の形をしていない。')),
      narrate('降り注ぐ灰の中、村の小さな祠の前で、セインは膝をついている。'),
      narrate('腕の中に、リナがいる。異形と化した祠守レフの爪に、胸を貫かれている。呼吸は、ついいましがた止まったばかりだった。'),
      narrate('セインは彼女の胸の傷を見ない。自分の両手を見ている。'),
      show(['ASSET_LEF_STANDING'], narrate('祠の奥では、異形となったレフが爪を地に垂らしたまま、背を丸めて動かない。')),
      show(['ASSET_VEIN_STANDING_HOODED_LANTERN', 'ASSET_LEF_STANDING'], narrate('目を上げると、漆黒の外套を纏い、頭巾を被った男が立っている。顔は頭巾の影に沈んでいて、見えない。')),
      narrate('男は祠の境の石の外にいて、一歩も内へ入らない。頭巾は腕の中の少女のほうへ向いていて、セインには向かない。'),
      narrate('背には、黒鉄の壺を幾つも負っている。'),
      narrate('男は黒鉄の古びたランタンを、胸の高さに掲げている。火皿の底が赤く熱を持っているだけで、燈火は立っていない。'),
      narrate('その奥で、一本だけ据えられた芯が、音もなく灯っている。細く、長く、揺れている。'),
      narrate('男は少女のほうを向いたまま、ランタンをセインの足元へ投げ落とす。'),
      say('黒衣の男', 'その娘は、芯に結んだ。拾え。'),
      say('黒衣の男', 'それは、私が五百年前に捨てた燃え殻だ。'),
      show(['ASSET_LEF_STANDING'], narrate('男は、そのまま立ち去る。')),
      narrate('腕の中の身体から、もう体温が引き始めている。セインは、消えた祠の炉のほうへ目をやる。'),
      narrate('リナを地に横たえ、その手を胸の上で組ませる。'),
      show([], at('ASSET_BG_1_01_IGNITE', narrate('それから、震える手でランタンを拾い上げる。'))),
      narrate('こらえていた息が、震えたまま火皿へかかる。'),
      narrate('火皿の赤が膨らみ、燈火が立つ。'),
    ],
    { branchGroup: 'SCENE_1_01_OPEN', condition: 'TotalRewindCount == 0' },
  ),
  // 着地（1周目の巻き戻し）。情景だけを示し、回帰には触れない（[S-SCENE-1-01]［設計注記］）。
  // 画は燈火が立つ画で、枠にリナを入れない（[S-BG-SCENE-1-01]）。横たえられたリナは地の文だけが示す。
  record(
    'SCRIPT_SCENE_1_01_LANDING',
    'SCENE_INTRO',
    'SCENE_1_01',
    2,
    [
      at('ASSET_BG_1_01_IGNITE', narrate('赤黒い炎が、くすぶっている。グレンフィルの村の、焼け跡。')),
      narrate('祠の前に、胸の上で手を組んだリナが横たえられている。'),
      narrate('セインの手の中で、立ったばかりの燈火が揺れている。'),
      narrate('吐いた息は、まだ震えている。'),
    ],
    { branchGroup: 'SCENE_1_01_OPEN', condition: 'TotalRewindCount >= 1 && PlaythroughCount == 1' },
  ),
  record('SCRIPT_SCENE_1_01_INTRO', 'SCENE_INTRO', 'SCENE_1_01', 3, [
    show([SEIN], narrate('セインは立ち上がる。')),
    show([SEIN, 'ASSET_LEF_STANDING'], narrate('立ち上がった彼へ、瘴気に冒され異形の怪物と化したレフが襲い来る。')),
  ]),
  record('SCRIPT_SCENE_1_01_CLEAR', 'SCENE_CLEAR', 'SCENE_1_01', 1, [
    narrate('レフの爪が、地に落ちる。'),
    narrate('セインはレフの手も、リナと同じように胸の上で組ませる。'),
    narrate('それからリナの傍らに膝をつき、炉へ火を移すときの小さな息を、一度だけ吐く。'),
    narrate('燈を提げて境の石をまたぎ、左手の小道を、焼けた村のほうへ下りていく。'),
  ]),
];

// [S-SCENE-1-02]
const SCENE_1_02 = [
  record('SCRIPT_SCENE_1_02_DECLARE', 'SCENE_INTRO', 'SCENE_1_02', 1, [
    at('ASSET_BG_1_02_HEARTH', narrate('険しい山道にそびえる辺境の防衛線、ドルン砦。')),
    narrate('砦へ逃げ込んだ辺境の民が、炉端で先の村の被害を語り合っている。セインもそこにいるが、会話には加わらない。'),
    narrate('泣き出した子に、老いた避難民が言い聞かせる。'),
    say('老いた避難民', '泣くな。環に還れば、また灯る。'),
    narrate('子が泣き止む。老人は火を見たまま、独り言のように足す。'),
    say('老いた避難民', '順が来ればな。灯るころには、わしのことなんぞ忘れとるがな。'),
    narrate('同じ老人が、火の番をしながら、聖堂の祈りの文句を低く唱える。'),
    say('老いた避難民', '疵は天の傷口であり、天へ通じる。'),
    narrate('その一句のところで、セインだけが顔を上げる。'),
    narrate('大司教オルバンが、砦に集まった全員の前に立つ。'),
    say('オルバン', '環の子らよ。天疵の底には、疵に棲む主がいる。主を討てば疵は塞がり、瘴気は退く。'),
    say('オルバン', '王と枢機卿の裁可が下りれば、わたしが灰の入口で送り出そう。'),
    narrate('応じて天疵へ向かうと答えたのは、セイン一人だった。'),
    narrate('オルバンは宣告を終えるとすぐ、次の村へ発つ。'),
  ]),
  record(
    'SCRIPT_SCENE_1_02_MEET_KNOWN',
    'SCENE_INTRO',
    'SCENE_1_02',
    2,
    [
      show([SEIN, 'ASSET_GARUD_STANDING'], at('ASSET_BG_1_02_HEARTH', narrate('大斧を担いだ髭の男が、天疵へ行くと答えた青年の前に立つ。'))),
      say('ガルド', '天疵へ降りるってのは、お前か。名は？'),
      say('セイン', 'セイン。'),
      say('セイン', '……ガルド。'),
      narrate('名乗った覚えのない名を呼ばれて、男は一瞬だけ眉を寄せる。'),
      say('ガルド', 'はっ。……まあいい。'),
      narrate('ガルドは笑って聞き流す。'),
      show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('荷馬車の脇では、隊商の女が荷を検めている。値の付かない古い毛布を、荷台の子どもへ掛けてやる。')),
      narrate('女は外套の内側から一冊の帳簿を取り出し、セインのほうへ差し出しかける。'),
      say('ミレイユ', '天疵へ行くのね。なら、これを——'),
      narrate('そのとき、砦の鐘が鳴る。'),
      narrate('セインは鐘のほうを見ない。帳簿にも、手を伸ばさない。'),
      narrate('受け取る素振りが返らないので、ミレイユはそのまま帳簿を外套の内側へ戻す。'),
    ],
    { branchGroup: 'SCENE_1_02_MEET', condition: 'ForeknownAt[SCENE_1_02] == True' },
  ),
  record(
    'SCRIPT_SCENE_1_02_MEET_UNKNOWN',
    'SCENE_INTRO',
    'SCENE_1_02',
    2,
    [
      show([SEIN, 'ASSET_GARUD_STANDING'], at('ASSET_BG_1_02_HEARTH', narrate('大斧を担いだ髭の男が、天疵へ行くと答えた青年の前に立つ。'))),
      say('ガルド', '天疵へ降りるってのは、お前か。名は？'),
      say('セイン', 'セイン。'),
      say('ガルド', 'ガルドだ。鉄鎖の頭をやってる。'),
      show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('荷馬車の脇では、隊商の女が荷を検めている。値の付かない古い毛布を、荷台の子どもへ掛けてやる。')),
      narrate('女は外套の内側から一冊の帳簿を取り出し、セインのほうへ差し出しかける。'),
      say('ミレイユ', '天疵へ行くのね。なら、これを——'),
      narrate('そのとき、砦の鐘が鳴る。'),
      narrate('セインは鐘のほうへ顔を向ける。'),
      narrate('ミレイユは帳簿を外套の内側へ戻す。'),
    ],
    { branchGroup: 'SCENE_1_02_MEET', condition: 'ForeknownAt[SCENE_1_02] == False' },
  ),
  record('SCRIPT_SCENE_1_02_INTRO', 'SCENE_INTRO', 'SCENE_1_02', 3, [
    at('ASSET_BG_1_02_GATE', narrate('砦の主である辺境伯ドルンが、発狂した。防衛線は、内側から崩れ始める。')),
    narrate('広間から回廊を伝って、狂った主の号令が響く。それを受けた守備兵が、居住区から押し寄せてくる。'),
    narrate('砦の外へ出る道は、ドルンが立つ広間を抜けるほかにない。'),
    show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('ミレイユは避難民を門扉の回廊側へ通し、広間の手前の回廊に身を寄せさせる。')),
    narrate('それから腰の天秤の印章を外し、毛布を掛けた荷台の子どもの手に握らせる。'),
    say('ミレイユ', 'これを持っていれば、カルナ商会のどの支店でも、あなたを引き受けてくれる。'),
    narrate('ミレイユは門扉の居住区側に残り、外套の上から帳簿を押さえる。'),
    say('ミレイユ', '芯は残していくわ。'),
    show([SEIN, 'ASSET_GARUD_STANDING'], narrate('ガルドは大斧を担ぎ、押し寄せる兵の側に立つ。')),
    say('ガルド', 'おい若いの、行け！　勘定は後でいい！'),
    show([SEIN, 'ASSET_DORN_STANDING'], at('ASSET_BG_1_02', narrate('セインが門扉をくぐると、二人は背後で門扉を閉ざす。'))),
  ]),
  record('SCRIPT_SCENE_1_02_CUE', 'BATTLE_CUE', 'SCENE_1_02:ENEMY_HP_HALF', 1, [
    narrate('門扉の向こうから届いていた大斧の音が、いつのまにか間遠になっている。'),
  ]),
  record('SCRIPT_SCENE_1_02_CLEAR', 'SCENE_CLEAR', 'SCENE_1_02', 1, [
    narrate('ドルンが倒れる。セインは広間を抜けて、砦の外へ出る。'),
    narrate('回廊に身を寄せていた避難民が、その後に続く。'),
    at('ASSET_BG_1_02_AFTER', narrate('背後の砦からは、もう何の音もしない。')),
    narrate('セインは山道を下りはじめる。'),
    narrate('炉端で子に言い聞かせていた老人が、砦を振り返る。'),
    say('老いた避難民', 'あの髭の男も、帳簿の娘も、わしより若かった。……環の順が違う。'),
  ]),
  // 撃破後（巡礼小屋）。ヴェインがセインと行き合う最初の場面。話者欄は「男」とし、名を出さない。
  // セインが輪郭で男を知ることだけを示し、1-01 の男だと地の文で断定しない（[S-SCENE-1-02]［設計注記］）。
  record('SCRIPT_SCENE_1_02_CLEAR_PILGRIM', 'SCENE_CLEAR', 'SCENE_1_02', 2, [
    at('ASSET_BG_1_02_PILGRIM', narrate('山道を下りきった辻に、巡礼の小屋が一つある。')),
    narrate('炉の前に、頭巾を被った黒い外套の男が座っている。背には、黒鉄の壺を幾つも負っている。'),
    narrate('セインは、その輪郭に見覚えがある。'),
    narrate('男は炉の火から顔を上げない。セインの提げた燈のほうも見ない。'),
    say('男', '降りるのか。'),
    say('セイン', '降りる。'),
    say('男', '底の主を討てば、疵は塞がる。聖堂の説教だが、それは嘘ではない。'),
    narrate('セインは何も問わない。男も名乗らない。'),
    narrate('後ろから小屋を覗き込んだ避難民の子が、男に名を訊きかける。老人が、その肩を引く。'),
    say('老いた避難民', '巡礼さまに名を訊くもんじゃない。'),
  ]),
  // 撃破後（縁の話を聞いた道行きに限る）。男が燈を見ない理由を 5-10 で聞いたセインの所作（[S-CHAR-VEIN-COMPANION]）。
  record(
    'SCRIPT_SCENE_1_02_CLEAR_PILGRIM_KNOWN',
    'SCENE_CLEAR',
    'SCENE_1_02',
    3,
    [
      narrate('男が燈火から顔を背けて、座り直す。'),
      narrate('セインは、燈を男から遠い側の手へ持ち替える。'),
      narrate('男は気づかない。'),
    ],
    { condition: 'Close510Heard == True' },
  ),
];

// [S-SCENE-2-01]（版の表を持たないため、舞台・開幕・情景描写を INTRO にまとめる）
const SCENE_2_01 = [
  record('SCRIPT_SCENE_2_01_INTRO', 'SCENE_INTRO', 'SCENE_2_01', 1, [
    narrate('シャルムへと続く並木道は、灰に覆われている。'),
    at('ASSET_BG_2_01_INN', narrate('街道の入口に、まだ戸を開けている宿場が一軒だけ残っている。')),
    narrate('炉の脇の長椅子に、山道の小屋で見た巡礼の男が、炉へ顔を向けて座っている。'),
    show([SEIN_ACT2], narrate('日が傾いたころ、宿の主人がセインの提げた燈に目を留める。')),
    say('宿の主人', 'その燈、どこまで提げていくんだい。'),
    say('セイン', '天疵まで。'),
    narrate('主人は眉を寄せ、立ち枯れた並木へ目をやる。'),
    say('宿の主人', 'このあたりも、環が細くなった。'),
    say('宿の主人', '……まあいい。燈を借りたら朝まで返すな、だ。'),
    narrate('主人は、空いた部屋の鍵を卓に置く。主人の言葉のあいだ、巡礼の男は炉から顔を上げない。'),
    say('セイン', '礼を言う。'),
    at('ASSET_BG_2_01', narrate('セインは鍵に手を触れずに、日の沈む街道へ出ていく。戸を出るときも、男はまだ炉の前にいる。')),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING'], narrate('白く乾いた灰の並木道に、腑分け師ヴォルグが立っている。')),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING', 'ASSET_STITCHED_STANDING'], narrate('ヴォルグが死体に瘴気を流し込むと、死体は使役体となって立ち上がる。倒しても、倒した端から、別の一体が起き上がる。')),
    show([SEIN_ACT2, 'ASSET_KAI_STANDING'], narrate('街道の半ばで、少年の斥候がセインの前に立つ。避難の列を迎えに、シャルムから出てきたのだという。')),
    say('斥候の少年', '天疵へ？　なら、シャルムの北門までは一緒だ。抜け道を知ってる。'),
    narrate('少年はカイと名乗り、先に立って歩き出す。'),
    narrate('カイは灰に残った轍を指でなぞり、避難の列が通った道を示していく。抜け道の話になると、彼は早口になる。'),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING'], narrate('その先の並木道に、ヴォルグが立ちふさがる。')),
  ]),
];

// [S-SCENE-2-02]
const SCENE_2_02 = [
  record('SCRIPT_SCENE_2_02_INTRO', 'SCENE_INTRO', 'SCENE_2_02', 1, [
    narrate('自由都市シャルムの市場跡は、避難民で溢れかえっている。'),
    narrate('家族を亡くした男が、瓦礫の前から動かない。隣の老人が、男の肩に手を置く。'),
    say('老人', '灰を数えるな。'),
    say('家族を亡くした男', '……二度は灯らぬ、か。'),
    show([SEIN_ACT2], narrate('老人は、同じ言葉をセインへも向ける。')),
    say('老人', 'あんたもだ。灰を数えるな。'),
    say('セイン', '数えていない。憶えているだけだ。'),
    narrate('配給の列に、小皿を両手で包んだ女が並んでいる。皿の上には、炉から分けた種火が一つ載っている。'),
    narrate('前に並ぶ男が振り返って何かを言いかけ、皿を見て黙る。'),
    say('配給の列の女', '名簿に読まれたの、うちの人。送りの日まで、これは消さないの。'),
    narrate('列の誰も、それ以上を尋ねない。'),
    narrate('セインは皿の火を見る。それから、自分の燈の中の一本の芯に、目を落とす。'),
    show([SEIN_ACT2, 'ASSET_ISH_STANDING'], narrate('市場の真ん中で、吟遊詩人イシュが低く歌い始める。')),
    narrate('歌を聞いた戦士から順に、武器を取り落として膝をつく。'),
    show([SEIN_ACT2, 'ASSET_TOTO_STANDING', 'ASSET_ISH_STANDING'], narrate('配給の列の脇を、黄色い襷の子どもが、戸口の数を小声で数えながら走り抜けていく。伝令の走り子の、トトである。')),
    narrate('セインは、ドルン砦が落ちたことをどこの詰所へ伝えればよいかを尋ねる。'),
    narrate('トトは数えるのをやめずに、守備隊なら魔導区の門にいると答え、ついて来いと手を振る。'),
    show([SEIN_ACT2, 'ASSET_ISH_STANDING'], narrate('市場の真ん中では、イシュの歌が続いている。')),
  ]),
  record('SCRIPT_SCENE_2_02_CUE', 'BATTLE_CUE', 'SCENE_2_02:ENEMY_FIRST_ACT', 1, [
    say('イシュ', 'もう抗うな　抗った手も　膝をついた手も'),
    say('イシュ', '灰は同じ白さで埋めていく'),
    narrate('膝をつく戦士たちのあいだを、セインは同じ歩調で進む。'),
  ]),
];

// [S-SCENE-2-03]
const SCENE_2_03 = [
  record('SCRIPT_SCENE_2_03_INTRO', 'SCENE_INTRO', 'SCENE_2_03', 1, [
    narrate('防衛結界の崩れたシャルムの魔導区。結界の消えた空は、雲一つなく晴れている。'),
    narrate('魔導区の門で、守備兵の一人が、倒れた同僚の傍らに膝をついている。'),
    say('守備兵', '……環に還ったか。'),
    show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], narrate('その門まで、トトが古文書館の司書を連れてくる。セルヴィスという老人である。')),
    say('セルヴィス', '北門までの地図なら、館にあります。'),
    narrate('焼け残った書庫の前で、セルヴィスが足を止める。焦げた背表紙の題を、一冊ずつ読み上げていく。'),
    show([SEIN_ACT2, 'ASSET_CALVA_STANDING'], narrate('中央広場へ通じる路地の只中に、異端の魔導士カルヴァが立ち、黒い霧を放つ。')),
    narrate('霧に触れた守備兵の手から、構えた術の光が消えていく。光を失った者から、倒れていく。'),
  ]),
];

// [S-SCENE-2-04]
const SCENE_2_04_OPEN_COMMON_HEAD = [
  show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], at('ASSET_BG_2_04_ARCHIVE', narrate('北門までの道筋を確かめるため、セインはセルヴィスの案内で古文書館へ地図を取りに寄る。'))),
  narrate('差し出された灯りを受け取り、棚を一つずつ見て回る。'),
  narrate('セルヴィスはセインの提げた燈に目を留め、何も言わずに後ろを歩く。'),
];
const SCENE_2_04_STAGE = [
  narrate('第七棚は開かれない。二人は地図を携えて、広場へ向かう。'),
  show([], at('ASSET_BG_2_04', narrate('崩れかけた自由都市シャルムの、防衛中央広場。'))),
  at('ASSET_BG_2_04_SKETCH', narrate('カイが石畳に、抜け道の略図を描いてみせる。')),
];

const SCENE_2_04 = [
  record(
    'SCRIPT_SCENE_2_04_OPEN_KNOWN',
    'SCENE_INTRO',
    'SCENE_2_04',
    1,
    [
      ...SCENE_2_04_OPEN_COMMON_HEAD,
      narrate('第七棚の前でだけ、セインは扉に目を向けず、次の棚へ移る。'),
      narrate('セルヴィスはその棚の前で止まりかけ、すぐに歩き出す。'),
      ...SCENE_2_04_STAGE,
      narrate('セインは略図の一本の路地に目を留め、何も言わずに顔を上げる。'),
      narrate('カイは気づかずに、説明を続ける。'),
    ],
    { branchGroup: 'SCENE_2_04_OPEN', condition: 'ForeclearedAt[SCENE_2_04] == True' },
  ),
  record(
    'SCRIPT_SCENE_2_04_OPEN_UNKNOWN',
    'SCENE_INTRO',
    'SCENE_2_04',
    1,
    [
      ...SCENE_2_04_OPEN_COMMON_HEAD,
      narrate('セインは第七棚の扉にも、他の棚と同じように目を向ける。'),
      ...SCENE_2_04_STAGE,
      narrate('セインは略図を見て、うなずく。'),
    ],
    { branchGroup: 'SCENE_2_04_OPEN', condition: 'ForeclearedAt[SCENE_2_04] == False' },
  ),
  record('SCRIPT_SCENE_2_04_INTRO', 'SCENE_INTRO', 'SCENE_2_04', 2, [
    show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], narrate('セルヴィスが腰の鍵束から鍵を一本だけ選り分け、袖口へ移す。')),
    show([SEIN_ACT2, 'ASSET_TOTO_STANDING'], narrate('トトが東区画の戸を順に唱え、唱え終わらないうちに走り出す。')),
    narrate('広場の隅の老人が、その背へ声をかける。'),
    say('広場の老人', '天は数えぬよ、坊主。'),
    show([SEIN_ACT2, 'ASSET_KAI_STANDING'], narrate('カイが露店の跡から萎れた花を一本拾い、そのまま置き直す。')),
    show([SEIN_ACT2], narrate('三人が、別々の方角へ出ていく。北門へ抜ける道は、この広場を通る。セインは広場に残る。')),
    show([SEIN_ACT2, 'ASSET_ASHAL_STANDING'], narrate('崩れ落ちる広場に、瘴気結晶の巨腕が振り下ろされる。')),
    narrate('巨腕は、天疵の使徒アシャルの背から伸びている。'),
  ]),
  record('SCRIPT_SCENE_2_04_CUE', 'BATTLE_CUE', 'SCENE_2_04:ENEMY_FIRST_ACT', 1, [
    narrate('都市の三箇所で、カイ、セルヴィス、トトの持ち場が、同時に潰えていく。'),
    narrate('背後で、悲鳴が一つずつ止んでいく。'),
  ]),
  record('SCRIPT_SCENE_2_04_CLEAR', 'SCENE_CLEAR', 'SCENE_2_04', 1, [
    at('ASSET_BG_2_04_AFTER', narrate('都市は沈黙する。')),
    narrate('セインは、冷たくなった瓦礫の中に立っている。'),
  ]),
  record(
    'SCRIPT_SCENE_2_04_CLEAR_UNKNOWN',
    'SCENE_CLEAR',
    'SCENE_2_04',
    2,
    [
      at('ASSET_BG_2_04_AFTER_UNKNOWN', narrate('北門へ向かう途中、セインは瓦礫に塞がれた路地の口を通る。')),
      narrate('カイが石畳に描いた路地の一本だった。避難の列の先頭が、そこで折り重なって倒れている。'),
      narrate('続いて、崩れた古文書館の前を通る。'),
      narrate('瓦礫の隙間に、最奥の棚の前で倒れたセルヴィスの袖口が見える。その棚の扉には「七」と刻まれている。'),
      narrate('鍵束からは、一本が抜かれている。棚の中は、見えない。'),
    ],
    { condition: 'ForeclearedAt[SCENE_2_04] == False' },
  ),
];

// [S-RETAINER-01] 種別D の残響。[S-RETAINER-01]「漏れる記憶」の要約を、本人の声と地の文へ書き起こす（[S-ECHO-DESIGN]）。
const ECHO_01 = record('SCRIPT_ECHO_01', 'SACRIFICE_CONFIRM', null, 1, [
  narrate('燈の中で、芯の火が一本だけ、大きく揺れる。'),
  narrate('冬の朝の祠。炉の前に、九つの少女と、六つの少年がしゃがんでいる。'),
  say('リナ', '火口は、ここ。灰の上に、そっと置くの。'),
  say('リナ', '息はね、火口のすこし下に当てるの。上からだと、灰が舞っちゃうから。'),
  say('リナ', 'それで、待つの。赤くなるまで。……まだ。まだだよ。'),
  say('リナ', '強く吹いたら、消えちゃうよ。ちいさく、ながく。'),
  narrate('少年が、言われたとおりに息を吐く。火口の赤が、ゆっくりと膨らむ。'),
  narrate('揺れていた芯の火が、元の細さへ戻る。'),
]);

// [S-RETAINER-02] 種別A の残響（2-02 のクリア後）。
const ECHO_02 = record('SCRIPT_ECHO_02', 'SCENE_CLEAR', null, 1, [
  narrate('歌の止んだ市場で、燈の中の芯の火が一本だけ、まだ揺れている。歌の拍から外れたまま、揺れが収まらない。'),
  narrate('燈の奥から、低い声が漏れる。'),
  say('ガルド', '砦は持たん。抗うだけ損だ。'),
  say('ガルド', '……そう言ってやったんだ、辺境伯の使いにな。前金が用意できねえってんなら、鉄鎖の頭数は出せねえ。'),
  narrate('燈は、その声に別の夜を重ねる。'),
  narrate('半年の後。男は隊商を護る別の契約で、同じ砦の門をくぐっている。'),
  narrate('広間から狂った号令が響き、守備兵が居住区から押し寄せる。'),
  narrate('居住区から回廊へ続く門扉の前で、男は大斧を下ろし、扉の幅を目で測る。'),
  say('ガルド', '持たねえとは言ったがな。'),
  say('ガルド', '誰も払わねえ門だ。なら、こいつは俺の勘定でいい。'),
  narrate('男は門扉の前に立ち、自分の身体で、そこを塞ぐ。'),
  narrate('揺れていた芯の火が、歌の消えた拍へ、ゆっくりと戻っていく。'),
]);

// [S-WAKE-01]〜[S-WAKE-03] 〈目覚め〉。台詞は各項の本文をそのまま行とし、各行に WAIT_INPUT を付す（[S-WAKE-DESIGN]【発火と再生】）。
const wake = (scriptId, attendantId, speaker, texts, options) =>
  record(scriptId, 'SACRIFICE_EXECUTE', attendantId, 1, texts.map((text) => say(speaker, text)), options);

const WAKES = [
  wake('SCRIPT_WAKE_01', 'ATTENDANT_01', 'リナ', [
    '……あったかい。',
    'ずっと、寒かったのに。',
    '……ああ、これ、わたしか。',
    'セイン。強く吹いたら、消えちゃうよ。',
    '……そっか。吹いてるんじゃないんだ。焚いてるんだね。',
    'ちゃんと、燃えてる？',
    '環に還れば、また灯るって、おばあちゃんたちは言ってたのにね。',
    'いいよ。ちゃんと、あったまってね。',
  ]),
  wake(
    'SCRIPT_WAKE_02_UNHEARD',
    'ATTENDANT_02',
    'ガルド',
    [
      '……暗えな。鎖の音がしねえ。',
      '代わりに、頭の上で火がぱちぱち鳴ってやがる。',
      '手の鎖が溶けてく。鳴らす腕のほうが、先に無くなってやがる。',
      '若いの。勘定は後でいいとは言ったがな。こういう取り立て方は聞いてねえぞ。',
      '……まあいい。後の勘定は、生きてる奴がやれ。',
    ],
    { branchGroup: 'WAKE_02', condition: 'EchoUnlocked[ECHO_02] == False' },
  ),
  wake(
    'SCRIPT_WAKE_02_HEARD',
    'ATTENDANT_02',
    'ガルド',
    [
      '……暗えな。鎖の音がしねえ。',
      '代わりに、頭の上で火がぱちぱち鳴ってやがる。',
      '手の鎖が溶けてく。鳴らす腕のほうが、先に無くなってやがる。',
      '前金が無えって断った門だ。塞ぎに戻っても、勘定は合わなかったらしいな。',
      '取っとけ。払い損ねた分だ。',
    ],
    { branchGroup: 'WAKE_02', condition: 'EchoUnlocked[ECHO_02] == True' },
  ),
  wake(
    'SCRIPT_WAKE_03_UNHEARD',
    'ATTENDANT_03',
    'ミレイユ',
    [
      '……帳場、閉めた覚えはないのだけど。',
      '……何か並んでる。一、二……数が合う。',
      '燃えてる。わたしの分が。',
      '差し引きは、あなたが付けておいて。',
      '記帳は、してあるわね。',
    ],
    { branchGroup: 'WAKE_03', condition: 'EchoUnlocked[ECHO_03] == False' },
  ),
  wake(
    'SCRIPT_WAKE_03_HEARD',
    'ATTENDANT_03',
    'ミレイユ',
    [
      '何か並んでる。……数が合う。',
      '燃えてる。わたしの分が。',
      'ねえ。あの帳面、結局あなたの手には渡らなかったわね。',
      'いいわ。わたしが最後の一行になる。',
      '……締めの勘定は、あなたがして。',
    ],
    { branchGroup: 'WAKE_03', condition: 'EchoUnlocked[ECHO_03] == True' },
  ),
];

export const SCRIPTS_ACTS_1_2 = [
  ...SCENE_1_01,
  ...SCENE_1_02,
  ...SCENE_2_01,
  ...SCENE_2_02,
  ...SCENE_2_03,
  ...SCENE_2_04,
  ECHO_01,
  ECHO_02,
  ...WAKES,
];
