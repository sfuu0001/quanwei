/**
 * Exclusion + final-state verification.
 * Proves: buttons INSIDE the left vertical dock have NO backdrop-filter, while
 * buttons elsewhere DO. Also reports container border widths in the dock.
 *
 * Usage: node exclude-verify.mjs <url>
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv[2];
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9480;
const PROFILE = join(process.env.TEMP || '.', 'cdp-ex-' + Date.now());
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
  const isGlass = (el) => {
    const cs = getComputedStyle(el);
    const f = cs.backdropFilter || cs.webkitBackdropFilter || '';
    return f && f !== 'none';
  };
  // The left dock column: find the element that contains the 经营联别 card grid.
  // Identify via the '经营联别' label's nearest positioned column ancestor.
  let dockCol = null;
  const labels = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /经营联别/.test(e.textContent));
  if (labels.length) {
    let el = labels[0];
    while (el && el !== document.body) {
      const r = el.getBoundingClientRect();
      if (r.width > 280 && r.width < 420 && r.height > 400) { dockCol = el; break; }
      el = el.parentElement;
    }
  }
  const all = [...document.querySelectorAll('button')];
  const inDock = dockCol ? all.filter(b => dockCol.contains(b)) : [];
  const outside = dockCol ? all.filter(b => !dockCol.contains(b)) : all;

  return JSON.stringify({
    dockColumnFound: !!dockCol,
    dockColumnWidth: dockCol ? Math.round(dockCol.getBoundingClientRect().width) : null,
    buttonsInsideDock: inDock.length,
    glassedInsideDock: inDock.filter(isGlass).length,
    buttonsOutsideDock: outside.length,
    glassedOutsideDock: outside.filter(isGlass).length,
    dockSampleLabels: inDock.slice(0,5).map(b => (b.innerText||'').replace(/\\s+/g,' ').slice(0,16))
  }, null, 2);
})()`));

// Border widths of container cards inside the dock
console.log(await evalJs(`(() => {
  const cards = [...document.querySelectorAll('div')].filter(d => /rounded-2xl|rounded-xl/.test(String(d.className)) && d.querySelector('.material-symbols-outlined'));
  const rows = cards.slice(0, 10).map(c => {
    const cs = getComputedStyle(c);
    return { w: cs.borderTopWidth, style: cs.borderTopStyle, radius: cs.borderTopLeftRadius, cls: String(c.className).split(' ').slice(0,3).join(' ') };
  });
  return 'container borders (sample): ' + JSON.stringify(rows, null, 1);
})()`));

ws.close(); chrome.kill(); await sleep(250);
try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
process.exit(0);
