import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://urbradar.com/';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--host-resolver-rules=MAP urbradar.com 8.218.78.55',
    '--disable-features=IsolateOrigins,site-per-process',
    '--no-sandbox',
  ],
});

const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();

const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('requestfailed', (r) => errors.push('REQFAIL ' + r.url().slice(-50) + ' ' + (r.failure()?.errorText || '')));

const t0 = Date.now();
await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
const loadMs = Date.now() - t0;

// 等 React 首屏真正挂载（#root 有子节点）
let mountMs = -1;
try {
  await page.waitForFunction(() => document.querySelectorAll('#root *').length > 20, { timeout: 60000 });
  mountMs = Date.now() - t0;
} catch { mountMs = -1; }

const data = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const paints = {};
  for (const p of performance.getEntriesByType('paint')) paints[p.name] = Math.round(p.startTime);
  const res = performance.getEntriesByType('resource').map((r) => ({
    n: r.name.split('/').pop().slice(0, 42),
    t: r.initiatorType,
    dur: Math.round(r.duration),
    st: Math.round(r.startTime),
    transfer: r.transferSize,
    decoded: r.decodedBodySize,
  }));
  const js = res.filter((r) => r.n.endsWith('.js'));
  const css = res.filter((r) => r.n.endsWith('.css'));
  const img = res.filter((r) => /\.(png|jpg|jpeg|webp|svg|avif)/i.test(r.n));
  const sum = (a) => a.reduce((s, x) => s + (x.transfer || 0), 0);
  return {
    paints,
    nav: {
      ttfb: Math.round(nav.responseStart || 0),
      domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
      load: Math.round(nav.loadEventEnd || 0),
      transferSize: nav.transferSize,
      encodedBodySize: nav.encodedBodySize,
    },
    counts: { js: js.length, css: css.length, img: img.length, all: res.length },
    bytes: {
      js: sum(js), css: sum(css), img: sum(img), all: sum(res),
      jsDecoded: js.reduce((s, x) => s + (x.decoded || 0), 0),
    },
    slowest: res.sort((a, b) => b.dur - a.dur).slice(0, 12),
    imgs: img.sort((a, b) => (b.transfer || 0) - (a.transfer || 0)).slice(0, 8),
  };
});

const kb = (n) => (n / 1024).toFixed(0) + 'KB';
console.log('===== 线上首屏实测（' + TARGET + '）=====');
console.log('导航 load 事件         : ' + loadMs + ' ms');
console.log('React 首屏挂载完成     : ' + mountMs + ' ms');
console.log('TTFB                   : ' + data.nav.ttfb + ' ms');
console.log('FCP                    : ' + (data.paints['first-contentful-paint'] ?? 'n/a') + ' ms');
console.log('DOMContentLoaded       : ' + data.nav.domContentLoaded + ' ms');
console.log('');
console.log('--- 请求数量 ---');
console.log('JS  : ' + data.counts.js);
console.log('CSS : ' + data.counts.css);
console.log('图片: ' + data.counts.img);
console.log('合计: ' + data.counts.all);
console.log('');
console.log('--- 实际传输字节（压缩后）---');
console.log('JS   : ' + kb(data.bytes.js) + '   (解压后 ' + kb(data.bytes.jsDecoded) + ')');
console.log('CSS  : ' + kb(data.bytes.css));
console.log('图片 : ' + kb(data.bytes.img));
console.log('总计 : ' + kb(data.bytes.all));
console.log('');
console.log('--- 最慢的 12 个请求 ---');
for (const r of data.slowest) {
  console.log((r.dur + 'ms').padEnd(9) + ' start=' + String(r.st).padEnd(7) + ' ' + kb(r.transfer || 0).padEnd(8) + r.n);
}
console.log('');
console.log('--- 最大的 8 张图 ---');
for (const r of data.imgs) console.log(kb(r.transfer || 0).padEnd(9) + (r.dur + 'ms').padEnd(9) + r.n);
console.log('');
console.log('pageerror / 失败请求: ' + errors.length);
errors.slice(0, 5).forEach((e) => console.log('  ' + e));

await browser.close();
