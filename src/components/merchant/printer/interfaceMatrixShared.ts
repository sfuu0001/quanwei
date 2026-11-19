/**
 * 接口适配矩阵 · 共享常量与纯函数
 * 编号: OPT-PRT-2026-002 · 批次六（可视化界面）
 * ---------------------------------------------------------------------------
 * 本文件只放**展示层**的东西：状态配色、保鲜降级判定、文案。
 * 契约四态（verified / blocked / unknown / absent）定义在
 * `src/types/printerInterfaceProfile.ts`，**不得在本文件改写或扩充字段**。
 *
 * `stale`（待重新确认）是本文件新增的**展示态**：它由 `verified` 超过保鲜阈值
 * 降级而来，仅用于界面呈现，**绝不写回契约**，也不改变底层 slot.state。
 */
import type {
  InterfaceKind,
  InterfaceSlot,
  InterfaceState,
} from '../../../types/printerInterfaceProfile';
import type { LinkedPrinterDevice, PrinterProtocol } from '../../../types/linkedPrinter';

/** 保鲜阈值：verified 超过 30 秒未复探即降级为「待重新确认」（设计 §9 诚实边界） */
export const FRESHNESS_MS = 30_000;

/** 展示态 = 契约四态 + 保鲜降级态 */
export type DisplayState = InterfaceState | 'stale';

/**
 * 计算展示态。
 * 只有 `verified` 会降级；其余三态原样透传。
 * verified 却没有可用时间戳时同样降级 —— 无法证明新鲜，就不能当成新鲜。
 */
export function displayStateOf(slot: InterfaceSlot | undefined, now: number): DisplayState {
  if (!slot) return 'unknown';
  if (slot.state !== 'verified') return slot.state;
  const at = slot.evidence?.at;
  if (typeof at !== 'number' || !Number.isFinite(at)) return 'stale';
  return now - at > FRESHNESS_MS ? 'stale' : 'verified';
}

/** 距上次结论过去了多少毫秒；无时间戳返回 null（界面显示「未记录时间」） */
export function ageMsOf(slot: InterfaceSlot | undefined, now: number): number | null {
  const at = slot?.evidence?.at;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  return Math.max(0, now - at);
}

/** 人类可读的「多久之前」，不做任何估算与美化 */
export function fmtAgo(ms: number | null): string {
  if (ms === null) return '未记录时间';
  if (ms < 1000) return '刚刚';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} 秒前`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(h / 24)} 天前`;
}

/** 结论来源的中文标注 —— 让用户一眼看出哪条是真机验证的、哪条只是型号说明书写的 */
export const SOURCE_LABEL: Record<'spec' | 'probed' | 'user', string> = {
  spec: '型号档案',
  probed: '真机探测',
  user: '用户确认',
};

/**
 * 状态配色（严格遵循 AGENTS §5 三位一体同色 + ring-1.5）。
 * 边框 / 图标 / 文本用同一主题色，未选态一律白底。
 */
export interface StateMeta {
  /** 单元格内的短文案（2~5 字，绝不换行） */
  short: string;
  /** 圆点样式：verified 实心绿点 / blocked 琥珀 / unknown 灰虚线 / stale 空心绿环 */
  dot: string;
  /** 单元格边框 + 文本 + 光晕（三位一体同色） */
  cell: string;
  /** 悬停说明的标题补充语 */
  hint: string;
  /** 是否可点击（absent 不可点） */
  clickable: boolean;
}

export const STATE_META: Record<DisplayState, StateMeta> = {
  verified: {
    short: '已通',
    dot: 'bg-emerald-500',
    cell: 'border-emerald-600 text-emerald-700 ring-1.5 ring-emerald-600/15 bg-emerald-50/40',
    hint: '真机探测握手成功，附真实握手耗时',
    clickable: true,
  },
  stale: {
    short: '待重新确认',
    dot: 'bg-transparent border-2 border-emerald-500',
    cell: 'border-amber-500 text-amber-600 ring-1.5 ring-amber-500/15 bg-amber-50/40',
    hint: `已超过 ${FRESHNESS_MS / 1000} 秒未复探，自动降级显示；这不代表当前仍可用，请点击重新探测`,
    clickable: true,
  },
  blocked: {
    short: '不可用',
    dot: 'bg-amber-500',
    cell: 'border-amber-500 text-amber-600 ring-1.5 ring-amber-500/15 bg-amber-50/40',
    hint: '有这个口，但本路径不可用；悬停查看原因与替代路径',
    clickable: true,
  },
  unknown: {
    short: '待验证',
    dot: 'bg-transparent border border-dashed border-neutral-400',
    cell: 'border-dashed border-neutral-300 text-neutral-500 bg-white',
    hint: '未验证过，不猜；点击发起探测',
    clickable: true,
  },
  absent: {
    short: '无此口',
    dot: 'bg-neutral-200',
    cell: 'border-transparent text-neutral-300 bg-transparent',
    hint: '该型号不具备此口（依据型号档案），无需探测',
    clickable: false,
  },
};

/**
 * 需要**用户手势**才能触发的接口。
 * 蓝牙 `requestDevice()` / WebUSB `requestDevice()` / Web Serial `requestPort()`
 * 都必须由用户点击发起，这是浏览器规则，绕不过去 —— 因此它们
 * **不参与自动扫描**，只能单列为手动按钮（设计 §5）。
 */
export const GESTURE_KINDS: InterfaceKind[] = ['bluetooth', 'usb', 'serial'];

export const needsGesture = (kind: InterfaceKind): boolean => GESTURE_KINDS.includes(kind);

export const GESTURE_HINT =
  '该接口必须由您点击触发（浏览器要求用户手势），不会混进自动扫描假装全自动';

/**
 * 替代路径建议：blocked 时给用户的**可行动**出路，而不是只报一个错。
 * 依据 AGENTS §10：本机打印桥（Windows 打印队列 GDI）是本环境唯一能稳定出纸的通道。
 */
export const ALTERNATIVE_PATH: Record<InterfaceKind, string> = {
  wan: '网口需由本机打印桥代连（浏览器不能开 TCP）：请确认 PrintBridge 已启动且打印机与本機同一网段',
  wifi: '先确认打印机与本机在同一 SSID / 网段，再重新探测；未确认网段前不臆测',
  usb: '端口一旦被 Windows 装成打印机，spooler 就持有它，WebUSB 无法 claim —— 建议改走「本机打印桥」',
  serial: '串口同样常被驱动占用 —— 建议改走「本机打印桥」',
  bluetooth: 'GATT 会话仅当前页面有效，刷新需重新握手；追求稳定出纸建议改走「本机打印桥」',
  bridge: '请先启动本机打印桥（127.0.0.1:17778）并确认 Windows 已安装打印机驱动',
};

/** 常驻区按协议分组时用的短名（设计 §6 示例：「网口 2 / 本机桥 2 / 蓝牙 1」） */
export const PROTOCOL_GROUP_LABEL: Record<PrinterProtocol, string> = {
  network: '网口',
  wifi: 'WiFi',
  usb: 'USB',
  serial: '串口',
  bluetooth: '蓝牙',
  bridge: '本机桥',
};

/** 按协议分组计数，只统计真实存在的设备 */
export function groupDevicesByProtocol(
  devices: LinkedPrinterDevice[]
): { protocol: PrinterProtocol; count: number }[] {
  const map = new Map<PrinterProtocol, number>();
  devices.forEach((d) => {
    map.set(d.protocol, (map.get(d.protocol) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([protocol, count]) => ({ protocol, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * 引用计数所需的档口最小结构。
 * 与 `stationsReferencingDevice` 的泛型约束保持一致，避免为了取类型去改契约。
 */
export interface StationRef {
  id: string;
  name?: string;
  boundDeviceId?: string;
  deviceIp?: string;
  macAddress?: string;
  usbVendorId?: string;
}

/** 设备 → 展示用接口种类（本机桥 / 蓝牙 …）的归类，用于矩阵行首小标 */
export function primaryKindOf(device: LinkedPrinterDevice): InterfaceKind {
  switch (device.protocol) {
    case 'network':
      return 'wan';
    case 'wifi':
      return 'wifi';
    case 'serial':
      return 'serial';
    case 'bluetooth':
      return 'bluetooth';
    case 'bridge':
      return 'bridge';
    case 'usb':
      return 'usb';
    default:
      return 'bridge';
  }
}
