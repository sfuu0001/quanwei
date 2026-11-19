/**
 * DOM inspector: dumps the real structure of one card's receipt preview so
 * selectors can be written against ground truth instead of assumption.
 * Usage: node dom-inspect.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9440;
const PROFILE = join(process.env.TEMP || '.', 'cdp-di-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-extensions',
   '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
   '--window-size=1440,1000', 'about:blank'],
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
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout: ' + method)); } }, 20000);
  });
}
let wsUrl;
for (let i = 0; i < 60; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const t = (await res.json()).find((x) => x.type === 'page');
    if (t?.webSocketDebuggerUrl) { wsUrl = t.webSocketDebuggerUrl; break; }
  } catch { /* retry */ }
  await sleep(250);
}
ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
});
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.value;

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  if (await evalJs(`document.readyState==='complete' && !!document.querySelector('#root')?.children.length`)) break;
  await sleep(150);
}
await sleep(500);
await evalJs(`[...document.querySelectorAll('button')].find(x=>x.textContent.includes('7套全景展台')).click()`);
await sleep(4000);

console.log('--- querySelectorAll counts on live page ---');
console.log(await evalJs(`JSON.stringify({
  allCardsByRole: document.querySelectorAll('[role="button"]').length,
  cardsByAriaPrefix: document.querySelectorAll('[aria-label^="穿透载入套系"]').length,
  cardsByAriaAny: document.querySelectorAll('[aria-label*="套系"]').length,
  receiptPaper: document.querySelectorAll('[data-receipt-paper]').length,
  receiptLine: document.querySelectorAll('[data-receipt-line]').length,
  modalPresent: !!document.querySelector('.fixed.inset-0'),
  ariaLabels: [...document.querySelectorAll('[role="button"]')].slice(0,9).map(c=>c.getAttribute('aria-label'))
}, null, 2)`));

console.log('--- outline of first card receipt area ---');
console.log(await evalJs(`(() => {
  const card = document.querySelectorAll('[role="button"]')[0];
  if (!card) return 'no card';
  const paper = card.querySelector('[data-receipt-paper]');
  if (!paper) return 'NO data-receipt-paper; card.innerHTML head: ' + card.innerHTML.slice(0,400);
  const out = ['paper found. class=' + paper.className];
  out.push('children: ' + [...paper.children].map(c => c.tagName + '[' + (c.getAttribute('data-receipt-line')||'-') + '] o=' + getComputedStyle(c).opacity).join(' | '));
  out.push('paper opacity=' + getComputedStyle(paper).opacity + ' clip=' + getComputedStyle(paper).clipPath);
  return out.join('\\n');
})()`));

ws.close();
chrome.kill();
await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch { /* best effort */ }
process.exit(0);
