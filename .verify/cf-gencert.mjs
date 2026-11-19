import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
await p.locator('button', { hasText: /^Create$/ }).last().click({ timeout: 20000 });
console.log('已点 Create，等待证书生成...');
for (let i=0;i<12;i++){
  await p.waitForTimeout(3000);
  const t = await p.evaluate(()=>document.body.innerText||'');
  if (/BEGIN CERTIFICATE|BEGIN PRIVATE KEY|BEGIN RSA PRIVATE KEY/.test(t) || /BEGIN CERTIFICATE/.test(await p.evaluate(()=>document.body.innerHTML))) {
    console.log('证书已生成（第 '+(i+1)+' 轮）'); break;
  }
}
await p.screenshot({ path: '.verify/cf-certdone.png' });
const html = await p.evaluate(()=>document.body.innerHTML);
const hasCert = /BEGIN CERTIFICATE/.test(html);
const hasKey = /BEGIN (RSA )?PRIVATE KEY/.test(html);
console.log('含证书:', hasCert, '｜ 含私钥:', hasKey);
console.log('URL:', p.url());
const t=(await p.evaluate(()=>document.body.innerText)).replace(/\n{3,}/g,'\n\n');
console.log('--- 文本片段 ---');
console.log(t.slice(0, 500));
