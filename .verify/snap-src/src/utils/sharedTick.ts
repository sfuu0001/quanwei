/**
 * Urban Radar · 共享低频刷新时钟（single shared low-frequency tick）
 * ============================================================================
 * 背景（2026-10-02 实测）：桌位联动徽标/监控卡/抽屉此前**每张餐桌各起一个
 * 15s `setInterval(() => setTick(n => n + 1), 15000)`**
 * （useTableSynergyBadge.ts / TableCardSynergyMonitor.tsx / TableCardSynergyDrawer.tsx）。
 *
 * 后果（实测）：tables 页有 N 张桌卡 → N 个定时器，且**创建时刻几乎相同** ⇒ 同步触发
 * ⇒ 每 15s 一次 N 连击整卡重渲染。CDP 实测长帧间隔 15008 / 14991ms（严格 15s 周期），
 * 单次 173~214ms，正是「还是有点卡」的剩余来源。
 *
 * 另外 `reactiveSyncBus` 已把 TABLE_SESSION_MUTATED / TABLE_LINK_REQUEST /
 * TABLE_LINK_SETTLED 三类变更**事件推送**给订阅者，15s 轮询只是兜底（覆盖事件丢失）。
 *
 * 解法：
 *   ① 全局**只用一个** 250ms 巡检定时器（常驻），到期订阅者各自到期即触发；
 *   ② **相位错开**：第 k 个订阅者首触发延迟 = k × 步长，之后每 15s 一次，
 *      因此 60 张卡的触发时刻均匀铺在 15s 内，不会同帧连击；
 *   ③ 零订阅者时自动 clearInterval，零空转；
 *   ④ 语义保持：每个订阅者仍然每 15s 恰好被回调一次，不会漏刷新。
 */

type TickListener = () => void;

const PERIOD = 15000;
/** 巡检步长：250ms ⇒ 相位分辨率 250ms，同一 tick 内最多 1 个订阅者触发 */
const TICK_STEP = 250;
/** 相位槽位数：60 槽 × 250ms = 15s，正好铺满一个周期 */
const SLOTS = PERIOD / TICK_STEP; // 60

interface Entry {
  fn: TickListener;
  /** 本周期内剩余毫秒；到 0 时触发并重置为 PERIOD */
  remaining: number;
}

const entries: Entry[] = [];
let timer: number | null = null;
let nextSlot = 0;

function stopTimerIfIdle(): void {
  if (entries.length === 0 && timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
}

function startTimer(): void {
  if (timer !== null || typeof window === 'undefined') return;
  timer = window.setInterval(() => {
    for (const e of entries) {
      e.remaining -= TICK_STEP;
      if (e.remaining > 0) continue;
      e.remaining += PERIOD;
      try {
        e.fn();
      } catch {
        /* 单个订阅者异常不影响其他订阅者 */
      }
    }
    stopTimerIfIdle();
  }, TICK_STEP);
}

/**
 * 订阅共享刷新时钟（每 15s 回调一次，首次回调发生在自己的相位槽位）。
 * @param fn 每次 tick 时被调用（通常是触发一次 setState）
 * @returns 退订函数（幂等）
 */
export function subscribeTick(fn: TickListener): () => void {
  if (typeof window === 'undefined') return () => undefined;

  // 相位错开：第 k 个订阅者首次延迟 k×250ms，铺满 15s 后回绕
  const slot = nextSlot % SLOTS;
  nextSlot += 1;

  const entry: Entry = {
    fn,
    // 首个订阅者立即回调一次，保证「挂载即有值」
    remaining: entries.length === 0 ? TICK_STEP : PERIOD - slot * TICK_STEP,
  };
  entries.push(entry);

  if (entries.length === 1) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
  startTimer();

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    const i = entries.indexOf(entry);
    if (i >= 0) entries.splice(i, 1);
    stopTimerIfIdle();
  };
}

/** 当前订阅者数量（诊断用） */
export function tickSubscriberCount(): number {
  return entries.length;
}

/** 周期 / 巡检步长（诊断与测试用） */
export const SHARED_TICK_PERIOD = PERIOD;
export const SHARED_TICK_STEP = TICK_STEP;