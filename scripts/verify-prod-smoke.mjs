/**
 * 生产冒烟：发版后线上必须满足的硬条件（2026-11-20）
 *
 * 与 dev 回归的区别：这里跑的是**真实生产产物**，且 `http://8.218.78.55/` 的
 * endpoint 与页面同源 → 云请求不需要任何代理，走的就是用户那条路。
 *
 * 断言：
 *   ① 线上构建版本与本次部署一致
 *   ② 首屏无 JS 报错
 *   ③ 版本清理确实执行过，且审计里**没有**菜品/经营数据键被清
 *   ④ 菜单成功拉取并落盘（不是空表）
 *   ⑤ 沽清通道诊断可读（pending 不为异常大）
 *
 * 用法：node scripts/verify-prod-smoke.mjs [expectVersion]
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const URL = 'http://8.218.78.55/';
const EXPECT = process.argv[2] || '';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
const failedReqs = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('requestfailed', (r) => {
  const u = r.url();
  // 本机打印桥（收银电脑 127.0.0.1:17778）在无打印机的环境必然离线，
  // 这是应用刻意探测并降级的分支，不算线上故障。
  if (u.includes('127.0.0.1:17778') || u.includes('localhost:17778')) return;
  /**
   * 【2026-11-21】ERR_ABORTED 不是故障：图片/分片在页面导航、视口外懒加载被浏览器
   * 主动取消时都会抛这个错。实测同一张图直接 curl 返回 200，只是被取消过一次。
   * 真正的故障是 ERR_CONNECTION_*、ERR_FAILED、404/500 这类有服务端语义的失败。
   */
  const reason = (r.failure() && r.failure().errorText) || '';
  if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(reason)) return;
  failedReqs.push(`${r.method()} ${u.slice(0, 90)} (${reason || 'unknown'})`);
});

const resp = await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(12000);

const r = await page.evaluate(() => {
  const read = (k, d) => {
    try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; }
  };
  const dishes = read('obsidian_truck_dishes', []);
  const audit = read('URBAN_RADAR_VERSION_PURGE_AUDIT', {});
  const pending = read('obsidian_dish_availability_pending', {});
  const purgedKeys = Array.isArray(audit.purgedStorageKeys) ? audit.purgedStorageKeys : [];
  return {
    buildVersion: localStorage.getItem('URBAN_RADAR_ACTIVE_BUILD_VERSION'),
    dishCount: Array.isArray(dishes) ? dishes.length : -1,
    auditVersion: audit.newVersion || '',
    purgedCount: audit.purgedStorageKeysCount ?? -1,
    purgedKeysSample: purgedKeys.slice(0, 12),
    dishKeysPurged: purgedKeys.filter((k) => k === 'obsidian_truck_dishes' || String(k).startsWith('obsidian_dish_')),
    businessKeysPurged: purgedKeys.filter((k) =>
      ['obsidian_cart_backup', 'obsidian_sold_out_map', 'obsidian_inventory_stock', 'obsidian_merchant_held_orders'].includes(k)
    ),
    pendingCount: Object.keys(pending || {}).length,
    bodyHasMenuText: document.body.innerText.replace(/\s+/g, '').length > 200
  };
});

// 线上 bundle 里必须能找到本次构建指纹
const html = await (await fetch(URL)).text();
const entry = (html.match(/assets\/index-[A-Za-z0-9_-]+\.js/) || [])[0] || '';
const js = entry ? await (await fetch(URL + entry)).text() : '';

const checks = [
  ['首屏 HTTP 200', resp?.status() === 200, `status=${resp?.status()}`],
  ['入口 bundle 可下载', !!entry && js.length > 1000, entry],
  ['线上构建版本与部署一致', !!EXPECT && r.buildVersion === EXPECT, `expect=${EXPECT} actual=${r.buildVersion ?? 'n/a'}`],
  ['页面渲染出内容', r.bodyHasMenuText === true, ''],
  /**
   * 【2026-11-21】首次访问（本地无版本记录）不再执行全量清理，因此也不写清理台账 ——
   * 这是刻意行为：新用户冷启动不该白清一遍并拖慢首屏。此处的契约改为：
   * ① 必须写下当前构建版本戳（否则下次真升级时不会触发清理）
   * ② 若存在台账（本机曾升级过），台账版本应与当前版本一致
   */
  ['版本戳已写入（升级可感知）', !!r.buildVersion, `stamp=${r.buildVersion || '(missing)'}`],
  ['清理台账一致或首次访问', r.purgedCount === -1 || r.auditVersion === r.buildVersion, `count=${r.purgedCount} v=${r.auditVersion}`],
  ['清理未触碰菜品键', r.dishKeysPurged.length === 0, JSON.stringify(r.dishKeysPurged)],
  ['清理未触碰经营数据键', r.businessKeysPurged.length === 0, JSON.stringify(r.businessKeysPurged)],
  ['菜单已落盘（非空表）', r.dishCount > 0, `dishes=${r.dishCount}`],
  ['沽清通道无异常积压', r.pendingCount <= 5, `pending=${r.pendingCount}`],
  ['无 JS 报错', errors.length === 0, errors.slice(0, 2).join(' | ')],
  ['无失败请求', failedReqs.length === 0, failedReqs.slice(0, 2).join(' | ')]
];

let ok = true;
for (const [name, pass, extra] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `  ← ${extra}`}`);
  if (!pass) ok = false;
}
console.log('\n实测：', JSON.stringify(r));

await browser.close();
process.exit(ok ? 0 : 1);
