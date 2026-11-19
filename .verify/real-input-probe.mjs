#!/usr/bin/env node
/**
 * 真实输入探针 (Real-Input Probe) · 走 CDP 浏览器级鼠标事件
 * 编号: MTH-FE-2026-001 取证工具扩展（第三级保真）
 *
 * 为什么需要它（保真度阶梯）：
 *   L1 `el.click()`               —— 程序化派发，绕过命中测试。只能证明「处理器存在」。
 *   L2 `elementFromPoint` + 派发  —— 走过命中测试，但不产生真实输入状态（hover/焦点/指针捕获）。
 *   L3 **CDP Input.dispatchMouseEvent** —— 浏览器内核级真实输入，与真人鼠标**完全同路径**：
 *        真实 hover → 真实 mouseover 委托 → React onMouseEnter → 翻面 → 再真实点击。
 *
 * 本探针用 L3，回答唯一问题：**用户拿鼠标点这些键，到底会不会有反应？**
 *
 * 用法:
 *   node .verify/real-input-probe.mjs [--width 1440] [--height 900] [--keep]
 * 退出码: 0 = 全部按钮真点击都有反应, 1 = 存在无反应按钮或执行失败
 */
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { spawn } from 'child_process';
import { deriveWrapperClass, buildProbeHtml, findBrowser } from './lib/context.mjs';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const has = (n) => argv.includes(n);

const PORT = arg('--port', '3210');
const CDP_PORT = Number(arg('--cdp-port', '9334'));
const WIDTH = Number(arg('--width', '1440'));
const HEIGHT = Number(arg('--height', '900'));
const LABEL = 'realinput';
const KEEP = has('--keep');
const TARGET = arg('--target', 'src/components/merchant/printClusterV2/PrintClusterV2.tsx');
const TARGET_EXPORT = arg('--export', 'PrintClusterV2');

const HTML_PATH = path.join(ROOT, `_${LABEL}.html`);
const TSX_PATH = path.join(ROOT, `_${LABEL}.tsx`);
const PROFILE = path.join(os.tmpdir(), `dsh-realinput-${Date.now()}`);

const HEAD_SCRIPT = `<script>
(function () {
  window.__RIP__ = { added: [], errors: [], t0: Date.now() };
  var P = window.__RIP__;
  window.addEventListener('error', function (e) { P.errors.push('onerror: ' + (e.message || e.type)); });
  window.addEventListener('unhandledrejection', function (e) {
    P.errors.push('unhandled: ' + ((e.reason && e.reason.message) || String(e.reason)));
  });
  var _ce = console.error;
  console.error = function () {
    P.errors.push('console.error: ' + Array.prototype.map.call(arguments, String).join(' '));
    return _ce.apply(console, arguments);
  };
  document.addEventListener('DOMContentLoaded', function () {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        for (var j = 0; j < muts[i].addedNodes.length; j++) {
          var t = (muts[i].addedNodes[j].textContent || '').trim().replace(/\\s+/g, ' ');
          if (t.length >= 3 && t.length <= 200) P.added.push({ at: Date.now() - P.t0, t: t });
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
  // 页面侧助手：一切几何读取都走真实布局
  window.__rip = {
    norm: function (s) { return String(s || '').replace(/\\s+/g, ' ').trim(); },
    list: function (label) {
      var self = this;
      return Array.from(document.querySelectorAll('button')).filter(function (b) {
        var t = self.norm(b.textContent);
        return t.indexOf(label) >= 0 && t.length < label.length + 30;
      });
    },
    info: function (label, idx) {
      var b = this.list(label)[idx];
      if (!b) return null;
      var r = b.getBoundingClientRect();
      var scene = b.closest('div[class*="perspective"]');
      var box = scene ? scene.firstElementChild : null;
      var tf = box ? getComputedStyle(box).transform : 'none';
      var card = b.closest('div.bg-white');
      return {
        cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2),
        w: Math.round(r.width), h: Math.round(r.height),
        text: this.norm(b.textContent),
        pe: getComputedStyle(b).pointerEvents,
        flipped: tf !== 'none' && tf !== 'matrix(1, 0, 0, 1, 0, 0)',
        cardTop: card ? Math.round(card.getBoundingClientRect().y) : 0,
        cardLeft: card ? Math.round(card.getBoundingClientRect().x) : 0,
        cardName: card ? this.norm(card.textContent).slice(0, 22) : '',
        hit: (function () {
          var el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (!el) return 'null';
          var cls = typeof el.className === 'string' ? el.className.split(/\\s+/).slice(0, 3).join('.') : '';
          // 注意：IIFE 内没有局部 self，裸 self 会解析为全局 window（首版即因此报 self.norm is not a function）
          var nm = window.__rip.norm;
          return el.tagName.toLowerCase() + '.' + cls + ' | ' + nm(el.textContent).slice(0, 26);
        })()
      };
    },
    outgoing: function () {
      return performance.getEntriesByType('resource')
        .filter(function (r) { return /17778|9100/.test(r.name); })
        .map(function (r) { return r.name.replace(/^https?:\\/\\//, ''); });
    },
    /** 把卡片滚到视口中央：视口外的元素 elementFromPoint 返回 null，属探针自污染 */
    reveal: function (label, idx) {
      var b = this.list(label)[idx];
      if (!b) return false;
      var card = b.closest('div.bg-white') || b;
      if (card.scrollIntoView) card.scrollIntoView({ block: 'center', inline: 'nearest' });
      return true;
    },
    /**
     * 给按钮打稳定标记后再测量。
     * 必要性：按「标签 + 下标」定位在**状态变化后会错位** —— 点击后按钮文案变成
     * 「出单中 (撤销)」，不再包含原标签，list() 立刻缩短，下标 #0 指向了另一张卡的按钮，
     * 于是「文案未变」被误判为「零反应」。
     */
    mark: function (label, idx, tag) {
      var b = this.list(label)[idx];
      if (!b) return false;
      b.setAttribute('data-rip', tag);
      return true;
    },
    infoTag: function (tag) {
      var b = document.querySelector('button[data-rip="' + tag + '"]');
      if (!b) return null;
      var r = b.getBoundingClientRect();
      var scene = b.closest('div[class*="perspective"]');
      var box = scene ? scene.firstElementChild : null;
      var tf = box ? getComputedStyle(box).transform : 'none';
      var nm = window.__rip.norm;
      return {
        cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2),
        w: Math.round(r.width), h: Math.round(r.height),
        text: nm(b.textContent),
        pe: getComputedStyle(b).pointerEvents,
        flipped: tf !== 'none' && tf !== 'matrix(1, 0, 0, 1, 0, 0)',
        hit: (function () {
          var el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (!el) return 'null';
          var cls = typeof el.className === 'string' ? el.className.split(/\\s+/).slice(0, 3).join('.') : '';
          return el.tagName.toLowerCase() + '.' + cls + ' | ' + nm(el.textContent).slice(0, 26);
        })()
      };
    },
    /** 状态无关的反馈真源：Toast 容器文本（每次动作都会 addToast） */
    toastText: function () {
      var c = document.querySelector('div[class*="fixed"][class*="bottom-4"]');
      return c ? this.norm(c.textContent) : '';
    }
  };
  return 'ok';
})();
</script>`;

function buildTsx(wrapperClass) {
  const open = wrapperClass ? `React.createElement('div', { className: ${JSON.stringify(wrapperClass)} },` : '';
  const close = open ? ')' : '';
  return `// 临时入口 · 由 .verify/real-input-probe.mjs 生成，禁止手工编辑
import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/index.css';
import { ${TARGET_EXPORT} } from './${TARGET.replace(/^\.\//, '').replace(/\.tsx$/, '')}';

createRoot(document.getElementById('root')!).render(
  ${open}React.createElement(${TARGET_EXPORT})${close}
);
`;
}

// ── 极简 CDP 客户端（Node 24 内建 WebSocket，无需 ws 依赖）──
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.consoleMsgs = [];
    this.logs = [];
    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
        this.consoleMsgs.push(`[${msg.params.type}] ${text}`);
      } else if (msg.method === 'Log.entryAdded') {
        this.logs.push(`[${msg.params.entry.level}] ${msg.params.entry.text}`);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP 超时: ${method}`)); }
      }, 30000);
    });
  }
  /** 求值并返回 JS 值（JSON 往返） */
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(`页面求值异常: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result?.value;
  }
  async mouse(type, x, y, extra = {}) {
    await this.send('Input.dispatchMouseEvent', {
      type, x, y, button: type === 'mouseMoved' ? 'none' : 'left',
      buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1,
      ...extra,
    });
  }
  /** 真人点击：**先移动、等倾斜收敛、再按** —— 按下与抬起之间不得再移鼠标 */
  async click(x, y) {
    await this.mouse('mousePressed', x, y);
    await sleep(70);
    await this.mouse('mouseReleased', x, y);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findPageTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch { /* not ready */ }
    await sleep(400);
  }
  throw new Error(`未能连上 CDP（端口 ${CDP_PORT}）`);
}

let exitCode = 0;
let chrome = null;
const cleanup = [];
try {
  const wrapperClass = deriveWrapperClass(ROOT);
  console.log(`=== 真实输入探针（CDP 内核级鼠标）· ${LABEL} ===`);
  console.log(`  目标       ${TARGET} → <${TARGET_EXPORT}>`);
  console.log(`  视口       ${WIDTH} × ${HEIGHT}`);
  console.log(`  祖先类名链 ${wrapperClass ? wrapperClass.slice(0, 70) + '…' : '⚠️ 未派生，裸挂载'}`);

  fs.writeFileSync(HTML_PATH, buildProbeHtml({
    title: `Real Input Probe · ${LABEL}`,
    scriptSrc: `_${LABEL}.tsx`,
    headScript: HEAD_SCRIPT,
  }), 'utf8');
  fs.writeFileSync(TSX_PATH, buildTsx(wrapperClass), 'utf8');
  cleanup.push(HTML_PATH, TSX_PATH);

  let online = false;
  try { online = (await fetch(`http://127.0.0.1:${PORT}/_${LABEL}.html`)).ok; } catch { /* offline */ }
  if (!online) throw new Error(`dev server 未在线（端口 ${PORT}）`);

  const browser = findBrowser();
  chrome = spawn(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    'about:blank',
  ], { stdio: 'ignore' });

  const target = await findPageTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('CDP WebSocket 连接失败')), { once: true });
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');

  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/_${LABEL}.html` });
  await sleep(5200); // 入场动画 2.6s + 打印桥探测
  const ready = await cdp.eval(`(function(){ return document.querySelectorAll('button').length; })()`);
  console.log(`  页面就绪   按钮总数 ${ready}`);

  const real = await cdp.eval(`JSON.stringify(window.devicePixelRatio)`);
  console.log(`  DPR        ${real}`);

  const LABELS = ['测试出单', '切刀复位', '进纸5mm', '出单测试'];
  const results = [];

  for (const label of LABELS) {
    const n = await cdp.eval(`window.__rip.list(${JSON.stringify(label)}).length`);
    console.log(`\n=== 「${label}」${n} 个 ===`);
    for (let i = 0; i < n; i++) {
      const tag = `${LABEL}-${label}-${i}`;
      const get = async () => JSON.parse(await cdp.eval(`JSON.stringify(window.__rip.infoTag(${JSON.stringify(tag)}))`));
      // 先滚进视口：视口外的坐标对真实输入无意义（elementFromPoint 返回 null）
      await cdp.eval(`window.__rip.reveal(${JSON.stringify(label)}, ${i})`);
      await cdp.eval(`window.__rip.mark(${JSON.stringify(label)}, ${i}, ${JSON.stringify(tag)})`);
      await sleep(500);
      const before = await get();
      if (!before) { console.log(`  #${i} 未找到按钮，跳过`); continue; }
      const toastBefore = await cdp.eval(`window.__rip.toastText()`);
      console.log(`  #${i} 按钮=${before.w}×${before.h} @(${before.cx},${before.cy})`);
      console.log(`      [真实输入前] pe=${before.pe} 已翻面=${before.flipped} 命中→ ${before.hit}`);

      // ① 真人「把鼠标移进卡片」→ 触发真实 hover → 翻面
      await cdp.mouse('mouseMoved', Math.round(before.cx - before.w), Math.round(before.cy - 150));
      await sleep(1200); // 翻转过渡 0.55s
      const hovered = await get();
      console.log(`      [真实 hover 后] pe=${hovered.pe} 已翻面=${hovered.flipped} 按钮=${hovered.w}×${hovered.h} @(${hovered.cx},${hovered.cy})`);
      console.log(`      [命中→] ${hovered.hit}`);
      if (!hovered.flipped) console.log('      ⚠️ 真实 hover 未触发翻面 —— 背面按键在真实输入下永不可达');

      // ② 真人「把鼠标移到按钮上」：倾斜动画会移动卡片，反复对位直到收敛
      let aim = hovered;
      for (let k = 0; k < 4; k++) {
        await cdp.mouse('mouseMoved', aim.cx, aim.cy);
        await sleep(500); // 等倾斜 (0.1s) 收敛
        const fresh = await get();
        const moved = Math.abs(fresh.cx - aim.cx) + Math.abs(fresh.cy - aim.cy);
        aim = fresh;
        if (moved <= 2) break;
      }
      console.log(`      [对位收敛] pe=${aim.pe} 已翻面=${aim.flipped} 按钮=${aim.w}×${aim.h} @(${aim.cx},${aim.cy}) 命中→ ${aim.hit}`);

      // ③ 覆盖检测：落点是否真的在该按钮上（toast 等浮层可能压住卡片）
      const onButton = aim.hit.includes('| ' + label) || aim.hit.includes(label) || aim.text.includes('中 (');
      if (!onButton || !aim.flipped) {
        console.log(`      ❌ 未取得可点落点（已翻面=${aim.flipped} 落在「${aim.hit}」）—— 判定为不可达，不派发点击`);
        results.push({ label, idx: i, reacted: false, w: aim.w, hit: aim.hit, reason: !aim.flipped ? 'hover 丢失/未翻面' : '落点被浮层覆盖' });
        continue;
      }

      // ④ 真人按下 + 抬起（中间不再移动鼠标）
      //    注意：页面侧 __RIP__.added[].at 是**相对页面加载**的毫秒数，不能拿 Date.now() 直接比（首版即因此恒为空）
      const t0 = await cdp.eval(`Date.now() - window.__RIP__.t0`);
      await cdp.click(aim.cx, aim.cy);
      await sleep(450);
      const after = await get();
      const toastAfter = await cdp.eval(`window.__rip.toastText()`);
      const added = JSON.parse(await cdp.eval(
        `JSON.stringify(window.__RIP__.added.filter(function(x){return x.at >= ${t0};}).map(function(x){return x.t;}).slice(0,6))`
      ));
      const textChanged = after.text !== before.text;
      const toastGrew = String(toastAfter).length > String(toastBefore).length;
      const reacted = textChanged || added.length > 0 || toastGrew;
      console.log(`      [真实点击后] 文案 "${before.text}" → "${after.text}"（变化=${textChanged}）`);
      console.log(`      Toast 文本长度 ${String(toastBefore).length} → ${String(toastAfter).length}（增长=${toastGrew}）`);
      console.log(`      新增文本: ${added.length ? added.join(' ⏐ ').slice(0, 240) : '（无）'}`);
      console.log(`      ${reacted ? '✅ 有反应' : '❌ 零反应'}`);
      results.push({ label, idx: i, reacted, w: aim.w, hit: aim.hit, reason: reacted ? '' : '点击已落在按钮上但零反馈' });
      await sleep(1900); // 等熔断动效归位
    }
  }

  const outgoing = await cdp.eval(`JSON.stringify(window.__rip.outgoing())`);
  const errors = await cdp.eval(`JSON.stringify(window.__RIP__.errors)`);
  console.log(`\n=== 页面真实发出的打印请求 ===\n  ${outgoing}`);
  console.log(`=== 运行期错误 ===\n  ${errors}`);

  const silent = results.filter((r) => !r.reacted);
  console.log(`\n=== 闸门判定 ===`);
  console.log(`  按钮总数 ${results.length} · 有反应 ${results.length - silent.length} · 零反应 ${silent.length}`);
  results.forEach((r) => console.log(`  ${r.reacted ? '✅' : '❌'} ${r.label} #${r.idx}  宽=${r.w}px  ${r.reason ? '原因=' + r.reason + '  ' : ''}落点=${r.hit.slice(0, 56)}`));
  if (!results.length) { console.log('  ❌ 未探测到任何按钮（探针失效或界面未渲染）'); exitCode = 1; }
  if (silent.length) { console.log(`  ❌ ${silent.length} 个按钮真实鼠标点击零反应`); exitCode = 1; }
  console.log(`\n结论: ${exitCode === 0 ? 'PASS ✅（真实鼠标输入下全部按钮均有反应）' : 'FAIL ❌'}`);
} catch (err) {
  console.error(`\n❌ 探针执行失败: ${err.message}`);
  exitCode = 1;
} finally {
  try { chrome?.kill(); } catch { /* ignore */ }
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { /* ignore */ }
  if (KEEP) console.log(`\n  (--keep) 临时入口已保留: ${path.basename(HTML_PATH)} / ${path.basename(TSX_PATH)}`);
  else for (const f of cleanup) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
process.exit(exitCode);
