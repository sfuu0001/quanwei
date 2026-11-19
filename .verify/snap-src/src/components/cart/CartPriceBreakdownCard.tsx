import React, { useState } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { DiningMode } from '../DiningModeSelector';

interface CartPriceBreakdownCardProps {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  netFood: number;
  diningMode: DiningMode;
  appliedCoupon: string | null;
  freeDeliveryThreshold?: number;
}

export const CartPriceBreakdownCard: React.FC<CartPriceBreakdownCardProps> = ({
  subtotal,
  deliveryFee,
  discount,
  netFood,
  diningMode,
  appliedCoupon,
  freeDeliveryThreshold = 50
}) => {
  const [isOpen, setIsOpen] = useState(false);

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

          {/* Voucher Deduction */}
          {discount > 0 && (
            <div className="flex items-center justify-between text-[var(--ipc-green)]">
              <span className="flex items-center gap-1">
                优惠券抵扣 [{appliedCoupon || 'UR-VIP5'}]
              </span>
              <span className="font-semibold font-amount">
                -¥<span id="breakdownDiscount">{discount.toFixed(2)}</span>
              </span>
            </div>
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
