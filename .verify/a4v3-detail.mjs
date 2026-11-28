import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ executablePath: 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,120)));
const dishes = [1,2,3,4,5,6,7].map(i => ({
  id:`dish-a4v3-0${i}`, name:['红烧牛肉面','海鲜面','牛杂面','肉丝拌川','大排面','鸭腿面','雪花冰皮煎饺'][i-1],
  enName:'', description:['大块牛腩，红烧浓汤','鲜虾蛤蜊，海味清汤','牛杂浓汤，酱香入味','干拌，肉丝韭黄','卤大排，浓酱香','卤鸭腿，酱香骨汤','冰花脆底，黑猪鲜肉'][i-1],
  price:[18,16,15,12,10,10,1][i-1], category:i===7?'snacks':'noodles', orderType:'both', typeTag:'堂食/外卖',
  badgeText:`TOP${i}`, prepTime:'约8m', imageUrl:`/img/a4v3-dish-0${i}.webp`, available:true,
  truckIds:['truck-01'], pool:'store', ownerTruckId:'truck-01', customTags:['x','y',`TOP${i}`],
  ingredients:['碱水手擀面','上海青菜','香辣红油','牛肋肉','古法酱油','板椒卤汤'].map((n,j)=>({id:`dish-a4v3-0${i}-ing-${j+1}`,name:n,dosageGrams:'',brand:'',origin:'',productionDate:'',shelfLife:'',freezerLocation:'',barcode:''}))
}));
await p.addInitScript((d) => { try { localStorage.setItem('obsidian_truck_dishes', JSON.stringify(d)); } catch {} }, dishes);
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);
const el = p.locator('text=红烧牛肉面').first();
await el.evaluate(n=>n.scrollIntoView({block:'center'}));
const bb=await el.boundingBox();
await p.mouse.click(bb.x+60, bb.y+20);
await p.waitForTimeout(1400);
const detail = await p.evaluate(()=>{
  const root=document.querySelector('.dish-spec-sheet-v2'); if(!root) return 'NO-SHEET';
  return { title:root.innerText.includes('红烧牛肉面'), top:root.innerText.includes('TOP1'),
    subtitle:root.innerText.includes('大块牛腩，红烧浓汤'),
    ingCards:root.querySelectorAll('.ing-card').length,
    names:[...root.querySelectorAll('.ing-card img')].map(i=>i.getAttribute('alt')),
    broken:[...root.querySelectorAll('img')].filter(i=>!i.complete||i.naturalWidth===0).length };
});
console.log('详情 '+JSON.stringify(detail));
await p.evaluate(()=>document.getElementById('portion-ingredients-section')?.scrollIntoView({block:'start'}));
await p.waitForTimeout(400);
await p.screenshot({path:'.verify/a4v3-detail-ing.png'});
console.log('JS错误 '+(errs.length?JSON.stringify(errs.slice(0,2)):'无'));
await b.close();
