import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';

/**
 * 判定标准（关键）：
 *   把 /assets/ 下所有 JS 请求全部 abort —— 等价于「886KB JS 还没下载完」这一状态。
 *   · 若首屏 FCP 仍发生且屏幕上有可见内容 → 首屏绘制已与 JS 解耦（骨架生效）
 *   · 若 FCP 不发生 / 屏幕全白       → 首屏仍被 JS 卡住
 */
async function run(url, label, shot, blockJs) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();

  if (blockJs) {
    // 只拦 .js，CSS/字体/HTML 正常放行
    await page.route(/\/assets\/.*\.js(\?.*)?$/, (route) => route.abort());
  }

  await page.goto(url, { waitUntil: 'commit', timeout: 60000 }).catch(() => {});
  // 等 DOM 解析到骨架（最多 5 秒）
  let sawSkeleton = false;
  for (let i = 0; i < 50; i++) {
    sawSkeleton = await page.evaluate(() => !!document.getElementById('ur-boot-skeleton')).catch(() => false);
    if (sawSkeleton) break;
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot }).catch(() => {});

  const r = await page.evaluate(() => {
    const paint = (n) => {
      const p = performance.getEntriesByType('paint').find((x) => x.name === n);
      return p ? Math.round(p.startTime) : null;
    };
    const sk = document.getElementById('ur-boot-skeleton');
    const box = sk ? sk.getBoundingClientRect() : null;
    return {
      fp: paint('first-paint'),
      fcp: paint('first-contentful-paint'),
      readyState: document.readyState,
      skeleton: !!sk,
      skeletonSize: box ? Math.round(box.width) + 'x' + Math.round(box.height) : null,
      rootKids: document.querySelectorAll('#root *').length,
      realEls: document.querySelectorAll('#root nav, #root header, #root button, #root img').length,
    };
  }).catch(() => ({}));

  await browser.close();
  return { label, ...r, sawSkeleton };
}

const noJs = await run(process.argv[2], 'JS 全部拦截(骨架版)', '.verify/proof-skeleton-blockjs.png', true);
const jsNoSk = await run(process.argv[3], 'JS 全部拦截(无骨架对照)', '.verify/proof-nosk-blockjs.png', true);

const line = (r) =>
  r.label.padEnd(26) +
  'FP=' + String(r.fp).padStart(5) +
  '  FCP=' + String(r.fcp).padStart(5) +
  '  骨架=' + String(r.skeleton).padStart(5) +
  '  骨架尺寸=' + String(r.skeletonSize).padStart(9) +
  '  真实元素=' + String(r.realEls);

console.log('\n=== 阻断全部 JS 后的首屏绘制（等价于「JS 尚未下载完」）===');
console.log(line(noJs));
console.log(line(jsNoSk));
console.log('\n截图: .verify/proof-skeleton-blockjs.png / .verify/proof-nosk-blockjs.png');
