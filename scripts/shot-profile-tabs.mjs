/** 资料编辑页分段控件 TAB 验收：截图导航 + 逐 tab 点击校验面板切换 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:3000/';
const OUT = 'C:/Users/Public/wb-p0-ws/scripts';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 1100 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);

const shot = async (name, clip) => {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.data, 'base64'));
};

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);

// 进「我的」
const mine = p.getByText('我的', { exact: true }).first();
if (await mine.count()) { await mine.click().catch(() => {}); await p.waitForTimeout(2500); }

// 进「资料设置」
const btn = p.getByText('资料设置', { exact: true }).first();
if (await btn.count()) { await btn.click().catch(() => {}); await p.waitForTimeout(2500); }

const nav = p.locator('[data-purpose="tab-navigator"]');
await nav.waitFor({ state: 'visible', timeout: 15000 });
await nav.screenshot({ path: `${OUT}/shot-tabbar-430.png` });
await shot('shot-tabpage-full', { x: 0, y: 0, width: 430, height: 760 });

// 逐 tab 校验：点击后对应面板可见
const checks = [];
for (const id of ['profile', 'preference', 'address', 'security', 'finance']) {
  const t = p.locator(`#tab-nav-tab-${id}`);
  await t.click({ timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(450);
  const panel = p.locator(`#tab-panel-${id}`);
  const visible = await panel.isVisible().catch(() => false);
  const others = await p.locator('[id^="tab-panel-"]:visible').count();
  const selected = await t.getAttribute('aria-selected');
  const pillLeft = await p.evaluate(() => {
    const n = document.querySelector('[data-purpose="tab-navigator"]');
    const s = n?.querySelector('span[aria-hidden="true"]');
    return s ? getComputedStyle(s).left : 'n/a';
  });
  checks.push({ tab: id, panelVisible: visible, visiblePanels: others, ariaSelected: selected, pillLeft });
  await shot(`shot-tab-${id}`, { x: 0, y: 0, width: 430, height: 760 });
}

// 桌面宽度下再看一眼
await p.setViewportSize({ width: 1280, height: 900 });
await p.waitForTimeout(600);
const nav2 = p.locator('[data-purpose="tab-navigator"]');
await nav2.screenshot({ path: `${OUT}/shot-tabbar-1280.png` });

console.log(JSON.stringify(checks, null, 2));
await browser.close();
