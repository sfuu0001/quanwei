// 精确：hook pushDishes 内的 upsert，记录每次调用的片内容
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };

await page.route('**/.cloud/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (req.method() === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});

const writes = [];
page.on('request', (r) => {
  if (r.url().includes('/rest/dishes') && r.method() === 'POST') {
    const body = r.postData() || '[]';
    let ids = [];
    try { const a = JSON.parse(body); ids = (Array.isArray(a) ? a : [a]).map((x) => x.id); } catch {}
    writes.push({ t: Date.now(), n: ids.length, ids });
  }
});

const t0 = Date.now();
await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(10000);

console.log('写请求:', writes.length);
const all = [];
writes.forEach((w, i) => {
  console.log(`#${i} n=${w.n} first=${w.ids[0]} last=${w.ids[w.ids.length - 1]}`);
  all.push(...w.ids);
});
const uniq = new Set(all);
console.log(`累计 ${all.length} 行，去重 ${uniq.size} 个 id`);
console.log(uniq.size === all.length ? '>>> 三片无重叠：这是一次 127 条分片（正常）' : '>>> 有重复：是重复播种');
await browser.close();
