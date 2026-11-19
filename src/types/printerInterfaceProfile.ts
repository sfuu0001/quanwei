/**
 * 打印设备接口能力契约（强制契约 · 勿擅自变更）
 * 编号: OPT-PRT-2026-002 · 会话-02
 * ---------------------------------------------------------------------------
 * 本文件是「设备接口适配总览」功能的**唯一契约**。
 * 数据层（engine / probe）与界面层（InterfaceMatrix 等）都必须以本文件为准，
 * 任何一侧都不得自行新增/改名字段（有需要请先提契约修订）。
 *
 * 来源设计：见 `打印设备接口适配与扫描配对-功能设计.md` §1 §2
 *   · 三层能力模型：A 宿主能力 / B 设备能力 / C 链路可用性，三者不可混谈
 *   · 状态只允许四个词：verified / blocked / unknown / absent，禁止臆造
 */

/** 打印机物理接口类型 */
export type InterfaceKind = 'wan' | 'wifi' | 'usb' | 'serial' | 'bluetooth' | 'bridge';

/**
 * 接口状态 —— 四值封闭集合。
 *  · verified：真机探测握手成功（必须附真实握手耗时）
 *  · blocked ：有此口但本路径不可用（必须给出可行动的原因）
 *  · unknown ：未验证过，**不猜**（这是默认初始态）
 *  · absent  ：该型号不具备此口
 */
export type InterfaceState = 'verified' | 'blocked' | 'unknown' | 'absent';

/** 结论来源 —— 决定界面上是否要标注「待验证」 */
export type EvidenceSource = 'spec' | 'probed' | 'user';

export interface InterfaceEvidence {
  source: EvidenceSource;
  /** 时间戳（毫秒） */
  at: number;
  /** 真实探测耗时；未真实探测则必须为 undefined —— 严禁编造数值 */
  probeMs?: number;
  /** blocked 时必填：面向用户的可行动说明（如「端口被 Windows spooler 占用，建议改走本机打印桥」） */
  reason?: string;
}

export interface InterfaceSlot {
  state: InterfaceState;
  evidence: InterfaceEvidence;
}

/** 一台打印机的接口能力档案 */
export interface PrinterInterfaceProfile {
  /** 型号键，如 'pos-80-generic' | 'xprinter-xp-80' */
  modelKey: string;
  displayName: string;
  paperWidth: '58mm' | '80mm';
  interfaces: Record<InterfaceKind, InterfaceSlot>;
}

/** 宿主（浏览器/运行环境）能力 —— 只回答「这个环境支持哪些 Web API」 */
export interface HostCapabilityReport {
  bluetooth: InterfaceState;
  usb: InterfaceState;
  serial: InterfaceState;
  /** 网口链路实际依赖本机打印桥是否在线（浏览器不能开 TCP） */
  networkViaBridge: InterfaceState;
  bridgeOnline: boolean;
  details: string;
}

export const INTERFACE_KINDS: InterfaceKind[] = ['wan', 'wifi', 'usb', 'serial', 'bluetooth', 'bridge'];

export const INTERFACE_LABELS: Record<InterfaceKind, string> = {
  wan: '网口 / WAN',
  wifi: 'WiFi',
  usb: 'USB',
  serial: '串口',
  bluetooth: '蓝牙',
  bridge: '本机打印桥',
};

/** 构造「未验证」初始槽 —— 任何新建档案的默认态 */
export function unknownSlot(source: EvidenceSource, reason?: string): InterfaceSlot {
  return { state: 'unknown', evidence: { source, at: Date.now(), ...(reason ? { reason } : {}) } };
}

/** 构造「该型号不具备此口」 */
export function absentSlot(source: EvidenceSource): InterfaceSlot {
  return { state: 'absent', evidence: { source, at: Date.now() } };
}
