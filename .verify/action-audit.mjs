#!/usr/bin/env node
/**
 * 运行时动作审计 (Runtime Action Audit)
 * 编号: MTH-FE-2026-001 的取证工具扩展 · 服务于「新版 vs 旧版」功能缺陷对比
 *
 * 为什么需要它：静态 grep 只能证明「源码里没写 fetch」，
 * 无法排除「依赖库里调了」或「运行时才触发」。本脚本在 App 加载**之前**给
 * 全部真实通道打桩，然后逐个点击所有按钮，实测发生了多少次真实 I/O。
 *
 * 这是判定「模拟器 vs 真实接线」的**运行时铁证**。
 *
 * 用法:
 *   node .verify/action-audit.mjs                     # 默认审计 printClusterV2 新版
 *   node .verify/action-audit.mjs --target <相对路径> --export <导出名>
 *   node .verify/action-audit.mjs --keep              # 保留临时入口
 *
 * ⚠️ **本工具的能力边界（2026-09-27 事故后补记，务必先读）**：
 *   本脚本用 `el.click()` 逐按钮点击 —— 那是**程序化派发，完全绕过浏览器的命中测试**。
 *   因此它只能证明「处理器存在」，**永远不能证明「用户点得到」**。
 *   实测教训：档口卡片上的 7 个硬件按键全部被共面正面截走（真人一个都点不动），
 *   本脚本却报「已点击 N 个 / 有 DOM 变更」——**全绿通过了**。
 *   凡涉及「可点击 / 可达性」的断言，一律改用 `.verify/click-probe.mjs`
 *   （`elementFromPoint` + 命中元素派发），并纳入 `npm run verify:all` 第 7 道闸门。
 *   两条断言分属两个工具，勿再混用。
 *
 * 退出码: 0 = 审计完成（不代表通过）, 1 = 执行失败
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const VERIFY = path.join(ROOT, '.verify');

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const has = (n) => argv.includes(n);

const PORT = arg('--port', '3210');
const WIDTH = Number(arg('--width', '1600'));
const HEIGHT = Number(arg('--height', '1500'));
const LABEL = arg('--label', 'actionaudit');
const TARGET = arg('--target', 'src/components/merchant/printClusterV2/PrintClusterV2.tsx');
const TARGET_EXPORT = arg('--export', 'PrintClusterV2');
// --props '{"orders":[],"dishes":[],"showToast":"__fn__"}'  字符串 "__fn__" 会被还原为函数
// --props-file props.json  更稳（避开 PowerShell 的引号转义陷阱）
const PROPS_FILE = arg('--props-file', '');
const PROPS_JSON = PROPS_FILE
  ? fs.readFileSync(path.resolve(ROOT, PROPS_FILE), 'utf8')
  : arg('--props', '');
const KEEP = has('--keep');
/** 默认开启：点击前先派发 mouseover，使翻页卡背面控件可达（--no-hover 关闭以对照） */
const HOVER = !has('--no-hover');

const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);

// ── 打桩脚本：必须在任何应用代码之前执行（置于 <head>）──
const HEAD_SCRIPT = `<script>
(function () {
  var A = window.__AUDIT__ = {
    fetch: [], xhr: [], storage: {}, hardware: [], printCalls: 0,
    bluetooth: 0, serial: 0, usb: 0, clipboard: 0,
  };
  function rec(bucket, v) { A[bucket].push(String(v)); }

  // ① fetch
  var _fetch = window.fetch;
  window.fetch = function (input, init) {
    rec('fetch', (typeof input === 'string' ? input : (input && input.url) || '?'));
    return _fetch.apply(this, arguments);
  };

  // ② XMLHttpRequest
  var _open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { rec('xhr', m + ' ' + u); return _open.apply(this, arguments); };

  // ③ Storage 写入（含 localStorage / sessionStorage）
  var _setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    A.storage[k] = (A.storage[k] || 0) + 1;
    return _setItem.apply(this, arguments);
  };
  var _removeItem = Storage.prototype.removeItem;
  Storage.prototype.removeItem = function (k) {
    A.storage['(remove)' + k] = (A.storage['(remove)' + k] || 0) + 1;
    return _removeItem.apply(this, arguments);
  };

  // ④ 硬件 API：以 getter 计数（应用一旦访问即被记录）
  ['bluetooth', 'serial', 'usb', 'hid'].forEach(function (api) {
    try {
      Object.defineProperty(navigator, api, {
        configurable: true,
        get: function () { A.hardware.push(api); A[api === 'hid' ? 'usb' : api]++; return undefined; },
      });
    } catch (e) { /* 某些环境不可重定义，忽略 */ }
  });

  // ⑤ 浏览器打印
  window.print = function () { A.printCalls++; };

  // ⑥ 剪贴板
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      var _w = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function () { A.clipboard++; return _w.apply(this, arguments); };
    }
  } catch (e) { /* ignore */ }
})();
</script>`;

// ── 点击审计脚本（应用挂载后执行）──
function buildTsx(wrapperClass) {
  const wrapperOpen = wrapperClass
    ? `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },`
    : '';
  const wrapperClose = wrapperOpen ? ')' : '';

  // props 表达式：把 "__fn__" 还原为函数字面量
  let propsExpr = '';
  if (PROPS_JSON) {
    let parsed;
    try { parsed = JSON.parse(PROPS_JSON); } catch (e) { throw new Error(`--props 不是合法 JSON: ${e.message}`); }
    const parts = Object.entries(parsed).map(([k, v]) =>
      v === '__fn__' ? `${k}: () => {}` : `${k}: ${JSON.stringify(v)}`
    );
    propsExpr = `{ ${parts.join(', ')} }`;
  }

  return `// 临时入口 · 由 .verify/action-audit.mjs 生成，禁止手工编辑
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { ${TARGET_EXPORT} } from './${TARGET.replace(/^\.\//, '').replace(/\.tsx$/, '')}';

createRoot(document.getElementById('root')!).render(
  ${wrapperOpen}React.createElement(${TARGET_EXPORT}${propsExpr ? ', ' + propsExpr : ''})${wrapperClose}
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

setTimeout(async () => {
  const A = (window as any).__AUDIT__;

  // 采集被插入的可读文本（toast 文案 + 伪造的遥测日志行）
  const observed = new Set();
  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of Array.from(m.addedNodes)) {
        const t = (n.textContent || '').trim();
        if (t.length >= 4 && t.length <= 160) observed.add(t);
      }
    }
  });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });

  // 逐按钮点击，记录每次点击引发的 DOM 变更量（用于判定"有无反应"）
  const labelOf = (el: Element) =>
    (el.getAttribute('title') || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 42);

  const initialButtons = Array.from(document.querySelectorAll('button'));

  const perButton: { label: string; mutations: number }[] = [];
  let totalMutations = 0;
  const counter = { n: 0 };
  const mo2 = new MutationObserver((muts) => { counter.n += muts.length; });
  mo2.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });

  const hoverUp = async (el: Element) => {
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    let p = el.parentElement;
    for (let i = 0; i < 8 && p; i++, p = p.parentElement) {
      p.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    }
    await sleep(520);
  };

  const done = new Set<string>();
  const clickedEls = new WeakSet<Element>();

  /** 扫描当前 DOM，点击所有尚未点过的按钮。返回本轮点击数量。 */
  const sweep = async (reverse = false) => {
    const list = Array.from(document.querySelectorAll('button'));
    const pending: { el: Element; lb: string }[] = [];
    for (const b of list) {
      const lb = labelOf(b);
      if (!lb || done.has(lb) || clickedEls.has(b)) continue;
      pending.push({ el: b, lb });
      done.add(lb);
    }
    if (reverse) pending.reverse();
    for (const { el, lb } of pending) {
      // 每次按标签重新查询：翻页 / 弹窗会重建 DOM，持有旧引用会点到已卸载节点
      const fresh = Array.from(document.querySelectorAll('button')).find(
        (b) => labelOf(b) === lb && !clickedEls.has(b)
      );
      if (!fresh) continue;
      clickedEls.add(fresh);
      // 翻页卡背面等控件需先进入 hover 态才可交互
      if (${HOVER ? 'true' : 'false'}) await hoverUp(fresh);
      const before = counter.n;
      try { (fresh as HTMLElement).click(); } catch { /* ignore */ }
      await sleep(650);
      const delta = counter.n - before;
      totalMutations += delta;
      perButton.push({ label: lb, mutations: delta });
    }
    return pending.length;
  };

  // 三轮扫描：
  //   ① **逆序**——工具栏的「视图切换」在 DOM 顺序上先于卡片，顺点会先切走视图
  //      导致卡片（含硬件动作键）被卸载而永远测不到；逆序先点卡片再点工具栏。
  //   ② 正序——覆盖首轮未出现 / 被弹窗替换的控件。
  //   ③ 补扫——覆盖懒挂载与入场动画（约 2.6s）后才出现的控件。
  await sweep(true);
  await sleep(1200);
  await sweep(false);
  await sleep(1500);
  await sweep(false);
  const buttons = initialButtons;
  await sleep(1200);

  const noEffect = perButton.filter((x) => x.mutations === 0);
  const lines = [
    'buttonsFound=' + buttons.length,
    'buttonsClicked=' + perButton.length,
    'buttonsWithNoDomChange=' + noEffect.length,
    'totalDomMutations=' + totalMutations,
    '--- 真实 I/O 实测 ---',
    'fetchCalls=' + A.fetch.length + (A.fetch.length ? ' :: ' + [...new Set(A.fetch)].slice(0, 5).join(' | ') : ''),
    'xhrCalls=' + A.xhr.length + (A.xhr.length ? ' :: ' + [...new Set(A.xhr)].slice(0, 5).join(' | ') : ''),
    'storageWrites=' + Object.keys(A.storage).length + (Object.keys(A.storage).length ? ' :: ' + Object.entries(A.storage).map(([k, v]) => k + '×' + v).join(' | ') : ''),
    'hardwareApiAccess=' + A.hardware.length + (A.hardware.length ? ' :: ' + [...new Set(A.hardware)].join(',') : ''),
    'windowPrintCalls=' + A.printCalls,
    'clipboardWrites=' + A.clipboard,
    '--- 无反应的按钮（DOM 零变更）---',
    ...noEffect.slice(0, 12).map((x) => 'NOEFFECT>> ' + x.label),
    '--- 已点击按钮清单（含每次 DOM 变更量）---',
    ...perButton.map((x) => 'CLICKED>> ' + x.label + ' mut=' + x.mutations),
    '--- 运行时出现的文案（前 24 条，含伪造成功提示）---',
    ...[...observed].slice(0, 24).map((t) => 'TEXT>> ' + t),
  ];
  const pre = document.createElement('pre');
  pre.id = 'actionaudit';
  pre.textContent = '\\n' + lines.join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 3000);
`;
}

// ── 执行 ──
let exitCode = 0;
const cleanup = [];
try {
  const wrapperClass = deriveWrapperClass(ROOT);
  console.log(`=== 运行时动作审计 · ${LABEL} ===`);
  console.log(`  目标       ${TARGET} → <${TARGET_EXPORT}>`);
  console.log(`  祖先类名链 ${wrapperClass || '⚠️ 未派生到，将裸挂载'}`);

  fs.writeFileSync(HTML_PATH, buildProbeHtml({
    title: `Runtime Action Audit · ${LABEL}`,
    scriptSrc: `_${LABEL}.tsx`,
    headScript: HEAD_SCRIPT,
  }), 'utf8');
  fs.writeFileSync(TSX_PATH, buildTsx(wrapperClass), 'utf8');
  cleanup.push(HTML_PATH, TSX_PATH);

  let online = false;
  try { online = (await fetch(`http://127.0.0.1:${PORT}/_${LABEL}.html`)).ok; } catch { /* offline */ }
  if (!online) throw new Error(`dev server 未在线（端口 ${PORT}）`);

  const browser = findBrowser();
  const dom = execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--virtual-time-budget=90000',
    '--no-first-run', '--no-default-browser-check',
    `--window-size=${WIDTH},${HEIGHT}`,
    '--dump-dom',
    `http://127.0.0.1:${PORT}/_${LABEL}.html`,
  ], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

  const m = dom.match(/<pre id="actionaudit">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #actionaudit —— 页面可能渲染失败');
  // 注意：DOM 序列化会把 > 转义为 &gt;，故前缀匹配不能含 '>>'（首版即因此漏掉全部明细）
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].trim().split('\n').map((s) => unesc(s.trim()));

  const key = (k) => lines.find((l) => l.startsWith(k + '='))?.slice(k.length + 1) ?? '?';
  console.log(`\n=== 按钮面 ===`);
  console.log(`  发现按钮 ${key('buttonsFound')} · 已点击 ${key('buttonsClicked')} · 点击后 DOM 零变更 ${key('buttonsWithNoDomChange')}`);
  console.log(`\n=== 真实 I/O 实测（App 加载前已打桩全部通道）===`);
  for (const k of ['fetchCalls', 'xhrCalls', 'storageWrites', 'hardwareApiAccess', 'windowPrintCalls', 'clipboardWrites']) {
    const v = key(k);
    const zero = /^0$/.test(v);
    console.log(`  ${zero ? '⭕' : '🔴'} ${k} = ${v}`);
  }
  const noEffect = lines.filter((l) => l.startsWith('NOEFFECT>>'));
  if (noEffect.length) {
    console.log(`\n=== 无反应的按钮（DOM 零变更）===`);
    noEffect.forEach((l) => console.log('  ' + l));
  }
  const clicked = lines.filter((l) => l.startsWith('CLICKED>>'));
  if (clicked.length) {
    console.log(`\n=== 已点击按钮清单（${clicked.length} 个唯一标签）===`);
    clicked.forEach((l) => console.log('  ' + l.replace('CLICKED>> ', '')));
  }
  const texts = lines.filter((l) => l.startsWith('TEXT>>'));
  if (texts.length) {
    console.log(`\n=== 运行时出现的文案（含伪造的硬件成功提示）===`);
    texts.forEach((l) => console.log('  ' + l.replace('TEXT>> ', '')));
  }
  console.log(`\n判读：上述 fetch/xhr/storage/hardware/print 若全为 0，则本界面为**纯模拟器**，`);
  console.log(`      其全部硬件成功提示均为伪造，未产生任何真实副作用。`);
} catch (err) {
  console.error(`\n❌ 审计失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) console.log(`\n  (--keep) 临时入口已保留: ${path.basename(HTML_PATH)} / ${path.basename(TSX_PATH)}`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
