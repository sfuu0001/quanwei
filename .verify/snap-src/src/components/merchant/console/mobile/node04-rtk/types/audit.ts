// 审计日志事件与风控类型定义
export type AuditCategory =
  | 'table_ops'       // 台位调度 (开台、换桌、清台保洁、撮合入座)
  | 'kitchen_kds'     // 档口后厨 (菜品划线、整单完成、加急、撤销)
  | 'emergency_risk'  // 应急风控 (全域熔断、停单、沽清售罄、预警解除)
  | 'hardware_iot'    // 物联网硬件 (柜门强开、温控超限、CAN遥测指令)
  | 'financial_auth'; // 资金与改单 (折让、退款、金额变更、主管鉴权)

export type AuditSeverity = 'normal' | 'notice' | 'warning' | 'critical';

export interface AuditSnapshotDiff {
  field: string;
  label: string;
  before: string | number;
  after: string | number;
}

export interface AuditLogItem {
  id: string; // e.g. "AUD-20261002-0081"
  timestamp: string; // "18:32:15"
  date: string; // "2026-10-02"
  category: AuditCategory;
  categoryLabel: string;
  severity: AuditSeverity;
  actionName: string; // "远程电磁强制开锁"
  operator: {
    id: string;
    name: string; // "阿豪 (No.02)"
    role: string; // "当班调度员" | "店长/主管" | "后厨主厨"
  };
  terminal: string; // "主控制台 CAN-04" | "自提柜终端 A组" | "现炙档口屏"
  targetType: 'table' | 'order' | 'locker' | 'system' | 'dish';
  targetId: string; // "A1" | "UR-DIN-7078" | "02号仓" | "熔断控制器"
  description: string;
  supervisorAuth?: {
    required: boolean;
    approvedBy: string; // "张店长 (PIN认证通过)"
    reason?: string;
  };
  diff?: AuditSnapshotDiff[];
  ipOrCanId?: string;
}
