/**
 * 远程协同辅助点餐中枢 (Remote Assist & Live Screen Mirror Engine)
 * 管理商家 CCTV ── 食客手机端的双端握手、协议门控、坐标归一化、全透防误触与超时熔断
 */
import { reactiveSyncBus } from './reactiveSyncBus';

export interface RemoteAssistSession {
  sessionId: string;
  tableId: string;
  tableCode: string;
  orderNo: string;
  operatorStaffId: string;
  operatorStaffName: string;
  targetClientIp: string;
  agreementAccepted: boolean;
  agreementVersion: string;
  status: 'idle' | 'requesting' | 'active' | 'reconnecting' | 'handed_off' | 'rejected' | 'terminated' | 'timeout';
  requestedAt: number;
  authorizedAt?: number;
  terminatedAt?: number;
}

export interface RemoteAssistPayload {
  sessionId: string;
  type: 'CURSOR_MOVE' | 'CLICK_RIPPLE' | 'SCROLL_OFFSET' | 'SELECT_SPEC' | 'ADD_CART' | 'HAND_OFF';
  normalizedX: number; // 0.000 ~ 1.000
  normalizedY: number; // 0.000 ~ 1.000
  scrollOffsetY?: number;
  targetSkuId?: string;
  selectedSpecs?: Record<string, string>;
  tooltipText?: string;
  cursorState?: 'default' | 'pointer' | 'grab';
  timestampMs: number;
}

const BROADCAST_CHANNEL_NAME = 'urban_radar_remote_assist_bus';
const SESSION_STORAGE_KEY = 'urban_radar_active_assist_session';
const SESSION_TIMEOUT_MS = 60000; // 60秒无交互自动超时熔断

class RemoteAssistBroker {
  private channel: BroadcastChannel | null = null;
  private currentSession: RemoteAssistSession | null = null;
  private sessionListeners = new Set<(session: RemoteAssistSession | null) => void>();
  private payloadListeners = new Set<(payload: RemoteAssistPayload) => void>();
  private heartbeatTimer: number | null = null;
  private lastActivityTime = Date.now();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          this.handleIncomingMessage(event.data);
        };
      } catch {
        // BroadcastChannel 降级
      }

      /* ------------------------------------------------------------------------
       * 跨域 postMessage 通道（2026-10-04 · ROOT-9，P0）
       * ---------------------------------------------------------------------
       * 背景（真实点击实测取证）：
       *   hostOrigin   = http://127.0.0.1:3000
       *   iframeOrigin = http://localhost:3000      → same: false（跨域）
       *   商家端发起协助后：镜像收到 BC 消息 []、storage 事件 []、
       *   镜像内 localStorage 无会话、授权弹窗 false → 必然 60s 超时。
       *
       * 根因：BroadcastChannel / localStorage / storage 事件**全部受同源策略约束**，
       * 而 TablePlaybackSimulator 走跨源是为帧率（实测 2.7×，同源会掉回65fps）。
       * 帧率与授权通道的同源需求直接冲突 —— 不能靠"改回同源"解决。
       *
       * 解法：postMessage 不受同源限制（仅需知道对端 origin）。
       *   · 商家端（父）→ 镜像（子）：iframe.contentWindow.postMessage(..., mirrorOrigin)
       *   · 镜像（子）→ 商家端（父）：window.parent.postMessage(..., '*')（载荷仅会话元数据）
       * 两侧都在同一份代码里（引擎是模块级单例），故收发对称实现即可。
       * ---------------------------------------------------------------------- */
      window.addEventListener('message', (e) => {
        const d = e.data as { __remoteAssist?: { type: string; payload: unknown } } | null;
        if (d && d.__remoteAssist) {
          this.handleIncomingMessage(d.__remoteAssist);
        }
      });

      window.addEventListener('storage', (e) => {
        if (e.key === SESSION_STORAGE_KEY && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue);
            this.updateSessionLocal(parsed);
          } catch {
            // ignore
          }
        }
      });

      // 加载初始会话
      try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Date.now() - parsed.requestedAt < SESSION_TIMEOUT_MS * 5) {
            this.currentSession = parsed;
          }
        }
      } catch {
        // ignore
      }

      // 启动超时自愈看门狗
      this.startWatchdog();
    }
  }

  private startWatchdog() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = window.setInterval(() => {
      const s = this.currentSession;
      if (!s) return;
      // 2026-10-04 修复：原实现只判 status==='active'，导致「已发起但食客从未回应」的
      // requesting 态**永不超时**（实测 UI 永久停在「正在呼叫食客授权协助」）。
      // 现在两种态都纳入：requesting 看发起时刻，active 看最后活动时间。
      const refTime = s.status === 'requesting' ? s.requestedAt : this.lastActivityTime;
      if ((s.status === 'active' || s.status === 'requesting')
          && Date.now() - refTime > SESSION_TIMEOUT_MS) {
        this.terminateAssist('timeout');
      }
    }, 5000);
  }

  private handleIncomingMessage(msg: { type: string; payload: unknown }) {
    if (!msg) return;
    if (msg.type === 'SESSION_UPDATE') {
      this.updateSessionLocal(msg.payload as RemoteAssistSession);
    } else if (msg.type === 'ASSIST_EVENT') {
      this.lastActivityTime = Date.now();
      const payload = msg.payload as RemoteAssistPayload;
      this.payloadListeners.forEach((fn) => fn(payload));
    }
  }

  private updateSessionLocal(session: RemoteAssistSession | null) {
    this.currentSession = session;
    this.lastActivityTime = Date.now();
    try {
      if (session) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    this.sessionListeners.forEach((fn) => fn(session));
  }

  public getSession(): RemoteAssistSession | null {
    return this.currentSession;
  }

  /**
   * 统一发送（2026-10-04 ROOT-9）：BroadcastChannel + postMessage 双通道。
   * 跨源 iframe 下 BroadcastChannel / localStorage 被同源策略挡住，
   * 只有 postMessage 能穿透（镜像→父用 '*'，父→子由调用方保证 targetOrigin）。
   */
  private broadcast(type: 'SESSION_UPDATE' | 'ASSIST_EVENT', payload: unknown): void {
    this.channel?.postMessage({ type, payload });
    try {
      if (typeof window === 'undefined') return;
      const data = { __remoteAssist: { type, payload } };
      // ① 本窗口内的 iframe（镜像）：父 → 子
      const frames = document.getElementsByTagName('iframe');
      for (let i = 0; i < frames.length; i++) {
        try {
          const w = frames[i].contentWindow;
          if (!w) continue;
          const origin = new URL(frames[i].src, window.location.href).origin;
          if (origin !== window.location.origin) w.postMessage(data, origin);
        } catch { /* 跨域受限则跳过 */ }
      }
      // ② 自身是 iframe（镜像）→ 父
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(data, '*');
      }
    } catch { /* ignore */ }
  }

  /** 发起远程协助请求 (商家端 CCTV 触发) */
  public startAssistRequest(tableId: string, tableCode: string, orderNo: string, staffName = '餐车店长 (No.01)', targetIp = '116.228.188.42') {
    const session: RemoteAssistSession = {
      sessionId: `assist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tableId,
      tableCode,
      orderNo,
      operatorStaffId: 'staff-01',
      operatorStaffName: staffName,
      targetClientIp: targetIp,
      agreementAccepted: false,
      agreementVersion: 'v1.2.0',
      status: 'requesting',
      requestedAt: Date.now()
    };
    this.updateSessionLocal(session);
    this.broadcast('SESSION_UPDATE', session);
    publishAssistAudit(session, 'request');   // ROOT-3：接入 CCTV 审计账本
    return session;
  }

  /** 食客端回应协助请求 (同意或拒绝) */
  public respondAssistRequest(sessionId: string, accepted: boolean, agreementAccepted = true) {
    if (!this.currentSession || this.currentSession.sessionId !== sessionId) return;

    const nextSession: RemoteAssistSession = {
      ...this.currentSession,
      agreementAccepted,
      status: accepted ? 'active' : 'rejected',
      authorizedAt: accepted ? Date.now() : undefined
    };
    this.updateSessionLocal(nextSession);
    this.broadcast('SESSION_UPDATE', nextSession);
    publishAssistAudit(nextSession, 'settled'); // ROOT-3：granted / denied 均落审计
  }

  /** 商家发送交互指令 (光标移动/点击/选规格/加购) */
  public sendAssistEvent(event: Omit<RemoteAssistPayload, 'sessionId' | 'timestampMs'>) {
    if (!this.currentSession || this.currentSession.status !== 'active') return;

    this.lastActivityTime = Date.now();
    const payload: RemoteAssistPayload = {
      ...event,
      sessionId: this.currentSession.sessionId,
      timestampMs: Date.now()
    };
    this.payloadListeners.forEach((fn) => fn(payload));
    this.broadcast('ASSIST_EVENT', payload);
  }

  /** 终止协助 (商家退出、食客终止、或超时) */
  public terminateAssist(reason: 'terminated' | 'timeout' = 'terminated') {
    if (!this.currentSession) return;

    const nextSession: RemoteAssistSession = {
      ...this.currentSession,
      status: reason,
      terminatedAt: Date.now()
    };
    this.updateSessionLocal(nextSession);
    this.broadcast('SESSION_UPDATE', nextSession);
    publishAssistAudit(nextSession, 'settled');   // ROOT-3：超时/终止同样留痕

    // 延迟清理
    setTimeout(() => {
      if (this.currentSession && this.currentSession.sessionId === nextSession.sessionId) {
        this.updateSessionLocal(null);
      }
    }, 2000);
  }

  /** 订阅会话状态变动 (兼容 useSyncExternalStore 及事件驱动) */
  public subscribeSession = (callback: (session?: RemoteAssistSession | null) => void): () => void => {
    this.sessionListeners.add(callback);
    return () => {
      this.sessionListeners.delete(callback);
    };
  };

  /** 获取当前会话同步快照 */
  public getSessionSnapshot = (): RemoteAssistSession | null => {
    return this.currentSession;
  };

  /** 订阅实时光标与触控事件 */
  public subscribePayload(callback: (payload: RemoteAssistPayload) => void): () => void {
    this.payloadListeners.add(callback);
    return () => {
      this.payloadListeners.delete(callback);
    };
  }
}

export const remoteAssistEngine = new RemoteAssistBroker();

/**
 * 审计留痕桥（2026-10-04 P0 · ROOT-3）
 * ---------------------------------------------------------------------------
 * 背景（真实点击实测）：`RemoteAssistBroker` 全程只走 BroadcastChannel /
 * localStorage，**从不发布 reactiveSyncBus 事件** → cctvAuditCollector 收不到 →
 * 商家端在 CCTV 里给客人点单，CCTV 审计账本 `3 → 3` 条纹丝不动，
 * 审计流里看不到任何代点痕迹。
 *
 * 两个系统（食客端 requestLink 走总线 / CCTV 走本 Broker）此前完全隔离，
 * 导致 TablePanoramicMonitorModal 订阅的 TABLE_LINK_REQUEST 永远等不到。
 * 此处把本引擎的三次状态跃迁翻译成总线事件，接入既有审计管道。
 */

/** 把协助会话跃迁翻译为总线事件（供 cctvAuditCollector 落审计账本） */
function publishAssistAudit(
  session: RemoteAssistSession,
  kind: 'request' | 'settled'
): void {
  try {
    if (kind === 'request') {
      reactiveSyncBus.publish('TABLE_LINK_REQUEST', {
        requestId: session.sessionId,
        sessionId: session.sessionId,
        tableCode: session.tableCode,
        requesterId: session.operatorStaffId,
        requesterName: session.operatorStaffName,
        targets: [session.targetClientIp].filter(Boolean),
        expiresAt: new Date(session.requestedAt + SESSION_TIMEOUT_MS).toISOString()
      } as never);
    } else {
      // 状态归一（2026-10-04 修正语义）：
      //   active            → granted（食客已同意）
      //   rejected          → denied （食客明确拒绝）
      //   timeout/terminated→ expired（**超时/终止不是拒绝**，此前统一归到 denied，
      //     实测 65s 熔断后审计流显示「协助授权被拒绝」，与事实不符）
      const status =
        session.status === 'active' ? 'granted'
        : session.status === 'rejected' ? 'denied'
        : 'expired';
      reactiveSyncBus.publish('TABLE_LINK_SETTLED', {
        requestId: session.sessionId,
        sessionId: session.sessionId,
        tableCode: session.tableCode,
        status,
        resolvedBy: session.operatorStaffId,
        resolvedByName: session.operatorStaffName,
        at: new Date(session.terminatedAt || session.authorizedAt || Date.now()).toISOString()
      } as never);
    }
  } catch {
    /* 审计不得阻断业务 */
  }
}

/** 坐标归一化算法 (商家视口像素 -> 0.000~1.000) */
export function normalizeCoordinates(
  clientX: number,
  clientY: number,
  containerRect: DOMRect
): { x: number; y: number } {
  const relX = clientX - containerRect.left;
  const relY = clientY - containerRect.top;
  const x = Math.max(0, Math.min(1, relX / containerRect.width));
  const y = Math.max(0, Math.min(1, relY / containerRect.height));
  return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
}
