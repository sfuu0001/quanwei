import React from 'react';
import { Check, AlertCircle, ArrowRight, Info } from 'lucide-react';
import { DiningMode } from '../DiningModeSelector';

interface CartMinOrderBannerProps {
  diningMode: DiningMode;
  isEligible: boolean;
  minDeliveryAmount: number;
  discountAmount: number;
  netFood: number;
  amountNeeded: number;
  onGoToMenu?: () => void;
}

export const CartMinOrderBanner: React.FC<CartMinOrderBannerProps> = ({
  diningMode,
  isEligible,
  minDeliveryAmount,
  discountAmount,
  netFood,
  amountNeeded,
  onGoToMenu
}) => {
  if (diningMode === 'delivery') {
    if (isEligible) {
      return (
        <section
          className="bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] rounded-[3px] p-2.5 flex items-start gap-1.5 text-xs text-[var(--ipc-text)] transition duration-slow"
          data-purpose="minimum-order-threshold-status"
          id="minOrderBanner"
        >
          <div className="w-4 h-4 rounded-full bg-[var(--ipc-green)] text-white flex items-center justify-center shrink-0 mt-1">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="font-bold text-[var(--ipc-green)]" id="minBannerTitle">
              已满足外卖起送结算标准
            </p>
            <p className="text-[11px] text-[var(--ipc-muted)] leading-normal" id="minBannerDesc">
              商家设定外卖起送线为实付满 ¥{minDeliveryAmount.toFixed(2)}
              {discountAmount > 0 ? `（已剔除优惠 ¥${discountAmount.toFixed(2)}，当前菜品实付 ¥${netFood.toFixed(2)}）` : `（当前菜品实付 ¥${netFood.toFixed(2)}）`}。
            </p>
          </div>
        </section>
      );
    }

    return (
      <section
          className="bg-[var(--ipc-amber-bg)] border border-[var(--ipc-amber-border)] rounded-[3px] p-2.5 flex items-start justify-between gap-1.5 text-xs text-[var(--ipc-text)] transition duration-slow"
          data-purpose="minimum-order-threshold-status"
          id="minOrderBanner"
        >
          <div className="flex items-start gap-1 min-w-0">
            <div className="w-4 h-4 rounded-full bg-[var(--ipc-amber)] text-white flex items-center justify-center shrink-0 mt-1">
            <AlertCircle className="w-2.5 h-2.5 stroke-[3]" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="font-bold text-[var(--ipc-amber)]" id="minBannerTitle">
              未达到起送标准
            </p>
            <p className="text-[11px] text-[var(--ipc-muted)] leading-normal" id="minBannerDesc">
              外卖起送门槛实付满 ¥{minDeliveryAmount.toFixed(2)}，还差{' '}
              <span className="font-bold text-[var(--ipc-amber)] font-amount">
                ¥{amountNeeded.toFixed(2)}
              </span>
              ，快去加购吧！
            </p>
          </div>
        </div>

        {onGoToMenu && (
          <button
            type="button"
            onClick={onGoToMenu}
            className="shrink-0 px-2 py-1 bg-[var(--ipc-amber)] hover:opacity-90 text-white text-[11px] font-bold rounded-[3px] cursor-pointer flex items-center gap-1 active:scale-95 transition"
          >
            <span>凑单</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </section>
    );
  }

  return (
    <section
          className="bg-[var(--ipc-bg)] border border-[var(--ipc-border)] rounded-[3px] p-2.5 flex items-start gap-1.5 text-xs text-[var(--ipc-text)] transition duration-slow"
          data-purpose="minimum-order-threshold-status"
          id="minOrderBanner"
        >
          <div className="w-4 h-4 rounded-full bg-[var(--ipc-dark)] text-white flex items-center justify-center shrink-0 mt-1">
        <Info className="w-2.5 h-2.5 stroke-[3]" />
      </div>
      <div className="space-y-1">
        <p className="font-bold text-[var(--ipc-text)]" id="minBannerTitle">
          {diningMode === 'dine_in' ? '当前为堂食点单' : '当前为到车站自提'}
        </p>
        <p className="text-[11px] text-[var(--ipc-muted)] leading-normal" id="minBannerDesc">
          无配送起送门槛，即点即享车内现烤制作。
        </p>
      </div>
    </section>
  );
};
