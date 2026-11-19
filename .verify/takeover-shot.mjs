#!/usr/bin/env node
/**
 * 单机接管模式 · 状态截图
 * 在页面加载前预置 policy，使界面直接以「接管中」态启动，用于视觉复核。
 * 用法: node .verify/takeover-shot.mjs [--alert]
 *   --alert  预置一个离线的收纳接口，截取「告警态」
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { buildProbeHtml, deriveWrapperClass, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const VERIFY = path.join(ROOT, '.verify');
const ALERT = process.argv.includes('--alert');
const LABEL = ALERT ? 'takeover-alert' : 'takeover-on';
const PORT = process.env.PROBE_PORT || '3210';

const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);
const PNG_PATH = path.join(VERIFY, `shot-${LABEL}.png`);

// 预置策略：让界面直接进入接管中（--alert 时指向一个离线接口以触发告警态）
const preset = ALERT
  ? { takeoverEnabled: true, takeoverStationId: 'prt-offline-demo' }
  : { takeoverEnabled: true, takeoverStationId: 'prt-grill' };

const HEAD = `<script>
(function () {
  var preset = ${JSON.stringify(preset)};
  var base = {
    autoPrintEnabled: true, preferBluetoothIfConnected: false,
    soundBuzzerOnNewOrder: false, printCopies: 1,
    takeoverEnabled: false, takeoverStationId: '', takeoverStartedAt: ''
  };
  var policy = Object.assign({}, base, preset, { takeoverStartedAt: new Date(Date.now() - 754000).toISOString() });
  try {
    localStorage.setItem('obsidian_auto_print_policy', JSON.stringify(policy));
    ${ALERT ? `// 告警态：注入一个离线的收纳接口，模拟「机器故障被拔线」
    var stations = JSON.parse(localStorage.getItem('obsidian_printer_stations') || 'null');
    if (!stations) {
      stations = [{ id: 'prt-offline-demo', name: '后厨炭烤档口飞单机（故障离线）', stationType: 'grill',
        connectionType: 'network', deviceIp: '192.168.1.101', port: 9100, paperWidth: '80mm',
        copies: 1, autoPrintOnNewOrder: true, categoriesHandled: ['skewers','western'], status: 'offline' }];
    } else {
      stations = stations.map(function (s, i) { return i === 0 ? Object.assign({}, s, { status: 'offline' }) : s; });
    }
    localStorage.setItem('obsidian_printer_stations', JSON.stringify(stations));` : ''}
  } catch (e) {}
})();
</script>`;

const wrapperClass = deriveWrapperClass(ROOT);
fs.writeFileSync(
  HTML_PATH,
  buildProbeHtml({ title: `Takeover ${LABEL}`, scriptSrc: `_${LABEL}.tsx`, headScript: HEAD }),
  'utf8'
);
fs.writeFileSync(
  TSX_PATH,
  `// 临时入口 · 由 .verify/takeover-shot.mjs 生成
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { PrintClusterV2 } from './src/components/merchant/printClusterV2/PrintClusterV2';
createRoot(document.getElementById('root')!).render(
  ${wrapperClass ? `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },` : ''}React.createElement(PrintClusterV2)${wrapperClass ? ')' : ''}
);
`,
  'utf8'
);

try {
  const browser = findBrowser();
  execFileSync(
    browser,
    [
      '--headless=new', '--disable-gpu', '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--virtual-time-budget=9000',
      `--screenshot=${PNG_PATH}`,
      '--window-size=1600,1400',
      `http://127.0.0.1:${PORT}/_${LABEL}.html`,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  console.log(`✅ 截图: ${path.relative(ROOT, PNG_PATH)}`);
} finally {
  for (const f of [HTML_PATH, TSX_PATH]) {
    try { fs.unlinkSync(f); } catch { /* ignore */ }
  }
}
