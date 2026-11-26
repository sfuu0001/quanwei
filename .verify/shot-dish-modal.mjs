// 食客端菜品详情弹层：截图 + 量偏好/选项芯片状态
import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded' });
await sleep(6000);

// 点第一张菜品卡打开详情
const opened = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button,div[role="button"],article')].find((el) => {
    const t = (el.textContent || '');
    return /¥/.test(t) && el.getBoundingClientRect().height > 80 && el.getBoundingClientRect().width > 120;
  });
  if (!btn) return false;
  btn.click();
  return true;
});
console.log('OPENED=' + opened);
await sleep(2500);
await page.screenshot({ path: '.verify/dish-modal.png' });
console.log('TEXT=' + JSON.stringify((await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 300)))));

// 量偏好芯片：未选 / 选中
const chips = await page.evaluate(() => {
  const preset = ['少放辣', '免葱花', '免香菜', '酱汁另装', '打包加厚'];
  const pick = (t) => [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === t);
  const info = (el) => {
    if (!el) return null;
    const c = getComputedStyle(el);
    return { bg: c.backgroundColor, color: c.color, border: c.borderTopColor, weight: c.fontWeight, radius: c.borderRadius };
  };
  const before = info(pick('少放辣'));
  pick('少放辣')?.click();
  return { before };
});
await sleep(600);
const after = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '少放辣');
  if (!el) return null;
  const c = getComputedStyle(el);
  return { bg: c.backgroundColor, color: c.color, border: c.borderTopColor, weight: c.fontWeight };
});
console.log('CHIP_UNSELECTED=' + JSON.stringify(chips.before));
console.log('CHIP_SELECTED=' + JSON.stringify(after));
console.log('ERRS=' + JSON.stringify(errs));
await browser.close();
