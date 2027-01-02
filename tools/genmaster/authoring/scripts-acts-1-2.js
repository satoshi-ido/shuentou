// [I-PLAN-MASTERGEN]［人が書く入力］脚本マスタ（[S-SCRIPT-SCHEMA]）のうち、
// 審査範囲（[I-PLAN-SUBMISSION]【審査範囲】、アクト1・2）に現れるレコードの本文。
// 文体は [S-LANG-STYLE]。素材は [S-SCENE-1-01]〜[S-SCENE-2-04]・[S-RETAINER-01]・[S-RETAINER-02]・[S-WAKE-01]〜[S-WAKE-03]。
// レコードの組・order・condition は各シーン項の［版と脚本レコード］と [S-SCRIPT-RECORDS] に従う。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

// 行は既定で入力を待つ（[S-SCRIPT-DIRECTIVE] WAIT_INPUT）。
export const narrate = (text) => ({ speaker: null, text, directives: ['WAIT_INPUT'] });
export const say = (speaker, text) => ({ speaker, text, directives: ['WAIT_INPUT'] });
// [S-SCRIPT-SCHEMA]「背景」この行から背景を切り替える（docs/asset-brief.md の差分の画）。省略した行は直前の背景を保つ。
export const at = (background, line) => ({ ...line, background });
// [S-SCRIPT-SCHEMA]「立ち絵」この行から立ち絵を差し替える（[M-UI-SCRIPT]【画面の構成】「立ち絵」）。省略した行は直前の立ち絵を保つ。
// 本文が述べる姿と食い違う画（膝をつくセインなど）は指さない。SCENE_INTRO の最後の行はバトル開始時の配置（セインと敵マスター）に揃える。
export const show = (figures, line) => ({ ...line, figures });
// 「場面の人物」この行から、立ち姿でない人物を背景の画の座標 (x, y) に置く（同「場面の人物」）。省略した行は直前を保つ。
export const stage = (staged, line) => ({ ...line, staged });
export const DARK_COAT = 45; // [M-UI-SCRIPT]「黒い外套の見え方」
const seatedVein = (x, y) => [{ asset_id: 'ASSET_VEIN_STANDING_HOODED_SEATED', x, y, brightness: DARK_COAT }];
const CHILDREN = { asset_id: 'ASSET_RINA_STANDING_CHILDHOOD', x: 478, y: 352 };
// [S-LOOK-SEIN]「差分 SHEATHED」バトルの外では剣を納める。開幕の脚本を読み終えた後に、画面が抜刀を示す（「剣を抜く所」）。
const SEIN = 'ASSET_HERO_STANDING_SHEATHED';
const SEIN_ACT2 = 'ASSET_HERO_STANDING_COAT_ACT2_SHEATHED';
const RINA_LAID = { asset_id: 'ASSET_RINA_STANDING_LAID', x: 222, y: 386 }; // 戦闘背景に重ねた位置（art/import.js）と揃える

export function record(scriptId, trigger, anchor, order, lines, { branchGroup = null, condition = null } = {}) {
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
      at(
        'ASSET_BG_1_01_OPENING',
        stage([{ asset_id: 'ASSET_HERO_STANDING_EMBRACE', x: 222, y: 398 }], narrate('灰が降る。グレンフィルの村に、赤黒い炎がくすぶっている。')),
      ),
      narrate('祠の前で、セインは膝をついている。'),
      narrate('腕の中に、リナがいる。胸に、爪の痕。息は、いま止まった。'),
      narrate('セインは傷を見ない。自分の両手を見ている。'),
      show(['ASSET_LEF_STANDING'], narrate('爪の主は祠の奥で背を丸めている。祠守のレフ。もう、人の形をしていない。')),
      show(['ASSET_VEIN_STANDING_HOODED_LANTERN', 'ASSET_LEF_STANDING'], narrate('目を上げると、黒い外套の男が立っている。頭巾の影に沈んで、顔は見えない。')),
      narrate('男は境の石の内へ入らない。頭巾は少女へ向いている。'),
      narrate('背に、黒鉄の壺が幾つもある。'),
      narrate('手に、黒鉄のランタン。火皿の底は赤い。燈火は立っていない。'),
      narrate('その奥で、芯が一本だけ灯っている。細く、長く、揺れている。'),
      narrate('ランタンが、セインの足元へ投げ落とされる。頭巾は、少女へ向いたまま。'),
      say('黒衣の男', 'その娘は、芯に結んだ。拾え。'),
      say('黒衣の男', 'それは、私が五百年前に捨てた燃え殻だ。'),
      show(['ASSET_LEF_STANDING'], narrate('男は立ち去る。')),
      narrate('腕の中が冷えていく。セインは祠の炉を見る。火は消えている。'),
      stage([RINA_LAID], at('ASSET_BG_1_01', narrate('リナを横たえ、胸の上で手を組ませる。'))),
      stage([], show([], at('ASSET_BG_1_01_IGNITE', narrate('ランタンを拾う。手が震えている。')))),
      narrate('こらえていた息が、火皿へかかる。'),
      narrate('赤が膨らむ。燈火が立つ。'),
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
      at('ASSET_BG_1_01_IGNITE', narrate('グレンフィルの村が、くすぶっている。')),
      narrate('祠の前に、リナが横たわっている。手は胸の上で組まれている。'),
      narrate('セインの手の中に、立ったばかりの燈火がある。'),
      narrate('吐いた息はまだ震えている。'),
    ],
    { branchGroup: 'SCENE_1_01_OPEN', condition: 'TotalRewindCount >= 1 && PlaythroughCount == 1' },
  ),
  record('SCRIPT_SCENE_1_01_INTRO', 'SCENE_INTRO', 'SCENE_1_01', 3, [
    stage([RINA_LAID], show([SEIN], narrate('セインは立ち上がる。'))),
    show([SEIN, 'ASSET_LEF_STANDING'], narrate('祠の奥で、レフが動く。瘴気に冒された爪が、今度はセインへ向く。')),
  ]),
  record('SCRIPT_SCENE_1_01_CLEAR', 'SCENE_CLEAR', 'SCENE_1_01', 1, [
    stage([RINA_LAID], narrate('レフの爪が、地に落ちる。')),
    narrate('セインはレフの手も、胸の上で組ませる。リナと同じ形に。'),
    narrate('リナの傍らで、息を一度だけ吐く。炉へ火を移すときの、小さな息。'),
    narrate('燈を提げて、境の石をまたぐ。小道は焼けた村へ下りていく。'),
  ]),
];

// [S-SCENE-1-02]
const SCENE_1_02 = [
  record('SCRIPT_SCENE_1_02_DECLARE', 'SCENE_INTRO', 'SCENE_1_02', 1, [
    at('ASSET_BG_1_02_HEARTH', narrate('険しい山道の上に、ドルン砦がある。辺境の防衛線。')),
    narrate('逃げてきた民が、炉端で、先の村の話をしている。セインは加わらない。'),
    narrate('子が泣き出す。'),
    say('老いた避難民', '泣くな。環に還れば、また灯る。'),
    narrate('子は泣き止む。老人は火を見たまま、足す。'),
    say('老いた避難民', '順が来ればな。灯るころには、わしのことなんぞ忘れとるがな。'),
    narrate('老人は火の番をしながら、聖堂の祈りを唱える。'),
    say('老いた避難民', '疵は天の傷口であり、天へ通じる。'),
    narrate('その一句で、セインだけが顔を上げる。'),
    narrate('天疵は大地に開いた疵。瘴気はそこから漏れる。'),
    show([SEIN, 'ASSET_ORBAN_STANDING'], narrate('大司教オルバンが、全員の前に立つ。')),
    say('オルバン', '環の子らよ。天疵の底には、疵に棲む主がいる。主を討てば疵は塞がり、瘴気は退く。'),
    say('オルバン', '王と枢機卿の裁可が下りれば、わたしが灰の入口で送り出そう。'),
    narrate('天疵へ向かうと答えたのは、一人。セインだった。'),
    show([SEIN], narrate('オルバンはすぐ次の村へ発つ。')),
  ]),
  record(
    'SCRIPT_SCENE_1_02_MEET_KNOWN',
    'SCENE_INTRO',
    'SCENE_1_02',
    2,
    [
      show([SEIN, 'ASSET_GARUD_STANDING'], at('ASSET_BG_1_02_HEARTH', narrate('大斧を担いだ髭の男が、セインの前に立つ。'))),
      say('ガルド', '天疵へ降りるってのは、お前か。名は？'),
      say('セイン', 'セイン。'),
      say('セイン', '……ガルド。'),
      narrate('男は、まだ名乗っていない。眉が、一瞬だけ寄る。'),
      say('ガルド', 'はっ。……まあいい。'),
      narrate('笑って、聞き流す。'),
      show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('隊商のミレイユが荷を検めている。値の付かない毛布を、荷台の子どもに掛ける。')),
      narrate('ミレイユは外套から帳簿を出し、セインへ差し出しかける。'),
      say('ミレイユ', '天疵へ行くのね。なら、これを——'),
      narrate('砦の鐘が鳴る。'),
      narrate('セインは鐘を見ない。帳簿にも、手を伸ばさない。'),
      narrate('ミレイユは帳簿を外套へ戻す。'),
    ],
    { branchGroup: 'SCENE_1_02_MEET', condition: 'ForeknownAt[SCENE_1_02] == True' },
  ),
  record(
    'SCRIPT_SCENE_1_02_MEET_UNKNOWN',
    'SCENE_INTRO',
    'SCENE_1_02',
    2,
    [
      show([SEIN, 'ASSET_GARUD_STANDING'], at('ASSET_BG_1_02_HEARTH', narrate('大斧を担いだ髭の男が、セインの前に立つ。'))),
      say('ガルド', '天疵へ降りるってのは、お前か。名は？'),
      say('セイン', 'セイン。'),
      say('ガルド', 'ガルドだ。鉄鎖の頭をやってる。'),
      show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('隊商のミレイユが荷を検めている。値の付かない毛布を、荷台の子どもに掛ける。')),
      narrate('ミレイユは外套から帳簿を出し、セインへ差し出しかける。'),
      say('ミレイユ', '天疵へ行くのね。なら、これを——'),
      narrate('砦の鐘が鳴る。'),
      narrate('セインは鐘を見る。'),
      narrate('ミレイユは帳簿を外套へ戻す。'),
    ],
    { branchGroup: 'SCENE_1_02_MEET', condition: 'ForeknownAt[SCENE_1_02] == False' },
  ),
  record('SCRIPT_SCENE_1_02_INTRO', 'SCENE_INTRO', 'SCENE_1_02', 3, [
    at('ASSET_BG_1_02_GATE', narrate('砦の主、辺境伯ドルンが瘴気に狂った。号令はまだ届く。兵はまだ従う。')),
    narrate('兵は居住区から押し寄せてくる。砦が、内側から崩れていく。'),
    narrate('出口は一つ。ドルンのいる広間の、向こうにある。'),
    show([SEIN, 'ASSET_MIREILLE_STANDING'], narrate('ミレイユは避難民を、門扉の先の回廊へ通す。')),
    narrate('腰から天秤の印章を外し、荷台の子どもに握らせる。'),
    say('ミレイユ', 'カルナ商会で、これを見せなさい。どの支店でも、引き受けるわ。'),
    narrate('自分は兵の来る側に残る。外套の上から、帳簿を押さえる。'),
    say('ミレイユ', '芯は残していくわ。'),
    show([SEIN, 'ASSET_GARUD_STANDING'], narrate('ガルドも残る。大斧を担いで、兵のほうを向く。')),
    say('ガルド', 'おい若いの、行け！　勘定は後でいい！'),
    show([SEIN, 'ASSET_DORN_STANDING'], at('ASSET_BG_1_02', narrate('セインが門扉をくぐる。二人が、背後で閉ざす。'))),
  ]),
  record('SCRIPT_SCENE_1_02_CUE', 'BATTLE_CUE', 'SCENE_1_02:ENEMY_HP_HALF', 1, [
    narrate('門扉の向こうの大斧の音が、間遠になっている。'),
  ]),
  record('SCRIPT_SCENE_1_02_CLEAR', 'SCENE_CLEAR', 'SCENE_1_02', 1, [
    narrate('ドルンが倒れる。出口が開く。'),
    narrate('避難民が、セインの後に続く。'),
    at('ASSET_BG_1_02_AFTER', narrate('背後の砦から、もう音はしない。')),
    narrate('セインは山道を下る。'),
    narrate('炉端の老人が、砦を振り返る。'),
    say('老いた避難民', 'あの髭の男も、帳簿の娘も、わしより若かった。'),
    say('老いた避難民', '……環の順が違う。'),
  ]),
  // 撃破後（巡礼小屋）。ヴェインがセインと行き合う最初の場面。話者欄は「男」とし、名を出さない。
  // セインが輪郭で男を知ることだけを示し、1-01 の男だと地の文で断定しない（[S-SCENE-1-02]［設計注記］）。
  record('SCRIPT_SCENE_1_02_CLEAR_PILGRIM', 'SCENE_CLEAR', 'SCENE_1_02', 2, [
    stage(seatedVein(490, 415), at('ASSET_BG_1_02_PILGRIM', narrate('下りきった辻に、巡礼の小屋がある。'))),
    narrate('炉の前に、黒い外套の男が座っている。頭巾を被り、背に黒鉄の壺を負っている。'),
    narrate('セインはその輪郭を知っている。'),
    narrate('男は炉の火だけを見ている。セインの燈は見ない。'),
    say('男', '降りるのか。'),
    say('セイン', '降りる。'),
    say('男', '底の主を討てば、疵は塞がる。聖堂の説教だが、それは嘘ではない。'),
    narrate('男は名乗らない。'),
    narrate('避難民の子が、男に名を訊きかける。老人が、その肩を引く。'),
    say('老いた避難民', '巡礼さまに名を訊くもんじゃない。'),
  ]),
  // 撃破後（縁の話を聞いた道行きに限る）。男が燈を見ない理由を 5-10 で聞いたセインの所作（[S-CHAR-VEIN-COMPANION]）。
  record(
    'SCRIPT_SCENE_1_02_CLEAR_PILGRIM_KNOWN',
    'SCENE_CLEAR',
    'SCENE_1_02',
    3,
    [
      stage(seatedVein(490, 415), at('ASSET_BG_1_02_PILGRIM', narrate('男が、燈火から顔を背ける。'))),
      narrate('セインは燈を、男から遠い手へ持ち替える。'),
      narrate('男は気づかない。'),
    ],
    { condition: 'Close510Heard == True' },
  ),
];

// [S-SCENE-2-01]（版の表を持たないため、舞台・開幕・情景描写を INTRO にまとめる）
const SCENE_2_01 = [
  record('SCRIPT_SCENE_2_01_INTRO', 'SCENE_INTRO', 'SCENE_2_01', 1, [
    narrate('王都への道はシャルムを通る。並木道は灰に覆われている。'),
    stage(seatedVein(950, 393), at('ASSET_BG_2_01_INN', narrate('街道の入口に、宿場が一軒だけ残っている。'))),
    narrate('山道の小屋にいた男が、炉の脇に座っている。顔は炉へ向いている。'),
    show([SEIN_ACT2], narrate('日が傾く。宿の主人が、セインの燈に目を留める。')),
    say('宿の主人', 'その燈、どこまで提げていくんだい。'),
    say('セイン', '天疵まで。'),
    narrate('主人は眉を寄せ、立ち枯れた並木を見る。'),
    say('宿の主人', 'このあたりも、環が細くなった。'),
    say('宿の主人', '……泊まっていきな。燈を借りたら朝まで返すな、だ。'),
    narrate('主人は部屋の鍵を卓に置く。巡礼の男は顔を上げない。'),
    say('セイン', '礼を言う。'),
    stage([], at('ASSET_BG_2_01', narrate('鍵は卓に残る。セインは日の沈む街道へ出ていく。男はまだ炉の前にいる。'))),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING'], narrate('白く乾いた灰の上に、腑分け師ヴォルグがいる。')),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING', 'ASSET_STITCHED_STANDING'], narrate('ヴォルグが触れると、死体が立つ。倒せば、次が立つ。死体は、足りている。')),
    show([SEIN_ACT2, 'ASSET_KAI_STANDING'], narrate('街道の半ばで、少年がセインの前に立つ。避難の列を迎えに来た斥候。')),
    say('斥候の少年', '天疵へ？　なら、シャルムの北門までは一緒だ。抜け道を知ってる。'),
    narrate('少年はカイと名乗る。もう、先を歩いている。'),
    narrate('カイは轍を指でなぞる。避難の列の跡。抜け道の話になると、早口になる。'),
    say('カイ', '半年前に見つけた道だ。細いけど、誰も知らない。瓦礫ひとつ無いんだぜ。'),
    show([SEIN_ACT2, 'ASSET_VOLG_STANDING'], narrate('その先に、ヴォルグが立っている。')),
  ]),
  // 撃破後。ヴォルグは芯結びを知らず、死体を扱ってきた勘で温みだけを感じ取る（[S-SCENE-2-01]［設計注記］）。
  record('SCRIPT_SCENE_2_01_CLEAR', 'SCENE_CLEAR', 'SCENE_2_01', 1, [
    narrate('ヴォルグが灰の上に倒れる。死体も、もう立たない。'),
    say('ヴォルグ', '……その燈。人の温みがする。'),
    say('ヴォルグ', 'なんだ。同じ商売か。'),
    narrate('セインは答えない。燈を提げ直す。'),
  ]),
];

// [S-SCENE-2-02]
const SCENE_2_02 = [
  record('SCRIPT_SCENE_2_02_INTRO', 'SCENE_INTRO', 'SCENE_2_02', 1, [
    narrate('自由都市シャルムの市場跡。並んでいるのは、避難民だけだ。'),
    show([SEIN_ACT2, 'ASSET_KAI_STANDING'], narrate('カイは避難の列に付いて、ここで別れる。')),
    say('カイ', '列を寝床へ入れたら、広場で待ってる。北門へは、そこからだ。'),
    show([], narrate('家族を亡くした男が、瓦礫の前から動かない。隣の老人が、肩に手を置く。')),
    say('老人', '灰を数えるな。'),
    say('家族を亡くした男', '……二度は灯らぬ、か。'),
    show([SEIN_ACT2], narrate('老人はセインにも言う。')),
    say('老人', 'あんたもだ。灰を数えるな。'),
    say('セイン', '数えていない。憶えているだけだ。'),
    narrate('配給の列に、小皿を両手で包んだ女がいる。炉の種火が、一つ載っている。'),
    narrate('前の男が振り返る。皿を見て、黙る。'),
    say('配給の列の女', '名簿に読まれたの、うちの人。送りの日まで、これは消さないの。'),
    narrate('誰も、それ以上を尋ねない。'),
  ]),
  // 芯の版。焚かれた芯が燈に残る道行きでは、焼け縮れた芯を見る（[S-SCENE-2-02]［設計注記］）。
  record(
    'SCRIPT_SCENE_2_02_WICK_LIT',
    'SCENE_INTRO',
    'SCENE_2_02',
    2,
    [show([SEIN_ACT2], narrate('セインは皿の火を見る。燈の中の、一本の芯を見る。'))],
    { branchGroup: 'SCENE_2_02_WICK', condition: 'AshCoreCount == 0' },
  ),
  record(
    'SCRIPT_SCENE_2_02_WICK_ASH',
    'SCENE_INTRO',
    'SCENE_2_02',
    2,
    [show([SEIN_ACT2], narrate('セインは皿の火を見る。燈の中の、焼け縮れた芯を見る。'))],
    { branchGroup: 'SCENE_2_02_WICK', condition: 'AshCoreCount >= 1' },
  ),
  record('SCRIPT_SCENE_2_02_SONG', 'SCENE_INTRO', 'SCENE_2_02', 3, [
    show([SEIN_ACT2, 'ASSET_ISH_STANDING'], narrate('市場の真ん中で、吟遊詩人イシュが歌い始める。')),
    narrate('歌を聞いた戦士から、武器を落とし、膝をつく。'),
    show([SEIN_ACT2, 'ASSET_TOTO_STANDING', 'ASSET_ISH_STANDING'], narrate('黄色い襷の子どもが、戸口を数えながら走り抜けていく。伝令のトト。')),
    narrate('ドルン砦が落ちた。どこへ伝えればいいかと、セインは尋ねる。'),
    say('トト', '……十五、十六。守備隊なら、魔導区の門だよ。'),
    say('トト', 'ついて来て、にいちゃん。……十七。'),
    show([SEIN_ACT2, 'ASSET_ISH_STANDING'], narrate('イシュの歌はまだ続いている。')),
  ]),
  record('SCRIPT_SCENE_2_02_CUE', 'BATTLE_CUE', 'SCENE_2_02:ENEMY_FIRST_ACT', 1, [
    say('イシュ', 'もう抗うな　抗った手も　膝をついた手も'),
    say('イシュ', '灰は同じ白さで埋めていく'),
    narrate('戦士たちは膝をつく。セインの歩調は変わらない。'),
  ]),
];

// [S-SCENE-2-03]
const SCENE_2_03 = [
  record('SCRIPT_SCENE_2_03_INTRO', 'SCENE_INTRO', 'SCENE_2_03', 1, [
    narrate('シャルムの魔導区。結界は消えた。空は雲一つなく晴れている。'),
    narrate('結界の燃料は、聖堂の巡回僧が来る前に尽きた。'),
    narrate('門で、守備兵が膝をついている。傍らに、倒れた同僚。'),
    say('守備兵', '……環に還ったか。'),
    show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], narrate('トトが、古文書館の司書を連れてくる。セルヴィスという老人。')),
    say('セルヴィス', '北門までの地図なら、館にあります。'),
    narrate('焼け残った書庫の前で、セルヴィスは足を止める。焦げた背表紙を、一冊ずつ読む。'),
    show([SEIN_ACT2, 'ASSET_CALVA_STANDING'], narrate('広場へ通じる路地に、異端の魔導士カルヴァがいる。黒い霧を放つ。')),
    narrate('霧に触れた手から、術の光が消える。光を失った者から、倒れていく。'),
  ]),
];

// [S-SCENE-2-04]
// 焚かれた芯が燈に残る道行き（ash）では、セルヴィスが目を留めるのは焼け縮れた芯である（[S-SCENE-2-04]［設計注記］）。
const sceneOpen204Head = (ash) => [
  show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], at('ASSET_BG_2_04_ARCHIVE', narrate('北門までの地図を取りに、古文書館へ寄る。案内は、セルヴィス。'))),
  narrate('灯りを受け取り、棚を一つずつ見て回る。'),
  narrate(ash ? 'セルヴィスは燈の中の、焼け縮れた芯に目を留める。何も言わない。' : 'セルヴィスはセインの燈に目を留める。何も言わない。'),
];
const SCENE_2_04_STAGE = [
  narrate('第七棚は開かれない。二人は地図を持って、広場へ向かう。'),
  show([], at('ASSET_BG_2_04', narrate('自由都市シャルム、防衛中央広場。もう、崩れかけている。'))),
  at('ASSET_BG_2_04_SKETCH', narrate('先に来ていたカイが、石畳に抜け道の略図を描いてみせる。')),
];

const SCENE_2_04 = [
  ...[false, true].flatMap((ash) => {
    const suffix = ash ? '_ASH' : '';
    const wick = ash ? 'AshCoreCount >= 1' : 'AshCoreCount == 0';
    return [
      record(
        `SCRIPT_SCENE_2_04_OPEN_KNOWN${suffix}`,
        'SCENE_INTRO',
        'SCENE_2_04',
        1,
        [
          ...sceneOpen204Head(ash),
          narrate('第七棚の前でだけ、セインは扉を見ない。'),
          narrate('セルヴィスは止まりかけ、また歩き出す。'),
          ...SCENE_2_04_STAGE,
          narrate('セインは路地の一本に目を留め、顔を上げる。'),
          narrate('カイは気づかない。説明を続ける。'),
        ],
        { branchGroup: 'SCENE_2_04_OPEN', condition: `ForeclearedAt[SCENE_2_04] == True && ${wick}` },
      ),
      record(
        `SCRIPT_SCENE_2_04_OPEN_UNKNOWN${suffix}`,
        'SCENE_INTRO',
        'SCENE_2_04',
        1,
        [
          ...sceneOpen204Head(ash),
          narrate('セインは第七棚の扉も見る。他の棚と同じように。'),
          ...SCENE_2_04_STAGE,
          narrate('セインはうなずく。'),
        ],
        { branchGroup: 'SCENE_2_04_OPEN', condition: `ForeclearedAt[SCENE_2_04] == False && ${wick}` },
      ),
    ];
  }),
  record('SCRIPT_SCENE_2_04_INTRO', 'SCENE_INTRO', 'SCENE_2_04', 2, [
    show([SEIN_ACT2, 'ASSET_SERVIS_STANDING'], narrate('セルヴィスは鍵束から一本を選り分け、袖口へ移す。')),
    show([SEIN_ACT2, 'ASSET_TOTO_STANDING'], narrate('トトは東区画の戸を順に唱える。唱え終わらないうちに、走り出す。')),
    narrate('広場の隅の老人が、その背へ言う。'),
    say('広場の老人', '天は数えぬよ、坊主。'),
    show([SEIN_ACT2, 'ASSET_KAI_STANDING'], narrate('カイは露店の跡から、萎れた花を一本拾う。そのまま、置き直す。')),
    show([SEIN_ACT2], narrate('カイは避難の列へ、セルヴィスは館へ、トトは東区画へ出ていく。')),
    narrate('北門への道はこの広場を通る。セインは残る。'),
    show([SEIN_ACT2, 'ASSET_ASHAL_STANDING'], narrate('広場が崩れる。瘴気結晶の巨腕が、振り下ろされる。')),
    narrate('巨腕は、天疵の使徒アシャルの背から伸びている。'),
  ]),
  record('SCRIPT_SCENE_2_04_CUE', 'BATTLE_CUE', 'SCENE_2_04:ENEMY_FIRST_ACT', 1, [
    narrate('カイ、セルヴィス、トト。三つの持ち場が、同時に潰える。'),
    narrate('背後で、悲鳴が一つずつ止んでいく。'),
  ]),
  record('SCRIPT_SCENE_2_04_CLEAR', 'SCENE_CLEAR', 'SCENE_2_04', 1, [
    at('ASSET_BG_2_04_AFTER', narrate('都市から、音が消える。')),
    narrate('セインは冷えた瓦礫の中に立っている。'),
  ]),
  record(
    'SCRIPT_SCENE_2_04_CLEAR_UNKNOWN',
    'SCENE_CLEAR',
    'SCENE_2_04',
    2,
    [
      at('ASSET_BG_2_04_AFTER_UNKNOWN', narrate('北門への途中、路地の口が瓦礫に塞がれている。')),
      narrate('カイが描いた路地の一本。避難の列の先頭が、折り重なって倒れている。'),
      narrate('崩れた古文書館の前を通る。'),
      narrate('瓦礫の隙間に、セルヴィスの袖口が見える。最奥の棚の前。扉の刻みは「七」。'),
      narrate('鍵束から、一本が抜かれている。棚の中は、見えない。'),
    ],
    { condition: 'ForeclearedAt[SCENE_2_04] == False' },
  ),
];

// [S-RETAINER-01] 種別D の残響。[S-RETAINER-01]「漏れる記憶」の要約を、本人の声と地の文へ書き起こす（[S-ECHO-DESIGN]）。
const ECHO_01 = record('SCRIPT_ECHO_01', 'SACRIFICE_CONFIRM', null, 1, [
  narrate('燈の中で、芯の火が一本だけ、大きく揺れる。'),
  stage([CHILDREN], at('ASSET_BG_1_01_ECHO', narrate('冬の朝の祠。炉の前に、九つの少女と、六つの少年。'))),
  say('リナ', '火口は、ここ。灰の上に、そっと置くの。'),
  say('リナ', '息はね、火口のすこし下に当てるの。上からだと、灰が舞っちゃうから。'),
  say('リナ', 'それで、待つの。赤くなるまで。……まだ。まだだよ。'),
  say('リナ', '強く吹いたら、消えちゃうよ。ちいさく、ながく。'),
  narrate('少年が息を吐く。言われたとおりに。火口の赤が、膨らむ。'),
  say('リナ', 'ついた。レフ、見て。セインがつけたよ。'),
  stage([CHILDREN, { asset_id: 'ASSET_LEF_STANDING_HUMAN', x: 1030, y: 352 }], narrate('戸口に、祠守のレフがいる。二人を引き取り、育てた男。')),
  narrate('レフは薪を下ろし、二人の頭に手を置く。'),
  narrate('芯の火が、元の細さへ戻る。'),
]);

// [S-RETAINER-02] 種別A の残響（2-02 のクリア後）。
const ECHO_02 = record('SCRIPT_ECHO_02', 'SCENE_CLEAR', null, 1, [
  narrate('歌は止んだ。燈の中で、芯の火が一本だけ、まだ揺れている。歌の拍とは合わない。'),
  narrate('燈の奥から、低い声が漏れる。'),
  say('ガルド', 'あの砦は持たねえ。抗うだけ損だ。'),
  say('ガルド', '……辺境伯の使いに、そう言った。前金が無えなら、鉄鎖は出せねえ。'),
  at('ASSET_BG_1_02_GATE', narrate('燈の奥に、別の夜が見える。')),
  narrate('半年の後。男は別の契約で、同じ砦の門をくぐる。'),
  narrate('広間から、狂った号令。居住区から、守備兵が押し寄せる。'),
  stage([{ asset_id: 'ASSET_GARUD_STANDING_GATE', x: 949, y: 398 }], narrate('門扉の前で、男は大斧を下ろす。扉の幅を、目で測る。')),
  say('ガルド', '持たねえとは言ったがな。'),
  say('ガルド', '誰も払わねえ門だ。なら、こいつは俺の勘定でいい。'),
  narrate('男の身体が、門を塞ぐ。'),
  narrate('芯の火が、歌の消えた拍へ、ゆっくりと戻っていく。'),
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
