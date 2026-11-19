/** 归一批次一冒烟：侧边栏 31 模块、无僵尸页、白屏校验、核心页可渲染 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4201/?role=merchant';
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
await p.waitForTimeout(8000);
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), SESSION);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(10000);

const probe1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const removed = ['叫号取餐', '安全防护'].filter((w) => t.includes(w));
  const staffCount = (t.match(/员工权限/g) || []).length;
  const modules = (t.match(/(\d+)模块/) || [])[1];
  return { removedVisible: removed, staffWordCount: staffCount, modules, hasDash: t.includes('运营总控'), hasOrders: t.includes('订单中心') };
});
console.log('[S1 侧边栏]', JSON.stringify(probe1));
await shot('merge-s1-sidebar');

// S2: 白屏校验——缓存指向已删 tab 'sentinel' → 应回落，不白屏
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('sentinel')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(8000);
const probe2 = await p.evaluate(() => {
  const main = document.body.innerText;
  return { bodyLen: main.length, hasAnyPage: main.includes('运营总控') || main.includes('台位矩阵') || main.includes('订单'), cachedVal: localStorage.getItem('obsidian_merchant_active_tab') };
});
console.log('[S2 白屏校验]', JSON.stringify(probe2));
await shot('merge-s2-whitescreen');

// S3: 正常切到订单中心确保渲染正常
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('orders')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(8000);
const probe3 = await p.evaluate(() => ({ hasOrderPage: document.body.innerText.includes('订单'), bodyLen: document.body.innerText.length }));
console.log('[S3 订单页]', JSON.stringify(probe3));
await shot('merge-s3-orders');
await browser.close();
