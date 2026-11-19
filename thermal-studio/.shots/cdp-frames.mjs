/**
 * CDP frame-capture harness.
 * Launches headless Chrome, opens a URL, and captures N screenshots at precise
 * wall-clock offsets so entrance animations can be inspected mid-flight.
 *
 * Usage: node cdp-frames.mjs <url> <outDir> <clipW> <clipH> <t1,t2,t3...>
 * Each t is milliseconds after the page reports document.readyState==='complete'.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [url, outDir, clipW, clipH, timesArg] = process.argv.slice(2);
const times = timesArg.split(',').map(Number);
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const PROFILE = join(process.env.TEMP || '.', 'cdp-thermal-' + Date.now());

mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-first-run',
    '--disable-extensions',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--window-size=1440,1000',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

let ws;
const pending = new Map();
let msgId = 0;

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error('timeout: ' + method));
      }
    }, 20000);
  });
}

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error('Chrome DevTools endpoint never became available');
}

const wsUrl = await connect();
ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});

await send('Page.enable');
await send('Runtime.enable');

// Deterministic viewport
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});

await send('Page.navigate', { url });

// Wait for load, then for the app to actually mount
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', {
    expression: `document.readyState === 'complete' && !!document.querySelector('#root')?.children.length`,
    returnByValue: true,
  });
  if (r.result?.value === true) break;
  await sleep(150);
}

// Let fonts settle without letting the entrance animation finish
await send('Runtime.evaluate', {
  expression: `document.fonts.ready.then(()=>1)`,
  awaitPromise: true,
  returnByValue: true,
});

const t0 = Date.now();
const results = [];
for (const t of times) {
  const wait = t - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: Number(clipW), height: Number(clipH), scale: 1 },
    captureBeyondViewport: false,
  });
  const file = join(outDir, `frame-${String(t).padStart(5, '0')}ms.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  results.push({ t, file, bytes: Buffer.from(shot.data, 'base64').length });
}

// Report whether motion actually animated (not just static CSS)
const anim = await send('Runtime.evaluate', {
  expression: `JSON.stringify({
    animations: document.getAnimations().length,
    running: document.getAnimations().filter(a=>a.playState==='running').length,
    cards: document.querySelectorAll('[role="button"][aria-label^="穿透载入套系"]').length
  })`,
  returnByValue: true,
});

console.log(JSON.stringify({ frames: results, animationProbe: JSON.parse(anim.result.value) }, null, 2));

ws.close();
chrome.kill();
await sleep(400);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
