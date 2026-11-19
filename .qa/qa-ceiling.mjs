/**
 * Q1 · 环境 rAF 天花板实测
 * ============================================================================
 * 目的：独立复核「控台 236.8fps」—— 它是环境天花板，还是真实余量？
 *
 * 测法：在同一台机器、同一个浏览器二进制下，测 4 类页面的 rAF 回调节拍：
 *   S0  about:blank 完全空白页，rAF 空跑（回调里什么都不做）
 *   S1  data: 最小静态页（一行文字），rAF 空跑
 *   S2  data: 最小静态页，rAF + 每帧真的改 DOM transform（产生不同画面）
 *   S3  应用自身页面（非控台），rAF 空跑 —— 看「重页面但无动画」能到多少
 *
 * 再叠加一个决定性实验：同一组页面在「解除 vsync/帧率限制」flag 下重测。
 *   · 若空白页也涨到几百上千 → 240 是策略上限，236.8 ≈ 吃满
 *   · 若空白页涨、应用不涨 → 应用本身是瓶颈，236.8 还有空间
 *
 * 只测，不改任何业务源码。
 */
import { CDP, newPage, evaluate, goto, sleep, activate } from './cdp.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const DURATION_MS = Number(process.env.DURATION_MS || 10000);
const MINIMAL_URL = pathToFileURL(resolve(process.cwd(), '.qa/minimal.html')).href;

/** 页面内注入：装一个 rAF 采样器，返回 window.__qa */
const INSTALL = `
(() => {
  if (window.__qa && window.__qa.reset) { window.__qa.reset(); return true; }
  const state = { samples: [], longtasks: [], running: true, mutate: false, node: null, t0: 0, last: 0 };
  try {
    const po = new PerformanceObserver((l) => {
      for (const e of l.getEntries()) state.longtasks.push({ start: e.startTime, dur: e.duration });
    });
    po.observe({ entryTypes: ['longtask'] });
  } catch (e) { /* longtask 不支持则忽略 */ }

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;background:red;z-index:2147483647';
  (document.body || document.documentElement).appendChild(box);
  state.node = box;

  const tick = (now) => {
    if (state.samples.length) state.samples.push(now - state.last);
    state.last = now;
    if (state.mutate && state.node) {
      state.node.style.transform = 'translateX(' + ((state.samples.length * 3) % 300) + 'px)';
      state.node.style.background = state.samples.length % 2 ? 'red' : 'blue';
    }
    if (state.running) requestAnimationFrame(tick);
  };
  state.t0 = performance.now();
  state.last = state.t0;
  requestAnimationFrame(tick);

  window.__qa = {
    reset() {
      state.samples = []; state.longtasks = [];
      state.running = true; state.mutate = false;
      state.t0 = performance.now(); state.last = state.t0;
      if (!state.node.isConnected) (document.body || document.documentElement).appendChild(state.node);
      requestAnimationFrame(tick);
    },
    setMutate(v) { state.mutate = v; },
    stop() { state.running = false; },
    read() {
      const d = state.samples.slice();
      const sorted = d.slice().sort((a, b) => a - b);
      const q = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null;
      const total = state.last - state.t0;
      return {
        count: d.length,
        elapsedMs: total,
        fps: total > 0 ? (d.length / total) * 1000 : 0,
        p50: q(0.5), p95: q(0.95), p99: q(0.99),
        min: sorted[0] ?? null,
        max: sorted[sorted.length - 1] ?? null,
        mean: d.length ? d.reduce((a, b) => a + b, 0) / d.length : null,
        longtaskCount: state.longtasks.length,
        longtaskTotal: Math.round(state.longtasks.reduce((a, b) => a + b.dur, 0)),
        hist: (() => {
          const h = {};
          for (const v of d) { const k = (Math.round(v * 2) / 2).toFixed(1); h[k] = (h[k] || 0) + 1; }
          return Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 8);
        })(),
      };
    },
  };
  return true;
})()
`;

async function measure(cdp, sessionId, label, { mutate = false, durationMs = DURATION_MS } = {}) {
  await activate(cdp, sessionId);
  // 装一次 → 重置（丢弃预热帧）→ 正式观察
  await evaluate(cdp, sessionId, INSTALL, { awaitPromise: false });
  const ok = await evaluate(
    cdp, sessionId,
    `window.__qa.setMutate(${mutate}); window.__qa.reset(); typeof window.__qa === 'object'`,
    { awaitPromise: false }
  );
  if (!ok) throw new Error(`采样器安装失败: ${label}`);

  // rAF 活性门禁：若 1.2s 内一帧都没回调，说明该 target 没在产帧（被遮挡/后台），
  // 此时的 fps=0 是测量假象而非真实性能，必须报错而不是记 0。
  await sleep(1200);
  const live = await evaluate(cdp, sessionId, 'window.__qa.read().count');
  if (!live) {
    const href = await evaluate(cdp, sessionId, 'location.href');
    throw new Error(`rAF 未触发（target 未产帧，测量无效）: ${label} href=${href}`);
  }
  // 重新 reset 丢掉门禁期间的热身帧
  await evaluate(cdp, sessionId, `window.__qa.setMutate(${mutate}); window.__qa.reset();`, { awaitPromise: false });
  await sleep(durationMs);
  const r = await evaluate(cdp, sessionId, 'window.__qa.stop(), window.__qa.read()');
  r.label = label;
  return r;
}

function fmt(r) {
  const f = (v, d = 2) => (v == null ? 'n/a' : v.toFixed(d));
  return [
    `${r.label.padEnd(34)}`,
    `fps=${f(r.fps, 1).padStart(7)}`,
    `p50=${f(r.p50).padStart(6)}ms`,
    `p95=${f(r.p95).padStart(6)}ms`,
    `max=${f(r.max).padStart(7)}ms`,
    `n=${String(r.count).padStart(6)}`,
    `longtask=${r.longtaskCount}`,
  ].join('  ');
}

const MINIMAL_HTML = null; // 已改用 file:// 静态页（data: URL 在 headless 下导航不可靠）

async function runSuite(tag) {
  const cdp = await CDP.connect();
  const out = [];
  const scenarios = [
    { label: `${tag} S0 about:blank (rAF空跑)`, url: 'about:blank', settle: 0 },
    { label: `${tag} S1 最小静态页 (rAF空跑)`, url: MINIMAL_URL, settle: 300 },
    { label: `${tag} S2 最小静态页 (每帧改DOM)`, url: MINIMAL_URL, settle: 300, mutate: true },
    ...(process.env.APP_URL
      ? [{ label: `${tag} S3 客食端首页 (rAF空跑)`, url: process.env.APP_URL, settle: 4000 }]
      : []),
  ];
  try {
    for (const sc of scenarios) {
      try {
        const { sessionId } = await newPage(cdp);
        await goto(cdp, sessionId, sc.url);
        if (sc.settle) await sleep(sc.settle);
        out.push(await measure(cdp, sessionId, sc.label, { mutate: !!sc.mutate }));
      } catch (e) {
        out.push({ label: sc.label, error: String(e.message || e) });
      }
    }
  } finally {
    cdp.close();
  }
  return out;
}

const args = process.argv.slice(2);
const tag = args[0] || 'default';
const results = await runSuite(tag);

console.log(`\n===== rAF 天花板实测 · ${tag} =====`);
console.log(`每项连续观察 ${DURATION_MS}ms\n`);
for (const r of results) {
  if (r.error) { console.log(`${r.label.padEnd(34)}  ❌ 失败: ${r.error}`); continue; }
  console.log(fmt(r));
  console.log(`${' '.repeat(34)}  间隔直方图(ms→次数): ${r.hist.map(([k, v]) => `${k}:${v}`).join('  ')}`);
}
console.log('\n(完整 JSON 已省略)')
