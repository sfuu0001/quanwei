/**
 * 档口打印集群 · P2 硬件指令层
 * ---------------------------------------------------------------------------
 * 关键约束（决定了本模块的形态）：
 *   本地打印桥走 **GDI PrintDocument**，而 GDI 只能"渲染一页画面交给驱动"，
 *   **无法向打印流注入裸 ESC/POS 字节**（切纸 / 蜂鸣 / 初始化都做不到）。
 *   因此控制指令只能走**裸字节信道**：网口/WiFi(TCP 9100)、蓝牙 BLE、USB。
 *
 * 传输选择（批次二，与出单 tunneling 一致）：
 *   网口 / WiFi 的裸字节**优先经本机打印桥代连 TCP RAW**（浏览器无法开 TCP 原始套接字），
 *   桥不可用才降级 HTTP RAW 直连，并在结果里如实说明本次没走桥。
 *   注意：这**不改变** `'bridge'` 信道的语义——GDI 依旧不支持裸指令，仍然明确拒绝。
 *
 * 已确认的产品决策（方案 A）：
 *   信道不支持时**不降级模拟、不假报成功**，而是明确返回不可用原因，
 *   由界面禁用按钮并提示「该信道（Windows 驱动/GDI）不支持切刀指令，请使用网口或蓝牙机」。
 *
 * 数据源以工程配置为准：`localStorage.obsidian_printer_stations` 的 PrinterStation。
 */
import type { PrinterStation } from '../types';
import { sendBytesToNetworkOrWifi } from './escpos';
// 无循环依赖：localPrintBridge.ts 无任何 import（纯 fetch 客户端），
// 仅在注释里提到过本文件，不存在反向引用，故可直接静态 import。
import { printTcpRawViaBridge } from './localPrintBridge';

export type ClusterAction =
  | 'printTest'
  | 'resetCutter'
  | 'feedPaper'
  | 'silenceBuzzer'
  /** 蜂鸣器鸣响（用于「信号寻向」：让目标机发声便于定位） */
  | 'buzzerOn'
  /** 初始化指令 1B 40（多数机型兼具唤醒/软复位效果） */
  | 'initDevice';

export type ActionChannel = 'network' | 'wifi' | 'bluetooth' | 'usb' | 'bridge' | 'unknown';

export interface ActionDispatchResult {
  ok: boolean;
  channel: ActionChannel;
  message: string;
}

// ---------------------------------------------------------------------------
// ESC/POS 指令构建（纯函数，零依赖）
// ---------------------------------------------------------------------------
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** 切纸：全切 / 半切。cutterMode 含「半」走半切，否则全切 */
export function buildCutBytes(halfCut = false): Uint8Array {
  return new Uint8Array([GS, 0x56, halfCut ? 0x01 : 0x00]);
}

/** 走纸 n 点（1B 4A n），n 上限 255 */
export function buildFeedDotsBytes(dots = 80): Uint8Array {
  return new Uint8Array([ESC, 0x4a, Math.max(1, Math.min(255, Math.round(dots)))]);
}

/** 走纸 n 行（1B 64 n） */
export function buildFeedLinesBytes(lines = 3): Uint8Array {
  return new Uint8Array([ESC, 0x64, Math.max(1, Math.min(255, Math.round(lines)))]);
}

/** 蜂鸣器开 / 关（1B 42 n m；00 00 为关闭） */
export function buildBuzzerBytes(on: boolean): Uint8Array {
  return on ? new Uint8Array([ESC, 0x42, 0x05, 0x05]) : new Uint8Array([ESC, 0x42, 0x00, 0x00]);
}

/** 初始化（1B 40）—— 多数机型同时具备唤醒效果 */
export function buildInitBytes(): Uint8Array {
  return new Uint8Array([ESC, 0x40]);
}

/** 拼接多段指令 */
export function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/** 按操作构建指令包（printTest 不在此处理，它需要完整自检排版） */
export function buildActionBytes(action: ClusterAction, station?: PrinterStation | null): Uint8Array | null {
  const halfCut = /半/.test(station?.modelBrand ?? '') || /半/.test(String((station as any)?.cutterMode ?? ''));
  switch (action) {
    case 'resetCutter':
      // 先走纸让切刀位就绪，再切纸
      return concatBytes(buildFeedDotsBytes(80), buildCutBytes(halfCut));
    case 'feedPaper':
      return concatBytes(buildInitBytes(), buildFeedLinesBytes(3));
    case 'silenceBuzzer':
      return buildBuzzerBytes(false);
    case 'buzzerOn':
      return buildBuzzerBytes(true);
    case 'initDevice':
      return buildInitBytes();
    case 'printTest':
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 信道判定 —— 以工程配置 connectionType 为准
// ---------------------------------------------------------------------------
export function resolveChannel(station?: PrinterStation | null): ActionChannel {
  if (!station) return 'unknown';
  const ct = station.connectionType;
  if (ct === 'network') return 'network';
  if (ct === 'wifi') return 'wifi';
  if (ct === 'bluetooth') return 'bluetooth';
  if (ct === 'usb') return 'usb';
  // 显式绑定到本机打印桥（Windows 打印队列 / GDI）——必须排在 IP 兜底判定之前，
  // 否则残留的 deviceIp 会把它误判成网口，从而走 TCP 裸字节（GDI 打印机根本不听 9100）。
  if (ct === 'bridge') return 'bridge';
  // 未声明连接方式但配置了 IP → 按网口处理；否则视为本机桥/Windows 驱动
  if (station.deviceIp && /^\d+\.\d+\.\d+\.\d+$/.test(station.deviceIp)) return 'network';
  return 'bridge';
}

/** 方案 A 的诚实提示语 */
export const BRIDGE_UNSUPPORTED_MESSAGE =
  '该信道（Windows 驱动/GDI）不支持切刀指令，请使用网口或蓝牙机';
export const BLE_HANDLE_REQUIRED_MESSAGE =
  '蓝牙机需要在蓝牙管理中先建立 GATT 连接，控制台暂不能直接下发指令';
export const USB_HANDLE_REQUIRED_MESSAGE =
  'USB 机需要在设备管理中先完成 WebUSB 授权，控制台暂不能直接下发指令';

/** 该节点在当前信道下是否可以下发控制指令（供界面决定是否禁用按钮） */
export function isActionSupported(station?: PrinterStation | null): boolean {
  const ch = resolveChannel(station);
  return ch === 'network' || ch === 'wifi';
}

// ---------------------------------------------------------------------------
// 分派器
// ---------------------------------------------------------------------------
export async function dispatchClusterAction(
  action: ClusterAction,
  station?: PrinterStation | null
): Promise<ActionDispatchResult> {
  const channel = resolveChannel(station);

  if (channel === 'bridge' || channel === 'unknown') {
    return { ok: false, channel, message: BRIDGE_UNSUPPORTED_MESSAGE };
  }
  if (channel === 'bluetooth') {
    return { ok: false, channel, message: BLE_HANDLE_REQUIRED_MESSAGE };
  }
  if (channel === 'usb') {
    return { ok: false, channel, message: USB_HANDLE_REQUIRED_MESSAGE };
  }

  // 网口 / WiFi：真实裸字节下发
  // 传输选择与出单 tunneling（stationTicketDispatch · L2）保持一致：
  // 浏览器无法开 TCP 原始套接字，故 **本机打印桥代连 TCP RAW 优先**，
  // 桥不可用才降级 HTTP RAW 直连，并在结果里如实说明本次没走桥。
  const bytes = buildActionBytes(action, station);
  if (!bytes) {
    return { ok: false, channel, message: `${action} 需要完整排版内容，请使用「出纸测试」` };
  }
  const ip = station?.deviceIp ?? '';
  const port = station?.port ?? 9100;
  // 未配置 IP 时 sendBytesToNetworkOrWifi 会直接 throw，那样就走不到
  // 下方「两路都尝试过」的诚实报错，故在此先明确拦下（与 L2 同口径）。
  if (!ip.trim()) {
    return { ok: false, channel, message: '该档口未配置 IP，无法下发（请在卡片上「绑定设备」或补全 IP 后重试）' };
  }
  try {
    // ① 首选：本机打印桥代连 TCP RAW
    const viaBridge = await printTcpRawViaBridge(ip, port, bytes);
    if (viaBridge.ok) {
      return { ok: true, channel, message: `指令已下发（本机打印桥代连 ${ip}:${port}）` };
    }
    // ② 降级：桥不可用时退回 HTTP RAW 直连 —— 成功也要说明未走桥
    const legacy = await sendBytesToNetworkOrWifi(ip, port, bytes);
    if (legacy.success) {
      return {
        ok: true,
        channel,
        message: `指令已下发（本次未走打印桥，降级 HTTP RAW 直连 ${ip}:${port}）`
      };
    }
    // ③ 两路皆失败：明确报错，不掩盖任一路
    return {
      ok: false,
      channel,
      message:
        `下发失败：本机桥代连 TCP RAW 与 HTTP RAW 直连两路均已尝试，均未送达 ${ip}:${port}` +
        `（桥：${viaBridge.error || '未返回原因'}；直连：${legacy.message}）`
    };
  } catch (e: any) {
    return { ok: false, channel, message: `下发异常: ${e?.message || '通信中断'}` };
  }
}
