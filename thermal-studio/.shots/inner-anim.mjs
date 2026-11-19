/**
 * Inner-animation timeline probe.
 * Measures, per card, the CSS custom property --motion-index (which carries the
 * computed delay for the ink-ing animation) and samples computed opacity/hover
 * states over time. Proves the per-card "paper feed + line-by-line ink" detail
 * is a real staggered animation rather than a static paint.
 *
 * Usage: node inner-anim.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [url, outDir] = process.argv.slice(2);
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9420;
const PROFILE = join(process.env.TEMP || '.', 'cdp-ia-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (outDir) mkdirSync(outDir, { recursive: true });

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

// Sampler installed before navigation
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__IA = [];
    (function poll(){
      const cards = [...document.querySelectorAll('[role="button"][aria-label^="穿透载入套系"]')];
      if (cards.length) {
        // per card: receipt opacity + per-line opacity
        const snap = cards.map(c => {
          const receipt = c.querySelector('[data-receipt-paper]');
          const lines = receipt ? [...receipt.querySelectorAll('[data-receipt-line]')] : [];
          return {
            r: receipt ? +(getComputedStyle(receipt).opacity) : null,
            clip: receipt ? getComputedStyle(receipt).clipPath : null,
            lines: lines.map(el => {
              const cs = getComputedStyle(el);
              return { o: +(+cs.opacity).toFixed(2), idx: cs.getPropertyValue('--motion-index').trim() };
            })
          };
        });
        window.__IA.push({ t: Math.round(performance.now()), snap });
      }
      requestAnimationFrame(poll);
    })();
  `,
});

await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  if (await evalJs(`document.readyState==='complete' && !!document.querySelector('#root')?.children.length`)) break;
  await sleep(150);
}
await sleep(500);
await evalJs(`[...document.querySelectorAll('button')].find(x=>x.textContent.includes('7套全景展台')).click()`);

// Wait for the ink animation to finish on the last card (~2.1s after grid mount)
await sleep(3800);

const report = await evalJs(`(() => {
  const s = window.__IA;
  if (!s.length) return JSON.stringify({error:'no samples'});
  const t0 = s[0].t;
  const nCards = s[0].snap.length;
  const out = { frames: s.length, windowMs: Math.round(s.at(-1).t - t0), cards: [] };
  for (let c = 0; c < nCards; c++) {
    const lines = s[0].snap[c].lines.length;
    const lineAppear = [];
    for (let l = 0; l < lines; l++) {
      const hit = s.find(f => f.snap[c] && f.snap[c].lines[l] && f.snap[c].lines[l].o > 0.5);
      lineAppear.push(hit ? Math.round(hit.t - t0) : null);
    }
    const receiptHit = s.find(f => f.snap[c] && f.snap[c].r > 0.9);
    out.cards.push({
      card: c + 1,
      receiptVisibleMs: receiptHit ? Math.round(receiptHit.t - t0) : null,
      lines: lines,
      lineAppearMs: lineAppear,
      lineDeltasMs: lineAppear.slice(1).map((v,i)=> (v===null||lineAppear[i]===null)?null:Math.round(v-lineAppear[i]))
    });
  }
  // Delay values motion computed for the ink lines (--motion-index)
  out.motionIndexSample = (s.at(-1).snap[0]?.lines || []).map(l => l.idx);
  out.motionIndexLastCard = (s.at(-1).snap[nCards-1]?.lines || []).map(l => l.idx);
  return JSON.stringify(out, null, 2);
})()`);
console.log(report);

// Hover test: does the card lift + scale on hover?
const hover = await evalJs(`(() => {
  const card = document.querySelector('[aria-label^="穿透载入套系"]');
  const r = card.getBoundingClientRect();
  return JSON.stringify({ x: Math.round(r.x + r.width/2), y: Math.round(r.y + 30) });
})()`);
const { x, y } = JSON.parse(hover);
const beforeT = await evalJs(`getComputedStyle(document.querySelector('[aria-label^="穿透载入套系"]')).transform`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
await sleep(600);
const afterT = await evalJs(`getComputedStyle(document.querySelector('[aria-label^="穿透载入套系"]')).transform`);
console.log('HOVER transform before: ' + beforeT);
console.log('HOVER transform after : ' + afterT);
console.log('HOVER_LIFT_WORKS: ' + (beforeT !== afterT));

ws.close();
chrome.kill();
await sleep(250);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
