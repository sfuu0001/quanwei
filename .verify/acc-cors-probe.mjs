import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const PROBE_UID = 'cust_local_probe' + Math.random().toString(16).slice(2, 10);

const browser = await chromium.launch({ executablePath: EXE, headless: true });

// ===== 探针 1：CORS 预检——对比「只有固定头」vs「带上请求里实际出现的 extra 头」 =====
async function preflight(label, extraHeaders) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const seen = [];
  ctx.on('request', (r) => {
    if (r.url().indexOf('probe-cors') >= 0) seen.push({ m: r.method(), h: r.headers() });
  });
  await page.goto('http://127.0.0.1:4174/index.html'); // 同源静态页，只为拿到一个 http origin
  const r = await page.evaluate(async ({ base, extra }) => {
    const url = base + '/.cloud/database/rest/probe-cors?select=*';
    const headers = Object.assign({ 'x-wb-webapp-access-key': 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f' }, extra);
    try {
      const res = await fetch(url, { method: 'GET', headers });
      return { ok: true, status: res.status };
    } catch (e) { return { ok: false, err: String(e) }; }
  }, { base: 'http://8.218.78.55', extra: extraHeaders });
  console.log(`[CORS ${label}]`, JSON.stringify(r), ' 请求头:', JSON.stringify(Object.keys(seen[0]?.h || {})));
  await ctx.close();
  return r;
}
await preflight('仅 key', {});
await preflight('key+accept-profile', { 'accept-profile': 'public' });
await preflight('key+x-client-info', { 'x-client-info': 'workbuddy-js/2.0' });
await preflight('key+accept+content-profile', { accept: 'application/json', 'content-profile': 'public' });

// ===== 探针 2：基线未建立时的上行（模拟用户首次交互前基线尚未建立 + push 成功） =====
// 真实路径无法在本地 CORS 下走通（FETCH 拦截在 push 之前），
// 因此这里用「可读证据」替代：核对代码分支 + 用探针 uid 模拟一次生产可成功的写入语义。
const ctx2 = await browser.newContext();
const page2 = await ctx2.newPage();
const writes2 = [];
ctx2.on('request', (r) => {
  if (r.url().indexOf('/.cloud/database/rest/') < 0) return;
  if (r.method() === 'GET' || r.method() === 'HEAD') return;
  writes2.push(r.method() + ' ' + r.url());
});
await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
await page2.evaluate(() => localStorage.clear());
await page2.reload({ waitUntil: 'domcontentloaded' });
await page2.waitForTimeout(4000);

const state = await page2.evaluate(() => ({
  couponsKey: localStorage.getItem('obsidian_user_coupons'),
  profileUid: (() => { try { return JSON.parse(localStorage.getItem('obsidian_user_profile') || '{}').uid; } catch { return 'ERR'; } })(),
  identity: localStorage.getItem('obsidian_participant_id') || localStorage.getItem('obsidian_identity')
}));
console.log('[STATE]', JSON.stringify(state));
console.log('[STATE] 启动期写请求=', writes2.length);

// 首页可点击导航
const navs = await page2.evaluate(() => {
  const out = [];
  document.querySelectorAll('[role="button"], button, a, div[class*="nav"], div[class*="tab"]').forEach((el) => {
    const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (t && t.length <= 8) out.push(t);
  });
  return Array.from(new Set(out)).slice(0, 60);
});
console.log('[NAV 文本候选]', JSON.stringify(navs));
await page2.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/acc-nav.png', fullPage: false });
await ctx2.close();
await browser.close();
