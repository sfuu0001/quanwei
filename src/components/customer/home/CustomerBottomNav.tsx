import React from 'react';
import { ClipboardList, MessageSquareText, User, UtensilsCrossed } from 'lucide-react';
import './homeEntry.css';
import type { NavTabType } from '../../BottomNavBar';

interface CustomerBottomNavProps {
  activeTab: NavTabType;
  onSelectTab: (tab: NavTabType) => void;
  /** 消息未读数（角标） */
  unreadMessagesCount?: number;
}

interface NavItemDef {
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  tabs: NavTabType[];
  target: NavTabType;
}

/**
 * 食客端全新底部导航栏（2026-11-29，对齐 stitch 首屏设计稿源码）。
 * 取代旧 BottomNavBar 在食客端的渲染：点餐 / 消息 / 工单 / 我的 四项，
 * active 态 = 顶部 2px 黑边 + 加粗。商家端/骑手端仍走旧 BottomNavBar 不受影响。
 */
const NAV_ITEMS: NavItemDef[] = [
  { label: '点餐', Icon: UtensilsCrossed, tabs: ['landing', 'home', 'menu', 'coupons', 'cart', 'checkout', 'vip', 'scan'], target: 'home' },
  { label: '消息', Icon: MessageSquareText, tabs: ['order_messages'], target: 'order_messages' },
  { label: '工单', Icon: ClipboardList, tabs: ['orders', 'tracking'], target: 'orders' },
  { label: '我的', Icon: User, tabs: ['profile'], target: 'profile' }
];

export const CustomerBottomNav: React.FC<CustomerBottomNavProps> = ({ activeTab, onSelectTab, unreadMessagesCount = 0 }) => {
  return (
    <nav className="obs-home-entry obs-enter obs-delay-3 mt-auto w-full bg-obs-bg border-t border-obs-border px-3 py-1.5 flex items-center justify-around shrink-0 z-40">
      {NAV_ITEMS.map(({ label, Icon, tabs, target }) => {
        const isActive = tabs.includes(activeTab);
        return (
          <button
            key={label}
            type="button"
            onClick={() => onSelectTab(target)}
            className={`nav-tab relative flex flex-col items-center gap-0.5 px-3 py-1 cursor-pointer ${isActive ? 'text-obs-ink border-t-2 border-obs-ink -mt-1.5 pt-2' : 'text-obs-muted hover:text-obs-ink'}`}
          >
            <span className="relative">
              <Icon className="w-5 h-5" aria-hidden />
              {label === '消息' && unreadMessagesCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#FF3B30] text-white text-[9px] font-sans font-bold flex items-center justify-center leading-none">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </span>
            <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
