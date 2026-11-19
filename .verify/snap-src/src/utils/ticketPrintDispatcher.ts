/**
 * 出单通道智能分发器 (Ticket Print Dispatcher) — 2026-10-01
 * ---------------------------------------------------------------------------
 * 自动出单链路（顾客买单后自动出票 / 档口拆单联下发）的统一出口。
 *
 * 通道优先级（严格遵循「零影响」铁律：优先尝试 + 失败静默降级）：
 *   ① RAW 点阵直发：把排版行点阵化为 576px PNG，经桥端 ESC/POS GS v 0 +
 *      winspool RAW 直送打印头 —— 1 像素 = 1 点，绕开 Windows 驱动的
 *      光栅化缩放/裁切缺陷，纸面 = 设计器所见（含胶囊框/反白/二维码）。
 *   ② 文字排版通道（原有链路）：RAW 不可用（旧桥 / 能力缺失 / 通道报错）时
 *      原样回落到既有的 GDI 排版出票，行为与改造前完全一致。
 *
 * 任何异常都不会抛出：最差情况返回 ok:false，由既有调用方的错误处理接管。
 */
import {
  printLayoutViaBridge,
  printImageRawViaBridge,
  printImageViaBridge,
  probeBridgeCapabilities,
  type BridgeLayoutLine,
  type BridgeTicketType,
} from './localPrintBridge';
import { receiptLinesToPngBase64 } from '../components/thermal-studio/utils/imagePrintEngine';
import { getPrintChannelPref, printChannelMetaOf, type PrintChannelPref } from './printChannelPreference';

export type TicketChannel = 'RAW 点阵直发' | 'GDI 图片通道' | '文字排版通道';

export interface TicketDispatchResult {
  ok: boolean;
  /** 实际出票所用通道 */
  channel: TicketChannel;
  ms?: number;
  error?: string;
  /** 降级到文字通道的原因（走 RAW 成功时为 undefined） */
  fallbackReason?: string;
}

export interface TicketDispatchOptions {
  title?: string;
  ticketType?: BridgeTicketType;
  /** Windows 打印队列名（未指定则用桥端默认队列） */
  printerName?: string;
  paperWidthMm?: 58 | 80;
  /** RAW 通道切刀前走纸行数 */
  feedLines?: number;
  /** 显式指定通道（不传则读界面切换器保存的全局偏好） */
  pref?: PrintChannelPref;
}

/**
 * 自动出单统一入口：通道由「界面切换器」的全局偏好决定，默认自动。
 *
 *   auto   → RAW（能力可用时）→ 失败降级文字排版通道
 *   raw    → 强制 RAW → 失败降级文字排版通道（保出单不断）
 *   gdi    → 强制 GDI 图片 → 失败降级文字排版通道
 *   layout → 直接走文字排版通道
 */
export async function printTicketAutoViaBridge(
  lines: BridgeLayoutLine[],
  opts: TicketDispatchOptions = {}
): Promise<TicketDispatchResult> {
  const {
    title,
    ticketType = 'customer',
    printerName,
    paperWidthMm = 80,
    feedLines = 6,
  } = opts;
  const pref: PrintChannelPref = opts.pref || getPrintChannelPref();

  if (!lines || lines.length === 0) {
    return { ok: false, channel: '文字排版通道', error: '无可打印内容（排版行为空）' };
  }

  // ---- 文字排版通道：显式选定则直达（不点阵化） ----
  if (pref === 'layout') {
    const res = await printLayoutViaBridge(lines, title, ticketType, printerName);
    return {
      ok: res.ok,
      channel: '文字排版通道',
      ms: res.ms,
      error: res.error,
      fallbackReason: undefined,
    };
  }

  // ---- 图片类通道：按偏好选择 RAW / GDI，失败一律静默降级文字通道 ----
  let fallbackReason: string | undefined;
  try {
    const wantRaw = pref === 'auto' || pref === 'raw';
    let rawAllowed = wantRaw;
    if (wantRaw) {
      const caps = await probeBridgeCapabilities();
      if (!caps.includes('image-raw')) {
        rawAllowed = false;
        fallbackReason = '桥端未提供 image-raw 能力（需打印桥 v1.1.0+）';
      }
    }

    const png = receiptLinesToPngBase64(lines, { paperWidthMm });

    if (rawAllowed) {
      const raw = await printImageRawViaBridge(png, { printerName, feedLines });
      if (raw.ok) return { ok: true, channel: 'RAW 点阵直发', ms: raw.ms };
      fallbackReason = raw.error || 'RAW 通道返回失败';
      // 强制 RAW 时若失败，仍继续尝试 GDI 图片（比直接退到文字更接近所见即所得）
    }

    if (pref === 'gdi' || (pref === 'raw' && fallbackReason)) {
      const gdi = await printImageViaBridge(png, printerName);
      if (gdi.ok) {
        return {
          ok: true,
          channel: 'GDI 图片通道',
          ms: gdi.ms,
          fallbackReason: pref === 'raw' ? fallbackReason : undefined,
        };
      }
      fallbackReason = `${fallbackReason ? fallbackReason + '；' : ''}GDI 图片通道失败: ${gdi.error || '未知原因'}`;
    }
  } catch (e) {
    fallbackReason = `${fallbackReason ? fallbackReason + '；' : ''}${(e as Error)?.message || '图片通道异常'}`;
  }

  // ---- 兜底：文字排版通道（原有链路，行为与改造前一致） ----
  const res = await printLayoutViaBridge(lines, title, ticketType, printerName);
  return {
    ok: res.ok,
    channel: '文字排版通道',
    ms: res.ms,
    error: res.error,
    fallbackReason,
  };
}

/** 当前偏好的可读描述（界面与日志共用） */
export function describeActiveChannel(pref?: PrintChannelPref): string {
  return printChannelMetaOf(pref || getPrintChannelPref()).desc;
}
