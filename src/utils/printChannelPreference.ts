/**
 * 出单通道偏好 (Print Channel Preference) — 2026-10-01
 * ---------------------------------------------------------------------------
 * 界面「通道手动切换器」的持久化内核：设计器出票与客户点单自动出单共用同一偏好，
 * 改一处全局生效（localStorage + 自定义事件广播，与 printScheme.ts 同构）。
 *
 *   auto   自动（默认）：RAW 点阵优先，失败/不支持时静默降级文字排版通道
 *   raw    强制 RAW 点阵直发：绕开驱动光栅化，1px=1dot；失败仍降级（保出单不断）
 *   gdi    强制 GDI 图片通道：走 Windows 驱动绘制位图（该驱动有缩放缺陷，排障对比用）
 *   layout 文字排版通道：不点阵化，走原有 GDI 矢量排版（省数据量）
 */

export type PrintChannelPref = 'auto' | 'raw' | 'gdi' | 'layout';

export const PRINT_CHANNEL_STORAGE_KEY = 'obsidian_print_channel';
export const PRINT_CHANNEL_CHANGED_EVENT = 'obsidian_print_channel_changed';

export interface PrintChannelMeta {
  id: PrintChannelPref;
  label: string;
  short: string;
  desc: string;
}

export const PRINT_CHANNEL_META: PrintChannelMeta[] = [
  {
    id: 'auto',
    label: '自动',
    short: 'AUTO',
    desc: '自动（推荐）：优先 RAW 点阵直发，桥端不支持或失败时静默降级回文字排版通道',
  },
  {
    id: 'raw',
    label: 'RAW 点阵',
    short: 'RAW',
    desc: '强制 RAW 点阵直发：ESC/POS GS v 0 直送打印头，1 像素 = 1 点，纸面 = 设计器所见（失败仍降级保出单）',
  },
  {
    id: 'gdi',
    label: 'GDI 图片',
    short: 'GDI',
    desc: '强制 GDI 图片通道：走 Windows 驱动绘制位图（本机驱动存在缩放/裁切缺陷，仅供排障对比）',
  },
  {
    id: 'layout',
    label: '文字排版',
    short: 'TEXT',
    desc: '文字排版通道：不点阵化，走原有 GDI 矢量文字排版（数据量最小，打印机字库直出）',
  },
];

const VALID: PrintChannelPref[] = ['auto', 'raw', 'gdi', 'layout'];

export function getPrintChannelPref(): PrintChannelPref {
  try {
    const raw = localStorage.getItem(PRINT_CHANNEL_STORAGE_KEY);
    if (raw && VALID.includes(raw as PrintChannelPref)) return raw as PrintChannelPref;
  } catch { /* 隐私模式等读取失败即用默认 */ }
  return 'auto';
}

export function setPrintChannelPref(pref: PrintChannelPref): void {
  try {
    localStorage.setItem(PRINT_CHANNEL_STORAGE_KEY, pref);
  } catch { /* 写入失败仅内存生效 */ }
  try {
    window.dispatchEvent(new CustomEvent(PRINT_CHANNEL_CHANGED_EVENT, { detail: { pref } }));
  } catch { /* ignore */ }
}

/** 订阅通道偏好变化，返回取消订阅函数 */
export function onPrintChannelChanged(cb: (pref: PrintChannelPref) => void): () => void {
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<{ pref: PrintChannelPref }>).detail;
    cb(detail?.pref || getPrintChannelPref());
  };
  window.addEventListener(PRINT_CHANNEL_CHANGED_EVENT, handler);
  return () => window.removeEventListener(PRINT_CHANNEL_CHANGED_EVENT, handler);
}

export function printChannelMetaOf(pref: PrintChannelPref): PrintChannelMeta {
  return PRINT_CHANNEL_META.find((m) => m.id === pref) || PRINT_CHANNEL_META[0];
}
