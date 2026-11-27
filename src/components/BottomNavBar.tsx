import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  UtensilsCrossed,
  ShoppingBag,
  ClipboardList,
  User,
  SlidersHorizontal,
  Flame,
  CheckCircle2,
  ChevronRight,
  MessageSquareText,
  Truck,
  ShieldCheck,
  ChevronUp,
  XCircle
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { DiningMode } from './DiningModeSelector';
import { RoleSwitcherDropdown, UserRole } from './RoleSwitcherDropdown';
import { Order } from '../types';
import { UnifiedNavDrawer } from './UnifiedNavDrawer';
import { useFlyingCart } from '../utils/FlyingCartContext';
import {
  subscribeOrderChat,
  getUnreadCountForRole
} from '../utils/chatHub';
import {
  subscribeGroupChat,
  getGroupChatUnreadCount
} from '../utils/truckGroupChatEngine';
import { BottomCartBar } from './BottomCartBar';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';
import { safeVibrate } from '../utils/haptics';

export type NavTabType = 'home' | 'menu' | 'orders' | 'tracking' | 'profile' | 'checkout' | 'coupons' | 'cart' | 'order_messages' | 'trucks' | 'scan' | 'vip';

/* ============================================================================
 * 底栏动效参数（2026-11-19）
 * ----------------------------------------------------------------------------
 * 原则：同一属性只由一个系统驱动 —— 尺寸/位移交给 motion（FLIP，跑 transform），
 * 颜色交给 CSS（transition-colors）。两套同时管会互相抢帧。
 *
 *   · DOCK_SPRING  指示器滑移 ≈240ms，尾段轻微收敛，不做弹跳（无手势理由不默认弹）
 *   · TAP_SPRING   按压 0.94 缩放 ≈120ms，落在「微反馈 120–180ms」区间
 *   · BADGE_SPRING 角标弹入 ≈180ms，略带回弹强调「有新消息/新工单」
 *
 * prefers-reduced-motion 时统一退化为纯 opacity 淡入，保留全部状态与内容。
 * ========================================================================== */
const DOCK_SPRING = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 } as const;
const TAP_SPRING = { type: 'spring', stiffness: 520, damping: 30 } as const;
const BADGE_SPRING = { type: 'spring', stiffness: 520, damping: 24 } as const;

interface BottomNavBarProps {
  activeTab: NavTabType;
  onSelectTab: (tab: NavTabType) => void;
  cartCount: number;
  cartTotal: number;
  cartSavings?: number;
  onOpenCart: () => void;
  onProceedToCheckout?: () => void;
  diningMode: DiningMode;
  onDiningModeChange: (mode: DiningMode) => void;
  orders?: Order[];
  onOpenOrders?: () => void;
  isVIPActive?: boolean;
  onOpenVIP?: () => void;
  deliveryAddress?: string;
  onChangeAddress?: () => void;
  currentRole?: UserRole;
  onSelectRole?: (role: UserRole) => void;
  pendingOrdersCount?: number;
  onOpenCloudbase?: () => void;
  onOpenMessageHub?: () => void;
  /** 全域工作台与授权中枢：跳转平台矩阵 */
  onNavigateToPlatformMatrix?: () => void;
  /** 全域工作台与授权中枢：唤起商家/骑手授权门禁 */
  onOpenAuthGate?: (role: 'merchant' | 'rider') => void;
  /** 阶段三：同桌人数与「我」的那部分金额（仅堂食传，用于底部结算条拆分展示） */
  memberCount?: number;
  myTotal?: number;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onSelectTab,
  cartCount,
  cartTotal,
  cartSavings,
  onOpenCart,
  onProceedToCheckout,
  memberCount,
  myTotal,
  diningMode,
  onDiningModeChange,
  orders = [],
  onOpenOrders = () => {},
  isVIPActive = false,
  onOpenVIP = () => {},
  deliveryAddress = '北京市朝阳区大悦城北座中庭',
  onChangeAddress = () => {},
  currentRole = 'customer',
  /**
   * 【2026-11-21 入口隔离】原先默认成空函数 `() => {}`，导致下方
   * `{onSelectRole && ...}` 恒为真 —— 「工作台」入口永远渲染，外部不传也去不掉。
   * 改为不设默认值：只有显式传入才渲染该入口（客食端已不再传）。
   */
  onSelectRole,
  pendingOrdersCount = 3,
  onOpenCloudbase,
  onOpenMessageHub,
  onNavigateToPlatformMatrix,
  onOpenAuthGate
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);
  const cartBtnRef = useRef<HTMLDivElement | null>(null);
  const { registerCartTarget, badgeBounce } = useFlyingCart();
  const [chatTick, setChatTick] = useState(0);

  /** 系统「减少动态效果」偏好：命中后所有位移/缩放动画退化为淡入 */
  const reduceMotion = useReducedMotion();

  // 【2026-11-11】原「防误触整栏锁定」功能已整体下线，该位置改为
  // 「全域工作台与授权中枢」入口（RoleSwitcherDropdown，面板向上弹出）。

  // Subscribe to real-time chat updates to refresh unread badges (Order Chat + Fleet Group Chat)
  useEffect(() => {
    const unsubOrder = subscribeOrderChat(undefined, () => {
      setChatTick((t) => t + 1);
    });
    const unsubGroup = subscribeGroupChat(undefined, undefined, () => {
      setChatTick((t) => t + 1);
    });
    return () => {
      unsubOrder();
      unsubGroup();
    };
  }, []);

  const totalUnreadMessages = useMemo(() => {
    const normalizedRole = currentRole === 'rider' ? 'rider' : currentRole === 'merchant' ? 'merchant' : 'user';
    const orderUnread = orders.reduce((acc, ord) => {
      const ordNo = (ord.orderNo || '').replace(/^#/, '');
      if (!ordNo) return acc;
      return acc + getUnreadCountForRole(ordNo, normalizedRole);
    }, 0);
    const groupUnread =
      getGroupChatUnreadCount('fleet_dispatch', 'fleet-command') +
      getGroupChatUnreadCount('truck_community', 'truck-01');
    return orderUnread + groupUnread;
  }, [orders, currentRole, chatTick]);

  /**
   * 底栏实测高度 → 全局 CSS 变量 --ur-bottom-nav-h
   * --------------------------------------------------------------------------
   * 背景（2026-10-02 修复）：购物车页的「前往结算」条是 `position:fixed; bottom:0`，
   * 而本底栏也贴在视口底部且同为 z-40 —— 同层叠上下文下 DOM 靠后者绘制在上，
   * 于是结算条被导航栏盖住（用户截图反馈）。根因是两处各自假设「底部归我」。
   * 解法：底栏把自己的**真实高度**（含上方购物车条 + 安全区）写进 CSS 变量，
   * 所有贴底浮层改为 `bottom: var(--ur-bottom-nav-h)`，从此不会再互相遮挡。
   */
  const footerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof document === 'undefined') return;
    const write = () => {
      try {
        const h = Math.round(el.getBoundingClientRect().height);
        document.documentElement.style.setProperty('--ur-bottom-nav-h', `${h}px`);
      } catch {
        /* ignore */
      }
    };
    write();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(write);
      ro.observe(el);
    }
    window.addEventListener('resize', write);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', write);
      try {
        document.documentElement.style.setProperty('--ur-bottom-nav-h', '0px');
      } catch {
        /* ignore */
      }
    };
  }, []);

  useEffect(() => {
    if (cartBtnRef.current) {
      registerCartTarget(cartBtnRef.current);
    }
  }, [registerCartTarget]);

  // Handle Tab 1 (点单按钮) Click: 餐车下拉菜单已整块下线，直接切回点单首页
  const handleOrderTabClick = () => {
    onSelectTab('home');
  };

  const handleTouchStart = () => {
    isLongPressRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      safeVibrate(50);
      // 餐车下拉菜单已下线：长按点单据改为唤起导航抽屉
      setIsDrawerOpen(true);
    }, 500);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Dynamically find primary active order directly from live synchronized orders prop
  const deliveringOrders = orders.filter((o) => o.status === 'delivering');
  const cookingOrders = orders.filter((o) => o.status === 'cooking');
  const completedOrders = orders.filter((o) => o.status === 'completed');
  const activeOrders = [...deliveringOrders, ...cookingOrders];

  // 文件夹式标签元数据 (Folder Tab Meta: Active Expands, Inactive Tucks)
  // 2026-11-11：按用户要求移除底部「专送」tab 入口；tracking 页本身保留，
  // 仍可经订单卡「雷达追踪」、结算成功页等路径进入，此处仅删可见按钮。
  const navTabs = [
    { id: 'home' as const, label: '点餐', icon: UtensilsCrossed },
    {
      id: 'order_messages' as const,
      label: '消息',
      icon: MessageSquareText,
      badge: totalUnreadMessages > 0 ? (totalUnreadMessages > 9 ? '9+' : String(totalUnreadMessages)) : undefined,
      badgeType: (totalUnreadMessages > 0 ? 'red' : undefined) as any,
    },
    { id: 'trucks' as const, label: '餐车', icon: Truck, badgeType: 'green-dot' as const },
    {
      id: 'orders' as const,
      label: '工单',
      icon: ClipboardList,
      badge: activeOrders.length > 0 ? String(activeOrders.length) : undefined,
      badgeType: (activeOrders.length > 0 ? 'orange' : undefined) as any,
    },
    { id: 'profile' as const, label: '我的', icon: User, badgeType: 'orange-dot' as const },
  ];

  // 手指或鼠标位置跟踪、长按预选择与落点切换逻辑
  const [isPreselecting, setIsPreselecting] = useState(false);
  const [previewTab, setPreviewTab] = useState<NavTabType | null>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [isCancelZone, setIsCancelZone] = useState(false);

  const dockContainerRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isPointerDownRef = useRef(false);
  const startPointerPosRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const didTriggerDragRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const handleTabClick = (tabId: NavTabType) => {
    if (tabId === 'home') {
      handleOrderTabClick();
      return;
    }
    if (tabId === 'order_messages') {
      if (onOpenMessageHub) onOpenMessageHub();
    }
    onSelectTab(tabId);
  };

  /** 根据手指或鼠标在视口中的绝对坐标计算对应的目标导航按钮 */
  const getTabAtPoint = (clientX: number, clientY: number): NavTabType | null => {
    if (!dockContainerRef.current) return null;
    const rect = dockContainerRef.current.getBoundingClientRect();

    // 向上滑动超出底栏 65px 以上判定为进入取消区域
    if (clientY < rect.top - 65 || clientY > rect.bottom + 45) {
      return null;
    }

    // 在底栏垂直中心线上进行采样，即使手指轻微晃动也能稳定定位水平按钮
    const sampleY = rect.top + rect.height / 2;
    const el = document.elementFromPoint(clientX, sampleY);
    if (el) {
      const tabButton = el.closest('[data-nav-tab-id]');
      if (tabButton) {
        const tabId = tabButton.getAttribute('data-nav-tab-id') as NavTabType;
        if (tabId) return tabId;
      }
    }

    // 容灾保底：根据触摸点在底栏内的水平相对百分比定位
    const relativeX = clientX - rect.left;
    const usableWidth = rect.width - 36;
    if (usableWidth <= 0) return null;
    const ratio = Math.max(0, Math.min(0.999, relativeX / usableWidth));
    const idx = Math.floor(ratio * navTabs.length);
    return navTabs[idx]?.id || null;
  };

  const handlePointerDown = (clientX: number, clientY: number, sourceTab?: NavTabType) => {
    isPointerDownRef.current = true;
    didTriggerDragRef.current = false;
    startPointerPosRef.current = { x: clientX, y: clientY, time: Date.now() };

    // 长按 140ms 激活预选择
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      if (!isPointerDownRef.current) return;
      didTriggerDragRef.current = true;
      setIsPreselecting(true);
      const initialTab = sourceTab || getTabAtPoint(clientX, clientY) || activeTabRef.current;
      setPreviewTab(initialTab);
      setCursorPos({ x: clientX, y: clientY });
      safeVibrate(22);
    }, 140);
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!isPointerDownRef.current || !startPointerPosRef.current) return;

    const deltaX = Math.abs(clientX - startPointerPosRef.current.x);
    const deltaY = Math.abs(clientY - startPointerPosRef.current.y);

    // 移动超过 6px 时立即激活预选择与滑动跟踪，无需等待长按计时器
    if (!didTriggerDragRef.current && (deltaX > 6 || deltaY > 6)) {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
      didTriggerDragRef.current = true;
      setIsPreselecting(true);
    }

    if (didTriggerDragRef.current || isPreselecting) {
      setCursorPos({ x: clientX, y: clientY });

      if (dockContainerRef.current) {
        const rect = dockContainerRef.current.getBoundingClientRect();
        // 向上划离底栏 55px 以上进入取消判定
        if (clientY < rect.top - 55) {
          if (!isCancelZone) {
            setIsCancelZone(true);
            safeVibrate(15);
          }
          return;
        } else if (isCancelZone) {
          setIsCancelZone(false);
          safeVibrate(15);
        }
      }

      const hoveredTab = getTabAtPoint(clientX, clientY);
      if (hoveredTab && hoveredTab !== previewTab) {
        setPreviewTab(hoveredTab);
        safeVibrate(18); // 划过新按钮时轻触震动反馈
      }
    }
  };

  const handlePointerUp = (clientX: number, clientY: number) => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }

    const wasDragging = didTriggerDragRef.current || isPreselecting;
    const startPos = startPointerPosRef.current;
    const touchDuration = startPos ? Date.now() - startPos.time : 0;
    const deltaX = startPos ? clientX - startPos.x : 0;
    const deltaY = startPos ? clientY - startPos.y : 0;

    isPointerDownRef.current = false;
    didTriggerDragRef.current = false;

    if (wasDragging) {
      if (isCancelZone) {
        // 用户上滑取消切换
        safeVibrate([15, 30]);
      } else {
        // 判定是否属于底栏快速横滑轻扫 (Flick Swipe)
        const isQuickFlick = touchDuration > 30 && touchDuration < 420 && Math.abs(deltaX) > 24 && Math.abs(deltaX) > Math.abs(deltaY) * 1.1;
        let landingTab: NavTabType | null = null;

        if (isQuickFlick) {
          const curIdx = navTabs.findIndex((t) => t.id === activeTabRef.current);
          if (curIdx !== -1) {
            if (deltaX < 0 && curIdx < navTabs.length - 1) {
              // 向左滑 -> 切换到下一 Tab
              landingTab = navTabs[curIdx + 1].id;
            } else if (deltaX > 0 && curIdx > 0) {
              // 向右滑 -> 切换到上一 Tab
              landingTab = navTabs[curIdx - 1].id;
            }
          }
        }

        if (!landingTab) {
          // 连续滑动拖拽落点判定
          landingTab = previewTab || getTabAtPoint(clientX, clientY);
        }

        if (landingTab) {
          handleTabClick(landingTab);
          safeVibrate(30);
        }
      }
    }

    setIsPreselecting(false);
    setPreviewTab(null);
    setCursorPos(null);
    setIsCancelZone(false);
    startPointerPosRef.current = null;
  };

  // 全局鼠标指针兜底监听，保障快速拖拽划出底栏范围时依然平滑跟踪与释放
  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isPointerDownRef.current) {
        handlePointerMove(e.clientX, e.clientY);
      }
    };
    const handleGlobalMouseUp = (e: MouseEvent) => {
      if (isPointerDownRef.current) {
        handlePointerUp(e.clientX, e.clientY);
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    };
  }, []);

  // 预选择生效期间实时动态高亮手指所指的按钮，并实时堆叠其他按钮
  const effectiveActiveTab = isPreselecting && !isCancelZone && previewTab ? previewTab : activeTab;
  const activeIdx = navTabs.findIndex((t) => t.id === effectiveActiveTab);

  return (
    <>
      {/* 平行常驻底栏总座 (Fixed Parallel Docking Footer) */}
      <footer
        id="bottom-navbar-outer-wrapper"
        ref={footerRef}
        className="w-full shrink-0 z-40 flex flex-col bg-white/80 backdrop-blur-2xl select-none relative border-t border-[#E2E2DF]/60 pb-[env(safe-area-inset-bottom,0px)]"
      >
        {/* 祖容器上侧柔和环境光渐变投影 */}
        <div className="absolute -top-3 left-0 right-0 h-3 pointer-events-none bg-gradient-to-t from-black/[0.04] to-transparent z-10" />

        {/* 上层平行常驻：购物车结算条
            原条件：仅点餐主界面(home)且购物车非空 —— 桌主开台后一旦切到订单/会员等页，
            同桌加的菜就"看不见了"（数据其实已同步到本机购物车，只是这条不渲染）。
            【2026-10-09 堂食同桌可见性】dine_in 模式下放宽：除 checkout/cart（有各自的
            结算 UI）与 tracking（全屏地图）外，其余底栏 tab 一律显示，保证 B 加菜后
            无论 A 停在哪个页都能看到同桌小计。外卖/自提维持原行为，零影响。 */}
        {cartCount > 0 &&
          (activeTab === 'home' ||
            (diningMode === 'dine_in' &&
              activeTab !== 'checkout' &&
              activeTab !== 'cart' &&
              activeTab !== 'tracking')) && (
          <BottomCartBar
            cartCount={cartCount}
            cartTotal={cartTotal}
            cartSavings={cartSavings}
            onOpenCart={onOpenCart}
            onProceedToCheckout={onProceedToCheckout}
            cartTargetRef={cartBtnRef}
            memberCount={memberCount}
            myTotal={myTotal}
          />
        )}

        {/* 下层平行常驻：系统主导航栏（纯白底色、高亮精细深蓝卡片展开、非高亮通透微显） */}
        <div
          id="bottom-main-dock-nav"
          ref={dockContainerRef}
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (t) handlePointerDown(t.clientX, t.clientY);
          }}
          onTouchMove={(e) => {
            const t = e.touches[0];
            if (t) handlePointerMove(t.clientX, t.clientY);
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0];
            if (t) handlePointerUp(t.clientX, t.clientY);
          }}
          onTouchCancel={(e) => {
            const t = e.changedTouches[0];
            if (t) handlePointerUp(t.clientX, t.clientY);
          }}
          onMouseDown={(e) => {
            if (e.button === 0) handlePointerDown(e.clientX, e.clientY);
          }}
          className="relative flex items-center h-[58px] sm:h-[60px] px-1 py-1.5 text-center bg-transparent border-t-0 w-full max-w-xl mx-auto overflow-visible select-none touch-none shadow-[0_-2px_12px_rgba(0,0,0,0.03)]"
        >
          {navTabs.map((tab, idx) => {
            const isActive = tab.id === effectiveActiveTab;
            const isLeft = idx < activeIdx;
            const isRight = idx > activeIdx;

            // 层叠次序：当前高亮卡居于顶层 (z-30)；左侧卡向右递增叠压；右侧卡向左递增叠压，均向高亮卡聚拢堆叠
            const zIndex = isActive ? 30 : isLeft ? 10 + idx : 25 - idx;

            return (
              <motion.button
                key={tab.id}
                type="button"
                id={`bottom-nav-${tab.id}-tab`}
                data-nav-tab-id={tab.id}
                onClick={() => {
                  if (!didTriggerDragRef.current) {
                    handleTabClick(tab.id);
                  }
                }}
                onTouchStart={tab.id === 'home' ? handleTouchStart : undefined}
                onTouchEnd={tab.id === 'home' ? handleTouchEnd : undefined}
                onMouseDown={tab.id === 'home' ? handleTouchStart : undefined}
                onMouseUp={tab.id === 'home' ? handleTouchEnd : undefined}
                onMouseLeave={tab.id === 'home' ? handleTouchEnd : undefined}
                onContextMenu={
                  tab.id === 'home'
                    ? (e) => {
                        e.preventDefault();
                        setIsDrawerOpen(true);
                      }
                    : undefined
                }
                title={tab.label}
                aria-current={isActive ? 'page' : undefined}
                style={{ zIndex }}
                /* FLIP：尺寸变化交给 motion 用 transform 演算，不再用 CSS transition 动 flex */
                layout={!reduceMotion}
                transition={DOCK_SPRING}
                /* 按压反馈：轻微内缩，松手回弹；与 140ms 预选择长按互补，不抢手势 */
                whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                className={`relative flex items-center justify-center h-[44px] sm:h-[46px] my-auto cursor-pointer select-none rounded-xl transition-colors duration-normal ${
                  isActive
                    ? 'flex-[2] sm:flex-[2.2] min-w-0 mx-0.5 text-[#1E40AF] flex-row gap-1.5 px-2 sm:px-2.5'
                    : 'flex-1 min-w-0 mx-0.5 text-[#374151] flex-col py-0.5 px-0.5 group hover:bg-[#F6F6F4]/90 active:bg-[#E2E2DF]/60'
                }`}
              >
                {/* 高亮指示器：全栏共用同一个 layoutId —— 切换时从旧按钮「滑」到新按钮，
                    而不是旧卡消失、新卡淡入。滑移过程可被下一次点击打断，从当前位置续走。 */}
                {isActive && (
                  <motion.span
                    aria-hidden
                    layoutId={reduceMotion ? undefined : 'dock-active-pill'}
                    transition={DOCK_SPRING}
                    style={{ borderRadius: 12 }}
                    className={`absolute inset-0 rounded-xl bg-white/90 backdrop-blur-md pointer-events-none ${
                      isPreselecting && !isCancelZone
                        ? 'ring-1 ring-black/10 shadow-[0_0_12px_rgba(0,0,0,0.12)]'
                        : 'shadow-[0_2px_8px_rgba(0,0,0,0.10)]'
                    }`}
                  />
                )}

                {/* 内容层：layout="position" —— 只跟随位置、不跟随尺寸，
                    避免 FLIP 缩放行程中把图标和文字横向拉扁。 */}
                <motion.div
                  layout={reduceMotion ? false : 'position'}
                  transition={DOCK_SPRING}
                  className={`relative z-10 flex items-center justify-center ${
                    isActive ? 'flex-row gap-1.5' : 'flex-col gap-0.5'
                  }`}
                >
                  {/* 图标容器与角标 */}
                  <div className="relative flex items-center justify-center shrink-0">
                    <tab.icon
                      className={`stroke-current stroke-[1.35] ${
                        isActive
                          ? 'w-5 h-5 text-[#1E40AF]'
                          : 'w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#374151] group-hover:text-black'
                      }`}
                    />

                    {/* 状态徽标 (红底消息数 / 橙底工单数)：数值变化时以 key 重挂 → 弹入反馈。
                        9+ 与个位数走同一套 spring，不额外做循环呼吸（避免常驻干扰）。 */}
                    <AnimatePresence initial={false}>
                      {(tab.badgeType === 'red' || tab.badgeType === 'orange') && Boolean(tab.badge) && (
                        <motion.span
                          key={`${tab.id}-badge-${tab.badge}`}
                          initial={reduceMotion ? { opacity: 0 } : { scale: 0.4, y: 4, opacity: 0 }}
                          animate={reduceMotion ? { opacity: 1 } : { scale: 1, y: 0, opacity: 1 }}
                          exit={reduceMotion ? { opacity: 0 } : { scale: 0.4, y: 2, opacity: 0 }}
                          transition={BADGE_SPRING}
                          className={`absolute -top-1.5 -right-2 text-white tabular-nums text-[7px] font-bold px-1 rounded-full leading-tight shadow-xs pointer-events-none origin-center ${
                            tab.badgeType === 'red' ? 'bg-[#FF3B30]' : 'bg-[#FF9900]'
                          }`}
                        >
                          {tab.badge}
                        </motion.span>
                      )}
                    </AnimatePresence>

                    {/* 状态圆点：出现时打一次扩散光环（0.9s 单次，不循环），表达「有新内容」 */}
                    {(tab.badgeType === 'green-dot' || tab.badgeType === 'orange-dot') && (
                      <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 pointer-events-none">
                        {!reduceMotion && (
                          <motion.span
                            initial={{ scale: 1, opacity: 0.55 }}
                            animate={{ scale: 2.6, opacity: 0 }}
                            transition={{ duration: 0.9, ease: 'easeOut' }}
                            className={`absolute inset-0 rounded-full ${
                              tab.badgeType === 'green-dot' ? 'bg-[#00B96B]' : 'bg-[#FF9900]'
                            }`}
                          />
                        )}
                        <span
                          className={`absolute inset-0 rounded-full shadow-xs ${
                            tab.badgeType === 'green-dot' ? 'bg-[#00B96B]' : 'bg-[#FF9900]'
                          }`}
                        />
                      </span>
                    )}
                  </div>

                  {/* 文字标签：激活态换行换字号时做一次 180ms 淡入，掩盖字形跳变 */}
                  <motion.span
                    key={isActive ? 'label-on' : 'label-off'}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.2, 0, 0, 1] }}
                    className={`tracking-tight whitespace-nowrap ${
                      isActive
                        ? 'text-xs sm:text-[12.5px] font-bold text-[#1E40AF]'
                        : 'text-[8.5px] sm:text-[9px] font-semibold text-[#4B5563] group-hover:text-black leading-none truncate max-w-full text-center'
                    }`}
                  >
                    {tab.label}
                  </motion.span>
                </motion.div>
              </motion.button>
            );
          })}

          {/* 右端常驻：全域工作台与分层授权中枢入口（原「防误触锁定」按钮位置） */}
          {onSelectRole && (
            <div className="relative z-20 my-auto ml-0.5 mr-0.5 shrink-0">
              <RoleSwitcherDropdown
                currentRole={(currentRole as UserRole) || 'customer'}
                onSelectRole={onSelectRole}
                pendingOrdersCount={pendingOrdersCount}
                onNavigateToPlatformMatrix={onNavigateToPlatformMatrix}
                onOpenAuthGate={onOpenAuthGate}
                placement="up"
                dockLabel="工作台"
              />
            </div>
          )}
        </div>

        {/* 手指/鼠标跟踪预选择灵动悬浮指示器 (Floating Finger Track & Preselect HUD) */}
        <AnimatePresence>
          {isPreselecting && cursorPos && (
            <motion.div
              key="dock-preselect-hud"
              initial={{ opacity: 0, scale: 0.8, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 6 }}
              transition={{ type: 'spring', stiffness: 450, damping: 28 }}
              style={{
                left: `${Math.max(65, Math.min(typeof window !== 'undefined' ? window.innerWidth - 65 : 300, cursorPos.x))}px`
              }}
              className="fixed bottom-[74px] -translate-x-1/2 z-50 pointer-events-none select-none"
            >
              <div
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-xl shadow-2xl border text-xs font-semibold whitespace-nowrap transition-colors duration-fast ${
                  isCancelZone
                    ? 'bg-[#570c0a]/92 border-[#ba1a1a]/60 text-[#f0c9c6] shadow-[0_4px_16px_rgba(239,68,68,0.3)]'
                    : 'bg-[#001020]/92 border-[#1c5598]/60 text-white shadow-[0_4px_20px_rgba(30,64,175,0.35)]'
                }`}
              >
                {isCancelZone ? (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-[#d4736d] shrink-0 animate-pulse" />
                    <span>松开取消切换</span>
                  </>
                ) : (
                  <>
                    {(() => {
                      const currentPreview = navTabs.find((t) => t.id === previewTab);
                      const IconComponent = currentPreview?.icon || UtensilsCrossed;
                      return <IconComponent className="w-3.5 h-3.5 text-[#7f9fc4] shrink-0 animate-pulse" />;
                    })()}
                    <span className="font-bold tracking-tight">
                      切至「{navTabs.find((t) => t.id === previewTab)?.label || '目标'}」
                    </span>
                    <span className="text-[10px] text-[#adc4dd] font-normal bg-[#1c5598]/25 px-1.5 py-0.5 rounded-full">
                      松开即达
                    </span>
                  </>
                )}
              </div>

              {/* 向下微光三角指示针，垂直瞄准手指触摸落点 */}
              <div
                className={`w-0 h-0 mx-auto border-x-[5px] border-x-transparent border-t-[6px] transition-colors duration-fast ${
                  isCancelZone ? 'border-t-[#ba1a1a]/60' : 'border-t-[#1c5598]/60'
                }`}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </footer>

      {/* Unified Nav Drawer Component */}
      <UnifiedNavDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        diningMode={diningMode}
        onDiningModeChange={onDiningModeChange}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onOpenCart={onOpenCart}
        orders={orders}
        onOpenOrders={onOpenOrders}
        isVIPActive={isVIPActive}
        onOpenVIP={onOpenVIP}
        deliveryAddress={deliveryAddress}
        onChangeAddress={onChangeAddress}
        onOpenCoupons={() => onSelectTab('coupons')}
        currentRole={currentRole}
        onSelectRole={onSelectRole}
        pendingOrdersCount={pendingOrdersCount}
        onNavigateHome={() => onSelectTab('home')}
        onOpenCloudbase={onOpenCloudbase}
      />
    </>
  );
};
