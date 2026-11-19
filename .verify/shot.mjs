import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C='C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b=await chromium.launch({executablePath:C,headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:Number(process.env.VW||1440),height:Number(process.env.VH||900)}})).newPage();
await p.goto(process.argv[2]||'http://127.0.0.1:4174/',{waitUntil:'load',timeout:90000});
await p.waitForTimeout(3500);
await p.screenshot({path:process.argv[3]||'.verify/desktop.png'});
console.log('ok');
await b.close();
