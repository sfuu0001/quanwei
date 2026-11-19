// 生产站冒烟：HTTP80（内容校验）+ HTTPS443（TLS 握手诊断）
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--host-resolver-rules=MAP urbanradar.com 8.218.78.55'] });
const ctx = await browser.newContext({ bypassCSP: true, ignoreHTTPSErrors: true });

for (const url of ['http://urbanradar.com/', 'https://urbanradar.com/']) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  try {
    const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const fp = await page.evaluate(() => document.querySelector('script[src*="index-"]')?.getAttribute('src') || '(none)');
    const title = await page.title();
    console.log(`${url} -> status=${r?.status()} 指纹=${fp} title=${title} pageerror=${errs.length}`);
    if (url.startsWith('http://')) console.log('  html前80:', (await page.content()).slice(0, 80).replace(/\n/g, ' '));
  } catch (e) {
    console.log(`${url} -> ERR ${String(e).split('\n')[0]}`);
  }
  await page.close();
}
await browser.close();
