import React, { useState } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { DiningMode } from '../DiningModeSelector';
import { getDeliverySettings } from '../../utils/deliverySettings';

interface CartPriceBreakdownCardProps {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  netFood: number;
  diningMode: DiningMode;
  appliedCoupon: string | null;
  freeDeliveryThreshold?: number;
  /** 满减活动减免（来自商家「营销中心」配置；未传则不影响原渲染） */
  activityDiscount?: number;
  /** 命中的满减活动名（小字标签） */
  activityLabel?: string;
  /** 优惠券真实抵扣 */
  couponDiscount?: number;
  /** 支付渠道立减 */
  paymentDiscount?: number;
  /** 命中的支付渠道规则名（小字标签） */
  paymentLabel?: string;
  /** VIP 权益立减 */
  vipDiscount?: number;
}

export const CartPriceBreakdownCard: React.FC<CartPriceBreakdownCardProps> = ({
  subtotal,
  deliveryFee,
  discount,
  netFood,
  diningMode,
  appliedCoupon,
  freeDeliveryThreshold = getDeliverySettings().freeDeliveryThreshold,
  activityDiscount,
  activityLabel,
  couponDiscount,
  paymentDiscount,
  paymentLabel,
  vipDiscount
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // 是否有任一优惠分项 > 0：有则拆成明细行，无则保持原有单行渲染（向后兼容未传新 props 的调用方）
  const hasDiscountBreakdown =
    (activityDiscount ?? 0) > 0 ||
    (couponDiscount ?? 0) > 0 ||
    (paymentDiscount ?? 0) > 0 ||
    (vipDiscount ?? 0) > 0;

  const deliveryLabel =
    diningMode === 'delivery'
      ? '餐车专送服务'
      : diningMode === 'dine_in'
      ? '堂食餐位及服务（免）'
      : '到车自提（免配送）';

  return (
    <section
      className="bg-[var(--ipc-surface)] border border-[var(--ipc-border)] rounded-[3px] text-xs overflow-hidden"
      data-purpose="cost-breakdown"
      id="costBreakdownSection"
    >
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="w-full p-2.5 flex items-center justify-between text-[var(--ipc-text)] font-semibold hover:bg-[var(--ipc-bg)] active:bg-[var(--ipc-bg)] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1.5 text-xs text-[var(--ipc-text)] font-bold">
          <Calculator className="w-3.5 h-3.5 text-[var(--ipc-muted)]" />
          <span>费用明细</span>
        </span>
        <div className="flex items-center gap-1.5 text-[var(--ipc-muted)] text-[11px] font-normal">
          <span>{isOpen ? '收起明细' : '查看明细'}</span>
          <ChevronDown
            id="breakdownArrow"
            className={`w-3.5 h-3.5 transform transition-transform duration-normal ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div
          id="breakdownDetails"
          className="px-2.5 pb-2.5 space-y-2 pt-2.5 border-t border-[var(--ipc-border)] animate-in fade-in duration-fast"
        >
          {/* Raw item subtotal */}
          <div className="flex items-center justify-between text-[var(--ipc-muted)]">
            <span>餐品原价小计</span>
            <span className="font-medium text-[var(--ipc-text)] font-amount">
              ¥<span id="breakdownSubtotal">{subtotal.toFixed(2)}</span>
            </span>
          </div>

          {/* Delivery Fee */}
          <div className="flex items-center justify-between text-[var(--ipc-muted)]">
            <span id="deliveryLabel" className="flex items-center gap-1">
              <span>{deliveryLabel}</span>
              {diningMode === 'delivery' && subtotal >= freeDeliveryThreshold && (
                <span className="text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] rounded-[3px] px-1.5 py-0.5 font-medium font-amount">
                  满 ¥{freeDeliveryThreshold} 免配
                </span>
              )}
            </span>
            <span className="font-medium text-[var(--ipc-text)] font-amount">
              ¥<span id="breakdownDeliveryFee">{deliveryFee.toFixed(2)}</span>
            </span>
          </div>

          {/* 优惠明细：任一优惠分项 > 0 时拆成明细行，否则保持原单行渲染（向后兼容） */}
          {hasDiscountBreakdown ? (
            <>
              {activityDiscount !== undefined && activityDiscount > 0 && (
                <div className="flex items-center justify-between text-[var(--ipc-green)]">
                  <span className="flex items-center gap-1">
                    满减活动
                    {activityLabel && (
                      <span className="text-[10px] text-[var(--ipc-muted)]">{activityLabel}</span>
                    )}
                  </span>
                  <span className="font-semibold font-amount">
                    -¥<span>{activityDiscount.toFixed(2)}</span>
                  </span>
                </div>
              )}
              {couponDiscount !== undefined && couponDiscount > 0 && (
                <div className="flex items-center justify-between text-[var(--ipc-green)]">
                  <span>优惠券</span>
                  <span className="font-semibold font-amount">
                    -¥<span>{couponDiscount.toFixed(2)}</span>
                  </span>
                </div>
              )}
              {paymentDiscount !== undefined && paymentDiscount > 0 && (
                <div className="flex items-center justify-between text-[var(--ipc-green)]">
                  <span className="flex items-center gap-1">
                    支付立减
                    {paymentLabel && (
                      <span className="text-[10px] text-[var(--ipc-muted)]">{paymentLabel}</span>
                    )}
                  </span>
                  <span className="font-semibold font-amount">
                    -¥<span>{paymentDiscount.toFixed(2)}</span>
                  </span>
                </div>
              )}
              {vipDiscount !== undefined && vipDiscount > 0 && (
                <div className="flex items-center justify-between text-[var(--ipc-green)]">
                  <span>VIP 权益</span>
                  <span className="font-semibold font-amount">
                    -¥<span>{vipDiscount.toFixed(2)}</span>
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[var(--ipc-green)] pt-2 border-t border-[var(--ipc-border)]">
                <span className="font-semibold">优惠合计</span>
                <span className="font-semibold font-amount">
                  -¥<span id="breakdownDiscount">{discount.toFixed(2)}</span>
                </span>
              </div>
            </>
          ) : (
            discount > 0 && (
              <div className="flex items-center justify-between text-[var(--ipc-green)]">
                <span className="flex items-center gap-1">
                  优惠券抵扣 [{appliedCoupon || 'UR-VIP5'}]
                </span>
                <span className="font-semibold font-amount">
                  -¥<span id="breakdownDiscount">{discount.toFixed(2)}</span>
                </span>
              </div>
            )
          )}

          {/* Real Food Subtotal */}
          <div className="flex items-center justify-between text-[var(--ipc-muted)] pt-2 border-t border-[var(--ipc-border)] text-[11px]">
            <span>剔除优惠后菜品实付</span>
            <span className="text-[var(--ipc-text)] font-medium font-amount">
              ¥<span id="breakdownNetFood">{netFood.toFixed(2)}</span>
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
