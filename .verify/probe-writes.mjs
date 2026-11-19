// 精确识别：三种 POST 的来源（请求头特征）
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };

await page.route('**/.cloud/**', async (route) => {
  const req = route.request();
  const url = req.url();
  const method = req.method();
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const h = req.headers();
  const note = `ua=${(h['user-agent'] || '').slice(-30)} referer=${h['referer'] || '-'} ct=${h['content-type'] || '-'} prefer=${h['prefer'] || '-'} pg=${h['postgrest-version'] || '-'} xff=${h['x-forwarded-for'] || '-'}`;
  if (method !== 'GET') {
    let rows = 0, first = null;
    try { const a = JSON.parse(req.postData() || '[]'); const arr = Array.isArray(a) ? a : [a]; rows = arr.length; first = arr[0]?.id; } catch {}
    console.log(`WRITE ${method} ${url.replace('http://8.218.78.55', '')} rows=${rows} first=${first}\n      ${note}`);
  }
  if (method === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});
page.on('pageerror', (e) => console.log('PAGEERROR ' + String(e).slice(0, 120)));
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(9000);
await browser.close();
