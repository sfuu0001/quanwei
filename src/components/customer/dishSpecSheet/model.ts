/* 菜品规格界面 —— 业务数据模型（2026-11-28 接线）
 *
 * 职责：把 DishItem + 就餐方式 折算成界面可直接消费的纯数据，
 * 所有金额口径与旧 DishDetailModal 保持一致（见 docs/食客端菜品规格界面接线审计-2026-11-28.md）。
 *
 * 设计原则：
 *  - 零副作用、零 DOM：可单独跑断言
 *  - 缺失即隐藏：没有 variants / ingredients / weightGroups / optionGroups 时，
 *    对应区块不渲染，绝不回落到演示数据
 */
import type { DishItem, DiningMode, DishVariant } from '../../../types';
import type { ResolvedDish } from '../../../utils/dishStoreEngine';
import { CATEGORY_TAXONOMY } from '../../../data/categoryTaxonomy';

/** 顾客端菜品在 DishItem 上附带门店解析字段（价格/售罄/库存） */
export type StoreDish = DishItem &
  Partial<Pick<ResolvedDish, 'storeSoldOut' | 'soldOutReason' | 'storeStock' | 'linkedHidden' | 'basePrice' | 'storePrice'>>;

export interface SpecSlide {
  src: string;
  caption: string;
}

export interface SpecPortion {
  id: string;
  label: string;
  /** 相对基准价的加价（可为负） */
  extra: number;
  /** 相对原始划线价的加价 */
  origExtra: number;
  /** 卡片副标题，如「250g面+3块肉」 */
  subtitle: string;
  imageUrl: string;
  /** 该规格是否停售 */
  disabled: boolean;
  isDefault: boolean;
  /** 与 ingredients 同序的用量文案 */
  ingredients: string[];
}

export interface SpecIngredient {
  id: string;
  name: string;
  brand: string;
  qty: string;
  imageUrl: string;
}

export interface SpecWeight {
  id: string;
  name: string;
  min: number;
  max: number;
  step: number;
  grams: number;
  zeroLabel: string;
  imageUrl: string;
  spiceMode: boolean;
}

export interface SpecOptionChoice {
  label: string;
  extraPrice: number;
}

export interface SpecOptionGroup {
  name: string;
  required: boolean;
  choices: SpecOptionChoice[];
  /** 组内默认选中项（旧弹窗取第一个） */
  defaultLabel: string;
}

export interface SpecRemark {
  text: string;
  imageUrl?: string;
}

export interface SpecCoupon {
  id: string;
  code: string;
  value: string;
  valueUnit: string;
  title: string;
  subtitle: string;
  threshold: string;
  claimed: boolean;
}

export interface SpecSheetModel {
  dishId: string;
  dishName: string;
  description: string;
  categoryName: string;
  prepTime: string;
  badgeText: string;
  /** 招牌/主厨推荐 */
  isSignature: boolean;

  slides: SpecSlide[];

  /** 基准价（dish.price）；规格加价以此为锚点 */
  basePrice: number;
  /** 划线价基准 */
  origBase: number;
  /** 渠道立减（外卖/堂食），按份抵扣 */
  channelDiscount: number;
  /** 渠道立减文案，如「外卖立减¥5」 */
  channelDiscountLabel: string;

  portions: SpecPortion[];
  ingredients: SpecIngredient[];
  weights: SpecWeight[];
  optionGroups: SpecOptionGroup[];
  remarks: SpecRemark[];

  coupons: SpecCoupon[];

  soldOut: boolean;
  soldOutReason: string;
  stock: number | null;

  outOfRange: boolean;
  deliveryRadiusKm: number;
  distanceKm: number;

  /** 各区块是否可渲染 */
  showPortionSection: boolean;
  showIngredientSection: boolean;
  showWeightSection: boolean;
  showOptionSection: boolean;
  showRemarkSection: boolean;
  showCouponSection: boolean;
}

const DEFAULT_REMARK_PRESETS = ['少放辣', '免葱花', '免香菜', '酱汁另装', '打包加厚'];

/** 规格卡片副标题：优先用变体自述，其次用「用量+单位」拼装 */
function buildPortionSubtitle(variant: DishVariant, ingredients: SpecIngredient[]): string {
  const desc = (variant.description || '').trim();
  if (desc) return desc;
  const parts = ingredients.slice(0, 3).map((i) => i.qty).filter(Boolean);
  return parts.length ? parts.join(' · ') : '';
}

/** 媒体轮播：图片/GIF 取 url，视频取封面帧（设计稿主图为 <img>，不支持播放） */
function buildSlides(dish: StoreDish): SpecSlide[] {
  const out: SpecSlide[] = [];
  if (Array.isArray(dish.mediaList) && dish.mediaList.length > 0) {
    dish.mediaList.forEach((m) => {
      const src = m.type === 'video' ? m.posterUrl || m.url : m.url;
      if (src) out.push({ src, caption: (m.label || '').trim() || (m.type === 'video' ? '视频' : '主图') });
    });
  }
  if (out.length === 0) {
    if (dish.imageUrl) out.push({ src: dish.imageUrl, caption: '主图' });
    (dish.galleryImages || []).forEach((g) => {
      if (g?.url) out.push({ src: g.url, caption: (g.label || '').trim() || '实拍' });
    });
  }
  return out.length > 0 ? out : [{ src: '', caption: '主图' }];
}

/** 配料用量：按规格覆盖优先，其次菜品级用量 */
function ingredientQtyFor(variant: DishVariant | undefined, ingId: string, fallback: string): string {
  const override = variant?.ingredientOverrides?.[ingId];
  if (override) return String(override);
  return fallback;
}

function couponValueText(c: any): { value: string; unit: string } {
  // 折扣券：discountValue 为小数（0.88 → 8.8折）；金额券：整数面额
  if (c?.couponType === 'discount' && typeof c.discountValue === 'number' && c.discountValue > 0 && c.discountValue < 1) {
    return { value: (c.discountValue * 10).toFixed(1).replace(/\.0$/, ''), unit: '折' };
  }
  return { value: String(Math.round(Number(c?.discountValue) || 0)), unit: '¥' };
}

export interface BuildModelOptions {
  diningMode?: DiningMode;
  coupons?: SpecCoupon[];
  deliveryRadiusKm?: number;
  distanceKm?: number;
  outOfRange?: boolean;
}
export function buildSpecSheetModel(dish: StoreDish, opts: BuildModelOptions = {}): SpecSheetModel {
  const diningMode: DiningMode = opts.diningMode || 'delivery';

  const basePrice = Number(dish.price) || 0;
  const origBase = Number(dish.originalPrice ?? dish.prevPrice ?? dish.price) || basePrice;
  const channelDiscount =
    diningMode === 'delivery' ? Number(dish.deliveryDiscount || 0) : diningMode === 'dine_in' ? Number(dish.dineInDiscount || 0) : 0;
  const channelDiscountLabel =
    diningMode === 'delivery' && dish.deliveryDiscount
      ? `外卖立减¥${dish.deliveryDiscount}`
      : diningMode === 'dine_in' && dish.dineInDiscount
        ? `堂食立减¥${dish.dineInDiscount}`
        : '';

  const ingredients: SpecIngredient[] = (dish.ingredients || []).map((ing, idx) => ({
    id: ing.id || `ing-${idx}`,
    name: ing.name || '配料',
    brand: (ing.brand || '').split(/[／/]/)[0].trim(),
    qty: String(ing.dosageGrams ?? ''),
    imageUrl: ing.packagingPhotoUrl || dish.imageUrl || '',
  }));

  const variants = (dish.variants || []).filter(Boolean);
  const portions: SpecPortion[] = variants.length
    ? variants.map((v, idx) => {
        const vOrig = Number(v.originalPrice ?? origBase) || origBase;
        return {
          id: v.id || `variant-${idx}`,
          label: v.name || `规格${idx + 1}`,
          extra: Number((Number(v.price) - basePrice).toFixed(2)),
          origExtra: Number((vOrig - origBase).toFixed(2)),
          subtitle: buildPortionSubtitle(v, ingredients),
          imageUrl: v.imageUrl || dish.imageUrl || '',
          disabled: v.available === false,
          isDefault: Boolean(v.isDefault),
          ingredients: (dish.ingredients || []).map((ing, i) =>
            ingredientQtyFor(v, ing.id || `ing-${i}`, String(ing.dosageGrams ?? '')),
          ),
        };
      })
    : [];

  // 无规格时用单一隐式规格，保证「份量」区不出现空壳
  if (portions.length === 0) {
    portions.push({
      id: '__default__',
      label: '标准份',
      extra: 0,
      origExtra: 0,
      subtitle: '',
      imageUrl: dish.imageUrl || '',
      disabled: false,
      isDefault: true,
      ingredients: ingredients.map((i) => i.qty),
    });
  }

  const weights: SpecWeight[] = (dish.weightGroups || []).map((g, idx) => ({
    id: g.id || `weight-${idx}`,
    name: g.name || '佐料',
    min: Number.isFinite(g.min) ? Number(g.min) : 0,
    max: Number.isFinite(g.max) ? Number(g.max) : 30,
    step: Number(g.step) > 0 ? Number(g.step) : 5,
    grams: Number.isFinite(g.grams) ? Number(g.grams) : Number(g.max) || 0,
    zeroLabel: g.zeroLabel || '不加',
    imageUrl: g.imageUrl || dish.imageUrl || '',
    spiceMode: Boolean(g.spiceMode),
  }));

  const remarks: SpecRemark[] = (() => {
    const custom = (dish.remarkPresets || []).filter((x) => x && String(x).trim());
    const list = custom.length > 0 ? custom : DEFAULT_REMARK_PRESETS;
    return list.map((text) => ({ text, imageUrl: dish.remarkPresetImages?.[text] }));
  })();

  // 选项组：optionGroups 全量；风味/出餐方式按旧弹窗规则去重后补在后面
  const optionGroups: SpecOptionGroup[] = [];
  (dish.optionGroups || []).forEach((g) => {
    if (!g?.choices?.length) return;
    optionGroups.push({
      name: g.name,
      required: g.required !== false,
      choices: g.choices.map((c) => ({ label: c.label, extraPrice: Number(c.extraPrice) || 0 })),
      defaultLabel: g.choices[0].label,
    });
  });

  const hasFlavorGroup = (dish.optionGroups || []).some(
    (g) => g.name.includes('风味') || g.name.includes('口味'),
  );
  if (dish.flavorOptions?.length && !hasFlavorGroup) {
    optionGroups.push({
      name: '口味',
      required: false,
      choices: dish.flavorOptions.map((f) => ({ label: f, extraPrice: 0 })),
      defaultLabel: dish.flavor || dish.flavorOptions[0],
    });
  }

  if (dish.preparationSelectable) {
    optionGroups.push({
      name: '出餐方式',
      required: false,
      choices: [
        { label: '新鲜现制', extraPrice: 0 },
        { label: '快速预制', extraPrice: 0 },
      ],
      defaultLabel: dish.preparationMode === 'quick_prefab' ? '快速预制' : '新鲜现制',
    });
  }

  const hasSpicyGroup = (dish.optionGroups || []).some((g) => g.name.includes('辣'));
  if (dish.spicinessOptions?.length && !hasSpicyGroup) {
    optionGroups.push({
      name: '辣度',
      required: false,
      choices: dish.spicinessOptions.map((s) => ({ label: s, extraPrice: 0 })),
      defaultLabel: dish.spicinessLevel || dish.spicinessOptions[0],
    });
  }

  const slides = buildSlides(dish);

  return {
    dishId: dish.id,
    dishName: dish.name,
    description: dish.description || '',
    categoryName: (dish as any).categoryName || CATEGORY_TAXONOMY[dish.category]?.name || '现制美味',
    prepTime: dish.prepTime || '',
    badgeText: dish.badgeText || '',
    isSignature: Boolean(dish.isChefSpecial || dish.isPopular),

    slides,

    basePrice,
    origBase,
    channelDiscount,
    channelDiscountLabel,

    portions,
    ingredients,
    weights,
    optionGroups,
    remarks,

    coupons: opts.coupons || [],

    soldOut: Boolean((dish as ResolvedDish).storeSoldOut) || dish.available === false,
    soldOutReason: (dish as ResolvedDish).soldOutReason || dish.unavailableReason || '',
    stock: typeof (dish as ResolvedDish).storeStock === 'number' ? ((dish as ResolvedDish).storeStock as number) : null,

    outOfRange: Boolean(opts.outOfRange),
    deliveryRadiusKm: Number(opts.deliveryRadiusKm ?? 3),
    distanceKm: Number(opts.distanceKm ?? 0),

    showPortionSection: variants.length > 1,
    showIngredientSection: ingredients.length > 0,
    showWeightSection: weights.length > 0,
    showOptionSection: optionGroups.length > 0,
    showRemarkSection: remarks.length > 0,
    showCouponSection: (opts.coupons || []).length > 0,
  };
}

/** 券模板 → 卡片展示数据（供 DishSpecSheet 调用，避免把存储逻辑塞进模型） */
export function toSpecCoupons(
  templates: any[],
  ownedCouponIds: Set<string>,
  limit = 6,
): SpecCoupon[] {
  return (templates || [])
    .filter((c) => c && (c.status === 'active' || c.status === undefined))
    .slice(0, limit)
    .map((c) => {
      const { value, unit } = couponValueText(c);
      return {
        id: c.id,
        code: c.code || '',
        value,
        valueUnit: unit,
        title: c.title || '优惠券',
        subtitle: c.subtitle || c.timeSlotLabel || '',
        threshold: Number(c.minSpend) > 0 ? `满${c.minSpend}可用` : '无门槛',
        claimed: ownedCouponIds.has(c.id),
      };
    });
}
