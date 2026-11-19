import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox', '--disable-quic', '--disable-ipv6'] });
const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));

await p.goto('https://urbradar.com/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(6000);

const tabs = ['点餐', '专送', '消息', '餐车', '我的'];
console.log('=== 顾客端 5 个 tab 冒烟 ===');
for (const t of tabs) {
  const before = errs.length;
  const hit = await p.evaluate((label) => {
    const els = [...document.querySelectorAll('button,a,div')].filter((x) => (x.innerText || '').trim() === label);
    const el = els[els.length - 1];
    if (!el) return false;
    el.click();
    return true;
  }, t);
  await p.waitForTimeout(3500);
  const st = await p.evaluate(() => {
    const root = document.getElementById('root');
    const t = document.body.innerText || '';
    return { nodes: root ? root.querySelectorAll('*').length : 0, txtLen: t.length, 空白: t.trim().length < 50 };
  });
  console.log(`  ${t}: 点击=${hit} ｜ 节点 ${st.nodes} ｜ 文本 ${st.txtLen} ｜ ${st.空白 ? '⚠ 疑似空白' : 'ok'} ｜ 新报错 ${errs.length - before}`);
}

// 回点餐，测购物车 + 结算（lazy 化重点）
console.log('\n=== 购物车 / 结算（lazy 化重点）===');
await p.evaluate(() => {
  const els = [...document.querySelectorAll('button,a,div')].filter((x) => (x.innerText || '').trim() === '点餐');
  els[els.length - 1]?.click();
});
await p.waitForTimeout(2500);

// 加购一份
await p.evaluate(() => {
  const arts = [...document.querySelectorAll('article')];
  arts[0]?.click();
});
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((x) => /加入购物车/.test(x.innerText || ''));
  btn?.click();
});
await p.waitForTimeout(2500);

// 打开购物车
const cart = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /购物车/.test(x.innerText || '') && /¥/.test(x.innerText || ''));
  if (!b) return null;
  b.click();
  return b.innerText.replace(/\n/g, ' ').trim().slice(0, 40);
});
await p.waitForTimeout(3000);
const cartSt = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return { txtLen: t.length, 有金额: /¥[\d.]+/.test(t), 有结算: /去结算|提交订单|立即支付/.test(t), 空白: t.trim().length < 50 };
});
console.log('  购物车:', JSON.stringify(cartSt), '｜按钮:', cart);

// 进结算
const goPay = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /去结算|提交订单/.test(x.innerText || ''));
  if (!b) return null;
  b.click();
  return b.innerText.trim().slice(0, 20);
});
await p.waitForTimeout(3500);
const paySt = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return { txtLen: t.length, 有支付方式: /微信|支付宝|银行卡/.test(t), 有下单按钮: /提交订单|确认支付|立即支付/.test(t), 空白: t.trim().length < 50 };
});
console.log('  结算页:', JSON.stringify(paySt), '｜按钮:', goPay);

console.log('\n总 pageerror:', errs.length);
errs.slice(0, 5).forEach((e) => console.log('  ' + e));
await p.screenshot({ path: '.verify/smoke-lazy.png' });
await b.close();
