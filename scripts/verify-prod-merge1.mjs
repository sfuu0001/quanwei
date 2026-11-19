/** 归一批次一生产站冒烟：侧边栏 31 模块、无僵尸页、白屏校验、订单页 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/?role=merchant';
const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '验收店长', role: 'manager', roleTitle: '店长',
  permissions: ['staff:manage_members', 'contingency:view', 'contingency:rollback', 'pos:checkout'],
  hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString()
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (n) => { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${n}.png`, Buffer.from(s.data, 'base64')); };

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000); // 首访自我重载 + 清库窗口
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), SESSION);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);

const probe1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const removed = ['叫号取餐', '安全防护'].filter((w) => t.includes(w));
  const modules = (t.match(/(\d+)模块/) || [])[1];
  return { removedVisible: removed, modules, hasDash: t.includes('运营总控'), hasOrders: t.includes('订单中心'), bodyLen: t.length };
});
console.log('[P1 侧边栏]', JSON.stringify(probe1));
await shot('prod-merge-s1-sidebar');

// P2: 缓存指向已删 tab 'sentinel' → 应回落不白屏
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('sentinel')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(12000);
const probe2 = await p.evaluate(() => {
  const t = document.body.innerText;
  return { bodyLen: t.length, hasAnyPage: t.includes('运营总控') || t.includes('台位矩阵') || t.includes('订单') };
});
console.log('[P2 白屏校验]', JSON.stringify(probe2));
await shot('prod-merge-s2-whitescreen');

// P3: 订单中心
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('orders')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(12000);
const probe3 = await p.evaluate(() => ({ hasOrderPage: document.body.innerText.includes('订单'), bodyLen: document.body.innerText.length }));
console.log('[P3 订单页]', JSON.stringify(probe3));
await shot('prod-merge-s3-orders');
await browser.close();
