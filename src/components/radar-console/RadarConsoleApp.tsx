import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { DrawerItem } from './components/DrawerItem';
import { ArbitrationWorkshop } from './components/ArbitrationWorkshop';
import { IndustrialBusStream } from './components/IndustrialBusStream';
import { MobileConsole } from './components/MobileConsole';
import {
  FreezeModal,
  CommandPalette,
  ActionModal,
  AuditModal,
} from './components/Modals';
import { INITIAL_ORDERS, INITIAL_LOGS } from './data/mockData';
import { adaptHostOrders } from './data/hostAdapter';
import { ChannelType, Order, TelemetryLog, ViewMode } from './types/radar';
// 性能手术：切断首屏静态依赖，改按需加载（聊天 Modal 仅在打开联络室时动态拉取）
const UnifiedOmniChatModal = lazy(() =>
  import('../chat/UnifiedOmniChatModal').then((m) => ({ default: m.UnifiedOmniChatModal }))
);
import type { Order as HostOrder } from '../../types';

/** 嵌入模式：宿主（MerchantSystemView 页签）内渲染时隐藏副本自带侧边栏并去让位边距 */
interface RadarConsoleAppProps {
  embedded?: boolean;
  /** 宿主真实订单（MerchantSystemView scopedOrders）——传入后替代 mockData 并接线宿主回调 */
  hostOrders?: HostOrder[];
  onAdvanceOrderStatus?: (orderId: string, targetStatus?: HostOrder['status'], extraDetails?: Partial<HostOrder>) => void;
  onAuditRefund?: (orderId: string, approved: boolean, rejectReason?: string) => void;
  showToast?: (msg: string) => void;
}

export function RadarConsoleApp({ embedded = false, hostOrders, onAdvanceOrderStatus, onAuditRefund, showToast }: RadarConsoleAppProps) {
  // 宿主真实订单适配（有宿主数据用真实并接线回调，?preview 模式回退 mockData）
  const effectiveOrders = useMemo(() => {
    return hostOrders && hostOrders.length > 0 ? adaptHostOrders(hostOrders) : (INITIAL_ORDERS as Order[]);
  }, [hostOrders]);

  // Orders State
  const [orders, setOrders] = useState<Order[]>(effectiveOrders);
  const [chatHostOrder, setChatHostOrder] = useState<HostOrder | null>(null);
  // 订单状态被宿主回调更新后同步刷新本地渲染副本
  useEffect(() => {
    if (hostOrders && hostOrders.length > 0) {
      setOrders(adaptHostOrders(hostOrders));
    }
  }, [hostOrders]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('#UR-98215');
  const [openDrawerIds, setOpenDrawerIds] = useState<Set<string>>(
    new Set()
  );

  // UI Modes & Filters
  const [viewMode, setViewMode] = useState<ViewMode>('drawer');
  const [activeChannel, setActiveChannel] = useState<ChannelType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highRiskOnly, setHighRiskOnly] = useState(false);
  const [isWorkshopHidden, setIsWorkshopHidden] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [forceMobileView, setForceMobileView] = useState(false);
  const [isMobileFrameMode, setIsMobileFrameMode] = useState(true);

  useEffect(() => {
    const handleViewportCheck = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleViewportCheck);
    return () => window.removeEventListener('resize', handleViewportCheck);
  }, []);

  // System status
  const [isFrozen, setIsFrozen] = useState(false);
  const [fuseReason, setFuseReason] = useState('暴雨天气与高峰运力极度紧张，临时限流熔断');
  const [watchdogActive, setWatchdogActive] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // 演示数据流：默认不自动播放，避免伪装成真实总线报文。用户主动开启才滚动。
  const [isStreaming, setIsStreaming] = useState(false);

  // Telemetry logs
  const [logs, setLogs] = useState<TelemetryLog[]>(INITIAL_LOGS);

  // Modals
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [searchPaletteOpen, setSearchPaletteOpen] = useState(false);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [actionModalState, setActionModalState] = useState<{
    isOpen: boolean;
    actionName: string;
    order: Order | null;
  }>({
    isOpen: false,
    actionName: '',
    order: null,
  });

  // Selected Order for Arbitration Workshop
  const selectedOrder = useMemo(() => {
    return (
      orders.find((o) => o.id === selectedOrderId) ||
      orders[0] ||
      INITIAL_ORDERS[0]
    );
  }, [orders, selectedOrderId]);

  // Compute dynamic counts for navigation
  const counts = useMemo(() => {
    const formatCount = (n: number) => String(n).padStart(2, '0');
    return {
      all: formatCount(orders.length),
      intake_timeout: formatCount(orders.filter((o) => o.channel === 'intake_timeout').length),
      kitchen_sla: formatCount(orders.filter((o) => o.channel === 'kitchen_sla').length),
      courier_dispatch: formatCount(orders.filter((o) => o.channel === 'courier_dispatch').length),
      transit_exception: formatCount(orders.filter((o) => o.channel === 'transit_exception').length),
      refund_dispute: formatCount(orders.filter((o) => o.channel === 'refund_dispute').length),
      node_audit: '正常',
    };
  }, [orders]);

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Channel filter
      if (activeChannel !== 'all' && o.channel !== activeChannel) {
        return false;
      }
      // High risk filter
      if (highRiskOnly && o.slaRiskLevel !== 'HIGH' && o.slaRiskLevel !== 'CRIT') {
        return false;
      }
      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = o.id.toLowerCase().includes(q);
        const matchesCourier =
          o.courierName && o.courierName.toLowerCase().includes(q);
        const matchesCustomer =
          o.customerName && o.customerName.toLowerCase().includes(q);
        const matchesAddress = o.destinationText.toLowerCase().includes(q);
        const matchesDish = o.dishes.some((d) =>
          d.name.toLowerCase().includes(q)
        );
        if (
          !matchesId &&
          !matchesCourier &&
          !matchesCustomer &&
          !matchesAddress &&
          !matchesDish
        ) {
          return false;
        }
      }
      return true;
    });
  }, [orders, activeChannel, highRiskOnly, searchQuery]);

  // Auto-calculate each column's width based on the widest item across all rows
  const orderListRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = orderListRef.current;
    if (!container) return;

    const computeMaxColumnWidths = () => {
      const cols = ['id', 'type', 'status', 'uid'] as const;
      // Temporarily reset custom properties so data-col="id" measures intrinsic width
      cols.forEach((col) => container.style.removeProperty(`--col-${col}-w`));

      cols.forEach((col) => {
        const elements = container.querySelectorAll<HTMLElement>(`[data-col="${col}"]`);
        let maxW = 0;
        elements.forEach((el) => {
          // Use scrollWidth or bounding rect width to get natural content width
          const w = Math.ceil(Math.max(el.scrollWidth, el.getBoundingClientRect().width));
          if (w > maxW) {
            maxW = w;
          }
        });
        if (maxW > 0) {
          container.style.setProperty(`--col-${col}-w`, `${maxW}px`);
        }
      });
    };

    computeMaxColumnWidths();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(computeMaxColumnWidths);
    }
    window.addEventListener('resize', computeMaxColumnWidths);
    return () => window.removeEventListener('resize', computeMaxColumnWidths);
  }, [filteredOrders, viewMode, isWorkshopHidden, isSidebarCollapsed]);

  // Keyboard shortcut for ⌘K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Periodic Telemetry Simulator
  useEffect(() => {
    if (!isStreaming) return;

    const interval = setInterval(() => {
      const now = new Date();
      const timeStr = `[${now.toTimeString().split(' ')[0]}.${String(
        now.getMilliseconds()
      ).padStart(3, '0')}]`;

      const simulatedMessages = [
        {
          tag: 'RTK_STREAM',
          message: '[DEMO] CAR_01 POSITION BEACON OK: 31.2482°N, 121.4721°E VEL: 0.00km/h',
          status: 'SYNC 0x00',
        },
        {
          tag: 'THERMO_PID',
          message: '[DEMO] CHAMBER_TEMP_SENSE: LOCKER_B04=65.3°C, HEATER_PWM=28%',
          status: 'PID_NORM',
        },
        {
          tag: 'ESC/POS_PRN',
          message: '[DEMO] KITCHEN_KDS HEARTBEAT ACK 1000ms · PAPER_ROLL_REMAIN: 82%',
          status: 'OK 0x06',
        },
        {
          tag: 'CAN_BUS',
          message: '[DEMO] BROADCAST_ID 0x18FF5021 ARBITRATION_WATCHDOG SCAN: 0 FAILURES',
          status: 'ACK 0x00',
        },
      ];

      const pick =
        simulatedMessages[
          Math.floor(Math.random() * simulatedMessages.length)
        ];

      const newLog: TelemetryLog = {
        id: 'log_' + Date.now(),
        timestamp: timeStr,
        tag: pick.tag,
        message: pick.message,
        status: pick.status,
        isError: false,
      };

      setLogs((prev) => [newLog, ...prev.slice(0, 40)]);
    }, 4500);

    return () => clearInterval(interval);
  }, [isStreaming]);

  // 跨组件熔断总线：监听 MerchantContingencyHub 经 obsidian_emergency_fuse_v1 派发的熔断状态并同步
  useEffect(() => {
    const onFuse = (e: Event) => {
      const detail = (e as CustomEvent<{ active: boolean; reason?: string }>).detail;
      if (detail && typeof detail.active === 'boolean') {
        setIsFrozen(detail.active);
        if (detail.reason) setFuseReason(detail.reason);
      }
    };
    window.addEventListener('obsidian_emergency_fuse_v1', onFuse as EventListener);
    return () => window.removeEventListener('obsidian_emergency_fuse_v1', onFuse as EventListener);
  }, []);

  // Drawer Toggle Handlers
  const handleToggleDrawer = (orderId: string) => {
    setOpenDrawerIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    setOpenDrawerIds(new Set(orders.map((o) => o.id)));
  };

  const handleCollapseAll = () => {
    setOpenDrawerIds(new Set());
  };

  // Full Refresh handler —— 真重校验：以宿主权威数据源（或预览基线）重新适配渲染副本并广播同步
  const handleRefresh = () => {
    setIsRefreshing(true);
    const nextOrders =
      hostOrders && hostOrders.length > 0 ? adaptHostOrders(hostOrders) : (INITIAL_ORDERS as Order[]);
    setOrders(nextOrders);
    // 跨组件同步：广播权威订单更新事件（与异常退款与兜底审核同款总线）
    // 【2026-11-18 数据接线审计】只在宿主确有订单时广播。原实现无条件广播 `hostOrders ?? []`，
    // 宿主为空数组时 App 的消费端会走到 else 分支，把 localStorage 旧快照（可能含演示种子）盖回 React state。
    try {
      if (typeof window !== 'undefined' && hostOrders && hostOrders.length > 0) {
        window.dispatchEvent(new CustomEvent('obsidian_orders_updated', { detail: hostOrders }));
      }
    } catch {
      /* no-op */
    }
    setTimeout(() => {
      setIsRefreshing(false);
      const now = new Date();
      setLogs((prev) => [
        {
          id: 'log_' + Date.now(),
          timestamp: `[${now.toTimeString().split(' ')[0]}.000]`,
          tag: 'RADAR_RELOAD',
          message:
            hostOrders && hostOrders.length > 0
              ? 'SUPERVISOR MANUAL SCREEN REFRESH · HOST ORDERS RE-VALIDATED & RE-RENDERED'
              : 'SUPERVISOR MANUAL SCREEN REFRESH · PREVIEW BASELINE RE-VALIDATED',
          status: 'DONE',
          isError: false,
        },
        ...prev,
      ]);
    }, 600);
  };

  // 紧急熔断确认：切换本地熔断态并经 obsidian_emergency_fuse_v1 总线与 MerchantContingencyHub 双向打通
  const handleFreezeConfirm = (reason: string) => {
    const next = !isFrozen;
    setIsFrozen(next);
    setFreezeModalOpen(false);
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('obsidian_emergency_fuse_v1', { detail: { active: next, reason } })
        );
      }
    } catch {
      /* no-op */
    }
    notify(
      next
        ? `⚠️ 已触发全站紧急熔断：${reason}`
        : '✅ 已解除紧急熔断，恢复实时调度'
    );
  };

  // Execute Arbitration Ruling —— 接宿主回调真回写（无回调时回退本地副本，保证预览可用）
  const handleExecuteRuling = (
    rulingType: 'redispatch' | 'apology_coupon' | 'instant_refund' | 'reject_lock',
    targetOrder: Order,
    extras?: { bountyAmount?: number; rejectReason?: string }
  ) => {
    const withHost = targetOrder as Order & { hostOrderNo?: string; isDineIn?: boolean; isPickup?: boolean };
    const hostNo = withHost.hostOrderNo || targetOrder.id;
    const now = new Date();
    const timeStr = `[${now.toTimeString().split(' ')[0]}.${String(
      now.getMilliseconds()
    ).padStart(3, '0')}]`;

    const buildAudit = (action: string, note: string) => {
      const host = hostOrders?.find((h) => (h.orderNo || h.id) === hostNo);
      return [
        ...(host?.auditLogs || []),
        {
          time: now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          operator: '餐车调度中枢',
          role: 'merchant' as const,
          action,
          note,
        },
      ];
    };

    let logMessage = '';
    let statusText = '';
    let updatedState = '';

    if (rulingType === 'redispatch') {
      const bounty = extras?.bountyAmount ?? 3.0;
      if (onAdvanceOrderStatus) {
        onAdvanceOrderStatus(hostNo, 'ready', {
          status: 'ready',
          stepIndex: 2,
          isEscalatedToMerchant: false,
          statusText: `仲裁裁定替派：已触发邻近骑手二次调度（赏金 +¥${bounty.toFixed(1)}）`,
          auditLogs: buildAudit('仲裁替派裁决', `中枢裁定二次调度，追加调度赏金 +¥${bounty.toFixed(1)}`),
        } as Partial<HostOrder>);
      }
      logMessage = `ARBITRATION_EXEC: TARGET ${targetOrder.id} TRIGGER_REDISPATCH -> ADJACENT COURIER SEARCH OK (BOUNTY +¥${bounty.toFixed(1)})`;
      statusText = 'ACK 0x7A REDISPATCH';
      updatedState = `已替派邻近骑手 · 重新配送中（赏金 +¥${bounty.toFixed(1)}）`;
    } else if (rulingType === 'apology_coupon') {
      if (onAdvanceOrderStatus) {
        onAdvanceOrderStatus(hostNo, 'ready', {
          status: 'ready',
          stepIndex: 2,
          compensationFlag: true,
          statusText: '仲裁裁定：已发免责道歉券 · 延迟合规',
          auditLogs: buildAudit('仲裁免责道歉券', '向顾客发送免责通知并发放超时补偿券'),
        } as Partial<HostOrder>);
      }
      logMessage = `ARBITRATION_EXEC: TARGET ${targetOrder.id} SMS_APOLOGY_SENT + ¥10 VOUCHER CREDITED`;
      statusText = 'SMS 0x00 OK';
      updatedState = '已发免责道歉券 · 延迟合规';
    } else if (rulingType === 'instant_refund') {
      if (onAuditRefund) {
        onAuditRefund(hostNo, true);
      } else if (onAdvanceOrderStatus) {
        onAdvanceOrderStatus(hostNo, 'refunded', {
          status: 'refunded',
          refundStatus: 'approved',
          statusText: '已全额退款取消',
        } as Partial<HostOrder>);
      }
      logMessage = `ARBITRATION_EXEC: TARGET ${targetOrder.id} FULL REFUND ¥${targetOrder.amount.toFixed(
        2
      )} RETURNED VIA WECHAT_PAY GATEWAY`;
      statusText = 'REFUND 0x200';
      updatedState = '全额极速退款已到账 · 纠纷结案';
    } else {
      const reason = extras?.rejectReason?.trim() || '仲裁驳回 · 固化存证';
      if (onAuditRefund) {
        onAuditRefund(hostNo, false, reason);
      } else if (onAdvanceOrderStatus) {
        onAdvanceOrderStatus(hostNo, 'cooking', {
          status: 'cooking',
          refundStatus: 'rejected',
          refundRejectReason: reason,
          statusText: '后厨现制中 (退款已驳回)',
        } as Partial<HostOrder>);
      }
      logMessage = `ARBITRATION_EXEC: TARGET ${targetOrder.id} DISPUTE REJECTED · CRC32 TAMPER-PROOF HASH RECORDED`;
      statusText = 'LOCKED 0xAA';
      updatedState = `裁决驳回 · 固化存证完毕（${reason}）`;
    }

    // 总线日志（真实动作回写后由宿主数据源驱动刷新；此处仅作审计留痕）
    setLogs((prev) => [
      {
        id: 'ruling_' + Date.now(),
        timestamp: timeStr,
        tag: 'ARBITRATION_RULING',
        message: logMessage,
        status: statusText,
        isError: rulingType === 'instant_refund',
      },
      ...prev,
    ]);

    // 无宿主回调（独立预览模式）时回退本地副本渲染，保证演示闭环
    if (!onAdvanceOrderStatus && !onAuditRefund) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === targetOrder.id
            ? {
                ...o,
                arbitrationState: updatedState,
                statusBadge: updatedState,
                slaRiskLevel: 'NORMAL',
                statusSeverity: 'neutral',
                quickAlert: {
                  icon: 'verified',
                  text: `仲裁完成: ${updatedState}`,
                  isError: false,
                },
              }
            : o
        )
      );
    }

    notify(
      rulingType === 'instant_refund'
        ? `工单 ${targetOrder.id} 全额极速退款已原路退回！`
        : rulingType === 'reject_lock'
        ? `工单 ${targetOrder.id} 退款仲裁已驳回并固化存证：${extras?.rejectReason?.trim() || '仲裁驳回'}`
        : `工单 ${targetOrder.id} 仲裁裁决已下发：${updatedState}`
    );
  };

  // Drawer action click handler
  const handleDrawerActionClick = (actionName: string, order: Order) => {
    setActionModalState({
      isOpen: true,
      actionName,
      order,
    });
  };

  const handleConfirmDrawerAction = (detail?: { bountyAmount?: number; redoReason?: string }) => {
    if (!actionModalState.order) return;
    const order = actionModalState.order;
    const now = new Date();
    const timeStr = `[${now.toTimeString().split(' ')[0]}.120]`;

    setLogs((prev) => [
      {
        id: 'action_' + Date.now(),
        timestamp: timeStr,
        tag: 'MANUAL_DISPATCH_CMD',
        message: `ORDER ${order.id} EXECUTED ACTION: ${actionModalState.actionName}`,
        status: 'EXEC_ACK 0x01',
        isError: false,
      },
      ...prev,
    ]);

    // 路由至兜底动作执行器（接宿主回调真回写；赏金档位 / 重做原因可经 detail 自定义）
    handleFallbackAction(actionModalState.actionName, order, detail);
  };

  // ==================== 宿主接线（MerchantContingencyHub 同款功能补全） ====================

  const notify = (msg: string) => showToast?.(msg);

  /** 退款仲裁：驳回（同 MerchantContingencyHub：onAuditRefund 优先，缺省 fallback onAdvanceOrderStatus） */
  const handleRejectRefund = (order: Order, reason: string) => {
    const hostNo = (order as Order & { hostOrderNo?: string }).hostOrderNo || order.id;
    if (onAuditRefund) {
      onAuditRefund(hostNo, false, reason);
    } else if (onAdvanceOrderStatus) {
      onAdvanceOrderStatus(hostNo, 'cooking', {
        status: 'cooking',
        refundStatus: 'rejected',
        refundRejectReason: reason,
        statusText: '后厨现制中 (退款已驳回)',
      } as Partial<HostOrder>);
    }
    notify(`工单 ${order.id} 退款申请已驳回：${reason}`);
  };

  /** 退款仲裁：同意并原路退款 */
  const handleApproveRefund = (order: Order) => {
    const hostNo = (order as Order & { hostOrderNo?: string }).hostOrderNo || order.id;
    if (onAuditRefund) {
      onAuditRefund(hostNo, true);
    } else if (onAdvanceOrderStatus) {
      onAdvanceOrderStatus(hostNo, 'refunded', {
        status: 'refunded',
        refundStatus: 'approved',
        statusText: '已全额退款取消',
      } as Partial<HostOrder>);
    }
    notify(`工单 ${order.id} 退款审核已通过，款项原路退回！`);
  };

  /** 权威状态机推进（同 MerchantContingencyHub 的阶段推进 + 差异化文案） */
  const handleAdvanceStatus = (order: Order, target: 'cooking' | 'ready' | 'delivering' | 'completed') => {
    const withHost = order as Order & { hostOrderNo?: string; isDineIn?: boolean; isPickup?: boolean };
    const hostNo = withHost.hostOrderNo || order.id;
    const isDineIn = !!withHost.isDineIn;
    const isPickup = !!withHost.isPickup;
    if (!onAdvanceOrderStatus) {
      notify('当前为独立预览模式（无宿主数据源），状态推进仅在商家总控内生效');
      return;
    }
    if (target === 'cooking') {
      onAdvanceOrderStatus(hostNo, 'cooking', {
        merchantAccepted: true,
        stepIndex: 1,
        status: 'cooking',
        statusText: '后厨现制制作中',
        progressPercent: 35,
      } as Partial<HostOrder>);
      notify(`已接单 ${order.id}，工单已流转至制作环节！`);
    } else if (target === 'ready') {
      onAdvanceOrderStatus(hostNo, 'ready', {
        status: 'ready',
        stepIndex: 2,
        statusText: isPickup ? '餐品已入保温柜待取' : '出餐完毕，待骑手取餐',
        progressPercent: 60,
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 已出餐，待骑手/顾客取餐！`);
    } else if (target === 'delivering') {
      onAdvanceOrderStatus(hostNo, 'delivering', {
        status: 'delivering',
        stepIndex: 3,
        statusText: isDineIn ? '堂食陆续出餐上桌中' : '骑手已取餐，专线极速配送中',
        progressPercent: isDineIn ? 75 : 80,
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 推进至配送环节！`);
    } else {
      onAdvanceOrderStatus(hostNo, 'completed', {
        status: 'completed',
        stepIndex: 4,
        progressPercent: 100,
        statusText: isDineIn ? '堂食结账翻台完成' : isPickup ? '顾客现场自提核销完成' : '餐品已妥投送达完成',
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 推进至【已完成】终态！`);
    }
  };

  /** 突发异常兜底工具（5 项，动作 → 宿主 onAdvanceOrderStatus，同 MerchantContingencyHub 执行逻辑） */
  const handleFallbackAction = (
    actionName: string,
    order: Order,
    detail?: { bountyAmount?: number; redoReason?: string }
  ) => {
    const withHost = order as Order & { hostOrderNo?: string };
    const hostNo = withHost.hostOrderNo || order.id;
    if (!onAdvanceOrderStatus) {
      notify('当前为独立预览模式（无宿主数据源），兜底动作仅在商家总控内生效');
      return;
    }
    const auditLog = (action: string, note: string) => {
      const host = hostOrders?.find((h) => (h.orderNo || h.id) === hostNo);
      return [
        ...(host?.auditLogs || []),
        {
          time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          operator: '餐车调度中枢',
          role: 'merchant' as const,
          action,
          note,
        },
      ];
    };
    if (actionName.includes('+加码转派')) {
      const host = hostOrders?.find((h) => (h.orderNo || h.id) === hostNo);
      const bounty = detail?.bountyAmount ?? 3.0;
      const newBounty = (host?.deliveryBounty || 0) + bounty;
      onAdvanceOrderStatus(hostNo, 'ready', {
        status: 'ready',
        stepIndex: 2,
        deliveryBounty: newBounty,
        isEscalatedToMerchant: false,
        statusText: `调度赏金已加码 +¥${bounty.toFixed(1)}，已再次广播周边骑手`,
        auditLogs: auditLog('加码转派赏金', `追加 +¥${bounty.toFixed(1)} 专送赏金，当前总补贴 ¥${newBounty.toFixed(1)}`),
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 已追加 ¥${bounty.toFixed(1)} 加急赏金并重新广播至骑手抢单池！`);
    } else if (actionName.includes('主理人直送')) {
      onAdvanceOrderStatus(hostNo, 'delivering', {
        status: 'delivering',
        stepIndex: 3,
        isMerchantSelfDelivery: true,
        courierName: '餐车主理人专属直送 (车长代送)',
        statusText: '餐车主理人已启动兜底自送，正在直达您的地址',
        progressPercent: 75,
        auditLogs: auditLog('启动主理人直送', '触发运力短缺兜底预案，主理人接管配送'),
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 已切换为【主理人专属自送】！`);
    } else if (actionName.includes('转自提')) {
      onAdvanceOrderStatus(hostNo, 'ready', {
        channelType: 'pickup',
        status: 'ready',
        stepIndex: 2,
        statusText: '已协商转为餐车自提，已原路退回运费 ¥6.00',
        totalAmount: Math.max(0, order.amount - 6.0),
        auditLogs: auditLog('转为到车自提', '已扣减并退还配送费 ¥6.00，餐品移至保温取餐格'),
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 已转为【到车自提】，已退还配送费 ¥6.00！`);
    } else if (actionName.includes('烤焦重做')) {
      const reason = detail?.redoReason?.trim() || '主厨加急重制中，已顺延送达并赠送顾客延误积分';
      onAdvanceOrderStatus(hostNo, 'cooking', {
        status: 'cooking',
        stepIndex: 1,
        etaMinutes: (hostOrders?.find((h) => (h.orderNo || h.id) === hostNo)?.etaMinutes || 12) + 8,
        statusText: `餐车主厨加急重制中（${reason}）`,
        auditLogs: auditLog('重做报备与延误补偿', `${reason}；顺延送达时间 8 分钟并推送顾客补偿 500 积分`),
      } as Partial<HostOrder>);
      notify(`已提交工单 ${order.id} 重制报备，已顺延送达时间并赠送延误补贴！`);
    } else if (actionName.includes('存证妥投')) {
      onAdvanceOrderStatus(hostNo, 'completed', {
        status: 'completed',
        stepIndex: 4,
        progressPercent: 100,
        statusText: '已由商家核验拍照妥投存证',
        auditLogs: auditLog('安全妥投审核归档', '骑手存证照片核验通过，工单闭环归档'),
      } as Partial<HostOrder>);
      notify(`工单 ${order.id} 妥投审核通过，状态推进至【已完成】并归档！`);
    } else {
      notify(`指令「${actionName}」已下发（详情见仲裁工坊与总线流）`);
    }
  };

  // Render isolated mobile design interface on mobile viewports or when explicitly toggled
  if (isMobileViewport || forceMobileView) {
    return (
      <MobileConsole
        hostOrders={hostOrders}
        onAdvanceOrderStatus={onAdvanceOrderStatus}
        onAuditRefund={onAuditRefund}
        showToast={showToast}
        onExitMobilePreview={
          !isMobileViewport ? () => setForceMobileView(false) : undefined
        }
        isDesktopPreviewFrame={!isMobileViewport && isMobileFrameMode}
        onToggleFrameMode={
          !isMobileViewport
            ? () => setIsMobileFrameMode((prev) => !prev)
            : undefined
        }
      />
    );
  }

  return (
    <div id="top" className={`radar-console-shell text-[#2b2b26] antialiased ${embedded ? 'flex items-stretch' : 'min-h-screen'}`}>
      {/* 1. Left Sidebar Navigation（2026-10-10 用户裁决：嵌入模式恢复副本自带频道侧边栏、
          删除自带 URBAN RADAR 顶栏 —— 中枢作为内容区模块显示，不再全屏接管。
          Sidebar 在 embedded 下用 sticky 弹性子项定位，避免遮挡商家端自带侧栏。 */}
      <Sidebar
        embedded={embedded}
        activeChannel={activeChannel}
        onSelectChannel={setActiveChannel}
        counts={counts}
        onInspectAudit={() => setAuditModalOpen(true)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        telemetry={{
          activeCount: orders.length,
          // 以下遥测一律由当前批次工单实时派生，禁止写死演示值
          exceptionRate: `${
            orders.length
              ? (orders.filter((o) => o.slaRiskLevel === 'CRIT' || o.slaRiskLevel === 'HIGH').length /
                  orders.length *
                  100).toFixed(2)
              : '0.00'
          }%`,
          hasCritAlert: orders.some((o) => o.slaRiskLevel === 'CRIT' || o.slaRiskLevel === 'HIGH'),
          critAlertCount: orders.filter((o) => o.slaRiskLevel === 'CRIT' || o.slaRiskLevel === 'HIGH').length,
          slaMin: orders.length
            ? Number(((orders.filter((o) => o.slaRiskLevel === 'CRIT' || o.slaRiskLevel === 'HIGH').length / orders.length) * 10).toFixed(1))
            : 0,
          // 厨房负载：以「非低风险的活跃席位占比」近似承压度（radar Order 无 status 字段）
          kitchenLoad: orders.length
            ? Math.min(99, Math.round((orders.filter((o) => o.slaRiskLevel === 'CRIT' || o.slaRiskLevel === 'HIGH' || o.slaRiskLevel === 'ACTIVE').length / orders.length) * 100))
            : 0,
          // 恢复率：已脱险（NORMAL）席位占比
          recoveryRate: `${
            orders.length
              ? Math.round((orders.filter((o) => o.slaRiskLevel === 'NORMAL').length / orders.length) * 100)
              : 0
          }%`,
        }}
      />

      {/* Main workspace container (standalone: adapts to sidebar w-60/w-14; embedded: flex 子项自适应) */}
      <div
        className={`${
          !embedded && (isSidebarCollapsed ? 'pl-14' : 'pl-60')
        } ${embedded ? 'flex-1 min-w-0' : 'min-h-screen'} flex flex-col transition duration-normal`}
      >
        {/* 2. Top Navigation Bar —— 仅独立全屏模式渲染；嵌入模式按用户裁决删除
            （搜索/频道切换由 FilterBar 承担，熔断状态经 emergency_fuse 总线同步） */}
        {!embedded && (
          <Header
            activeChannel={activeChannel}
            onSelectChannel={setActiveChannel}
            onOpenSearchPalette={() => setSearchPaletteOpen(true)}
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
            onToggleFreeze={() => setFreezeModalOpen(true)}
            isFrozen={isFrozen}
            onOpenMobileView={() => setForceMobileView(true)}
          />
        )}

        {/* 3. Main Body Canvas (Frosted Glass Workspace Container) */}
        <main className="px-space-md sm:px-space-lg py-space-md bg-page-bg flex-1">
          <div className="flex flex-col w-full">
            {/* Frozen system warning banner（对齐母版 signal-critical 语义，去除毛玻璃云影） */}
            {isFrozen && (
              <div className="mb-4 p-space-md bg-signal-critical-surface border border-signal-critical-border rounded-console text-signal-critical-strong flex items-center justify-between">
                <div className="inline-flex items-center gap-2 font-semibold text-[13px] leading-none">
                  <span className="material-symbols-outlined text-signal-critical">lock</span>
                  <span className="leading-none">全站紧急熔断已生效 · 自动派单与智能柜脱扣已暂停，全部工单转入人工席位裁决</span>
                </div>
                <button
                  onClick={() => setIsFrozen(false)}
                  type="button"
                  className="px-space-md py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-console text-[12px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                >
                  立即解除熔断
                </button>
              </div>
            )}

            {/* View Mode & Filter Sub-nav */}
            <FilterBar
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              activeChannel={activeChannel}
              onSelectChannel={setActiveChannel}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onExpandAll={handleExpandAll}
              onCollapseAll={handleCollapseAll}
              highRiskOnly={highRiskOnly}
              onToggleHighRiskOnly={() => setHighRiskOnly(!highRiskOnly)}
              counts={counts}
              isPolling={isStreaming}
              onTogglePolling={() => setIsStreaming(!isStreaming)}
            />

            {/* Stowed Arbitration Workshop Restore Bar (shown when workshop is hidden) */}
            {isWorkshopHidden && (
              <div className="mb-3 px-4 py-2 bg-card-bg rounded-console-lg border border-border-main flex items-center justify-between text-[12px] font-mono tabular-nums">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-signal-critical-text font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-signal-critical"></span>
                    即时仲裁决策工坊已收纳
                  </span>
                  <span className="text-border-main">|</span>
                  <span className="text-text-body truncate">
                    当前锁定运单: <strong className="text-text-prominent">{selectedOrder.id}</strong> ({selectedOrder.typeLabel}) ·{' '}
                    <span className="text-signal-critical-text font-semibold">{selectedOrder.arbitrationState}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsWorkshopHidden(false)}
                  className="h-7 px-3 rounded-[3px] glass-btn-primary text-[11.5px] leading-none font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ml-3"
                >
                  <span className="material-symbols-outlined">
                    right_panel_open
                  </span>
                  <span className="leading-none">展开即时仲裁决策工坊</span>
                </button>
              </div>
            )}

            {/* ACCORDION DRAWER + INCIDENT WORKSHOP SPLIT VIEW */}
            <div className="grid grid-cols-12 gap-5 w-full mb-6 items-start">
              {/* LEFT: ACCORDION DRAWER PIPELINE LIST */}
              <div
                ref={orderListRef}
                className={`col-span-12 ${
                  isWorkshopHidden ? 'lg:col-span-12' : 'lg:col-span-7'
                } flex flex-col gap-3 transition`}
              >
                {filteredOrders.length === 0 ? (
                  <div className="p-10 text-center glass-card rounded-[4px] flex flex-col items-center gap-3">
                    <span className="text-[13px] text-text-muted">
                      当前筛选条件下暂无匹配的运单或工单记录
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChannel('all');
                        setHighRiskOnly(false);
                        setSearchQuery('');
                      }}
                      className="px-3.5 py-1.5 glass-btn-primary rounded-[3px] text-[12px] font-semibold cursor-pointer"
                    >
                      重置全部筛选条件
                    </button>
                  </div>
                ) : (
                  filteredOrders.map((order) => (
                    <DrawerItem
                      key={order.id}
                      order={order}
                      isOpen={openDrawerIds.has(order.id)}
                      isSelectedForArbitration={selectedOrder.id === order.id}
                      viewMode={viewMode}
                      onToggle={() => handleToggleDrawer(order.id)}
                      onSelectForArbitration={() => {
                        setSelectedOrderId(order.id);
                        setIsWorkshopHidden(false);
                      }}
                      onActionClick={handleDrawerActionClick}
                      onApproveRefund={hostOrders ? () => handleApproveRefund(order) : undefined}
                      onRejectRefund={hostOrders ? (reason) => handleRejectRefund(order, reason) : undefined}
                      onOpenChat={
                        hostOrders
                          ? () => {
                              const host = hostOrders.find(
                                (h) => (h.orderNo || h.id) === (order as Order & { hostOrderNo?: string }).hostOrderNo
                              );
                              if (host) {
                                setChatHostOrder(host);
                              } else {
                                notify('未在宿主订单池中找到该工单对应记录');
                              }
                            }
                          : undefined
                      }
                      onAdvanceStatus={hostOrders ? (target) => handleAdvanceStatus(order, target) : undefined}
                    />
                  ))
                )}
              </div>

              {/* RIGHT: INSTANT INCIDENT ARBITRATION WORKSHOP (5 COLS) */}
              {!isWorkshopHidden && (
                <div className="col-span-12 lg:col-span-5">
                  <ArbitrationWorkshop
                    selectedOrder={selectedOrder}
                    onExecuteRuling={handleExecuteRuling}
                    onHideWorkshop={() => setIsWorkshopHidden(true)}
                  />
                </div>
              )}
            </div>

            {/* INDUSTRIAL BUS STREAM TERMINAL DOCK */}
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-signal-amber-text bg-signal-amber-surface border border-signal-amber-border rounded-console px-2 py-0.5">
                演示数据流 · 非真实总线报文
              </span>
              <span className="text-[10px] text-text-muted">开启后滚动播放内置演示日志，非真实设备报文</span>
            </div>
            <IndustrialBusStream
              logs={logs}
              onClearLogs={() => setLogs([])}
              isStreaming={isStreaming}
              onToggleStream={() => setIsStreaming(!isStreaming)}
              bufferSizeText={`${(logs.length * 0.56).toFixed(1)}KB / 64KB`}
            />
          </div>
        </main>
      </div>

      {/* Interactive Modals */}
      <FreezeModal
        isOpen={freezeModalOpen}
        isFrozen={isFrozen}
        fuseReason={fuseReason}
        onFuseReasonChange={setFuseReason}
        onClose={() => setFreezeModalOpen(false)}
        onConfirm={handleFreezeConfirm}
      />

      <CommandPalette
        isOpen={searchPaletteOpen}
        onClose={() => setSearchPaletteOpen(false)}
        orders={orders}
        onSelectOrder={(order) => {
          setSelectedOrderId(order.id);
          setOpenDrawerIds((prev) => new Set([...prev, order.id]));
        }}
      />

      <ActionModal
        isOpen={actionModalState.isOpen}
        actionName={actionModalState.actionName}
        order={actionModalState.order}
        onClose={() =>
          setActionModalState({ isOpen: false, actionName: '', order: null })
        }
        onConfirm={handleConfirmDrawerAction}
      />

      <AuditModal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
      />

      {/* 三端即时气泡联络室（接线宿主 UnifiedOmniChatModal，同 MerchantContingencyHub） */}
      {chatHostOrder && (
        <Suspense fallback={null}>
          <UnifiedOmniChatModal
            isOpen={true}
            order={chatHostOrder}
            viewerRole="merchant"
            onClose={() => setChatHostOrder(null)}
            onAdvanceOrderStatus={onAdvanceOrderStatus}
            onAuditRefund={onAuditRefund}
            showToast={showToast}
          />
        </Suspense>
      )}
    </div>
  );
}
