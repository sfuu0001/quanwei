import React from 'react';
import { ArrowLeft, Trash2, Bike, Utensils, ShoppingBag } from 'lucide-react';
import { DiningMode } from '../DiningModeSelector';

interface CartHeaderSectionProps {
  itemCount: number;
  diningMode: DiningMode;
  onDiningModeChange: (mode: DiningMode) => void;
  onClearClick: () => void;
  onBack: () => void;
  truckName?: string;
}

export const CartHeaderSection: React.FC<CartHeaderSectionProps> = ({
  itemCount,
  diningMode,
  onDiningModeChange,
  onClearClick,
  onBack,
  truckName = '黑曜石 01 号车'
}) => {
  return (
    <header className="sticky top-0 z-30 pt-2 pb-1.5" data-purpose="top-navigation">
      <div className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px]">
        {/* Title, count and clear action */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回"
            title="返回"
            data-purpose="back-button"
            id="cartBackBtn"
            className="shrink-0 w-7 h-7 flex items-center justify-center rounded-[3px] border border-[var(--ipc-border-strong)] bg-[var(--ipc-surface)] text-[var(--ipc-muted)] hover:text-[var(--ipc-dark)] hover:border-[var(--ipc-dark)] transition cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1">
            <h1 className="text-lg font-bold tracking-tight text-[var(--ipc-text)]">餐车选购清单</h1>
            <span
              id="headerItemCountBadge"
              className="bg-[var(--ipc-bg)] text-[var(--ipc-muted)] text-xs px-2 py-0.5 rounded-[3px] font-medium border border-[var(--ipc-border)]"
            >
              {itemCount} 件餐品
            </span>
          </div>
          <button
            type="button"
            onClick={onClearClick}
            className="flex items-center gap-1 text-xs text-[var(--ipc-muted)] hover:text-[var(--ipc-red)] px-2 py-1 rounded-[3px] border border-[var(--ipc-border)] transition cursor-pointer active:scale-95"
            data-purpose="clear-button"
            id="clearCartBtn"
          >
            <Trash2 className="w-3.5 h-3.5 text-[var(--ipc-muted)]" />
            <span>清空</span>
          </button>
        </div>

        {/* Food Truck Live Status & Fulfillment Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5">
          {/* Status indicator */}
          <div className="flex items-center gap-1 text-xs text-[var(--ipc-muted)] font-medium">
            <span className="w-2 h-2 rounded-full bg-[var(--ipc-green)] animate-pulse shrink-0" />
            <span className="truncate max-w-[150px] sm:max-w-none">
              {truckName} · 实时制作配送
            </span>
          </div>

          {/* Segmented Control Fulfillment Toggle */}
          <nav
            aria-label="履约模式选择"
            className="inline-flex bg-[var(--ipc-bg)] p-0.5 rounded-[3px] border border-[var(--ipc-border)]"
            data-purpose="fulfillment-mode"
          >
            <button
              type="button"
              id="modeDelivery"
              onClick={() => onDiningModeChange('delivery')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-[3px] transition duration-normal flex items-center gap-1 cursor-pointer ${
                diningMode === 'delivery'
                  ? 'bg-[var(--ipc-dark)] text-white'
                  : 'text-[var(--ipc-muted)] hover:text-[var(--ipc-text)]'
              }`}
            >
              <Bike className={`w-3 h-3 ${diningMode === 'delivery' ? 'text-[var(--ipc-green)]' : ''}`} />
              <span>外卖</span>
            </button>

            <button
              type="button"
              id="modeDineIn"
              onClick={() => onDiningModeChange('dine_in')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-[3px] transition duration-normal flex items-center gap-1 cursor-pointer ${
                diningMode === 'dine_in'
                  ? 'bg-[var(--ipc-dark)] text-white'
                  : 'text-[var(--ipc-muted)] hover:text-[var(--ipc-text)]'
              }`}
            >
              <Utensils className={`w-3 h-3 ${diningMode === 'dine_in' ? 'text-[var(--ipc-amber)]' : ''}`} />
              <span>堂食</span>
            </button>

            <button
              type="button"
              id="modePickup"
              onClick={() => onDiningModeChange('pickup')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-[3px] transition duration-normal flex items-center gap-1 cursor-pointer ${
                diningMode === 'pickup'
                  ? 'bg-[var(--ipc-dark)] text-white'
                  : 'text-[var(--ipc-muted)] hover:text-[var(--ipc-text)]'
              }`}
            >
              <ShoppingBag className={`w-3 h-3 ${diningMode === 'pickup' ? 'text-[var(--ipc-green)]' : ''}`} />
              <span>自提</span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
};
