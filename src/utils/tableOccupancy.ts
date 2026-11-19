/**
 * 桌台占用真值（2026-10-06 架构审查 P0-3）
 * 数据源：云端会话集合（tableLink.listOpen），绕过全局熔断（callTableLinkRaw）。
 * 进程内缓存 5 秒，供桌台矩阵轮询调用。
 */
import { callTableLinkRaw } from './tableSessionCloud';
import { TableItem } from '../types';

export interface OpenTableInfo { tableCode: string; sessionId: string; openedAt: string; }

let cache: { at: number; data: OpenTableInfo[] } | null = null;
const CACHE_MS = 5000;

export async function fetchOpenTables(): Promise<OpenTableInfo[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;
  const res = await callTableLinkRaw<{ code?: number; data?: OpenTableInfo[] }>({ action: 'listOpen' });
  const data = res && res.code === 0 && Array.isArray(res.data) ? res.data : [];
  cache = { at: Date.now(), data };
  return data;
}

export function invalidateOpenTablesCache(): void { cache = null; }

// -------------------------------------------------------------
// 跨设备统一桌台注册表（2026-10-07）：WB dining_tables 为唯一真值，
// 本地 localStorage 各自为政导致「部分设备上不存在 A3 这类桌」的 bug 根治。
// -------------------------------------------------------------

export interface WbDiningTable {
  code: string;
  name: string;
  seats: number;
  zone: string | null;
  status: string;
}

/** 拉取 WB 桌台注册表（无缓存，调用方自行节流） */
export async function fetchDiningTableRegistry(truckId?: string): Promise<WbDiningTable[]> {
  const res = await callTableLinkRaw<{ code?: number; data?: WbDiningTable[] }>({
    action: 'listTablesRegistry',
    ...(truckId ? { truckId } : {})
  });
  const rows = res && res.code === 0 && Array.isArray(res.data) ? res.data : [];
  if (rows.length > 0) return rows;

  // 【兼容】dining_tables 主键是全局唯一 code，历史桌台只登记在 truck-01。
  // 其他门店尚未单独建桌时，回退到共享注册表，避免台位矩阵空白（不引入跨店写风险：
  // 会话与购物车已按 truck_id 隔离）。
  if (truckId) {
    const fallback = await callTableLinkRaw<{ code?: number; data?: WbDiningTable[] }>({
      action: 'listTablesRegistry'
    });
    if (fallback && fallback.code === 0 && Array.isArray(fallback.data)) return fallback.data;
  }
  return [];
}

/**
 * 本地桌台清单 ∪ WB 注册表（按 code 去重，本地优先保留其状态/配置）。
 * 新桌（本地没有的）以 idle 状态补入，保证所有设备看到同一份桌台全集。
 */
export function mergeTableRegistry(local: TableItem[], wb: WbDiningTable[]): TableItem[] {
  const byCode = new Map<string, TableItem>();
  local.forEach((t) => {
    const c = String(t.code || '').toUpperCase().replace(/\s+/g, '');
    if (c) byCode.set(c, t);
  });
  wb.forEach((w) => {
    const c = String(w.code || '').toUpperCase();
    if (!c || byCode.has(c)) return;
    byCode.set(c, {
      id: 'tbl-' + c.toLowerCase(),
      code: c,
      name: w.name || c + ' 号桌',
      zone: 'hall',
      zoneLabel: w.zone || '点餐区',
      capacity: w.seats || 4,
      status: 'idle'
    } as TableItem);
  });
  return [...byCode.values()];
}
