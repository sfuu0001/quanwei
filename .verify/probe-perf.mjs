// 计数：pushDishes 内每次 upsert 片 → 抓 SDK 层请求的 initiator
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };

const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
const reqIds = new Map();
cdp.on('Network.requestWillBeSent', (e) => {
  if (e.request.url.includes('/dishes') && e.request.method !== 'GET') {
    reqIds.set(e.requestId, e.request.postData?.length || 0);
  }
});
cdp.on('Network.requestWillBeSentExtraInfo', (e) => {
  // headers 阶段，可用于看 initiator
});
// initiator 在 Page 的 Frame 上，用 Performance API 的 initiatorType
await page.route('**/.cloud/**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (req.method() === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});

await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(10000);

const entries = await page.evaluate(() =>
  performance.getEntriesByType('resource')
    .filter((e) => e.name.includes('/dishes') && e.initiatorType)
    .map((e) => ({ name: e.name.split('/rest')[1]?.slice(0, 20), it: e.initiatorType, start: Math.round(e.startTime) }))
);
console.log('resources:', JSON.stringify(entries, null, 1));
await browser.close();
