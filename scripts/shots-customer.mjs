/**
 * 食客端界面截图（写功能说明书用）
 * 用法：node scripts/shots-customer.mjs [baseUrl] [outDir]
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://8.218.78.55/';
const OUT = process.argv[3] || 'C:/Users/sfuu0/AppData/Local/Temp/customer-shots';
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
const log = [];
const shot = async (name) => {
  try {
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    log.push(`✓ ${name}`);
  } catch (e) {
    log.push(`✗ ${name}  ${String(e).slice(0, 60)}`);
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
    const loc = page.getByText(t, { exact: false }).first();
    await loc.click({ timeout: 3500 });
    await page.waitForTimeout(wait);
    return true;
  } catch {
    return false;
  }
};
const closeSheet = async () => {
  for (const sel of ['button:has(svg.lucide-x)', '[aria-label="关闭"]', 'button[aria-label*="close"]']) {
    if (await click(sel, 800)) return true;
  }
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(500);
  return false;
};

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(9000);
for (const t of ['以后再说', '暂不领取', '知道了']) {
  if (await clickText(t, 500)) break;
}
await shot('01-home-dine');

// 三种就餐方式
for (const [label, name] of [
  ['外卖', '02-home-delivery'],
  ['自提', '03-home-pickup'],
  ['堂食', '04-home-dinein']
]) {
  if (await clickText(label, 1300)) await shot(name);
}
await clickText('堂食', 900);
// 切堂食会先弹「桌台绑定·选座开台」（桌台矩阵 / 扫码选座 / 等位号 / 就餐人数）
await page.waitForTimeout(1500);
await shot('05-table-bind');
await clickText('暂不绑定', 1500);

// 菜品详情
if (await click('button:has-text("选规格")', 1600)) {
  await shot('05-dish-detail');
  await closeSheet();
} else log.push('· 选规格未命中');

// 高级筛选
if (await click('[title="高级筛选"]', 1400)) {
  await shot('06-filter');
  await closeSheet();
}

// 特惠精选
if (await click('[title="特惠精选"]', 1400)) {
  await shot('07-specials');
  await click('[title="特惠精选"]', 900);
}

// 列表视图
if (await click('[title="List View"]', 1300)) {
  await shot('08-home-list');
  await click('[title="Grid View"]', 900);
}

// 加购 → 购物车 → 结算
if (await click('button:has-text("选规格")', 1400)) {
  if (await click('button:has-text("加入购物车")', 1600)) {
    await shot('09-added');
  } else {
    await closeSheet();
  }
}
await click('#bottom-nav-home-tab', 900);
if (await click('[title="查看购物车选购清单"]', 1600)) await shot('10-cart');
if (await clickText('去结算', 1800)) await shot('11-checkout');

// 结算页之前，先退回首页，否则底栏被全屏页隐藏、后面点不到导航
if (await click('button:has(svg.lucide-arrow-left)', 1400)) {
  await click('#bottom-nav-home-tab', 1000);
}
if (!(await page.locator('#bottom-nav-profile-tab').count())) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6000);
}

// 底部导航
for (const [tab, name] of [
  ['trucks', '12-trucks'],
  ['order_messages', '13-messages'],
  ['orders', '14-orders'],
  ['profile', '15-profile']
]) {
  if (await click(`#bottom-nav-${tab}-tab`, 1800)) await shot(name);
}

// 我的页二级
for (const [label, name] of [
  ['优惠券', '16-coupons'],
  ['地址', '17-address'],
  ['编辑资料', '18-profile-edit'],
  ['我的订单', '19-my-orders'],
  ['会员', '20-vip']
]) {
  if (await clickText(label, 1600)) {
    await shot(name);
    await click('#bottom-nav-profile-tab', 1200);
  }
}

console.log(log.join('\n'));
console.log('\n输出目录：' + OUT);
await browser.close();
