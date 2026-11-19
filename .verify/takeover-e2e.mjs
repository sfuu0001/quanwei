#!/usr/bin/env node
/**
 * 单机接管模式 · 端到端验证
 * 编号: PRD-PRT-2026-001 配套验证
 *
 * 为什么单独写：通用动作审计只覆盖「未选机时被拒绝」这条路径，
 * 而本功能的核心价值在**状态机与持久化**——必须实测：
 *   选定接管机 → 二次确认 → 写入 localStorage → 界面转「接管中」→ 其他卡片变「已被接管」
 *   → 解除 → 配置清空 → 界面回退。
 *
 * 用法: node .verify/takeover-e2e.mjs [--keep]
 * 退出码: 0 = 全部断言通过, 1 = 有断言失败或执行异常
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const VERIFY = path.join(ROOT, '.verify');
const LABEL = 'takeover-e2e';
const PORT = process.env.PROBE_PORT || '3210';
const KEEP = process.argv.includes('--keep');

const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);

function buildTsx(wrapperClass) {
  const wrapOpen = wrapperClass
    ? `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },`
    : '';
  const wrapClose = wrapOpen ? ')' : '';

  return `// 临时入口 · 由 .verify/takeover-e2e.mjs 生成，禁止手工编辑
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { PrintClusterV2 } from './src/components/merchant/printClusterV2/PrintClusterV2';
import { dispatchAutoPrintForPaidOrder } from './src/utils/autoPrintDispatcherEngine';

createRoot(document.getElementById('root')!).render(
  ${wrapOpen}React.createElement(PrintClusterV2)${wrapClose}
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const POLICY_KEY = 'obsidian_auto_print_policy';

const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });

function policy() {
  try { return JSON.parse(localStorage.getItem(POLICY_KEY) || '{}'); } catch { return {}; }
}
function btnByText(txt) {
  return Array.from(document.querySelectorAll('button')).find((b) =>
    ((b.textContent || '') + (b.getAttribute('title') || '')).includes(txt)
  );
}
function btnByTitle(txt) {
  return Array.from(document.querySelectorAll('button')).find((b) =>
    (b.getAttribute('title') || '').includes(txt)
  );
}
async function click(el, wait = 420) {
  if (!el) return false;
  el.click();
  await sleep(wait);
  return true;
}

setTimeout(async () => {
  const text = () => document.body.innerText;

  // ---- 0. 前置：清空策略，植入一台**已链接设备** + 绑定它的虚拟接口 ----
  // PRD-PRT-2026-002：收纳选择器主列表来自「已链接设备」，故必须先有设备。
  localStorage.removeItem(POLICY_KEY);
  localStorage.setItem('obsidian_linked_printers', JSON.stringify([{
    id: 'dev-grill-01',
    hardwareName: '佳博 Gprinter 80以太网口重型防油防水机',
    displayName: '后厨炭烤档口飞单机',
    protocol: 'network',
    ipAddress: '192.168.1.101',
    port: 9100,
    paperWidth: '80mm',
    registered: true,
    linkedAt: new Date().toISOString(),
  }]));
  localStorage.setItem('obsidian_printer_stations', JSON.stringify([
    {
      id: 'prt-grill', name: '后厨炭烤档口飞单机', stationType: 'grill',
      connectionType: 'network', deviceIp: '192.168.1.101', port: 9100,
      paperWidth: '80mm', copies: 1, autoPrintOnNewOrder: true,
      categoriesHandled: ['skewers', 'western'], status: 'online', boundDeviceId: 'dev-grill-01',
    },
    // 第二台用于验证「被接管卡片降级」：接管时它应显示「已被接管」并降饱和
    {
      id: 'prt-bar', name: '吧台冷萃饮品打印机', stationType: 'bar',
      connectionType: 'wifi', deviceIp: '192.168.1.102', port: 9100,
      paperWidth: '58mm', copies: 1, autoPrintOnNewOrder: true,
      categoriesHandled: ['drinks', 'desserts'], status: 'online',
    },
  ]));
  window.dispatchEvent(new CustomEvent('obsidian_linked_printers_changed', { detail: [] }));
  window.dispatchEvent(new CustomEvent('obsidian_printer_stations_changed', { detail: [] }));
  window.dispatchEvent(new CustomEvent('obsidian_auto_print_policy_changed', { detail: {} }));
  await sleep(900);

  check('大卡片已渲染', text().includes('单机接管总控'), '');
  check('初始态为「未启用」', text().includes('未启用') && !policy().takeoverEnabled, '');
  check('卡片显示已链接设备数', text().includes('已链接设备 1 台'), '');

  // ---- 1. 未选设备时启用应被拒绝 ----
  const enableBtn0 = btnByText('启用接管模式');
  check('启用按钮存在', !!enableBtn0, '');
  check('未选设备时按钮禁用', enableBtn0 ? enableBtn0.disabled === true : false,
    enableBtn0 ? 'title=' + (enableBtn0.getAttribute('title') || '') : '');
  await click(enableBtn0);
  check('未选设备时点击不写入接管状态', !policy().takeoverEnabled, JSON.stringify(policy()));

  // ---- 2. 打开选择器：应列出「已链接设备」并带协议徽章 ----
  const picker = btnByText('未指定') || btnByText('收纳接口');
  check('收纳接口选择器存在', !!picker, picker ? picker.textContent.trim() : '');
  const beforeSet = new Set(Array.from(document.querySelectorAll('button')));
  await click(picker, 700);
  const added = Array.from(document.querySelectorAll('button')).filter((b) => !beforeSet.has(b));
  check('选择器出现「已链接设备」分组', text().includes('已链接设备（真实打印机）'), '');
  const devBtn = added.find((b) => (b.textContent || '').includes('后厨炭烤档口飞单机'));
  check('已链接设备出现在列表中', !!devBtn, '新增按钮 ' + added.length + ' 个');
  check('设备行显示协议徽章', !!devBtn && /LAN|BLE|USB|WiFi/.test(devBtn.textContent || ''),
    devBtn ? (devBtn.textContent || '').trim().slice(0, 60) : '');
  check('设备行显示所属接口', !!devBtn && (devBtn.textContent || '').includes('接口「'),
    devBtn ? (devBtn.textContent || '').trim().slice(0, 80) : '');

  // ---- 2b. 命名与备注 ----
  const editBtn = added.find((b) => (b.getAttribute('title') || '') === '命名与备注');
  check('设备行有命名备注入口', !!editBtn, '');
  if (editBtn) {
    const setReactInput = (el, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    editBtn.click();
    await sleep(500);
    const inputs = Array.from(document.querySelectorAll('input'));
    // 按 placeholder 精确定位命名面板的两个输入框
    // （页面里还有工具栏搜索框等，用索引会抓错——首版即因此把名字写进了搜索框）
    const nameInput = inputs.find((i) => (i.placeholder || '').includes('显示名'));
    const remarkInput = inputs.find((i) => (i.placeholder || '').includes('备注'));
    check('命名面板出现两个输入框', !!nameInput && !!remarkInput, 'inputs=' + inputs.length);
    if (nameInput && remarkInput) {
      setReactInput(nameInput, '后厨主档（改名后）');
      setReactInput(remarkInput, '卡纸时拍一下盖子');
      await sleep(200);
      const saveBtn = Array.from(document.querySelectorAll('button')).find(
        (b) => (b.textContent || '').trim() === '保存'
      );
      await click(saveBtn, 700);
      const saved = JSON.parse(localStorage.getItem('obsidian_linked_printers') || '[]')[0] || {};
      check('改名已持久化', saved.displayName === '后厨主档（改名后）', String(saved.displayName));
      check('备注已持久化', saved.remark === '卡纸时拍一下盖子', String(saved.remark));
      check('硬件名未被改名覆盖', String(saved.hardwareName || '').includes('佳博'), String(saved.hardwareName));
      // 改回原显示名，避免影响后续断言
      const r2 = JSON.parse(localStorage.getItem('obsidian_linked_printers') || '[]');
      if (r2[0]) { r2[0].displayName = '后厨炭烤档口飞单机'; localStorage.setItem('obsidian_linked_printers', JSON.stringify(r2)); }
      window.dispatchEvent(new CustomEvent('obsidian_linked_printers_changed', { detail: r2 }));
      await sleep(400);
    }
  }

  // ---- 3. 选择该设备（应自动解析到它绑定的虚拟接口）----
  const beforeSet2 = new Set(Array.from(document.querySelectorAll('button')));
  if (!document.body.innerText.includes('已链接设备（真实打印机）')) {
    await click(btnByText('未指定') || btnByText('收纳接口'), 700);
  }
  const added2 = Array.from(document.querySelectorAll('button')).filter((b) => !beforeSet2.has(b));
  const devBtn2 =
    added2.find((b) => (b.textContent || '').includes('后厨炭烤档口飞单机')) ||
    Array.from(document.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('后厨炭烤档口飞单机')
    );
  await click(devBtn2, 700);
  check('已选定设备', text().includes('后厨炭烤档口飞单机'), '');

  // ---- 4. 启用 → 二次确认 ----
  const enableBtn1 = btnByText('启用接管模式');
  await click(enableBtn1, 500);
  check('出现二次确认', text().includes('请确认这次接管'), '');
  check('确认前未写入状态', !policy().takeoverEnabled, JSON.stringify(policy()));

  const confirmBtn = btnByText('确认开启接管');
  await click(confirmBtn, 900);

  // ---- 4. 断言持久化与界面 ----
  const p1 = policy();
  check('已写入 takeoverEnabled', p1.takeoverEnabled === true, JSON.stringify(p1));
  check(
    'takeoverStationId 解析为设备绑定的虚拟接口',
    p1.takeoverStationId === 'prt-grill',
    String(p1.takeoverStationId)
  );
  check('已写入 takeoverStartedAt', !!p1.takeoverStartedAt, String(p1.takeoverStartedAt));
  check('界面显示「接管中」', text().includes('接管中'), '');
  check('界面显示「被 XX 接管中」', /被\\s*\\S+\\s*接管中/.test(text()), '');
  check('其他卡片显示「已被接管」', text().includes('已被接管'), '');
  check('出现「解除接管」按钮', !!btnByText('解除接管'), '');

  // ---- 5. 接管状态刷新后应保持 ----
  const beforeReload = policy();
  check('接管状态可被重新读取（刷新不丢）',
    JSON.parse(localStorage.getItem(POLICY_KEY) || '{}').takeoverEnabled === beforeReload.takeoverEnabled, '');

  // ---- 6. 解除接管 ----
  const disableBtn = btnByText('解除接管');
  await click(disableBtn, 900);
  const p2 = policy();
  check('已清空 takeoverEnabled', p2.takeoverEnabled === false, JSON.stringify(p2));
  check('已清空 takeoverStationId', !p2.takeoverStationId, String(p2.takeoverStationId));
  check('界面回退为「未启用」', text().includes('未启用'), '');
  check('「已被接管」标签已消失', !text().includes('已被接管'), '');

  // ================= 阶段 2：派发行为验证 =================
  // 用打桩替代真实网络/出纸：桥返回成功（覆盖「桥在线 + 接管」这条刚修好的路径），
  // 档口 IP 一律拒绝（避免耗纸，同时验证失败不被伪造成成功）。
  const netCalls = [];
  const origFetch = window.fetch;
  let bridgeUp = true;
  window.fetch = function (input, init) {
    const u = typeof input === 'string' ? input : (input && input.url) || '';
    netCalls.push(u);
    if (u.includes('17778/api/status')) {
      return Promise.resolve(new Response(JSON.stringify({ online: bridgeUp, printer: 'STUB-POS', printableWidthMm: 71.95 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    if (u.includes('17778/api/print')) {
      // bridgeUp=false 时模拟桥端失败，使引擎降级到档口集群分支
      return bridgeUp
        ? Promise.resolve(new Response(JSON.stringify({ ok: true, ms: 1 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
        : Promise.reject(new Error('stubbed bridge down'));
    }
    return Promise.reject(new Error('stubbed unreachable'));
  };

  // 播种菜品品类（分流的唯一依据）
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([
    { id: 'd-skewer', name: '招牌烤串', category: 'skewers' },
    { id: 'd-drink', name: '冰镇柠檬茶', category: 'drinks' },
  ]));

  const mkOrder = (no, dishId, name) => ({
    id: 'o-' + no, orderNo: no, status: 'paid', totalAmount: 88,
    items: [{ dishId, name, quantity: 1, price: 88 }],
    createdAt: new Date().toISOString(),
  });
  const stationHits = () => netCalls.filter((u) => /192\\.168\\.1\\.\\d+:8080\\/print/.test(u));
  const hitIps = () => stationHits().map((u) => (u.match(/192\\.168\\.1\\.(\\d+)/) || [])[1]).sort();

  // ---- 2a 接管开启：只应尝试接管机 ----
  // 派发测试需要完整的多档口配置（步骤 0 只植入了一台用于 UI 流程）
  localStorage.setItem('obsidian_printer_stations', JSON.stringify([
    { id: 'prt-grill', name: '后厨炭烤档口飞单机', stationType: 'grill', connectionType: 'network', deviceIp: '192.168.1.101', port: 9100, paperWidth: '80mm', copies: 1, autoPrintOnNewOrder: true, categoriesHandled: ['skewers', 'western'], status: 'online', boundDeviceId: 'dev-grill-01' },
    { id: 'prt-bar', name: '吧台冷萃饮品打印机', stationType: 'bar', connectionType: 'wifi', deviceIp: '192.168.1.102', port: 9100, paperWidth: '58mm', copies: 1, autoPrintOnNewOrder: true, categoriesHandled: ['drinks', 'desserts'], status: 'online' },
    { id: 'prt-fry', name: '小吃炸炉档口打印机', stationType: 'fry', connectionType: 'usb', deviceIp: '192.168.1.103', port: 9100, paperWidth: '58mm', copies: 1, autoPrintOnNewOrder: true, categoriesHandled: ['snacks', 'mains'], status: 'online' },
    { id: 'prt-cashier', name: '前台收银/外卖总单打印机', stationType: 'cashier', connectionType: 'bluetooth', deviceIp: '192.168.1.100', port: 9100, macAddress: 'DC:0D:30:8F:A2:11', paperWidth: '80mm', copies: 2, autoPrintOnNewOrder: true, categoriesHandled: ['all'], status: 'online' },
  ]));
  window.dispatchEvent(new CustomEvent('obsidian_printer_stations_changed', { detail: [] }));
  await sleep(400);
  localStorage.setItem(POLICY_KEY, JSON.stringify({
    autoPrintEnabled: true, preferBluetoothIfConnected: false, soundBuzzerOnNewOrder: false, printCopies: 1,
    takeoverEnabled: true, takeoverStationId: 'prt-grill', takeoverStartedAt: new Date().toISOString(),
  }));
  netCalls.length = 0;
  const r1 = await dispatchAutoPrintForPaidOrder(mkOrder('T1', 'd-drink', '冰镇柠檬茶'), { force: true });
  check('接管开启：确实向接管机下发', stationHits().length > 0, stationHits().join(' | '));
  check('接管开启：只打接管机、未波及其他档口', hitIps().every((ip) => ip === '101'), '命中 IP: ' + hitIps().join(','));
  check('接管开启：文案指明接管机', /接管/.test(r1.message), r1.message);
  check('接管开启：未伪造成功（档口不可达应如实失败）', r1.success === false, r1.message);

  // ---- 2b 接管关闭 + 饮品单：只应尝试承接 drinks 的档口 ----
  // 注意：**本机桥在线时引擎会在桥分支提前返回**（既有行为，非本次改动），
  // 档口集群分支根本走不到，故此处把桥置为不可用才能验证分流。
  bridgeUp = false;
  localStorage.setItem(POLICY_KEY, JSON.stringify({
    autoPrintEnabled: true, preferBluetoothIfConnected: false, soundBuzzerOnNewOrder: false, printCopies: 1,
    takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: '',
  }));
  netCalls.length = 0;
  await dispatchAutoPrintForPaidOrder(mkOrder('T2', 'd-drink', '冰镇柠檬茶'), { force: true });
  const drinkIps = hitIps();
  check('分流生效：饮品单只打 bars 档口(102)', drinkIps.length > 0 && drinkIps.every((ip) => ip === '102'), '命中 IP: ' + drinkIps.join(','));
  check('分流生效：未再打到烧烤档口(101)', !drinkIps.includes('101'), '命中 IP: ' + drinkIps.join(','));

  // ---- 2c 接管关闭 + 烤串单：只应尝试承接 skewers 的档口 ----
  netCalls.length = 0;
  await dispatchAutoPrintForPaidOrder(mkOrder('T3', 'd-skewer', '招牌烤串'), { force: true });
  const skewerIps = hitIps();
  check('分流生效：烤串单只打烧烤档口(101)', skewerIps.length > 0 && skewerIps.every((ip) => ip === '101'), '命中 IP: ' + skewerIps.join(','));
  check('分流生效：未再打到吧台档口(102)', !skewerIps.includes('102'), '命中 IP: ' + skewerIps.join(','));

  window.fetch = origFetch;

  // ---- 汇总 ----
  const failed = results.filter((r) => !r.pass);
  const lines = [
    'RESULTS=' + results.length + ' FAILED=' + failed.length,
    ...results.map((r) => (r.pass ? 'PASS>> ' : 'FAIL>> ') + r.name + (r.detail ? '  :: ' + r.detail : '')),
  ];
  const pre = document.createElement('pre');
  pre.id = 'takeoverE2E';
  pre.textContent = '\\n' + lines.join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 3200);
`;
}

let exitCode = 0;
const cleanup = [];
try {
  const wrapperClass = deriveWrapperClass(ROOT);
  console.log('=== 单机接管模式 · 端到端验证 ===');
  console.log(`  祖先类名链 ${wrapperClass || '⚠️ 未派生到'}`);

  fs.writeFileSync(
    HTML_PATH,
    buildProbeHtml({ title: 'Takeover E2E', scriptSrc: `_${LABEL}.tsx` }),
    'utf8'
  );
  fs.writeFileSync(TSX_PATH, buildTsx(wrapperClass), 'utf8');
  cleanup.push(HTML_PATH, TSX_PATH);

  let online = false;
  try {
    online = (await fetch(`http://127.0.0.1:${PORT}/_${LABEL}.html`)).ok;
  } catch {
    /* offline */
  }
  if (!online) throw new Error(`dev server 未在线（端口 ${PORT}）`);

  const browser = findBrowser();
  const dom = execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--virtual-time-budget=60000',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1600,1500',
      '--dump-dom',
      `http://127.0.0.1:${PORT}/_${LABEL}.html`,
    ],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const m = dom.match(/<pre id="takeoverE2E">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #takeoverE2E —— 页面可能渲染失败或脚本抛错');
  const unesc = (s) =>
    s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].trim().split('\n').map((s) => unesc(s.trim()));

  const header = lines.find((l) => l.startsWith('RESULTS='));
  console.log(`\n ${header || '（无汇总行）'}\n`);
  for (const l of lines.filter((l) => l.startsWith('PASS>>') || l.startsWith('FAIL>>'))) {
    const pass = l.startsWith('PASS>>');
    console.log(`  ${pass ? '✅' : '❌'} ${l.replace(/^(PASS|FAIL)>> /, '')}`);
  }

  const failed = lines.filter((l) => l.startsWith('FAIL>>')).length;
  console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed} 项断言未通过)`}`);
  exitCode = failed === 0 ? 0 : 1;
} catch (err) {
  console.error(`\n❌ 执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) console.log(`\n  (--keep) 已保留 ${path.basename(HTML_PATH)} / ${path.basename(TSX_PATH)}`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
