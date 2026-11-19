// 直接在 Node 中调用源码函数，检验 markCouponUsed 对 coupon 缺失/为 null 的防御
const store: Record<string, string> = {};
const ls = {
  getItem: (k: string) => (k in store ? store[k] : null),
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; },
  key: () => null, length: 0
};
(globalThis as any).localStorage = ls;
(globalThis as any).window = { localStorage: ls, location: { protocol: 'http:', hostname: '127.0.0.1', search: '', href: 'http://127.0.0.1/' }, navigator: { userAgent: 'node' }, addEventListener: () => {}, removeEventListener: () => {} };
(globalThis as any).document = { addEventListener: () => {}, removeEventListener: () => {}, hidden: false, visibilityState: 'visible' };

const { markCouponUsed, USER_COUPONS_KEY, getUserCouponRecords } = await import('../src/utils/couponEngine.ts');

// 场景 1：A 记录，应命中
store[USER_COUPONS_KEY] = JSON.stringify([{
  userCouponId: 'uc-a', couponId: 'cpn-a',
  coupon: { id: 'cpn-a', code: 'UR-HIT1', title: 'T', couponType: 'amount_cut', discountValue: 5, minSpend: 0, scopeType: 'all_dishes', timeSlotType: 'all_day', dayRestriction: 'all_week', designStyle: 'black_gold', totalQuantity: 1, issuedCount: 1, usedCount: 0, status: 'active', expireDate: '2099-12-31', createdAt: 'x' },
  status: 'available', acquiredAt: 'x'
}]);
let r1: any, e1: any = null;
try { r1 = markCouponUsed('UR-HIT1', 'ORDER-1'); } catch (e) { e1 = e; }
console.log('场景1 (A记录命中):', JSON.stringify({ result: r1, error: e1 && String(e1) }));
console.log('  回写 status =', JSON.parse(store[USER_COUPONS_KEY])[0].status);

// 场景 2：coupon 为 null 的脏记录（status 为 available，会走 toUpperCase 分支）
store[USER_COUPONS_KEY] = JSON.stringify([{
  userCouponId: 'uc-null', couponId: 'cpn-null', coupon: null, status: 'available', acquiredAt: 'x'
}]);
let r2: any, e2: any = null;
try { r2 = markCouponUsed('UR-ANY', 'ORDER-2'); } catch (e) { e2 = e; }
console.log('场景2 (coupon:null):', JSON.stringify({ result: r2, error: e2 && String(e2), errName: e2 && e2.constructor && e2.constructor.name }));

// 场景 3：coupon 字段缺失
store[USER_COUPONS_KEY] = JSON.stringify([{ userCouponId: 'uc-miss', couponId: 'cpn-miss', status: 'available', acquiredAt: 'x' }]);
let r3: any, e3: any = null;
try { r3 = markCouponUsed('UR-ANY', 'ORDER-3'); } catch (e) { e3 = e; }
console.log('场景3 (coupon 缺失):', JSON.stringify({ result: r3, error: e3 && String(e3), errName: e3 && e3.constructor && e3.constructor.name }));

// 场景4：确认 getUserCouponRecords 会把 coupon 缺失记录补齐（这正是"防御"的实际来源）
store[USER_COUPONS_KEY] = JSON.stringify([{ userCouponId: 'uc-pr', couponId: 'cpn-pr', status: 'available', acquiredAt: 'x' }]);
const afterRecords = getUserCouponRecords();
console.log('场景4 (getUserCouponRecords 对缺失 coupon 的处理):', JSON.stringify(afterRecords[0]).slice(0, 400));
console.log('  是否补齐 coupon =', !!afterRecords[0].coupon);
console.log('  coupons 里残留字段 =', Object.keys(afterRecords[0]).join(','));
