/**
 * 真实审计事件 → 回放帧 编译器 (S2 可信数据层)
 * ---------------------------------------------------------------------------
 * 与剧本版 `generatePlaybackFramesForTable` 的分工：
 *   · 本模块：数据来源 = cctvAuditStore 的**真实事件**，时间戳为事件发生时刻，
 *     每帧 `demo = false`；无事件时返回空数组，由界面显示空态（绝不回落剧本）。
 *   · 剧本版：仅在演示模式（CCTV_DEMO_MODE）且无真实事件时使用，帧一律 `demo = true`。
 * 模拟器状态：按事件阶段给"中性态"（空购物车），**不编造**顾客端具体内容。
 */
import {
  type CctvPhase,
  type CctvPlaybackFrame,
  type CctvSimulatorState,
  formatPreciseTime,
  formatRelativeTime
} from './tablePlaybackEngine';

export interface AuditEventLike {
  id: string;
  seq: number;
  ts: string;
  tsMs: number;
  tableCode: string;
  sessionId?: string;
  eventType: string;
  phase?: CctvPhase;
  actionName: string;
  detail: string;
  actor: { role: string; id?: string; name?: string };
  evidence?: { kind: 'http' | 'print' | 'hash'; ref: string; verified: boolean };
}

/**
 * 镜面订单状态（Task 2：手机镜面接真实数据）
 * 由调用方从真实订单/桌位数据构建；模拟器镜面将按此渲染顾客端画面。
 */
export interface AuditMirrorOrderState {
  /** 本单菜品（真实订单项） */
  items?: Array<{
    id?: string;
    name: string;
    price: number;
    quantity: number;
    options?: string;
    imageUrl?: string;
    serveStatus?: 'preparing' | 'cooking' | 'ready_to_serve' | 'served' | 'urged';
    prepProgress?: number;
  }>;
  /** 本单总额（元） */
  totalAmount?: number;
}

const PHASE_META: Record<CctvPhase, { label: string; color: CctvPlaybackFrame['phaseColor'] }> = {
  discovery: { label: '探索导购段', color: 'blue' },
  selection: { label: '选配定制段', color: 'purple' },
  cart: { label: '购物车筹备段', color: 'cyan' },
  checkout: { label: '收银决策段', color: 'amber' },
  fulfillment: { label: '支付履约段', color: 'emerald' },
  kitchen: { label: '后厨出餐段', color: 'orange' },
  anomaly: { label: '异常预警段', color: 'rose' }
};

const SCREEN_BY_PHASE: Record<CctvPhase, CctvSimulatorState['screen']> = {
  discovery: 'browsing',
  selection: 'dish_modal',
  cart: 'cart_drawer',
  checkout: 'checkout',
  fulfillment: 'payment_success',
  kitchen: 'kitchen_cooking',
  anomaly: 'serving_progress'
};

const ACTOR_ROLE_MAP: Record<string, CctvPlaybackFrame['operatorRole']> = {
  owner: 'owner',
  member: 'member',
  customer: 'member',
  manager: 'server',
  cashier: 'server',
  grill_chef: 'chef',
  barista: 'chef',
  rider: 'system',
  system: 'system'
};

/** 由真实订单状态构建镜面模拟器状态（有真实菜品/总额则如实渲染；否则中性态） */
function buildMirrorState(
  phase: CctvPhase,
  tableCode: string,
  orderState?: AuditMirrorOrderState
): CctvSimulatorState {
  const items = orderState?.items || [];
  const cartItems = items.map((it, i) => ({
    id: it.id || `item-${i}`,
    name: it.name,
    price: it.price,
    quantity: it.quantity,
    options: it.options
  }));
  const cartCount = cartItems.reduce((s, it) => s + it.quantity, 0);
  const cartTotal = orderState?.totalAmount ?? cartItems.reduce((s, it) => s + it.price * it.quantity, 0);
  const servedDishNames = items
    .filter((it) => it.serveStatus === 'served' || it.serveStatus === 'ready_to_serve')
    .map((it) => it.name);

  const screen = SCREEN_BY_PHASE[phase];
  const paymentStatus: CctvSimulatorState['paymentStatus'] =
    phase === 'fulfillment' || phase === 'kitchen' ? 'paid' : phase === 'checkout' ? 'paying' : 'unpaid';

  // 后厨进度：优先取真实菜品 prepareProgress 均值；无则按阶段给中性值
  const progresses = items.map((it) => it.prepProgress).filter((v): v is number => typeof v === 'number');
  const kitchenProgress = progresses.length
    ? Math.round(progresses.reduce((s, v) => s + v, 0) / progresses.length)
    : phase === 'kitchen' ? 50 : phase === 'fulfillment' ? 100 : 0;

  const selectedDish = items.length
    ? { name: items[0].name, price: items[0].price, image: items[0].imageUrl }
    : undefined;

  return {
    screen,
    categoryActive: '',
    selectedDish: screen === 'dish_modal' ? selectedDish : undefined,
    cartItems,
    cartCount,
    cartTotal,
    orderNo: '',
    tableCode,
    diningMode: 'dine_in',
    paymentStatus,
    kitchenProgress,
    servedDishNames
  };
}

/** 把真实审计事件编译为回放帧（按 seq 升序；view_audit 是元留痕，不进回放时间轴） */
export function buildFramesFromAuditEvents(
  events: AuditEventLike[],
  tableCode: string,
  /** Task 2：真实订单状态 → 镜面画面（有则喂入，无则中性态） */
  orderState?: AuditMirrorOrderState
): CctvPlaybackFrame[] {
  const sorted = [...events]
    .filter((e) => e.eventType !== 'view_audit')
    .sort((a, b) => a.seq - b.seq);
  const firstMs = sorted.length > 0 ? sorted[0].tsMs : Date.now();

  return sorted.map((e, idx) => {
    const phase: CctvPhase = e.phase || 'discovery';
    const meta = PHASE_META[phase];
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const deltaMs = prev ? Math.max(0, e.tsMs - prev.tsMs) : 0;
    const relativeSeconds = Math.max(0, Math.round((e.tsMs - firstMs) / 1000));
    const role = ACTOR_ROLE_MAP[e.actor?.role || 'system'] || 'server';

    const frame: CctvPlaybackFrame = {
      id: `frame-${e.id}`,
      frameIndex: idx,
      totalFrames: sorted.length,
      timestamp: e.tsMs,
      timeStr: formatPreciseTime(e.tsMs),
      relativeSeconds,
      relativeFormatted: formatRelativeTime(relativeSeconds),
      deltaMs,
      deltaFormatted: idx === 0 ? '+0.0s' : `+${(deltaMs / 1000).toFixed(1)}s`,
      phase,
      phaseLabel: meta.label,
      phaseColor: meta.color,
      actionName: e.actionName,
      actionSummary: e.detail,
      operator: e.actor?.name || e.actor?.role || '未记录',
      operatorRole: role,
      details: `${e.eventType} · 事件序号 #${e.seq}${e.sessionId ? ` · 会话 ${e.sessionId}` : ''}`,
      isHesitation: false,
      isKeyframe: false,
      // Task 2：镜面状态来自真实订单数据（有则用真实菜品/总额/支付状态；无则中性态）
      simulatorState: buildMirrorState(phase, tableCode, orderState),
      // 真实事件帧：demo 恒为 false；存证徽章仅在带可验证证据时出现
      demo: false,
      auditBadgeText: e.evidence?.verified ? e.evidence.ref : undefined,
      riskSeverity: phase === 'anomaly' ? 'medium' : undefined,
      // 2026-10-04 修正：原判定只看 eventType，导致**被拒绝/超时**的授权请求
      // 也会打上「店员远程镜像代点 · 食客已授权确认」绿徽标（而 denied 段是
      // anomaly 异常预警段，语义自相矛盾）。现要求事件语义确实为「同意」。
      isAssistedByMerchant:
        e.eventType === 'TABLE_LINK_SETTLED' && !/拒绝|超时|expired|denied|terminated/i.test(e.detail || ''),
      actorIp: undefined,
      batchId: 'main',
      batchLabel: '真实事件流'
    };
    return frame;
  });
}
