/**
 * Urban Radar · CCTV 镜像跨源桥（mirrorBridge）
 * ============================================================================
 * 背景（2026-10-02 实测，决定性证据）：
 *   CCTV 手机舱里的镜像 iframe 若与宿主**同源**，浏览器会让两者**共享同一渲染进程
 *   与主线程** —— 实测同一台机器：
 *     同源镜像：宿主 65.7 fps，p50 16.6ms，p95 25.0ms
 *     跨源镜像：宿主 178.9 fps，p50 4.2ms，p95 8.4ms   ← 2.7×
 *     还原同源：42.9 fps
 *   而且已排除其它解释：镜像每帧 rAF 回调仅 0.064ms（不是 JS 每帧开销）、
 *   把镜像缩到 120×160 或 visibility:hidden 都不改善（不是光栅化面积）。
 *   唯一解释就是「同进程内两个文档共享帧生产」。
 *
 * 代价与对策：
 *   跨源后拿不到同源的 **BroadcastChannel / localStorage** —— 而购物车（CART_CHANGED）、
 *   视口（VIEWPORT_CHANGED）、订单/菜品都走 `syncEngine` 的 `obsidian_data_sync_bus`。
 *   于是这里补一条**单向数据中继**：
 *     宿主页（与真实客食端同源，能收到广播）→ postMessage → 跨源镜像 → applyRemoteEvent
 *   镜像只需要**接收**（它是视图），不需要回写，所以单向即可。
 *
 * 开关与回退：
 *   · 默认在「本机回环别名可用」时启用（127.0.0.1 ↔ localhost，零额外服务）；
 *   · `?mirrorSameOrigin=1` 强制同源；`?mirrorOrigin=http://host:port` 显式指定；
 *   · 非回环地址（局域网 IP / 域名）无别名可用 → 自动回退同源，行为与从前一致；
 *   · 跨源镜像若 8s 内未回「就绪」握手，前端自动回退同源（不会白屏）。
 */
import { IS_MIRROR_EMBED } from './embedMode';
import { syncEngine } from './syncEngine';

/** 同步中继承载类型（宿主 → 镜像） */
export const SYNC_RELAY_KEY = '__syncRelay';
/** 镜像就绪握手（镜像 → 宿主），用于跨源加载失败时自动回退 */
export const MIRROR_READY_KEY = '__mirrorReady';
/**
 * 初始快照通道（2026-10-02 · B1 数据不同步修复）
 * ----------------------------------------------------------------------------
 * 缺陷：镜像跨源化后，宿主与镜像的 **localStorage 分区隔离** ——跨源前镜像靠
 *   同源共享 localStorage 拿到「当前订单/菜品/桌态」初始快照，跨源后该路径
 *   静默失效。而中继只转发**挂载之后**的增量事件，镜像若晚于上一条事件加载，
 *   只能空等下一条事件 ⇒ 初始数据缺失/退化为演示数据（B1 桌数据对不上）。
 * 修复：① 宿主在镜像就绪（__mirrorReady）或收到镜像请求（__mirrorRequest）时，
 *   补推一次**全量快照**（订单/菜品/桌态 + 最近一次购物车广播负载）；
 *   ② 镜像挂载后主动请求快照（带重试），收到后写入本地分区并按广播事件等价应用。
 */
export const MIRROR_SNAPSHOT_KEY = '__mirrorSnapshot';
/** 镜像 → 宿主：请求初始快照（镜像挂载后重试发送，直到收到快照） */
export const MIRROR_REQUEST_KEY = '__mirrorRequest';
/** 与 syncEngine 内部一致的同源同步总线名 */
const SYNC_BUS = 'obsidian_data_sync_bus';
/** 同步总线里被 localStorage 兜底覆盖的键 */
const STORAGE_KEYS: Record<string, string> = {
  obsidian_truck_orders: 'ORDERS_CHANGED',
  obsidian_truck_dishes: 'DISHES_CHANGED'
};

/** 宿主侧快照：镜像跨源后本应从共享 localStorage 读到的全部初始数据 */
export interface MirrorSnapshot {
  orders: unknown;
  dishes: unknown;
  tableSessions: unknown;
  /** 最近一次 CART_CHANGED 广播负载（购物车不落 localStorage，只能取自总线） */
  cart: unknown;
  ts: number;
}

function readStorageArray(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** 宿主 localStorage 直读（快照构造用；导出供宿主组件复用） */
export function readHostStorageArray(key: string): unknown {
  if (typeof window === 'undefined') return [];
  return readStorageArray(key);
}

/**
 * 最近一次总线上的 CART_CHANGED 负载。
 * 购物车不落 localStorage（仅 React 态 + 总线广播），中继收到的每条消息里
 * 顺带记住最新购物车，快照构造时兜底取用；没有过购物车广播时返回 null。
 */
let latestCartPayload: unknown = null;
export function readLatestBroadcastCart(): unknown {
  return latestCartPayload;
}

/**
 * 解析可用的跨源基址；无可用别名时返回 null（= 保持同源）。
 * 说明：`127.0.0.1` 与 `localhost` 是**不同 origin**（host 不同），
 * 因此指向同一个本地服务即可拿到独立渲染进程，无需再起一个服务。
 */
export function resolveMirrorOrigin(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get('mirrorSameOrigin') === '1') return null;
    const forced = q.get('mirrorOrigin');
    if (forced) return forced.replace(/\/+$/, '');
    const { protocol, hostname, port } = window.location;
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    const alias = hostname === '127.0.0.1' ? 'localhost' : hostname === 'localhost' ? '127.0.0.1' : null;
    if (!alias) return null;
    return `${protocol}//${alias}${port ? ':' + port : ''}`;
  } catch {
    return null;
  }
}

/* ==========================================================================
 * 宿主侧：把同源总线上的事件转发给跨源镜像
 * ======================================================================== */

/**
 * 启动宿主 → 镜像的单向数据中继。
 * @param getFrame      取镜像 iframe 的 getter（iframe 可能重挂）
 * @param targetOrigin  镜像的 origin（跨源时 postMessage 必须显式给出）
 * @param options.getSnapshot 可选：构造初始快照（宿主 localStorage + 最近总线负载）。
 *        提供后，宿主会在「镜像就绪握手 / 镜像主动请求」时补推一次全量快照，
 *        修复跨源镜像 localStorage 分区隔离导致的初始数据缺失（B1 不同步）。
 * @returns 停止函数
 */
export function startSyncRelayToMirror(
  getFrame: () => HTMLIFrameElement | null,
  targetOrigin: string,
  options: { getSnapshot?: () => MirrorSnapshot } = {}
): () => void {
  const post = (payload: unknown) => {
    const frame = getFrame();
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage({ [SYNC_RELAY_KEY]: payload }, targetOrigin);
    } catch {
      /* 跨源投递失败静默 */
    }
  };

  // ① 同源 BroadcastChannel 总线（订单/菜品/购物车/视口…全在这里）
  let bus: BroadcastChannel | null = null;
  try {
    bus = new BroadcastChannel(SYNC_BUS);
    bus.onmessage = (e) => {
      // 记住最新购物车负载（快照构造用；购物车不落 localStorage）
      const payload = e.data as { type?: string; data?: unknown } | null;
      if (payload && payload.type === 'CART_CHANGED') latestCartPayload = payload.data ?? null;
      post(e.data);
    };
  } catch {
    bus = null;
  }

  // ② storage 事件兜底（另一窗口直写共享键时会走这里）
  const onStorage = (e: StorageEvent) => {
    const type = e.key ? STORAGE_KEYS[e.key] : undefined;
    if (!type) return;
    let data: unknown;
    try {
      data = e.newValue ? JSON.parse(e.newValue) : undefined;
    } catch {
      data = undefined;
    }
    post({ type, sourceId: 'storage-relay', timestamp: Date.now(), data });
  };
  window.addEventListener('storage', onStorage);

  // ③ 初始快照补推（B1 数据不同步修复）：
  //    镜像就绪握手或镜像主动请求时，把宿主当前全量状态推过去。
  const pushSnapshot = () => {
    if (!options.getSnapshot) return;
    const frame = getFrame();
    if (!frame || !frame.contentWindow) return;
    try {
      const snapshot = options.getSnapshot();
      frame.contentWindow.postMessage({ [MIRROR_SNAPSHOT_KEY]: snapshot }, targetOrigin);
    } catch {
      /* 静默：镜像侧有自己的重试兜底 */
    }
  };
  const onHostMessage = (ev: MessageEvent) => {
    const d = ev.data as Record<string, unknown> | null;
    if (!d) return;
    // 就绪握手（跨源镜像加载成功）→ 立即补推一次快照
    if (d[MIRROR_READY_KEY]) pushSnapshot();
    // 镜像主动索要快照（镜像侧带重试，覆盖「快照推送早于镜像监听挂载」的时序）
    if (d[MIRROR_REQUEST_KEY]) pushSnapshot();
  };
  window.addEventListener('message', onHostMessage);
  // 中继刚装好时也推一次：覆盖「镜像先于中继就绪」的场景（同源回退/快速加载）
  const initialPushTimer = window.setTimeout(pushSnapshot, 1200);

  return () => {
    bus?.close();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('message', onHostMessage);
    window.clearTimeout(initialPushTimer);
  };
}

/* ==========================================================================
 * 镜像侧：接收中继并用等价于「广播事件」的路径应用
 * ======================================================================== */

/**
 * 安装镜像侧中继接收器（仅跨源镜像需要）。
 * 同时向父页发一次「就绪」握手，宿主据此判断跨源加载是否成功。
 *
 * 初始快照（B1 数据不同步修复）：
 *   挂载后向父页**重试请求**快照（快照推送可能早于本监听器挂载），收到后：
 *     ① 订单/菜品/桌态写入本 origin 的 localStorage（恢复跨源前「共享分区」语义，
 *        桌台会话引擎等直读 localStorage 的模块即恢复正确初值）；
 *     ② 订单/菜品/购物车再按「广播事件」等价应用到 React 状态（立即生效，不等重读）。
 */
export function installMirrorSyncRelayReceiver(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let snapshotApplied = false;

  const applySnapshot = (snapshot: Record<string, unknown>) => {
    if (snapshotApplied) return; // 只应用一次（多次推送以首次为准，后续靠增量）
    snapshotApplied = true;

    // ① 写本地分区（订单/菜品/桌台会话）——跨源后这些键原本永远为空
    const persist = (key: string, value: unknown) => {
      try {
        if (value !== undefined && value !== null) {
          window.localStorage.setItem(key, JSON.stringify(value));
        }
      } catch {
        /* 配额/隐私模式：忽略，React 状态仍会被 ② 更新 */
      }
    };
    persist('obsidian_truck_orders', snapshot.orders);
    persist('obsidian_truck_dishes', snapshot.dishes);
    persist('obsidian_table_sessions', snapshot.tableSessions);

    // ② 按广播事件等价应用到 React 状态（与 syncEngine.subscribe 消费路径一致）
    const applyEvent = (type: string, data: unknown) => {
      if (data === undefined || data === null) return;
      syncEngine.applyRemoteEvent({
        type: type as never,
        sourceId: 'mirror-snapshot',
        timestamp: Date.now(),
        data
      });
    };
    applyEvent('ORDERS_CHANGED', snapshot.orders);
    applyEvent('DISHES_CHANGED', snapshot.dishes);
    applyEvent('CART_CHANGED', snapshot.cart);

    // 诊断标记（CDP/自动化读取，验证快照链路是否通）
    const w = window as unknown as Record<string, unknown>;
    w.__mirrorSnapshotAt = Date.now();
    w.__mirrorSnapshotKeys = Object.keys(snapshot);
  };

  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as Record<string, unknown> | null;
    if (!data) return;

    // 宿主推来的初始快照
    if (data[MIRROR_SNAPSHOT_KEY] && typeof data[MIRROR_SNAPSHOT_KEY] === 'object') {
      try {
        applySnapshot(data[MIRROR_SNAPSHOT_KEY] as Record<string, unknown>);
      } catch {
        /* 单条快照异常不影响后续增量 */
      }
      return;
    }

    if (!data[SYNC_RELAY_KEY]) return;
    try {
      syncEngine.applyRemoteEvent(data[SYNC_RELAY_KEY] as never);
      // 诊断计数（CDP/自动化可直接读取，验证中继链路是否通）
      const w = window as unknown as { __mirrorRelayCount?: number };
      w.__mirrorRelayCount = (w.__mirrorRelayCount || 0) + 1;
    } catch {
      /* 单条事件异常不影响后续 */
    }
  };
  window.addEventListener('message', onMessage);

  // 就绪握手：跨源下父页无法读取本窗口内容，用它来确认「加载成功」
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ [MIRROR_READY_KEY]: true, href: window.location.href, t: Date.now() }, '*');
    }
  } catch {
    /* ignore */
  }

  // 主动请求快照（带重试）：覆盖「宿主补推早于本监听器挂载」「握手消息丢失」等时序
  const requestSnapshot = () => {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ [MIRROR_REQUEST_KEY]: true, t: Date.now() }, '*');
      }
    } catch {
      /* ignore */
    }
  };
  requestSnapshot();
  const retryTimers: number[] = [];
  for (const delayMs of [700, 1800, 3500, 6000]) {
    retryTimers.push(
      window.setTimeout(() => {
        if (!snapshotApplied) requestSnapshot();
      }, delayMs)
    );
  }

  return () => {
    window.removeEventListener('message', onMessage);
    retryTimers.forEach((t) => window.clearTimeout(t));
  };
}

/** 是否应安装（镜像实例即可；同源时中继天然不会有消息，安装也无副作用） */
export function shouldInstallMirrorRelay(): boolean {
  return IS_MIRROR_EMBED;
}
