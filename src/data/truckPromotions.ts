/**
 * 优惠信息数据 —— 独立餐车表单隔离（2026-11-29）
 * ----------------------------------------------------------------------------
 * 每辆餐车拥有完全独立的优惠券组（轮播大卡 + 三栏模式卡内的快速领券入口），
 * 按 truckId 维度隔离：切换餐车后优惠轮播 / 可领券 / 已领状态互不影响。
 * 数据形状对齐首屏设计稿（stitch 首屏源码）的优惠轮播三张卡。
 */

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
  /** 轮播索引（用于角标快速领取映射） */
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

/** 按 truckId 隔离的优惠表单 */
export const TRUCK_PROMOTIONS: Record<string, TruckPromoBundle> = {
  'truck-01': TRUCK01,
  'truck-02': TRUCK02,
  'truck-03': TRUCK03,
  'truck-04': TRUCK04
};

/** 取指定餐车的优惠（未配置的车回退 01 车） */
export function getTruckPromotions(truckId: string): TruckPromoBundle {
  return TRUCK_PROMOTIONS[truckId] || TRUCK01;
}

/** 按餐车隔离的已领取状态（内存态；跨刷新不做持久化，避免跨车串态） */
export const claimedPromoIdsByTruck: Record<string, Set<string>> = {};
