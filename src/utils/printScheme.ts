/**
 * 打印方式双配置（IA-2026-09-28 实体打印机连接管理）
 * ---------------------------------------------------------------------------
 * 两种方案：
 *   · system  —— 系统默认：出单走各信道默认目标（本机打印桥 → Windows 默认打印机）；
 *   · custom  —— 用户自定义：指定一台已链接的本机打印桥设备作为全局出单队列。
 *
 * 语义边界（设备级优先于全局）：
 *   档口接口**绑定了具体设备**时仍走它自己的绑定队列；自定义方案只填补
 *   「未指定队列」的出单（即原本落在系统默认打印机的那部分）。
 */
import type { PrintSchemeChangedDetail } from './printSchemeTypes';

export type PrintSchemeMode = 'system' | 'custom';

export interface PrintScheme {
  mode: PrintSchemeMode;
  /** custom 模式下的目标设备（须为 protocol==='bridge' 的已链接设备） */
  customDeviceId?: string;
  /** custom 模式下的 Windows 打印队列名（本机打印桥 GDI 直出目标） */
  customWindowsPrinterName?: string;
}

export const PRINT_SCHEME_STORAGE_KEY = 'obsidian_print_scheme';
export const PRINT_SCHEME_CHANGED_EVENT = 'obsidian_print_scheme_changed';

const DEFAULT_SCHEME: PrintScheme = { mode: 'system' };

export function getPrintScheme(): PrintScheme {
  try {
    const raw = localStorage.getItem(PRINT_SCHEME_STORAGE_KEY);
    if (!raw) return DEFAULT_SCHEME;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.mode === 'system' || parsed.mode === 'custom')) return parsed as PrintScheme;
  } catch { /* 损坏即回落默认 */ }
  return DEFAULT_SCHEME;
}

export function savePrintScheme(scheme: PrintScheme): void {
  const next: PrintScheme =
    scheme.mode === 'custom' && scheme.customWindowsPrinterName?.trim()
      ? { ...scheme, customWindowsPrinterName: scheme.customWindowsPrinterName.trim() }
      : { mode: 'system' };
  try {
    localStorage.setItem(PRINT_SCHEME_STORAGE_KEY, JSON.stringify(next));
  } catch { /* 隐私模式等写入失败即仅内存生效 */ }
  const detail: PrintSchemeChangedDetail = { scheme: next };
  try {
    window.dispatchEvent(new CustomEvent(PRINT_SCHEME_CHANGED_EVENT, { detail }));
  } catch { /* ignore */ }
}

/**
 * 出单队列解析：
 *   · 信道自己指定了队列（档口绑定的设备）→ 原样使用（设备级优先）；
 *   · 未指定 → system 模式用系统默认（返回 undefined）；custom 模式用自定义队列。
 */
export function resolveSchemePrinterName(stationLevelName?: string): string | undefined {
  if (stationLevelName?.trim()) return stationLevelName;
  const scheme = getPrintScheme();
  if (scheme.mode === 'custom') return scheme.customWindowsPrinterName?.trim() || undefined;
  return undefined;
}
