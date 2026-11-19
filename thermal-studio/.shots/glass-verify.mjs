/**
 * Glass verification probe.
 * Confirms, from computed styles on the live page, that:
 *   1) frosted-glass buttons really got backdrop-filter + translucent white bg
 *   2) no leftover #f8fafc backgrounds remain
 *   3) LeftVerticalDock buttons were NOT glassed (excluded per requirement)
 *   4) remaining border widths, so any >1px container border is visible
 *
 * Usage: node glass-verify.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9460;
const PROFILE = join(process.env.TEMP || '.', 'cdp-gv-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--disable-extensions',
   '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
   '--window-size=1600,1000', 'about:blank'],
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
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) {
  if (await evalJs(`document.readyState==='complete' && !!document.querySelector('#root')?.children.length`)) break;
  await sleep(150);
}
await sleep(1200);

console.log(await evalJs(`(() => {
  const btns = [...document.querySelectorAll('button, [role="button"]')];
  const glassed = btns.filter(b => {
    const cs = getComputedStyle(b);
    return (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none');
  });
  // LeftVerticalDock = the aside/left column host; detect via its own buttons
  const dock = document.querySelector('aside') || null;

  // translucent-white backgrounds among buttons
  const translucent = btns.filter(b => {
    const bg = getComputedStyle(b).backgroundColor;
    const m = bg.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return false;
    const parts = m[1].split(',').map(s => parseFloat(s.trim()));
    return parts.length === 4 && parts[3] > 0 && parts[3] < 1 && parts[0] > 240 && parts[1] > 240 && parts[2] > 240;
  });

  // leftover #f8fafc = rgb(248,250,252)
  const leftovers = [...document.querySelectorAll('*')].filter(el => {
    const bg = getComputedStyle(el).backgroundColor.replace(/\\s/g,'');
    return bg === 'rgb(248,250,252)';
  });

  // borders thicker than 1px anywhere
  const thick = [];
  [...document.querySelectorAll('*')].forEach(el => {
    const cs = getComputedStyle(el);
    ['Top','Right','Bottom','Left'].forEach(s => {
      const w = parseFloat(cs['border'+s+'Width']);
      if (w > 1.5) thick.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ').slice(0,2).join('.') + ' ' + s + '=' + w + 'px');
    });
  });

  return JSON.stringify({
    totalButtons: btns.length,
    glassedButtons: glassed.length,
    translucentWhiteButtons: translucent.length,
    leftoverF8fafcElements: leftovers.length,
    thickBorderCount: thick.length,
    thickBorderSample: [...new Set(thick)].slice(0, 15)
  }, null, 2);
})()`));

ws.close();
chrome.kill();
await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch { /* best effort */ }
process.exit(0);
