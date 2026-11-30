/* 菜品规格详情 V2 —— UI 数据契约（纯类型，零演示数据）
 *
 * 从 AI Studio 设计稿的 data/dishData.ts 提取接口定义。
 * 真实数据由 adapter.ts 从线上 SpecSheetModel 折算进来，
 * 本文件绝不内置任何菜品/券演示数据。
 */

export interface HeroSlide {
  src: string;
  caption: string;
  counter: string;
}

export interface IngredientItem {
  id: string;
  name: string;
  brand: string;
  image: string;
  defaultQty: string;
}

export interface PortionOption {
  id: string;
  label: string;
  shortLabel?: string;
  extra: number;
  subtitle: string;
  image: string;
  /** 与 ingredients 同序的用量文案（随份量联动） */
  ingredients: string[];
  /** 该份量独立配料卡（2026-11-28 份量配料变体）：有值时配料区用它替代菜品级配料 */
  ingredientCards?: IngredientItem[];
  isQuickChip?: boolean;
  /** 该规格是否停售（停售不可选） */
  disabled?: boolean;
}

export interface SpecOption {
  key: string;
  name: string;
  min: number;
  max: number;
  step: number;
  defaultGrams: number;
  initialGrams: number;
  image: string;
  /** 是否为辣度项（用于辣度快捷模式） */
  spiceMode?: boolean;
  /** 零克重时的文案 */
  zeroLabel?: string;
}

export interface PromoActivity {
  id: string;
  tag: string;
  tagStyle: 'amber' | 'ink' | 'green';
  title: string;
  description: string;
}

export interface CouponItem {
  id: string;
  /** 券码：领券接口按 code 匹配 */
  code: string;
  amount: number;
  /** 面额显示文本：金额券「¥3」/ 折扣券「8.8折」，由适配器生成 */
  amountLabel: string;
  threshold: number;
  thresholdLabel: string;
  title: string;
  validity: string;
}

/** 租户信息（真实门店名 / 桌号等，替换设计稿硬编码） */
export interface TenantInfo {
  storeName: string;
  tableNo: string;
  pickupCode: string;
}

export interface DishConfig {
  id: string;
  storeName: string;
  prepTime: string;
  badgeLabel: string;
  title: string;
  description: string;
  /** 【简介富文本】片段序列 */
  descriptionSegments?: import('../../../types').DescriptionSegment[];
  /** 【可插拔区块】风味/工艺/溯源正文 */
  flavorTags?: string[];
  craftStandardNote?: string;
  originSource?: string;
  supplierName?: string;
  /** 备注预设（SpecRemark 结构，渲染时兼容 string / {label}） */
  remarks?: unknown[];
  basePrice: number;
  origBasePrice: number;
  slides: HeroSlide[];
  ingredients: IngredientItem[];
  portions: PortionOption[];
  specs: SpecOption[];
  /** 真实门店/桌台信息；缺省时用通用文案 */
  tenant?: TenantInfo;
  /** 售罄 / 超距 */
  soldOut?: boolean;
  soldOutReason?: string;
  outOfRange?: boolean;
  deliveryRadiusKm?: number;
  distanceKm?: number;
}
