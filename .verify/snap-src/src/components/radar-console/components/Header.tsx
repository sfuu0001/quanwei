import React from 'react';
import { ChannelType } from '../types/radar';

interface HeaderProps {
  activeChannel: ChannelType;
  onSelectChannel: (channel: ChannelType) => void;
  onOpenSearchPalette: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onToggleFreeze: () => void;
  isFrozen: boolean;
  onOpenMobileView?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSearchPalette,
  onRefresh,
  isRefreshing,
  onToggleFreeze,
  isFrozen,
  onOpenMobileView,
}) => {
  return (
    <header className="sticky top-0 z-40 h-14 bg-[#ffffff] border-b border-[#e2e8f0]/85 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,0.95)] px-6 flex items-center justify-end">
      {/* Zone 3: Primary actions */}
      <div className="flex items-center gap-2.5">
        {onOpenMobileView && (
          <button
            onClick={onOpenMobileView}
            type="button"
            className="h-8 px-3 text-[12px] leading-none font-semibold glass-btn-primary rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="打开隔离的手机端设计界面"
          >
            <span className="material-symbols-outlined">smartphone</span>
            <span className="leading-none">手机端界面</span>
          </button>
        )}

        <button
          onClick={onOpenSearchPalette}
          type="button"
          className="h-8 px-3 text-[12px] leading-none font-medium glass-btn rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          title="快捷键 ⌘K 打开全局运单检索面板"
        >
          <span className="material-symbols-outlined text-[#006494]">search</span>
          <span className="leading-none">全局检索 · ⌘K</span>
        </button>

        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          type="button"
          className="h-8 px-3 text-[12px] leading-none font-medium glass-btn rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <span
            className={`material-symbols-outlined text-[#006494] ${
              isRefreshing ? 'animate-spin' : ''
            }`}
          >
            refresh
          </span>
          <span className="leading-none">同步数据</span>
        </button>

        <button
          onClick={onToggleFreeze}
          type="button"
          className={`h-8 px-3 text-[12px] leading-none font-semibold rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            isFrozen ? 'glass-btn-primary' : 'glass-btn-danger'
          }`}
        >
          <span className="material-symbols-outlined">
            {isFrozen ? 'lock_open' : 'lock'}
          </span>
          <span className="leading-none">{isFrozen ? '解除熔断' : '紧急熔断'}</span>
        </button>
      </div>
    </header>
  );
};
