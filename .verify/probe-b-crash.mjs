#!/usr/bin/env node
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';
const KEY = 'obsidian_user_coupons';

const LEGACY_B = {
  id: 'legacy-b-001', couponId: 'cpl-test-001', code: 'UR-TEST10',
  title: '旧版测试立减券', discountValue: 10, minSpend: 20,
  status: 'available', receivedAt: '2026-01-02 03:04:05', expireAt: '2026-12-31'
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
for (const url of [BASE + '?tab=coupons', BASE + '?tab=profile']) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  pageerror:', String(e.stack || e).slice(0, 800)));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify([v])), [KEY, LEGACY_B]);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const txt = (await page.evaluate(() => document.body.innerText)) || '';
  console.log(`\n[形态B] ${url}\n  ${JSON.stringify(txt.replace(/\s+/g, ' ').trim().slice(0, 300))}`);
  await ctx.close();
}
await browser.close();
