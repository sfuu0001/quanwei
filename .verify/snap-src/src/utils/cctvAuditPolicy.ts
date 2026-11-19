/**
 * CCTV 审计权限策略 (S3 权限与元审计)
 * ---------------------------------------------------------------------------
 * 权限矩阵（按最小权限原则）：
 *   manager / admin   → 查看 + 导出 + 演示模式 + 全桌范围
 *   cashier           → 查看（本班次桌台）+ 不可导出 + 不可演示
 *   grill_chef/barista→ 仅后厨工序段（kitchen）可见，其余阶段折叠
 *   rider             → 禁止进入
 * 注意：本轮上线为 **dry-run 友好**（拦截提示 + 记录），不阻断既有业务流程。
 */
import { getMerchantSession } from './staffAndRiderAuthEngine';
import type { CctvPhase } from './tablePlaybackEngine';

export type CctvAuditRole = 'manager' | 'cashier' | 'grill_chef' | 'barista' | 'rider' | 'admin' | 'system';

export interface CctvAuditPermission {
  canView: boolean;
  canExport: boolean;
  canUseDemo: boolean;
  /** 可见工序阶段（null = 全部） */
  visiblePhases: CctvPhase[] | null;
  /** 是否仅限本班次（按 staffNo 归属） */
  ownShiftOnly: boolean;
  reason?: string;
}

const POLICY: Record<CctvAuditRole, CctvAuditPermission> = {
  manager: { canView: true, canExport: true, canUseDemo: true, visiblePhases: null, ownShiftOnly: false },
  admin: { canView: true, canExport: true, canUseDemo: true, visiblePhases: null, ownShiftOnly: false },
  system: { canView: true, canExport: false, canUseDemo: false, visiblePhases: null, ownShiftOnly: false },
  cashier: {
    canView: true,
    canExport: false,
    canUseDemo: false,
    visiblePhases: null,
    ownShiftOnly: true,
    reason: '收银员仅可查看本班次桌台，且不可导出审计记录'
  },
  grill_chef: {
    canView: true,
    canExport: false,
    canUseDemo: false,
    visiblePhases: ['kitchen', 'anomaly'],
    ownShiftOnly: false,
    reason: '后厨岗位仅可查看后厨出餐段与异常预警段'
  },
  barista: {
    canView: true,
    canExport: false,
    canUseDemo: false,
    visiblePhases: ['kitchen', 'anomaly'],
    ownShiftOnly: false,
    reason: '后厨岗位仅可查看后厨出餐段与异常预警段'
  },
  rider: {
    canView: false,
    canExport: false,
    canUseDemo: false,
    visiblePhases: [],
    ownShiftOnly: false,
    reason: '骑手岗位无权访问桌台行为审计（含顾客行为轨迹）'
  }
};

/** 当前会话对应的权限（未登录按最小权限处理） */
export function currentCctvPermission(): CctvAuditPermission {
  try {
    const s = getMerchantSession();
    if (s && s.isLoggedIn && s.role) {
      return POLICY[s.role as CctvAuditRole] || POLICY.cashier;
    }
  } catch { /* ignore */ }
  return { canView: false, canExport: false, canUseDemo: false, visiblePhases: [], ownShiftOnly: false, reason: '未登录商家会话，无审计查看权限' };
}

export function policyOf(role: CctvAuditRole): CctvAuditPermission {
  return POLICY[role] || POLICY.cashier;
}

/** 按权限过滤帧（后厨岗位只见工序段） */
export function filterFramesByPolicy<T extends { phase: CctvPhase }>(frames: T[], perm: CctvAuditPermission): T[] {
  if (!perm.visiblePhases) return frames;
  return frames.filter((f) => perm.visiblePhases!.includes(f.phase));
}
