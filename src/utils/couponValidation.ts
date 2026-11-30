/**
 * couponValidation.ts —— 券数据校验（2026-11-30 阶段 P3-a）
 * ----------------------------------------------------------------------------
 * 设计原则（fail-closed，与之前方案的"降级放宽"相反）：
 * - 数据异常时**不放宽券的使用范围**（指定菜品券异常 → 拒用，绝不退化成全品类券，
 *   否则会被薅羊毛）；
 * - normalizeCoupon 只做"类型清洗"（去重、过滤空串、白名单），**不改业务语义**；
 * - 语义异常（specific_dishes 但 scopeDishIds 非法/空）由 getDishScopeIssue 报告，
 *   在资格判定（couponEngine.isCouponEligible）处 fail-closed 拒绝。
 */

import type { CouponItem, CouponScopeType, CouponTruckScopeType, CouponType } from '../types/coupon';

const SCOPE_TYPES: CouponScopeType[] = ['all_dishes', 'category', 'specific_dishes'];
const TRUCK_SCOPE_TYPES: CouponTruckScopeType[] = ['all_trucks', 'specific_trucks'];
const COUPON_TYPES: CouponType[] = ['amount_cut', 'no_threshold', 'discount_percent', 'delivery_free'];

/** 清洗字符串数组：去重、去空；非数组返回 undefined */
function cleanStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cleaned = value
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim());
  return Array.from(new Set(cleaned));
}

/**
 * 类型清洗（不改语义）：把畸形字段归一到合法形态。
 * 注意：绝不把 specific_dishes 改成 all_dishes——那是放宽，属 fail-open。
 */
export function normalizeCoupon(raw: unknown): CouponItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== 'string' || typeof c.code !== 'string') return null;

  const scopeType: CouponScopeType = SCOPE_TYPES.includes(c.scopeType as CouponScopeType)
    ? (c.scopeType as CouponScopeType)
    : 'all_dishes';
  const truckScopeType: CouponTruckScopeType = TRUCK_SCOPE_TYPES.includes(c.truckScopeType as CouponTruckScopeType)
    ? (c.truckScopeType as CouponTruckScopeType)
    : 'all_trucks';
  const couponType: CouponType = COUPON_TYPES.includes(c.couponType as CouponType)
    ? (c.couponType as CouponType)
    : 'amount_cut';

  return {
    ...c,
    id: c.id,
    code: c.code,
    title: typeof c.title === 'string' ? c.title : '',
    couponType,
    discountValue: typeof c.discountValue === 'number' && Number.isFinite(c.discountValue) ? c.discountValue : 0,
    minSpend: typeof c.minSpend === 'number' && Number.isFinite(c.minSpend) ? c.minSpend : 0,
    scopeType,
    truckScopeType,
    scopeDishIds: cleanStringArray(c.scopeDishIds),
    scopeCategories: cleanStringArray(c.scopeCategories) as CouponItem['scopeCategories'],
    applicableTruckIds: cleanStringArray(c.applicableTruckIds)
  } as CouponItem;
}

/**
 * fail-closed 语义校验：指定菜品券的 scopeDishIds 必须非空且合法。
 * 返回 null 表示配置正常；返回字符串表示配置异常原因（资格判定应据此拒用）。
 */
export function getDishScopeIssue(coupon: CouponItem): string | null {
  if (coupon.scopeType !== 'specific_dishes') return null;
  /* delivery_free（免配送费）是订单级优惠，与指定菜品语义冲突——配置异常 */
  if (coupon.couponType === 'delivery_free') {
    return '免运费券不支持指定菜品范围';
  }
  if (!Array.isArray(coupon.scopeDishIds) || coupon.scopeDishIds.length === 0) {
    return '指定菜品券未配置有效菜品';
  }
  return null;
}

/** 券是否因配置异常而不可用（fail-closed 总入口） */
export function isCouponConfigBroken(coupon: CouponItem): boolean {
  return getDishScopeIssue(coupon) !== null;
}
