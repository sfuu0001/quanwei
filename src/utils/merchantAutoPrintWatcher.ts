/**
 * merchantAutoPrintWatcher —— 店内出票执行端（P0｜2026-10-03）
 * ---------------------------------------------------------------------------
 * 解决的问题（实测确认的业务断链）：
 *   原实现里出票动作**只在下单方浏览器触发**（App.tsx 结算回调 → dispatchAutoPrintForPaidOrder），
 *   而该引擎三级通道都依赖「下单方本机可达」：
 *     场景0 本机打印桥 127.0.0.1:17778 → 顾客手机上无桥
 *     场景1/2 档口 station.ip（店内局域网地址）→ 顾客手机流量不可达
 *     场景3 蓝牙 → 需下单方已连蓝牙机
 *   → 结果：店内顾客用手机点单、或店外/家里流量点单，云端有单、商家端看得见，但**店里不出纸**。
 *
 * 本模块把出票动作搬到「店内收银机」：
 *   身份自证 —— **本机打印桥在线 = 这台机器就是收银机**（有桥才有出票能力），
 *   因此无需依赖商家登录态，也不会在顾客手机上误出票。
 *   监听订单变化（本地事件 / 跨端广播 / 周期兜底扫描）→ 对「新的已支付订单」调用既有出票引擎；
 *   既有通道全部保留（本机桥 → 接管机 → 档口集群 → 蓝牙），本模块不改变通道语义。
 *
 * 幂等与补打：
 *   · 幂等靠 autoPrintDispatcherEngine 的**持久化** printedOrderNos（跨会话有效）
 *   · 断网/桥离线：不放弃，周期扫描持续重试（带退避），桥恢复即刻补打
 *   · 首次安装记录基线（跳过历史单），并只用 createdTime 2 小时窗口兜底，避免开机补印陈年订单
 */

import { Order } from '../types';
import {
  dispatchAutoPrintForPaidOrder,
  getAutoPrintPolicy,
  isOrderPrinted,
} from './autoPrintDispatcherEngine';
import { probeLocalBridge } from './localPrintBridge';

/** 首次安装基线（跳过安装前已存在的历史订单） */
const BASELINE_KEY = 'obsidian_autoprint_watcher_baseline_v1';
/** 兜底扫描间隔 */
const SWEEP_MS = 8000;
/** 桥在线探测间隔 */
const BRIDGE_PROBE_MS = 20000;
/** 只补打该时间窗内的订单（避免重启后补印历史陈单） */
const PRINTABLE_WINDOW_MS = 2 * 60 * 60 * 1000;
/** 单订单最多尝试次数（超过则停手，避免无打印机时无限重试） */
const MAX_ATTEMPTS = 12;
/** 单轮最多处理订单数（避免一次涌入打爆） */
const MAX_PER_SWEEP = 3;
/** 启动宽限期（2026-10-05 无限打印事故修复）：页面启动后此时长内发现的「新」订单
 *  只并入基线、不触发打印 —— 防云订单首次快照/版本清理后基线丢失引发的启动风暴 */
const STARTUP_GRACE_MS = 20 * 1000;
/** 紧急熔断开关键：置 "1" 后 watcher 全停（不出票）。清除即恢复。 */
export const AUTO_PRINT_HALT_KEY = 'obsidian_autoprint_halt';
/** 熔断开关是否置位（每次 sweep 都检查，随时可远程/手动刹车） */
function isHalted(): boolean {
  try {
    return localStorage.getItem(AUTO_PRINT_HALT_KEY) === '1';
  } catch {
    return false;
  }
}
/** syncEngine 跨端总线频道名（与 syncEngine.ts 保持一致） */
const SYNC_BUS_CHANNEL = 'obsidian_data_sync_bus';

/** 同源多窗口选主（2026-10-03 修正）：收银机常开多个窗口时，
 *  若每窗都跑 watcher，即使幂等集合共享，仍可能在极窄竞态下重复出票（实测复现 2 次请求）。
 *  故引入心跳型选主锁：同一时刻只有一个窗口是「执行端」，其余窗口待命。 */
const LEADER_KEY = 'obsidian_autoprint_leader_v1';
const LEADER_HEARTBEAT_MS = 3000;
const LEADER_TTL_MS = 7000;
const INSTANCE_ID = Math.random().toString(36).slice(2, 8);

function readLeader(): { id: string; at: number } | null {
  try {
    const raw = localStorage.getItem(LEADER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (v && typeof v.id === 'string' && typeof v.at === 'number') return v;
    return null;
  } catch {
    return null;
  }
}

/** 尝试成为/续任执行端。写入后立即复读校验 —— 并发写时只有一个窗口复读到自己的 id。 */
function claimLeadership(): boolean {
  const now = Date.now();
  const cur = readLeader();
  if (cur && cur.id !== INSTANCE_ID && now - cur.at < LEADER_TTL_MS) return false;
  try {
    localStorage.setItem(LEADER_KEY, JSON.stringify({ id: INSTANCE_ID, at: now }));
  } catch {
    return false;
  }
  const verify = readLeader();
  return !!verify && verify.id === INSTANCE_ID;
}

/** 不可出票的状态（取消/退款类） */
const NON_PRINTABLE_STATUS = new Set([
  'cancelled',
  'cancel_requested',
  'refund_pending',
  'refunded',
  'merchant_rejected',
  'rider_rejected',
]);

interface AttemptRecord {
  count: number;
  nextAt: number;
}

export interface MerchantAutoPrintWatcherOptions {
  /** 取当前订单列表（由宿主注入，避免闭包过期） */
  getOrders: () => Order[];
  /** 调试输出开关（默认静默，仅 console.debug） */
  debug?: boolean;
}

function loadBaseline(): Set<string> | null {
  try {
    const raw = localStorage.getItem(BASELINE_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr as string[]) : null;
  } catch {
    return null;
  }
}

function saveBaseline(nos: string[]): void {
  try {
    localStorage.setItem(BASELINE_KEY, JSON.stringify(nos.slice(0, 500)));
  } catch {
    /* 静默 */
  }
}

/** createdTime 是否落在可补打窗口内。
 *  2026-10-05 无限打印事故根因修复：原实现解析失败时 fail-open（宁可打也不漏），
 *  但项目内 createdTime 是 "HH:mm" 时分串（Date.parse 必然 NaN）→ 时间窗保护
 *  完全失效，版本清理后基线丢失时全部历史订单放行 → 打印风暴。
 *  现改为：① 兼容 "HH:mm"（视为今天该时刻）② 解析失败一律 fail-closed（宁漏不滥）。 */
function insideWindow(createdTime?: string): boolean {
  if (!createdTime) return true;
  let t = Date.parse(createdTime);
  if (!Number.isFinite(t)) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(createdTime).trim());
    if (m) {
      const d = new Date();
      d.setHours(Number(m[1]), Number(m[2]), 0, 0);
      t = d.getTime();
    }
  }
  if (!Number.isFinite(t)) return false;
  return Date.now() - t <= PRINTABLE_WINDOW_MS;
}

/** 该订单是否需要出票（业务可打 + 未出过 + 窗口内 + 未超试） */
function isPrintableCandidate(
  order: Order,
  baseline: Set<string>,
  attempts: Map<string, AttemptRecord>,
  now: number
): boolean {
  if (!order?.orderNo) return false;
  if (baseline.has(order.orderNo)) return false;
  if (isOrderPrinted(order.orderNo)) return false;
  if (!Array.isArray(order.items) || order.items.length === 0) return false;
  if (NON_PRINTABLE_STATUS.has(String(order.status))) return false;
  if (!insideWindow(order.createdTime)) return false;
  const rec = attempts.get(order.orderNo);
  if (rec) {
    if (rec.count >= MAX_ATTEMPTS) return false;
    if (now < rec.nextAt) return false;
  }
  return true;
}

export function installMerchantAutoPrintWatcher(
  options: MerchantAutoPrintWatcherOptions
): () => void {
  const { getOrders, debug = false } = options;
  const log = (...a: unknown[]) => {
    if (debug) console.debug('[AutoPrintWatcher]', ...a);
  };

  // 首次安装：记录基线，跳过历史订单（之后不再重置，以便跨会话补打漏单）
  let baseline = loadBaseline();
  if (!baseline) {
    const initial = (getOrders() || []).map((o) => o.orderNo).filter(Boolean);
    // 2026-10-05 修复：mount 时订单列表为空（版本清理后 / 云端尚未加载）时不固化「空基线」，
    // 否则随后加载的全部历史订单都会被误判为新订单（无限打印事故根因之一）。
    // 交给启动宽限期补录 —— 宽限期内发现的单只并入基线不打印。
    if (initial.length > 0) {
      saveBaseline(initial);
      log('首次安装，写入基线', initial.length, '单');
    } else {
      log('首次安装但订单列表为空，基线留待宽限期补录');
    }
    baseline = new Set(initial);
  }

  const attempts = new Map<string, AttemptRecord>();
  let bridgeOnline = false;
  let isLeader = claimLeadership();
  runtimeMirror.isLeader = isLeader;
  let busy = false;
  let disposed = false;

  const probeAndSweep = async (reason: string) => {
    if (disposed) return;
    try {
      const status = await probeLocalBridge();
      const nowOnline = !!status?.online;
      if (nowOnline !== bridgeOnline) {
        log(nowOnline ? '本机打印桥上线 → 立即补扫' : '本机打印桥离线 → 暂停出票（等待恢复）');
        bridgeOnline = nowOnline;
        runtimeMirror.bridgeOnline = bridgeOnline;
        if (nowOnline) void sweep('bridge-online');
      }
    } catch {
      if (bridgeOnline) log('桥探测失败，视为离线');
      bridgeOnline = false;
      runtimeMirror.bridgeOnline = false;
    }
  };

  const sweep = async (reason: string) => {
    if (disposed || busy) return;
    // 紧急熔断（2026-10-05 无限打印事故）：localStorage 置 obsidian_autoprint_halt="1" 全停
    if (isHalted()) {
      log('自动出单处于紧急熔断状态（obsidian_autoprint_halt=1），跳过扫描');
      return;
    }
    // 启动宽限期（2026-10-05 无限打印事故修复）：启动后 STARTUP_GRACE_MS 内
    // 发现的「基线外」订单只并入基线不打印 —— 云订单首次快照 / 版本清理后
    // 基线丢失时，历史订单会被误判为新订单，宽限期直接吸收这波冲击。
    if (Date.now() - startedAt < STARTUP_GRACE_MS) {
      const all = getOrders() || [];
      const fresh = all.filter((o) => o.orderNo && baseline && !baseline.has(o.orderNo));
      if (fresh.length > 0) {
        fresh.forEach((o) => baseline!.add(o.orderNo));
        saveBaseline([...baseline].slice(0, 500));
        log(`宽限期内并入基线 ${fresh.length} 单（不打印）`);
      }
      return;
    }
    // 身份自证：只有本机打印桥在线（= 收银机）才执行出票
    if (!bridgeOnline) return;
    // 同源多窗口：仅执行端窗口出票（其余窗口待命，leader 关闭后自动接管）
    if (!isLeader) return;
    const policy = getAutoPrintPolicy();
    if (!policy.autoPrintEnabled) return;

    busy = true;
    try {
      const orders = getOrders() || [];
      const now = Date.now();
      const candidates = orders
        .filter((o) => isPrintableCandidate(o, baseline!, attempts, now))
        .slice(0, MAX_PER_SWEEP);
      lastSweepAt = new Date().toISOString();
      lastSweepReason = reason;
      lastCandidateNos = candidates.map((o) => o.orderNo);
      syncRuntimeMirror(baseline, attempts, isLeader, bridgeOnline);
      if (candidates.length === 0) return;
      log(`扫描(${reason}) 命中待出票`, candidates.map((o) => o.orderNo));

      for (const order of candidates) {
        if (disposed) return;
        try {
          const res = await dispatchAutoPrintForPaidOrder(order);
          if (res.success) {
            attempts.delete(order.orderNo);
            log('出票成功', order.orderNo, res.message);
          } else {
            const rec = attempts.get(order.orderNo) || { count: 0, nextAt: 0 };
            rec.count += 1;
            // 退避：1s→2s→4s… 上限 60s
            rec.nextAt = Date.now() + Math.min(60000, 1000 * 2 ** Math.min(6, rec.count - 1));
            attempts.set(order.orderNo, rec);
            log('出票失败，稍后重试', order.orderNo, `第${rec.count}次`, res.message);
          }
        } catch (e) {
          const rec = attempts.get(order.orderNo) || { count: 0, nextAt: 0 };
          rec.count += 1;
          rec.nextAt = Date.now() + Math.min(60000, 1000 * 2 ** Math.min(6, rec.count - 1));
          attempts.set(order.orderNo, rec);
          log('出票异常', order.orderNo, String(e));
        }
      }
    } finally {
      busy = false;
    }
  };

  // 触发源 1：本地订单变更事件（App / 业务引擎派发）
  const onOrdersUpdated = () => void sweep('orders-updated-event');

  // 触发源 2：跨端总线（云订单到达时 syncEngine 广播 ORDERS_CHANGED）
  let bus: BroadcastChannel | null = null;
  try {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      bus = new BroadcastChannel(SYNC_BUS_CHANNEL);
      bus.onmessage = (ev) => {
        const type = (ev?.data as { type?: string } | undefined)?.type;
        if (type === 'ORDERS_CHANGED' || type === 'ORDER_STATUS_MUTATED') void sweep('sync-bus');
      };
    }
  } catch {
    bus = null;
  }

  // 触发源 3：周期兜底扫描（覆盖云 watch 静默失败 / 断网恢复）
  const sweepTimer = window.setInterval(() => void sweep('interval'), SWEEP_MS);
  const probeTimer = window.setInterval(() => void probeAndSweep('interval'), BRIDGE_PROBE_MS);
  // 执行端心跳：续任或抢占（上一执行端窗口关闭后 ≤7s 内由本窗口接管）
  const leaderTimer = window.setInterval(() => {
    const wasLeader = isLeader;
    isLeader = claimLeadership();
    runtimeMirror.isLeader = isLeader;
    if (isLeader && !wasLeader) {
      log('成为出票执行端 → 立即补扫');
      void sweep('became-leader');
    }
  }, LEADER_HEARTBEAT_MS);

  window.addEventListener('obsidian_orders_updated', onOrdersUpdated);
  void probeAndSweep('install');

  log('已安装（等待本机打印桥上线）');

  return () => {
    disposed = true;
    window.clearInterval(sweepTimer);
    window.clearInterval(probeTimer);
    window.clearInterval(leaderTimer);
    window.removeEventListener('obsidian_orders_updated', onOrdersUpdated);
    // 主动让位：立刻释放执行端锁，便于其他窗口瞬间接管（无需等 TTL）
    try {
      const cur = readLeader();
      if (cur && cur.id === INSTANCE_ID) localStorage.removeItem(LEADER_KEY);
    } catch {
      /* 静默 */
    }
    try {
      bus?.close();
    } catch {
      /* 静默 */
    }
    log('已卸载');
  };
}

// -------------------------------------------------------------
// 运行时状态暴露 + 熔断 API（2026-10-05 出票链路控制台）
// -------------------------------------------------------------

export interface AutoPrintRuntimeStatus {
  /** 熔断是否置位（置位 = 全停不出票） */
  halted: boolean;
  /** 本窗口是否为出票执行端（同源多窗口选主） */
  isLeader: boolean;
  /** 页面实例 id（选主标识） */
  instanceId: string;
  /** 启动宽限期是否仍生效 */
  graceActive: boolean;
  /** 宽限期剩余毫秒 */
  graceRemainMs: number;
  /** 本机打印桥在线 */
  bridgeOnline: boolean;
  /** 出票策略开关 */
  autoPrintEnabled: boolean;
  lastSweepAt: string | null;
  lastSweepReason: string | null;
  /** 最近一轮扫描命中的待出票订单号 */
  lastCandidates: string[];
  /** 重试记录：orderNo -> 次数 */
  attempts: Array<{ orderNo: string; count: number; nextInMs: number }>;
  /** 基线订单数（历史单不再补打的依据） */
  baselineCount: number;
  /** watcher 安装时间 */
  startedAt: string;
}

let lastSweepAt: string | null = null;
let lastSweepReason: string | null = null;
let lastCandidateNos: string[] = [];
/** watcher 安装时间（模块加载即视为启动，宽限期以此为基准） */
const startedAt = Date.now();
/** installMerchantAutoPrintWatcher 内部状态向模块级镜像（供 getAutoPrintRuntimeStatus 读取） */
const runtimeMirror = {
  isLeader: false,
  bridgeOnline: false,
  baselineCount: 0,
  attempts: [] as AutoPrintRuntimeStatus['attempts']
};
function syncRuntimeMirror(baselineSet: Set<string> | null, attemptsMap: Map<string, AttemptRecord>, leader: boolean, bridge: boolean): void {
  runtimeMirror.isLeader = leader;
  runtimeMirror.bridgeOnline = bridge;
  runtimeMirror.baselineCount = baselineSet ? baselineSet.size : 0;
  const list: AutoPrintRuntimeStatus['attempts'] = [];
  attemptsMap.forEach((rec, orderNo) => {
    list.push({ orderNo, count: rec.count, nextInMs: Math.max(0, rec.nextAt - Date.now()) });
  });
  runtimeMirror.attempts = list.slice(0, 20);
}

/** 读取出票链路运行时状态（供控制台组件 2 秒热刷新） */
export function getAutoPrintRuntimeStatus(): AutoPrintRuntimeStatus {
  const graceRemainMs = Math.max(0, startedAt + STARTUP_GRACE_MS - Date.now());
  return {
    halted: isHalted(),
    isLeader: runtimeMirror.isLeader,
    instanceId: INSTANCE_ID,
    graceActive: graceRemainMs > 0,
    graceRemainMs,
    bridgeOnline: runtimeMirror.bridgeOnline,
    autoPrintEnabled: getAutoPrintPolicy().autoPrintEnabled,
    lastSweepAt,
    lastSweepReason,
    lastCandidates: lastCandidateNos.slice(0, 10),
    attempts: runtimeMirror.attempts,
    baselineCount: runtimeMirror.baselineCount,
    startedAt: new Date(startedAt).toISOString()
  };
}

/** 紧急熔断开关（控制台用）：on=true 全停不出票；false 恢复 */
export function setAutoPrintHalt(on: boolean): void {
  try {
    localStorage.setItem(AUTO_PRINT_HALT_KEY, on ? '1' : '0');
  } catch {
    /* 静默 */
  }
}
