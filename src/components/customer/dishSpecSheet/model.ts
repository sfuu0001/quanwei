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
import type { DishIngredientItem, DishItem, DiningMode, DishVariant } from '../../../types';
import type { ResolvedDish } from '../../../utils/dishStoreEngine';
import { CATEGORY_TAXONOMY } from '../../../data/categoryTaxonomy';
import { resolveIngredientImage, resolveToppingImage } from '../../../data/ingredientImageFallback';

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
  /**
   * 该份量独立配料卡（2026-11-28 份量配料变体）
   * = 菜品级配料 − 份量排除项 + 份量专属配料，qty 已合并 ingredientOverrides
   * 未配置独立变体时为空数组 → UI 回退菜品级配料 + index 对齐用量
   */
  ingredientCards?: SpecIngredient[];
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
  imageUrl?: string;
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
  /** 【简介富文本】片段序列，透传给规格页渲染 */
  descriptionSegments?: DishItem['descriptionSegments'];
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

  /** 【可插拔区块】风味/工艺/溯源正文（供规格页数据驱动区块渲染） */
  flavorTags: string[];
  craftStandardNote: string;
  originSource: string;
  supplierName: string;

  /** 各区块是否可渲染 */
  showPortionSection: boolean;
  showIngredientSection: boolean;
  showWeightSection: boolean;
  showOptionSection: boolean;
  showRemarkSection: boolean;
  showCouponSection: boolean;
}

const DEFAULT_REMARK_PRESETS = ['少放辣', '免葱花', '免香菜', '酱汁另装', '打包加厚'];

/** 语义上是「份量/规格」的选项组：老数据里很常见（商家把份量建成选项组而不是 variants） */
const PORTION_GROUP_RE = /(份量|规格|分量|大小|尺寸|portions?|sizes?)/i;

/** 把「小份（约250g面+3块牛腩）」拆成 名称 + 副标题 */
function splitPortionLabel(raw: string): { label: string; subtitle: string } {
  const text = String(raw || '').trim();
  const m = text.match(/^(.+?)\s*[（(]\s*(.+?)\s*[)）]\s*$/);
  if (m) return { label: m[1].trim(), subtitle: m[2].trim() };
  return { label: text, subtitle: '' };
}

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

/**
 * 份量独立配料卡（2026-11-28 份量配料变体）
 * = 菜品级配料（排除份量 excludedIngredientIds）+ 份量专属 extraIngredients
 * 基础配料 qty 走 ingredientOverrides 覆盖；专属配料用自己的 dosageGrams
 * 无排除且无专属时返回 undefined → UI 回退菜品级配料 + index 对齐
 */
function ingredientCardsForVariant(
  variant: DishVariant | undefined,
  baseIngredients: DishIngredientItem[],
): SpecIngredient[] | undefined {
  if (!variant) return undefined;
  const excluded = variant.excludedIngredientIds || [];
  const extras = variant.extraIngredients || [];
  if (excluded.length === 0 && extras.length === 0) return undefined;
  const cards: SpecIngredient[] = [];
  baseIngredients.forEach((ing, i) => {
    const id = ing.id || `ing-${i}`;
    if (excluded.includes(id)) return;
    cards.push({
      id,
      name: ing.name || '配料',
      brand: (ing.brand || '').split(/[／/]/)[0].trim(),
      qty: ingredientQtyFor(variant, id, String(ing.dosageGrams ?? '')),
      imageUrl: resolveIngredientImage(ing.name || '', ing.packagingPhotoUrl),
    });
  });
  extras.forEach((ing, i) => {
    cards.push({
      id: ing.id || `extra-${i}`,
      name: ing.name || '配料',
      brand: (ing.brand || '').split(/[／/]/)[0].trim(),
      qty: String(ing.dosageGrams ?? ''),
      imageUrl: resolveIngredientImage(ing.name || '', ing.packagingPhotoUrl),
    });
  });
  return cards;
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
    // 无专属图即空串 → UI 层显示空图片占位（不再拿菜品主图凑数）
    imageUrl: resolveIngredientImage(ing.name || '', ing.packagingPhotoUrl),
  }));

  const variants = (dish.variants || []).filter(Boolean);
  let portions: SpecPortion[] = variants.length
    ? variants.map((v, idx) => {
        const vOrig = Number(v.originalPrice ?? origBase) || origBase;
        // 份量独立配料变体：基础 − 排除 + 专属（qty 合并 override）
        const cards = ingredientCardsForVariant(v, dish.ingredients || []);
        return {
          id: v.id || `variant-${idx}`,
          label: v.name || `规格${idx + 1}`,
          extra: Number((Number(v.price) - basePrice).toFixed(2)),
          origExtra: Number((vOrig - origBase).toFixed(2)),
          subtitle: buildPortionSubtitle(v, ingredients),
          imageUrl: v.imageUrl || '',
          disabled: v.available === false,
          isDefault: Boolean(v.isDefault),
          ingredients: (dish.ingredients || []).map((ing, i) =>
            ingredientQtyFor(v, ing.id || `ing-${i}`, String(ing.dosageGrams ?? '')),
          ),
          ingredientCards: cards,
        };
      })
    : [];

  /**
   * 份量组的归一化（2026-11-28）
   * 老数据/部分门店把份量建成 optionGroups（组名「份量」，选项「小份（约250g面+3块牛腩）」），
   * 设计稿的份量卡才是正确呈现，因此这里把它折算成 portions：
   *  - 没有 variants（或只有 1 个）时，用该组填充份量区，并从选项组里摘除
   *  - 已有多个 variants 时，直接摘除该组，避免同一件事出现两次
   */
  const rawGroups = dish.optionGroups || [];
  const portionGroupIdx = rawGroups.findIndex((g) => g?.name && PORTION_GROUP_RE.test(g.name) && (g.choices?.length || 0) >= 2);
  if (portionGroupIdx >= 0 && portions.length <= 1) {
    const g = rawGroups[portionGroupIdx];
    portions = g.choices.map((c, idx) => {
      const { label, subtitle } = splitPortionLabel(c.label);
      return {
        id: `opt-${idx}-${label}`,
        label,
        extra: Number(c.extraPrice) || 0,
        origExtra: Number(c.extraPrice) || 0,
        subtitle,
        imageUrl: c.imageUrl || '',
        disabled: false,
        isDefault: idx === 0,
        ingredients: ingredients.map((i) => i.qty),
      };
    });
  }

  // 无规格时用单一隐式规格，保证「份量」区不出现空壳
  if (portions.length === 0) {
    portions.push({
      id: '__default__',
      label: '标准份',
      extra: 0,
      origExtra: 0,
      subtitle: '',
      imageUrl: '',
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
    imageUrl: resolveToppingImage(g.name || '', g.imageUrl),
    spiceMode: Boolean(g.spiceMode),
  }));

  const remarks: SpecRemark[] = (() => {
    const custom = (dish.remarkPresets || []).filter((x) => x && String(x).trim());
    const list = custom.length > 0 ? custom : DEFAULT_REMARK_PRESETS;
    return list.map((text) => ({ text, imageUrl: dish.remarkPresetImages?.[text] }));
  })();

  // 选项组：optionGroups 全量；风味/出餐方式按旧弹窗规则去重后补在后面
  const optionGroups: SpecOptionGroup[] = [];
  (dish.optionGroups || []).forEach((g, gi) => {
    if (!g?.choices?.length) return;
    // 已被折算成份量卡的组不再重复渲染
    if (gi === portionGroupIdx && portions.length > 1) return;
    optionGroups.push({
      name: g.name,
      required: g.required !== false,
      choices: g.choices.map((c) => ({ label: c.label, extraPrice: Number(c.extraPrice) || 0, imageUrl: c.imageUrl })),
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
    descriptionSegments: dish.descriptionSegments,
    /* 【可插拔区块】风味/工艺/溯源正文 */
    flavorTags: dish.flavorTags || [],
    craftStandardNote: dish.craftStandardNote || '',
    originSource: dish.originSource || '',
    supplierName: dish.supplierName || '',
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

    showPortionSection: portions.length > 1,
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
