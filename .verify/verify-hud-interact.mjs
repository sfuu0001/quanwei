#!/usr/bin/env node
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const URL = 'http://127.0.0.1:4180/';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

// 1) 底部导航点击 → tab 真的切换
const tabs = [['点餐', 'home'], ['我的', 'profile'], ['餐车', 'trucks']];
for (const [label, expect] of tabs) {
  const btn = page.locator(`button:has-text("${label}"), a:has-text("${label}")`).last();
  const n = await btn.count();
  let clicked = false;
  try { await btn.click({ timeout: 3000 }); clicked = true; } catch (e) { console.log(`  [${label}] 点击失败:`, String(e.message).slice(0, 100)); }
  await page.waitForTimeout(900);
  const active = await page.evaluate(() => document.querySelector('[id^="tab-view-container-"]')?.id || 'none');
  const bodyLen = await page.evaluate(() => document.body.innerText.trim().length);
  console.log(`点击「${label}」matched=${n} clicked=${clicked} activeTab=${active} (期望含 ${expect}) bodyLen=${bodyLen}`);
}

// 2) 回到首页，滚到菜品区，确认 HUD 出现在首页、且离开首页后消失
await page.locator('button:has-text("点餐"), a:has-text("点餐")').last().click().catch(() => {});
await page.waitForTimeout(1200);
const scroll = async (ratio) => page.evaluate((r) => {
  const el = document.getElementById('main-content-scroll-area');
  if (el) el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * r);
}, ratio);
const hudText = () => page.evaluate(() => {
  for (const el of document.querySelectorAll('div,span')) {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (/共\s*\d+\s*款/.test(t) && /浏览\s*\d+\s*%/.test(t) && t.length < 80) return t;
  }
  return null;
});
await scroll(0.6); await page.waitForTimeout(350);
console.log('首页滚到 60% HUD =', JSON.stringify(await hudText()));

// 切到「我的」，HUD 应消失
await page.locator('button:has-text("我的"), a:has-text("我的")').last().click().catch(() => {});
await page.waitForTimeout(1500);
console.log('切到「我的」后 HUD =', JSON.stringify(await hudText()));

// 3) 分类侧栏可点
await page.locator('button:has-text("点餐"), a:has-text("点餐")').last().click().catch(() => {});
await page.waitForTimeout(1200);
const sideHit = await page.evaluate(() => {
  const els = Array.from(document.querySelectorAll('button, [role="button"], a')).filter((el) => /店内热销|炭烤串串|精致西餐|特调饮品|单点主食/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 20);
  return { count: els.length, sample: els.slice(0, 5).map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()) };
});
console.log('分类侧栏候选:', JSON.stringify(sideHit));
if (sideHit.count > 0) {
  const before = await page.evaluate(() => document.getElementById('main-content-scroll-area')?.scrollTop);
  await page.locator('button:has-text("特调饮品"), a:has-text("特调饮品")').first().click({ timeout: 3000 }).catch((e) => console.log('侧栏点击失败:', String(e.message).slice(0, 100)));
  await page.waitForTimeout(1400);
  const after = await page.evaluate(() => document.getElementById('main-content-scroll-area')?.scrollTop);
  console.log(`侧栏点击「特调饮品」 scrollTop: ${before} -> ${after} (变化=${after !== before})`);
}

console.log('pageerrors:', errs.length, JSON.stringify(errs.slice(0, 3)));
await browser.close();
