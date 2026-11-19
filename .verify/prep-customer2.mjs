import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const all = JSON.parse(fs.readFileSync('.verify/cloud-as-dishes.json','utf8'));
const base = all.find(d=>d.id==='dish-1') || all[0];
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox','--disable-quic','--disable-ipv6']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));

async function openDetail(selectable){
  const one = [{...base, preparationMode:'quick_prefab', preparationSelectable:selectable, available:true}];
  await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
  await p.evaluate((d)=>{ localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d)); localStorage.removeItem('obsidian_dish_availability_overrides'); }, one);
  await p.goto('http://127.0.0.1:4174/index.html',{waitUntil:'load',timeout:90000});
  await p.waitForTimeout(8000);
  const clicked = await p.evaluate(()=>{
    const arts=[...document.querySelectorAll('article')];
    if(arts.length){ arts[0].click(); return 'article'; }
    const t=[...document.querySelectorAll('button')].find(x=>/加入购物车|立即购买/.test(x.innerText||''));
    if(t){return 'already';}
    const name=[...document.querySelectorAll('h3,h2,div,span')].find(x=>(x.innerText||'').trim()===arguments?.name);
    return null;
  });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(()=>{
    const t=document.body.innerText||'';
    return {详情:/加入购物车|立即购买/.test(t), 出餐方式:t.includes('出餐方式'), 新鲜现制:t.includes('新鲜现制'), 快速预制:t.includes('快速预制')};
  });
  return {clicked, ...r};
}
const on = await openDetail(true);
console.log('【开放自选】', JSON.stringify(on));
await p.screenshot({path:'.verify/prep-cust-on.png'});
const off = await openDetail(false);
console.log('【关闭自选】', JSON.stringify(off));
await p.screenshot({path:'.verify/prep-cust-off.png'});
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await b.close();
