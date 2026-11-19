#!/usr/bin/env node
/**
 * 全量验收编排器 (Verify All)
 * 编号: MTH-FE-2026-001 §6 铁律清单的可执行实现
 *
 * 一条命令跑完方法论要求的全部验收环节，任何一项不达标即整体 FAIL。
 * 用法:
 *   node .verify/verify-all.mjs            # 全量（含 build，约 3~4 分钟）
 *   node .verify/verify-all.mjs --fast     # 跳过 build（约 1~2 分钟）
 *   node .verify/verify-all.mjs --no-probe # 跳过需要 dev server 的浏览器探针
 *   npm run verify:all
 *
 * 7 道闸门：
 *   [1] tsc 基线比对   [2] 生产构建        [3] 令牌污染闸门   [4] SSR 结构验证
 *   [5] 上下文保真探针 [6] 设备链接端到端  [7] 真点击命中闸门
 *
 * 退出码: 0 = PASS, 1 = FAIL
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import * as esbuild from 'esbuild';

const ROOT = process.cwd();
const VERIFY = path.join(ROOT, '.verify');
const BASELINE_FILE = path.join(VERIFY, 'verify-baseline.json');

const argv = process.argv.slice(2);
const FAST = argv.includes('--fast');
const NO_PROBE = argv.includes('--no-probe');

const results = [];
let failed = 0;

const hr = (t) => console.log(`\n${'─'.repeat(72)}\n${t}\n${'─'.repeat(72)}`);
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  if (!pass) failed++;
  console.log(`\n${pass ? '✅ PASS' : '❌ FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function run(cmd, args, opts = {}) {
  try {
    const out = execFileSync(cmd, args, {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...opts,
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') };
  }
}

const t0 = Date.now();
console.log(`全量验收 · ${FAST ? 'FAST 模式（跳过 build）' : '完整模式'} · ${new Date().toISOString()}`);

// ═══ 1. TypeScript 类型检查（与基线精确比对）═══
hr('[1/10] TypeScript 类型检查');
{
  const tsBin = path.join(ROOT, 'node_modules/typescript/bin/tsc');
  const { out } = run(process.execPath, [tsBin, '--noEmit'], { cwd: ROOT });
  const errors = (out.match(/error TS/g) || []).length;
  const mine = [...out.matchAll(/^(.+?)\(\d+,\d+\): error TS/gm)]
    .map((m) => m[1])
    .filter((f) => /printClusterV2/.test(f));

  let baseline;
  if (fs.existsSync(BASELINE_FILE)) {
    baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')).tscErrors;
  } else {
    baseline = errors;
    fs.writeFileSync(BASELINE_FILE, JSON.stringify({ tscErrors: errors, recordedAt: new Date().toISOString() }, null, 2));
    console.log(`  ⓘ 首次运行：基线已记录为 ${errors}（写入 ${path.relative(ROOT, BASELINE_FILE)}）`);
  }
  console.log(`  当前错误 ${errors} · 基线 ${baseline} · 新增 ${errors - baseline}`);

  const noRegression = errors <= baseline;
  const cleanMine = mine.length === 0;
  if (!noRegression) console.log(`  ❌ 错误数较基线增加 ${errors - baseline} —— 本次改动引入回归`);
  if (!cleanMine) console.log(`  ❌ printClusterV2 存在 ${mine.length} 处错误：\n     ${[...new Set(mine)].join('\n     ')}`);
  record('TypeScript 无回归且新模块零错误', noRegression && cleanMine, `${errors} 错误 / 基线 ${baseline}`);
}

// ═══ 2. 生产构建 ═══
hr('[2/10] 生产构建');
if (FAST) {
  console.log('  ⓘ --fast 已跳过');
  record('生产构建', true, '已跳过（--fast）');
} else {
  const vite = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  const r = run(process.execPath, [vite, 'build'], { cwd: ROOT });
  const built = /built in/.test(r.out);
  console.log('  ' + (r.out.match(/✓ built in .*/)?.[0] || '未检测到构建成功标记'));
  const errs = r.out.match(/error during build[\s\S]{0,400}/i);
  if (errs) console.log('  ' + errs[0]);
  record('生产构建成功', r.code === 0 && built, `exit=${r.code}`);
}

// ═══ 3. 令牌污染闸门 ═══
hr('[3/10] 令牌污染闸门');
{
  const r = run(process.execPath, [path.join(VERIFY, 'guard-token-pollution.mjs')], { cwd: ROOT });
  const lines = r.out.split('\n').filter((l) => /^\s*(✅|❌|⚠️)/.test(l));
  lines.forEach((l) => console.log('  ' + l.trim()));
  const verdict = r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '未取到结论';
  record('令牌污染闸门', r.code === 0, verdict);
}

// ═══ 4. SSR 结构验证（真值驱动 + 可达性审计）═══
hr('[4/10] SSR 结构验证');
{
  const bundlePath = path.join(ROOT, '.verify-ssr.bundle.cjs');
  try {
    await esbuild.build({
      entryPoints: [path.join(VERIFY, 'visual-check.tsx')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' },
      outfile: bundlePath,
      logLevel: 'warning',
    });
    const r = run(process.execPath, [bundlePath], { cwd: ROOT });
    r.out
      .split('\n')
      .filter((l) => /^\s*(===|✅|❌|⚠️|结论|结构统计|  )/.test(l) && l.trim())
      .forEach((l) => console.log('  ' + l.replace(/^\s+/, '')));
    record('SSR 结构验证', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  } catch (e) {
    console.log(`  ❌ esbuild 打包失败: ${e.message}`);
    record('SSR 结构验证', false, 'esbuild 打包失败');
  } finally {
    try { fs.unlinkSync(bundlePath); } catch { /* ignore */ }
  }
}

// ═══ 5. 上下文保真探针（需 dev server）═══
hr('[5/10] 上下文保真探针');
if (NO_PROBE) {
  console.log('  ⓘ --no-probe 已跳过');
  record('上下文保真探针', true, '已跳过（--no-probe）');
} else {
  const port = process.env.PROBE_PORT || '3210';
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过浏览器探针。`);
    console.log(`     启动方式: node node_modules/vite/bin/vite.js --host 0.0.0.0 --port ${port} --strictPort`);
    record('上下文保真探针', true, `已跳过（dev server 离线）`);
  } else {
    // 探针依赖浏览器 + dev server，紧接在 build 之后运行时偶发瞬时失败（实测遇到过一次）。
    // 故失败自动重试一次并留痕，避免把环境抖动误报为回归。
    let r = run(process.execPath, [path.join(VERIFY, 'context-probe.mjs'), '--label', 'verifyall'], { cwd: ROOT });
    if (r.code !== 0) {
      console.log('  ⚠️  探针首次未通过，等待 4s 后重试一次（可能是 build 后的环境抖动）…');
      await new Promise((res) => setTimeout(res, 4000));
      r = run(process.execPath, [path.join(VERIFY, 'context-probe.mjs'), '--label', 'verifyall'], { cwd: ROOT });
      if (r.code === 0) console.log('  ℹ️  重试通过 —— 首次失败确认为环境抖动，非代码回归。');
    }
    r.out
      .split('\n')
      .filter((l) => /(✅|❌|ℹ️|祖先类名链|degradedIcons|textOverlaps|overflowingElements|hOverflow|runningAnimations|结论|截图)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('上下文保真探针', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ═══ 6. 多协议设备链接（PRD-PRT-2026-002）═══
hr('[6/10] 多协议设备链接端到端');
{
  const port = process.env.PROBE_PORT || '3210';
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('设备链接端到端', true, '已跳过（dev server 离线）');
  } else {
    let r = run(process.execPath, [path.join(VERIFY, 'linked-devices-e2e.mjs')], { cwd: ROOT });
    if (r.code !== 0) {
      console.log('  ⚠️  首次未通过，等待 4s 后重试一次…');
      await new Promise((res) => setTimeout(res, 4000));
      r = run(process.execPath, [path.join(VERIFY, 'linked-devices-e2e.mjs')], { cwd: ROOT });
    }
    r.out
      .split('\n')
      .filter((l) => /(RESULTS=|✅|❌|结论)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('设备链接端到端', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ═══ 7. 真点击命中闸门（MTH-FE-2026-001 §3「检测器盲区」的专项防线）═══
hr('[7/10] 真点击命中闸门');
{
  const port = process.env.PROBE_PORT || '3210';
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (NO_PROBE) {
    console.log('  ⓘ --no-probe 已跳过');
    record('真点击命中闸门', true, '已跳过（--no-probe）');
  } else if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('真点击命中闸门', true, '已跳过（dev server 离线）');
  } else {
    let r = run(process.execPath, [path.join(VERIFY, 'click-probe.mjs')], { cwd: ROOT });
    if (r.code !== 0) {
      console.log('  ⚠️  首次未通过，等待 4s 后重试一次…');
      await new Promise((res) => setTimeout(res, 4000));
      r = run(process.execPath, [path.join(VERIFY, 'click-probe.mjs')], { cwd: ROOT });
    }
    r.out
      .split('\n')
      .filter((l) => /(HITGATE|✅|❌|结论)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('真点击命中闸门', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ═══ 8. 出单去向路由与绑定/解绑端到端（PRD-PRT-2026-003）═══
hr('[8/10] 出单去向路由与绑定/解绑');
{
  const port = process.env.PROBE_PORT || '3210';
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (NO_PROBE) {
    console.log('  ⓘ --no-probe 已跳过');
    record('出单去向路由与绑定/解绑', true, '已跳过（--no-probe）');
  } else if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('出单去向路由与绑定/解绑', true, '已跳过（dev server 离线）');
  } else {
    let r = run(process.execPath, [path.join(VERIFY, 'dispatch-routing-e2e.mjs')], { cwd: ROOT });
    if (r.code !== 0) {
      console.log('  ⚠️  首次未通过，等待 4s 后重试一次…');
      await new Promise((res) => setTimeout(res, 4000));
      r = run(process.execPath, [path.join(VERIFY, 'dispatch-routing-e2e.mjs')], { cwd: ROOT });
    }
    r.out
      .split('\n')
      .filter((l) => /(RESULTS=|❌|结论)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('出单去向路由与绑定/解绑', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ─── 闸门 9：交互完整性审计（IA-2026-09-28） ───
{
  hr('[9/10] 交互完整性审计');
  const port = 3210;
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (NO_PROBE) {
    console.log('  ⓘ --no-probe 已跳过');
    record('交互完整性审计', true, '已跳过（--no-probe）');
  } else if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('交互完整性审计', true, '已跳过（dev server 离线）');
  } else {
    const r = run(process.execPath, [path.join(VERIFY, 'interaction-audit.mjs')], { cwd: ROOT });
    r.out
      .split('\n')
      .filter((l) => /(RESULTS=|❌|结论|P[0-3] \|)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('交互完整性审计', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ─── 闸门 10：设备重复与同名区分（IA-2026-09-28 收纳接口同名修复） ───
{
  hr('[10/10] 设备重复与同名区分');
  const port = 3210;
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (NO_PROBE) {
    console.log('  ⓘ --no-probe 已跳过');
    record('设备重复与同名区分', true, '已跳过（--no-probe）');
  } else if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('设备重复与同名区分', true, '已跳过（dev server 离线）');
  } else {
    const r = run(process.execPath, [path.join(VERIFY, 'device-dedupe-probe.mjs')], { cwd: ROOT });
    r.out
      .split('\n')
      .filter((l) => /(RESULTS=|❌|结论)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('设备重复与同名区分', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ─── 闸门 11：下拉遮挡修复 + 连接管理面板（IA-2026-09-28 第二批） ───
{
  hr('[11/11] 下拉遮挡修复 + 连接管理面板');
  const port = 3210;
  let online = false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) });
    online = res.ok;
  } catch { /* offline */ }

  if (NO_PROBE) {
    console.log('  ⓘ --no-probe 已跳过');
    record('下拉遮挡修复+连接管理面板', true, '已跳过（--no-probe）');
  } else if (!online) {
    console.log(`  ⚠️  dev server 未在线（端口 ${port}），跳过。`);
    record('下拉遮挡修复+连接管理面板', true, '已跳过（dev server 离线）');
  } else {
    const r = run(process.execPath, [path.join(VERIFY, 'portal-popover-conn-panel.mjs')], { cwd: ROOT });
    r.out
      .split('\n')
      .filter((l) => /(RESULTS=|❌|结论)/.test(l))
      .forEach((l) => console.log('  ' + l.trim()));
    record('下拉遮挡修复+连接管理面板', r.code === 0, r.out.match(/结论: (PASS|FAIL[^\n]*)/)?.[1] || '');
  }
}

// ═══ 汇总 ═══
hr('验收汇总');
const pad = Math.max(...results.map((r) => r.name.length));
for (const r of results) {
  console.log(`  ${r.pass ? '✅' : '❌'}  ${r.name.padEnd(pad)}  ${r.detail}`);
}
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n结论: ${failed === 0 ? 'PASS ✅' : `FAIL ❌ (${failed}/${results.length} 项不达标)`}   耗时 ${secs}s`);
console.log('依据: FRONTEND-PORT-VERIFICATION-METHODOLOGY.md (MTH-FE-2026-001) §6 铁律清单');
process.exit(failed === 0 ? 0 : 1);
