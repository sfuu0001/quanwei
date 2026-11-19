import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const dishes = await p.evaluate(()=>{
  const raw = localStorage.getItem('obsidian_truck_dishes');
  return raw ? JSON.parse(raw) : null;
});
console.log('本地菜品数:', dishes ? dishes.length : 'null');
if (dishes) {
  fs.writeFileSync('.verify/local-dishes.json', JSON.stringify(dishes, null, 0));
  console.log('已导出 .verify/local-dishes.json');
  const avail = dishes.filter(d=>d.available!==false).length;
  console.log('在售:', avail, '｜ 沽清:', dishes.length-avail);
  console.log('样例:', JSON.stringify({id:dishes[0].id,name:dishes[0].name,category:dishes[0].category,price:dishes[0].price}).slice(0,160));
}
await b.close();
