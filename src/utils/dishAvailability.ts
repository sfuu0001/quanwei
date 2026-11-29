import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import { wbDb } from './wbCloud';
import { DOMAIN_CLOUD_ENABLED } from './domainCloudSync';
import { upsertStoreSetting, peekDishStoreAvailable } from './dishStoreEngine';
import { assertWritableTruck } from './scopeGuard';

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

/**
 * 2026-11-29 餐车隔离修复：覆盖层键由裸 dishId 改为 `${truckId}::${dishId}`。
 * 读取时兼容旧键（裸 dishId）作为回退，保证历史沽清不丢失；写入只写新键。
 */
function scopedKey(dishId: string, truckId?: string): string {
  return truckId ? `${truckId}::${dishId}` : dishId;
}
function readScoped<T>(map: Record<string, T>, dishId: string, truckId?: string): T | undefined {
  /* 2026-11-30：truckId 提供时只查按车新键，不再回退旧裸键——
     旧键是全局历史数据（无车维度），回退会让切车后沽清依旧串车。 */
  if (!truckId) return map[dishId];
  return map[scopedKey(dishId, truckId)];
}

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

export function setAvailabilityOverride(dishId: string, available: boolean, truckId?: string): void {
  if (!dishId) return;
  /* 【阶段 0 护栏】拒绝虚拟权威车 / 未注册车，杜绝幽灵键 */
  if (!assertWritableTruck(truckId, 'setAvailabilityOverride')) return;
  const key = scopedKey(dishId, truckId);
  const map = getAvailabilityOverrides();
  map[key] = available;
  safeSetStorage(OVERRIDE_KEY, map);
  // 【2026-11-09】实时同步：带上增量，跨设备端才能落地（对方本地没有这份覆盖层）
  // 【2026-11-29】增量键按车隔离，并带 truckId 供接收端按车落地
  publishDomainChange('dishes', { availability: { [key]: available }, truckId, scope: 'availability' });
  /* 【2026-11-30 沽清真源切换】写按车 dish_store_settings（dish_id+truck_id 隔离）。
     不再 PATCH 全局 dishes.available —— 该列无车维度，已被跨车 PATCH 污染
     （线上 20/29 道菜 available=false），是「切店沽清不刷新」的根因。
     无车上下文时保持旧通道兜底。 */
  if (truckId) {
    void upsertStoreSetting(dishId, truckId, { available })
      .then((res) => { if (!res?.ok) console.warn('[DishAvailability] 按车沽清落库失败:', dishId, truckId, res?.error); })
      .catch((e) => console.warn('[DishAvailability] 按车沽清落库异常:', dishId, e));
  } else {
    // 【2026-11-19】沽清持久化：专用增量 PATCH 写云端 dishes 表。
    // 根治「纯净浏览器游客端沽清状态回退」：此前沽清只存本设备覆盖层 + 广播事件（事件不落盘），
    // 新设备冷启动收不到历史事件、覆盖层为空 → 菜品回退到在售。
    // 同时主数据上行通道（dishToRow）已排除 available，杜绝多端全量 upsert 的竞态回写。
    // 防抖批处理：批量沽清（141 条）合并为一次后台队列，逐条 PATCH 不阻塞 UI。
    queueCloudAvailabilityPatch(dishId, available);
  }
}

/* ---- 云端沽清 PATCH 队列（2026-11-19 建；2026-11-20 加固）----
 *
 * 加固原因：原实现是纯 fire-and-forget —— `void update({available}).eq('id', id)`，
 * 错误直接吞掉、也不看影响了多少行。实测云端（PostgREST）对**不存在的 id** 执行
 * PATCH 会返回 HTTP 200 + `[]`，与「成功」在形状上无法区分，于是：
 *   1. 新菜还没上行到云端时点沽清 → 更新 0 行 → 静默“成功” → 换设备一看仍是在售；
 *   2. 网络抖动/超时 → 错误被吞 → 本地覆盖层正确、云端没变 → 游客端回退。
 * 现改为三段式：
 *   a. **意图先落盘**：任何一次沽清/上架先写进 `obsidian_dish_availability_pending`，
 *      即便随后立刻关页/崩溃，下次启动也会补推（该键命中 `obsidian_dish_` 前缀，
 *      发版清理会保留，只有手动强刷才清）；
 *   b. **校验结果**：`.select('id')` 回读影响行，`error` 或 0 行都算失败，进待补推队列；
 *   c. **加载期对账**：`reconcileAvailabilityToCloud()` 在拉到云端菜单后比一次，
 *      本地覆盖层与云端 `available` 不一致就回推，覆盖「上次推送失败」的历史欠账。
 */

const PENDING_PATCH_KEY = 'obsidian_dish_availability_pending';
/** 失败后的重试阶梯（ms）；每次 flush 最多前进一格 */
const PATCH_RETRY_DELAYS = [1200, 4000, 12000];
/** 单条意图最多尝试次数，超过即放弃，避免坏数据永久驻留 */
const PATCH_MAX_TRIES = 6;

interface PendingPatch {
  available: boolean;
  tries: number;
  at: number;
  lastError?: string;
}
type PendingPatchMap = Record<string, PendingPatch>;

export interface AvailabilitySyncDiagnostics {
  pendingCount: number;
  pendingIds: string[];
  pushedOk: number;
  pushedFailed: number;
  /** 本地覆盖与云端不一致、但**没有**待推意图的条数（只观察，不推送） */
  divergentNotPushed: number;
  lastError: string | null;
  lastSuccessAt: string | null;
}

let cloudPatchQueue: Record<string, boolean> = {};
let cloudPatchTimer: ReturnType<typeof setTimeout> | null = null;
let patchRetryTimer: ReturnType<typeof setTimeout> | null = null;

const patchStats = {
  pushedOk: 0,
  pushedFailed: 0,
  divergentNotPushed: 0,
  lastError: null as string | null,
  lastSuccessAt: null as string | null
};

function readPendingPatches(): PendingPatchMap {
  const raw = safeGetStorage<PendingPatchMap>(PENDING_PATCH_KEY, {});
  return raw && typeof raw === 'object' ? raw : {};
}

function writePendingPatches(map: PendingPatchMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (Object.keys(map).length === 0) {
    try { window.localStorage.removeItem(PENDING_PATCH_KEY); } catch {}
    return;
  }
  safeSetStorage(PENDING_PATCH_KEY, map);
}

function describeCloudError(e: unknown): string {
  if (!e) return 'UNKNOWN';
  if (typeof e === 'string') return e;
  if (typeof e === 'object') {
    const o = e as { message?: string; code?: string; kind?: string };
    return [o.kind, o.code, o.message].filter(Boolean).join('|') || 'UNKNOWN';
  }
  return String(e);
}

/** 单条沽清 PATCH：**必须**能区分「成功 / 失败 / 云端无此行」 */
async function pushOneAvailability(
  dishId: string,
  available: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    // .select('id') 会让 SDK 带上 `Prefer: return=representation`，从而回读受影响行：
    // 成功 → [{id}]；id 不存在 → []（HTTP 仍 200，这是必须显式识别的坑）
    const { data, error } = await (wbDb.from('dishes') as any)
      .update({ available })
      .eq('id', dishId)
      .select('id');
    if (error) return { ok: false, error: describeCloudError(error) };
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) return { ok: false, error: 'ROW_NOT_FOUND' };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: describeCloudError(e) };
  }
}

/**
 * 冲待补推队列。可安全重复调用（幂等，逐条 PATCH）。
 *
 * @param opts.includeParked 是否连「已连续失败到上限」的条目一起重试。
 *   应用启动 / 联网恢复 / 加载期对账时传 true（机会难得，值得再试一次）；
 *   短阶梯自动重试时传 false，避免对一条坏数据死循环。
 * @returns 仍未同步成功的条数
 */
export async function flushPendingAvailabilityPatches(
  opts: { includeParked?: boolean } = {}
): Promise<number> {
  const pending = readPendingPatches();
  const ids = Object.keys(pending);
  if (ids.length === 0) return 0;

  for (const id of ids) {
    const entry = pending[id];
    if (!entry) continue;
    // 已到尝试上限：暂停自动重试，但**不删除**——一删就等于永久放弃这个意图。
    // 等下次启动/联网/对账（includeParked=true）再试。
    if (!opts.includeParked && entry.tries >= PATCH_MAX_TRIES) continue;

    const res = await pushOneAvailability(id, entry.available);
    if (res.ok) {
      delete pending[id];
      patchStats.pushedOk += 1;
      patchStats.lastSuccessAt = new Date().toISOString();
    } else {
      patchStats.pushedFailed += 1;
      patchStats.lastError = res.error ?? null;
      const tries = entry.tries + 1;
      if (tries === PATCH_MAX_TRIES) {
        console.warn(
          `[DishAvailability] 沽清补推 ${id} 连续失败 ${tries} 次（最后错误 ${res.error}），暂停自动重试，` +
            '保留意图等下次启动/联网/对账再试'
        );
        // 【2026-11-23 告警】进入「停车」状态时通知 UI（App 监听后 toast，5 分钟节流由监听方控制）
        try {
          window.dispatchEvent(new CustomEvent('obsidian_dish_patch_parked', {
            detail: { dishId: id, tries, lastError: res.error ?? null, pendingCount: Object.keys(pending).length }
          }));
        } catch { /* ignore */ }
      }
      pending[id] = { ...entry, tries, at: Date.now(), lastError: res.error };
    }
  }

  writePendingPatches(pending);
  const left = Object.keys(pending).length;
  const active = Object.values(pending).filter((p) => p.tries < PATCH_MAX_TRIES).length;
  // 只有「还没到上限」的条目才值得继续自动重试；全被暂存的就静默等待下一次触发
  if (active > 0) schedulePatchRetry(active > 10 ? 2 : 0);
  return left;
}

/** 失败后按阶梯重试；最多推进到阶梯末端，之后交给下次启动/联网/对账 */
function schedulePatchRetry(step: number): void {
  if (patchRetryTimer) return;
  const delay = PATCH_RETRY_DELAYS[Math.min(step, PATCH_RETRY_DELAYS.length - 1)];
  patchRetryTimer = setTimeout(() => {
    patchRetryTimer = null;
    void flushPendingAvailabilityPatches();
  }, delay);
}

function queueCloudAvailabilityPatch(dishId: string, available: boolean): void {
  cloudPatchQueue[dishId] = available;

  // 意图先落盘：不等防抖、不等网络，先让「我要把它改成什么」有持久记录
  const pending = readPendingPatches();
  pending[dishId] = { available, tries: 0, at: Date.now() };
  writePendingPatches(pending);

  if (cloudPatchTimer) return;
  cloudPatchTimer = setTimeout(() => {
    cloudPatchQueue = {};
    cloudPatchTimer = null;
    void flushPendingAvailabilityPatches();
  }, 500);
}

/**
 * 加载期对账：只**追讨已登记但没送达**的沽清意图，不擅自把本地状态推给云端。
 *
 * 为什么不是「本地优先一把梭」：
 *   本地覆盖层与云端不一致时，我们**没有可信时间戳**判断谁更新。若一律本地优先，
 *   会出现「手机刚把菜沽清 → 平板（旧覆盖层仍是 true）一开机就把它救活」——
 *   正是这次要修的「沽清回退」的镜像版本。所以推送的唯一授权来源是
 *   `obsidian_dish_availability_pending`：它只由真实的沽清/上架操作写入。
 *
 * 三种情形：
 *   - 云端已等于意图 → 清掉 pending（说明上次其实成功了，只是没来得及记账）
 *   - 云端仍是旧值   → 重置重试计数并立刻补推
 *   - 云端还没这道菜 → 保留 pending，等主数据上行后再补（`pushes` 里会重试）
 * 另有「无 pending 的不一致」只做**报告**，计入诊断，供排查而不改数据。
 *
 * @param cloudDishes 刚从云端拉到的原始菜品（**未叠加本地覆盖**的那份）
 * @returns 本次重新排队补推的条数
 */
export function reconcileAvailabilityToCloud(
  cloudDishes: Array<{ id: string; available?: boolean }>
): number {
  if (!DOMAIN_CLOUD_ENABLED) return 0;
  if (!Array.isArray(cloudDishes) || cloudDishes.length === 0) return 0;

  const cloudById = new Map<string, boolean>();
  for (const dish of cloudDishes) {
    if (!dish || !dish.id) continue;
    cloudById.set(dish.id, Boolean(dish.available));
  }

  const pending = readPendingPatches();
  const retried: string[] = [];
  let healed = 0;

  for (const [id, entry] of Object.entries(pending)) {
    if (!cloudById.has(id)) continue; // 云端还没这道菜，留着等主数据
    if (cloudById.get(id) === entry.available) {
      delete pending[id];
      healed += 1;
      continue;
    }
    pending[id] = { ...entry, tries: 0, at: Date.now() };
    retried.push(id);
  }
  writePendingPatches(pending);

  // 无 pending 的不一致：只报告。这条数字是「有没有别的设备改过价/沽清」的观察窗口。
  const override = getAvailabilityOverrides();
  const channel = getChannelOverrides();
  const divergentNoIntent: string[] = [];
  for (const [id, cloudAvailable] of cloudById) {
    let local: boolean | undefined;
    const ch = channel[id];
    if (ch) local = Boolean(ch.delivery || ch.dineIn || ch.pickup);
    else if (Object.prototype.hasOwnProperty.call(override, id)) local = override[id];
    if (local === undefined) continue;
    if (local !== cloudAvailable && !retried.includes(id)) divergentNoIntent.push(id);
  }
  patchStats.divergentNotPushed = divergentNoIntent.length;

  if (retried.length > 0) {
    void flushPendingAvailabilityPatches({ includeParked: true });
    console.info(
      `[DishAvailability] 对账：${retried.length} 条沽清意图未送达，已重新排队补推`,
      retried.slice(0, 10)
    );
  }
  if (healed > 0) {
    console.info(`[DishAvailability] 对账：${healed} 条意图云端已生效，清理本地待推记录`);
  }
  if (divergentNoIntent.length > 0) {
    // 刻意不推：没有时间戳，本地不一定是新的
    console.info(
      `[DishAvailability] 观察：${divergentNoIntent.length} 条本地覆盖与云端不一致但没有待推意图，按云端为准`,
      divergentNoIntent.slice(0, 10)
    );
  }

  return retried.length;
}

export function getAvailabilitySyncDiagnostics(): AvailabilitySyncDiagnostics {
  const pending = readPendingPatches();
  return {
    pendingCount: Object.keys(pending).length,
    pendingIds: Object.keys(pending).slice(0, 20),
    pushedOk: patchStats.pushedOk,
    pushedFailed: patchStats.pushedFailed,
    divergentNotPushed: patchStats.divergentNotPushed,
    lastError: patchStats.lastError,
    lastSuccessAt: patchStats.lastSuccessAt
  };
}

export function getChannelOverrides(_truckId?: string): Record<string, DishChannelStatus> {
  // 2026-11-19 修复「纯净浏览器沽清回退」：本地无渠道覆盖存储时返回空映射（回退云端 available），
  // 不再返回 DEFAULT_CHANNEL_OVERRIDES —— 旧默认值会把 12 个招牌菜（dish-1~8/dish-pos-1~4）
  // 强制救活为在售，无视商家沽清与云端沽清状态，导致纯净环境打开食客端时菜单回退。
  // DEFAULT_CHANNEL_OVERRIDES 保留给「重置为默认渠道」的显式入口使用。
  const stored = safeGetStorage<Record<string, DishChannelStatus> | null>(CHANNEL_OVERRIDE_KEY, null);
  return stored && typeof stored === 'object' ? stored : {};
}

export function setChannelOverride(dishId: string, status: DishChannelStatus, truckId?: string): void {
  if (!dishId) return;
  /* 【阶段 0 护栏】拒绝虚拟权威车 / 未注册车，杜绝幽灵键 */
  if (!assertWritableTruck(truckId, 'setChannelOverride')) return;
  const key = scopedKey(dishId, truckId);
  const map = getChannelOverrides();
  map[key] = status;
  safeSetStorage(CHANNEL_OVERRIDE_KEY, map);

  // 保持全局 available 同步：只要任意渠道开启即为全局在售
  const isAnyActive = status.delivery || status.dineIn || status.pickup;
  const availMap = getAvailabilityOverrides();
  availMap[key] = isAnyActive;
  safeSetStorage(OVERRIDE_KEY, availMap);

  // 同步写云端：渠道开关同样落按车真源（2026-11-30 沽清真源切换）
  if (truckId) {
    void upsertStoreSetting(dishId, truckId, { available: isAnyActive })
      .then((res) => { if (!res?.ok) console.warn('[DishAvailability] 渠道开关落库失败:', dishId, truckId, res?.error); })
      .catch((e) => console.warn('[DishAvailability] 渠道开关落库异常:', dishId, e));
  } else {
    queueCloudAvailabilityPatch(dishId, isAnyActive);
  }

  // 【2026-11-09 修复】单条渠道开关（堂食/外卖/自提）也必须带 **channel 增量**。
  // 原实现只走 setAvailabilityOverride，广播里只有 availability —— 但顾客端判「堂食可不可售」
  // 读的是 CHANNEL_OVERRIDE_KEY，跨设备端拿不到这份数据，表现为「商家开了堂食，顾客端没反应」。
  publishDomainChange('dishes', {
    availability: { [key]: isAnyActive },
    channel: { [key]: status },
    truckId,
    scope: 'channel'
  });
}

export function setChannelOverridesBulk(overrides: Record<string, DishChannelStatus>, truckId?: string): void {
  /* 【阶段 0 护栏】拒绝虚拟权威车 / 未注册车，杜绝幽灵键 */
  if (!assertWritableTruck(truckId, 'setChannelOverridesBulk')) return;
  const map = getChannelOverrides();
  const availMap = getAvailabilityOverrides();
  const avDelta: AvailabilityOverrideMap = {};
  const chDelta: Record<string, DishChannelStatus> = {};
  for (const [id, status] of Object.entries(overrides)) {
    const key = scopedKey(id, truckId);
    map[key] = status;
    const isAnyActive = status.delivery || status.dineIn || status.pickup;
    availMap[key] = isAnyActive;
    if (truckId) {
      void upsertStoreSetting(id, truckId, { available: isAnyActive })
        .then((res) => { if (!res?.ok) console.warn('[DishAvailability] 批量沽清落库失败:', id, truckId, res?.error); })
        .catch((e) => console.warn('[DishAvailability] 批量沽清落库异常:', id, e));
    } else {
      queueCloudAvailabilityPatch(id, isAnyActive);
    }
    avDelta[key] = isAnyActive;
    chDelta[key] = status;
  }
  safeSetStorage(CHANNEL_OVERRIDE_KEY, map);
  safeSetStorage(OVERRIDE_KEY, availMap);
  // 【2026-11-09】实时同步：批量操作带上完整增量，其它标签页/设备一次落地
  publishDomainChange('dishes', { availability: avDelta, channel: chDelta, truckId, scope: 'channel-bulk' });
}

/**
 * 校验指定菜品在目标渠道（外卖 / 堂食 / 自提）是否处于在售状态
 */
export function isDishAvailableInChannel(
  dish: { id: string; available?: boolean; orderType?: string },
  channel?: 'delivery' | 'dine_in' | 'pickup' | 'all' | string,
  truckId?: string
): boolean {
  if (!dish) return false;
  /* 【2026-11-29 P0 修复】全局沽清一票否决：渠道覆盖只能「收窄」渠道，
     不能把已沽清（available=false）的菜救活——此前 override 分支直接 return，
     完全跳过 dish.available 判定，导致沽清后食客端仍能点、能下单。 */
  if (dish.available === false) return false;
  const channelMap = getChannelOverrides();
  const override = readScoped(channelMap, dish.id, truckId);

  if (override) {
    if (channel === 'delivery') return Boolean(override.delivery);
    if (channel === 'dine_in') return Boolean(override.dineIn);
    if (channel === 'pickup') return Boolean(override.pickup);
    return Boolean(override.delivery || override.dineIn || override.pickup);
  }

  // 若无渠道覆盖，按 dish 自身属性回退
  if (channel === 'delivery' && dish.orderType === 'dine_in') return false;
  if (channel === 'dine_in' && dish.orderType === 'delivery') return false;
  return true;
}

/** 把本地「沽清 / 上架」及渠道覆盖套用到菜品列表上（本地修改优先于云端）。 */
export function applyAvailabilityOverrides<T extends { id: string; available?: boolean; baseAvailable?: boolean }>(
  dishes: T[],
  truckId?: string,
  /** 【2026-11-30】显式按车基线（商家端自持，避免与食客端共享缓存互相踩踏） */
  storeBaseline?: Record<string, boolean> | null
): T[] {
  if (!dishes || dishes.length === 0) return dishes;
  const map = getAvailabilityOverrides();
  const channelMap = getChannelOverrides();
  /* 【2026-11-30 沽清真源切换】按车门店设置为第一基线（dish_store_settings 真隔离），
     云端 dishes.available 全局列已废弃（跨车污染）。 */
  const storeAvail = storeBaseline !== undefined
    ? storeBaseline
    : (truckId ? peekDishStoreAvailable(truckId) : null);

  let changed = false;
  const next = dishes.map((d) => {
    /* 2026-11-30 多车隔离：available 可能已被上一辆车的沽清覆盖改写，
       基线优先级：按车门店设置 > 云端基线 baseAvailable > 当前值。 */
    const base =
      storeAvail && storeAvail[d.id] !== undefined
        ? storeAvail[d.id]
        : (d.baseAvailable ?? d.available);
    /* 【2026-11-29 P0 修复】两级优先级：
       ① 全局沽清（availability override = false）一票否决，渠道覆盖不能救活；
       ② 全局上架（=true）时渠道覆盖可进一步「收窄」（某渠道关）；
       ③ 无全局记录时，渠道覆盖生效，否则以云端 available 为准。
       此前 channel 优先于 availability，导致「沽清被渠道覆盖救活」——用户所说 bug。 */
    const globalAvail = readScoped(map, d.id, truckId);
    if (globalAvail === false) {
      // 全局沽清一票否决：必须把 available 显式置 false（不能直接 return d，
      // 否则 d.available 仍是云端原值 true，食客端照样能点）
      if (d.available === false) return d;
      changed = true;
      return { ...d, available: false };
    }

    let targetAvail = base;
    const ch = readScoped(channelMap, d.id, truckId);
    if (ch) {
      targetAvail = ch.delivery || ch.dineIn || ch.pickup;
      if (globalAvail === true && !targetAvail) targetAvail = true; // 全局上架优先于渠道全关
    } else if (globalAvail !== undefined) {
      targetAvail = globalAvail;
    }
    // 无覆盖记录时保持云端 available（云拉取已带沽清状态）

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
      /* 【2026-11-30 防裸键污染】旧格式广播（裸 dishId，无车维度）一律丢弃：
         落进存储后虽不再被按车读取，但会永久驻留并误导诊断。 */
      if (!id.includes('::')) continue;
      if (map[id] !== v) { map[id] = v; changed = true; }
    }
    if (changed) safeSetStorage(OVERRIDE_KEY, map);
  }

  if (p.channel && typeof p.channel === 'object') {
    const chMap = getChannelOverrides();
    let chChanged = false;
    for (const [id, st] of Object.entries(p.channel)) {
      if (!id || !st) continue;
      if (!id.includes('::')) continue; // 同上：裸键广播不落地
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
