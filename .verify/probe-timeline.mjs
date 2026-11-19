// 抓 dishes 写请求的 initiator 脚本 + 时间线（谁发的、什么时候发的）
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };
const t0 = Date.now();
await page.route('**/.cloud/**', async (route) => {
  const req = route.request();
  const method = req.method();
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (method === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});
page.on('request', (r) => {
  if (r.url().includes('/dishes') && r.method() !== 'GET') {
    console.log(`+${Date.now() - t0}ms WRITE ${r.method()} ${r.url().slice(r.url().indexOf('/rest'))}`);
  }
});
page.on('console', (m) => {
  const t = m.text();
  if (t.includes('[pushDishes]')) console.log(`+${Date.now() - t0}ms CONSOLE ${t}`);
});
await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(10000);
await browser.close();
