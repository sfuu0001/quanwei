#!/usr/bin/env node
/**
 * 交互完整性审计（IA-2026-09-28）
 * ---------------------------------------------------------------------------
 * 四阶段：
 *   A 静态绑定盘点 —— 枚举全部可交互元素，读 React props 判定事件绑定缺失
 *   B 真点击响应采样 —— 逐按钮真实点击，观测 动效/Toast/请求/弹窗 任一响应
 *   C 交互状态覆盖 —— 搜索无结果 / 筛选空集 / 弹窗开关恢复
 *   D 链路闭环 —— 视图切换 / 弹窗可关闭性 / 外链死链
 * 全程 /api/print 与 /api/link/probe 走 fetch 打桩，不消耗纸张、不动真机。
 * 用法: node .verify/interaction-audit.mjs
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const LABEL = 'interaction-audit';
const PORT = process.env.PROBE_PORT || '3210';
const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);
const PNG_PATH = path.join(ROOT, '.verify', 'shot-interaction-audit.png');
const SHOT = process.argv.includes('--shot');
const wrapperClass = deriveWrapperClass(ROOT);

// 夹具与出单路由 e2e 保持一致（3 接口 + 2 设备 + 接管关闭）
const FIXTURE_STATIONS = [
  { id: 'prt-free', name: '未绑定测试档口', stationType: 'grill', modelBrand: '待绑定机型', paperWidth: '80mm', copies: 1, autoPrintOnNewOrder: false, categoriesHandled: ['skewers'], status: 'online', deviceIp: '' },
  { id: 'prt-master', name: '收银总控口', stationType: 'cashier', modelBrand: 'Windows 打印队列', paperWidth: '80mm', copies: 1, autoPrintOnNewOrder: false, categoriesHandled: ['all'], status: 'online', deviceIp: '' },
  { id: 'prt-other', name: '吧台饮品口', stationType: 'bar', modelBrand: '待绑定机型', paperWidth: '58mm', copies: 1, autoPrintOnNewOrder: false, categoriesHandled: ['drinks'], status: 'online', deviceIp: '' },
];
const FIXTURE_DEVICES = [
  { id: 'dev-bridge', hardwareName: 'POS-80', displayName: '前台小票机', protocol: 'bridge', windowsPrinterName: 'POS-80', paperWidth: '80mm', registered: true, linkedAt: new Date().toISOString() },
  { id: 'dev-ble', hardwareName: 'GP-58MBIII', displayName: '手持蓝牙机', protocol: 'bluetooth', macAddress: 'DC:0D:30:8F:A2:11', paperWidth: '58mm', registered: true, linkedAt: new Date().toISOString() },
];

const HEAD_SCRIPT = `<script>
(function () {
  window.__AUDIT__ = { fetches: [], errors: [] };
  var original = window.fetch;
  window.fetch = function (input, init) {
    var u = typeof input === 'string' ? input : (input && input.url) || '';
    // 记录全部 fetch（含真实桥探测），随后对打印/探测桩点返回模拟应答
    window.__AUDIT__.fetches.push({ url: u, type: 'fetch' });
    if ((u.indexOf('/api/print') >= 0 || u.indexOf('/api/link/probe') >= 0) && !(init && init.method === 'OPTIONS')) {
      var body = null;
      try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { body = null; }
      return Promise.resolve(new Response(
        JSON.stringify({ ok: true, ms: 111, printer: (body && body.printerName) || 'POS-80', pages: 1, lines: 12, bytes: 64 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ));
    }
    return original.apply(this, arguments);
  };
  window.addEventListener('error', function (e) { window.__AUDIT__.errors.push('ERR: ' + String(e.message || e.type)); });
  window.addEventListener('unhandledrejection', function (e) { window.__AUDIT__.errors.push('REJ: ' + String((e.reason && e.reason.message) || e.reason)); });
  try {
    localStorage.setItem('obsidian_printer_stations', ${JSON.stringify(JSON.stringify(FIXTURE_STATIONS))});
    localStorage.setItem('obsidian_linked_printers', ${JSON.stringify(JSON.stringify(FIXTURE_DEVICES))});
    localStorage.setItem('obsidian_auto_print_policy', ${JSON.stringify(JSON.stringify({ takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: '' }))});
  } catch (e) { /* ignore */ }
})();
</script>`;

const PAGE_SCRIPT = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const issues = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });
const issue = (sev, area, name, detail) => issues.push({ sev, area, name, detail: detail || '' });
const norm = (s) => String(s || '').replace(/[\\t\\n\\r\\f\\v ]+/g, ' ').trim();

let mutCount = 0;
new MutationObserver((m) => { mutCount += m.length; }).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });

function mountApp() {
  const React = window.__React;
  const { createRoot } = window.__ReactDOMClient;
  const App = window.__App;
  const hostEl = document.createElement('div');
  hostEl.id = 'auditHost';
  document.body.appendChild(hostEl);
  const wrap = ${wrapperClass ? `document.createElement('div')` : 'hostEl'};
  ${wrapperClass ? `wrap.className = ${JSON.stringify(wrapperClass)}; hostEl.appendChild(wrap);` : ''}
  const inner = document.createElement('div');
  inner.className = 'pcv2-root';
  ${wrapperClass ? 'wrap.appendChild(inner);' : ''}
  createRoot(inner).render(React.createElement(App));
}
function host() { return document.querySelector('#auditHost'); }
function reactProps(el) {
  const k = Object.keys(el).find((x) => x.indexOf('__reactProps$') === 0);
  return k ? el[k] : {};
}
function interactive() {
  return Array.from(host().querySelectorAll('button, a, input, select, textarea'));
}
function labelOf(el) {
  const t = norm(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? (el.placeholder || el.getAttribute('aria-label') || el.type) : el.textContent);
  return (t || el.getAttribute('aria-label') || el.title || '(无名)').slice(0, 46);
}
function overlaySet() {
  // 弹窗统一是 div.fixed.inset-0（非 portal，渲染在 App 树内）
  return Array.from(host().querySelectorAll('.fixed.inset-0'));
}
function toastText() {
  return norm(Array.from(document.querySelectorAll('div[class*="fixed"]')).map((d) => d.textContent).join(' '));
}

// ============ A. 静态绑定盘点 ============
function phaseA() {
  const els = interactive();
  const stats = { button: 0, a: 0, input: 0, select: 0, textarea: 0, withHandler: 0, disabled: 0 };
  const deadButtons = [];
  const deadLinks = [];
  const deadFields = [];
  for (const el of els) {
    const tag = el.tagName.toLowerCase();
    stats[tag] = (stats[tag] || 0) + 1;
    const p = reactProps(el);
    const handlers = ['onClick', 'onChange', 'onInput', 'onSubmit', 'onKeyDown', 'onPointerDown', 'onMouseDown'].filter((k) => typeof p[k] === 'function');
    const isDisabled = el.disabled || el.getAttribute('aria-disabled') === 'true';
    if (isDisabled) stats.disabled++;
    if (handlers.length) stats.withHandler++;
    if (tag === 'button' && handlers.length === 0 && !isDisabled) deadButtons.push(labelOf(el));
    if (tag === 'a') {
      const href = el.getAttribute('href');
      if (!href || href === '#' || href.indexOf('javascript:') === 0) deadLinks.push(labelOf(el) + ' [' + (href || '无href') + ']');
    }
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && handlers.length === 0 && !isDisabled && el.readOnly !== true) deadFields.push(tag + ':' + labelOf(el));
  }
  check('A 可交互元素盘点', els.length >= 20, JSON.stringify(stats));
  check('A 全部按钮均有事件绑定（或显式禁用）', deadButtons.length === 0, deadButtons.join(' | ') || '零死按钮');
  if (deadButtons.length) issue('P1', '事件绑定', '按钮无任何 onClick 绑定（点击无响应）', deadButtons.join(' | '));
  check('A 无死链（a 无 href / javascript:）', deadLinks.length === 0, deadLinks.join(' | ') || '零死链');
  if (deadLinks.length) issue('P1', '链接', '存在死链', deadLinks.join(' | '));
  check('A 输入控件均有 onChange 绑定', deadFields.length === 0, deadFields.join(' | ') || '零失联输入');
  if (deadFields.length) issue('P1', '表单', '输入控件未绑定 onChange（输入无效果）', deadFields.join(' | '));
  return els;
}

// ============ B. 真点击响应采样 ============
const SKIP_CLICK = /解绑|解除接管|删除|移除|停用|保存|确认|清空|重置|注销|启用接管|绑定设备|绑定选中|断开|恢复|复位|切刀|进纸|测试出单|出单|蜂鸣|静音|校准|唤醒|定位|补纸|重连|握手|扫描|枚举|配对|复制/;
async function phaseB() {
  const seen = new Set();
  const targets = [];
  for (const el of interactive()) {
    if (el.tagName !== 'BUTTON' || el.disabled) continue;
    // GlideSelect 是全选项常驻的 tablist：点击当前已选项（aria-selected）本就是 no-op，不采样
    if (el.getAttribute('aria-selected') === 'true') continue;
    const lb = labelOf(el);
    const key = lb;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push(lb);
  }
  let clicked = 0, responded = 0, skipped = 0, noResp = [];
  for (const lb of targets) {
    if (SKIP_CLICK.test(lb)) { skipped++; continue; }
    // 现场重新定位（重渲染后旧节点可能已脱离文档）；aria-selected 的当前项跳过（no-op 属设计）
    const el = Array.from(host().querySelectorAll('button')).find((b) => !b.disabled && b.getAttribute('aria-selected') !== 'true' && labelOf(b) === lb);
    if (!el || !el.isConnected) { continue; }
    const f0 = window.__AUDIT__.fetches.length;
    const m0 = mutCount;
    const ov0 = overlaySet().size;
    const t0 = toastText();
    clicked++;
    el.click();
    await sleep(900);
    const respondedNow = mutCount > m0 || window.__AUDIT__.fetches.length > f0 || overlaySet().length > ov0 || toastText() !== t0;
    if (respondedNow) responded++; else noResp.push(lb);
    // 弹窗生命周期：开了就必须能关回去（链路闭环）
    let guard = 0;
    while (overlaySet().length > ov0 && guard < 4) {
      guard++;
      const ov = overlaySet()[overlaySet().length - 1];
      const closer = Array.from(ov.querySelectorAll('button')).find((b) => {
        const t = norm(b.textContent) + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.title || '');
        return /关闭|取消|close|返回|×|✕/.test(t) || norm(b.textContent) === 'close';
      });
      if (closer) closer.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(500);
    }
    if (overlaySet().length > ov0) {
      issue('P1', '弹窗闭环', '弹窗「' + lb + '」打开后无法通过 关闭键/Escape 恢复', '点击 ' + lb + ' 后 overlay 滞留');
      // 强制恢复，避免污染后续采样
      for (const d of Array.from(overlaySet())) d.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(500);
    }
  }
  check('B 真点击采样完成', clicked >= 10, '点击 ' + clicked + ' / 有响应 ' + responded + ' / 跳过危险键 ' + skipped);
  check('B 被采样按钮全部有可观测响应', noResp.length === 0, noResp.join(' | ') || '全部响应');
  if (noResp.length) issue('P2', '点击响应', '以下按钮点击后无可观测响应（可能为纯视觉态或在隐藏容器内）', noResp.join(' | '));
  const skippedList = targets.filter((l) => SKIP_CLICK.test(l));
  check('B 破坏性/硬件键仅做绑定存在性核验（不真点）', skippedList.length >= 5, skippedList.join('、'));
}

// ============ C. 交互状态覆盖（空数据 / 搜索无结果 / 筛选空集） ============
async function phaseC() {
  // 搜索无结果
  const search = host().querySelector('input[placeholder*="搜索"]');
  if (search) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(search, '绝对不存在的节点XYZ');
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(900);
    const cardCount = host().querySelectorAll('div[class*="bg-white"] button[title*="固定展开控制面板"]').length;
    const hostText = norm(host().textContent);
    const hasEmptyHint = /暂无|没有|无结果|未找到|不匹配|0 台|空/.test(hostText);
    check('C 搜索无结果：列表清空', cardCount === 0, '可见卡片 ' + cardCount);
    check('C 搜索无结果：存在空态提示', hasEmptyHint, hasEmptyHint ? '有空态文案' : '无任何空态提示');
    if (!hasEmptyHint) issue('P2', '空态处理', '搜索无结果时没有空态提示（用户看到一片空白）', '卡片数 0 且无提示文案');
    setter.call(search, '');
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(700);
  } else {
    check('C 搜索框存在', false, '未找到搜索输入框');
    issue('P1', '表单', '工具栏搜索框缺失', '');
  }
  // 状态筛选空集：选「离线」（夹具里全部 online，必为空集）
  const glider = Array.from(host().querySelectorAll('button')).find((b) => norm(b.textContent).indexOf('全部') >= 0 && b.textContent.indexOf('待命中') < 0);
  if (glider) {
    glider.click();
    await sleep(600);
    const offlineOpt = Array.from(host().querySelectorAll('button')).find((b) => norm(b.textContent) === '离线' || (norm(b.textContent).indexOf('离线') >= 0 && b.textContent.indexOf('0') >= 0));
    if (offlineOpt) {
      offlineOpt.click();
      await sleep(800);
      const cardCount2 = host().querySelectorAll('button[title*="固定展开控制面板"]').length;
      const hasEmptyHint2 = /暂无|没有|无结果|未找到|不匹配|0 台|空/.test(norm(host().textContent));
      check('C 筛选空集：列表清空', cardCount2 === 0, '可见卡片 ' + cardCount2);
      check('C 筛选空集：存在空态提示', hasEmptyHint2, hasEmptyHint2 ? '有空态文案' : '无任何空态提示');
      if (!hasEmptyHint2) issue('P2', '空态处理', '筛选到空集时没有空态提示', '');
    } else {
      check('C 状态筛选可选「离线」', false, 'GlideSelect 下拉未出现离线项');
      issue('P2', '交互', '状态筛选下拉无法选出「离线」', '');
    }
    // 复位到全部
    const allBtn = Array.from(host().querySelectorAll('button')).find((b) => norm(b.textContent).indexOf('全部') >= 0);
    if (allBtn) { allBtn.click(); await sleep(600); }
  }
  // 加载/失败态：测通全网会真实发出探测（已打桩）→ 观测 Toast/遥测响应
  const ping = Array.from(host().querySelectorAll('button')).find((b) => norm(b.textContent).indexOf('测通全网') >= 0);
  if (ping) {
    const f0 = window.__AUDIT__.fetches.length;
    ping.click();
    await sleep(1500);
    check('C 全网测通真实发出探测请求', window.__AUDIT__.fetches.length > f0, '新增 ' + (window.__AUDIT__.fetches.length - f0) + ' 次请求');
  }
}

// ============ D. 链路闭环（视图切换 / 配对弹窗页签） ============
async function phaseD() {
  // GlideSelect 视图切换（选项按钮带图标连字前缀，如 grid_view卡片矩阵，用 contains 匹配）
  async function switchView(target) {
    const trigger = Array.from(host().querySelectorAll('button')).find((b) => /grid_view|table_rows|view_carousel|卡片矩阵|表单列表|横向画廊/.test(norm(b.textContent)));
    if (!trigger) return false;
    trigger.click();
    await sleep(500);
    const opt = Array.from(host().querySelectorAll('button')).find((b) => {
      const t = norm(b.textContent);
      return t.indexOf(target) >= 0 && t.length <= target.length + 14;
    });
    if (!opt) return false;
    opt.click();
    await sleep(800);
    return true;
  }
  const sw1 = await switchView('表单列表');
  check('D 视图切换：卡片矩阵 → 表单列表', sw1, sw1 ? '已切到列表' : '下拉项未找到或切换失败');
  if (!sw1) issue('P2', '链路闭环', '视图切换到表单列表失败', '');
  const sw2 = await switchView('横向画廊');
  const galleryVisible = /弯曲|滚动|画廊|属性面板/.test(norm(host().textContent));
  check('D 视图切换：→ 横向画廊（含属性面板）', sw2 && galleryVisible, sw2 ? (galleryVisible ? '画廊+属性面板可见' : '画廊容器未见属性面板') : '切换失败');
  const sw3 = await switchView('卡片矩阵');
  const backTrigger = Array.from(host().querySelectorAll('button')).find((b) => /grid_view|卡片矩阵/.test(norm(b.textContent)));
  check('D 视图切换：→ 回卡片矩阵（可返回）', sw3 && !!backTrigger && backTrigger.getAttribute('aria-selected') === 'true', sw3 ? '已回到矩阵（当前项 aria-selected）' : '切换失败');
  if (!sw3) issue('P1', '链路闭环', '无法切回卡片矩阵视图', '');
  // 配对弹窗生命周期 + 页签（页签文案：1. 蓝牙 BLE / 2. USB 直连 / 3. 网口 / WiFi / 4. 串口 COM / 5. 本机打印桥）
  const pairBtn = Array.from(host().querySelectorAll('button')).find((b) => /配对|扫描并添加/.test(norm(b.textContent)));
  if (pairBtn) {
    const ovBefore = overlaySet().length;
    pairBtn.click();
    await sleep(900);
    const ov = overlaySet();
    check('D 配对弹窗可打开', ov.length > ovBefore, 'overlay ' + ov.length + ' 个');
    const ovEl = ov[ov.length - 1];
    const ovText = ovEl ? norm(ovEl.textContent) : '';
    const tabs = /蓝牙/.test(ovText) && /USB/.test(ovText) && /网口/.test(ovText) && /串口/.test(ovText) && /本机打印桥/.test(ovText);
    check('D 配对弹窗 5 个协议页签齐全', tabs, tabs ? '蓝牙/USB/网口/串口/桥' : '页签不全: ' + ovText.slice(0, 80));
    if (!tabs) issue('P1', '链路闭环', '配对弹窗协议页签缺失', '');
    // 逐页签切换（页签按钮含「N. 标签」文案，用 contains + 长度上限匹配）
    const tabLabels = ['蓝牙', 'USB', '网口', '串口', '本机打印桥'];
    const tabBtns = ovEl ? tabLabels.map((lb) => Array.from(ovEl.querySelectorAll('button')).find((b) => {
      const t = norm(b.textContent);
      return t.indexOf(lb) >= 0 && t.length <= lb.length + 12;
    })).filter(Boolean) : [];
    let tabOk = 0;
    for (const tb of tabBtns) { tb.click(); await sleep(350); tabOk++; }
    check('D 协议页签逐一切换无报错', tabOk >= 5 && window.__AUDIT__.errors.length === 0, '切换 ' + tabOk + ' 个页签 / JS错误 ' + window.__AUDIT__.errors.length);
    if (tabOk < 5) issue('P2', '交互', '配对弹窗页签少于 5 个或切换异常', '定位到 ' + tabOk + ' 个页签');
    // 关闭
    const closeBtn = ovEl ? Array.from(ovEl.querySelectorAll('button')).find((b) => /关闭|×|✕|close/.test(norm(b.textContent) + ' ' + (b.getAttribute('aria-label') || ''))) : null;
    if (closeBtn) closeBtn.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(700);
    check('D 配对弹窗可关闭（链路闭环）', overlaySet().length === ovBefore, '剩余 overlay ' + overlaySet().length);
    if (overlaySet().length > ovBefore) issue('P1', '弹窗闭环', '配对弹窗无法关闭', '');
  } else {
    check('D 配对入口存在', false, '未找到配对按钮');
    issue('P1', '链路闭环', '配对入口按钮缺失', '');
  }
  // 剪贴板失败必须诚实降级（本环境无剪贴板权限 —— 恰好是真失败态验证）
  const copyBtn = Array.from(host().querySelectorAll('button')).find((b) => /复制/.test(norm(b.textContent)));
  if (copyBtn) {
    copyBtn.click();
    let t = '';
    for (let i = 0; i < 6; i++) { await sleep(400); const cur = toastText(); if (cur) t = cur; }
    check('D 剪贴板被拒时如实报失败（不假报成功）', /复制失败|拒绝|失败/.test(t), t.slice(0, 80) || '(2.4s 内未见任何 Toast)');
  }
  // JS 运行时错误
  check('D 全程零 JS 运行时错误', window.__AUDIT__.errors.length === 0, window.__AUDIT__.errors.slice(0, 5).join(' | ') || '零错误');
  if (window.__AUDIT__.errors.length) issue('P1', '运行时', '页面产生 JS 运行时错误', window.__AUDIT__.errors.slice(0, 8).join(' | '));
}

setTimeout(async () => {
  try {
    mountApp();
    await sleep(1600); // 等挂载与初始化探测完成
    phaseA();
    await phaseB();
    await phaseC();
    await phaseD();
  } catch (e) {
    issue('P0', '审计器', '审计脚本自身异常（结果不完整）', String((e && e.stack) || e).slice(0, 400));
  }
  const failed = results.filter((r) => !r.pass);
  const pre = document.createElement('pre');
  pre.id = 'auditOut';
  pre.setAttribute('data-audit-ignore', '1');
  pre.textContent = '\\nRESULTS=' + results.length + ' FAILED=' + failed.length + ' ISSUES=' + issues.length + '\\n' +
    results.map((r) => (r.pass ? 'PASS>> ' : 'FAIL>> ') + r.name + (r.detail ? '  :: ' + r.detail : '')).join('\\n') + '\\n' +
    'ISSUES>>\\n' + issues.map((i) => i.sev + ' | ' + i.area + ' | ' + i.name + (i.detail ? ' | ' + i.detail : '')).join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 300);
`;

function buildTsx() {
  return `// 临时入口 · 由 .verify/interaction-audit.mjs 生成，禁止手工编辑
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
  console.log(`=== 交互完整性审计（IA-2026-09-28） ===`);
  fs.writeFileSync(HTML_PATH, buildProbeHtml({
    title: `Interaction Audit · ${LABEL}`,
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
    '--virtual-time-budget=180000',
    '--no-first-run', '--no-default-browser-check',
    '--window-size=1600,1400',
  ];
  const dom = execFileSync(browser, [...args, '--dump-dom', `http://127.0.0.1:${PORT}/_${LABEL}.html`],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

  const m = dom.match(/<pre id="auditOut"([^>]*)>([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #auditOut —— 页面脚本可能抛错');
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
  const lines = m[2].trim().split('\n').map((s) => unesc(s.trim()));
  const summary = lines.find((l) => l.startsWith('RESULTS='));
  console.log(` ${summary || ''}\n`);
  for (const l of lines.filter((l) => l.startsWith('PASS>>') || l.startsWith('FAIL>>'))) {
    console.log(`  ${l.startsWith('PASS>>') ? '✅' : '❌'} ${l.replace(/^(PASS|FAIL)>> /, '')}`);
  }
  const issueLines = lines.filter((l) => l.startsWith('ISSUES>>') || /^(P0|P1|P2|P3) \|/.test(l));
  if (issueLines.length) {
    console.log(`\n  —— 问题清单（按严重度） ——`);
    for (const l of issueLines) console.log('  ' + l.replace('ISSUES>>', ''));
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
  for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
