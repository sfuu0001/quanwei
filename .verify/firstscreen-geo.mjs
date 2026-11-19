import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://127.0.0.1:4174/';

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: Number(process.env.VW||430), height: Number(process.env.VH||932) } })).newPage();
await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => document.querySelectorAll('#root *').length > 50, { timeout: 60000 });
await page.waitForTimeout(2500);

const geo = await page.evaluate(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      cls: (el.className || '').toString().slice(0, 90),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bg: s.backgroundColor,
      color: s.color,
      radius: s.borderRadius,
      border: s.borderTopWidth + ' ' + s.borderTopColor,
      shadow: s.boxShadow === 'none' ? 'none' : s.boxShadow.slice(0, 60),
      pos: s.position,
      fs: s.fontSize,
      fw: s.fontWeight,
    };
  };

  // 顶栏：找 y 最小的 fixed/sticky 元素
  const all = [...document.querySelectorAll('#root *')];
  const pick = (sel) => all.find((e) => e.matches(sel)) || document.querySelector(sel);

  const header = all.find((e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return (s.position === 'sticky' || s.position === 'fixed') && r.height > 30 && r.height < 140 && r.y <= 2 && r.width > 300;
  });

  const nav = all.filter((e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return (s.position === 'fixed') && r.height > 40 && r.height < 120 && r.y + r.height >= window.innerHeight - 2;
  }).pop();

  // 左侧分类栏：窄且高
  const side = all.find((e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 50 && r.width < 130 && r.height > 200 && r.x < 40 && s.overflowY !== 'visible';
  });

  // 菜品卡：图文卡
  const card = all.find((e) => {
    const r = e.getBoundingClientRect();
    return r.height > 60 && r.height < 260 && r.width > 120 && r.width < 320
      && e.querySelector('img') && getComputedStyle(e).borderRadius !== '0px';
  });

  const img = card ? card.querySelector('img') : null;

  const rootBg = getComputedStyle(document.body).backgroundColor;
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    header: box(header),
    nav: box(nav),
    side: box(side),
    card: box(card),
    cardImg: img ? (() => { const r = img.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), ratio: (r.width / r.height).toFixed(3), radius: getComputedStyle(img).borderRadius }; })() : null,
    bodyBg: rootBg,
    bodyFont: getComputedStyle(document.body).fontFamily,
    tokens: {
      '--color-bg': cssVar('--color-background') || cssVar('--color-bg'),
      '--color-card': cssVar('--color-card') || cssVar('--color-surface-card'),
      '--color-text': cssVar('--color-text') || cssVar('--color-foreground'),
      '--color-muted': cssVar('--color-muted') || cssVar('--color-text-muted'),
      '--color-accent': cssVar('--color-accent') || cssVar('--color-primary'),
      '--color-border': cssVar('--color-border'),
      '--radius-card': cssVar('--radius-card') || cssVar('--radius-lg'),
    },
    cardCount: all.filter((e) => {
      const r = e.getBoundingClientRect();
      return r.height > 60 && r.height < 260 && r.width > 120 && r.width < 320 && e.querySelector('img');
    }).length,
  };
});

const f = (b) => (b ? `x=${b.x} y=${b.y} ${b.w}x${b.h} bg=${b.bg} radius=${b.radius} pos=${b.pos}` : '未找到');
console.log('=== 首屏真实几何（视口 ' + geo.viewport.w + 'x' + geo.viewport.h + '）===');
console.log('body 背景     : ' + geo.bodyBg);
console.log('body 字体     : ' + geo.bodyFont.slice(0, 70));
console.log('');
console.log('顶栏          : ' + f(geo.header));
if (geo.header) console.log('                border=' + geo.header.border + '  shadow=' + geo.header.shadow);
console.log('底部导航      : ' + f(geo.nav));
if (geo.nav) console.log('                border=' + geo.nav.border);
console.log('左侧分类栏    : ' + f(geo.side));
console.log('菜品卡        : ' + f(geo.card));
if (geo.card) console.log('                文字 ' + geo.card.fs + '/' + geo.card.fw + ' ' + geo.card.color + ' shadow=' + geo.card.shadow);
console.log('卡片图片      : ' + (geo.cardImg ? geo.cardImg.w + 'x' + geo.cardImg.h + ' ratio=' + geo.cardImg.ratio + ' radius=' + geo.cardImg.radius : '未找到'));
console.log('图片卡数量    : ' + geo.cardCount);
console.log('');
console.log('=== 设计令牌实测值 ===');
for (const [k, v] of Object.entries(geo.tokens)) console.log('  ' + k.padEnd(16) + (v || '(未定义)'));

await page.screenshot({ path: 'C:/Users/Public/wb-p0-ws/.verify/firstscreen.png' });
console.log('\n截图已存 .verify/firstscreen.png');
await browser.close();
