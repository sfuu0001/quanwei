/**
 * Inspect computed background/backdrop of the first few glassed buttons.
 * Usage: node glass-bg.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9470;
const PROFILE = join(process.env.TEMP || '.', 'cdp-gb-' + Date.now());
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
await sleep(1200);

console.log(await evalJs(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const glassed = btns.filter(b => { const cs = getComputedStyle(b); return cs.backdropFilter && cs.backdropFilter !== 'none'; });
  const rows = glassed.slice(0, 8).map(b => {
    const cs = getComputedStyle(b);
    return {
      text: (b.innerText || b.getAttribute('title') || '').replace(/\\s+/g,' ').slice(0, 18),
      bg: cs.backgroundColor,
      backdrop: cs.backdropFilter,
      borderColor: cs.borderTopColor,
      borderWidth: cs.borderTopWidth
    };
  });
  const nonGlassed = btns.filter(b => { const cs = getComputedStyle(b); return !cs.backdropFilter || cs.backdropFilter === 'none'; });
  return JSON.stringify({
    glassedCount: glassed.length,
    nonGlassedCount: nonGlassed.length,
    glassedSamples: rows,
    nonGlassedSamples: nonGlassed.slice(0,6).map(b => (b.innerText||b.getAttribute('title')||'').replace(/\\s+/g,' ').slice(0,24))
  }, null, 2);
})()`));

ws.close(); chrome.kill(); await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
process.exit(0);
