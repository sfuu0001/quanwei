#!/usr/bin/env node
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const KEY = 'obsidian_user_coupons';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

// A: 完全不注入券数据，直接开 profile/coupons —— 判断 Render Error 是不是本来就有
for (const url of [BASE + '?tab=profile', BASE + '?tab=coupons']) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const txt = (await page.evaluate(() => document.body.innerText)) || '';
  console.log(`[无注入] ${url}\n  body=${JSON.stringify(txt.replace(/\s+/g, ' ').trim().slice(0, 200))}\n  pageerrors=${JSON.stringify(errs)}\n`);
  await ctx.close();
}

// B: 注入一条合法 A 记录，开 profile/coupons
const SHAPE_A = {
  userCouponId: 'uc-ok-1', couponId: 'cpn-ok-1',
  coupon: { id: 'cpn-ok-1', code: 'UR-OK5', title: '合规券', couponType: 'amount_cut', discountValue: 5, minSpend: 0, scopeType: 'all_dishes', timeSlotType: 'all_day', dayRestriction: 'all_week', designStyle: 'black_gold', totalQuantity: 100, issuedCount: 1, usedCount: 0, status: 'active', expireDate: '2027-12-31', createdAt: '2026-01-01' },
  status: 'available', acquiredAt: '2026-01-01 00:00:00'
};
for (const url of [BASE + '?tab=profile', BASE + '?tab=coupons']) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify([v])), [KEY, SHAPE_A]);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const txt = (await page.evaluate(() => document.body.innerText)) || '';
  console.log(`[A记录] ${url}\n  body=${JSON.stringify(txt.replace(/\s+/g, ' ').trim().slice(0, 220))}\n  pageerrors=${JSON.stringify(errs)}\n`);
  await ctx.close();
}
await browser.close();
