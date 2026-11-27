import { useEffect, useMemo } from 'react';
import type { DishItem, DishVariant, DiningMode } from '../../../types';
import type { ResolvedDish } from '../../../utils/dishStoreEngine';
import {
  buildSpecSheetModel,
  toSpecCoupons,
  type StoreDish,
  type SpecCoupon,
} from '../dishSpecSheet/model';
import {
  getMerchantCoupons,
  getUserCouponRecords,
  claimCouponByCode,
} from '../../../utils/couponEngine';
import { buildDishConfig, buildCoupons, buildActivities } from './adapter';
import NativeSheet, { type NativeAddLine } from './NativeSheet';
import type { TenantInfo } from './data';
import './v2.css';

export interface DishSpecSheetV2Props {
  dish: StoreDish | null;
  diningMode?: DiningMode;
  onClose: () => void;
  /** 与旧弹窗同签名：每个份量一行 */
  onAddToCart?: (
    dish: DishItem,
    quantity: number,
    selectedOptions: Record<string, string>,
    totalPrice: number,
    selectedVariant?: DishVariant,
  ) => void;
  isOutOfRange?: boolean;
  deliveryRadiusKm?: number;
  currentDistanceKm?: number;
  onOpenQr?: () => void;
  onToast?: (title: string, desc?: string) => void;
  /** 门店名（默认取餐车名） */
  storeName?: string;
}

/**
 * 菜品规格详情 V2（AI Studio 全新原生 React 实现）
 *
 * 数据链路与旧 DishSpecSheet 完全一致（buildSpecSheetModel），
 * 仅 UI 换成新源码组件；回滚请把 App.tsx 的 USE_NEW_DISH_SPEC_SHEET 置 false。
 */
export function DishSpecSheetV2({
  dish,
  diningMode = 'delivery',
  onClose,
  onAddToCart,
  isOutOfRange = false,
  deliveryRadiusKm = 3,
  currentDistanceKm = 0,
  onOpenQr,
  onToast,
  storeName,
}: DishSpecSheetV2Props) {
  const open = Boolean(dish);

  const coupons = useMemo<SpecCoupon[]>(() => {
    if (!dish) return [];
    try {
      const owned = new Set<string>(getUserCouponRecords().map((r) => String(r.couponId)));
      return toSpecCoupons(getMerchantCoupons(), owned);
    } catch {
      return [];
    }
  }, [dish, open]);

  const model = useMemo(
    () =>
      dish
        ? buildSpecSheetModel(dish, {
            diningMode,
            coupons,
            outOfRange: isOutOfRange,
            deliveryRadiusKm,
            distanceKm: currentDistanceKm,
          })
        : null,
    [dish, diningMode, coupons, isOutOfRange, deliveryRadiusKm, currentDistanceKm],
  );

  const dishConfig = useMemo(() => {
    if (!model) return null;
    const tenant: TenantInfo | undefined = storeName
      ? { storeName, tableNo: '', pickupCode: '' }
      : undefined;
    return buildDishConfig(model, tenant);
  }, [model, storeName]);

  const uiCoupons = useMemo(() => buildCoupons(coupons), [coupons]);
  const activities = useMemo(() => buildActivities(), []);

  // 打开时锁住背后页面滚动
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!dish || !model || !dishConfig) return null;

  const handleAddToCart = (lines: NativeAddLine[]) => {
    if (!onAddToCart) return;
    lines.forEach((line) => {
      // 佐料克重拼进 selectedOptions（与旧弹窗可读文案一致）
      const selectedOptions: Record<string, string> = {};
      dishConfig.specs.forEach((s) => {
        const grams = line.specs[s.key] ?? 0;
        selectedOptions[s.name] = grams > 0 ? `${s.name}${grams}g` : `不加${s.name}`;
      });
      const variant = dish.variants?.find((v) => v.id === line.portionId);
      onAddToCart(dish, line.qty, selectedOptions, line.total, variant);
    });
  };

  const handleClaimCoupon = (id: string): boolean => {
    const target = coupons.find((c) => c.id === id);
    if (!target?.code) return false;
    try {
      const res = claimCouponByCode(target.code);
      if (!res.success) onToast?.('领券失败', res.message);
      return res.success;
    } catch {
      onToast?.('领券失败', '请稍后重试');
      return false;
    }
  };

  return (
    <div className="dish-spec-sheet-v2 customer-font-scope fixed inset-0 z-[120] bg-white overflow-y-auto no-scrollbar overscroll-contain">
      <NativeSheet
        key={dish.id}
        dishConfig={dishConfig}
        coupons={uiCoupons}
        activities={activities}
        tenant={dishConfig.tenant}
        onClose={onClose}
        onAddToCart={handleAddToCart}
        onOpenQr={onOpenQr}
        onClaimCoupon={handleClaimCoupon}
        onToast={onToast}
      />
    </div>
  );
}

export default DishSpecSheetV2;
