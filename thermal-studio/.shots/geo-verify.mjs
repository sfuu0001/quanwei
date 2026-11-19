/**
 * Geometric exclusion check: the left dock occupies the leftmost column.
 * Assert no button within that x-range has a backdrop-filter, and that buttons
 * to the right do. Also lists any container with border > 1px together with the
 * utility responsible, so intentional cases can be told apart from oversights.
 *
 * Usage: node geo-verify.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9490;
const PROFILE = join(process.env.TEMP || '.', 'cdp-geo-' + Date.now());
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
  const glass = (el) => { const cs = getComputedStyle(el); const f = cs.backdropFilter || cs.webkitBackdropFilter || ''; return !!f && f !== 'none'; };
  const btns = [...document.querySelectorAll('button')].map(b => ({ b, r: b.getBoundingClientRect() }));
  // left dock column = leftmost 430px band (280-320px panels + 72px rail inside the 1920 canvas)
  const dockBtns = btns.filter(x => x.r.left < 430 && x.r.width > 0);
  const restBtns = btns.filter(x => x.r.left >= 430 && x.r.width > 0);
  return JSON.stringify({
    leftBandButtons: dockBtns.length,
    leftBandGlassed: dockBtns.filter(x => glass(x.b)).length,
    rightSideButtons: restBtns.length,
    rightSideGlassed: restBtns.filter(x => glass(x.b)).length,
    leftBandSample: dockBtns.slice(0,4).map(x => ({ t:(x.b.innerText||'').replace(/\\s+/g,' ').slice(0,14), left:Math.round(x.r.left), glass: glass(x.b) }))
  }, null, 2);
})()`));

console.log(await evalJs(`(() => {
  const out = [];
  [...document.querySelectorAll('*')].forEach(el => {
    const cs = getComputedStyle(el);
    const w = Math.max(parseFloat(cs.borderTopWidth)||0, parseFloat(cs.borderBottomWidth)||0, parseFloat(cs.borderLeftWidth)||0, parseFloat(cs.borderRightWidth)||0);
    if (w > 1.5) {
      const cls = String(el.className||'');
      const culprit = (cls.match(/border(-[trbl])?-(2|4|\\[3px\\])/) || ['(none in class)'])[0];
      out.push(el.tagName.toLowerCase() + ' | ' + w + 'px | ' + culprit + ' | ' + cls.split(' ').slice(0,4).join(' '));
    }
  });
  return 'THICK BORDERS (' + out.length + '):\\n' + [...new Set(out)].join('\\n');
})()`));

ws.close(); chrome.kill(); await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
process.exit(0);
