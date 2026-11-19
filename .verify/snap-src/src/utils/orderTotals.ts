/**
 * 单一金额引擎 (Order Totals Engine)
 * ------------------------------------------------------------------
 * 审计修复 (P0): 此前购物车页、购物车抽屉、结算页、落库四处各自写死金额公式，
 * 同单算出不同价（券一律 5 元、包装费写死 2、配送费阈值写死、VIP 写死 3/5、
 * 渠道立减只展示不进订单）。
 *
 * 本文件提供唯一可信的 computeOrderTotals，所有前端算价入口统一调用它，
 * 保证「购物车页 / 结算页 / 落库 totalAmount」三处数字严格一致。
 *
 * 设计约束：
 *   · 全部字段必须来自商家配置（deliverySettings）或调用方入参；
 *   · 函数体内不允许出现业务魔数（如写死的 2 / 3 / 5 / 80）；
 *   · 配置尚未下发某字段时，按「若无则 0」缺省（不替商家臆造金额）。
 */

import { getDeliverySettings, DeliverySettings } from './deliverySettings';
import { resolveCouponByCode } from './couponEngine';

export interface OrderTotals {
  /** 商品原价小计（Σ calculatedPrice） */
  itemsSubtotal: number;
  /** 包装费（来自商家配置；未配置则 0） */
  packagingFee: number;
  /** 配送费（按免配门槛与配送费；自提/堂食恒 0） */
  deliveryFee: number;
  /** 优惠券真实抵扣（按券码经 couponEngine 解析） */
  couponDiscount: number;
  /** 支付渠道立减（由调用方按渠道配置算好传入；缺省 0） */
  channelDiscount: number;
  /** VIP 立减（来自商家配置；未配置则 0） */
  vipDiscount: number;
  /** 总优惠 = 券 + 渠道 + VIP */
  totalDiscount: number;
  /** 应付 = max(0, 小计 + 包装 + 配送 - 总优惠) */
  payable: number;
}

export interface ComputeOrderTotalsInput {
  items: { calculatedPrice: number; quantity?: number }[];
  diningMode: 'delivery' | 'dine_in' | 'pickup';
  /** 已应用的优惠券码（经用户券包真实解析） */
  couponCode?: string | null;
  /** 支付渠道立减，由调用方按支付渠道配置算好传入，缺省 0 */
  channelDiscount?: number;
  /** 当前用户是否为生效 VIP（用于读取配置中的 vipDiscount） */
  isVIPActive?: boolean;
  /** 环保/标准包装份数（用于判定是否产生包装费），缺省按商品数量推导 */
  packagingCount?: number;
}

/**
 * DeliverySettings 可能由商家端下发的扩展字段。
 * 当前 deliverySettings 仅含起送/免配/配送费，尚未含 packagingFee / vipDiscount，
 * 故以可选字段读取，缺省回退 0（不写死金额，也不替商家臆造）。
 */
type ExtendedDeliverySettings = DeliverySettings & {
  packagingFee?: number;
  vipDiscount?: number;
};

/** 金额统一保留两位小数，规避浮点误差导致的三处不一致 */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 计算一笔订单的全部金额明细。唯一可信入口。
 */
export function computeOrderTotals(input: ComputeOrderTotalsInput): OrderTotals {
  const {
    items,
    diningMode,
    couponCode,
    channelDiscount = 0,
    isVIPActive = false,
    packagingCount
  } = input;

  // 商品小计：calculatedPrice × 数量
  const itemsSubtotal = round2(
    items.reduce((sum, it) => sum + it.calculatedPrice * (it.quantity ?? 1), 0)
  );

  const settings = getDeliverySettings() as ExtendedDeliverySettings;

  // 包装份数：入参优先，否则按商品总数量推导
  const packCount =
    packagingCount ?? items.reduce((sum, it) => sum + (it.quantity ?? 1), 0);
  // 包装费：来自商家配置；无商品 / 未配置则 0
  const packagingFee = packCount > 0 ? round2(settings.packagingFee ?? 0) : 0;

  // 配送费：仅外卖模式计费；满免配门槛则 0；自提 / 堂食恒 0
  let deliveryFee = 0;
  if (diningMode === 'delivery' && itemsSubtotal > 0) {
    deliveryFee =
      itemsSubtotal >= settings.freeDeliveryThreshold
        ? 0
        : settings.deliveryFee;
  }
  deliveryFee = round2(deliveryFee);

  // 优惠券：经用户券包真实解析（与结算页/落库共用同一解析逻辑，保证一致）
  let couponDiscount = 0;
  const resolved = resolveCouponByCode(couponCode, {
    subtotal: itemsSubtotal,
    deliveryFee,
    diningMode
  });
  if (resolved?.record && resolved.eligibility.usable) {
    couponDiscount = resolved.eligibility.maxDiscount;
  }
  couponDiscount = round2(couponDiscount);

  // 支付渠道立减：直接采用调用方传入（已按渠道配置算好）
  const channelDiscountValue = round2(channelDiscount);

  // VIP 立减：来自商家配置；未配置则 0；非 VIP 恒 0
  const vipDiscount = isVIPActive ? round2(settings.vipDiscount ?? 0) : 0;

  const totalDiscount = round2(
    couponDiscount + channelDiscountValue + vipDiscount
  );

  const payable = Math.max(
    0,
    round2(itemsSubtotal + packagingFee + deliveryFee - totalDiscount)
  );

  return {
    itemsSubtotal,
    packagingFee,
    deliveryFee,
    couponDiscount,
    channelDiscount: channelDiscountValue,
    vipDiscount,
    totalDiscount,
    payable
  };
}
