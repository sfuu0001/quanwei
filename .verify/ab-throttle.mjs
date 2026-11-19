import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
// CDP 的 downloadThroughput 单位是「字节/秒」，不是比特
const BPS = Number(process.env.KBPS || 400) * 1024;
const RTT = Number(process.env.RTT || 40);

async function run(url, label, shot) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: RTT,
    downloadThroughput: BPS,
    uploadThroughput: BPS,
  });

  page.goto(url, { waitUntil: 'load', timeout: 240000 }).catch(() => {});

  // 1.6 秒时截屏：这时 JS 肯定还没下载完，能直接看出「有没有东西可看」
  await page.waitForTimeout(1600);
  await page.screenshot({ path: shot }).catch(() => {});
  const early = await page.evaluate(() => ({
    fcp: (() => {
      const p = performance.getEntriesByType('paint').find((x) => x.name === 'first-contentful-paint');
      return p ? Math.round(p.startTime) : null;
    })(),
    skPresent: !!document.getElementById('ur-boot-skeleton'),
    rootKids: document.querySelectorAll('#root *').length,
  })).catch(() => ({}));

  // 2. 等真实内容出现
  let realAt = null;
  try {
    await page.waitForFunction(
      () => document.querySelectorAll('#root nav, #root header, #root button, #root img').length > 3,
      { timeout: 240000, polling: 250 },
    );
    realAt = await page.evaluate(() => Math.round(performance.now()));
  } catch { realAt = null; }

  const final = await page.evaluate(() => {
    const paint = (n) => {
      const p = performance.getEntriesByType('paint').find((x) => x.name === n);
      return p ? Math.round(p.startTime) : null;
    };
    return { fp: paint('first-paint'), fcp: paint('first-contentful-paint'), skGone: !document.getElementById('ur-boot-skeleton') };
  }).catch(() => ({}));

  await browser.close();
  return { label, early, final, realAt };
}

const a = await run(process.argv[2], '有骨架', '.verify/ab-with-skeleton.png');
const b = await run(process.argv[3], '无骨架对照', '.verify/ab-no-skeleton.png');

console.log('\n=== 限速 A/B（' + (BPS / 1024) + 'KB/s · RTT ' + RTT + 'ms）===');
const line = (r) =>
  r.label.padEnd(14) +
  '| 1.6s 时 FCP=' + String(r.early.fcp).padStart(5) +
  ' 骨架在=' + String(r.early.skPresent).padStart(5) +
  ' | 最终 FP=' + String(r.final.fp).padStart(6) +
  ' FCP=' + String(r.final.fcp).padStart(6) +
  ' 真实内容=' + String(r.realAt).padStart(6) + 'ms';
console.log(line(a));
console.log(line(b));
