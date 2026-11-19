#!/usr/bin/env node
/**
 * 出单链路防漂移静态闸门 (Direct-Send Drift Guard)
 * 编号: OPT-PRT-2026-001 配套闸门 · 批次四
 *
 * 无需浏览器、无需依赖，静态扫描源码，防止「绕过统一出单器直发」这类缺陷复发。
 * 直接运行:  node .verify/guard-direct-send.mjs
 *           node .verify/guard-direct-send.mjs --baseline   # 记录当前违规数为新基线
 * 退出码:    0 = PASS, 1 = FAIL
 *
 * 背景（为什么要这个闸门）:
 *   `dispatchOrderToStation` 是订单出单的**唯一**入口，它内部会把「档口配置 +
 *   绑定设备协议」收敛成一条信道，再交给 L4 传输适配器。历史上问题从来不是
 *   「resolveChannel 判错」，而是**有人没调用它、自己另写了一套传输**：
 *     · autoPrintDispatcherEngine 场景 B 曾直接读 connectionType 且不认识 'bridge'
 *     · MerchantPrintingHub 曾硬编码兜底 IP 192.168.1.200
 *   → 结论：这类缺陷靠人眼 review 抓不住，必须静态拦。
 *
 * 检查项:
 *   D1  出口函数调用点必须位于允许的层（L4 适配器 / 设备接入层 L0）
 *   D2  每个越层调用点必须有 `gate:allow-direct-send` 豁免注释 + 书面理由
 *   D3  豁免注释必须写明理由（同段落内含「豁免理由」且长度足够），禁止空壳豁免
 *   D4  禁止硬编码演示 IP 兜底（192.168.x / 10.0.x / 172.16-31.x 出现在直发参数位）
 *   D5  链接/握手主流程不得出现 `requestDevice` / `requestPort` 系统选择器调用；
 *      「首次授权」入口可凭 `gate:allow-first-grant` + 书面理由豁免
 *      （2026-09-28 用户裁决：无豁免时 USB/串口/蓝牙在未授权过设备时永远无法配对）
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');

// ---- 被视为「L4 传输出口」的函数：调用它们即等于直接下发字节 ----
const SEND_SINK = [
  'sendBytesToNetworkOrWifi',
  'sendBytesToUsbDevice',
  'sendBytesToBluetooth',
  'printTcpRawViaBridge',
  'dispatchClusterAction',
];

// ---- 允许无豁免即调用这些出口的目录（层级白名单） ----
// 依据方案 OPT-PRT-2026-001 §3 五层管道：
//   L4 传输适配器本体 / 打印桥客户端 → 它们**就是**那层的实现，天然直发
//   L0 设备探测层 → 探测期尚无 Order 上下文，只做自检页探活
//   硬件指令层（P2）→ 与订单出单是**两条平行管道**，不下发小票，只发切纸/蜂鸣/走纸
const LAYER_WHITELIST = [
  // L4：传输出口与桥客户端本体
  'src/utils/escpos.ts',
  'src/utils/printBridgeClient.ts',
  'src/utils/localPrintBridge.ts',
  // L4：硬件指令层（P2）—— 独立于订单出单管道
  'src/utils/printClusterCommands.ts',
  // L0：设备探测 / 接入层
  'src/utils/printerAutoDetectEngine.ts',
  'src/components/merchant/printClusterV2/bridge/',
  // 统一出单器本体：L1/L2/L3 收敛处，它调用 L4 是设计意图
  'src/utils/stationTicketDispatch.ts',
  'src/utils/autoPrintDispatcherEngine.ts',
];

// ---- 豁免标记 ----
const EXEMPT_TAG = 'gate:allow-direct-send';

// ---- 私有网段（硬编码演示 IP 兜底） ----
const PRIVATE_IP_RE = /\b(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/;

let failed = 0;
const ok = (m) => console.log(`  ✅ ${m}`);
const bad = (m) => {
  console.log(`  ❌ ${m}`);
  failed++;
};
const warn = (m) => console.log(`  ⚠️  ${m}`);

// ---------- 收集源文件 ----------
function collect(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collect(p, acc);
    else if (/\.(ts|tsx)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const norm = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const inWhitelist = (rel) => LAYER_WHITELIST.some((w) => (w.endsWith('/') ? rel.startsWith(w) : rel === w));

const files = collect(SRC);
console.log(`\n🔍 出单链路防漂移闸门 · 扫描 ${files.length} 个源文件\n`);

// ---------- D1 / D2 / D3：出口调用点 + 豁免 ----------
const violations = [];
const exemptions = [];

for (const f of files) {
  const rel = norm(f);
  if (inWhitelist(rel)) continue;

  const lines = fs.readFileSync(f, 'utf8').split('\n');

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    // 跳过注释行本身（含豁免说明里的函数名）
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    // 跳过 import / type 引用
    if (/^\s*(import|export)\b/.test(line) || /\btype\s+\w+\s*=/.test(line)) return;

    for (const sink of SEND_SINK) {
      if (!new RegExp(`\\b${sink}\\s*\\(`).test(line)) continue;

      // 向上回溯 12 行找豁免注释（允许注释写在调用前多行）
      const from = Math.max(0, i - 12);
      const context = lines.slice(from, i + 1).join('\n');
      const hasTag = context.includes(EXEMPT_TAG);

      if (!hasTag) {
        violations.push({ rel, line: i + 1, sink, text: trimmed });
        continue;
      }

      // D3：豁免必须带理由
      const tagIdx = context.lastIndexOf(EXEMPT_TAG);
      const afterTag = context.slice(tagIdx);
      const reasonOk = /豁免理由/.test(afterTag) && afterTag.replace(/\W/g, '').length >= 40;
      if (!reasonOk) {
        violations.push({
          rel,
          line: i + 1,
          sink,
          text: trimmed,
          why: '豁免注释存在但缺少「豁免理由」或理由过短（禁止空壳豁免）',
        });
      } else {
        exemptions.push({ rel, line: i + 1, sink });
      }
    }
  });
}

console.log('📋 D1/D2/D3 · 越层直发与豁免');
if (violations.length === 0) {
  ok(`零未豁免越层直发（${exemptions.length} 处已书面豁免）`);
  for (const e of exemptions) {
    console.log(`      · ${e.rel}:${e.line}  ${e.sink}`);
  }
} else {
  for (const v of violations) {
    bad(`${v.rel}:${v.line} 未豁免直发 ${v.sink}()`);
    console.log(`         ${v.text}`);
    if (v.why) console.log(`         ↳ ${v.why}`);
    console.log(`         ↳ 修法：改走 dispatchOrderToStation()；确属非订单场景则加注释 "${EXEMPT_TAG} 豁免理由：<写清为什么不能走统一出单器>"`);
  }
}

// ---------- D4：硬编码演示 IP ----------
console.log('\n📋 D4 · 硬编码演示 IP 兜底');
const ipHits = [];
for (const f of files) {
  const rel = norm(f);
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (!PRIVATE_IP_RE.test(line)) return;
    // 只关心「出现在直发/配置兜底参数位」的
    const nearSend = SEND_SINK.some((s) => line.includes(s)) ||
      /\bfallback\b|\bdefault\b|\|\|\s*['"]/.test(line);
    if (nearSend) ipHits.push({ rel, line: i + 1, text: trimmed });
  });
}
if (ipHits.length === 0) {
  ok('直发/兜底参数位无硬编码私有网段 IP');
} else {
  for (const h of ipHits) {
    bad(`${h.rel}:${h.line} 疑似硬编码演示 IP`);
    console.log(`         ${h.text}`);
  }
}

/**
 * 是否出现「系统设备选择器」调用。
 *
 * 为什么不用一个简单正则：真实代码里几乎都带 `as any` 转型
 * （TypeScript 尚未内置 WebUSB/Web Serial 类型），形如
 *   `await (navigator as any).bluetooth.requestDevice({...})`
 * 早期版本用 /navigator\.(bluetooth|usb|serial)\.requestDevice\(/ 会**整片漏检**
 * —— 这一漏检是在反向验证（N4 植入测试）中被抓出来的，见验证记录。
 * 现改为：同一行内出现 requestDevice/requestPort **且** 出现 navigator/相关命名空间即判违规。
 */
function isSystemPickerCall(line) {
  const hasApi = /\b(requestDevice|requestPort)\s*\(/.test(line);
  if (!hasApi) return false;
  // 排除仅仅是「声明/类型/字符串」的行
  if (/^\s*(import|export)\b/.test(line)) return false;
  return /\bnavigator\b|\b\.usb\b|\b\.bluetooth\b|\b\.serial\b/.test(line);
}

// ---------- D5：链接主流程禁系统选择器；「首次授权」入口凭书面理由豁免 ----------
// 适用范围（重要，避免误报）：本项只约束**扫描配对入口**（printClusterV2 与 printer/ 子树）。
//   2026-09-28 语义修订（用户裁决）：原规则「入口内零 requestDevice/requestPort」使
//   USB/串口/蓝牙在未授权过设备时永远无法配对 —— getDevices()/getPorts() 只列已授权
//   设备，而页内扫描 requestLEScan 是实验性 API（实测本机 Edge 无此 API）。
//   现恢复「首次授权」入口：
//     · 允许：调用行（或其前一行）含 gate:allow-first-grant 且附 ≥10 字书面理由
//     · 仍然禁止：链接/握手主流程调用系统选择器、带 tag 无理由的空壳豁免
//   以下不属于该链路，明确排除：
//     · src/utils/bluetoothAudioEngine.ts —— 车载蓝牙音频，与打印无关
//     · src/components/merchant/BluetoothPrinterManager.tsx —— 遗产蓝牙管理页，
//       已被 printClusterV2 的嵌入式配对取代，不在「扫描配对」入口内
//   L0 设备探测层（printerAutoDetectEngine）仍保留系统选择器属**已知设计**：
//   探测期需要浏览器授权，且该入口不属「扫描配对」对话框。
const FIRST_GRANT_TAG = 'gate:allow-first-grant';
console.log('\n📋 D5 · 链接主流程禁系统选择器（首次授权入口凭书面理由豁免）');
const D5_SCOPE = ['src/components/merchant/printClusterV2/', 'src/components/merchant/printer/'];
const D5_EXCLUDE = [
  'src/utils/bluetoothAudioEngine.ts',
  'src/components/merchant/BluetoothPrinterManager.tsx',
  'src/utils/printerAutoDetectEngine.ts',
];
const popupHits = [];
const firstGrantHits = [];
for (const f of files) {
  const rel = norm(f);
  if (!D5_SCOPE.some((s) => rel.startsWith(s))) continue;
  if (D5_EXCLUDE.some((e) => rel.startsWith(e))) continue;

  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    // 注释里提到 API 名是允许的（我们自己的文档就大量引用），只抓真实调用
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (!isSystemPickerCall(line)) return;
    const prevLine = (lines[i - 1] || '').trim();
    // 理由必须来自「带 tag 的那一行」自身（同行行尾，或前一行行尾——仅当前一行自己带 tag）。
    // ⚠ 不得把整行拼进上下文再取 tag 之后：那样上一行的普通代码（如函数签名）会被
    // 误算成理由，空壳豁免就能混过去 —— N4b 反向验证抓到过这个洞（2026-09-28）。
    const sameLineAfter = trimmed.includes(FIRST_GRANT_TAG) ? trimmed.split(FIRST_GRANT_TAG)[1] || '' : '';
    const prevAfter = prevLine.includes(FIRST_GRANT_TAG) ? prevLine.split(FIRST_GRANT_TAG)[1] || '' : '';
    if (sameLineAfter || prevAfter) {
      // 禁空壳豁免（同 D3 精神）：标记后必须跟 ≥10 字书面理由
      const reason = (sameLineAfter || prevAfter)
        .replace(/^[:：\s]+/, '')
        .replace(/^(—+|-{1,2})\s*/, '')
        .trim();
      if (reason.length >= 10) {
        firstGrantHits.push({ rel, line: i + 1, text: trimmed });
        return;
      }
      popupHits.push({ rel, line: i + 1, text: `${trimmed}  ← gate:allow-first-grant 缺书面理由（≥10 字）` });
      return;
    }
    popupHits.push({ rel, line: i + 1, text: trimmed });
  });
}
if (firstGrantHits.length > 0) {
  for (const h of firstGrantHits) {
    console.log(`  ℹ️  首次授权豁免（书面理由在案）: ${h.rel}:${h.line}`);
  }
}
if (popupHits.length === 0) {
  ok('链接主流程零系统选择器调用（首次授权入口已按豁免规则放行）');
} else {
  for (const h of popupHits) {
    bad(`${h.rel}:${h.line} 调用了系统弹窗 API`);
    console.log(`         ${h.text}`);
  }
}

// ---------- D5b：全仓弹窗现状盘点（信息性，不判定） ----------
const allPopup = [];
for (const f of files) {
  const rel = norm(f);
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (isSystemPickerCall(line)) {
      allPopup.push(`${rel}:${i + 1}`);
    }
  });
}
if (allPopup.length > 0) {
  warn(`全仓另有 ${allPopup.length} 处系统弹窗调用（不在扫描配对入口内，属已知设计）:`);
  for (const p of allPopup) console.log(`      · ${p}`);
}

// ---------- 汇总 ----------
console.log('\n' + '─'.repeat(64));
if (failed === 0) {
  console.log('✅ PASS · 出单链路无漂移\n');
  process.exit(0);
} else {
  console.log(`❌ FAIL · 共 ${failed} 项违规（详见上方）\n`);
  process.exit(1);
}
