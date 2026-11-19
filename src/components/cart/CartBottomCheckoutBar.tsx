import React from 'react';
import { ArrowRight, Zap, ShieldCheck } from 'lucide-react';

interface CartBottomCheckoutBarProps {
  grandTotal: number;
  itemCount: number;
  isEligible: boolean;
  onProceedToCheckout: () => void;
  onOpenCashierPayment?: () => void;
}

export const CartBottomCheckoutBar: React.FC<CartBottomCheckoutBarProps> = ({
  grandTotal,
  itemCount,
  isEligible,
  onProceedToCheckout,
  onOpenCashierPayment
}) => {
  const isDisabled = itemCount === 0 || !isEligible;

  return (
    /* 贴底动作条：bottom 读「底栏实测高度」变量 —— 永不与系统主导航栏互相遮挡
       （原实现 bottom-0 与 BottomNavBar 同在视口底部且同为 z-40，被导航栏盖住）
       z-30 < 底栏 z-40：万一极端窄屏两者相邻，也保证导航栏在上、动作条可完整点按 */
    <footer
      className="fixed left-0 right-0 z-30 flex justify-center bg-[var(--ipc-surface)] border-t border-[var(--ipc-border)] pb-safe"
      style={{ bottom: 'var(--ur-bottom-nav-h, 0px)' }}
      data-purpose="checkout-bar"
    >
      <div className="w-full max-w-5xl px-2 py-2 min-h-[56px] flex items-center justify-between gap-2">
        {/* Price Summary on the Left */}
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1">
            <span className="text-xs font-bold text-[var(--ipc-text)]">实付总额</span>
            <span className="text-xl font-extrabold tracking-tight text-[var(--ipc-text)] font-amount">
              ¥<span id="bottomTotalAmount">{grandTotal.toFixed(2)}</span>
            </span>
          </div>
          <span className="text-[10px] text-[var(--ipc-faint)]">
            已含全部税费、包装费及配送费
          </span>
        </div>

        {/* Checkout Action Button on the Right */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenCashierPayment && (
            <button
              type="button"
              disabled={isDisabled}
              onClick={onOpenCashierPayment}
              className={`p-2 rounded-[3px] border border-[var(--ipc-border-strong)] text-[var(--ipc-text)] hover:bg-[var(--ipc-bg)] text-xs font-bold transition cursor-pointer active:scale-95 flex items-center justify-center ${
                isDisabled ? 'opacity-40 pointer-events-none' : ''
              }`}
              title="直通安全收银台"
            >
              <Zap className="w-4 h-4 text-[var(--ipc-amber)]" />
            </button>
          )}

          <button
            type="button"
            disabled={isDisabled}
            onClick={onProceedToCheckout}
            className={`bg-[var(--ipc-dark)] hover:bg-black active:scale-[0.98] text-white py-2.5 px-3 rounded-[3px] font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
              isDisabled ? 'opacity-40 pointer-events-none' : ''
            }`}
            data-purpose="confirm-order-action"
            id="checkoutBtn"
          >
            <span className="truncate">前往结算</span>
            <span className="font-bold font-amount">
              ¥<span id="btnPriceAmount">{grandTotal.toFixed(2)}</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-white/60" />
          </button>
        </div>
      </div>
    </footer>
  );
};
