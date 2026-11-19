import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,150)));

// 注入商家登录态
await p.addInitScript(()=>{
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({
    isLoggedIn:true, phone:'13800000000', name:'测试店长', role:'owner',
    staffId:'staff-test', truckId:'truck-default', loginAt:Date.now(), tier:'MERCHANT'
  }));
});

await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(8000);
const roleTxt = await p.evaluate(()=>{ const m=document.body.innerText.match(/当前[:：]\s*[^\n]+/); return m?m[0]:'?'; });
console.log('角色提示:', roleTxt);
const btn = p.locator('[title="一键全沽清"]');
console.log('一键全沽清 按钮数:', await btn.count());
const soldBefore = await p.evaluate(()=>({soldOut:(document.body.innerText.match(/已沽清/g)||[]).length, rows:document.querySelectorAll('tr').length}));
console.log('点击前: 页面「已沽清」出现', soldBefore.soldOut, '次');
if (await btn.count()){
  await btn.first().click({force:true});
  await p.waitForTimeout(3000);
  const t = await p.evaluate(()=>document.body.innerText);
  const toast = (t.match(/已一键将[^\n]*沽清[^\n]*/)||['(未捕获到 toast)'])[0];
  const soldAfter = (t.match(/已沽清/g)||[]).length;
  const ls = await p.evaluate(()=>{
    const a=JSON.parse(localStorage.getItem('obsidian_dish_availability_overrides')||'{}');
    const c=JSON.parse(localStorage.getItem('obsidian_dish_channel_overrides')||'{}');
    const d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');
    return {availKeys:Object.keys(a).length, availFalse:Object.values(a).filter(v=>v===false).length,
            chKeys:Object.keys(c).length, dishUnavailable:d.filter(x=>x.available===false).length, dishTotal:d.length};
  });
  console.log('Toast 文案:', toast);
  console.log('点击后: 页面「已沽清」出现', soldAfter, '次');
  console.log('localStorage:', JSON.stringify(ls));
}
console.log('pageerror:', errs.length); errs.slice(0,3).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/soldout-merchant.png'});
await b.close();
