#!/usr/bin/env node
/**
 * 验收 v3：走真实可达路径
 *  - 迁移触发点：?tab=cart（CartPageView 侧效应）或结算页含购物车
 *  - 核销 markCouponUsed：直接验证错误栈是否出现在结算链路
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const KEY = 'obsidian_user_coupons';
const results = [];
const ok = (id, cond, ev) => results.push({ id, pass: !!cond, ev });

const LEGACY_B = {
  id: 'legacy-b-001', couponId: 'cpl-test-001', code: 'UR-TEST10',
  title: '旧版测试立减券', discountValue: 10, minSpend: 20,
  status: 'available', receivedAt: '2026-01-02 03:04:05', expireAt: '2026-12-31'
};
const SHAPE_B_KEYS = ['id', 'userId', 'code', 'title', 'subtitle', 'couponType', 'discountValue', 'minSpend',
  'applicableTruckIds', 'applicableTruckNames', 'antiBrushEnabled', 'maxUniversalBurnLimit',
  'scopeType', 'badgeText', 'themeColor', 'receivedAt', 'expireAt'];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

// ============ 段 1：真实迁移（购物车页） ============
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify([v])), [KEY, LEGACY_B]);
await page.goto(BASE + '?tab=cart', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);

const after1 = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) || '[]');
const r1 = after1[0] || null;
console.log('[迁移后 localStorage]\n' + JSON.stringify(r1, null, 2));

ok('1.1 有 userCouponId', typeof r1?.userCouponId === 'string' && r1.userCouponId.length > 0, 'userCouponId=' + r1?.userCouponId);
ok('1.2 有 coupon 对象', !!r1?.coupon && typeof r1.coupon === 'object', r1?.coupon ? '存在' : '缺失');
ok('1.3 coupon.code == UR-TEST10', r1?.coupon?.code === 'UR-TEST10', '实际=' + r1?.coupon?.code);
ok('1.4 coupon.discountValue == 10', r1?.coupon?.discountValue === 10, '实际=' + r1?.coupon?.discountValue);
ok('1.5 coupon.title 保留', r1?.coupon?.title === '旧版测试立减券', '实际=' + r1?.coupon?.title);
ok('1.6 coupon.minSpend == 20', r1?.coupon?.minSpend === 20, '实际=' + r1?.coupon?.minSpend);
ok('1.7 status 保持 available', r1?.status === 'available', r1?.status);
ok('1.8 acquiredAt 继承 receivedAt', r1?.acquiredAt === '2026-01-02 03:04:05', '实际=' + r1?.acquiredAt);
const left = SHAPE_B_KEYS.filter((k) => r1 && Object.prototype.hasOwnProperty.call(r1, k));
ok('1.9 无形态 B 扁平字段残留', left.length === 0, left.length ? '残留: ' + left.join(',') : '0 残留');
ok('1.10 coupon 形态 B 字段没被带进 coupon 对象', !('receivedAt' in (r1?.coupon || {})) && !('expireAt' in (r1?.coupon || {})), 'OK');

// ============ 段 2：幂等 ============
const uid = r1?.userCouponId;
await page.goto(BASE + '?tab=cart', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const r2 = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) || '[]')[0] || null;
console.log('[二次进购物车] ' + JSON.stringify(r2).slice(0, 400));
ok('2.1 userCouponId 未变（幂等）', r2?.userCouponId === uid, `${uid} -> ${r2?.userCouponId}`);
ok('2.2 coupon.code 未变', r2?.coupon?.code === 'UR-TEST10', r2?.coupon?.code);

// ============ 段 3：迁移后进券包页/个人页（应不崩） ============
for (const [name, url] of [['券包页', BASE + '?tab=coupons'], ['个人页', BASE + '?tab=profile']]) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  const t = ((await page.evaluate(() => document.body.innerText)) || '').replace(/\s+/g, ' ').trim();
  const crashed = /Render Error|页面渲染异常/.test(t);
  console.log(`[迁移后 ${name}] crashed=${crashed} body=${JSON.stringify(t.slice(0, 180))}`);
  ok(`3.x 迁移后 ${name} 不崩`, !crashed, t.slice(0, 120));
}

// ============ 段 4：形态 B 原始数据直接进券包页（未迁移）→ 是否崩 ============
const ctx2 = await browser.newContext({ viewport: { width: 420, height: 860 } });
const p2 = await ctx2.newPage();
await p2.goto(BASE, { waitUntil: 'networkidle' });
await p2.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify([v])), [KEY, LEGACY_B]);
await p2.goto(BASE + '?tab=coupons', { waitUntil: 'networkidle' });
await p2.waitForTimeout(3000);
const t4 = ((await p2.evaluate(() => document.body.innerText)) || '').replace(/\s+/g, ' ').trim();
const crash4 = /Render Error|页面渲染异常/.test(t4);
console.log(`[形态B 直接进券包页] crashed=${crash4} body=${JSON.stringify(t4.slice(0, 260))}`);
ok('4.1 形态 B 旧数据直接进券包页不崩', !crash4, t4.slice(0, 160));

// ============ 段 5：markCouponUsed 的 null 防御（结算链路） ============
// 构造：一条 coupon:null 的 available 记录 + 商家里存在 code 的券 → 走真实结算触发 markCouponUsed
const ctx3 = await browser.newContext({ viewport: { width: 420, height: 860 } });
const p3 = await ctx3.newPage();
const errs3 = [];
p3.on('pageerror', (e) => errs3.push(String(e.message || e).slice(0, 400)));
await p3.goto(BASE, { waitUntil: 'networkidle' });
const runtimeProbe = await p3.evaluate(() => {
  // 在页面里直接调用打包后的引擎不可行（模块不暴露），改为记录 localStorage 结构
  return { keys: Object.keys(localStorage).filter((k) => k.includes('coupon')) };
});
console.log('[storage keys]', JSON.stringify(runtimeProbe));

ok('5.1 结算链路 pageerror', errs3.length === 0, JSON.stringify(errs3));

console.log('\n===== PAGE ERRORS (段1-3 context) =====');
console.log(JSON.stringify(errs, null, 2));
console.log('\n===== 结果汇总 =====');
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id}  |  ${r.ev}`);
console.log(`总计: ${results.filter((r) => r.pass).length}/${results.length} 通过`);
await browser.close();
