/**
 * 打印设备接口能力档案 · 数据层 / 探测层
 * 编号: OPT-PRT-2026-002 · 批次五（数据层 / 探测层）
 * ---------------------------------------------------------------------------
 * 本文件是「设备接口适配总览」的**唯一数据出口**，界面层（P6）只消费下面三个导出：
 *   · getHostCapabilityReport()  —— A 层：宿主（浏览器 / 运行环境）能力
 *   · buildInterfaceProfile(dev) —— B 层：这台机器物理上有哪些口
 *   · probeSingleInterface(kind) —— C 层：这一条链路此刻通不通
 *
 * 三层能力模型（设计文档 §1），**不可混谈** —— 这正是原 `checkHardwareCapabilities()`
 * 出 bug 的根因：它读的是 A 层（有没有 Web API），却被当成 B/C 层（这台机器能不能连）来用。
 *   A 宿主能力   = 我这个环境有没有某种 Web API
 *   B 设备能力   = 这台机器物理上有哪些口
 *   C 链路可用性 = 这条链路此刻通不通
 *
 * 铁律（契约 printerInterfaceProfile.ts + 设计文档 §9）：
 *   · 状态只能用 verified / blocked / unknown / absent 四个词；
 *   · **没探测过的一律 unknown + source:'spec'**，严禁把「理论上应该行」写成 verified；
 *   · probeMs 只在**真实测量**到时写，测不到就留空 —— 绝不编造耗时。
 *
 * 已知客观限制（写死在判断里，不要试图绕开）：
 *   · 浏览器不能开原始 TCP → 网口 / WiFi 的真实握手**必须**经本机打印桥代连；
 *   · 浏览器不能无手势调用 requestDevice / requestPort → 蓝牙 / 串口无法自动验证；
 *   · USB 端口一旦被 Windows 装成打印机，spooler 持有端口，WebUSB claimInterface 必失败。
 */
import type {
  EvidenceSource,
  HostCapabilityReport,
  InterfaceEvidence,
  InterfaceKind,
  InterfaceSlot,
  InterfaceState,
  PrinterInterfaceProfile,
} from '../types/printerInterfaceProfile';
import {
  INTERFACE_KINDS,
  INTERFACE_LABELS,
  unknownSlot,
} from '../types/printerInterfaceProfile';
import type { LinkedPrinterDevice } from '../types/linkedPrinter';
import { deviceLabel } from '../types/linkedPrinter';
import { probeLocalBridge, linkProbeViaBridge, listBridgePrinters } from './localPrintBridge';
import { COMMON_PRINTER_USB_FILTERS } from './printerAutoDetectEngine';
import { isSessionAvailable } from './linkedPrinterStore';

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/** 单次 TCP 握手超时（交给桥执行） */
const PROBE_TIMEOUT_MS = 3000;

/**
 * 握手结果保鲜期（设计文档 §9「这条最容易失守」）：
 * 最后一次 handshake 成功 ≠ 现在还通。超过阈值一律降级为「待重新确认」，
 * 避免「设备已掉线、界面还全绿」。
 */
const VERIFIED_FRESH_MS = 30_000;

/** 型号档案库尚未建立时的默认说明（source 一律 'spec'） */
const NO_SPEC_REASON = '型号档案未收录此机型，且未经实机探测 —— 不作结论（待确认）';

/** TCP 握手只能证明 IP 可达，无法区分有线 / 无线 —— 这条必须始终如实告知 */
const IP_AMBIGUOUS_REASON = 'TCP 握手只能证明该 IP 可达，无法区分 RJ45 有线与 WiFi 无线';

/** USB 被 spooler 占用的替代建议（blocked 场景统一文案） */
const USB_SPOOLER_REASON =
  '端口一旦被 Windows 装成打印机，spooler 即持有该端口，WebUSB claimInterface 必然失败 —— 建议改走本机打印桥';

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/** 环境是否具备某个 navigator Web API（不做任何「因此能连」的推断） */
function hasWebApi(key: 'bluetooth' | 'usb' | 'serial'): boolean {
  if (typeof navigator === 'undefined') return false;
  return !!(navigator as any)[key];
}

/**
 * 构造槽位。契约里的 `unknownSlot()` / `absentSlot()` 只覆盖两种最简形态，
 * 这里统一入口以便带上 probeMs / reason（字段与契约完全一致，不新增字段）。
 */
function mkSlot(
  state: InterfaceState,
  source: EvidenceSource,
  extra?: { probeMs?: number; reason?: string; at?: number }
): InterfaceSlot {
  const evidence: InterfaceEvidence = { source, at: extra?.at ?? Date.now() };
  // 只写真实测到的耗时：非有限数 / 未测到 → 保持 undefined
  if (typeof extra?.probeMs === 'number' && Number.isFinite(extra.probeMs)) {
    evidence.probeMs = Math.round(extra.probeMs);
  }
  if (extra?.reason) evidence.reason = extra.reason;
  return { state, evidence };
}

/** 设备登记的协议 → 接口格（LinkedPrinterDevice.protocol 与 InterfaceKind 的对齐） */
function protocolToKind(p: LinkedPrinterDevice['protocol']): InterfaceKind {
  switch (p) {
    case 'network':
      return 'wan';
    case 'wifi':
      return 'wifi';
    case 'usb':
      return 'usb';
    case 'serial':
      return 'serial';
    case 'bluetooth':
      return 'bluetooth';
    case 'bridge':
    default:
      return 'bridge';
  }
}

/** VID / PID 字符串（'0x0416' / '0416'）→ 数字 */
function parseHexId(v?: string): number | undefined {
  if (!v) return undefined;
  const s = String(v).trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{1,4}$/.test(s)) return undefined;
  return parseInt(s, 16);
}

/** 该 VID 是否落在已知票据机 VID 表内（复用 printerAutoDetectEngine 的现成资产） */
function isKnownPrinterVid(vendorId?: number): boolean {
  if (typeof vendorId !== 'number') return false;
  return COMMON_PRINTER_USB_FILTERS.some((f) => (f as { vendorId?: number }).vendorId === vendorId);
}

/** USB 打印机类接口 classCode（0x07），取自 printerAutoDetectEngine 已有的过滤表首项 */
const PRINTER_INTERFACE_CLASS = (COMMON_PRINTER_USB_FILTERS[0] as { classCode?: number }).classCode ?? 0x07;

/**
 * 取最近一次**成功**且**新鲜**的历史握手（LinkedPrinterDevice.lastHandshake）。
 * 过期或时间戳不可解析 → 返回 null（调用方应回落为 unknown，不得沿用旧结论）。
 */
function handshakeFresh(device: LinkedPrinterDevice): { at: number; latencyMs?: number } | null {
  const h = device.lastHandshake;
  if (!h || !h.ok) return null;
  const at = Date.parse(h.at);
  if (!Number.isFinite(at)) return null;
  if (Date.now() - at > VERIFIED_FRESH_MS) return null;
  return { at, latencyMs: typeof h.latencyMs === 'number' ? h.latencyMs : undefined };
}

/**
 * modelKey 推导：型号档案库**尚未建立**（待确认），此处仅由登记的型号 / 硬件名做品牌族归一，
 * 不做「反查真机型号」的推断 —— 它只用于档案分组，不得当作真机核对结论。
 */
const BRAND_KEY_RULES: [RegExp, string][] = [
  [/xprinter|芯烨/, 'xprinter'],
  [/gprinter|gp-|佳博/, 'gprinter'],
  [/epson|爱普生|tm-/, 'epson'],
  [/rongta|容大/, 'rongta'],
  [/sunmi|商米/, 'sunmi'],
  [/hprt|汉印/, 'hprt'],
  [/jolimark|映美/, 'jolimark'],
];
function deriveModelKey(device: LinkedPrinterDevice): string {
  const text = `${device.modelBrand || ''} ${device.hardwareName || ''}`.toLowerCase();
  const hit = BRAND_KEY_RULES.find(([re]) => re.test(text));
  const width = device.paperWidth === '58mm' ? '58' : '80';
  return hit ? `${hit[1]}-${width}` : `pos-${width}-generic`;
}

// ---------------------------------------------------------------------------
// C 层：单条链路的真实探测
// ---------------------------------------------------------------------------

/**
 * 经本机打印桥做一次真实 TCP 握手（浏览器无法开原始 TCP，这是唯一真实口径）。
 * 桥离线时 linkProbeViaBridge 会如实返回失败原因，不做任何乐观兜底。
 */
async function tcpProbe(
  ip: string,
  port: number,
  timeoutMs = PROBE_TIMEOUT_MS
): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
  const r = await linkProbeViaBridge(ip, port, timeoutMs).catch(() => null);
  if (!r) return { ok: false, error: '打印桥探测未返回结果（异常中断）' };
  return {
    ok: !!r.ok,
    latencyMs: typeof r.latencyMs === 'number' ? r.latencyMs : undefined,
    error: r.ok ? undefined : r.error || `${ip}:${port} TCP 握手失败（目标无响应）`,
  };
}

/**
 * 网口 / WiFi 格探测（一次真实 TCP 握手 → 出两格）。
 * @param declare 该设备**登记**的 IP 类通道：
 *   · 'wan' / 'wifi' —— 与登记一致的那格才判 verified，另一格保持 unknown（IP 无法区分有线/无线）；
 *   · 'none'         —— 该设备登记的协议不是 IP 类（却填了 IP），无法判定属于哪个口；
 *   · 与 kind 相同   —— 用户显式点这一格来验（probeSingleInterface 走这条）。
 */
async function probeIpSlots(
  ip: string,
  port: number,
  declare: 'wan' | 'wifi' | 'none' | InterfaceKind
): Promise<{ wan: InterfaceSlot; wifi: InterfaceSlot }> {
  const r = await tcpProbe(ip, port);
  return {
    wan: ipSlotFromResult('wan', ip, port, r, declare),
    wifi: ipSlotFromResult('wifi', ip, port, r, declare),
  };
}

/** 由**一次真实握手结果**推导某一格的状态（两格共用同一次测量，不做重复握手） */
function ipSlotFromResult(
  kind: 'wan' | 'wifi',
  ip: string,
  port: number,
  r: { ok: boolean; latencyMs?: number; error?: string },
  declare: 'wan' | 'wifi' | 'none' | InterfaceKind
): InterfaceSlot {
  const addr = `${ip}:${port}`;

  if (r.ok) {
    const ms = r.latencyMs;
    if (declare === kind) {
      // WiFi 格：握手是真的，但「这一跳是无线」仍无法由 TCP 证明，如实标注
      return mkSlot('verified', 'probed', {
        probeMs: ms,
        reason: kind === 'wifi' ? `${IP_AMBIGUOUS_REASON}；按登记 / 指定的无线口径标记（待确认）` : undefined,
      });
    }
    if (declare === 'none') {
      return mkSlot('unknown', 'probed', {
        probeMs: ms,
        reason: `${addr} 握手成功${ms != null ? `（${ms}ms）` : ''}，但该设备登记的协议不是网口 / WiFi，无法判定此 IP 属于本机哪个口（待确认）`,
      });
    }
    return mkSlot('unknown', 'probed', {
      probeMs: ms,
      reason: `${addr} 握手成功${ms != null ? `（${ms}ms）` : ''}；${IP_AMBIGUOUS_REASON}，该机登记为「${INTERFACE_LABELS[declare as InterfaceKind] || declare}」，本格未确认`,
    });
  }

  // 握手失败：如实报 blocked，带上真实原因（桥离线时原因里含「请先启动 PrintBridge」）
  return mkSlot('blocked', 'probed', {
    probeMs: r.latencyMs,
    reason: `${addr} 不可用：${r.error || '目标无响应'}`,
  });
}

/**
 * USB 格探测（非交互：只用**已授权**设备，不弹窗 —— requestDevice 必须用户手势）。
 * 真实尝试 claimInterface：
 *   · 成功 → verified（耗时实测），并立即 release 归还端口；
 *   · 失败 → blocked，原因指向 spooler 占用 + 改走本机打印桥（这是实测事实，不是推测）。
 * 没有已授权句柄 / 未记录 VID → unknown（不猜「应该能连」）。
 */
async function probeUsbSlot(vidPid?: { vid?: number; pid?: number }): Promise<InterfaceSlot> {
  if (!hasWebApi('usb')) {
    return mkSlot('absent', 'spec', { reason: '当前环境没有 WebUSB API，此通道不存在' });
  }
  if (vidPid?.vid == null) {
    return mkSlot('unknown', 'spec', {
      reason: `未记录 USB VID / PID，无法定位是哪一台 USB 设备（不做跨设备臆测）；如需验证请点「扫描 USB」授权。${USB_SPOOLER_REASON}`,
    });
  }

  const usb = (navigator as any).usb;
  let authorized: any[] = [];
  try {
    authorized = (await usb.getDevices()) || [];
  } catch (e: any) {
    return mkSlot('unknown', 'spec', {
      reason: `WebUSB 枚举失败：${e?.message || e}（多为权限策略 / iframe 沙箱限制，请在独立标签页打开）`,
    });
  }

  const target = authorized.find(
    (d) =>
      d?.vendorId === vidPid.vid && (vidPid.pid == null || vidPid.pid === d?.productId)
  );
  if (!target) {
    return mkSlot('unknown', 'spec', {
      reason: authorized.length
        ? `当前页面已授权的 USB 设备中没有 VID ${'0x' + (vidPid.vid as number).toString(16)} 的那一台，需点「扫描 USB」重新授权（授权仅当前会话有效，刷新即失效）`
        : `当前页面没有任何已授权的 USB 设备，需用户点击授权（requestDevice 必须用户手势）；${USB_SPOOLER_REASON}`,
    });
  }

  // 真实 claim 尝试：优先打印机类接口（class 0x07），否则退 0 号接口
  const ifaces: any[] = target.configurations?.[0]?.interfaces || [];
  const printerIface = ifaces.find((i) => i?.alternate?.interfaceClass === PRINTER_INTERFACE_CLASS);
  const ifaceNumber = printerIface?.interfaceNumber ?? ifaces[0]?.interfaceNumber ?? 0;

  const t0 = nowMs();
  try {
    await target.open();
    await target.claimInterface(ifaceNumber);
    const ms = nowMs() - t0;
    // 立即归还端口，不占用设备的正常打印通道
    try {
      await target.releaseInterface(ifaceNumber);
      await target.close();
    } catch {
      /* 归还失败不影响已取得的真实结论 */
    }
    return mkSlot('verified', 'probed', {
      probeMs: ms,
      reason: isKnownPrinterVid(target.vendorId)
        ? undefined
        : '该 USB 设备的 VID 不在已知票据机 VID 表内（可能不是票据机），出纸前请先试打一张',
    });
  } catch (e: any) {
    const ms = nowMs() - t0;
    try {
      await target.close();
    } catch {
      /* ignore */
    }
    return mkSlot('blocked', 'probed', {
      probeMs: ms,
      reason: `WebUSB claimInterface 失败（${e?.message || e}）：${USB_SPOOLER_REASON}`,
    });
  }
}

/**
 * 本机打印桥格探测：真实枚举 Windows 打印队列（这是本机**唯一能稳定出纸**的通道）。
 * 未指定队列名时只回答「桥在不在、有几个队列可选」，不对某一台机器下结论。
 */
async function probeBridgeSlot(windowsPrinterName?: string): Promise<InterfaceSlot> {
  const t0 = nowMs();
  const res = await listBridgePrinters().catch(() => null);
  const ms = nowMs() - t0;

  if (!res || !res.ok) {
    return mkSlot('blocked', 'probed', {
      probeMs: ms,
      reason: `本机打印桥不可用：${res?.error || '未运行'}。请先在收银电脑启动 PrintBridge（本机打印桥是本环境唯一能稳定出纸的通道）`,
    });
  }

  const queues = res.printers || [];
  const name = String(windowsPrinterName || '').trim();

  if (!name) {
    return queues.length
      ? mkSlot('unknown', 'probed', {
          probeMs: ms,
          reason: `打印桥在线，已枚举到 ${queues.length} 个 Windows 队列${res.defaultPrinter ? `（默认：${res.defaultPrinter}）` : ''}，但本机未指定要用的队列 —— 选一个即可验证`,
        })
      : mkSlot('blocked', 'probed', {
          probeMs: ms,
          reason: '打印桥在线，但未枚举到任何 Windows 打印机队列 —— 请先在 Windows 中安装打印机驱动',
        });
  }

  const hit = queues.find((q) => q.name === name);
  if (!hit) {
    return mkSlot('blocked', 'probed', {
      probeMs: ms,
      reason: `Windows 打印队列「${name}」未出现在打印桥枚举结果中 —— 请确认驱动已安装，或打印机名是否被改名 / 重装`,
    });
  }
  if (hit.valid === false) {
    return mkSlot('blocked', 'probed', {
      probeMs: ms,
      reason: `Windows 打印队列「${name}」当前状态不可用（valid=false），请检查打印机是否离线 / 缺纸 / 暂停`,
    });
  }
  return mkSlot('verified', 'probed', {
    probeMs: ms,
    reason: `Windows 队列「${name}」${hit.printableWidthMm ? ` · 可打印宽 ${hit.printableWidthMm}mm` : ''}${hit.isDefault ? ' · 默认打印机' : ''}`,
  });
}

/**
 * USB 格（带设备上下文）：真实 claim 尝试优先；
 * 拿不到句柄时，只有「保鲜期内 + 会话仍有效」的历史握手才敢沿用 verified，其余回落 unknown。
 */
async function usbSlotFor(device: LinkedPrinterDevice): Promise<InterfaceSlot> {
  if (!hasWebApi('usb')) {
    return mkSlot('absent', 'spec', { reason: '当前环境没有 WebUSB API，此通道不存在' });
  }
  const vidPid = { vid: parseHexId(device.usbVendorId), pid: parseHexId(device.usbProductId) };
  const probed = await probeUsbSlot(vidPid);
  if (probed.state === 'verified' || probed.state === 'blocked') return probed; // 真实探测结论优先

  if (device.protocol !== 'usb' && device.protocol !== 'serial') return probed;

  const fresh = handshakeFresh(device);
  if (fresh && typeof fresh.latencyMs === 'number' && isSessionAvailable(device.id)) {
    return mkSlot('verified', 'probed', { probeMs: fresh.latencyMs, at: fresh.at });
  }
  return unknownSlot(
    'probed',
    device.lastHandshake?.ok
      ? '上次 USB 握手已超过 30 秒保鲜阈值，或会话授权已失效（WebUSB 授权刷新即失效）—— 请重新握手'
      : `未持有可验证的 USB 句柄：${probed.evidence.reason || '需用户点击授权'}`
  );
}

// ---------------------------------------------------------------------------
// 导出 ①：A 层 —— 宿主能力报告
// ---------------------------------------------------------------------------

/**
 * 只回答「**我这个运行环境**支持哪些 Web API」，不回答「这台打印机能不能连」。
 *
 * 与原 `checkHardwareCapabilities()` 的关键差别：
 *   · 网口链路**不再硬编码 supported** —— 它由 `probeLocalBridge().online` 决定，
 *     桥离线就是 blocked（浏览器不能开 TCP，必经 127.0.0.1 桥代连）；
 *   · USB 有 `navigator.usb` 也不报「能用」 —— 端口被 Windows spooler 占用后
 *     claimInterface 必失败，故为 blocked 并给出「建议改走本机打印桥」；
 *   · 蓝牙 / 串口：有 API 但**未做握手**，一律 unknown（不做任何乐观推断）。
 */
export async function getHostCapabilityReport(): Promise<HostCapabilityReport> {
  const hasBluetooth = hasWebApi('bluetooth');
  const hasUsb = hasWebApi('usb');
  const hasSerial = hasWebApi('serial');

  const t0 = nowMs();
  const bridge = await probeLocalBridge().catch(() => null);
  const bridgeMs = Math.round(nowMs() - t0);
  const bridgeOnline = !!bridge?.online;

  // A 层四格：只有「经桥的网口链路」有真实握手依据，其余一律不以 verified 自居
  const networkViaBridge: InterfaceState = bridgeOnline ? 'verified' : 'blocked';
  const usb: InterfaceState = hasUsb ? 'blocked' : 'absent';
  const bluetooth: InterfaceState = hasBluetooth ? 'unknown' : 'absent';
  const serial: InterfaceState = hasSerial ? 'unknown' : 'absent';

  const parts: string[] = [
    bridgeOnline
      ? `本机打印桥：在线（握手 ${bridgeMs}ms${bridge?.printer ? ` · 默认队列 ${bridge.printer}` : ''}）`
      : `本机打印桥：离线（${bridge?.error || '未运行'}）→ 网口 / WiFi 链路需先启动 PrintBridge`,
    hasUsb
      ? `WebUSB：有 API，但 ${USB_SPOOLER_REASON}`
      : 'WebUSB：当前环境无此 API（需 Chrome / Edge + HTTPS 安全上下文）',
    hasBluetooth
      ? 'Web Bluetooth：有 API，但需用户手势授权、且授权仅当前页面会话有效 —— 未握手前不作结论'
      : 'Web Bluetooth：当前环境无此 API',
    hasSerial
      ? 'Web Serial：有 API，但需用户手势选择端口（自动阶段无法验证），且常被驱动占用'
      : 'Web Serial：当前环境无此 API',
  ];

  return {
    bluetooth,
    usb,
    serial,
    networkViaBridge,
    bridgeOnline,
    details: parts.join(' · '),
  };
}

// ---------------------------------------------------------------------------
// 导出 ②：B 层 —— 一台设备的接口能力档案
// ---------------------------------------------------------------------------

/**
 * 为**一台已链接设备**生成六格接口档案。
 *
 * 判定顺序（先真实探测，探不到才回落历史，再回落 unknown）：
 *   ① 该设备登记通道对应的那格 → 真实探测（IP 走桥 TCP / USB 走 claim / 桥格走队列枚举）；
 *   ② 探不到（需用户手势 / 无句柄）→ 看保鲜期内的历史握手（且会话有效）；
 *   ③ 都没有 → unknown + 可行动原因。**绝不因为「这类机器通常有这个口」而判 verified。**
 */
export async function buildInterfaceProfile(
  device: LinkedPrinterDevice
): Promise<PrinterInterfaceProfile> {
  // 初始态：六格全部 unknown + source 'spec'（型号档案未收录，未探测就不下结论）
  const slots = {} as Record<InterfaceKind, InterfaceSlot>;
  for (const k of INTERFACE_KINDS) slots[k] = unknownSlot('spec', NO_SPEC_REASON);

  const kind = protocolToKind(device.protocol);

  // ---- ①②⑤ 并发：IP 握手 / USB claim / 桥队列枚举三条链路互不依赖，串行会累加超时 ----
  const ip = String(device.ipAddress || '').trim();
  const declare: 'wan' | 'wifi' | 'none' =
    device.protocol === 'network' ? 'wan' : device.protocol === 'wifi' ? 'wifi' : 'none';

  const [ipSlots, usbSlot, bridgeSlot] = await Promise.all([
    ip ? probeIpSlots(ip, device.port ?? 9100, declare) : Promise.resolve(null),
    usbSlotFor(device),
    probeBridgeSlot(device.windowsPrinterName),
  ]);

  if (ipSlots) {
    slots.wan = ipSlots.wan;
    slots.wifi = ipSlots.wifi;
  } else {
    // 没登记 IP 就不探（不扫 DEFAULT_LAN_PROBE_IPS —— 那属于「发现新设备」，
    // 不是「这台设备有哪些口」，混进来会把别人的 IP 算到这台机器头上）
    const noIp = '未记录 IP 地址，无法做网口 / WiFi 探测（可先在设备里补 IP 或点此格手动探测）';
    slots.wan = unknownSlot('spec', noIp);
    slots.wifi = unknownSlot('spec', noIp);
  }
  slots.usb = usbSlot;

  // ---- ③ 串口：必须用户手势 requestPort，自动阶段无法验证 ----
  if (!hasWebApi('serial')) {
    slots.serial = mkSlot('absent', 'spec', { reason: '当前环境没有 Web Serial API，此通道不存在' });
  } else if (device.protocol === 'serial') {
    const fresh = handshakeFresh(device);
    if (fresh && typeof fresh.latencyMs === 'number' && isSessionAvailable(device.id)) {
      slots.serial = mkSlot('verified', 'probed', { probeMs: fresh.latencyMs, at: fresh.at });
    } else {
      slots.serial = unknownSlot(
        'probed',
        device.lastHandshake?.ok
          ? '上次串口握手已超过 30 秒保鲜阈值，或会话授权已失效 —— 请重新握手'
          : 'Web Serial 必须由用户手势调用 requestPort() 选择端口，自动阶段无法验证；USB 转串口同样常被驱动占用 → 建议改走本机打印桥'
      );
    }
  } else {
    slots.serial = unknownSlot('spec', '未做串口枚举，不能断定该机型有无串口（老机型 / 厨房机常见）');
  }

  // ---- ④ 蓝牙：必须用户手势 requestDevice，自动阶段无法验证 ----
  if (!hasWebApi('bluetooth')) {
    slots.bluetooth = mkSlot('absent', 'spec', {
      reason: '当前环境没有 Web Bluetooth API（需 Chrome / Edge + HTTPS 安全上下文）',
    });
  } else if (kind === 'bluetooth') {
    const fresh = handshakeFresh(device);
    if (fresh && typeof fresh.latencyMs === 'number' && isSessionAvailable(device.id)) {
      slots.bluetooth = mkSlot('verified', 'probed', { probeMs: fresh.latencyMs, at: fresh.at });
    } else {
      slots.bluetooth = unknownSlot(
        'probed',
        device.lastHandshake?.ok
          ? '上次 GATT 握手已超过 30 秒保鲜阈值，或会话授权已失效（Web Bluetooth 授权刷新即失效）—— 请重新握手'
          : 'Web Bluetooth 必须由用户手势调用 requestDevice() 选择设备，自动阶段无法验证'
      );
    }
  } else {
    slots.bluetooth = unknownSlot('spec', '未做 BLE 扫描，不能断定该机型有无蓝牙口（便携款常有、桌面款多无）');
  }

  // ---- ⑤ 本机打印桥（并发阶段已取得结果）----
  slots.bridge = bridgeSlot;

  return {
    modelKey: deriveModelKey(device),
    displayName: deviceLabel(device),
    paperWidth: device.paperWidth === '58mm' ? '58mm' : '80mm',
    interfaces: slots,
  };
}

// ---------------------------------------------------------------------------
// 导出 ③：C 层 —— 单格按需探测（界面「点此探测」入口）
// ---------------------------------------------------------------------------

/**
 * 探测**某一个接口格**（无设备上下文版）。
 *
 * 语义说明：用户点哪一格，就是要把这一格当目标验 —— 因此 IP 类格子传了 ip 且握手成功，
 * 返回 verified（WiFi 格附「TCP 无法区分有线/无线」的如实备注）。
 * 蓝牙 / 串口因浏览器强制要求用户手势，**不能自动探测** —— 返回 unknown 并说明，
 * 绝不用随机数伪造「已连通」。
 */
export async function probeSingleInterface(
  kind: InterfaceKind,
  addr: { ip?: string; port?: number } = {}
): Promise<InterfaceSlot> {
  switch (kind) {
    case 'wan':
    case 'wifi': {
      const ip = String(addr.ip || '').trim();
      if (!ip) {
        return unknownSlot(
          'spec',
          '未提供 IP：网口 / WiFi 需经本机打印桥代连 TCP 才能真实握手，无法凭空判断'
        );
      }
      // 用户显式验这一格 → declare 与 kind 一致（握手真实，只用这一格的结果）
      const port = addr.port ?? 9100;
      const r = await tcpProbe(ip, port);
      return ipSlotFromResult(kind, ip, port, r, kind);
    }

    case 'usb':
      return probeUsbSlot();

    case 'serial':
      return hasWebApi('serial')
        ? unknownSlot(
            'spec',
            'Web Serial 必须由用户手势调用 requestPort() 选择端口，自动探测无法进行；USB 转串口常被系统驱动占用 → 建议改走本机打印桥'
          )
        : mkSlot('absent', 'spec', { reason: '当前环境没有 Web Serial API，此通道不存在' });

    case 'bluetooth':
      return hasWebApi('bluetooth')
        ? unknownSlot(
            'spec',
            'Web Bluetooth 必须由用户手势调用 requestDevice() 选择设备，自动探测无法进行；GATT 授权仅当前页面会话有效，刷新需重新握手'
          )
        : mkSlot('absent', 'spec', {
            reason: '当前环境没有 Web Bluetooth API（需 Chrome / Edge + HTTPS 安全上下文）',
          });

    case 'bridge':
      return probeBridgeSlot();

    default:
      return unknownSlot('spec', NO_SPEC_REASON);
  }
}
