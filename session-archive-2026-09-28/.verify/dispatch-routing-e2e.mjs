#!/usr/bin/env node
/**
 * 出单去向路由 · 端到端验证（PRD-PRT-2026-003 方案 §十）
 * ---------------------------------------------------------------------------
 * 两段式验证：
 *   ① **纯逻辑**：`resolveDispatchTarget` 的 7 条短路规则逐条断言（含边界：总控=self / 离线 / 失联 / 未绑定）；
 *   ② **真 UI**：挂载真实 `PrintClusterV2`，用**真实点击**走完用户那条链路 ——
 *        未指定去向 → 弹决策口且**零请求** → 卡片绑定设备 → 点测试出单真出纸 →
 *        解绑（分单规则必须原样保留）→ 开启接管 → 再点，目标变成**总控绑定的设备**。
 *
 * 全程 `/api/print` 走 **fetch 打桩**：既验证"确实发出去了"，又**不消耗纸张**。
 *
 * 用法: node .verify/dispatch-routing-e2e.mjs [--keep]
 * 退出码: 0 = 全部断言通过
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const LABEL = 'dispatch-routing-e2e';
const PORT = process.env.PROBE_PORT || '3210';
const KEEP = process.argv.includes('--keep');
const SHOT = process.argv.includes('--shot');
const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);
const PNG_PATH = path.join(ROOT, '.verify', 'shot-dispatch-binding.png');

const wrapperClass = deriveWrapperClass(ROOT);

// 夹具：3 个虚拟接口 + 1 台已链接设备（本机桥 POS-80）
const FIXTURE_STATIONS = [
  {
    id: 'prt-free',
    name: '未绑定测试档口',
    stationType: 'grill',
    modelBrand: '待绑定机型',
    paperWidth: '80mm',
    copies: 1,
    autoPrintOnNewOrder: false,
    categoriesHandled: ['skewers'],
    status: 'online',
    deviceIp: '',
  },
  {
    id: 'prt-master',
    name: '收银总控口',
    stationType: 'cashier',
    modelBrand: 'Windows 打印队列',
    paperWidth: '80mm',
    copies: 1,
    autoPrintOnNewOrder: false,
    categoriesHandled: ['all'],
    status: 'online',
    deviceIp: '',
  },
  {
    id: 'prt-other',
    name: '吧台饮品口',
    stationType: 'bar',
    modelBrand: '待绑定机型',
    paperWidth: '58mm',
    copies: 1,
    autoPrintOnNewOrder: false,
    categoriesHandled: ['drinks'],
    status: 'online',
    deviceIp: '',
  },
];

const FIXTURE_DEVICES = [
  {
    id: 'dev-bridge',
    hardwareName: 'POS-80',
    displayName: '前台小票机',
    protocol: 'bridge',
    windowsPrinterName: 'POS-80',
    paperWidth: '80mm',
    registered: true,
    linkedAt: new Date().toISOString(),
  },
  {
    id: 'dev-ble',
    hardwareName: 'GP-58MBIII',
    displayName: '手持蓝牙机',
    protocol: 'bluetooth',
    macAddress: 'DC:0D:30:8F:A2:11',
    paperWidth: '58mm',
    registered: true,
    linkedAt: new Date().toISOString(),
  },
];

const HEAD_SCRIPT = `<script>
(function () {
  window.__DR__ = { printCalls: [], errors: [] };
  var original = window.fetch;
  window.fetch = function (input, init) {
    var u = typeof input === 'string' ? input : (input && input.url) || '';
    if (u.indexOf('/api/print') >= 0 && !(init && init.method === 'OPTIONS')) {
      var body = null;
      try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { body = null; }
      window.__DR__.printCalls.push({ url: u, body: body });
      return Promise.resolve(new Response(
        JSON.stringify({ ok: true, ms: 111, printer: (body && body.printerName) || 'POS-80', pages: 1, lines: 12 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ));
    }
    return original.apply(this, arguments);
  };
  window.addEventListener('error', function (e) { window.__DR__.errors.push(String(e.message || e.type)); });
  // 夹具注入必须在应用代码之前
  try {
    localStorage.setItem('obsidian_printer_stations', ${JSON.stringify(JSON.stringify(FIXTURE_STATIONS))});
    localStorage.setItem('obsidian_linked_printers', ${JSON.stringify(JSON.stringify(FIXTURE_DEVICES))});
    localStorage.setItem('obsidian_auto_print_policy', ${JSON.stringify(
      JSON.stringify({ takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: '' })
    )});
  } catch (e) { /* ignore */ }
})();
</script>`;

const PAGE_SCRIPT = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });
const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();

function mountApp() {
  const React = window.__React;
  const { createRoot } = window.__ReactDOMClient;
  const App = window.__App;
  const host = document.createElement('div');
  host.id = 'drHost';
  document.body.appendChild(host);
  const wrap = ${wrapperClass ? `document.createElement('div')` : 'host'};
  ${wrapperClass ? `wrap.className = ${JSON.stringify(wrapperClass)}; host.appendChild(wrap);` : ''}
  const inner = document.createElement('div');
  inner.className = 'pcv2-root';
  ${wrapperClass ? 'wrap.appendChild(inner);' : ''}
  createRoot(inner).render(React.createElement(App));
  return host;
}

/** 按接口名找到它的卡片元素 */
function cardOf(name) {
  return Array.from(document.querySelectorAll('#drHost div.bg-white')).find(
    (d) => norm(d.textContent).indexOf(name) >= 0 && d.querySelector('button[title*="固定展开控制面板"]')
  );
}
/** 卡片内按文案找按钮（Material 图标连字会计入 textContent，故用 includes） */
function btnIn(card, label) {
  return Array.from(card.querySelectorAll('button')).find((b) => norm(b.textContent).indexOf(label) >= 0);
}
/**
 * 复位熔断按钮。
 * 必要性：FuseButton 是「按下→燃烧→归位」的动效键，熔断期间**文案变成「出单中 (撤销)」**，
 * 此时再点它等于**撤销**而不是重新出单。headless 的虚拟时间下 requestAnimationFrame 不推进，
 * 熔断永远不会自动烧完，于是第二次点击必然找不到按钮 ——
 * 这是**探针的时钟问题，不是产品缺陷**（真实浏览器里 1.5s 烧完、2.35s 自动归位）。
 * 这里用产品自带的撤销语义显式复位。
 */
async function resetFuse(card) {
  const burning = Array.from(card.querySelectorAll('button')).find((b) => norm(b.textContent).indexOf('中 (') >= 0);
  if (burning) {
    burning.click();
    await sleep(260);
  }
}
/** 翻面（点产品自带的图钉），使背面硬件面板可交互 */
async function flip(card) {
  const pin = card.querySelector('button[title*="固定展开控制面板"]');
  if (pin) pin.click();
  await sleep(700);
}
const pillOf = (card) => {
  const b = Array.from(card.querySelectorAll('button')).find((x) => norm(x.textContent).indexOf('出单去向') >= 0);
  return b ? norm(b.textContent) : '(无去向药丸)';
};
const stationInStorage = (id) => {
  const list = JSON.parse(localStorage.getItem('obsidian_printer_stations') || '[]');
  return list.find((s) => s.id === id);
};

setTimeout(async () => {
  const dt = await import('./src/components/merchant/printClusterV2/bridge/dispatchTarget');
  const store = await import('./src/utils/linkedPrinterStore');
  const { runNodeAction } = await import('./src/components/merchant/printClusterV2/bridge/nodeActions');

  // ================= ① 纯逻辑：7 条短路规则 =================
  const unbound = { id: 'u1', name: 'U', stationType: 'grill', deviceIp: '' };
  const legacyBound = { id: 'l1', name: 'L', stationType: 'grill', deviceIp: '192.168.1.9', connectionType: 'network' };
  const masterBound = { id: 'm1', name: 'M', stationType: 'cashier', deviceIp: '', connectionType: 'bridge', boundDeviceId: 'd1', status: 'online' };
  const masterUnbound = { id: 'm2', name: 'M2', stationType: 'cashier', deviceIp: '', status: 'online' };
  const masterOffline = { id: 'm3', name: 'M3', stationType: 'cashier', deviceIp: '', connectionType: 'bridge', boundDeviceId: 'd1', status: 'offline' };
  const devices = [{ id: 'd1', hardwareName: 'POS-80', protocol: 'bridge', windowsPrinterName: 'POS-80', paperWidth: '80mm', registered: true, linkedAt: '' }];
  const ctx = (stations, takeover) => ({ stations, devices, takeover });

  const off = { enabled: false, stationId: '' };
  const onM1 = { enabled: true, stationId: 'm1' };

  let t = dt.resolveDispatchTarget('u1', ctx([unbound], off));
  check('未接管 + 未绑定 → needs-decision(unbound-no-takeover)',
    t.kind === 'needs-decision' && t.reason === 'unbound-no-takeover', t.kind + '/' + (t.reason || ''));

  t = dt.resolveDispatchTarget('l1', ctx([legacyBound], off));
  check('未接管 + 存量"只填 IP"的接口 → device(via=self) 且信道=network',
    t.kind === 'device' && t.via === 'self' && t.channel === 'network', t.kind + '/' + (t.via || '') + '/' + (t.channel || ''));

  t = dt.resolveDispatchTarget('u1', ctx([unbound, masterBound], onM1));
  check('接管开启 + 未绑定接口 → device(via=takeover) 指向总控',
    t.kind === 'device' && t.via === 'takeover' && t.station.id === 'm1', t.kind + '/' + (t.via || '') + '/' + (t.station ? t.station.id : ''));

  check('接管生效时信道取自总控（bridge）', t.kind === 'device' && t.channel === 'bridge', t.kind === 'device' ? t.channel : '');

  t = dt.resolveDispatchTarget('m1', ctx([unbound, masterBound], onM1));
  check('接管总控自身 → via=self（承接方，不出现自指）',
    t.kind === 'device' && t.via === 'self' && t.station.id === 'm1', t.kind + '/' + (t.via || ''));

  t = dt.resolveDispatchTarget('u1', ctx([unbound, masterUnbound], { enabled: true, stationId: 'm2' }));
  check('接管开启 + 总控没绑设备 → needs-decision(takeover-master-unbound)',
    t.kind === 'needs-decision' && t.reason === 'takeover-master-unbound', t.kind + '/' + (t.reason || ''));

  t = dt.resolveDispatchTarget('u1', ctx([unbound, masterOffline], { enabled: true, stationId: 'm3' }));
  check('接管开启 + 总控离线 → blocked(takeover-master-offline)',
    t.kind === 'blocked' && t.reason === 'takeover-master-offline', t.kind + '/' + (t.reason || ''));

  t = dt.resolveDispatchTarget('u1', ctx([unbound], { enabled: true, stationId: 'gone' }));
  check('接管开启 + 总控失联 → blocked(takeover-master-missing)',
    t.kind === 'blocked' && t.reason === 'takeover-master-missing', t.kind + '/' + (t.reason || ''));

  t = dt.resolveDispatchTarget('nope', ctx([unbound], off));
  check('接口不存在 → blocked(station-missing)', t.kind === 'blocked' && t.reason === 'station-missing', t.kind);

  // ================= ② store：绑定即同步信道 =================
  const boundStation = store.bindStationToDevice({ ...unbound, stationType: 'grill', categoriesHandled: ['skewers'], name: '未绑定测试档口' }, devices[0]);
  check('绑定写入 boundDeviceId', boundStation.boundDeviceId === 'd1', String(boundStation.boundDeviceId));
  check('绑定同步 connectionType=bridge（否则会被 IP 兜底误判成网口）',
    boundStation.connectionType === 'bridge', String(boundStation.connectionType));
  check('绑定同步 windowsPrinterName', boundStation.windowsPrinterName === 'POS-80', String(boundStation.windowsPrinterName));

  const unboundAgain = store.unbindStationFromDevice(boundStation);
  check('解绑清空 boundDeviceId', !unboundAgain.boundDeviceId, String(unboundAgain.boundDeviceId));
  check('解绑清空 connectionType（避免残留误判信道）', !unboundAgain.connectionType, String(unboundAgain.connectionType));
  check('解绑后分单规则原样保留（stationType / categoriesHandled / name）',
    unboundAgain.stationType === 'grill' && Array.isArray(unboundAgain.categoriesHandled) &&
      unboundAgain.categoriesHandled.join() === 'skewers' && unboundAgain.name === '未绑定测试档口',
    unboundAgain.stationType + '/' + String(unboundAgain.categoriesHandled) + '/' + unboundAgain.name);

  // 引用守卫（双向断言，防"一律拒绝"作弊）
  localStorage.setItem('obsidian_linked_printers', JSON.stringify([devices[0]]));
  const refs = store.stationsReferencingDevice('d1', [devices[0]], [{ id: 'a', name: 'A', boundDeviceId: 'd1' }, { id: 'b', name: 'B', boundDeviceId: 'd1' }]);
  check('引用计数正确（2 个接口引用该设备）', refs.length === 2, 'refs=' + refs.length);
  const removeBlocked = store.removeLinkedPrinterGuarded('d1', [{ id: 'a', name: 'A', boundDeviceId: 'd1' }]);
  check('被引用时移除设备必须拒绝并返回清单',
    removeBlocked.ok === false && removeBlocked.needConfirm === true && (removeBlocked.referencing || []).length === 1,
    JSON.stringify(removeBlocked.referencing || []));
  const removeOk = store.removeLinkedPrinterGuarded('d1', [{ id: 'a', name: 'A', boundDeviceId: 'other' }]);
  check('无引用时必须允许移除（反向断言，防"一律拒绝"）', removeOk.ok === true, String(removeOk.error || 'ok'));
  // 还原夹具
  localStorage.setItem('obsidian_linked_printers', ${JSON.stringify(JSON.stringify(FIXTURE_DEVICES))});

  // ================= ③ 真 UI：走完用户那条链路 =================
  const host = mountApp();
  await sleep(4200);

  const card = cardOf('未绑定测试档口');
  check('未绑定卡片已渲染', !!card, card ? '' : '未找到卡片');
  if (card) {
    await flip(card);
    check('卡片显示「出单去向：未指定」', pillOf(card).indexOf('未指定') >= 0, pillOf(card));
    const bindKey = btnIn(card, '绑定设备');
    check('未指定时出现「绑定设备」键', !!bindKey, bindKey ? norm(bindKey.textContent) : '');

    // —— 点「测试出单」：必须弹决策口，且**零请求** ——
    const before = window.__DR__.printCalls.length;
    const testKey = btnIn(card, '测试出单');
    check('背面出现「测试出单」键', !!testKey, testKey ? norm(testKey.textContent) : '');
    if (testKey) testKey.click();
    await sleep(600);
    const dlgText = norm(document.body.textContent);
    check('弹出出单去向决策口', dlgText.indexOf('这台接口还没指定出单去向') >= 0, '');
    check('决策口给出「被接管」与「自主绑定」两条明路',
      dlgText.indexOf('单机接管总控') >= 0 && dlgText.indexOf('自主绑定一台真实设备') >= 0, '');
    check('未指定去向时【零打印请求】', window.__DR__.printCalls.length === before,
      '请求数 ' + before + ' → ' + window.__DR__.printCalls.length);

    // 关掉决策口
    const cancelKey = Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent) === '先不打印');
    if (cancelKey) cancelKey.click();
    await sleep(400);

    // —— 卡片上直接绑定 POS-80 ——
    const bindKey2 = btnIn(card, '绑定设备');
    if (bindKey2) bindKey2.click();
    await sleep(500);
    // Portal 化后选项渲染在 body 直下的浮层里；必须从浮层内找，
    // 且不能全局文本匹配——连接管理面板的自定义键也含「前台小票机」，会误触
    const bindPop = Array.from(document.body.children).find(
      (d) => d.tagName === 'DIV' && norm(d.textContent).indexOf('选择出单设备') >= 0
    );
    const opt = bindPop
      ? Array.from(bindPop.querySelectorAll('button')).find((b) => /前台小票机|POS-80/.test(norm(b.textContent)))
      : null;
    check('Popover 列出已链接设备', !!opt, opt ? norm(opt.textContent).slice(0, 40) : '未找到设备项');
    if (opt) opt.click();
    await sleep(900);

    const st = stationInStorage('prt-free');
    check('绑定已落库：boundDeviceId', st && st.boundDeviceId === 'dev-bridge', JSON.stringify(st && st.boundDeviceId));
    check('绑定已落库：connectionType=bridge', st && st.connectionType === 'bridge', String(st && st.connectionType));
    check('绑定已落库：windowsPrinterName=POS-80', st && st.windowsPrinterName === 'POS-80', String(st && st.windowsPrinterName));
    check('绑定后药丸变为「本机…」', pillOf(card).indexOf('未指定') < 0 && pillOf(card).indexOf('出单去向') >= 0, pillOf(card));
    check('绑定后出现「解绑」键', !!btnIn(card, '解绑'), '');

    // —— 绑定后点测试出单：真出纸，且目标是 POS-80 ——
    // 诊断：先取页面视角的打印桥状态与卡片真实状态，失败时才有据可查（而不是猜）
    const bridgeState = await import('./src/utils/localPrintBridge').then((m) => m.probeLocalBridge()).catch((e) => ({ online: false, error: String(e) }));
    check('页面视角：本机打印桥在线（出纸前提）', !!bridgeState.online, JSON.stringify(bridgeState).slice(0, 120));
    const btnTexts = Array.from(card.querySelectorAll('button')).map((b) => norm(b.textContent)).join(' | ');
    const flippedNow = card.querySelector('button[title*="固定展开控制面板"]') ? true : false;
    const n1 = window.__DR__.printCalls.length;
    await resetFuse(card);
    const testKey2 = btnIn(card, '测试出单');
    if (!testKey2) check('绑定后仍能找到「测试出单」键', false, '卡片按钮：' + btnTexts.slice(0, 160));
    if (testKey2) testKey2.click();
    await sleep(1600);
    const newCalls = window.__DR__.printCalls.slice(n1);
    const toastText = norm((document.querySelector('div[class*="fixed"][class*="bottom-4"]') || {}).textContent || '');
    check('绑定后点击真实发出出纸请求', newCalls.length >= 1,
      '新增 ' + newCalls.length + ' 次；卡片已翻面=' + flippedNow + '；界面提示：' + toastText.slice(0, 120));
    check('请求目标 = 绑定的 Windows 队列 POS-80',
      !!newCalls[0] && newCalls[0].body && newCalls[0].body.printerName === 'POS-80',
      JSON.stringify((newCalls[0] && newCalls[0].body && newCalls[0].body.printerName) || null));

    // —— 解绑：分单规则必须原样保留 ——
    const unbindKey = btnIn(card, '解绑');
    if (unbindKey) unbindKey.click();
    await sleep(700);
    const st2 = stationInStorage('prt-free');
    check('解绑已落库（boundDeviceId 清空）', st2 && !st2.boundDeviceId, String(st2 && st2.boundDeviceId));
    check('解绑后分单规则未丢（stationType=grill / categoriesHandled=skewers）',
      st2 && st2.stationType === 'grill' && (st2.categoriesHandled || []).join() === 'skewers',
      (st2 && st2.stationType) + '/' + String(st2 && st2.categoriesHandled));
    check('解绑后药丸回落「未指定」', pillOf(card).indexOf('未指定') >= 0, pillOf(card));

    // ================= ④ 开启接管 → 出单权交给总控绑定的设备 =================
    // 先把总控口绑定到 POS-80（模拟用户此前已绑好），再开启接管
    const masterRaw = stationInStorage('prt-master');
    const boundMaster = store.bindStationToDevice(masterRaw, {
      id: 'dev-bridge', hardwareName: 'POS-80', protocol: 'bridge', windowsPrinterName: 'POS-80',
      paperWidth: '80mm', registered: true, linkedAt: '',
    });
    const list = JSON.parse(localStorage.getItem('obsidian_printer_stations') || '[]').map(
      (s) => (s.id === 'prt-master' ? boundMaster : s)
    );
    localStorage.setItem('obsidian_printer_stations', JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('obsidian_printer_stations_changed', { detail: list }));
    localStorage.setItem('obsidian_auto_print_policy', JSON.stringify({
      takeoverEnabled: true, takeoverStationId: 'prt-master', takeoverStartedAt: new Date().toISOString(),
    }));
    window.dispatchEvent(new CustomEvent('obsidian_takeover_changed'));
    window.dispatchEvent(new CustomEvent('obsidian_auto_print_policy_changed'));
    await sleep(1400);

    const masterCard = cardOf('收银总控口');
    check('总控卡片已渲染', !!masterCard, '');
    check('总控自身去向 = 本机（承接方，不被自己接管）',
      !!masterCard && pillOf(masterCard).indexOf('本机') >= 0, masterCard ? pillOf(masterCard) : '');

    await flip(card);
    check('被接管卡片去向显示「接管机…」', pillOf(card).indexOf('接管机') >= 0, pillOf(card));

    const n2 = window.__DR__.printCalls.length;
    await resetFuse(card);
    const testKey3 = btnIn(card, '测试出单');
    if (testKey3) testKey3.click();
    await sleep(1500);
    const takeoverCalls = window.__DR__.printCalls.slice(n2);
    check('接管开启后，点未绑定卡片仍能真实出纸（走总控设备）',
      takeoverCalls.length >= 1, '新增 ' + takeoverCalls.length + ' 次');
    check('出纸目标 = 总控绑定的 POS-80（接管链路生效）',
      !!takeoverCalls[0] && takeoverCalls[0].body && takeoverCalls[0].body.printerName === 'POS-80',
      JSON.stringify((takeoverCalls[0] && takeoverCalls[0].body && takeoverCalls[0].body.printerName) || null));
  }

  // ================= ⑤ 第二批：总控卡内的绑定/解绑微键 + 引用计数 =================
  {
    // 「收纳接口」选择器（expand_more 触发器）只在**未启用接管**态渲染；
    // 第 ④ 节把接管开着，这里先关掉再找触发器（第 ⑥ 节会自行重新开启）。
    localStorage.setItem('obsidian_auto_print_policy', JSON.stringify({
      takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: '',
    }));
    window.dispatchEvent(new CustomEvent('obsidian_takeover_changed'));
    window.dispatchEvent(new CustomEvent('obsidian_auto_print_policy_changed'));
    await sleep(1000);
    // 打开「收纳接口」选择器（未启用接管态下的触发器带 expand_more 图标）
    const trigger = Array.from(document.querySelectorAll('#drHost button')).find(
      (b) => norm(b.textContent).indexOf('expand_more') >= 0
    );
    check('总控卡存在「收纳接口」选择器', !!trigger, trigger ? norm(trigger.textContent).slice(0, 30) : '');
    if (trigger) trigger.click();
    await sleep(700);
    // Portal 化后选择器内容在 body 直下浮层里——文本与微键都从浮层里找
    const pickerPop = Array.from(document.body.children).find(
      (d) => d.tagName === 'DIV' && norm(d.textContent).indexOf('已链接设备（真实打印机）') >= 0
    );
    const hostText = norm(pickerPop ? pickerPop.textContent : document.querySelector('#drHost').textContent);
    // 注意：本脚本整体处于 PAGE_SCRIPT 模板字面量内，反斜杠 d 会被外层吞成 d，
    // 必须用 [0-9] 这类无反斜杠写法（这个坑让本断言从未真正匹配过）。
    check('设备行显示「被 N 个接口引用」', /被 [0-9]+ 个接口引用/.test(hostText),
      (hostText.match(/被 [0-9]+ 个接口引用[^·]*/) || [''])[0]);
    const unbindKeys = pickerPop
      ? Array.from(pickerPop.querySelectorAll('button')).filter((b) => norm(b.textContent).indexOf('解绑') >= 0)
      : [];
    check('已加入分单规则的设备行出现「解绑」微键', unbindKeys.length >= 1, '解绑键 ' + unbindKeys.length + ' 个');
    if (unbindKeys.length) {
      const before = stationInStorage('prt-master');
      unbindKeys[0].click();
      await sleep(1000);
      const after = stationInStorage('prt-master');
      check('总控卡「解绑」已落库（boundDeviceId 清空）',
        !!before && !!before.boundDeviceId && !!after && !after.boundDeviceId,
        String(after && after.boundDeviceId));
      check('总控卡解绑后分单规则未丢（stationType=cashier / categoriesHandled=all）',
        !!after && after.stationType === 'cashier' && (after.categoriesHandled || []).join() === 'all',
        (after && after.stationType) + '/' + String(after && after.categoriesHandled));
    }
  }

  // ================= ⑥ 第三批：自动派单复用统一下发器（bridge 不再「不支持」） =================
  {
    // 还原总控为已绑定 POS-80（接管仍是开启态）
    const masterRaw2 = stationInStorage('prt-master');
    const boundMaster2 = store.bindStationToDevice(masterRaw2, {
      id: 'dev-bridge', hardwareName: 'POS-80', protocol: 'bridge', windowsPrinterName: 'POS-80',
      paperWidth: '80mm', registered: true, linkedAt: '',
    });
    const list2 = JSON.parse(localStorage.getItem('obsidian_printer_stations') || '[]').map(
      (s) => (s.id === 'prt-master' ? boundMaster2 : s)
    );
    localStorage.setItem('obsidian_printer_stations', JSON.stringify(list2));
    localStorage.setItem('obsidian_auto_print_policy', JSON.stringify({
      autoPrintEnabled: true, takeoverEnabled: true, takeoverStationId: 'prt-master',
      takeoverStartedAt: new Date().toISOString(),
    }));
    await sleep(500);

    const order = {
      id: 'ord-dr-1', orderNo: 'UR-DR-9001', status: 'paid', orderType: 'dine_in',
      items: [{ id: 'i1', dishId: 'd1', name: '果木烟熏黑豚炙烤五花', quantity: 1, price: 55 }],
      subtotal: 55, totalAmount: 55, finalAmount: 55, createdAt: new Date().toISOString(),
    };

    // 顾客联与接管联**都会**被 fetch 打桩拦住，故全程不出纸
    const nAuto = window.__DR__.printCalls.length;
    const autoRes = await (await import('./src/utils/autoPrintDispatcherEngine'))
      .dispatchAutoPrintForPaidOrder(order, { force: true });
    await sleep(800);
    const autoCalls = window.__DR__.printCalls.slice(nAuto);
    const takeoverCall = autoCalls.find((c) => c.body && c.body.printerName === 'POS-80');

    check('接管开启时自动派单返回成功（修复前会报「连接方式不支持」）',
      autoRes.success === true, autoRes.success + ' / ' + String(autoRes.message).slice(0, 90));
    check('自动派单确实向总控绑定的队列 POST 了排版（缺陷②修复的铁证）',
      !!takeoverCall, '新增请求 ' + autoCalls.length + ' 次 / 命中 POS-80：' + (takeoverCall ? '是' : '否'));
    check('接管联标题与顾客联可区分',
      !!takeoverCall && String((takeoverCall.body && takeoverCall.body.title) || '').indexOf('接管联') >= 0,
      String((takeoverCall && takeoverCall.body && takeoverCall.body.title) || '').slice(0, 40));

    // 一致性：手动解析器认定的目标 == 自动派单实际使用的目标
    const t = dt.resolveDispatchTarget('prt-free', {
      stations: JSON.parse(localStorage.getItem('obsidian_printer_stations') || '[]'),
      devices: JSON.parse(localStorage.getItem('obsidian_linked_printers') || '[]'),
      takeover: { enabled: true, stationId: 'prt-master' },
    });
    check('手动与自动解析出的目标完全一致（同一 queue）',
      t.kind === 'device' && t.via === 'takeover' && t.station.windowsPrinterName === 'POS-80',
      t.kind + '/' + (t.via || '') + '/' + (t.kind === 'device' ? String(t.station.windowsPrinterName) : ''));

    // USB 信道：必须明确拒绝且**零请求**
    const { dispatchOrderToStation } = await import('./src/utils/stationTicketDispatch');
    const nUsb = window.__DR__.printCalls.length;
    const usbRes = await dispatchOrderToStation({
      station: { id: 'u', name: 'USB口', stationType: 'fry', connectionType: 'usb', deviceIp: '', usbVendorId: '0x0416', paperWidth: '58mm', copies: 1 },
      order, template: { headerTitle: '测试' },
    });
    check('USB 档口被明确拒绝（不假报成功）',
      usbRes.ok === false && /USB|打印后台|spooler/.test(usbRes.message + (usbRes.detail || '')), usbRes.message);
    check('USB 拒绝时零网络请求', window.__DR__.printCalls.length === nUsb, '');

    // 网口信道：仍走裸字节 TCP（经桥代连），既有信道未被本次改动破坏
    const nNet = window.__DR__.printCalls.length;
    const netRes = await dispatchOrderToStation({
      station: { id: 'n', name: '网口机', stationType: 'grill', connectionType: 'network', deviceIp: '192.168.1.101', port: 9100, paperWidth: '80mm', copies: 1 },
      order, template: { headerTitle: '测试' },
    });
    const netCalls = window.__DR__.printCalls.slice(nNet);
    check('网口档口仍走裸字节通道（本次改动未破坏既有信道）',
      netRes.ok === true && netCalls.some((c) => c.body && c.body.type === 'tcp-raw'),
      'ok=' + netRes.ok + ' / 请求类型 ' + netCalls.map((c) => (c.body && c.body.type) || '?').join(','));
  }

  // ================= ⑦ 收尾：恢复「接管关闭」并翻面，便于截图看清那两个键 =================
  // （prt-free 未指定 → 显示「绑定设备」；prt-master 已绑 → 显示「解绑」）
  localStorage.setItem('obsidian_auto_print_policy', JSON.stringify({
    takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: '',
  }));
  window.dispatchEvent(new CustomEvent('obsidian_takeover_changed'));
  window.dispatchEvent(new CustomEvent('obsidian_auto_print_policy_changed'));
  await sleep(1500);
  ['未绑定测试档口', '收银总控口'].forEach((nm) => {
    const c = cardOf(nm);
    const pin = c && c.querySelector('button[title*="固定展开控制面板"]');
    if (pin) pin.click();
  });
  await sleep(1200);

  const failed = results.filter((r) => !r.pass);
  const pre = document.createElement('pre');
  pre.id = 'drE2E';
  pre.textContent = '\\nRESULTS=' + results.length + ' FAILED=' + failed.length + '\\n' +
    results.map((r) => (r.pass ? 'PASS>> ' : 'FAIL>> ') + r.name + (r.detail ? '  :: ' + r.detail : '')).join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 300);
`;

function buildTsx() {
  return `// 临时入口 · 由 .verify/dispatch-routing-e2e.mjs 生成，禁止手工编辑
import React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import './src/index.css';
import App from './src/components/merchant/printClusterV2/source/App';

(window as any).__React = React;
(window as any).__ReactDOMClient = ReactDOMClient;
(window as any).__App = App;

const s = document.createElement('script');
s.type = 'module';
s.textContent = ${JSON.stringify(PAGE_SCRIPT)};
document.body.appendChild(s);
`;
}

let exitCode = 0;
const cleanup = [];
try {
  console.log(`=== 出单去向路由 · 端到端验证 ===`);
  fs.writeFileSync(HTML_PATH, buildProbeHtml({
    title: `Dispatch Routing E2E · ${LABEL}`,
    scriptSrc: `_${LABEL}.tsx`,
    headScript: HEAD_SCRIPT,
  }), 'utf8');
  fs.writeFileSync(TSX_PATH, buildTsx(), 'utf8');
  cleanup.push(HTML_PATH, TSX_PATH);

  let online = false;
  try { online = (await fetch(`http://127.0.0.1:${PORT}/_${LABEL}.html`)).ok; } catch { /* offline */ }
  if (!online) throw new Error(`dev server 未在线（端口 ${PORT}）`);

  const browser = findBrowser();
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--virtual-time-budget=120000',
    '--no-first-run', '--no-default-browser-check',
    '--window-size=1600,1400',
  ];
  const dom = execFileSync(browser, [...args, '--dump-dom', `http://127.0.0.1:${PORT}/_${LABEL}.html`],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

  const m = dom.match(/<pre id="drE2E">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #drE2E —— 页面脚本可能抛错');
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].trim().split('\n').map((s) => unesc(s.trim()));
  console.log(` ${lines.find((l) => l.startsWith('RESULTS=')) || ''}\n`);
  for (const l of lines.filter((l) => l.startsWith('PASS>>') || l.startsWith('FAIL>>'))) {
    console.log(`  ${l.startsWith('PASS>>') ? '✅' : '❌'} ${l.replace(/^(PASS|FAIL)>> /, '')}`);
  }
  const failed = lines.filter((l) => l.startsWith('FAIL>>')).length;
  console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed} 项断言未通过)`}`);
  exitCode = failed === 0 ? 0 : 1;

  if (SHOT) {
    execFileSync(browser, [...args, `--screenshot=${PNG_PATH}`, `http://127.0.0.1:${PORT}/_${LABEL}.html`],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    console.log(`\n  截图: ${path.relative(ROOT, PNG_PATH)}`);
  }
} catch (err) {
  console.error(`\n❌ 执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) console.log(`\n  (--keep) 已保留临时入口`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
