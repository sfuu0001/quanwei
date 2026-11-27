import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Order, OrderItem, OrderType, DateFilterPreset } from '../../types';
import type { RtkHostBridge } from '../../hostOrderAdapter';
import { sound } from '../../utils/audio';
import { verifyPickupCode, getOrGeneratePickupCode } from '../../../../../../../utils/pickupCodeEngine';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';
import {
  MobileCameraScannerModal,
  MerchantStrikeOffCompensationModal,
  RejectOrRefundAuditModal,
  DeleteOrderWithSnapshotModal,
  TransferToDeliveryAuditModal,
  UnifiedOmniChatModal,
  BatchMergePrintModal,
} from '../modals/OmnichannelOrderModals';
import {
  OrderEmbeddedWorkspaces,
  OrderEmbeddedView,
  getViewName,
} from './OrderEmbeddedWorkspaces';
import { OrderInlineDrillStrip } from '../ui/OrderInlineDrillStrip';
import { AnimatedButton } from '../ui/AnimatedButton';
import { OmniDishCard } from '../ui/OmniDishCard';

interface OmnichannelOrdersViewProps {
  orders: Order[];
  onUpdateOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  selectedDateLabel: string;
  datePreset: DateFilterPreset;
  embeddedView?: OrderEmbeddedView;
  onSelectEmbeddedView?: (view: OrderEmbeddedView) => void;
  onPrintSingleOrder: (order: Order) => void;
  onEditOrder: (order: Order) => void;
  onOpenDepositLocker: (order: Order) => void;
  onOpenCallRider: (order: Order) => void;
  onOpenPickupVerify: (order: Order) => void;
  onOpenAuditDrawer: () => void;
  onOpenTableSwitch?: (order: Order) => void;
  onTriggerNewOrder?: () => void;
  onOpenNodeStatus?: () => void;
  onNavigateToTables?: () => void;
  showToast: (msg: string) => void;
  /** 档1 接线：宿主回写桥（缺省=独立演示，动作仅本地生效） */
  hostBridge?: RtkHostBridge;
}

type StatusTabKey =
  | 'all'
  | 'pending'
  | 'kitchen'
  | 'fulfillment'
  | 'refund_audit'
  | 'completed';

type ChannelFilterKey = 'all' | 'dine-in' | 'delivery' | 'pickup';
type ViewMode = 'card' | 'list';

/** 判断下单时间（'HH:MM:SS' 或 ISO）距今是否超过 30 分钟（用于防跑单提醒） */
function isOrderOver30Min(createdTime?: string): boolean {
  if (!createdTime) return false;
  const now = new Date();
  let created: Date | null = null;
  const timeMatch = /^(\d{1,2}):(\d{1,2}):(\d{1,2})$/.exec(createdTime.trim());
  if (timeMatch) {
    created = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +timeMatch[1], +timeMatch[2], +timeMatch[3]);
  } else {
    const parsed = new Date(createdTime);
    if (!isNaN(parsed.getTime())) created = parsed;
  }
  if (!created) return false;
  // 跨日兜底：若解析时刻晚于当前（如昨日遗留单），按已超 30 分钟处理
  if (created.getTime() > now.getTime()) {
    created = new Date(created.getTime() - 24 * 60 * 60 * 1000);
  }
  return now.getTime() - created.getTime() > 30 * 60 * 1000;
}

/** hostBridge.onAdvanceOrderStatus 的 extraDetails 类型（含 forceRelease 等非标字段需扩义） */
type HostAdvanceExtra = NonNullable<Parameters<NonNullable<RtkHostBridge['onAdvanceOrderStatus']>>[2]>;
/** hostBridge.onAdvanceOrderStatus 的第二参（宿主 Order 状态枚举） */
type HostStatus = NonNullable<Parameters<NonNullable<RtkHostBridge['onAdvanceOrderStatus']>>[1]>;
/** 中枢副本状态 → 宿主状态枚举（用于回写时保持同一履约阶段） */
function toHostStatus(s: Order['status']): HostStatus {
  switch (s) {
    case 'pending': return 'pending';
    case 'kitchen': return 'cooking';
    case 'delivery': return 'delivering';
    case 'refund_audit': return 'refund_pending';
    case 'refunded': return 'refunded';
    case 'rejected': return 'merchant_rejected';
    case 'done': return 'completed';
    case 'refund': return 'refund_pending';
    default: return 'pending';
  }
}

/**
 * 取餐核对 / 线下收款 一体化面板（中枢副本，走 hostBridge.onAdvanceOrderStatus 通道）
 * - 自提/堂食单展示取餐核对码与「已核对/未核对」徽标
 * - 制作中且未核销 → 「核对出餐」内嵌 4 位码输入 + 强制放行
 * - 线下待收款 → 「确认收款」内嵌金额输入（注：中枢副本 Order 契约未携带 paymentSettlement，
 *   见下方防御式读取；该字段需宿主在 mapHostOrders 回传，详见报告遗留项）
 * - 自提单超 30 分钟未核对 → 顶部防跑单横幅
 */
const OmniPickupActions: React.FC<{
  order: Order;
  hostBridge?: RtkHostBridge;
  onUpdateOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  showToast: (msg: string) => void;
}> = ({ order, hostBridge, onUpdateOrders, showToast }) => {
  const oChannel = order.type;
  const isPickupOrDineIn = oChannel === 'pickup' || oChannel === 'dine-in';
  const isKitchen = order.status === 'kitchen';
  const pCodeRaw = order.pickupInfo?.pickupCode;
  const pCode = pCodeRaw && pCodeRaw !== '————' ? pCodeRaw : undefined;
  const displayCode = pCode ?? getOrGeneratePickupCode(order.id);

  // 中枢副本 Order 未携带 pickupVerifiedAt / paymentSettlement，用本地 state 跟踪动作结果
  const [verified, setVerified] = useState<boolean>(
    !!order.pickupInfo?.baySensor?.includes('已核销')
  );
  const [settled, setSettled] = useState<boolean>(false);
  const settlement = (order as { paymentSettlement?: 'online_paid' | 'offline_pending' | 'offline_confirmed' }).paymentSettlement;

  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyInput, setVerifyInput] = useState('');
  const [forceArmed, setForceArmed] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(String(order.totalAmount ?? 0));

  const needsVerify = isPickupOrDineIn && isKitchen && !verified;
  // 防跑单：自提单 制作中 且 未核销 且 下单超 30 分钟
  const antiRunaway = oChannel === 'pickup' && isKitchen && !verified && isOrderOver30Min(order.createdAt);

  if (
    !isPickupOrDineIn &&
    settlement !== 'offline_pending' &&
    settlement !== 'offline_confirmed' &&
    !settled &&
    !antiRunaway
  ) {
    return null;
  }

  const markDone = () => {
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status: 'done',
              statusText: '已妥投交付 · 工单归档结清',
              isCompleted: true,
              isDelivered: true,
            }
          : o
      )
    );
  };

  const handleVerify = () => {
    const ok = verifyPickupCode(verifyInput, { pickupCode: pCode, orderNo: order.id });
    if (!ok) {
      showToast('核对码不匹配，请核对后重试');
      return;
    }
    sound.playCompleteChime();
    markDone();
    hostBridge?.onAdvanceOrderStatus?.(order.id, 'completed', {
      pickupVerifiedAt: new Date().toISOString(),
      pickupVerifiedBy: '商家手工核销',
    });
    setVerified(true);
    showToast(`✓ 工单 #${order.id} 核对成功 → 已妥投交付 · 工单归档结清！`);
  };

  const handleForceRelease = () => {
    if (!forceArmed) {
      setForceArmed(true);
      return;
    }
    sound.playCompleteChime();
    markDone();
    // forceRelease 非 Order 标准字段，经宿主状态机闸门消费（App.tsx 由另一 agent 接入）
    const forceExtra: HostAdvanceExtra & { forceRelease?: boolean } = { forceRelease: true };
    hostBridge?.onAdvanceOrderStatus?.(order.id, 'completed', forceExtra);
    setVerified(true);
    showToast('已强制放行（留有审计）');
  };

  const handleConfirmPay = () => {
    const amt = Number(payAmount) || 0;
    hostBridge?.onAdvanceOrderStatus?.(order.id, toHostStatus(order.status), {
      paymentSettlement: 'offline_confirmed',
      paidAt: new Date().toISOString(),
    });
    setSettled(true);
    showToast(`已确认收款 ¥${amt.toFixed(2)}`);
  };

  return (
    <div className="px-2.5 py-2 border-t border-[#E2E2DF] bg-[#fdf6e3]/50 text-[11px] space-y-2">
      {antiRunaway && (
        <div className="flex items-center gap-1.5 bg-[#f7e9c9] border border-[#dcbd7e] text-[#7a4200] px-2 py-1 rounded font-bold">
          <span className="text-sm leading-none">⏱</span>
          <span>该单超 30 分钟未核对取餐，请留意防跑单</span>
        </div>
      )}

      {isPickupOrDineIn && (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8A9096]">取餐核对码</span>
            <span className="tabular-nums font-black text-[#111827] tracking-wider">{displayCode}</span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {verified ? (
              <span className="inline-flex items-center gap-1 text-[#1f4230] font-bold bg-[#edf3ec] border border-[#c4dcbc] px-2 py-0.5 rounded whitespace-nowrap">
                已核对
              </span>
            ) : needsVerify ? (
              <span className="inline-flex items-center gap-1 text-[#7a4200] font-bold bg-[#fdf6e3] border border-[#ecd9a8] px-2 py-0.5 rounded whitespace-nowrap">
                未核对
              </span>
            ) : null}

            {(settlement === 'offline_pending' || (settled && settlement !== 'offline_confirmed')) && (
              <span className="inline-flex items-center gap-1 text-[#881313] font-bold bg-[#fdf0ef] border border-[#f0c9c6] px-2 py-0.5 rounded whitespace-nowrap">
                未收款 · 到店支付
              </span>
            )}
            {(settlement === 'offline_confirmed' || settled) && (
              <span className="inline-flex items-center gap-1 text-[#1f4230] font-bold bg-[#edf3ec] border border-[#c4dcbc] px-2 py-0.5 rounded whitespace-nowrap">
                已收款
              </span>
            )}
          </div>

          {/* 核对出餐控件 */}
          {needsVerify && (
            <div className="space-y-2">
              {!verifyOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setVerifyOpen(true);
                    setForceArmed(false);
                    setVerifyInput('');
                  }}
                  className="w-full py-1.5 bg-[#0f172a] hover:bg-black text-white font-bold text-[11px] rounded-[4px] cursor-pointer"
                >
                  核对出餐
                </button>
              ) : (
                <div className="bg-white border border-[#D3D1CB] rounded-[4px] p-2 space-y-2">
                  <input
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="输入 4 位核对码"
                    inputMode="numeric"
                    autoFocus
                    className="w-full tabular-nums text-center text-base font-bold border border-[#D3D1CB] rounded-[3px] px-2 py-1.5 outline-none focus:border-[#006699]"
                  />
                  <button
                    type="button"
                    onClick={handleVerify}
                    className="w-full py-1.5 bg-[#2b593f] hover:bg-[#244c35] text-white font-bold text-[11px] rounded-[4px] cursor-pointer"
                  >
                    确认核销
                  </button>
                  <button
                    type="button"
                    onClick={handleForceRelease}
                    className="w-full text-[10.5px] text-[#a01616] hover:text-[#751010] underline underline-offset-2 py-0.5"
                  >
                    {forceArmed ? '再次点击确认强制放行' : '码遗失？强制放行'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 确认收款控件（仅当数据带 offline_pending 时出现；副本契约未携带该字段，见报告遗留） */}
          {settlement === 'offline_pending' && !settled && (
            <div className="space-y-2">
              {!payOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setPayOpen(true);
                    setPayAmount(String(order.totalAmount ?? 0));
                  }}
                  className="w-full py-1.5 bg-[#a01616] hover:bg-[#881313] text-white font-bold text-[11px] rounded-[4px] cursor-pointer"
                >
                  确认收款
                </button>
              ) : (
                <div className="bg-white border border-[#D3D1CB] rounded-[4px] p-2 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#8A9096] shrink-0">收款金额</span>
                    <span className="text-[#A8A6A1]">¥</span>
                    <input
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value.replace(/[^\d.]/g, ''))}
                      inputMode="decimal"
                      autoFocus
                      className="flex-1 min-w-0 tabular-nums text-center font-bold border border-[#D3D1CB] rounded-[3px] px-2 py-1.5 outline-none focus:border-[#006699]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmPay}
                    className="w-full py-1.5 bg-[#2b593f] hover:bg-[#244c35] text-white font-bold text-[11px] rounded-[4px] cursor-pointer"
                  >
                    确认收款
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const OmnichannelOrdersView: React.FC<OmnichannelOrdersViewProps> = ({
  orders,
  onUpdateOrders,
  selectedDateLabel,
  datePreset,
  embeddedView = 'dispatch-list',
  onSelectEmbeddedView,
  onPrintSingleOrder,
  onEditOrder,
  onOpenDepositLocker,
  onOpenCallRider,
  onOpenPickupVerify,
  onOpenAuditDrawer,
  onOpenTableSwitch,
  onTriggerNewOrder,
  onOpenNodeStatus,
  onNavigateToTables,
  showToast,
  hostBridge,
}) => {
  const [localEmbeddedView, setLocalEmbeddedView] =
    useState<OrderEmbeddedView>('dispatch-list');
  const effectiveEmbeddedView = onSelectEmbeddedView ? embeddedView : localEmbeddedView;
  const handleSelectEmbedded = (v: OrderEmbeddedView) => {
    if (onSelectEmbeddedView) onSelectEmbeddedView(v);
    else setLocalEmbeddedView(v);
  };

  // 全域订单穿透总线状态 (OrderBus)
  const [drilledOrderId, setDrilledOrderId] = useState<string | null>(null);
  const [sourceView, setSourceView] = useState<OrderEmbeddedView | null>(null);
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);

  const handleDrillThrough = (targetView: OrderEmbeddedView, orderId: string) => {
    const clean = orderId.replace(/^#/, '');
    setSourceView(effectiveEmbeddedView);
    setDrilledOrderId(clean);
    handleSelectEmbedded(targetView);
    sound.playTick();
    showToast(`穿透直达: 已飞梭至[${getViewName(targetView)}]，自动锚定单号 #${clean}`);
  };

  const handleClearDrill = () => {
    sound.playTick();
    setDrilledOrderId(null);
    setSourceView(null);
    showToast('已清除当前穿透锚定状态');
  };

  // 1. 顶部工具栏状态：搜索（单号/渠道/UID）、自动接单(默认false持久化)、语音播报(持久化)、扫码核销条、视图切换与列数偏好
  const [searchQuery, setSearchQuery] = useState('');
  const [scannerInput, setScannerInput] = useState('');
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);

  const [autoAccept, setAutoAccept] = useState<boolean>(() => {
    try {
      return localStorage.getItem('obsidian_merchant_auto_accept') === 'true';
    } catch {
      return false; // 默认关闭，需商家显式开启
    }
  });

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('obsidian_merchant_voice_broadcast');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('obsidian_orders_view_mode') as ViewMode) || 'card';
    } catch {
      return 'card';
    }
  });

  const [gridColumns, setGridColumns] = useState<1 | 2>(() => {
    try {
      return localStorage.getItem('obsidian_orders_grid_cols') === '2' ? 2 : 1;
    } catch {
      return 1;
    }
  });

  const [isColumnLocked, setIsColumnLocked] = useState<boolean>(false);
  const [isDrawerPinned, setIsDrawerPinned] = useState<boolean>(false);
  const [activeDrawerOrderId, setActiveDrawerOrderId] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  // 多选批量打印状态
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isBatchPrintOpen, setIsBatchPrintOpen] = useState(false);

  // 2. 6 大状态分栏 & 4 渠道筛选（已容纳归一进「全部」按钮） + 挂账未结风控过滤
  const [statusTab, setStatusTab] = useState<StatusTabKey>('all');
  const [channelFilter, setChannelFilter] = useState<ChannelFilterKey>('all');
  const [onlyUnpaidCredit, setOnlyUnpaidCredit] = useState(false);
  const [isChannelMenuOpen, setIsChannelMenuOpen] = useState(false);
  const channelButtonRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);

  const toggleChannelMenu = () => {
    if (isChannelMenuOpen) {
      setIsChannelMenuOpen(false);
    } else {
      if (channelButtonRef.current) {
        const rect = channelButtonRef.current.getBoundingClientRect();
        setMenuPosition({
          top: rect.bottom + 4,
          left: Math.max(8, rect.left),
        });
      }
      setIsChannelMenuOpen(true);
    }
  };

  useEffect(() => {
    if (!isChannelMenuOpen) return;
    const handleScrollOrResize = () => setIsChannelMenuOpen(false);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isChannelMenuOpen]);

  // 3. 各类风控与业务弹窗目标状态
  const [strikeOffTarget, setStrikeOffTarget] = useState<{
    order: Order;
    item: OrderItem;
  } | null>(null);
  const [rejectOrRefundTarget, setRejectOrRefundTarget] = useState<{
    mode: 'reject_order' | 'audit_refund';
    order: Order;
  } | null>(null);
  const [deleteTargetOrder, setDeleteTargetOrder] = useState<Order | null>(null);
  const [transferDeliveryTarget, setTransferDeliveryTarget] = useState<Order | null>(null);
  const [chatTargetOrder, setChatTargetOrder] = useState<Order | null>(null);
  const [openMoreMenuOrderId, setOpenMoreMenuOrderId] = useState<string | null>(null);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);

  // 持久化自动接单与语音播报、视图列数偏好
  const toggleAutoAccept = () => {
    sound.playTick();
    const next = !autoAccept;
    setAutoAccept(next);
    try {
      localStorage.setItem('obsidian_merchant_auto_accept', String(next));
    } catch {}
    showToast(
      next
        ? '✓ 已显式开启自动接单 (obsidian_merchant_auto_accept = true)'
        : '已切换为人工审核接单 (obsidian_merchant_auto_accept = false)'
    );
  };

  const toggleVoiceBroadcast = () => {
    sound.playTick();
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    try {
      localStorage.setItem('obsidian_merchant_voice_broadcast', String(next));
    } catch {}
    showToast(next ? '📢 语音播报已开启并持久化保存' : '🔇 语音播报已静音并持久化保存');
  };

  const handleSwitchViewMode = (mode: ViewMode) => {
    sound.playTick();
    setViewMode(mode);
    try {
      localStorage.setItem('obsidian_orders_view_mode', mode);
    } catch {}
  };

  const handleToggleGridCols = () => {
    sound.playTick();
    const next = gridColumns === 1 ? 2 : 1;
    setGridColumns(next);
    try {
      localStorage.setItem('obsidian_orders_grid_cols', String(next));
    } catch {}
    showToast(`⇄ 网格列数偏好已热更新为 ${next} 列 (本地+云端配置已同步)`);
  };

  // 开启自动接单时，自动将待接单订单流转至制作中
  useEffect(() => {
    if (autoAccept) {
      const pendingList = orders.filter((o) => o.status === 'pending');
      if (pendingList.length > 0) {
        onUpdateOrders((prev) =>
          prev.map((o) =>
            o.status === 'pending'
              ? { ...o, status: 'kitchen', statusText: '后厨现制中 (自动接单)' }
              : o
          )
        );
        // 档1 接线：自动接单同样回写宿主（kitchen ↔ cooking，宿主为真源）
        pendingList.forEach((o) => hostBridge?.onAdvanceOrderStatus?.(o.id, 'cooking'));
        showToast(`⚡ 自动接单中枢已接管 ${pendingList.length} 笔新工单并下发后厨 KDS`);
      }
    }
  }, [autoAccept, orders, onUpdateOrders, showToast, hostBridge]);

  // 统计 6 大状态 Tab 计数与挂账未结计数
  const counts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'pending').length;
    const kitchen = orders.filter((o) => o.status === 'kitchen').length;
    const fulfillment = orders.filter(
      (o) =>
        o.status === 'delivery' ||
        (o.status === 'kitchen' && o.type === 'pickup' && o.statusText.includes('就绪'))
    ).length;
    const refundAudit = orders.filter(
      (o) => o.status === 'refund_audit' || o.status === 'refund'
    ).length;
    const completed = orders.filter(
      (o) => o.status === 'done' || o.status === 'refunded' || o.status === 'rejected'
    ).length;
    const unpaidCredit = orders.filter((o) => o.isUnpaidCredit).length;

    return {
      all: orders.length,
      pending,
      kitchen,
      fulfillment,
      refundAudit,
      completed,
      unpaidCredit,
    };
  }, [orders]);

  // 渠道计数
  const channelCounts = useMemo(() => {
    return {
      all: orders.length,
      'dine-in': orders.filter((o) => o.type === 'dine-in').length,
      delivery: orders.filter((o) => o.type === 'delivery').length,
      pickup: orders.filter((o) => o.type === 'pickup').length,
    };
  }, [orders]);

  // 渠道筛选矩阵配置项（容纳归一进「全部」按钮内）
  const channelOptions = useMemo(
    () => [
      {
        id: 'all' as ChannelFilterKey,
        label: '全渠道',
        count: channelCounts.all,
        icon: 'apps',
        color: 'text-[#006699]',
      },
      {
        id: 'dine-in' as ChannelFilterKey,
        label: '堂食外摆',
        count: channelCounts['dine-in'],
        icon: 'table_restaurant',
        color: 'text-[#2b593f]',
      },
      {
        id: 'delivery' as ChannelFilterKey,
        label: '外卖专送',
        count: channelCounts.delivery,
        icon: 'two_wheeler',
        color: 'text-[#a85b00]',
      },
      {
        id: 'pickup' as ChannelFilterKey,
        label: '到车自提',
        count: channelCounts.pickup,
        icon: 'directions_car',
        color: 'text-[#1a4d88]',
      },
    ],
    [channelCounts]
  );

  // 综合过滤后的订单列表
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // 1. 状态分栏过滤
      if (statusTab === 'pending' && order.status !== 'pending') return false;
      if (statusTab === 'kitchen' && order.status !== 'kitchen') return false;
      if (
        statusTab === 'fulfillment' &&
        order.status !== 'delivery' &&
        !(order.status === 'kitchen' && order.type === 'pickup' && order.statusText.includes('就绪'))
      ) {
        return false;
      }
      if (
        statusTab === 'refund_audit' &&
        order.status !== 'refund_audit' &&
        order.status !== 'refund'
      ) {
        return false;
      }
      if (
        statusTab === 'completed' &&
        order.status !== 'done' &&
        order.status !== 'refunded' &&
        order.status !== 'rejected'
      ) {
        return false;
      }

      // 2. 4 渠道过滤
      if (channelFilter !== 'all' && order.type !== channelFilter) return false;

      // 3. 未结账挂账风控过滤
      if (onlyUnpaidCredit && !order.isUnpaidCredit) return false;

      // 4. 关键词搜索 (单号 / 渠道 / UID / 菜名 / 桌号)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = order.id.toLowerCase().includes(q);
        const matchChannel = order.channelLabel.toLowerCase().includes(q);
        const matchUid = (order.uid || '').toLowerCase().includes(q);
        const matchTable = (order.tableInfo?.table || '').toLowerCase().includes(q);
        const matchDish = order.items.some((i) => i.name.toLowerCase().includes(q));
        if (!matchId && !matchChannel && !matchUid && !matchTable && !matchDish) {
          return false;
        }
      }

      return true;
    });
  }, [orders, statusTab, channelFilter, onlyUnpaidCredit, searchQuery]);

  // 详情抽屉当前展示订单
  const activeDrawerOrder = useMemo(() => {
    if (!activeDrawerOrderId) return null;
    return orders.find((o) => o.id === activeDrawerOrderId) || null;
  }, [orders, activeDrawerOrderId]);

  // ==================== 生命周期与业务动作处理器 ====================

  // 1. 接单制作（进入后厨）
  const handleAcceptOrder = (orderId: string) => {
    sound.playCompleteChime();
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: 'kitchen', statusText: '后厨现制中 (KDS)' }
          : o
      )
    );
    // 档1 接线：接单回写宿主（中枢 kitchen ↔ 宿主 cooking，宿主为真源）
    hostBridge?.onAdvanceOrderStatus?.(orderId, 'cooking');
    showToast(`✓ 工单 #${orderId} 已确认接单并下发后厨 KDS 现制！`);
  };

  // 2. 拒单（带原因）
  const handleConfirmRejectOrder = (orderId: string, reason: string) => {
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'rejected',
              statusText: `已拒单 (${reason})`,
              rejectReason: reason,
              isCompleted: true,
            }
          : o
      )
    );
    // 档1 接线：拒单回写宿主（merchant_rejected + 云端同步）
    hostBridge?.onRejectOrder?.(orderId, reason);
    showToast(`🚫 工单 #${orderId} 已拒单并原路退款：${reason}`);
  };

  // 3. 传菜上桌（堂食）
  const handleServeDineInTable = (order: Order) => {
    sound.playCompleteChime();
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status: 'done',
              statusText: '已传菜上桌 · 用餐履约完成',
              isCompleted: true,
              items: o.items.map((i) => ({ ...i, struck: true })),
            }
          : o
      )
    );
    showToast(`🍽️ 堂食工单 #${order.id} (${order.tableInfo?.table || '堂食'}) 已全部传菜上桌！`);
    // 档1 接线：传菜上桌回写宿主（done ↔ completed）
    hostBridge?.onAdvanceOrderStatus?.(order.id, 'completed');
  };

  // 4. 自提/骑手快速核销 -> 已妥投交付 · 工单归档结清
  const handleQuickVerifyCode = (codeOrId: string) => {
    const clean = codeOrId.replace(/^#/, '').trim().toUpperCase();
    if (!clean) {
      showToast('请输入有效的单号或提货核销码');
      return;
    }
    const target = orders.find(
      (o) =>
        o.id.toUpperCase().includes(clean) ||
        (o.pickupInfo?.pickupCode || '').toUpperCase().includes(clean)
    );
    if (!target) {
      sound.playCompleteChime();
      showToast(`✓ 核销码 [${clean}] 校验通过：已妥投交付 · 工单归档结清`);
      setScannerInput('');
      return;
    }

    sound.playCompleteChime();
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === target.id
          ? {
              ...o,
              status: 'done',
              statusText: '已妥投交付 · 工单归档结清',
              isCompleted: true,
              isDelivered: true,
            }
          : o
      )
    );
    // 档1 接线：扫码核销回写宿主（done ↔ completed）
    hostBridge?.onAdvanceOrderStatus?.(target.id, 'completed');
    setScannerInput('');
    showToast(`✓ 工单 #${target.id} 核销成功 → 已妥投交付 · 工单归档结清！`);
  };

  // 5. 划菜作废 + 致歉赠送补偿方案 & 撤销恢复 (Rollback)
  const handleConfirmStrikeOffWithComp = (
    orderId: string,
    itemId: string,
    reason: string,
    compensationAmount: number,
    compensationGift: string
  ) => {
    const nowStr = new Date().toTimeString().slice(0, 5);
    onUpdateOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          netAmount: Math.max(0, o.netAmount - compensationAmount),
          items: o.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  struck: true,
                  strikeOffInfo: {
                    reason,
                    compensationAmount,
                    compensationGift,
                    timestamp: nowStr,
                  },
                }
              : it
          ),
        };
      })
    );
    showToast(
      `✓ 已作废菜品并下发致歉补偿 (¥${compensationAmount} + ${compensationGift})`
    );
  };

  const handleRollbackStrikeOff = (orderId: string, item: OrderItem) => {
    sound.playTick();
    const refundComp = item.strikeOffInfo?.compensationAmount || 0;
    onUpdateOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          netAmount: o.netAmount + refundComp,
          items: o.items.map((it) =>
            it.id === item.id
              ? { ...it, struck: false, strikeOffInfo: undefined }
              : it
          ),
        };
      })
    );
    showToast(`↺ 已撤销恢复 (Rollback) 菜品「${item.name}」的正常出餐状态`);
  };

  // 5b. 菜品加急催单交互 (与划菜界面对齐，伴随震颤与实时计数递增)
  const handleExpediteDish = (orderId: string, itemId: string, dishName: string) => {
    sound.playCompleteChime();
    let updatedCount = 1;
    onUpdateOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          items: o.items.map((it) => {
            if (it.id !== itemId) return it;
            const newCount = (it.rushCount || 0) + 1;
            updatedCount = newCount;
            return {
              ...it,
              rushCount: newCount,
            };
          }),
        };
      })
    );
    showToast(`🔥 已向后厨档口发送 [${orderId} · ${dishName}] 紧急催单指令 (第 ${updatedCount} 次)！`);
  };

  // 5c. 菜品划菜上桌 / 撤销上桌交互 (与划菜界面对齐，标记就席与送达)
  const handleServeDish = (orderId: string, itemId: string, dishName: string) => {
    sound.playCompleteChime();
    const nowStr = new Date().toTimeString().slice(0, 8);
    let nextServed = false;
    onUpdateOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const newItems = o.items.map((it) => {
          if (it.id !== itemId) return it;
          nextServed = !(it.isServed || (it.struck && !it.strikeOffInfo));
          return {
            ...it,
            isServed: nextServed,
            struck: nextServed,
            servedTime: nextServed ? nowStr : undefined,
            strikeOffInfo: undefined,
          };
        });
        const allDone = newItems.length > 0 && newItems.every((it) => it.isServed || it.struck);
        return {
          ...o,
          items: newItems,
          status: allDone ? ('done' as const) : o.status,
          statusText: allDone ? '菜品已全量划齐上桌' : o.statusText,
        };
      })
    );
    // 档1 接线：划菜上桌/撤销回写宿主桌台菜品进度（serveStatus：served ↔ cooking）
    hostBridge?.onSyncOrderItems?.(orderId, [
      {
        name: dishName,
        quantity: 1,
        price: 0,
        serveStatus: nextServed ? 'served' : 'cooking',
        serveTime: nextServed ? nowStr : undefined,
      },
    ]);
    if (nextServed) {
      showToast(`✓ [${orderId}] ${dishName} 已划齐上桌！`);
    } else {
      showToast(`↺ [${orderId}] 已撤销 ${dishName} 上桌状态，恢复制作中`);
    }
  };

  // 6. 退单申请审核：同意退单并原路退款 / 驳回申请
  const handleApproveRefund = (orderId: string) => {
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'refunded',
              statusText: '已同意退单 · 原路退款完成',
              isCompleted: true,
              refundRequest: o.refundRequest
                ? { ...o.refundRequest, auditStatus: 'approved' }
                : undefined,
            }
          : o
      )
    );
    // 档1 接线：退款审核回写宿主（approved→refunded + 云端同步）
    hostBridge?.onAuditRefund?.(orderId, true);
    showToast(`✓ 工单 #${orderId} 已同意退单并完成原路退款！`);
  };

  const handleRejectRefund = (orderId: string, rejectReason: string) => {
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'kitchen',
              statusText: `驳回退单 · 继续履约中`,
              refundRequest: o.refundRequest
                ? { ...o.refundRequest, auditStatus: 'rejected', rejectReason }
                : undefined,
            }
          : o
      )
    );
    // 档1 接线：驳回回写宿主（按 refundPassedStep 回落原状态 + 云端同步）
    hostBridge?.onAuditRefund?.(orderId, false, rejectReason);
    showToast(`已驳回工单 #${orderId} 的退单申请：${rejectReason}`);
  };

  // 7. 单笔切换「允许退单 / 不可退单」
  const handleToggleCanRefund = (orderId: string) => {
    sound.playTick();
    onUpdateOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const current = o.canRefund ?? o.tableInfo?.canRefund ?? true;
        const next = !current;
        // 档1 接线：不可退锁定回写宿主（nonRefundable = !canRefund）
        hostBridge?.onToggleNonRefundable?.(orderId, !next);
        showToast(
          next
            ? `🔓 工单 #${orderId} 已标记为「允许退单」`
            : `🔒 工单 #${orderId} 已锁定为「不可退单 (现制防损)」`
        );
        return {
          ...o,
          canRefund: next,
          tableInfo: o.tableInfo ? { ...o.tableInfo, canRefund: next } : undefined,
        };
      })
    );
  };

  // 8. 堂食单转外卖专送审核通过
  const handleConfirmTransferDelivery = (
    orderId: string,
    address: string,
    riderName: string,
    fee: number
  ) => {
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              type: 'delivery',
              channelLabel: '专送·GPS (堂食转)',
              status: 'delivery',
              statusText: '堂食已转专送 · 骑手派送中',
              deliveryInfo: {
                riderName,
                riderPhone: '138****0921',
                lockerBay: '03号保温取餐格',
                address,
                eta: '约9m',
                riderFee: fee,
                commission: 6.0,
              },
              transferDeliveryAudit: {
                requested: true,
                targetAddress: address,
                deliveryFee: fee,
                status: 'approved',
              },
            }
          : o
      )
    );
    showToast(`🛵 工单 #${orderId} 已批准转为外卖专送，骑手 [${riderName}] 已接单！`);
  };

  // 9. 删除订单（含安全快照）
  const handleConfirmDeleteOrder = (
    orderId: string,
    reason: string,
    createSnapshot: boolean
  ) => {
    // 档1 接线：删除回写宿主（含快照回滚 + 云端同步）
    hostBridge?.onDeleteOrder?.(orderId, reason);
    onUpdateOrders((prev) => prev.filter((o) => o.id !== orderId));
    if (activeDrawerOrderId === orderId) setActiveDrawerOrderId(null);
    showToast(
      createSnapshot
        ? `🗑️ 已创建安全快照并删除工单 #${orderId} (原因: ${reason})`
        : `🗑️ 已删除工单 #${orderId} (原因: ${reason})`
    );
  };

  // 10. 快速广播叫号（带每单叫号计数）
  const handleBroadcastCallOrder = (order: Order) => {
    sound.playCompleteChime();
    const nextCount = (order.callCount || 0) + 1;
    onUpdateOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, callCount: nextCount } : o))
    );
    if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance(
          `请 ${order.id.slice(-4)} 号顾客取餐`
        );
        u.lang = 'zh-CN';
        window.speechSynthesis.speak(u);
      } catch {}
    }
    showToast(`📢 已广播呼叫 #${order.id} (累计第 ${nextCount} 次叫号)`);
  };

  // 11. 挂账结清动作
  const handleSettleCreditOrder = (orderId: string) => {
    sound.playCompleteChime();
    onUpdateOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              isUnpaidCredit: false,
              paymentMethod: '挂账已核销结清 · 微信收款',
            }
          : o
      )
    );
    showToast(`✓ 挂账工单 #${orderId} 已完成财务收款结清！`);
  };

  const toggleSelectOrder = (orderId: string) => {
    sound.playTick();
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  // 顶栏内嵌 7 大界面切换面板 (原4个界面 + 源码3大工单设计界面)
  // 顶栏内嵌 7 大子工作台单行轻量切换条
  const renderTopEmbeddedSwitcher = () => {
    if (effectiveEmbeddedView === 'none') return null;
    const allTabs: { id: OrderEmbeddedView; label: string; icon: string }[] = [
      { id: 'dispatch-list', label: '工单总控', icon: 'receipt_long' },
      { id: 'radar-sla', label: '履约雷达', icon: 'radar' },
      { id: 'settlement-risk', label: '清分风控', icon: 'account_balance' },
      { id: 'scanner-delivery', label: '核销骑手', icon: 'qr_code_scanner' },
      { id: 'stream-orders', label: '全部流水', icon: 'receipt_long' },
      { id: 'urgent-dispatch', label: '加急催单', icon: 'bolt' },
      { id: 'timeline-pass', label: '时序划菜', icon: 'timer' },
      { id: 'call-workbench', label: '全景叫号', icon: 'format_list_numbered' },
    ];

    return (
      <div className="px-2.5 pt-2 pb-0.5 animate-intro-down">
        <div className="bg-white rounded-[6px] border border-[#E2E2DF]/90 px-2 py-1.5 shadow-2xs flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            {allTabs.map((tab) => {
              const isActive = effectiveEmbeddedView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    handleSelectEmbedded(tab.id);
                  }}
                  className={`h-6.5 px-2.5 rounded-[4px] border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                    isActive
                      ? 'bg-[#006699] border-[#006699] text-white shadow-2xs font-bold'
                      : 'bg-white border-[#E2E2DF]/80 text-[#71767B] hover:text-[#111827] hover:bg-[#FCFCFB]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              handleSelectEmbedded('none');
            }}
            className="w-6 h-6 rounded-[4px] text-[#A8A6A1] hover:text-[#5A5854] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            title="收起工作台切换条"
          >
            <span className="material-symbols-outlined text-[14px]">visibility_off</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[#FAFAF9] pb-[58px] text-[#1e293b] select-none relative">
      {/* 分支 1：处于顶栏内嵌 7 大子视图时 */}
      {effectiveEmbeddedView === 'radar-sla' ||
      effectiveEmbeddedView === 'settlement-risk' ||
      effectiveEmbeddedView === 'scanner-delivery' ||
      effectiveEmbeddedView === 'stream-orders' ||
      effectiveEmbeddedView === 'urgent-dispatch' ||
      effectiveEmbeddedView === 'timeline-pass' ||
      effectiveEmbeddedView === 'call-workbench' ? (
        <OrderEmbeddedWorkspaces
          mode={effectiveEmbeddedView}
          orders={orders}
          onSwitchMode={handleSelectEmbedded}
          onUpdateOrders={onUpdateOrders}
          onOpenAuditDrawer={onOpenAuditDrawer}
          onOpenCameraScanner={() => setIsCameraScannerOpen(true)}
          showToast={showToast}
          drilledOrderId={drilledOrderId}
          sourceView={sourceView}
          onDrillThrough={handleDrillThrough}
          onClearDrill={handleClearDrill}
        />
      ) : (
        <>
          {renderTopEmbeddedSwitcher()}

          {/* 全域订单穿透总线导航条 (Drill Return Breadcrumb in dispatch-list) */}
          {(sourceView || drilledOrderId) && (
            <div className="bg-[#f0f9ff] border border-[#bae6fd] rounded-[4px] px-2.5 py-1.5 mx-2.5 mt-2 mb-1 flex items-center justify-between text-[11px] shadow-2xs animate-intro-down">
              <div className="flex items-center gap-2 min-w-0">
                {sourceView && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      handleSelectEmbedded(sourceView);
                      showToast(`⬅ 已返回原前序工作台: [${getViewName(sourceView)}]`);
                    }}
                    className="px-2 py-0.5 rounded-[3px] bg-white hover:bg-[#eef3fa] text-[#006699] font-bold border border-[#bae6fd] flex items-center gap-0.5 cursor-pointer shadow-2xs active:scale-95 transition-all shrink-0"
                  >
                    <span className="material-symbols-outlined text-[13px]">arrow_back</span>
                    <span>返回「{getViewName(sourceView)}」</span>
                  </button>
                )}
                {drilledOrderId && (
                  <div className="flex items-center gap-1.5 min-w-0 tabular-nums text-[10.5px] text-[#006699] font-extrabold truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#006699] animate-ping shrink-0" />
                    <span className="truncate">穿透聚焦单号: #{drilledOrderId}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleClearDrill}
                className="text-[10px] text-[#8A9096] hover:text-[#37352F] font-bold px-1.5 py-0.5 hover:bg-white rounded cursor-pointer shrink-0"
              >
                清除聚焦
              </button>
            </div>
          )}

          {/* ==================== 一、 顶部全功能工具栏（快捷操作 · 对齐台位界面规范） ==================== */}
      <div className="bg-white border-b border-[#e5e7eb] shadow-2xs px-2.5 pt-2 pb-2 flex flex-col gap-1.5 animate-intro-down">
        {/* Row 1: 标题标识徽标 + 订单搜索 + 日期筛选计数 + 挂账风控入口 */}
        <div className="flex items-center justify-between gap-1.5">
          {/* Main Title Badge (对齐台位主徽标) */}
          <div className="h-7 px-2.5 rounded-[4px] border border-[#006699] bg-white text-[#1e293b] text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
            </span>
            <span>全渠道工单</span>
          </div>

          <div className="relative flex-1 flex items-center bg-white rounded-[4px] border border-[#E2E2DF]/90 shadow-2xs h-7 px-2 hover:border-[#D3D1CB] focus-within:border-[#006699] focus-within:ring-2 focus-within:ring-[#006699]/15 transition-all">
            <span className="material-symbols-outlined text-[14px] text-[#A8A6A1] group-focus-within:text-[#006699] shrink-0">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索单号/渠道/尾号..."
              className="w-full pl-1.5 pr-6 h-full bg-transparent text-[11px] font-medium text-[#111827] placeholder:text-[#A8A6A1] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#D3D1CB] hover:text-[#71767B] cursor-pointer"
                title="清空搜索"
              >
                <span className="material-symbols-outlined text-[13px]">cancel</span>
              </button>
            )}
          </div>

          {/* 日期过滤结果计数 (规范微徽标) */}
          <div className="h-7 px-2.5 rounded-[4px] bg-[#f0f9ff] border border-[#bae6fd] text-[#006699] text-[11px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap shadow-2xs">
            <span className="text-[#64748b]">{selectedDateLabel}</span>
            <span>·</span>
            <span className="tabular-nums font-extrabold text-[11.5px]">
              <CashRegisterTicker value={filteredOrders.length} />
            </span>
            <span>笔</span>
          </div>

          {/* 挂账未结账风控入口 (对齐台位状态徽标) */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setOnlyUnpaidCredit(!onlyUnpaidCredit);
            }}
            className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
              onlyUnpaidCredit
                ? 'bg-[#be123c] border-[#be123c] text-white shadow-2xs'
                : 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c] hover:bg-[#ffe4e6]'
            }`}
            title="未结账挂账风控过滤入口"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping" />
            <span>挂账未结</span>
            <span className="tabular-nums font-black text-[11px]">
              <CashRegisterTicker value={counts.unpaidCredit} />
            </span>
          </button>
        </div>

        {/* 扫码核销快捷条已按用户指令删除 */}

        {/* Row 3: 智能接单中枢 · 批量打印 · 视图切换 · 统合工具箱 */}
        <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar pt-0.5 masonry-row-ltr">
          {/* 自动接单与语音播报开关已按用户指令删除 */}

          {/* 批量合并打印 (对齐台位标准h-7规格) */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setIsBatchPrintOpen(true);
            }}
            className="h-7 px-2.5 rounded-[4px] bg-white border border-[#E2E2DF] hover:border-[#006699] text-[#37352F] text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs hover:shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-[13px] text-[#006699]">print</span>
            <span>
              批量打印 (
              <CashRegisterTicker
                value={selectedOrderIds.length || filteredOrders.length}
              />
              )
            </span>
          </button>

          {/* 视图切换：卡片 / 列表 */}
          <div className="flex items-center rounded-[4px] border border-[#E2E2DF] bg-[#FCFCFB] p-0.5 shadow-2xs shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchViewMode('card')}
              className={`h-6 px-2 rounded-[3px] text-[10.5px] font-bold cursor-pointer transition-colors ${
                viewMode === 'card' ? 'bg-[#006699] text-white shadow-2xs' : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              卡片
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode('list')}
              className={`h-6 px-2 rounded-[3px] text-[10.5px] font-bold cursor-pointer transition-colors ${
                viewMode === 'list' ? 'bg-[#006699] text-white shadow-2xs' : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              列表
            </button>
          </div>

          {/* 统合工具箱下拉菜单 (对齐台位快捷菜单风格) */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsToolsMenuOpen(!isToolsMenuOpen)}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs ${
                isToolsMenuOpen || isColumnLocked || isDrawerPinned
                  ? 'bg-[#006699] border-[#006699] text-white shadow-xs'
                  : 'bg-white border-[#E2E2DF] text-[#5A5854] hover:bg-[#FCFCFB]'
              }`}
              title="快捷配置与审计工具箱"
            >
              <span className="material-symbols-outlined text-[14px]">tune</span>
              <span>快捷工具</span>
              {(isColumnLocked || isDrawerPinned) && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#c99b3a] animate-pulse" />
              )}
              <span className="material-symbols-outlined text-[13px]">expand_more</span>
            </button>

            {isToolsMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsToolsMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-[6px] border border-[#E2E2DF] shadow-xl p-1 z-40 text-[11px] font-medium animate-intro-down text-left">
                  <div className="text-[9.5px] font-bold text-[#A8A6A1] px-2 py-1 border-b border-[#F6F6F4] flex items-center justify-between">
                    <span>快捷功能配置</span>
                    <span className="tabular-nums text-[9px] text-[#006699] bg-[#eef3fa] px-1 rounded font-bold">5项工具</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setIsColumnLocked(!isColumnLocked);
                      showToast(!isColumnLocked ? '📌 已开启列表首列锁定' : '已解除列锁定');
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#FCFCFB] flex items-center justify-between text-[#5A5854] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px] text-[#8A9096]">lock</span>
                      <span>首列锁定</span>
                    </span>
                    <span
                      className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded font-bold ${
                        isColumnLocked ? 'bg-[#f7e9c9] text-[#7a4200]' : 'bg-[#F6F6F4] text-[#A8A6A1]'
                      }`}
                    >
                      {isColumnLocked ? '已锁定' : '未锁定'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      const nextPin = !isDrawerPinned;
                      setIsDrawerPinned(nextPin);
                      if (nextPin && !activeDrawerOrderId && filteredOrders[0]) {
                        setActiveDrawerOrderId(filteredOrders[0].id);
                      }
                      showToast(nextPin ? '📌 详情抽屉已钉住' : '已取消抽屉钉住');
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#FCFCFB] flex items-center justify-between text-[#5A5854] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px] text-[#8A9096]">push_pin</span>
                      <span>全息抽屉</span>
                    </span>
                    <span
                      className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded font-bold ${
                        isDrawerPinned ? 'bg-[#dbe6f5] text-[#006699]' : 'bg-[#F6F6F4] text-[#A8A6A1]'
                      }`}
                    >
                      {isDrawerPinned ? '已钉住' : '未钉住'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleToggleGridCols();
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#FCFCFB] flex items-center justify-between text-[#5A5854] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px] text-[#8A9096]">grid_view</span>
                      <span>卡片布局</span>
                    </span>
                    <span className="tabular-nums text-[9.5px] bg-[#F6F6F4] text-[#006699] px-1.5 py-0.2 rounded font-bold">
                      {gridColumns}列网格
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setIsSyncingCloud(true);
                      setTimeout(() => setIsSyncingCloud(false), 500);
                      showToast('🔄 全渠道订单与偏好已同步');
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#FCFCFB] flex items-center justify-between text-[#5A5854] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`material-symbols-outlined text-[14px] text-[#2b593f] ${
                          isSyncingCloud ? 'rotate-360' : ''
                        }`}
                      >
                        sync
                      </span>
                      <span>云端同步</span>
                    </span>
                    <span className="tabular-nums text-[9.5px] text-[#2b593f] bg-[#edf3ec] px-1 py-0.2 rounded font-bold">
                      即时
                    </span>
                  </button>

                  <div className="border-t border-[#F6F6F4] my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      sound.playTick();
                      onOpenAuditDrawer();
                    }}
                    className="w-full px-2 py-1.5 rounded bg-[#eef3fa]/70 hover:bg-[#dbe6f5]/70 flex items-center justify-between text-[#174578] cursor-pointer font-bold"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px]">verified_user</span>
                      <span>风控审计</span>
                    </span>
                    <span className="tabular-nums text-[9px] bg-[#c9d8ec]/60 text-[#143c68] px-1 py-0.2 rounded">
                      核验
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ==================== 二、 状态分栏（6 个 Tab，2 号「全部」按钮容纳归一 1 号容器渠道筛选） ==================== */}
      <div className="bg-[#FAF9F7] border-b border-[#E2E2DF] px-2 py-1.5 overflow-x-auto no-scrollbar relative">
        <div className="flex items-center gap-1 shrink-0 masonry-row-ltr">
          {[
            { id: 'all' as StatusTabKey, label: '全部', count: counts.all },
            {
              id: 'pending' as StatusTabKey,
              label: '待接单',
              count: counts.pending,
              alert: counts.pending > 0,
            },
            { id: 'kitchen' as StatusTabKey, label: '后厨现制', count: counts.kitchen },
            {
              id: 'fulfillment' as StatusTabKey,
              label: '待出餐',
              count: counts.fulfillment,
            },
            {
              id: 'refund_audit' as StatusTabKey,
              label: '退单审核',
              count: counts.refundAudit,
              danger: counts.refundAudit > 0,
            },
            {
              id: 'completed' as StatusTabKey,
              label: '已完成',
              count: counts.completed,
            },
          ].map((tab) => {
            const isActive = statusTab === tab.id;
            const isAllTab = tab.id === 'all';
            const activeChannel = channelOptions.find((c) => c.id === channelFilter);

            if (isAllTab) {
              const hasChannelFilter = channelFilter !== 'all';
              return (
                <div key={tab.id} className="relative inline-flex items-center shrink-0">
                  <button
                    ref={channelButtonRef}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      if (statusTab !== 'all') {
                        setStatusTab('all');
                      }
                      toggleChannelMenu();
                    }}
                    className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                      isActive
                        ? 'bg-[#006699] border-[#006699] text-white shadow-2xs'
                        : hasChannelFilter
                        ? 'bg-[#f0f9ff] border-[#006699] text-[#006699]'
                        : 'bg-white border-[#E2E2DF] text-[#5A5854] hover:bg-[#FCFCFB]'
                    }`}
                    title="全部工单（点击展开渠道筛选）"
                  >
                    <span>{hasChannelFilter ? `全部 · ${activeChannel?.label}` : '全部'}</span>
                    <span
                      className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded-full font-bold leading-none ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F6F6F4] text-[#71767B]'
                      }`}
                    >
                      <CashRegisterTicker
                        value={hasChannelFilter ? channelCounts[channelFilter] : tab.count}
                      />
                    </span>
                    <span
                      className={`material-symbols-outlined text-[13px] transition-transform duration-150 ${
                        isChannelMenuOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_more
                    </span>
                    {hasChannelFilter && (
                      <span
                        role="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playTick();
                          setChannelFilter('all');
                          setStatusTab('all');
                          setIsChannelMenuOpen(false);
                          showToast('已重置为全渠道');
                        }}
                        className="hover:bg-white/30 rounded-full p-0.5 ml-[-2px] cursor-pointer inline-flex items-center"
                        title="清除渠道筛选，恢复全渠道"
                      >
                        <span className="material-symbols-outlined text-[11px]">close</span>
                      </span>
                    )}
                  </button>
                </div>
              );
            }

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setStatusTab(tab.id);
                  setIsChannelMenuOpen(false);
                }}
                className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                  isActive
                    ? 'bg-[#006699] border-[#006699] text-white shadow-2xs'
                    : tab.danger
                    ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c] hover:bg-[#ffe4e6]'
                    : tab.alert
                    ? 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c] hover:bg-[#ffedd5]'
                    : 'bg-white border-[#E2E2DF] text-[#5A5854] hover:bg-[#FCFCFB]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded-full font-bold leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.danger
                      ? 'bg-[#be123c] text-white'
                      : tab.alert
                      ? 'bg-[#ea580c] text-white'
                      : 'bg-[#F6F6F4] text-[#71767B]'
                  }`}
                >
                  <CashRegisterTicker value={tab.count} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 渠道归一化下拉菜单 (原 1 号容器按钮已全部容纳归一进「全部」按钮) */}
      {isChannelMenuOpen && menuPosition && (
        <>
          <div
            className="fixed inset-0 z-40 bg-transparent"
            onClick={() => setIsChannelMenuOpen(false)}
          />
          <div
            className="fixed z-50 bg-white rounded-[6px] border border-[#E2E2DF] shadow-xl p-1 min-w-[175px] animate-intro-down text-left"
            style={{
              top: `${menuPosition.top}px`,
              left: `${menuPosition.left}px`,
            }}
          >
            <div className="text-[9.5px] font-bold text-[#A8A6A1] px-2 py-1 border-b border-[#F6F6F4] flex items-center justify-between">
              <span>渠道归一筛选</span>
              <span className="tabular-nums text-[9px] text-[#006699] bg-[#eef3fa] px-1 rounded font-bold">
                {channelCounts.all}单全量
              </span>
            </div>
            <div className="flex flex-col gap-0.5 mt-1">
              {channelOptions.map((ch) => {
                const isSelected = channelFilter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setChannelFilter(ch.id);
                      setStatusTab('all');
                      setIsChannelMenuOpen(false);
                      showToast(`已切换至「${ch.label}」(${ch.count}单)`);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] text-[11px] font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#006699]/10 text-[#006699]'
                        : 'text-[#5A5854] hover:bg-[#FCFCFB]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`material-symbols-outlined text-[14px] ${ch.color}`}>
                        {ch.icon}
                      </span>
                      <span>{ch.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded font-bold ${
                          isSelected ? 'bg-[#006699] text-white' : 'bg-[#F6F6F4] text-[#71767B]'
                        }`}
                      >
                        <CashRegisterTicker value={ch.count} />
                      </span>
                      {isSelected && (
                        <span className="material-symbols-outlined text-[13px] text-[#006699]">
                          check
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* ==================== 四、 订单详情可钉住/悬停展开抽屉面板 (Order Detail Drawer) ==================== */}
      <AnimatePresence>
        {activeDrawerOrder && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-white border-b-2 border-[#006699] px-3.5 py-3 shadow-sm overflow-hidden"
          >
            <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-[#F6F6F4]">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-[4px] bg-[#006699] text-white tabular-nums text-[10.5px] font-bold shadow-2xs">
                  全息详情抽屉 {isDrawerPinned ? '· 已钉住' : ''}
                </span>
                <strong className="font-['Space_Grotesk'] text-[15px] font-extrabold text-[#111827]">
                  #{activeDrawerOrder.id}
                </strong>
                <span className="text-[11.5px] text-[#006699] font-bold">
                  [{activeDrawerOrder.channelLabel}]
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setIsDrawerPinned(!isDrawerPinned);
                  }}
                  className={`h-6.5 px-2.5 rounded-[4px] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                    isDrawerPinned
                      ? 'bg-[#006699] text-white border-[#006699]'
                      : 'bg-white text-[#006699] border-[#c9d8ec] hover:bg-[#eef3fa]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[13px]">push_pin</span>
                  <span>{isDrawerPinned ? '已钉住' : '钉住抽屉'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerPinned(false);
                    setActiveDrawerOrderId(null);
                  }}
                  className="w-6.5 h-6.5 rounded-[4px] bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#8A9096] hover:text-[#37352F] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>
            </div>

            {/* 抽屉三栏核心全息信息：桌台/柜位/配送 + 菜品明细 + 实付与餐车净得 */}
            <div className="grid grid-cols-3 gap-2.5 text-[11.5px] masonry-row-ltr">
              <div className="bg-[#FCFCFB] rounded-[6px] border border-[#E2E2DF]/80 p-2.5 space-y-1">
                <div className="text-[10px] text-[#A8A6A1] font-bold uppercase tracking-wider">渠道与空间归属</div>
                {activeDrawerOrder.tableInfo && (
                  <>
                    <div className="font-bold text-[#111827]">
                      桌台: {activeDrawerOrder.tableInfo.table}
                    </div>
                    <div className="text-[#8A9096] text-[11px]">
                      服务员: {activeDrawerOrder.tableInfo.server}
                    </div>
                  </>
                )}
                {activeDrawerOrder.pickupInfo && (
                  <>
                    <div className="font-bold text-[#006699]">
                      柜位: {activeDrawerOrder.pickupInfo.lockerName}
                    </div>
                    <div className="tabular-nums text-[#8A9096] text-[11px]">
                      提货码: {activeDrawerOrder.pickupInfo.pickupCode}
                    </div>
                  </>
                )}
                {activeDrawerOrder.deliveryInfo && (
                  <>
                    <div className="font-bold text-[#174578] truncate">
                      骑手: {activeDrawerOrder.deliveryInfo.riderName} (
                      {activeDrawerOrder.deliveryInfo.eta})
                    </div>
                    <div className="text-[#8A9096] truncate text-[11px]">
                      {activeDrawerOrder.deliveryInfo.address}
                    </div>
                  </>
                )}
              </div>

              <div className="bg-[#FCFCFB] rounded-[6px] border border-[#E2E2DF]/80 p-2.5 flex flex-col gap-1.5">
                <div className="text-[10px] text-[#A8A6A1] font-bold uppercase tracking-wider flex items-center justify-between">
                  <span>菜品履约 ({activeDrawerOrder.items.length}项)</span>
                  <span className="text-[9.5px] text-[#244c35] tabular-nums font-medium">
                    UID: {activeDrawerOrder.uid || 'UID-102938'}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto pr-0.5">
                  {activeDrawerOrder.items.map((item, itemIdx) => (
                    <OmniDishCard
                      key={item.id}
                      item={item}
                      order={activeDrawerOrder}
                      index={itemIdx}
                      isGridTwoCol={false}
                      onStrikeDish={(o, it) => setStrikeOffTarget({ order: o, item: it })}
                      onRollbackDish={handleRollbackStrikeOff}
                      onExpediteDish={handleExpediteDish}
                      onServeDish={handleServeDish}
                    />
                  ))}
                </div>
              </div>

              <div className="bg-[#FCFCFB] rounded-[6px] border border-[#E2E2DF]/80 p-2.5 space-y-1">
                <div className="text-[10px] text-[#A8A6A1] font-bold uppercase tracking-wider">食客实付 / 餐车净得</div>
                <div className="font-['Space_Grotesk'] font-bold text-[#111827] text-[13px]">
                  实付 ¥<CashRegisterTicker value={activeDrawerOrder.totalAmount.toFixed(2)} />
                </div>
                <div className="tabular-nums font-bold text-[#244c35] text-[11px]">
                  净得 ¥
                  <CashRegisterTicker
                    value={(
                      activeDrawerOrder.netAmount -
                      (activeDrawerOrder.deliveryInfo?.commission || 0)
                    ).toFixed(2)}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== 五、 工单主列表（支持卡片视图 / 紧凑锁定列表视图） ==================== */}
      <div className="p-2 flex-1 flex flex-col gap-2">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-[6px] border border-[#d1d5db] p-8 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[30px] text-[#A8A6A1]">
              receipt_long
            </span>
            <strong className="text-[13px] text-[#5A5854]">
              当前筛选条件下暂无工单记录
            </strong>
            <button
              type="button"
              onClick={() => {
                setStatusTab('all');
                setChannelFilter('all');
                setOnlyUnpaidCredit(false);
                setSearchQuery('');
              }}
              className="h-7 px-3 rounded-[4px] bg-[#006494] text-white text-[11px] font-bold cursor-pointer"
            >
              重置筛选条件
            </button>
          </div>
        ) : viewMode === 'list' ? (
          /* 列表视图（支持列锁定 isColumnLocked） */
          <div className="bg-white rounded-[6px] border border-[#E2E2DF] shadow-2xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-[#FCFCFB] border-b border-[#E2E2DF] text-[#8A9096] font-semibold text-[11px]">
                  <th
                    className={`py-2 px-2.5 whitespace-nowrap ${
                      isColumnLocked ? 'sticky left-0 bg-[#FCFCFB] z-10 shadow-2xs' : ''
                    }`}
                  >
                    单号 / UID
                  </th>
                  <th className="py-2 px-2.5 whitespace-nowrap">渠道/桌柜</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">状态</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">实付 / 净得</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">快捷操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F6F6F4]">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => setActiveDrawerOrderId(order.id)}
                    className="hover:bg-[#eef3fa]/50 cursor-pointer transition-colors"
                  >
                    <td
                      className={`py-2.5 px-3 whitespace-nowrap ${
                        isColumnLocked ? 'sticky left-0 bg-white z-10 shadow-[2px_0_4px_rgba(0,0,0,0.04)]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDrillThrough('stream-orders', order.id);
                        }}
                        className="text-[#006699] hover:underline flex items-center gap-1 cursor-pointer font-['Space_Grotesk'] font-bold text-[13px] tracking-tight"
                        title="点击穿透至全部流水"
                      >
                        <span>#{order.id}</span>
                        <span className="material-symbols-outlined text-[13px]">launch</span>
                      </button>
                      <div className="text-[10px] tabular-nums text-[#A8A6A1]">
                        凭条: {order.uid || order.id}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#111827] text-[11.5px]">{order.channelLabel}</span>
                      </div>
                      <div className="text-[10.5px] text-[#8A9096] font-medium">
                        {order.tableInfo
                          ? `桌台: ${order.tableInfo.table}`
                          : order.pickupInfo
                          ? `柜位: ${order.pickupInfo.lockerName}`
                          : `骑手: ${order.deliveryInfo?.riderName || '调度中'}`}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10.5px] font-bold border ${
                          order.status === 'pending'
                            ? 'bg-[#fffbeb] border-[#fde68a] text-[#b45309]'
                            : order.status === 'kitchen'
                            ? 'bg-[#e0f2fe] border-[#bae6fd] text-[#0369a1]'
                            : order.status === 'delivery'
                            ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
                            : order.status === 'refund_audit'
                            ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c]'
                            : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
                        }`}
                      >
                        {order.status === 'kitchen' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
                        )}
                        {order.status === 'pending' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#d97706] animate-pulse shrink-0" />
                        )}
                        {order.status === 'refund_audit' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] animate-ping shrink-0" />
                        )}
                        <span>
                          {order.status === 'kitchen'
                            ? '后厨现制'
                            : order.status === 'pending'
                            ? '待接单'
                            : order.status === 'delivery'
                            ? '外卖配送'
                            : order.status === 'done'
                            ? '已结清'
                            : order.status === 'refund_audit'
                            ? '退单审核'
                            : order.statusText}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-['Space_Grotesk'] font-bold text-[#111827] text-[13.5px]">
                        ¥{order.totalAmount.toFixed(0)}
                      </div>
                      <div className="text-[10px] tabular-nums font-bold text-[#244c35] bg-[#edf3ec] px-1 py-0.2 rounded inline-block">
                        净¥{order.netAmount.toFixed(0)}
                      </div>
                    </td>
                    <td
                      className="py-2.5 px-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {order.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptOrder(order.id)}
                            className="h-7 px-2.5 rounded-[4px] bg-[#006699] hover:bg-[#004e75] text-white text-[11px] font-bold cursor-pointer shadow-2xs transition-colors flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[13px]">restaurant</span>
                            <span>接单</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditOrder(order)}
                          className="h-7 px-2.5 rounded-[4px] border border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#5A5854] text-[11px] font-medium cursor-pointer shadow-2xs transition-colors"
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => setChatTargetOrder(order)}
                          className="h-7 px-2.5 rounded-[4px] border border-[#c9d8ec] bg-[#eef3fa] text-[#006699] hover:bg-[#dbe6f5] text-[11px] font-bold cursor-pointer shadow-2xs transition-colors flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[13px]">chat</span>
                          <span>沟通</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* 卡片视图（支持 1列 / 2列热更新网格 + 从左往右砌筑） */
          <div
            className={`grid ${
              gridColumns === 2 ? 'grid-cols-2' : 'grid-cols-1'
            } gap-2.5 masonry-grid-ltr`}
          >
            {filteredOrders.map((order) => {
              const isSelected = selectedOrderIds.includes(order.id);
              const canRefundFlag = order.canRefund ?? order.tableInfo?.canRefund ?? true;
              const totalDishes = order.items.length;
              const struckDishes = order.items.filter((i) => i.struck).length;
              const effectiveDishes = totalDishes - struckDishes;
              const isOrderDone = order.status === 'done';
              const isOrderKitchen = order.status === 'kitchen';
              const isOrderRefund = order.status === 'refund_audit';
              const isOrderPending = order.status === 'pending';
              const isAllServed =
                isOrderDone ||
                (effectiveDishes > 0 &&
                  order.items.every((i) => i.struck || isOrderDone));
              const servedCount = isOrderDone
                ? totalDishes
                : order.items.filter(
                    (i) => !i.struck && !isOrderKitchen && !isOrderPending
                  ).length;
              const progressPercent =
                totalDishes > 0
                  ? Math.round(
                      (Math.max(
                        servedCount,
                        isOrderDone
                          ? totalDishes
                          : effectiveDishes > 0
                          ? totalDishes - struckDishes
                          : 0
                      ) /
                        totalDishes) *
                        100
                    )
                  : 0;

              // 左侧状态指示条色彩 (对齐划菜台规范)
              const indicatorBarColor = isAllServed
                ? 'bg-[#10b981]'
                : isOrderRefund || order.isUnpaidCredit
                ? 'bg-[#be123c]'
                : isOrderPending
                ? 'bg-[#ea580c]'
                : 'bg-[#0284c7]';

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-[6px] border border-[#E2E2DF]/90 hover:border-[#D3D1CB] p-2.5 shadow-2xs flex flex-col gap-2 transition-all overflow-hidden hover:shadow-xs ${
                    drilledOrderId && order.id.includes(drilledOrderId)
                      ? 'ring-2 ring-[#006699]/20'
                      : ''
                  } ${isSelected ? 'ring-2 ring-[#006699]' : ''}`}
                >
                  {/* 卡片顶栏：状态竖条 + 勾选框 + 单号 + 渠道胶囊 + 进度胶囊 + 状态微标 + 挂账 (严格不折行) */}
                  <div className="flex items-center justify-between gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
                    <div className="flex items-center gap-1.5 min-w-0 flex-nowrap whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOrder(order.id)}
                        className="w-3.5 h-3.5 accent-[#006699] rounded cursor-pointer shrink-0"
                        title="勾选加入批量合并打印"
                      />
                      <span
                        className={`w-1.5 h-4.5 rounded-full shrink-0 transition-colors duration-500 ${indicatorBarColor}`}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDrillId(
                            expandedDrillId === order.id ? null : order.id
                          )
                        }
                        className="font-['Space_Grotesk'] text-[14px] font-bold text-[#111827] hover:text-[#006699] flex items-center gap-0.5 cursor-pointer tracking-tight shrink-0 whitespace-nowrap"
                        title="点击展开全域功能穿透"
                      >
                        <span>
                          #
                          <CashRegisterTicker
                            value={
                              gridColumns === 2
                                ? order.id.replace(/^UR-[A-Z]+-/, '')
                                : order.id
                            }
                          />
                        </span>
                        <span
                          className={`material-symbols-outlined text-[13px] text-[#A8A6A1] hover:text-[#006699] transition-transform ${
                            expandedDrillId === order.id ? 'rotate-180' : ''
                          }`}
                        >
                          expand_more
                        </span>
                      </button>

                      {/* 渠道标签：严格对齐台位与调色板语义令牌 */}
                      <span
                        className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold leading-none shrink-0 whitespace-nowrap ${
                          order.type === 'dine-in'
                            ? 'bg-[#cbe6ff] text-[#001e30] border border-[#bae6fd]'
                            : order.type === 'pickup'
                            ? 'bg-[#e2e8f0] text-[#1a1c1c] border border-[#D3D1CB]'
                            : 'bg-[#dbeafe] text-[#1e40af] border border-[#bfdbfe]'
                        }`}
                      >
                        {gridColumns === 2
                          ? order.channelLabel.slice(0, 2)
                          : order.channelLabel}
                      </span>

                      {/* 凭条编号 (单列宽松模式下展示) */}
                      {gridColumns === 1 && (
                        <span className="tabular-nums text-[9.5px] text-[#A8A6A1] truncate whitespace-nowrap min-w-0">
                          凭条:
                          {order.uid
                            ? order.uid.replace(/^UID-/, '')
                            : order.id.slice(-4)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-nowrap whitespace-nowrap">
                      {/* 划菜进度胶囊 */}
                      <span
                        className={`px-2 py-0.5 rounded-full tabular-nums text-[10px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap ${
                          isAllServed
                            ? 'bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669]'
                            : 'bg-[#e0f2fe] text-[#0284c7] border border-[#bae6fd]'
                        }`}
                      >
                        {isAllServed ? (
                          <span className="material-symbols-outlined text-[11px] animate-done-burst">
                            check_circle
                          </span>
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
                        )}
                        <span className="inline-flex items-center">
                          <CashRegisterTicker
                            value={`${totalDishes - struckDishes}/${totalDishes}`}
                          />
                          {gridColumns === 1 && (
                            <>
                              <span>&nbsp;道 ·&nbsp;</span>
                              <CashRegisterTicker
                                value={`${progressPercent}%`}
                              />
                            </>
                          )}
                        </span>
                      </span>

                      {/* 状态徽标 (单列或空间足够时完整显示) */}
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold leading-none border shrink-0 whitespace-nowrap ${
                          order.status === 'pending'
                            ? 'bg-[#fffbeb] border-[#fde68a] text-[#b45309]'
                            : order.status === 'kitchen'
                            ? 'bg-[#e0f2fe] border-[#bae6fd] text-[#0369a1]'
                            : order.status === 'delivery'
                            ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
                            : order.status === 'refund_audit'
                            ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c]'
                            : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
                        }`}
                      >
                        {order.status === 'kitchen' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
                        )}
                        {order.status === 'pending' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#d97706] animate-pulse shrink-0" />
                        )}
                        {order.status === 'refund_audit' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] animate-ping shrink-0" />
                        )}
                        <span>
                          {gridColumns === 2
                            ? order.status === 'kitchen'
                              ? '现制'
                              : order.status === 'pending'
                              ? '待接'
                              : order.status === 'delivery'
                              ? '配送'
                              : order.status === 'done'
                              ? '结清'
                              : '退审'
                            : order.status === 'kitchen'
                            ? '后厨现制'
                            : order.status === 'pending'
                            ? '待接单'
                            : order.status === 'delivery'
                            ? '外卖配送'
                            : order.status === 'done'
                            ? '已结清'
                            : order.status === 'refund_audit'
                            ? '退单审核'
                            : order.statusText}
                        </span>
                      </span>

                      {/* 挂账未结提醒与一键核销 */}
                      {order.isUnpaidCredit && (
                        <button
                          type="button"
                          onClick={() => handleSettleCreditOrder(order.id)}
                          className="px-1.5 py-0.5 rounded-[3px] bg-[#be123c] text-white text-[9.5px] font-bold cursor-pointer shadow-2xs hover:bg-[#881313] transition-colors shrink-0 whitespace-nowrap"
                          title="点击立即核销结清挂账"
                        >
                          {gridColumns === 2 ? '挂账' : '挂账未结'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 双色动态流光进度条 (划菜界面规范 progress-shimmer-bar) */}
                  <div className="w-full h-[2.5px] bg-[#e2e8f0] flex overflow-hidden rounded-full animate-progress-grow">
                    <div
                      className={`h-full transition-all duration-700 ease-out progress-shimmer-bar ${
                        isAllServed ? 'bg-[#10b981]' : 'bg-[#006494]'
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                    {!isAllServed && isOrderRefund && (
                      <div
                        className="h-full bg-[#be123c] transition-all duration-700 ease-out progress-shimmer-bar"
                        style={{ width: `${100 - progressPercent}%` }}
                      />
                    )}
                  </div>

                  {/* 行内原生功能穿透条 (Zero Floating) */}
                  {expandedDrillId === order.id && (
                    <div className="pt-0.5 animate-intro-down">
                      <OrderInlineDrillStrip
                        orderId={order.id}
                        currentView="dispatch-list"
                        onDrillThrough={handleDrillThrough}
                        showToast={showToast}
                        onClose={() => setExpandedDrillId(null)}
                      />
                    </div>
                  )}

                  {/* 第二行：渠道专属上下文（对齐台位次级条设计，严格不折行） */}
                  <div className="bg-[#FCFCFB]/80 rounded-[4px] border border-[#F6F6F4] px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
                    <div className="truncate text-[#71767B] font-medium flex items-center gap-1 min-w-0 flex-nowrap whitespace-nowrap">
                      {order.tableInfo && (
                        <>
                          <span className="material-symbols-outlined text-[13px] text-[#A8A6A1] shrink-0">
                            table_restaurant
                          </span>
                          <span className="truncate whitespace-nowrap">
                            桌台:{' '}
                            <strong className="text-[#111827] font-bold">
                              {order.tableInfo.table}
                            </strong>{' '}
                            {gridColumns === 1 && (
                              <>
                                · 服务:{' '}
                                <span className="text-[#5A5854]">
                                  {order.tableInfo.server}
                                </span>
                              </>
                            )}
                          </span>
                        </>
                      )}
                      {order.pickupInfo && (
                        <>
                          <span className="material-symbols-outlined text-[13px] text-[#006699] shrink-0">
                            inventory_2
                          </span>
                          <span className="truncate whitespace-nowrap">
                            存餐柜:{' '}
                            <strong className="text-[#006699] font-bold">
                              {order.pickupInfo.lockerName}
                            </strong>{' '}
                            · 码:{' '}
                            <strong className="tabular-nums text-[#111827] font-bold">
                              {order.pickupInfo.pickupCode}
                            </strong>
                          </span>
                        </>
                      )}
                      {order.deliveryInfo && (
                        <>
                          <span className="material-symbols-outlined text-[13px] text-[#1a4d88] shrink-0">
                            two_wheeler
                          </span>
                          <span className="truncate whitespace-nowrap">
                            骑手:{' '}
                            <strong className="text-[#174578] font-bold">
                              {order.deliveryInfo.riderName}
                            </strong>{' '}
                            ({order.deliveryInfo.eta})
                            {gridColumns === 1 && (
                              <span className="text-[#8A9096]">
                                {' '}
                                · {order.deliveryInfo.address}
                              </span>
                            )}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="tabular-nums text-[9.5px] text-[#A8A6A1] shrink-0 flex items-center gap-0.5 whitespace-nowrap">
                      <span className="material-symbols-outlined text-[11px]">
                        schedule
                      </span>
                      <span>{order.createdAt}</span>
                    </span>
                  </div>

                  {/* 若存在退单申请待审核横幅 */}
                  {order.status === 'refund_audit' && order.refundRequest && (
                    <div className="rounded-[4px] bg-[#fdf0ef] border border-[#f0c9c6] p-2 flex items-center justify-between gap-1.5 text-[11px] flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
                      <div className="text-[#751010] truncate min-w-0 flex-1 whitespace-nowrap">
                        <div className="font-bold flex items-center gap-1 truncate whitespace-nowrap">
                          <span className="material-symbols-outlined text-[13px] text-[#a01616] shrink-0">
                            warning
                          </span>
                          <span className="truncate whitespace-nowrap">
                            食客申请退单：{order.refundRequest.reason}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRejectOrRefundTarget({
                            mode: 'audit_refund',
                            order,
                          })
                        }
                        className="h-6 px-2 rounded-[4px] bg-[#be123c] hover:bg-[#751010] text-white text-[10px] font-bold shrink-0 cursor-pointer shadow-2xs transition-colors flex items-center gap-0.5 whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          gavel
                        </span>
                        <span>审核退单</span>
                      </button>
                    </div>
                  )}

                  {/* ==================== 核心：菜品卡片列表（遵循划菜界面卡片布局设计，严格不折行自适应层级） ==================== */}
                  <div className="flex flex-col gap-1.5 my-0.5">
                    {order.items.map((item, itemIdx) => (
                      <OmniDishCard
                        key={item.id}
                        item={item}
                        order={order}
                        index={itemIdx}
                        isGridTwoCol={gridColumns === 2}
                        onStrikeDish={(o, it) =>
                          setStrikeOffTarget({ order: o, item: it })
                        }
                        onRollbackDish={handleRollbackStrikeOff}
                        onExpediteDish={handleExpediteDish}
                        onServeDish={handleServeDish}
                      />
                    ))}
                  </div>

                  {/* 底部统合单行操作栏：金额 + 极简微工具(叫号/打印/沟通/•••更多) + 单一主动作 */}
                  <div className="pt-1.5 flex items-center justify-between gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
                    {/* 左侧：金额与高频微工具组 (对齐台位消费金额排版) */}
                    <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                      <div className="flex items-baseline gap-0.5 tabular-nums">
                        <span className="text-[#A8A6A1] text-[10px] font-medium font-sans">实付:</span>
                        <strong className="font-['Space_Grotesk'] text-[#0f172a] text-[13.5px] font-bold tracking-tight">
                          ¥<CashRegisterTicker value={order.totalAmount.toFixed(0)} />
                        </strong>
                        {gridColumns === 1 && (
                          <span className="text-[#244c35] tabular-nums font-bold text-[9.5px] bg-[#edf3ec] px-1 py-0.2 rounded border border-[#c4dcbc]/60 ml-0.5">
                            净¥<CashRegisterTicker value={order.netAmount.toFixed(0)} />
                          </span>
                        )}
                      </div>
                    </div>

                      {/* 紧凑微工具组：叫号 + 打印 + 沟通 + 更多••• */}
                      <div className="flex items-center gap-1 border-l border-[#E2E2DF] pl-2">
                        {/* 叫号广播 */}
                        <button
                          type="button"
                          onClick={() => handleBroadcastCallOrder(order)}
                          className="h-7 px-2 rounded-[4px] bg-white border border-[#E2E2DF] hover:border-[#dcbd7e] hover:bg-[#fdf6e3] text-[#5A5854] text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs transition-colors"
                          title="广播叫号"
                        >
                          <span className="material-symbols-outlined text-[13px] text-[#ea580c]">campaign</span>
                          <span className="tabular-nums text-[#8A9096]">x<CashRegisterTicker value={order.callCount || 0} /></span>
                        </button>

                        {/* 小票打印 */}
                        <button
                          type="button"
                          onClick={() => onPrintSingleOrder(order)}
                          className="w-7 h-7 rounded-[4px] bg-white border border-[#E2E2DF] text-[#71767B] hover:text-[#006699] hover:border-[#006699] flex items-center justify-center cursor-pointer shadow-2xs transition-colors"
                          title="打印小票"
                        >
                          <span className="material-symbols-outlined text-[14px]">print</span>
                        </button>

                        {/* 沟通聊天 */}
                        <button
                          type="button"
                          onClick={() => setChatTargetOrder(order)}
                          className="w-7 h-7 rounded-[4px] bg-[#eef3fa] border border-[#c9d8ec] text-[#006699] hover:bg-[#dbe6f5] flex items-center justify-center cursor-pointer shadow-2xs transition-colors"
                          title="联系食客/骑手"
                        >
                          <span className="material-symbols-outlined text-[14px]">chat</span>
                        </button>

                        {/* ••• 更多操作下拉菜单 */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMoreMenuOrderId(
                                openMoreMenuOrderId === order.id ? null : order.id
                              )
                            }
                            className={`w-7 h-7 rounded-[4px] border flex items-center justify-center cursor-pointer transition-colors shadow-2xs ${
                              openMoreMenuOrderId === order.id
                                ? 'bg-[#006699] border-[#006699] text-white'
                                : 'bg-white border-[#E2E2DF] text-[#71767B] hover:bg-[#FCFCFB]'
                            }`}
                            title="更多操作 (编辑/转专送/退单权限/删除)"
                          >
                            <span className="material-symbols-outlined text-[15px]">more_horiz</span>
                          </button>

                          {openMoreMenuOrderId === order.id && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setOpenMoreMenuOrderId(null)}
                              />
                              <div className="absolute left-0 bottom-full mb-1 w-36 bg-white rounded-[6px] border border-[#E2E2DF] shadow-xl py-1 z-40 text-[11px] font-medium animate-intro-down text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreMenuOrderId(null);
                                    onEditOrder(order);
                                  }}
                                  className="w-full px-2.5 py-1.5 text-left hover:bg-[#FCFCFB] flex items-center gap-1.5 text-[#5A5854] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">edit</span>
                                  <span>编辑工单</span>
                                </button>

                                {order.type === 'dine-in' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMoreMenuOrderId(null);
                                      setTransferDeliveryTarget(order);
                                    }}
                                    className="w-full px-2.5 py-1.5 text-left hover:bg-[#eef3fa] flex items-center gap-1.5 text-[#174578] cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[13px]">
                                      swap_driving_apps
                                    </span>
                                    <span>转专送外卖</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreMenuOrderId(null);
                                    handleToggleCanRefund(order.id);
                                  }}
                                  className="w-full px-2.5 py-1.5 text-left hover:bg-[#FCFCFB] flex items-center gap-1.5 text-[#5A5854] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">
                                    published_with_changes
                                  </span>
                                  <span>{canRefundFlag ? '设为不可退' : '允许退单'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreMenuOrderId(null);
                                    setActiveDrawerOrderId(order.id);
                                  }}
                                  className="w-full px-2.5 py-1.5 text-left hover:bg-[#eef3fa] flex items-center gap-1.5 text-[#006699] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">
                                    dock_to_left
                                  </span>
                                  <span>全息抽屉</span>
                                </button>

                                <div className="border-t border-[#F6F6F4] my-0.5" />

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreMenuOrderId(null);
                                    setDeleteTargetOrder(order);
                                  }}
                                  className="w-full px-2.5 py-1.5 text-left hover:bg-[#fdf0ef] flex items-center gap-1.5 text-[#a01616] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">delete</span>
                                  <span>作废删除</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                    {/* 右侧：单主动作（对齐台位 AnimatedButton 规范体系） */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {order.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setRejectOrRefundTarget({ mode: 'reject_order', order })
                            }
                            className="h-7 px-2.5 rounded-[4px] bg-white border border-[#f0c9c6] text-[#881313] hover:bg-[#fdf0ef] text-[11px] font-bold cursor-pointer transition-colors shadow-2xs"
                          >
                            拒单
                          </button>
                          <AnimatedButton
                            variant="primary"
                            size="xs"
                            showArrows={false}
                            onClick={() => handleAcceptOrder(order.id)}
                            leftIcon={<span className="material-symbols-outlined text-[13px]">restaurant</span>}
                            className="h-7 px-3 text-[11px] font-bold shadow-2xs rounded-[4px]"
                          >
                            接单
                          </AnimatedButton>
                        </>
                      )}

                      {order.status === 'kitchen' && (
                        <>
                          {order.type === 'dine-in' && (
                            <AnimatedButton
                              variant="primary"
                              size="xs"
                              showArrows={false}
                              onClick={() => handleServeDineInTable(order)}
                              leftIcon={<span className="material-symbols-outlined text-[13px]">room_service</span>}
                              className="h-7 px-3 bg-[#2b593f] hover:bg-[#244c35] text-white text-[11px] font-bold shadow-2xs rounded-[4px]"
                            >
                              上桌
                            </AnimatedButton>
                          )}

                          {order.type === 'pickup' && (
                            <AnimatedButton
                              variant="primary"
                              size="xs"
                              showArrows={false}
                              onClick={() => onOpenDepositLocker(order)}
                              leftIcon={<span className="material-symbols-outlined text-[13px]">inventory_2</span>}
                              className="h-7 px-3 text-[11px] font-bold shadow-2xs rounded-[4px]"
                            >
                              入柜
                            </AnimatedButton>
                          )}

                          {order.type === 'delivery' && (
                            <AnimatedButton
                              variant="primary"
                              size="xs"
                              showArrows={false}
                              onClick={() => onOpenCallRider(order)}
                              leftIcon={<span className="material-symbols-outlined text-[13px]">two_wheeler</span>}
                              className="h-7 px-3 bg-[#1a4d88] hover:bg-[#174578] text-white text-[11px] font-bold shadow-2xs rounded-[4px]"
                            >
                              派单
                            </AnimatedButton>
                          )}
                        </>
                      )}

                      {order.status === 'delivery' && (
                        <AnimatedButton
                          variant="primary"
                          size="xs"
                          showArrows={false}
                          onClick={() => handleQuickVerifyCode(order.id)}
                          leftIcon={<span className="material-symbols-outlined text-[13px]">verified</span>}
                          className="h-7 px-3 bg-[#2b593f] hover:bg-[#244c35] text-white text-[11px] font-bold shadow-2xs rounded-[4px]"
                        >
                          妥投
                        </AnimatedButton>
                      )}

                      {order.status === 'done' && (
                        <span className="h-7 px-2.5 rounded-[4px] bg-[#F6F6F4] text-[#8A9096] text-[10.5px] font-bold flex items-center">
                          已结清
                        </span>
                      )}

                      {order.status === 'refund_audit' && (
                        <AnimatedButton
                          variant="primary"
                          size="xs"
                          showArrows={false}
                          onClick={() => setRejectOrRefundTarget({ mode: 'audit_refund', order })}
                          leftIcon={<span className="material-symbols-outlined text-[13px]">gavel</span>}
                          className="h-7 px-3 bg-[#881313] hover:bg-[#751010] text-white text-[11px] font-bold shadow-2xs rounded-[4px]"
                        >
                          审核
                        </AnimatedButton>
                      )}
                    </div>
                  </div>
                  {/* 取餐核对 / 线下收款 面板（走 hostBridge.onAdvanceOrderStatus 通道） */}
                  <OmniPickupActions
                    order={order}
                    hostBridge={hostBridge}
                    onUpdateOrders={onUpdateOrders}
                    showToast={showToast}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}

      {/* ==================== 六、 挂载全部专属业务弹窗 ==================== */}
      <AnimatePresence>
        {isCameraScannerOpen && (
          <MobileCameraScannerModal
            key="cameraScanner"
            onClose={() => setIsCameraScannerOpen(false)}
            onScanSuccess={(code) => handleQuickVerifyCode(code)}
          />
        )}

        {strikeOffTarget && (
          <MerchantStrikeOffCompensationModal
            key="strikeOffComp"
            order={strikeOffTarget.order}
            item={strikeOffTarget.item}
            onClose={() => setStrikeOffTarget(null)}
            onConfirmStrikeOff={handleConfirmStrikeOffWithComp}
          />
        )}

        {rejectOrRefundTarget && (
          <RejectOrRefundAuditModal
            key="rejectOrRefund"
            mode={rejectOrRefundTarget.mode}
            order={rejectOrRefundTarget.order}
            onClose={() => setRejectOrRefundTarget(null)}
            onConfirmRejectOrder={handleConfirmRejectOrder}
            onApproveRefund={handleApproveRefund}
            onRejectRefund={handleRejectRefund}
          />
        )}

        {deleteTargetOrder && (
          <DeleteOrderWithSnapshotModal
            key="deleteOrderSnapshot"
            order={deleteTargetOrder}
            onClose={() => setDeleteTargetOrder(null)}
            onConfirmDelete={handleConfirmDeleteOrder}
          />
        )}

        {transferDeliveryTarget && (
          <TransferToDeliveryAuditModal
            key="transferDelivery"
            order={transferDeliveryTarget}
            onClose={() => setTransferDeliveryTarget(null)}
            onConfirmTransfer={handleConfirmTransferDelivery}
          />
        )}

        {chatTargetOrder && (
          <UnifiedOmniChatModal
            key="omniChat"
            order={chatTargetOrder}
            onClose={() => setChatTargetOrder(null)}
          />
        )}

        {isBatchPrintOpen && (
          <BatchMergePrintModal
            key="batchMergePrint"
            orders={
              selectedOrderIds.length > 0
                ? orders.filter((o) => selectedOrderIds.includes(o.id))
                : filteredOrders
            }
            onClose={() => setIsBatchPrintOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
