/**
 * Modal body geometry probe (runs against a live page).
 * Usage: node body-probe.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9336;
const PROFILE = join(process.env.TEMP || '.', 'cdp-bp-' + Date.now());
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

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});

// Record the modal body height every animation frame from the moment it appears
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__BP = [];
    (function poll(){
      const modal = document.querySelector('.fixed.inset-0 .bg-white.rounded-2xl');
      if (modal) {
        const body = modal.children[1];
        const r = body?.getBoundingClientRect();
        window.__BP.push({
          t: Math.round(performance.now()),
          modalH: Math.round(modal.getBoundingClientRect().height),
          bodyH: r ? Math.round(r.height) : null,
          hasCards: !!document.querySelector('[aria-label^="穿透载入套系"]'),
          hasSpinner: !!document.querySelector('.border-t-amber-500')
        });
      }
      requestAnimationFrame(poll);
    })();
  `,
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
await sleep(400);
await send('Runtime.evaluate', {
  expression: `[...document.querySelectorAll('button')].find(x=>x.textContent.includes('7套全景展台')).click()`,
  returnByValue: true,
});
await sleep(2500);

const res = await send('Runtime.evaluate', {
  expression: `(() => {
    const s = window.__BP;
    if (!s.length) return '{"error":"no samples"}';
    const t0 = s[0].t;
    // Collapse into distinct phases by modal height
    const phases = [];
    let cur = null;
    for (const f of s) {
      const key = f.modalH + '|' + f.hasCards + '|' + f.hasSpinner;
      if (!cur || cur.key !== key) {
        cur = { key, fromMs: f.t - t0, toMs: f.t - t0, modalH: f.modalH, bodyH: f.bodyH, hasCards: f.hasCards, hasSpinner: f.hasSpinner };
        phases.push(cur);
      } else { cur.toMs = f.t - t0; }
    }
    return JSON.stringify({
      totalFrames: s.length,
      windowMs: Math.round(s.at(-1).t - t0),
      minModalH: Math.min(...s.map(f=>f.modalH)),
      maxModalH: Math.max(...s.map(f=>f.modalH)),
      phases: phases.filter(p=>p.toMs-p.fromMs >= 0)
    }, null, 2);
  })()`,
  returnByValue: true,
});
console.log(res.result.value);

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
