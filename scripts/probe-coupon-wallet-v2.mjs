import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const OUT = 'C:/Users/Public/wb-p0-ws/scripts';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const result = {};

// ============ 阶段 A：顾客端默认红色主题 + 入场气泡引导 ============
const ctxA = await browser.newContext({ viewport: { width: 430, height: 900 } });
const pA = await ctxA.newPage();
await pA.goto('http://127.0.0.1:5288/', { waitUntil: 'domcontentloaded' });
await pA.waitForTimeout(3200); // 菜单加载（气泡 1.2s 延迟基于 isLoadingMenu 结束）

// A1: 默认红色主题断言
result.a1_redTheme = await pA.evaluate(() => {
  const btn = document.querySelector('[data-sidebar-wallet="coupon-wallet"]');
  if (!btn) return { exists: false };
  const cs = getComputedStyle(btn);
  const ticket = btn.querySelector('svg');
  return {
    exists: true,
    dataColor: btn.getAttribute('data-wallet-color'),
    textColor: cs.color, // 未选中态应为 rgb(255, 59, 48)
    iconColor: ticket ? getComputedStyle(ticket).color : null,
    isRed: cs.color === 'rgb(255, 59, 48)'
  };
});

// A2: 入场气泡引导（延迟 1.2s 后弹出）
await pA.waitForTimeout(2500); // 3.2+2.5=5.7s > 菜单加载+1.2s 延迟
result.a2_bubble = await pA.evaluate(() => {
  const t = document.body.innerText;
  return {
    bubbleVisible: t.includes('优惠券包上线啦'),
    hasGuideText: t.includes('点这里查看你的专属优惠'),
    hasNewBadge: t.includes('新功能')
  };
});
await pA.screenshot({ path: `${OUT}/cw-r2-bubble.png` });

// A3: 点气泡主体 → 打开券包 + 气泡消失 + 已读标记
const bubbleBtn = await pA.$('button:has-text("优惠券包上线啦")');
if (bubbleBtn) {
  await bubbleBtn.click({ force: true }); // 呼吸浮动动画会让 playwright 判定不稳定，强制点击
  await pA.waitForTimeout(1600);
}
result.a3_openViaBubble = await pA.evaluate(() => ({
  walletPanelVisible: document.body.innerText.includes('我的优惠券包'),
  bubbleGone: !document.body.innerText.includes('优惠券包上线啦'),
  dismissedMark: localStorage.getItem('obsidian_coupon_wallet_guide_dismissed') === '1'
}));
await pA.screenshot({ path: `${OUT}/cw-r3-open-via-bubble.png` });

// A4: 刷新后气泡不再弹
await pA.reload({ waitUntil: 'domcontentloaded' });
await pA.waitForTimeout(6000);
result.a4_noRepop = await pA.evaluate(() => ({
  bubbleVisible: document.body.innerText.includes('优惠券包上线啦')
}));

// ============ 阶段 B：商家端自定义颜色 ============
const ctxB = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const pB = await ctxB.newPage();
const SESSION = { isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001', name: '验收店长', role: 'manager', roleTitle: '店长', permissions: ['menu:status_toggle','loss:record','sop:view','staff:manage_members'], hardwareHash: 'test', deviceFingerprint: 'test', loginAt: new Date().toISOString() };
await pB.goto('http://127.0.0.1:5288/?role=merchant', { waitUntil: 'domcontentloaded' });
await pB.waitForTimeout(4000);
await pB.evaluate((s) => localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s)), SESSION);
await pB.evaluate(() => localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu')));
await pB.reload({ waitUntil: 'domcontentloaded' });
await pB.waitForTimeout(9000);

// B1: 打开门店分类面板（等待商家端视图真正加载完成，最多 60s；Render Error 则重试）
result.b1_panel = { panelOpen: false, colorSection: false, hasResetBtn: false, hasCurrentLabel: false };
for (let attempt = 0; attempt < 3; attempt++) {
  const renderErr = await pB.$('text=页面渲染异常');
  if (renderErr) {
    const retryBtn = await pB.$('button:has-text("重新加载")');
    if (retryBtn) { await retryBtn.click({ force: true }); }
    else { await pB.reload({ waitUntil: 'domcontentloaded' }); }
    await pB.waitForTimeout(9000);
    continue;
  }
  // 等"正在加载视图…"结束（商家端视图 lazy 加载可能很慢）
  try {
    await pB.waitForFunction(
      () => {
        const t = document.body.innerText;
        return !t.includes('正在加载视图') && t.includes('门店分类');
      },
      { timeout: 45000 }
    );
  } catch { /* 超时继续走，让断言暴露实际状态 */ }
  const catBtn = await pB.$('button:has-text("门店分类")');
  if (catBtn) {
    await catBtn.click({ force: true });
    await pB.waitForTimeout(1400);
  }
  result.b1_panel = await pB.evaluate(() => {
    const t = document.body.innerText;
    return {
      panelOpen: t.includes('门店分类侧边栏配置'),
      colorSection: t.includes('「优惠券包」标签颜色'),
      hasResetBtn: t.includes('恢复默认红'),
      hasCurrentLabel: t.includes('当前 #')
    };
  });
  if (result.b1_panel.panelOpen) break;
  await pB.waitForTimeout(2500);
}
await pB.screenshot({ path: `${OUT}/cw-r4-merchant-panel.png` });

// B2: 点"翠绿"色圆点（title=翠绿）
const greenDot = await pB.$('button[title="翠绿"]');
if (greenDot) {
  await greenDot.click();
  await pB.waitForTimeout(800);
}
result.b2_pickGreen = await pB.evaluate(() => {
  const raw = localStorage.getItem('obsidian_coupon_wallet_themes');
  const themes = raw ? JSON.parse(raw) : {};
  const cur = document.body.innerText.match(/当前 (#[0-9A-Fa-f]{6})/);
  return {
    storedThemes: themes,
    currentLabel: cur ? cur[1] : null
  };
});
await pB.screenshot({ path: `${OUT}/cw-r5-merchant-green.png` });

// B3: 顾客端验证绿色生效（同一浏览器不同 context 不共享 localStorage —— 需在 ctxA 注入模拟跨端广播后的本地落盘结果）
// 广播链路（publishDomainChange→subscribeDomainChange）走同页事件；跨 context 用 localStorage 注入模拟"远端配置已到达"
await pA.evaluate(() => {
  localStorage.setItem('obsidian_coupon_wallet_themes', JSON.stringify({ 'truck-01': { color: '#10B981', updatedAt: new Date().toISOString() } }));
});
await pA.reload({ waitUntil: 'domcontentloaded' });
await pA.waitForTimeout(9000);
result.b3_customerGreen = await pA.evaluate(() => {
  const btn = document.querySelector('[data-sidebar-wallet="coupon-wallet"]');
  if (!btn) return { exists: false };
  const cs = getComputedStyle(btn);
  const ticket = btn.querySelector('svg');
  return {
    dataColor: btn.getAttribute('data-wallet-color'),
    textColor: cs.color,
    iconColor: ticket ? getComputedStyle(ticket).color : null,
    isGreen: cs.color === 'rgb(16, 185, 129)'
  };
});
await pA.screenshot({ path: `${OUT}/cw-r6-customer-green.png` });

console.log('RESULT:', JSON.stringify(result, null, 2));
await browser.close();
