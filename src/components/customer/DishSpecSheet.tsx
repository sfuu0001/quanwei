import { useEffect, useMemo, useRef } from 'react';
import type { DishItem, DishVariant, DiningMode } from '../../types';
import { buildSpecSheetModel, toSpecCoupons, type SpecCoupon, type StoreDish } from './dishSpecSheet/model';
import { renderSheetHtml } from './dishSpecSheet/render';
import { useDishSpecSheetEngine, type SpecSheetActions } from './dishSpecSheet/engine';
import { getMerchantCoupons, getUserCouponRecords, claimCouponByCode } from '../../utils/couponEngine';
import './dishSpecSheet/sheet.css';

interface DishSpecSheetProps {
  /** 触发本界面的菜品；为 null 时不渲染 */
  dish: StoreDish | null;
  /** 就餐方式：决定渠道立减 */
  diningMode?: DiningMode;
  onClose: () => void;
  /** 加入购物车（与旧 DishDetailModal 同签名） */
  onAddToCart?: (
    dish: DishItem,
    quantity: number,
    selectedOptions: Record<string, string>,
    totalPrice: number,
    selectedVariant?: DishVariant,
  ) => void;
  /** 超出配送范围 */
  isOutOfRange?: boolean;
  deliveryRadiusKm?: number;
  currentDistanceKm?: number;
  onSwitchToPickup?: () => void;
  /** 菜品专属二维码 */
  onOpenQr?: () => void;
  /** 轻提示（领券结果等） */
  onToast?: (title: string, desc?: string) => void;
}

/**
 * 菜品规格选择界面（全新设计稿 + 业务接线）
 *
 * 2026-11-28 接线说明：
 *  - 数据来源 dish（含 variants / ingredients / weightGroups / optionGroups / remarkPresets）
 *  - 价格口径与旧 DishDetailModal 完全一致：基准价 ± 规格加价 − 渠道立减 + 选项加价
 *  - 缺失即隐藏：没配的区块不渲染，绝不回落到演示数据
 *  - 交互状态由引擎持有，加购时回调 onAddToCart（多选时逐规格各加一行）
 */
export function DishSpecSheet({
  dish,
  diningMode = 'delivery',
  onClose,
  onAddToCart,
  isOutOfRange = false,
  deliveryRadiusKm = 3,
  currentDistanceKm = 0,
  onSwitchToPickup,
  onOpenQr,
  onToast,
}: DishSpecSheetProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const open = Boolean(dish);

  // 优惠券：商家在售且未过期的券模板 + 当前用户已领记录
  const coupons = useMemo<SpecCoupon[]>(() => {
    if (!dish) return [];
    try {
      const owned = new Set(getUserCouponRecords().map((r) => r.couponId));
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

  const html = useMemo(() => (model ? renderSheetHtml(model) : ''), [model]);

  const actions = useMemo<SpecSheetActions>(() => {
    return {
      onOpenQr,
      onSwitchToPickup,
      onAddToCart: (payload) => {
        if (!dish || !onAddToCart) return;
        payload.lines.forEach((line) => {
          const variant = dish.variants?.find((v) => v.id === line.portionId);
          onAddToCart(dish, payload.qty, line.options, line.total, variant);
        });
      },
      onClaimCoupon: (code) => {
        try {
          const res = claimCouponByCode(code);
          return { success: res.success, message: res.message };
        } catch (err) {
          return { success: false, message: '领券失败，请稍后重试' };
        }
      },
      onToast,
    };
  }, [dish, onAddToCart, onOpenQr, onSwitchToPickup, onToast]);

  useDishSpecSheetEngine(open, model, actions, html);

  // 头部关闭按钮与 Esc
  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;

    const closeBtn = host.querySelector<HTMLElement>('[aria-label="关闭详情"]');
    const handleClose = () => onClose();
    closeBtn?.addEventListener('click', handleClose);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      closeBtn?.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  // 打开时锁住背后页面滚动
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!dish || !model) return null;

  return (
    <div
      className="dish-spec-sheet customer-font-scope fixed inset-0 z-[120] bg-white overflow-y-auto no-scrollbar overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="菜品详情与规格"
    >
      {/* 数据装配后的 DOM；key 保证换菜品时整块重挂，交互状态回到初始 */}
      <div key={dish.id} ref={hostRef} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

export default DishSpecSheet;
