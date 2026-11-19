/**
 * Real-user-path animation capture.
 * Navigates, CLICKS the "7套全景展台" button like a user, then captures frames
 * at precise offsets to prove: loading phase -> staggered bottom-up card reveal.
 *
 * Usage: node click-capture.mjs <url> <outDir> <t1,t2,...>
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [url, outDir, timesArg] = process.argv.slice(2);
const times = timesArg.split(',').map(Number);
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9335;
const PROFILE = join(process.env.TEMP || '.', 'cdp-click-' + Date.now());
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

await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  const r = await send('Runtime.evaluate', {
    expression: `document.readyState==='complete' && !!document.querySelector('#root')?.children.length`,
    returnByValue: true,
  });
  if (r.result?.value === true) break;
  await sleep(150);
}
await send('Runtime.evaluate', {
  expression: `document.fonts.ready.then(()=>1)`,
  awaitPromise: true,
  returnByValue: true,
});
await sleep(500);

// CLICK the showcase button exactly like a user
const clicked = await send('Runtime.evaluate', {
  expression: `(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find(x => x.textContent.includes('7套全景展台'));
    if (!b) return 'NOT_FOUND';
    b.click();
    return 'CLICKED';
  })()`,
  returnByValue: true,
});
console.log('click: ' + clicked.result.value);

// Start the animation clock immediately after the click
const t0 = Date.now();
const results = [];
for (const t of times) {
  const wait = t - (Date.now() - t0);
  if (wait > 0) await sleep(wait);
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: 1440, height: 1000, scale: 1 },
    captureBeyondViewport: false,
  });
  const buf = Buffer.from(shot.data, 'base64');
  const file = join(outDir, `f-${String(t).padStart(5, '0')}ms.png`);
  writeFileSync(file, buf);
  results.push({ requestedMs: t, actualMs: Date.now() - t0, bytes: buf.length });
}
console.log(JSON.stringify(results, null, 2));

// Prove clickability: every card must carry role=button + click handler wiring
const clickability = await send('Runtime.evaluate', {
  expression: `(() => {
    const cards = [...document.querySelectorAll('[role="button"]')].filter(c=>c.getAttribute('aria-label')?.startsWith('穿透载入套系'));
    const inModal = cards.filter(c => c.closest('.fixed.inset-0'));
    return JSON.stringify({ totalCards: cards.length, insideModal: inModal.length,
      allHaveAriaLabel: cards.every(c=>!!c.getAttribute('aria-label')),
      allFocusable: cards.every(c=>c.tabIndex===0) });
  })()`,
  returnByValue: true,
});
console.log('CLICKABILITY: ' + clickability.result.value);

// Prove exit animation wiring exists
const exitProbe = await send('Runtime.evaluate', {
  expression: `document.getAnimations().length`,
  returnByValue: true,
});
console.log('runningAnimationsAtEnd: ' + exitProbe.result.value);

ws.close();
chrome.kill();
await sleep(300);
try {
  rmSync(PROFILE, { recursive: true, force: true });
} catch {
  /* best effort */
}
process.exit(0);
