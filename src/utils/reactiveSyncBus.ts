/**
 * 响应式同步总线（传输层门面）
 *
 * C1 改造说明：本模块原有实现与 BroadcastChannel 强耦合（仅同浏览器可用）。
 * 现改为**委托给 TransportManager**，由它层叠 L0 广播 / L1 CloudBase watch /
 * L2 上行队列 / L3 轮询。公开 API 保持向后兼容：
 *
 *   reactiveSyncBus.subscribe(eventType, cb)              // 原有签名不变
 *   reactiveSyncBus.publish(eventType, payload)           // 原有签名不变
 *
 * 新增（可选）：
 *   subscribe(eventType, cb, filter)   // 收窄订阅，避免快照风暴
 *   publish(eventType, payload, opts)  // 指定 targets / 会话 / 桌号
 *   configureTransport({ cloudChannel, enableCloud, identity })
 *   transportHealth()                  // 供探针与监测台
 *
 * 目标推导规则：由 describeRouting() 统一从事件类型与 payload 推导
 * targets / sessionIds / tableCodes，避免各调用点各写一份。
 */

import {
  TransportManager,
  TransportManagerOptions,
  TransportManager as TransportManagerType
} from './transport/transportManager';
import type { CartItem } from '../types';

// ---------------------------------------------------------------------------
// 【2026-10-03 P0.5】源头减量：同内容抑制 + 高频状态事件合帧
// ---------------------------------------------------------------------------
// 为什么必须做：跨设备事件总线（obsidian_reactive_events）是**追加型**集合，
// 每条 publish 落一条信封。接手时实测该集合已积压 82,988 条 / 36MB，
// 占 FLEXDB 写入的 75%（111,058 次写入里的 82,988 次），是免费额度被烧穿的主因；
// 且体量已逼近平台「单集合 10 万条」性能红线（读该集合曾被平台护栏拒绝）。
// 定时清理器只能治「存量」，源头不减则清完还会涨回来 —— 本段负责源头。
//
// 两层策略（均不改变跨设备语义的最终一致性）：
//   ① 同内容抑制：同一事件类型 + **完全相同的负载**在 DEDUPE_WINDOW_MS 内只上行一次
//      （典型浪费：同一状态被多个调用点重复发布，或订阅-回写循环产生的回声）
//   ② 合帧（仅高频"状态类"事件）：窗口内只发首帧，**尾沿补发最后一帧**保证终态到达
//      —— 中间态可丢，终态不可丢
const DEDUPE_WINDOW_MS = 3000;

/** 允许合帧的事件类型 → 最小上行间隔（ms）。未列出的类型不做合帧，保持逐条上行。 */
const COALESCE_INTERVAL_MS: Partial<Record<ReactiveEventType, number>> = {
  TABLE_SESSION_MUTATED: 1500,
  PARTICIPANT_NODE_CHANGED: 1500,
  TRUCK_LOCATION_MOVED: 1000,
  DISH_PRICE_CHANGED: 1000,
};

interface PublishStat {
  attempts: number;
  sent: number;
  suppressed: number;
  coalesced: number;
}

const publishStats: PublishStat = { attempts: 0, sent: 0, suppressed: 0, coalesced: 0 };

/** 发布统计（供诊断台 / CDP 探针读取，只读） */
export function getPublishStats(): Readonly<PublishStat> {
  return { ...publishStats };
}


export type ReactiveEventType =  | 'DISH_PRICE_CHANGED'        // 菜品改价或售罄状态变更 -> 食客端菜单与购物车联动
  | 'KDS_DISH_FINISHED'         // KDS 厨房后厨划单出品 -> 食客端雷达与骑手派送池联动
  | 'TRUCK_LOCATION_MOVED'      // 餐车 GPS 坐标移动或展开收起 -> 全域地图与电子围栏联动
  | 'ORDER_STATUS_MUTATED'      // 订单状态流转 (接单/备餐/骑手在途/已送达) -> 全局联动
  | 'INVENTORY_STOCK_ALERT'     // 原物料低水位或损耗过大 -> 商家后厨与采购联动
  | 'SENTINEL_POLICY_TRIGGERED' // 自动化安全策略触发 (限流/收缩配送半径/熔断) -> 全端联动
  | 'EMERGENCY_PEAK_MITIGATION' // 爆单紧急削峰与排队限流 -> 客户端加购提示与时延调整
  | 'FRANCHISE_POLICY_LOCKED'   // 总部下发爆品配方强锁定 -> 各分舵与餐车工作台锁定
  // ---- 堂食桌台会话与多端联动授权 ----
  | 'TABLE_SESSION_MUTATED'     // 会话成员增减 / 状态变更 -> 同桌各端与商家端监测台
  | 'TABLE_LINK_REQUEST'        // 联动授权请求 —— 目标端弹出强制授权弹窗
  | 'TABLE_LINK_SETTLED'        // 请求已被处理（任一同意/拒绝/超时）-> 其余端即时收窗
  | 'PARTICIPANT_NODE_CHANGED' // 参与者浏览分类/点击菜品变更 -> 商家监测台（调用方须节流）
  | 'TABLE_CART_HOT';          // 共享购物车热同步（2026-10-08）—— 载荷携带全量条目，同桌各端免拉直用（毫秒级通道）

export interface ReactivePayloadMap {
  DISH_PRICE_CHANGED: { dishId: string; newPrice?: number; isSoldOut?: boolean; operator: string };
  KDS_DISH_FINISHED: { orderId: string; dishName: string; station: 'grill' | 'barista'; finishedAt: string };
  TRUCK_LOCATION_MOVED: { truckId: string; coordinates: [number, number]; radiusKm: number; address: string };
  ORDER_STATUS_MUTATED: { orderId: string; oldStatus: string; newStatus: string; updatedAt: string };
  INVENTORY_STOCK_ALERT: { materialId: string; materialName: string; currentStock: number; safeStock: number };
  SENTINEL_POLICY_TRIGGERED: { policyId: string; level: 'info' | 'warning' | 'critical'; title: string; actionApplied: string };
  EMERGENCY_PEAK_MITIGATION: { isActive: boolean; queueDelayMinutes: number; restrictedCategories?: string[]; reason: string };
  FRANCHISE_POLICY_LOCKED: { lockedSkuIds: string[]; lockedPricePolicy: boolean; enforcedBy: string };
  TABLE_SESSION_MUTATED: {
    sessionId: string;
    tableCode: string;
    change:
      | 'opened'
      | 'participant_joined'
      | 'participant_removed'
      | 'participant_left'
      | 'cart_updated'
      | 'authority_changed'
      | 'owner_transferred'
      | 'closed';
    participantId?: string;
    actorId?: string;
    at: string;
  };
  TABLE_LINK_REQUEST: {
    requestId: string;
    sessionId: string;
    tableCode: string;
    requesterId: string;
    requesterMaskedId: string;
    requesterName: string;
    targets: string[];
    expiresAt: string;
  };
  TABLE_LINK_SETTLED: {
    requestId: string;
    sessionId: string;
    tableCode: string;
    status: 'granted' | 'denied' | 'expired' | 'superseded';
    resolvedBy?: string;
    resolvedByMasked?: string;
    resolvedByName?: string;
    at: string;
  };
  TABLE_CART_HOT: {
    sessionId: string;
    /** 全量条目：接收端 hash 比对 + mergeCartItems 直用，免二次拉取 */
    items: CartItem[];
    hash: string;
    /** 2026-10-09 墓碑随热通道下行：接收端据以过滤已删条目（删除才能下发） */
    tombstones?: Record<string, { deletedAt?: string; deletedBy?: string }>;
    /** 显式复活（删后重加）摘除的墓碑 id，接收端同步摘除 */
    tombstoneClears?: string[];
    updatedBy: string;
    updatedByName?: string;
    at: string;
  };
  PARTICIPANT_NODE_CHANGED: {
    sessionId: string;
    tableCode: string;
    participantId: string;
    categoryId?: string;
    categoryName?: string;
    lastClickedDishId?: string;
    lastClickedDishName?: string;
    at: string;
  };
}

export interface ReactiveSubscriptionFilter {
  tableCodes?: string[];
  sessionIds?: string[];
  participantIds?: string[];
  includeBroadcast?: boolean;
}

export interface ReactivePublishOptions {
  targets?: string[];
  tableCodes?: string[];
  sessionIds?: string[];
  traceId?: string;
  emittedBy?: string;
}

type EventCallback<T extends ReactiveEventType> = (payload: ReactivePayloadMap[T]) => void;

/** 事件路由推导：决定这条事件发给谁、属于哪张桌/哪个会话 */
export function describeRouting(
  eventType: ReactiveEventType,
  payload: any
): { targets: string[]; tableCodes: string[]; sessionIds: string[] } {
  const tableCodes: string[] = [];
  const sessionIds: string[] = [];
  const targets: string[] = ['*']; // '*' = 全体（商家端与全局事件）

  if (payload && typeof payload === 'object') {
    if (typeof payload.tableCode === 'string') tableCodes.push(payload.tableCode);
    if (typeof payload.sessionId === 'string') sessionIds.push(payload.sessionId);
  }

  // 定向投递：只有这些收件人需要立刻弹窗
  if (eventType === 'TABLE_LINK_REQUEST' && Array.isArray(payload?.targets)) {
    payload.targets.forEach((t: unknown) => {
      if (typeof t === 'string') targets.push(t);
    });
  }

  return { targets, tableCodes, sessionIds };
}

class ReactiveSyncBusEngine {
  private manager: TransportManagerType;
  private listeners: Map<ReactiveEventType, Set<EventCallback<any>>> = new Map();
  private managerUnsubs: Array<() => void> = [];
  private boundTypes = new Set<ReactiveEventType>();
  private filters: Map<ReactiveEventType, ReactiveSubscriptionFilter> = new Map();
  // 【2026-10-03 P0.5】源头减量状态
  private lastPublished = new Map<ReactiveEventType, { hash: string; at: number }>();
  private lastSentAt = new Map<ReactiveEventType, number>();
  private pendingCoalesce = new Map<ReactiveEventType, { payload: unknown; options: ReactivePublishOptions }>();
  private coalesceTimers = new Map<ReactiveEventType, number>();

  constructor(options?: TransportManagerOptions) {
    // 【2026-10-08】总线默认**不启用跨设备云通道**：WorkBuddy 无实时订阅、
    // 云上无事件表、客户端无 DDL（详见 tableRealtime.ts 顶部能力边界实测），
    // 而旧的 CloudBaseAdapter 打的是已欠费停服的腾讯云。若在此默认启用，
    // 从模块 import 那一刻就会构造死通道并发起失败重连 —— 而且这发生在
    // initRealtimeTransport() 之前，未及被其覆盖（实测：在部分路由/时序下
    // health 仍显示 cloudbase connected 且 activeKind=cloudbase）。
    // 跨设备真实交付由 tableRealtime.ts 自适应轮询承担；本总线只做同浏览器 L0 扇出。
    // 需要恢复 L1 时显式传 { enableCloud: true } 并注入可用 CloudChannel。
    this.manager = new TransportManager({ enableCloud: false, ...(options ?? {}) });
    this.manager.start();
  }

  /** 重建传输层（测试注入假通道 / 自定义部署时使用） */
  public configureTransport(options: TransportManagerOptions): void {
    this.managerUnsubs.forEach((fn) => fn());
    this.managerUnsubs = [];
    this.boundTypes.clear();
    this.manager.close();
    this.manager = new TransportManager(options);
    this.manager.start();
    // 按已登记的过滤器重建订阅
    this.listeners.forEach((_set, type) => this.ensureManagerSubscription(type));
  }

  /** 更新本端标识，用于 emittedBy 与跨设备收件人判定 */
  public setIdentity(identity: string): void {
    this.manager.setIdentity(identity);
  }

  private ensureManagerSubscription(eventType: ReactiveEventType): void {
    if (this.boundTypes.has(eventType)) return;
    this.boundTypes.add(eventType);
    const filter = this.filters.get(eventType) ?? {};
    const unsub = this.manager.subscribe(filter, (message) => {
      if (message.type !== eventType) return;
      this.dispatchLocal(eventType, message.payload as any, false);
    });
    this.managerUnsubs.push(unsub);
  }

  /**
   * 订阅特定响应式事件。
   * @param filter 可选收窄条件；不传则接收该类型的全部事件（沿用旧行为）
   */
  public subscribe<T extends ReactiveEventType>(
    eventType: T,
    callback: EventCallback<T>,
    filter?: ReactiveSubscriptionFilter
  ): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
      const effective: ReactiveSubscriptionFilter = filter ?? {};
      this.filters.set(eventType, effective);
      this.ensureManagerSubscription(eventType);
    }
    const set = this.listeners.get(eventType)!;
    set.add(callback);

    return () => {
      set.delete(callback);
    };
  }

  /**
   * 发布全局事件。
   * 本地订阅者同步收到；同浏览器其它标签页经 L0 广播收到；
   * 跨设备经 L1 CloudBase 推送收到（失败则入 L2 队列）。
   */
  public publish<T extends ReactiveEventType>(
    eventType: T,
    payload: ReactivePayloadMap[T],
    options: ReactivePublishOptions = {}
  ): void {
    publishStats.attempts++;

    // ---- ① 同内容抑制 ----
    let hash = '';
    try {
      hash = JSON.stringify(payload ?? null);
    } catch {
      hash = ''; // 负载不可序列化时不做抑制（宁可多发，不可漏发）
    }
    if (hash) {
      const prev = this.lastPublished.get(eventType);
      const now = Date.now();
      if (prev && prev.hash === hash && now - prev.at < DEDUPE_WINDOW_MS) {
        publishStats.suppressed++;
        return;
      }
    }

    // ---- ② 合帧（仅状态类事件；带尾沿补发）----
    const minInterval = COALESCE_INTERVAL_MS[eventType];
    const nowTs = Date.now();
    if (minInterval) {
      const lastSentAt = this.lastSentAt.get(eventType) ?? 0;
      const elapsed = nowTs - lastSentAt;
      if (elapsed < minInterval) {
        publishStats.coalesced++;
        // 记录最后一帧，并在窗口末端补发（终态不丢）
        this.pendingCoalesce.set(eventType, { payload: payload as unknown, options });
        const wait = minInterval - elapsed;
        if (!this.coalesceTimers.has(eventType)) {
          const timer = window.setTimeout(() => {
            this.coalesceTimers.delete(eventType);
            const last = this.pendingCoalesce.get(eventType);
            this.pendingCoalesce.delete(eventType);
            if (last) this.transmit(eventType, last.payload as ReactivePayloadMap[T], last.options);
          }, wait);
          this.coalesceTimers.set(eventType, timer);
        }
        return;
      }
    }

    this.transmit(eventType, payload, options);
  }

  /** 真正上行（合帧尾沿与直发共用同一出口） */
  private transmit<T extends ReactiveEventType>(
    eventType: T,
    payload: ReactivePayloadMap[T],
    options: ReactivePublishOptions
  ): void {
    const routing = describeRouting(eventType, payload);
    let hash = '';
    try {
      hash = JSON.stringify(payload ?? null);
    } catch {
      hash = '';
    }
    if (hash) this.lastPublished.set(eventType, { hash, at: Date.now() });
    this.lastSentAt.set(eventType, Date.now());
    publishStats.sent++;

    void this.manager.publish(eventType, payload, {
      targets: [...(options.targets ?? []), ...routing.targets],
      tableCodes: [...(options.tableCodes ?? []), ...routing.tableCodes],
      sessionIds: [...(options.sessionIds ?? []), ...routing.sessionIds],
      traceId: options.traceId,
      emittedBy: options.emittedBy
    });
  }

  /** 传输层健康度：降级状态、各通道失败次数、上行队列长度 */
  public transportHealth() {
    return this.manager.health();
  }

  public isDegraded(): boolean {
    return this.manager.isDegraded();
  }

  public flushOutbox(): Promise<number> {
    return this.manager.flushOutbox();
  }

  private dispatchLocal<T extends ReactiveEventType>(
    eventType: T,
    payload: ReactivePayloadMap[T],
    broadcastDomEvent = true
  ): void {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(payload);
        } catch (err) {
          console.error(`[ReactiveBus] 事件处理回调异常 [${eventType}]:`, err);
        }
      });
    }

    // 兼容派发原生 DOM CustomEvent（保留旧契约）
    if (broadcastDomEvent && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(`reactive_bus:${eventType}`, {
          detail: payload
        })
      );
    }
  }
}

export const reactiveSyncBus = new ReactiveSyncBusEngine();

// 【2026-10-03 P0.5】诊断出口（与 opsLogger 的 window.__opsLog 同约定）：
// 供 CDP 探针/运营台读取源头减量效果。只读，不提供任何写能力。
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__syncBusStats = () => getPublishStats();
  // 仅开发构建暴露发布/订阅句柄，供探针做「减量效果」压测与终态断言；生产构建因 DEV=false 不会挂载
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__syncBusPublish = reactiveSyncBus.publish.bind(reactiveSyncBus);
    (window as unknown as Record<string, unknown>).__syncBusSubscribe = reactiveSyncBus.subscribe.bind(reactiveSyncBus);
  }
}
