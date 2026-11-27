import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
const logs = [];
p.on('console', (m) => logs.push(m.type().toUpperCase() + ' ' + m.text().slice(0, 300)));
p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message.slice(0, 300)));
p.on('response', (r) => { if (r.status() >= 400) logs.push('HTTP ' + r.status() + ' ' + r.url()); });

const r = await p.goto('http://127.0.0.1:3000/.verify/_sheet_demo/index.html', { waitUntil: 'load', timeout: 60000 });
console.log('status ' + r.status());
await p.waitForTimeout(4000);
const html = await p.evaluate(() => document.getElementById('root')?.innerHTML.slice(0, 400) || 'EMPTY');
console.log('root: ' + html.replace(/\n/g, ' '));
console.log('logs:\n' + logs.slice(0, 14).join('\n'));
await b.close();
