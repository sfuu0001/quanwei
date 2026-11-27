import pw from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js';
const { chromium } = pw;
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
// 不注入任何登录态，看 ?role=merchant 能否直接进商家端
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:3000/?role=merchant', { waitUntil: 'domcontentloaded' });
await sleep(6500);
console.log('TEXT=' + JSON.stringify(await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160))));
await browser.close();
