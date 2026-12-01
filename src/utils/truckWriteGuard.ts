/**
 * 餐车数据写路径守卫 (Truck Write Guard) — 2026-12-01 越权审计 V4
 * ----------------------------------------------------------------------------
 * 入口页商家配置域（entryConfig / poster / location / layout / theme ...）统一写鉴权：
 *  - 未登录商家会话 → 拒写；
 *  - scope==='all'（总部）或 truckId==='*' → 可写任意车；
 *  - scope==='store' → 仅可写 session.truckId 归属车；
 * 拒写走 SecurityAuditLog 留痕（action_denied / denied），防越权可追溯。
 * 注意：读路径不受此守卫限制（食客端只读）。
 */
import { getMerchantSession } from './staffAndRiderAuthEngine';
import { recordSecurityAuditLog, type SecurityAuditEvent } from './rbacEngine';

export interface TruckWriteGate {
  allowed: boolean;
  reason: string;
}

/** 渲染期/执行期通用判定：当前商家会话是否有权写指定餐车数据 */
export function canWriteTruck(truckId: string): TruckWriteGate {
  const s = getMerchantSession();
  if (!s || !s.isLoggedIn) return { allowed: false, reason: '未登录商家会话' };
  if (s.scope === 'all' || s.truckId === '*') return { allowed: true, reason: '' };
  if (s.truckId && s.truckId === truckId) return { allowed: true, reason: '' };
  return { allowed: false, reason: `门店会话(${s.truckId || '-'})无餐车 ${truckId} 写权限` };
}

/** 拒写审计留痕（失败不阻断主流程） */
function auditDenied(truckId: string, reason: string, actionLabel: string): void {
  try {
    const auditEvent: Omit<SecurityAuditEvent, 'id' | 'timestamp'> = {
      action: 'action_denied',
      operator: getMerchantSession()?.name || '-',
      target: `truck:${truckId}`,
      status: 'denied',
      details: `[${actionLabel}] ${reason}`
    };
    recordSecurityAuditLog(auditEvent);
  } catch { /* 审计失败不影响拒写语义 */ }
}

/** 执行期断言：无权限时抛错（供必须中断的写路径使用） */
export function assertTruckWrite(truckId: string, actionLabel = '餐车数据写入'): void {
  const gate = canWriteTruck(truckId);
  if (gate.allowed) return;
  auditDenied(truckId, gate.reason, actionLabel);
  throw new Error(`[TruckWriteGuard] ${gate.reason}`);
}

/** 静默版：有权限返回 true；无权限审计留痕 + console.warn 后返回 false（供 UI 容错路径使用） */
export function guardTruckWrite(truckId: string, actionLabel = '餐车数据写入'): boolean {
  const gate = canWriteTruck(truckId);
  if (gate.allowed) return true;
  auditDenied(truckId, gate.reason, actionLabel);
  console.warn(`[TruckWriteGuard] 拒绝写入 ${truckId}: ${gate.reason}`);
  return false;
}
