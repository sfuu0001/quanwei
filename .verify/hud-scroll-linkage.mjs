#!/usr/bin/env node
/**
 * HUD 滚动联动验证
 * 打开首页 -> 截图 -> 滚动到底部 -> 滚回 -> 截图，检查 HUD 是否随滚动出现/变化
 * 用法: node .verify/hud-scroll-linkage.mjs
 */
import * as fs from 'fs';
import * as path from 'path';
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const URL = 'http://127.0.0.1:4174/';
const OUT = path.join(process.cwd(), '.verify', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 420, height: 860 } });

const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message || e)));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, 'hud-before.png') });

// HUD 特征：fixed + 含「共 N 款 · 浏览」
const HUD = 'div.fixed:has-text("浏览")';

const findHud = async () => page.evaluate(() => {
  const els = Array.from(document.querySelectorAll('div.fixed'));
  const hit = els.find((el) => /浏览\s*\d+%/.test(el.textContent || ''));
  return hit ? hit.textContent.replace(/\s+/g, ' ').trim() : null;
});

const initial = await findHud();

// 逐步滚动，记录每次出现的 HUD 文本
const samples = [];
const container = await page.evaluateHandle(() => {
  const cands = Array.from(document.querySelectorAll('*')).filter(
    (el) => el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)
  );
  return cands.sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || document.scrollingElement;
});

const maxScroll = await container.evaluate((el) => el.scrollHeight - el.clientHeight);
let before = initial;
for (let i = 1; i <= 12; i++) {
  const y = Math.round((maxScroll * i) / 12);
  await container.evaluate((el, y) => { el.scrollTop = y; }, y);
  await page.waitForTimeout(220);
  const txt = await findHud();
  if (txt) samples.push({ step: i, y, txt });
  if (i === 6) {
    before = txt ?? before;
    await page.screenshot({ path: path.join(OUT, 'hud-mid.png') });
  }
}

// 到底部
await container.evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.waitForTimeout(600);
const bottomTxt = await findHud();
await page.screenshot({ path: path.join(OUT, 'hud-after-bottom.png') });

// 滚回顶部
await container.evaluate((el) => { el.scrollTop = 0; });
await page.waitForTimeout(400);
// 再缓慢往下滚一点，触发一次类别切换
await container.evaluate((el) => { el.scrollTop = Math.round(el.scrollHeight * 0.35); });
await page.waitForTimeout(250);
const backTxt = await findHud();
await page.screenshot({ path: path.join(OUT, 'hud-back.png') });

console.log(JSON.stringify({
  initialHud: initial,
  hudAtMid: before,
  hudAtBottom: bottomTxt,
  hudAfterScrollBack: backTxt,
  distinctHudTexts: Array.from(new Set(samples.map((s) => s.txt))),
  samples,
  pageErrors: errors.length,
  errors,
  shots: fs.readdirSync(OUT).filter((f) => f.startsWith('hud-')).map((f) => path.join(OUT, f)),
}, null, 2));

await browser.close();
process.exit(errors.length === 0 ? 0 : 1);
