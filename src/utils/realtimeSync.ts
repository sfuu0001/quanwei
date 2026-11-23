/**
 * 实时同步层（2026-11-09）
 *
 * 解决：商家在后台沽清/打烊后，顾客端（另一个标签页、另一台手机）必须手动刷新才看到。
 *
 * 三条通道并行，取最快的一条生效：
 *   ① window CustomEvent —— 同一标签页内的其它组件（零延迟）
 *   ② BroadcastChannel —— 同一浏览器的其它标签页（毫秒级，无网络）
 *   ③ WebSocket `/ws`   —— 跨设备（手机顾客 ↔ 电脑商家），经服务端 ws-gateway 转发
 *
 * 服务端：`/ws` → 127.0.0.1:3200 `ws-gateway.service`，支持
 *   订阅 `{subscribe:"@dishes"}`、发布 `{publishTopic:"@dishes", rev}`。
 *
 * 用法：
 *   publishDomainChange('dishes')                 // 写操作完成后调用
 *   const off = subscribeDomainChange(['dishes'], () => reload())
 *
 * 设计取舍：
 *   · 只传「域 + 版本号」，不传业务数据本身 —— 订阅方自己从权威存储/云端重读，
 *     避免多端并发写时消息体互相覆盖，也避免大 payload（127 条菜品）走 WS。
 *   · 远端事件做 60ms 合并，防止批量操作引发同一帧内多次重渲染。
 */

export type RealtimeDomain =
  | 'dishes' | 'truck' | 'orders' | 'materials' | 'menu'
  | 'tables' | 'kds' | 'soldout' | 'members' | 'marketing' | 'shifts' | 'inventory'
  | 'payment' | 'printer' | 'sku' | 'cart';

export interface RealtimeEvent {
  domain: RealtimeDomain;
  rev: number;
  at: number;
  /** 事件来源：local=本页 / tab=同浏览器其它标签 / remote=跨设备 */
  source: 'local' | 'tab' | 'remote';
  payload?: unknown;
}

type Listener = { domains: Set<RealtimeDomain>; cb: (e: RealtimeEvent) => void };

const BC_NAME = 'ur-realtime-v1';
const WS_PATH = '/ws';
/** 合并窗口：16ms ≈ 一帧。批量操作（一键全沽清 127 条）只触发一次重算，肉眼无感 */
const DEBOUNCE_MS = 16;
const HEARTBEAT_MS = 25000;

const listeners = new Set<Listener>();
let rev = 0;
let bc: BroadcastChannel | null = null;
let ws: WebSocket | null = null;
let wsReady = false;
let reconnectDelay = 1000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let started = false;
/** 远端/本页事件的 60ms 合并桶 */
const pending = new Map<RealtimeDomain, RealtimeEvent>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** 各域最近一次广播的 payload 签名 —— 内容相同就不再广播，天然切断「应用远端后回播」的环路 */
const lastSignedAt = new Map<RealtimeDomain, string>();

/** 回执自证（2026-11-23）：publish → 期待网关回发同 rev；超时未回 = 广播未出本机 */
const RT_REV_KEY = 'obsidian_rt_rev_v1';
const pendingEcho: Map<number, { domain: RealtimeDomain; at: number }> = new Map();
const diag = {
  wsReadyAt: 0,
  lastPublishAt: 0,
  lastPublishDomain: '' as RealtimeDomain | '',
  lastEchoAt: 0,
  missedEchoCount: 0,
  remoteDispatchCount: 0
};

export function getRealtimeDiag(): {
  wsReady: boolean;
  lastPublishAt: number;
  lastPublishDomain: string;
  lastEchoAt: number;
  missedEchoCount: number;
  remoteDispatchCount: number;
} {
  return { wsReady, lastPublishAt: diag.lastPublishAt, lastPublishDomain: diag.lastPublishDomain, lastEchoAt: diag.lastEchoAt, missedEchoCount: diag.missedEchoCount, remoteDispatchCount: diag.remoteDispatchCount };
}

/** 各域最近一次收到的远端 rev（持久化）：重连/回页时比对，落后即触发云端对账 */
export function getLastRev(domain: RealtimeDomain): number {
  try {
    const m = JSON.parse(localStorage.getItem(RT_REV_KEY) || '{}');
    return Number(m[domain]) || 0;
  } catch { return 0; }
}

export function setLastRev(domain: RealtimeDomain, rev: number): void {
  try {
    const m = JSON.parse(localStorage.getItem(RT_REV_KEY) || '{}');
    if ((Number(m[domain]) || 0) < rev) {
      m[domain] = rev;
      localStorage.setItem(RT_REV_KEY, JSON.stringify(m));
    }
  } catch { /* ignore */ }
}

function signatureOf(payload: unknown): string {
  if (payload === undefined || payload === null) return '';
  try {
    return JSON.stringify(payload);
  } catch {
    return `#${Date.now()}`; // 无法序列化时不做去重，宁可多播一次
  }
}

/** 本客户端标识（便于服务端日志区分来源） */
const CLIENT_ID = (() => {
  try {
    const k = 'ur_rt_client_id';
    let v = localStorage.getItem(k);
    if (!v) { v = `c-${Math.random().toString(36).slice(2, 10)}`; localStorage.setItem(k, v); }
    return v;
  } catch { return `c-${Math.random().toString(36).slice(2, 10)}`; }
})();

export function getRealtimeClientId(): string { return CLIENT_ID; }

function dispatchNow(e: RealtimeEvent) {
  for (const l of listeners) {
    if (l.domains.has(e.domain)) {
      try { l.cb(e); } catch { /* 单个订阅方异常不影响其它订阅方 */ }
    }
  }
}

/**
 * 合并同域事件时，payload 要做「按已知键合并」而不是整条覆盖。
 *
 * 典型场景：一次「开启堂食」会连续触发两条广播 ——
 *   ① setChannelOverride → { availability:{id:true}, channel:{id:{...}} }
 *   ② setAvailabilityOverride → { availability:{id:true} }
 * 若按 rev 取大整条覆盖，②会把①里的 channel 丢掉，接收端就只更新了 available、
 * 渠道判定读不到变化 —— 表现为「商家开了堂食，顾客端没反应」。
 */
function mergePayload(a: unknown, b: unknown): unknown {
  if (!a || typeof a !== 'object') return b ?? a;
  if (!b || typeof b !== 'object') return a;
  const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const [k, v] of Object.entries(b as Record<string, unknown>)) {
    const prev = out[k];
    // availability / channel 这类「id → 值」的映射做浅合并，其余键后写的优先
    if (
      prev && typeof prev === 'object' && v && typeof v === 'object' &&
      !Array.isArray(prev) && !Array.isArray(v)
    ) {
      out[k] = { ...(prev as Record<string, unknown>), ...(v as Record<string, unknown>) };
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** 合并派发：同一域在 16ms 窗口内只通知一次（保留最新 rev，payload 按键合并） */
function scheduleDispatch(e: RealtimeEvent) {
  const prev = pending.get(e.domain);
  if (!prev) {
    pending.set(e.domain, e);
  } else {
    pending.set(e.domain, {
      ...(e.rev >= prev.rev ? e : prev),
      rev: Math.max(prev.rev, e.rev),
      payload: mergePayload(prev.payload, e.payload),
    });
  }
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const batch = [...pending.values()];
    pending.clear();
    for (const ev of batch) dispatchNow(ev);
  }, DEBOUNCE_MS);
}

function ensureBroadcastChannel() {
  if (bc || typeof BroadcastChannel === 'undefined') return;
  try {
    bc = new BroadcastChannel(BC_NAME);
    bc.onmessage = (ev) => {
      const d = ev.data as { domain?: RealtimeDomain; rev?: number; at?: number; payload?: unknown } | null;
      if (!d || !d.domain) return;
      scheduleDispatch({ domain: d.domain, rev: Number(d.rev) || 0, at: Number(d.at) || Date.now(), source: 'tab', payload: d.payload });
    };
  } catch { bc = null; }
}

function wsUrl(): string {
  const proto = typeof location !== 'undefined' && location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof location !== 'undefined' ? location.host : '';
  return `${proto}//${host}${WS_PATH}`;
}

const SUBSCRIBED_TOPICS: RealtimeDomain[] = [
  'dishes', 'truck', 'orders', 'materials', 'menu',
  // 2026-11-09 补齐：台位 / 后厨工单 / 盘点沽清 / 会员 / 营销 / 交班 / 库存
  'tables', 'kds', 'soldout', 'members', 'marketing', 'shifts', 'inventory',
  'payment', 'printer', 'sku',
  // 2026-11-18 补齐：购物车跨设备同步（此前只有同浏览器 BroadcastChannel）
  'cart',
];

function connectWs() {
  if (typeof WebSocket === 'undefined') return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  try {
    ws = new WebSocket(wsUrl());
  } catch { scheduleReconnect(); return; }

  ws.onopen = () => {
    wsReady = true;
    diag.wsReadyAt = Date.now();
    reconnectDelay = 1000;
    // 订阅全部业务域（服务端按 "@域" 匹配）
    for (const d of SUBSCRIBED_TOPICS) {
      // 断线补发：声明本地已收到的最大 rev，网关回放其后的事件（v3 网关）
      try { ws?.send(JSON.stringify({ subscribe: `@${d}`, sinceRev: getLastRev(d) })); } catch { /* ignore */ }
    }
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      try { ws?.send(JSON.stringify({ heartbeat: true })); } catch { /* ignore */ }
    }, HEARTBEAT_MS);
  };

  ws.onmessage = (ev) => {
    let m: { kind?: string; topic?: string; rev?: number; at?: number; payload?: unknown } | null = null;
    try { m = JSON.parse(String(ev.data)); } catch { return; }
    if (!m) return;
    if (m.kind === 'topic' && typeof m.topic === 'string') {
      const domain = m.topic.replace(/^@/, '') as RealtimeDomain;
      if (!SUBSCRIBED_TOPICS.includes(domain)) return;
      const rrev = Number(m.rev) || 0;
      if (pendingEcho.has(rrev)) pendingEcho.delete(rrev);
      if (rrev > 0) setLastRev(domain, rrev);
      diag.lastEchoAt = Date.now();
      diag.remoteDispatchCount += 1;
      scheduleDispatch({ domain, rev: rrev, at: Number(m.at) || Date.now(), source: 'remote', payload: m.payload });
    }
  };

  ws.onclose = () => {
    wsReady = false;
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    scheduleReconnect();
  };
  ws.onerror = () => { /* onclose 会跟进 */ };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = reconnectDelay;
  reconnectDelay = Math.min(reconnectDelay * 2, 15000);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWs();
  }, delay);
}

/** 启动实时层（幂等，可重复调用） */
export function startRealtime(): void {
  if (started) return;
  started = true;
  ensureBroadcastChannel();
  connectWs();
  // 网络恢复 / 页面重新可见时，补一次连接（移动端息屏后 WS 常被回收）
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { reconnectDelay = 1000; connectWs(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { reconnectDelay = 1000; connectWs(); }
    });
  }
}

/** 连接状态（供 UI 显示「实时已连接」徽标） */
export function isRealtimeConnected(): boolean { return wsReady; }

/**
 * 广播一个业务域发生了变更。
 * 写操作（沽清 / 打烊开档 / 订单状态…）落盘后调用一次即可。
 */
export function publishDomainChange(domain: RealtimeDomain, payload?: unknown): void {
  // 【防回环】收到远端 → setState → 保存 effect 再次 publish 时，payload 与收到的一致，
  // 这里直接丢弃，避免 A→B→A 无限往返。
  const sig = signatureOf(payload);
  if (sig && lastSignedAt.get(domain) === sig) return;
  if (sig) lastSignedAt.set(domain, sig);

  const e: RealtimeEvent = { domain, rev: ++rev, at: Date.now(), source: 'local', payload };
  // 回执自证登记：2.5s 内没收到网关回发同 rev 视为「未出本机」（WS 断/网关丢包）
  pendingEcho.set(e.rev, { domain, at: e.at });
  diag.lastPublishAt = e.at;
  diag.lastPublishDomain = domain;
  setTimeout(() => {
    if (pendingEcho.has(e.rev)) {
      pendingEcho.delete(e.rev);
      diag.missedEchoCount += 1;
      try { console.warn(`[realtime] 广播未出本机(${domain} rev=${e.rev})，将触发云端对账`); } catch { /* ignore */ }
    }
  }, 2500);
  // ① 同页派发（16ms 合并窗口：一次批量写只重算一次，仍在单帧内）
  scheduleDispatch(e);
  // ② 同浏览器其它标签
  try { bc?.postMessage({ domain, rev: e.rev, at: e.at, payload }); } catch { /* ignore */ }
  // ③ 跨设备
  if (wsReady && ws && ws.readyState === WebSocket.OPEN) {
    try { ws.send(JSON.stringify({ publishTopic: `@${domain}`, rev: e.rev, by: CLIENT_ID, payload })); } catch { /* ignore */ }
  }
}

/** 订阅若干业务域的变更；返回取消订阅函数 */
export function subscribeDomainChange(domains: RealtimeDomain[], cb: (e: RealtimeEvent) => void): () => void {
  const l: Listener = { domains: new Set(domains), cb };
  listeners.add(l);
  return () => { listeners.delete(l); };
}
