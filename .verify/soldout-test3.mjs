import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const SESSION={isLoggedIn:true,phone:'13800000000',staffId:'staff-test',staffNo:'ST-9001',
  name:'测试店长',role:'manager',roleTitle:'店长',permissions:['all'],
  hardwareHash:'h-test',deviceFingerprint:'CF-test',
  deviceDetails:{physicalResolution:'1920x1080',gpuRenderer:'test',cpuCores:8,audioDspHash:'a',canvasHash:'c'},
  loginAt:new Date().toISOString()};
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1500,height:950}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
await p.addInitScript(s=>{
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
  localStorage.setItem('obsidian_user_role','merchant');
}, SESSION);
await p.goto('http://127.0.0.1:4174/?role=merchant&merchantTab=menu',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(9000);
const st=await p.evaluate(()=>({
  renderErr: /Render Error|渲染异常/.test(document.body.innerText),
  hasMenu: /沽清/.test(document.body.innerText),
  btnTitles: [...document.querySelectorAll('[title]')].map(e=>e.getAttribute('title')).filter(t=>/沽清|售罄|上架/.test(t||'')),
}));
console.log('渲染异常:', st.renderErr, '｜ 页面含"沽清":', st.hasMenu);
console.log('沽清相关按钮:', JSON.stringify(st.btnTitles));
console.log('pageerror:', errs.length); errs.slice(0,2).forEach(e=>console.log('  '+e));
await p.screenshot({path:'.verify/merchant-try.png'});
await b.close();
