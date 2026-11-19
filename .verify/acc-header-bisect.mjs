import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });

// 用 data: URL 无法发跨域；用 about:blank + document.write 构造 http origin 也不理想。
// 这里借本站 index.html 作为 origin，并在页面里发起与生产同形的请求，逐个头二分定位被拒的头。
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4174/index.html');

const KEY = 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f';
const cases = [
  ['裸 fetch 无头', {}],
  ['仅 content-type', { 'content-type': 'application/json' }],
  ['仅 accept', { accept: 'application/json' }],
  ['仅 prefer', { prefer: 'return=minimal' }],
  ['仅 key', { 'x-wb-webapp-access-key': KEY }],
  ['key+prefer', { 'x-wb-webapp-access-key': KEY, prefer: 'return=minimal' }],
  ['key+content-type', { 'x-wb-webapp-access-key': KEY, 'content-type': 'application/json' }],
  ['key+accept-profile', { 'x-wb-webapp-access-key': KEY, 'accept-profile': 'public' }],
];
for (const [label, extra] of cases) {
  const r = await page.evaluate(async ({ url, extra }) => {
    try {
      const res = await fetch(url, { method: 'GET', headers: extra });
      const t = await res.text();
      return { ok: true, status: res.status, head: t.slice(0, 60) };
    } catch (e) { return { ok: false, err: String(e.message || e) }; }
  }, { url: `http://8.218.78.55/.cloud/database/rest/dishes?select=*&limit=1`, extra });
  console.log('[fetch]', label.padEnd(22), JSON.stringify(r));
}

// 不带自定义头的跨域 GET 也应失败（Origin 不是白名单 → ACAO:* 应允许；看真实结果）
const r2 = await page.evaluate(async () => {
  try { const res = await fetch('http://8.218.78.55/.cloud/database/rest/dishes?select=*&limit=1'); return { ok: true, status: res.status }; }
  catch (e) { return { ok: false, err: String(e) }; }
});
console.log('[fetch] 完全裸 GET（无任何自定义头）', JSON.stringify(r2));

await browser.close();
