// [I-PLAN-MASTERGEN]［人が書く入力］解説マスタ（[M-DATA-HELPMASTER]）。要求集合の正本は [M-DATA-HELPS]。
// title / body を記す。body は共通キーのみで書き、実効値キーを用いない（[M-DATA-INTERP]［束の供給元］）。
// 機構キーを持つものの title は [M-DATA-HELPS] の表に従う。
// 生成AIによる執筆を含む（[I-PLAN-SUBMISSION]【AIの使用の開示】）。

export const HELPS = [
  // 急襲・召喚と仮身・削る打撃・斥け・招きは辞典専用、付与以降は機構キー・補正キーによる自動提示（unlock_key 非Null）
  {
    help_id: 'HELP_RUSH',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'ACTION',
    title: '急襲',
    body: '思考を待たずに打ち込める武技。構えのあいだも防御を保つため、相手の隙に差し込める。',
  },
  {
    help_id: 'HELP_SUMMON',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'ACTION',
    title: '召喚と仮身',
    body: '召喚は、マスターと同じ陣の空いたマスへ仮身（クリーチャー）を呼び出す。仮身は自ら考えて動く。新たに召喚すると、前の仮身は消える。仮身が倒れても勝敗は決まらない。',
  },
  {
    help_id: 'HELP_STRIP_VP',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'RESOURCE',
    title: '気を削る打撃',
    body: '命中した相手のVPを削る武技。VPが減ると、次の心気で充填できるPPが少なくなる。',
  },
  {
    help_id: 'HELP_STRIP_PP',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'RESOURCE',
    title: '力を削る打撃',
    body: '命中した相手のPPを削る武技。PPを失うと、PPを消費する武技を放てなくなる。',
  },
  {
    help_id: 'HELP_STRIP_AP',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'RESOURCE',
    title: '壁を削る打撃',
    body: '命中した相手のAPを削る武技。APは防御力の源であり、削られた壁は次の打撃を通しやすくなる。',
  },
  {
    help_id: 'HELP_INTERFERE',
    unlock_key: null, // [M-DATA-HELPS]「自動提示を状態に限る理由」辞典からのみ参照する
    category: 'ACTION',
    title: '斥け・招き',
    body: '命中した相手の陣の前列と後列を入れ替える武技。前列に当てて押しやるのが斥け、後列に当てて引き出すのが招き。構え中の技は、入れ替わった位置から届かなければ空を切る。',
  },
  {
    help_id: 'HELP_BUFF',
    unlock_key: 'BUFF_COST_HP',
    category: 'ACTION',
    title: '付与',
    body: '心気の中には、自らの性能を高める付与を持つものがある。付与はその戦いのあいだ残り、同じ性能への付与は大きい方が採られる。剥奪を受けると弱まる。',
  },
  {
    help_id: 'HELP_DEBUFF',
    unlock_key: 'DEBUFF_STEP_RECOVERY',
    category: 'ACTION',
    title: '減衰',
    body: '命中した相手の性能を下げる武技。減衰はその戦いのあいだ残り、浄化を持つ心気で取り払うまで消えない。',
  },
  {
    help_id: 'HELP_SLIP',
    unlock_key: 'SLIP',
    category: 'ACTION',
    title: '灼け',
    body: '命中した相手に灼けを残す武技。灼けを負った者は、アクションの硬直が明けるたびにHPを失う。浄化で弱められる。',
  },
  {
    help_id: 'HELP_COPY',
    unlock_key: 'COPY',
    category: 'ACTION',
    title: '写し取り',
    body: '命中した相手が直前に使った技を、写しとして自分のアクションに加える武技。写しは剥奪を受けて定着が薄れると失われる。',
  },
  {
    help_id: 'HELP_SEAL',
    unlock_key: 'SEAL',
    category: 'ACTION',
    title: '封印',
    body: '命中した相手が直前に使った技に、封を重ねる武技。封が満ちた技は使えず、構えの途中であれば中断される。浄化で解ける。',
  },
  // ［辞典専用（unlock_key は Null）］
  {
    help_id: 'HELP_RESOURCE_HP',
    unlock_key: null,
    category: 'RESOURCE',
    title: 'HP',
    body: '生命力。0になると倒れる。マスターが倒れた側の負けとなる。戦いの後も減ったまま持ち越し、供犠や幕の移り目で癒える。',
  },
  {
    help_id: 'HELP_RESOURCE_VP',
    unlock_key: null,
    category: 'RESOURCE',
    title: 'VP',
    body: '気の昂り。心気を使うたびに積み上がり、上限はない。積み上げたVPが多いほど、心気で充填できるPPが多くなる。',
  },
  {
    help_id: 'HELP_RESOURCE_PP',
    unlock_key: null,
    category: 'RESOURCE',
    title: 'PP',
    body: '技を放つ力。心気で、VPに応じた量まで引き上げる。武技や体勢の多くはPPを消費する。',
  },
  {
    help_id: 'HELP_RESOURCE_AP',
    unlock_key: null,
    category: 'RESOURCE',
    title: 'AP',
    body: '身を守る壁。体勢で張り直す。思考中はAPがそのまま防御力となり、構え中や硬直中はアクションの防御効率を掛けた値が防御力となる。アクションを終えるたびに減ることがある。',
  },
  {
    help_id: 'HELP_STEP_THOUGHT',
    unlock_key: null,
    category: 'STEP',
    title: '思考',
    body: '思考中のユニットは、一歩ごとに思考を蓄える。アクションごとに必要な思考（思）が決まっており、蓄えが届いたものから実行できる。中断を受けると蓄えは0に戻る。',
  },
  {
    help_id: 'HELP_STEP_STARTUP',
    unlock_key: null,
    category: 'STEP',
    title: '発生',
    body: '指示したアクションは、必要な発生（発）の歩数を経て発動する。発生のあいだに中断や封印を受けると、アクションは止まり、消費したものは戻らない。発生が0のアクションは、指示したその場で発動する。',
  },
  {
    help_id: 'HELP_STEP_RECOVERY',
    unlock_key: null,
    category: 'STEP',
    title: '硬直',
    body: '発動の後、必要な硬直（硬）の歩数を経て思考中へ戻る。硬直のあいだは中断を受けない。灼けを負っていれば、硬直が明けたときにHPを失う。',
  },
  {
    help_id: 'HELP_DEFENSE',
    unlock_key: null,
    category: 'STEP',
    title: '防御と命中',
    body: '武技は、攻撃力（攻）が相手の防御力（防）以上であれば命中し、下回れば回避される。回避された武技は、ダメージも中断も、どの効果も及ぼさない。防御力はAPとアクションの防御効率から決まる。',
  },
  {
    help_id: 'HELP_FIELD',
    unlock_key: null,
    category: 'ACTION',
    title: '隊列と射程',
    body: '戦場は横一列の4マス。左から自陣の後列・前列、敵陣の前列・後列と並ぶ。2体の距離は、隣り合えば1、ひとつ離れるごとに1ずつ増える。武技は、射程（射）以内の距離にいる敵すべてに届く。',
  },
  {
    help_id: 'HELP_SYSTEM_FLAGS',
    unlock_key: null,
    category: 'ACTION',
    title: '五つの系統',
    body: 'アクションは心気・武技・体勢・召喚・隊列交代の五つの系統を組み合わせてできている。複数の系統を持つアクションは、召喚、隊列交代、心気、武技、体勢の順に効果を表す。',
  },
  {
    help_id: 'HELP_INHERIT',
    unlock_key: null,
    category: 'PROGRESS',
    title: '継承',
    body: '戦いに勝つと、同行する従者は一人につき一度、倒した敵の技か最大HPのいずれかを受け継がせる。従者ごとの資質が、受け継ぐ技の性能を変える。従者を選んで受け継ぐものを決めておき、最後にまとめて継承する。継承するまでは、何度でも選び直せる。同じ技を複数の従者が選ぶと一つにまとまり、各項目は最も良い値が採られる。',
  },
  {
    help_id: 'HELP_SACRIFICE',
    unlock_key: null,
    category: 'PROGRESS',
    title: '供犠と補充',
    body: 'インターミッションで一度だけ、従者を一人焚いて、{HeroName}のHPを最大まで癒せる。焚いた従者は二度と戻らず、その枠は幕が移るまで空く。幕が移るとき、その幕の終わりに命を落とした者から、新たな従者を選んで加えられる。',
  },
  {
    help_id: 'HELP_CONTROLS',
    unlock_key: null,
    category: 'UI',
    title: '操作',
    body: '思考がたまると、アクションカードが使えるようになる。カードをクリックすると、その技を出す。まだ使えないカードをクリックすると、使えるようになるまで時間が進む。止まった時間は、カードやボタンのない余白をクリックすると進む。使える技があっても、出さずに待ってよい。心気でPPをため、PPを使う武技で敵のマスターのHPを0にすれば勝ちとなる。選び直したいときは「取消」で、直前に技を選べた場面へ戻れる。',
  },
  {
    help_id: 'HELP_WATCH',
    unlock_key: null,
    category: 'UI',
    title: '監視と時間停止',
    body: '戦いは自動で進み、監視している条件が新たに成り立ったときに時間が止まる。敵が武技や召喚に入ったときも、応じられる手があるか、自分の構えが断たれるか、自分に当たりそうなら止まる。敵の動きをすべて見届けるには、1歩進めるを使う。止まらなかった所へは、取消で戻れない。アクションカードにカーソルを乗せると右端に出る印 ❙❙ へ、さらに乗せると開く、止・中前・中後・避前・避後で監視を切り替える。初めから変えたカードでは、乗せなくても出たままになる。止は中断を受けずに発動できること、中前・中後は前列・後列への命中、避前・避後は前列・後列の敵からの被弾を免れうることを表す。隊列交代の止は、初めは切ってある。いずれも、そのアクションをいま実行できることを前提とする。',
  },
  {
    help_id: 'HELP_TIMELINE',
    unlock_key: null,
    category: 'UI',
    title: '未来予測',
    body: '盤面の上の帯は、いま構えている技がいつ発動し、いつ硬直が明けるかを示す。思考中の者はそのまま待つと仮定している。アクションに注目すると、それを指示した場合の先行きが重ねて描かれる。',
  },
  {
    help_id: 'HELP_REWIND',
    unlock_key: null,
    category: 'UI',
    title: '取消と再走',
    body: '取消は、戦いでは直前に技を選べた場面へ、インターミッションでは直前の継承や供犠の前へ戻る。継承も供犠もしていなければ、終えたばかりの戦いの、最後に技を選んだ場面へ戻る。再走は、いまの戦いの始まりか、過去のインターミッション、または最初の戦いの始まりまで戻る。戻った後に次の操作を確定すると、燈の数字がひとつ増える。',
  },
  {
    help_id: 'HELP_STUN',
    unlock_key: null,
    category: 'STEP',
    title: '中断',
    body: '中断を持つ武技が命中すると、構えている相手のアクションを中断させ、思考中の相手の蓄えを0に戻す。硬直中の相手には効かない。同じ歩で発動した技どうしは、互いに断たれない。',
  },
  {
    help_id: 'HELP_PURIFY_STRIP',
    unlock_key: null,
    category: 'ACTION',
    title: '浄化と剥奪',
    body: '浄化を持つ心気は、自らが負った減衰・灼け・封印を弱める。剥奪を持つ武技は、命中した相手の付与と写しを弱める。',
  },
  {
    help_id: 'HELP_ROOT_MARTIAL',
    unlock_key: null,
    category: 'ACTION',
    title: '終の一拍',
    body: 'マスターが初めから持つ、尽きることのない武技。命の拍を長く溜めてから放ち、射程の内の敵を一撃で倒す。',
  },
];
