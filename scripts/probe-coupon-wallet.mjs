import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const OUT = 'C:/Users/Public/wb-p0-ws/scripts';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 } });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:5288/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(9000);

const result = {};

// ===== 断言 1：默认加载不显示券包界面 =====
result.a1_default = await p.evaluate(() => ({
  walletBtnExists: !!document.querySelector('[data-sidebar-wallet="coupon-wallet"]'),
  walletPanelVisible: document.body.innerText.includes('我的优惠券包'),
  dishStreamVisible: document.body.innerText.includes('热销爆款')
}));

// ===== 断言 2：点击侧边栏券包标签 → 右侧切换为独立券包界面 =====
await p.click('[data-sidebar-wallet="coupon-wallet"]');
await p.waitForTimeout(1800);
result.a2_open = await p.evaluate(() => {
  const t = document.body.innerText;
  const walletBtn = document.querySelector('[data-sidebar-wallet="coupon-wallet"]');
  const activeSection = document.querySelector('[data-category-section]');
  return {
    walletPanelVisible: t.includes('我的优惠券包'),
    hasTabs: t.includes('可使用') && t.includes('已使用') && t.includes('已过期'),
    hasRules: t.includes('用券说明'),
    dishStreamHidden: !t.includes('热销爆款'),
    walletBtnActiveStyle: walletBtn ? walletBtn.className.includes('text-white') : false,
    noDishSectionsRendered: !activeSection
  };
});
await p.screenshot({ path: `${OUT}/cw-2-open.png` });

// ===== 断言 3：点击普通分类 → 退出券包回到菜品流（品牌弹窗若弹出则点 X 关闭） =====
await p.click('[data-sidebar-category="skewers"]').catch(() => {});
await p.waitForTimeout(1600);
const brandClose = await p.$('.fixed.inset-0.z-50 button:has(svg.lucide-x)');
if (brandClose) {
  await brandClose.click();
}
await p.waitForTimeout(1200);
result.a3_back = await p.evaluate(() => {
  const t = document.body.innerText;
  return {
    walletPanelHidden: !t.includes('我的优惠券包'),
    dishSectionBack: !!document.querySelector('[data-category-section]'),
    dishCountBadgeBack: /\d+款/.test(t)
  };
});
await p.screenshot({ path: `${OUT}/cw-3-back.png` });

// ===== 断言 4：再次打开券包 → 点"去使用"按钮退出 =====
await p.click('[data-sidebar-wallet="coupon-wallet"]');
await p.waitForTimeout(1600);
result.a4_reopen = await p.evaluate(() => ({
  walletPanelVisible: document.body.innerText.includes('我的优惠券包'),
  noDishSections: !document.querySelector('[data-category-section]')
}));
// 点 hero 条右侧"去使用"按钮退出
const useBtns = await p.$$('button:has-text("去使用")');
if (useBtns.length > 0) {
  await useBtns[0].click();
  await p.waitForTimeout(1600);
}
result.a4_exitViaUse = await p.evaluate(() => ({
  walletPanelHidden: !document.body.innerText.includes('我的优惠券包'),
  dishSectionBack: !!document.querySelector('[data-category-section]')
}));
await p.screenshot({ path: `${OUT}/cw-4-exit.png` });

console.log('RESULT:', JSON.stringify(result, null, 2));
await browser.close();
