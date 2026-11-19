/** 归一批次三冒烟：27 模块、物料与SKU合并壳、运营总控合并壳、权限门、缓存回退 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://8.218.78.55/?role=merchant';
const MANAGER = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '验收店长', role: 'manager', roleTitle: '店长',
  permissions: ['staff:manage_members', 'contingency:view', 'contingency:rollback', 'pos:checkout', 'loss:record', 'menu:status_toggle', 'menu:price_edit', 'supply:order'],
  hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString()
};
const CASHIER = { ...MANAGER, phone: '13900000000', staffId: 'staff-02', name: '验收收银', role: 'cashier', roleTitle: '收银员', permissions: ['pos:checkout', 'menu:status_toggle', 'supply:order'] };

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (n) => { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${n}.png`, Buffer.from(s.data, 'base64')); };

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000);
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), MANAGER);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);

// S1: 27 模块、无下线词条
const s1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const modules = (t.match(/(\d+)模块/) || [])[1];
  return { modules, noMaster: !t.includes('实时漏斗'), noSkuTab: !t.includes('参数规范'), hasOps: t.includes('运营总控'), hasMsku: t.includes('物料与SKU') };
});
console.log('[B3-S1 侧边栏]', JSON.stringify(s1));
await shot('prod-b3-s1-sidebar');

// S2: 物料与SKU 合并壳（店长：两个子页签均可进）
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('materials')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);
const s2a = await p.evaluate(() => {
  const t = document.body.innerText;
  return { subTabs: t.includes('物料台账与采购') && t.includes('SKU 参数规范'), materials: t.includes('物料') || t.includes('库存') };
});
await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.innerText.includes('SKU 参数规范'));
  if (btns[0]) btns[0].click();
});
await p.waitForTimeout(2000);
const s2b = await p.evaluate(() => {
  const t = document.body.innerText;
  return { skuView: t.includes('SKU') && (t.includes('加价') || t.includes('规格') || t.includes('参数')) };
});
console.log('[B3-S2 物料与SKU]', JSON.stringify({ ...s2a, managerSkuView: s2b.skuView }));
await shot('prod-b3-s2-materials-sku');

// S3: 运营总控合并壳（总览台 → 漏斗与容灾切换）
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('operations_deck')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);
const s3a = await p.evaluate(() => {
  const t = document.body.innerText;
  return { subTabs: t.includes('总览台') && t.includes('漏斗与容灾') };
});
await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.innerText.includes('漏斗与容灾'));
  if (btns[0]) btns[0].click();
});
await p.waitForTimeout(2500);
const s3b = await p.evaluate(() => {
  const t = document.body.innerText;
  return { funnelContent: t.includes('漏斗') || t.includes('快照') || t.includes('恢复') };
});
console.log('[B3-S3 运营总控]', JSON.stringify({ ...s3a, funnelSwitched: s3b.funnelContent }));
await shot('prod-b3-s3-ops-hub');

// S4: 收银员点 SKU 子页签 → 越权拦截
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), CASHIER);
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('materials')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(14000);
await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.innerText.includes('SKU 参数规范'));
  if (btns[0]) btns[0].click();
});
await p.waitForTimeout(1500);
const s4 = await p.evaluate(() => {
  const t = document.body.innerText;
  return { denied: t.includes('越权拦截') };
});
console.log('[B3-S4 权限门]', JSON.stringify(s4));
await shot('prod-b3-s4-permission-gate');

// S5: 缓存指向已删 tab → 回落
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), MANAGER);
await p.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('master_control')));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(16000);
const s5 = await p.evaluate(() => ({ bodyLen: document.body.innerText.length, hasAnyPage: document.body.innerText.includes('运营总控') || document.body.innerText.includes('台位') || document.body.innerText.includes('订单') }));
console.log('[B3-S5 缓存回退]', JSON.stringify(s5));
await browser.close();
