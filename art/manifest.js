// [I-PLAN-ASSETS]【実体の投入】実体の目録。src/ui/public/art/ にあるファイルの一覧を src/ui/assets/art-manifest.ts へ書き出す。
// 画面は目録にあるファイルだけを読みに行き、実体の無い資産はプレースホルダのまま描く（無いファイルを要求し続けない）。
// 立ち絵は高さ（ドット）も書き出す。画面は高さに比例して描き、96 ドットを越える画も同じ倍率で描く。
// 人物の背丈（heights.js）も書き出し、思考中の呼吸で分ける腰の高さに用いる。
//   node art/manifest.js

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { FIGURE_HEIGHTS } from './heights.js';
import { targetOf } from './image.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = path.join(ROOT, 'src', 'ui', 'public', 'art');
const OUT = path.join(ROOT, 'src', 'ui', 'assets', 'art-manifest.ts');

function listFiles(dir, prefix) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const full = path.join(dir, name);
      const relative = `${prefix}/${name}`;
      return statSync(full).isDirectory() ? listFiles(full, relative) : [relative];
    });
}

// PNG の IHDR から高さを読む。
function pngHeight(file) {
  return readFileSync(path.join(ROOT, 'src', 'ui', 'public', file)).readUInt32BE(20);
}

// [M-UI-HUD]「防壁の殻」「位置」不透明な画素（アルファが閾値を超える）の左右の端の、画の左右中央からの距離（ドット）。
// 取り込み（art/import.js）が書き出す RGBA 8bit・インターレースなしの PNG に限って読む。
function pngReach(file) {
  const data = readFileSync(path.join(ROOT, 'src', 'ui', 'public', file));
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (data[24] !== 8 || data[25] !== 6 || data[28] !== 0) {
    throw new Error(`RGBA 8bit・インターレースなしでない立ち絵：${file}`);
  }
  const chunks = [];
  for (let at = 8; at < data.length; ) {
    const length = data.readUInt32BE(at);
    if (data.toString('latin1', at + 4, at + 8) === 'IDAT') {
      chunks.push(data.subarray(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  let previous = Buffer.alloc(stride);
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 4 ? line[i - 4] : 0;
      const b = previous[i];
      const c = i >= 4 ? previous[i - 4] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 0xff;
    }
    for (let x = 0; x < width; x += 1) {
      if (line[x * 4 + 3] > 16) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    previous = line;
  }
  if (right < 0) {
    return [0, 0];
  }
  return [width / 2 - left, right + 1 - width / 2];
}

export function writeManifest() {
  const files = listFiles(ART_DIR, 'art').sort();
  const body = files.map((file) => `  ${JSON.stringify(file)},`).join('\n');
  const heights = files
    .filter((file) => file.startsWith('art/standing/') && file.endsWith('.png'))
    .map((file) => `  ${JSON.stringify(file)}: ${pngHeight(file)},`)
    .join('\n');
  const bodies = Object.entries(FIGURE_HEIGHTS)
    .map(([id, entry]) => [`art/${targetOf(id)?.file}`, entry.body ?? entry.height])
    .filter(([file]) => files.includes(file))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, height]) => `  ${JSON.stringify(file)}: ${height},`)
    .join('\n');
  const reaches = files
    .filter((file) => file.startsWith('art/standing/') && file.endsWith('.png'))
    .map((file) => `  ${JSON.stringify(file)}: [${pngReach(file).join(', ')}],`)
    .join('\n');
  writeFileSync(
    OUT,
    `// このファイルは art/manifest.js により生成される（[I-PLAN-ASSETS]【実体の投入】）。生成後に人が編集しない。\n` +
      `// src/ui/public/art/ にある実体の一覧。\n` +
      `export const ART_FILES: readonly string[] = [\n${body}${body === '' ? '' : '\n'}];\n\n` +
      `// 立ち絵の高さ（ドット）。\n` +
      `export const STANDING_HEIGHTS: Readonly<Record<string, number>> = {\n${heights}${heights === '' ? '' : '\n'}};\n\n` +
      `// 元の立ち絵の人物の背丈（ドット。[S-LOOK-PRINCIPLE]【盤面の大きさ】）。\n` +
      `export const STANDING_BODIES: Readonly<Record<string, number>> = {\n${bodies}${bodies === '' ? '' : '\n'}};\n\n` +
      `// 立ち絵の不透明な範囲の左右の端の、画の左右中央からの距離（[左, 右] ドット。[M-UI-HUD]「防壁の殻」）。\n` +
      `export const STANDING_REACHES: Readonly<Record<string, readonly [number, number]>> = {\n${reaches}${reaches === '' ? '' : '\n'}};\n`,
  );
  return files.length;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`実体の目録：${writeManifest()} 件`);
}
