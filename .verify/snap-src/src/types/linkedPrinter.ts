/**
 * 已链接设备（真实打印机）数据模型
 * 编号: PRD-PRT-2026-002
 * ---------------------------------------------------------------------------
 * 与 `PrinterStation`（虚拟打印接口）的分工：
 *   · **虚拟接口** 管「分单规则」——我叫什么、我承接哪些菜品品类；
 *   · **已链接设备** 管「物理连接」——这台机器怎么连（BLE / USB / 网口 / WiFi）。
 *   接口通过 `PrinterStation.boundDeviceId` 引用设备；**一台设备可被多个接口共用**。
 */
import type { PrinterConnectionType } from '../types';

/** 真实链接协议（serial = USB 转 TTL/RS232 串口打印机，与纯 USB 打印类不同） */
export type PrinterProtocol = 'bluetooth' | 'usb' | 'network' | 'wifi' | 'serial' | 'bridge';

/**
 * 链接态分两层——这是本模型的关键设计（PRD-PRT-2026-002 前提三）：
 *   · `registered`（持久）：我认识这台机器，寻址信息已存库 → 列表里常驻；
 *   · 会话可用性（内存）：当前页面是否持有可写入的句柄/连接。
 *     WebUSB / Web Bluetooth 的授权只存在于当前页面会话，**刷新即失效**，
 *     但设备不该从列表消失——否则用户每次刷新都得重新配对。
 */
export interface LinkedPrinterDevice {
  id: string;
  /** 硬件原始型号名（只读，不被改名覆盖） */
  hardwareName: string;
  /** 用户可改的显示名；留空则界面回落到 hardwareName */
  displayName?: string;
  /** 用户备注，如「前台那台，卡纸时拍一下盖子」 */
  remark?: string;

  protocol: PrinterProtocol;

  // ---- 寻址（按协议取用，未用到的留空）----
  macAddress?: string; // bluetooth
  usbVendorId?: string; // usb / serial
  usbProductId?: string; // usb / serial
  ipAddress?: string; // network / wifi
  port?: number; // 默认 9100
  /** serial：波特率 */
  baudRate?: number;
  /**
   * bridge：Windows 打印队列里的**打印机名**（本机打印桥 GDI 直出的目标）。
   * 这是本环境**唯一能稳定出纸**的通道，且不受浏览器安全上下文限制。
   */
  windowsPrinterName?: string;

  // ---- 规格与能力 ----
  paperWidth: '58mm' | '80mm';
  modelBrand?: string;
  firmwareVersion?: string;
  copies?: number;
  batteryLevel?: number;
  signalRssi?: number;

  // ---- 链接态 ----
  /** 已登记（持久）。只要在列表里就为 true */
  registered: boolean;
  /** 最近一次**真实**握手结果（不编造延迟） */
  lastHandshake?: {
    ok: boolean;
    at: string; // ISO
    channel: PrinterProtocol;
    /** 仅真实测量值；测不到则省略 */
    latencyMs?: number;
    detail: string;
    /** 是否经由本机打印桥代连（网口 / WiFi 必为 true） */
    viaBridge?: boolean;
  };

  // ---- 归属 ----
  linkedAt: string; // ISO，首次链接时间
  linkedBy?: string;
  lastPrintedAt?: string;
}

/** 该设备是否已登记（持久层） */
export const isRegistered = (d?: LinkedPrinterDevice | null): boolean => !!d?.registered;

/** 界面展示名：优先 displayName，回落 hardwareName，再回落 modelBrand */
export function deviceLabel(d?: LinkedPrinterDevice | null): string {
  if (!d) return '—';
  return d.displayName?.trim() || d.hardwareName?.trim() || d.modelBrand?.trim() || d.id;
}

/** 寻址摘要，用于列表副标题 */
export function deviceAddress(d?: LinkedPrinterDevice | null): string {
  if (!d) return '—';
  switch (d.protocol) {
    case 'bluetooth':
      return d.macAddress || '未记录 MAC';
    case 'usb':
      return d.usbVendorId ? `VID ${d.usbVendorId}${d.usbProductId ? ` / PID ${d.usbProductId}` : ''}` : '未记录 VID';
    case 'network':
    case 'wifi':
      return d.ipAddress ? `${d.ipAddress}:${d.port ?? 9100}` : '未记录 IP';
    case 'serial':
      return d.usbVendorId
        ? `串口 ${d.baudRate ?? 115200} bps · VID ${d.usbVendorId}`
        : `串口 ${d.baudRate ?? 115200} bps`;
    case 'bridge':
      return d.windowsPrinterName ? `Windows 队列「${d.windowsPrinterName}」` : '未选择 Windows 打印机';
    default:
      return '—';
  }
}

/**
 * 物理设备的**同一性判定键**（IA-2026-09-28 同名重复修复）。
 * id 每次链接都会重新生成，但同一台真机的寻址信息恒定——
 * 同键 = 同一台机器，链接多少次都只应有一行。取不到寻址信息时返回 null（退回按 id 判定）。
 */
export function deviceIdentityKey(
  d: Pick<LinkedPrinterDevice, 'protocol' | 'macAddress' | 'usbVendorId' | 'usbProductId' | 'ipAddress' | 'port' | 'windowsPrinterName'>
): string | null {
  switch (d.protocol) {
    case 'bluetooth':
      return d.macAddress ? `ble:${d.macAddress.trim().toUpperCase()}` : null;
    case 'usb':
    case 'serial':
      return d.usbVendorId ? `usb:${d.usbVendorId}:${d.usbProductId || ''}` : null;
    case 'network':
    case 'wifi':
      return d.ipAddress ? `net:${d.ipAddress.trim()}:${d.port ?? 9100}` : null;
    case 'bridge':
      return d.windowsPrinterName ? `bridge:${d.windowsPrinterName}` : null;
    default:
      return null;
  }
}

/**
 * 同名区分标签：多台同型号机（如几台「Printer_6BAD」）并排时，在名字后追加寻址尾段。
 * 无重名时原样返回，不额外加噪声。
 */
export function deviceLabelDistinct(d?: LinkedPrinterDevice | null, all?: LinkedPrinterDevice[] | null): string {
  if (!d) return '—';
  const label = deviceLabel(d);
  if (!all || all.length < 2) return label;
  const tailOf = (x: LinkedPrinterDevice): string => {
    const addr = deviceAddress(x);
    const compact = addr.replace(/\s+/g, '');
    return compact.slice(-4).replace(/[^0-9A-Za-z\u4e00-\u9fff]/g, '') || x.id.slice(-4);
  };
  const sameName = all.filter((x) => deviceLabel(x) === label);
  if (sameName.length < 2) return label;
  return `${label}·${tailOf(d)}`;
}

/** 协议 → 徽章文案与配色（与工控令牌同族） */
export const PROTOCOL_META: Record<PrinterProtocol, { label: string; short: string; tone: string }> = {
  bluetooth: { label: '蓝牙 BLE', short: 'BLE', tone: 'bg-[#cbe6ff] text-[#001e30] border-[#006494]/30' },
  usb: { label: 'USB 直连', short: 'USB', tone: 'bg-[#EEF7EE] text-[#2C682C] border-[#C6E2C6]' },
  network: { label: '网口 LAN', short: 'LAN', tone: 'bg-[#e8e8e8] text-[#1a1c1c] border-[#c4c7c8]/60' },
  wifi: { label: 'WiFi 无线', short: 'WiFi', tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]' },
  serial: { label: '串口 COM', short: 'COM', tone: 'bg-[#F3E8FF] text-[#6B21A8] border-[#D8B4FE]' },
  /** 本机打印桥：走 Windows 打印队列 GDI，唯一能稳定出纸的通道 */
  bridge: { label: '本机打印桥', short: 'GDI', tone: 'bg-[#EEF7EE] text-[#2C682C] border-[#2C682C]/40' },
};

/** 网口 / WiFi 必须经由本机打印桥代连 TCP（浏览器无法发起任意 TCP 连接） */
export const requiresBridge = (p: PrinterProtocol): boolean => p === 'network' || p === 'wifi';

/** 该协议是否依赖浏览器设备授权（授权只在当前页面会话有效，刷新即失效） */
export const requiresUserGrant = (p: PrinterProtocol): boolean =>
  p === 'bluetooth' || p === 'usb' || p === 'serial';
