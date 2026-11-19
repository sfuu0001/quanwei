// 在页面内 hook fetch，完整调用栈 + 请求体行数
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };

await page.addInitScript(() => {
  const origFetch = window.fetch;
  window.fetch = function (...args) {
    const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
    const opts = args[1] || {};
    const method = opts.method || 'GET';
    if (url.includes('/dishes') && method !== 'GET') {
      let rows = 0, firstId = null;
      try { const a = JSON.parse(opts.body || '[]'); const arr = Array.isArray(a) ? a : [a]; rows = arr.length; firstId = arr[0]?.id; } catch {}
      const st = (new Error().stack || '').split('\n').slice(2, 12).map((l) => l.trim()).join(' <<< ');
      console.log('WSTACK rows=' + rows + ' first=' + firstId + ' :: ' + st);
    }
    return origFetch.apply(this, args);
  };
});

await page.route('**/.cloud/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (req.method() === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});
page.on('console', (m) => { const t = m.text(); if (t.startsWith('WSTACK')) console.log(t); });
await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(10000);
await browser.close();
