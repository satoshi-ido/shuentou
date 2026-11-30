// [I-PLAN-ASSETS]【実体の投入】振りとやられの GIF（asset-brief 5.8）に添付する画を作る。Electron の主プロセスとして動かす。
//   npx electron art/stage.js <取り込み元のフォルダ> [--green] <asset_id …>
// --green を添えると、背景を緑（#00FF00）にし、元の立ち絵の半透明をなくしてから置く（紫の人物。asset-brief 5.8）。
// 取り込み元の <asset_id>.png（縦長の元の立ち絵）の人物を、無地のマゼンタ（#FF00FF）の 16:9 の画面（1280×720）の下寄りの
// 中央に置き、<取り込み元>/keys/<asset_id>_STAGE.png に書き出す。縦長の画を添付すると、Gemini が最初のコマを画面の幅いっぱいに
// 広げた大写しから描き始め、カメラを引きながら人物の大きさを変えるため、GIF と同じ形の画を添付する。

import { app, nativeImage } from 'electron';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { opaqueBounds, snapAlpha } from './image.js';

const STAGE = { width: 1280, height: 720 };
// 人物の高さは画面の高さの 0.8 倍、足元は下端から 0.07 倍の位置。振りかぶる得物と振り抜く得物のための余白を上と左右に残す。
const FIGURE_HEIGHT = 0.8;
const FOOT_MARGIN = 0.07;

function stage(sourceDir, id, green) {
  const original = nativeImage.createFromPath(path.join(sourceDir, `${id}.png`));
  const source = green ? nativeImage.createFromBitmap(snapAlpha(original.toBitmap()), original.getSize()) : original;
  const { width, height } = source.getSize();
  const bounds = opaqueBounds(source.toBitmap(), width, height);
  if (bounds === null) {
    throw new Error(`不透明な画素が無い：${id}`);
  }
  const figureHeight = Math.round(STAGE.height * FIGURE_HEIGHT);
  const figureWidth = Math.round((bounds.width * figureHeight) / bounds.height);
  const figure = source.crop(bounds).resize({ width: figureWidth, height: figureHeight, quality: 'best' }).toBitmap();
  const left = Math.round((STAGE.width - figureWidth) / 2);
  const top = STAGE.height - Math.round(STAGE.height * FOOT_MARGIN) - figureHeight;
  // BGRA。マゼンタは B と R、緑は G が 255 で、並びの向きによらない。
  const pixels = Buffer.alloc(STAGE.width * STAGE.height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = green ? 0 : 255;
    pixels[i + 1] = green ? 255 : 0;
    pixels[i + 2] = green ? 0 : 255;
    pixels[i + 3] = 255;
  }
  for (let y = 0; y < figureHeight; y++) {
    for (let x = 0; x < figureWidth; x++) {
      const s = (y * figureWidth + x) * 4;
      const d = ((top + y) * STAGE.width + left + x) * 4;
      const a = figure[s + 3] / 255;
      for (let c = 0; c < 3; c++) {
        pixels[d + c] = Math.round(figure[s + c] * a + pixels[d + c] * (1 - a));
      }
    }
  }
  const outDir = path.join(sourceDir, 'keys');
  mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, `${id}_STAGE.png`);
  writeFileSync(out, nativeImage.createFromBitmap(pixels, STAGE).toPNG());
  console.log(`${id} → ${path.relative(process.cwd(), out)}`);
}

app.whenReady().then(() => {
  const [sourceDir, ...ids] = process.argv.slice(2).filter((arg) => !arg.startsWith('--') && !arg.endsWith('stage.js'));
  try {
    for (const id of ids) {
      stage(path.resolve(sourceDir), id, process.argv.includes('--green'));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  app.quit();
});
