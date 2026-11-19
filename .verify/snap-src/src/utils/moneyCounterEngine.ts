/**
 * moneyCounterEngine —— 全局金额滚动动效引擎（纯 TS，无 JSX，可直接单测）
 * ============================================================================
 * 职责：扫描「满足金额字段条件的」DOM 文本节点，在其**原位上**滚动数字。
 *
 * ★ 零风险铁律：只改写既有文本节点的 `data`，
 *   绝不新增 / 删除 / 移动任何 React 渲染的节点。
 *   原因：若全局层包裹或移走 React 的节点，React 之后卸载该子树时会对自己创建的
 *   节点调用 removeChild —— 节点已不在原位 → `NotFoundError` 崩溃。
 *   因此本引擎只做「文本替换」，`¥`、千分位、符号、单位、子节点结构全部保持原位。
 *
 * 竞态消除：每帧写入前比对「DOM 当前文本」与「我们上次写入的文本」——
 *   不同即说明外部（React）刚写了新值，立刻以新值为目标续滚。
 *   因此不存在「我们覆盖了外部值」或「外部值被忽略」的窗口。
 *
 * 触发时机：① 首次加载（挂载即全量扫描）② 刷新/重挂载（同父容器 4s 内记忆值续滚）
 *          ③ 数值变化（MutationObserver）+ 手动 `refreshMoneyCounters()`
 * 前置条件：结构命中 selector ∧ 内容整段是金额 ∧ 未被排除（详见 moneyFormat.ts）
 * ============================================================================
 */

import {
  findMoneyTextNode,
  formatMoneyLike,
  isMoneyFieldElement,
  MONEY_FIELD_SELECTOR,
  parseMoneyText,
  prefersStaticMoney,
  type MoneyParts
} from './moneyFormat.ts';

/* ============================================================================
   一、滚轮最短路径（供 MoneyCounter 逐位滚轮使用，可单测）
   ============================================================================ */

/**
 * 最近路径增量：从 prevDigit 滚到 targetDigit 需要走几格（结果 ∈ [-5, 5]）。
 * 保证 9 → 0 只滚 1 格，绝不倒转 9 格。
 */
export function shortestWheelDelta(prevDigit: number, targetDigit: number): number {
  const prev = ((Math.round(prevDigit) % 10) + 10) % 10;
  const target = ((Math.round(targetDigit) % 10) + 10) % 10;
  let delta = target - prev;
  if (delta > 5) delta -= 10;
  if (delta < -5) delta += 10;
  return delta;
}

/* ============================================================================
   二、时长与缓动
   ============================================================================ */

/** 首帧滚动时长：位数越多稍长，但有上限（避免大额慢到发困） */
export function firstRunDuration(value: number): number {
  const digits = String(Math.round(Math.abs(value))).length;
  return Math.min(1100, 420 + digits * 90);
}

/** 数值变化滚动时长：变化越大稍长 */
export function changeDuration(from: number, to: number): number {
  const delta = Math.abs(to - from);
  const base = Math.abs(to) >= 1000 ? 520 : 380;
  return Math.min(900, base + Math.min(240, delta));
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/* ============================================================================
   三、引擎状态（模块级单例）
   ============================================================================ */

export interface MoneyTween {
  node: Text;
  parts: MoneyParts;
  from: number;
  to: number;
  start: number;
  duration: number;
  /** 我们上次写进该节点的文本（写前校验用） */
  written: string;
}

const tweens = new Map<Text, MoneyTween>();
const parentMemory = new WeakMap<Element, { value: number; at: number }>();
const MEMORY_MS = 4000;

const pending = new Set<Node>();
let rafId = 0;
let flushId = 0;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** 仅供测试：暴露当前活动动画数 */
export function activeTweenCount(): number {
  return tweens.size;
}

/** 仅供测试/调试：当前动画快照 */
export function debugTweenSnapshot(): Array<Record<string, unknown>> {
  const t = now();
  return Array.from(tweens.values()).map((tween) => ({
    text: tween.node.data,
    written: tween.written,
    from: tween.from,
    to: tween.to,
    duration: Math.round(tween.duration),
    progress: tween.duration <= 0 ? 1 : Math.min(1, Math.round(((t - tween.start) / tween.duration) * 100) / 100)
  }));
}

function ensureLoop(): void {
  if (rafId || typeof requestAnimationFrame === 'undefined') return;
  rafId = requestAnimationFrame(tick);
  armStallGuard();
}

/* ============================================================================
   三·补 · rAF 停摆兜底（2026-10-13）
   ----------------------------------------------------------------------------
  背景：引擎的滚动靠 rAF 逐帧推进。若运行环境的 rAF **存在但永不回调**
  （headless Chrome 无合成器、后台/不可见标签页、浏览器省电节流、iframe 冻结），
  则 tick 永跑不到，而首帧写入的「同位数种子值」（如 100.00）会被永久留在 DOM 里，
  屏幕显示一个与真实数据无关的假值（实测：购物车 259.00 显示成 100.00）。

  对策分两层：
    ① 安装期活性探针（rafLiveness，三态 + 全站一次性）：
       rAF 若在 RAF_PROBE_MS 内不回调，判为不可用 → **连种子都不写**，
       DOM 始终保持 React 渲染的真实值，动画只是增强而非前提。
    ② 运行期停摆兜底（armStallGuard）：一旦 rAF 曾回调过（说明环境有合成器），
       启动定时器；若超过 STALL_GUARD_MS 没有任何一帧推进，判定为中途停摆，
       立刻把所有 tween 的**终值**落到 DOM，并停止等待 rAF。
   ============================================================================ */

/** 安装期 rAF 探测窗口 */
const RAF_PROBE_MS = 120;
/** 运行期停摆判定窗口（正常 60fps 下 ≈ 18 帧没动即视为停摆） */
const STALL_GUARD_MS = 300;

let stallTimer: ReturnType<typeof setTimeout> | null = null;

/** 探针定论前、暂缓落种子的节点（等 rAF 活性结论；定论为可用后补落种子） */
const pendingRolls: Array<{ node: Text; seedFrom: number }> = [];

/** 把某个 tween 的终值落盘（幂等） */
function settleTween(node: Text, tween: { to: number; parts: MoneyParts; written: string }): void {
  const finalText = formatMoneyLike(tween.to, tween.parts);
  if (node.data !== finalText) node.data = finalText;
  tween.written = finalText;
}

/** 立即把所有进行中的 tween 落到终值并清空，中止后续 rAF 调度 */
function settleAll(): void {
  for (const tween of Array.from(tweens.values())) {
    if (tween.node.isConnected) settleTween(tween.node, tween);
  }
  tweens.clear();
  if (rafId && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(rafId);
  }
  rafId = 0;
  pending.clear();
}

function clearStallGuard(): void {
  if (stallTimer !== null) {
    clearTimeout(stallTimer);
    stallTimer = null;
  }
}

/**
 * 运行期兜底：只在「有合成器、rAF 正常启动过」的前提下才武装。
 * 每次 tick 都会重置；若窗口内没有下一帧，则判定停摆并落终值。
 */
function armStallGuard(): void {
  if (stallTimer !== null) return;
  if (typeof setTimeout === 'undefined') return;
  stallTimer = setTimeout(() => {
    stallTimer = null;
    // 窗口内没有任何一帧推进 ⇒ rAF 已停摆（页面被冻结/节流）
    if (rafId !== 0 || tweens.size > 0) settleAll();
  }, STALL_GUARD_MS);
}

/**
 * 全站一次性 rAF 活性探针（三态）：
 *   true  ⇒ 已确认 rAF 会回调，可安全落种子并做滚动动画
 *   false ⇒ 已确认 rAF 不会回调（或无 API / 文档隐藏），**不落种子**，DOM 保持真实值
 *   null  ⇒ 探针尚未定论（正在等第一帧），此时先不落种子，由 flushPendingRolls 补
 *
 * 之所以不用 Promise：`installMoneyCounter` 必须**同步**返回 handle，
 * React useEffect 的清理函数依赖这个同步契约，改成异步会引入竞态。
 */
let rafLiveState: boolean | null = null;

function rafLiveness(): boolean | null {
  if (rafLiveState !== null) return rafLiveState;
  if (typeof requestAnimationFrame === 'undefined') {
    rafLiveState = false;
    return false;
  }
  // 文档不可见时 rAF 必然被冻结 —— 直接判不可用，避免留下假值
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    rafLiveState = false;
    return false;
  }
  // 发起一次探测帧；若在 RAF_PROBE_MS 内没回调，判为不可用
  let settled = false;
  requestAnimationFrame(() => {
    if (settled) return;
    settled = true;
    rafLiveState = true;
    flushPendingRolls();
  });
  if (typeof setTimeout !== 'undefined') {
    setTimeout(() => {
      if (settled) return;
      settled = true;
      rafLiveState = false;
      // rAF 停摆：清掉等待中的节点，DOM 保持真实值
      pendingRolls.length = 0;
    }, RAF_PROBE_MS);
  }
  return null;
}

/** 供卸载时复位探针（避免热更新/重挂载后沿用旧的结论） */
function resetRafLiveness(): void {
  rafLiveState = null;
  pendingRolls.length = 0;
}

/** 仅供测试/调试：最近若干帧的写入轨迹 */
export const debugTrace: Array<Record<string, unknown>> = [];

export function tick(frameTime?: number): void {
  rafId = 0;
  // 帧已推进：重置停摆兜底窗口
  clearStallGuard();
  armStallGuard();
  // ★ 统一时钟：只使用 now()（performance.now / Date.now）。
  //   rAF 回调传入的 timestamp 与 performance.now() 在部分环境（如 jsdom、iframe）
  //   并不同源，混用会让 progress 变负、缓动函数外推出荒谬数值。
  //   progress 再做一次 [0,1] 双向夹取，作为第二道防线。
  void frameTime;
  const t = now();
  for (const tween of Array.from(tweens.values())) {
    const { node } = tween;
    if (!node.isConnected) {
      tweens.delete(node);
      continue;
    }

    // ★ 写前校验：DOM 当前文本 ≠ 我们上次写入 → 外部改了值 → 以新值续滚
    if (node.data !== tween.written) {
      const fresh = parseMoneyText(node.data ?? '');
      if (!fresh) {
        tweens.delete(node);
        continue;
      }
      tween.from = parseMoneyText(tween.written)?.value ?? tween.from;
      tween.to = fresh.value;
      tween.parts = fresh;
      tween.start = t;
      tween.duration = changeDuration(tween.from, tween.to);
    }

    const progress = tween.duration <= 0 ? 1 : Math.max(0, Math.min(1, (t - tween.start) / tween.duration));
    const value = progress >= 1 ? tween.to : tween.from + (tween.to - tween.from) * easeOutCubic(progress);
    const text = formatMoneyLike(value, tween.parts);
    if (debugTrace.length < 40) {
      debugTrace.push({ frameTime: t, start: tween.start, progress, value, text, from: tween.from, to: tween.to });
    }
    if (text !== tween.written) {
      node.data = text;
      tween.written = text;
    }
    if (progress >= 1) {
      const parent = node.parentElement;
      if (parent) parentMemory.set(parent, { value: tween.to, at: Date.now() });
      tweens.delete(node);
    }
  }
  if (tweens.size > 0) ensureLoop();
}

/**
 * 首帧滚动起点策略：
 *   'zero'   经典倒计时观感：从 0 滚到目标（数字位数会由少变多，容器宽度随之变化，
 *            可能引起同排元素轻微回流）；
 *   'stable' 布局零回流：从一个**与目标位数相同**的起点滚起（如 ¥1,280.50 从 ¥1,000.00 起），
 *            宽度全程不变，代价是滚动幅度较小。
 * 默认 'stable'（本项目对排版稳定性/防溢出有硬性要求）；
 * 需要经典观感时：`window.__MONEY_COUNTER_FROM_ZERO__ = true`
 */
function firstRunStart(target: number, mode: 'zero' | 'stable'): number {
  if (mode === 'zero') return 0;
  const magnitude = Math.abs(target);
  const digits = String(Math.floor(magnitude)).length;
  if (digits <= 1) return 0;
  // 与目标**同位数**的最小值（如 1,280.50 → 1,000.00），确保滚动全程宽度不变
  const sameWidthFloor = Math.pow(10, digits - 1);
  return target < 0 ? -sameWidthFloor : sameWidthFloor;
}

function firstRunMode(): 'zero' | 'stable' {
  if (typeof window === 'undefined') return 'stable';
  const w = window as unknown as { __MONEY_COUNTER_FROM_ZERO__?: boolean };
  return w.__MONEY_COUNTER_FROM_ZERO__ ? 'zero' : 'stable';
}

/* ============================================================================
   四、接管与扫描
   ============================================================================ */

export function enhanceTextNode(node: Text, reason: 'discover' | 'external' = 'discover'): boolean {
  if (!node.isConnected) return false;
  const parent = node.parentElement;
  if (!parent || !isMoneyFieldElement(parent)) return false;
  const fresh = parseMoneyText(node.data ?? '');
  if (!fresh) return false;

  const t = now();
  const existing = tweens.get(node);
  if (existing) {
    // ★ 2026-10-13 根治「引擎自噬」：滚动进行中，DOM 里躺着的是**我们自己刚写的值**
    //   （同位数种子 seed，或上一帧的插值）。此时若把它当成「外部新值」重新定目标，
    //   就会把 to 改成种子的数值（如三位数种子 100），滚动随即滚向 100 并永久停在那，
    //   屏幕上显示一个与真实数据无关的假值（实测：193.00 → 显示 100.00）。
    //
    //   触发路径：引擎写 seed ⇒ MutationObserver 收到 characterData/attributes ⇒ schedule
    //   ⇒ flush ⇒ scanElement/scanNode ⇒ 再次 enhanceTextNode ⇒ existing 分支 ⇒ to=100。
    //
    //   判据：DOM 当前文本 === 我们上次写入的文本 ⇒ 这是自己写的，**不是外部变更**，
    //   维持原目标（to）不动，仅确保循环在跑即可。
    if (node.data === existing.written) {
      ensureLoop();
      return true;
    }
    existing.to = fresh.value;
    existing.parts = fresh;
    existing.start = t;
    existing.duration = changeDuration(existing.from, existing.to);
    ensureLoop();
    return true;
  }

  const memorised = parentMemory.get(parent);
  const remembered = memorised && Date.now() - memorised.at < MEMORY_MS ? memorised.value : null;
  const isFirstRun = reason === 'discover' && remembered === null;
  const host = parent as HTMLElement;
  const visible = host.offsetParent !== null || parent.getClientRects().length > 0;
  // 首次加载且可见且金额 ≥1 元才滚动；离屏/零值/重挂载直接落值，避免空转与闪回
  const shouldRoll = isFirstRun && visible && Math.abs(fresh.value) >= 1;
  const from = remembered ?? (shouldRoll ? firstRunStart(fresh.value, firstRunMode()) : fresh.value);
  const duration = remembered !== null ? changeDuration(remembered, fresh.value) : shouldRoll ? firstRunDuration(fresh.value) : 0;
  const staticMode = prefersStaticMoney();

  tweens.set(node, {
    node,
    parts: fresh,
    from,
    to: fresh.value,
    start: t,
    duration: staticMode ? 0 : duration,
    written: node.data ?? ''
  });

  if (duration > 0 && !staticMode) {
    // ★ 2026-10-13 根治：种子值只在「rAF 确认真的会回调」时才写入。
    //
    // 原实现无条件先写种子（如 100.00）再指望 rAF 逐帧滚到真值。一旦 rAF 存在但
    // 永不回调（headless 无合成器 / 后台标签页 / 省电节流 / iframe 冻结），
    // 种子就被永久留在 DOM 里，屏幕显示一个与真实数据无关的假值。
    //
    // 现在：先过一道**全局一次性** rAF 活性探针（结果缓存，全站复用）——
    //   · 探针通过 ⇒ 环境有合成器，按原逻辑落种子并滚动（动画观感完全不变）；
    //   · 探针失败 ⇒ 判定 rAF 停摆，**不落种子**，DOM 保持 React 渲出的真实值；
    //   · 探针尚未定论 ⇒ 先不落种子，等结论出来再补（见 onRafLiveness）
    const live = rafLiveness();
    if (live === true) {
      const seed = formatMoneyLike(from, fresh);
      node.data = seed;
      const tw = tweens.get(node);
      if (tw) tw.written = seed;
      ensureLoop();
    } else if (live === false) {
      // 环境确认不可用：放弃该节点的滚动，DOM 保持真实值
      tweens.delete(node);
    } else {
      // 结论未定：登记回调，探针定论后若可用则补上种子并开滚
      pendingRolls.push({ node, seedFrom: from });
    }
  }
  return true;
}

/** 探针定论为「可用」时，把等待中的节点补上种子并启动滚动 */
function flushPendingRolls(): void {
  for (const item of pendingRolls.splice(0)) {
    const { node, seedFrom } = item;
    const tw = tweens.get(node);
    if (!tw || !node.isConnected) continue;
    const seed = formatMoneyLike(seedFrom, tw.parts);
    node.data = seed;
    tw.written = seed;
    tw.start = now();
  }
  if (pendingRolls.length === 0) ensureLoop();
}

function scanElement(el: Element): void {
  if (!(el instanceof Element)) return;
  if (el.closest?.('[data-money-counter="off"]')) return;
  if (el.matches(MONEY_FIELD_SELECTOR)) {
    const node = findMoneyTextNode(el);
    if (node) enhanceTextNode(node, 'discover');
  }
  el.querySelectorAll(MONEY_FIELD_SELECTOR).forEach((child) => {
    const node = findMoneyTextNode(child);
    if (node) enhanceTextNode(node, 'discover');
  });
}

export function scanNode(root: Node): void {
  if (root.nodeType === 3 /* TEXT_NODE */) {
    enhanceTextNode(root as Text, 'discover');
    return;
  }
  if (root.nodeType !== 1 /* ELEMENT_NODE */) return;
  scanElement(root as Element);
}

function flush(): void {
  flushId = 0;
  const nodes = Array.from(pending);
  pending.clear();
  for (const node of nodes) {
    if (!node.isConnected) continue;
    if (node.nodeType === 3) {
      const text = node as Text;
      const tween = tweens.get(text);
      // 进行中的节点由 tick 的写前校验负责；这里只处理「静止节点被外部改写」
      if (tween && text.data === tween.written) continue;
      enhanceTextNode(text, tween ? 'external' : 'discover');
      continue;
    }
    scanNode(node);
  }
}

function schedule(node: Node): void {
  pending.add(node);
  if (!flushId && typeof requestAnimationFrame !== 'undefined') flushId = requestAnimationFrame(flush);
}

/** 对外：手动重扫（整批数据刷新后调用，等价于「刷新界面」） */
export function refreshMoneyCounters(root?: Element): void {
  if (typeof document === 'undefined') return;
  const target = root ?? document.body;
  if (!target) return;
  schedule(target);
}

/* ============================================================================
   五、安装 / 卸载（React 层只负责调用它）
   ============================================================================ */

export interface MoneyCounterHandle {
  disconnect: () => void;
}

export function installMoneyCounter(options: { scanOnMount?: boolean } = {}): MoneyCounterHandle {
  const { scanOnMount = true } = options;
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return { disconnect: () => {} };
  }
  if (prefersStaticMoney()) return { disconnect: () => {} };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData' || record.type === 'attributes') {
        schedule(record.target);
        continue;
      }
      record.addedNodes.forEach((node) => {
        if (node.nodeType === 1 || node.nodeType === 3) schedule(node);
      });
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'id', 'data-amount']
  });

  const w = window as unknown as { refreshMoneyCounters?: typeof refreshMoneyCounters };
  w.refreshMoneyCounters = refreshMoneyCounters;
  if (scanOnMount) refreshMoneyCounters();

  return {
    disconnect: () => {
      observer.disconnect();
      if (flushId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(flushId);
      if (rafId && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafId);
      flushId = 0;
      rafId = 0;
      pending.clear();
      tweens.clear();
      clearStallGuard();
      resetRafLiveness();
    }
  };
}
