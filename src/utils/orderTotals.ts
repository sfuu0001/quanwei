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
 *   · 全部字段必须来自商家配置（deliverySettings / promotionEngine）或调用方入参；
 *   · 函数体内不允许出现业务魔数（如写死的 2 / 3 / 5 / 80）；
 *   · 配置尚未下发某字段时，按「若无则 0」缺省（不替商家臆造金额）。
 *
 * 2026-11-12 扩展（营销中心接线）：
 *   · 新增「满减活动」与「支付渠道立减」两项优惠，均读取商家后台写下的
 *     `obsidian_activity_rules` / `obsidian_payment_rules`，不再用写死的 CHANNEL_DISCOUNTS；
 *   · 同享/互斥按 `obsidian_stacking_settings` 判定，且尊重单条活动自身的 allowStack* 开关；
 *   · 支付渠道立减不再需要调用方预先算好传入（传 paymentMethod 即可），
 *     保留 channelDiscount 入参仅为兼容旧调用。
 */

import { getDeliverySettings, DeliverySettings } from './deliverySettings';
import { resolveCouponByCode } from './couponEngine';
import {
  resolveActivityDiscount,
  resolvePaymentDiscount,
  getStoredStackingSettings
} from './promotionEngine';

export interface OrderTotals {
  /** 商品原价小计（Σ calculatedPrice） */
  itemsSubtotal: number;
  /** 包装费（来自商家配置；未配置则 0） */
  packagingFee: number;
  /** 配送费（按免配门槛与配送费；自提/堂食恒 0） */
  deliveryFee: number;
  /** 满减活动减免（来自商家「营销中心 · 满减活动」） */
  activityDiscount: number;
  /** 命中的满减活动名（含阶梯描述），未命中为 undefined */
  activityLabel?: string;
  /** 优惠券真实抵扣（按券码经 couponEngine 解析） */
  couponDiscount: number;
  /** 支付渠道立减（来自商家「营销中心 · 支付渠道立减」；缺省 0） */
  channelDiscount: number;
  /** 同 channelDiscount 的语义化别名，便于 UI 分区展示 */
  paymentDiscount: number;
  /** 命中的支付渠道规则名，未命中为 undefined */
  paymentLabel?: string;
  /** VIP 立减（来自商家配置；未配置则 0） */
  vipDiscount: number;
  /** 总优惠 = 满减 + 券 + 渠道 + VIP */
  totalDiscount: number;
  /** 应付 = max(0, 小计 + 包装 + 配送 - 总优惠) */
  payable: number;
  /** 是否存在「本可享受但被互斥规则让位」的情况 */
  stackingConflict: boolean;
  /** 互斥说明（给 UI 展示一行灰字，不占主流程） */
  stackingNote?: string;
}

export interface ComputeOrderTotalsInput {
  /** 【P3-c】dishId 用于指定菜品券命中判定与命中金额基数 */
  items: { calculatedPrice: number; quantity?: number; dishId?: string }[];
  diningMode: 'delivery' | 'dine_in' | 'pickup';
  /** 已应用的优惠券码（经用户券包真实解析） */
  couponCode?: string | null;
  /**
   * 当前选择的支付渠道。传入后由引擎自行按商家规则算立减；
   * 未传且未显式给 channelDiscount 时，渠道立减记 0（不猜默认渠道）。
   */
  paymentMethod?: string | null;
  /**
   * @deprecated 兼容旧调用：显式传入的渠道立减会覆盖规则解析结果。
   * 新代码请改传 paymentMethod。
   */
  channelDiscount?: number;
  /** 当前用户是否为生效 VIP（用于读取配置中的 vipDiscount） */
  isVIPActive?: boolean;
  /** 环保/标准包装份数（用于判定是否产生包装费），缺省按商品数量推导 */
  packagingCount?: number;
  /** 是否应用满减活动，默认 true；商家关闭活动时可由调用方置 false */
  applyActivityRules?: boolean;
}

/** 金额统一保留两位小数，规避浮点误差导致的三处不一致 */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 配送费计算（唯一入口）：App 落库前解析免运费券需要它，避免再写 `>=80?0:5`。
 */
export function computeDeliveryFee(
  itemsSubtotal: number,
  diningMode: 'delivery' | 'dine_in' | 'pickup',
  settings: DeliverySettings = getDeliverySettings()
): number {
  if (diningMode !== 'delivery' || itemsSubtotal <= 0) return 0;
  return itemsSubtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryFee;
}

/**
 * 计算一笔订单的全部金额明细。唯一可信入口。
 */
export function computeOrderTotals(input: ComputeOrderTotalsInput): OrderTotals {
  const {
    items,
    diningMode,
    couponCode,
    paymentMethod = null,
    channelDiscount,
    isVIPActive = false,
    packagingCount,
    applyActivityRules = true
  } = input;

  // 商品小计：calculatedPrice **已是行小计（单价 × 数量）**，直接累加即可。
  // 【2026-11-10 金额修复】原实现又乘了一次 quantity，导致数量 > 1 的商品金额翻倍。
  // 证据链：DishDetailModal.tsx:174 `calculatedTotal = effectiveUnitPrice * quantity`
  //   → App.tsx 加购时 `calculatedPrice: totalPrice`
  //   → App.tsx:3222 改量时 `unitPrice = calculatedPrice / quantity` 再 `× newQty`
  //   → App.tsx:3359 落库时 `price: calculatedPrice / quantity` 还原单价。
  // 四个调用点（App/CartDrawer/CartPageView/CheckoutPageView）传入的都是行小计。
  const itemsSubtotal = round2(
    items.reduce((sum, it) => sum + it.calculatedPrice, 0)
  );

  const settings = getDeliverySettings();

  // 包装份数：入参优先，否则按商品总数量推导
  const packCount =
    packagingCount ?? items.reduce((sum, it) => sum + (it.quantity ?? 1), 0);
  // 包装费：来自商家配置；无商品 / 未配置则 0
  const packagingFee = packCount > 0 ? round2(settings.packagingFee ?? 0) : 0;

  // 配送费：仅外卖模式计费；满免配门槛则 0；自提 / 堂食恒 0
  const deliveryFee = round2(computeDeliveryFee(itemsSubtotal, diningMode, settings));

  // 满减活动：读商家「营销中心」配置（阶梯 / 每满 / 折扣），取减免最大且命中的一条
  const activityResolved = applyActivityRules && itemsSubtotal > 0
    ? resolveActivityDiscount(itemsSubtotal, diningMode)
    : { discount: 0, rule: null, tier: null };

  // 优惠券：经用户券包真实解析（与结算页/落库共用同一解析逻辑，保证一致）
  let couponDiscount = 0;
  const resolved = resolveCouponByCode(couponCode, {
    subtotal: itemsSubtotal,
    deliveryFee,
    diningMode,
    /* 【P3-c】指定菜品券判定（dishId 可选：老调用方未传时 fail-closed 拒用该券） */
    dishIds: items.map((i) => i.dishId).filter((id): id is string => !!id),
    dishLines: items.map((i) => ({ dishId: i.dishId || '', price: i.calculatedPrice }))
  });
  if (resolved?.record && resolved.eligibility.usable) {
    couponDiscount = resolved.eligibility.maxDiscount;
  }
  couponDiscount = round2(couponDiscount);

  // VIP 立减：来自商家配置；未配置则 0；非 VIP 恒 0
  let vipDiscount = isVIPActive ? round2(settings.vipDiscount ?? 0) : 0;

  // 支付渠道立减：显式入参（旧调用）优先，否则按商家支付规则解析
  let paymentDiscount: number;
  let paymentLabel: string | undefined;
  if (typeof channelDiscount === 'number') {
    paymentDiscount = round2(channelDiscount);
  } else {
    const pay = resolvePaymentDiscount(paymentMethod, itemsSubtotal);
    paymentDiscount = pay.discount;
    paymentLabel = pay.rule?.name;
  }

  // ---- 同享 / 互斥裁决（单条活动开关 + 全局矩阵同时成立才算可叠加） ----
  const stacking = getStoredStackingSettings();
  const actRule = activityResolved.rule;
  const canStackCoupon =
    (!actRule || actRule.allowStackWithCoupon) && stacking.allowActivityStackCoupon;
  const canStackVIP =
    (!actRule || actRule.allowStackWithVIP !== false) && stacking.allowActivityStackVIP;
  const canStackPayment = !actRule || actRule.allowStackWithPayment;
  const canStackCouponVIP = stacking.allowCouponStackVIP;

  let activityDiscount = activityResolved.discount;
  let stackingConflict = false;
  const notes: string[] = [];

  if (activityDiscount > 0 && couponDiscount > 0 && !canStackCoupon) {
    stackingConflict = true;
    if (stacking.autoPickBestCombo) {
      if (couponDiscount >= activityDiscount) {
        notes.push(`满减(${actRule?.name})与券互斥，已选更大的券 -¥${couponDiscount.toFixed(2)}`);
        activityDiscount = 0;
      } else {
        notes.push(`满减(${actRule?.name})与券互斥，已选更大的满减 -¥${activityDiscount.toFixed(2)}`);
        couponDiscount = 0;
      }
    } else {
      // 不自动择优时保留用户显式选中的券，满减让位
      notes.push(`满减(${actRule?.name})与券不可同享，已按券结算`);
      activityDiscount = 0;
    }
  }

  if (vipDiscount > 0 && couponDiscount > 0 && !canStackCouponVIP) {
    stackingConflict = true;
    notes.push('券与 VIP 权益不可同享，已按券结算');
    vipDiscount = 0;
  }

  if (vipDiscount > 0 && activityDiscount > 0 && !canStackVIP) {
    stackingConflict = true;
    if (activityDiscount >= vipDiscount) {
      notes.push('满减与 VIP 权益不可同享，已选更大的满减');
      vipDiscount = 0;
    } else {
      notes.push('满减与 VIP 权益不可同享，已选 VIP 权益');
      activityDiscount = 0;
    }
  }

  if (paymentDiscount > 0 && activityDiscount > 0 && !canStackPayment) {
    stackingConflict = true;
    notes.push(`该满减活动不与支付立减同享，本单不计渠道立减`);
    paymentDiscount = 0;
    paymentLabel = undefined;
  }

  let totalDiscount = round2(
    activityDiscount + couponDiscount + paymentDiscount + vipDiscount
  );

  /* 【P3-c】防过度叠加保护（原本只在模拟器 promotionEngine 生效）：
     综合优惠最多占商品小计的 65%，实付至少 ¥1（禁止 0 元/负数）。
     仅对优惠封顶，不触及包装费/配送费。 */
  const ANTI_ABUSE_MAX_RATIO = 0.65;
  const ANTI_ABUSE_MIN_PAY = 1;
  const maxAllowedDiscount = Math.max(0, round2(itemsSubtotal * ANTI_ABUSE_MAX_RATIO));
  if (totalDiscount > maxAllowedDiscount) {
    totalDiscount = maxAllowedDiscount;
  }
  const gross = itemsSubtotal + packagingFee + deliveryFee;
  const payable = Math.max(gross > 0 ? ANTI_ABUSE_MIN_PAY : 0, round2(gross - totalDiscount));

  const tierLabel = activityResolved.tier?.label;
  const activityLabel = actRule
    ? tierLabel
      ? `${actRule.name} · ${tierLabel}`
      : actRule.name
    : undefined;

  return {
    itemsSubtotal,
    packagingFee,
    deliveryFee,
    activityDiscount: round2(activityDiscount),
    activityLabel,
    couponDiscount,
    channelDiscount: round2(paymentDiscount),
    paymentDiscount: round2(paymentDiscount),
    paymentLabel: paymentDiscount > 0 ? paymentLabel : undefined,
    vipDiscount: round2(vipDiscount),
    totalDiscount,
    payable,
    stackingConflict,
    stackingNote: notes.length > 0 ? notes.join('；') : undefined
  };
}
