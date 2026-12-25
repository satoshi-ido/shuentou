// [M-DATA-AUDIO-CUE]【戦闘の合奏】フレームドラムと大太鼓が噛み合う打楽器のリズム、管の旋律、低い弦の和音、聖堂の大鐘。
// 重低音の1拍を16の区切りに割り、4拍分の64区切りを1つの句とする。譜は句を連ね、読みやすさのため1拍ごとに '|' で区切る。
// 和音は1拍に1つとし、旋律は短い動機を繰り返して緊迫感をつくる。値はすべて暫定値。

export const SCORE_STEPS = 64; // 1句の区切りの数
export const STEPS_PER_PULSE = 16;

// 譜の1周期の句の数。通常のシーンは1句、各アクトの最後のシーンは2句、5-10 は4句とし、山場の戦いほど周期を長くする。
const LONG_PHRASES: Readonly<Record<string, number>> = {
  SCENE_1_02: 2,
  SCENE_2_04: 2,
  SCENE_3_06: 2,
  SCENE_4_08: 2,
  SCENE_5_10: 4,
};

export const phrasesOf = (sceneId: string): number => LONG_PHRASES[sceneId] ?? 1;

export type Voice =
  | 'DRUM_HIGH'
  | 'DRUM_LOW'
  | 'DRUM_BASS'
  | 'TAMBOURINE'
  | 'RATTLE'
  | 'CLAPPER'
  | 'HANDBELL'
  | 'BASS'
  | 'DULCIMER'
  | 'DULCIMER_HIGH'
  | 'SHAWM'
  | 'SHAWM_HIGH'
  | 'TRUMPET'
  | 'TRUMPET_HIGH'
  | 'RECORDER'
  | 'RECORDER_HIGH'
  | 'ORGAN'
  | 'ORGAN_HIGH'
  | 'STRINGS'
  | 'BELL';
export const VOICES: readonly Voice[] = [
  'DRUM_HIGH',
  'DRUM_LOW',
  'DRUM_BASS',
  'TAMBOURINE',
  'RATTLE',
  'CLAPPER',
  'HANDBELL',
  'BASS',
  'DULCIMER',
  'DULCIMER_HIGH',
  'SHAWM',
  'SHAWM_HIGH',
  'TRUMPET',
  'TRUMPET_HIGH',
  'RECORDER',
  'RECORDER_HIGH',
  'ORGAN',
  'ORGAN_HIGH',
  'STRINGS',
  'BELL',
];

// 【戦闘の合奏】「主導する声部」旋律を担う声部の組（低い一音と高い一音で1パート）。アクトごとに異なる楽器とし、
// そのアクトのボスの人物像に合わせる（2026-12-23）。act 1 はナチュラルトランペット（ドルンの号令）、act 2 はリコーダー（アシャルの祈り）、
// act 3 は小型のパイプオルガン（ゼファルの手続き）。act 4 以降は旋律を作るときに定める。
export const LEAD_VOICES: Readonly<Record<number, readonly Voice[]>> = {
  1: ['TRUMPET', 'TRUMPET_HIGH'],
  2: ['RECORDER', 'RECORDER_HIGH'],
  3: ['ORGAN', 'ORGAN_HIGH'],
};

// 【戦闘の合奏】「単音の声部」管の声部と撥弦の低音は、一人の奏者のように一度に1音だけを鳴らす。次の音が鳴ると前の音を止める。
// 譜の休み（.）は前の音を延ばし、音の長さは次の音までとなる（資産の長さを超えない）。
// 値は奏者の名。管の2声部は一人の奏者が音域を分けて吹くものとし、一方の音が他方の音も止める。
export const MONOPHONIC: Readonly<Partial<Record<Voice, string>>> = {
  BASS: 'BASS',
  SHAWM: 'SHAWM',
  SHAWM_HIGH: 'SHAWM',
  TRUMPET: 'TRUMPET',
  TRUMPET_HIGH: 'TRUMPET',
  RECORDER: 'RECORDER',
  RECORDER_HIGH: 'RECORDER',
  ORGAN: 'ORGAN',
  ORGAN_HIGH: 'ORGAN',
};

// 資産がまだ無い声部の代わりに鳴らす声部。ショームの資産が揃うまで、同じ高さのダルシマーで鳴らす。
// ショームとダルシマーの声部は、元に戻せるよう資産とともに残す（どの譜でも鳴らさない）。
export const STAND_IN: Readonly<Partial<Record<Voice, Voice>>> = { SHAWM: 'DULCIMER', SHAWM_HIGH: 'DULCIMER_HIGH' };

// 音の高さを持つ声部。譜の数字は音階の度数を表し、資産（D の一音）の再生の速さを変えて鳴らす。
// 鐘は x を資産そのままの高さ（D）とし、数字で高さを変える。
const MELODIC: readonly Voice[] = ['BASS', 'DULCIMER', 'DULCIMER_HIGH', 'SHAWM', 'SHAWM_HIGH', 'TRUMPET', 'TRUMPET_HIGH', 'RECORDER', 'RECORDER_HIGH', 'ORGAN', 'ORGAN_HIGH', 'BELL'];

// 和音の声部。譜の数字は和音の根音の度数を表し、音階の音を3度ずつ重ねた三和音を同時に鳴らす。大文字は CHORD_VOICINGS の3音を鳴らす。
export const CHORDAL: readonly Voice[] = ['STRINGS'];
// 和音の音の上限（D3 からのセント）。資産を速く鳴らすほど音が短く細くなり、拍の途中で和音が消えるため、近い高さに収める。
const CHORD_TOP_CENTS = 700;
// 【戦闘の合奏】「和声の方針」和音の声部の大文字が表す3音（D3 からのセント）。根音は低音に任せ、7度・9度・11度を選んで置く。
// 音は A2〜A3 に収め、隣り合う半音を作らない。
export const CHORD_VOICINGS: Readonly<Record<string, readonly [number, number, number]>> = {
  A: [-200, 200, 700], // C・E・A（低音 D で Dm9）
  B: [0, 500, 700], // D・G・A（低音 B で Gadd9/B）
  C: [-200, 300, 700], // C・F・A（低音 A で F/A。E が加わると Fmaj7/A）
  D: [-200, 0, 500], // C・D・G（低音 G で Cadd9/G、低音 A で Am11）
  E: [0, 300, 700], // D・F・A（低音 B♭ で B♭maj7）
  F: [-200, 200, 500], // C・E・G（低音 B♭ で C/B♭）
  G: [-400, 0, 300], // B♭・D・F（低音 G で Gm7）
  H: [-400, 100, 500], // B♭・E♭・G（低音 B♭ で E♭/B♭）
};
// 【戦闘の合奏】「和音」次の和音が鳴ると、前の和音をこの長さ（秒）で引かせる。資産が1拍より長く続き、前の和音が濁って残るのを避ける。
export const CHORD_RELEASE_SEC = 0.1;
// 声部ごとの音量の倍率（暫定値）。続けて鳴る和音を、旋律より小さくする。
// リコーダーは倍音が少なく、低音の撥弦・高い太鼓・弦と同じ高さに重なって埋もれるため、大きくする（「祈りの旋律」）。オルガンも、弦の和音と低音に近い高さにあるため大きくする（「定めの旋律」）。高い太鼓・鳴子・撥弦の低音は、利用者が聴き比べて定めた大きさとする（【戦闘の合奏】「声部の大きさ」）。
export const VOICE_LEVEL: Readonly<Partial<Record<Voice, number>>> = { STRINGS: 0.5, RECORDER_HIGH: 2.2, ORGAN_HIGH: 2, DRUM_HIGH: 0.8, RATTLE: 0.4, HANDBELL: 0.2, BASS: 0.7 };

// 【戦闘の合奏】「音階」D の和声的短音階（D・E・F・G・A・B♭・C♯）。1度を D とし、各度の D からの隔たり（セント）。
export const SCALE_CENTS: readonly number[] = [0, 200, 300, 500, 700, 800, 1100];
// 【戦闘の合奏】「音階」act 2 は D のドリア（D・E・F・G・A・B・C）とする（2026-12-22 の試み）。暗さを残しつつ、6度を上げて明るさを持たせる。
export const DORIAN_CENTS: readonly number[] = [0, 200, 300, 500, 700, 900, 1000];
// 【戦闘の合奏】「act 3 のフリギア」D・E♭・F・G・A・B♭・C。聖堂の教会旋法とし、導音を持たず E♭ から D へ下りて閉じる。
export const PHRYGIAN_CENTS: readonly number[] = [0, 100, 300, 500, 700, 800, 1000];
const ACT_SCALES: Readonly<Record<number, readonly number[]>> = { 2: DORIAN_CENTS, 3: PHRYGIAN_CENTS };
// シーンの音階（シーンIDの幕の番号で引く）。
export const scaleOfScene = (sceneId: string): readonly number[] => ACT_SCALES[Number(/^SCENE_(\d+)_/.exec(sceneId)?.[1])] ?? SCALE_CENTS;

export type Score = Readonly<Record<Voice, string>>;

// 【戦闘の合奏】「資産の補正」資産を測った音の高さと頭の無音のずれを直す。cents は再生の高さに足す値、leadSec は読み飛ばす頭の長さ（秒）、
// attackSec は音の途中から鳴らすときの立ち上がり（秒。単音の声部に限る）、lengthSec は鳴らす長さ（秒。打楽器に限る。省くと最後まで鳴らす）。
// ショームは膨らみ切った所から鳴らし、短い音と長い音の大きさをそろえる。
export const CORRECTION: Readonly<Partial<Record<Voice, { readonly cents?: number; readonly leadSec?: number; readonly attackSec?: number; readonly lengthSec?: number }>>> = {
  BASS: { cents: 22, leadSec: 0.022 },
  STRINGS: { cents: 9, leadSec: 0.03 },
  TAMBOURINE: { leadSec: 0.022 },
  // 鳴子は、続けて当たる初めの2打（約 0.09 秒の間隔）だけを鳴らす。後の打は区切りから外れ、太鼓とずれて聞こえる。
  RATTLE: { leadSec: 0.287, lengthSec: 0.19 },
  CLAPPER: { leadSec: 0.022 },
  // 手鐘の資産は約 3560Hz で鳴るため、D7 まで下げて鐘の D と響きを合わせる。
  HANDBELL: { cents: -720, leadSec: 0.045 },
  SHAWM: { leadSec: 0.4, attackSec: 0.02 },
  SHAWM_HIGH: { leadSec: 0.1, attackSec: 0.02 },
  // トランペットは吹き始めから音量が満ちるため、頭の無音だけを読み飛ばす。
  TRUMPET: { leadSec: 0.09 },
  TRUMPET_HIGH: { leadSec: 0.07 },
  // リコーダーの低い一音の資産は D5 で鳴るため、1オクターブ下げて D4 とする（どの譜でも鳴らさない）。
  RECORDER: { cents: -1209, leadSec: 0.14 },
  RECORDER_HIGH: { cents: -8, leadSec: 0.04 },
  // オルガンは音量が満ちた所から鳴らす。資産は D3 と D4 で鳴る（求めた高さより1オクターブ低く、旋律をその音域で書く）。
  ORGAN: { leadSec: 0.1, attackSec: 0.02 },
  ORGAN_HIGH: { leadSec: 0.1, attackSec: 0.02 },
};

// 【戦闘の合奏】「強弱」打楽器の一打の大きさ（資産の音量に対する倍率。暫定値）。X は強打、x は普通、o は弱い打。
// 単音の声部の - は音を止める（無音の一打で前の音を断つ）。
const MARK_GAIN: Readonly<Record<string, number>> = { X: 1.4, o: 0.4, '-': 0 };

// 【戦闘の合奏】「重ね方」各アクトの最初のシーンの譜を基準とし（act 1・2 は 2026-12-21 より前の 1-01・2-01 の譜。act 3 以降は
// 土台（低い太鼓・大太鼓・拍の頭の D の鐘）にそのアクトの打楽器の1パートを足した形）、シーンが進むごとに前のシーンの譜に
// 1パートを足す。足す順は、打楽器のパート（ACT_RHYTHMS の順）→ 和音 → 旋律とする。
// 打楽器のパートは割り当てた声部の譜に打を足す（前の打は残す）。足した譜は、同じアクトの後のシーンでも変えない。
// アクトの最後のシーンは旋律を足して2句とする（act 1 は2シーンのため、1-02 で和音と旋律を共に足す）。
const BASE: Readonly<Partial<Record<Voice, string>>> = {
  DRUM_LOW: 'x.......x.......',
  DRUM_BASS: 'x...............',
  BELL: 'x...............',
};
const REST = '................';

// act 1・2 の最初のシーンの譜（2026-12-21 より前の譜に、2026-12-22 に拍ごとの変化を付けた）。土台の声部も、このアクトでは下記で置き換える。
// 4拍を、基本の形・変化・基本の形・次の句へのつなぎとし、1拍や2拍の短い繰り返しに聞こえないようにする。
const ACT_FIRST: Readonly<Record<number, Partial<Record<Voice, string>>>> = {
  // 高い太鼓の2打を芯とし、鐘は D を3回鳴らして4拍目を A で開く。最も素朴な開幕とする。
  1: {
    DRUM_HIGH: '..x..x..........|..x..x....x.....|..x..x..........|..x..x......x.x.',
    DRUM_LOW: 'x.......x.......|x.......x.......|x.......x.......|x.....x...x.....',
    BELL: 'x...............|x...............|x...............|5...............',
  },
  // 高低の太鼓を2打ずつ組にして噛み合わせ、D と A の鐘を拍ごとに交互に鳴らして弔鐘のように揺らす。
  2: {
    DRUM_HIGH: '..x..x....x..x..|..x..x....x.....|..x..x....x..x..|..x..x..x.x..x.x',
    DRUM_LOW: 'x.........x.....|x.....x...x.....|x.........x.....|x.........x...x.',
    BELL: '1...............|5...............|1...............|5...............',
  },
};

// 打楽器のパート（2拍ぶん）。アクトごとに異なる線を用いる。act 3 以降の1番目はシンコペーションを持つ線とし（最初のシーンが
// 持つ）、その後は疎から密へ足す。アクトの後ほど詰めた線を割り当てる。パートの数は、act 1・2 はシーンの数から最初のシーンと
// 和音と旋律の分を除いた数（0・1）、act 3 以降はシーンの数から和音と旋律の分を除いた数（4・6・8）。
export interface RhythmPart {
  readonly voice: Voice;
  readonly line: string;
}
export const ACT_RHYTHMS: Readonly<Record<number, readonly RhythmPart[]>> = {
  1: [], // 1-02 は和音と旋律を足すため、打楽器のパートを持たない
  2: [
    { voice: 'DRUM_LOW', line: '....x.......x...|....x.......x...' }, // 裏の刻み。2-01 の低い太鼓の隙間を埋める
  ],
  3: [
    { voice: 'DRUM_HIGH', line: '..........x.....|x.....x.....x...' }, // 6区切りおきの疎な線。拍をまたぐ
    { voice: 'DRUM_BASS', line: 'x...x...x...x...|x...x...x...x...' }, // 4区切りの均した刻み
    { voice: 'DRUM_HIGH', line: '..x...x.....x...|..x.....x.....x.' }, // 6区切りの連なり
    { voice: 'DRUM_LOW', line: 'x.....x.....x...|x.....x.....x...' }, // 3-3-2。拍を前へ押す
  ],
  4: [
    { voice: 'DRUM_LOW', line: 'x...x...x.....x.|....x.....x.....' }, // 4区切りの後に6区切りで拍をまたぐ
    { voice: 'DRUM_HIGH', line: '....x.....x.....|....x.....x.....' }, // 拍ごとの引きずる2打
    { voice: 'DRUM_LOW', line: '..x...x...x.....|......x...x.....' }, // 前の拍に寄ったつまずき
    { voice: 'DRUM_BASS', line: 'x.........x.....|x.........x.....' }, // 大太鼓の拍の後半の先取り
    { voice: 'DRUM_HIGH', line: '.xx..xx.......x.|.xx..xx.......x.' }, // 2打ずつの詰め。焦り
    { voice: 'DRUM_HIGH', line: 'x.x...x.x.x...x.|x.x...x.x.x...x.' }, // 2区切りの細かい組
  ],
  5: [
    { voice: 'DRUM_HIGH', line: 'x..x..x...x...x.|x..x..x...x.....' }, // 3-3-4-4-2。崩れた駆け足
    { voice: 'DRUM_LOW', line: 'x.....x.x.....x.|x.....x.x...x...' }, // 低い太鼓の 3-3-2 の揺れ
    { voice: 'DRUM_BASS', line: 'x.......x.....x.|x.......x...x...' }, // 大太鼓の拍の終わりの先取り
    { voice: 'DRUM_HIGH', line: '...x...x...x...x|...x...x...x...x' }, // 4区切りの裏の裏
    { voice: 'DRUM_LOW', line: 'x.x.x...x.x.x...|x.x.x...x.x.x...' }, // 3打ずつの連打
    { voice: 'DRUM_HIGH', line: '.x.x.x.x.x.x.x.x|.x.x.x.x.x.x.x.x' }, // 2区切りの裏の連打
    { voice: 'DRUM_BASS', line: 'x...x.x.x...x.x.|x...x.x.x...x.x.' }, // 大太鼓の詰めた刻み
    { voice: 'DRUM_HIGH', line: 'xx.xxx.xxx.xxxxx|xxxxxx.xxx.xxxxx' }, // ほぼ連打。最も詰めた線
  ],
};

// 声部の1拍の譜を重ねる（どちらかが打つ区切りを打つ。数字の声部には用いない）。
function overlay(a: string, b: string): string {
  return [...a].map((mark, k) => (mark !== '.' ? mark : (b[k] ?? '.'))).join('');
}

function score(act: number, phrases: number, rhythms: number, parts: Partial<Record<Voice, string>>): Score {
  const beats = 4 * phrases;
  const cycle = (line: string): string[] => {
    const bars = line.split('|');
    return Array.from({ length: beats }, (_, k) => bars[k % bars.length]!);
  };
  const voices = {} as Record<Voice, string>;
  for (const voice of VOICES) {
    let bars = cycle(parts[voice] ?? ACT_FIRST[act]?.[voice] ?? BASE[voice] ?? REST);
    for (const part of (ACT_RHYTHMS[act] ?? []).slice(0, rhythms)) {
      if (part.voice === voice) {
        const add = cycle(part.line);
        bars = bars.map((bar, k) => overlay(bar, add[k]!));
      }
    }
    voices[voice] = bars.join('|');
  }
  return voices;
}

// 譜の一部の拍（0から数える）を差し替える。フィルインとブレイクに用いる。
function withBars(base: Score, bars: Partial<Record<Voice, Readonly<Record<number, string>>>>): Score {
  const result = { ...base };
  for (const [voice, changes] of Object.entries(bars) as [Voice, Readonly<Record<number, string>>][]) {
    result[voice] = base[voice]
      .split('|')
      .map((bar, k) => changes[k] ?? bar)
      .join('|');
  }
  return result;
}

// 和音（「和声の方針」）。act 2 の前の句は Dm9・Gadd9/B・F/A・Cadd9/G とし、低音を D–B–A–G と下ろす。終止形を作らない。
const STRINGS_ACT2 = 'A...............|B...............|C...............|D...............';

// 【戦闘の合奏】「動く低音」act 2 の低音の前の句と鳴子。後のシーンでも変えない。
// 鳴子は1文字で2打（その区切りと次の区切り）を鳴らす。4打の長い振りと2打の短い振りを交互にし、片足を引きずる歩みとする（「打楽器とアクトの主題」）。
// 低音は拍ごとの軸（D・B・A・G）から入り、拍の終わりの音階の外の半音で次の軸へ滑り込む。半音は重低音の D に掛からないよう拍の内で止める。
const BASS_ACT2 = '..1..8.3..5.8.7.|..6..6.4..1.6.s-|..5..5.3..2.5.r-|..4..4.2..7.2.p-';
const RATTLE_ACT2 = '...X.x...x......';

// act 3 の和音と低音の前の句（「act 3 のフリギア」）。Dm7–Gm7–B♭maj7–Cadd9 と、低音の軸を一段ずつ登らせる。
// 低音はどの拍も同じ間隔で置き、足並みの乱れない列の歩みとする。
const STRINGS_ACT3 = 'C...............|G...............|E...............|D...............';
// 手鐘（「act 3 の手鐘」）。4拍に一度の一打と、続く三打を変えずに繰り返す。
const HANDBELL_ACT3 = '....x...........|................|....x...o...o...|................';
const BASS_ACT3 = '..1...5...1...q-|..4...1...4...5.|..6...4...3...6.|..7...5...7...t-';

export const SCENE_SCORES: Readonly<Record<string, Score>> = {
  // act 1 の基準（ACT_FIRST）。最も素朴な開幕とする。
  SCENE_1_01: score(1, 1, 0, {}),
  // 2句。1-01 に和音と旋律を足す。旋律はトランペットの号令とする（「号令の旋律」）。同じ高さの3つの短い音で呼びかけ、一音を張って切り、
  // 拍の残りを空ける。応える声部を置かず、届かない号令とする。最後は導音を張りかけて断つ。
  // 前の句は Dm・Dm/C・Gm/B♭・A と低音を一段ずつ下ろし、後の句は V の後を i へ着地させず B♭ へ外す（B♭・Gm7・Gm/B♭・A。「和声の方針」）。
  // 低音は act 2 より音数を少なくし、裏から入る。4拍目は太鼓のフィルイン、8拍目は打楽器と旋律を抜いて低音だけが動く。
  SCENE_1_02: withBars(
    score(1, 2, 0, {
      BASS:
        '......8...5.8...|......u...5.u...|......6...4.6-..|......5...7.5-..|' +
        '..6...6...1.5-..|..4...4...1.5-..|..6...6...4.6-..|..5.5.7...8.7-..',
      // D–D–D–A、D–D–D–B♭–A、G–G–G–D、A–A–A–C♯ / D–D–D–D（高）、B♭–B♭–B♭–F、D–D–D–B♭–A、C♯。D4〜G4 は低い一音、A4 から上は高い一音の資産で吹く。
      TRUMPET:
        '1.-1-1-.........|1.-1-1-.........|4.-4-4-.........|................|' +
        '1.-1-1-.........|................|................|................',
      TRUMPET_HIGH:
        '........a..-....|........b.a-....|........1..-....|a.-a-a-.c..-....|' +
        '........1..-....|b.-b-b-.3..-....|1.-1-1-.b.a-....|c...-...........',
      STRINGS:
        '1...............|1...............|4...............|5...............|' +
        '6...............|6...............|4...............|5...............',
    }),
    {
      DRUM_HIGH: { 3: '..x..x..x.xoX.X.', 7: 'x...............' },
      DRUM_LOW: { 7: 'x...............' },
      DRUM_BASS: { 7: 'x...........X...' },
    },
  ),
  // act 2 の基準（ACT_FIRST）。
  SCENE_2_01: score(2, 1, 0, {}),
  // act 2 の打楽器のパート（低い太鼓の裏の刻み）と鳴子を足す。
  SCENE_2_02: score(2, 1, 1, { RATTLE: RATTLE_ACT2 }),
  // 弦の和音と低音を足す（「和声の方針」）。
  SCENE_2_03: score(2, 1, 1, { RATTLE: RATTLE_ACT2, STRINGS: STRINGS_ACT2, BASS: BASS_ACT2 }),
  // ボス。2句。旋律・拍子木・フィルイン・ブレイクを足す（【戦闘の合奏】「動く低音」）。
  // 低音は拍の頭を重低音に譲り、裏で跳ねる。4拍目は太鼓のフィルイン、8拍目は打楽器を抜いて低音だけが動き、強い一打で断つ。
  SCENE_2_04: withBars(
    score(2, 2, 1, {
      // 後の句は B♭maj7（借用和音）・C/B♭・F/A・Am11。B♭ を2拍保ち、最後は E♭ から半音で頭の D へ戻る。
      STRINGS: [STRINGS_ACT2, 'E...............|F...............|C...............|D...............'].join('|'),
      RATTLE: RATTLE_ACT2,
      CLAPPER: '....X..o.o..X...',
      BASS: [BASS_ACT2, '..s.ss.1..3.5.s.|..s.ss.2..s.4.s-|..5.55.3..7.5.r-|..57..8.5.4.p-..'].join('|'),
      // リコーダーの旋律（「祈りの旋律」）。1拍に1〜2音の長く静かな音とし、太鼓・拍子木の激しさに応じない。拍の頭を重低音に譲って3区切り目から吹く。
      // A–B–D–E–C と昇り、F–E–D–C–A と降りる。8拍目は打楽器が抜けた中に A だけを残し、強い一打で断つ。A4〜G5 に収め、高い一音の資産だけで吹く。
      RECORDER_HIGH:
        '..a.............|..b.............|..1.......2.....|..c.........-...|' +
        '..3.............|..2.......1.....|..c.............|a...........-...',
    }),
    {
      DRUM_HIGH: { 3: '..x..x..x.xoxxxX', 7: 'x...............' },
      DRUM_LOW: { 7: 'x...............' },
      DRUM_BASS: { 7: 'x...........X...' },
      RATTLE: { 3: '...X.x.x.X.x.x..', 7: REST },
      CLAPPER: { 3: '....X..o.o..X.xx', 7: '............X...' },
    },
  ),
  // act 3 の基準（土台に打楽器の1パート目を足した形）。3-04 まで1パートずつ足す。
  SCENE_3_01: score(3, 1, 1, {}),
  SCENE_3_02: score(3, 1, 2, {}),
  SCENE_3_03: score(3, 1, 3, { HANDBELL: HANDBELL_ACT3 }),
  SCENE_3_04: score(3, 1, 4, { HANDBELL: HANDBELL_ACT3 }),
  // 弦の和音と低音を足す。
  SCENE_3_05: score(3, 1, 4, { HANDBELL: HANDBELL_ACT3, STRINGS: STRINGS_ACT3, BASS: BASS_ACT3 }),
  // ボス。2句。オルガンの旋律・フィルイン・ブレイクを足す。後の句は F–Gm7–E♭/B♭–Am11 とし、最後は E♭ から半音で頭の D へ戻る。
  SCENE_3_06: withBars(
    score(3, 2, 4, {
      HANDBELL: HANDBELL_ACT3,
      STRINGS: [STRINGS_ACT3, 'C...............|G...............|H...............|D...............'].join('|'),
      BASS: [BASS_ACT3, '..3...1...3...q-|..4...1...4...5.|..6...2...6...r-|..5.5.7...5.2-..'].join('|'),
      // 「定めの旋律」。どの拍も同じ2か所に、同じ長さの一音を置く。8拍目は打楽器が抜けた中に D だけを残す。
      ORGAN_HIGH:
        '....1.......3...|....4.......3...|....3.......1...|....c.......1...|' +
        '....c.......3...|....4.......3...|....2.......2...|1.......-.......',
    }),
    {
      DRUM_HIGH: { 3: 'x.x.x.x.xxx.X.X.', 7: 'x...............' },
      DRUM_LOW: { 7: 'x...............' },
      DRUM_BASS: { 7: 'x...........X...' },
    },
  ),
};

// 度数（1〜7、8 は1オクターブ上の1度）から、D からの隔たり（セント）。
function centsOf(index: number, scale: readonly number[]): number {
  const octave = Math.floor(index / scale.length);
  return (scale[index % scale.length] ?? 0) + 1200 * octave;
}

export const rateOfCents = (cents: number): number => 2 ** (cents / 1200);

function degreeOf(mark: string): number | null {
  const digit = Number(mark);
  return Number.isInteger(digit) && digit >= 1 && digit <= 8 ? digit - 1 : null;
}

// 音階の5〜7度を1オクターブ下げた文字。高い一音の資産をわずかに遅くして、A4〜C♯5 を鳴らす。
const LOWERED: Readonly<Record<string, number>> = { a: 5, b: 6, c: 7 };

// 低音に限る、音階によらない音（D からのセント）。E♭・F♯・A♭・B♭・C♯・C。
const CHROMATIC: Readonly<Record<string, number>> = { p: 100, q: 400, r: 600, s: 800, t: 1100, u: 1000 };

// 譜の1文字の再生の速さ。休みは Null。旋律の声部の数字は度数を、和音の声部は根音から数えた音（tone 番目）を速さへ写す。
function rateOf(voice: Voice, mark: string, tone: number, scale: readonly number[]): number | null {
  if (mark === '.') {
    return null;
  }
  if (mark === 'x' || MARK_GAIN[mark] !== undefined) {
    return 1;
  }
  if (!MELODIC.includes(voice) && !CHORDAL.includes(voice)) {
    return null;
  }
  const voicing = CHORDAL.includes(voice) ? CHORD_VOICINGS[mark] : undefined;
  if (voicing !== undefined) {
    return rateOfCents(voicing[tone] ?? 0);
  }
  const chromatic = voice === 'BASS' ? CHROMATIC[mark] : undefined;
  if (chromatic !== undefined) {
    return rateOfCents(chromatic);
  }
  const lowered = LOWERED[mark];
  if (lowered !== undefined) {
    return rateOfCents(centsOf(lowered - 1, scale) - 1200);
  }
  const degree = degreeOf(mark);
  if (degree === null) {
    return null;
  }
  const cents = centsOf(degree + 2 * tone, scale);
  if (!CHORDAL.includes(voice)) {
    return rateOfCents(cents);
  }
  // 和音は音階の音を3度ずつ重ね（根音・3度・5度）、A3 より上の音をオクターブ下げて転回する。
  return rateOfCents(cents > CHORD_TOP_CENTS ? cents - 1200 * Math.ceil((cents - CHORD_TOP_CENTS) / 1200) : cents);
}

// 声部の譜を、区切りごとの再生の速さ（休みは Null）へ読む。'|' は読み飛ばす。
// 和音の声部は tone（0: 根音、1: 3度、2: 5度）ごとに読む。
export function readScore(voice: Voice, line: string, tone = 0, scale: readonly number[] = SCALE_CENTS): (number | null)[] {
  return [...line.replace(/\|/g, '')].map((mark) => rateOf(voice, mark, tone, scale));
}

// 声部の譜を、区切りごとの一打の大きさ（資産の音量に対する倍率）へ読む。
export function readGains(line: string): number[] {
  return [...line.replace(/\|/g, '')].map((mark) => MARK_GAIN[mark] ?? 1);
}
