/**
 * Single-precise-frame capture: one CDP screenshot at an exact offset after click.
 * Usage: node one-frame.mjs <url> <outFile> <atMs> [scrollToCards]
 */
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [url, outFile, atMsArg, scrollArg, wArg, hArg] = process.argv.slice(2);
const atMs = Number(atMsArg);
const VW = Number(wArg) || 1440;
const VH = Number(hArg) || 1000;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9340 + Math.floor(Math.random() * 40);
const PROFILE = join(process.env.TEMP || '.', 'cdp-1f-' + Date.now());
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
    `--window-size=${VW},${VH}`,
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

let wsUrl;
for (let i = 0; i < 60; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const t = (await res.json()).find((x) => x.type === 'page');
    if (t?.webSocketDebuggerUrl) {
      wsUrl = t.webSocketDebuggerUrl;
      break;
    }
  } catch {
    /* retry */
  }
  await sleep(250);
}
ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  }
});

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Emulation.setDeviceMetricsOverride', {
  width: VW,
  height: VH,
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', {
    expression: `document.readyState==='complete' && !!document.querySelector('#root')?.children.length`,
    returnByValue: true,
  });
  if (r.result?.value === true) break;
  await sleep(150);
}
await sleep(500);

// Freeze CSS animations at a chosen point is not needed; we sample wall-clock.
await send('Runtime.evaluate', {
  expression: `[...document.querySelectorAll('button')].find(x=>x.textContent.includes('7套全景展台')).click()`,
  returnByValue: true,
});

await sleep(atMs);

if (scrollArg === 'scroll') {
  await send('Runtime.evaluate', {
    expression: `(() => {
      const body = document.querySelector('.fixed.inset-0 .bg-white.rounded-2xl')?.children[1];
      if (body) body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight - 10);
      return body?.scrollTop;
    })()`,
    returnByValue: true,
  });
  await sleep(120);
}

const shot = await send('Page.captureScreenshot', {
  format: 'png',
  clip: { x: 0, y: 0, width: VW, height: VH, scale: 1 },
  captureBeyondViewport: false,
});
writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
console.log('wrote ' + outFile + ' (' + Buffer.from(shot.data, 'base64').length + ' bytes) at ~' + atMs + 'ms');

ws.close();
chrome.kill();
await sleep(250);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
