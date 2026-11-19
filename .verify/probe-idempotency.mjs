#!/usr/bin/env node
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const KEY = 'obsidian_user_coupons';

// 用于检验 id 生成分支：A 形态里没有 id 字段，检查 userCouponId 是否会每次重算
const B_NO_ID = {
  couponId: 'cpl-test-002', code: 'UR-NOID5', title: '无id旧券',
  discountValue: 5, minSpend: 0, status: 'available', receivedAt: '2026-02-02 00:00:00'
};
// 完全无 id 无 userCouponId
const B_EMPTY = { code: 'UR-EMPTY3', title: '极简旧券', discountValue: 3, status: 'available' };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

for (const [label, seed] of [['B_带id', { id: 'legacy-x', couponId: 'cpl-x', code: 'UR-X1', title: 'T', discountValue: 1, minSpend: 0, status: 'available' }], ['B_无id', B_NO_ID], ['B_极简', B_EMPTY]]) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify([v])), [KEY, seed]);
  const ids = [];
  for (let i = 0; i < 3; i++) {
    await page.goto(BASE + '?tab=cart', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2200);
    const r = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) || '[]')[0];
    ids.push(r?.userCouponId);
  }
  console.log(`[${label}] seed=${JSON.stringify(seed)}\n  userCouponId 三次: ${JSON.stringify(ids)}\n  幂等=${new Set(ids).size === 1}`);
  await ctx.close();
}
await browser.close();
