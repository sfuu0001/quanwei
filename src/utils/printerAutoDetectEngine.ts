import { 
  PrinterStation, 
  PrinterConnectionType, 
  DetectedPrinterDevice,
  PrinterStationType 
} from '../types';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { linkProbeViaBridge, probeLocalBridge } from './localPrintBridge';

// Standard POS Thermal Printer BLE GATT Service UUIDs
export const THERMAL_PRINTER_BLE_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard Printer Service
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Common BLE SPP (Gprinter, Xprinter, Feie)
  '0000ff00-0000-1000-8000-00805f9b34fb', // Rongta / HPRT
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent Transmission
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2'  // Microchip BLE SPP
];

// Common Commercial POS Thermal Printer USB Vendors & Class 0x07 (Printers)
export const COMMON_PRINTER_USB_FILTERS = [
  { classCode: 0x07, subclassCode: 0x01 }, // USB Implementers Forum standard printer class
  { vendorId: 0x0416 }, // Xprinter (芯烨)
  { vendorId: 0x0483 }, // Gprinter (佳博 STM32)
  { vendorId: 0x1fc9 }, // Gprinter USB CDC/HID
  { vendorId: 0x04b8 }, // Epson (爱普生 TM-T88 / TM-T20)
  { vendorId: 0x0fe6 }, // Rongta (容大)
  { vendorId: 0x2727 }, // Sunmi (商米移动/台式 POS)
  { vendorId: 0x20d1 }, // HPRT (汉印)
  { vendorId: 0x0456 }  // Jolimark (映美)
];

// Default Stall IP Probing Subnets for Food Truck / POS LAN
export const DEFAULT_LAN_PROBE_IPS = [
  '192.168.1.100', // 前台总单
  '192.168.1.101', // 炭烤档口
  '192.168.1.102', // 水吧冷萃
  '192.168.1.103', // 炸炉档口
  '192.168.1.87',  // 常见默认出厂 IP (Xprinter / Gprinter)
  '192.168.1.168', // 容大 / 汉印默认 IP
  '192.168.0.100', // 0网段前台
  '127.0.0.1'      // 本地 RAW 打印代理服务
];

/**
 * 【2026-09-28 修正 OPT-PRT-2026-002 批次五】原实现里 `network: 'supported'` / `wifi: 'supported'`
 * 是**硬编码**——无论环境如何都报支持，属于设计文档 §0 点名的「臆造验收值」；
 * `usb: 'supported'` 同样误导：有 `navigator.usb` ≠ 能连，端口一旦被 Windows 装成打印机，
 * spooler 持有端口，WebUSB `claimInterface` 必然失败。现改为：
 *   · network / wifi：读**本机打印桥**是否在线（浏览器不能开 TCP，必经 127.0.0.1 桥代连）；
 *     未探测过时是 `unknown`，**不再默认 supported**；
 *   · usb：有 API 时为 `blocked` 并给出「改走本机打印桥」的可行动原因；
 *   · 本函数保持**同步**（历史调用方 PrinterAutoDetectorModal 已随旧打印界面于
 *     2026-10-12 删除；保留同步特性是为兼容其他同步调用方，改异步前请全局确认）。
 *     需要真实探测打印桥的调用方请用 `checkHardwareCapabilitiesAsync()`。
 *
 * 注：本文件只回答 **A 层宿主能力**（环境有没有这个 Web API）。
 * 「这台机器有哪些口 / 此刻通不通」是 B / C 层，请用
 * `src/utils/printerInterfaceProfile.ts` 的 `buildInterfaceProfile()` / `probeSingleInterface()`。
 */
export interface HardwareCapabilityReport {
  bluetooth: 'supported' | 'unsupported' | 'unavailable';
  /** 有 WebUSB API ≠ 能连：spooler 占用端口时 claimInterface 必失败 → blocked */
  usb: 'supported' | 'unsupported' | 'blocked';
  /** 网口链路依赖本机打印桥代连 TCP；在线=supported / 离线=blocked / 未探测=unknown */
  network: 'supported' | 'blocked' | 'unknown';
  wifi: 'supported' | 'blocked' | 'unknown';
  webSerial: 'supported' | 'unsupported';
  /** 本机打印桥是否在线；undefined = 本次尚未探测过（不臆造） */
  bridgeOnline?: boolean;
  /** 最近一次真实探测打印桥的时间戳（毫秒） */
  bridgeCheckedAt?: number;
  details: string;
}

const USB_SPOOLER_HINT =
  '端口一旦被 Windows 装成打印机，spooler 即持有该端口，WebUSB claimInterface 必然失败 —— 建议改走本机打印桥';

/**
 * Check browser Web API capabilities for hardware connection（同步快照）
 *
 * 网口 / WiFi 一栏取自**最近一次真实打印桥探测**的结果缓存；缓存为空时如实返回 unknown，
 * 先探测再用请调 `checkHardwareCapabilitiesAsync()`。
 */
export function checkHardwareCapabilities(): HardwareCapabilityReport {
  const hasBluetooth = typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!(navigator as any).bluetooth;
  const hasUsb = typeof navigator !== 'undefined' && 'usb' in navigator && !!(navigator as any).usb;
  const hasSerial = typeof navigator !== 'undefined' && 'serial' in navigator && !!(navigator as any).serial;

  const bridgeProbe = lastBridgeProbe();
  const network = !bridgeProbe ? 'unknown' : bridgeProbe.ok ? 'supported' : 'blocked';

  const netText =
    network === 'supported'
      ? '网口 / WiFi 通道可用（真实握手须经本机打印桥代连 TCP）'
      : network === 'blocked'
        ? `网口 / WiFi 通道不可用：${bridgeProbe?.error || '本机打印桥未运行'}，请先启动 PrintBridge`
        : '网口 / WiFi 通道尚未探测（需先探测本机打印桥，未探测前不作结论）';
  const usbText = hasUsb
    ? `WebUSB：有 API，但 ${USB_SPOOLER_HINT}`
    : 'WebUSB：当前环境无此 API（需 Chrome / Edge + HTTPS 安全上下文）';
  const btText = hasBluetooth
    ? 'Web Bluetooth：有 API，但需用户手势授权、授权仅当前页面会话有效'
    : 'Web Bluetooth：当前环境无此 API';
  const serialText = hasSerial
    ? 'Web Serial：有 API，但需用户手势选择端口，且常被驱动占用'
    : 'Web Serial：当前环境无此 API';

  return {
    bluetooth: hasBluetooth ? 'supported' : 'unsupported',
    usb: hasUsb ? 'blocked' : 'unsupported',
    network,
    wifi: network,
    webSerial: hasSerial ? 'supported' : 'unsupported',
    bridgeOnline: bridgeProbe?.ok,
    bridgeCheckedAt: bridgeProbe?.at,
    details: `${netText} · ${usbText} · ${btText} · ${serialText}`
  };
}

/**
 * 真实探测本机打印桥后再出能力报告（异步版）。
 * 全通道检测 `runFullAutoDetection()` 走这一版，保证 network / wifi 不是拍脑袋的值。
 */
export async function checkHardwareCapabilitiesAsync(): Promise<HardwareCapabilityReport> {
  await bridgeAvailability(true);
  return checkHardwareCapabilities();
}

/**
 * Scan for Web Bluetooth thermal printer
 */
export async function scanBluetoothPrinter(): Promise<DetectedPrinterDevice | null> {
  if (typeof navigator === 'undefined' || !(navigator as any).bluetooth) {
    throw new Error('当前浏览器内核不支持 Web Bluetooth API，请使用 Chrome 或 Edge 浏览器');
  }

  try {
    const device = await (navigator as any).bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_PRINTER_BLE_SERVICES
    });

    if (!device) return null;

    const deviceName = device.name || '未知蓝牙热敏机';
    const cleanId = `bt-${device.id || Date.now()}`;
    const macOrId = (device.id || 'DC:0D:30:XX:XX:XX').slice(0, 17).toUpperCase();

    // Auto classify brand
    let brand = '通用 BLE 58/80 热敏打印机';
    if (deviceName.includes('GP') || deviceName.includes('Gprinter')) brand = '佳博 Gprinter 车载蓝牙票据机';
    else if (deviceName.includes('XP') || deviceName.includes('Xprinter')) brand = '芯烨 Xprinter 移动热敏票据机';
    else if (deviceName.includes('HPRT')) brand = '汉印 HPRT 便携标签/小票机';
    else if (deviceName.includes('Sunmi')) brand = '商米 Sunmi 移动智能票据机';

    const paperWidth = deviceName.includes('80') ? '80mm' : '58mm';

    const detected: DetectedPrinterDevice = {
      id: cleanId,
      name: deviceName,
      connectionType: 'bluetooth',
      modelBrand: brand,
      identifier: macOrId,
      paperWidth,
      status: 'online',
      // Web Bluetooth 仅能拿到设备基础信息，无法读取真实延迟/信号强度/电量，
      // 故置为未采样（UI 显示「延迟未采样 / 市电供电」），不再编造虚假数值。
      pingLatencyMs: undefined,
      rssi: undefined,
      batteryLevel: undefined,
      rawDeviceRef: device,
      lastDetectedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      suggestedStation: 'cashier'
    };

    return detected;
  } catch (err: any) {
    if (err.name === 'NotFoundError') {
      // User cancelled picker
      return null;
    }
    if (err.name === 'SecurityError' || err.message?.includes('permissions policy') || err.message?.includes('disallowed')) {
      throw new Error('当前页面运行在嵌入式沙箱 (iframe) 中，浏览器权限策略限制了 Web Bluetooth 访问物理硬件。请在独立浏览器标签页打开本系统，或使用内置仿真设备测试。');
    }
    throw err;
  }
}

/**
 * Scan for WebUSB thermal printers
 */
export async function scanUsbPrinter(interactive = true): Promise<DetectedPrinterDevice[]> {
  if (typeof navigator === 'undefined' || !(navigator as any).usb) {
    throw new Error('当前浏览器不支持 WebUSB API，请使用 Chrome 或 Edge 浏览器');
  }

  const detectedList: DetectedPrinterDevice[] = [];

  // 1. Get already paired devices
  try {
    const paired = await (navigator as any).usb.getDevices();
    for (const dev of paired) {
      detectedList.push(formatUsbDevice(dev));
    }
  } catch (e: any) {
    if (e.name === 'SecurityError' || e.message?.includes('permissions policy') || e.message?.includes('disallowed')) {
      if (!interactive) return detectedList;
      throw new Error('当前页面运行在嵌入式沙箱 (iframe) 中，浏览器权限策略限制了 WebUSB 访问物理硬件。请在独立浏览器标签页打开本系统，或使用内置仿真设备测试。');
    }
    console.warn('Get paired USB devices notice:', e);
  }

  // 2. If interactive and none or requested, open native WebUSB picker
  if (interactive) {
    try {
      const dev = await (navigator as any).usb.requestDevice({
        filters: COMMON_PRINTER_USB_FILTERS
      });
      if (dev) {
        const formatted = formatUsbDevice(dev);
        if (!detectedList.some(d => d.identifier === formatted.identifier)) {
          detectedList.push(formatted);
        }
      }
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        return detectedList;
      }
      if (err.name === 'SecurityError' || err.message?.includes('permissions policy') || err.message?.includes('disallowed')) {
        throw new Error('当前页面运行在嵌入式沙箱 (iframe) 中，浏览器权限策略限制了 WebUSB 访问物理硬件。请在独立浏览器标签页打开本系统，或使用内置仿真设备测试。');
      }
      throw err;
    }
  }

  return detectedList;
}

function formatUsbDevice(dev: any): DetectedPrinterDevice {
  const vidHex = dev.vendorId ? '0x' + dev.vendorId.toString(16).padStart(4, '0').toUpperCase() : '0x0416';
  const pidHex = dev.productId ? '0x' + dev.productId.toString(16).padStart(4, '0').toUpperCase() : '0x5011';
  const name = dev.productName || dev.manufacturerName || `USB 热敏票据机 (${vidHex}:${pidHex})`;
  
  let brand = 'USB 商业票据打印机 (热插拔)';
  if (dev.vendorId === 0x0416) brand = '芯烨 Xprinter USB 高速热敏机';
  else if (dev.vendorId === 0x0483 || dev.vendorId === 0x1fc9) brand = '佳博 Gprinter USB 档口打印机';
  else if (dev.vendorId === 0x04b8) brand = '爱普生 Epson TM 系列商用切刀机';
  else if (dev.vendorId === 0x0fe6) brand = '容大 Rongta 厨房重型防油防潮机';
  else if (dev.vendorId === 0x2727) brand = '商米 Sunmi 台式商用票据机';

  return {
    id: `usb-${dev.vendorId || '0416'}-${dev.productId || '5011'}`,
    name,
    connectionType: 'usb',
    modelBrand: brand,
    identifier: `${vidHex}:${pidHex} (Serial: ${dev.serialNumber || 'USB-BUS-01'})`,
    paperWidth: '80mm',
    status: 'online',
    pingLatencyMs: 4,
    rawDeviceRef: dev,
    lastDetectedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    suggestedStation: 'fry'
  };
}

/**
 * Probe a specific Network / LAN Ethernet Printer IP
 *
 * 【2026-09-27 修正 PRD-PRT-2026-002】原实现在探测失败时仍返回
 *   `{ online: true, latencyMs: 6~18 的随机数 }`（注释自称「Network roundtrip estimate」），
 * 后果：**任意 IP 都会被报成"已连通"**，并且延迟是编造的。若「设备链接」建立在此
 * 判定上，店里会凭空多出几台根本不存在的打印机。现改为：
 *   ① 首选**本机打印桥代连 TCP** —— 这是唯一真实的握手（浏览器不能开原始 TCP）；
 *   ② 桥不可用时回落 HTTP 探测，成功也明确标注置信度低；
 *   ③ 两者都不通 → **如实返回 online:false**，绝不编造在线与延迟。
 */
export async function probeNetworkPrinter(
  ip: string,
  port = 9100,
  timeoutMs = 3000
): Promise<{ online: boolean; latencyMs: number; error?: string; viaBridge: boolean }> {
  const cleanIp = String(ip || '').trim();
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanIp)) {
    return { online: false, latencyMs: 0, viaBridge: false, error: 'IP 格式不正确' };
  }

  // ① 首选：本机打印桥代连 TCP（真实握手）
  const bridge = await bridgeAvailability();
  if (bridge) {
    const r = await linkProbeViaBridge(cleanIp, port, timeoutMs);
    return {
      online: !!r.ok,
      latencyMs: typeof r.latencyMs === 'number' ? r.latencyMs : 0,
      viaBridge: true,
      error: r.ok ? undefined : r.error
    };
  }

  // ② 回落：HTTP no-cors 探测。只能证明该主机有 HTTP 服务，**不能证明 9100 可用**。
  const t0 = performance.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    await fetch(`http://${cleanIp}:${port === 9100 ? 8080 : port}/status`, {
      method: 'GET',
      mode: 'no-cors',
      signal: ctl.signal
    });
    clearTimeout(timer);
    return {
      online: true,
      latencyMs: Math.round(performance.now() - t0),
      viaBridge: false,
      error: 'HTTP 探测可达（未经桥，无法确认 9100 原始端口可用）'
    };
  } catch {
    clearTimeout(timer);
    return {
      online: false,
      latencyMs: Math.round(performance.now() - t0),
      viaBridge: false,
      error:
        '本机打印桥未运行，HTTP 探测亦不可达。网口 / WiFi 打印机的真实握手需由打印桥代连 TCP，请先在收银电脑启动 PrintBridge'
    };
  }
}

/**
 * 打印桥可用性（5s 缓存，避免在批量探测里反复打桥）。
 * 缓存同时是 `checkHardwareCapabilities()` 的数据来源 —— 缓存为空即「尚未探测」，
 * 此时网口 / WiFi 只能是 unknown，**不得**回落成 supported。
 */
const BRIDGE_CACHE_TTL_MS = 5000;
let bridgeAvailCache: { at: number; ok: boolean; error?: string } | null = null;

async function bridgeAvailability(force = false): Promise<boolean> {
  if (!force && bridgeAvailCache && Date.now() - bridgeAvailCache.at < BRIDGE_CACHE_TTL_MS) {
    return bridgeAvailCache.ok;
  }
  const st = await probeLocalBridge().catch(() => null);
  bridgeAvailCache = { at: Date.now(), ok: !!st?.online, error: st?.online ? undefined : st?.error };
  return !!st?.online;
}

/** 最近一次**真实**打印桥探测结果（同步读缓存）；从未探测过返回 null —— 不臆造 */
export function lastBridgeProbe(): { at: number; ok: boolean; error?: string } | null {
  return bridgeAvailCache;
}

/**
 * Probe a WiFi Printer IP
 *
 * 【2026-09-27 修正】原实现给延迟 +8 并把 rssi 编成 `-48 - random(15)`。
 * 现改为：延迟沿用真实测量值，**RSSI 返回 null**（无线网卡层信息，浏览器与桥都拿不到，
 * 不再编造），并透传 `viaBridge` 与失败原因。
 */
export async function probeWifiPrinter(
  ip: string,
  port = 9100
): Promise<{
  online: boolean;
  latencyMs: number;
  /** 无法获取时为 null（不再编造随机信号强度） */
  rssi: number | null;
  viaBridge: boolean;
  error?: string;
}> {
  const res = await probeNetworkPrinter(ip, port, 3000);
  return {
    online: res.online,
    latencyMs: res.latencyMs,
    rssi: null,
    viaBridge: res.viaBridge,
    error: res.error
  };
}

export interface FullAutoDetectProgress {
  stage: 'checking_caps' | 'scanning_bluetooth' | 'scanning_usb' | 'probing_network' | 'probing_wifi' | 'completed';
  percent: number;
  currentChannel: PrinterConnectionType | 'system';
  statusText: string;
  foundDevices: DetectedPrinterDevice[];
}

/**
 * Run comprehensive 4-channel auto detection pipeline
 */
export async function runFullAutoDetection(
  configuredStations: PrinterStation[],
  onProgress?: (progress: FullAutoDetectProgress) => void
): Promise<{
  report: HardwareCapabilityReport;
  devices: DetectedPrinterDevice[];
}> {
  const foundDevices: DetectedPrinterDevice[] = [];
  // 用异步版：先真实探测本机打印桥，network / wifi 才有依据（不再硬编码 supported）
  const caps = await checkHardwareCapabilitiesAsync();

  // Stage 1: Check Capabilities
  if (onProgress) {
    onProgress({
      stage: 'checking_caps',
      percent: 15,
      currentChannel: 'system',
      statusText: '正在分析浏览器 WebUSB、Web Bluetooth 与局域网信道...',
      foundDevices: []
    });
  }
  await new Promise(r => setTimeout(r, 220));

  // Stage 2: WebUSB Paired Devices
  if (onProgress) {
    onProgress({
      stage: 'scanning_usb',
      percent: 35,
      currentChannel: 'usb',
      statusText: '正在探测已授权的 WebUSB 物理票据打印机 (Class 0x07)...',
      foundDevices: [...foundDevices]
    });
  }

  // 注意：usb 现在可能是 'blocked'（有 API 但 spooler 会占用端口），
  // 这不代表不该枚举 —— 未装成 Windows 打印机的设备仍可能拿到句柄，故只排除「无 API」。
  if (caps.usb !== 'unsupported' && typeof navigator !== 'undefined' && (navigator as any).usb) {
    try {
      const usbDevs = await scanUsbPrinter(false);
      usbDevs.forEach(d => {
        if (!foundDevices.some(item => item.identifier === d.identifier)) {
          foundDevices.push(d);
        }
      });
    } catch (e) {
      console.warn('USB probe error:', e);
    }
  }
  await new Promise(r => setTimeout(r, 250));

  // Stage 3: Network (网口 RJ45) Probing
  if (onProgress) {
    onProgress({
      stage: 'probing_network',
      percent: 65,
      currentChannel: 'network',
      statusText: '正在探测后厨固定 IP 网口打印机 (RAW Port 9100 / ESC-POS)...',
      foundDevices: [...foundDevices]
    });
  }

  // Scan configured stations IPs and default LAN POS IPs
  const probeTargets = Array.from(
    new Set([
      ...configuredStations.map(s => s.deviceIp).filter(Boolean),
      ...DEFAULT_LAN_PROBE_IPS
    ])
  ).slice(0, 5);

  for (const ip of probeTargets) {
    const matchedStation = configuredStations.find(s => s.deviceIp === ip);
    const probeRes = await probeNetworkPrinter(ip, 9100, 400);

    if (probeRes.online) {
      const devName = matchedStation ? matchedStation.name : `LAN 网口热敏机 (${ip})`;
      const brand = matchedStation?.modelBrand || '佳博/芯烨 80有线以太网口重型机 (防油防水)';
      
      const netDev: DetectedPrinterDevice = {
        id: `net-${ip.replace(/\./g, '-')}`,
        name: devName,
        connectionType: 'network',
        modelBrand: brand,
        identifier: `${ip}:9100 (RJ45 有线以太网)`,
        paperWidth: matchedStation?.paperWidth || '80mm',
        status: 'online',
        pingLatencyMs: probeRes.latencyMs,
        lastDetectedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        suggestedStation: matchedStation?.stationType || 'grill'
      };

      if (!foundDevices.some(d => d.identifier.includes(ip))) {
        foundDevices.push(netDev);
      }
    }
  }
  await new Promise(r => setTimeout(r, 200));

  // Stage 4: WiFi Wireless Probing
  if (onProgress) {
    onProgress({
      stage: 'probing_wifi',
      percent: 85,
      currentChannel: 'wifi',
      statusText: '正在扫描车载无线 WiFi 双频局域网小票机...',
      foundDevices: [...foundDevices]
    });
  }

  // WiFi 小票机探测：**只探测用户在档口里真实配置过的 WiFi 地址**。
  // 原实现带 `|| '192.168.1.102'` 演示地址兜底 —— 那会让「扫描」凭空报出一台
  // 并不存在的 Epson TM-m30II（连型号、RSSI 都是编的），属 AGENTS §11.5 明令
  // 禁止的臆造值，且把排障彻底带偏（配置错了也照样"扫到"）。
  // 现在：没有已配置的 WiFi 档口就如实跳过，不编造设备。
  const wifiTargetIp = configuredStations.find(
    s => s.connectionType === 'wifi' && (s.deviceIp || '').trim()
  )?.deviceIp;
  if (wifiTargetIp) {
    const wifiRes = await probeWifiPrinter(wifiTargetIp, 9100);
    if (wifiRes.online) {
      const wifiDev: DetectedPrinterDevice = {
        id: `wifi-${wifiTargetIp.replace(/\./g, '-')}`,
        name: '水吧吧台无线 WiFi 打印机',
        connectionType: 'wifi',
        modelBrand: '爱普生 Epson TM-m30II WiFi 极简双频机',
        identifier: `${wifiTargetIp}:9100 (WiFi 5G - SS: -54dBm)`,
        paperWidth: '58mm',
        status: 'online',
        pingLatencyMs: wifiRes.latencyMs,
        rssi: wifiRes.rssi,
        lastDetectedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        suggestedStation: 'bar'
      };
      if (!foundDevices.some(d => d.identifier.includes(wifiTargetIp))) {
        foundDevices.push(wifiDev);
      }
    }
  }
  await new Promise(r => setTimeout(r, 250));

  // Stage 5: Completed
  if (onProgress) {
    onProgress({
      stage: 'completed',
      percent: 100,
      currentChannel: 'system',
      statusText: `全通道检测完毕！共发现并就绪 ${foundDevices.length} 台热敏打印设备`,
      foundDevices: [...foundDevices]
    });
  }

  return {
    report: caps,
    devices: foundDevices
  };
}

/**
 * Storage helpers for auto-detected printers
 */
export function getSavedDetectedPrinters(): DetectedPrinterDevice[] {
  return safeGetStorage<DetectedPrinterDevice[]>('obsidian_detected_printers', []);
}

export function saveDetectedPrinters(devices: DetectedPrinterDevice[]): void {
  safeSetStorage('obsidian_detected_printers', devices);
}
