/**
 * hostOrderAdapter —— 主工程契约 → URBAN RADAR 出餐履约中枢契约 的映射器
 * ============================================================================
 * 为什么需要：中枢（tc1xiaoxi）是独立设计的工业副本，自带 Order 契约
 * （channel: '堂食'|'专送'|'保温格'；status: pending|cooking|delivery|completed；
 * fsmStatus: 21 态工况文案；dishes/stepper/drawerActions 等）。
 * 直接用宿主数据会因字段名/枚举值不同而全线类型错配或渲染成 undefined，
 * 故在此做**显式字段映射**（而非 any 强转）。
 *
 * 注意：本适配器只做「数据流入」映射。中枢内部动作（划齐/打印/对讲/状态机流转）
 * 全部走本地 useState，属源码原生形态（移植审计档·动作出口未回写宿主），
 * 由入口把宿主回调接到卡片点击/详情/返回/Toast 双通道，详见 WeChatMessageSessionsView。
 */
import type { Order as HostOrder } from '../../../types';
import type {
  Order,
  StateMachineStatus,
  DishItem,
  StepperStep,
  DrawerAction,
} from './utils/order-pipeline';

/* ------------------------------------------------------------------ *
 * 状态枚举全覆盖：宿主 15 态 → 中枢 StateMachineStatus（21 态文案）
 * 语义就近映射；无法精确对应的给保守兜底并在回报中列出。
 * ------------------------------------------------------------------ */
/** 工况映射：宿主 15 态 → 源版 21 态文案。
 *  在「状态码直映」基础上，用宿主**真实**字段做细粒度派生（不虚构语义）：
 *  · 堂食单已部分 served → 「堂食陆续出餐上桌中」（短标签 '上桌中'）
 *  · cooking 且菜品档口含炙烤类 → 「后厨炙烤中」（'炙烤中'）
 *  · ready：保温格渠道 → 「已备齐」；堂食/专送 → 「待出炉」
 *  · completed：堂食 → 「制作完成·已结单」；其余 → 「已妥投交付·工单归档结清」 */
function mapFsmStatus(o: HostOrder): StateMachineStatus {
  const status = o.status;
  const channel = mapChannel(o);
  const items = o.items || [];
  const anyServed = items.some((it) => it.serveStatus === 'served');
  const grillStation = items.some((it) => /烤|炙|grill/i.test(String(it.station || '')));
  switch (status) {
    // 制作链路
    case 'pending': return '后厨现制中';
    case 'cooking':
      if (channel === '堂食' && anyServed) return '堂食陆续出餐上桌中';
      return grillStation ? '后厨炙烤中' : '后厨现制中';
    case 'ready': return channel === '保温格' ? '已备齐' : '待出炉';
    // 配送链路
    case 'rider_heading': return '骑手正在赶往商家';
    case 'waiting_pickup': return '已备齐';
    case 'picked_up': return '专线骑手配送中';
    case 'delivering': return '专线骑手配送中';
    case 'rider_rejected': return '骑手已拒单·智能转派中';
    case 'reassigning_rider': return '骑手已拒单·智能转派中';
    // 终态
    case 'completed': return channel === '堂食' ? '制作完成·已结单' : '已妥投交付·工单归档结清';
    // 异常
    case 'cancel_requested': return '客户申请终止订单';
    case 'refund_pending': return '客户申请终止订单';
    case 'merchant_rejected': return '商家已拒单·已退款';
    case 'refunded': return '已全额退款取消';
    case 'cancelled': return '已全额退款取消';
    default: return '后厨现制中';
  }
}

/* 宿主状态 → 中枢粗粒度 phase（供 filterOrders 与进度环使用） */
function mapPhase(status: HostOrder['status']): Order['status'] {
  switch (status) {
    case 'pending': return 'pending';
    case 'cooking': return 'cooking';
    case 'ready': return 'cooking';
    case 'waiting_pickup': return 'cooking';
    case 'rider_heading': return 'delivery';
    case 'picked_up': return 'delivery';
    case 'delivering': return 'delivery';
    case 'reassigning_rider': return 'delivery';
    case 'rider_rejected': return 'delivery';
    case 'completed': return 'completed';
    case 'cancel_requested': return 'pending';
    case 'refund_pending': return 'pending';
    case 'merchant_rejected': return 'completed';
    case 'refunded': return 'completed';
    case 'cancelled': return 'pending';
    default: return 'pending';
  }
}

function mapChannel(o: HostOrder): Order['channel'] {
  const ch = o.channelType ?? o.channel;
  if (ch === 'dine_in') return '堂食';
  if (ch === 'pickup') return '保温格';
  return '专送'; // delivery / 缺省 → 专送
}

const CHANNEL_LABEL: Record<Order['channel'], string> = {
  堂食: '堂食外摆',
  专送: '专线专送',
  保温格: '智能保温格取餐',
};

/** 富语义渠道短串（对齐源码 mock 风格：'A区·T-09' / '自提·#C-04格' / '专送·骑手#038'）。
 *  输入：宿主真实字段 —— tableCode / pickupShelfCode / courierName（缺失时回退通用标签）。 */
function richChannelLabel(o: HostOrder, channel: Order['channel']): string {
  if (channel === '堂食') return o.tableCode ? `堂食·${o.tableCode}` : CHANNEL_LABEL['堂食'];
  if (channel === '保温格') {
    // 宿主 pickupShelfCode 可能自带「格」后缀（如「02号智能恒温保温格」）→ 先剥尾再拼，避免「格格」
    const shelf = String(o.pickupShelfCode || '').replace(/格$/, '') || 'C-04';
    return `自提·#${shelf}格`;
  }
  const riderNo = String(o.courierName || '').match(/\d{2,4}/)?.[0];
  return riderNo ? `专送·骑手#${riderNo}` : CHANNEL_LABEL['专送'];
}

function fmtTime(t?: string): string {
  if (!t) return '—';
  const m = t.match(/(\d{1,2}):(\d{2})/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return t.slice(0, 5);
}

function mapItems(o: HostOrder): DishItem[] {
  if (!o.items || o.items.length === 0) return [];
  return o.items.map((it, idx) => {
    const serve = it.serveStatus;
    let statusType: DishItem['statusType'] = 'cooking';
    let statusText = '制作中';
    if (serve === 'served') {
      statusType = 'done';
      statusText = '已上桌';
    } else if (serve === 'ready_to_serve') {
      statusType = 'done';
      statusText = '待上桌';
    } else if (serve === 'urged') {
      statusType = 'alert';
      statusText = '催菜中';
    } else if (serve === 'cooking' || serve === 'preparing') {
      statusType = 'cooking';
      statusText = '制作中';
    }
    return {
      id: `${o.orderNo || o.id}-dish-${idx}`,
      name: it.name,
      // 档3 接线：宿主侧批注（localStorage `obsidian_pipeline_order_notes`）追加到首菜品 spec（对齐源包行为）
      spec: `${it.options || it.variantName || ''}${idx === 0 && readOrderNote(o) ? ` · [注: ${readOrderNote(o)}]` : ''}`,
      statusText,
      statusType,
      iconType: statusType === 'done' ? 'check' : 'pulse',
    };
  });
}

function mapStepper(o: HostOrder): StepperStep[] {
  const isDelivery = (o.channelType ?? o.channel) === 'delivery';
  const step3Label = isDelivery ? '配送' : '出餐';
  const steps: string[] = ['接单', '制作', step3Label, '妥投'];

  let currentIdx = 0;
  const s = o.status;
  if (['cooking', 'ready', 'waiting_pickup'].includes(s)) currentIdx = 1;
  else if (['rider_heading', 'picked_up', 'delivering', 'reassigning_rider', 'rider_rejected'].includes(s)) currentIdx = 2;
  else if (s === 'completed') currentIdx = 3;

  return steps.map((label, i) => ({
    label,
    status: i < currentIdx ? 'done' : i === currentIdx ? 'current' : 'pending',
    extra: undefined,
  }));
}

/** 履约进度环 / 右侧小字：严格对齐源码字段规范。
 *  源码 mock 中 label 仅两类短串：配送型 `percent + '70%'`、显式短分数 `'1/2'`；
 *  其余**不给 label** —— 环内自动回退 `current/total`（如 '0/3'，28px 环可容），
 *  右侧小字回退 `channelLabel`（完成态回退 '闭环'）。
 *  注意：percent 只在配送链路给值，否则环色会误转蓝（源码厨房态为琥珀/超时深蓝）。 */
function mapProgressRatio(o: HostOrder) {
  const items = o.items || [];
  const total = items.length || 1;
  const done = items.filter((it) => it.serveStatus === 'served').length;
  const percent = Math.round((done / total) * 100);
  const isCompleted = o.status === 'completed';
  const isInTransit = ['rider_heading', 'picked_up', 'delivering', 'reassigning_rider', 'rider_rejected'].includes(
    String(o.status)
  );
  return {
    current: done,
    total,
    label: isInTransit ? `${percent}%` : undefined,
    percent: isInTransit ? percent : undefined,
    isCheckmark: isCompleted,
  };
}

const ANOMALY_STATUSES: HostOrder['status'][] = [
  'cancel_requested',
  'refund_pending',
  'merchant_rejected',
  'refunded',
  'cancelled',
  'rider_rejected',
];

export function mapHostOrderToPipelineOrder(o: HostOrder, truckImg?: Map<string, string>, dishImg?: Map<string, string>): Order {
  const channel = mapChannel(o);
  const fsmStatus = mapFsmStatus(o);
  const status = mapPhase(o.status);
  const isAnomaly = ANOMALY_STATUSES.includes(o.status);

  const detailActions: DrawerAction[] = [
    { label: '联系后厨', icon: 'ptt', actionType: 'ptt' },
    { label: '对讲车长', icon: 'ptt', actionType: 'ptt' },
  ];

  return {
    id: o.orderNo || o.id || `HOST-${o.id ?? ''}`,
    truckName: o.truckName || o.truckId || '本店餐车',
    fsmStatus,
    channel,
    channelLabel: richChannelLabel(o, channel),
    time: fmtTime(o.createdTime),
    price: Number(o.totalAmount ?? 0),
    // 卡片头像图链：订单首个菜品图 → 宿主菜品图（按菜名匹配）→ 宿主餐车图（入口经 allTrucks 注入）→ 包内兜底图
    image:
      o.items?.[0]?.imageUrl ||
      (o.items?.[0]?.name ? dishImg?.get(String(o.items[0].name)) : undefined) ||
      (o.truckId ? truckImg?.get(String(o.truckId)) : undefined) ||
      '/img/bf4fc9373ec6.webp',
    status,
    isOvertime: false, // 宿主无直接超时字段，保守置否（视觉脉冲由中枢内脉冲逻辑驱动）
    progressRatio: mapProgressRatio(o),
    stepper: mapStepper(o),
    dishes: mapItems(o),
    detailDrawer: {
      info1: `${richChannelLabel(o, channel)} · ${o.truckName || o.truckId || '本店餐车'}`,
      info2:
        channel === '专送' && o.deliveryAddress
          ? o.deliveryAddress
          : `顾客 ${o.customerName || o.userPhone || '—'}`,
      actions: detailActions,
    },
    hasRedAnchor: isAnomaly,
  };
}

/* ----------------------------------------------------------------------------
 * 档1/档3 接线助手（2026-10-16）：中枢 → 宿主 的回写映射与本地持久化
 * -------------------------------------------------------------------------- */

/** 中枢 21 态工况 → 宿主 15 态状态码（就近映射；宿主粒度更粗，
 *  回写后由宿主回流再映射为中枢文案，可能与本选择不同——属预期的粗粒度下界） */
export function pipelineStatusToHostStatus(s: StateMachineStatus): HostOrder['status'] {
  switch (s) {
    // 终态家族
    case '制作完成·已结单':
    case '已妥投交付·工单归档结清':
    case '已安全妥投':
    case '已由商家核验拍照妥投存证':
      return 'completed';
    // 配送链路
    case '专线骑手配送中':
      return 'delivering';
    case '骑手正在赶往商家':
      return 'rider_heading';
    case '骑手已拒单·智能转派中':
      return 'reassigning_rider';
    // 备齐/待出炉 → 宿主 ready
    case '已备齐':
    case '待出炉':
      return 'ready';
    // 制作家族 → cooking
    case '后厨现制中':
    case '后厨炙烤中':
    case '已出餐':
    case '已出杯':
    case '堂食陆续出餐上桌中':
    case '后厨现制中(退款已驳回)':
      return 'cooking';
    // 异常家族
    case '客户申请终止订单':
      return 'cancel_requested';
    case '商家已拒单·已退款':
      return 'merchant_rejected';
    case '已全额退款取消':
      return 'refunded';
    default:
      return 'cooking';
  }
}

/** 中枢菜品 → 宿主菜品回写载荷。
 *  宿主 handleSyncTableOrderItems 按 (dishId || name) 匹配且仅同步 serveStatus/prepProgress/serveTime，
 *  故只需 name 保真 + serveStatus；quantity/price 为占位值（不会写入宿主体）。 */
export function pipelineItemsToHostDishItems(
  order: Order,
  allServed: boolean
): { name: string; quantity: number; price: number; serveStatus: 'preparing' | 'served' }[] {
  return (order.dishes || []).map((d) => ({
    name: d.name,
    quantity: 1,
    price: 0,
    serveStatus: allServed || d.statusType === 'done' ? 'served' : 'preparing',
  }));
}

/* ----------------------------------------------------------------------------
 * 档3 接线：批注本地持久化（宿主 Order 无批注字段 → 落 localStorage）
 * 键：obsidian_pipeline_order_notes = { [orderId]: note }；适配器回流时追加到首菜品 spec
 * -------------------------------------------------------------------------- */
const ORDER_NOTES_KEY = 'obsidian_pipeline_order_notes';

export function readAllOrderNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ORDER_NOTES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function readOrderNote(o: HostOrder): string {
  const key = String(o.orderNo || o.id || '');
  return key ? readAllOrderNotes()[key] || '' : '';
}

export function saveOrderNote(orderId: string, note: string): void {
  try {
    const all = readAllOrderNotes();
    if (note) all[orderId] = note;
    else delete all[orderId];
    localStorage.setItem(ORDER_NOTES_KEY, JSON.stringify(all));
  } catch {
    /* 静默降级：localStorage 不可用时仅本次会话展示 */
  }
}
