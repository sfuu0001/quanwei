import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
const input = p.locator('input[placeholder="example.com"], input[name="domain"], input[type="text"]').first();
await input.waitFor({ state: 'visible', timeout: 20000 });
await input.click();
await input.fill('');
await input.type('urbradar.com', { delay: 60 });
await p.waitForTimeout(1500);
console.log('输入值:', await input.inputValue());
// 列出可点的按钮
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].map(b=>({t:(b.innerText||'').trim().slice(0,30), d:b.disabled})).filter(x=>x.t));
console.log('按钮:', JSON.stringify(btns));
await p.screenshot({ path: '.verify/cf-typed.png' });
