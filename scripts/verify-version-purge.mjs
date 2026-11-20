/**
 * 回归验证：版本升级清理不得误伤菜品经营数据
 *
 * 事故背景（2026-11-20）：versionPurgeGateway 的“超大内联资源”判定曾对任意键生效——
 * 值 > 50KB 且出现过 base64 就整键删除。菜单 JSON 携带内联图片时必然破 50KB，
 * 于是每次发版（构建指纹变化 → 触发清理）菜单都被删，重载后从云端重拉，
 * 云端 dishToRow 又不承接 available → 商家沽清与当前在售菜品全部回退。
 *
 * 本脚本断言四件事：
 *   1. 72KB 含内联图片的菜单在版本清理后仍然存在，条数不变
 *   2. 已沽清菜品（available=false）在清理+重载后依旧是沽清
 *   3. 文件/缓存命名空间下的超大内联资源仍被正常清理（不放松原有清理能力）
 *   4. 清理审计计数正常写入
 *
 * 用法：node scripts/verify-version-purge.mjs [baseUrl]
 * 前置：本地已起 dev/preview 服务（默认 http://127.0.0.1:3000）
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(8000);

await page.evaluate(() => {
  const dishes = [];
  for (let i = 1; i <= 141; i++) {
    dishes.push({
      id: 'dish-' + i,
      name: '菜品' + i,
      price: 20 + i,
      available: i % 7 !== 0,
      image: 'data:image/png;base64,' + 'A'.repeat(400),
      description: '压测描述'
    });
  }
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify(dishes));
  localStorage.setItem('obsidian_dish_availability_overrides', JSON.stringify({ 'dish-3': false, 'dish-5': false }));
  // 【2026-11-20】本地独有经营数据（无云端副本）：发版清理必须保留
  localStorage.setItem('obsidian_cart_backup', JSON.stringify([{ id: 'dish-1', name: '未下完的单', quantity: 2 }]));
  localStorage.setItem('obsidian_sold_out_map', JSON.stringify({ '炭烤五花': true }));
  localStorage.setItem('obsidian_inventory_stock', JSON.stringify([{ sku: 'SKU-1', qty: 12 }]));
  localStorage.setItem('obsidian_merchant_held_orders', JSON.stringify([{ id: 'held-1' }]));
  // 反向用例：文件缓存命名空间下的超大内联资源，应当照旧被清理
  localStorage.setItem('obsidian_file_tmp_upload', 'data:image/png;base64,' + 'B'.repeat(60000));
  // 制造一次“版本跨代”，触发 checkAndExecuteVersionPurge
  localStorage.setItem('URBAN_RADAR_ACTIVE_BUILD_VERSION', 'v0.0.1-OLD');
});

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(9000);

const r = await page.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const pick = (id) => list.find((x) => x.id === id);
  let audit = {};
  try { audit = JSON.parse(localStorage.getItem('URBAN_RADAR_VERSION_PURGE_AUDIT') || '{}'); } catch {}
  return {
    dishCount: list.length,
    dish3: pick('dish-3')?.available,
    dish5: pick('dish-5')?.available,
    dish1: pick('dish-1')?.available,
    fileCachePurged: localStorage.getItem('obsidian_file_tmp_upload') === null,
    purgedKeys: audit.purgedStorageKeysCount ?? -1,
    auditKeyList: Array.isArray(audit.purgedStorageKeys),
    cartKept: (() => {
      try { return (JSON.parse(localStorage.getItem('obsidian_cart_backup') || '[]') || []).length === 1; }
      catch { return false; }
    })(),
    soldOutMapKept: (() => {
      try { return JSON.parse(localStorage.getItem('obsidian_sold_out_map') || '{}')['炭烤五花'] === true; }
      catch { return false; }
    })(),
    inventoryKept: localStorage.getItem('obsidian_inventory_stock') !== null,
    heldOrdersKept: localStorage.getItem('obsidian_merchant_held_orders') !== null
  };
});

const checks = [
  ['菜单未被版本清理删除（141 条）', r.dishCount === 141],
  ['沽清状态 dish-3 保持 false', r.dish3 === false],
  ['沽清状态 dish-5 保持 false', r.dish5 === false],
  ['在售菜品 dish-1 保持 true', r.dish1 === true],
  ['购物车草稿发版后保留', r.cartKept === true],
  ['盘点沽清映射发版后保留', r.soldOutMapKept === true],
  ['库存快照发版后保留', r.inventoryKept === true],
  ['挂单记录发版后保留', r.heldOrdersKept === true],
  ['缓存类超大内联资源仍被清理', r.fileCachePurged === true],
  ['清理审计已写入', typeof r.purgedKeys === 'number' && r.purgedKeys >= 0],
  ['审计记录具体键名', r.auditKeyList === true],
  ['无运行时报错', errors.length === 0]
];

/* ---- 第二段：手动「本地强刷」必须按用户意图清空菜品域（回到云端权威）---- */
await page.evaluate(() => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([{ id: 'dish-1', name: '压测菜', price: 1, available: false }]));
  localStorage.setItem('obsidian_dish_availability_overrides', JSON.stringify({ 'dish-1': false }));
  localStorage.setItem('obsidian_truck_info', JSON.stringify({ id: 'keep-me' }));
});
await page.evaluate(async () => {
  const mod = await import('/src/utils/versionPurgeGateway.ts');
  void mod.manualForceCloudPurgeAndReload();
});
await page.waitForTimeout(9000);

const manual = await page.evaluate(() => ({
  overridesCleared: localStorage.getItem('obsidian_dish_availability_overrides') === null,
  dishesCleared: (() => {
    try { return (JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]') || []).length === 0; }
    catch { return false; }
  })(),
  whitelistKept: localStorage.getItem('obsidian_truck_info') !== null,
  versionStamped: !!localStorage.getItem('URBAN_RADAR_ACTIVE_BUILD_VERSION'),
  cartCleared: localStorage.getItem('obsidian_cart_backup') === null,
  soldOutMapCleared: localStorage.getItem('obsidian_sold_out_map') === null
}));

checks.push(
  ['手动强刷清空沽清覆盖层', manual.overridesCleared === true],
  ['手动强刷清空本地菜单', manual.dishesCleared === true],
  ['手动强刷清空购物车草稿（回到云端权威）', manual.cartCleared === true],
  ['手动强刷清空盘点沽清', manual.soldOutMapCleared === true],
  ['手动强刷保留白名单配置', manual.whitelistKept === true],
  ['手动强刷后版本戳已更新', manual.versionStamped === true]
);

let ok = true;
for (const [name, pass] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}`);
  if (!pass) ok = false;
}
console.log('\n实测数据：', JSON.stringify(r));
if (errors.length) console.log('运行时错误：', errors.slice(0, 3));

await browser.close();
process.exit(ok ? 0 : 1);
