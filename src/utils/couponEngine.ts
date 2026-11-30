/**
 * 优惠券结算引擎 (Coupon Settlement Engine)
 * ------------------------------------------------------------------
 * 审计修复 (P0-1): 此前结算链路从不读取 obsidian_user_coupons 券包，
 * 优惠券抵扣金额硬编码为固定 ¥5，下单后也无任何核销动作。
 *
 * 本引擎统一承担:
 *  1. 读取当前用户可用券包 (obsidian_user_coupons)
 *  2. 按券码匹配一张可用券
 *  3. 根据券类型/门槛/适用范围/有效期真实计算抵扣金额
 *  4. 结算成功后核销 (status -> 'used' + usedAt + usedOrderNo)
 *  5. 直接读取商家券 (obsidian_merchant_coupons) 供领券中心/兑换码使用
 */

import { CouponItem, UserCouponRecord, CouponRedemptionLog } from '../types/coupon';
import { publishDomainChange } from './realtimeSync';
import type { UserProfile } from '../types/user';
/* 【P0 数据减假】不再 import INITIAL_USER_COUPONS / INITIAL_MERCHANT_COUPONS */
import { INITIAL_USER_PROFILE } from '../data/mockUser';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { getDeliverySettings } from './deliverySettings';
import { DOMAIN_CLOUD_ENABLED, pushUserCoupons } from './domainCloudSync';
/* 【P3-a】券数据 fail-closed 校验 */
import { normalizeCoupon, getDishScopeIssue } from './couponValidation';

export const USER_COUPONS_KEY = 'obsidian_user_coupons';
export const MERCHANT_COUPONS_KEY = 'obsidian_merchant_coupons';
export const USER_PROFILE_KEY = 'obsidian_user_profile';
/** 核销流水（2026-11-19）：保留最近 2000 条，按 at 倒序 */
export const REDEMPTION_LOGS_KEY = 'obsidian_coupon_redemption_logs';
export const REDEMPTION_LOG_LIMIT = 2000;

export interface CouponEligibility {
  usable: boolean;
  reason?: string;
  maxDiscount: number; // 该券在本次订单中最大可抵扣金额（未超门槛时为理论值）
  isTruckIsolated?: boolean; // 是否因餐车隔离规则被拦截
}

export interface ResolvedCouponApply {
  userCouponId?: string;
  coupon?: CouponItem;
  code: string;
  discount: number; // 实际抵扣金额
  label: string; // 展示文案
}

/**
 * 历史数据迁移：把旧版「扁平快照」形态的用户券记录就地补齐成规范化形态。
 * 旧形态没有内嵌 coupon 实体，只有 code / title / expireAt 等平铺字段，
 * 会让结算页 (isCouponEligible) 与核销 (markCouponUsed) 取 record.coupon.xxx 时崩溃。
 * 已是规范化形态的记录原样通过（幂等），因此只在真的发生迁移时才回写存储。
 */
interface LegacyUserCouponRecord {
  userCouponId?: string;
  id?: string;
  couponId?: string;
  coupon?: CouponItem;
  status?: UserCouponRecord['status'];
  acquiredAt?: string;
  receivedAt?: string;
  usedAt?: string;
  usedOrderNo?: string;
  // —— 已废弃的扁平快照字段（仅迁移时读取）——
  code?: string;
  title?: string;
  subtitle?: string;
  couponType?: CouponItem['couponType'];
  discountValue?: number;
  minSpend?: number;
  applicableTruckIds?: string[];
  applicableTruckNames?: string[];
  antiBrushEnabled?: boolean;
  maxUniversalBurnLimit?: number;
  scopeType?: CouponItem['scopeType'];
  badgeText?: string;
  themeColor?: string;
  expireAt?: string;
}

function migrateLegacyUserCoupon(raw: LegacyUserCouponRecord, index: number): {
  record: UserCouponRecord;
  migrated: boolean;
} {
  const nowIso = new Date().toISOString();
  const acquiredAt = raw.acquiredAt || raw.receivedAt || nowIso;
  const status: UserCouponRecord['status'] =
    raw.status === 'used' || raw.status === 'expired' ? raw.status : 'available';
  const userCouponId = raw.userCouponId || raw.id || `uc-migrated-${Date.now()}-${index}`;
  const code = raw.code || `MIGRATED-${index}`;
  const title = raw.title || '历史优惠券';

  let coupon = raw.coupon;
  let migrated = false;
  if (!coupon) {
    // 扁平字段里没有的项给放行/安全默认值（all_day / all_week / all_dishes 在资格判定中均为放行分支）
    coupon = {
      id: raw.couponId || userCouponId,
      code,
      title,
      subtitle: raw.subtitle,
      couponType: raw.couponType || 'amount_cut',
      discountValue: raw.discountValue ?? 0,
      minSpend: raw.minSpend ?? 0,
      truckScopeType: raw.applicableTruckIds && raw.applicableTruckIds.length > 0 ? 'specific_trucks' : 'all_trucks',
      applicableTruckIds: raw.applicableTruckIds,
      applicableTruckNames: raw.applicableTruckNames,
      antiBrushEnabled: raw.antiBrushEnabled,
      maxUniversalBurnLimit: raw.maxUniversalBurnLimit,
      scopeType: raw.scopeType || 'all_dishes',
      timeSlotType: 'all_day',
      dayRestriction: 'all_week',
      designStyle: 'black_gold',
      badgeText: raw.badgeText,
      themeColor: raw.themeColor,
      totalQuantity: 0,
      issuedCount: 0,
      usedCount: 0,
      status: 'active',
      expireDate: raw.expireAt ? raw.expireAt.slice(0, 10) : '2099-12-31',
      createdAt: nowIso
    };
    migrated = true;
  }

  return {
    migrated,
    record: {
      userCouponId,
      couponId: raw.couponId || coupon.id,
      coupon,
      status,
      acquiredAt,
      usedAt: raw.usedAt,
      usedOrderNo: raw.usedOrderNo
    }
  };
}

/** 读取当前用户券包（【P0】无存储=空数组，不再回退 6 条假券；顺手迁移历史扁平快照记录） */
export function getUserCouponRecords(): UserCouponRecord[] {
  const raw = safeGetStorage<LegacyUserCouponRecord[]>(USER_COUPONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  let migratedCount = 0;
  const records = raw.map((item, index) => {
    const { record, migrated } = migrateLegacyUserCoupon(item, index);
    if (migrated) migratedCount += 1;
    return record;
  });
  if (migratedCount > 0) saveUserCouponRecords(records);
  return records;
}

/** 保存用户券包（差量上行云 PostgREST，云失败不阻断本地） */
export function saveUserCouponRecords(records: UserCouponRecord[]): void {
  safeSetStorage(USER_COUPONS_KEY, records);
  publishDomainChange('marketing', { userCoupons: records });
  void pushUserCouponDiff(records);
}

/** 已成功上行的持券记录快照：recordId -> JSON，用于找出新增/变更项 */
const userCouponPushedSnapshot = new Map<string, string>();
/**
 * 云基线状态机（三态）。
 *
 * 历史缺陷（2026-11-08 验收发现）：原先是布尔 `userCouponBaselineReady`，且有两条
 * 互相不通气的「首次」路径 —— `markUserCouponCloudBaseline()` 置 true，`pushUserCouponDiff()`
 * 自己也有「首次调用即置 true 并跳过」的兜底。当云拉取失败（`pullUserCoupons` 返回 ok:false）
 * 时两条路径都不触发，兜底就被**用户的第一次真实操作**吃掉：那一刻 records 里混着
 * INITIAL_USER_COUPONS 的演示券，于是 6 条假券连同 1 条真券一起被推上云。
 *
 * 现改为显式三态：
 *   - 'pending'  云拉取尚未有结论 → 完全不推（宁可少写，绝不误写演示数据）
 *   - 'ready'    已建立基线（云拉取成功 或 拉取失败后以本地现状为准建立）→ 正常差异上行
 * 拉取失败时**不得**以本地记录静默建基线 —— 那样第一次调用仍是「读后回写」的种子，
 * 会被误判为用户新增。改为等 `settleUserCouponCloudBaseline()` 在拉取结论确定后由
 * App 显式调用，它会把当前本地内容记为基线（不上行），此后用户的真实操作才推。
 */
type CouponBaselineState = 'pending' | 'ready';
let userCouponBaselineState: CouponBaselineState = 'pending';

/** 差异上行：只推新增或内容变化的持券记录 */
async function pushUserCouponDiff(records: UserCouponRecord[]): Promise<void> {
  if (!DOMAIN_CLOUD_ENABLED) return;
  // 云拉取还没有结论前，一行都不许上行：此时 records 可能只是本地种子
  if (userCouponBaselineState !== 'ready') return;

  const signature = (r: UserCouponRecord) => JSON.stringify([r.status, r.usedAt, r.usedOrderNo, r.couponId]);
  try {
    const uid = getActiveUserId();
    if (!uid) return;
    const changed = records.filter((r) => userCouponPushedSnapshot.get(r.userCouponId) !== signature(r));
    if (changed.length === 0) return;
    const res = await pushUserCoupons(changed, uid);
    if (res.ok) {
      for (const r of changed) userCouponPushedSnapshot.set(r.userCouponId, signature(r));
    }
  } catch (err) {
    console.warn('[DomainCloud] 持券差异上行异常（已降级本地）:', err);
  }
}

/**
 * 云拉取成功、已把云端记录落盘后调用：以云端为准建立基线，避免「拉下来再推回去」的回声。
 * 云表为空时也调用（传空数组）—— 表示基线为空，此后本地新增即为真实新增。
 */
export function markUserCouponCloudBaseline(records: UserCouponRecord[]): void {
  userCouponPushedSnapshot.clear();
  for (const r of records) {
    userCouponPushedSnapshot.set(r.userCouponId, JSON.stringify([r.status, r.usedAt, r.usedOrderNo, r.couponId]));
  }
  userCouponBaselineState = 'ready';
}

/**
 * 云拉取失败（不可达）后调用：以「当前本地记录」为基线建立快照，但**不上行**。
 * 语义上等价于「我们以本地为准，从现在起把后续变化视为用户操作」。
 * 必须由 App 在 `pullUserCoupons` 返回 `ok:false` 后显式调用；不调用则永远不推
 * （安全侧失败：宁可丢云同步，也不污染云端）。
 */
export function settleUserCouponCloudBaseline(records: UserCouponRecord[]): void {
  userCouponPushedSnapshot.clear();
  for (const r of records) {
    userCouponPushedSnapshot.set(r.userCouponId, JSON.stringify([r.status, r.usedAt, r.usedOrderNo, r.couponId]));
  }
  userCouponBaselineState = 'ready';
}

/** 取当前用户 uid（【P0-C2】无档案返回空串，调用方已有 !uid 守卫跳过云端上行；
    不再用固定假 uid 让所有未登录用户串到同一云端身份） */
function getActiveUserId(): string {
  const profile = safeGetStorage<UserProfile>(USER_PROFILE_KEY, INITIAL_USER_PROFILE);
  return profile?.uid || '';
}

/** 读取商家券（模板/领券中心）【P0】无存储=空数组【P3-a】读后类型清洗 */
export function getMerchantCoupons(): CouponItem[] {
  const raw = safeGetStorage<CouponItem[]>(MERCHANT_COUPONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeCoupon).filter((c): c is CouponItem => c !== null);
}

/* ============================================================
 * 核销流水（2026-11-19 新增）
 * ============================================================ */

/** 读取核销流水（按 at 倒序） */
export function getRedemptionLogs(opts?: { since?: number; limit?: number }): CouponRedemptionLog[] {
  const all = safeGetStorage<CouponRedemptionLog[]>(REDEMPTION_LOGS_KEY, []);
  const list = Array.isArray(all) ? all.slice() : [];
  list.sort((a, b) => (b.at || 0) - (a.at || 0));
  const since = opts?.since;
  const filtered = since ? list.filter((l) => (l.at || 0) > since) : list;
  const limit = opts?.limit ?? (since ? REDEMPTION_LOG_LIMIT : 500);
  return filtered.slice(0, limit);
}

/** 写入一条核销流水（内部去重 + 2000 条滚动裁剪） */
export function appendRedemptionLog(log: CouponRedemptionLog): CouponRedemptionLog[] {
  const existing = safeGetStorage<CouponRedemptionLog[]>(REDEMPTION_LOGS_KEY, []);
  const list = Array.isArray(existing) ? existing : [];
  if (list.some((l) => l.id === log.id)) return list;
  const next = [log, ...list]
    .sort((a, b) => (b.at || 0) - (a.at || 0))
    .slice(0, REDEMPTION_LOG_LIMIT);
  safeSetStorage(REDEMPTION_LOGS_KEY, next);
  return next;
}

const newRedemptionLogId = () =>
  `rlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** 返回全部「可用」状态券 */
export function getAvailableUserCoupons(): UserCouponRecord[] {
  return getUserCouponRecords().filter((r) => r.status === 'available');
}

/**
 * 校验指定优惠券是否适用于特定餐车
 */
export function validateCouponForTruck(coupon: CouponItem, truckId?: string): {
  isApplicable: boolean;
  isIsolated: boolean;
  reason?: string;
} {
  if (!coupon.truckScopeType || coupon.truckScopeType === 'all_trucks') {
    return { isApplicable: true, isIsolated: false };
  }
  const currentTruck = truckId || 'truck-01';
  const isMatch = !!coupon.applicableTruckIds?.includes(currentTruck);
  if (!isMatch) {
    const truckDesc = coupon.applicableTruckNames?.join(' / ') || coupon.applicableTruckIds?.join(', ') || '指定餐车';
    return {
      isApplicable: false,
      isIsolated: true,
      reason: `该券仅限【${truckDesc}】专属核销，当前餐车已被风控隔离`
    };
  }
  return { isApplicable: true, isIsolated: true };
}

/**
 * 判断一张券是否可用于当前订单（校验 有效期/时段/日期/范围/餐车隔离 与 金额门槛）
 * scope 校验按全品类宽松处理——demo 数据大部分为 all_dishes；specific/category 券需要 items 时由调用方传 itemsCategories。
 */
export function isCouponEligible(
  record: UserCouponRecord,
  opts: {
    subtotal: number;
    deliveryFee?: number;
    diningMode?: 'delivery' | 'dine_in' | 'pickup';
    itemCategories?: string[];
    truckId?: string;
    now?: Date;
    /** 【P3】购物车菜品 id（指定菜品券命中判定 + fail-closed 缺参拒用） */
    dishIds?: string[];
    /** 【P3】菜品行金额（calculatedPrice，命中金额基数；不传则回退 subtotal） */
    dishLines?: Array<{ dishId: string; price: number }>;
  }
): CouponEligibility {
  const { subtotal, diningMode = 'delivery', itemCategories = [], truckId } = opts;
  const now = opts.now || new Date();
  const coupon = record.coupon;
  if (!coupon) return { usable: false, reason: '券信息缺失', maxDiscount: 0 };
  // 0. 多餐车隔离与适用风控校验 (Multi-Truck Coupon Isolation)
  if (coupon.truckScopeType === 'specific_trucks' && coupon.applicableTruckIds && coupon.applicableTruckIds.length > 0) {
    const currentTruck = truckId || 'truck-01';
    if (!coupon.applicableTruckIds.includes(currentTruck)) {
      const truckNames = coupon.applicableTruckNames?.join(' / ') || coupon.applicableTruckIds.join(', ');
      return {
        usable: false,
        reason: `触发餐车隔离风控：该券仅限【${truckNames}】使用，当前餐车无法跨车核销`,
        maxDiscount: 0,
        isTruckIsolated: true
      };
    }
  }

  // 1. 状态
  if (record.status !== 'available') {
    return { usable: false, reason: '券不在可用状态', maxDiscount: 0 };
  }

  // 2. 商家券模板状态 (已结束的模板不能再用)
  if (coupon.status === 'ended') {
    return { usable: false, reason: '活动已结束', maxDiscount: 0 };
  }

  // 3. 有效期截止
  if (coupon.expireDate) {
    const expire = new Date(coupon.expireDate + (coupon.expireDate.length <= 10 ? 'T23:59:59' : ''));
    if (!Number.isNaN(expire.getTime()) && now.getTime() > expire.getTime()) {
      return { usable: false, reason: '券已过期', maxDiscount: 0 };
    }
  }

  // 4. 星期限制
  const day = now.getDay(); // 0=Sun
  if (coupon.dayRestriction === 'workdays_only' && (day === 0 || day === 6)) {
    return { usable: false, reason: '仅限工作日使用', maxDiscount: 0 };
  }
  if (coupon.dayRestriction === 'weekends_only' && day !== 0 && day !== 6) {
    return { usable: false, reason: '仅限周末使用', maxDiscount: 0 };
  }

  // 5. 时段限制
  if (coupon.timeSlotType === 'lunch_only') {
    const h = now.getHours();
    const start = parseInt(coupon.customTimeStart || '11:00', 10);
    const end = parseInt(coupon.customTimeEnd || '14:00', 10);
    if (h < start || h >= end) {
      return { usable: false, reason: '仅限午市时段使用', maxDiscount: 0 };
    }
  }
  if (coupon.timeSlotType === 'dinner_night') {
    const h = now.getHours();
    const start = parseInt(coupon.customTimeStart || '17:00', 10);
    const end = parseInt(coupon.customTimeEnd || '21:00', 10);
    if (h < start || h >= end) {
      return { usable: false, reason: '仅限晚市时段使用', maxDiscount: 0 };
    }
  }

  // 6. 范围限制（category / specific_dishes）
  if (coupon.scopeType === 'category' && coupon.scopeCategories && coupon.scopeCategories.length > 0) {
    const hit = itemCategories.some((c) => coupon.scopeCategories!.includes(c as any));
    if (!hit) {
      return { usable: false, reason: '当前餐品不在券适用品类内', maxDiscount: 0 };
    }
  }
  /* 【P3-a/b】指定菜品券 fail-closed：
     - 配置异常（scopeDishIds 空/非法、delivery_free + 指定菜品）→ 拒用，不放宽
     - 未传 dishIds → 无法判定 → 拒用（不再"保守放行"）
     - 任一命中 scopeDishIds 即生效 */
  /* 【P3-c】命中菜品金额（仅指定菜品券使用；discount_percent 以此为基数） */
  let dishScopeSubtotal = subtotal;
  if (coupon.scopeType === 'specific_dishes') {
    const issue = getDishScopeIssue(coupon);
    if (issue) {
      return { usable: false, reason: `券配置异常：${issue}`, maxDiscount: 0 };
    }
    const dishIds = opts.dishIds;
    if (!Array.isArray(dishIds)) {
      return { usable: false, reason: '无法确定购物车菜品，指定菜品券暂不可用', maxDiscount: 0 };
    }
    /* 任一命中即生效 */
    const hit = dishIds.some((id) => coupon.scopeDishIds!.includes(id));
    if (!hit) {
      return { usable: false, reason: '当前订单未包含券指定的菜品', maxDiscount: 0 };
    }
    /* 命中金额基数：优先用 dishLines 的 calculatedPrice（含门店价/渠道立减/规格加价），
       缺失时按 subtotal 保守处理，绝不放大优惠 */
    if (Array.isArray(opts.dishLines)) {
      const hitAmount = opts.dishLines
        .filter((line) => coupon.scopeDishIds!.includes(line.dishId))
        .reduce((sum, line) => sum + (Number.isFinite(line.price) ? line.price : 0), 0);
      if (hitAmount > 0) dishScopeSubtotal = Math.min(hitAmount, subtotal);
    }
  }

  // 7. 金额门槛
  if (coupon.minSpend > 0 && subtotal < coupon.minSpend) {
    return {
      usable: false,
      reason: `未满 ¥${coupon.minSpend} 起用门槛`,
      maxDiscount: 0
    };
  }

  // 8. 免运费券仅适用于外送
  if (coupon.couponType === 'delivery_free' && diningMode !== 'delivery') {
    return { usable: false, reason: '免运费券仅适用于外卖专送', maxDiscount: 0 };
  }

  // 计算理论最大抵扣
  let maxDiscount = 0;
  switch (coupon.couponType) {
    case 'no_threshold':
    case 'amount_cut':
      maxDiscount = coupon.discountValue;
      break;
    case 'discount_percent':
      /* 【P3-c】指定菜品券按命中菜品金额打折，其他券按整单小计 */
      maxDiscount = Math.min(
        dishScopeSubtotal * (1 - coupon.discountValue),
        coupon.maxDiscountCap ?? Number.MAX_SAFE_INTEGER
      );
      break;
    case 'delivery_free':
      // 免运费券抵扣额 = 本单真实配送费；调用方未传时回退商家配置的配送费（不再写死 ¥5）
      maxDiscount = opts.deliveryFee ?? getDeliverySettings().deliveryFee;
      break;
  }
  maxDiscount = Math.max(0, Math.round(maxDiscount * 100) / 100);

  return { usable: true, maxDiscount };
}

/**
 * 按券码匹配当前用户可用券并解析真实抵扣。
 * 若券存在但当前订单不满足门槛则返回不可用说明；不存在则返回 null。
 */
/** 【P3-c】资格判定 opts 统一类型（含 dishIds），三函数共用避免遗漏 */
type CouponEligibilityOpts = Parameters<typeof isCouponEligible>[1];

export function resolveCouponByCode(
  code: string | null | undefined,
  opts: CouponEligibilityOpts
): { record?: UserCouponRecord; eligibility: CouponEligibility } | null {
  if (!code) return null;
  const target = code.trim().toUpperCase();
  const record = getAvailableUserCoupons().find((r) => r.coupon?.code?.toUpperCase() === target);
  if (!record) return null;
  return { record, eligibility: isCouponEligible(record, opts) };
}

/**
 * 在用户券包中自动挑选「当前订单可用且抵扣最大」的一张券（自动推荐最佳）。
 */
export function pickBestAvailableCoupon(opts: CouponEligibilityOpts): UserCouponRecord | null {
  let best: UserCouponRecord | null = null;
  let bestValue = -1;
  for (const record of getAvailableUserCoupons()) {
    const elig = isCouponEligible(record, opts);
    if (elig.usable && elig.maxDiscount > bestValue) {
      bestValue = elig.maxDiscount;
      best = record;
    }
  }
  return best;
}

/**
 * 顾客扫码/输入兑换码领取优惠券至个人卡券包
 */
export function claimCouponByCode(
  code: string,
  options?: { currentTruckId?: string }
): {
  success: boolean;
  message: string;
  userCoupon?: UserCouponRecord;
  coupon?: CouponItem;
  isTruckIsolated?: boolean;
} {
  if (!code) return { success: false, message: '优惠券码不能为空' };
  const targetCode = code.trim().toUpperCase();
  const merchants = getMerchantCoupons();
  const matched = merchants.find((m) => m.code.toUpperCase() === targetCode);

  if (!matched) {
    return { success: false, message: `未找到券码为【${targetCode}】的优惠券` };
  }
  if (matched.status !== 'active') {
    return { success: false, message: '该优惠券活动已暂停或已结束' };
  }

  // 检查是否已达到领取上限
  const existingUserCoupons = getUserCouponRecords();
  const alreadyClaimedCount = existingUserCoupons.filter(
    (c) => c.coupon?.code?.toUpperCase() === targetCode && c.status === 'available'
  ).length;

  const perLimit = matched.perUserLimit || 3;
  if (alreadyClaimedCount >= perLimit) {
    return {
      success: false,
      message: `您已有 ${alreadyClaimedCount} 张可用【${matched.title}】，已达单人领取上限`,
      coupon: matched
    };
  }

  // 校验餐车适用范围
  const truckValidation = validateCouponForTruck(matched, options?.currentTruckId);

  // 2026-11-19 新增：库存校验（此前超发不拦）
  if (matched.totalQuantity > 0 && (matched.issuedCount || 0) >= matched.totalQuantity) {
    return { success: false, message: `【${matched.title}】已被领完`, coupon: matched };
  }

  // 2026-11-19 新增：记录持券人（此前不写归属，商家无法查「谁持有/谁核销」）
  let holder: { id?: string; name?: string; phone?: string } = {};
  try {
    const profile = safeGetStorage<UserProfile>(USER_PROFILE_KEY, INITIAL_USER_PROFILE) as any;
    holder = {
      id: profile?.uid || profile?.id,
      name: profile?.nickname || profile?.name,
      phone: profile?.phone
    };
  } catch { /* 档案缺失时留空，归入「未标注持券人」 */ }

  const newRecord: UserCouponRecord = {
    userCouponId: `uc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    couponId: matched.id,
    coupon: matched,
    status: 'available',
    acquiredAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    memberId: holder.id,
    memberName: holder.name,
    memberPhone: holder.phone,
    source: 'claim'
  };

  const nextUserCoupons = [newRecord, ...existingUserCoupons];
  saveUserCouponRecords(nextUserCoupons);

  // 更新商家券 issuedCount
  const updatedMerchants = merchants.map((m) =>
    m.id === matched.id ? { ...m, issuedCount: (m.issuedCount || 0) + 1 } : m
  );
  safeSetStorage(MERCHANT_COUPONS_KEY, updatedMerchants);
  // 2026-11-19：补广播 userCoupons（此前只广播 coupons，商家持券人列表不刷新）
  publishDomainChange('marketing', { coupons: updatedMerchants, userCoupons: nextUserCoupons });

  let msg = `成功领取【${matched.title}】！`;
  if (matched.truckScopeType === 'specific_trucks') {
    if (!truckValidation.isApplicable) {
      msg += ` （提示：${truckValidation.reason}）`;
    } else {
      msg += ` （当前餐车专属可用）`;
    }
  } else {
    msg += ' （全车队所有餐车通用）';
  }

  return {
    success: true,
    message: msg,
    userCoupon: newRecord,
    coupon: matched,
    isTruckIsolated: !truckValidation.isApplicable
  };
}

/**
 * 结算完成后核销指定券：置 used + 记录使用时间/订单号 + 回写存储；
 * 同时递增商家券模板 usedCount。
 */
export function markCouponUsed(
  code: string,
  orderNo: string,
  now?: Date,
  opts?: { discountAmount?: number; orderAmount?: number; truckId?: string; operator?: string }
): boolean {
  if (!code) return false;
  const target = code.trim().toUpperCase();
  const ts = (now || new Date()).toLocaleString('zh-CN', { hour12: false });
  const atMs = (now || new Date()).getTime();

  const records = getUserCouponRecords();
  let hit = false;
  let hitRecord: UserCouponRecord | null = null;
  const updated = records.map((r) => {
    if (!hit && r.status === 'available' && r.coupon?.code?.toUpperCase() === target) {
      hit = true;
      hitRecord = r;
      return {
        ...r,
        status: 'used' as const,
        usedAt: ts,
        usedOrderNo: orderNo
      };
    }
    return r;
  });
  if (hit) {
    saveUserCouponRecords(updated);
  }

  // 同步商家券模板 usedCount（乐观+1）
  const merchants = getMerchantCoupons();
  const mIdx = merchants.findIndex((m) => m.code.toUpperCase() === target && m.status === 'active');
  let updatedMerchants = merchants;
  if (mIdx >= 0) {
    updatedMerchants = merchants.map((m, i) =>
      i === mIdx ? { ...m, usedCount: (m.usedCount || 0) + 1 } : m
    );
    safeSetStorage(MERCHANT_COUPONS_KEY, updatedMerchants);
  }

  // 2026-11-19：写核销流水（此前缺失 → 无法回答「谁核销的 / 哪个订单 / 哪辆车」）
  let logs: CouponRedemptionLog[] = [];
  if (hit && hitRecord) {
    const rec = hitRecord as UserCouponRecord;
    const coupon = rec.coupon;
    const discountAmount = opts?.discountAmount ?? (Number(coupon?.discountValue) || 0);
    const log: CouponRedemptionLog = {
      id: newRedemptionLogId(),
      userCouponId: rec.userCouponId,
      couponId: rec.couponId || coupon?.id || '',
      couponCode: target,
      couponTitle: coupon?.title || target,
      couponType: coupon?.couponType || 'amount_cut',
      discountAmount: Math.round(Math.abs(discountAmount) * 100) / 100,
      memberId: rec.memberId,
      memberName: rec.memberName,
      memberPhone: rec.memberPhone,
      orderNo,
      orderAmount: opts?.orderAmount,
      truckId: opts?.truckId,
      operator: opts?.operator,
      at: atMs,
      source: opts?.operator ? 'manual' : 'checkout'
    };
    logs = appendRedemptionLog(log);
  }

  // 2026-11-19：广播三件套（此前只广播 coupons，持券人列表与流水拿不到实时变更）
  if (hit || mIdx >= 0) {
    publishDomainChange('marketing', {
      coupons: updatedMerchants,
      userCoupons: updated,
      ...(logs.length ? { redemptionLogs: logs } : {})
    });
  }

  return hit;
}


/* ============================================================
 * 持券人级操作（2026-11-19 新增）
 * 前置：UserCouponRecord 新增 memberId/memberName/memberPhone + status 'revoked'
 * ============================================================ */

export const USER_COUPON_RECYCLE_KEY = 'obsidian_user_coupons_recycle';
export const COUPON_OP_LOG_KEY = 'obsidian_coupon_operation_logs';

interface CouponOperationLog {
  id: string;
  at: number;
  action: 'revoke' | 'restore' | 'delete' | 'dispatch';
  couponId: string;
  couponCode: string;
  userCouponId: string;
  memberName?: string;
  memberPhone?: string;
  reason?: string;
  operator?: string;
}

function logCouponOperation(entry: Omit<CouponOperationLog, 'id' | 'at'>): void {
  try {
    const existing = safeGetStorage<CouponOperationLog[]>(COUPON_OP_LOG_KEY, []);
    const list = Array.isArray(existing) ? existing : [];
    const next = [
      { ...entry, id: `clog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now() },
      ...list
    ].slice(0, 1000);
    safeSetStorage(COUPON_OP_LOG_KEY, next);
  } catch { /* 日志失败不阻断业务 */ }
}

/**
 * 查询某张券的持券人列表
 * 老记录无 memberId → 归入「未标注持券人」（keyword 匹配不到，仍可筛选状态）
 */
export function queryUserCouponsByCoupon(
  couponId: string,
  filter?: { status?: UserCouponRecord['status'] | 'all'; keyword?: string; page?: number; pageSize?: number }
): { rows: UserCouponRecord[]; total: number; unlabeled: number } {
  const all = getUserCouponRecords().filter((r) => r.couponId === couponId);
  const status = filter?.status || 'all';
  const keyword = (filter?.keyword || '').trim();
  const byStatus = status === 'all' ? all : all.filter((r) => r.status === status);
  const byKeyword = keyword
    ? byStatus.filter((r) => {
        const name = (r.memberName || '').toLowerCase();
        const phone = (r.memberPhone || '').toLowerCase();
        const k = keyword.toLowerCase();
        return name.includes(k) || phone.includes(k);
      })
    : byStatus;

  const pageSize = filter?.pageSize ?? 50;
  const page = Math.max(1, filter?.page || 1);
  const rows = byKeyword.slice((page - 1) * pageSize, page * pageSize);
  return {
    rows,
    total: byKeyword.length,
    unlabeled: all.filter((r) => !r.memberId && !r.memberPhone).length
  };
}

/** 作废一张持券记录（券仍在券包，状态 revoked，可恢复） */
export function revokeUserCoupon(
  userCouponId: string,
  reason: string,
  operator: string
): { ok: boolean; message: string } {
  const records = getUserCouponRecords();
  const target = records.find((r) => r.userCouponId === userCouponId);
  if (!target) return { ok: false, message: '未找到该持券记录' };
  if (target.status === 'used') return { ok: false, message: '该券已核销，不可作废（请走退款流程）' };
  if (target.status === 'revoked') return { ok: false, message: '该券已是失效状态' };
  if (!reason.trim()) return { ok: false, message: '请填写作废原因' };

  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });
  const updated = records.map((r) =>
    r.userCouponId === userCouponId
      ? { ...r, status: 'revoked' as const, revokedAt: nowStr, revokedBy: operator, revokeReason: reason.trim() }
      : r
  );
  saveUserCouponRecords(updated);
  logCouponOperation({
    action: 'revoke',
    couponId: target.couponId,
    couponCode: target.coupon?.code || '',
    userCouponId,
    memberName: target.memberName,
    memberPhone: target.memberPhone,
    reason: reason.trim(),
    operator
  });
  publishDomainChange('marketing', { userCoupons: updated });
  return { ok: true, message: '已作废，顾客券包将显示「已失效」' };
}

/** 恢复一张被作废的券 */
export function restoreUserCoupon(
  userCouponId: string,
  operator: string
): { ok: boolean; message: string } {
  const records = getUserCouponRecords();
  const target = records.find((r) => r.userCouponId === userCouponId);
  if (!target) return { ok: false, message: '未找到该持券记录' };
  if (target.status !== 'revoked') return { ok: false, message: '仅「已失效」的券可恢复' };

  const updated = records.map((r) =>
    r.userCouponId === userCouponId
      ? { ...r, status: 'available' as const, revokedAt: undefined, revokedBy: undefined, revokeReason: undefined }
      : r
  );
  saveUserCouponRecords(updated);
  logCouponOperation({
    action: 'restore',
    couponId: target.couponId,
    couponCode: target.coupon?.code || '',
    userCouponId,
    memberName: target.memberName,
    memberPhone: target.memberPhone,
    operator
  });
  publishDomainChange('marketing', { userCoupons: updated });
  return { ok: true, message: '已恢复为可用状态' };
}

/** 删除一条持券记录（软删：移入回收站，列表不可见） */
export function deleteUserCoupon(
  userCouponId: string,
  operator: string
): { ok: boolean; message: string } {
  const records = getUserCouponRecords();
  const target = records.find((r) => r.userCouponId === userCouponId);
  if (!target) return { ok: false, message: '未找到该持券记录' };
  if (target.status === 'used') return { ok: false, message: '该券已核销，不可删除' };

  const remaining = records.filter((r) => r.userCouponId !== userCouponId);
  saveUserCouponRecords(remaining);

  try {
    const bin = safeGetStorage<any[]>(USER_COUPON_RECYCLE_KEY, []);
    const list = Array.isArray(bin) ? bin : [];
    safeSetStorage(USER_COUPON_RECYCLE_KEY, [
      { ...target, deletedAt: new Date().toISOString(), deletedBy: operator },
      ...list
    ].slice(0, 500));
  } catch { /* 回收站写入失败不影响主流程 */ }

  logCouponOperation({
    action: 'delete',
    couponId: target.couponId,
    couponCode: target.coupon?.code || '',
    userCouponId,
    memberName: target.memberName,
    memberPhone: target.memberPhone,
    operator
  });
  publishDomainChange('marketing', { userCoupons: remaining });
  return { ok: true, message: '已删除（进入回收站）' };
}

/** 券操作日志（供审计页复用） */
export function getCouponOperationLogs(limit = 200): CouponOperationLog[] {
  const list = safeGetStorage<CouponOperationLog[]>(COUPON_OP_LOG_KEY, []);
  return Array.isArray(list) ? list.slice(0, limit) : [];
}

/** 食客端可自助领取的券（claimable && active && 有库存） */
export function getClaimableCoupons(): CouponItem[] {
  return getMerchantCoupons().filter(
    (c) =>
      c.status === 'active' &&
      c.claimable === true &&
      (c.totalQuantity <= 0 || (c.issuedCount || 0) < c.totalQuantity)
  );
}

/** 一键领取新人礼包（首屏弹窗用）：逐个走 claimCouponByCode，返回成功/失败数 */
export function claimWelcomeCoupons(codes: string[]): { success: number; failed: number; messages: string[] } {
  let success = 0;
  let failed = 0;
  const messages: string[] = [];
  for (const code of codes) {
    const r = claimCouponByCode(code);
    if (r.success) success += 1;
    else { failed += 1; messages.push(r.message); }
  }
  return { success, failed, messages };
}
