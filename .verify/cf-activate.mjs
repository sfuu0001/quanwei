import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
await p.locator('button', { hasText: /Continue to activation/ }).first().click({ timeout: 20000 });
console.log('已点 Continue to activation');
await p.waitForTimeout(6000);
await p.screenshot({ path: '.verify/cf-ns.png' });
console.log('URL:', p.url());
const t=(await p.evaluate(()=>document.body.innerText)).replace(/\n{3,}/g,'\n\n');
const i=t.indexOf('nameserver');
console.log('--- 关键文本 ---');
console.log(t.slice(Math.max(0,i-500), i+600));
// 抽取 ns 值
const ns = await p.evaluate(()=>[...document.querySelectorAll('*')].map(e=>e.textContent||'').join('\n').match(/[a-z0-9-]+\.ns\.cloudflare\.com/gi)||[]);
console.log('--- 检测到的 NS ---', JSON.stringify([...new Set(ns)]));
