import React, { useState, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Package,
  X,
  Phone,
  Bike,
  ShoppingBag,
  CookingPot
} from 'lucide-react';
import { Order, UserProfile } from '../types';
import { cancelCloudOrder } from '../utils/cloudbase';
import { useToast } from './ui/ToastContext';
// 性能手术：切断首屏静态依赖，改按需加载（聊天 Modal 仅在打开订单消息中心时动态拉取）
const UnifiedOmniChatModal = lazy(() =>
  import('./chat/UnifiedOmniChatModal').then((m) => ({ default: m.UnifiedOmniChatModal }))
);
// 2026-11-07 工单页整屏换版：新版独立包（AI Studio 重导出）整块接管渲染层，
// 本文件退化为「数据宿主 + 退单/聊天模态」外壳。旧渲染层已移除。
//
// 【2026-11-18 数据接线审计】本文件此前残留的死代码 / 数据污染源已全部清除
// （详见 docs/食客端工单页数据接线审计-2026-11-18.md）：
//   · 删除 StepNodeIcon（114 行旧进度图标组件，零引用）
//   · 删除第二套 uid 过滤（uidScope / uidSearchPrefix / scopedOrders，计算结果从未被使用）
//   · 删除 handleCancelOrder / handleBellClick / handleTrackRadar / renderHorizontalSteps（零调用）
//   · 删除「刷新」的 fetchOrdersFromCloudFunction 通道 —— TCB 通道默认停用（TCB_CLOUD_ENABLED=false），
//     该函数必然降级返回 INITIAL_ORDERS 演示种子，再经 onRefreshOrders 合并进真实列表，
//     这是「假订单污染真实工单页」的真实来源。现在刷新只走宿主 pullTruckOrders（真云端 truck_orders）。
//   · 删除永远打不开的 CloudFunctionMonitorModal（isMonitorOpen 从未被置 true）
import { WorkOrderPage } from './orders/gongdan/GongdanOrderPage';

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
  const [chatOrder, setChatOrder] = useState<Order | null>(null);
  // Refund Application Feedback Modal State
  const [refundModalOrder, setRefundModalOrder] = useState<any | null>(null);
  const [refundReason, setRefundReason] = useState<string>('临时有事 / 行程变更');
  const [refundFeedback, setRefundFeedback] = useState<string>('');
  const [isSubmittingRefund, setIsSubmittingRefund] = useState<boolean>(false);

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

  /** 刷新：只走宿主真实云端通道（App.pullTruckOrders → truck_orders 表）。 */
  const handleRefresh = () => {
    if (!onRefreshOrders) {
      toast.info('刷新入口未接线', '当前视图未提供云端刷新通道');
      return;
    }
    onRefreshOrders();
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
        onRefreshOrders={handleRefresh}
        onApplyRefund={handleOpenRefundModal}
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
                        // fallback：宿主未提供退单入口时，直接走云端取消（状态机内部会按 pending 判定为取消/申请）
                        await cancelCloudOrder(refundModalOrder.id || refundModalOrder.orderNo, refundReason);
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
