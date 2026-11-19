import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  UtensilsCrossed,
  Flame,
  CheckCircle2,
  ChevronDown,
  Check,
  Package,
  PackageCheck,
  AlertCircle,
  QrCode,
  Truck,
  MessageSquareText,
  Copy,
  Hash,
  ExternalLink,
  FileText,
  MoreHorizontal,
  ReceiptText,
  ChevronRight,
  RefreshCw,
  ChevronUp,
  RotateCcw
} from 'lucide-react';
import { useToast } from '../../ui/ToastContext';
import { matchDishImageUrl } from '../../../utils/dishImageMatcher';
import { generateQrCodeDataUrl } from '../../../utils/qrCodeEngine';
import { getOrGeneratePickupCode, subscribePickupVerifiedEvent } from '../../../utils/pickupCodeEngine';
import { useCardScrollReveal } from '../../../utils/useCardScrollReveal';
import { RollingAmount } from './RollingAmount';
import { StateMachineDynamicIcon } from './StateMachineDynamicIcon';

export interface RealTimeOrderCardProps {
  order: any;
  idx: number;
  isExpanded: boolean;
  onToggleExpand: (orderKey: string) => void;
  onTrackRadar: (order: any) => void;
  onOpenRefund: (order: any) => void;
  onOpenChat: (order: any) => void;
  renderHorizontalSteps: (order: any, stepIndex: number) => React.ReactNode;
  refreshPulseKey?: number;
}

export const RealTimeOrderCard: React.FC<RealTimeOrderCardProps> = ({
  order,
  idx,
  isExpanded,
  onToggleExpand,
  onTrackRadar,
  onOpenRefund,
  onOpenChat,
  renderHorizontalSteps,
  refreshPulseKey = 0
}) => {
  const toast = useToast();
  const { elementRef } = useCardScrollReveal({ className: 'wo-card-reveal' });
  const orderKey = String(order.id || order.orderNo || idx);

  // 悬停和点击显示完整订单号的小型下拉菜单状态
  const [isOrderNoMenuOpen, setIsOrderNoMenuOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<any>(null);

  // 后厨时序日志微组件抽屉
  const [isKitchenLogOpen, setIsKitchenLogOpen] = useState(false);
  // 更多操作快捷菜单
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // 取餐/核销真实二维码小组件下拉状态
  const [isPickupQrOpen, setIsPickupQrOpen] = useState(false);
  const [orderQrDataUrl, setOrderQrDataUrl] = useState<string | null>(null);
  const [isGeneratingOrderQr, setIsGeneratingOrderQr] = useState(false);

  // 页面刷新时的激光流光层动态状态：完成后完全卸载恢复卡片原始纯净状态
  const [isFlashVisible, setIsFlashVisible] = useState(true);

  // 取餐核对：本地核销时间（商家核销后通过事件订阅实时刷新）
  const [localVerifiedAt, setLocalVerifiedAt] = useState<string | undefined>(undefined);

  useEffect(() => {
    setIsFlashVisible(true);
  }, [refreshPulseKey]);

  const cleanOrderNo = String(order.orderNo || order.id || '').replace(/^#/, '');

  /**
   * 折叠卡左侧的短店名：宿主真实字段是 truckName（"黑曜石 01 号流动餐车"），
   * 直接塞进窄槽会被截成 "黑…"，故去掉「流动餐车」后缀，还原源包 storeName 的短名形态。
   */
  const shortStoreName =
    (order.storeName || order.truckName || order.title || '').replace(/流动餐车\s*$/, '').trim() || '流动餐车';

  /**
   * 骑手短名：宿主 courierName 混装了「陈志远 (专线骑手 R-8821)」这类长串，
   * 以及「专线骑手待抢单 / 系统已调度待取餐」这类状态句。窄槽只放人名，状态句一律退化为「专送」。
   */
  const riderShort = (() => {
    const raw = String(order.courierName || '').split(/[ (（]/)[0].trim();
    if (!raw || /待|已调度|未指派|暂无|系统/.test(raw)) return '';
    return raw.length > 5 ? raw.slice(0, 5) : raw;
  })();

  const loadOrderQr = async () => {
    if (orderQrDataUrl) return;
    setIsGeneratingOrderQr(true);
    try {
      const baseUrl = typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://tc100-d9gz0e2ko5929e360-1445454244.local-fallback.app';
      const payload = `${baseUrl}/?action=order_verify&orderNo=${cleanOrderNo}&pickupCode=${order.pickupCode || cleanOrderNo.slice(-4)}&channel=${order.channel}`;
      const url = await generateQrCodeDataUrl(payload, {
        width: 320,
        margin: 2,
        darkColor: '#000000',
        lightColor: '#ffffff'
      });
      setOrderQrDataUrl(url);
    } catch (e) {
      console.error('Failed to generate order QR:', e);
    } finally {
      setIsGeneratingOrderQr(false);
    }
  };

  const togglePickupQr = () => {
    const nextState = !isPickupQrOpen;
    setIsPickupQrOpen(nextState);
    if (nextState) {
      loadOrderQr();
    }
  };
  const fullOrderNo = order.fullOrderNo || (cleanOrderNo.length > 14 ? cleanOrderNo : `UR-${order.channel === 'dine_in' ? 'DIN' : order.channel === 'pickup' ? 'PK' : 'DEL'}-20260908-${cleanOrderNo.replace(/[^A-Za-z0-9]/g, '')}-TCB88`);
  const cloudTraceId = order.id && String(order.id).startsWith('ord_') ? order.id : `tcb_ord_trace_${cleanOrderNo.toLowerCase()}_${order.createdTime ? String(order.createdTime).replace(/[^0-9]/g, '') : '122015'}`;
  const fullUid = order.userId || 'tcb_u_88209315893_wx';

  const handleMouseEnter = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setIsOrderNoMenuOpen(true);
  };

  const handleMouseLeave = () => {
    hoverTimerRef.current = setTimeout(() => {
      setIsOrderNoMenuOpen(false);
    }, 240);
  };

  const handleToggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOrderNoMenuOpen((prev) => !prev);
  };

  const copyToClipboard = (text: string, key: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      toast.success(`${label}已复制`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  // 点击外部及ESC退出监听
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOrderNoMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOrderNoMenuOpen(false);
        setIsMoreMenuOpen(false);
        setIsKitchenLogOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 实时订阅取餐核销事件：商家核销后该卡即时变「已核对」（本地 state 与 order.pickupVerifiedAt 取或）
  useEffect(() => {
    const unsubscribe = subscribePickupVerifiedEvent((record) => {
      if (record.orderNo === cleanOrderNo || record.orderId === order.id) {
        setLocalVerifiedAt(record.verifiedAt);
      }
    });
    return unsubscribe;
  }, [cleanOrderNo, order.id]);

  // 【2026-11-18 数据诚实化】原实现在 order.items 缺失时凭空编造 3 道假菜（含假档口/假进度 75%），
  // 线上会看到「订单没有菜品却有和牛小汉堡」。改为：有 items 就用，没有就空数组 → 渲染「暂无菜品明细」。
  const dishItems = (order.items && order.items.length > 0 ? order.items : []).slice(0, 4);

  const servedCount = dishItems.filter((d: any) => d.serveStatus === 'served').length;
  const cookingCount = dishItems.filter((d: any) => d.serveStatus === 'cooking' || !d.serveStatus).length;

  // 智能获取菜品商业级美食摄影图片
  const getDishImage = (dish: any) => {
    if (!dish) return matchDishImageUrl({});
    if (dish.imageUrl) return dish.imageUrl;
    if (dish.image) return dish.image;
    return matchDishImageUrl({ id: dish.id, name: dish.name, category: dish.category });
  };

  const stepIndex = order.stepIndex ?? (order.statusType === 'en_route' ? 3 : order.statusType === 'delivered' ? 4 : order.statusType === 'ready' ? 2 : 1);
  const progressPct = stepIndex >= 4 || order.statusType === 'delivered' ? 100 : stepIndex === 3 ? 75 : stepIndex === 2 ? 50 : stepIndex === 1 ? 40 : 20;

  const isDineIn = order.channel === 'dine_in';
  const isPickup = order.channel === 'pickup';
  const isDelivered = order.statusType === 'delivered' || order.status === '已送达' || order.status === 'DELIVERED' || order.status === '已完成';
  const isRefunded = order.statusType === 'refunded' || order.status === '已退款' || order.status === '已取消';
  const isEnRoute = order.statusType === 'en_route' || order.statusType === 'delivering' || order.status === 'delivering' || order.status === '骑手配送中' || order.status === 'DELIVERING' || order.status === '配送中';

  const isReady = order.statusType === 'ready' || order.status === 'ready' || order.status === 'READY' || order.status === '待取餐' || Boolean(order.statusText?.includes('待取餐'));
  const isCooking = !isDelivered && !isRefunded && !isEnRoute && !isReady;

  const displayStatus = isRefunded
    ? '已退款'
    : isDelivered
    ? '已送达'
    : isEnRoute
    ? '配送中'
    : isReady
    ? '待取餐'
    : isCooking
    ? '现制中'
    : order.statusConfig?.shortLabel || (order.status === 'DELIVERED' ? '已送达' : order.status) || '现制中';

  const StatusIcon = isRefunded
    ? RotateCcw
    : isDelivered
    ? CheckCircle2
    : isEnRoute
    ? Truck
    : isReady
    ? Package
    : Flame;

  // 「刚刚更新」微脉冲指示：原工程依赖组件内定时器/状态签名对比，
  // 独立包中由上游映射层直接下发 isRecentlyUpdated 标记，这里收敛为常量。
  const isStatusRecentlyUpdated = Boolean(order.isRecentlyUpdated || order._justUpdated || order.justUpdated);

  // 取餐核对码统一口径（order.pickupCode 优先，否则由订单号派生）
  const displayCode = getOrGeneratePickupCode(order.orderNo, order.pickupCode);
  // 核销态：order 字段与本地订阅结果取或
  const effectiveVerifiedAt = order.pickupVerifiedAt || localVerifiedAt;

  return (
    <motion.div
      ref={elementRef as any}
      key={`cust-ord-${order.id || order.orderNo || idx}-${idx}-${refreshPulseKey}`}
      initial={{ opacity: 0, y: -24, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.52,
        ease: [0.16, 1, 0.3, 1],
        delay: Math.min(idx * 0.10, 0.5),
      }}
      style={{ willChange: 'transform, opacity' }}
      data-reveal="visible"
      className={`wo-card-reveal transform-gpu bg-white border border-[#e8e8e3] shadow-[0_2px_10px_rgba(0,0,0,0.03),0_1px_2px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] transition-shadow duration-slow w-full divide-y divide-[#f2f2ee] mt-2.5 relative overflow-hidden group/card ${
        !isExpanded ? 'rounded-[4px]' : 'rounded-2xl'
      }`}
    >
      {/* 页面刷新/重载时掠过卡片的激光流光扫光层（动画完成后自动卸载，彻底恢复卡片原始纯净状态） */}
      {isFlashVisible && (
        <motion.div
          key={`flash-${refreshPulseKey}`}
          initial={{ left: '-50%', opacity: 0 }}
          animate={{
            left: '150%',
            opacity: [0, 0.9, 0.9, 0]
          }}
          transition={{
            duration: 0.85,
            ease: [0.16, 1, 0.3, 1],
            delay: Math.min(idx * 0.08, 0.4) + 0.08,
            times: [0, 0.2, 0.75, 1]
          }}
          onAnimationComplete={() => setIsFlashVisible(false)}
          className="absolute inset-y-0 w-36 bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent -skew-x-25 pointer-events-none z-30"
        />
      )}

      {!isExpanded ? (
        /* 折叠状态 (Collapsed State): 紧凑高密度表单行，含缩略图、双行信息、状态胶囊、环形进度与右侧金额 */
        <div
          onClick={() => onToggleExpand(orderKey)}
          className={`px-3.5 ${idx === 0 ? 'py-[11px] pl-[14px] rounded-[6px]' : 'py-2.5'} flex items-center justify-between gap-2.5 bg-white hover:bg-[#fafaf8] transition-colors cursor-pointer select-none group`}
          title="点击整行任意区域展开订单详情"
        >
          {/* 左侧：缩略图 + 双行信息 */}
          <motion.div
            key={`left-${refreshPulseKey}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.42,
              ease: [0.16, 1, 0.3, 1],
              delay: Math.min(idx * 0.10, 0.5) + 0.04,
            }}
            className="flex items-center gap-2.5 min-w-0 flex-1"
          >
            <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-[#f4f4f2] border border-[#e8e8e3] shrink-0">
              <img
                src={getDishImage(order.items?.[0])}
                alt={order.storeName || '餐品'}
                className="w-full h-full object-cover"
              />
              <span
                className={`absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full ring-1 ring-white ${
                  isDelivered
                    ? 'bg-emerald-500'
                    : isRefunded
                    ? 'bg-rose-500'
                    : isEnRoute
                    ? 'bg-sky-500'
                    : 'bg-amber-500'
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              {/* 首行只放单号：宿主单号固定 11 位（如 #UR-DIN-9821），与店名同排时窄屏会被挤成「黑…」，
                  且顾客自己的工单列表里店名恒为同一辆餐车，无需重复；完整店名见展开态头部。 */}
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-bold text-[#111827] tabular-nums truncate">
                  {order.orderNo ? `#${order.orderNo}` : shortStoreName}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] leading-tight mt-0.5 truncate">
                <span className="relative inline-flex items-center overflow-hidden font-semibold text-[#0284c7] truncate">
                  {isDineIn ? (
                    order.tableCode ? `堂食·${order.tableCode}` : '堂食'
                  ) : isPickup ? (
                    `自提·#${order.pickupCode || cleanOrderNo.slice(-4) || '----'}`
                  ) : (
                    <>
                      <span>
                        专送
                        {/* 骑手名在 390px 折叠槽里必然溢出（专送·陈志远 | 12:48 ≈ 100px > 94px 可用宽），宽屏再补 */}
                        {riderShort && <span className="hidden sm:inline">·{riderShort}</span>}
                      </span>
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: '-130%' }}
                        animate={{ x: '230%' }}
                        transition={{
                          repeat: Infinity,
                          repeatDelay: 2.2,
                          duration: 1.1,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="absolute inset-y-0 w-7 bg-gradient-to-r from-transparent via-white/85 to-transparent -skew-x-20 pointer-events-none"
                      />
                    </>
                  )}
                </span>
                <span className="text-[#cbd5e1]">|</span>
                <span className="text-[#64748b] tabular-nums shrink-0">
                  {order.createdAtText || order.time || (order.createdTime ? String(order.createdTime).slice(0, 5) : '—')}
                </span>
              </div>
            </div>
          </motion.div>

          {/* 右侧：状态胶囊 + 环形进度 + 金额与渠道副标 */}
          <div className="flex items-center gap-2.5 shrink-0">
            <motion.span
              key={`status-${displayStatus}-${refreshPulseKey}`}
              initial={{ scale: 0.9, opacity: 0, y: -6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{
                duration: 0.42,
                ease: [0.16, 1, 0.3, 1],
                delay: Math.min(idx * 0.10, 0.5) + 0.08,
              }}
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${
                isDelivered
                  ? 'bg-[#ecfdf5] text-[#059669] border-[#a7f3d0]'
                  : isRefunded
                  ? 'bg-[#fef2f2] text-[#dc2626] border-[#fecaca]'
                  : isEnRoute
                  ? 'bg-[#f0f9ff] text-[#0284c7] border-[#bae6fd]'
                  : 'bg-[#fffdf5] text-[#b45309] border-[#fde68a]'
              }`}
            >
              <StatusIcon className="w-3.5 h-3.5 shrink-0 stroke-[1.8]" />
              <span>{displayStatus}</span>
            </motion.span>

            {/* 环形进度指示器（圆圈注入轨迹动画渲染） */}
            {isDelivered || isReady ? (
              <motion.div
                key={`done-${refreshPulseKey}`}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 520,
                  damping: 16,
                  delay: Math.min(idx * 0.03 + 0.05, 0.2),
                }}
                className="flex items-center gap-1 shrink-0"
              >
                <span className="w-3.5 h-3.5 rounded-full border border-emerald-300 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </span>
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
              </motion.div>
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                {/* 动态注入轨迹圆环 */}
                <div className="relative w-4 h-4 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 -rotate-90 overflow-visible" viewBox="0 0 20 20">
                    {/* 底层浅色底轨 */}
                    <circle
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="2.2"
                    />
                    {/* 注入轨迹动态高亮弧段 */}
                    <motion.circle
                      key={`ring-track-${progressPct}-${refreshPulseKey}`}
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      stroke={isEnRoute ? '#0284c7' : '#ea580c'}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 7.5}
                      initial={{ strokeDashoffset: 2 * Math.PI * 7.5 }}
                      animate={{ strokeDashoffset: 2 * Math.PI * 7.5 * (1 - Math.max(progressPct, 25) / 100) }}
                      transition={{
                        duration: 0.68,
                        ease: [0.16, 1, 0.3, 1],
                        delay: Math.min(idx * 0.03 + 0.05, 0.2),
                      }}
                    />
                  </svg>
                </div>

                {/* 右侧比率数值（如 1/3 或 70%）带弹性入场 */}
                <motion.span
                  key={`pct-val-${progressPct}-${refreshPulseKey}`}
                  initial={{ scale: 0.75, opacity: 0, x: -3 }}
                  animate={{ scale: 1, opacity: 1, x: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 480,
                    damping: 20,
                    delay: Math.min(idx * 0.03 + 0.08, 0.22),
                  }}
                  className="text-[12px] font-black tabular-nums tracking-tight text-[#1e293b]"
                >
                  {isEnRoute ? `${progressPct}%` : `${Math.min(stepIndex, 3)}/3`}
                </motion.span>
              </div>
            )}

            {/* 金额与副标 */}
            <div className="flex flex-col items-end justify-center shrink-0 min-w-[58px] whitespace-nowrap">
              <div className="text-[13px] font-bold text-[#111827] transition-transform duration-200 group-hover:scale-105 group-hover:text-black leading-tight">
                <RollingAmount
                  value={Number(order.totalAmount ?? 0)}
                  triggerKey={`${order.status}-${order.stepIndex}-${refreshPulseKey}`}
                />
              </div>
              <motion.div
                key={`sub-${progressPct}-${refreshPulseKey}`}
                initial={{ y: -4, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{
                  duration: 0.42,
                  ease: [0.16, 1, 0.3, 1],
                  delay: Math.min(idx * 0.10, 0.5) + 0.10,
                }}
                className="text-[10px] font-semibold text-[#059669] leading-tight"
              >
                {isDelivered ? '已闭环' : isDineIn ? '堂食' : isPickup ? '自提' : `${progressPct}%`}
              </motion.div>
            </div>
          </div>
        </div>
      ) : (
        /* 非折叠展开状态 (Expanded State): 显示原卡片信息 */
        <>
          {/* Zone 1: Order Header & Table Info (含悬停/点击展开完整订单号小型下拉菜单) */}
          <div 
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('button') || target.closest('input') || target.closest('a') || target.closest('[role="button"]') || target.closest('.absolute')) {
                return;
              }
              onToggleExpand(orderKey);
            }}
            className="bg-surface-card px-3.5 py-3 relative z-30 cursor-pointer select-none" 
            data-purpose="order-meta-header"
            title="点击表头空白区域可收起卡片"
          >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            {/* 完整订单号交互下拉菜单触发器 */}
            <div
              ref={dropdownRef}
              className="relative inline-block"
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={handleToggleMenu}
                className={`inline-flex items-center whitespace-nowrap bg-[#f4f4f2] hover:bg-[#eaeae6] active:scale-98 text-[#4b4b44] text-[11px] tabular-nums px-2 py-0.5 rounded-custom border transition cursor-pointer select-none group ${
                  isOrderNoMenuOpen ? 'border-black ring-1 ring-black/10 bg-white text-black shadow-2xs' : 'border-[#e5e7eb]'
                }`}
                title="悬停或点击展开完整订单号与链路凭证"
              >
                <span className="text-[#888880] group-hover:text-black transition-colors mr-1">单号</span>
                <span className="font-bold">{order.orderNo ? `#${order.orderNo}` : '#----'}</span>
                <ChevronDown
                  className={`w-3 h-3 ml-1 text-[#888880] group-hover:text-black transition-transform duration-normal ${
                    isOrderNoMenuOpen ? 'rotate-180 text-black' : ''
                  }`}
                />
              </button>

              {/* 小型下拉菜单 (悬停与点击触发) */}
              <AnimatePresence>
                {isOrderNoMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="absolute top-full left-0 mt-1.5 z-50 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-[#e5e5e0] p-3 text-left divide-y divide-[#f2f2ee]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* 顶部指示箭头 */}
                    <div className="absolute -top-1.5 left-5 w-3 h-3 bg-white border-t border-l border-[#e5e5e0] rotate-45 pointer-events-none" />

                    {/* 下拉头部 */}
                    <div className="pb-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Hash className="w-3.5 h-3.5 text-obsidian" />
                        <span className="text-xs font-black text-obsidian tracking-tight">完整订单档案凭证</span>
                      </div>
                      <span className="inline-flex items-center whitespace-nowrap bg-[#f4f4f2] text-[#60605a] text-[10px] px-2 py-0.5 rounded-custom font-medium border border-[#e5e7eb]">
                        {order.channel === 'dine_in' ? '堂食现制' : order.channel === 'pickup' ? '自提取餐' : '极速专送'}
                      </span>
                    </div>

                    {/* 完整业务订单号展示与复制 */}
                    <div className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-[#787770] font-semibold">
                        <span>完整业务订单号</span>
                        <span className="tabular-nums text-[9.5px] text-[#059669] bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                          可追溯
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 bg-[#f8f8f6] p-2 rounded-lg border border-[#e8e8e4]">
                        <span className="tabular-nums text-xs font-bold text-obsidian select-all break-all leading-tight">
                          {fullOrderNo}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(fullOrderNo, 'fullOrderNo', '完整订单号')}
                          className="px-2 py-1 rounded-md bg-white border border-[#dcdcd8] text-[#55554f] hover:text-black hover:bg-neutral-50 active:scale-95 transition cursor-pointer shrink-0 flex items-center gap-1 text-[10.5px] font-bold shadow-2xs"
                          title="一键复制完整订单号"
                        >
                          {copiedKey === 'fullOrderNo' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700 text-[10px]">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#707068]" />
                              <span className="text-[10px]">复制</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 关联流水号与食客 UID */}
                    <div className="py-2.5 space-y-1.5 text-[10.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#787770] shrink-0 font-medium">系统流水号:</span>
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="tabular-nums text-[10px] text-[#40403c] truncate max-w-[150px] select-all bg-[#fafaf8] px-1.5 py-0.5 rounded border border-[#ecece8]">
                            {cloudTraceId}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(cloudTraceId, 'cloudTraceId', '系统流水号')}
                            className="text-[#787770] hover:text-black p-0.5 rounded cursor-pointer"
                            title="复制系统流水号"
                          >
                            {copiedKey === 'cloudTraceId' ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#787770] shrink-0 font-medium">食客 UID:</span>
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="tabular-nums text-[10px] text-emerald-800 truncate max-w-[150px] select-all bg-[#edfcf6] px-1.5 py-0.5 rounded border border-[#bbf7d0]">
                            {fullUid}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(fullUid, 'uid', '食客 UID')}
                            className="text-[#787770] hover:text-black p-0.5 rounded cursor-pointer"
                            title="复制完整食客 UID"
                          >
                            {copiedKey === 'uid' ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#8a8a82] pt-0.5">
                        <span>下单时间: {order.createdTime || '12:20:15'}</span>
                        {order.tableCode ? (
                          <span className="tabular-nums font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                            台位: {order.tableCode}桌
                          </span>
                        ) : order.pickupCode ? (
                          <span className="tabular-nums font-bold text-teal-700 bg-teal-50 px-1.5 py-0.2 rounded border border-teal-200">
                            取餐码: #{order.pickupCode}
                          </span>
                        ) : (
                          <span className="relative overflow-hidden inline-flex items-center font-bold text-sky-700 bg-sky-50 px-1.5 py-0.2 rounded border border-sky-200">
                            <span>雷达专送</span>
                            <motion.span
                              aria-hidden="true"
                              initial={{ x: '-130%' }}
                              animate={{ x: '230%' }}
                              transition={{
                                repeat: Infinity,
                                repeatDelay: 2.2,
                                duration: 1.1,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="absolute inset-y-0 w-6 bg-gradient-to-r from-transparent via-white/90 to-transparent -skew-x-20 pointer-events-none"
                            />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 快捷操作区 */}
                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const allInfo = `【${order.truckName || '流动餐车'}订单凭证】\n业务单号: ${fullOrderNo}\n系统流水: ${cloudTraceId}\n食客UID: ${fullUid}\n渠道: ${order.channel === 'dine_in' ? '堂食现制' : order.channel === 'pickup' ? '自提取餐' : '极速外卖'}\n下单时间: ${order.createdTime || '刚刚'}\n金额: ¥${Number(order.totalAmount || 0).toFixed(2)}`;
                          copyToClipboard(allInfo, 'allInfo', '全量单据档案');
                        }}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#f4f4f0] hover:bg-[#eaeae4] text-[#40403c] hover:text-black text-[10.5px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 border border-[#e2e2dc]"
                      >
                        {copiedKey === 'allInfo' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-700">已复制全量凭证</span>
                          </>
                        ) : (
                          <>
                            <FileText className="w-3 h-3 text-[#707068]" />
                            <span>复制全量凭证</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsOrderNoMenuOpen(false);
                          onTrackRadar(order);
                        }}
                        className="py-1.5 px-3 rounded-lg bg-black hover:bg-neutral-800 text-white text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <span>雷达追踪</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* 与非展开状态完全一致的右侧坐标轴垂直对齐按钮与信息布局 */}
          <div className="flex items-center gap-2 shrink-0">
            <span className={`relative overflow-hidden inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tabular-nums border shrink-0 ${
              isDineIn ? 'bg-amber-50/80 text-amber-800 border-amber-200' : isPickup ? 'bg-sky-50/80 text-sky-800 border-sky-200' : 'bg-emerald-50/80 text-emerald-800 border-emerald-200'
            }`}>
              <span>{isDineIn ? (order.tableCode ? `${order.tableCode}桌` : '堂食座席') : isPickup ? `取餐 #${order.pickupCode || cleanOrderNo.slice(-4) || '8806'}` : '雷达专送'}</span>
              {!isDineIn && !isPickup && (
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-130%' }}
                  animate={{ x: '230%' }}
                  transition={{
                    repeat: Infinity,
                    repeatDelay: 2.2,
                    duration: 1.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute inset-y-0 w-6 bg-gradient-to-r from-transparent via-white/90 to-transparent -skew-x-20 pointer-events-none"
                />
              )}
            </span>

            <span className="text-xs font-bold text-obsidian tabular-nums font-amount">
              ¥{Number(order.totalAmount ?? 0).toFixed(2)}
            </span>

            <button
              type="button"
              onClick={() => onToggleExpand(orderKey)}
              className="w-5 h-5 rounded-full bg-[#f4f4f2] hover:bg-black hover:text-white transition flex items-center justify-center text-[#787770] cursor-pointer shadow-2xs"
              title="点击收起卡片为折叠状态"
            >
              <ChevronUp className="w-3 h-3 transition-transform hover:scale-110" />
            </button>
          </div>
        </div>
      </div>

      {/* Zone 2: Trajectory Pipeline Stepper & Progress Notification */}
      <div className="bg-surface-card px-3.5 py-3" data-purpose="trajectory-pipeline">
        <div className="flex items-center justify-between pb-3 border-b border-[#f2f2ee] gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 shadow-2xs border ${
              isDineIn ? 'bg-[#fffbeb] border-[#fde68a] text-[#b45309]' : isPickup ? 'bg-[#f0f9ff] border-[#bae6fd] text-[#0369a1]' : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
            }`}>
              {isDineIn ? <UtensilsCrossed className="w-3.5 h-3.5" /> : isPickup ? <QrCode className="w-3.5 h-3.5" /> : <Truck className="w-3.5 h-3.5" />}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[13px] font-black text-obsidian tracking-tight block truncate">
                {order.title || order.truckName || '流动餐车'}
              </span>
              <p className="text-[10.5px] text-[#888880] flex items-center gap-1 mt-0.5 truncate">
                <span>{order.distance || (isDineIn ? '前厅堂食台位' : isPickup ? '恒温自提档' : '极速雷达专送')}</span>
                <span className="inline-block w-1 h-1 rounded-full bg-[#d1d5db]" />
                <span>{isDineIn ? `${order.tableCode || '--'}号位专递` : isPickup ? '凭码核销' : '专线直达'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 统一状态与履约进度胶囊 (整合状态与百分比，彻底解决冲突重叠与店名截断) */}
            <span
              className={`inline-flex items-center gap-1.5 font-bold px-2.5 py-0.5 rounded-full text-[10.5px] shrink-0 whitespace-nowrap shadow-2xs transition duration-slow ${
                isStatusRecentlyUpdated
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 ring-2 ring-emerald-400/50 shadow-xs'
                  : isDelivered
                  ? 'bg-[#ecfdf5] text-[#059669] border-[#a7f3d0]'
                  : isRefunded
                  ? 'bg-[#fef2f2] text-[#dc2626] border-[#fecaca]'
                  : isEnRoute
                  ? 'bg-[#f0f9ff] text-[#0284c7] border-[#bae6fd]'
                  : 'bg-[#fffdf5] text-[#b45309] border-[#fde68a]'
              }`}
              title={isStatusRecentlyUpdated ? '订单状态刚刚更新 · 实时同步中' : undefined}
            >
              <StatusIcon className="w-3.5 h-3.5 shrink-0 stroke-[1.8]" />
              <span>{displayStatus}</span>
              {!isRefunded && (
                <span
                  className={`text-[9.5px] tabular-nums font-bold pl-1 border-l ${
                    isDelivered
                      ? 'border-emerald-200/90 text-emerald-700'
                      : isEnRoute
                      ? 'border-sky-200/90 text-sky-700'
                      : 'border-amber-200/90 text-[#b45309]'
                  }`}
                >
                  {progressPct}%
                </span>
              )}
              {isStatusRecentlyUpdated && (
                <span className="text-[9px] font-black text-emerald-700 bg-emerald-100/90 px-1 py-0.2 rounded-full leading-none animate-pulse">
                  刚刚更新
                </span>
              )}
            </span>

            {/* 高质感金额微胶囊 */}
            <div className="inline-flex items-baseline gap-0.5 bg-[#fbfbfa] px-2 py-0.5 rounded-lg border border-[#e8e8e4] shadow-2xs font-amount">
              <span className="text-[10px] text-[#888880] font-medium">¥</span>
              <span className="text-sm font-bold text-obsidian tracking-tight">
                {Number(order.totalAmount ?? 0).toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* 取餐核对码块：自提/堂食在进行中或已完成时展示，实时订阅核销 */}
        {(isPickup || isDineIn) && !isRefunded && (isCooking || isReady || isDelivered) && (
          <div className="px-3.5 py-2.5 border-t border-[#f2f2ee]">
            <div className="flex items-center gap-3 bg-[#fafaf8] border border-[#e8e8e4] rounded-xl px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span className="text-[11px] font-bold text-[#707068]">取餐核对码</span>
                  {effectiveVerifiedAt ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#059669] bg-[#ecfdf5] border border-[#a7f3d0] px-1.5 py-0.2 rounded-full">
                      已核对 ✓
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#a3a39c]">取餐时向店员出示此码</span>
                  )}
                  {order.paymentSettlement === 'offline_pending' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded-full whitespace-nowrap">
                      到店支付 · 待商家核对收款
                    </span>
                  )}
                  {order.paymentSettlement === 'offline_confirmed' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#059669] bg-[#ecfdf5] border border-[#a7f3d0] px-1.5 py-0.2 rounded-full whitespace-nowrap">
                      已收款 ✓
                    </span>
                  )}
                </div>
                <div
                  className={`font-mono text-2xl font-bold tracking-[0.25em] text-[#111827] ${
                    effectiveVerifiedAt ? 'line-through opacity-60' : ''
                  }`}
                >
                  {displayCode}
                </div>
                {effectiveVerifiedAt && (
                  <div className="text-[10px] text-[#059669] mt-0.5 tabular-nums">
                    已于 {effectiveVerifiedAt} 核对
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(displayCode, `pickup-verify-${order.id || cleanOrderNo}`, '取餐核对码')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#dcdcd8] text-[#55554f] hover:text-black hover:bg-neutral-50 active:scale-95 transition cursor-pointer text-[10.5px] font-bold shadow-2xs shrink-0"
                title="复制取餐核对码"
              >
                <Copy className="w-3 h-3" />
                <span>复制</span>
              </button>
            </div>
          </div>
        )}

        {/* Stepper Pipeline */}
        {renderHorizontalSteps(order, stepIndex)}

        {/* Zone 2: 后厨心跳 / 履约状态微组件 */}
        <div className="mt-2.5 flex items-center justify-between gap-2 bg-[#fafaf8] border border-[#e8e8e4] rounded-xl px-2.5 py-1.5 transition-colors">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* 状态呼吸微章 */}
            {isDelivered ? (
              <button
                type="button"
                onClick={() => setIsKitchenLogOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] text-[10.5px] font-bold cursor-pointer hover:border-[#6ee7b7] hover:shadow-2xs active:scale-95 transition shrink-0"
                title="点击打开/收起履约时序与交付日志"
              >
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[1.8]" />
                <span>妥投已送达</span>
                <ChevronRight className={`w-3 h-3 text-[#059669]/70 transition-transform duration-normal ${isKitchenLogOpen ? 'rotate-90' : ''}`} />
              </button>
            ) : isRefunded ? (
              <button
                type="button"
                onClick={() => setIsKitchenLogOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] text-[10.5px] font-bold cursor-pointer hover:border-rose-300 hover:shadow-2xs active:scale-95 transition shrink-0"
                title="点击查看退单详情"
              >
                <RotateCcw className="w-3.5 h-3.5 stroke-[1.8]" />
                <span>已退款关闭</span>
                <ChevronRight className={`w-3 h-3 text-[#dc2626]/70 transition-transform duration-normal ${isKitchenLogOpen ? 'rotate-90' : ''}`} />
              </button>
            ) : isReady ? (
              <button
                type="button"
                onClick={() => setIsKitchenLogOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fffdf5] border border-[#fde68a] text-[#b45309] text-[10.5px] font-bold cursor-pointer hover:border-[#fcd34d] hover:shadow-2xs active:scale-95 transition shrink-0"
                title="点击打开/收起智能保温柜出餐时序抽屉"
              >
                <Package className="w-3.5 h-3.5 stroke-[1.8]" />
                <span>待取餐 · 保温中</span>
                <ChevronRight className={`w-3 h-3 text-[#b45309]/70 transition-transform duration-normal ${isKitchenLogOpen ? 'rotate-90' : ''}`} />
              </button>
            ) : isEnRoute ? (
              <button
                type="button"
                onClick={() => setIsKitchenLogOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f0f9ff] border border-[#bae6fd] text-[#0284c7] text-[10.5px] font-bold cursor-pointer hover:border-[#7dd3fc] hover:shadow-2xs active:scale-95 transition shrink-0"
                title="点击打开/收起专送骑手配送日志"
              >
                <Truck className="w-3.5 h-3.5 stroke-[1.8]" />
                <span>骑手极速配送中</span>
                <ChevronRight className={`w-3 h-3 text-[#0284c7]/70 transition-transform duration-normal ${isKitchenLogOpen ? 'rotate-90' : ''}`} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsKitchenLogOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fffdf5] border border-[#fde68a] text-[#b45309] text-[10.5px] font-bold cursor-pointer hover:border-[#fcd34d] hover:shadow-2xs active:scale-95 transition shrink-0"
                title="点击打开/收起后厨调度与出餐时序抽屉"
              >
                <Flame className="w-3.5 h-3.5 stroke-[1.8]" />
                <span>{order.statusConfig?.shortLabel || '炭火现制中'}</span>
                <ChevronRight className={`w-3 h-3 text-[#b45309]/70 transition-transform duration-normal ${isKitchenLogOpen ? 'rotate-90' : ''}`} />
              </button>
            )}

            {/* 精简状态摘要标签 */}
            <span className="text-[11px] text-[#707068] truncate font-medium">
              {isDelivered
                ? '餐品已妥投交付 · 感谢惠顾'
                : isRefunded
                ? '已全额原路退款 · 流程结束'
                : order.channel === 'dine_in'
                ? '主厨现烤封汁 · 陆续上桌'
                : order.channel === 'pickup'
                ? '出炉打包待入柜'
                : '餐品制作中 · 骑手待就位'}
            </span>
          </div>

          {/* 预计出餐/送达时间标签 */}
          <button
            type="button"
            onClick={() => setIsKitchenLogOpen(true)}
            className="inline-flex items-center gap-1 text-[10px] tabular-nums font-bold text-[#059669] bg-[#ecfdf5] border border-[#a7f3d0] px-2 py-0.5 rounded-custom hover:bg-[#d1fae5] transition-colors cursor-pointer shrink-0"
            title="查看完整流转时序与出餐日志"
          >
            <Clock className="w-2.5 h-2.5 text-[#059669]" />
            <span>
              {isDelivered
                ? `${order.estArrival || order.createdTime || '已送达'}`
                : `预计 ${order.estArrival?.slice(0, 5) || '12:25'}`}
            </span>
          </button>
        </div>

        {/* 后厨链路时序微抽屉 (Kitchen Timeline Log Drawer Popover) */}
        <AnimatePresence>
          {isKitchenLogOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden mt-2 bg-white rounded-xl border border-[#e5e5e0] shadow-sm p-3 text-left space-y-2.5"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-[#f2f2ee]">
                <div className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#ea580c]" />
                  <span className="text-xs font-black text-obsidian tracking-tight">后厨现制调度流水日志</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsKitchenLogOpen(false)}
                  className="text-[11px] text-[#888880] hover:text-black font-medium cursor-pointer"
                >
                  收起日志
                </button>
              </div>

              <div className="space-y-2 text-[11px]">
                <div className="flex items-start gap-2 text-[#40403c]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] mt-1 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-obsidian">工单主厨确认接单</span>
                      <span className="text-[10px] text-[#888880] tabular-nums">12:20:15</span>
                    </div>
                    <p className="text-[#787770] text-[10.5px]">餐车智能中枢分配至炭火炙烤与冷饮档口</p>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-[#40403c]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ea580c] animate-pulse mt-1 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#c2410c]">炭火现制进行中 (当前节点)</span>
                      <span className="text-[10px] text-[#ea580c] tabular-nums font-bold">12:23:40</span>
                    </div>
                    <p className="text-[#787770] text-[10.5px]">和牛小汉堡果木炙烤定型 (进度 75%)，冷萃黑金茉莉提拉米苏装盘中</p>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-[#888880]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#d1d5db] mt-1 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span>{order.channel === 'dine_in' ? '核验上桌' : order.channel === 'pickup' ? '入柜保温待取' : '极速骑手揽送'}</span>
                      <span className="text-[10px] tabular-nums">待触发</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Exception / Refund Alerts if present */}
        {order.statusType === 'refund_pending' && (
          <div className="mt-2 p-2 bg-amber-50/90 border border-amber-200/90 rounded-custom text-xs space-y-1">
            <div className="flex items-center justify-between text-amber-900 font-bold">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>退单申请审核中 (已在节点 {order.refundPassedStep ?? order.stepIndex ?? 1} 提交反馈)</span>
              </span>
              <span className="text-[10px] tabular-nums text-amber-800">{order.refundAppliedAt || '处理中'}</span>
            </div>
            <p className="text-[11px] text-amber-800">
              <strong>退单原因：</strong>{order.refundReason || '临时有事 / 行程变更'} {order.refundFeedback ? `· ${order.refundFeedback}` : ''}
            </p>
          </div>
        )}
        {order.refundStatus === 'rejected' && (
          <div className="mt-2 p-2 bg-rose-50 border border-rose-200/90 rounded-custom text-xs space-y-0.5">
            <div className="flex items-center gap-1 text-rose-900 font-bold">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>退单申请已驳回</span>
            </div>
            <p className="text-[11px] text-rose-800">
              <strong>商家驳回说明：</strong>{order.refundRejectReason || '餐品已进入后厨不可逆制作流程，暂不支持退单'}
            </p>
          </div>
        )}
        {order.statusType === 'refunded' && (
          <div className="mt-2 p-2 bg-neutral-100 border border-neutral-200 rounded-custom text-xs space-y-0.5">
            <div className="flex items-center gap-1 text-neutral-800 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>退款已成功入账</span>
            </div>
            <p className="text-[11px] text-neutral-600">
              已按原支付路径退回 ¥{Number(order.totalAmount || 0).toFixed(2)} 元。
            </p>
          </div>
        )}
      </div>

      {/* Zone 3: 菜品制作看板微型化折叠抽屉 (Compact Dish Tray Accordion) */}
      <div className="bg-surface-card overflow-hidden w-full" data-purpose="dish-production-board">
        <div
          onClick={() => onToggleExpand(orderKey)}
          className="py-2 px-3.5 border-b border-[#f2f2ee] flex items-center justify-between bg-[#fcfcfb] hover:bg-[#f6f6f3] transition-colors cursor-pointer select-none group"
          title={isExpanded ? '点击收起菜品制作抽屉' : '点击展开全部菜品制作明细'}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-5 h-5 rounded-md bg-[#fff7ed] border border-[#fed7aa] flex items-center justify-center shrink-0 shadow-2xs">
              <UtensilsCrossed className="w-3 h-3 text-[#ea580c]" />
            </div>

            <span className="text-xs font-bold text-obsidian tracking-tight whitespace-nowrap">
              {order.channel === 'dine_in' ? '出餐制作' : order.channel === 'pickup' ? '打包出餐' : '出餐进度'}
            </span>

            {/* 菜品微缩实物摄影重叠堆栈 (Food Avatar Stack Preview) */}
            <div className="flex items-center -space-x-1.5 shrink-0 ml-0.5">
              {dishItems.slice(0, 3).map((item: any, iIdx: number) => {
                const imgUrl = getDishImage(item);
                return (
                  <div
                    key={iIdx}
                    className="w-5 h-5 rounded-full overflow-hidden ring-1.5 ring-white bg-[#f0f0ec] shadow-2xs shrink-0"
                    title={item.name}
                  >
                    <img
                      src={imgUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                    />
                  </div>
                );
              })}
            </div>

            {/* 微型菜品进度胶囊 */}
            <span className="inline-flex items-center gap-1 bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] text-[10.5px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
              <span>{servedCount > 0 ? `${servedCount}已上桌` : ''}{cookingCount > 0 ? ` ${cookingCount}现制` : dishItems.length === 0 ? ' 暂无明细' : ' 齐备'}</span>
            </span>

            <span className="text-[10.5px] text-[#888880] tabular-nums whitespace-nowrap hidden sm:inline">
              {dishItems.length === 0 && !order.itemsCount ? '明细待同步' : `共 ${order.itemsCount || dishItems.length} 道`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] text-[#888880] group-hover:text-black font-medium transition-colors">
              {isExpanded ? '收起明细' : '展开制作抽屉'}
            </span>
            <div className="w-5 h-5 rounded-full bg-white border border-[#e5e5e0] flex items-center justify-center group-hover:border-black transition-colors shadow-2xs">
              <ChevronDown className={`w-3 h-3 text-[#888880] group-hover:text-black transition-transform duration-normal ${isExpanded ? 'rotate-180' : ''}`} />
            </div>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="divide-y divide-[#f4f4f0] px-3.5 py-1 bg-white"
            >
              {dishItems.length === 0 && (
                <div className="py-4 text-center text-[11px] text-[#888880]">
                  该订单暂无菜品明细
                </div>
              )}
              {dishItems.map((dishItem: any, itemIdx: number) => {
                const isServed = dishItem.serveStatus === 'served';
                const isReady = dishItem.serveStatus === 'ready_to_serve' || dishItem.serveStatus === 'ready';
                const isStruck = dishItem.isStruckOff === true;
                const isGift = dishItem.isCompensatoryGift === true;
                const dishImg = getDishImage(dishItem);

                return (
                  <article
                    key={itemIdx}
                    className={`py-2.5 flex items-center justify-between gap-3 group/item ${
                      isStruck ? 'bg-red-50/40 px-2 rounded-lg my-1 border border-red-100' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {/* 高清圆角实物美食微缩缩略图 */}
                      <div className="relative w-9.5 h-9.5 rounded-lg overflow-hidden shrink-0 border border-[#e8e8e4] bg-[#f5f5f2] shadow-2xs">
                        <img
                          src={dishImg}
                          alt={dishItem.name}
                          className={`w-full h-full object-cover group-hover/item:scale-105 transition-transform duration-slow ${
                            isStruck ? 'grayscale opacity-60' : ''
                          }`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                        <div
                          className={`absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full border border-white shrink-0 ${
                            isStruck
                              ? 'bg-red-500'
                              : isServed
                              ? 'bg-[#059669]'
                              : isReady
                              ? 'bg-[#0284c7]'
                              : 'bg-[#ea580c] animate-pulse'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4
                            className={`text-xs font-bold truncate ${
                              isStruck
                                ? 'line-through text-neutral-400'
                                : 'text-obsidian group-hover/item:text-black'
                            }`}
                          >
                            {dishItem.name}
                          </h4>
                          <span className="text-[10.5px] tabular-nums font-bold text-[#888880] bg-[#f5f5f4] px-1 py-0.2 rounded">
                            x{dishItem.quantity || 1}
                          </span>
                          {isStruck && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-red-600 text-white shadow-2xs">
                              商家已划菜
                            </span>
                          )}
                          {isGift && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500 text-white shadow-2xs">
                              商家致歉赠送
                            </span>
                          )}
                          {dishItem.addedBy && (
                            <span className="text-[9px] text-neutral-500 bg-neutral-100 px-1 py-0.2 rounded">
                              {dishItem.addedBy}
                            </span>
                          )}
                        </div>

                        {/* 划菜原因与补偿明细 */}
                        {isStruck ? (
                          <div className="mt-1 space-y-0.5">
                            <div className="text-[10px] text-red-700 font-medium">
                              划菜原因：{dishItem.struckOffReason || '后厨沽清'}
                            </div>
                            {dishItem.compensationDetail && (
                              <div className="text-[10px] text-emerald-700 font-bold">
                                补偿方案：{dishItem.compensationDetail}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[10.5px] text-[#888880] mt-0.5 flex items-center gap-1.5">
                            <span className="font-medium text-[#707068]">{dishItem.station || '后厨档口'}</span>
                            <span className="inline-block w-1 h-1 rounded-full bg-[#d1d5db]"></span>
                            <span
                              className={
                                isServed
                                  ? 'text-[#059669] font-medium'
                                  : isReady
                                  ? 'text-[#0284c7] font-medium'
                                  : 'text-[#ea580c] font-medium'
                              }
                            >
                              {isServed
                                ? '已出菜传菜'
                                : isReady
                                ? '出餐已入柜'
                                : '主厨炙烤封汁中'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {isStruck ? (
                      <span className="inline-flex items-center gap-1 bg-red-100 text-red-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-red-300 shrink-0 whitespace-nowrap shadow-2xs">
                        已扣减补偿
                      </span>
                    ) : isServed ? (
                      <span className="inline-flex items-center gap-1 bg-[#ecfdf5] text-[#059669] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#a7f3d0] shrink-0 whitespace-nowrap shadow-2xs">
                        <Check className="w-2.5 h-2.5 text-[#059669]" />
                        已上桌{dishItem.serveTime ? ` ${dishItem.serveTime}` : ''}
                      </span>
                    ) : isReady ? (
                      <span className="inline-flex items-center gap-1 bg-[#fffdf5] text-[#b45309] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#fde68a] shrink-0 whitespace-nowrap shadow-2xs">
                        <Package className="w-2.5 h-2.5 text-[#b45309]" />
                        保温待取
                      </span>
                    ) : (
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="inline-flex items-center gap-1 bg-[#fff7ed] text-[#c2410c] text-[10px] font-bold px-2 py-0.2 rounded-full border border-[#fed7aa] whitespace-nowrap shadow-2xs">
                          <Flame className="w-2.5 h-2.5 text-[#ea580c] animate-pulse" />
                          <span>现制 {dishItem.prepProgress || 75}%</span>
                        </span>
                        <div className="relative w-16 h-1.5 bg-[#f4f4f2] rounded-full overflow-hidden border border-[#e5e7eb]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${dishItem.prepProgress || 75}%` }}
                            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                            className="relative h-full bg-gradient-to-r from-[#ea580c] via-[#f97316] to-[#fb923c] rounded-full overflow-hidden"
                          >
                            {/* 流动高光轨迹动效 */}
                            <motion.span
                              aria-hidden="true"
                              initial={{ x: '-100%' }}
                              animate={{ x: '250%' }}
                              transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                              className="absolute inset-y-0 w-8 bg-gradient-to-r from-transparent via-white/80 to-transparent -skew-x-20 pointer-events-none"
                            />
                          </motion.div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Zone 4: 分段式紧凑多合一操作底栏 (Segmented Compact Action Dock) */}
      <div className="bg-surface-card border-t border-[#f0f0ec] py-2.5 px-3.5 relative w-full flex items-center justify-between gap-2" data-purpose="bottom-control-dock">
        {/* 主交互行为胶囊 (雷达追踪/堂食流转/取餐码) */}
        <button
          type="button"
          onClick={() => {
            if (order.channel === 'pickup') {
              togglePickupQr();
            } else {
              onTrackRadar(order);
            }
          }}
          className="flex-1 h-9.5 bg-[#f1f1f1] hover:bg-[#e8e8e8] text-[#111111] rounded-xl flex items-center justify-center gap-1.5 px-3 active:scale-[0.98] transition cursor-pointer shadow-xs border border-[#e5e5e0] group"
        >
          {order.channel === 'dine_in' ? (
            <UtensilsCrossed className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          ) : order.channel === 'pickup' ? (
            <QrCode className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          ) : (
            <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          )}
          <span className="text-xs font-bold tracking-tight text-[#111111]">
            {order.channel === 'dine_in'
              ? '堂食流转与上菜'
              : order.channel === 'pickup'
              ? isPickupQrOpen
                ? '收起取餐码'
                : '取餐码核销'
              : '极速雷达追踪'}
          </span>
          <ChevronRight className={`w-3 h-3 text-[#666660] transition-transform ${isPickupQrOpen ? 'rotate-90' : 'group-hover:translate-x-0.5'}`} />
        </button>

        {/* 联络室直接触达按钮 (带未读提示) */}
        <button
          type="button"
          aria-label="在线协同客服"
          title="在线协同客服 · 订单联络室"
          onClick={() => onOpenChat(order)}
          className="h-9.5 px-3 rounded-xl border border-[#e5e5e0] bg-[#fafaf8] hover:bg-[#f2f2ee] active:scale-95 text-[#40403c] transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs relative"
        >
          <MessageSquareText className="w-4 h-4 text-[#444440]" />
          <span className="text-xs font-bold hidden sm:inline">联络室</span>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
          </span>
        </button>

        {/* 更多辅助操作小型下拉菜单 (More Actions Popover) */}
        <div ref={moreMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsMoreMenuOpen((prev) => !prev)}
            aria-haspopup="true"
            aria-expanded={isMoreMenuOpen}
            className={`w-9.5 h-9.5 border rounded-xl flex items-center justify-center transition cursor-pointer shadow-2xs ${
              isMoreMenuOpen ? 'bg-black text-white border-black ring-2 ring-black/10' : 'border-[#e5e5e0] bg-[#fafaf8] text-[#55554f] hover:bg-[#f0f0ed] hover:text-black'
            }`}
            title="更多订单支持操作 (退单、发票、凭据)"
          >
            <MoreHorizontal className="w-4 h-4 text-current" />
          </button>

          <AnimatePresence>
            {isMoreMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.95 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="absolute bottom-full right-0 mb-1.5 z-50 w-56 bg-white rounded-xl shadow-xl border border-[#e5e5e0] p-1.5 text-left divide-y divide-[#f2f2ee]"
                onClick={(e) => e.stopPropagation()}
              >
                {/* 菜单列表 */}
                <div className="py-1 space-y-0.5">
                  {/* 出示取餐核销二维码 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      togglePickupQr();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#0284c7] hover:bg-sky-50 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#0284c7] shrink-0" />
                    <span>{isPickupQrOpen ? '收起取餐二维码' : '出示取餐核销二维码'}</span>
                  </button>

                  {/* 退单申请 / 查看退单 */}
                  {order.statusType !== 'refunded' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        onOpenRefund(order);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#dc2626] hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        {order.statusType === 'refund_pending'
                          ? '查看退单审核'
                          : order.nonRefundable
                          ? '不可退单申诉'
                          : '申请退单 / 售后反馈'}
                      </span>
                    </button>
                  )}

                  {/* 电子小票与凭据复制 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      copyToClipboard(
                        `【餐车凭据】单号: #${order.orderNo}\n流水号: ${cloudTraceId}\n金额: ¥${Number(order.totalAmount || 0).toFixed(2)}\n时间: 2026-09-08 12:20`,
                        'receipt',
                        '电子小票单据'
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#40403c] hover:bg-[#f6f6f4] flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <ReceiptText className="w-3.5 h-3.5 text-[#707068] shrink-0" />
                    <span>复制电子小票单据</span>
                  </button>

                  {/* 订单详细日志 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setIsKitchenLogOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#40403c] hover:bg-[#f6f6f4] flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#707068] shrink-0" />
                    <span>后厨流转时序</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 下拉真实二维码取餐/核销小组件 (Dropdown Real QR Code Widget) */}
      <AnimatePresence>
        {isPickupQrOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-[#f0f0ed] bg-[#fbfbf9] overflow-hidden"
          >
            <div className="p-3.5 sm:p-4 space-y-3 text-center">
              {/* 顶部状态条 */}
              <div className="flex items-center justify-between text-[10.5px]">
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
                  </span>
                  <span className="font-bold text-neutral-800">餐车取餐核销小组件</span>
                  <span className="text-sky-700 font-bold bg-sky-50 px-1.5 py-0.2 rounded border border-sky-200 text-[9.5px]">
                    动态防伪凭据
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderQrDataUrl(null);
                      loadOrderQr();
                      toast.success('取餐码防伪凭证已实时刷新');
                    }}
                    className="p-1 rounded-md hover:bg-neutral-200/70 text-[#60605a] hover:text-black transition-colors cursor-pointer flex items-center gap-1 text-[10px] font-medium"
                    title="刷新二维码"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${isGeneratingOrderQr ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">刷新</span>
                  </button>
                </div>
              </div>

              {/* 真实二维码展示区域 */}
              <div className="inline-block relative bg-white p-3 rounded-2xl border border-[#e5e5e0] shadow-xs">
                <div className="absolute top-2 left-2 w-2.5 h-2.5 border-t-2 border-l-2 border-black rounded-tl" />
                <div className="absolute top-2 right-2 w-2.5 h-2.5 border-t-2 border-r-2 border-black rounded-tr" />
                <div className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b-2 border-l-2 border-black rounded-bl" />
                <div className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b-2 border-r-2 border-black rounded-br" />

                {isGeneratingOrderQr || !orderQrDataUrl ? (
                  <div className="w-36 h-36 sm:w-40 sm:h-40 flex flex-col items-center justify-center gap-2 text-neutral-400">
                    <RefreshCw className="w-6 h-6 animate-spin text-neutral-500" />
                    <span className="text-[10.5px] tabular-nums">生成真实取餐二维码中...</span>
                  </div>
                ) : (
                  <div className="relative">
                    <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                      src={orderQrDataUrl}
                      alt={`取餐核销二维码-${cleanOrderNo}`}
                      className="w-36 h-36 sm:w-40 sm:h-40 object-contain mx-auto select-none rounded-md"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-sky-500/70 to-transparent animate-pulse pointer-events-none top-1/2 -translate-y-1/2" />
                  </div>
                )}
              </div>

              {/* 取餐码大字排版与仿真条形码 */}
              <div className="space-y-1.5 max-w-xs mx-auto">
                <div className="h-6 flex items-center justify-center gap-[2px] opacity-80 overflow-hidden px-4">
                  {[4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2].map((w, i) => (
                    <span key={i} className="bg-black inline-block h-full" style={{ width: `${w}px` }} />
                  ))}
                </div>

                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <span className="tabular-nums font-black text-base tracking-widest text-black select-all">
                    取餐码 #{order.pickupCode || cleanOrderNo.slice(-4) || '8806'}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(order.pickupCode || cleanOrderNo.slice(-4) || '8806', 'pickup_code', '取餐码')}
                    className="px-2 py-0.8 rounded-md bg-neutral-100 hover:bg-neutral-200 active:scale-95 text-[#40403c] text-[10px] font-bold transition cursor-pointer flex items-center gap-1 border border-neutral-200/80"
                    title="复制取餐码"
                  >
                    {copiedKey === 'pickup_code' ? (
                      <>
                        <Check className="w-2.5 h-2.5 text-emerald-600" />
                        <span className="text-emerald-700">已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-2.5 h-2.5 text-[#666]" />
                        <span>复制</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* 底部使用提示与收起按钮 */}
              <div className="pt-2 border-t border-[#f0f0ed] flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-[#888880] text-left leading-tight truncate">
                  凭此码或真实二维码在餐车窗口出示核销自提
                </span>
                <button
                  type="button"
                  onClick={() => setIsPickupQrOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-[#40403c] font-bold transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                >
                  <span>收起小组件</span>
                  <ChevronUp className="w-3 h-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
        </>
      )}
    </motion.div>
  );
};
