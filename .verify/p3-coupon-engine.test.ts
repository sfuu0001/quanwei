/**
 * P3 券引擎纯逻辑单测（tsx 直接运行，不依赖浏览器）
 * 覆盖：指定菜品命中/不命中、缺 dishIds fail-closed、命中金额基数、
 *       delivery_free 配置异常、normalizeCoupon fail-closed。
 */
import { isCouponEligible } from '../src/utils/couponEngine';
import { normalizeCoupon, getDishScopeIssue } from '../src/utils/couponValidation';
import type { UserCouponRecord, CouponItem } from '../src/types/coupon';

function makeRecord(coupon: Partial<CouponItem>): UserCouponRecord {
  const c: CouponItem = {
    id: 'c1', code: 'SPEC-1', title: '指定菜品券', couponType: 'discount_percent',
    discountValue: 0.8, minSpend: 0, status: 'active', createdAt: '2026-11-30',
    scopeType: 'specific_dishes', scopeDishIds: ['dish-a', 'dish-b'],
    timeSlotType: 'all_day', truckScopeType: 'all_trucks',
    ...coupon
  } as CouponItem;
  return { userCouponId: 'uc1', couponId: c.id, coupon: c, status: 'available', acquiredAt: '2026-11-30' };
}

const base = { subtotal: 100, deliveryFee: 0, diningMode: 'dine_in' as const };

// 1. 命中指定菜品 → 可用
{
  const r = makeRecord({});
  const e = isCouponEligible(r, { ...base, dishIds: ['dish-a'] });
  console.log('P3 命中菜品可用:', e.usable === true, e.reason || '');
}
// 2. 不命中 → 拒用
{
  const r = makeRecord({});
  const e = isCouponEligible(r, { ...base, dishIds: ['dish-x'] });
  console.log('P3 未命中拒用:', e.usable === false && /未包含/.test(e.reason || ''), e.reason || '');
}
// 3. 缺 dishIds → fail-closed 拒用（不再保守放行）
{
  const r = makeRecord({});
  const e = isCouponEligible(r, base);
  console.log('P3 缺dishIds拒用:', e.usable === false && /无法确定/.test(e.reason || ''), e.reason || '');
}
// 4. 命中金额基数：仅命中菜品金额打折（dish-a=30 命中，dish-x=70 不命中 → 基数30，8折减6）
{
  const r = makeRecord({});
  const e = isCouponEligible(r, {
    ...base, dishIds: ['dish-a', 'dish-x'],
    dishLines: [{ dishId: 'dish-a', price: 30 }, { dishId: 'dish-x', price: 70 }]
  });
  console.log('P3 命中金额基数=¥6(非¥20):', e.usable && e.maxDiscount === 6, 'maxDiscount=' + e.maxDiscount);
}
// 5. 配置异常：specific_dishes 但 scopeDishIds 空 → 拒用
{
  const r = makeRecord({ scopeDishIds: [] });
  const e = isCouponEligible(r, { ...base, dishIds: ['dish-a'] });
  console.log('P3 配置异常拒用:', e.usable === false && /配置异常/.test(e.reason || ''), e.reason || '');
}
// 6. delivery_free + 指定菜品 → 配置异常
{
  const r = makeRecord({ couponType: 'delivery_free', discountValue: 5 });
  console.log('P3 免运费+指定菜品异常:', getDishScopeIssue(r.coupon) !== null);
}
// 7. normalizeCoupon 不把 specific_dishes 放宽成 all_dishes（fail-closed 语义）
{
  const normalized = normalizeCoupon({ id: 'x', code: 'X', scopeType: 'specific_dishes', scopeDishIds: [] });
  console.log('P3 normalize不放宽:', normalized?.scopeType === 'specific_dishes');
}
