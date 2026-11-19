/** 商家端面板冒烟：打开菜品渠道页 → 点「门店分类」→ 截图 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);

await p.goto('http://127.0.0.1:4201/?role=merchant', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(15000);
const shot = async (name) => {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`C:/Users/Public/wb-p0-ws/scripts/${name}.png`, Buffer.from(s.data, 'base64'));
};
await shot('m-landing');
const t1 = await p.evaluate(() => document.body.innerText.slice(0, 400).replace(/\n/g, '|'));
console.log('[landing]', t1.slice(0, 300));
const btn = p.locator('button', { hasText: '门店分类' }).first();
const found = await btn.count();
console.log('[门店分类 button]', found);
if (found) {
  await btn.click({ timeout: 5000 }).catch((e) => console.log('[click fail]', String(e).slice(0, 120)));
  await p.waitForTimeout(2000);
  const panel = await p.evaluate(() => {
    const t = document.body.innerText;
    return { hasTitle: t.includes('门店分类侧边栏配置'), hasTruck: t.includes('01 号'), hasReset: t.includes('恢复全局默认'), hasSave: t.includes('保存并实时生效') };
  });
  console.log('[panel]', JSON.stringify(panel));
  const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('C:/Users/Public/wb-p0-ws/scripts/m-panel.png', Buffer.from(s.data, 'base64'));
}
await browser.close();
