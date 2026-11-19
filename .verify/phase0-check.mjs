import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGET = process.argv[2] || 'http://127.0.0.1:4174/';

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();

const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(4000);

const r = await page.evaluate(() => {
  const css = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.getAttribute('href'));
  const preloads = [...document.querySelectorAll('link[rel=preload]')].map((l) => l.getAttribute('href'));
  let leaflet = { loaded: false, patched: false, err: null };
  try {
    leaflet.loaded = !!(window.L && window.L.DomUtil);
    if (leaflet.loaded) {
      // 补丁会在函数体里写 el._leaflet_pos，用源码字符串判断是否已挂上
      leaflet.patched = String(window.L.DomUtil.getPosition).includes('_leaflet_pos');
    }
  } catch (e) { leaflet.err = String(e); }
  return {
    css,
    preloads,
    leaflet,
    spaceGrotesk: document.fonts.check('16px "Space Grotesk"'),
    hanken: document.fonts.check('16px "Hanken Grotesk"'),
    material: document.fonts.check('16px "Material Symbols Outlined"'),
    interFaces: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Inter').length,
    rootChildren: document.querySelectorAll('#root *').length,
    bodyFont: getComputedStyle(document.body).fontFamily.slice(0, 60),
  };
});

console.log('=== 阶段0 验证（' + TARGET + '）===');
console.log('阻塞样式表 (' + r.css.length + '):');
r.css.forEach((c) => console.log('   ' + c));
console.log('preload: ' + r.preloads.join(', '));
console.log('');
console.log('Leaflet 已加载      : ' + r.leaflet.loaded);
console.log('Leaflet 补丁已挂载  : ' + r.leaflet.patched + (r.leaflet.err ? '  err=' + r.leaflet.err : ''));
console.log('');
console.log('Space Grotesk 可用 : ' + r.spaceGrotesk);
console.log('Hanken 可用        : ' + r.hanken);
console.log('Material Symbols   : ' + r.material);
console.log('Inter @font-face 数: ' + r.interFaces + '（应为 0）');
console.log('#root 子节点数     : ' + r.rootChildren);
console.log('body 字体          : ' + r.bodyFont);
console.log('pageerror          : ' + errs.length);
errs.slice(0, 5).forEach((e) => console.log('   ' + e));

await browser.close();
