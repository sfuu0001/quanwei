import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const FILE = '/assets/shared-utils-Btaie9rE.js';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--host-resolver-rules=MAP urbradar.com 8.218.78.55', '--no-sandbox'],
});
const ctx = await browser.newContext();
const page = await ctx.newPage();
// 用 about:blank 起一个同源可请求的上下文不方便，直接 goto 一个轻页面
await page.goto('http://urbradar.com/robots.txt', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});

const r = await page.evaluate(async (f) => {
  // 单连接
  const t0 = performance.now();
  const resp = await fetch(f, { cache: 'no-store' });
  const buf = await resp.arrayBuffer();
  const one = performance.now() - t0;

  // 6 并发
  const t1 = performance.now();
  await Promise.all(Array.from({ length: 6 }, () => fetch(f, { cache: 'no-store' }).then(x => x.arrayBuffer())));
  const six = performance.now() - t1;

  return { one: Math.round(one), oneBytes: buf.byteLength, six: Math.round(six) };
}, FILE);

console.log('Chromium 单连接 278KB : ' + r.one + ' ms  -> ' + Math.round(r.oneBytes / 1024 / (r.one / 1000)) + ' KB/s');
console.log('Chromium 6 并发 6x278KB: ' + r.six + ' ms  -> ' + Math.round((r.oneBytes * 6) / 1024 / (r.six / 1000)) + ' KB/s');

await browser.close();
