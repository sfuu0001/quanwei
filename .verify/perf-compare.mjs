import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';

async function measure(label, url, mapTo, useHttps) {
  const args = ['--no-sandbox', '--disable-quic', '--disable-ipv6'];
  if (mapTo) args.push('--host-resolver-rules=MAP urbradar.com ' + mapTo);
  const b = await chromium.launch({ executablePath: C, headless: true, args });
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
  const p = await ctx.newPage();
  const res = { label, resources: 0, bytes: 0, jsCount: 0 };
  p.on('response', async (r) => {
    try {
      const h = r.headers();
      const len = Number(h['content-length'] || 0);
      res.resources++;
      res.bytes += len;
      if (/\.js(\?|$)/.test(r.url())) res.jsCount++;
    } catch { /* ignore */ }
  });
  const t0 = Date.now();
  try {
    await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    res.loadMs = Date.now() - t0;
    const perf = await p.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      const paint = performance.getEntriesByType('paint');
      const fcp = paint.find((x) => x.name === 'first-contentful-paint');
      return {
        ttfb: n ? Math.round(n.responseStart) : null,
        domReady: n ? Math.round(n.domContentLoadedEventEnd) : null,
        load: n ? Math.round(n.loadEventEnd) : null,
        fcp: fcp ? Math.round(fcp.startTime) : null,
        rootNodes: document.querySelectorAll('#root *').length,
      };
    });
    res.perf = perf;
  } catch (e) {
    res.error = String(e).slice(0, 80);
    res.loadMs = Date.now() - t0;
  }
  await b.close().catch(() => {});
  return res;
}

console.log('=== 首次加载对比（冷缓存，各开新实例）===\n');
const a = await measure('源站直连', 'http://urbradar.com/index.html', '8.218.78.55');
console.log('[源站直连]');
console.log('  资源数=' + a.resources + ' JS=' + a.jsCount + ' 响应字节合计=' + Math.round(a.bytes / 1024) + 'KB');
console.log('  实际加载=' + a.loadMs + 'ms');
console.log('  性能=' + JSON.stringify(a.perf));
if (a.error) console.log('  错误: ' + a.error);

const c = await measure('经 Cloudflare', 'https://urbradar.com/index.html');
console.log('\n[经 Cloudflare]');
console.log('  资源数=' + c.resources + ' JS=' + c.jsCount + ' 响应字节合计=' + Math.round(c.bytes / 1024) + 'KB');
console.log('  实际加载=' + c.loadMs + 'ms');
console.log('  性能=' + JSON.stringify(c.perf));
if (c.error) console.log('  错误: ' + c.error);
