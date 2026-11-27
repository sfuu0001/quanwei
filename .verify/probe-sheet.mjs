import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();

const failed = [];
p.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
p.on('requestfailed', (r) => failed.push('FAILED ' + r.url()));

await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(2000);
console.log('HTTP 失败：' + (failed.length ? failed.join('\n') : '无'));

// 探测可点击元素
const probes = await p.evaluate(() => {
  const out = { aria: [], ids: [], text: [] };
  document.querySelectorAll('[aria-label]').forEach((el) => out.aria.push(el.getAttribute('aria-label')));
  document.querySelectorAll('[id]').forEach((el) => out.ids.push(el.id));
  document.querySelectorAll('button').forEach((el) => out.text.push((el.textContent || '').trim().slice(0, 24)));
  return out;
});
console.log('aria-label: ' + JSON.stringify(probes.aria));
console.log('ids: ' + JSON.stringify(probes.ids));
console.log('buttons: ' + JSON.stringify(probes.text));
await b.close();
