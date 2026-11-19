/**
 * Report which elements still COMPUTE to the near-white #f8fafc, grouped by
 * class utility, so the literal colour removal can be told apart from the
 * bg-slate-50 design token usage.
 *
 * Usage: node color-audit.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9500;
const PROFILE = join(process.env.TEMP || '.', 'cdp-ca-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--disable-extensions','--hide-scrollbars',`--remote-debugging-port=${PORT}`,`--user-data-dir=${PROFILE}`,'--window-size=1600,1000','about:blank'], { stdio: 'ignore' });
let ws; const pending = new Map(); let msgId = 0;
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout: ' + method)); } }, 20000);
  });
}
let wsUrl;
for (let i = 0; i < 60; i++) {
  try { const res = await fetch(`http://127.0.0.1:${PORT}/json/list`); const t = (await res.json()).find((x) => x.type === 'page'); if (t?.webSocketDebuggerUrl) { wsUrl = t.webSocketDebuggerUrl; break; } } catch {}
  await sleep(250);
}
ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.value;

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
for (let i = 0; i < 80; i++) { if (await evalJs(`document.readyState==='complete' && !!document.querySelector('#root')?.children.length`)) break; await sleep(150); }
await sleep(1500);

console.log(await evalJs(`(() => {
  const norm = (s) => s.replace(/\\s/g,'');
  const hits = [];
  [...document.querySelectorAll('*')].forEach(el => {
    const n = norm(getComputedStyle(el).backgroundColor);
    // slate-50 paints as rgb(248,250,252) when opaque, or as an oklab() with
    // lightness ~0.984 when alpha is applied. Accept both forms.
    const rgbHit = n === 'rgb(248,250,252)';
    const m = n.match(/^oklab\\(([\\d.]+)/);
    const oklabHit = m ? (parseFloat(m[1]) > 0.975 && parseFloat(m[1]) < 0.995) : false;
    if (rgbHit || oklabHit) {
      const cls = String(el.className||'');
      const util = (cls.match(/bg-slate-50(?:\\/\\d+)?|bg-\\[#f8fafc\\]/)||['(other)'])[0];
      hits.push({ tag: el.tagName.toLowerCase(), util, opaque: rgbHit });
    }
  });
  const byUtil = {};
  hits.forEach(h => { byUtil[h.util] = (byUtil[h.util]||0)+1; });
  return JSON.stringify({
    totalElementsWithNearWhiteBg: hits.length,
    byUtility: byUtil,
    literalHexRemaining: hits.filter(h => h.util === 'bg-[#f8fafc]').length,
    opaqueCount: hits.filter(h => h.opaque).length,
    detail: hits.map(h => h.tag + ' :: ' + h.util)
  }, null, 2);
})()`));

ws.close(); chrome.kill(); await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
process.exit(0);
