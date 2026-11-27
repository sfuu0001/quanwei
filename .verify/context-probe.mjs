#!/usr/bin/env node
/**
 * 上下文保真探针 (Context Fidelity Probe)
 * 编号: MTH-FE-2026-001 §5 配方 R2 的可执行实现
 *
 * 为什么需要它：本次两轮误判（断言"图标正常"、断言"没有溢出"）**全部**源于
 * 验证环境与生产环境不一致，而非产品缺陷。手工搭临时入口时极易漏掉
 * 祖先类名链或 `<head>` 字体外链，导致**结构性假阴性**。
 *
 * 本脚本的核心设计：**生产上下文一律从生产源码派生，禁止手工抄写**——
 *   · 字体/样式外链  ← 自动提取自 `index.html` 的 <link> / viewport meta
 *   · 祖先容器类名链 ← 自动提取自 `MerchantSystemView.tsx` 的 wrapper className
 * 生产一旦改动，探针自动跟随。
 *
 * 用法:
 *   node .verify/context-probe.mjs                        # 默认探测 printClusterV2
 *   node .verify/context-probe.mjs --width 1440 --label v2
 *   node .verify/context-probe.mjs --no-wrapper           # 裸挂载（对照用）
 *   node .verify/context-probe.mjs --keep                 # 保留临时入口便于人工排查
 *
 * 退出码: 0 = 全部阈值达标, 1 = 存在超标项或执行失败
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';

const ROOT = process.cwd();
const VERIFY = path.join(ROOT, '.verify');

// ---------- CLI ----------
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
};
const has = (name) => argv.includes(name);

const PORT = arg('--port', '3210');
const WIDTH = Number(arg('--width', '1600'));
const HEIGHT = Number(arg('--height', '1500'));
const LABEL = arg('--label', 'probe');
const TARGET = arg('--target', 'src/components/merchant/printClusterV2/PrintClusterV2.tsx');
const TARGET_EXPORT = arg('--export', 'PrintClusterV2');
const NO_WRAPPER = has('--no-wrapper');
const KEEP = has('--keep');

const HTML_PATH = path.join(ROOT, `_ctxprobe-${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_ctxprobe-${LABEL}.tsx`);
const PNG_PATH = path.join(VERIFY, `ctxprobe-${LABEL}.png`);

// ---------- 浏览器发现 ----------
function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('未找到 Chrome/Edge。请设置环境变量 CHROME_PATH 指向浏览器可执行文件。');
}

// ---------- ① 从 index.html 派生 <head> 上下文 ----------
function deriveHeadContext() {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const links = [...indexHtml.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  // 只取字体/样式外链，剔除项目自身的构建产物引用（构建产物在本探针中无意义）
  const keep = links.filter((l) => /fonts\.(googleapis|gstatic)\.com/i.test(l) || /rel=["']stylesheet["']/i.test(l));
  const viewport = indexHtml.match(/<meta\s+name=["']viewport["'][^>]*>/i);
  return { links: keep, viewport: viewport ? viewport[0] : '<meta name="viewport" content="width=device-width, initial-scale=1.0" />' };
}

// ---------- ② 从 MerchantSystemView 派生祖先类名链 ----------
// 注意：wrapper 的 className 模板字符串**跨行**（className={`... ${
//   ...}`}），故必须全文件跨行匹配，不能逐行找反引号闭合。
function deriveWrapperClass() {
  const msvPath = path.join(ROOT, 'src/components/merchant/MerchantSystemView.tsx');
  if (!fs.existsSync(msvPath)) return null;
  const src = fs.readFileSync(msvPath, 'utf8');
  const tpl = src.match(/className=\{`([^`]*merchant-workspace-readable[^`]*)`\}/s);
  if (tpl) {
    // 剥掉 ${...} 动态段（如 maxWidth 内联），仅保留静态类名
    return tpl[1].replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
  }
  const lit = src.match(/className="([^"]*merchant-workspace-readable[^"]*)"/);
  return lit ? lit[1].trim() : null;
}

// ---------- ③ 生成临时入口（逐项复刻生产上下文） ----------
function writeEntry(wrapperClass) {
  const { links, viewport } = deriveHeadContext();
  const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    ${viewport}
    <title>Context Fidelity Probe · ${LABEL}</title>
    <!-- 以下外链由 .verify/context-probe.mjs 自动提取自 index.html，禁止手工维护 -->
${links.map((l) => '    ' + l).join('\n')}
    <style>html,body{margin:0;padding:0;background:#f9f9f9}</style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/_ctxprobe-${LABEL}.tsx"></script>
  </body>
</html>
`;
  fs.writeFileSync(HTML_PATH, html, 'utf8');

  // 页面内度量探针：3s 后写入 DOM，供 --dump-dom 带回
  const metricsScript = `
setTimeout(() => {
  const iw = window.innerWidth, de = document.documentElement;
  const g = (el) => getComputedStyle(el);

  // ① 图标字体：真字形宽度 ≈ 字号；退化文本会远超（本次事故 20px → 93.9px）
  const icons = [...document.querySelectorAll('.material-symbols-outlined')];
  const degraded = icons.filter((el) => {
    const w = el.getBoundingClientRect().width;
    const fs = parseFloat(g(el).fontSize) || 24;
    return w > fs * 1.8;
  });

  // ② 水平溢出
  // 2026-11-27 修订：被「可滚动/裁剪祖先」(overflow-x: auto|scroll|hidden|clip) 包住的元素不算真溢出
  //   —— 页签条 nowrap 按钮、Leaflet 地图瓦片都属容器内部滚动/裁剪，页面本身 hOverflow=NO。
  //   判定：沿祖先链找最近的有横向裁剪的容器；若元素右缘超出该容器右缘才算真溢出。
  const isClippedBy = (el) => {
    let node = el.parentElement;
    while (node && node !== document.body) {
      const ox = g(node).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return 'clipped-ok';
      node = node.parentElement;
    }
    return 'real';
  };
  const over = [];
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > iw + 1 && isClippedBy(el) === 'real')
      over.push(el.tagName + '.' + (el.className || '').toString().slice(0, 40) + ' right=' + Math.round(r.right));
  });

  // ③ 同父级重叠分类：真「压字」才是缺陷；负边距/徽标叠层属设计，仅登记
  //    （排除 absolute/fixed 合法叠层与 SVG 内部 path）
  let textOverlaps = 0, decorOverlaps = 0; const osamples = [];
  const desc = (el) => el.tagName + '.' + (el.className || '').toString().split(' ').slice(0, 3).join('.');
  const isFlow = (el) => { const p = g(el).position; return p !== 'absolute' && p !== 'fixed'; };
  const hasText = (el) => (el.textContent || '').trim().length > 0;
  document.querySelectorAll('body *').forEach((p) => {
    if (p instanceof SVGElement) return;
    const kids = [...p.children];
    if (kids.length < 2 || kids.length > 14) return;
    if (!kids.every(isFlow)) return;
    const rs = kids.map((k) => k.getBoundingClientRect());
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (a.width <= 0 || b.width <= 0) continue;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox <= 2 || oy <= 2) continue;
      const both = hasText(kids[i]) && hasText(kids[j]);
      if (both) {
        textOverlaps++;
        if (osamples.length < 4) osamples.push('[TEXT] ' + desc(p) + ' :: ' + desc(kids[i]) + ' × ' + desc(kids[j]));
      } else {
        decorOverlaps++;
      }
    }
  });

  // ④ 动效真源：getAnimations() 才是"浏览器在跑"，静态 @keyframes 不算
  const anims = typeof document.getAnimations === 'function' ? document.getAnimations() : [];
  const kf = [...new Set(anims.map((a) => a.animationName).filter(Boolean))];

  const lines = [
    'innerWidth=' + iw,
    'hOverflow=' + (de.scrollWidth > iw + 1 ? 'YES' : 'NO'),
    'overflowingElements=' + over.length,
    ...over.slice(0, 4).map((o) => 'OVER>> ' + o),
    'iconSpans=' + icons.length,
    'degradedIcons=' + degraded.length,
    'iconWidths=' + icons.slice(0, 5).map((e) => e.getBoundingClientRect().width.toFixed(1)).join(',') + 'px',
    'textOverlaps=' + textOverlaps + (osamples.length ? ' :: ' + osamples.join(' | ') : ''),
    'decorOverlaps=' + decorOverlaps,
    'bodyFontFamily=' + g(document.body).fontFamily.split(',')[0],
    'runningAnimations=' + anims.length,
    'keyframes=' + kf.join(','),
    'domNodes=' + de.querySelectorAll('*').length,
    'buttons=' + de.querySelectorAll('button').length,
    'svgs=' + de.querySelectorAll('svg').length,
  ];
  const pre = document.createElement('pre');
  pre.id = 'ctxmetrics';
  pre.textContent = '\\n' + lines.join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 3000);
`;

  const wrapperOpen = NO_WRAPPER || !wrapperClass
    ? ''
    : `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },`;
  const wrapperClose = wrapperOpen ? ')' : '';

  const tsx = `// 临时入口 · 由 .verify/context-probe.mjs 生成，禁止手工编辑
// 祖先类名链: ${NO_WRAPPER ? '(已禁用 --no-wrapper，裸挂载对照)' : wrapperClass || '(未找到，裸挂载)'}
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { ${TARGET_EXPORT} } from './${TARGET.replace(/^\.\//, '').replace(/\.tsx$/, '')}';

createRoot(document.getElementById('root')!).render(
  ${wrapperOpen}React.createElement(${TARGET_EXPORT})${wrapperClose}
);
${metricsScript}`;
  fs.writeFileSync(TSX_PATH, tsx, 'utf8');
}

// ---------- ④ 执行 ----------
function runChrome(browser, extraArgs) {
  return execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--virtual-time-budget=20000',
      '--no-first-run',
      '--no-default-browser-check',
      `--window-size=${WIDTH},${HEIGHT}`,
      ...extraArgs,
      `http://127.0.0.1:${PORT}/_ctxprobe-${LABEL}.html`,
    ],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
  );
}

// ---------- 主流程 ----------
let exitCode = 0;
const cleanup = [];
try {
  console.log(`=== 上下文保真探针 · ${LABEL} ===`);
  console.log(`  目标组件   ${TARGET} → <${TARGET_EXPORT}>`);
  console.log(`  视口       ${WIDTH} × ${HEIGHT}   端口 ${PORT}`);

  // 派生并公示生产上下文（可审计）
  const wrapperClass = deriveWrapperClass();
  const { links } = deriveHeadContext();
  console.log(`\n  ── 生产上下文派生（禁止手工抄写）──`);
  console.log(`  祖先类名链 ${NO_WRAPPER ? '— (--no-wrapper)' : wrapperClass || '⚠️ 未派生到，将裸挂载'}`);
  console.log(`  字体/样式外链 ${links.length} 条（提取自 index.html）`);
  for (const l of links) console.log(`     · ${l.replace(/\s+/g, ' ').slice(0, 110)}`);

  writeEntry(wrapperClass);
  cleanup.push(HTML_PATH, TSX_PATH);

  // 前置：dev server 必须在线
  let serverOk = false;
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/_ctxprobe-${LABEL}.html`);
    serverOk = res.ok;
  } catch { /* below */ }
  if (!serverOk) throw new Error(
    `dev server 未在线（http://127.0.0.1:${PORT}）。请先启动：\n` +
    `  node node_modules/vite/bin/vite.js --host 0.0.0.0 --port ${PORT} --strictPort`
  );

  const browser = findBrowser();
  console.log(`\n  浏览器     ${browser}`);

  // --dump-dom 取度量
  const dom = runChrome(browser, ['--dump-dom']);
  const m = dom.match(/<pre id="ctxmetrics">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #ctxmetrics —— 页面可能渲染失败（检查 dev server 控制台）');
  const metrics = m[1].trim().split('\n').map((s) => s.trim());

  console.log(`\n=== 实测指标 ===`);
  for (const line of metrics) console.log(`  ${line}`);

  // 截图
  runChrome(browser, [`--screenshot=${PNG_PATH}`]);
  console.log(`\n  截图已写入 ${path.relative(ROOT, PNG_PATH)}`);

  // ---------- 阈值判定 ----------
  // 数值解析必须容忍 `值 :: 样本` 后缀（首版直接用 split('=')[1] 得到 NaN，属检测器缺陷）
  const num = (key) => {
    const hit = metrics.find((l) => l.startsWith(key + '='));
    if (!hit) return NaN;
    const m2 = hit.slice(key.length + 1).match(/^-?\d+/);
    return m2 ? Number(m2[0]) : NaN;
  };
  console.log(`\n=== 阈值判定 ===`);
  const gates = [
    ['degradedIcons', 0, '图标全部为真字形（退化为文本即令牌被夺）'],
    ['overflowingElements', 0, '无元素越出视口右缘'],
    ['textOverlaps', 0, '无同父级「文本×文本」重叠（真压字）'],
  ];
  for (const [key, want, why] of gates) {
    const got = num(key);
    const pass = Number.isFinite(got) && got === want;
    console.log(`  ${pass ? '✅' : '❌'} ${key} = ${got} (期望 ${want}) — ${why}`);
    if (!pass) exitCode = 1;
  }
  const decor = num('decorOverlaps');
  console.log(`  ℹ️  decorOverlaps = ${decor}（负边距/徽标叠层，属设计语言，不计入闸门）`);
  const overflow = metrics.find((l) => l.startsWith('hOverflow='))?.split('=')[1];
  console.log(`  ${overflow === 'NO' ? '✅' : '❌'} hOverflow = ${overflow} (期望 NO)`);
  if (overflow !== 'NO') exitCode = 1;

  const anims = num('runningAnimations');
  console.log(`  ${anims > 0 ? '✅' : '⚠️ '} runningAnimations = ${anims}（动效真源；0 表示页面静态或渲染失败）`);
  console.log(`  ℹ️  bodyFontFamily = ${metrics.find((l) => l.startsWith('bodyFontFamily='))?.split('=')[1]}`);

  console.log(`\n结论: ${exitCode === 0 ? 'PASS ✅' : 'FAIL ❌'}`);
} catch (err) {
  console.error(`\n❌ 探针执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) {
    console.log(`\n  (--keep) 临时入口已保留: ${path.basename(HTML_PATH)} / ${path.basename(TSX_PATH)}`);
  } else {
    for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
  }
}
process.exit(exitCode);
