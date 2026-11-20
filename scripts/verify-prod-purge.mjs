/**
 * 生产验证：老版本设备升级到本版时，经营数据必须存活（2026-11-20）
 *
 * 为什么不能直接用 dev 的 verify-version-purge.mjs 打生产：
 *   ① 它靠 `import('/src/utils/...')` 直调模块，生产没有 /src；
 *   ② 生产云端可达，重载后菜单会被 pullDishes 的 22 条云端数据覆盖，
 *      「菜单条数」在生产上无法区分「被清理」还是「被云端覆盖」。
 *
 * 因此改用**不受云端覆盖影响的判据**：
 *   · 审计里的 purgedStorageKeys 是否出现菜品/经营数据键（最直接）
 *   · 沽清覆盖层、购物车草稿、盘点沽清、库存快照是否仍在
 *
 * 用法：node scripts/verify-prod-purge.mjs [baseUrl]
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://8.218.78.55/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(10000);

// 模拟一台「上个版本用过来的商家设备」：菜单带内联图（>50KB）+ 已沽清 + 草稿/盘点数据 + 旧版本戳
const seeded = await page.evaluate(() => {
  const dishes = [];
  for (let i = 1; i <= 141; i++) {
    dishes.push({
      id: 'dish-' + i,
      name: '老版本菜' + i,
      price: 20 + i,
      available: i % 7 !== 0,
      description: '老版本设备遗留菜单',
      imageUrl: 'data:image/jpeg;base64,' + 'A'.repeat(520) // 141×520 ≈ 73KB，必然破 50KB 阈值
    });
  }
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify(dishes));
  localStorage.setItem('obsidian_dish_availability_overrides', JSON.stringify({ 'dish-3': false, 'dish-5': false }));
  localStorage.setItem('obsidian_cart_backup', JSON.stringify([{ id: 'dish-1', quantity: 2 }]));
  localStorage.setItem('obsidian_sold_out_map', JSON.stringify({ 炭烤五花: true }));
  localStorage.setItem('obsidian_inventory_stock', JSON.stringify([{ sku: 'SKU-1', qty: 12 }]));
  localStorage.setItem('obsidian_merchant_held_orders', JSON.stringify([{ id: 'held-1' }]));
  const menuBytes = localStorage.getItem('obsidian_truck_dishes').length;
  localStorage.setItem('URBAN_RADAR_ACTIVE_BUILD_VERSION', 'v0.0.1-OLD');
  return { menuBytes };
});

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(12000);

const r = await page.evaluate(() => {
  const read = (k, d) => {
    try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; }
  };
  const audit = read('URBAN_RADAR_VERSION_PURGE_AUDIT', {});
  const keys = Array.isArray(audit.purgedStorageKeys) ? audit.purgedStorageKeys.map(String) : [];
  const ov = read('obsidian_dish_availability_overrides', {});
  return {
    oldVersionSeen: audit.oldVersion,
    newVersion: audit.newVersion,
    purgedCount: audit.purgedStorageKeysCount ?? -1,
    purgedKeys: keys,
    dishDomainPurged: keys.filter((k) => k === 'obsidian_truck_dishes' || k.startsWith('obsidian_dish_')),
    businessPurged: keys.filter((k) =>
      ['obsidian_cart_backup', 'obsidian_sold_out_map', 'obsidian_inventory_stock', 'obsidian_merchant_held_orders'].includes(k)
    ),
    overridesKept: ov['dish-3'] === false && ov['dish-5'] === false,
    cartKept: Array.isArray(read('obsidian_cart_backup', null)),
    soldOutMapKept: read('obsidian_sold_out_map', {})['炭烤五花'] === true,
    inventoryKept: read('obsidian_inventory_stock', null) !== null,
    heldKept: read('obsidian_merchant_held_orders', null) !== null,
    versionStamped: localStorage.getItem('URBAN_RADAR_ACTIVE_BUILD_VERSION')
  };
});

const checks = [
  ['模拟菜单体积确已破 50KB 阈值', seeded.menuBytes > 50000, `${(seeded.menuBytes / 1024).toFixed(1)}KB`],
  ['升级被正确识别（oldVersion 为旧戳）', r.oldVersionSeen === 'v0.0.1-OLD', String(r.oldVersionSeen)],
  ['清理确实执行过', r.purgedCount > 0, `count=${r.purgedCount} keys=${JSON.stringify(r.purgedKeys.slice(0, 6))}`],
  ['菜品域未被清理', r.dishDomainPurged.length === 0, JSON.stringify(r.dishDomainPurged)],
  ['经营数据未被清理', r.businessPurged.length === 0, JSON.stringify(r.businessPurged)],
  ['沽清覆盖层保留', r.overridesKept === true, ''],
  ['购物车草稿保留', r.cartKept === true, ''],
  ['盘点沽清保留', r.soldOutMapKept === true, ''],
  ['库存快照保留', r.inventoryKept === true, ''],
  ['挂单保留', r.heldKept === true, ''],
  ['版本戳已更新到当前构建', r.versionStamped === r.newVersion && !!r.newVersion, `${r.versionStamped}`],
  ['无 JS 报错', errors.length === 0, errors.slice(0, 2).join(' | ')]
];

let ok = true;
for (const [name, pass, extra] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `  ← ${extra}`}`);
  if (!pass) ok = false;
}
console.log('\n实测：', JSON.stringify(r));

await browser.close();
process.exit(ok ? 0 : 1);
