/**
 * CCTV 审计采集器 (CCTV Audit Collector) — S2 可信数据层
 * ---------------------------------------------------------------------------
 * 职责：把项目**真实发生**的实时事件（reactiveSyncBus 的 28 处 publish 点）翻译为
 * 审计条目写入 cctvAuditStore；并为人工作业（打开/切换/导出/校验）留下元审计留痕。
 *
 * 覆盖事件（与 bus 的 ReactivePayloadMap 一一对应）：
 *   TABLE_SESSION_MUTATED     开台 / 成员增减 / 权限变更 / 关台
 *   TABLE_LINK_REQUEST        远程协助授权请求
 *   TABLE_LINK_SETTLED        协助授权结果（同意/拒绝/超时）
 *   ORDER_STATUS_MUTATED      订单状态流转（备餐/出品/完成/退单）
 *   KDS_DISH_FINISHED         后厨出品
 *   DISH_PRICE_CHANGED        菜品改价/沽清
 *   SENTINEL_POLICY_TRIGGERED 风控策略触发
 *
 * 原则：只记录、不编造 —— 事件载荷里没有的字段一律不臆造（如 actorIp 缺失即留空）；
 *       若某事件不含 tableCode，则跳过（无法归桌的无归属事件不进审计流）。
 */
import { reactiveSyncBus } from './reactiveSyncBus';
import { appendAuditEntry, type CctvAuditActor, type CctvAuditInput } from './cctvAuditStore';
import { getMerchantSession } from './staffAndRiderAuthEngine';
import type { CctvPhase } from './tablePlaybackEngine';

/** 当前商家端操作者（用于把"谁做的"记进审计；未登录则为 system） */
export function currentActor(): CctvAuditActor {
  try {
    const s = getMerchantSession();
    if (s && s.isLoggedIn) {
      return { role: s.role, id: s.staffNo || s.staffId, name: s.name || s.roleTitle };
    }
  } catch { /* ignore */ }
  return { role: 'system', name: '未登录会话' };
}

/** 脱敏手机号（审计展示用）：仅保留后 4 位 */
export function maskPhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return undefined;
  return `****${digits.slice(-4)}`;
}

const ORDER_PHASE: Record<string, CctvPhase> = {
  pending: 'checkout',
  accepted: 'kitchen',
  preparing: 'kitchen',
  cooking: 'kitchen',
  ready: 'kitchen',
  delivering: 'fulfillment',
  completed: 'fulfillment',
  cancelled: 'anomaly',
  refund_pending: 'anomaly',
  refunded: 'anomaly'
};

const SESSION_ACTION: Record<string, { phase: CctvPhase; action: string }> = {
  opened: { phase: 'discovery', action: '扫码开台' },
  participant_joined: { phase: 'discovery', action: '同桌成员加入' },
  participant_removed: { phase: 'discovery', action: '同桌成员移除' },
  authority_changed: { phase: 'discovery', action: '点餐权限变更' },
  owner_transferred: { phase: 'discovery', action: '桌主转移' },
  closed: { phase: 'fulfillment', action: '会话关闭（翻台）' }
};

let started = false;

/** 启动采集（幂等：多次调用只订阅一次） */
export function ensureCctvAuditCollector(): void {
  if (started) return;
  started = true;

  const write = (input: CctvAuditInput) => { appendAuditEntry(input); };

  reactiveSyncBus.subscribe('TABLE_SESSION_MUTATED', (p) => {
    if (!p?.tableCode) return;
    const meta = SESSION_ACTION[p.change] || { phase: 'discovery' as CctvPhase, action: `会话变更（${p.change}）` };
    write({
      tableCode: p.tableCode,
      sessionId: p.sessionId,
      eventType: 'TABLE_SESSION_MUTATED',
      phase: meta.phase,
      actionName: meta.action,
      detail: `会话 ${p.sessionId} · 变更类型 ${p.change}`,
      actor: p.actorId ? { role: 'customer', id: p.actorId } : currentActor(),
      source: 'sync_bus',
      ts: p.at,
      tsMs: p.at ? Date.parse(p.at) : undefined
    });
  });

  reactiveSyncBus.subscribe('TABLE_LINK_REQUEST', (p) => {
    if (!p?.tableCode) return;
    write({
      tableCode: p.tableCode,
      sessionId: p.sessionId,
      eventType: 'TABLE_LINK_REQUEST',
      phase: 'selection',
      actionName: '发起远程协助授权请求',
      detail: `请求方 ${p.requesterName || p.requesterMaskedId || p.requesterId} · 目标端 ${(p.targets || []).length} 个`,
      actor: currentActor(),
      source: 'sync_bus'
    });
  });

  reactiveSyncBus.subscribe('TABLE_LINK_SETTLED', (p) => {
    if (!p?.tableCode) return;
    // 2026-10-04 修正文案：超时/终止与「拒绝」是不同事实，不可混用
    // （实测 65s 熔断后此处曾显示「协助授权被拒绝」）
    const label =
      p.status === 'granted' ? '协助授权已同意'
      : p.status === 'denied' ? '协助授权被拒绝'
      : p.status === 'expired' ? '协助授权超时未响应'
      : `协助授权${p.status}`;
    write({
      tableCode: p.tableCode,
      sessionId: p.sessionId,
      eventType: 'TABLE_LINK_SETTLED',
      phase: p.status === 'granted' ? 'selection' : 'anomaly',
      actionName: label,
      detail: `处理人 ${p.resolvedByName || p.resolvedByMasked || p.resolvedBy || '未记录'}`,
      actor: currentActor(),
      source: 'sync_bus',
      ts: p.at,
      tsMs: p.at ? Date.parse(p.at) : undefined
    });
  });

  reactiveSyncBus.subscribe('ORDER_STATUS_MUTATED', (p) => {
    // 订单事件按 orderId 归集；无 tableCode 时以订单号作为归属键（仍可审计，UI 侧按桌过滤时不显示）
    if (!p?.orderId) return;
    write({
      tableCode: 'ORDER',
      eventType: 'ORDER_STATUS_MUTATED',
      phase: ORDER_PHASE[p.newStatus] || 'checkout',
      actionName: `订单状态 ${p.oldStatus} → ${p.newStatus}`,
      detail: `订单 ${p.orderId}`,
      actor: currentActor(),
      source: 'sync_bus',
      ts: p.updatedAt,
      tsMs: p.updatedAt ? Date.parse(p.updatedAt) : undefined
    });
  });

  reactiveSyncBus.subscribe('KDS_DISH_FINISHED', (p) => {
    if (!p?.orderId) return;
    write({
      tableCode: 'ORDER',
      eventType: 'KDS_DISH_FINISHED',
      phase: 'kitchen',
      actionName: '后厨出品',
      detail: `${p.dishName} · 工位 ${p.station}`,
      actor: { role: p.station === 'grill' ? 'grill_chef' : 'barista', name: p.station === 'grill' ? '炭火工位' : '咖啡工位' },
      source: 'sync_bus',
      ts: p.finishedAt,
      tsMs: p.finishedAt ? Date.parse(p.finishedAt) : undefined
    });
  });

  reactiveSyncBus.subscribe('DISH_PRICE_CHANGED', (p) => {
    if (!p?.dishId) return;
    write({
      tableCode: 'MENU',
      eventType: 'DISH_PRICE_CHANGED',
      phase: p.isSoldOut ? 'anomaly' : 'discovery',
      actionName: p.isSoldOut ? '菜品沽清' : '菜品改价',
      detail: `${p.dishId}${p.newPrice != null ? ` → ¥${p.newPrice}` : ''}`,
      actor: { role: 'manager', name: p.operator || '未记录' },
      source: 'sync_bus'
    });
  });

  reactiveSyncBus.subscribe('SENTINEL_POLICY_TRIGGERED', (p) => {
    if (!p?.policyId) return;
    write({
      tableCode: 'SYSTEM',
      eventType: 'SENTINEL_POLICY_TRIGGERED',
      phase: 'anomaly',
      actionName: `风控策略触发：${p.title}`,
      detail: `${p.level} · 已执行动作 ${p.actionApplied}`,
      actor: { role: 'system', name: '自动化哨兵' },
      source: 'system'
    });
  });
}

/** 元审计：记录"谁查看了/导出了审计"（审计系统自身的操作留痕） */
export type CctvAuditOp = 'open' | 'close' | 'switch_table' | 'export' | 'verify';

export function recordCctvOp(op: CctvAuditOp, tableCode: string, detail?: string): void {
  const labels: Record<CctvAuditOp, string> = {
    open: '打开监控台',
    close: '关闭监控台',
    switch_table: '切换监视桌台',
    export: '导出审计记录',
    verify: '校验审计链完整性'
  };
  appendAuditEntry({
    tableCode,
    eventType: 'view_audit',
    phase: 'anomaly',
    actionName: labels[op],
    detail: detail || `操作者 ${currentActor().name || '未记录'}`,
    actor: currentActor(),
    source: 'ui'
  });
}
