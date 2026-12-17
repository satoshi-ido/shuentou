// [M-UI-TIMELINE]「顔の印」・[I-PLAN-POSES]【盤面の大きさ】「頭の位置」
// 基準の立ち絵ごとの頭の左右の中心と頭頂の高さ（ドット）。頭頂から下へ見て最初に4ドット以上続く不透明の行を頭頂とし、
// その下8行の最も長い不透明の並びの中点を中心として求めた。掲げた得物や四足の背で頭を外した画（ドルン・ガルド・腐れた使い魔）は手で直した。
export const HEAD_ANCHORS: Readonly<Record<string, readonly [number, number]>> = {
  'art/standing/hero.png': [33, 5],
  'art/standing/hero-coat-act2.png': [33, 5],
  'art/standing/lef.png': [21, 13],
  'art/standing/dorn.png': [33, 16], // 戦旗の竿を外す
  'art/standing/volg.png': [28, 1],
  'art/standing/ish.png': [27, 5],
  'art/standing/calva.png': [32, 7],
  'art/standing/rina.png': [33, 14],
  'art/standing/garud.png': [34, 7], // 担いだ斧を外す
  'art/standing/mireille.png': [32, 11],
  'art/standing/kai.png': [34, 16],
  'art/standing/servis.png': [37, 12],
  'art/standing/ashal.png': [16, 3],
  'art/standing/listener.png': [29, 46],
  'art/standing/stitched.png': [19, 12],
  'art/standing/toto.png': [32, 29],
  'art/standing/rotted-familiar.png': [17, 79], // 四足で、頭は体の前の低い所にある（背の上を外す）
  'art/standing/shard-arm.png': [27, 44],
  'art/standing/shard-arm-3.png': [30, 13],
};

export const FACE_DOTS = 16; // 切り抜く頭の大きさ（ドット四方。1ドットを 1px で描く）

// 顔の切り抜きの左上（ドット）。表に無い画は、画の左右の中央・上端から切り抜く（width は画の幅のドット）。
export function faceOrigin(url: string, width: number | null): readonly [number, number] {
  const file = url.split('#')[0] ?? '';
  const entry = Object.entries(HEAD_ANCHORS).find(([path]) => file.endsWith(path));
  if (entry === undefined) {
    return [Math.round((width ?? FACE_DOTS) / 2) - FACE_DOTS / 2, 0];
  }
  const [centerX, top] = entry[1];
  return [centerX - FACE_DOTS / 2, top - 1];
}

// 顔どうしが重なるときのずらし（顔の幅の半分を1とする段数）。前の顔と半分より深く重なる顔を、半分だけ重なる所までずらす。
// xs は同じ陣の印の左右の中心（px）を左から並べたもの。
export function faceShifts(xs: readonly number[], facePx: number): number[] {
  const shifts: number[] = [];
  let lastDrawn = Number.NEGATIVE_INFINITY;
  for (const x of xs) {
    let shift = 0;
    while (x + (shift * facePx) / 2 < lastDrawn + facePx / 2) {
      shift += 1;
    }
    shifts.push(shift);
    lastDrawn = x + (shift * facePx) / 2;
  }
  return shifts;
}
