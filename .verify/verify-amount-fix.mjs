import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox', '--disable-quic', '--disable-ipv6'] });
const p = await (await b.newContext({ viewport: { width: 430, height: 932 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 110)));

await p.goto('https://urbradar.com/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(6000);

// 1) 打开第一道在售菜
const ok = await p.evaluate(() => {
  const arts = [...document.querySelectorAll('article')];
  if (!arts.length) return false;
  arts[0].click();
  return true;
});
if (!ok) { console.log('未找到菜品卡'); await b.close(); process.exit(1); }
await p.waitForTimeout(2500);

// 2) 读单价 + 点「增加数量」一次
const step = await p.evaluate(() => {
  const t = document.body.innerText || '';
  const m = t.match(/合计金额\s*\n?\s*¥([\d.]+)/);
  const unit = m ? Number(m[1]) : null;
  const plus = document.querySelector('button[title="增加数量"]');
  if (plus) plus.click();
  return { unitAtQty1: unit, clickedPlus: !!plus };
});
await p.waitForTimeout(900);

const atQty2 = await p.evaluate(() => {
  const t = document.body.innerText || '';
  const m = t.match(/合计金额\s*\n?\s*¥([\d.]+)/);
  // 数量显示：步进器中间那个 span
  const span = document.querySelector('button[title="增加数量"]')?.previousElementSibling;
  return { modalTotal: m ? Number(m[1]) : null, qtyText: (span?.textContent || '').trim() };
});
console.log('弹窗: 单价(qty1)=' + step.unitAtQty1 + ' ｜ 点+后合计=' + atQty2.modalTotal + ' ｜ 数量=' + atQty2.qtyText);

// 3) 加入购物车
await p.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((x) => /加入购物车/.test(x.innerText || ''));
  if (btn) btn.click();
});
await p.waitForTimeout(2500);

// 4) 打开购物车（底部条）
const openCart = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find((x) => /购物车/.test(x.innerText || '') && /¥/.test(x.innerText || ''));
  if (!b) return null;
  const txt = b.innerText.replace(/\n/g, ' ').trim().slice(0, 40);
  b.click();
  return txt;
});
console.log('点击购物车按钮:', openCart);
await p.waitForTimeout(3000);

// 5) 读购物车小计
const cartMoney = await p.evaluate(() => {
  const t = document.body.innerText || '';
  const pick = (re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  return {
    商品小计: pick(/商品小计[^\d¥]*¥?([\d.]+)/) ?? pick(/小计[^\d¥]*¥?([\d.]+)/),
    合计: pick(/合计[^\d¥]*¥?([\d.]+)/),
    实付: pick(/实付[^\d¥]*¥?([\d.]+)/),
    金额样本: (t.match(/¥[\d.]+/g) || []).slice(0, 10),
  };
});
console.log('购物车金额:', JSON.stringify(cartMoney));

// 6) 判定
const modal = atQty2.modalTotal;
const sub = cartMoney.商品小计;
if (modal && sub) {
  const ratio = sub / modal;
  console.log('\n判定: 购物车小计 ' + sub + ' vs 弹窗合计 ' + modal + ' → 比值 ' + ratio.toFixed(2));
  console.log(ratio > 0.95 && ratio < 1.05 ? '✅ 金额正确（未翻倍）' : '❌ 金额异常（比值≈' + ratio.toFixed(1) + '，疑似翻倍）');
} else {
  console.log('\n无法比对（modal=' + modal + ', subtotal=' + sub + '）');
}
console.log('pageerror:', errs.length);
await p.screenshot({ path: '.verify/cart-fixed.png' });
await b.close();
