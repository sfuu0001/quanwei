/**
 * 本地存储预算诊断与菜单落盘守卫（2026-11-20）
 * ----------------------------------------------------------------------------
 * 背景：`safeSetStorage` 在配额超限时返回 false，但多数调用点不看返回值 ——
 * 于是「写盘失败」表现为「改完刷新就回退」，且控制台一声不吭，极难定位。
 * 本模块提供两件事：
 *   1. `measureLocalStorage()`  —— 全量键体积排行，一眼看出谁在吃配额；
 *   2. `reportDishPersistFailure()` —— 菜单落盘失败时说清「为什么失败、谁占的空间」。
 *
 * 纯诊断，不改变任何写盘行为。
 */

import { estimateDataUrlBytes, isDataUrl } from './imageCompress';

export interface StorageEntryStat {
  key: string;
  bytes: number;
}

export interface StorageUsage {
  totalBytes: number;
  entries: StorageEntryStat[];
}

/** 统计 localStorage 各键体积（按降序），用于配额排查 */
export function measureLocalStorage(): StorageUsage {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { totalBytes: 0, entries: [] };
  }
  const entries: StorageEntryStat[] = [];
  let totalBytes = 0;
  try {
    const total = window.localStorage.length;
    for (let i = 0; i < total; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      const val = window.localStorage.getItem(key) || '';
      // 键名 + 值都占配额（浏览器按 UTF-16 计，这里用字符数近似，足够排序定位）
      const bytes = key.length + val.length;
      entries.push({ key, bytes });
      totalBytes += bytes;
    }
  } catch {
    // ignore
  }
  entries.sort((a, b) => b.bytes - a.bytes);
  return { totalBytes, entries };
}

export interface InlineImageReport {
  count: number;
  bytes: number;
  offenders: Array<{ id: string; bytes: number }>;
}

/** 统计菜品里内联 base64 图片的数量与体积（菜品真该走 `/assets/*.webp` 或对象存储） */
export function reportInlineDishImages(
  dishes: Array<{ id?: string; imageUrl?: string; galleryImages?: Array<{ url?: string }>; mediaList?: Array<{ url?: string }> }>
): InlineImageReport {
  const offenders: Array<{ id: string; bytes: number }> = [];
  let count = 0;
  let bytes = 0;

  for (const d of dishes || []) {
    if (!d) continue;
    const urls = [
      d.imageUrl,
      ...(d.galleryImages || []).map((g) => g?.url),
      ...(d.mediaList || []).map((m) => m?.url)
    ].filter(isDataUrl) as string[];

    if (urls.length === 0) continue;
    const rowBytes = urls.reduce((sum, u) => sum + estimateDataUrlBytes(u), 0);
    count += urls.length;
    bytes += rowBytes;
    offenders.push({ id: d.id || '(no-id)', bytes: rowBytes });
  }

  offenders.sort((a, b) => b.bytes - a.bytes);
  return { count, bytes, offenders: offenders.slice(0, 8) };
}

export function formatByteSize(bytes: number): string {
  if (!bytes || bytes < 0) return '0B';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)}MB`;
}

/**
 * 菜单落盘失败时的说明性告警。
 * 只在失败时调用，正常路径零开销。
 */
export function reportDishPersistFailure(dishes: unknown[]): void {
  try {
    const usage = measureLocalStorage();
    const top = usage.entries.slice(0, 6);
    const inline = reportInlineDishImages(
      (Array.isArray(dishes) ? dishes : []) as Parameters<typeof reportInlineDishImages>[0]
    );

    console.error(
      '[StorageBudget] 菜单写入 localStorage 失败（配额超限或隐私模式禁用）。' +
        `当前占用≈${formatByteSize(usage.totalBytes)}；占用最高的键：` +
        top.map((e) => `${e.key}=${formatByteSize(e.bytes)}`).join(', '),
      { inlineDishImages: inline }
    );

    if (inline.count > 0) {
      console.error(
        `[StorageBudget] 菜品内联图片 ${inline.count} 张，合计≈${formatByteSize(inline.bytes)}，` +
          `最大者：${inline.offenders.map((o) => `${o.id}=${formatByteSize(o.bytes)}`).join(', ')}。` +
          '这些图应改走 /assets 或对象存储 URL，而不是内联 base64。'
      );
    }

    // 诊断快照挂到 window，现场可直接在控制台 `__urStorageBudget` 取
    (window as unknown as Record<string, unknown>).__urStorageBudget = { usage, inline, at: new Date().toISOString() };
  } catch {
    // 诊断本身不得再抛错
  }
}
