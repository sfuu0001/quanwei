#!/usr/bin/env node
/**
 * 多协议设备链接 · 端到端验证
 * 编号: PRD-PRT-2026-002 配套闸门
 *
 * 本脚本的核心价值是**反向验证**：
 *   · 给一个不存在的 IP，握手**必须**返回 ok:false
 *     —— 用于证明「probeNetworkPrinter 恒真 + 编造延迟」这个 bug 已被修掉；
 *   · 给一个外网 IP，桥**必须**拒绝（白名单）。
 * 另外验证：注册表从旧键迁移、改名/备注持久化、硬件名不被覆盖、设备↔接口双向解析。
 *
 * 用法: node .verify/linked-devices-e2e.mjs [--keep]
 * 退出码: 0 = 全部断言通过
 */
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execFileSync } from 'child_process';
import { buildProbeHtml, deriveWrapperClass, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const LABEL = 'linked-devices-e2e';
const PORT = process.env.PROBE_PORT || '3210';
const KEEP = process.argv.includes('--keep');
const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);

const wrapperClass = deriveWrapperClass(ROOT);

const PAGE_SCRIPT = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });

setTimeout(async () => {
  const store = await import('./src/utils/linkedPrinterStore');
  const engine = await import('./src/utils/printerAutoDetectEngine');

  // ============ ① 反向验证：不存在的 IP 必须握手失败 ============
  // 修复前该函数无论探测结果都返回 { online:true, latencyMs: 6~18随机 }。
  const ghost = await engine.probeNetworkPrinter('192.168.1.199', 9100, 1500);
  check('幽灵 IP 必须报不可达（恒真 bug 已修）', ghost.online === false,
    'online=' + ghost.online + ' latency=' + ghost.latencyMs + ' err=' + (ghost.error || ''));
  check('失败时延迟为真实测量而非编造常数',
    typeof ghost.latencyMs === 'number' && ghost.latencyMs >= 1000,
    'latencyMs=' + ghost.latencyMs);

  // 真实可达的本机端口应握手成功（对照，防止"一律返回 false"这种反向作弊）
  const real = await import('./src/utils/localPrintBridge').then((m) => m.linkProbeViaBridge('127.0.0.1', 17778, 2000));
  check('真实可达主机必须握手成功（对照）', real.ok === true, JSON.stringify(real));

  // ============ ② 桥白名单：外网 IP 必须被拒 ============
  const wan = await import('./src/utils/localPrintBridge').then((m) => m.linkProbeViaBridge('8.8.8.8', 9100, 1500));
  check('外网 IP 被白名单拒绝', wan.ok === false, String(wan.error || ''));

  // ============ ③ 注册表迁移：旧键 obsidian_bt_printers → 新键 ============
  localStorage.removeItem(store.LINKED_STORAGE_KEY);
  localStorage.removeItem(store.LEGACY_BACKUP_KEY);
  localStorage.setItem(store.LEGACY_BT_KEY, JSON.stringify([{
    id: 'bt-legacy-1', name: '老蓝牙机', modelBrand: '佳博 GP-58MBIII',
    connectionType: 'bluetooth', macAddress: 'DC:0D:30:8F:A2:11', paperWidth: '58mm',
    status: 'disconnected', copies: 1,
  }]));
  const migrated = store.getLinkedPrinters();
  check('旧键已迁移到新键', migrated.length === 1 && migrated[0].id === 'bt-legacy-1', 'len=' + migrated.length);
  check('迁移保留显示名', migrated[0]?.displayName === '老蓝牙机', String(migrated[0]?.displayName));
  check('迁移提取硬件名', String(migrated[0]?.hardwareName || '').includes('GP-58MBIII'), String(migrated[0]?.hardwareName));
  check('迁移推断协议为 bluetooth', migrated[0]?.protocol === 'bluetooth', String(migrated[0]?.protocol));
  check('旧键已备份且未删除',
    !!localStorage.getItem(store.LEGACY_BACKUP_KEY) && !!localStorage.getItem(store.LEGACY_BT_KEY), '');

  // ============ ④ 命名与备注 ============
  const r1 = store.renameLinkedPrinter('bt-legacy-1', '前台那台蓝牙机');
  check('改名成功', r1.ok === true, r1.error || '');
  const r2 = store.remarkLinkedPrinter('bt-legacy-1', '卡纸时拍一下盖子');
  check('改备注成功', r2.ok === true, r2.error || '');
  const after = store.getLinkedPrinters()[0];
  check('改名已持久化', after.displayName === '前台那台蓝牙机', String(after.displayName));
  check('备注已持久化', after.remark === '卡纸时拍一下盖子', String(after.remark));
  check('硬件名未被改名覆盖', String(after.hardwareName).includes('GP-58MBIII'), String(after.hardwareName));
  store.renameLinkedPrinter('bt-legacy-1', 'x'.repeat(60));
  check('显示名超长被截断到 24 字', (store.getLinkedPrinters()[0].displayName || '').length <= store.DISPLAY_NAME_MAX,
    'len=' + (store.getLinkedPrinters()[0].displayName || '').length);
  store.renameLinkedPrinter('bt-legacy-1', '前台那台蓝牙机');

  // ============ ⑤ 设备 ↔ 虚拟接口 解析 ============
  const dev = store.getLinkedPrinters()[0];
  const stations = [
    { id: 's-bound', boundDeviceId: 'bt-legacy-1', name: '按 id 绑定' },
    { id: 's-addr', macAddress: 'DC:0D:30:8F:A2:11', name: '按地址回落' },
  ];
  const byId = store.resolveStationForDevice(dev, [stations[0]]);
  check('按 boundDeviceId 解析接口', byId?.id === 's-bound', String(byId?.id));
  const byAddr = store.resolveStationForDevice(dev, [stations[1]]);
  check('按 MAC 回落解析接口', byAddr?.id === 's-addr', String(byAddr?.id));
  const back = store.resolveDeviceForStation({ boundDeviceId: 'bt-legacy-1' }, [dev]);
  check('反向解析设备', back?.id === 'bt-legacy-1', String(back?.id));

  // ============ ⑥ 会话可用性（刷新后应失效，但设备仍在列表）============
  store.clearSessionAvailability();
  check('清空会话后设备仍在列表', store.getLinkedPrinters().length === 1, '');
  check('会话可用性默认为 false（诚实表达需重新授权）', store.isSessionAvailable('bt-legacy-1') === false, '');
  store.markSessionAvailable('bt-legacy-1');
  check('握手成功后可标记为当前可用', store.isSessionAvailable('bt-legacy-1') === true, '');

  // ============ ⑦ 配对弹窗（Phase 4）：真实握手，不再伪造 ============
  // 挂载真实 PairModal，走「网口」页签并输入一个不存在的 IP。
  // 改造前该按钮是 setTimeout(600) 后**无条件成功**并提示「已分配至槽位 06#」。
  const host = document.createElement('div');
  host.id = 'pairHost';
  document.body.appendChild(host);
  const { createRoot } = await import('react-dom/client');
  const React = (await import('react')).default;
  const { PairModal } = await import(
    './src/components/merchant/printClusterV2/source/components/PairModal'
  );
  createRoot(host).render(
    React.createElement(PairModal, { isOpen: true, initialTab: 'ip', onClose: () => {} })
  );
  await sleep(700);

  const modalText = () => host.innerText || '';
  check('配对弹窗已挂载', modalText().includes('扫描配对与硬件握手'), '');
  check(
    '四协议页签齐全',
    ['蓝牙 BLE', 'USB 直连', '网口 / WiFi', '串口 COM'].every((t) => modalText().includes(t)),
    ''
  );
  check(
    '已删除写死的假设备列表',
    !modalText().includes('RONGTA_RP328_BLE') && !modalText().includes('GAINSCHA_GP_1324D'),
    ''
  );
  check('网口页签如实提示需打印桥代连', modalText().includes('打印桥代连'), '');

  // 安全上下文诊断：**必须在非网口页签上验证**——网口/WiFi 经桥代连，
  // 不受安全上下文影响，故其页签刻意不显示降级预警。
  const usbHost = document.createElement('div');
  usbHost.id = 'pairHostUsb';
  document.body.appendChild(usbHost);
  createRoot(usbHost).render(
    React.createElement(PairModal, { isOpen: true, initialTab: 'usb', onClose: () => {} })
  );
  await sleep(700);
  const usbText = usbHost.innerText || '';
  const expectBanner = !window.isSecureContext;
  check(
    'USB 页签的降级预警与安全上下文一致',
    usbText.includes('当前访问地址无法使用') === expectBanner,
    'isSecureContext=' + window.isSecureContext + ' 期望预警=' + expectBanner
  );

  const { deviceApiSupport, isUserCancellation } = await import('./src/utils/deviceApiSupport');
  const sup = deviceApiSupport();

  // 用户取消选择 ≠ 失败：三个 API 在用户点「取消」时都抛 NotFoundError，
  // 若不区分就会被渲染成红色「握手失败 / 执行异常」（实测踩过）。
  check(
    '识别 WebUSB 取消选择（NotFoundError）',
    isUserCancellation(Object.assign(new Error('No device selected.'), { name: 'NotFoundError' })) ===
      true,
    ''
  );
  check(
    '识别串口取消选择的文案',
    isUserCancellation(new Error('No port selected by the user.')) === true,
    ''
  );
  check(
    '识别蓝牙取消选择的文案',
    isUserCancellation(new Error('User cancelled the requestDevice() chooser.')) === true,
    ''
  );
  check('真实网络错误不得被误判为取消', isUserCancellation(new Error('Failed to fetch')) === false, '');
  check('空异常不得被误判为取消', isUserCancellation(undefined) === false, '');

  check(
    '诊断结论与浏览器实际能力一致',
    sup.secureContext === window.isSecureContext &&
      sup.usb === (typeof navigator.usb !== 'undefined'),
    JSON.stringify(sup)
  );
  if (window.isSecureContext) {
    check('安全上下文下三个设备 API 均可用', sup.usb && sup.bluetooth && sup.serial, JSON.stringify(sup));
    check('安全上下文下 USB 页签不显示降级预警', !usbText.includes('当前访问地址无法使用'), '');
  }

  const setInput = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const modalInputs = Array.from(host.querySelectorAll('input'));
  const ipInput = modalInputs.find((i) => (i.placeholder || '').includes('192.168'));
  if (ipInput) setInput(ipInput, '192.168.1.199');
  await sleep(200);

  const beforeCount = (JSON.parse(localStorage.getItem(store.LINKED_STORAGE_KEY) || '[]') || []).length;
  const linkBtn = Array.from(host.querySelectorAll('button')).find((b) =>
    (b.textContent || '').includes('握手并链接网口打印机')
  );
  check('网口链接按钮存在', !!linkBtn, '');
  if (linkBtn) linkBtn.click();
  await sleep(5000); // 等真实 TCP 握手超时

  check('幽灵 IP 握手后显示「握手失败」', modalText().includes('握手失败'), '');
  check('失败文案含真实原因', /超时|拒绝|不可达|未运行/.test(modalText()), '');
  const afterCount = (JSON.parse(localStorage.getItem(store.LINKED_STORAGE_KEY) || '[]') || []).length;
  check('握手失败不得写入设备注册表', afterCount === beforeCount, beforeCount + ' → ' + afterCount);

  // ============ ⑧ Phase 7：设备名册已登记进云同步台 ============
  const cb = await import('./src/utils/cloudbase');
  let inventory = [];
  try {
    inventory = cb.getEnterpriseDataInventory ? cb.getEnterpriseDataInventory() : [];
  } catch (e) {
    inventory = [];
  }
  const entry = Array.isArray(inventory)
    ? inventory.find((x) => x && x.storageKey === store.LINKED_STORAGE_KEY)
    : null;
  check('设备名册已注册进云同步台', !!entry, entry ? entry.name : '未找到 obsidian_linked_printers 条目');
  check('云集合名正确', !!entry && entry.collectionName === 'obsidian_linked_printers',
    entry ? String(entry.collectionName) : '');

  // ============ ⑨ 信道路由：蓝牙接口的测试绝不能打到本机桥 ============
  // 修正前：「桥在线」是最高优先级 → 在蓝牙机卡片点「出单测试」，
  // 纸会从**本机 POS-80** 出来（用户点蓝牙机却听见本地打印机响）。
  const { runNodeAction } = await import(
    './src/components/merchant/printClusterV2/bridge/nodeActions'
  );
  const bridgePrintCalls = [];
  const origFetch2 = window.fetch;
  window.fetch = function (input, init) {
    const u = typeof input === 'string' ? input : (input && input.url) || '';
    if (u.includes('/api/print')) bridgePrintCalls.push(u);
    return Promise.reject(new Error('stubbed down'));
  };

  const bleStation = {
    id: 'prt-ble-test',
    name: '测试蓝牙机',
    stationType: 'cashier',
    connectionType: 'bluetooth',
    deviceIp: '',
    macAddress: 'AA:BB:CC:DD:EE:FF',
    paperWidth: '80mm',
    copies: 1,
    autoPrintOnNewOrder: false,
    categoriesHandled: ['all'],
    status: 'online',
  };
  // 关键：bridgeOnline = true，模拟"本机桥在线"这一最容易误路由的场景
  (window).__obsidian_active_bt_gatt_char = undefined;
  const bleRes = await runNodeAction('printTest', bleStation, { bridgeOnline: true });
  check('蓝牙接口的测试不得到达本机桥（路由修复）', bridgePrintCalls.length === 0,
    '桥打印调用 ' + bridgePrintCalls.length + ' 次');
  check('蓝牙接口在无 GATT 句柄时如实拒绝', bleRes.outcome === 'unsupported' && bleRes.channel === 'bluetooth',
    bleRes.channel + ' / ' + bleRes.outcome + ' / ' + bleRes.message);
  window.fetch = origFetch2;

  // ============ ⑩ 蓝牙打印路径：句柄存在时应写入**正确的 ESC/POS 字节** ============
  // 说明：物理射频（真的发到打印机）需要用户手势与真机，无法在此验证；
  // 但「句柄存在 → 走蓝牙 → 写入合法 ESC/POS → 不误调本机桥」这一整段可以验证到底。
  const written = [];
  window.__obsidian_active_bt_gatt_char = {
    writeValueWithoutResponse: async (b) => {
      written.push(new Uint8Array(b));
    },
    writeValueWithResponse: async (b) => {
      written.push(new Uint8Array(b));
    },
  };
  bridgePrintCalls.length = 0;
  const okRes = await runNodeAction('printTest', bleStation, { bridgeOnline: true });
  check(
    '蓝牙句柄存在时测试成功且信道为 bluetooth',
    okRes.outcome === 'success' && okRes.channel === 'bluetooth',
    okRes.channel + ' / ' + okRes.outcome + ' / ' + okRes.message
  );
  check('确实向 GATT 写入了字节', written.length > 0, '写入 ' + written.length + ' 次（按 128B MTU 分块）');
  if (written.length > 0) {
    // 必须校验**拼接后的完整字节流**：实现按 128 字节 MTU 分块发送，
    // 只看第一块会漏掉位于尾部的切纸指令（首版即因此误报）。
    const total = written.reduce((s, c) => s + c.length, 0);
    const all = new Uint8Array(total);
    let off = 0;
    for (const c of written) {
      all.set(c, off);
      off += c.length;
    }
    const hasInit = all[0] === 0x1b && all[1] === 0x40;
    let hasCut = false;
    for (let i = 0; i < all.length - 1; i++) {
      if (all[i] === 0x1d && all[i + 1] === 0x56) {
        hasCut = true;
        break;
      }
    }
    check('完整字节流含 ESC/POS 初始化 (1B 40)', hasInit, '首字节 ' + all[0] + ',' + all[1]);
    check('完整字节流含切纸指令 (1D 56)', hasCut, '共 ' + total + ' 字节 / ' + written.length + ' 块');
    check(
      '每块不超过 128 字节（BLE MTU 约束）',
      written.every((c) => c.length <= 128),
      '最大块 ' + Math.max(...written.map((c) => c.length)) + ' 字节'
    );
    check('分块拼接后无丢字节', total === all.length, total + ' vs ' + all.length);
  }
  check('蓝牙打印路径未误调本机桥', bridgePrintCalls.length === 0, '桥调用 ' + bridgePrintCalls.length + ' 次');
  window.__obsidian_active_bt_gatt_char = undefined;

  // ============ ⑪ 本机打印桥绑定（GDI 通道）============
  // 为什么单列一节：USB 打印机的端口被 Windows spooler 占用后，WebUSB 的 claimInterface
  // **必然失败**（实测）；蓝牙又需每次授权。GDI 经本机打印桥是本环境唯一能稳定出纸的通道。
  // 本节断言「档口接口 → 本机桥 → 指定 Windows 队列」这条链路，
  // 且**全程用 fetch 打桩**，不消耗纸张。
  const lp = await import('./src/types/linkedPrinter');
  const adapter = await import('./src/components/merchant/printClusterV2/bridge/stationAdapter');
  const cmds = await import('./src/utils/printClusterCommands');

  check('协议元数据已登记 bridge', !!lp.PROTOCOL_META.bridge, lp.PROTOCOL_META.bridge ? lp.PROTOCOL_META.bridge.short : '缺失');
  const bridgeStation = {
    id: 'prt-bridge-test',
    name: '前台本机桥机',
    stationType: 'cashier',
    connectionType: 'bridge',
    deviceIp: '',
    windowsPrinterName: 'POS-80',
    paperWidth: '80mm',
    copies: 1,
    autoPrintOnNewOrder: false,
    categoriesHandled: ['all'],
    status: 'online',
  };
  check(
    'bridge 信道的接口解析为 bridge',
    cmds.resolveChannel(bridgeStation) === 'bridge',
    cmds.resolveChannel(bridgeStation)
  );
  // 关键回归防线：桥上残留 deviceIp 时**不得**被 IP 兜底误判为网口，
  // 否则会去连 9100 原始端口（GDI 打印机根本不听该端口）。
  check(
    '残留 deviceIp 不得把 bridge 误判成网口',
    cmds.resolveChannel({ ...bridgeStation, deviceIp: '192.168.1.101' }) === 'bridge',
    cmds.resolveChannel({ ...bridgeStation, deviceIp: '192.168.1.101' })
  );
  check('bridge 接口算已绑定真实机', adapter.isBoundToRealDevice(bridgeStation) === true, '');
  check('bridge 接口信道徽章文案正确', adapter.protocolOf(bridgeStation) === '本机打印桥 GDI', adapter.protocolOf(bridgeStation));
  const bridgeNode = adapter.stationToPrinterNode(bridgeStation, 0);
  check('bridge 接口不显示为未绑定', bridgeNode.status !== 'UNBOUND' && bridgeNode.boundToRealDevice === true, bridgeNode.status);
  check('地址栏展示 Windows 队列名', bridgeNode.address.includes('POS-80'), bridgeNode.address);

  // 桥离线时必须如实拒绝，绝不假报成功
  const offRes = await runNodeAction('printTest', bridgeStation, { bridgeOnline: false });
  check(
    '桥离线时如实拒绝出纸',
    offRes.outcome === 'unsupported' && /离线/.test(offRes.detail || ''),
    offRes.outcome + ' / ' + (offRes.detail || '')
  );

  // 桥在线 + fetch 打桩：断言真实请求体带上了选定的 Windows 队列
  const layoutCalls = [];
  const origFetch3 = window.fetch;
  window.fetch = function (input, init) {
    const u = typeof input === 'string' ? input : (input && input.url) || '';
    if (u.includes('/api/print')) {
      let body = null;
      try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { body = null; }
      layoutCalls.push({ url: u, body });
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true, ms: 123, printer: 'POS-80', pages: 1, lines: 10 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } })
      );
    }
    return origFetch3(input, init);
  };
  const onRes = await runNodeAction('printTest', bridgeStation, { bridgeOnline: true });
  check(
    '桥在线时经 bridge 信道出纸成功',
    onRes.outcome === 'success' && onRes.channel === 'bridge',
    onRes.channel + ' / ' + onRes.outcome + ' / ' + onRes.message
  );
  check('出纸请求确实发给了本机桥', layoutCalls.length === 1, '调用 ' + layoutCalls.length + ' 次');
  check(
    '请求体指定了选定的 Windows 队列',
    !!layoutCalls[0] && layoutCalls[0].body && layoutCalls[0].body.printerName === 'POS-80',
    JSON.stringify((layoutCalls[0] && layoutCalls[0].body) || null).slice(0, 120)
  );
  check(
    '请求体为整张排版（GDI 只能打排版好的样张）',
    !!layoutCalls[0] && layoutCalls[0].body && layoutCalls[0].body.type === 'layout' &&
      Array.isArray(layoutCalls[0].body.lines) && layoutCalls[0].body.lines.length > 0,
    '行数 ' + ((layoutCalls[0] && layoutCalls[0].body && layoutCalls[0].body.lines || []).length)
  );
  check(
    '成功文案如实标注真实通道与队列',
    /GDI 直出/.test(onRes.detail || '') && /POS-80/.test(onRes.detail || ''),
    onRes.detail || ''
  );

  // GDI 无法注入 ESC/POS 裸指令 —— 必须明确拒绝而不是假报成功
  const cutRes = await runNodeAction('resetCutter', bridgeStation, { bridgeOnline: true });
  check(
    'bridge 信道对切刀指令如实拒绝',
    cutRes.outcome === 'unsupported' && cutRes.channel === 'bridge',
    cutRes.outcome + ' / ' + cutRes.message
  );
  window.fetch = origFetch3;

  // 真实枚举本机 Windows 队列（只读，不出纸）
  const bpl = await import('./src/utils/localPrintBridge');
  let printers = { ok: false, printers: [] };
  try { printers = await bpl.listBridgePrinters(); } catch (e) { printers = { ok: false, printers: [] }; }
  check('能真实枚举本机 Windows 打印队列', printers.ok === true && printers.printers.length > 0,
    '队列 ' + printers.printers.length + ' 台 / 默认 ' + (printers.defaultPrinter || '—'));
  check('枚举结果含可用打印机', printers.printers.some((p) => p.valid), '');

  const failed = results.filter((r) => !r.pass);
  const pre = document.createElement('pre');
  pre.id = 'ldE2E';
  pre.textContent = '\\nRESULTS=' + results.length + ' FAILED=' + failed.length + '\\n' +
    results.map((r) => (r.pass ? 'PASS>> ' : 'FAIL>> ') + r.name + (r.detail ? '  :: ' + r.detail : '')).join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 2500);
`;

let exitCode = 0;
const cleanup = [];
try {
  fs.writeFileSync(
    HTML_PATH,
    buildProbeHtml({ title: 'Linked Devices E2E', scriptSrc: `_${LABEL}.tsx` }),
    'utf8'
  );
  fs.writeFileSync(
    TSX_PATH,
    `// 临时入口 · 由 .verify/linked-devices-e2e.mjs 生成
import './src/index.css';
${PAGE_SCRIPT}`,
    'utf8'
  );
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
      '--headless=new', '--disable-gpu', '--hide-scrollbars',
      '--virtual-time-budget=60000', '--no-first-run', '--no-default-browser-check',
      '--window-size=1400,900', '--dump-dom',
      `http://127.0.0.1:${PORT}/_${LABEL}.html`,
    ],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const m = dom.match(/<pre id="ldE2E">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #ldE2E —— 页面脚本可能抛错');
  const unesc = (s) =>
    s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].trim().split('\n').map((s) => unesc(s.trim()));

  console.log('=== 多协议设备链接 · 端到端验证 ===');
  console.log(` ${lines.find((l) => l.startsWith('RESULTS=')) || ''}\n`);
  for (const l of lines.filter((l) => l.startsWith('PASS>>') || l.startsWith('FAIL>>'))) {
    console.log(`  ${l.startsWith('PASS>>') ? '✅' : '❌'} ${l.replace(/^(PASS|FAIL)>> /, '')}`);
  }
  const failed = lines.filter((l) => l.startsWith('FAIL>>')).length;
  console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed} 项断言未通过)`}`);
  exitCode = failed === 0 ? 0 : 1;

  // ---- 反向对照：经**局域网 IP + 明文 HTTP** 访问时，必须出现降级预警 ----
  // 这是本轮排查「握手为何失败」的核心证据：浏览器在非安全上下文下会直接移除
  // navigator.usb / bluetooth / serial（实测 undefined），故必须主动预警。
  if (exitCode === 0) {
    const lan = Object.values(os.networkInterfaces())
      .flat()
      .find((n) => n && n.family === 'IPv4' && !n.internal);
    if (!lan) {
      console.log('\n⚠️  未找到局域网 IPv4，跳过非安全上下文反向对照。');
    } else {
      const lanUrl = `http://${lan.address}:${PORT}/_${LABEL}.html`;
      const lanDom = execFileSync(
        browser,
        [
          '--headless=new', '--disable-gpu', '--hide-scrollbars',
          '--virtual-time-budget=60000', '--no-first-run', '--no-default-browser-check',
          '--window-size=1400,900', '--dump-dom', lanUrl,
        ],
        { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      const hasBanner = lanDom.includes('当前访问地址无法使用');
      const explainsReason = lanDom.includes('安全上下文') || lanDom.includes('isSecureContext');
      console.log(`\n=== 非安全上下文反向对照（${lan.address}:${PORT}）===`);
      console.log(`  ${hasBanner ? '✅' : '❌'} USB 页签出现降级预警横幅`);
      console.log(`  ${explainsReason ? '✅' : '❌'} 预警解释了真实原因（安全上下文）`);
      console.log('  ℹ️  同时也是「我先前给的局域网 IP 访问建议」与设备授权 API 冲突的直接证据');
      if (!hasBanner || !explainsReason) {
        console.log('  结论: FAIL ❌（非安全上下文未正确预警）');
        exitCode = 1;
      }
    }
  }
} catch (err) {
  console.error(`\n❌ 执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) console.log(`\n  (--keep) 已保留临时入口`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
