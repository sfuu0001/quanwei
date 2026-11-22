/**
 * 岗位权限矩阵 + 最近权限变更留痕（RBAC Change Trail）
 * ----------------------------------------------------------------------------
 * 从 MerchantStaffHub.tsx 抽出的可复用区块，供「员工与权限」页面直接挂载。
 *
 * 覆盖值（写入侧，可被 checkStaffPermission 等门禁直接消费）：
 *   key  : obsidian_role_permission_overrides_v1
 *   shape: { [role: StaffRole]: { [code: PermissionCode]: boolean } }
 *   语义 : 仅显式出现的 code 才覆盖，未出现回退 ROLE_DEFAULT_PERMISSIONS[role]；
 *          manager 恒真（与 checkStaffPermission 第 2 步短路一致），不落覆盖。
 *
 * 变更留痕：
 *   key  : obsidian_rbac_change_log_v1（newest-first，仅保留最近 50 条）
 *   item : { id, at, actor, targetRole, changes: [{ code, from, to }], source: 'staff_hub' }
 *
 * 两个存储互相独立：权限覆盖写失败不影响留痕，留痕写失败也绝不回滚权限本身。
 */
import React, { useState } from 'react';
import { CheckCircle2, XCircle, Clock, ChevronRight, RotateCcw } from 'lucide-react';
import {
  recordSecurityAuditLog,
  MERCHANT_TAB_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LEVEL_META,
  readRolePermissionOverrides,
  ROLE_PERMISSION_OVERRIDES_KEY,
  type RolePermissionOverrides,
  type PermissionCode
} from '../../utils/rbacEngine';
import { getMerchantSession, type MerchantSession } from '../../utils/staffAndRiderAuthEngine';
import type { StaffRole } from '../../types';
import { publishDomainChange } from '../../utils/realtimeSync';
import { playChimeSound } from '../../utils/voiceAlertEngine';

export interface RolePermissionMatrixProps {
  /** 当前商家会话；不传则组件自行读取（读不到即只读模式） */
  session?: MerchantSession | null;
  showToast?: (m: string) => void;
}

const RBAC_CHANGE_LOG_KEY = 'obsidian_rbac_change_log_v1';
// 覆盖 key 与读取统一走 rbacEngine（ROLE_PERMISSION_OVERRIDES_KEY / readRolePermissionOverrides），
// 避免矩阵写入与门禁读取各写一份字面量，将来升版只改到一边变成「写得进、读不到」的静默故障。
const RBAC_CHANGE_LOG_MAX = 50;
const RBAC_CHANGE_LOG_VISIBLE = 8;

interface RbacPermissionChange {
  code: string;
  from: boolean;
  to: boolean;
}

interface RbacChangeRecord {
  id: string;
  at: string;
  actor: string;
  targetRole: string;
  changes: RbacPermissionChange[];
  source: 'staff_hub';
}

/** 本区块只调配门店一线五个岗位列；总部 / 加盟角色不在员工页调配 */
const RBAC_MATRIX_ROLES: StaffRole[] = ['manager', 'cashier', 'grill_chef', 'barista', 'rider'];

const RBAC_MATRIX_ROLE_LABEL: Partial<Record<StaffRole, string>> = {
  manager: '店长 / 运营主管',
  cashier: '前台领班 / 收银',
  grill_chef: '后厨炭烤主厨',
  barista: '水吧调饮师',
  rider: '专送配送员'
};

/**
 * 矩阵行 = 真实权限码：业务口径的中文名做展示，code 落到 rbacEngine，
 * 这样留痕里的每一条变更都能直接对上后端的权限判定。
 *
 * 覆盖范围必须包含 MERCHANT_TAB_PERMISSIONS 全部 22 个 requiredPermission，
 * 否则默认拒绝的提示「请到【员工与权限】授权」会指向一个矩阵里不存在的格子。
 * 另保留 4 个 handler 级守卫码（sop:view / finance:export / staff:edit_rbac / order:delivery_operate），
 * 它们不守 Tab 入口，但同样会被 checkStaffPermission 判定。
 */
interface RbacMatrixRow {
  code: PermissionCode;
  label: string;
  category: string;
  sensitive?: boolean;
}

const RBAC_MATRIX_ROWS: RbacMatrixRow[] = [
  // 订单与收银
  { code: 'order:view', label: '查看实时出餐订单流水', category: '订单与收银' },
  { code: 'table:manage', label: '堂食台位开台 / 加菜点单', category: '订单与收银' },
  { code: 'pos:checkout', label: '收银结账 / 储值扣减 / 小票打印', category: '订单与收银' },
  { code: 'receipt:print', label: '补打 / 重打消费小票', category: '订单与收银' },
  { code: 'queue:call', label: '等位叫号与号单作废', category: '订单与收银' },
  { code: 'order:refund', label: '整单退款与退款风控审批', category: '订单与收银', sensitive: true },

  // 后厨出品与盘点
  { code: 'kds:finish_dish', label: 'KDS 出品看板与划单推进', category: '后厨出品与盘点' },
  { code: 'sop:view', label: '配方标准 SOP 与物料初加工', category: '后厨出品与盘点' },
  { code: 'loss:record', label: '损耗与出肉率登记', category: '后厨出品与盘点' },
  { code: 'inventory:close', label: '每日打烊盘点确认', category: '后厨出品与盘点' },

  // 菜品与供应链
  { code: 'menu:view', label: '查看菜单列表', category: '菜品与供应链' },
  { code: 'menu:status_toggle', label: '菜品临时沽清 / 重新上架', category: '菜品与供应链' },
  { code: 'menu:price_edit', label: '菜品价格与外卖折扣调整', category: '菜品与供应链', sensitive: true },
  { code: 'supply:order', label: '供应链采购 / 订货申请', category: '菜品与供应链' },

  // 财务核算
  { code: 'finance:view_basic', label: '查看基础营收流水', category: '财务核算' },
  { code: 'finance:view_profit', label: '查看净利润与毛利成本', category: '财务核算', sensitive: true },
  { code: 'finance:export', label: '导出财务与销售报表', category: '财务核算', sensitive: true },
  { code: 'finance:settle', label: '结算打款确认', category: '财务核算' },
  { code: 'finance:view_risk', label: '查看挂账余额与逾期风险', category: '财务核算', sensitive: true },
  { code: 'channel:manage', label: '收款渠道开关与费率绑定', category: '财务核算', sensitive: true },
  { code: 'shift:settle', label: '交班对账与当班封账', category: '财务核算', sensitive: true },

  // 团队与组织
  { code: 'staff:manage_members', label: '员工档案 / 薪资提成设定', category: '团队与组织', sensitive: true },
  { code: 'staff:edit_rbac', label: '调整岗位权限矩阵', category: '团队与组织', sensitive: true },

  // 应急、门店配置与会员
  { code: 'contingency:view', label: '查看数据修改记录', category: '应急与门店配置' },
  { code: 'contingency:rollback', label: '执行版本指针回滚', category: '应急与门店配置', sensitive: true },
  { code: 'gps:config', label: '餐车停靠坐标与配送半径配置', category: '应急与门店配置' },
  { code: 'device:pair', label: '扫码枪等外设配对与指令下发', category: '应急与门店配置' },
  { code: 'member:view', label: '查看会员档案与消费画像', category: '应急与门店配置' },

  // 履约专送
  { code: 'order:delivery_operate', label: '骑手接单与配送轨迹同步', category: '履约专送' }
];

/** 角色短名：仅用于「守护页签」副标题里的等级标注，避免长岗位名把一行撑爆 */
const RBAC_ROLE_SHORT_LABEL: Partial<Record<StaffRole, string>> = {
  manager: '店长',
  cashier: '收银',
  grill_chef: '烤师',
  barista: '水吧',
  rider: '骑手',
  hq_admin: '总部',
  hq_finance: '总部财务',
  franchisee_owner: '加盟商'
};

/**
 * 由 MERCHANT_TAB_PERMISSIONS 反查：每个权限码实际守着哪些页签。
 * 唯一真相留在 rbacEngine —— 那边拆码或改页签名，这里自动跟随，禁止硬编码页签名。
 */
const RBAC_TAB_GUARDS: Record<string, { label: string; minimumRole: StaffRole; isSensitive: boolean }[]> = (() => {
  const map: Record<string, { label: string; minimumRole: StaffRole; isSensitive: boolean }[]> = {};
  Object.values(MERCHANT_TAB_PERMISSIONS).forEach((requirement) => {
    const list = map[requirement.requiredPermission] || (map[requirement.requiredPermission] = []);
    list.push({
      label: requirement.tabLabel,
      minimumRole: requirement.minimumRole,
      isSensitive: requirement.isSensitive
    });
  });
  return map;
})();

/** 一个码同时守多个岗位等级的页签（如 cashier 级码连带 manager 敏感页）→ 需要琥珀警示 */
function isRbacCrossLevelCode(code: PermissionCode): boolean {
  const guards = RBAC_TAB_GUARDS[code] || [];
  return new Set(guards.map((guard) => guard.minimumRole)).size > 1;
}

/** 该码是否真的控制页签入口；false 即「不控页签」 */
function hasRbacTabGuards(code: PermissionCode): boolean {
  return (RBAC_TAB_GUARDS[code] || []).length > 0;
}

/**
 * 已在「动作级门禁」真实接线的权限码（不控页签，但勾选会影响操作）。
 * 目前这两个码尚未进入矩阵行，登记在此是为了让判定语义成立：将来把它们加进矩阵时
 * 不会被误标「未接线」。核验方式：grep 全仓库 `usePermissionGate('code')` /
 * `executeSensitiveAction('code')`（见 src/utils/sensitiveAction.ts）。
 * 判定只看「页签表 + 本集合」，无法自动感知 handler，新接线的码需手动补进来。
 */
const RBAC_HANDLER_WIRED_CODES = new Set<PermissionCode>(['finance:data_correct', 'marketing:data_correct']);

function isRbacHandlerWired(code: PermissionCode): boolean {
  return RBAC_HANDLER_WIRED_CODES.has(code);
}

/**
 * 0 页签的码分两种，不能混为一谈：
 * - 已接线（handler 有校验）→「操作级权限」；
 * - 未接线（预留 / 历史兼容串）→ 明确告知勾选不改变任何行为，
 *   避免给店长「我已经管住了」的错觉。
 * 2026-11-22 用 grep 核验：sop:view / finance:export / staff:edit_rbac /
 * order:delivery_operate / finance:settle 在 rbacEngine 之外零引用。
 */
function rbacTabGuardSummary(code: PermissionCode): string {
  const guards = RBAC_TAB_GUARDS[code] || [];
  if (guards.length > 0) {
    const detail = guards
      .map(
        (guard) =>
          `${guard.label}(${RBAC_ROLE_SHORT_LABEL[guard.minimumRole] || rbacRoleLabelOf(guard.minimumRole)}${
            guard.isSensitive ? '·敏感' : ''
          })`
      )
      .join(' · ');
    return `守护 ${guards.length} 个页签：${detail}`;
  }
  if (isRbacHandlerWired(code)) return '操作级权限：不控制页签入口，但在敏感动作上有校验';
  return '未接入门禁：预留 / 历史兼容权限串，勾选不改变页签与操作';
}

function readRbacChangeLog(): RbacChangeRecord[] {
  try {
    const raw = localStorage.getItem(RBAC_CHANGE_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RbacChangeRecord =>
        !!item && typeof item === 'object' && typeof item.id === 'string' && Array.isArray(item.changes)
      )
      .slice(0, RBAC_CHANGE_LOG_MAX);
  } catch (err) {
    console.warn('[RBAC] 读取权限变更记录失败，按空记录展示:', err);
    return [];
  }
}

/** 某角色某权限是否被显式覆盖过（用于「已修改」角标与恢复默认） */
function hasRbacOverride(role: StaffRole, code: PermissionCode, overrides: RolePermissionOverrides): boolean {
  return typeof overrides[role]?.[code] === 'boolean';
}

/** 生效值 = 店长恒真 > 显式覆盖 > 岗位基线 */
function isRbacPermissionGranted(role: StaffRole, code: PermissionCode, overrides: RolePermissionOverrides): boolean {
  if (role === 'manager') return true;
  const override = overrides[role]?.[code];
  if (typeof override === 'boolean') return override;
  return (ROLE_DEFAULT_PERMISSIONS[role] || []).includes(code);
}

function rbacRoleLabelOf(role: string): string {
  return RBAC_MATRIX_ROLE_LABEL[role as StaffRole] || ROLE_LEVEL_META[role as StaffRole]?.name || role;
}

function rbacPermissionLabelOf(code: string): string {
  return RBAC_MATRIX_ROWS.find((row) => row.code === code)?.label || code;
}

function formatRbacChangeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  const pad = (value: number) => `${value}`.padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const RolePermissionMatrix: React.FC<RolePermissionMatrixProps> = ({ session, showToast }) => {
  const [resolvedSession] = useState<MerchantSession | null>(() =>
    session === undefined ? getMerchantSession() : session
  );
  const [overrides, setOverrides] = useState<RolePermissionOverrides>(() => readRolePermissionOverrides());
  const [changeLog, setChangeLog] = useState<RbacChangeRecord[]>(() => readRbacChangeLog());
  const [expandedChangeId, setExpandedChangeId] = useState<string>('');

  const canManage = resolvedSession?.role === 'manager';

  /** 只采信 boolean；旧数据 / 手改脏值（null、数组、字符串）一律丢弃，避免污染写回 */
  const roleBooleanOverrides = (role: StaffRole): Partial<Record<PermissionCode, boolean>> => {
    const entry = overrides[role];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return {};
    const clean: Partial<Record<PermissionCode, boolean>> = {};
    Object.entries(entry).forEach(([code, value]) => {
      if (typeof value === 'boolean') clean[code as PermissionCode] = value;
    });
    return clean;
  };

  const buildRecord = (targetRole: string, changes: RbacPermissionChange[]): RbacChangeRecord => {
    const actorName = resolvedSession?.name || '未登录操作员';
    const actorRoleLabel = resolvedSession
      ? rbacRoleLabelOf(resolvedSession.role) || resolvedSession.roleTitle
      : '未知身份';
    return {
      id: `rbac-chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      actor: `${actorName} (${actorRoleLabel})`,
      targetRole,
      changes,
      source: 'staff_hub'
    };
  };

  // 统一提交入口：单个切换、整行恢复默认、整列恢复基线都走这里，保证留痕口径一致
  const commitChanges = (
    entries: { role: StaffRole; changes: RbacPermissionChange[] }[],
    nextOverrides: RolePermissionOverrides
  ) => {
    const filled = entries.filter((entry) => entry.changes.length > 0);
    if (filled.length === 0) return;

    // ① 先落权限本身：留痕失败绝不能回滚这一步
    try {
      setOverrides(nextOverrides);
      localStorage.setItem(ROLE_PERMISSION_OVERRIDES_KEY, JSON.stringify(nextOverrides));
    } catch (err) {
      console.warn('[RBAC] 权限覆盖写入失败（仍继续记录留痕）:', err);
    }
    publishDomainChange('members', { rolePermissionOverrides: nextOverrides });

    // ② 再落变更留痕：仅保留最近 50 条，超出裁掉最旧的
    const records = filled.map((entry) => buildRecord(entry.role, entry.changes));
    try {
      const next = [...records, ...readRbacChangeLog()].slice(0, RBAC_CHANGE_LOG_MAX);
      localStorage.setItem(RBAC_CHANGE_LOG_KEY, JSON.stringify(next));
      setChangeLog(next);
    } catch (err) {
      console.warn('[RBAC] 权限变更留痕写入失败（不影响权限保存）:', err);
    }

    // ③ 同步进全局安全审计，让「安全审计与越权追溯」页也能查到
    records.forEach((record) => {
      recordSecurityAuditLog({
        action: 'sensitive_staff_modify',
        operator: record.actor,
        target: rbacRoleLabelOf(record.targetRole),
        status: 'allowed',
        details: `调整【${rbacRoleLabelOf(record.targetRole)}】权限矩阵 ${record.changes.length} 项：${record.changes
          .map((change) => `${change.code} ${change.from ? '授予' : '未授予'}→${change.to ? '授予' : '未授予'}`)
          .join('；')}`
      });
    });

    const total = filled.reduce((sum, entry) => sum + entry.changes.length, 0);
    showToast?.(
      filled.length === 1
        ? `【${rbacRoleLabelOf(filled[0].role)}】权限已更新，记录 ${total} 项变更`
        : `已更新 ${filled.length} 个岗位，记录 ${total} 项变更`
    );
    playChimeSound('success');
  };

  const guardManage = (): boolean => {
    if (canManage) return true;
    showToast?.('仅店长可调整岗位权限矩阵');
    return false;
  };

  // 单个切换：一个格子一次记录
  const handleTogglePermission = (role: StaffRole, code: PermissionCode) => {
    if (!guardManage()) return;
    if (role === 'manager') {
      showToast?.('店长默认拥有全部权限，无需单独授予');
      return;
    }
    const from = isRbacPermissionGranted(role, code, overrides);
    const nextOverrides: RolePermissionOverrides = {
      ...overrides,
      [role]: { ...roleBooleanOverrides(role), [code]: !from }
    };
    commitChanges([{ role, changes: [{ code, from, to: !from }] }], nextOverrides);
  };

  // 单行恢复默认：清掉这一行所有角色的覆盖，按角色各记一条留痕
  const handleResetRow = (code: PermissionCode) => {
    if (!guardManage()) return;
    const affectedRoles = RBAC_MATRIX_ROLES.filter((role) => hasRbacOverride(role, code, overrides));
    if (affectedRoles.length === 0) {
      showToast?.('该权限项已是岗位基线配置');
      return;
    }

    const nextOverrides: RolePermissionOverrides = { ...overrides };
    const entries = affectedRoles.map((role) => {
      const roleOverrides = { ...roleBooleanOverrides(role) };
      delete roleOverrides[code];
      if (Object.keys(roleOverrides).length > 0) nextOverrides[role] = roleOverrides;
      else delete nextOverrides[role];
      return {
        role,
        changes: [
          {
            code,
            from: overrides[role]![code],
            to: (ROLE_DEFAULT_PERMISSIONS[role] || []).includes(code)
          }
        ]
      };
    });

    commitChanges(entries, nextOverrides);
  };

  // 整列恢复基线（批量）：该角色所有偏离基线的项聚合成一条记录
  const handleResetRoleToBaseline = (role: StaffRole) => {
    if (!guardManage()) return;
    if (role === 'manager') return;

    const currentOverrides = roleBooleanOverrides(role);
    if (Object.keys(currentOverrides).length === 0) {
      showToast?.(`【${rbacRoleLabelOf(role)}】当前已是岗位基线配置`);
      return;
    }

    const baseline: PermissionCode[] = ROLE_DEFAULT_PERMISSIONS[role] || [];
    const changes: RbacPermissionChange[] = Object.entries(currentOverrides)
      .filter(([code, value]) => typeof value === 'boolean' && value !== baseline.includes(code as PermissionCode))
      .map(([code, value]) => ({
        code,
        from: value as boolean,
        to: baseline.includes(code as PermissionCode)
      }));

    const nextOverrides: RolePermissionOverrides = { ...overrides };
    delete nextOverrides[role];

    if (changes.length === 0) {
      try {
        setOverrides(nextOverrides);
        localStorage.setItem(ROLE_PERMISSION_OVERRIDES_KEY, JSON.stringify(nextOverrides));
      } catch (err) {
        console.warn('[RBAC] 清除权限覆盖失败:', err);
      }
      publishDomainChange('members', { rolePermissionOverrides: nextOverrides });
      showToast?.(`【${rbacRoleLabelOf(role)}】已恢复岗位基线`);
      return;
    }

    commitChanges([{ role, changes }], nextOverrides);
  };

  const rowHasOverride = (code: PermissionCode) =>
    RBAC_MATRIX_ROLES.some((role) => hasRbacOverride(role, code, overrides));

  /** 当前有多少权限码同时守着不同岗位等级的页签（拆码完成后应为 0） */
  const crossLevelCount = RBAC_MATRIX_ROWS.filter((row) => isRbacCrossLevelCode(row.code)).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-xs text-[#787774] font-normal">
          精细化权限矩阵：不同角色仅可访问授权范围内的功能模块，敏感财务数据（如毛利成本、折扣审批、退款审核）仅店长可支配。
        </p>
        <span className="px-1.5 py-0.5 bg-[#f7f7f5] border border-[#e6e6e4] rounded-[2px] text-[11px] text-[#5a5854] font-normal">
          改动即时生效并写入变更留痕
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#787774] font-normal">
          <span className="inline-block w-0.5 h-0.5 bg-amber-500" />
          左上角标 = 与岗位基线不同
        </span>
        {/* 跨级连带状态：由数据派生，0 项也要明示，否则店长会以为漏了警示 */}
        {crossLevelCount === 0 ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-normal">
            <CheckCircle2 className="w-3 h-3" />
            无跨级连带
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 font-normal">
            <XCircle className="w-3 h-3" />
            {crossLevelCount} 项跨级连带（同一权限码连带高等级页签）
          </span>
        )}
      </div>

      {/* Mobile / Tablet Card View (< md) */}
      <div className="md:hidden space-y-2">
        {RBAC_MATRIX_ROWS.map((row, idx) => {
          const showCategory = idx === 0 || RBAC_MATRIX_ROWS[idx - 1].category !== row.category;
          return (
            <React.Fragment key={row.code}>
              {showCategory && (
                <div className="pt-1 text-[11px] font-medium text-[#787774]">{row.category}</div>
              )}
              <div className="p-3 bg-white border border-[#e6e6e4] rounded-[3px] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-xs text-[#37352f]">{row.label}</div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!hasRbacTabGuards(row.code) && !isRbacHandlerWired(row.code) && (
                      <span className="px-1 py-0.5 rounded-[2px] border border-neutral-300 bg-neutral-50 text-neutral-600 text-[10px] font-normal">
                        未接线
                      </span>
                    )}
                    {row.sensitive && (
                      <span className="px-1 py-0.5 rounded-[2px] border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-medium">
                        敏感
                      </span>
                    )}
                    {canManage && rowHasOverride(row.code) && (
                      <button
                        type="button"
                        onClick={() => handleResetRow(row.code)}
                        className="inline-flex items-center gap-0.5 text-[10px] text-[#787774] hover:text-[#37352f] cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        恢复默认
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className={`text-[10px] font-normal leading-relaxed ${
                    isRbacCrossLevelCode(row.code) ? 'text-amber-700' : 'text-[#a8a6a1]'
                  }`}
                >
                  {rbacTabGuardSummary(row.code)}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {RBAC_MATRIX_ROLES.map((role) => {
                    const granted = isRbacPermissionGranted(role, row.code, overrides);
                    const overridden = hasRbacOverride(role, row.code, overrides);
                    const locked = !canManage || role === 'manager';
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleTogglePermission(role, row.code)}
                        disabled={locked}
                        title={`${rbacRoleLabelOf(role)} · ${granted ? '已授予' : '未授予'}${
                          overridden ? ' · 已修改' : ''
                        }${role === 'manager' ? '（店长恒有全部权限）' : ''}`}
                        className={`relative px-1.5 py-0.5 rounded-[2px] border font-medium transition-colors ${
                          granted
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-neutral-50 text-neutral-400 border-neutral-200 line-through'
                        } ${locked ? 'cursor-default' : 'cursor-pointer hover:border-neutral-400'}`}
                      >
                        {overridden && (
                          <span className="absolute top-0 left-0 w-0.5 h-0.5 bg-amber-500" aria-hidden="true" />
                        )}
                        {rbacRoleLabelOf(role)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto border border-[#e6e6e4] rounded-[3px]">
        <table className="w-full text-xs text-left min-w-[760px]">
          <thead className="bg-[#f7f7f5] text-[#787774] font-medium border-b border-[#e6e6e4]">
            <tr>
              <th className="py-2.5 px-3 sticky left-0 bg-[#f7f7f5] z-10">功能模块 / 权限项目</th>
              {RBAC_MATRIX_ROLES.map((role) => (
                <th key={role} className="py-2.5 px-3 text-center whitespace-nowrap">
                  <div className="flex flex-col items-center gap-0.5">
                    <span>{rbacRoleLabelOf(role)}</span>
                    {canManage && role !== 'manager' && Object.keys(roleBooleanOverrides(role)).length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleResetRoleToBaseline(role)}
                        className="inline-flex items-center gap-0.5 text-[10px] font-normal text-[#787774] hover:text-[#37352f] underline underline-offset-2 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        恢复基线
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f1ef]">
            {RBAC_MATRIX_ROWS.map((row, idx) => {
              const showCategory = idx === 0 || RBAC_MATRIX_ROWS[idx - 1].category !== row.category;
              return (
                <React.Fragment key={row.code}>
                  {showCategory && (
                    <tr className="bg-[#fbfbfa]">
                      <td
                        colSpan={RBAC_MATRIX_ROLES.length + 1}
                        className="py-1.5 px-3 text-[11px] font-medium text-[#787774]"
                      >
                        {row.category}
                      </td>
                    </tr>
                  )}
                  <tr className="hover:bg-[#fbfbfa]">
                    <td className="py-2 px-3 font-normal text-slate-700 sticky left-0 bg-white z-10 border-r border-[#f1f1ef]">
                      <div className="flex items-center gap-1.5">
                        <span>{row.label}</span>
                        {!hasRbacTabGuards(row.code) && !isRbacHandlerWired(row.code) && (
                          <span className="px-1 py-0.5 rounded-[2px] border border-neutral-300 bg-neutral-50 text-neutral-600 text-[10px] font-normal shrink-0">
                            未接线
                          </span>
                        )}
                        {row.sensitive && (
                          <span className="px-1 py-0.5 rounded-[2px] border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-medium">
                            敏感
                          </span>
                        )}
                        {canManage && rowHasOverride(row.code) && (
                          <button
                            type="button"
                            onClick={() => handleResetRow(row.code)}
                            title="把这一行所有岗位恢复为岗位基线"
                            className="inline-flex items-center gap-0.5 text-[10px] font-normal text-[#787774] hover:text-[#37352f] cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            恢复默认
                          </button>
                        )}
                      </div>
                      <div
                        className={`text-[10px] font-normal leading-relaxed mt-0.5 max-w-[380px] ${
                          isRbacCrossLevelCode(row.code) ? 'text-amber-700' : 'text-[#a8a6a1]'
                        }`}
                      >
                        {rbacTabGuardSummary(row.code)}
                      </div>
                    </td>
                    {RBAC_MATRIX_ROLES.map((role) => {
                      const granted = isRbacPermissionGranted(role, row.code, overrides);
                      const overridden = hasRbacOverride(role, row.code, overrides);
                      const locked = !canManage || role === 'manager';
                      return (
                        <td key={role} className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleTogglePermission(role, row.code)}
                            disabled={locked}
                            title={`${rbacPermissionLabelOf(row.code)} · ${rbacRoleLabelOf(role)} · ${
                              granted ? '已授予' : '未授予'
                            }${overridden ? ' · 已修改（与岗位基线不同）' : ''}${
                              role === 'manager' ? '（店长恒有全部权限）' : ''
                            }`}
                            className={`relative inline-flex items-center justify-center w-6 h-6 rounded-[2px] border transition-colors ${
                              granted
                                ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                                : 'bg-white text-neutral-300 border-[#e6e6e4]'
                            } ${locked ? 'cursor-default' : 'cursor-pointer hover:border-neutral-400'}`}
                          >
                            {overridden && (
                              <span className="absolute top-0 left-0 w-0.5 h-0.5 bg-amber-500" aria-hidden="true" />
                            )}
                            {granted ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 最近权限变更：仅店长可见，一行一条，点开看 from → to */}
      {canManage && (
        <div className="border border-[#e6e6e4] rounded-[3px] bg-white">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[#e6e6e4]">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#787774]" />
              <span className="text-[11px] font-medium text-[#37352f]">最近权限变更</span>
            </div>
            <span className="text-[11px] text-[#787774] font-normal tabular-nums">共 {changeLog.length} 条</span>
          </div>

          {changeLog.length === 0 ? (
            <div className="px-3 py-4 text-[11px] text-[#787774] font-normal">暂无权限变更记录</div>
          ) : (
            <ul className="divide-y divide-[#f1f1ef]">
              {changeLog.slice(0, RBAC_CHANGE_LOG_VISIBLE).map((record) => {
                const expanded = expandedChangeId === record.id;
                return (
                  <li key={record.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedChangeId(expanded ? '' : record.id)}
                      className="w-full flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-3 py-1.5 text-left cursor-pointer hover:bg-[#fbfbfa] transition-colors"
                    >
                      <ChevronRight
                        className={`w-3 h-3 shrink-0 text-[#a8a6a1] transition-transform ${
                          expanded ? 'rotate-90' : ''
                        }`}
                      />
                      <span className="text-[11px] text-[#787774] font-normal tabular-nums shrink-0">
                        {formatRbacChangeTime(record.at)}
                      </span>
                      <span className="text-[11px] text-[#a8a6a1]">·</span>
                      <span className="text-[11px] text-[#37352f] font-medium truncate max-w-[220px]">
                        {record.actor}
                      </span>
                      <span className="text-[11px] text-[#a8a6a1]">·</span>
                      <span className="text-[11px] text-[#37352f] font-normal shrink-0">
                        {rbacRoleLabelOf(record.targetRole)}
                      </span>
                      <span className="text-[11px] text-[#a8a6a1]">·</span>
                      <span className="text-[11px] text-amber-700 font-medium tabular-nums shrink-0">
                        {record.changes.length} 项变更
                      </span>
                    </button>
                    {expanded && (
                      <div className="px-3 pb-2 pl-7 space-y-0.5 border-t border-dashed border-[#f1f1ef] pt-1.5">
                        {record.changes.map((change, idx) => (
                          <div
                            key={`${record.id}-${change.code}-${idx}`}
                            className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#5a5854] font-normal"
                          >
                            <span className="shrink-0">{rbacPermissionLabelOf(change.code)}</span>
                            <span className="text-[#a8a6a1]">·</span>
                            <span className="tabular-nums">{change.from ? '已授予' : '未授予'}</span>
                            <span className="text-[#a8a6a1]">→</span>
                            <span
                              className={`tabular-nums font-medium ${
                                change.to ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {change.to ? '已授予' : '未授予'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
