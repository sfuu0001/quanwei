/**
 * dishStoreEngine.ts —— 门店 × 菜品 隔离与联动的唯一计算入口
 * ----------------------------------------------------------------------------
 * 设计要点（2026-11-18 多店）：
 *   · 隔离载体：`dish_store_settings`（dish_id + truck_id 一行），没有行 = 用全局默认，老数据零迁移
 *   · 联动载体：`dish_links`（谁售罄 → 谁跟着挂），scope='store' 只影响同店，'all' 影响全部门店
 *   · 库存：`stock` 为空表示不限；下单扣减走 `deductDishStock`，扣到 0 自动置售罄（只影响该店）
 *
 * 铁律：
 *   1) 顾客端"能不能点、多少钱、库存多少"必须全部经过 `resolveDishesForStore`，不允许组件里另算；
 *   2) 任何写操作后调用 `invalidateDishStoreCache()`，避免读到旧数据。
 */

import { wbDb } from './wbCloud';
import { guardedWrite } from './smsService';
import { publishDomainChange } from './realtimeSync';
import { assertWritableTruck } from './scopeGuard';
import type { DishItem } from '../types';

export interface DishStoreSetting {
  dish_id: string;
  truck_id: string;
  available: boolean;
  sold_out: boolean;
  price: number | null;
  stock: number | null;
  category: string | null;
  sub_category: string | null;
  sort_index: number | null;
  sold_out_at: string | null;
}

export interface DishLink {
  id: number;
  trigger_dish_id: string;
  linked_dish_id: string;
  mode: 'disable' | 'hide';
  scope: 'store' | 'all';
  note: string | null;
  is_active: boolean;
}

/** 解析后的菜品：在原 DishItem 上挂门店维度结果 */
export interface ResolvedDish extends DishItem {
  /** 全局价（用于展示"原价/划线"） */
  basePrice: number;
  /** 该店最终售价 */
  storePrice: number;
  /** 该店是否售罄（含联动） */
  storeSoldOut: boolean;
  /** 售罄原因，如「和牛售罄」；无则 null */
  soldOutReason: string | null;
  /** 该店剩余库存，null = 不限 */
  storeStock: number | null;
  /** 联动规则要求隐藏（而非置灰） */
  linkedHidden: boolean;
}

const CACHE_TTL = 30_000;
/* 【2026-11-30】按车 Map 缓存：食客端与商家端各自的车共存不踩踏，
   切回最近看过的车时瞬时命中、零空窗（原单值 cache 是沽清数据串车污染源之一） */
const cacheMap = new Map<string, {
  at: number;
  settings: DishStoreSetting[];
  links: DishLink[];
  allSoldOutTriggers: Set<string>;
}>();

export function invalidateDishStoreCache(): void {
  cacheMap.clear();
}

/** 【2026-11-30】按车设置写后统一广播：让主矩阵/食客端即时重读基线
 *  （此前门店面板沽清只写库零广播，云端已沽清而主矩阵永远不知道）。 */
function notifyStoreSettingsChanged(truckId: string): void {
  try {
    publishDomainChange('dishes', { storeSettingsChanged: true, truckId });
  } catch { /* 实时层未就绪时静默 */ }
}

/**
 * 【2026-11-30 沽清真源切换】同步读取最近一次加载的按车上架状态。
 * 供 applyAvailabilityOverrides（同步函数）在商家端切车时按车重算沽清，
 * 避免再依赖云端 dishes.available 全局单值（它已被跨车 PATCH 污染）。
 * 未加载过该车的 context 时返回 null（调用方回退本地覆盖层/在售默认）。
 */
export function peekDishStoreAvailable(truckId: string): Record<string, boolean> | null {
  const c = cacheMap.get(truckId);
  if (!c) return null;
  const map: Record<string, boolean> = {};
  for (const s of c.settings) {
    /* sold_out 与 available 同义合并：任一为否即视为沽清
       （门店面板售罄开关此前对主矩阵完全不可见，是沽清不刷新的根因之一） */
    map[s.dish_id] = s.available !== false && !s.sold_out;
  }
  return map;
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 读取某门店的设置 + 全量联动规则（带 30s 缓存） */
export async function loadDishStoreContext(truckId: string): Promise<{
  settings: DishStoreSetting[];
  links: DishLink[];
  allSoldOutTriggers: Set<string>;
}> {
  const cached = cacheMap.get(truckId);
  if (cached && Date.now() - cached.at < CACHE_TTL) {
    return { settings: cached.settings, links: cached.links, allSoldOutTriggers: cached.allSoldOutTriggers };
  }

  const [{ data: settingRows }, { data: linkRows }, { data: allRows }] = await Promise.all([
    wbDb.from('dish_store_settings').select('*').eq('truck_id', truckId),
    wbDb.from('dish_links').select('*').eq('is_active', true),
    // 只取"已售罄"的行，用于 scope='all' 的跨店联动判断
    wbDb.from('dish_store_settings').select('dish_id,truck_id,sold_out').eq('sold_out', true)
  ]);

  const settings = (Array.isArray(settingRows) ? settingRows : []).map((r: any) => ({
    dish_id: String(r.dish_id),
    truck_id: String(r.truck_id),
    available: r.available !== false,
    sold_out: r.sold_out === true,
    price: toNum(r.price),
    stock: toNum(r.stock),
    category: r.category ?? null,
    sub_category: r.sub_category ?? null,
    sort_index: toNum(r.sort_index),
    sold_out_at: r.sold_out_at ?? null
  })) as DishStoreSetting[];

  const links = (Array.isArray(linkRows) ? linkRows : []).map((r: any) => ({
    id: Number(r.id),
    trigger_dish_id: String(r.trigger_dish_id),
    linked_dish_id: String(r.linked_dish_id),
    mode: r.mode === 'hide' ? 'hide' : 'disable',
    scope: r.scope === 'all' ? 'all' : 'store',
    note: r.note ?? null,
    is_active: r.is_active !== false
  })) as DishLink[];

  const allSoldOutTriggers = new Set<string>(
    (Array.isArray(allRows) ? allRows : []).map((r: any) => String(r.dish_id))
  );

  cacheMap.set(truckId, { at: Date.now(), settings, links, allSoldOutTriggers });
  return { settings, links, allSoldOutTriggers };
}

/**
 * 核心：把菜品列表解析成"某门店视角"的最终状态。
 * 上架 = 全局上架 && 该店上架；售罄 = 该店售罄 || 联动触发；价格 = 该店价 ?? 全局价。
 */
export function resolveDishesForStore(
  dishes: DishItem[],
  ctx: { settings: DishStoreSetting[]; links: DishLink[]; allSoldOutTriggers: Set<string> },
  truckId: string
): ResolvedDish[] {
  const settingByDish = new Map(ctx.settings.map((s) => [s.dish_id, s]));

  // 1) 先算本店直接售罄集合
  const soldOutDishIds = new Set<string>();
  ctx.settings.forEach((s) => {
    if (s.sold_out) soldOutDishIds.add(s.dish_id);
  });

  // 2) 再叠加联动：触发菜售罄 → 被联动菜
  const linkedState = new Map<string, { disabled: boolean; hidden: boolean; reason: string | null }>();
  const nameById = new Map(dishes.map((d) => [d.id, d.name]));
  for (const link of ctx.links) {
    const triggerSoldOut = ctx.allSoldOutTriggers.has(link.trigger_dish_id)
      || soldOutDishIds.has(link.trigger_dish_id);
    if (!triggerSoldOut) continue;
    const prev = linkedState.get(link.linked_dish_id) || { disabled: false, hidden: false, reason: null };
    linkedState.set(link.linked_dish_id, {
      disabled: link.mode === 'disable' || prev.disabled,
      hidden: link.mode === 'hide' || prev.hidden,
      reason: prev.reason || `${nameById.get(link.trigger_dish_id) || '关联菜品'}售罄`
    });
  }

  return dishes.map((dish) => {
    const st = settingByDish.get(dish.id);
    const linked = linkedState.get(dish.id);
    const storePrice = st?.price ?? dish.price;
    const directSoldOut = Boolean(st?.sold_out);
    const linkSoldOut = Boolean(linked?.disabled);
    const outOfStock = typeof st?.stock === 'number' && st.stock <= 0;

    return {
      ...dish,
      // 该店价覆盖：价格字段直接改，避免下游各页面各算一遍
      price: storePrice,
      basePrice: dish.price,
      storePrice,
      // 该店分类/排序覆盖（如有）
      category: (st?.category as DishItem['category']) || dish.category,
      subCategory: st?.sub_category ?? dish.subCategory,
      available: dish.available !== false && (st?.available !== false) && !linked?.hidden,
      storeSoldOut: directSoldOut || linkSoldOut || outOfStock,
      soldOutReason: directSoldOut ? '本店已售罄' : (outOfStock ? '本店库存已用完' : (linked?.reason ?? null)),
      storeStock: typeof st?.stock === 'number' ? st.stock : null,
      linkedHidden: Boolean(linked?.hidden)
    } as ResolvedDish;
  });
}

/** 该店可点菜品（过滤掉下架/隐藏的） */
export function pickOrderable(resolved: ResolvedDish[]): ResolvedDish[] {
  return resolved.filter((d) => d.available !== false && !d.linkedHidden);
}

/* ------------------------- 写操作 ------------------------- */

/** 单店设置 upsert（价格/库存/售罄/上架/分类排序，只传要改的字段） */
export async function upsertStoreSetting(
  dishId: string,
  truckId: string,
  patch: Partial<Pick<DishStoreSetting, 'available' | 'sold_out' | 'price' | 'stock' | 'category' | 'sub_category' | 'sort_index'>>
): Promise<{ ok: boolean; error?: string }> {
  /* 【阶段 0 护栏】拒绝虚拟权威车 / 未注册车，杜绝云端幽灵行 */
  if (!assertWritableTruck(truckId, 'upsertStoreSetting')) {
    return { ok: false, error: '拒绝写入：无效餐车' };
  }
  const row: Record<string, unknown> = {
    dish_id: dishId,
    truck_id: truckId,
    updated_at: new Date().toISOString(),
    ...patch
  };
  if (patch.sold_out === true) row.sold_out_at = new Date().toISOString();
  if (patch.sold_out === false) row.sold_out_at = null;

  const res = await guardedWrite({ table: 'dish_store_settings', op: 'upsert', data: row });
  invalidateDishStoreCache();
  if (res.ok) notifyStoreSettingsChanged(truckId);
  return res.ok ? { ok: true } : { ok: false, error: res.message || res.error };
}

/** 批量下发：把若干菜品在若干门店设为上架/下架（"一个菜下发多店""多店一键全上架"都走它） */
export async function batchSetAvailability(
  dishIds: string[],
  truckIds: string[],
  available: boolean
): Promise<{ ok: boolean; count: number; error?: string }> {
  if (!dishIds.length || !truckIds.length) return { ok: true, count: 0 };
  /* 【阶段 0 护栏】过滤掉虚拟权威车 / 未注册车，杜绝云端幽灵行 */
  const safeTruckIds = truckIds.filter((id) => assertWritableTruck(id, 'batchSetAvailability'));
  if (!safeTruckIds.length) return { ok: false, count: 0, error: '拒绝写入：无有效餐车' };
  const rows = dishIds.flatMap((dish_id) =>
    safeTruckIds.map((truck_id) => ({
      dish_id,
      truck_id,
      available,
      updated_at: new Date().toISOString()
    }))
  );
  // 受控写接口只收单个对象，逐条下发并统计成功数
  let count = 0;
  let firstError: string | undefined;
  for (const row of rows) {
    const res = await guardedWrite({ table: 'dish_store_settings', op: 'upsert', data: row });
    if (res.ok) {
      count += 1;
    } else if (!firstError) {
      firstError = res.message || res.error || '保存失败';
    }
  }
  invalidateDishStoreCache();
  for (const tid of new Set(safeTruckIds)) notifyStoreSettingsChanged(tid);
  return firstError ? { ok: false, count, error: firstError } : { ok: true, count };
}

/** 售罄开关（只影响指定门店） */
export async function setSoldOut(dishId: string, truckId: string, soldOut: boolean) {
  return upsertStoreSetting(dishId, truckId, { sold_out: soldOut });
}

/**
 * 下单扣库存：扣到 0 自动置售罄（该店）。
 * stock 为 null（不限库存）时直接返回 ok，不写日志。
 */
export async function deductDishStock(
  dishId: string,
  truckId: string,
  qty: number,
  meta?: { reason?: string; orderNo?: string }
): Promise<{ ok: boolean; balance?: number | null; soldOut?: boolean; error?: string }> {
  if (!Number.isFinite(qty) || qty <= 0) return { ok: true };

  const { data, error } = await wbDb
    .from('dish_store_settings')
    .select('stock,sold_out')
    .eq('dish_id', dishId)
    .eq('truck_id', truckId)
    .limit(1);

  if (error) return { ok: false, error: error.message };
  const row = Array.isArray(data) ? data[0] : null;
  if (!row || row.stock === null || row.stock === undefined) return { ok: true, balance: null };

  const current = Number(row.stock);
  const next = Math.max(0, current - qty);
  const soldOut = next === 0;

  const patch: Record<string, unknown> = {
    stock: next,
    updated_at: new Date().toISOString(),
    ...(soldOut ? { sold_out: true, sold_out_at: new Date().toISOString() } : {})
  };
  const upd = await guardedWrite({
    table: 'dish_store_settings',
    op: 'update',
    data: patch,
    match: { dish_id: dishId, truck_id: truckId }
  });
  if (!upd.ok) return { ok: false, error: upd.message || upd.error };

  // 库存流水（不阻塞主流程）
  void guardedWrite({
    table: 'dish_stock_logs',
    op: 'insert',
    data: {
      dish_id: dishId,
      truck_id: truckId,
      delta: -qty,
      balance: next,
      reason: meta?.reason || 'order',
      order_no: meta?.orderNo || null
    }
  });

  invalidateDishStoreCache();
  return { ok: true, balance: next, soldOut };
}

/* ------------------------- 联动规则 CRUD ------------------------- */

export async function loadDishLinks(): Promise<DishLink[]> {
  const { data } = await wbDb.from('dish_links').select('*').order('id', { ascending: true });
  return (Array.isArray(data) ? data : []).map((r: any) => ({
    id: Number(r.id),
    trigger_dish_id: String(r.trigger_dish_id),
    linked_dish_id: String(r.linked_dish_id),
    mode: r.mode === 'hide' ? 'hide' : 'disable',
    scope: r.scope === 'all' ? 'all' : 'store',
    note: r.note ?? null,
    is_active: r.is_active !== false
  })) as DishLink[];
}

export async function upsertDishLink(input: {
  triggerDishId: string;
  linkedDishId: string;
  mode: 'disable' | 'hide';
  scope: 'store' | 'all';
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (input.triggerDishId === input.linkedDishId) {
    return { ok: false, error: '触发菜与被联动菜不能是同一个' };
  }
  const res = await guardedWrite({
    table: 'dish_links',
    op: 'upsert',
    data: {
      trigger_dish_id: input.triggerDishId,
      linked_dish_id: input.linkedDishId,
      mode: input.mode,
      scope: input.scope,
      note: input.note || null,
      is_active: true
    }
  });
  invalidateDishStoreCache();
  return res.ok ? { ok: true } : { ok: false, error: res.message || res.error };
}

export async function removeDishLink(id: number): Promise<{ ok: boolean; error?: string }> {
  const res = await guardedWrite({ table: 'dish_links', op: 'delete', match: { id } });
  invalidateDishStoreCache();
  return res.ok ? { ok: true } : { ok: false, error: res.message || res.error };
}
