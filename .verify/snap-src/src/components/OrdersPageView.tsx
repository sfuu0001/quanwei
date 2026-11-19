import React, { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Compass,
  Bell,
  Truck,
  CookingPot,
  Zap,
  CheckCircle2,
  ChevronRight,
  ArrowLeft,
  Clock,
  MapPin,
  Sparkles,
  ShoppingBag,
  CircleDot,
  Check,
  Store,
  DollarSign,
  Cloud,
  RefreshCw,
  Activity,
  AlertCircle,
  XCircle,
  FileText,
  User,
  Search,
  ShieldCheck,
  Filter,
  Package,
  X,
  Phone,
  Bike,
  Receipt,
  ChefHat,
  MessageSquareText,
  UtensilsCrossed,
  PackageCheck,
  Flame,
  Layers,
  QrCode,
  BellRing,
  ChevronDown,
  Loader2,
  SlidersHorizontal
} from 'lucide-react';
import { Order, UserProfile } from '../types';
import { fetchOrdersFromCloudFunction, cancelCloudOrder, updateCloudOrderStatus } from '../utils/cloudbase';
import { CloudFunctionMonitorModal } from './user/CloudFunctionMonitorModal';
import { useToast } from './ui/ToastContext';
import { HorizontalStepsScroller } from './HorizontalStepsScroller';
import { isOrderMatch } from '../utils/orderNormalizer';
import { getOrderStatusConfig, GranularOrderStatus } from '../utils/orderFlowEngine';
import { useDevSimulation } from '../context/DevSimulationContext';
import { SimulationProbe } from './dev/SimulationProbe';
// 性能手术：切断首屏静态依赖，改按需加载（聊天 Modal 仅在打开订单消息中心时动态拉取）
const UnifiedOmniChatModal = lazy(() =>
  import('./chat/UnifiedOmniChatModal').then((m) => ({ default: m.UnifiedOmniChatModal }))
);
import { RealTimeOrderCard } from './RealTimeOrderCard';
// 2026-11-07 工单页整屏换版：新版独立包（AI Studio 重导出）整块接管渲染层，
// 本文件退化为「数据宿主 + 退单/聊天模态」外壳。旧渲染层已移除。
import { WorkOrderPage } from './orders/gongdan/GongdanOrderPage';

// Dynamic Step Node Icon Component for 5-Stage Order Progress (下单、商家接单、骑手取件、配送、送达)
const StepNodeIcon: React.FC<{
  stepIndex: number;
  isCurrent: boolean;
  isCompleted: boolean;
  channel?: string;
  sizeClass?: string;
}> = ({ stepIndex, isCurrent, isCompleted, channel = 'delivery', sizeClass = 'w-3.5 h-3.5' }) => {
  const isDineIn = channel === 'dine_in';
  const isPickup = channel === 'pickup';

  if (isCompleted) {
    switch (stepIndex) {
      case 0:
        return <ShoppingBag className={sizeClass} />;
      case 1:
        return isDineIn || isPickup ? <ChefHat className={sizeClass} /> : <CookingPot className={sizeClass} />;
      case 2:
        return isDineIn ? <Flame className={sizeClass} /> : isPickup ? <Flame className={sizeClass} /> : <Package className={sizeClass} />;
      case 3:
        return isDineIn ? <UtensilsCrossed className={sizeClass} /> : isPickup ? <PackageCheck className={sizeClass} /> : <Bike className={sizeClass} />;
      case 4:
        return <CheckCircle2 className={sizeClass} />;
      default:
        return <Check className={sizeClass} />;
    }
  }

  if (isCurrent) {
    switch (stepIndex) {
      case 0: // 下单
        return (
          <motion.div
            animate={{ scale: [1, 1.18, 0.95, 1] }}
            transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            <ShoppingBag className={`${sizeClass} text-amber-300 drop-shadow-[0_0_6px_rgba(252,211,77,0.9)]`} />
          </motion.div>
        );
      case 1: // 接单排产
        return (
          <motion.div
            animate={{ rotate: [0, -8, 8, -4, 0], y: [0, -1.5, 0] }}
            transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            {isDineIn || isPickup ? (
              <ChefHat className={`${sizeClass} text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]`} />
            ) : (
              <CookingPot className={`${sizeClass} text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]`} />
            )}
          </motion.div>
        );
      case 2: // 现制/打包
        return (
          <motion.div
            animate={{ y: [0, -2, 0], scale: [1, 1.14, 1] }}
            transition={{ repeat: Infinity, duration: 1.7, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            {isDineIn || isPickup ? (
              <Flame className={`${sizeClass} text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]`} />
            ) : (
              <Package className={`${sizeClass} text-sky-300 drop-shadow-[0_0_6px_rgba(125,211,252,0.9)]`} />
            )}
          </motion.div>
        );
      case 3: // 陆续上菜 / 恒温入柜 / 骑手配送
        return (
          <motion.div
            animate={{ x: [0, 2, -1, 0], y: [0, -1, 0] }}
            transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            {isDineIn ? (
              <UtensilsCrossed className={`${sizeClass} text-emerald-300 drop-shadow-[0_0_6px_rgba(110,231,183,0.9)]`} />
            ) : isPickup ? (
              <PackageCheck className={`${sizeClass} text-emerald-300 drop-shadow-[0_0_6px_rgba(110,231,183,0.9)]`} />
            ) : (
              <Bike className={`${sizeClass} text-emerald-300 drop-shadow-[0_0_6px_rgba(110,231,183,0.9)]`} />
            )}
          </motion.div>
        );
      case 4: // 送达 / 齐备 / 已取
        return (
          <motion.div
            animate={{ scale: [1, 1.22, 1], rotate: [0, 6, -6, 0] }}
            transition={{ repeat: Infinity, duration: 1.9, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            <CheckCircle2 className={`${sizeClass} text-emerald-300 drop-shadow-[0_0_8px_rgba(110,231,183,0.95)]`} />
          </motion.div>
        );
      default:
        return <Check className={sizeClass} />;
    }
  }

  // Pending State
  switch (stepIndex) {
    case 0:
      return <ShoppingBag className="w-3 h-3 text-[#9c9b94]" />;
    case 1:
      return isDineIn || isPickup ? <ChefHat className="w-3 h-3 text-[#9c9b94]" /> : <CookingPot className="w-3 h-3 text-[#9c9b94]" />;
    case 2:
      return isDineIn || isPickup ? <Flame className="w-3 h-3 text-[#9c9b94]" /> : <Package className="w-3 h-3 text-[#9c9b94]" />;
    case 3:
      return isDineIn ? <UtensilsCrossed className="w-3 h-3 text-[#9c9b94]" /> : isPickup ? <PackageCheck className="w-3 h-3 text-[#9c9b94]" /> : <Bike className="w-3 h-3 text-[#9c9b94]" />;
    case 4:
      return <CheckCircle2 className="w-3 h-3 text-[#9c9b94]" />;
    default:
      return <span className="w-1.5 h-1.5 rounded-full bg-[#aaa9a0]" />;
  }
};

interface OrdersPageViewProps {
  orders: Order[];
  onOpenRadar?: (orderId?: string) => void;
  onOpenVIP?: () => void;
  onGoToMenu?: () => void;
  onRefreshOrders?: () => void;
  onOrdersUpdated?: (orders: Order[]) => void;
  onApplyRefund?: (orderId: string, reason: string, feedback: string, passedStep: number) => void;
  onOpenMessageCenter?: (orderNo?: string) => void;
  userProfile?: UserProfile;
}

type TabType = 'in_progress' | 'recently_delivered' | 'history';

export const OrdersPageView: React.FC<OrdersPageViewProps> = ({
  orders,
  onOpenRadar,
  onOpenVIP,
  onGoToMenu,
  onRefreshOrders,
  onOrdersUpdated,
  onApplyRefund,
  onOpenMessageCenter,
  userProfile
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabType>('in_progress');
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<any | null>(null);
  const [isPullingCloud, setIsPullingCloud] = useState(false);
  const [isMonitorOpen, setIsMonitorOpen] = useState(false);
  const { isSimulationAllowed, openDevAuthModal } = useDevSimulation();
  const [cancelingOrderId, setCancelingOrderId] = useState<string | null>(null);
  const [chatOrder, setChatOrder] = useState<Order | null>(null);
  // Refund Application Feedback Modal State
  const [refundModalOrder, setRefundModalOrder] = useState<any | null>(null);
  const [refundReason, setRefundReason] = useState<string>('临时有事 / 行程变更');
  const [refundFeedback, setRefundFeedback] = useState<string>('');
  const [isSubmittingRefund, setIsSubmittingRefund] = useState<boolean>(false);

  // UID-based filtering and prefix judgment
  const currentUid = userProfile?.uid || 'tcb_u_88201948';
  const [uidScope, setUidScope] = useState<'my_uid' | 'all'>('my_uid');
  const [uidSearchPrefix, setUidSearchPrefix] = useState<string>('');

  // Filter orders according to UID scope and search prefix
  const scopedOrders = useMemo(() => {
    let list = orders;
    if (uidScope === 'my_uid') {
      list = list.filter((o) => {
        // If order has no userId (legacy/mock), treat as current user's or check if userId matches
        if (!o.userId) return true;
        return (
          o.userId === currentUid ||
          o.userId.startsWith(currentUid) ||
          o.userId === 'tcb_u_88201948' ||
          o.orderNo.includes(currentUid.slice(-4))
        );
      });
    }

    if (uidSearchPrefix.trim()) {
      const prefix = uidSearchPrefix.trim().toLowerCase();
      list = list.filter(
        (o) =>
          (o.userId && o.userId.toLowerCase().includes(prefix)) ||
          o.orderNo.toLowerCase().includes(prefix) ||
          (o.customerName && o.customerName.toLowerCase().includes(prefix)) ||
          (o.userPhone && o.userPhone.includes(prefix))
      );
    }

    if (list.length === 0 && orders.length > 0 && !uidSearchPrefix.trim()) {
      return orders;
    }

    return list;
  }, [orders, uidScope, currentUid, uidSearchPrefix]);

  // Pull orders directly from Cloud Function `orders` / `getOrders`
  const handlePullFromCloudFunction = async () => {
    setIsPullingCloud(true);
    toast.info('正在调用云函数 [orders] 同步最新订单...');
    try {
      const res = await fetchOrdersFromCloudFunction(undefined, uidScope === 'my_uid' ? currentUid : undefined);
      if (res.success && res.orders) {
        if (onOrdersUpdated) {
          onOrdersUpdated(res.orders);
        }
        toast.success(`云函数 [${res.functionName || 'orders'}] 同步成功`, `已同步 UID: ${currentUid.slice(-6)} 下的 ${res.orders.length} 笔订单`);
      } else {
        toast.info('已拉取本地双轨订单', '云函数暂未部署或受网络保护，已启用本地持久化存储');
      }
    } catch (err: any) {
      toast.error('拉取异常', err?.message);
    } finally {
      setIsPullingCloud(false);
      if (onRefreshOrders) onRefreshOrders();
    }
  };

  // Handle Cancel / Refund via Cloud Function
  const handleCancelOrder = async (orderId: string, orderNo: string) => {
    if (!window.confirm(`确定要取消订单 #${orderNo} 吗？款项将原路退回至账户。`)) {
      return;
    }
    setCancelingOrderId(orderId);
    try {
      await cancelCloudOrder(orderId, '用户主动申请退单');
      toast.success(`订单 #${orderNo} 已取消`, '云函数 [cancelOrder] 已同步处理退款');
      if (onRefreshOrders) onRefreshOrders();
    } catch (err: any) {
      toast.error('取消失败', err?.message);
    } finally {
      setCancelingOrderId(null);
    }
  };

  const handleTrackRadar = (order: any) => {
    if (onOpenRadar) {
      onOpenRadar(order.orderNo || order.id);
    } else {
      setSelectedOrderDetail(order);
    }
  };

  const handleBellClick = () => {
    toast.success('订单实时状态推送已开启', '已启用自动监听与状态声效提醒');
  };

  // Horizontal Step Nodes Flow Component with 5 states (Read-only for client security & anti-tampering)
  const renderHorizontalSteps = (order: any, stepIndex: number) => {
    return <HorizontalStepsScroller order={order} stepIndex={stepIndex} />;
  };

  // 新版工单页的三个外链出口（保持与旧渲染层一致的行为）
  const handleOpenMessageCenter = (orderNo?: string) => {
    if (onOpenMessageCenter) {
      onOpenMessageCenter(orderNo);
      return;
    }
    // App 未传 onOpenMessageCenter 时，回落到本页的订单联络室模态（线上真实路径）
    const target = orders.find((o) => String(o.orderNo) === String(orderNo) || String(o.id) === String(orderNo));
    if (target) setChatOrder(target);
  };

  const handleOpenRefundModal = (viewOrder: any) => {
    setRefundModalOrder(viewOrder);
    setRefundReason(viewOrder?.refundReason || '临时有事 / 行程变更');
    setRefundFeedback(viewOrder?.refundFeedback || '');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="w-full min-h-full flex-1 flex flex-col"
    >
      <WorkOrderPage
        orders={orders}
        userProfile={userProfile}
        onGoToMenu={onGoToMenu}
        onOpenVIP={onOpenVIP}
        onOpenMessageCenter={handleOpenMessageCenter}
        onTrackRadar={(orderNo) => onOpenRadar?.(orderNo)}
        onRefreshOrders={handlePullFromCloudFunction}
        onApplyRefund={handleOpenRefundModal}
      />

      {/* Cloud Function Telemetry Monitor Modal */}
      <CloudFunctionMonitorModal
        isOpen={isMonitorOpen}
        onClose={() => setIsMonitorOpen(false)}
        userProfile={userProfile}
        orders={orders}
        onOrdersUpdated={onOrdersUpdated}
      />

      {/* Customer Refund Application & Feedback Modal (客户端退单申请反馈) */}
      <AnimatePresence>
        {refundModalOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 10 }}
              transition={{ type: 'spring', stiffness: 450, damping: 30 }}
              className="bg-white rounded-2xl max-w-md w-full p-4 shadow-xl border border-neutral-200 space-y-3.5 max-h-[90vh] overflow-y-auto"
            >
              {/* Header */}
              <div className="flex items-start justify-between border-b border-neutral-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-neutral-900 flex items-center gap-1.5">
                    <AlertCircle className="w-5 h-5 text-rose-600" />
                    <span>退单申请与服务反馈</span>
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    订单号 #{refundModalOrder.orderNo} · {refundModalOrder.title || '黑曜石流动餐车'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundModalOrder(null)}
                  className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Non-Refundable Warning if Merchant Locked the Order */}
              {refundModalOrder.nonRefundable ? (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-rose-900 font-black text-sm">
                    <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>商家已设置该订单为【不可退单】</span>
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    餐车主理人已针对本订单启用不可退单保护（可能由于定制餐品或不可逆备料）。客户端不可直接退款，如确需退单协商，请联系商家由商家端后台审核操作。
                  </p>
                  <div className="pt-1 flex gap-2">
                    <a
                      href="tel:13818299201"
                      className="flex-1 py-2 px-3 bg-rose-600 text-white rounded-lg text-xs font-black flex items-center justify-center gap-1.5 hover:bg-rose-700 transition-colors shadow-2xs"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>致电餐车主理人 (138-1829-9201)</span>
                    </a>
                  </div>
                </div>
              ) : null}

              {/* Passed Step Node Diagram (退单时必须在已经经过的状态节点退单) */}
              <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-neutral-700">当前经过的状态节点：</span>
                  <span className="tabular-nums text-emerald-800 font-bold bg-emerald-100/80 px-2 py-0.5 rounded text-[11px]">
                    {refundModalOrder.stepIndex === 0
                      ? '节点 0: 下单支付'
                      : refundModalOrder.stepIndex === 1
                      ? '节点 1: 商家接单制作'
                      : refundModalOrder.stepIndex === 2
                      ? '节点 2: 出餐待取'
                      : refundModalOrder.stepIndex === 3
                      ? '节点 3: 骑手配送中'
                      : '节点 4: 已送达'}
                  </span>
                </div>

                {/* Step indicator pills */}
                <div className="grid grid-cols-5 gap-1 text-center text-[10px] font-bold">
                  {[
                    { name: '下单', icon: <ShoppingBag className="w-3 h-3 mx-auto mb-0.5" /> },
                    { name: '接单制作', icon: <CookingPot className="w-3 h-3 mx-auto mb-0.5" /> },
                    { name: '出餐待取', icon: <Package className="w-3 h-3 mx-auto mb-0.5" /> },
                    { name: '配送中', icon: <Bike className="w-3 h-3 mx-auto mb-0.5" /> },
                    { name: '已送达', icon: <CheckCircle2 className="w-3 h-3 mx-auto mb-0.5" /> }
                  ].map((stepItem, sIdx) => {
                    const currentPassed = (refundModalOrder.stepIndex ?? 1);
                    const isCurrent = currentPassed === sIdx;
                    const isPassed = currentPassed >= sIdx;
                    return (
                      <div
                        key={sIdx}
                        className={`p-1.5 rounded-lg border transition flex flex-col items-center justify-center ${
                          isCurrent
                            ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                            : isPassed
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-neutral-100 text-neutral-400 border-neutral-200'
                        }`}
                      >
                        {stepItem.icon}
                        <div className="text-[9px] opacity-80">节点 {sIdx}</div>
                        <div className="truncate">{stepItem.name}</div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-neutral-500">
                  系统将记录您在【节点 {refundModalOrder.stepIndex ?? 1}】提交退单申请，供商家审核核算。
                </p>
              </div>

              {/* Refund Application Form (客户端只能做申请反馈) */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-neutral-700">
                  退单主要原因 (单选)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: '送达超时 / 配送延迟', color: 'sky' },
                    { id: '临时有事 / 行程变更', color: 'amber' },
                    { id: '餐品口味 / 错送漏送', color: 'rose' },
                    { id: '地址填错 / 重新下单', color: 'emerald' },
                    { id: '误触多下单', color: 'indigo' },
                    { id: '其他问题反馈', color: 'neutral' }
                  ].map((item) => {
                    const isSelected = refundReason === item.id;
                    const colorMap: Record<string, string> = {
                      sky: 'bg-sky-50/70 border-2 border-sky-500 text-sky-600 font-bold shadow-2xs',
                      amber: 'bg-amber-50/70 border-2 border-amber-500 text-amber-600 font-bold shadow-2xs',
                      rose: 'bg-rose-50/70 border-2 border-rose-500 text-rose-600 font-bold shadow-2xs',
                      emerald: 'bg-emerald-50/70 border-2 border-emerald-500 text-emerald-600 font-bold shadow-2xs',
                      indigo: 'bg-indigo-50/70 border-2 border-indigo-500 text-indigo-600 font-bold shadow-2xs',
                      neutral: 'bg-neutral-100 border-2 border-neutral-600 text-black font-bold shadow-2xs'
                    };

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setRefundReason(item.id)}
                        className={`p-2 rounded-xl text-xs text-left transition border cursor-pointer ${
                          isSelected
                            ? colorMap[item.color]
                            : 'bg-[#fafaf8] text-neutral-700 border-neutral-200 hover:bg-neutral-100 font-medium'
                        }`}
                      >
                        {item.id}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1 pt-1">
                  <label className="block text-xs font-bold text-neutral-700">
                    详细说明与反馈建议 (将同步至商家后台)
                  </label>
                  <textarea
                    rows={3}
                    value={refundFeedback}
                    onChange={(e) => setRefundFeedback(e.target.value)}
                    placeholder="请详细描述您遇到的问题或退款理由，以便餐车主理人快速审核处理..."
                    className="w-full p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl text-xs text-neutral-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-black transition resize-none"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center gap-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setRefundModalOrder(null)}
                  className="flex-1 py-2.5 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  返回
                </button>

                <button
                  type="button"
                  disabled={isSubmittingRefund || refundModalOrder.nonRefundable}
                  onClick={async () => {
                    if (refundModalOrder.nonRefundable) {
                      toast.error('该订单不可退单', '请直接致电商家沟通！');
                      return;
                    }
                    setIsSubmittingRefund(true);
                    try {
                      const stepIdx = refundModalOrder.stepIndex ?? 1;
                      if (onApplyRefund) {
                        onApplyRefund(refundModalOrder.id || refundModalOrder.orderNo, refundReason, refundFeedback, stepIdx);
                      } else {
                        // fallback to cancelCloudOrder or direct state update
                        await cancelCloudOrder(refundModalOrder.id, refundReason);
                        toast.success('退单申请已提交', `已在节点 ${stepIdx} 提交反馈，等待商家审核处理`);
                      }
                      setRefundModalOrder(null);
                    } catch (err: any) {
                      toast.error('提交失败', err.message || '网络连接异常');
                    } finally {
                      setIsSubmittingRefund(false);
                    }
                  }}
                  className={`flex-1 py-2.5 px-3 text-white rounded-xl text-xs font-black transition shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer ${
                    refundModalOrder.nonRefundable
                      ? 'bg-neutral-400 cursor-not-allowed opacity-60'
                      : 'bg-rose-600 hover:bg-rose-700 active:scale-[0.99]'
                  }`}
                >
                  {isSubmittingRefund ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{refundModalOrder.nonRefundable ? '商家已锁定退单' : '提交退单申请与反馈'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 订单三端即时气泡联络室 (消息中心) */}
      {chatOrder && (
        <Suspense fallback={null}>
          <UnifiedOmniChatModal
            isOpen={!!chatOrder}
            onClose={() => setChatOrder(null)}
            order={chatOrder}
            orderNo={chatOrder.orderNo}
            viewerRole="user"
            showToast={(msg) => toast.info(msg)}
          />
        </Suspense>
      )}
    </motion.div>
  );
};
