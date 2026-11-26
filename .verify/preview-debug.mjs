import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 940 } });
const p = await ctx.newPage();
const logs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
await p.goto('http://localhost:3000/ops-preview.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(12000);
const r = await p.evaluate(() => {
  const f = document.querySelector('#frame');
  const d = f && f.contentDocument;
  const w = f && f.contentWindow;
  return {
    url: w ? w.location.href : null,
    text: d ? d.body.innerText.replace(/\n+/g, ' | ').slice(0, 700) : null,
    cards: d ? d.querySelectorAll('.ops-card').length : 0,
    skeleton: d ? d.querySelectorAll('.ops-skeleton').length : 0,
    lsOrders: (() => { try { return JSON.parse(w.localStorage.getItem('obsidian_truck_orders') || '[]').length; } catch { return -1; } })(),
    lsKeys: (() => { try { return Object.keys(w.localStorage).filter((k) => k.includes('merchant') || k.includes('ops')).join(','); } catch { return null; } })()
  };
});
console.log(JSON.stringify({ r, logs: logs.slice(0, 6) }, null, 2));
await b.close();
