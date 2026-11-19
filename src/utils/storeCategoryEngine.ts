/**
 * storeCategoryEngine.ts —— 门店独立分类侧边栏引擎（2026-11-19 多店铺 V1）
 * ----------------------------------------------------------------------------
 * 每家门店可以独立配置：哪些分类在顾客端侧边栏可见、顺序如何、显示名覆盖。
 * - 本地存储：obsidian_store_category_configs（Record<truckId, StoreCategoryConfig>）
 * - 云端存储：WB 表 store_category_configs（truck_id 主键，items JSONB）
 * - 回退规则：某店无配置 → 使用全局 ORDERED_CATEGORY_KEYS（零迁移、老店不受影响）
 * - 0 款分类自动隐藏：hideWhenEmpty 默认 true，由顾客端 categorySections 过滤兜底
 *
 * 写入后广播 STORE_CATEGORY_EVENT（本页刷新）+ publishDomainChange('menu')
 * （跨端实时同步，顾客端 useDomainReload / realtimeMerge 走 menu 域）。
 */
import { wbDb } from './wbCloud';
import { publishDomainChange } from './realtimeSync';

export const STORE_CATEGORY_STORAGE_KEY = 'obsidian_store_category_configs';
export const STORE_CATEGORY_EVENT = 'obsidian_store_category_configs_changed';

export interface StoreCategoryItem {
  categoryId: string;
  visible: boolean;
  order: number;
  /** 本店显示名覆盖（可选；空 = 用全局注册表名） */
  displayName?: string;
  /** 本店 0 款菜品时是否自动隐藏，默认 true */
  hideWhenEmpty?: boolean;
}

export interface StoreCategoryConfig {
  truckId: string;
  items: StoreCategoryItem[];
  /**
   * 【2026-11-19 补充规则】自动分配模式（默认 true）：
   * true  = 本店侧边栏标签自动跟随本店菜品分类（自动分配 + 自动隔离），
   *         只显示本店实际有货的分类，无需手工维护；
   * false = 手动清单模式，items 里的 visible/order/displayName 生效。
   */
  autoAssign?: boolean;
  updatedAt?: string;
}

/** 本地全量配置（truckId → config） */
export function getStoreCategoryConfigs(): Record<string, StoreCategoryConfig> {
  try {
    const raw = localStorage.getItem(STORE_CATEGORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalConfigs(configs: Record<string, StoreCategoryConfig>): void {
  localStorage.setItem(STORE_CATEGORY_STORAGE_KEY, JSON.stringify(configs));
  window.dispatchEvent(new CustomEvent(STORE_CATEGORY_EVENT, { detail: configs }));
}

export function getStoreCategoryConfig(truckId: string): StoreCategoryConfig | null {
  const configs = getStoreCategoryConfigs();
  const cfg = configs[truckId];
  return cfg && Array.isArray(cfg.items) ? cfg : null;
}

/**
 * 某店的侧边栏分类键列表。
 * allKeys：全局注册表顺序键（含 'popular'）。
 * dishCategoryIds：本店在售菜品覆盖的分类集合（可选，含伪键 'popular' 表示有热销菜品）。
 *   - 无配置 或 autoAssign!==false（自动分配模式）→ 若给了 dishCategoryIds 则按本店菜品自动分配；
 *   - autoAssign===false（手动清单）→ 按配置的 visible 项排序，空则回退 allKeys。
 */
export function getStoreCategoryKeys(
  truckId: string,
  allKeys: string[],
  dishCategoryIds?: Set<string>
): string[] {
  const cfg = getStoreCategoryConfig(truckId);
  if (cfg && cfg.autoAssign === false) {
    const visibleItems = cfg.items
      .filter((it) => it.visible && allKeys.includes(it.categoryId))
      .sort((a, b) => a.order - b.order)
      .map((it) => it.categoryId);
    return visibleItems.length > 0 ? visibleItems : allKeys;
  }
  // 自动分配模式：本店有货的分类才出现在侧边栏（隔离无货标签）
  if (dishCategoryIds && dishCategoryIds.size > 0) {
    const auto = allKeys.filter((k) => dishCategoryIds.has(k));
    return auto.length > 0 ? auto : allKeys;
  }
  // 没给菜品集合时（云端/本店菜品未知），保守回退全局
  return allKeys;
}

/** 某店某分类的显示名覆盖（无覆盖返回 fallback） */
export function getStoreCategoryLabel(truckId: string, categoryId: string, fallback: string): string {
  const cfg = getStoreCategoryConfig(truckId);
  if (!cfg) return fallback;
  const item = cfg.items.find((it) => it.categoryId === categoryId);
  const name = item?.displayName?.trim();
  return name ? name : fallback;
}

/** 写入某店配置：本地 + 云端 upsert + 跨端广播（autoAssign 缺省按自动分配模式处理） */
export async function setStoreCategoryConfig(
  truckId: string,
  items: StoreCategoryItem[],
  autoAssign?: boolean
): Promise<void> {
  const configs = getStoreCategoryConfigs();
  configs[truckId] = { truckId, items, autoAssign, updatedAt: new Date().toISOString() };
  saveLocalConfigs(configs);
  publishDomainChange('menu', { storeCategoryConfigs: configs });
  try {
    await wbDb.from('store_category_configs').upsert(
      { truck_id: truckId, items, auto_assign: autoAssign !== false, updated_at: new Date().toISOString() },
      { onConflict: 'truck_id' }
    );
  } catch {
    // 云端失败不阻断本地生效（下次进入页面 pullCloudConfigs 会补齐）
  }
}

/** 删除某店配置（回退全局默认） */
export async function removeStoreCategoryConfig(truckId: string): Promise<void> {
  const configs = getStoreCategoryConfigs();
  delete configs[truckId];
  saveLocalConfigs(configs);
  publishDomainChange('menu', { storeCategoryConfigs: configs });
  try {
    await wbDb.from('store_category_configs').delete().eq('truck_id', truckId);
  } catch {
    // ignore
  }
}

/** 跨端同步入口：以发送端的全量配置为准覆盖本地（发送端即权威） */
export function applyRemoteStoreCategoryConfigs(remote: Record<string, StoreCategoryConfig>): void {
  if (!remote || typeof remote !== 'object') return;
  const next: Record<string, StoreCategoryConfig> = {};
  for (const [truckId, cfg] of Object.entries(remote)) {
    if (cfg && Array.isArray(cfg.items)) next[truckId] = cfg;
  }
  saveLocalConfigs(next);
}

/** 从云端拉取全量配置并合并到本地（云端优先，字段缺失忽略） */
export async function pullCloudStoreCategoryConfigs(): Promise<void> {
  try {
    const { data, error } = await wbDb.from('store_category_configs').select('*').limit(500);
    if (error || !Array.isArray(data)) return;
    const configs = getStoreCategoryConfigs();
    let changed = false;
    for (const row of data) {
      if (!row || typeof row !== 'object' || !row.truck_id || !Array.isArray(row.items)) continue;
      const items: StoreCategoryItem[] = row.items
        .filter((it: unknown): it is StoreCategoryItem =>
          !!it && typeof it === 'object' && typeof (it as StoreCategoryItem).categoryId === 'string')
        .map((it: StoreCategoryItem) => ({
          categoryId: it.categoryId,
          visible: it.visible !== false,
          order: typeof it.order === 'number' ? it.order : 0,
          displayName: typeof it.displayName === 'string' ? it.displayName : undefined,
          hideWhenEmpty: it.hideWhenEmpty !== false
        }));
      const remote = { truckId: String(row.truck_id), items, autoAssign: row.auto_assign !== false, updatedAt: row.updated_at };
      const local = configs[remote.truckId];
      if (!local || (remote.updatedAt && local.updatedAt && remote.updatedAt > local.updatedAt) || !local.updatedAt) {
        // 云端更新或本地无时间戳 → 以云端为准
        configs[remote.truckId] = remote;
        changed = true;
      }
    }
    if (changed) saveLocalConfigs(configs);
  } catch {
    // 云端不可达时静默，本地配置继续生效
  }
}
