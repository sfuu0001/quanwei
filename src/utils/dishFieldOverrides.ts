/**
 * 菜品「字段级」本地覆盖层
 * ----------------------------------------------------------------
 * 与 src/utils/dishAvailability.ts (仅 available) 同构。
 *
 * 问题背景：商家在商家端修改菜品字段（名称/价格/描述/图片/分类/规格/排序等）
 * 时，dishes 虽会写入 localStorage(obsidian_truck_dishes)，但每次挂载
 * fetchDishesFromCloud() 在 fromCloud 时会用云端数据整体覆盖本地，而商家
 * 的字段修改从未自动回写云端，于是刷新后改动被还原（"假修改"）。
 *
 * 方案：用一个独立的覆盖层键，记录每道菜被商家改过的字段；在每一次读取
 * 菜品（初始化 / 云端拉取 / 同步总线 / 版本回滚 / cloudbase 落盘前）时，
 * 强制把本地字段合并回去，使商家修改始终优先于云端。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { DishItem } from '../types';

const OVERRIDE_KEY = 'obsidian_dish_field_overrides';

/** 2026-11-29 餐车隔离：键改为 `${truckId}::${dishId}`，兼容旧裸 dishId 读取 */
function scopedKey(dishId: string, truckId?: string): string {
  return truckId ? `${truckId}::${dishId}` : dishId;
}
function readScoped<T>(map: Record<string, T>, dishId: string, truckId?: string): T | undefined {
  if (!truckId) return map[dishId];
  const key = scopedKey(dishId, truckId);
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : map[dishId];
}

export type DishFieldOverride = Partial<DishItem>;

/**
 * 【2026-11-29 主图裂图根治】图片类字段不参与本地覆盖层。
 * ----------------------------------------------------------------------------
 * 根因：商家端 setDishFieldOverride(updatedDish.id, updatedDish) 会把整份 dish
 * （含 imageUrl）写进覆盖层；而云端/历史版本里的 imageUrl 常是「带构建 hash 的
 * bundle 路径」（/assets/lowkey_xxx-CECuYrPy.webp）—— Vite 每次构建 hash 都会变，
 * 旧 hash 在新构建里必 404。applyDishFieldOverrides 在 rematchAllDishImages
 * （图片重匹配，会把 imageUrl 修正为当前构建资源）之后执行，把修正结果又覆盖回
 * 旧 hash → 主图裂图（naturalWidth 0x0），实测复现。
 * 解法：读写两侧都剥离图片字段——主图/卡图/图组一律以 bundle 映射
 * （dishImageMatcher）+ 前端兜底（cardImageFallback / ingredientImageFallback）
 * 为准，覆盖层只管名称/价格/描述等业务字段。
 */
const IMAGE_OVERRIDE_FIELDS = [
  'imageUrl',
  'cardImageUrl',
  'galleryImages',
  'mediaList'
] as const;

export function getDishFieldOverrides(): Record<string, DishFieldOverride> {
  return safeGetStorage<Record<string, DishFieldOverride>>(OVERRIDE_KEY, {});
}

/** 记录某道菜被商家改过的字段（增量合并，available 由 dishAvailability 独占，这里剥离） */
export function setDishFieldOverride(dishId: string, fields: Partial<DishItem>, truckId?: string): void {
  if (!dishId) return;
  const key = scopedKey(dishId, truckId);
  const map = getDishFieldOverrides();
  const { id: _ignoreId, available: _ignoreAvail, ...restAll } = fields as any;
  const rest: Record<string, unknown> = { ...restAll };
  for (const k of IMAGE_OVERRIDE_FIELDS) delete rest[k]; // 图片字段不进覆盖层（见上注释）
  const prev = map[key] || {};
  map[key] = { ...prev, ...rest };
  safeSetStorage(OVERRIDE_KEY, map);
}

export function clearDishFieldOverride(dishId: string): void {
  const map = getDishFieldOverrides();
  if (map[dishId]) {
    delete map[dishId];
    safeSetStorage(OVERRIDE_KEY, map);
  }
}

/** 在菜品读取时套用本地字段覆盖（本地商家修改始终优先于云端；图片字段永不覆盖，见顶部注释） */
export function applyDishFieldOverrides(dishes: DishItem[], truckId?: string): DishItem[] {
  if (!dishes || dishes.length === 0) return dishes;
  const map = getDishFieldOverrides();
  if (!map || Object.keys(map).length === 0) return dishes;
  return dishes.map((d) => {
    const ov = readScoped(map, d.id, truckId);
    if (!ov) return d;
    // available 由 dishAvailability 覆盖层负责，图片字段由 bundle 映射/前端兜底负责，均不参与
    const { available: _ignore, ...restAll } = ov as any;
    const rest: Record<string, unknown> = { ...restAll };
    for (const k of IMAGE_OVERRIDE_FIELDS) delete rest[k];
    return { ...d, ...rest };
  });
}
