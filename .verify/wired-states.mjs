import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });

const run = async (qs, label) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const logs = [];
  p.on('console', (m) => logs.push(m.text()));
  p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html' + qs, { waitUntil: 'load' });
  await p.waitForTimeout(1900);

  const st = await p.evaluate(() => {
    const btn = document.getElementById('obs-add-cart-btn');
    return {
      unit: document.getElementById('obs-unit-price')?.textContent?.trim(),
      total: document.getElementById('obs-total')?.textContent?.trim(),
      saved: document.getElementById('obs-saved-inline')?.textContent?.trim(),
      label: document.getElementById('obs-add-cart-label')?.textContent?.trim(),
      disabled: btn?.disabled,
      icon: document.getElementById('obs-add-cart-icon')?.textContent?.trim(),
      channelRow: !!document.getElementById('bd-channel-saved'),
      rows: [...document.querySelectorAll('#breakdown-sheet .rounded-2xl > div')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    };
  });
  console.log(label + ' ' + JSON.stringify(st));

  // 点一下加购，看是否被拦
  logs.length = 0;
  await p.evaluate(() => document.getElementById('obs-add-cart-btn')?.click());
  await p.waitForTimeout(900);
  console.log(label + ' 点击后 ' + (logs.length ? logs.join(' | ') : '（无日志）'));
  await p.screenshot({ path: `.verify/wired-${label}.png` });
  await ctx.close();
};

await run('?sold=1', '售罄');
await run('?range=1', '超距');
await run('?disc=2.5', '立减');
await b.close();
