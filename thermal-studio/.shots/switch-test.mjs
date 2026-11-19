/**
 * Behavioral test: proving card click actually switches the suite.
 * Opens showcase -> reads active suite -> clicks card #5 -> verifies the main
 * canvas switched and the modal closed.
 *
 * Usage: node switch-test.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9380;
const PROFILE = join(process.env.TEMP || '.', 'cdp-sw-' + Date.now());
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

const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  return r.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  if (await evalJs(`document.readyState==='complete' && !!document.querySelector('#root')?.children.length`)) break;
  await sleep(150);
}
await sleep(600);

const before = await evalJs(`document.querySelector('#receipt-bento')?.innerText.slice(0, 160).replace(/\\s+/g,' ')`);

// Open showcase
await evalJs(`[...document.querySelectorAll('button')].find(x=>x.textContent.includes('7套全景展台')).click()`);
await sleep(2600); // wait out loading + stagger

const cards = await evalJs(`JSON.stringify([...document.querySelectorAll('[aria-label^="穿透载入套系"]')].map(c=>c.getAttribute('aria-label')))`);
console.log('CARDS: ' + cards);

// Click card #5 (index 4)
await evalJs(`[...document.querySelectorAll('[aria-label^="穿透载入套系"]')][4].click()`);
await sleep(900);

const modalGone = await evalJs(`!document.querySelector('[aria-label^="穿透载入套系"]')`);
const after = await evalJs(`document.querySelector('#receipt-bento')?.innerText.slice(0, 160).replace(/\\s+/g,' ')`);

console.log('MODAL_CLOSED_AFTER_CLICK: ' + modalGone);
console.log('CANVAS_BEFORE: ' + before);
console.log('CANVAS_AFTER : ' + after);
console.log('CANVAS_CHANGED: ' + (before !== after));

ws.close();
chrome.kill();
await sleep(250);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
