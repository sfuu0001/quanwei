/**
 * 三域云通道（2026-11-08）
 * ----------------------------------------------------------------------------
 * 菜品 / 券模板 / 用户持券 / 用户档案 四个数据域直连 WorkBuddy 云 PostgREST。
 *
 * 铁律：
 *   1. 本文件所有导出函数**永不抛错**，云失败一律降级为 ok:false + warn，绝不阻断本地流程。
 *   2. 读取必须能区分「云端为空」与「云端不可达」：
 *        - 不可达（网络/超时/非 200）→ { ok:false }，调用方保持本地数据不变
 *        - 可达但表空（[]）       → { ok:true, rows:[] }，调用方应播种（把本地数据上行）
 *   3. 写入一律 upsert + onConflict 主键（幂等，重复不 409）。
 *   4. 单列存查询字段，其余整包塞 jsonb 列；读取时单列覆盖回 payload，避免双份数据漂移。
 *   5. DOMAIN_CLOUD_ENABLED 为总闸，置 false 即整体回滚到纯本地。
 */
import { wbDb } from './wbCloud';
import type { DishItem } from '../types';
import type { CouponItem, UserCouponRecord } from '../types/coupon';
import type { UserProfile } from '../types/user';
import type { Order } from '../types';

/** 总闸：置 false 后本模块所有读写立即空转（不产生任何网络请求） */
export const DOMAIN_CLOUD_ENABLED = true;

/** 单次云请求超时（ms）——避免网络黑洞把启动流程挂死 */
const CLOUD_TIMEOUT_MS = 8000;

/** 读取结果信封 */
export interface PullResult<T> {
  ok: boolean;
  rows: T[];
  error?: string;
}

/** 写入结果信封 */
export interface PushResult {
  ok: boolean;
  error?: string;
}

// ==========================================
// 0. 内部工具
// ==========================================

/** 把错误对象压成一行可读文本 */
function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return 'unknown error';
  }
}

/**
 * 统一失败出口：只 warn 不 error（部分页面会捕获 console.error 做告警）。
 * 返回 ok:false 让调用方感知，而不是抛错打断本地流程。
 */
function fail(scope: string, e: unknown): { ok: false; error: string } {
  const msg = errText(e);
  console.warn(`[DomainCloud] ${scope} 失败（已降级本地）:`, msg);
  return { ok: false, error: msg };
}

/**
 * 给任意 thenable 套超时：超时 reject，让上层走 catch 降级。
 * 入参用 Thenable 而非 Promise —— supabase 风格的查询 builder 是 thenable 但不是原生 Promise。
 */
interface Thenable<T> {
  then(onFulfilled: (value: T) => void, onRejected: (reason: unknown) => void): unknown;
}

function withTimeout<T>(task: Thenable<T>, ms = CLOUD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`云端请求超时（${ms}ms）`)), ms);
    task.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/** numeric 列可能是字符串 → 安全转数字 */
function toNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** 通用 jsonb 收窄：只有普通对象才值得展开，其余一律回退 */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 从行里取出 jsonb 字段并收窄为对象（null / 字符串 / 数组都视作空对象） */
function readJsonbObject(raw: unknown): Record<string, unknown> {
  return isPlainObject(raw) ? raw : {};
}

// ==========================================
// 1. 菜品
// ==========================================

/** dishes 表：DishItem 中单独成列的查询字段 */
const DISH_COLUMNS = [
  'id',
  'name',
  'enName',
  'category',
  'subCategory',
  'price',
  'originalPrice',
  'available',
  'orderType',
  'isPopular',
  'isChefSpecial'
] as const;

/**
 * DishItem → PostgREST 行。
 * 单列字段从 payload 中剔除，写进对应列；其余 42 个字段整体进 payload。
 */
export function dishToRow(dish: DishItem): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...dish };
  for (const key of DISH_COLUMNS) delete payload[key];
  /* baseAvailable 是本地多云车基线，不上行（云端 available 列才是真值） */
  delete payload.baseAvailable;

  return {
    id: dish.id,
    name: dish.name,
    en_name: dish.enName ?? '',
    category: dish.category,
    sub_category: dish.subCategory ?? null,
    price: dish.price,
    original_price: dish.originalPrice ?? null,
    // 2026-11-19：沽清状态（available）不再随主数据上行。
    // 根因：各端全量差异上行（整行 upsert）会用自己 state 里的旧沽清状态覆盖云端，
    // 造成「商家全下架后，纯净浏览器游客端看到部分菜品回退到在售」。
    // 沽清改由 dishAvailability.setAvailabilityOverride 的专用增量 PATCH 通道写云，
    // 主数据通道（改价/改名/换图）不再触碰该字段。
    order_type: dish.orderType,
    is_popular: dish.isPopular ?? false,
    is_chef_special: dish.isChefSpecial ?? false,
    payload
  };
}

/**
 * PostgREST 行 → DishItem。
 * 单列值覆盖回 payload（单列是权威），价格强转 Number。
 */
export function rowToDish(row: unknown): DishItem | null {
  if (!isPlainObject(row)) return null;
  const id = typeof row.id === 'string' ? row.id : '';
  if (!id) return null;

  const merged: Record<string, unknown> = {
    ...readJsonbObject(row.payload),
    id,
    name: typeof row.name === 'string' ? row.name : '',
    enName: typeof row.en_name === 'string' ? row.en_name : '',
    category: row.category ?? 'mains',
    subCategory: typeof row.sub_category === 'string' ? row.sub_category : undefined,
    price: toNum(row.price) ?? 0,
    originalPrice: toNum(row.original_price),
    /* 【2026-11-30 沽清真源切换】云端 dishes.available 全局列已废弃：
       该列无车维度，被跨车 PATCH 污染（线上 20/29 道菜=false），
       是「切店沽清不刷新」根因。沽清真源改为按车 dish_store_settings，
       此处一律默认在售。 */
    available: true,
    baseAvailable: true,
    orderType: row.order_type ?? 'both',
    isPopular: row.is_popular === true,
    isChefSpecial: row.is_chef_special === true
  };

  return merged as unknown as DishItem;
}

/** 拉取全部菜品；ok:true 且 rows 为空表示「云端可达但空表」 */
export async function pullDishes(): Promise<PullResult<DishItem>> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, rows: [], error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    const { data, error } = await withTimeout(wbDb.from('dishes').select('*').limit(500));
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    const dishes = rows.map(rowToDish).filter((d): d is DishItem => d !== null);
    return { ok: true, rows: dishes };
  } catch (e) {
    return { ...fail('pullDishes', e), rows: [] };
  }
}

/** 批量上行菜品（分片 upsert，onConflict=id） */
export async function pushDishes(list: DishItem[]): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!Array.isArray(list) || list.length === 0) return { ok: true };
  try {
    const CHUNK = 50;
    for (let i = 0; i < list.length; i += CHUNK) {
      const chunk = list.slice(i, i + CHUNK).map(dishToRow);
      const { error } = await withTimeout(wbDb.from('dishes').upsert(chunk, { onConflict: 'id' }));
      if (error) throw error;
    }
    return { ok: true };
  } catch (e) {
    return fail('pushDishes', e);
  }
}

/** 单条上行菜品（商家端差异上行用） */
export async function pushDish(dish: DishItem): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    const { error } = await withTimeout(wbDb.from('dishes').upsert(dishToRow(dish), { onConflict: 'id' }));
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail('pushDish', e);
  }
}

// ==========================================
// 2. 券模板
// ==========================================

/** coupons 表：CouponItem 中单独成列的查询字段 */
const COUPON_COLUMNS = [
  'id',
  'code',
  'title',
  'couponType',
  'discountValue',
  'minSpend',
  'status',
  'expireDate',
  'totalQuantity',
  'issuedCount',
  'usedCount',
  'truckScopeType'
] as const;

/** CouponItem → PostgREST 行（单列剔除后其余进 payload） */
export function couponToRow(coupon: CouponItem): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...coupon };
  for (const key of COUPON_COLUMNS) delete payload[key];

  return {
    id: coupon.id,
    code: coupon.code,
    title: coupon.title,
    coupon_type: coupon.couponType,
    discount_value: coupon.discountValue,
    min_spend: coupon.minSpend,
    status: coupon.status,
    expire_date: coupon.expireDate,
    total_quantity: coupon.totalQuantity,
    issued_count: coupon.issuedCount,
    used_count: coupon.usedCount,
    truck_scope_type: coupon.truckScopeType ?? null,
    payload
  };
}

/** PostgREST 行 → CouponItem（单列覆盖回 payload，数值强转） */
export function rowToCoupon(row: unknown): CouponItem | null {
  if (!isPlainObject(row)) return null;
  const id = typeof row.id === 'string' ? row.id : '';
  if (!id) return null;

  const merged: Record<string, unknown> = {
    ...readJsonbObject(row.payload),
    id,
    code: typeof row.code === 'string' ? row.code : '',
    title: typeof row.title === 'string' ? row.title : '',
    couponType: row.coupon_type ?? 'amount_cut',
    discountValue: toNum(row.discount_value) ?? 0,
    minSpend: toNum(row.min_spend) ?? 0,
    status: row.status ?? 'active',
    expireDate: typeof row.expire_date === 'string' ? row.expire_date : '',
    totalQuantity: toNum(row.total_quantity) ?? 0,
    issuedCount: toNum(row.issued_count) ?? 0,
    usedCount: toNum(row.used_count) ?? 0,
    truckScopeType: typeof row.truck_scope_type === 'string' ? row.truck_scope_type : undefined
  };

  return merged as unknown as CouponItem;
}

export async function pullCoupons(): Promise<PullResult<CouponItem>> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, rows: [], error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    const { data, error } = await withTimeout(wbDb.from('coupons').select('*').limit(500));
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    const coupons = rows.map(rowToCoupon).filter((c): c is CouponItem => c !== null);
    return { ok: true, rows: coupons };
  } catch (e) {
    return { ...fail('pullCoupons', e), rows: [] };
  }
}

export async function pushCoupons(list: CouponItem[]): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!Array.isArray(list) || list.length === 0) return { ok: true };
  try {
    const CHUNK = 50;
    for (let i = 0; i < list.length; i += CHUNK) {
      const chunk = list.slice(i, i + CHUNK).map(couponToRow);
      const { error } = await withTimeout(wbDb.from('coupons').upsert(chunk, { onConflict: 'id' }));
      if (error) throw error;
    }
    return { ok: true };
  } catch (e) {
    return fail('pushCoupons', e);
  }
}

export async function pushCoupon(coupon: CouponItem): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    const { error } = await withTimeout(wbDb.from('coupons').upsert(couponToRow(coupon), { onConflict: 'id' }));
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail('pushCoupon', e);
  }
}

// ==========================================
// 3. 用户持券
// ==========================================

/** UserCouponRecord → PostgREST 行；完整券实体进 coupon_snapshot */
export function userCouponToRow(record: UserCouponRecord, uid: string): Record<string, unknown> {
  return {
    record_id: record.userCouponId,
    user_uid: uid,
    coupon_id: record.couponId,
    coupon_code: record.coupon?.code ?? '',
    status: record.status,
    acquired_at: record.acquiredAt,
    used_at: record.usedAt ?? null,
    used_order_no: record.usedOrderNo ?? null,
    coupon_snapshot: record.coupon ?? null
  };
}

/** PostgREST 行 → UserCouponRecord；snapshot 缺失则丢弃该行（形态 A 要求 coupon 必填） */
export function rowToUserCoupon(row: unknown): UserCouponRecord | null {
  if (!isPlainObject(row)) return null;
  const recordId = typeof row.record_id === 'string' ? row.record_id : '';
  if (!recordId) return null;

  const snapshot = readJsonbObject(row.coupon_snapshot);
  if (Object.keys(snapshot).length === 0) return null;

  const couponId =
    typeof row.coupon_id === 'string' && row.coupon_id
      ? row.coupon_id
      : typeof snapshot.id === 'string'
        ? snapshot.id
        : '';

  return {
    userCouponId: recordId,
    couponId,
    coupon: snapshot as unknown as CouponItem,
    status: (row.status === 'used' || row.status === 'expired' ? row.status : 'available'),
    acquiredAt: typeof row.acquired_at === 'string' ? row.acquired_at : '',
    usedAt: typeof row.used_at === 'string' ? row.used_at : undefined,
    usedOrderNo: typeof row.used_order_no === 'string' ? row.used_order_no : undefined
  };
}

export async function pullUserCoupons(uid: string): Promise<PullResult<UserCouponRecord>> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, rows: [], error: 'DOMAIN_CLOUD_DISABLED' };
  if (!uid) return { ok: false, rows: [], error: 'MISSING_UID' };
  try {
    const { data, error } = await withTimeout(
      wbDb.from('user_coupons').select('*').eq('user_uid', uid).limit(500)
    );
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    const records = rows.map(rowToUserCoupon).filter((r): r is UserCouponRecord => r !== null);
    return { ok: true, rows: records };
  } catch (e) {
    return { ...fail('pullUserCoupons', e), rows: [] };
  }
}

/** 单条 upsert（领取 / 核销都用它，幂等覆盖） */
export async function pushUserCoupon(record: UserCouponRecord, uid: string): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!uid) return { ok: false, error: 'MISSING_UID' };
  try {
    const { error } = await withTimeout(
      wbDb.from('user_coupons').upsert(userCouponToRow(record, uid), { onConflict: 'user_uid,record_id' })
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail('pushUserCoupon', e);
  }
}

/** 批量 upsert（播种 / 差异上行用） */
export async function pushUserCoupons(list: UserCouponRecord[], uid: string): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!uid) return { ok: false, error: 'MISSING_UID' };
  if (!Array.isArray(list) || list.length === 0) return { ok: true };
  try {
    const CHUNK = 50;
    for (let i = 0; i < list.length; i += CHUNK) {
      const chunk = list.slice(i, i + CHUNK).map((r) => userCouponToRow(r, uid));
      const { error } = await withTimeout(
        wbDb.from('user_coupons').upsert(chunk, { onConflict: 'user_uid,record_id' })
      );
      if (error) throw error;
    }
    return { ok: true };
  } catch (e) {
    return fail('pushUserCoupons', e);
  }
}

// ==========================================
// 4. 用户档案
// ==========================================

/** profiles 表：UserProfile 中单独成列的查询字段 */
const PROFILE_COLUMNS = [
  'uid',
  'nickname',
  'phone',
  'avatar',
  'membershipTier',
  'isVIPActive',
  'points',
  'balance',
  'authProvider'
] as const;

/**
 * UserProfile → PostgREST 行。
 * password 永不上行（即便 payload 里带了也在下面显式剔除）。
 */
export function profileToRow(profile: UserProfile): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...profile };
  for (const key of PROFILE_COLUMNS) delete payload[key];
  delete payload.password;

  return {
    uid: profile.uid,
    nickname: profile.nickname ?? '',
    phone: profile.phone ?? '',
    avatar: profile.avatar ?? '',
    membership_tier: profile.membershipTier ?? 'standard',
    is_vip_active: profile.isVIPActive === true,
    points: Number(profile.points) || 0,
    balance: Number(profile.balance) || 0,
    auth_provider: profile.authProvider ?? 'anonymous',
    payload
  };
}

/** PostgREST 行 → UserProfile（单列覆盖回 payload） */
export function rowToProfile(row: unknown): UserProfile | null {
  if (!isPlainObject(row)) return null;
  const uid = typeof row.uid === 'string' ? row.uid : '';
  if (!uid) return null;

  const merged: Record<string, unknown> = {
    ...readJsonbObject(row.payload),
    uid,
    nickname: typeof row.nickname === 'string' ? row.nickname : '',
    phone: typeof row.phone === 'string' ? row.phone : '',
    avatar: typeof row.avatar === 'string' ? row.avatar : '',
    membershipTier: row.membership_tier ?? 'standard',
    isVIPActive: row.is_vip_active === true,
    points: toNum(row.points) ?? 0,
    balance: toNum(row.balance) ?? 0,
    authProvider: row.auth_provider ?? 'anonymous'
  };
  delete merged.password;

  return merged as unknown as UserProfile;
}

/** 拉取单条档案；ok:true 且 rows 为空 = 云端有该表但无此用户 */
export async function pullProfile(uid: string): Promise<PullResult<UserProfile>> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, rows: [], error: 'DOMAIN_CLOUD_DISABLED' };
  if (!uid) return { ok: false, rows: [], error: 'MISSING_UID' };
  try {
    const { data, error } = await withTimeout(
      wbDb.from('profiles').select('*').eq('uid', uid).limit(1)
    );
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    const profiles = rows.map(rowToProfile).filter((p): p is UserProfile => p !== null);
    return { ok: true, rows: profiles };
  } catch (e) {
    return { ...fail('pullProfile', e), rows: [] };
  }
}

export async function pushProfile(profile: UserProfile): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!profile?.uid) return { ok: false, error: 'MISSING_UID' };
  try {
    const { error } = await withTimeout(
      wbDb.from('profiles').upsert(profileToRow(profile), { onConflict: 'uid' })
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail('pushProfile', e);
  }
}

// ==========================================
// 4.5 顾客订单（truck_orders）—— 取餐核对码跨设备可见
// ==========================================
// 云表：truck_orders（order_no 唯一键，payload 存整单 JSONB）。
// 用途：① 取餐核对码/核销状态跨设备可见；② 线下收款状态跨设备同步。

export function orderToRow(order: Order): Record<string, unknown> {
  return {
    order_no: order.orderNo || order.id,
    truck_id: order.truckId || 'truck-01',
    status: order.status,
    pickup_code: order.pickupCode || null,
    payment_settlement: order.paymentSettlement || 'online_paid',
    total: order.totalAmount,
    payload: order as unknown as Record<string, unknown>,
    updated_at: order.updatedAt || new Date().toISOString()
  };
}

export function rowToOrder(row: unknown): Order | null {
  try {
    const r = row as { payload?: unknown; updated_at?: unknown };
    const payload = r?.payload;
    if (payload && typeof payload === 'object') {
      const order = { ...(payload as Order) };
      // 【2026-11-25 修】把行级 ISO 时间戳回填到订单。
      // 原因：payload.createdTime 是纯时间（"12:36:20"，无日期），运营台按日聚合时
      // new Date('12:36:20') = Invalid Date → 今日营收/昨日对比/曲线全为 0。
      // 行上的 updated_at 是 ISO（"2026-11-18T16:30:31.474+08:00"），是唯一的日期锚点。
      // 不覆盖 payload 自带的值（部分单 payload.updatedAt 已是 ISO）。
      const rowTs = typeof r.updated_at === 'string' ? r.updated_at : undefined;
      if (rowTs && !order.updatedAt) order.updatedAt = rowTs;
      /* 【阶段 B4】行级 truck_id 是租户隔离权威字段，回填覆盖 payload 内的旧值 */
      const rowTruckId = (r as { truck_id?: unknown }).truck_id;
      if (typeof rowTruckId === 'string' && rowTruckId) order.truckId = rowTruckId;
      return order;
    }
    return null;
  } catch {
    return null;
  }
}

/** 拉取云端顾客订单（按更新时间倒序，上限 500 条）
 *  【阶段 B4】truckIds 传入时按车过滤（权威模式传管辖全部，单车传 [当前车]）；
 *  不传保持全量（兼容老调用与系统工具）。 */
export async function pullTruckOrders(truckIds?: string[]): Promise<{ ok: boolean; orders: Order[]; error?: string }> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, orders: [], error: 'DOMAIN_CLOUD_DISABLED' };
  try {
    let query = wbDb.from('truck_orders').select('*').order('updated_at', { ascending: false }).limit(500);
    if (truckIds && truckIds.length > 0) {
      query = query.in('truck_id', truckIds);
    }
    const { data, error } = await withTimeout(query);
    if (error) throw error;
    const orders = (data || []).map(rowToOrder).filter((o): o is Order => o !== null);
    return { ok: true, orders };
  } catch (e) {
    return { ok: false, orders: [], error: String(e) };
  }
}

/** 单单上行（按 order_no upsert；失败静默返回，不阻塞下单主流程） */
export async function pushTruckOrder(order: Order): Promise<PushResult> {
  if (!DOMAIN_CLOUD_ENABLED) return { ok: false, error: 'DOMAIN_CLOUD_DISABLED' };
  if (!order || !(order.orderNo || order.id)) return { ok: false, error: 'MISSING_ORDER_NO' };
  try {
    const { error } = await withTimeout(
      wbDb.from('truck_orders').upsert(orderToRow(order), { onConflict: 'order_no' })
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail('pushTruckOrder', e);
  }
}

/**
 * 合并云端订单到本地列表（跨设备可见的核心）。
 * 规则：以 orderNo 去重；云端条目仅在 updatedAt 更新时覆盖本地；本地独有的保留。
 */
export function mergeTruckOrderLists(local: Order[], cloud: Order[]): Order[] {
  const byKey = new Map<string, Order>();
  /* 【阶段 B4】去重键含 truckId：不同车的同号订单不再互相覆盖 */
  const keyOf = (o: Order) => `${o.truckId || ''}::${String(o.orderNo || o.id || '')}`;
  for (const o of local) {
    const k = keyOf(o);
    if (k) byKey.set(k, o);
  }
  for (const co of cloud) {
    const k = keyOf(co);
    if (!k) continue;
    const existing = byKey.get(k);
    if (!existing) {
      byKey.set(k, co);
    } else {
      const cu = co.updatedAt ? Date.parse(co.updatedAt) : 0;
      const lu = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
      if (cu > lu) byKey.set(k, co);
    }
  }
  // 云端/本地混合后按创建时间倒序近似排序（createdTime 为 HH:MM:SS 字符串，仅当日单可比较）
  return Array.from(byKey.values());
}

// ==========================================
// 5. 差异上行辅助（对比快照，只推变化的条目）
// ==========================================

/**
 * 计算「新增或内容变化」的条目。
 * @param snapshot 上次已成功上行的 Map<id, JSON 字符串>
 * @param list 当前全量
 * @returns 需要上行的子集；同时在成功上行后由调用方刷新 snapshot
 */
export function diffChanged<T extends { id: string }>(
  snapshot: Map<string, string>,
  list: T[]
): T[] {
  const changed: T[] = [];
  for (const item of list) {
    let sig: string;
    try {
      sig = JSON.stringify(item);
    } catch {
      continue;
    }
    if (snapshot.get(item.id) !== sig) changed.push(item);
  }
  return changed;
}

/** 差异上行成功后，把已推条目写回快照 */
export function commitSnapshot<T extends { id: string }>(snapshot: Map<string, string>, list: T[]): void {
  for (const item of list) {
    try {
      snapshot.set(item.id, JSON.stringify(item));
    } catch {
      // 忽略不可序列化条目
    }
  }
}
