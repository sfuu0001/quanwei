#!/usr/bin/env node
/**
 * 设备重复与同名区分验证（IA-2026-09-28 收纳接口同名修复）
 * ---------------------------------------------------------------------------
 * 断言：
 *   ① upsertLinkedPrinter 同物理身份（同 MAC/同队列）再链接 → 合并为一行，id 不变（绑定不悬空）
 *   ② 用户没填显示名/备注时，合并不清掉既有值
 *   ③ dedupeLinkedPrinters 存量重复 → 幂等合并 + 接口 boundDeviceId 重指向
 *   ④ deviceLabelDistinct：同名多机自动追加寻址尾段；无重名原样返回
 * 用法: node .verify/device-dedupe-probe.mjs
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const LABEL = 'device-dedupe-probe';
const PORT = process.env.PROBE_PORT || '3210';
const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);
const wrapperClass = deriveWrapperClass(ROOT);

const PAGE_SCRIPT = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail: detail || '' });

setTimeout(async () => {
  try {
    const store = await import('./src/utils/linkedPrinterStore');
    const { deviceIdentityKey, deviceLabelDistinct } = await import('./src/types/linkedPrinter');

    // ---- 干净夹具：1 台桥设备 + 1 台蓝牙机；另造 1 个被接口绑定的重复蓝牙条目 ----
    const base = [
      { id: 'dev-bridge', hardwareName: 'POS-80', displayName: '前台小票机', protocol: 'bridge', windowsPrinterName: 'POS-80', paperWidth: '80mm', registered: true, linkedAt: '2026-09-28T01:00:00.000Z' },
      { id: 'dev-ble-1', hardwareName: 'Printer_6BAD', protocol: 'bluetooth', macAddress: 'weQWuSpBuiPm77an/9i0=', paperWidth: '58mm', registered: true, linkedAt: '2026-09-28T02:00:00.000Z', displayName: ' 后厨飞单机 ', remark: '旧备注' },
      // 同一台蓝牙机（同 MAC）被重复链接产生的重复行（新 id、无显示名、无备注、握手更新）
      { id: 'dev-ble-2', hardwareName: 'Printer_6BAD', protocol: 'bluetooth', macAddress: 'weQWuSpBuiPm77an/9i0=', paperWidth: '58mm', registered: true, linkedAt: '2026-09-28T03:00:00.000Z', lastHandshake: { ok: true, at: '2026-09-28T03:00:00.000Z', channel: 'bluetooth', detail: '新握手' } },
      // 另一台真机：同型号同名、不同 MAC（不应被合并，但显示要能区分）
      { id: 'dev-ble-3', hardwareName: 'Printer_6BAD', protocol: 'bluetooth', macAddress: '1Tr+wFmHcT+34cx3D9Xuj9g=', paperWidth: '58mm', registered: true, linkedAt: '2026-09-28T03:30:00.000Z' },
    ];
    localStorage.setItem('obsidian_linked_printers', JSON.stringify(base));
    // 一个接口绑定在被合并的 id（dev-ble-2）上 —— 合并后必须重指向 dev-ble-1
    localStorage.setItem('obsidian_printer_stations', JSON.stringify([
      { id: 's1', name: '烧烤档口', stationType: 'grill', categoriesHandled: ['skewers'], status: 'online', deviceIp: '', boundDeviceId: 'dev-ble-2', connectionType: 'bluetooth' },
    ]));

    // ---- ① 身份键 ----
    check('①-1 同 MAC → 同一身份键', deviceIdentityKey(base[1]) === deviceIdentityKey(base[2]), JSON.stringify(deviceIdentityKey(base[1])));
    check('①-2 同名不同 MAC → 不同身份键', deviceIdentityKey(base[1]) !== deviceIdentityKey(base[3]), '');
    check('①-3 无寻址信息 → null（退回按 id）', deviceIdentityKey({ protocol: 'bluetooth' }) === null, '');

    // ---- ② 存量合并 + 绑定重指向 ----
    const deduped = store.dedupeLinkedPrinters();
    const bleRows = deduped.filter((d) => d.macAddress === 'weQWuSpBuiPm77an/9i0=');
    check('②-1 同一台机重复两行 → 合并为一行', bleRows.length === 1, '剩余 ' + bleRows.length + ' 行 / 总数 ' + deduped.length);
    check('②-2 保留最早链接条目的 id（dev-ble-1）', bleRows[0] && bleRows[0].id === 'dev-ble-1', String(bleRows[0] && bleRows[0].id));
    check('②-3 不同 MAC 的同名机不误伤（仍在列）', deduped.some((d) => d.id === 'dev-ble-3'), '');
    check('②-4 显示名/备注保留既有值', bleRows[0] && bleRows[0].displayName === '后厨飞单机' && bleRows[0].remark === '旧备注', JSON.stringify({ n: bleRows[0] && bleRows[0].displayName, r: bleRows[0] && bleRows[0].remark }));
    check('②-5 握手结果取较新一次', bleRows[0] && bleRows[0].lastHandshake && bleRows[0].lastHandshake.at === '2026-09-28T03:00:00.000Z', JSON.stringify(bleRows[0] && bleRows[0].lastHandshake && bleRows[0].lastHandshake.at));
    const s1 = JSON.parse(localStorage.getItem('obsidian_printer_stations')).find((s) => s.id === 's1');
    check('②-6 接口绑定重指向（dev-ble-2 → dev-ble-1）', s1 && s1.boundDeviceId === 'dev-ble-1', JSON.stringify(s1 && s1.boundDeviceId));
    // 幂等：再跑一次不再变化
    const again = store.dedupeLinkedPrinters();
    check('②-7 幂等（二次执行零变化）', again.length === deduped.length && JSON.stringify(again.map((d) => d.id)) === JSON.stringify(deduped.map((d) => d.id)), '');

    // ---- ③ upsert 同身份再链接 → 合并且 id 恒定 ----
    const before = store.getLinkedPrinters().find((d) => d.macAddress === 'weQWuSpBuiPm77an/9i0=');
    store.upsertLinkedPrinter({
      id: 'link-freshbrandnew', hardwareName: 'Printer_6BAD', protocol: 'bluetooth',
      macAddress: 'weQWuSpBuiPm77an/9i0=', paperWidth: '58mm', registered: true,
      linkedAt: '2026-09-28T04:00:00.000Z',
      lastHandshake: { ok: true, at: '2026-09-28T04:00:00.000Z', channel: 'bluetooth', detail: '再链一次' },
    });
    const after = store.getLinkedPrinters();
    const afterRow = after.find((d) => d.macAddress === 'weQWuSpBuiPm77an/9i0=');
    check('③-1 再链接不新增行', after.length === deduped.length, after.length + ' vs ' + deduped.length);
    check('③-2 id 恒定（绑定永不悬空）', afterRow.id === before.id, afterRow.id + ' vs ' + before.id);
    check('③-3 用户显示名不被空值清掉', afterRow.displayName === '后厨飞单机', JSON.stringify(afterRow.displayName));

    // ---- ④ 同名区分标签 ----
    const list = store.getLinkedPrinters();
    const sameNameRows = list.filter((d) => d.hardwareName === 'Printer_6BAD');
    const labels = sameNameRows.map((d) => deviceLabelDistinct(d, list));
    const uniq = new Set(labels);
    check('④-1 同名机标签互不相同（可分辨）', labels.length >= 2 && uniq.size === labels.length, labels.join(' | '));
    const bridge = list.find((d) => d.id === 'dev-bridge');
    check('④-2 无重名时标签原样（不加噪声）', deviceLabelDistinct(bridge, list) === '前台小票机', deviceLabelDistinct(bridge, list));

    // ---- ⑤ UI 视角：选择器里不再出现重复行（挂真实组件渲染） ----
    const React = window.__React;
    const { createRoot } = window.__ReactDOMClient;
    const App = window.__App;
    const host = document.createElement('div');
    host.id = 'ddHost';
    document.body.appendChild(host);
    const inner = document.createElement('div');
    inner.className = 'pcv2-root';
    host.appendChild(inner);
    createRoot(inner).render(React.createElement(App));
    await sleep(1600);
    // 打开总控卡收纳选择器
    const trigger = Array.from(document.querySelectorAll('#ddHost button')).find((b) => norm(b.textContent).indexOf('expand_more') >= 0);
    if (trigger) trigger.click();
    await sleep(800);
    // 同一台机只剩一行（显示名「后厨飞单机」），另一台同名机显示「Printer_6BAD·尾段」——共 2 行
    // （Portal 化后选择器内容在 body 直下浮层里；排除「出单去向」药丸与连接管理面板）
    const pickerPop = Array.from(document.body.children).find(
      (d) => d.tagName === 'DIV' && norm(d.textContent).indexOf('已链接设备（真实打印机）') >= 0
    );
    const rows = pickerPop
      ? Array.from(pickerPop.querySelectorAll('button')).filter((b) => /Printer_6BAD|后厨飞单机/.test(norm(b.textContent)))
      : [];
    check('⑤ 选择器内该物理设备行数 = 2（重复合并 + 同名区分）', rows.length === 2, '实际 ' + rows.length + ' 行: ' + rows.map((b) => norm(b.textContent).slice(0, 30)).join(' | '));
  } catch (e) {
    check('探针自身异常', false, String((e && e.stack) || e).slice(0, 300));
  }

  const failed = results.filter((r) => !r.pass);
  const pre = document.createElement('pre');
  pre.id = 'ddOut';
  pre.textContent = '\\nRESULTS=' + results.length + ' FAILED=' + failed.length + '\\n' +
    results.map((r) => (r.pass ? 'PASS>> ' : 'FAIL>> ') + r.name + (r.detail ? '  :: ' + r.detail : '')).join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 300);

function norm(s) { return String(s || '').replace(/[\\t\\n\\r\\f\\v ]+/g, ' ').trim(); }
`;

function buildTsx() {
  return `// 临时入口 · 由 .verify/device-dedupe-probe.mjs 生成，禁止手工编辑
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
  console.log(`=== 设备重复与同名区分验证 ===`);
  fs.writeFileSync(HTML_PATH, buildProbeHtml({ title: `Device Dedupe Probe`, scriptSrc: `_${LABEL}.tsx` }), 'utf8');
  fs.writeFileSync(TSX_PATH, buildTsx(), 'utf8');
  cleanup.push(HTML_PATH, TSX_PATH);

  let online = false;
  try { online = (await fetch(`http://127.0.0.1:${PORT}/_${LABEL}.html`)).ok; } catch { /* offline */ }
  if (!online) throw new Error(`dev server 未在线（端口 ${PORT}）`);

  const browser = findBrowser();
  const args = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--virtual-time-budget=120000', '--no-first-run', '--no-default-browser-check', '--window-size=1600,1400'];
  const dom = execFileSync(browser, [...args, '--dump-dom', `http://127.0.0.1:${PORT}/_${LABEL}.html`], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const m = dom.match(/<pre id="ddOut">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #ddOut —— 页面脚本可能抛错');
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].trim().split('\n').map((s) => unesc(s.trim()));
  console.log(` ${lines.find((l) => l.startsWith('RESULTS=')) || ''}\n`);
  for (const l of lines.filter((l) => l.startsWith('PASS>>') || l.startsWith('FAIL>>'))) {
    console.log(`  ${l.startsWith('PASS>>') ? '✅' : '❌'} ${l.replace(/^(PASS|FAIL)>> /, '')}`);
  }
  const failed = lines.filter((l) => l.startsWith('FAIL>>')).length;
  console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed} 项断言未通过)`}`);
  exitCode = failed === 0 ? 0 : 1;
} catch (err) {
  console.error(`\n❌ 执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
