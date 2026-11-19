import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);
await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/ssl-tls/origin', { waitUntil: 'domcontentloaded', timeout: 60000 });
let t='';
for (let i=0;i<12;i++){ await p.waitForTimeout(3000); t=await p.evaluate(()=>document.body.innerText||''); if(/Create Certificate/i.test(t)) break; }
await p.locator('button').filter({ hasText: /Create Certificate/ }).first().click({ timeout: 20000 });
console.log('已打开创建表单');
await p.waitForTimeout(4000);
// 确认默认配置（RSA / *.urbradar.com + urbradar.com / 15 years），点 Create
await p.locator('button').filter({ hasText: /^Create$/ }).last().click({ timeout: 20000 });
console.log('已点 Create');
let html='';
for (let i=0;i<12;i++){
  await p.waitForTimeout(3000);
  html = await p.evaluate(()=>document.body.innerHTML||'');
  if (/BEGIN CERTIFICATE/.test(html)) { console.log('✓ 证书已生成（第 '+(i+1)+' 轮）'); break; }
  if (i===11) console.log('✗ 12 轮未出现 PEM');
}
const pem = await p.evaluate(()=>{
  const t=document.body.innerText||'';
  const c=t.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/);
  const k=t.match(/-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/);
  return { cert: c?c[0]:null, key: k?k[0]:null };
});
console.log('证书:', pem.cert ? pem.cert.length+' 字符' : '未捕获', '｜ 私钥:', pem.key ? pem.key.length+' 字符' : '未捕获');
if (pem.cert && pem.key) {
  const fs = await import('node:fs');
  fs.writeFileSync('C:/Users/Public/cf-origin.crt', pem.cert + '\n');
  fs.writeFileSync('C:/Users/Public/cf-origin.key', pem.key + '\n');
  console.log('✓ 已保存 C:/Users/Public/cf-origin.crt / cf-origin.key');
}
await p.screenshot({ path: '.verify/cf-origin-done.png' });
await b.close().catch(()=>{});
