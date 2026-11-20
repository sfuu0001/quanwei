/**
 * 新版四界面视觉验收（dev/preview 皆可）
 * 用法：node scripts/shots-new-design.mjs [baseUrl] [outDir]
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:3000/';
const OUT = process.argv[3] || 'C:/Users/sfuu0/AppData/Local/Temp/new-design-shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
});
const page = await ctx.newPage();

/**
 * dev 环境（127.0.0.1:3000）访问云 API 属跨源，Caddy 对 OPTIONS 预检一律 403，
 * 菜单会拉不到、首屏显示「未找到符合条件的菜品」。这里用路由代理转发，
 * 绕开 CORS —— 被测页面与云端 API 仍是真实的。
 */
await page.route('http://8.218.78.55/**', async (route) => {
  const req = route.request();
  try {
    const res = await fetch(req.url(), {
      method: req.method(),
      headers: req.headers(),
      body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData() ?? undefined
    });
    const body = await res.text();
    await route.fulfill({
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || 'application/json' },
      body
    });
  } catch {
    await route.abort();
  }
});

const log = [];
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

const shot = async (name) => {
  try {
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    log.push(`✓ ${name}`);
  } catch (e) {
    log.push(`✗ ${name} ${String(e).slice(0, 60)}`);
  }
};
const click = async (sel, wait = 1200, force = false) => {
  try {
    const loc = page.locator(sel).first();
    await loc.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => {});
    await loc.click({ timeout: 3500, force });
    await page.waitForTimeout(wait);
    return true;
  } catch {
    return false;
  }
};
const clickText = async (t, wait = 1200) => {
  try {
    await page.getByText(t, { exact: false }).first().click({ timeout: 3500 });
    await page.waitForTimeout(wait);
    return true;
  } catch {
    return false;
  }
};

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(9000);
for (const t of ['以后再说', '暂不领取', '知道了']) {
  if (await clickText(t, 600)) break;
}

/* ---- 1. 购物车：先加两件餐品 ---- */
for (let i = 0; i < 2; i++) {
  if (await click('button:has-text("选规格")', 1400)) {
    if (!(await click('button:has-text("加入购物车")', 1400))) {
      await click('button:has(svg.lucide-x)', 600);
    }
  }
}
if (await click('[title="查看购物车选购清单"]', 1800)) {
  await shot('01-cart');
  // 履约模式三选一
  await clickText('堂食', 1200);
  await shot('02-cart-dinein');
  await clickText('外卖', 1000);
} else log.push('· 未能进入购物车页（可能没加购成功）');

/* ---- 2. 我的（深链直达，避免依赖底栏点击） ---- */
await page.goto(BASE.replace(/\/$/, '') + '/profile', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6000);
await shot('03-profile');

/* ---- 3. 资料设置（新版「我的」页里的入口叫「个人资料与常用地址」） ---- */
const editEntry = (await clickText('个人资料与常用地址', 2200))
  || (await clickText('资料设置', 2200));
if (editEntry) {
  await shot('04-edit');
  for (const [label, tag] of [
    ['就餐偏好', 'pref'],
    ['常用地址', 'addr'],
    ['安全凭据', 'sec'],
    ['财务对账', 'fin']
  ]) {
    let ok = false;
    try {
      await page.getByRole('tab', { name: label }).first().click({ timeout: 2000 });
      ok = true;
    } catch {
      ok = await clickText(label, 1200);
    }
    if (ok) await shot(`05-edit-${tag}`);
  }
}

/* ---- 4. 礼券中心（深链直达） ---- */
await page.goto(BASE.replace(/\/$/, '') + '/coupons', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6000);
await shot('06-coupons');

console.log(log.join('\n'));
console.log('\nerrors:', errors.length ? errors : 'none');
await browser.close();
