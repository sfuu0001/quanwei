import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 15000 });
const p = (b.contexts()[0]).pages().find(x=>x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(20000);
const html = await p.evaluate(()=>document.body.innerHTML||'');
const decode = (s) => s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#39;/g,"'").replace(/&quot;/g,'"');
const h = decode(html);
const cert = h.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/);
const key = h.match(/-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/);
console.log('证书匹配:', cert? '✓ '+cert[0].length+' 字符' : '✗');
console.log('私钥匹配:', key? '✓ '+key[0].length+' 字符' : '✗');
if (cert && key) {
  const fs = await import('node:fs');
  const clean = (s) => s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\r/g,'').replace(/\n{2,}/g,'\n');
  fs.writeFileSync('C:/Users/Public/cf-origin.crt', clean(cert[0]) + '\n');
  fs.writeFileSync('C:/Users/Public/cf-origin.key', clean(key[0]) + '\n');
  console.log('✓ 已写入 C:/Users/Public/cf-origin.crt / cf-origin.key');
  const c2 = fs.readFileSync('C:/Users/Public/cf-origin.crt','utf8');
  console.log('crt 头部校验:', c2.slice(0, 30));
  console.log('crt 尾部校验:', c2.slice(-40).trim());
} else {
  // 找一下页面结构线索
  const t = await p.evaluate(()=>document.body.innerText||'');
  console.log('页面文本片段:', t.slice(0, 400));
}
await b.close().catch(()=>{});
