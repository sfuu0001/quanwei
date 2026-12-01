/**
 * 优惠信息数据 —— 独立餐车表单隔离（2026-11-29）
 * ----------------------------------------------------------------------------
 * 每辆餐车拥有完全独立的优惠券组（轮播大卡 + 三栏模式卡内的快速领券入口），
 * 按 truckId 维度隔离：切换餐车后优惠轮播 / 可领券 / 已领状态互不影响。
 * 数据形状对齐首屏设计稿（stitch 首屏源码）的优惠轮播三张卡。
 *
 * 2026-11-29 审计修复：入口页优惠不再只读静态常量——
 * 商家端券模板中标记 showOnFirstVisit 的券会被转换为 TruckPromo 优先展示，
 * 领取走真实券包（claimCouponByCode），已领状态按 truckId 持久化。
 */
import { getMerchantCoupons, claimCouponByCode, getUserCouponRecords } from '../utils/couponEngine';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';
import type { CouponItem } from '../types/coupon';

export type PromoAccent = 'amber' | 'green' | 'ink';

export interface TruckPromo {
  id: string;
  /** 券类型徽章：立减 / 套餐 / 免邮 */
  kind: string;
  /** 适用范围（等宽字展示，如「全品类通用」「3km 内配送」） */
  scope: string;
  /** 券标题 */
  title: string;
  /** 主金额（-¥6 / ¥23） */
  amount: string;
  /** 金额下方说明（满 ¥25 可用 / 原价 ¥28） */
  amountLabel: string;
  /** 左侧色条与主题色 */
  accent: PromoAccent;
  /** 图标（Material Symbols 连字） */
  icon: string;
  /** 底部虚线上的说明 */
  footnote: string;
  /** CTA 文案（立即领取 / 立即抢购） */
  cta: string;
  /** 商家端券码（有值=真实券，领取走券包；无值=设计稿静态券，仅 UI 态） */
  couponCode?: string;
}

export interface TruckPromoBundle {
  promos: TruckPromo[];
  /** 三栏模式卡快速领券：模式 → 轮播索引（对齐设计稿 quick-claim） */
  quickClaimByMode: { dinein: number[]; delivery: number[]; pickup: number[] };
}

/* ---- 01 车 · 静安大悦城（设计稿原数据） ---- */
const TRUCK01: TruckPromoBundle = {
  promos: [
    { id: 't1-newbie', kind: '立减', scope: '全品类通用', title: '新人堂食 / 自提专享券', amount: '-¥6', amountLabel: '满 ¥25 可用', accent: 'amber', icon: 'confirmation_number', footnote: '今日有效 · 结算自动抵扣', cta: '立即领取' },
    { id: 't1-lunch', kind: '套餐', scope: '11:00 - 14:00', title: '招牌牛肉面 + 生煎包', amount: '¥23', amountLabel: '原价 ¥28', accent: 'green', icon: 'lunch_dining', footnote: '午市特惠 · 堂食/外卖/自提可用', cta: '立即抢购' },
    { id: 't1-freeship', kind: '免邮', scope: '3km 内配送', title: '外卖满额免配送费', amount: '-¥4', amountLabel: '满 ¥35 抵扣', accent: 'ink', icon: 'local_shipping', footnote: '外卖专享 · 下单自动免配送费', cta: '立即领取' }
  ],
  quickClaimByMode: { dinein: [0, 1], delivery: [2, 1], pickup: [0, 1] }
};

/* ---- 02 车 · 市北高新（煎炸料理）独立券组 ---- */
const TRUCK02: TruckPromoBundle = {
  promos: [
    { id: 't2-fried', kind: '立减', scope: '炸物全场', title: '园区晚市炸串立减券', amount: '-¥5', amountLabel: '满 ¥20 可用', accent: 'amber', icon: 'confirmation_number', footnote: '今日有效 · 结算自动抵扣', cta: '立即领取' },
    { id: 't2-combo', kind: '套餐', scope: '17:00 - 21:00', title: '爆浆鸡块 + 招牌柠檬茶', amount: '¥19', amountLabel: '原价 ¥25', accent: 'green', icon: 'lunch_dining', footnote: '晚市特惠 · 堂食/外卖/自提可用', cta: '立即抢购' },
    { id: 't2-freeship', kind: '免邮', scope: '2km 内配送', title: '园区办公满额免配送费', amount: '-¥3', amountLabel: '满 ¥30 抵扣', accent: 'ink', icon: 'local_shipping', footnote: '外卖专享 · 下单自动免配送费', cta: '立即领取' }
  ],
  quickClaimByMode: { dinein: [0, 1], delivery: [2, 1], pickup: [0, 1] }
};

/* ---- 03 车 · 陆家嘴（流动快取）独立券组 ---- */
const TRUCK03: TruckPromoBundle = {
  promos: [
    { id: 't3-fast', kind: '立减', scope: '快取窗专用', title: '绿地快取立减券', amount: '-¥4', amountLabel: '满 ¥18 可用', accent: 'amber', icon: 'confirmation_number', footnote: '今日有效 · 结算自动抵扣', cta: '立即领取' },
    { id: 't3-group', kind: '套餐', scope: '11:30 - 13:30', title: '金融城午市轻食拼盘', amount: '¥26', amountLabel: '原价 ¥32', accent: 'green', icon: 'lunch_dining', footnote: '午市特惠 · 堂食/外卖/自提可用', cta: '立即抢购' },
    { id: 't3-freeship', kind: '免邮', scope: '3km 内配送', title: '写字楼满额免配送费', amount: '-¥5', amountLabel: '满 ¥40 抵扣', accent: 'ink', icon: 'local_shipping', footnote: '外卖专享 · 下单自动免配送费', cta: '立即领取' }
  ],
  quickClaimByMode: { dinein: [0, 1], delivery: [2, 1], pickup: [0, 1] }
};

/* ---- 04 车 · 静安国际中心（黑曜石旗舰）独立券组 ---- */
const TRUCK04: TruckPromoBundle = {
  promos: [
    { id: 't4-black', kind: '立减', scope: '黑金会员专享', title: '黑金卡友专享立减券', amount: '-¥11', amountLabel: '满 ¥50 可用', accent: 'amber', icon: 'confirmation_number', footnote: '今日有效 · 结算自动抵扣', cta: '立即领取' },
    { id: 't4-wagyu', kind: '套餐', scope: '18:00 - 22:00', title: '极炙和牛小拼盘 + 炭烤牛舌', amount: '¥58', amountLabel: '原价 ¥72', accent: 'green', icon: 'lunch_dining', footnote: '晚市特惠 · 堂食/外卖/自提可用', cta: '立即抢购' },
    { id: 't4-freeship', kind: '免邮', scope: '4km 内配送', title: '旗舰车满额免配送费', amount: '-¥6', amountLabel: '满 ¥45 抵扣', accent: 'ink', icon: 'local_shipping', footnote: '外卖专享 · 下单自动免配送费', cta: '立即领取' }
  ],
  quickClaimByMode: { dinein: [0, 1], delivery: [2, 1], pickup: [0, 1] }
};

/* 空券包（2026-12-01 越权审计 V1）：未配置商家券且不在静态表的车 → 展示「暂无可用优惠」。
   旧实现回退 TRUCK01 会让他车看到车 01 的券并可领进自己卡包（串车越权），已废除。 */
const EMPTY_BUNDLE: TruckPromoBundle = {
  promos: [],
  quickClaimByMode: { dinein: [], delivery: [], pickup: [] }
};

/** 按 truckId 隔离的优惠表单 */
export const TRUCK_PROMOTIONS: Record<string, TruckPromoBundle> = {
  'truck-01': TRUCK01,
  'truck-02': TRUCK02,
  'truck-03': TRUCK03,
  'truck-04': TRUCK04
};

/* ---- 商家端券 → 首屏优惠卡（仅展示 showOnFirstVisit 的券） ---- */
function couponToPromo(c: CouponItem): TruckPromo {
  const isShip = c.couponType === 'delivery_free';
  const isPercent = c.couponType === 'discount_percent';
  return {
    id: `mc-${c.id}`,
    kind: c.badgeText || (isShip ? '免邮' : isPercent ? '折扣' : '立减'),
    scope: c.timeSlotLabel || c.subtitle || (c.truckScopeType === 'all_trucks' ? '全品类通用' : '指定餐车'),
    title: c.title,
    amount: isShip ? '免配送' : isPercent ? `${Math.round(c.discountValue * 10)}折` : `-¥${c.discountValue}`,
    amountLabel: c.minSpend > 0 ? `满 ¥${c.minSpend} 可用` : '无门槛可用',
    accent: c.designStyle === 'emerald_fresh' ? 'green' : (c.designStyle === 'minimal_silver' || c.designStyle === 'black_gold') ? 'ink' : 'amber',
    icon: isShip ? 'local_shipping' : 'confirmation_number',
    footnote: c.expireDate ? `有效期至 ${c.expireDate} · 结算自动抵扣` : '结算自动抵扣',
    cta: '立即领取',
    couponCode: c.code
  };
}

function fromMerchantCoupons(truckId: string): TruckPromoBundle | null {
  let list: CouponItem[] = [];
  try { list = getMerchantCoupons(); } catch { return null; }
  const now = Date.now();
  const eligible = list.filter((c) =>
    c.status === 'active' &&
    c.showOnFirstVisit === true &&
    c.claimable === true &&
    (c.totalQuantity <= 0 || (c.issuedCount || 0) < c.totalQuantity) &&
    (!c.expireDate || new Date(c.expireDate).getTime() >= now) &&
    (c.truckScopeType !== 'specific_trucks' || !c.applicableTruckIds?.length || c.applicableTruckIds.includes(truckId))
  ).slice(0, 6);
  if (eligible.length === 0) return null;
  const promos = eligible.map(couponToPromo);
  const idxs = promos.map((_, i) => i).slice(0, 2);
  return { promos, quickClaimByMode: { dinein: [...idxs], delivery: [...idxs], pickup: [...idxs] } };
}

/** 取指定餐车的优惠：商家端首屏券 → 静态默认 → 01 车兜底 */
export function getTruckPromotions(truckId: string): TruckPromoBundle {
  /* 2026-12-01 审计 V1：末位回退由 TRUCK01 改为空券包——绝不让任意车看到他车券 */
  return fromMerchantCoupons(truckId) || TRUCK_PROMOTIONS[truckId] || EMPTY_BUNDLE;
}

/* ---- 已领状态：按 truckId 隔离并持久化 ---- */
const CLAIMED_KEY = 'obsidian_claimed_first_promos';
function loadClaimed(): Record<string, string[]> {
  return safeGetStorage<Record<string, string[]>>(CLAIMED_KEY, {});
}
export const claimedPromoIdsByTruck: Record<string, Set<string>> = (() => {
  const initial: Record<string, Set<string>> = {};
  try {
    const persisted = loadClaimed();
    Object.keys(persisted).forEach((tid) => { initial[tid] = new Set(persisted[tid] || []); });
  } catch { /* 非浏览器环境 */ }
  return initial;
})();

function markClaimed(truckId: string, promoId: string): void {
  if (!claimedPromoIdsByTruck[truckId]) claimedPromoIdsByTruck[truckId] = new Set<string>();
  claimedPromoIdsByTruck[truckId].add(promoId);
  try {
    const all = loadClaimed();
    all[truckId] = Array.from(claimedPromoIdsByTruck[truckId]);
    safeSetStorage(CLAIMED_KEY, all);
    window.dispatchEvent(new CustomEvent('truck-promos-claimed', { detail: { truckId } }));
  } catch { /* 非浏览器环境 */ }
}

/** 该券是否已领（真实券查用户券包；静态券查本地持久化态） */
export function isTruckPromoClaimed(truckId: string, p: TruckPromo): boolean {
  if (p.couponCode) {
    try {
      const code = p.couponCode.toUpperCase();
      if (getUserCouponRecords().some((r) => r.status === 'available' && r.coupon?.code?.toUpperCase() === code)) return true;
    } catch { /* 券包读取失败时回退本地态 */ }
  }
  return Boolean(claimedPromoIdsByTruck[truckId]?.has(p.id));
}

/** 领取入口页优惠：真实券走券包，静态券写本地态 */
export function claimTruckPromo(truckId: string, p: TruckPromo): { success: boolean; message: string } {
  if (p.couponCode) {
    const r = claimCouponByCode(p.couponCode, { currentTruckId: truckId });
    if (!r.success) return { success: false, message: r.message };
  }
  markClaimed(truckId, p.id);
  return { success: true, message: `已领取：${p.title} ${p.amount}` };
}
