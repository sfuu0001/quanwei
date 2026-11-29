import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bike,
  Utensils,
  ChevronDown,
  Check,
  MessageSquare,
  Search,
  LayoutGrid,
  List,
  Star,
  SlidersHorizontal,
  ShoppingBag,
  Ticket,
  ClipboardList,
  User,
  Compass,
  X
} from 'lucide-react';
import { DiningMode } from './DiningModeSelector';
import { getTruckBusinessStatus } from '../utils/businessStatusEngine';
import type { UserRole } from './RoleSwitcherDropdown';
import { DeliveryRangeEvaluation } from '../utils/truckLocationEngine';
import { ViewMode, DishItem } from '../types';
import { motion, AnimatePresence } from 'motion/react';

export interface HeaderRouteConfig {
  title: string;
  badge?: string;
  backText?: string;
  statusText?: string;
  statusDotColor?: string;
  icon?: React.ReactNode;
}

export const getRouteConfig = (tab?: string, previousTab?: string, isVIP?: boolean): HeaderRouteConfig | null => {
  if (!tab || tab === 'home') return null;

  const getBackLabel = () => {
    if (previousTab === 'cart') return '返回选购清单';
    if (previousTab === 'orders') return '返回订单记录';
    if (previousTab === 'profile') return '返回会员中心';
    if (previousTab === 'tracking') return '返回配送轨迹';
    if (previousTab === 'coupons') return '返回优惠券包';
    if (previousTab === 'checkout') return '返回结算确认';
    return '返回点餐';
  };

  const dynamicBackText = getBackLabel();

  switch (tab) {
    case 'cart':
      return {
        title: '餐车选购清单',
        badge: 'CART',
        backText: dynamicBackText,
        statusText: '黑曜石 01 号车 · 实时制作',
        statusDotColor: 'bg-black',
        icon: <ShoppingBag className="w-5 h-5 text-[#37352F]" />
      };
    case 'coupons':
      return {
        title: '我的优惠券包',
        badge: 'VOUCHERS',
        backText: previousTab === 'profile' ? '返回会员中心' : dynamicBackText,
        statusText: '智能自动抵扣已开启',
        statusDotColor: 'bg-black',
        icon: <Ticket className="w-5 h-5 text-[#c26d00]" />
      };
    case 'checkout':
      return {
        title: '确认结算下单',
        badge: 'CHECKOUT',
        backText: previousTab === 'cart' ? '返回选购清单' : dynamicBackText,
        statusText: '黑曜石 01 号餐车 · 现制直达',
        statusDotColor: 'bg-black',
        icon: <ShoppingBag className="w-5 h-5 text-[#37352F]" />
      };
    case 'orders':
      return {
        title: '全渠道订单记录',
        badge: 'ORDERS',
        backText: dynamicBackText,
        statusText: '实时订单自动同步',
        statusDotColor: 'bg-black',
        icon: <ClipboardList className="w-5 h-5 text-black" />
      };
    case 'profile':
      return {
        title: '个人与会员中心',
        badge: isVIP ? 'VIP ELITE' : 'MEMBER',
        backText: dynamicBackText,
        statusText: isVIP ? '黑曜石尊享特权生效中' : '尊享会员权益',
        statusDotColor: isVIP ? 'bg-[#c99b3a]' : 'bg-[#A8A6A1]',
        icon: <User className="w-5 h-5 text-[#c26d00]" />
      };
    case 'tracking':
      return {
        title: '实时配送轨迹追踪',
        badge: 'GPS RADAR',
        backText: previousTab === 'orders' ? '返回订单记录' : dynamicBackText,
        statusText: 'GPS 专送实时定位中',
        statusDotColor: 'bg-[#1c5598]',
        icon: <Compass className="w-5 h-5 text-[#1c5598]" />
      };
    default:
      return {
        title: '详情页面',
        backText: '返回点餐'
      };
  }
};

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenRadar: () => void;
  onOpenVIP: () => void;
  isVIPActive: boolean;
  diningMode: DiningMode;
  onDiningModeChange: (mode: DiningMode) => void;
  /** 【2026-11-29 模式切换统一走入口页】下拉选完模式后跳转入口页首屏 */
  onGoLanding?: () => void;
  deliveryAddress: string;
  onChangeAddress: () => void;
  currentRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  pendingOrdersCount?: number;
  activeNavTab?: string;
  previousNavTab?: string;
  onBackToMenu?: () => void;
  customRouteConfig?: HeaderRouteConfig;
  onOpenCloudbaseModal?: () => void;
  onOpenMessageForm?: () => void;
  isCloudbaseConnected?: boolean;
  deliveryEvaluation?: DeliveryRangeEvaluation;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  currentTable?: string;
  onSwitchTable?: () => void;
  activeOrderNo?: string;
  onOpenFilterModal?: () => void;
  onlyDiscountFilter?: boolean;
  onToggleDiscountFilter?: () => void;
  onNavigateToPlatformMatrix?: () => void;
  onOpenAuthGate?: (role: 'merchant' | 'rider') => void;
  truckSpotName?: string;
  onOpenPickupDetail?: () => void;
  /** 【2026-11-18 多店】当前门店与可切换门店列表；不传则不显示切换器 */
  currentTruckId?: string;
  currentTruckName?: string;
  truckOptions?: { id: string; name: string; address?: string }[];
  onChangeTruck?: (truckId: string) => void;
  allDishes?: DishItem[];
  dishQuantitiesInCart?: Record<string, number>;
  onSelectDish?: (dish: DishItem) => void;
  onQuickAdd?: (dish: DishItem, e: React.MouseEvent) => void;
  onAnchorToDish?: (dish: DishItem) => void;
  onAnchorToCategory?: (categoryKey: string) => void;
  activeFilterCount?: number;
  unreadMessagesCount?: number;
  activeCategoryName?: string;
}

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  onOpenCart,
  onOpenRadar,
  onOpenVIP,
  isVIPActive,
  diningMode,
  onDiningModeChange,
  onGoLanding,
  deliveryAddress,
  onChangeAddress,
  activeNavTab = 'home',
  onOpenMessageForm,
  unreadMessagesCount,
  searchQuery,
  onSearchChange,
  viewMode = 'list',
  onViewModeChange,
  currentTable,
  onSwitchTable,
  activeOrderNo,
  onOpenFilterModal,
  onlyDiscountFilter,
  onToggleDiscountFilter,
  deliveryEvaluation,
  truckSpotName = '黑曜石01车 · 北座中庭',
  onOpenPickupDetail,
  currentTruckId,
  currentTruckName,
  truckOptions,
  onChangeTruck,
  allDishes = [],
  dishQuantitiesInCart = {},
  onSelectDish,
  onQuickAdd,
  onAnchorToDish,
  onAnchorToCategory,
  activeFilterCount = 0,
  activeCategoryName
}) => {
  const filteredDishes = useMemo(() => {
    if (!allDishes || allDishes.length === 0) return [];
    const q = (searchQuery || '').trim().toLowerCase();
    if (!q) return allDishes;
    return allDishes.filter((dish) => {
      const matchName = dish.name.toLowerCase().includes(q);
      const matchDesc = dish.description?.toLowerCase().includes(q);
      const matchTag = dish.badgeText?.toLowerCase().includes(q) || dish.typeTag?.toLowerCase().includes(q);
      const matchSub = dish.subCategory?.toLowerCase().includes(q);
      const matchIngredients = dish.ingredients?.some((ing) => (typeof ing === 'string' ? ing : ing.name)?.toLowerCase().includes(q));
      return matchName || matchDesc || matchTag || matchSub || matchIngredients;
    });
  }, [allDishes, searchQuery]);

  // 【2026-11-18 多店】门店切换器开合状态 + 点击外部收起
  const [truckSwitcherOpen, setTruckSwitcherOpen] = useState(false);
  const truckSwitcherRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!truckSwitcherOpen) return;
    const handleDocMouseDown = (e: MouseEvent) => {
      if (truckSwitcherRef.current && !truckSwitcherRef.current.contains(e.target as Node)) {
        setTruckSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => document.removeEventListener('mousedown', handleDocMouseDown);
  }, [truckSwitcherOpen]);

  const displayAddress =
    diningMode === 'delivery'
      ? `外送 · ${deliveryAddress || '静安大悦城商务座 1204室'}`
      : diningMode === 'dine_in'
      ? (currentTable ? `堂食 · ${currentTable}` : '堂食 · 请选座开台')
      : `自提 · ${truckSpotName || '黑曜石01车 · 北座中庭'}`;

  const handleTopAddressClick = () => {
    if (diningMode === 'delivery') {
      onChangeAddress();
    } else if (diningMode === 'dine_in') {
      if (onSwitchTable) onSwitchTable();
      else onChangeAddress();
    } else {
      if (onOpenPickupDetail) onOpenPickupDetail();
      else if (onSwitchTable) onSwitchTable();
      else onChangeAddress();
    }
  };

  /* 【2026-11-20】商家渠道开关联动：被关闭的入口从选择器中**整体移除**。
     监听营业状态事件（本地渠道开关与跨设备广播都会派发），事件驱动重渲染。
     注意：模式自动降级在 App.tsx 的静默监听里做，这里只负责"少画按钮"。 */
  const [modeStatusTick, setModeStatusTick] = useState(0);
  useEffect(() => {
    const refresh = () => setModeStatusTick((t) => t + 1);
    window.addEventListener('obsidian_business_status_changed', refresh);
    window.addEventListener('obsidian_truck_config_changed', refresh);
    return () => {
      window.removeEventListener('obsidian_business_status_changed', refresh);
      window.removeEventListener('obsidian_truck_config_changed', refresh);
    };
  }, []);

  const diningModeItems = useMemo(() => {
    const all = [
      { mode: 'delivery' as DiningMode, label: '外卖', icon: Bike, title: '外卖专送 · 极速直送', activeBg: 'bg-[#0092D6]' },
      { mode: 'dine_in' as DiningMode, label: '堂食', icon: Utensils, title: '堂食就餐 · 扫码入座', activeBg: 'bg-[#c26d00]' },
      { mode: 'pickup' as DiningMode, label: '自提', icon: ShoppingBag, title: '餐车自提 · 免配送费', activeBg: 'bg-[#2b593f]' },
    ];
    const status = getTruckBusinessStatus();
    const isClosed = (m: DiningMode) =>
      m === 'delivery' ? status.deliveryOpen === false
      : m === 'dine_in' ? status.dineInOpen === false
      : status.pickupOpen === false;
    const visible = all.filter((i) => !isClosed(i.mode));
    return visible.length > 0 ? visible : all; // 三个全关 → 兜底全保留（App 侧保持原模式）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeStatusTick]);

  /* 【2026-11-29 下拉式模式选择器】当前模式元数据 + 下拉开合状态 */
  const currentModeMeta = useMemo(
    () => diningModeItems.find((i) => i.mode === diningMode) || diningModeItems[0],
    [diningModeItems, diningMode]
  );
  const [modeDropdownOpen, setModeDropdownOpen] = useState(false);
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (modeDropdownRef.current && !modeDropdownRef.current.contains(e.target as Node)) {
        setModeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl supports-[backdrop-filter]:bg-white/75 border-b border-black/[0.08] select-none w-full shadow-[0_1px_0_0_rgba(255,255,255,0.8)_inset,0_4px_16px_-4px_rgba(0,0,0,0.05)] transition-all">
      {/* Row 1: Consolidated Status & Service Mode Line (Ultra-compact 40px) */}
      <div className="pl-2 pr-2 sm:pr-3 py-1.5 h-[53px] flex items-center justify-between gap-1.5 flex-nowrap min-w-0 bg-transparent">
        {/* Left: Mode Selector + Compact Address Pill */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
          {/* 【2026-11-29 下拉式模式选择器】触发条只显示当前模式；点开下拉选其它端。
              商家关闭的端不在下拉中显示（diningModeItems 已过滤）。
              选择后统一跳转入口页首屏（onGoLanding），模式切换确认统一在入口页完成。 */}
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.38, delay: 0.04, ease: [0.18, 0.9, 0.28, 1] }}
            className="relative shrink-0 select-none"
            ref={modeDropdownRef}
          >
            <button
              type="button"
              onClick={() => setModeDropdownOpen((o) => !o)}
              className={`relative flex items-center gap-1 px-[11px] py-[3px] rounded-[8px] border border-black/[0.08] font-medium cursor-pointer transition-colors duration-fast whitespace-nowrap ${
                modeDropdownOpen ? 'text-white font-bold' : 'text-[#111] hover:bg-white/90'
              } ${currentModeMeta.activeBg}`}
              title={`当前就餐模式：${currentModeMeta.label}（点击切换）`}
            >
              <span className={`flex items-center space-x-1 ${modeDropdownOpen ? '' : 'text-white'}`}>
                <currentModeMeta.icon className="w-[17px] h-[17px] stroke-current shrink-0" />
                <span className="text-[14.5px]">{currentModeMeta.label}</span>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-normal ${modeDropdownOpen ? 'rotate-180' : ''} ${modeDropdownOpen ? 'text-white' : 'text-current'}`} />
            </button>

            {/* 下拉面板：仅显示商家开启的端；选择后统一走入口页首屏 */}
            {modeDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="absolute left-0 top-full mt-1.5 w-[220px] bg-white rounded-xl shadow-2xl border border-black/[0.08] p-1.5 z-50 origin-top"
              >
                <div className="px-2 pt-1 pb-1.5 text-[10px] font-bold text-[#71767b] uppercase tracking-wider">切换就餐方式</div>
                {diningModeItems.map((item) => {
                  const Icon = item.icon;
                  const isSelected = diningMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => {
                        setModeDropdownOpen(false);
                        if (!isSelected) onDiningModeChange(item.mode);
                        /* 模式切换统一走入口页首屏确认（券/CTA 在入口页） */
                        onGoLanding?.();
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#F6F6F4]' : 'hover:bg-[#FCFCFB]'
                      }`}
                      title={item.title}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className={`text-[13.5px] ${isSelected ? 'font-bold text-[#111]' : 'font-medium text-[#37352F]'}`}>{item.label}</span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </motion.div>

          {/* Integrated Address / Table Chip */}
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.38, delay: 0.09, ease: [0.18, 0.9, 0.28, 1] }}
            onClick={handleTopAddressClick}
            className="flex items-center space-x-1 px-1.5 sm:px-2 py-1 border border-black/[0.08] hover:border-black/20 rounded-[8px] bg-white/60 hover:bg-white/80 active:bg-white/90 backdrop-blur-md active:scale-[0.98] text-[14.5px] sm:text-[14.5px] font-semibold text-[#111] flex-1 max-w-[220px] truncate cursor-pointer transition shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.8)] group min-w-0"
            title={
              diningMode === 'delivery'
                ? `配送地址: ${deliveryAddress || '静安大悦城'}${deliveryEvaluation?.isOutOfRange ? ' (超出配送范围)' : ''}`
                : diningMode === 'dine_in'
                ? `堂食桌号: ${currentTable || '点击选桌/扫码开台'}`
                : `餐车自提点: ${truckSpotName || '静安大悦城北座中庭餐车'}`
            }
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                diningMode === 'delivery'
                  ? deliveryEvaluation?.isOutOfRange ? 'bg-[#ba1a1a]' : 'bg-[#0092D6]'
                  : diningMode === 'dine_in'
                  ? currentTable ? 'bg-[#2b593f]' : 'bg-[#c26d00] animate-pulse'
                  : 'bg-[#2b593f]'
              }`}
            />
            <span className="truncate">
              {diningMode === 'delivery'
                ? deliveryAddress ? (deliveryAddress.length > 7 ? deliveryAddress.slice(0, 7) + '...' : deliveryAddress) : '静安大悦城...'
                : diningMode === 'dine_in'
                ? currentTable ? `${currentTable}号桌` : '选座开台'
                : truckSpotName ? (truckSpotName.length > 7 ? truckSpotName.slice(0, 7) + '...' : truckSpotName) : '01车自提点'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#A8A6A1] group-hover:text-black shrink-0 transition-colors" />
          </motion.button>

          {/* 【2026-11-18 多店】紧凑门店切换器：显示当前门店名，点开列出全部餐车 */}
          {Boolean(truckOptions && truckOptions.length > 0) && (
            <div className="relative shrink-0" ref={truckSwitcherRef}>
              <button
                type="button"
                onClick={() => setTruckSwitcherOpen((v) => !v)}
                className="flex items-center space-x-0.5 px-1.5 py-1 h-[31px] max-w-[104px] border border-black/[0.08] hover:border-black/20 rounded-[5px] bg-white text-xs font-semibold text-[#111] cursor-pointer transition shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                title={`当前门店：${currentTruckName || '选择门店'}`}
              >
                <span className="truncate">{currentTruckName || '选择门店'}</span>
                <ChevronDown
                  className={`w-3 h-3 text-[#A8A6A1] shrink-0 transition-transform ${truckSwitcherOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {truckSwitcherOpen && (
                <div className="absolute top-full left-0 mt-1 w-[240px] max-h-[280px] overflow-y-auto z-50 py-1 bg-white border border-black/[0.08] rounded-[5px] shadow-lg">
                  {truckOptions!.map((opt) => {
                    const isCurrent = opt.id === currentTruckId;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (onChangeTruck && !isCurrent) onChangeTruck(opt.id);
                          setTruckSwitcherOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 flex flex-col gap-0.5 rounded-[5px] cursor-pointer transition-colors ${
                          isCurrent ? 'bg-[#F6F6F4] text-black' : 'text-[#333] hover:bg-[#FCFCFB]'
                        }`}
                      >
                        <span className="text-xs font-semibold truncate">
                          {opt.name}
                          {isCurrent && <span className="ml-1 text-[10px] text-[#8A9096]">· 当前</span>}
                        </span>
                        {opt.address && <span className="text-[10px] text-[#8A9096] truncate">{opt.address}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Status + Message（全屏与工作台入口已移除） */}
        <div className="flex items-center space-x-1 sm:space-x-1.5 shrink-0">
          {/* Message Icon */}
          {onOpenMessageForm && (
            <button
              type="button"
              onClick={onOpenMessageForm}
              className={`w-[39px] h-[39px] flex items-center justify-center border rounded-[8px] transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.8)] cursor-pointer relative ${
                activeNavTab === 'order_messages'
                  ? 'border-black bg-black text-white'
                  : 'border-black/[0.08] hover:border-black/20 bg-white/60 hover:bg-white/80 backdrop-blur-md text-[#121212]'
              }`}
              title="消息"
            >
              <MessageSquare className="w-5 h-5 stroke-current" />
              {Boolean(unreadMessagesCount && unreadMessagesCount > 0 && activeNavTab !== 'order_messages') && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FF3B30] ring-1.5 ring-white" />
              )}
            </button>
          )}

          {/* 全域工作台与授权中枢入口已收纳至底部导航栏（原锁定按钮位置） */}
        </div>
      </div>

      {/* Row 3: Search & Layout Controls Bar (when on home tab) */}
      <AnimatePresence>
        {activeNavTab === 'home' && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="pl-[10px] pr-2.5 sm:pr-3 py-[5px] h-[50px] flex items-center space-x-1.5 sm:space-x-2 border-t border-black/[0.06] bg-transparent min-w-0"
          >
            {/* View Toggle (Grid / List) */}
            {onViewModeChange && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.38, delay: 0.18, ease: [0.18, 0.9, 0.28, 1] }}
                className="flex items-center border border-black/[0.08] rounded-[7px] overflow-hidden bg-white/60 backdrop-blur-md shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.8)]"
              >
                <button
                  type="button"
                  onClick={() => onViewModeChange('grid2')}
                  className={`w-[34px] h-[34px] flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'grid2'
                      ? 'bg-[#1A1A1A] text-white'
                      : 'text-[#A8A6A1] hover:text-black'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewModeChange('list')}
                  className={`w-[34px] h-[34px] flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#1A1A1A] text-white'
                      : 'text-[#A8A6A1] hover:text-black'
                  }`}
                  title="List View"
                >
                  <List className="w-5 h-5" />
                </button>
              </motion.div>
            )}

            {/* Search Input Bar with Embedded Live Penetration & Linkage */}
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.42, delay: 0.22, ease: [0.18, 0.9, 0.28, 1] }}
              className={`relative flex-1 min-w-0 flex items-center border rounded-[7px] px-2 h-[39px] transition-all duration-150 ${
                Boolean(searchQuery && searchQuery.trim().length > 0)
                  ? 'border-black/60 bg-white ring-2 ring-black/[0.06] shadow-[0_2px_6px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,1)]'
                  : 'border-black/[0.08] bg-white/70 backdrop-blur-md hover:border-black/20 focus-within:border-black/60 focus-within:bg-white focus-within:ring-2 focus-within:ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.8)]'
              }`}
            >
            <Search className={`w-[17px] h-[17px] mr-1.5 shrink-0 transition-colors ${
              Boolean(searchQuery && searchQuery.trim().length > 0) ? 'text-black' : 'text-[#A8A6A1]'
            }`} />
            <input
              type="text"
              value={searchQuery || ''}
              onChange={(e) => {
                if (onSearchChange) onSearchChange(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (onSearchChange) onSearchChange('');
                  (e.target as HTMLElement).blur();
                }
              }}
              className="w-full min-w-0 bg-transparent text-[14px] placeholder:text-[14px] placeholder:text-[#A8A6A1] focus:outline-none border-none p-0 text-[#111] truncate font-medium"
              placeholder={activeCategoryName ? `在「${activeCategoryName}」中搜索，或搜全店...` : '搜索菜品、食材、炭烤...'}
            />
            {/* Real-time match count badge */}
            {Boolean(searchQuery && searchQuery.trim()) && (
              <span className="text-[12.5px] font-bold text-[#71767B] bg-[#F6F6F4] border border-[#E2E2DF]/80 px-1 py-0.2 rounded shrink-0 mr-1 tabular-nums animate-in fade-in duration-150">
                {filteredDishes.length}款
              </span>
            )}
            {/* Quick Clear Button */}
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  if (onSearchChange) onSearchChange('');
                }}
                className="w-5 h-5 rounded-full bg-[#E2E2DF] hover:bg-[#37352F] hover:text-white text-[#71767B] flex items-center justify-center mr-1 cursor-pointer shrink-0 transition-colors"
                title="清空搜索 (Esc)"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            )}

            {/* Favorite & Filter Icons inside search */}
            <div className="flex items-center space-x-1 pl-1 border-l border-[#F6F6F4] ml-1 text-[#A8A6A1] shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (onToggleDiscountFilter) onToggleDiscountFilter();
                }}
                title="特惠精选"
                className="cursor-pointer flex items-center justify-center p-0.5"
              >
                <Star
                  className={`w-[17px] h-[17px] transition-colors ${
                    onlyDiscountFilter
                      ? 'fill-[#FF9900] text-[#FF9900]'
                      : 'text-[#D3D1CB] hover:text-[#FF9900]'
                  }`}
                />
              </button>
              <span className="text-[#E2E2DF] text-[14px]">|</span>
              <button
                type="button"
                onClick={onOpenFilterModal}
                title="高级筛选"
                className="cursor-pointer flex items-center justify-center text-[#8A9096] hover:text-black transition-colors relative p-0.5"
              >
                <SlidersHorizontal className="w-[17px] h-[17px]" />
                {activeFilterCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#c26d00] ring-1 ring-white" />
                )}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
