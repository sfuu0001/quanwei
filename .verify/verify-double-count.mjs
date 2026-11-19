import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox', '--disable-quic', '--disable-ipv6'] });
const p = await (await b.newContext({ viewport: { width: 430, height: 932 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 110)));

await p.goto('https://urbradar.com/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(6000);

// 打开第一道在售菜
const opened = await p.evaluate(() => {
  const arts = [...document.querySelectorAll('article')];
  if (!arts.length) return false;
  arts[0].click();
  return true;
});
await p.waitForTimeout(2500);

// 读弹窗里的单价 + 数量控件
const modal = await p.evaluate(() => {
  const t = document.body.innerText || '';
  const priceMatch = t.match(/¥\s*(\d+(?:\.\d+)?)/);
  const hasAddBtn = /加入购物车|立即购买/.test(t);
  return { opened: hasAddBtn, firstPrice: priceMatch ? Number(priceMatch[1]) : null };
});
console.log('弹窗:', JSON.stringify(modal));

// 数量加到 2：找 + 按钮
const quant = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const plus = btns.find((x) => (x.innerText || '').trim() === '+');
  if (!plus) return { ok: false, sample: btns.map((x) => (x.innerText || '').trim()).filter(Boolean).slice(0, 12) };
  plus.click();
  return { ok: true };
});
console.log('点 +:', JSON.stringify(quant));
await p.waitForTimeout(800);

const qtyNow = await p.evaluate(() => {
  const inputs = [...document.querySelectorAll('input')].map((i) => i.value).filter((v) => /^\d+$/.test(v));
  const t = document.body.innerText || '';
  const m = t.match(/(\d+)\s*份/);
  return { inputs, 份: m ? m[1] : null };
});
console.log('数量状态:', JSON.stringify(qtyNow));

// 加入购物车
const added = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((x) => /加入购物车/.test(x.innerText || ''));
  if (!btn) return false;
  btn.click();
  return true;
});
console.log('加购:', added);
await p.waitForTimeout(2500);

// 读购物车真实数据
const cart = await p.evaluate(() => {
  // 找 localStorage 里的购物车
  const keys = Object.keys(localStorage).filter((k) => /cart/i.test(k));
  const out = { keys, items: [] };
  for (const k of keys) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      if (Array.isArray(v) && v.length && v[0] && 'calculatedPrice' in v[0]) {
        out.items = v.map((i) => ({ name: i.dish?.name, qty: i.quantity, calculatedPrice: i.calculatedPrice }));
      }
    } catch { /* ignore */ }
  }
  return out;
});
console.log('购物车数据:', JSON.stringify(cart).slice(0, 400));

// 打开购物车看金额
const cartOpen = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find((x) => /购物车|结算/.test(x.innerText || '') && /¥/.test(x.innerText || ''));
  if (b) { b.click(); return b.innerText.trim().slice(0, 40); }
  return null;
});
console.log('打开购物车:', cartOpen);
await p.waitForTimeout(3000);

const money = await p.evaluate(() => {
  const t = document.body.innerText || '';
  // 抓所有「小计/合计/实付/总额」附近的金额
  const lines = t.split('\n').map((s) => s.trim()).filter(Boolean);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    if (/小计|合计|实付|总额|商品金额|净菜品/.test(lines[i])) {
      hits.push(lines[i].slice(0, 30) + ' | ' + (lines[i + 1] || '').slice(0, 20));
    }
  }
  return { hits: hits.slice(0, 10), all: (t.match(/¥\s*\d+(?:\.\d+)?/g) || []).slice(0, 12) };
});
console.log('金额区:', JSON.stringify(money).slice(0, 600));
console.log('pageerror:', errs.length);
await p.screenshot({ path: '.verify/cart-amount.png', fullPage: false });
await b.close();
