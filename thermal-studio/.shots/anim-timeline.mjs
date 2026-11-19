/**
 * Animation timeline analyzer.
 * Polls computed opacity/transform of the 7 showcase cards at high frequency
 * via CDP and prints the real stagger timeline, so a wave animation can be
 * distinguished from an instant appear.
 *
 * Usage: node anim-timeline.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9334;
const PROFILE = join(process.env.TEMP || '.', 'cdp-tl-' + Date.now());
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

// Install a sampler BEFORE navigation so it observes the whole boot
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__TL = { samples: [], start: null, phaseLog: [] };
    (function poll() {
      const cards = document.querySelectorAll('[role="button"][aria-label^="穿透载入套系"]');
      const loading = document.querySelector('[class*="animate-pulse"]');
      const t = performance.now();
      if (cards.length) {
        if (window.__TL.start === null) window.__TL.start = t;
        window.__TL.samples.push({
          t: Math.round(t),
          o: Array.from(cards).map(c => +getComputedStyle(c).opacity.slice(0,5)),
          y: Array.from(cards).map(c => {
            const m = new DOMMatrixReadOnly(getComputedStyle(c).transform);
            return Math.round(m.m42);
          })
        });
      }
      requestAnimationFrame(poll);
    })();
  `,
});

await send('Page.navigate', { url });

// Wait until cards exist and have settled (or timeout)
for (let i = 0; i < 120; i++) {
  const r = await send('Runtime.evaluate', {
    expression: `window.__TL.samples.length > 0 && window.__TL.samples.at(-1).o.every(v=>v>0.99)`,
    returnByValue: true,
  });
  if (r.result?.value === true) break;
  await sleep(100);
}
await sleep(400);

const res = await send('Runtime.evaluate', {
  expression: `(() => {
    const s = window.__TL.samples;
    if (!s.length) return JSON.stringify({error:'no samples'});
    const t0 = s[0].t;
    // For each card, find the first frame where opacity crosses 0.5 -> "appear time"
    const appear = [];
    for (let c = 0; c < s[0].o.length; c++) {
      const hit = s.find(f => f.o[c] > 0.5);
      appear.push(hit ? hit.t - t0 : null);
    }
    // Delta between consecutive card appear times = the visible stagger
    const deltas = appear.slice(1).map((v,i) => (v===null||appear[i]===null)?null:Math.round(v-appear[i]));
    return JSON.stringify({
      framesSampled: s.length,
      windowMs: Math.round(s.at(-1).t - t0),
      cardAppearMs: appear.map(v=>v===null?null:Math.round(v)),
      staggerDeltasMs: deltas,
      firstFrameOpacities: s[0].o,
      firstFrameY: s[0].y,
      distinctOpacitySteps: new Set(s.map(f=>f.o[0])).size
    }, null, 2);
  })()`,
  returnByValue: true,
});

console.log(res.result.value);

// Also capture computed card layout to prove the 3-column wrap
const layout = await send('Runtime.evaluate', {
  expression: `(() => {
    const cards = [...document.querySelectorAll('[role="button"][aria-label^="穿透载入套系"]')];
    const rows = {};
    cards.forEach((c,i) => {
      const r = c.getBoundingClientRect();
      const key = Math.round(r.top);
      (rows[key] ||= []).push(i+1);
    });
    return JSON.stringify({ perRow: Object.values(rows), columns: Object.values(rows)[0]?.length });
  })()`,
  returnByValue: true,
});
console.log('LAYOUT: ' + layout.result.value);

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
