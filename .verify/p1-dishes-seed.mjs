// P1 复测 v2：cloud-ok 模式下 dishes 只会被播种一次（不出现二次覆盖）
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = 'http://127.0.0.1:4174/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
const page = await ctx.newPage();

const dishWrites = [];
const errors = [];
// 占位：让 t0 在 goto 之前就被赋值
let t0 = Date.now();

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
};

// 只需一条通配路由，内部按 path 分流，避免后注册的路由覆盖前面的
await page.route('**/.cloud/database/rest/**', async (route) => {
  const req = route.request();
  const method = req.method();
  const url = req.url();
  const table = url.split('/rest/')[1]?.split('?')[0] || '';

  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

  if (method !== 'GET' && table === 'dishes') {
    let rows = 0;
    let first = null;
    let ids = [];
    try {
      const parsed = JSON.parse(req.postData() || '[]');
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      rows = arr.length;
      first = arr[0]?.id ?? null;
      ids = arr.map((x) => x.id);
    } catch { /* ignore */ }
    dishWrites.push({ method, rows, first, ids, t: Date.now() - t0, ua: req.headers()['user-agent'], referer: req.headers()['referer'] });
  }

  if (method === 'GET') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
  return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '' });
});

page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

t0 = Date.now();
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(8000);

console.log('=== dishes 启动期写请求 ===');
dishWrites.forEach((w) => console.log(`  +${w.t}ms  ${w.method} rows=${w.rows} first=${w.first} ua=${w.ua || '?'} referer=${w.referer || '?'}`));
console.log(`pageerror: ${errors.length}`);
errors.slice(0, 3).forEach((e) => console.log('   ! ' + e));

const dupSeed = new Set(dishWrites.flatMap((w) => w.ids || [])).size !== dishWrites.reduce((a, w) => a + w.rows, 0) || dishWrites.length > 3;
const totalRows = dishWrites.reduce((a, w) => a + w.rows, 0);
console.log(`\n=== 写请求 ${dishWrites.length} 次 / 累计 ${totalRows} 行（1 次 127 条会被 SDK 按 50/50/27 分片，属正常）===`);
console.log(`=== 是否重复播种: ${dupSeed ? `是（${dishWrites.length} 次）<<< 缺陷` : '否'} ===`);
await browser.close();
process.exit(dupSeed ? 1 : 0);
