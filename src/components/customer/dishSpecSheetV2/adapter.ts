/* 菜品规格详情 V2 —— 真实数据适配器
 *
 * 把线上 SpecSheetModel（buildSpecSheetModel 产物）折算成新 UI 的 DishConfig。
 * 铁律：缺失即隐藏、绝不回落到演示数据；价格口径与旧 DishDetailModal 一致。
 */
import type { SpecSheetModel, SpecCoupon } from '../dishSpecSheet/model';
import type { DishConfig, CouponItem, PromoActivity, TenantInfo } from './data';

export interface TenantContext {
  storeName?: string;
  tableNo?: string;
  pickupCode?: string;
}

/** 规格卡：优先短名（括号前），副标题用 subtitle，图走 imageUrl */
function portionLabel(raw: string): { label: string; shortLabel?: string } {
  const text = String(raw || '').trim();
  const m = text.match(/^(.+?)\s*[（(]\s*(.+?)\s*[)）]\s*$/);
  if (m) return { label: text, shortLabel: m[1].trim() };
  return { label: text };
}

export function buildDishConfig(model: SpecSheetModel, tenant: TenantContext = {}): DishConfig {
  const portions = model.portions.map((p, idx) => {
    const { label, shortLabel } = portionLabel(p.label);
    return {
      id: p.id || `portion-${idx}`,
      label,
      shortLabel,
      extra: Number(p.extra) || 0,
      subtitle: p.subtitle || '',
      image: p.imageUrl || '',
      ingredients: p.ingredients || [],
      ingredientCards: (p.ingredientCards || []).map((ing) => ({
        id: ing.id || '',
        name: ing.name || '配料',
        brand: ing.brand || '',
        image: ing.imageUrl || '',
        defaultQty: ing.qty || '',
      })),
      isQuickChip: idx === 0 || p.isDefault,
      disabled: Boolean(p.disabled),
    };
  });

  const specs = model.weights.map((w, idx) => ({
    key: w.id || `weight-${idx}`,
    name: w.name,
    min: w.min,
    max: w.max,
    step: w.step,
    defaultGrams: w.grams,
    initialGrams: w.grams,
    image: w.imageUrl || '',
    spiceMode: Boolean(w.spiceMode),
    zeroLabel: w.zeroLabel || '不加',
  }));

  const tenantInfo: TenantInfo | undefined = tenant.storeName
    ? {
        storeName: tenant.storeName,
        tableNo: tenant.tableNo || '',
        pickupCode: tenant.pickupCode || '',
      }
    : undefined;

  return {
    id: model.dishId,
    storeName: tenant.storeName || model.categoryName || '门店',
    prepTime: model.prepTime || '',
    badgeLabel: model.badgeText || (model.isSignature ? '招牌' : ''),
    title: model.dishName,
    description: model.description,
    descriptionSegments: model.descriptionSegments,
    /* 【可插拔区块】风味/工艺/溯源正文 */
    flavorTags: model.flavorTags,
    craftStandardNote: model.craftStandardNote,
    originSource: model.originSource,
    supplierName: model.supplierName,
    remarks: model.remarks,
    // 价格铁律：新 UI 的 basePrice 是「折后基准价」，需先扣渠道立减；
    // origBasePrice 是划线价。折扣 = 折后基准价 / 划线价，绝不含份量加价。
    basePrice: Math.max(0, Number((model.basePrice - model.channelDiscount).toFixed(2))),
    origBasePrice: model.origBase,
    slides: model.slides.map((s, idx) => ({
      src: s.src,
      caption: s.caption || (idx === 0 ? '主图' : '实拍'),
      counter: `${idx + 1}/${model.slides.length}`,
    })),
    ingredients: model.ingredients.map((ing, idx) => ({
      id: ing.id || `ing-${idx}`,
      name: ing.name,
      brand: ing.brand || '',
      image: ing.imageUrl || '',
      defaultQty: ing.qty || '',
    })),
    portions,
    specs,
    tenant: tenantInfo,
    soldOut: model.soldOut,
    soldOutReason: model.soldOutReason,
    outOfRange: model.outOfRange,
    deliveryRadiusKm: model.deliveryRadiusKm,
    distanceKm: model.distanceKm,
  };
}

/** 真实券模板 → 新 UI 券卡；折扣券用 valueUnit 区分 */
export function buildCoupons(coupons: SpecCoupon[]): CouponItem[] {
  return (coupons || []).map((c) => {
    const isDiscount = c.valueUnit === '折';
    const amount = Number(c.value) || 0;
    return {
      id: c.id,
      code: c.code || '',
      amount,
      amountLabel: isDiscount ? `${amount}折` : `¥${amount}`,
      threshold: Number(String(c.threshold).replace(/[^\d.]/g, '')) || 0,
      thresholdLabel: c.threshold,
      title: c.title,
      validity: c.subtitle || '下单可用',
    };
  });
}

/** 活动区：线上暂无独立活动模型，返回空数组让 UI 自行隐藏（绝不编造演示活动） */
export function buildActivities(): PromoActivity[] {
  return [];
}
