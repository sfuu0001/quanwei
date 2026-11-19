import { Order as RadarOrder } from '../types/radar';
import type { Order as HostOrder } from '../../../types';

/**
 * 宿主订单 → 应急调度中枢副本订单 适配层
 * ---------------------------------------------------------------------------
 * 把 MerchantSystemView 的真实订单（src/types.ts 的 Order）映射为副本渲染所需
 * 的 RadarOrder，并按「异常退款与兜底审核」同款六节点规则归类 channel：
 *   退款仲裁 > 骑手拒接/二次调度 > 接单超时 > 后厨SLA > 在途异常 > 常规流转
 * 同时携带接线字段（hostOrderNo / 退款 / 拒单 / 存证），供工单卡补全功能使用。
 */

export interface RadarOrderWithHost extends RadarOrder {
  /** 宿主权威单号（onAdvanceOrderStatus / onAuditRefund 回调用它定位订单） */
  hostOrderNo: string;
  /** 宿主状态机原文（推进按钮按此判定下一站） */
  hostStatus: string;
  merchantAccepted?: boolean;
  stepIndex?: number;
  refundPending?: boolean;
  refundReason?: string;
  refundFeedback?: string;
  refundAppliedAt?: string;
  rejectionCount?: number;
  lastRejectionReason?: string;
  isDineIn?: boolean;
  isPickup?: boolean;
  auditLogs?: { time: string; operator: string; action: string; note?: string }[];
}

const stageText = (o: HostOrder): string => {
  if (o.refundStatus === 'pending' || o.status === 'refund_pending') return '退单待仲裁';
  if (o.statusText) return o.statusText;
  const s = o.status;
  if (s === 'pending') return '待接单 (阶段 0/4)';
  if (s === 'cooking') return '后厨现制中 (阶段 1/4)';
  if (s === 'ready') return '待取餐 (阶段 2/4)';
  if (s === 'delivering' || s === 'rider_heading' || s === 'picked_up') return '配送在途 (阶段 3/4)';
  if (s === 'completed') return '妥投完成 (阶段 4/4)';
  if (s === 'refunded' || s === 'cancelled') return '已退款关闭';
  return o.statusText || s;
};

const severityOf = (o: HostOrder): 'error' | 'warning' | 'info' | 'neutral' => {
  if (o.refundStatus === 'pending' || o.status === 'refund_pending') return 'error';
  if ((o.rejectionCount ?? 0) > 0 || o.isEscalatedToMerchant) return 'error';
  if ((o.etaMinutes ?? 0) > 25 || o.status === 'cooking' || o.status === 'pending') return 'warning';
  if (o.status === 'completed') return 'neutral';
  return 'info';
};

const riskOf = (o: HostOrder): 'HIGH' | 'NORMAL' | 'ACTIVE' | 'WAITING' | 'CRIT' => {
  if (o.refundStatus === 'pending' || o.status === 'refund_pending') return 'CRIT';
  if ((o.rejectionCount ?? 0) > 1 || o.isEscalatedToMerchant) return 'HIGH';
  if ((o.rejectionCount ?? 0) > 0 || (o.etaMinutes ?? 0) > 25) return 'HIGH';
  if (o.status === 'cooking') return 'ACTIVE';
  if (o.status === 'pending') return 'WAITING';
  return 'NORMAL';
};

/** 六节点归类（与 MerchantContingencyHub 的过滤规则同口径） */
const channelOf = (o: HostOrder): RadarOrder['channel'] => {
  if (o.refundStatus === 'pending' || o.status === 'refund_pending') return 'refund_dispute';
  if ((o.rejectionCount ?? 0) > 0 || o.isEscalatedToMerchant || (o.status === 'ready' && !o.riderAccepted))
    return 'courier_dispatch';
  if (o.status === 'pending' || (o.stepIndex === 0 && !o.merchantAccepted)) return 'intake_timeout';
  if (o.status === 'cooking') return 'kitchen_sla';
  if (o.status === 'delivering' && ((o.anomalies && o.anomalies.length > 0) || (o.etaMinutes ?? 0) > 25))
    return 'transit_exception';
  return 'node_audit';
};

const typeOf = (o: HostOrder): { type: RadarOrder['type']; typeLabel: string; typeIcon: string } => {
  if (o.channelType === 'dine_in' || o.tableCode) return { type: 'dine_in', typeLabel: '堂食就餐', typeIcon: 'restaurant' };
  if (o.channelType === 'pickup') return { type: 'locker', typeLabel: '到车自提', typeIcon: 'all_inbox' };
  return { type: 'courier', typeLabel: '专送外卖', typeIcon: 'local_shipping' };
};

const dishesOf = (o: HostOrder): RadarOrder['dishes'] =>
  (o.items || []).map((it, i) => ({
    id: `${o.id}-dish-${i}`,
    name: it.name,
    spec: it.options || '',
    qty: it.quantity || 1,
    status: o.status === 'cooking' ? '烹制中' : o.status === 'pending' ? '待制作' : '已封装保温',
  }));

const slaOf = (o: HostOrder): { slaTitle: string; slaValue: string } => {
  if (o.refundStatus === 'pending' || o.status === 'refund_pending')
    return { slaTitle: '仲裁响应', slaValue: `逾期 ${String(Math.max(0, o.etaMinutes ?? 12)).padStart(2, '0')}m` };
  if (o.status === 'pending') return { slaTitle: '接单窗口', slaValue: `${o.etaMinutes ?? 6} min` };
  return { slaTitle: '送达 SLA', slaValue: `${o.etaMinutes ?? 12} min` };
};

export function adaptHostOrders(hostOrders: HostOrder[]): RadarOrderWithHost[] {
  return hostOrders.map((o) => {
    const t = typeOf(o);
    const isDineIn = t.type === 'dine_in';
    const isPickup = t.type === 'locker';
    const refundPending = o.refundStatus === 'pending' || o.status === 'refund_pending';
    const rejected = (o.rejectionCount ?? 0) > 0 || o.isEscalatedToMerchant;

    // 兜底动作清单（与异常退款与兜底审核的工具箱同口径）
    const actions: string[] = [];
    if (rejected || o.status === 'ready') actions.push('+加码转派 ¥3.0');
    if (!isDineIn && (o.status === 'ready' || o.status === 'cooking')) actions.push('主理人直送');
    if (!isDineIn && !isPickup) actions.push('转自提退运费');
    if (o.status === 'cooking') actions.push('烤焦重做/延误报备');
    if (o.status === 'delivering') actions.push('存证妥投归档');
    if (actions.length === 0) actions.push('联络顾客');

    const quickAlert = refundPending
      ? { icon: 'gavel', text: '退单待仲裁 · 请审慎裁决', isError: true }
      : rejected
      ? { icon: 'warning', text: `骑手已拒单 ${o.rejectionCount || 1} 次 · 二次调度中`, isError: true }
      : o.status === 'completed'
      ? { icon: 'verified', text: '全链路闭环 · 存证归档完毕', isError: false }
      : { icon: 'monitoring', text: '状态机流转正常', isError: false };

    const base: RadarOrderWithHost = {
      id: `#${o.orderNo.replace(/^#/, '')}`,
      type: t.type,
      channel: channelOf(o),
      typeLabel: t.typeLabel,
      typeIcon: t.typeIcon,
      statusBadge: stageText(o),
      statusSeverity: severityOf(o),
      slaTitle: slaOf(o).slaTitle,
      slaValue: slaOf(o).slaValue,
      slaRiskLevel: riskOf(o),
      amount: o.totalAmount,
      uid: o.userId || '—',
      customerName: o.customerName?.replace(/^先锋食客\s*[·•]?\s*/, ''),
      courierName: o.courierName,
      courierId: o.courierId,
      tableNumber: o.tableCode ? `${o.tableCode}号桌` : undefined,
      pickupCode: o.pickupCode,
      lockerSlot: o.pickupShelfCode,
      dispatchTime: o.createdTime || '--:--:--',
      quickAlert,
      dishesTotal: {
        dishCount: (o.items || []).length,
        itemCount: (o.items || []).reduce((acc, it) => acc + (it.quantity || 1), 0),
        completionText: isDineIn
          ? '后厨分灶现制'
          : isPickup
          ? `入柜 ${o.pickupShelfCode || '待入柜'}`
          : `预计 ${o.etaMinutes ?? 12} 分钟送达`,
        tagText: isDineIn ? '现制热食' : isPickup ? '已封装保温袋' : '专送铝箔温控箱',
      },
      dishes: dishesOf(o),
      destinationText: isDineIn
        ? `餐车外摆区 · ${o.tableCode ? `${o.tableCode}号桌` : 'A2号桌'} (${3}人入座)`
        : isPickup
        ? `自提点 (${o.truckName || '黑曜石 01号流动餐车'})`
        : o.deliveryAddress || '—',
      etaText: `预计 ${o.etaMinutes ?? 12} 分钟送达`,
      isEtaDelayed: (o.etaMinutes ?? 0) > 25,
      ticketLabel: o.truckName,
      notes: o.refundReason,
      actions,
      arbitrationState: refundPending ? '退单待仲裁' : o.statusText || '状态机流转中',
      timestamps: [],
      trajectory: {
        startPoint: '餐车出餐口',
        currentPoint: o.courierName ? `${o.courierName} 承运中` : '待运力接单',
        destination: o.deliveryAddress || '到车自提',
        lat: 31.2482,
        lng: 121.4721,
        stallDuration: '0m',
        speed: '0.00km/h',
        statusText: 'RTK 信标正常',
      },
      temperature: {
        containerName: '保温箱 B04',
        currentTemp: 65.3,
        targetTemp: '65°C',
        qualified: true,
        historyBars: [62, 63, 64, 65, 65],
        initialTemp: 62,
        tolerance: '±2°C',
      },
      // 接线字段
      hostOrderNo: o.orderNo || o.id,
      hostStatus: o.status,
      merchantAccepted: o.merchantAccepted,
      stepIndex: o.stepIndex,
      refundPending,
      refundReason: o.refundReason,
      refundFeedback: o.refundFeedback,
      refundAppliedAt: o.refundAppliedAt,
      rejectionCount: o.rejectionCount,
      lastRejectionReason: o.lastRejectionReason,
      isDineIn,
      isPickup,
      auditLogs: (o.auditLogs || []).map((l) => ({
        time: l.time,
        operator: l.operator,
        action: l.action,
        note: l.note,
      })),
    };
    if (rejected) {
      base.quickAlert = { icon: 'warning', text: `骑手已拒单 ${o.rejectionCount || 1} 次 · 最后事由：${o.lastRejectionReason || '超出配送半径'}`, isError: true };
    }
    return base;
  });
}
