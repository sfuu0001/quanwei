import React from 'react';
import { Ticket, Leaf, MessageSquare, ChevronRight } from 'lucide-react';

interface CartServiceCardProps {
  appliedCoupon: string | null;
  discountAmount: number;
  onOpenCouponModal: () => void;
  packagingPreference: 'eco' | 'standard';
  onPackagingChange: (pref: 'eco' | 'standard') => void;
  orderNotes: string;
  onOpenNotesModal: () => void;
}

export const CartServiceCard: React.FC<CartServiceCardProps> = ({
  appliedCoupon,
  discountAmount,
  onOpenCouponModal,
  packagingPreference,
  onPackagingChange,
  orderNotes,
  onOpenNotesModal
}) => {
  return (
    <section
      className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px] space-y-2"
      data-purpose="service-options"
    >
      {/* Row 1: Voucher & Discount */}
      <div className="flex items-center justify-between pb-2 border-b border-[var(--ipc-border)]">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-[3px] bg-[var(--ipc-green-bg)] text-[var(--ipc-green)] border border-[var(--ipc-green-border)] flex items-center justify-center">
            <Ticket className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-[var(--ipc-text)]">优惠抵扣</span>
        </div>
        <div className="flex items-center gap-2">
          {discountAmount > 0 ? (
            <span className="text-[11px] font-bold text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] rounded-[3px] px-2 py-0.5">
              {appliedCoupon ? `券码 [${appliedCoupon}] 立减 ¥${discountAmount.toFixed(2)}` : `VIP 专属立减 ¥${discountAmount.toFixed(2)}`}
            </span>
          ) : (
            <span className="text-xs text-[var(--ipc-faint)]">暂无优惠</span>
          )}
          <button
            type="button"
            onClick={onOpenCouponModal}
            className="text-xs text-[var(--ipc-muted)] hover:text-[var(--ipc-text)] font-medium px-2 py-1 rounded-[3px] border border-[var(--ipc-border-strong)] cursor-pointer active:scale-95 transition-colors bg-[var(--ipc-surface)]"
            id="editVoucherBtn"
          >
            {discountAmount > 0 ? '修改' : '选券'}
          </button>
        </div>
      </div>

      {/* Row 2: Eco & Packaging */}
      <div className="flex items-center justify-between pb-2 border-b border-[var(--ipc-border)]">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-[3px] bg-[var(--ipc-green-bg)] text-[var(--ipc-green)] border border-[var(--ipc-green-border)] flex items-center justify-center">
            <Leaf className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-[var(--ipc-text)]">环保与包装</span>
        </div>
        <div className="flex items-center gap-1" id="packageOptionsContainer">
          {/* Eco tag */}
          <button
            type="button"
            aria-label="环保甘蔗降解"
            title="环保甘蔗降解 (减碳+25g)"
            onClick={() => onPackagingChange('eco')}
            className={`pkg-tag flex items-center justify-center w-8 h-8 rounded-[3px] transition cursor-pointer active:scale-95 ${
              packagingPreference === 'eco'
                ? 'bg-[var(--ipc-green-bg)] border-[var(--ipc-green)]'
                : 'bg-[var(--ipc-bg)] border-[var(--ipc-border)]'
            }`}
          >
            <span className="text-base select-none">🌿</span>
          </button>
          {/* Standard tag */}
          <button
            type="button"
            aria-label="标准保温装"
            title="标准保温装 (锁温30分钟)"
            onClick={() => onPackagingChange('standard')}
            className={`pkg-tag flex items-center justify-center w-8 h-8 rounded-[3px] transition cursor-pointer active:scale-95 ${
              packagingPreference === 'standard'
                ? 'bg-[var(--ipc-bg)] border-[var(--ipc-dark)] font-bold'
                : 'bg-[var(--ipc-bg)] border-[var(--ipc-border)]'
            }`}
          >
            <span className="text-base select-none">📦</span>
          </button>
        </div>
      </div>

      {/* Row 3: Remarks */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-[3px] bg-[var(--ipc-bg)] text-[var(--ipc-muted)] border border-[var(--ipc-border)] flex items-center justify-center">
            <MessageSquare className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-semibold text-[var(--ipc-text)]">制作与口味备注</span>
        </div>
        <button
          type="button"
          onClick={onOpenNotesModal}
          className="flex items-center gap-0.5 text-xs text-[var(--ipc-muted)] hover:text-[var(--ipc-text)] font-medium cursor-pointer active:scale-95 transition-colors"
          id="addNoteBtn"
        >
          <span
            id="noteText"
            className={`max-w-[140px] truncate ${orderNotes.trim() ? 'text-[var(--ipc-text)] font-semibold' : 'text-[var(--ipc-faint)]'}`}
          >
            {orderNotes.trim() ? orderNotes : '添加备注'}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[var(--ipc-faint)]" />
        </button>
      </div>
    </section>
  );
};
