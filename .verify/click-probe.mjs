#!/usr/bin/env node
/**
 * 真点击命中探针 (True-Click Hit-Test Probe)
 * 编号: MTH-FE-2026-001 取证工具扩展
 *
 * 为什么需要它：
 *   `action-audit.mjs` 用 `el.click()` 触发点击 —— 那是**程序化派发**，
 *   完全绕过浏览器的命中测试 (hit testing)，因此它无法发现
 *   「按钮被同位置的其他元素挡住 / 3D 背面不可点」这类缺陷。
 *
 * 本探针改用浏览器真实点击的同一套机制取证：
 *   1) `document.elementFromPoint(按钮中心)` —— 浏览器命中的到底是谁；
 *   2) 在该命中元素上派发完整指针序列（over→down→up→click），与真人点击同路径；
 *   3) 记录点击前后按钮文案、全局新增文本（Toast/遥测日志）、真实资源请求。
 *
 * 用法:
 *   node .verify/click-probe.mjs
 *   node .verify/click-probe.mjs --keep
 * 退出码: 0 = 探针执行完成（不代表通过）, 1 = 执行失败
 */
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const has = (n) => argv.includes(n);
const KEEP = has('--keep');

const PORT = arg('--port', '3210');
const WIDTH = Number(arg('--width', '1600'));
const HEIGHT = Number(arg('--height', '1500'));
const LABEL = arg('--label', 'clickprobe');
const TARGET = arg('--target', 'src/components/merchant/printClusterV2/PrintClusterV2.tsx');
const TARGET_EXPORT = arg('--export', 'PrintClusterV2');
/** 反向验证开关：用 !important 覆盖把「命中共面双面」的缺陷注入回来，闸门必须转红 */
const BREAK_HIT = has('--break-hit');
/** 可选：注入 localStorage 状态（--stations-file 相对路径 JSON） */
const STATIONS_FILE = arg('--stations-file', '');
const SEED_JSON = STATIONS_FILE ? fs.readFileSync(path.resolve(ROOT, STATIONS_FILE), 'utf8') : '';
const POLICY_JSON = arg('--policy', '');

const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);

const HEAD_SCRIPT = `<script>
(function () {
  window.__CLICKPROBE__ = { errors: [], added: [], t0: Date.now() };
  var P = window.__CLICKPROBE__;
  window.addEventListener('error', function (e) {
    P.errors.push('window.onerror: ' + (e.message || e.type));
  });
  window.addEventListener('unhandledrejection', function (e) {
    P.errors.push('unhandledrejection: ' + ((e.reason && e.reason.message) || String(e.reason)));
  });
  var _ce = console.error;
  console.error = function () {
    P.errors.push('console.error: ' + Array.prototype.map.call(arguments, function (a) {
      return (a && a.message) || String(a);
    }).join(' '));
    return _ce.apply(console, arguments);
  };
  var _cle = console.warn;
  console.warn = function () { return _cle.apply(console, arguments); };
  // 记录点击之后新插入的可读文本（Toast / 遥测日志），用于判定「点击有没有产生反馈」
  document.addEventListener('DOMContentLoaded', function () {
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var ns = muts[i].addedNodes;
        for (var j = 0; j < ns.length; j++) {
          var t = (ns[j].textContent || '').trim().replace(/\\s+/g, ' ');
          if (t.length >= 3 && t.length <= 200) P.added.push({ at: Date.now() - P.t0, t: t });
        }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
${SEED_JSON ? `  try { localStorage.setItem('obsidian_printer_stations', ${JSON.stringify(SEED_JSON)}); } catch (e) {}` : ''}
${POLICY_JSON ? `  try { localStorage.setItem('obsidian_auto_print_policy', ${JSON.stringify(POLICY_JSON)}); } catch (e) {}` : ''}
})();
</script>${BREAK_HIT ? `
<!-- 反向验证注入：把修复前的缺陷状态「双面都可命中」还原回来（!important 反制内联样式） -->
<style>
  .pcv2-root [style*="pointer-events"] { pointer-events: auto !important; }
</style>` : ''}`;

function buildTsx(wrapperClass) {
  const wrapperOpen = wrapperClass
    ? `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },`
    : '';
  const wrapperClose = wrapperOpen ? ')' : '';

  return `// 临时入口 · 由 .verify/click-probe.mjs 生成，禁止手工编辑
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { ${TARGET_EXPORT} } from './${TARGET.replace(/^\.\//, '').replace(/\.tsx$/, '')}';

createRoot(document.getElementById('root')!).render(
  ${wrapperOpen}React.createElement(${TARGET_EXPORT})${wrapperClose}
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

setTimeout(async () => {
  const P = (window as any).__CLICKPROBE__;
  const out: string[] = [];
  const log = (s: string) => out.push(s);

  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const describe = (el) => {
    if (!el) return 'null';
    const cls = typeof el.className === 'string' ? el.className : '';
    const short = cls.split(/\\s+/).filter(Boolean).slice(0, 5).join('.');
    return el.tagName.toLowerCase() + '.' + short + ' ◀txt="' + norm(el.textContent).slice(0, 40) + '"';
  };
  /** 祖先 pointer-events 链：非 auto 的即为点击拦截嫌疑 */
  const peChain = (el) => {
    const bad = [];
    let p = el, i = 0;
    while (p && i < 16) {
      const cs = getComputedStyle(p);
      if (cs.pointerEvents !== 'auto') bad.push(i + ':' + p.tagName.toLowerCase() + '[' + cs.pointerEvents + ']');
      p = p.parentElement; i++;
    }
    return bad.length ? bad.join(' < ') : '全 auto';
  };
  const rectStr = (r) => [r.x, r.y, r.width, r.height].map((n) => Math.round(n)).join(',');
  /** 统一派发一次「真实鼠标点击」（命中谁就打给谁） */
  const clickAt = (cx, cy) => {
    const target = document.elementFromPoint(cx, cy) || document.body;
    const opt = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0, view: window };
    ['pointerover', 'mouseover', 'pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']
      .forEach((t) => {
        try { target.dispatchEvent(new MouseEvent(t, opt)); } catch (e) { /* ignore */ }
      });
    return target;
  };
  const centerOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, r };
  };
  /**
   * 翻面舞台：perspective:1200px 场景盒 → 其首个子元素即翻转容器。
   * 判定翻面必须看**翻转容器的 computed transform**，不能只看 pointer-events：
   * React 的样式立即生效，而 transform 由 0.55s CSS 过渡驱动
   * （虚拟时间下过渡推进极慢，会出现「PE 已翻、几何未翻」的中间态 → 单点采样必然落空）。
   */
  const flipBox = (btn) => {
    const scene = btn.closest('div[class*="perspective"]');
    return scene ? (scene.firstElementChild as HTMLElement) : null;
  };
  const IDENTITY = 'matrix(1, 0, 0, 1, 0, 0)';
  const waitFlipped = async (btn, want) => {
    for (let i = 0; i < 60; i++) {
      const box = flipBox(btn);
      const tf = box ? getComputedStyle(box).transform : 'none';
      if ((tf !== IDENTITY && tf !== 'none') === want) return { ok: true, tf };
      await sleep(300);
    }
    const box = flipBox(btn);
    return { ok: false, tf: box ? getComputedStyle(box).transform : 'none' };
  };
  /**
   * 确定性翻面：点击卡片头部**产品自带的「固定展开控制面板」图钉**。
   * 为什么不用派发 mouseover 模拟悬停：React 的 enter/leave 委托依赖 relatedTarget，
   * 合成事件时而触发时而不触发（实测同一张卡先翻后不翻），会让判定随机化。
   * 图钉是真实用户可点的界面能力，且把 isFlipped 置为**常驻**，状态可复现。
   */
  const pinCardOf = async (btn) => {
    let card = btn;
    for (let i = 0; i < 9 && card; i++) {
      card = card.parentElement;
      if (card && card.querySelector('button[title*="固定展开控制面板"]')) break;
    }
    if (!card) return { ok: false, why: '未找到卡片根（图钉按钮）' };
    // 关掉翻转过渡：仅消除探针对动画时钟的依赖，不改动产品视觉（过渡在真实浏览器照常播放）
    const box = flipBox(btn);
    if (box) box.style.transition = 'none';
    const pin = card.querySelector('button[title*="固定展开控制面板"]') as HTMLButtonElement;
    const c = centerOf(pin);
    const hit = document.elementFromPoint(c.x, c.y);
    const landed = hit === pin || pin.contains(hit);
    clickAt(c.x, c.y);
    const settled = await waitFlipped(btn, true);
    return { ok: settled.ok, why: (landed ? '图钉命中' : '图钉被截走') + ' / 翻转容器=' + settled.tf.slice(0, 26), flipped: settled.ok };
  };
  /**
   * 多点内采样：真实用户在按钮**任意可见位置**按下都能命中，
   * 因此只要 5 个采样点中有一个落在按钮上，该按钮即为「真可达」。
   * （单点取 bbox 中心在 3D 投影下会落在梯形之外，属方法论 §3 第 6 类检测器误报。）
   */
  const sampleHits = (btn, r) => {
    const pts = [
      [0.5, 0.5], [0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7],
    ];
    return pts.map(([fx, fy]) => {
      const x = r.x + r.width * fx;
      const y = r.y + r.height * fy;
      const el = document.elementFromPoint(x, y);
      return { x: Math.round(x), y: Math.round(y), el, ok: el === btn || btn.contains(el) };
    });
  };
  const addedSince = (t) => P.added.filter((x) => x.at >= t).map((x) => x.t);
  /** 祖先 3D/命中链：判定「谁在 3D 空间里、谁朝后、谁能被命中」 */
  const chain = (el) => {
    const parts = [];
    let p = el, i = 0;
    while (p && i < 8) {
      const cs = getComputedStyle(p);
      parts.push(i + ':' + p.tagName.toLowerCase() +
        '[tf=' + (cs.transform === 'none' ? 'none' : cs.transform.slice(0, 46)) +
        '|pe=' + cs.pointerEvents +
        '|bfv=' + cs.backfaceVisibility + ']');
      p = p.parentElement; i++;
    }
    return parts.join(' <- ');
  };
  const newText = (t) => {
    const seen = new Set<string>();
    const list = [];
    for (const s of addedSince(t)) {
      if (seen.has(s)) continue;
      seen.add(s);
      list.push(s);
    }
    return list.slice(0, 8).join(' ⏐ ');
  };

  // ---------- ① 真实配置与信道判定 ----------
  try {
    const store = await import('./src/components/merchant/printClusterV2/bridge/useRealPrinters');
    const cmds = await import('./src/utils/printClusterCommands');
    const stations = store.readStations();
    log('=== 真实档口配置 → 信道判定（resolveChannel 真源）===');
    for (const s of stations) {
      log('  ' + s.id + ' | ' + s.name + ' | stationType=' + s.stationType + ' | connectionType=' + String(s.connectionType) +
        ' | ip=' + String(s.deviceIp || '-') + ':' + String(s.port || '-') + ' → 信道=' + cmds.resolveChannel(s));
    }
  } catch (e) {
    log('!! 读取档口配置失败: ' + (e as Error).message);
  }

  // ---------- ② 本机打印桥真实可达性（页面视角） ----------
  try {
    const b = await import('./src/utils/localPrintBridge');
    const st = await b.probeLocalBridge();
    log('=== 本机打印桥（页面视角实测）===');
    log('  online=' + st.online + ' error=' + String(st.error || '-') + ' detail=' + JSON.stringify(st).slice(0, 220));
  } catch (e) {
    log('!! 打印桥探测异常: ' + (e as Error).message);
  }

  // ---------- ③ 逐按钮真点击 ----------
  const addLogUnused = null;
  /**
   * 反向验证：把修复的**两层防线同时**拆掉，还原到修复前状态。
   *   防线① pointer-events（由 --break-hit 的 !important 样式反制）
   *   防线② inert 属性（inert 无法被 CSS 覆盖，只能由脚本摘除）
   * 只拆一层是**假反向验证**：实测仅反制 pointer-events 时闸门仍全绿，
   * 因为 inert 单独就足以挡住共面正面的命中（这正是方法论 §8 的陷阱）。
   */
  const stripInertIfBreaking = () => {
    if (${BREAK_HIT ? 'true' : 'false'}) {
      Array.from(document.querySelectorAll('[inert]')).forEach((el) => el.removeAttribute('inert'));
    }
  };
  const LABELS = ['测试出单', '切刀复位', '进纸5mm', '出单测试'];
  const results: { label: string; idx: number; reach: number; reacted: boolean; hit: string }[] = [];
  for (const label of LABELS) {
    // 注意：Material Symbols 图标以连字形式贡献文本（"receipt_long"），
    // 故 textContent 并非纯标签 —— 必须用 includes 匹配（首版用全等，命中数为 0，属检测器缺陷）
    const btns = Array.from(document.querySelectorAll('button')).filter(
      (b) => norm(b.textContent).includes(label) && norm(b.textContent).length < label.length + 30
    );
    log('');
    log('=== 标签「' + label + '」命中 ' + btns.length + ' 个按钮 ===');
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i] as HTMLButtonElement;
      const card = btn.closest('div.bg-white') || btn.parentElement;
      const head = card ? norm(card.querySelector('span')?.textContent).slice(0, 24) : '';
      log('  #' + i + ' 所属卡片=' + head);
      log('     disabled=' + btn.disabled + ' | 自身PE=' + getComputedStyle(btn).pointerEvents + ' | 祖先PE=' + peChain(btn));

      const r0 = btn.getBoundingClientRect();
      const hits0 = sampleHits(btn, r0);
      log('     [正面朝前] rect=' + rectStr(r0) + ' 命中采样=' +
        hits0.filter((h) => h.ok).length + '/5 例:' + describe(hits0[0].el));

      const pin = await pinCardOf(btn);
      stripInertIfBreaking();
      log('     [点图钉固定翻面] ' + pin.why + ' → 背面 PE=' + getComputedStyle(btn).pointerEvents +
        ' 已翻面=' + pin.flipped + (${BREAK_HIT ? 'true' : 'false'} ? ' ⚠️ 反向验证已拆防线(inert+PE)' : ''));
      log('     祖先3D链: ' + chain(btn));

      const r = btn.getBoundingClientRect();
      const hits = sampleHits(btn, r);
      const okCount = hits.filter((h) => h.ok).length;
      const first = hits.find((h) => h.ok);
      const cx = first ? first.x : r.x + r.width / 2;
      const cy = first ? first.y : r.y + r.height / 2;
      log('     [背面朝前] rect=' + rectStr(r) + ' 命中采样=' + okCount + '/5 例:' + describe(hits[0].el));
      if (okCount === 0) {
        const blocker = hits[0].el;
        log('     ❌ 5/5 采样均未命中按钮 —— 点击会被「' + (blocker ? blocker.tagName.toLowerCase() : 'null') + '」截走');
        log('        ├ 该元素 PE=' + (blocker ? getComputedStyle(blocker).pointerEvents : '-') +
          ' backfaceVisibility=' + (blocker ? getComputedStyle(blocker).backfaceVisibility : '-'));
        log('        └ 是否本卡祖先=' + String(!!(blocker && card && (card.contains(blocker) || blocker.contains(card)))));
      }

      const before = norm(btn.textContent);
      const t0 = Date.now() - P.t0;
      const target = clickAt(cx, cy);
      await sleep(320);
      const after = norm(btn.textContent);
      const added = newText(t0);
      log('     真点击目标=' + describe(target));
      log('     按钮文案 "' + before + '" → "' + after + '"（"出单中/复位中/步进中" = 熔断动效已启动）');
      log('     点击后新增文本: ' + (added || '（无任何新增文本）'));
      results.push({
        label: label,
        idx: i,
        reach: okCount,
        reacted: after !== before || !!added,
        hit: describe(target).slice(0, 70),
      });
      await sleep(2200);
      log('     2.5s 后按钮文案="' + norm(btn.textContent) + '"');
    }
  }

  // ---------- ④ 闸门结论（供 CI 判读；期望：intercepted=0 且 silent=0） ----------
  const intercepted = results.filter((r) => r.reach === 0);
  const silent = results.filter((r) => !r.reacted);
  log('');
  log('HITGATE buttons=' + results.length + ' reachable=' + results.filter((r) => r.reach > 0).length +
    ' intercepted=' + intercepted.length);
  log('HITGATE reacted=' + results.filter((r) => r.reacted).length + ' silent=' + silent.length);
  log('--- 逐按钮结论（RESULT>> 标签 #序号 命中采样数 有反应 真点击落点）---');
  results.forEach((r) => log('RESULT>> ' + r.label + ' #' + r.idx + ' 命中=' + r.reach + '/5 有反应=' + r.reacted + ' 落点=' + r.hit));

  // ---------- ④ 真实网络请求取证 ----------
  const res = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .filter((r) => /17778|9100/.test(r.name))
    .map((r) => r.name.replace(/^https?:\\/\\//, '') + ' dur=' + Math.round(r.duration) + 'ms');
  log('');
  log('=== 页面真实发出的打印相关请求（performance 真源）===');
  log(res.length ? res.map((s) => '  ' + s).join('\\n') : '  （零请求 —— 点击根本没有触达任何信道）');

  log('');
  log('=== 运行期错误 ===');
  log(P.errors.length ? P.errors.slice(0, 10).map((s) => '  ' + s).join('\\n') : '  （无）');

  const pre = document.createElement('pre');
  pre.id = 'clickprobe';
  pre.textContent = '\\n' + out.join('\\n') + '\\n';
  document.body.appendChild(pre);
}, 4600);
`;
}

// ── 执行 ──
let exitCode = 0;
const cleanup = [];
try {
  const wrapperClass = deriveWrapperClass(ROOT);
  console.log(`=== 真点击命中探针 · ${LABEL} ===`);
  console.log(`  目标       ${TARGET} → <${TARGET_EXPORT}>`);
  console.log(`  祖先类名链 ${wrapperClass || '⚠️ 未派生到，将裸挂载'}`);
  if (STATIONS_FILE) console.log(`  注入配置   ${STATIONS_FILE}`);

  fs.writeFileSync(HTML_PATH, buildProbeHtml({
    title: `True-Click Probe · ${LABEL}`,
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
    '--virtual-time-budget=120000',
    '--no-first-run', '--no-default-browser-check',
    `--window-size=${WIDTH},${HEIGHT}`,
    '--dump-dom',
    `http://127.0.0.1:${PORT}/_${LABEL}.html`,
  ], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

  const m = dom.match(/<pre id="clickprobe">([\s\S]*?)<\/pre>/);
  if (!m) throw new Error('未取到 #clickprobe —— 页面可能渲染失败');
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const lines = m[1].split('\n').map((s) => unesc(s.trimEnd()));
  lines.forEach((l) => console.log(l));

  // ---------- 闸门判读：真点击可达性 + 点击有反馈 ----------
  const num = (k) => {
    const hit = lines.find((l) => l.startsWith('HITGATE ') && l.includes(k + '='));
    if (!hit) return NaN;
    const mm = hit.match(new RegExp(k + '=(\\d+)'));
    return mm ? Number(mm[1]) : NaN;
  };
  const buttons = num('buttons');
  const intercepted = num('intercepted');
  const silent = num('silent');
  console.log(`\n=== 闸门判定 ===`);
  const gates = [
    ['buttons', buttons > 0, `必须探测到硬件动作按钮（实测 ${buttons}）—— 0 表示探针失效或界面未渲染`],
    ['intercepted', intercepted === 0, `被遮挡/截走的按钮数（实测 ${intercepted}）—— 非 0 即「点击不生效」回归`],
    ['silent', silent === 0, `点击后零反馈的按钮数（实测 ${silent}）—— 非 0 即点击被吞`],
  ];
  for (const [k, pass, why] of gates) {
    console.log(`  ${pass ? '✅' : '❌'} ${k}: ${why}`);
    if (!pass) exitCode = 1;
  }
  console.log(`\n结论: ${exitCode === 0 ? 'PASS ✅（全部硬件按钮真点击可达且有真实反馈）' : 'FAIL ❌'}`);
} catch (err) {
  console.error(`\n❌ 探针执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  if (KEEP) console.log(`\n  (--keep) 临时入口已保留: ${path.basename(HTML_PATH)} / ${path.basename(TSX_PATH)}`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
