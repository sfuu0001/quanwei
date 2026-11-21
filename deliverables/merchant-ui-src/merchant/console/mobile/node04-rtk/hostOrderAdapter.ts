/**
 * hostOrderAdapter —— 主工程契约 → NODE-04·RTK 中枢契约 的映射器（v2，2026-10-15）
 * ============================================================================
 * 为什么需要：中枢（node04-rtk）是独立设计的工业副本，自带 Order/Table 契约
 * （type: dine-in|pickup|delivery；status: pending|kitchen|delivery|refund|
 *  refund_audit|done|refunded|rejected）。直接用宿主数据会因字段名/枚举值不同而
 * 全线类型错配或渲染成 undefined，故在此做**显式字段映射**（而非 any 强转）。
 *
 * 与旧版（node04/hostOrderAdapter.ts）的差异：
 *   - 状态枚举扩展：refund_pending→refund_audit、refunded→refunded、
 *     cancelled/merchant_rejected→rejected（新契约 8 态）
 *   - 新增桌台映射 mapHostTables（旧版未接线桌台；新中枢默认主屏为台位矩阵）
 *   - date 统一盖「真实今天」：源码包日期筛选以 YYYY-MM-DD 比对，宿主 createdTime
 *     仅含时分秒时会被整批滤空（旧版 2026-10-03 接线修复结论沿用）
 */
import { Order, OrderItem, OrderStatus, OrderType, DiningTable, SystemAlert, ThermalLocker, WaitingQueueItem } from './types';
import type { AuditLogItem } from './types/audit';
import type { Dispatch, SetStateAction } from 'react';
import type { Order as HostOrder, TableItem as HostTable, TableDishItem as HostTableDishItem } from '../../../../../types';

/** 宿主 channelType → 中枢 OrderType */
function mapType(o: HostOrder): OrderType {
  switch (o.channelType) {
    case 'dine_in': return 'dine-in';
    case 'pickup': return 'pickup';
    case 'delivery': return 'delivery';
    default: return o.deliveryAddress ? 'delivery' : (o.tableCode ? 'dine-in' : 'pickup');
  }
}

/** 宿主订单状态 → 中枢 OrderStatus（8 态） */
function mapStatus(o: HostOrder): OrderStatus {
  const s = String(o.status || '');
  if (s === 'pending') return 'pending';
  if (s === 'cooking' || s === 'ready') return 'kitchen';
  if (
    s === 'delivering' || s === 'rider_heading' ||
    s === 'waiting_pickup' || s === 'picked_up' || s === 'reassigning_rider'
  ) return 'delivery';
  if (s === 'refund_pending') return 'refund_audit';
  if (s === 'refunded') return 'refunded';
  if (s === 'cancelled' || s === 'merchant_rejected') return 'rejected';
  if (s === 'refund') return 'refund';
  if (s === 'completed') return 'done';
  return 'pending';
}

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: '待接单',
  kitchen: '后厨制作中',
  delivery: '配送中',
  refund: '退款/异常',
  refund_audit: '退款审核中',
  done: '已完成',
  refunded: '已退款',
  rejected: '已拒单'
};

const CHANNEL_LABEL: Record<OrderType, string> = {
  'dine-in': '堂食外摆',
  pickup: '到车自提',
  delivery: '外卖专送'
};

/** 今天（本地时区 YYYY-MM-DD），用于对齐中枢日期筛选（避免 UTC 跨日错位） */
const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function mapItems(o: HostOrder): OrderItem[] {
  return (o.items || []).map((it: any, idx: number) => ({
    id: `${o.orderNo || o.id}-it-${idx}`,
    name: it.name || '未命名单品',
    spec: it.options || it.variantName || '',
    quantity: Number(it.quantity ?? 1),
    price: Number(it.price ?? 0),
    struck: it.serveStatus === 'served',
    station: /吧|饮|cold|bar/i.test(String(it.station || ''))
      ? 'bar'
      : /点|甜|dessert/i.test(String(it.station || ''))
        ? 'dessert'
        : 'grill'
  }));
}

export function mapHostOrders(hostOrders: HostOrder[]): Order[] {
  return hostOrders.map((o, i) => {
    const type = mapType(o);
    const status = mapStatus(o);
    return {
      id: o.orderNo || o.id || `HOST-${i}`,
      type,
      channelLabel: CHANNEL_LABEL[type],
      status,
      statusText: o.statusText || STATUS_TEXT[status],
      createdAt: o.createdTime || new Date().toISOString(),
      date: todayStr(),
      items: mapItems(o),
      totalAmount: Number(o.totalAmount ?? 0),
      netAmount: Number((o as any).merchantNetPayout ?? o.totalAmount ?? 0),
      paymentMethod: String(o.payMethod || '微信支付'),
      tableInfo: o.tableCode
        ? {
            table: String(o.tableCode),
            people: Number((o as any).guests ?? (o as any).diningGuests ?? 0),
            server: String((o as any).server || '—'),
            canRefund: true
          }
        : undefined,
      pickupInfo: type === 'pickup'
        ? {
            lockerName: String(o.pickupShelfCode || '智能恒温柜 · 待分配'),
            pickupCode: String(o.pickupCode || '————'),
            tempHumid: '65°C / 42%',
            baySensor: o.pickupVerifiedAt ? 'SENSOR_OK · 已核销' : 'SENSOR_STANDBY'
          }
        : undefined,
      deliveryInfo: type === 'delivery'
        ? {
            riderName: String((o as any).riderName || o.courierName || '待派单'),
            riderPhone: String((o as any).riderPhone || (o as any).courierPhone || '—'),
            lockerBay: String(o.pickupShelfCode || 'A-01'),
            address: String(o.deliveryAddress || '—'),
            eta: String((o as any).eta || '尽快送达'),
            riderFee: Number(o.riderDeliveryFee ?? 0),
            commission: Number(o.platformCommission ?? 0)
          }
        : undefined,
      isCompleted: status === 'done',
      isDelivered: String(o.status || '') === 'picked_up' || String(o.status || '') === 'completed',
      priority: (o as any).isRush ? 'rush' : 'normal',
      notes: String(o.customerNote || o.riderNote || '')
    };
  });
}

/* ----------------------------------------------------------------------------
 * 桌台映射：宿主 TableStatus 与中枢 TableStatus 枚举同构
 * （'idle' | 'dining' | 'cleaning' | 'reserved'），zone 需转译。
 * -------------------------------------------------------------------------- */

const AREA_MAP: Record<HostTable['zone'], DiningTable['area']> = {
  patio: 'patio',
  hall: 'indoor',
  booth: 'bar'
};

const AREA_LABEL: Record<DiningTable['area'], string> = {
  patio: '外摆区',
  indoor: '室内散座',
  bar: '卡座专区'
};

const TABLE_STATUS_LABEL: Record<DiningTable['status'], string> = {
  idle: '空闲待客',
  dining: '就餐中',
  cleaning: '保洁中',
  reserved: '已预订'
};

export function mapHostTables(hostTables: HostTable[]): DiningTable[] {
  return hostTables.map((t, i) => {
    const area = (AREA_MAP as Record<string, DiningTable['area']>)[t.zone] ?? 'indoor';
    return {
      id: t.code || t.id || `T-${i}`,
      name: t.name || `${t.code} 号桌`,
      area,
      areaLabel: AREA_LABEL[area] || t.zoneLabel || '',
      capacity: Number(t.capacity ?? 4),
      currentDiners: t.currentGuests,
      status: t.status,
      statusLabel: TABLE_STATUS_LABEL[t.status] || '空闲待客',
      waiter: t.serverName,
      durationMinutes: t.elapsedMinutes,
      currentOrderId: t.orderNo,
      customerName: t.reservation?.guestName
    };
  });
}

/* ----------------------------------------------------------------------------
 * 档1 接线（2026-10-15）：宿主回写桥（宿主 → 中枢 的回调契约）
 * ----------------------------------------------------------------------------
 * 背景：接线审计定案——中枢 33 个交互出口中业务动作 0 回写宿主（操作刷新即回档），
 * 而宿主侧 6 个回写 handler 已就绪并驱动经典版（App.tsx handleAdvanceOrderStatus /
 * handleRejectOrder / handleDeleteOrder / handleAuditRefund / handleToggleNonRefundable /
 * handleSyncTableOrderItems）。本桥把这些回调以单一可选 prop（hostBridge）沿
 * MerchantSystemView → Replica → MobileOperationsConsole → RtkHubApp → 工单视图
 * 透传；中枢动作用「本地乐观更新 + 调宿主（宿主为真源）」双写。
 * 缺省（独立演示/未接线）时全部动作保持原本地行为，源码形态不变。
 * -------------------------------------------------------------------------- */
export interface RtkHostBridge {
  /** 状态推进：接单→'cooking'；出餐/核销/结算→'completed'；转配送→'delivering' */
  onAdvanceOrderStatus?: (
    orderIdentifier: string,
    targetStatus?: HostOrder['status'],
    extraDetails?: Partial<HostOrder>
  ) => void;
  /** 拒单（宿主置 merchant_rejected + 云端同步） */
  onRejectOrder?: (orderId: string, reason: string) => void;
  /** 删除订单（宿主含快照回滚 + 云端） */
  onDeleteOrder?: (orderId: string, reason?: string) => void;
  /** 退款审核：approved→'refunded'；驳回→按 refundPassedStep 回落 */
  onAuditRefund?: (orderId: string, approved: boolean, rejectReason?: string) => void;
  /** 不可退锁定（与中枢 canRefund 取反） */
  onToggleNonRefundable?: (orderId: string, nonRefundable: boolean) => void;
  /** 桌台菜品进度回流（按 dishId||name 匹配，同步 serveStatus/prepProgress/serveTime） */
  onSyncOrderItems?: (orderNo: string, items: HostTableDishItem[]) => void;
  /**
   * 档口沽清回写：把中枢「档口沽清即时管控矩阵」的切换落到宿主真实菜品上。
   * 宿主实现应同时更新 dishes 的 available 与三渠道覆盖层（与菜单控制台「一键沽清」同一套写入路径），
   * 否则本端 toast 提示成功、真实菜单却不变（2026-11-09 修复的正是这个「假成功」）。
   */
  onToggleDishSoldOut?: (dishId: string, soldOut: boolean) => void;
}

/** 中枢 items → 宿主 TableDishItem[]（改单保存 / 划菜进度回写用）。
 *  注意：宿主 handleSyncTableOrderItems 按 (dishId||name) 匹配——中枢 item.id 是
 *  适配器生成的 `${orderNo}-it-${idx}`，与宿主 dishId 不同源，故回写依赖**名称匹配**。 */
export function hubItemsToHostDishItems(order: Order): HostTableDishItem[] {
  return (order.items || []).map((it) => ({
    name: it.name,
    quantity: Number(it.quantity ?? 1),
    price: Number(it.price ?? 0),
    options: it.spec || undefined,
    serveStatus: (it.struck || (it as { isServed?: boolean }).isServed) ? 'served' : 'preparing',
    serveTime: (it as { servedTime?: string }).servedTime,
    isStruckOff: Boolean((it as { strikeOffInfo?: unknown }).strikeOffInfo),
  }));
}

/* ----------------------------------------------------------------------------
 * 档3-lite（2026-10-15）：演示域宿主化契约
 * ----------------------------------------------------------------------------
 * 宿主持有「等位队列 / 恒温柜 / 系统告警 / 审计日志」四个演示态的单一数据源，
 * 副本消费 + 变更回流（副本变纯展示层）。宿主缺省时中枢回退内置本地态
 * （独立演示形态不变）。后续接入真实数据源时仅需替换宿主侧状态来源（副本零改动）。
 * -------------------------------------------------------------------------- */
export interface RtkHubDomains {
  queue?: WaitingQueueItem[];
  setQueue?: Dispatch<SetStateAction<WaitingQueueItem[]>>;
  lockers?: ThermalLocker[];
  setLockers?: Dispatch<SetStateAction<ThermalLocker[]>>;
  alerts?: SystemAlert[];
  setAlerts?: Dispatch<SetStateAction<SystemAlert[]>>;
  auditLogs?: AuditLogItem[];
  setAuditLogs?: Dispatch<SetStateAction<AuditLogItem[]>>;
}

/**
 * 宿主菜品「轻量投影」——只取档口沽清矩阵需要的字段。
 * 不直接复用 DishItem 全量契约，避免副本被宿主字段演进牵连。
 */
export interface HostDishLite {
  id: string;
  name: string;
  /** 宿主类目（用于矩阵分档：grill 现炙 / bar 水吧 / bakery 烘焙 之外统一归 grill） */
  category?: string;
  price?: number;
  /** 宿主在售标志 */
  available?: boolean;
  /** 剩余份数（缺省按 8 份展示） */
  stock?: number;
}
