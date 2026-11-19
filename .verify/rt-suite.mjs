import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://urbradar.com';
const b = await chromium.launch({
  executablePath: C, headless: true,
  args: ['--no-sandbox', '--disable-quic', '--disable-ipv6', '--host-resolver-rules=MAP urbradar.com 8.218.78.55'],
});
const p = await b.newContext({ viewport: { width: 430, height: 932 } }).then((c) => c.newPage());
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.goto(BASE + '/index.html', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(9000);

async function testDomain(name, topic, payloadExpr, checkExpr) {
  const t0 = Date.now();
  await p.evaluate(({ topic, payloadExpr }) => {
    // eslint-disable-next-line no-new-func
    const payload = new Function('return ' + payloadExpr)();
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws');
    ws.onopen = () => {
      ws.send(JSON.stringify({ subscribe: '@' + topic }));
      setTimeout(() => ws.send(JSON.stringify({ publishTopic: '@' + topic, rev: Date.now(), by: 'sim', payload })), 150);
    };
  }, { topic, payloadExpr });
  for (let i = 0; i < 120; i++) {
    await p.waitForTimeout(20);
    const ok = await p.evaluate((expr) => {
      try { return new Function('return ' + expr)(); } catch { return false; }
    }, checkExpr);
    if (ok) return { name, ms: Date.now() - t0, ok: true };
  }
  return { name, ms: null, ok: false };
}

const results = [];

results.push(await testDomain(
  '菜品改价', 'menu',
  `(function(){var d=JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]');if(d[0]){d[0]=Object.assign({},d[0],{price:321});}return {dishes:d};})()`,
  `JSON.parse(localStorage.getItem('obsidian_truck_dishes')||'[]').some(function(x){return x.price===321;})`,
));

results.push(await testDomain(
  '优惠券', 'marketing',
  `({coupons:[{id:'c-test',name:'自动化测试券',value:9,minSpend:0,validDays:7,stock:99,claimed:0,status:'active'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_merchant_coupons')||'[]').some(function(x){return x.id==='c-test';})`,
));

results.push(await testDomain(
  '库存', 'inventory',
  `({stock:[{id:'s-test',name:'自动化测试物料',stock:42,unit:'份'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_inventory_stock')||'[]').some(function(x){return x.id==='s-test';})`,
));

results.push(await testDomain(
  '会员储值', 'members',
  `({members:[{id:'m-test',name:'自动化测试会员',phone:'13800000000',balance:888}]})`,
  `JSON.parse(localStorage.getItem('obsidian_members_crm')||'[]').some(function(x){return x.id==='m-test';})`,
));


results.push(await testDomain(
  '损耗记录', 'inventory',
  `({loss:[{id:'l-test',itemName:'自动化损耗',qty:1}]})`,
  `JSON.parse(localStorage.getItem('obsidian_loss_records')||'[]').some(function(x){return x.id==='l-test';})`,
));
results.push(await testDomain(
  '出肉核算', 'inventory',
  `({processingLoss:[{id:'p-test',materialName:'自动化出肉'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_processing_loss_records')||'[]').some(function(x){return x.id==='p-test';})`,
));
results.push(await testDomain(
  '交班记录', 'shifts',
  `({shifts:[{id:'sh-test',shiftNo:'SH-TEST'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_shift_records')||'[]').some(function(x){return x.id==='sh-test';})`,
));
results.push(await testDomain(
  '挂账订单', 'shifts',
  `({heldOrders:[{id:'h-test',orderNo:'HLD-TEST'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_merchant_held_orders')||'[]').some(function(x){return x.id==='h-test';})`,
));
results.push(await testDomain(
  '支付规则', 'payment',
  `({rules:{id:'pr-test',cashEnabled:true}})`,
  `String(localStorage.getItem('obsidian_payment_rules')||'').indexOf('pr-test')>=0`,
));
results.push(await testDomain(
  '参数规范', 'sku',
  `({params:[{id:'sku-test',name:'自动化参数'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_sku_params')||'[]').some(function(x){return x.id==='sku-test';})`,
));
results.push(await testDomain(
  '员工名册', 'members',
  `({staff:[{id:'st-test',name:'自动化员工'}]})`,
  `JSON.parse(localStorage.getItem('obsidian_staff_members')||'[]').some(function(x){return x.id==='st-test';})`,
));
results.push(await testDomain(
  '打印基线', 'printer',
  `({baseline:['AUTOTEST-001']})`,
  `String(localStorage.getItem('obsidian_autoprint_watcher_baseline_v1')||'').indexOf('AUTOTEST-001')>=0`,
));

console.log('=== 十域自动化测试 ===');
for (const r of results) {
  console.log('  ' + (r.ok ? '✓' : '✗') + ' ' + r.name.padEnd(8) + ' ' + (r.ok ? r.ms + ' ms' : '未落地'));
}
const pass = results.filter((r) => r.ok).length;
console.log('通过 ' + pass + '/' + results.length);
console.log('pageerror: ' + errs.length);
errs.slice(0, 3).forEach((e) => console.log('  ' + e));
await b.close();
process.exit(pass === results.length ? 0 : 1);
