import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = ctx.pages().find(x => x.url().includes('dash.cloudflare.com')) || ctx.pages()[0];
await p.bringToFront().catch(()=>{});
// 精确定位可见的 Create 按钮
const box = await p.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => (b.innerText||'').trim() === 'Create');
  const b0 = btns[btns.length-1];
  if (!b0) return null;
  const r = b0.getBoundingClientRect();
  return { x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height, disabled: b0.disabled };
});
console.log('Create 按钮:', JSON.stringify(box));
if (box) {
  await p.mouse.click(box.x, box.y);
  console.log('已用鼠标点击');
}
for (let i=0;i<12;i++){
  await p.waitForTimeout(3000);
  const html = await p.evaluate(()=>document.body.innerHTML);
  if (/BEGIN CERTIFICATE/.test(html)) { console.log('证书已生成（第 '+(i+1)+' 轮）'); break; }
  if (i===11) console.log('12 轮后仍未出现 PEM');
}
await p.screenshot({ path: '.verify/cf-certdone2.png' });
const html = await p.evaluate(()=>document.body.innerHTML);
console.log('含证书:', /BEGIN CERTIFICATE/.test(html), '｜ 含私钥:', /BEGIN (RSA )?PRIVATE KEY/.test(html));
console.log('URL:', p.url());
