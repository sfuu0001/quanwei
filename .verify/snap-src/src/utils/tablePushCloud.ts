/**
 * 跨设备推送通道（2026-10-10 迁移自建）：原生 WebSocket → 自建网关
 * ---------------------------------------------------------------------------
 * 【定位】本通道只做「加速扇出」，不是数据真源——数据永远以自建 PG 为准。
 *   收到载荷并入 reactiveSyncBus 的 TABLE_CART_HOT 既有合并路径（哈希幂等 +
 *   墓碑过滤）；收到「铃」立即补拉真值。任何失败静默，绝不阻塞主链路；
 *   轮询兜底永在（tableRealtime 断线自动回高频档）。
 *
 * 【传输层演进】
 *   2026-10-09：公共 MQTT broker（broker.emqx.io）联调——无鉴权，仅测试期；
 *   2026-10-10：自建 WS 网关（阿里云 8.218.78.55/ws，LISTEN/NOTIFY 双模式）：
 *     · bell —— DB 触发器 NOTIFY 经网关广播（任何写入源都通知，事务性保证
 *       「写入成功才通知」）→ 收铃方立即补拉真值；
 *     · hot  —— 同桌客户端整包载荷经网关转发（毫秒级直用，既有合并路径）。
 *
 * 【数据流】
 *   发布端：pushTableCart 成功后 publishCartHot（fire-and-forget，fire 载荷整包）
 *   接收端：hot → 校验 sessionId → 重新 publish 到本地总线 TABLE_CART_HOT
 *           → App 既有订阅者按 sessionId 过滤并合并（自己刚推的会被哈希跳过）
 *           bell → onTableBell 注册的回调（tableRealtime 立即补拉）
 *
 * 【回退】断线自动重连（5s）；连不上时 isPushConnected=false，
 *   tableRealtime 自动回常态轮询档——本通道全程可插拔。
 */
import { reactiveSyncBus } from './reactiveSyncBus';
import type { CartItem } from '../types';

const WS_URL = (() => {
  try {
    if (typeof location !== 'undefined' && location.protocol === 'https:') {
      return 'wss://' + location.host + '/ws';
    }
  } catch { /* 静默 */ }
  return 'ws://8.218.78.55/ws';
})();

export interface CartHotPushPayload {
  sessionId: string;
  items: CartItem[];
  hash: string;
  tombstones?: Record<string, { deletedAt?: string; deletedBy?: string }>;
  tombstoneClears?: string[];
  updatedBy?: string;
  updatedByName?: string;
  at?: string;
  tableCode?: string;
}

let ws: WebSocket | null = null;
let connecting: Promise<boolean> | null = null;
let connected = false;
let subscribedCode = '';
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let lastSendAt = 0;
let lastRecvAt = 0;
let sendCount = 0;
let recvCount = 0;
/**
 * 【2026-10-10 半开连接探活】应用层心跳 —— 网关 30s 协议层 ping 对客户端不可见
 * （浏览器协议层自动回 pong，JS 感知不到），客户端必须自建活性证据：
 *   · 每 25s 发 {heartbeat}，网关立即回 {kind:'pong'}；
 *   · 连接「已建立」但 >70s 无 pong = 半开死链 → 强制 close 触发重连；
 *   · isPushConnected() 同步变诚实：死链期间回落 1s 轮询档（原缺陷：死链仍
 *     报 connected，轮询躺 8s 兜底档，体感「不推送，刷新才动」）。
 */
const HEARTBEAT_INTERVAL_MS = 25000;
const PONG_STALE_MS = 70000;
let lastPongAt = 0;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
/** 收到「铃」时的回调（tableRealtime 注册：立即补拉真值） */
let bellHandler: ((tableCode: string) => void) | null = null;

/** 注册铃回调（幂等，后注册覆盖前者） */
export function onTableBell(cb: (tableCode: string) => void): void {
  bellHandler = cb;
}

function handleMessage(ev: MessageEvent): void {
  try {
    const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
    if (msg.kind === 'pong') {
      lastPongAt = Date.now();
      return;
    }
    if (msg.kind === 'bell' && typeof msg.tableCode === 'string') {
      lastRecvAt = Date.now();
      recvCount += 1;
      if (bellHandler) {
        try { bellHandler(msg.tableCode as string); } catch { /* 静默 */ }
      }
      return;
    }
    if (msg.kind === 'hot' && msg.payload && typeof (msg.payload as Record<string, unknown>).sessionId === 'string') {
      lastRecvAt = Date.now();
      recvCount += 1;
      const p = msg.payload as Record<string, unknown>;
      reactiveSyncBus.publish('TABLE_CART_HOT', {
        sessionId: p.sessionId as string,
        items: (p.items as CartItem[]) || [],
        hash: (p.hash as string) || '',
        tombstones: p.tombstones as Record<string, { deletedAt?: string; deletedBy?: string }> | undefined,
        tombstoneClears: p.tombstoneClears as string[] | undefined,
        updatedBy: typeof p.updatedBy === 'string' ? p.updatedBy : 'push-relay',
        updatedByName: typeof p.updatedByName === 'string' ? p.updatedByName : undefined,
        at: typeof p.at === 'string' ? p.at : new Date().toISOString()
      });
    }
  } catch { /* 静默 */ }
}

function scheduleReconnect(): void {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void ensureWs();
  }, 5000);
}

function stopHeartbeat(): void {
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
}

function startHeartbeat(): void {
  stopHeartbeat();
  lastPongAt = Date.now();
  heartbeatTimer = setInterval(() => {
    if (!ws || !connected) { stopHeartbeat(); return; }
    // 看门狗：连接标志仍在但 pong 已过期 = 半开死链 → 强制断开走重连
    if (Date.now() - lastPongAt > PONG_STALE_MS) {
      try { ws.close(); } catch { /* 静默 */ }
      connected = false;
      stopHeartbeat();
      scheduleReconnect();
      return;
    }
    try { ws.send(JSON.stringify({ heartbeat: Date.now() })); } catch { /* 静默 */ }
  }, HEARTBEAT_INTERVAL_MS);
}

function ensureWs(): Promise<boolean> {
  if (ws && connected) return Promise.resolve(true);
  if (connecting) return connecting;
  connecting = new Promise<boolean>((resolve) => {
    try {
      if (typeof WebSocket === 'undefined') { resolve(false); return; }
      const s = new WebSocket(WS_URL);
      const timer = setTimeout(() => {
        if (!connected) { try { s.close(); } catch { /* 静默 */ } resolve(false); }
      }, 8000);
      s.onopen = () => {
        connected = true;
        clearTimeout(timer);
        try { if (subscribedCode) s.send(JSON.stringify({ subscribe: subscribedCode })); } catch { /* 静默 */ }
        startHeartbeat();
        resolve(true);
      };
      s.onmessage = handleMessage;
      s.onclose = () => {
        connected = false;
        stopHeartbeat();
        scheduleReconnect();
      };
      s.onerror = () => { connected = false; };
      ws = s;
    } catch {
      connected = false;
      resolve(false);
      scheduleReconnect();
    }
  });
  return connecting.finally(() => { connecting = null; });
}

/** 接收端入口：绑定桌台后调用（幂等），保持长连接收推送+铃 */
export async function startPushListener(tableCode?: string): Promise<void> {
  if (tableCode) subscribedCode = String(tableCode).toUpperCase();
  try { await ensureWs(); } catch { /* 静默 */ }
}

/** 发布端入口：pushTableCart 成功后调用（fire-and-forget） */
export async function publishCartHot(payload: CartHotPushPayload): Promise<void> {
  try {
    const ok = await ensureWs();
    if (!ok || !ws || !connected) return;
    const tc = payload.tableCode || subscribedCode;
    if (!tc) return;
    ws.send(JSON.stringify({ publish: true, tableCode: tc, payload }));
    lastSendAt = Date.now();
    sendCount += 1;
  } catch { /* 静默：轮询兜底 */ }
}

/** 推送通道健康位：tableRealtime 据此把轮询降为兜底档。
 *  「诚实版」：连接标志为真 且 pong 未过期才算健康——半开死链立即回落轮询档。 */
export function isPushConnected(): boolean {
  return connected && Date.now() - lastPongAt <= PONG_STALE_MS;
}

export function getTablePushDiagnostics() {
  return {
    transport: 'ws-selfhosted',
    url: WS_URL,
    subscribedCode,
    connected,
    lastPongAt: lastPongAt ? new Date(lastPongAt).toISOString() : null,
    pongAgeMs: lastPongAt ? Date.now() - lastPongAt : null,
    lastSendAt: lastSendAt ? new Date(lastSendAt).toISOString() : null,
    lastRecvAt: lastRecvAt ? new Date(lastRecvAt).toISOString() : null,
    sendCount,
    recvCount
  };
}
