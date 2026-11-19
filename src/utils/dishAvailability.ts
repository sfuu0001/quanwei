import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import { wbDb } from './wbCloud';

/**
 * 商家端「沽清 / 上架」及各渠道（外卖 / 堂食 / 自提）持久化覆盖层。
 *
 * 菜品 `available` 字段既可能被云端数据覆盖（每次挂载都会从云拉取菜单），
 * 也会被本地版本回滚引擎重写本地 `obsidian_truck_dishes`。
 * 因此把商家对「在售 / 沽清 / 渠道通售」的修改单独存进本地安全存储：
 * - `obsidian_dish_availability_overrides`: 全局在售开关映射
 * - `obsidian_dish_channel_overrides`: 外卖/堂食/自提渠道独立供售状态
 * 并在每一次从云端 / 本地读取菜品时强制套用，确保刷新页面后不被云端数据冲掉。
 */

const OVERRIDE_KEY = 'obsidian_dish_availability_overrides';
const CHANNEL_OVERRIDE_KEY = 'obsidian_dish_channel_overrides';

export type AvailabilityOverrideMap = Record<string, boolean>;

export interface DishChannelStatus {
  delivery: boolean;
  dineIn: boolean;
  pickup: boolean;
}

export const DEFAULT_CHANNEL_OVERRIDES: Record<string, DishChannelStatus> = {
  'dish-1': { dineIn: true, delivery: true, pickup: true },
  'dish-2': { dineIn: true, delivery: false, pickup: false },
  'dish-3': { dineIn: true, delivery: true, pickup: true },
  'dish-4': { dineIn: true, delivery: true, pickup: true },
  'dish-5': { dineIn: true, delivery: true, pickup: true },
  'dish-6': { dineIn: true, delivery: true, pickup: true },
  'dish-7': { dineIn: true, delivery: true, pickup: true },
  'dish-8': { dineIn: true, delivery: true, pickup: true },
  'dish-pos-1': { dineIn: true, delivery: true, pickup: true },
  'dish-pos-2': { dineIn: true, delivery: true, pickup: true },
  'dish-pos-3': { dineIn: true, delivery: true, pickup: true },
  'dish-pos-4': { dineIn: true, delivery: true, pickup: true }
};

export function getAvailabilityOverrides(): AvailabilityOverrideMap {
  return safeGetStorage<AvailabilityOverrideMap>(OVERRIDE_KEY, {});
}

export function setAvailabilityOverride(dishId: string, available: boolean): void {
  if (!dishId) return;
  const map = getAvailabilityOverrides();
  map[dishId] = available;
  safeSetStorage(OVERRIDE_KEY, map);
  // 【2026-11-09】实时同步：带上增量，跨设备端才能落地（对方本地没有这份覆盖层）
  publishDomainChange('dishes', { availability: { [dishId]: available } });
  // 【2026-11-19】沽清持久化：专用增量 PATCH 写云端 dishes 表。
  // 根治「纯净浏览器游客端沽清状态回退」：此前沽清只存本设备覆盖层 + 广播事件（事件不落盘），
  // 新设备冷启动收不到历史事件、覆盖层为空 → 菜品回退到在售。
  // 同时主数据上行通道（dishToRow）已排除 available，杜绝多端全量 upsert 的竞态回写。
  // 防抖批处理：批量沽清（141 条）合并为一次后台队列，逐条 PATCH 不阻塞 UI。
  queueCloudAvailabilityPatch(dishId, available);
}

/* ---- 云端沽清 PATCH 防抖队列（2026-11-19）---- */
let cloudPatchQueue: Record<string, boolean> = {};
let cloudPatchTimer: ReturnType<typeof setTimeout> | null = null;

function queueCloudAvailabilityPatch(dishId: string, available: boolean): void {
  cloudPatchQueue[dishId] = available;
  if (cloudPatchTimer) return;
  cloudPatchTimer = setTimeout(() => {
    const batch = cloudPatchQueue;
    cloudPatchQueue = {};
    cloudPatchTimer = null;
    const ids = Object.keys(batch);
    if (ids.length === 0) return;
    // 逐条 fire-and-forget；失败不阻断（本地覆盖层仍生效，下次沽清会重写）
    ids.forEach((id) => {
      try {
        void (wbDb.from('dishes') as any)
          .update({ available: batch[id] })
          .eq('id', id);
      } catch { /* 云不可达静默，下次操作重试 */ }
    });
  }, 500);
}

export function getChannelOverrides(): Record<string, DishChannelStatus> {
  // 2026-11-19 修复「纯净浏览器沽清回退」：本地无渠道覆盖存储时返回空映射（回退云端 available），
  // 不再返回 DEFAULT_CHANNEL_OVERRIDES —— 旧默认值会把 12 个招牌菜（dish-1~8/dish-pos-1~4）
  // 强制救活为在售，无视商家沽清与云端沽清状态，导致纯净环境打开食客端时菜单回退。
  // DEFAULT_CHANNEL_OVERRIDES 保留给「重置为默认渠道」的显式入口使用。
  const stored = safeGetStorage<Record<string, DishChannelStatus> | null>(CHANNEL_OVERRIDE_KEY, null);
  return stored && typeof stored === 'object' ? stored : {};
}

export function setChannelOverride(dishId: string, status: DishChannelStatus): void {
  if (!dishId) return;
  const map = getChannelOverrides();
  map[dishId] = status;
  safeSetStorage(CHANNEL_OVERRIDE_KEY, map);

  // 保持全局 available 同步：只要任意渠道开启即为全局在售
  const isAnyActive = status.delivery || status.dineIn || status.pickup;
  const availMap = getAvailabilityOverrides();
  availMap[dishId] = isAnyActive;
  safeSetStorage(OVERRIDE_KEY, availMap);

  // 【2026-11-09 修复】单条渠道开关（堂食/外卖/自提）也必须带 **channel 增量**。
  // 原实现只走 setAvailabilityOverride，广播里只有 availability —— 但顾客端判「堂食可不可售」
  // 读的是 CHANNEL_OVERRIDE_KEY，跨设备端拿不到这份数据，表现为「商家开了堂食，顾客端没反应」。
  publishDomainChange('dishes', {
    availability: { [dishId]: isAnyActive },
    channel: { [dishId]: status },
  });
}

export function setChannelOverridesBulk(overrides: Record<string, DishChannelStatus>): void {
  const map = getChannelOverrides();
  const availMap = getAvailabilityOverrides();
  for (const [id, status] of Object.entries(overrides)) {
    map[id] = status;
    availMap[id] = status.delivery || status.dineIn || status.pickup;
  }
  safeSetStorage(CHANNEL_OVERRIDE_KEY, map);
  safeSetStorage(OVERRIDE_KEY, availMap);
  // 【2026-11-09】实时同步：批量操作带上完整增量，其它标签页/设备一次落地
  const avDelta: AvailabilityOverrideMap = {};
  const chDelta: Record<string, DishChannelStatus> = {};
  for (const [id, st] of Object.entries(overrides)) {
    avDelta[id] = st.delivery || st.dineIn || st.pickup;
    chDelta[id] = st;
  }
  publishDomainChange('dishes', { availability: avDelta, channel: chDelta });
}

/**
 * 校验指定菜品在目标渠道（外卖 / 堂食 / 自提）是否处于在售状态
 */
export function isDishAvailableInChannel(
  dish: { id: string; available?: boolean; orderType?: string },
  channel?: 'delivery' | 'dine_in' | 'pickup' | 'all' | string
): boolean {
  if (!dish) return false;
  const channelMap = getChannelOverrides();
  const override = channelMap[dish.id];

  if (override) {
    if (channel === 'delivery') return Boolean(override.delivery);
    if (channel === 'dine_in') return Boolean(override.dineIn);
    if (channel === 'pickup') return Boolean(override.pickup);
    return Boolean(override.delivery || override.dineIn || override.pickup);
  }

  // 若无渠道覆盖，按 dish 自身属性回退
  if (dish.available === false) return false;
  if (channel === 'delivery' && dish.orderType === 'dine_in') return false;
  if (channel === 'dine_in' && dish.orderType === 'delivery') return false;
  return true;
}

/** 把本地「沽清 / 上架」及渠道覆盖套用到菜品列表上（本地修改优先于云端）。 */
export function applyAvailabilityOverrides<T extends { id: string; available?: boolean }>(
  dishes: T[]
): T[] {
  if (!dishes || dishes.length === 0) return dishes;
  const map = getAvailabilityOverrides();
  const channelMap = getChannelOverrides();

  let changed = false;
  const next = dishes.map((d) => {
    let targetAvail = d.available;
    if (channelMap[d.id]) {
      const ch = channelMap[d.id];
      targetAvail = ch.delivery || ch.dineIn || ch.pickup;
    } else if (Object.prototype.hasOwnProperty.call(map, d.id)) {
      targetAvail = map[d.id];
    }
    // 2026-11-19 修复「纯净浏览器沽清回退」：删除旧的 12 招牌菜强制在售分支。
    // 原逻辑（dish-1~8/dish-pos-1~4 未被本设备沽清时强制 available=true）会无视云端沽清状态，
    // 导致纯净浏览器（本地覆盖层为空）打开食客端时，商家已下架的招牌菜回退到在售。
    // 现语义：本地覆盖层没有记录时，以云端 available 为准（云拉取已带沽清状态）。

    if (targetAvail !== d.available) {
      changed = true;
      return { ...d, available: targetAvail };
    }
    return d;
  });
  return changed ? next : dishes;
}



/**
 * 【2026-11-09】把远端（其它设备）广播来的覆盖层增量合并到本地存储。
 * 跨设备场景下对方本地没有这份数据，必须靠 payload 落地，否则「收到通知但界面不变」。
 */
export function mergeRemoteOverrides(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as {
    availability?: AvailabilityOverrideMap;
    channel?: Record<string, DishChannelStatus>;
  };
  let changed = false;

  if (p.availability && typeof p.availability === 'object') {
    const map = getAvailabilityOverrides();
    for (const [id, v] of Object.entries(p.availability)) {
      if (!id || typeof v !== 'boolean') continue;
      if (map[id] !== v) { map[id] = v; changed = true; }
    }
    if (changed) safeSetStorage(OVERRIDE_KEY, map);
  }

  if (p.channel && typeof p.channel === 'object') {
    const chMap = getChannelOverrides();
    let chChanged = false;
    for (const [id, st] of Object.entries(p.channel)) {
      if (!id || !st) continue;
      const cur = chMap[id];
      if (!cur || cur.dineIn !== st.dineIn || cur.delivery !== st.delivery || cur.pickup !== st.pickup) {
        chMap[id] = st;
        chChanged = true;
      }
    }
    if (chChanged) { safeSetStorage(CHANNEL_OVERRIDE_KEY, chMap); changed = true; }
  }

  return changed;
}
