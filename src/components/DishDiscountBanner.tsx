import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, TrendingDown, Percent, Bike, Utensils } from 'lucide-react';
import { DishItem, DiningMode } from '../types';
import { isLowPerf } from '../utils/perfTier';

interface DishDiscountBannerProps {
  dish: DishItem;
  diningMode?: DiningMode;
  cartQuantity?: number;
  className?: string;
}

/* ============================================================================
 * 共享轮播时钟（2026-10-02 帧率优化）
 * ----------------------------------------------------------------------------
 * 原实现：每张优惠菜品卡各起一个 `setInterval(…, 3800)`。
 *   实测菜单页 23 张卡 → **23 个常驻定时器**，且因同时启动而**同步触发**，
 *   每 3.8s 制造一次 23 连击的 setState 抖动；再叠加 23 个 3.8s 无限 CSS 动画
 *   与 23 层 backdrop-blur 合成层 —— 双实例（控台+镜像）下就是 46 套。
 * 现实现：
 *   ① 一个文档只跑 **一个** 3800ms 定时器，订阅者统一广播（23 → 1）；
 *   ② 共享 IntersectionObserver：**离屏的卡片完全退订**（菜单可视区通常只有 4-6 张）
 *      → 实际参与轮播的定时器与动画数降到个位数；
 *   ③ 低性能档 / 系统「减少动态效果」下**不轮播**（静态常显第一条，零定时器）。
 * 视觉与文案完全不变（含动画节奏 3.8s）。
 * ========================================================================== */
const TICK_MS = 3800;
const tickSubs = new Set<() => void>();
let tickTimer: number | null = null;

function subscribeTick(fn: () => void): () => void {
  tickSubs.add(fn);
  if (tickTimer === null && typeof window !== 'undefined') {
    tickTimer = window.setInterval(() => {
      tickSubs.forEach((f) => {
        try {
          f();
        } catch {
          /* 单个订阅者异常不影响其他卡片 */
        }
      });
    }, TICK_MS);
  }
  return () => {
    tickSubs.delete(fn);
    if (tickSubs.size === 0 && tickTimer !== null) {
      window.clearInterval(tickTimer);
      tickTimer = null;
    }
  };
}

/** 共享可见性观察器：所有 banner 共用一个 IO 实例（比每卡一个 IO 便宜得多） */
const visSubs = new Map<Element, (visible: boolean) => void>();
let visIO: IntersectionObserver | null = null;

function observeVisibility(el: Element, cb: (visible: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    cb(true);
    return () => undefined;
  }
  if (!visIO) {
    visIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const fn = visSubs.get(e.target);
          if (fn) fn(e.isIntersecting);
        });
      },
      { rootMargin: '140px' } // 提前 140px 唤醒，滚动进视口时动画已就绪
    );
  }
  visSubs.set(el, cb);
  visIO.observe(el);
  return () => {
    visSubs.delete(el);
    visIO?.unobserve(el);
  };
}

/**
 * 菜品图片区域智能折扣/降价自动渐显淡出提示组件
 *
 * 布局重构说明（Anti-Collision Layout）：
 * - 移至图片【右上角】悬浮，彻底与底部的【即时出餐 / 现制现售】与【制作时长】解耦，实现四角清晰分工。
 * - 具备购物车计数气泡自适应避让能力。
 * - 采用磨砂黑曜石半透明微光质感（Glassmorphism），柔和连贯的呼吸式渐显与淡出（Fade In & Out）。
 */
export const DishDiscountBanner: React.FC<DishDiscountBannerProps> = ({
  dish,
  diningMode = 'delivery',
  cartQuantity = 0,
  className = ''
}) => {
  const [activeMessageIndex, setActiveMessageIndex] = useState(0);
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [isOnScreen, setIsOnScreen] = useState(false);
  const lowPerfRef = useRef(isLowPerf());

  // 1. 自动判断规则
  const hasOriginalPrice = typeof dish.originalPrice === 'number' && dish.originalPrice > dish.price;
  const originalSavings = hasOriginalPrice ? Number((dish.originalPrice! - dish.price).toFixed(1)) : 0;

  const hasPriceDrop = typeof dish.prevPrice === 'number' && dish.price < dish.prevPrice;
  const priceDropAmount = hasPriceDrop ? Number((dish.prevPrice! - dish.price).toFixed(1)) : 0;

  const hasDeliveryDiscount = Boolean(dish.deliveryDiscount && dish.deliveryDiscount > 0);
  const hasDineInDiscount = Boolean(dish.dineInDiscount && dish.dineInDiscount > 0);
  const customTag = dish.discountTag;

  // 聚合当前菜品的所有优惠提示文本列表
  const messages: { icon: 'sparkle' | 'drop' | 'delivery' | 'dinein' | 'percent'; text: string; highlight: string }[] = [];

  if (hasPriceDrop) {
    messages.push({
      icon: 'drop',
      text: '环比降价',
      highlight: `直降¥${priceDropAmount}`
    });
  }

  if (hasOriginalPrice) {
    const rate = ((dish.price / dish.originalPrice!) * 10).toFixed(1).replace(/\.0$/, '');
    messages.push({
      icon: 'percent',
      text: `限时${rate}折`,
      highlight: `省¥${originalSavings}`
    });
  }

  if (diningMode === 'delivery' && hasDeliveryDiscount) {
    messages.push({
      icon: 'delivery',
      text: '外卖专享',
      highlight: `立减¥${dish.deliveryDiscount}`
    });
  } else if (diningMode === 'dine_in' && hasDineInDiscount) {
    messages.push({
      icon: 'dinein',
      text: '堂食专享',
      highlight: `立减¥${dish.dineInDiscount}`
    });
  } else if (customTag) {
    messages.push({
      icon: 'sparkle',
      text: '特惠活动',
      highlight: customTag
    });
  }

  const messageCount = messages.length;

  // 可见性跟踪（离屏卡片退订共享时钟，不再空转）
  useEffect(() => {
    if (!rootEl) return;
    return observeVisibility(rootEl, setIsOnScreen);
  }, [rootEl]);

  // 周期性轮播提示文本（如有多个优惠）——共享时钟 + 仅屏内参与
  useEffect(() => {
    if (messageCount <= 1) return;
    if (lowPerfRef.current) return; // 低性能档：静态常显第一条，零定时器
    if (!isOnScreen) return;
    return subscribeTick(() => {
      setActiveMessageIndex((prev) => (prev + 1) % messageCount);
    });
  }, [messageCount, isOnScreen]);

  // 如果非折扣/降价商品，则不渲染
  if (messageCount === 0) {
    return null;
  }

  const currentMsg = messages[activeMessageIndex % messageCount];
  /* 呼吸渐显动画：常规档保留（与原先完全一致）；低性能档静默为静态常显 */
  const animateOn = !lowPerfRef.current;

  return (
    <div
      ref={setRootEl}
      className={`absolute top-1 right-1 z-10 pointer-events-none flex items-center justify-end max-w-[calc(100%-16px)] sm:max-w-[75%] ${className}`}
    >
      <div
        key={`${dish.id}-${activeMessageIndex}`}
        /* 去掉 backdrop-blur：底色已是 85% 黑，磨砂几乎不可见，但每张卡一层模糊
           = 23 层的持续合成开销（实测双实例下是明显负担）。改用更高不透明度等效保真。 */
        className="max-w-full inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-1.5 py-0.5 rounded-[3px] bg-black/85 border border-[#c99b3a]/50 text-[#ecd9a8] text-[8px] sm:text-[9px] font-bold shadow-md transition duration-700 ease-in-out whitespace-nowrap overflow-hidden"
        style={{
          animation: animateOn ? 'dishBannerFadeInOut 3.8s ease-in-out infinite' : undefined,
          // 离屏卡片暂停动画（不消耗合成帧）；进入视口自动续播
          animationPlayState: animateOn ? (isOnScreen ? 'running' : 'paused') : undefined
        }}
      >
        {currentMsg.icon === 'drop' ? (
          <TrendingDown className="w-2.5 h-2.5 text-[#c99b3a] shrink-0" />
        ) : currentMsg.icon === 'delivery' ? (
          <Bike className="w-2.5 h-2.5 text-[#7f9fc4] shrink-0" />
        ) : currentMsg.icon === 'dinein' ? (
          <Utensils className="w-2.5 h-2.5 text-[#c99b3a] shrink-0" />
        ) : currentMsg.icon === 'percent' ? (
          <Percent className="w-2.5 h-2.5 text-[#c99b3a] shrink-0" />
        ) : (
          <Sparkles className="w-2.5 h-2.5 text-[#c99b3a] shrink-0" />
        )}

        <span className="font-customer-mono text-white/85 font-medium truncate shrink min-w-0">{currentMsg.text}</span>
        <span className="font-customer-amount text-[#dcbd7e] font-extrabold shrink-0">{currentMsg.highlight}</span>
      </div>
    </div>
  );
};
