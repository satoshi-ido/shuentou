#!/usr/bin/env node
// [I-PLAN-SUBMISSION]【企画書の指定】 企画書の原稿（proposal.html）をPDFにする。
//
//   node docs/submission/build.mjs           下書き。【要記入】が残っていても出力し、件数を示す
//   node docs/submission/build.mjs --final   提出用。【要…】の残存、連絡先らしい文字列、15ページ超過があれば失敗する
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_PAGES = 15;
const DIR = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(DIR, 'proposal.html');
const OUT_DIR = path.join(DIR, 'build');
const final = process.argv.includes('--final');
const output = path.join(OUT_DIR, final ? 'shuentou-proposal.pdf' : 'shuentou-proposal-draft.pdf');

const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
if (browser === undefined) throw new Error('Edge または Chrome が見つからない');

const html = readFileSync(SOURCE, 'utf8');
const errors = [];
const todos = html.match(/【要[^】]*】/gu) ?? [];
if (todos.length > 0) errors.push(`未確定の項目が${todos.length}件残っている：\n  ${todos.join('\n  ')}`);
if (/[\w.+-]+@[\w-]+\.[\w.]+|0\d{1,4}-\d{1,4}-\d{3,4}/u.test(html)) errors.push('メールアドレスか電話番号らしい文字列がある');

mkdirSync(OUT_DIR, { recursive: true });
rmSync(output, { force: true });
const profile = path.join(OUT_DIR, 'profile');
execFileSync(
  browser,
  ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--user-data-dir=${profile}`, `--print-to-pdf=${output}`, pathToFileURL(SOURCE).href],
  { stdio: 'ignore', timeout: 60000 },
);
rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

const pages = (readFileSync(output, 'latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
if (pages === 0 || pages > MAX_PAGES) errors.push(`ページ数が${pages}（上限${MAX_PAGES}）`);
console.log(`${output}\n${pages}ページ`);
if (errors.length > 0) {
  console.log(errors.join('\n'));
  if (final) {
    rmSync(output, { force: true });
    process.exit(1);
  }
}
