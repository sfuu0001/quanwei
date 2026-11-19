#!/usr/bin/env node
/**
 * 出单链路防漂移闸门 · 反向验证（Negative Test）
 * 编号: OPT-PRT-2026-001 配套闸门 · 批次四
 *
 * 目的：证明 `guard-direct-send.mjs` **既抓得到违规，也不误伤合规写法**。
 * 「闸门说 PASS」本身不构成证据 —— 一个恒返回 PASS 的聋子闸门同样会 PASS。
 * 因此本脚本故意植入 4 类违规，逐一确认被拦截；再植入 1 处合规写法，确认被放行。
 *
 * 直接运行:  node .verify/guard-direct-send.negtest.mjs
 * 退出码:    0 = 反向验证通过, 1 = 闸门存在漏检或假阳性
 *
 * 历史：本脚本在首次运行时**真的抓到了闸门自身的缺陷** ——
 * D5 早期正则写成 /navigator\.(bluetooth|usb|serial)\.requestDevice\(/，
 * 而真实代码几乎都带 `as any` 转型（`(navigator as any).bluetooth.requestDevice(...)`），
 * 导致整片漏检。修好后 N4 才通过。若无本脚本，这个洞会一直留到线上。
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';

const ROOT = process.cwd();
const GATE = path.join(ROOT, '.verify', 'guard-direct-send.mjs');
const NEG_DIR = path.join(ROOT, 'src', '__negtest__');
const PRINTER_DIR = path.join(ROOT, 'src', 'components/merchant/printer');

const write = (p, s) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
};

/** 跑闸门，返回 {code, out} */
function runGate() {
  try {
    const out = execFileSync(process.execPath, [GATE], { encoding: 'utf8', cwd: ROOT });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

const cleanup = [];
let pass = 0;
let fail = 0;

function check(name, expectCode, mustMention) {
  const { code, out } = runGate();
  const codeOk = code === expectCode;
  const mentionOk = mustMention ? out.includes(mustMention) : true;
  if (codeOk && mentionOk) {
    console.log(`  ✅ ${name}`);
    pass++;
  } else {
    console.log(`  ❌ ${name}`);
    console.log(`      期望 exit=${expectCode}${mustMention ? ` 且输出含 "${mustMention}"` : ''}`);
    console.log(`      实际 exit=${code}${mustMention && !mentionOk ? ' 但输出未提及目标文件' : ''}`);
    fail++;
  }
}

console.log('\n════════ 反向验证：闸门是否真的有效 ════════\n');

// 基线
{
  const { code } = runGate();
  if (code === 0) {
    console.log('  ✅ 基线：当前仓库 PASS（无违规）');
    pass++;
  } else {
    console.log('  ❌ 基线：当前仓库本应 PASS，实际 FAIL —— 请先修真实违规再跑反向验证');
    fail++;
  }
}
console.log('');

// N1 未豁免的越层直发
{
  const f = path.join(NEG_DIR, 'n1.ts');
  write(f, `import { sendBytesToNetworkOrWifi } from '../utils/escpos';\n` +
    `export async function bad(ip: string, bytes: Uint8Array) {\n` +
    `  await sendBytesToNetworkOrWifi(ip, 9100, bytes);\n}\n`);
  cleanup.push(f);
  check('N1 未豁免越层直发 → 被拦截', 1, 'n1.ts');
  fs.rmSync(f, { force: true });
}

// N2 空壳豁免（有 tag 无理由）
{
  const f = path.join(NEG_DIR, 'n2.ts');
  write(f, `import { sendBytesToNetworkOrWifi } from '../utils/escpos';\n` +
    `export async function bad(ip: string, bytes: Uint8Array) {\n` +
    `  // gate:allow-direct-send\n` +
    `  await sendBytesToNetworkOrWifi(ip, 9100, bytes);\n}\n`);
  cleanup.push(f);
  check('N2 空壳豁免（无书证理由） → 被拦截', 1, 'n2.ts');
  fs.rmSync(f, { force: true });
}

// N3 硬编码演示 IP 兜底
{
  const f = path.join(NEG_DIR, 'n3.ts');
  write(f, `import { sendBytesToNetworkOrWifi } from '../utils/escpos';\n` +
    `declare const window: any;\n` +
    `export async function bad(bytes: Uint8Array) {\n` +
    `  const ip = window.__ip || '192.168.1.200';\n` +
    `  await sendBytesToNetworkOrWifi(ip, 9100, bytes);\n}\n`);
  cleanup.push(f);
  check('N3 硬编码演示 IP 兜底 → 被拦截', 1, 'n3.ts');
  fs.rmSync(f, { force: true });
}

// N4 扫描配对入口内重新引入系统弹窗（关键：带 as any 转型的写法）
{
  const f = path.join(PRINTER_DIR, '__negtest_n4.tsx');
  write(f, `export async function bad() {\n` +
    `  const d = await (navigator as any).bluetooth.requestDevice({ acceptAllDevices: true });\n` +
    `  return d;\n}\n`);
  cleanup.push(f);
  check('N4 配对入口重引系统弹窗（含 as any） → 被拦截', 1, '__negtest_n4.tsx');
  fs.rmSync(f, { force: true });
}

// N4b 首次授权豁免标记存在但理由空壳（同 D3 禁空壳豁免精神）
{
  const f = path.join(PRINTER_DIR, '__negtest_n4b.tsx');
  write(f, `export async function bad() {\n` +
    `  const d = await (navigator as any).usb.requestDevice({ filters: [] }); // gate:allow-first-grant\n` +
    `  return d;\n}\n`);
  cleanup.push(f);
  check('N4b 首次授权豁免缺书面理由（空壳 tag） → 被拦截', 1, '__negtest_n4b.tsx');
  fs.rmSync(f, { force: true });
}

// N4c 首次授权豁免（书面理由充分）→ 正确放行（假阳性检验）
{
  const f = path.join(PRINTER_DIR, '__negtest_n4c.tsx');
  write(f, `export async function good() {\n` +
    `  const p = await (navigator as any).serial.requestPort(); // gate:allow-first-grant: 首次授权无技术替代路径，2026-09-28 用户裁决恢复，仅此入口\n` +
    `  return p;\n}\n`);
  cleanup.push(f);
  check('N4c 首次授权豁免（书面理由充分） → 正确放行', 0, null);
  fs.rmSync(f, { force: true });
}

// N5 合规写法不得误报（假阳性检验）
{
  const f = path.join(NEG_DIR, 'n5.ts');
  write(f, `import { sendBytesToNetworkOrWifi } from '../utils/escpos';\n` +
    `export async function good(ip: string, bytes: Uint8Array) {\n` +
    `  // gate:allow-direct-send 豁免理由：本场景属硬件自检，无订单上下文，\n` +
    `  // 统一出单器签名要求「订单 + 模板」因而无法承接，故保留直连且不参与出单链路。\n` +
    `  await sendBytesToNetworkOrWifi(ip, 9100, bytes);\n}\n`);
  cleanup.push(f);
  check('N5 合规豁免（书面理由充分） → 正确放行', 0, null);
  fs.rmSync(f, { force: true });
}

// 清理
for (const p of cleanup) fs.rmSync(p, { force: true });
try {
  fs.rmdirSync(NEG_DIR);
} catch {
  /* 非空则保留 */
}

console.log('\n════════ 结果 ════════');
console.log(`通过 ${pass} / 失败 ${fail}`);
{
  const { code } = runGate();
  console.log(`闸门终态: exit=${code}（应 0，确认测试未污染仓库）`);
  if (code !== 0) fail++;
}
if (fail === 0) {
  console.log('✅ 反向验证全部通过 —— 闸门既抓得到违规，也不误伤合规写法\n');
  process.exit(0);
} else {
  console.log('❌ 反向验证存在失败项 —— 闸门不可信，请勿依赖\n');
  process.exit(1);
}
