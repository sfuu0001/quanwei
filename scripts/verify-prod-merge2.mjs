/** 归一批次二冒烟：29 模块无下线 tab、菜单页配方按钮、loss 页初加工持久化、缓存回退 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/?role=merchant';
const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '验收店长', role: 'manager', roleTitle: '店长',
  permissions: ['staff:manage_members', 'contingency:view', 'contingency:rollback', 'pos:checkout', 'loss:record', 'menu:status_toggle', 'sop:view'],
  hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString()
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (n) => { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${n}.png`, Buffer.from(s.data, 'base64')); };

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000);
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), SESSION);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);

// S1: 侧边栏 29 模块、无下线 tab 词条
const probe1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const modules = (t.match(/(\d+)模块/) || [])[1];
  return { modules, noProcessing: !t.includes('出肉核算'), noCraft: !t.includes('工艺配方'), hasLoss: t.includes('损耗监控'), bodyLen: t.length };
});
console.log('[B2-S1 侧边栏]', JSON.stringify(probe1));
await shot('prod-b2-s1-sidebar');

// S2: 菜单页配方按钮存在（DOM title 属性）
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);
const probe2 = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('[title*="工艺配方"]')];
  return { craftBtnCount: btns.length, sampleTitles: btns.slice(0, 3).map((b) => b.getAttribute('title')) };
});
console.log('[B2-S2 菜单页配方按钮]', JSON.stringify(probe2));
await shot('prod-b2-s2-menu-craft');

// 点击第一个配方按钮 → 弹窗出现
const probe2b = await p.evaluate(() => {
  const btn = document.querySelector('[title*="工艺配方"]');
  if (btn) btn.click();
  return !!btn;
});
await p.waitForTimeout(1500);
const probe2c = await p.evaluate(() => {
  const t = document.body.innerText;
  return { modalOpen: t.includes('腌制') || t.includes('烤制') || t.includes('配方'), bodyLen: t.length };
});
console.log('[B2-S2b 配方弹窗]', JSON.stringify({ clicked: probe2b, ...probe2c }));
await shot('prod-b2-s2b-craft-modal');

// S3: loss 页初加工通道持久化
await p.evaluate(() => localStorage.removeItem('obsidian_processing_loss_records'));
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('loss')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);
const probe3 = await p.evaluate(() => {
  const stored = localStorage.getItem('obsidian_processing_loss_records');
  const t = document.body.innerText;
  return { persisted: !!stored, recordCount: stored ? JSON.parse(stored).length : 0, hasLossPage: t.includes('损耗') || t.includes('初加工') };
});
console.log('[B2-S3 初加工持久化]', JSON.stringify(probe3));
await shot('prod-b2-s3-loss');

// S4: 缓存指向已删 tab 'craft_standards' → 回落不白屏
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('craft_standards')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000);
const probe4 = await p.evaluate(() => ({ bodyLen: document.body.innerText.length, hasAnyPage: document.body.innerText.includes('运营总控') || document.body.innerText.includes('台位') || document.body.innerText.includes('订单') }));
console.log('[B2-S4 白屏校验]', JSON.stringify(probe4));
await browser.close();
