/** 归一批次四冒烟：26 模块、调度中枢入口化、供售打样瘦身、收款渠道砍演示区、退款跳转收敛、缓存回退 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:4201/?role=merchant';
const MANAGER = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '验收店长', role: 'manager', roleTitle: '店长',
  permissions: ['staff:manage_members', 'contingency:view', 'contingency:rollback', 'pos:checkout', 'loss:record', 'menu:status_toggle', 'menu:price_edit', 'supply:order'],
  hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString()
};

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const shot = async (n) => { const s = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${n}.png`, Buffer.from(s.data, 'base64')); };
const goto = async (tab) => {
  if (tab) await p.evaluate((t) => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify(t)), tab);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(10000);
};

await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(8000);
await p.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), MANAGER);
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(10000);

// S1: 26 模块 + 侧边栏无「调度中枢」
const s1 = await p.evaluate(() => {
  const t = document.body.innerText;
  const modules = (t.match(/(\d+)模块/) || [])[1];
  return { modules, noRadarTab: !t.includes('调度中枢'), hasOps: t.includes('运营总控') };
});
console.log('[B4-S1 侧边栏]', JSON.stringify(s1));
await shot('b4-s1-sidebar');

// S2: 运营总控内「应急调度」入口 → 新窗口 URL 带 preview=radar-console
await goto('operations_deck');
const s2a = await p.evaluate(() => {
  const t = document.body.innerText;
  return { hasEntryBtn: t.includes('应急调度'), subTabs: t.includes('总览台') && t.includes('漏斗与容灾') };
});
const s2b = await p.evaluate(() => {
  window.__openedUrl = null;
  const orig = window.open;
  window.open = (u) => { window.__openedUrl = String(u); return null; };
  const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('应急调度'));
  if (btn) btn.click();
  window.open = orig;
  return { opened: window.__openedUrl, hasPreview: String(window.__openedUrl || '').includes('preview=radar-console') };
});
console.log('[B4-S2 应急调度入口]', JSON.stringify({ ...s2a, ...s2b }));
await shot('b4-s2-ops-entry');

// S3: 供售打样瘦身（无 KPI 带 / 假遥测，保留主控矩阵与总开关）
await goto('precision_console');
const s3 = await p.evaluate(() => {
  const t = document.body.innerText;
  return {
    noKpiBand: !t.includes('柜温控制') && !t.includes('99.98%'),
    hasMatrix: t.includes('全渠道供售与营业打样主控矩阵'),
    hasMasterSwitch: t.includes('总开关') || t.includes('KILLSWITCH'),
    hasBatch: t.includes('全网接单') || t.includes('全线打样')
  };
});
console.log('[B4-S3 供售打样瘦身]', JSON.stringify(s3));
await shot('b4-s3-precision');

// S4: 收款渠道砍演示区（无硬编码立减文案 / 模拟收款试听，保留渠道配置）
await goto('payment_channels');
const s4 = await p.evaluate(() => {
  const t = document.body.innerText;
  return {
    noPromoDemo: !t.includes('随机立减最高¥8') && !t.includes('模拟收款金额') && !t.includes('实时语音播报试听'),
    hasChannelConfig: t.includes('商户号') || t.includes('MCH'),
    hasLedger: t.includes('流水') || t.includes('台账')
  };
});
console.log('[B4-S4 收款渠道]', JSON.stringify(s4));
await shot('b4-s4-payment');

// S5: 交班对账「顾客线上退款申请流」→ 只读跳转「退款审核」
await goto('shifts');
await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('顾客线上退款申请流') || b.innerText.includes('线上退款流'));
  if (btn) btn.click();
});
await p.waitForTimeout(2000);
const s5a = await p.evaluate(() => {
  const t = document.body.innerText;
  return { hasJump: t.includes('前往退款审核'), noInlineApprove: !t.includes('同意原路退款') };
});
const s5b = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.includes('前往退款审核'));
  if (btn) btn.click();
  return !!btn;
});
await p.waitForTimeout(3000);
const s5c = await p.evaluate(() => {
  const t = document.body.innerText;
  return { onContingency: t.includes('全链路突发兜底与审核中枢') };
});
console.log('[B4-S5 退款跳转收敛]', JSON.stringify({ ...s5a, clicked: s5b, ...s5c }));
await shot('b4-s5-refund-jump');

// S6: 缓存指向已删 tab 'radar-console' → 回落不白屏
await goto('radar-console');
const s6 = await p.evaluate(() => ({
  bodyLen: document.body.innerText.length,
  hasAnyPage: document.body.innerText.includes('运营总控') || document.body.innerText.includes('台位') || document.body.innerText.includes('订单')
}));
console.log('[B4-S6 缓存回退]', JSON.stringify(s6));
await browser.close();
