import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://127.0.0.1:4174/';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--host-resolver-rules=MAP urbradar.com 8.218.78.55', '--no-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();

const hosts = new Map();
const fonts = [];
const thirdParty = [];
let bytes = 0;

page.on('request', (r) => {
  const u = new URL(r.url());
  hosts.set(u.host, (hosts.get(u.host) || 0) + 1);
  if (u.hostname !== '127.0.0.1' && u.hostname !== 'urbradar.com' && u.hostname !== '8.218.78.55') {
    thirdParty.push(r.url());
  }
});
page.on('response', async (res) => {
  const u = new URL(res.url());
  const ct = res.headers()['content-type'] || '';
  if (/font|woff|ttf|otf/i.test(ct) || /\.(woff2?|ttf|otf)(\?|$)/i.test(u.pathname)) {
    let len = 0;
    try { len = Number(res.headers()['content-length'] || 0); } catch {}
    fonts.push({ url: u.pathname.split('/').pop(), ct, len, status: res.status() });
  }
  const len = Number(res.headers()['content-length'] || 0);
  if (len) bytes += len;
});

const t0 = Date.now();
await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 }).catch((e) => console.log('goto err', e.message));
await page.waitForTimeout(6000); // 等字体请求发出

// 页面里量一下：字体是否真的加载、是否存在 fallback 抖动
const fontInfo = await page.evaluate(() => {
  const out = { faces: [], check: {}, bodyFont: '' };
  try {
    document.fonts.forEach((f) => out.faces.push({ family: f.family, status: f.status, weight: f.weight }));
    out.check = {
      material: document.fonts.check('16px "Material Symbols Outlined"'),
      hanken: document.fonts.check('16px "Hanken Grotesk"'),
    };
    out.bodyFont = getComputedStyle(document.body).fontFamily;
  } catch (e) { out.err = String(e); }
  // 首屏是否真有 material-symbols 元素
  out.iconEls = document.querySelectorAll("[class*='material-symbols']").length;
  return out;
});

const kb = (n) => (n / 1024).toFixed(0) + 'KB';
console.log('===== 字体与第三方请求审计（' + TARGET + '）=====');
console.log('加载耗时: ' + (Date.now() - t0) + ' ms');
console.log('');
console.log('--- 请求过的域名 ---');
for (const [h, n] of [...hosts.entries()].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(4) + ' 次  ' + h);
console.log('');
console.log('--- 第三方(非本站)请求 ---');
console.log(thirdParty.length === 0 ? '无（全是同源，零第三方依赖）' : thirdParty.slice(0, 10).join('\n'));
console.log('');
console.log('--- 实际下载的字体文件 ---');
if (fonts.length === 0) console.log('无');
for (const f of fonts.sort((a, b) => b.len - a.len)) console.log(kb(f.len).padEnd(9) + String(f.status).padEnd(5) + f.url);
console.log('');
console.log('--- 字体状态 ---');
console.log('首屏 material-symbols 元素数: ' + fontInfo.iconEls);
console.log('Material Symbols 可用: ' + fontInfo.check.material);
console.log('Hanken Grotesk 可用    : ' + fontInfo.check.hanken);
console.log('body 字体              : ' + fontInfo.bodyFont);
console.log('已加载 @font-face 条目 : ' + fontInfo.faces.length);
for (const f of fontInfo.faces) console.log('   ' + f.family + ' [' + f.status + '] w=' + f.weight);
console.log('');
console.log('全页 content-length 合计: ' + kb(bytes));

await browser.close();
