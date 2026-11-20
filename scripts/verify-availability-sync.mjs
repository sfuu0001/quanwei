/**
 * 回归验证：沽清云端通道的「校验 / 重试 / 对账」（2026-11-20）
 *
 * 背景缺陷：
 *   1. 原 PATCH 是 fire-and-forget —— `void update(...).eq('id', id)`，错误吞掉；
 *   2. PostgREST 对**不存在的 id** 执行 PATCH 返回 HTTP 200 + `[]`，
 *      与成功在形状上无法区分 → 新菜未上行时沽清「静默成功」，换设备即回退；
 *   3. 失败无重试、无对账，只能等商家下次再点一次。
 *
 * 本脚本用一条**探针菜**（`__probe_avail__`）打通全链路，不触碰任何真实菜品：
 *   ① 本地覆盖层与云端不一致时，对账能把差异回推云端（读回验证）
 *   ② 推送成功后 pending 队列被清空
 *   ③ 云端不存在的菜，PATCH 被识别为 ROW_NOT_FOUND 而不是「成功」，意图留在 pending 里
 *
 * 用法：node scripts/verify-availability-sync.mjs [baseUrl]
 * 前置：dev 服务已启动（默认 http://127.0.0.1:3000/）
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:3000/';
const API = 'http://8.218.78.55/.cloud/database/rest/dishes';
const KEY = 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f';
const PROBE = '__probe_avail__';
const MISSING = '__probe_missing_dish__';

const H = { 'x-wb-webapp-access-key': KEY, 'Content-Type': 'application/json' };

async function cloudGet(id) {
  const res = await fetch(`${API}?select=id,available&id=eq.${encodeURIComponent(id)}`, { headers: H });
  return res.ok ? res.json() : [];
}
async function cloudUpsert(row) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { ...H, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify([row])
  });
  if (!res.ok) throw new Error(`upsert failed ${res.status}: ${await res.text()}`);
}
async function cloudDelete(id) {
  await fetch(`${API}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: H });
}

const checks = [];
function check(name, pass, extra) {
  checks.push([name, pass, extra]);
}

// —— 前置：确保探针菜存在且在售，清掉可能残留的失踪探针 ——
await cloudDelete(PROBE);
await cloudUpsert({ id: PROBE, name: '探针菜', category: 'mains', price: 1, order_type: 'both', available: true, payload: {} });

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
const page = await ctx.newPage();

/**
 * dev 环境（http://127.0.0.1:3000）访问云 API 属跨源，Caddy 对 OPTIONS 预检一律 403，
 * 浏览器会拦下所有请求（生产是 https 同源，不存在此问题）。
 * 这里用路由代理把请求转发出去，绕开 CORS —— 被测代码与云端 API 仍是真实的。
 */
await page.route('http://8.218.78.55/**', async (route) => {
  const req = route.request();
  try {
    const res = await fetch(req.url(), {
      method: req.method(),
      headers: req.headers(),
      body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData() ?? undefined
    });
    const body = await res.text();
    await route.fulfill({
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') || 'application/json' },
      body
    });
  } catch (e) {
    await route.abort();
  }
});

const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(9000);

/* ---- ① 真实用户路径：商家点沽清 → 云端收到 ---- */
const toggleResult = await page.evaluate(async (probe) => {
  const mod = await import('/src/utils/dishAvailability.ts');
  mod.setAvailabilityOverride(probe, false); // 内部会写 pending，并在 500ms 后冲队列
  await new Promise((r) => setTimeout(r, 1600));
  return mod.getAvailabilitySyncDiagnostics();
}, PROBE);

const afterToggle = await cloudGet(PROBE);
check('商家点沽清后云端 available=false', afterToggle[0]?.available === false, JSON.stringify(afterToggle));
check('推送成功后 pending 队列清空', toggleResult.pendingCount === 0, `pending=${toggleResult.pendingCount}`);
check('推送成功计数已累加', toggleResult.pushedOk >= 1, `ok=${toggleResult.pushedOk}`);

/* ---- ② 对账：追讨已登记但没送达的意图 ---- */
// 把云端改回在售，模拟「上次推送其实没成功」
await cloudUpsert({ id: PROBE, name: '探针菜', category: 'mains', price: 1, order_type: 'both', available: true, payload: {} });
const reconcileResult = await page.evaluate(async (probe) => {
  const mod = await import('/src/utils/dishAvailability.ts');
  localStorage.setItem('obsidian_dish_availability_overrides', JSON.stringify({ [probe]: false }));
  // 手工登记一条「没送达」的意图（真实场景由 queueCloudAvailabilityPatch 写入）
  localStorage.setItem(
    'obsidian_dish_availability_pending',
    JSON.stringify({ [probe]: { available: false, tries: 3, at: Date.now() } })
  );
  const requeued = mod.reconcileAvailabilityToCloud([{ id: probe, available: true }]);
  await mod.flushPendingAvailabilityPatches({ includeParked: true });
  return { requeued, diag: mod.getAvailabilitySyncDiagnostics() };
}, PROBE);

await page.waitForTimeout(1200);
const afterReconcile = await cloudGet(PROBE);
check('对账追讨到 1 条未送达意图', reconcileResult.requeued === 1, `requeued=${reconcileResult.requeued}`);
check('对账后云端 available=false', afterReconcile[0]?.available === false, JSON.stringify(afterReconcile));
check('追讨成功后 pending 清空', reconcileResult.diag.pendingCount === 0, `pending=${reconcileResult.diag.pendingCount}`);

/* ---- ③ 安全边界：没有待推意图时，绝不拿本地覆盖去覆盖云端 ---- */
// 这是「别的设备刚沽清，本设备旧覆盖层不得把它救活」的防线
await cloudUpsert({ id: PROBE, name: '探针菜', category: 'mains', price: 1, order_type: 'both', available: true, payload: {} });
const noIntentResult = await page.evaluate(async (probe) => {
  const mod = await import('/src/utils/dishAvailability.ts');
  localStorage.setItem('obsidian_dish_availability_overrides', JSON.stringify({ [probe]: false }));
  localStorage.removeItem('obsidian_dish_availability_pending');
  const requeued = mod.reconcileAvailabilityToCloud([{ id: probe, available: true }]);
  await mod.flushPendingAvailabilityPatches({ includeParked: true });
  return { requeued, diag: mod.getAvailabilitySyncDiagnostics() };
}, PROBE);

await page.waitForTimeout(1000);
const afterNoIntent = await cloudGet(PROBE);
check('无待推意图时不回推（requeued=0）', noIntentResult.requeued === 0, `requeued=${noIntentResult.requeued}`);
check('云端保持其它设备的沽清结果（仍 true）', afterNoIntent[0]?.available === true, JSON.stringify(afterNoIntent));
check('差异被计入观察指标', noIntentResult.diag.divergentNotPushed >= 1, `div=${noIntentResult.diag.divergentNotPushed}`);

/* ---- ④ 云端不存在的菜：必须识别为失败并留在 pending ---- */
const missingResult = await page.evaluate(async (missing) => {
  const mod = await import('/src/utils/dishAvailability.ts');
  localStorage.setItem(
    'obsidian_dish_availability_pending',
    JSON.stringify({ [missing]: { available: false, tries: 0, at: Date.now() } })
  );
  await mod.flushPendingAvailabilityPatches({ includeParked: true });
  const diag = mod.getAvailabilitySyncDiagnostics();
  const raw = JSON.parse(localStorage.getItem('obsidian_dish_availability_pending') || '{}');
  return { diag, pendingEntry: raw[missing] || null };
}, MISSING);

check(
  '云端无此菜时被识别为失败（不是静默成功）',
  missingResult.pendingEntry !== null,
  JSON.stringify(missingResult.pendingEntry)
);
check(
  '失败原因记录为 ROW_NOT_FOUND',
  missingResult.pendingEntry?.lastError === 'ROW_NOT_FOUND',
  `err=${missingResult.pendingEntry?.lastError}`
);
check(
  '失败意图留在 pending 队列等待补推',
  missingResult.diag.pendingCount >= 1,
  `pending=${missingResult.diag.pendingCount}`
);
check(
  '失败计数已累加',
  missingResult.diag.pushedFailed >= 1,
  `failed=${missingResult.diag.pushedFailed}`
);

/* ---- ⑤ 补推重试：新菜上行后 pending 应被自动清掉 ---- */
await cloudUpsert({ id: MISSING, name: '补推探针', category: 'mains', price: 1, order_type: 'both', available: true, payload: {} });
const retryResult = await page.evaluate(async () => {
  const mod = await import('/src/utils/dishAvailability.ts');
  await mod.flushPendingAvailabilityPatches({ includeParked: true });
  return mod.getAvailabilitySyncDiagnostics();
});
await page.waitForTimeout(1000);
const afterRetry = await cloudGet(MISSING);
check(
  '菜上行后补推成功并清空 pending',
  retryResult.pendingCount === 0,
  `pending=${retryResult.pendingCount}`
);
check(
  '补推后云端 available=false',
  afterRetry[0]?.available === false,
  JSON.stringify(afterRetry)
);
check('无运行时报错', errors.length === 0);

let ok = true;
for (const [name, pass, extra] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `  ← ${extra}`}`);
  if (!pass) ok = false;
}
if (errors.length) console.log('运行时错误：', errors.slice(0, 3));

await browser.close();
await cloudDelete(PROBE);
await cloudDelete(MISSING);
console.log('\n探针菜已清理。');
process.exit(ok ? 0 : 1);
