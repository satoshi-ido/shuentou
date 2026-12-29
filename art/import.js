// [I-PLAN-ASSETS]【実体の投入】生成した画像と音声を取り込む。Electron の主プロセスとして動かす。
//   pnpm art <取り込み元のフォルダ> [asset_id …]
// 取り込み元の <asset_id>.png を読み、共通のドットの格子（論理解像度 1280×720 の2画素を1ドットとする、640×360 ドット）へ
// 縮める。立ち絵は背景を除いて余白を詰め、人物ごとの表示の高さ（heights.js。無ければ 64×96 ドットの枠に収める）に縮めて
// 透明な枠（64×96 ドット以上）の下端に置いた PNG に、背景は 16:9 に切り出して
// 640×360 ドットの PNG にして、src/ui/public/art/ へ書き出す。構えの画（<立ち絵のID>_MARTIAL・_STAGGER 等）は元の立ち絵と
// 同じ倍率で縮め、幅を 96 ドット（倒れの画 _DOWN は 120 ドット）、高さを 104 ドットまで広げてよい（取り込み元に元の立ち絵も置く）。人物が元の画と異なる大きさで
// 描かれた構えの画は、取り込み元の scales.json（{ "<asset_id>": 倍率 }）で倍率を補正する。画面は image-rendering: pixelated で拡大して描く。
// 音声は取り込み元の <asset_id>.mp3 をそのまま写す。
// 背景の切り出しの縦位置は、取り込み元の crops.json（{ "<asset_id>": -1〜1 }）で選べる。
// 溜めの画（<構えの画のID>_CHARGE_<段>）と中割りの画（<構えの画のID>_SWING_<順>）は、取り込み元の <構えの画のID>_SWING.gif から、swings.json
// （{ "<構えの画のID>": { "charge": [コマの番号…], "frames": [コマの番号…], "follow": コマの番号 } }）が挙げるコマを取り出す。follow を挙げたときは、
// 振り抜きの画（<構えの画のID>_FOLLOW）も .png の代わりにそのコマから作る。コマの0番は構えの画と同じ姿として、倍率と左右の位置の基準に用いる。
// "stance": コマの番号 を挙げたときは、GIF を元の立ち絵（思考中の姿）から描いたものとし、構えの画もそのコマから作る（0番は元の立ち絵に重ねる）。
// やられの画（<立ち絵のID>_STAGGER）は、取り込み元の <立ち絵のID>_STAGGER.gif（元の立ち絵から打たれて崩れ、元の姿に戻るまで）から、
// swings.json の { "<立ち絵のID>_STAGGER": { "stance": やられの画のコマ, "rise": [起き上がりのコマ…] } } で作る
// （起き上がりのコマ <ID>_STAGGER_RISE_<順>）。最も崩れたコマより前は使わない。
// 戻りのコマ（<構えの画のID>_RETURN_<順>）は、取り込み元の <構えの画のID>_RETURN.gif（振り抜きの姿から元の姿に戻るまで）から、
// swings.json の { "<構えの画のID>_RETURN": { "frames": [戻りのコマ…] } } で作る。GIF の最後のコマ（元の立ち絵と同じ姿）を元の立ち絵に重ねる。
// 崩れ落ちのコマ（<立ち絵のID>_DOWN_FALL_<順>）は、取り込み元の <立ち絵のID>_DOWN_FALL.gif（やられの姿から倒れの姿に横たわるまで）から、
// swings.json の { "<立ち絵のID>_DOWN_FALL": { "frames": [崩れ落ちのコマ…] } } で作る。GIF の0番のコマ（やられの画と同じ姿）の高さを
// 取り込み済みのやられの画（src/ui/public/art/ の <立ち絵のID>_STAGGER）に揃えて倍率を定め、最後のコマの範囲の中心を左右の中心として、
// すべてのコマを同じ左右の中心と地面に置く。倒れの画（<立ち絵のID>_DOWN）も最後のコマから同じ倍率と置き方で作り、.png から作らない。
// 大振りの画（<立ち絵のID>_HEAVY）は、溜めの GIF と振りの GIF の2本から作る（asset-brief 5.8「大振りの GIF」）。swings.json の
// { "<立ち絵のID>_HEAVY": { "source": "<…>_HEAVY_WINDUP.gif", "stance": 溜めの GIF の最後のコマ, "charge": [溜めのコマ…],
//   "swing": { "source": "<…>_HEAVY_SWING.gif", "frames": [中割りのコマ…], "follow": コマの番号 } } } で作る。振りの GIF は溜めの GIF の
// 最後のコマ（stance）を添付して描いたものとし、0番のコマの範囲の高さと足元をそのコマに揃えて、溜めの GIF と同じ倍率と置き方にする。
// 抜刀のコマ（<元の立ち絵のID>_DRAW_<順>。[S-LOOK-SEIN]「差分 SHEATHED」「抜刀と納刀」）は、取り込み元の <元の立ち絵のID>_DRAW.gif から、
// swings.json の { "<元の立ち絵のID>_DRAW": { "frames": [コマ…], "fixed": true } } で作る。最後のコマを元の立ち絵（抜いた姿）に重ねる。
// 背景を描いた画（GIF のコマを含む）は、鮮やかな無地の背景なら画面全体で、それ以外は縁から背景を除く。

import { app, nativeImage } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeGif } from './gif.js';
import { writeManifest } from './manifest.js';
import { FIGURE_HEIGHTS } from './heights.js';
import { crop16x9, fitLike, hasTransparency, opaqueBounds, placeBottomCenter, removeBackground, snapAlpha, targetOf } from './image.js';

const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui', 'public', 'art');
// 1ドット = 論理解像度の2画素。立ち絵は戦闘の表示の高さ 192px（96ドット）、背景は 1280×720（640×360 ドット）。
const STANDING_BOX = { width: 64, height: 96 };
const BACKGROUND_SIZE = { width: 640, height: 360 };
// 人物の画を重ねて作る背景（[S-BG-SCENE-1-01]「亡骸の描き方」）。base は人のいない背景の取り込み元からの相対パス、x・y は画の下端の中央を
// 置く位置（脚本の staged と同じ 1280×720 の座標）、shade は立ち絵より目立たせないための明るさの倍率。
const BACKGROUND_FIGURES = {
  ASSET_BG_1_01: { base: 'cleared/ASSET_BG_1_01_OPENING.png', figure: 'ASSET_RINA_STANDING_LAID', x: 222, y: 386, shade: 0.85 },
};
// 構えの画（[S-LOOK-PRINCIPLE]【盤面の構え】）。得物を伸ばした構え・振りかぶった構えのために、枠をここまで広げてよい。
// 高さの上限は、盤面のマスの立ち絵の上の余白（style.css の --cell-height）に収まる大きさとする。
const POSE_SUFFIX = /_((MARTIAL|STANCE|MIND|HEAVY)(_FOLLOW)?|STAGGER|DOWN|AWAKE)$/; // AWAKE は従者の目覚めの画（[M-DATA-ASSETMASTER]【構えの選択】「目覚めの画」）
// 幅の上限は、1ドット 2.5px で描くマスターの立ち絵が盤面のマスの幅（320px = 128 ドット）に収まる値（[I-PLAN-POSES]【盤面の大きさ】）。
const POSE_MAX = { width: 128, height: 104 };
// 一枚に数人を描く画（heights.js の wide）。脚本の staged だけが指し盤面のマスに置かないため、幅を限らない（[S-BG-SCENE-3-01]「人物の画」）。
const WIDE_MAX = { width: Infinity, height: POSE_MAX.height };
// 倒れの画（DOWN）と崩れ落ちのコマ（DOWN_FALL）の上限。同じ上限とし、倒れの画だけが縮められて跳ばないようにする。
// 幅の上限を越えてよく、越えた分は隣のマスへはみ出して描く（[M-UI-HUD]【立ち絵の動き】「マスの縁で切らない」）。
const DOWN_MAX = { width: 142, height: 104 };
// 中割りの画（<構えの画のID>_SWING_<順>）は、発動の時点に短く流し、盤面では隣のマスへはみ出して描くため、幅をマスの幅の
// 1.5 倍まで広げてよい（[S-LOOK-PRINCIPLE]【盤面の大きさ】「振りのコマの上限」）。高さの上限は変えない。
const SWING_MAX = { width: 192, height: POSE_MAX.height };

// 武技の振り抜きの画（<構えの画のID>_FOLLOW）と、そこから始まる戻りのコマ（_RETURN_<順>）。長い得物を前へ伸ばすため、幅の上限だけを広げる（[I-PLAN-POSES]【盤面の大きさ】「上限」）。
const MARTIAL_REACH_MAX = { width: 160, height: POSE_MAX.height };

// 背景を除いた画素と、不透明な範囲。
function cutOut(source) {
  const { width, height } = source.getSize();
  const raw = source.toBitmap();
  const pixels = hasTransparency(raw) ? raw : removeBackground(raw, width, height);
  const bounds = opaqueBounds(pixels, width, height);
  if (bounds === null) {
    throw new Error('不透明な画素が無い');
  }
  return { pixels, width, height, bounds };
}

// [S-LOOK-PRINCIPLE]【盤面の大きさ】元の立ち絵を縮める枠。表（heights.js）にある立ち絵は範囲の高さをその値に揃え、
// 無い立ち絵は 64×96 の枠に収める。
function standingBoxOf(id) {
  const entry = FIGURE_HEIGHTS[id];
  return entry === undefined ? STANDING_BOX : { width: Infinity, height: entry.height };
}

// base は倍率を決める元の立ち絵の範囲（元の立ち絵そのものでは Null）と枠。構えの画（[S-LOOK-PRINCIPLE]【盤面の構え】）は元の画と同じ倍率で縮め、
// 得物を伸ばした構えが枠を越える分は、枠を POSE_MAX（倒れの画は DOWN_MAX）まで広げて収める（足元は枠の下端に揃える）。
function importStanding(source, base, footOffset = null) {
  const { pixels, width, height, bounds } = cutOut(source);
  const cropped = nativeImage.createFromBitmap(pixels, { width, height }).crop(bounds);
  return placeStanding(cropped, standingSize(bounds, base), footOffset);
}

// 足元の左右の中心（下端の4行の不透明な画素の左端と右端の中点）。
function footCenter(pixels, width, height) {
  let left = width;
  let right = -1;
  for (let y = Math.max(0, height - 4); y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
  }
  return right < 0 ? width / 2 : (left + right + 1) / 2;
}

// 目覚めの画（_AWAKE）を置くときの、足元の中心の枠の中心からのずれ。元の立ち絵を取り込んだ画から測る。
// 目覚めの画は姿勢を変えた1枚で、提げた得物が片側へ張り出すと範囲の中心が足元からずれるため、
// 範囲でなく足元を元の立ち絵と同じ位置に置く（供犠の演出で立ち絵から替わるときに横へ跳ねない）。
function standingFootOffset(png) {
  const image = nativeImage.createFromBuffer(png);
  const { width, height } = image.getSize();
  return footCenter(image.toBitmap(), width, height) - width / 2;
}

// 立ち絵を縮める大きさ。範囲（bounds）を元の画と同じ倍率で縮め、POSE_MAX を越える分は収める。
function standingSize(bounds, base) {
  const reference = base.bounds ?? bounds;
  return fitLike(
    bounds.width,
    bounds.height,
    reference.width,
    reference.height,
    base.box.width,
    base.box.height,
    base.max.width,
    base.max.height,
  );
}

// 縮めた画を、透明な枠（64×96 ドット以上）の下端・左右中央に置いた PNG にする。
function placeStanding(cropped, size, footOffset = null) {
  const scaled = cropped.resize({ ...size, quality: 'best' });
  const bitmap = snapAlpha(scaled.toBitmap());
  if (footOffset !== null) {
    // 足元の中心を、枠の中心から footOffset だけずらした位置に置く。枠は左右に同じだけ広げて、画が切れないようにする。
    const target = footCenter(bitmap, size.width, size.height) - footOffset;
    const half = Math.ceil(Math.max(target, size.width - target));
    const box = { width: Math.max(STANDING_BOX.width, half * 2), height: Math.max(STANDING_BOX.height, size.height) };
    const left = Math.round(box.width / 2 - target);
    const placed = Buffer.alloc(box.width * box.height * 4);
    const top = box.height - size.height;
    for (let y = 0; y < size.height; y += 1) {
      bitmap.copy(placed, ((top + y) * box.width + left) * 4, y * size.width * 4, (y + 1) * size.width * 4);
    }
    return nativeImage.createFromBitmap(placed, box).toPNG();
  }
  const box = { width: Math.max(STANDING_BOX.width, size.width + (size.width % 2)), height: Math.max(STANDING_BOX.height, size.height) };
  const placed = placeBottomCenter(bitmap, size.width, size.height, box.width, box.height);
  return nativeImage.createFromBitmap(placed, box).toPNG();
}

// 構えの画の asset_id から、元の立ち絵の asset_id を引く。構えの画でなければ Null。
function poseBaseOf(id) {
  return POSE_SUFFIX.test(id) ? id.replace(POSE_SUFFIX, '') : null;
}

// 溜めと中割りの画（[S-LOOK-PRINCIPLE]【盤面の構え】）。GIF のコマはどれも同じ画面に描かれているため、コマごとに余白を詰めず、
// 使うコマのすべてを含む共通の窓で切り出す。盤面は画を左右中央に置くため、窓の左右の中心を、0番のコマ（構えの画と同じ姿）を
// 構えの画に最もよく重ねる位置に取り、構えの画とコマの間で体が左右に跳ばないようにする。倍率は、0番のコマの範囲の高さを、
// 構えの画を取り込んだ高さに揃える。返すのは [asset_id, PNG] の並び。
const ALIGN_RANGE = 16; // 0番のコマを構えの画に重ねる位置を探す幅（ドット）

// 不透明な画素の重なりが最も多くなる、構えの画の中心から見た0番のコマの中心の位置（ドット）。どちらも下端に揃える。
function alignOffset(stance, key) {
  let best = { dx: 0, overlap: -1 };
  for (let dx = -ALIGN_RANGE; dx <= ALIGN_RANGE; dx += 1) {
    const left = Math.floor((stance.width - key.width) / 2) + dx;
    let overlap = 0;
    for (let y = 0; y < key.height; y += 1) {
      const sy = stance.height - key.height + y;
      if (sy < 0) {
        continue;
      }
      for (let x = 0; x < key.width; x += 1) {
        const sx = left + x;
        if (sx >= 0 && sx < stance.width && key.pixels[(y * key.width + x) * 4 + 3] > 0 && stance.pixels[(sy * stance.width + sx) * 4 + 3] > 0) {
          overlap += 1;
        }
      }
    }
    if (overlap > best.overlap || (overlap === best.overlap && Math.abs(dx) < Math.abs(best.dx))) {
      best = { dx, overlap };
    }
  }
  return best.dx;
}

function frameWindow(gif, index, window) {
  const pixels = Buffer.alloc(window.width * window.height * 4);
  for (let y = 0; y < window.height; y += 1) {
    const sy = window.y + y;
    if (sy < 0 || sy >= gif.height) {
      continue;
    }
    for (let x = 0; x < window.width; x += 1) {
      const sx = window.x + x;
      if (sx >= 0 && sx < gif.width) {
        gif.frames[index].pixels.copy(pixels, (y * window.width + x) * 4, (sy * gif.width + sx) * 4, (sy * gif.width + sx) * 4 + 4);
      }
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: window.width, height: window.height });
}

// spec.stance を挙げた GIF は、元の立ち絵（思考中の姿）から構えを経て振り抜くまでを描いたものとし、構えの画もそのコマから作る。
// このとき0番のコマは元の立ち絵と同じ姿として、元の立ち絵に重ねて倍率と左右の位置を決める。
const KEY_HEIGHT_TOLERANCE = 0.95; // 縮めて残る高さがこの割合を下回るとき、倍率を直す
function importSwing(sourceDir, stanceId, spec, scales) {
  // やられの GIF は <ID>_STAGGER.gif、戻りの GIF は <構えの画のID>_RETURN.gif、崩れ落ちの GIF は <ID>_DOWN_FALL.gif、
  // 振りの GIF は <構えの画のID>_SWING.gif
  const isReturn = stanceId.endsWith('_RETURN');
  const isFall = stanceId.endsWith('_DOWN_FALL');
  const isDraw = stanceId.endsWith('_DRAW');
  // spec.source を挙げた GIF は、取り込み元からその相対パスで読む。描かれた GIF の小さな欠けを直した複製（keys/ に置く）を使うためであり、
  // 置かれた GIF そのものは書き換えない。
  const gifName = spec.source ?? (stanceId.endsWith('_STAGGER') || isReturn || isFall || isDraw ? `${stanceId}.gif` : `${stanceId}_SWING.gif`);
  const gif = decodeGif(readFileSync(path.join(sourceDir, gifName)));
  const fromStanding = spec.stance !== undefined || isReturn || isFall || isDraw;
  // 元の立ち絵や構えの画に重ねるコマ。戻りとやられの GIF は最後のコマ（元の姿）、崩れ落ちの GIF は最後のコマ（倒れの姿）、それ以外は
  // 0番のコマ。やられの GIF は最初のコマからよろめいた姿で始まる（asset-brief 5.8「やられの GIF」）ため、0番では大きさを揃えられない。
  // spec.key を挙げた GIF は、そのコマを重ねるコマとする。最後のコマに元の立ち絵より高く昇る煙が描かれると（カルヴァのやられ）、
  // 煙まで範囲の高さに含まれて人物が小さくなるためである。
  const keyIndex = spec.key ?? (isReturn || isFall || isDraw || stanceId.endsWith('_STAGGER') ? gif.frames.length - 1 : 0);
  const cleared = new Set();
  // 背景を描いたコマ（Gemini などは透明にしない）は、使うときに背景を除く。
  const frameOf = (index) => {
    const frame = gif.frames[index];
    if (frame !== undefined && !cleared.has(index)) {
      cleared.add(index);
      if (!hasTransparency(frame.pixels)) {
        frame.pixels = removeBackground(frame.pixels, gif.width, gif.height);
      }
    }
    return frame;
  };
  const boundsOf = (index) => {
    const frame = frameOf(index);
    if (frame === undefined) {
      throw new Error(`中割りの GIF にコマが無い：${stanceId} の ${index}`);
    }
    const bounds = opaqueBounds(frame.pixels, gif.width, gif.height);
    if (bounds === null) {
      throw new Error(`中割りのコマに不透明な画素が無い：${stanceId} の ${index}`);
    }
    return bounds;
  };
  // 崩れ落ちの GIF は、最後のコマから倒れの画（<立ち絵のID>_DOWN）も作る（asset-brief 5.9「崩れ落ちのコマ」）
  const outputs = isReturn || isFall || isDraw
    ? [
        ...spec.frames.map((index, order) => [`${stanceId}_${order + 1}`, index]),
        ...(isFall ? [[stanceId.replace(/_FALL$/, ''), keyIndex]] : []),
      ]
    : [
        ...(spec.stance !== undefined ? [[stanceId, spec.stance]] : []),
        ...(spec.charge ?? []).map((index, order) => [`${stanceId}_CHARGE_${order + 1}`, index]),
        ...(spec.frames ?? []).map((index, order) => [`${stanceId}_SWING_${order + 1}`, index]),
        ...(spec.follow === undefined ? [] : [[`${stanceId}_FOLLOW`, spec.follow]]),
        ...(spec.rise ?? []).map((index, order) => [`${stanceId}_RISE_${order + 1}`, index]),
      ];
  const keyBounds = boundsOf(keyIndex);
  let keyRatio;
  let keyCenter;
  if (isFall) {
    // 崩れ落ちは、0番のコマ（やられの画と同じ姿）の高さを取り込み済みのやられの画に揃えて倍率を定め、最後のコマ（倒れの画とする）の
    // 範囲の中心を左右の中心とする（asset-brief 5.8「崩れ落ちの GIF」）。
    keyRatio = staggerHeightOf(stanceId.replace(/_DOWN_FALL$/, '_STAGGER')) / boundsOf(0).height;
    keyCenter = keyBounds.x + keyBounds.width / 2;
  } else {
    // 重ねる画。元の立ち絵から描いた GIF（やられ・戻りを含む）は元の立ち絵、構えから描いた GIF は構えの画。
    const keyId = isDraw ? stanceId.replace(/_DRAW$/, '') : isReturn ? poseBaseOf(stanceId.replace(/_RETURN$/, '')) : fromStanding ? poseBaseOf(stanceId) : stanceId;
    const source = nativeImage.createFromPath(path.join(sourceDir, `${keyId}.png`));
    if (source.isEmpty()) {
      throw new Error(`中割りの0番のコマを重ねる画が取り込み元に無い：${keyId}`);
    }
    const keyScale = fromStanding ? 1 : (scales[stanceId] ?? 1);
    const stancePng = nativeImage.createFromBuffer(importStanding(source, standingBase(sourceDir, keyId, keyScale)));
    const stance = { pixels: stancePng.toBitmap(), ...stancePng.getSize() };
    const stanceBounds = opaqueBounds(stance.pixels, stance.width, stance.height);
    // 倍率は重ねるコマの範囲の高さを重ねる画に揃える
    keyRatio = stanceBounds.height / keyBounds.height;
    const shrinkKey = () => {
      const size = { width: Math.max(1, Math.round(keyBounds.width * keyRatio)), height: Math.max(1, Math.round(keyBounds.height * keyRatio)) };
      return { pixels: snapAlpha(frameWindow(gif, keyIndex, keyBounds).resize({ ...size, quality: 'best' }).toBitmap()), ...size };
    };
    let key = shrinkKey();
    // 細い煙は縮めると消えるため、元の立ち絵の高さには含まれず、重ねるコマの範囲には含まれる（聴き手の影）。縮めて残る高さの差が
    // 大きいときだけ、縮めて残る高さどうしを揃える。
    // spec.smoke を挙げた GIF は、元の立ち絵の高さにも煙が残っているものとして、この直しをしない（結晶の小腕）。
    const left = opaqueBounds(key.pixels, key.width, key.height);
    if (spec.smoke !== true && left !== null && left.height < stanceBounds.height * KEY_HEIGHT_TOLERANCE) {
      keyRatio *= stanceBounds.height / left.height;
      key = shrinkKey();
    }
    keyCenter = keyBounds.x + keyBounds.width / 2 - alignOffset(stance, key) / keyRatio;
  }
  // 各コマの左右の中心は足元（範囲の下の側）の中心とし、0番のコマで重ねた位置との差を全コマに足す。生成した GIF では
  // 人物が踏み出して画面の中を動くことがあるが、盤面は画を左右中央に置き、踏み込みは盤面の動きが担うため、
  // コマごとに足元を中心へ揃える。得物を伸ばしたコマも、窓をそのコマの範囲だけに取れば枠を越えにくい。
  const shift = keyCenter - feetCenter(gif, keyIndex, keyBounds);
  // 元の立ち絵から描いた GIF は、横長の画面に置いた元の立ち絵を添付してカメラを固定するため（asset-brief 5.8）、重ねるコマの
  // 範囲の下端を地面とし、それより下へ出た部分（地へ向けた剣先など）は切って、足元の高さを元の立ち絵に揃える（5.4「大きさと足元」）。
  // 窓の下端を各コマの範囲の下端に取ると、足より下へ伸びた得物が下端に来て、足が浮く。
  const ground = fromStanding ? keyBounds.y + keyBounds.height : Infinity;
  const windows = outputs.map(([, index]) => {
    const b = boundsOf(index);
    // 崩れ落ちのコマは、横たわっていく体の足元を中心に揃えられないため、すべてのコマを最後のコマ（倒れの画）の中心に置く
    // （[S-LOOK-PRINCIPLE]【盤面の構え】「崩れ落ち」）。
    // spec.fixed を挙げた GIF は、足元が画面の中で動かないものとし、重ねるコマの中心をすべてのコマに用いる。座ったまま袖を地面に
    // つくコマ（聴き手の影のやられ）では、地面についた袖まで足元に数えられ、体が袖と反対の側へ寄るためである。
    const center = isFall || spec.fixed === true ? keyCenter : feetCenter(gif, index, b) + shift;
    const half = Math.max(center - b.x, b.x + b.width - center);
    const bottom = Math.min(b.y + b.height, ground);
    return { x: Math.round(center - half), y: b.y, width: Math.round(2 * half), height: Math.max(1, bottom - b.y) };
  });
  const placed = placeFrames(gif, outputs, windows, keyRatio);
  if (spec.swing === undefined) {
    return placed;
  }
  // 大振りの振りの GIF：0番のコマを溜めの GIF の最後のコマ（stance）に揃え、同じ倍率と足元の置き方で続ける。
  const swingGif = decodeGif(readFileSync(path.join(sourceDir, spec.swing.source)));
  const swingFrame = (index) => {
    const frame = swingGif.frames[index];
    if (frame === undefined) {
      throw new Error(`振りの GIF にコマが無い：${stanceId} の ${index}`);
    }
    if (!hasTransparency(frame.pixels)) {
      frame.pixels = removeBackground(frame.pixels, swingGif.width, swingGif.height);
    }
    const bounds = opaqueBounds(frame.pixels, swingGif.width, swingGif.height);
    if (bounds === null) {
      throw new Error(`振りのコマに不透明な画素が無い：${stanceId} の ${index}`);
    }
    return bounds;
  };
  const swingKey = swingFrame(0);
  const unit = boundsOf(spec.stance).height / swingKey.height; // 振りの GIF の1画素を溜めの GIF の画素に換える倍率
  const swingGround = swingKey.y + swingKey.height;
  const swingOutputs = [
    ...spec.swing.frames.map((index, order) => [`${stanceId}_SWING_${order + 1}`, index]),
    ...(spec.swing.follow === undefined ? [] : [[`${stanceId}_FOLLOW`, spec.swing.follow]]),
  ];
  const swingWindows = swingOutputs.map(([, index]) => {
    const b = swingFrame(index);
    const center = feetCenter(swingGif, index, b) + shift / unit;
    const half = Math.max(center - b.x, b.x + b.width - center);
    const bottom = Math.min(b.y + b.height, swingGround);
    return { x: Math.round(center - half), y: b.y, width: Math.round(2 * half), height: Math.max(1, bottom - b.y) };
  });
  return [...placed, ...placeFrames(swingGif, swingOutputs, swingWindows, keyRatio * unit)];
}

// [S-LOOK-PRINCIPLE]【盤面の大きさ】「振りのコマの上限」倍率は元の立ち絵と同じとし、枠を越えるコマだけを単独で縮める。
function placeFrames(gif, outputs, windows, keyRatio) {
  return outputs.map(([id, index], order) => {
    const w = windows[order];
    const max = /_SWING_\d+$/.test(id) ? SWING_MAX : /_DOWN(_FALL_\d+)?$/.test(id) ? DOWN_MAX : /_MARTIAL_(FOLLOW|RETURN_\d+)$/.test(id) ? MARTIAL_REACH_MAX : POSE_MAX;
    const ratio = Math.min(keyRatio, max.width / w.width, max.height / w.height);
    if (ratio < keyRatio) {
      console.log(`枠を越えるため、元の画の ${Math.round((100 * ratio) / keyRatio)}% に縮める：${id}（コマ ${index}）`);
    }
    const size = { width: Math.max(1, Math.round(w.width * ratio)), height: Math.max(1, Math.round(w.height * ratio)) };
    return [id, placeStanding(frameWindow(gif, index, w), size)];
  });
}

// コマの足元の左右の中心。範囲の下の側（FEET_SHARE）にある不透明な画素の x の平均とする。得物は上の側へ伸びることが多く、
// 足元は踏み開いても体の下にあるため、体の位置の目安になる。
const FEET_SHARE = 0.45;
function feetCenter(gif, index, bounds) {
  const pixels = gif.frames[index].pixels;
  const from = bounds.y + Math.floor(bounds.height * (1 - FEET_SHARE));
  let sum = 0;
  let count = 0;
  for (let y = from; y < bounds.y + bounds.height; y += 1) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x += 1) {
      if (pixels[(y * gif.width + x) * 4 + 3] > 16) {
        sum += x;
        count += 1;
      }
    }
  }
  return count === 0 ? bounds.x + bounds.width / 2 : sum / count;
}

// 取り込み済みのやられの画の、不透明な範囲の高さ（ドット）。崩れ落ちのコマの倍率の基準に用いる。
function staggerHeightOf(id) {
  const target = targetOf(id);
  const image = target === null ? null : nativeImage.createFromPath(path.join(OUT_DIR, target.file));
  if (image === null || image.isEmpty()) {
    throw new Error(`崩れ落ちの倍率の基準とするやられの画が取り込まれていない：${id}`);
  }
  const { width, height } = image.getSize();
  const bounds = opaqueBounds(image.toBitmap(), width, height);
  if (bounds === null) {
    throw new Error(`やられの画に不透明な画素が無い：${id}`);
  }
  return bounds.height;
}

function writeStanding(id, data) {
  const target = targetOf(id);
  const out = path.join(OUT_DIR, target.file);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, data);
  console.log(`${id} → art/${target.file}（${Math.round(data.length / 1024)}KB）`);
}

// 人のいない背景に、取り込みの大きさに縮めた人物の画を暗くして重ねる。
function composeBackground(sourceDir, spec, offsetY) {
  const read = (name) => {
    const image = nativeImage.createFromPath(path.join(sourceDir, name));
    if (image.isEmpty()) {
      throw new Error(`背景に重ねる画が取り込み元に無い：${name}`);
    }
    return image;
  };
  const ground = nativeImage.createFromBuffer(importBackground(read(spec.base), offsetY)).toBitmap();
  const figure = nativeImage.createFromBuffer(importStanding(read(`${spec.figure}.png`), standingBase(sourceDir, spec.figure, 1)));
  const { width, height } = figure.getSize();
  const pixels = figure.toBitmap();
  const left = Math.round(spec.x / 2 - width / 2);
  const top = Math.round(spec.y / 2) - height;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = ((top + y) * BACKGROUND_SIZE.width + left + x) * 4;
      if (pixels[from + 3] === 255) {
        for (let c = 0; c < 3; c += 1) {
          ground[to + c] = Math.round(pixels[from + c] * spec.shade);
        }
      }
    }
  }
  return nativeImage.createFromBitmap(ground, BACKGROUND_SIZE).toPNG();
}

function importBackground(source, offsetY) {
  const { width, height } = source.getSize();
  return source
    .crop(crop16x9(width, height, offsetY))
    .resize({ ...BACKGROUND_SIZE, quality: 'best' })
    .toPNG();
}

// [S-BG-TITLE]「題字のロゴ」余白を詰め、表示の幅（340px）の2倍に縮める。ドット絵にはしない。
const LOGO_WIDTH = 680;
function importLogo(source) {
  const { pixels, width, height, bounds } = cutOut(source);
  return nativeImage.createFromBitmap(pixels, { width, height }).crop(bounds).resize({ width: LOGO_WIDTH, quality: 'best' }).toPNG();
}

// [S-LOOK-LANTERN]「寄りの燈の描き方」従者の補充の画と、〈目覚め〉の寄りの画の高さ（ドット）。
const LANTERN_HEIGHTS = { 'ui/lantern.png': 95, 'ui/lantern-near.png': 150 };
function importLantern(source, dots) {
  const { pixels, width, height, bounds } = cutOut(source);
  const scaled = nativeImage.createFromBitmap(pixels, { width, height }).crop(bounds).resize({ height: dots, quality: 'best' });
  const bitmap = snapAlpha(scaled.toBitmap());
  for (let i = 0; i < bitmap.length; i += 4) {
    bitmap[i + 1] = Math.min(bitmap[i + 1], Math.max(bitmap[i], bitmap[i + 2])); // 縁に残る背景の緑を抜く
  }
  return nativeImage.createFromBitmap(bitmap, scaled.getSize()).toPNG();
}

// 倍率を決める元の立ち絵の範囲と枠。元の立ち絵そのものは自身の範囲を用いる（Null）。構えの画を取り込むには、
// 取り込み元に元の立ち絵も置く。scale は構えの画の人物が元の画と異なる大きさで描かれたときの補正
// （取り込み元の scales.json、既定 1）。元の画の範囲を scale で割って与え、縮める倍率を scale 倍にする。
// 目覚めの画なら、元の立ち絵を取り込んだときの足元のずれ。それ以外は Null（範囲の中心で置く）。
function awakeFootOffset(sourceDir, id) {
  if (!id.endsWith('_AWAKE')) {
    return null;
  }
  const baseId = poseBaseOf(id);
  const base = nativeImage.createFromPath(path.join(sourceDir, `${baseId}.png`));
  return standingFootOffset(importStanding(base, standingBase(sourceDir, baseId, 1)));
}

function standingBase(sourceDir, id, scale) {
  const baseId = poseBaseOf(id);
  if (baseId === null) {
    return { bounds: null, box: standingBoxOf(id), max: FIGURE_HEIGHTS[id]?.wide === true ? WIDE_MAX : POSE_MAX };
  }
  const base = nativeImage.createFromPath(path.join(sourceDir, `${baseId}.png`));
  if (base.isEmpty()) {
    throw new Error(`構えの画の元の立ち絵が取り込み元に無い：${baseId}`);
  }
  const { bounds } = cutOut(base);
  return { bounds: { width: bounds.width / scale, height: bounds.height / scale }, box: standingBoxOf(baseId), max: id.endsWith('_DOWN') ? DOWN_MAX : POSE_MAX };
}

function main() {
  const [sourceDir, ...only] = process.argv.slice(2).filter((arg) => !arg.startsWith('--') && !arg.endsWith('import.js'));
  if (sourceDir === undefined || !existsSync(sourceDir)) {
    throw new Error('使用法: pnpm art <取り込み元のフォルダ> [asset_id …]');
  }
  const cropsFile = path.join(sourceDir, 'crops.json');
  const crops = existsSync(cropsFile) ? JSON.parse(readFileSync(cropsFile, 'utf8')) : {};
  const scalesFile = path.join(sourceDir, 'scales.json');
  const scales = existsSync(scalesFile) ? JSON.parse(readFileSync(scalesFile, 'utf8')) : {};
  const swingsFile = path.join(sourceDir, 'swings.json');
  const swings = existsSync(swingsFile) ? JSON.parse(readFileSync(swingsFile, 'utf8')) : {};
  // 中割りの GIF から作る振り抜きの画と構えの画、崩れ落ちの GIF から作る倒れの画は、.png から作らない
  const fromSwing = new Set(
    Object.entries(swings).flatMap(([id, spec]) => [
      ...(spec.follow === undefined && spec.swing?.follow === undefined ? [] : [`${id}_FOLLOW`]),
      ...(spec.stance === undefined ? [] : [id]),
      ...(id.endsWith('_DOWN_FALL') ? [id.replace(/_FALL$/, '')] : []),
    ]),
  );
  const ids = readdirSync(sourceDir)
    .filter((name) => /^ASSET_[A-Z0-9_]+\.(png|mp3)$/.test(name))
    .map((name) => name.replace(/\.(png|mp3)$/, ''))
    .filter((id) => only.length === 0 || only.includes(id))
    .sort();
  for (const [stanceId, spec] of Object.entries(swings)) {
    // 取り込み元の GIF が無い項目は、指定した ID でなければ飛ばす（取り込み済みのコマはそのまま残る）
    let outputs;
    try {
      outputs = importSwing(sourceDir, stanceId, spec, scales);
    } catch (error) {
      if (error?.code !== 'ENOENT' || only.length === 0 || only.includes(stanceId)) throw error;
      console.log(`飛ばす（取り込み元の GIF が無い）：${stanceId}`);
      continue;
    }
    if (only.length === 0 || only.includes(stanceId) || outputs.some(([id]) => only.includes(id))) {
      outputs.forEach(([id, data]) => writeStanding(id, data));
    }
  }
  for (const id of ids) {
    if (fromSwing.has(id)) {
      console.log(`飛ばす（中割りの GIF から作る）：${id}`);
      continue;
    }
    const target = targetOf(id);
    if (target === null) {
      console.log(`飛ばす（種別が分からない）：${id}`);
      continue;
    }
    const out = path.join(OUT_DIR, target.file);
    mkdirSync(path.dirname(out), { recursive: true });
    if (target.kind === 'AUDIO') {
      copyFileSync(path.join(sourceDir, `${id}.mp3`), out);
      console.log(`${id} → art/${target.file}`);
      continue;
    }
    const source = nativeImage.createFromPath(path.join(sourceDir, `${id}.png`));
    if (source.isEmpty()) {
      throw new Error(`読めない：${id}`);
    }
    if (target.kind === 'LANTERN') {
      for (const [file, dots] of Object.entries(LANTERN_HEIGHTS)) {
        writeFileSync(path.join(OUT_DIR, file), importLantern(source, dots));
        console.log(`${id} → art/${file}`);
      }
      continue;
    }
    if (target.kind === 'LOGO') {
      writeFileSync(out, importLogo(source));
      console.log(`${id} → art/${target.file}`);
      continue;
    }
    const data =
      target.kind === 'STANDING'
        ? importStanding(source, standingBase(sourceDir, id, scales[id] ?? 1), awakeFootOffset(sourceDir, id))
        : BACKGROUND_FIGURES[id] !== undefined
          ? composeBackground(sourceDir, BACKGROUND_FIGURES[id], crops[id] ?? 0)
          : importBackground(source, crops[id] ?? 0);
    writeFileSync(out, data);
    console.log(`${id} → art/${target.file}（${Math.round(data.length / 1024)}KB）`);
  }
}

app.whenReady().then(() => {
  try {
    main();
    console.log(`実体の目録：${writeManifest()} 件`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  app.quit();
});
