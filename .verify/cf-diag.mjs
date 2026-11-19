import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const ctx = b.contexts()[0];
const p = ctx.pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(15000);
const logs = [];
p.on('console', m => { if (['error','warning'].includes(m.type())) logs.push('['+m.type()+'] '+m.text().slice(0,200)); });
p.on('requestfailed', r => logs.push('[reqfail] '+r.url().slice(0,120)+' '+(r.failure()?.errorText||'')));
p.on('response', async r => { if (/certificate|origin/i.test(r.url()) && r.status()>=400) logs.push('[http '+r.status()+'] '+r.url().slice(0,140)); });

await p.locator('button').filter({ hasText: /^Create$/ }).last().click();
console.log('已点击 Create，观察 12 秒...');
await p.waitForTimeout(12000);
console.log('--- 日志 ---');
console.log(logs.length ? logs.slice(0,15).join('\n') : '（无错误日志）');
const t = await p.evaluate(()=>document.body.innerText||'');
console.log('--- 是否出现 PEM ---', /BEGIN CERTIFICATE/.test(t));
console.log('--- 页面是否变化（长度）---', t.length);
await b.close().catch(()=>{});
