// [S-LOOK-SEIN]「差分 SHEATHED」「抜刀と納刀」セインの抜刀のコマを、開幕の脚本を読み終えた後に順に、勝利の後の盤面で逆に示す。

// 外套の版ごとの、抜いた姿・納めた姿・抜刀のコマの画。
export interface SwordArt {
  readonly drawn: string;
  readonly sheathed: string;
  readonly frames: readonly string[];
}

// 動きに付ける音（[M-DATA-AUDIO-CUE]）。動き始めてから atMs の時点で鳴らす。
export interface SwordSound {
  readonly cue: 'SWORD_DRAW' | 'SWORD_SHEATHE';
  readonly atMs: number;
}

export const DRAW_DELAY_MS = 150; // 本文が消えるまで（style.css の script-bridge-text）
export const DRAW_MS = 400; // 暫定値
export const SHEATHE_MS = 700; // 暫定値
export const DRAW_SOUND: SwordSound = { cue: 'SWORD_DRAW', atMs: DRAW_DELAY_MS }; // 剣が動き出すとき
export const SHEATHE_SOUND: SwordSound = { cue: 'SWORD_SHEATHE', atMs: 120 }; // 素材の 0.56 秒にある鍔の音を、納め終わりに合わせる
export const FRAME_CAP_MS = 34; // 描画1回で進める上限。画面を組み立てる負荷で描画が止まっても、コマを飛ばさない

// 抜刀：脚本を読み終えてから elapsed ミリ秒の時点で示す画。
export function drawFigureAt(art: SwordArt, elapsed: number): string {
  if (elapsed < DRAW_DELAY_MS) {
    return art.sheathed;
  }
  return art.frames[Math.floor(((elapsed - DRAW_DELAY_MS) * art.frames.length) / DRAW_MS)] ?? art.drawn;
}

// 納刀：納め始めてから elapsed ミリ秒の時点で示す画。
export function sheatheFigureAt(art: SwordArt, elapsed: number): string {
  return art.frames[art.frames.length - 1 - Math.floor((elapsed * art.frames.length) / SHEATHE_MS)] ?? art.sheathed;
}
