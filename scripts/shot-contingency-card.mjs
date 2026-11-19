/** 退款审核卡片细节验收截图：定位首张 order-card 拍局部与整页 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:4202/?role=merchant';
const MANAGER = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '验收店长', role: 'manager', roleTitle: '店长',
  permissions: ['contingency:view', 'contingency:rollback', 'pos:checkout', 'loss:record', 'menu:status_toggle', 'menu:price_edit', 'supply:order'],
  hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString()
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (name, clip) => {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${name}.png`, Buffer.from(s.data, 'base64'));
};

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(7000);
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), MANAGER);
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('contingency')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(11000);

// 展开首张卡片（drawer 模式下默认折叠）
const expanded = await p.evaluate(() => {
  const t = document.body.innerText;
  if (t.includes('菜品清单')) return true;
  const card = document.querySelector('[data-purpose="order-card"]');
  const head = card?.querySelector('div');
  if (head) head.click();
  return false;
});
if (!expanded) await p.waitForTimeout(1200);

const cardInfo = await p.evaluate(() => {
  const card = document.querySelector('[data-purpose="order-card"]');
  if (!card) return { found: false };
  const r = card.getBoundingClientRect();
  const t = card.innerText;
  return {
    found: true,
    rect: { x: r.x, y: r.y, width: r.width, height: r.height },
    hasEmoji: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t),
    hasProgress: /上桌进度 \d\/3/.test(t),
    hasJumpLike: t.includes('加码转派') && t.includes('存证妥投归档'),
    btnHeights: [...card.querySelectorAll('button')].slice(-8).map((b) => Math.round(b.getBoundingClientRect().height))
  };
});
console.log('[CARD]', JSON.stringify(cardInfo));
if (cardInfo.found) {
  await shot('card-detail', {
    x: Math.max(0, cardInfo.rect.x - 4),
    y: Math.max(0, cardInfo.rect.y - 4),
    width: Math.min(1490, cardInfo.rect.width + 8),
    height: Math.min(1080, cardInfo.rect.height + 8)
  });
}
await shot('card-page');
await browser.close();
