/**
 * 本地打印桥 (Local Print Bridge) 客户端
 *
 * 连接收银电脑上的零依赖打印服务 (127.0.0.1:17778)，
 * 将纯文本小票交给 Windows 打印队列 (GDI) 直出 POS-80 热敏机。
 *
 * - 桥未运行 / 超时 / 失败时，所有接口安全降级返回 ok:false，
 *   不抛异常、不阻塞，完全不影响原有打印链路 (蓝牙/网口/WebUSB)。
 * - 打印桥端负责 GBK 兼容排版（浏览器 TextEncoder 只出 UTF-8，
 *   POS 热敏机硬件字库需要 GBK，转码统一在桥端完成）。
 */
const BRIDGE_URL = 'http://127.0.0.1:17778';

export interface BridgeStatus {
  online: boolean;
  printer?: string;
  present?: boolean;
  status?: string;
  queue?: number;
  error?: string;
  version?: string;
  /** 驱动真实可打印宽度 (mm) —— 热敏机标称纸宽 ≠ 可打印宽度 (80mm 卷纸实测 71.95mm) */
  printableWidthMm?: number | null;
  /** 驱动默认纸标称宽度 (mm) */
  nominalWidthMm?: number | null;
  /** 打印头分辨率 (dpi) */
  headDpi?: number | null;
}

export interface BridgePrintResult {
  ok: boolean;
  error?: string;
  bytes?: string;
  ms?: number;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** 探测本机打印桥是否在线 (6s 超时，兼容 PNA 预检较慢的环境) */
export async function probeLocalBridge(): Promise<BridgeStatus> {
  try {
    const res = await fetchWithTimeout(`${BRIDGE_URL}/api/status`, { method: 'GET' }, 6000);
    if (!res.ok) return { online: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ...data, online: true };
  } catch {
    return { online: false, error: '打印桥未运行' };
  }
}

/** 打印纯文本小票 (title 会以大号加粗居中呈现在票头) */
export async function printTextViaBridge(
  text: string,
  title?: string,
  printerName?: string
): Promise<BridgePrintResult> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'text', text, title, printerName })
      },
      20000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

/**
 * 结构化排版行 (美化版出纸设计原语 — 由打印桥 GDI 原生矢量绘制，203dpi 下保持锐利)
 *
 *  · { t, a, b, size }        单栏文本 (size = 相对正文字号倍率，1 = 正文)
 *  · { l, r, b, dots, size }  两栏行 (桥端 MeasureString 精确右对齐，不用空格补位)
 *  · { rule, w }              绘制分割线 solid | dashed | double (替代 '----' 字符拼线)
 *  · { t, invert, size }      反白强调块 (黑底白字，用于联别徽标 / 取餐码 / 结论)
 *  · { t, box, a, size }      带边框区块 (WiFi 卡 / 食安封签 / 备注)
 *  · { t, fit:true }          「宁可微缩字号也不折行」的强调行 (票头/单号/桌号)
 *  · { qr, qrScale }          二维码模块矩阵 (客户端用 qrcode 生成，桥端零依赖绘制)
 *  · { gap }                  垂直留白 (正文行高倍数)
 */
export interface BridgeLayoutLine {
  /** 源节点 ID（编译器标注；预览模拟渲染器点击命中→回传设计器选中，纸面忽略） */
  nodeId?: string;
  /** 元素标识（稳定 key）：美化版渲染器 ReceiptLinePreview 的选中键，供所见即所得编辑器定位与覆盖 */
  key?: string;
  t?: string;
  l?: string;
  r?: string;
  a?: 'left' | 'center' | 'right';
  b?: boolean;
  size?: number;
  rule?: 'solid' | 'dashed' | 'double';
  w?: number;
  invert?: boolean;
  box?: boolean;
  /** 描边区块圆角半径 (px@203dpi)，0 = 直角；对应屏幕上的圆角胶囊 */
  radius?: number;
  /** 描边虚线 (食安封签等) */
  dash?: boolean;
  /** 区块宽度贴合文字 (胶囊形态)，否则铺满内容宽 */
  boxFit?: boolean;
  boxPadX?: number;
  boxPadY?: number;
  dots?: boolean;
  /** 盒内上下小字（样张保真 2026-09-30）：主文案上方/下方的辅助行，恒 1.0 倍字号 */
  boxTop?: string;
  boxBottom?: string;
  qr?: number[][];
  qrScale?: number;
  gap?: number;
  /** 尽量单行放下：放不下时自动微缩字号 (最多至基准的 62%)，避免强调行折行 */
  fit?: boolean;
  /** 该元素独立行距倍率 (1.0 = 全局行距)，供所见即所得调校 */
  lh?: number;
}

/** 结构化排版打印: 微软雅黑渲染，分栏右对齐由打印桥精确绘制 (不依赖空格补位)
 *  ticketType: customer(顾客联·默认) / kitchen(后厨备餐联) / selftest(自检样张)，各票别独立样式 */
export async function printLayoutViaBridge(
  lines: BridgeLayoutLine[],
  title?: string,
  ticketType: BridgeTicketType = 'customer',
  printerName?: string
): Promise<BridgePrintResult> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'layout', title, lines, ticketType, printerName })
      },
      30000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

/** 打印桥端排版样式 (打印与预览共用，纸面所见即所得) */
export interface BridgePrintStyle {
  fontFamily: 'light' | 'regular' | 'simsun';
  fontSizePt: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  paperWidthMm: 58 | 80;
}

/** 票别: 每类票各自一套独立样式 (桥端分文件持久化) */
export type BridgeTicketType =
  | 'dine_in'
  | 'pickup'
  | 'delivery'
  | 'kitchen_station'
  | 'pass_check'
  | 'shift_settle'
  | 'selftest'
  | 'customer'
  | 'kitchen';

export const BRICKET_TYPE_LABELS: Record<BridgeTicketType, string> = {
  dine_in: '堂食桌台联',
  pickup: '顾客自提联',
  delivery: '专送外卖联',
  kitchen_station: '档口拆单联',
  pass_check: '传菜复核总联',
  shift_settle: '交接班对账联',
  selftest: '硬件自检诊断联',
  customer: '顾客联 (通用)',
  kitchen: '后厨备餐联 (通用)'
};

/** 打印桥端排版样式 (打印与预览共用，纸面所见即所得) */
export interface BridgePrintStyle {
  fontFamily: 'light' | 'regular' | 'simsun';
  fontSizePt: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  paperWidthMm: 58 | 80;
  // 拓展增强调校参数
  lineSpacing?: 'compact' | 'normal' | 'relaxed';
  headerScale?: number; // 1 | 1.5 | 2.0
  feedLines?: number;   // 1 ~ 6
  showPrice?: boolean;
  showWifi?: boolean;
  showFoodSafetySeal?: boolean;
  showQrCode?: boolean;
  qrScale?: 'sm' | 'md' | 'lg';
  /** 手动指定的可打印宽度 (mm)：非打印区可调，只可收窄、不会超过驱动物理上限 */
  printableWidthMm?: number;
}

export const DEFAULT_PRINT_STYLES: Record<BridgeTicketType, BridgePrintStyle> = {
  dine_in: {
    fontFamily: 'light',
    fontSizePt: 9,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 4,
    marginBottomMm: 3,
    paperWidthMm: 80,
    lineSpacing: 'normal',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: true,
    showWifi: true,
    showQrCode: true,
    qrScale: 'md'
  },
  pickup: {
    fontFamily: 'light',
    fontSizePt: 9,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 4,
    marginBottomMm: 3,
    paperWidthMm: 80,
    lineSpacing: 'compact',
    headerScale: 2.0,
    feedLines: 3,
    showPrice: true,
    showQrCode: true,
    qrScale: 'lg'
  },
  delivery: {
    fontFamily: 'light',
    fontSizePt: 9,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 4,
    marginBottomMm: 4,
    paperWidthMm: 80,
    lineSpacing: 'normal',
    headerScale: 1.5,
    feedLines: 4,
    showPrice: true,
    showFoodSafetySeal: true,
    showQrCode: false,
    qrScale: 'sm'
  },
  kitchen_station: {
    fontFamily: 'regular',
    fontSizePt: 10.5,
    marginLeftMm: 2,
    marginRightMm: 2,
    marginTopMm: 3,
    marginBottomMm: 3,
    paperWidthMm: 80,
    lineSpacing: 'compact',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: false,
    showWifi: false,
    showQrCode: false
  },
  pass_check: {
    fontFamily: 'regular',
    fontSizePt: 9.5,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 3,
    marginBottomMm: 3,
    paperWidthMm: 80,
    lineSpacing: 'compact',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: false,
    showWifi: false,
    showQrCode: false
  },
  shift_settle: {
    fontFamily: 'light',
    fontSizePt: 8.5,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 4,
    marginBottomMm: 4,
    paperWidthMm: 80,
    lineSpacing: 'compact',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: true,
    showWifi: false,
    showQrCode: false
  },
  selftest: {
    fontFamily: 'light',
    fontSizePt: 9,
    marginLeftMm: 4,
    marginRightMm: 4,
    marginTopMm: 4,
    marginBottomMm: 4,
    paperWidthMm: 80,
    lineSpacing: 'normal',
    headerScale: 1.0,
    feedLines: 3,
    showPrice: false,
    showWifi: false,
    showQrCode: true
  },
  // 兼容旧键
  customer: {
    fontFamily: 'light',
    fontSizePt: 9,
    marginLeftMm: 4,
    marginRightMm: 4,
    marginTopMm: 4,
    marginBottomMm: 4,
    paperWidthMm: 80,
    lineSpacing: 'normal',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: true,
    showWifi: true,
    showQrCode: true
  },
  kitchen: {
    fontFamily: 'regular',
    fontSizePt: 10.5,
    marginLeftMm: 3,
    marginRightMm: 3,
    marginTopMm: 3,
    marginBottomMm: 3,
    paperWidthMm: 80,
    lineSpacing: 'compact',
    headerScale: 1.5,
    feedLines: 3,
    showPrice: false
  }
};

// 兼容旧引用
export const DEFAULT_PRINT_STYLE: BridgePrintStyle = DEFAULT_PRINT_STYLES.customer;

/** 读取本地存储中的打印样式备份 */
function getCachedLocalStyle(ticketType: BridgeTicketType): BridgePrintStyle {
  try {
    const raw = localStorage.getItem('obsidian_bridge_styles');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed[ticketType]) {
        return { ...DEFAULT_PRINT_STYLES[ticketType], ...parsed[ticketType] };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_PRINT_STYLES[ticketType] || DEFAULT_PRINT_STYLES.customer;
}

/** 写入本地存储备份 */
function setCachedLocalStyle(ticketType: BridgeTicketType, style: BridgePrintStyle) {
  try {
    const raw = localStorage.getItem('obsidian_bridge_styles');
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[ticketType] = style;
    localStorage.setItem('obsidian_bridge_styles', JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

/** 读取打印桥当前排版样式 (按票别，失败自动安全降级至本地记忆或预设) */
/** 打印机几何信息 (票联审计遗留 A：预览端死区条与宽度校准用) */
export interface PrinterGeometry {
  ok: boolean;
  printer: string;
  printableWmm: number; // 驱动可打印宽 (mm) — POS-80 实测 71.95
  nominalWmm: number;   // 标称纸宽 (mm) — 通常 80
  dpiX: number;
  error?: string;
}

/** 拉取打印机几何 (桥端 GDI PrinterSettings)；失败时回退审计实测兜底值 71.95 */
export async function getPrinterGeometry(): Promise<PrinterGeometry> {
  const fallback: PrinterGeometry = {
    ok: false, printer: 'POS-80', printableWmm: 71.95, nominalWmm: 80, dpiX: 203,
    error: '打印桥离线 (使用审计实测兜底值)',
  };
  try {
    const res = await fetchWithTimeout(`${BRIDGE_URL}/api/geometry`, { method: 'GET' }, 6000);
    const data = await res.json();
    if (data.ok && data.printableWmm > 10) return { ...fallback, ...data, ok: true, error: undefined };
    return fallback;
  } catch {
    return fallback;
  }
}

export async function getPrintStyle(ticketType: BridgeTicketType = 'customer'): Promise<{ ok: boolean; style?: BridgePrintStyle; error?: string }> {
  const base = DEFAULT_PRINT_STYLES[ticketType] || DEFAULT_PRINT_STYLES.customer;
  try {
    const res = await fetchWithTimeout(`${BRIDGE_URL}/api/style?type=${ticketType}`, { method: 'GET' }, 3000);
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.style) {
        // 补全式合并：桥端只回传部分字段时，用该票别出厂语义兜底，
        // 避免 showPrice/showWifi/showQrCode 等要素开关被 undefined 抹掉
        const merged: BridgePrintStyle = { ...base, ...data.style };
        setCachedLocalStyle(ticketType, merged);
        return { ok: true, style: merged };
      }
    }
  } catch {
    // 打印桥离线，平滑走本地缓存
  }
  const fallback = getCachedLocalStyle(ticketType);
  return { ok: false, style: fallback, error: '打印桥未运行 (已启用本地记忆样式)' };
}

/** 保存排版样式到打印桥 (双轨持久化：本地存储实时就绪 + 打印桥后台同步) */
export async function savePrintStyle(style: BridgePrintStyle, ticketType: BridgeTicketType = 'customer'): Promise<{ ok: boolean; error?: string }> {
  setCachedLocalStyle(ticketType, style);
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/style`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style, ticketType })
      },
      4000
    );
    if (res.ok) {
      return await res.json();
    }
    return { ok: true, error: '已保存至本地配置 (打印桥离线)' };
  } catch {
    return { ok: true, error: '已保存至本地配置 (打印桥离线)' };
  }
}

/** 结构化排版实时预览: 由打印桥 GDI 按真实打印参数渲染成 PNG (不消耗纸张)
 *  style 可选: 传入未保存的调参值即可实时预览 (桥端临时文件渲染，不落盘) */
export async function previewLayoutViaBridge(
  lines: BridgeLayoutLine[],
  title?: string,
  style?: BridgePrintStyle,
  ticketType: BridgeTicketType = 'customer'
): Promise<{
  ok: boolean;
  pngBase64?: string;
  ms?: number;
  error?: string;
  /** GDI 渲染器按行回传的元素框位 (占页面百分比) —— 动态编码，供 GDI 样张精确热区 */
  lineBoxes?: { key: string; topPct: number; heightPct: number }[];
}> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'preview', title, lines, style, ticketType })
      },
      10000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '预览响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

// ---------------------------------------------------------------------------
// 桥能力探测（2026-10-01）
//  旧版桥不认识 type:'image-raw'，会被当成文本通道打印空票（有卡纸风险）。
//  故前端先探测 /api/status 的 capabilities，再决定走 RAW 还是 GDI 图片通道。
// ---------------------------------------------------------------------------
let capabilityCache: { at: number; caps: string[] } | null = null;

export async function probeBridgeCapabilities(force = false): Promise<string[]> {
  if (!force && capabilityCache && Date.now() - capabilityCache.at < 30000) return capabilityCache.caps;
  try {
    const res = await fetchWithTimeout(`${BRIDGE_URL}/api/status`, { method: 'GET' }, 6000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const caps: string[] = Array.isArray(data?.capabilities) ? data.capabilities : ['layout', 'preview', 'text', 'image'];
    capabilityCache = { at: Date.now(), caps };
    return caps;
  } catch {
    const caps = ['layout', 'preview', 'text', 'image'];
    capabilityCache = { at: Date.now(), caps };
    return caps;
  }
}

/**
 * 图片打印智能路由（首选通道）：
 *   桥支持 image-raw → RAW ESC/POS 点阵直发（1px=1dot，绕开驱动光栅化缺陷）
 *   否则            → GDI 图片通道（旧桥可用）
 *   再失败          → 返回 ok:false，由调用方决定是否提示（不影响文字通道）
 */
export async function printImageAutoViaBridge(
  pngBase64: string,
  opts: { printerName?: string; feedLines?: number } = {}
): Promise<BridgePrintResult & { channel?: string }> {
  const caps = await probeBridgeCapabilities();
  if (caps.includes('image-raw')) {
    const raw = await printImageRawViaBridge(pngBase64, opts);
    if (raw.ok) return { ...raw, channel: 'RAW 点阵直发' };
    // RAW 失败（驱动拒绝等）→ 降级 GDI
    const gdi = await printImageViaBridge(pngBase64, opts.printerName);
    return gdi.ok ? { ...gdi, channel: 'GDI 图片通道(降级)' } : { ...raw, channel: 'RAW' };
  }
  const gdi = await printImageViaBridge(pngBase64, opts.printerName);
  return { ...gdi, channel: gdi.ok ? 'GDI 图片通道' : undefined };
}

/**
 * 转图片打印 · RAW 点阵通道 (2026-10-01 新增，图片打印首选通道)
 *
 * 桥端把 PNG 编码为 ESC/POS 点阵指令 (GS v 0)，经 winspool RAW 直发打印头端口，
 * **完全绕过 Windows 驱动的光栅化/页面几何**——实测该驱动在 GDI 通道会对位图
 * 做约 1.4× 缩放并裁掉左右两端（页宽/边距怎么调都救不回来）。
 * RAW 通道：1 画布像素 = 1 打印头点，真 100% 缩放，无裁切。
 * 失败时返回 ok:false，由调用方降级到 GDI 图片通道。
 */
export async function printImageRawViaBridge(
  pngBase64: string,
  opts: { printerName?: string; feedLines?: number } = {}
): Promise<BridgePrintResult & { bytesWritten?: number; channel?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'image-raw',
          imageBase64: pngBase64,
          printerName: opts.printerName,
          feedLines: opts.feedLines ?? 6
        })
      },
      60000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

/**
 * 转图片打印 (Raster Image Print — 美化版引擎图片通道, 2026-09-30 新增)
 *
 * 网页端把小票点阵化为 PNG（80mm 机 576px 宽 @203dpi、纯黑纯白、无抗锯齿、
 * 粗体 ≥24px），桥端 GDI 按 **1 画布像素 = 1 打印头点** 1:1 直出：
 * 缩放恒 100%、关闭自适应页面，不走任何驱动缩放。
 * 桥离线/失败时安全降级返回 ok:false，不影响既有 text/layout/raw 通道。
 *
 * 注意（2026-10-01）：本 GDI 通道在该 POS 驱动上存在缩放/裁切缺陷，
 * 已由 printImageRawViaBridge 取代为主通道，本函数保留作降级后备。
 */
export async function printImageViaBridge(
  pngBase64: string,
  printerName?: string
): Promise<BridgePrintResult> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'image', imageBase64: pngBase64, printerName })
      },
      30000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

/** 透传原始 ESC/POS 字节 (桥端 base64 解码后经 RAW 通道发送，实验性) */
export async function printRawViaBridge(bytes: Uint8Array, printerName?: string): Promise<BridgePrintResult> {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as unknown as number[]);
  }
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'raw', rawBase64: btoa(binary), printerName })
      },
      20000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

// ---------------------------------------------------------------------------
// 设备链接：RAW TCP 直通（PRD-PRT-2026-002）
// ---------------------------------------------------------------------------
// 为什么必须走桥：浏览器出于安全模型无法发起任意 TCP 连接，网页端不能直连
// 网口打印机的 9100 原始端口。桥运行在 Node 里可以，故由它代理「网口/WiFi 机
// 的握手与裸字节下发」。这也补上了 printClusterCommands.ts 记录的约束缺口：
// GDI 打整张排版，TCP 打控制指令。
// ---------------------------------------------------------------------------

export interface BridgeLinkProbeResult {
  ok: boolean;
  /** 真实实测握手耗时（ms）；失败时同样为真实耗时，不编造 */
  latencyMs?: number;
  ip?: string;
  port?: number;
  error?: string;
}

/** 经桥对 `<ip>:<port>` 做一次真实 TCP 握手探测。桥离线时如实返回失败。 */
export async function linkProbeViaBridge(
  ip: string,
  port = 9100,
  timeoutMs = 3000
): Promise<BridgeLinkProbeResult> {
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/link/probe`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip, port, timeoutMs })
      },
      timeoutMs + 2000
    );
    return await res.json();
  } catch (e: any) {
    return {
      ok: false,
      error:
        e?.name === 'AbortError'
          ? '打印桥响应超时'
          : '打印桥未运行：网口 / WiFi 打印机需由本机打印桥代连，请先在收银电脑启动 PrintBridge'
    };
  }
}

/** 经桥把裸字节写入 `<ip>:<port>`（ESC/POS 控制指令、精简自检） */
export async function printTcpRawViaBridge(
  ip: string,
  port: number,
  bytes: Uint8Array,
  timeoutMs = 5000
): Promise<BridgePrintResult & { bytesWritten?: number }> {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + chunk)) as unknown as number[]
    );
  }
  try {
    const res = await fetchWithTimeout(
      `${BRIDGE_URL}/api/print`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'tcp-raw', ip, port, rawBase64: btoa(binary), timeoutMs })
      },
      timeoutMs + 3000
    );
    const data = await res.json();
    return { ...data, bytesWritten: data?.bytes };
  } catch (e: any) {
    return {
      ok: false,
      error:
        e?.name === 'AbortError' ? '打印桥响应超时' : '打印桥未运行 (请在收银电脑启动 PrintBridge)'
    };
  }
}

// ---------------------------------------------------------------------------
// 枚举本机已安装打印机（PRD-PRT-2026-002）
// ---------------------------------------------------------------------------
export interface BridgePrinterInfo {
  name: string;
  valid: boolean;
  isDefault: boolean;
  printableWidthMm?: number;
  nominalWidthMm?: number;
}

export interface BridgePrinterList {
  ok: boolean;
  printers: BridgePrinterInfo[];
  defaultPrinter?: string;
  error?: string;
  ms?: number;
}

/**
 * 列出**桥所在机器**上 Windows 已安装的打印机。
 *
 * 为什么需要：USB 打印类设备一旦被 Windows 安装，spooler 即持有其端口，
 * 浏览器 WebUSB 必然 `claimInterface` 失败（实测）。对这类设备，
 * **GDI 经本机打印桥才是正解** —— 此函数让网页端能把它登记为「已链接设备」。
 */
export async function listBridgePrinters(): Promise<BridgePrinterList> {
  try {
    const res = await fetchWithTimeout(`${BRIDGE_URL}/api/printers`, { method: 'GET' }, 15000);
    const data = await res.json();
    return {
      ok: !!data?.ok,
      printers: Array.isArray(data?.printers) ? data.printers : [],
      defaultPrinter: data?.defaultPrinter,
      error: data?.error,
      ms: data?.ms
    };
  } catch (e: any) {
    return {
      ok: false,
      printers: [],
      error:
        e?.name === 'AbortError'
          ? '打印桥响应超时'
          : '打印桥未运行：本机打印机需经打印桥枚举，请先在收银电脑启动 PrintBridge'
    };
  }
}
