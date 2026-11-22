/**
 * 动作级授权守卫（Action Guard）
 *
 * 背景：原有的 canAccessMerchantTab 只挡「能不能进这个页面」，挡不住「进了页面后能不能执行敏感动作」。
 * 页面级门禁 + 动作级门禁 = 双闸：即使绕过 UI 直接调用 handler，也会在函数体第一行被拦下。
 *
 * 使用方式（在敏感 handler 的第一行）：
 *   const guard = guardAction({
 *     action: 'order:refund',
 *     session: merchantSession,
 *     label: '整单退款/作废',
 *     target: orderId,
 *     onDenied: (msg) => showToast(msg)
 *   });
 *   if (!guard.allowed) return;
 */
import { checkStaffPermission, recordSecurityAuditLog } from './rbacEngine';
import type { PermissionCode } from './rbacEngine';
import type { MerchantSession } from './staffAndRiderAuthEngine';

export interface ActionGuardOptions {
  /** 动作所需的权限码，语义见 rbacEngine 的 PermissionCode */
  action: PermissionCode;
  /** 当前商家员工会话；null / undefined 视为未登录，一律拒绝 */
  session: MerchantSession | null | undefined;
  /** 动作的中文名，用于提示与审计，如「整单退款」 */
  label: string;
  /** 可选：动作对象的标识，如订单号 / 桌号 / 菜品 id */
  target?: string;
  /** 可选：被拒绝时的回调（一般传 showToast） */
  onDenied?: (msg: string) => void;
}

export interface ActionGuardResult {
  allowed: boolean;
  reason?: string;
}

/**
 * 校验当前会话是否可以执行指定敏感动作。
 * 通过则静默返回；不通过则提示 + 写安全审计，并且绝不因审计失败而抛错阻断业务。
 */
export function guardAction(opts: ActionGuardOptions): ActionGuardResult {
  const { action, session, label, target, onDenied } = opts;

  const check = checkStaffPermission(session, action);
  if (check.allowed) {
    return { allowed: true };
  }

  const reason = check.reason || '当前账号无权执行该敏感动作。';
  const msg = `「${label}」需要更高权限，当前账号无权执行。${reason}`;

  // 1. 提示（回调自身抛错也不能影响后续审计与返回值）
  if (onDenied) {
    try {
      onDenied(msg);
    } catch (err) {
      console.warn('[ActionGuard] onDenied 回调异常:', err);
    }
  }

  // 2. 安全审计：动作=action_denied，记录动作名、对象、当前角色与拒绝原因
  try {
    const operator = session?.name || '未登录账号';
    const roleLabel = session?.roleTitle || session?.role || '未登录';
    recordSecurityAuditLog({
      action: 'action_denied',
      operator,
      target: target || label,
      status: 'denied',
      details: `动作守卫拦截：${label}${target ? `（对象：${target}）` : ''}；当前角色：${roleLabel}；原因：${reason}`
    });
  } catch (err) {
    // 审计失败绝不能阻断业务
    console.warn('[ActionGuard] 安全审计写入失败（已忽略）:', err);
  }

  return { allowed: false, reason };
}
