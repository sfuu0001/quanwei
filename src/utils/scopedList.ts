/**
 * scopedList.ts —— 列表型业务数据的按车隔离工具（2026-11-30 阶段 E）
 * ----------------------------------------------------------------------------
 * 设计决策（重要）：**不改 storage 键**。
 * 原因：governedStorage / rollbackGuard / realtimeMerge / versionPurgeGateway
 * 都是「精确键匹配」，改成 `obsidian_x::truckId` 会让版本指针、回滚、跨端落地、
 * 发版清理白名单全部静默失效；券键还牵涉顾客端 6 类调用方。
 *
 * 本方案：数据项打 `truckId` 字段；读取时按当前车过滤；写入时保留其他车的数据。
 * 旧数据（无 truckId）归一为 truck-01（一次性、不删原键，可回退）。
 *
 * 用法（以物料为例）：
 *   // 读（只拿当前车）
 *   const items = readTruckScopedList(STORAGE_KEY, INITIAL_MATERIALS, truckId);
 *   // 写（只替换当前车，保留其他车）
 *   writeTruckScopedList(STORAGE_KEY, newItems, truckId, INITIAL_MATERIALS);
 */

import { safeGetStorage, safeSetStorage } from './safeStorage';

/** 未标注归属的历史数据归到 01 号车 */
export const LEGACY_TRUCK_ID = 'truck-01';

/** 数据项至少要有 truckId 可选字段 */
export interface TruckScoped {
  truckId?: string;
}

/** 读取：把全量列表归一旧数据后，只返回当前车 */
export function readTruckScopedList<T extends TruckScoped>(
  storageKey: string,
  defaultValue: T[],
  truckId: string
): T[] {
  const all = safeGetStorage<T[]>(storageKey, defaultValue);
  if (!Array.isArray(all)) return [];
  const normalized = all.map((item) =>
    item && item.truckId ? item : ({ ...item, truckId: LEGACY_TRUCK_ID } as T)
  );
  return normalized.filter((item) => item.truckId === truckId);
}

/** 读取全量（供云同步/快照/运营看板使用，不按车过滤） */
export function readAllTruckScopedList<T extends TruckScoped>(
  storageKey: string,
  defaultValue: T[]
): T[] {
  const all = safeGetStorage<T[]>(storageKey, defaultValue);
  if (!Array.isArray(all)) return [];
  return all.map((item) =>
    item && item.truckId ? item : ({ ...item, truckId: LEGACY_TRUCK_ID } as T)
  );
}

/** 写入：只替换当前车的条目，保留其他车（关键——避免挂载即写丢数据） */
export function writeTruckScopedList<T extends TruckScoped>(
  storageKey: string,
  truckItems: T[],
  truckId: string,
  defaultValue: T[] = []
): void {
  const all = readAllTruckScopedList<T>(storageKey, defaultValue);
  const others = all.filter((item) => item.truckId !== truckId);
  const stamped = truckItems.map((item) => ({ ...item, truckId } as T));
  safeSetStorage(storageKey, [...others, ...stamped]);
}
