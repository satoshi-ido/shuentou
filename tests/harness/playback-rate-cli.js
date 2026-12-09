#!/usr/bin/env node
// [V-TEST-NONFUNC] D-01c（等速の歩み）の計測CLI。配布版（Electron）を起動し、審査範囲の各シーンを等速で流して、
// 時間が流れている間の1秒あたりの歩数を測る。[I-PLAN-SUBMISSION]【基準機】の測定に用いる。
//
//   node tests/harness/playback-rate-cli.js <Shuentou.exe> [--seconds 60] [--port 9350] [--scenes 1-01,1-02,...]
//
// シーンごとに、使い捨てのユーザーデータで実行ファイルを起動引数 --scene-select 付きで起動し
// （[M-UI-SCREENS]［開発用のシーン選択］）、脚本を飛ばしてバトルを始める。再生速度を等速とし、時間停止は
// 直ちに解く。主人公側は、実行可能なアクションがあれば一定の間隔で疑似乱数で1つを選んで実行させる
// （動きのない局面だけを測らないため）。決着したら同じバトルをやり直し、測定時間に達するまで続ける。
// 時間停止中・決着の後・戦闘中の脚本と解説の表示中の時間は測定から除く。乱数と実時刻は本 CLI（測定）にのみ用い、ゲームの決定に関与しない。

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const keepAlive = setInterval(() => undefined, 1000); // WebSocket の待ちだけではイベントループが保たれない
const REVIEW_SCENES = ['1-01', '1-02', '2-01', '2-02', '2-03', '2-04'];
const NOMINAL = 60; // 等速は1描画フレーム1歩（[M-UI-PLAYBACK]）。60Hz の表示で 60歩/秒

const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
}
const exe = args.find((value, index) => !value.startsWith('--') && !args[index - 1]?.startsWith('--'));
if (exe === undefined) {
  throw new Error('使用法: playback-rate-cli.js <Shuentou.exe> [--seconds 60] [--port 9350] [--scenes 1-01,...]');
}
const seconds = Number(option('seconds', '60'));
const port = Number(option('port', '9350'));
const scenes = option('scenes', REVIEW_SCENES.join(',')).split(',');

async function connect() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((target) => target.type === 'page');
      if (page !== undefined) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.onopen = resolve;
          ws.onerror = reject;
        });
        return ws;
      }
    } catch {
      // 起動を待つ
    }
    await sleep(500);
  }
  throw new Error('アプリに接続できない');
}

function client(ws) {
  let id = 0;
  const pending = {};
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id !== undefined && pending[message.id] !== undefined) {
      pending[message.id](message);
      delete pending[message.id];
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      pending[id] = resolve;
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (response.result?.exceptionDetails !== undefined) {
      throw new Error(JSON.stringify(response.result.exceptionDetails).slice(0, 400));
    }
    return response.result?.result?.value;
  };
  return { send, evaluate };
}

// ページ内で用いる補助。ボタンは mousedown で応じる。
const HELPERS = `
  if (!window.__prWrapped) {
    window.__prWrapped = true;
    window.__prRequests = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (...args) { window.__prRequests += 1; return post.apply(this, args); };
  }
  window.__pr = window.__pr ?? {
    press(el) { el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); },
    button(text) { for (const b of document.getElementsByTagName('button')) { if (b.textContent.trim() === text) return b; } return null; },
    buttonStarting(text) { for (const b of document.getElementsByTagName('button')) { if (b.textContent.trim().startsWith(text)) return b; } return null; },
  };
`;

// タイトルからシーン選択を経てバトルの開始まで進める。
async function enterBattle(evaluate, label) {
  await evaluate(HELPERS);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const status = await evaluate(`(() => {
      const pr = window.__pr;
      if (document.querySelector('.ttl-step') !== null) return 'battle';
      const skip = document.querySelector('.script-skip');
      if (skip !== null) { pr.press(skip); return 'script'; }
      const start = pr.button('バトル開始');
      if (start !== null) { pr.press(start); start.click(); return 'pre'; }
      const item = pr.buttonStarting(${JSON.stringify(`${label} `)});
      if (item !== null) { pr.press(item); item.click(); return 'pick'; }
      const open = pr.button('開発用：シーン選択');
      if (open !== null) { pr.press(open); open.click(); return 'title'; }
      return 'other';
    })()`);
    if (process.env.PR_DEBUG) console.error(label, status);
    if (status === 'battle') {
      return;
    }
    await sleep(500);
  }
  throw new Error(`${label}：バトルに入れない`);
}

// ページ内の計測ループ。描画フレームごとに歩数を読み、時間停止を解き、主人公の手を選ぶ。
const MEASURE = `(() => {
  const pr = window.__pr;
  const m = { frames: 0, flowMs: 0, steps: 0, restarts: 0, actions: 0, stop: false, requests0: window.__prRequests };
  let seed = 12345;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const readStep = () => Number((document.querySelector('.ttl-step')?.textContent ?? '').replace(/\\D/g, ''));
  let prevStep = readStep();
  let last = performance.now();
  let sinceAction = 0;
  let stalled = 0;
  const tick = () => {
    if (m.stop) return;
    const now = performance.now();
    // 戦闘中の脚本・解説の画面（[S-SCRIPT-TRIGGER]）は飛ばし、その間は測らない。
    const overlay = document.querySelector('.script-skip') ?? (document.querySelector('.overlay') !== null ? pr.button('読み終えた') : null);
    if (overlay !== null) {
      pr.press(overlay);
      overlay.click();
      last = now;
      requestAnimationFrame(tick);
      return;
    }
    const pause = pr.button('❙❙');
    const paused = pause === null || pause.classList.contains('on');
    if (!paused) { m.flowMs += now - last; m.frames += 1; }
    last = now;
    const step = readStep();
    if (step > prevStep) m.steps += step - prevStep;
    stalled = step === prevStep && paused ? stalled + 1 : 0;
    prevStep = step;
    sinceAction += 1;
    const retry = pr.button('やり直す');
    const cards = sinceAction >= 20 ? document.querySelectorAll('.action-card:not(.inert):not(.in-use)') : [];
    if (retry !== null) {
      pr.press(retry); // 「再走：戦闘」の確認
      m.restarts += 1;
      stalled = 0;
    } else if (stalled >= 120) {
      // 停止を解いても歩が進まない：決着。同じバトルをやり直す
      const rerun = pr.button('再走：戦闘');
      if (rerun !== null) pr.press(rerun);
      stalled = 0;
    } else if (cards.length > 0 && sinceAction >= 20) {
      pr.press(cards[rand(cards.length)]);
      sinceAction = 0;
      m.actions += 1;
    } else if (paused) {
      const x1 = pr.button('▷');
      if (x1 !== null) pr.press(x1);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__measure = m;
  return true;
})()`;

async function measureScene(label) {
  const userData = mkdtempSync(join(os.tmpdir(), 'shuentou-rate-'));
  const app = spawn(exe, ['--scene-select', `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`], {
    stdio: 'ignore',
  });
  try {
    const ws = await connect();
    const { send, evaluate } = client(ws);
    await enterBattle(evaluate, label);
    await evaluate(MEASURE);
    if (process.env.PR_PROFILE) {
      // 調査用：メインスレッドの CPU プロファイルを5秒とり、自己時間の上位を出す。
      await sleep(5000);
      await send('Profiler.enable');
      await send('Profiler.start');
      await sleep(5000);
      const { profile } = (await send('Profiler.stop')).result;
      const nodes = {};
      for (const node of profile.nodes) nodes[node.id] = node.callFrame;
      const self = {};
      profile.samples.forEach((id, index) => {
        const frame = nodes[id];
        const key = `${frame.functionName || '(anon)'} ${frame.url.split('/').pop()}:${frame.columnNumber}`;
        self[key] = (self[key] ?? 0) + (profile.timeDeltas[index] ?? 0);
      });
      const total = Object.values(self).reduce((sum, value) => sum + value, 0);
      for (const [key, value] of Object.entries(self).sort((x, y) => y[1] - x[1]).slice(0, 15)) {
        console.error(`${((100 * value) / total).toFixed(1)}% ${key}`);
      }
    }
    // 流れた時間が測定時間に達するまで待つ（勝利でバトルを離れた場合は、その時点までの値を採る）。
    const deadline = Date.now() + seconds * 1000 * 4;
    let result = null;
    while (Date.now() < deadline) {
      await sleep(1000);
      result = await evaluate(`(() => {
        const m = window.__measure;
        return { flowMs: m.flowMs, frames: m.frames, steps: m.steps, actions: m.actions, restarts: m.restarts, requests: window.__prRequests - m.requests0,
          inBattle: document.querySelector('.ttl-step') !== null };
      })()`);
      if (process.env.PR_DEBUG) console.error(JSON.stringify(result));
      if (result.flowMs >= seconds * 1000 || !result.inBattle) {
        break;
      }
    }
    await evaluate('(() => { window.__measure.stop = true; return true; })()');
    if (process.env.PR_SHOT) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(process.env.PR_SHOT, `${label}.png`), Buffer.from(shot.result.data, 'base64'));
    }
    ws.close();
    return result;
  } finally {
    app.kill();
    await sleep(1500);
    rmSync(userData, { recursive: true, force: true });
  }
}

console.log(`環境：${os.cpus()[0]?.model ?? '不明'} / ${Math.round(os.totalmem() / 1024 ** 3)}GB / ${os.type()} ${os.release()}`);
console.log(`シーン 流れた時間 歩 歩/秒 fps 主人公の手 やり直し 探索の要求（等速は ${NOMINAL}歩/秒）`);
let totalSteps = 0;
let totalMs = 0;
for (const label of scenes) {
  const r = await measureScene(label);
  totalSteps += r.steps;
  totalMs += r.flowMs;
  const sec = r.flowMs / 1000;
  console.log(
    `${label} ${sec.toFixed(1)}s ${r.steps} ${(r.steps / sec).toFixed(1)} ${(r.frames / sec).toFixed(1)} ${r.actions} ${r.restarts} ${r.requests}`,
  );
}
clearInterval(keepAlive);
console.log(`[審査範囲] ${(totalSteps / (totalMs / 1000)).toFixed(1)} 歩/秒`);
