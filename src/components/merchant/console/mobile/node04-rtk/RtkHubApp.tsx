import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import './rtkConsole.css';
import './rtkConsole.embed.css';
import {
  INITIAL_ORDERS,
  INITIAL_ALERTS,
  INITIAL_LOCKERS,
} from './data/mockOrders';
import { INITIAL_TABLES, INITIAL_QUEUE } from './data/mockTables';
import { INITIAL_AUDIT_LOGS } from './data/mockAuditLogs';
import { Order, SystemAlert, ThermalLocker, DiningTable, WaitingQueueItem } from './types';
import { AuditLogItem } from './types/audit';
import { sound } from './utils/audio';
import { Header } from './components/Header';
import { BottomNav, NavTab, TableEmbeddedView, OrderEmbeddedView } from './components/BottomNav';
import { PrintModal } from './components/modals/PrintModal';
import { TableSwitchModal } from './components/modals/TableSwitchModal';
import { CallRiderModal } from './components/modals/CallRiderModal';
import { PickupVerifyModal } from './components/modals/PickupVerifyModal';
import { LockerDepositModal } from './components/modals/LockerDepositModal';
import { AlertsModal } from './components/modals/AlertsModal';
import { StaffModal } from './components/modals/StaffModal';
import { NodeStatusModal } from './components/modals/NodeStatusModal';
import { NewOrderModal } from './components/modals/NewOrderModal';
import { EditOrderModal } from './components/modals/EditOrderModal';
import { AuditLogModal } from './components/modals/AuditLogModal';
import { CheckoutModal } from './components/modals/CheckoutModal';
import { KdsView } from './components/views/KdsView';
import { AlertsView } from './components/views/AlertsView';
import { BayMonitoringView } from './components/views/BayMonitoringView';
import { TableMatrixView } from './components/views/TableMatrixView';
import { OmnichannelOrdersView } from './components/views/OmnichannelOrdersView';
import { DateFilterPreset } from './types';
import { hubItemsToHostDishItems, type RtkHostBridge, type RtkHubDomains, type HostDishLite } from './hostOrderAdapter';

/**
 * RtkHubApp —— NODE-04·RTK 手机端全渠道中枢（移植自独立源码包 src/App.tsx）
 *
 * 与源码包的差异（仅接线层，UI 保持原样）：
 *   1) 接收宿主注入的 initialOrders / initialTables（已由 hostOrderAdapter 映射）；
 *      宿主数据存在时接管，否则回退内置演示数据（保证独立运行/占位时界面不空）。
 *   2) embedded 为真时附加 .rtk-embed（fixed→sticky 宿主内嵌修正，见 rtkConsole.embed.css）。
 *   3) hostToast：内部 Toast 同时透传宿主 Toast 总线（与旧版接线口径一致）。
 *   4) 默认日期取「真实今天」，修正源码包硬编码演示日期导致的整批滤空（宿主订单到达即今天）。
 *   5) 档1 接线（2026-10-15）：hostBridge —— 宿主回写回调束。中枢订单动作改为
 *      「本地乐观更新 + 调宿主 handler（宿主为真源）」双写；缺省时行为与源码包一致。
 */
export interface RtkHubAppProps {
  /** 宿主真实工单（中枢契约，已映射） */
  initialOrders?: Order[];
  /** 宿主真实桌台（中枢契约，已映射） */
  initialTables?: DiningTable[];
  /** 宿主真实菜品（轻量投影）——驱动「档口沽清即时管控矩阵」；缺省回退内置演示标的 */
  hostDishes?: HostDishLite[];
  /** 宿主内嵌标志（附加 .rtk-embed） */
  embedded?: boolean;
  /** 宿主 Toast 总线透传 */
  hostToast?: (msg: string, isSuccess?: boolean) => void;
  /** 档1 接线：宿主订单回写桥（onAdvanceOrderStatus/onRejectOrder/onDeleteOrder/
   *  onAuditRefund/onToggleNonRefundable/onSyncOrderItems；缺省=独立演示形态） */
  hostBridge?: RtkHostBridge;
  /** 档3-lite：宿主演示域状态（等位/恒温柜/告警/审计日志）——宿主为单一数据源 */
  hubDomains?: RtkHubDomains;
}

export const RtkHubApp: React.FC<RtkHubAppProps> = ({
  initialOrders,
  initialTables,
  hostDishes,
  embedded = false,
  hostToast,
  hostBridge,
  hubDomains
}) => {
  const [orders, setOrders] = useState<Order[]>(
    initialOrders && initialOrders.length > 0 ? initialOrders : INITIAL_ORDERS
  );
  // 档3-lite：演示域四态 —— 宿主下发则直用（宿主为唯一数据源，副本纯展示）；
  // 未下发（独立演示）时回退本地态。影子 setter 使全部既有调用点零改动。
  const [localAlerts, setLocalAlerts] = useState<SystemAlert[]>(INITIAL_ALERTS);
  const [localLockers, setLocalLockers] = useState<ThermalLocker[]>(INITIAL_LOCKERS);
  const [localQueue, setLocalQueue] = useState<WaitingQueueItem[]>(INITIAL_QUEUE);
  const [localAuditLogs, setLocalAuditLogs] = useState<AuditLogItem[]>(INITIAL_AUDIT_LOGS);
  const alerts = hubDomains?.alerts ?? localAlerts;
  const setAlerts = hubDomains?.setAlerts ?? setLocalAlerts;
  const lockers = hubDomains?.lockers ?? localLockers;
  const setLockers = hubDomains?.setLockers ?? setLocalLockers;
  const queue = hubDomains?.queue ?? localQueue;
  const setQueue = hubDomains?.setQueue ?? setLocalQueue;
  const auditLogs = hubDomains?.auditLogs ?? localAuditLogs;
  const setAuditLogs = hubDomains?.setAuditLogs ?? setLocalAuditLogs;
  const [tables, setTables] = useState<DiningTable[]>(
    initialTables && initialTables.length > 0 ? initialTables : INITIAL_TABLES
  );

  // 宿主数据接管：外部工单/桌台变化时同步（与旧版接线口径一致）
  useEffect(() => {
    if (initialOrders && initialOrders.length > 0) setOrders(initialOrders);
  }, [initialOrders]);
  useEffect(() => {
    if (initialTables && initialTables.length > 0) setTables(initialTables);
  }, [initialTables]);

  // 日期筛选器状态 (Date Filter & History Recall)
  // 接线修复（2026-10-15 v2，与源码结构对齐）：① selectedDate 取「真实今天」；
  // ② 适配器给宿主订单盖「真实今天」→ 二者相等，'today' 预设不再滤空；
  // ③ 有宿主订单时保持源码默认 'today'（版本胶囊「今日 MM/DD · ¥金额」与源码一致），
  // 无宿主订单时回退 'all'（避免演示数据日期不匹配导致空列表）。
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  const [datePreset, setDatePreset] = useState<DateFilterPreset>(
    initialOrders && initialOrders.length > 0 ? 'today' : 'all'
  );

  // Tab & filters (默认以「堂食台位精密矩阵」为主界面，工单界面已按要求删除)
  const [activeTab, setActiveTab] = useState<NavTab>('tables');

  // 台位顶栏内嵌组件渲染调度 ('metrics-donut' | 'queue' | 'none')
  const [tableEmbeddedView, setTableEmbeddedView] = useState<TableEmbeddedView>('metrics-donut');

  // 工单顶栏内嵌 4 大全新视图调度 ('dispatch-list' | 'radar-sla' | 'settlement-risk' | 'scanner-delivery' | 'none')
  const [orderEmbeddedView, setOrderEmbeddedView] = useState<OrderEmbeddedView>('dispatch-list');

  // Modals state
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [tableSwitchOrder, setTableSwitchOrder] = useState<Order | null>(null);
  const [callRiderOrder, setCallRiderOrder] = useState<Order | null>(null);
  const [pickupVerifyOrder, setPickupVerifyOrder] = useState<Order | null>(null);
  const [lockerDepositOrder, setLockerDepositOrder] = useState<Order | null>(null);
  const [isAlertsModalOpen, setIsAlertsModalOpen] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isNodeStatusModalOpen, setIsNodeStatusModalOpen] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const addAuditLog = (log: Omit<AuditLogItem, 'id' | 'timestamp' | 'date'>) => {
    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 8);
    const newLog: AuditLogItem = {
      ...log,
      id: `AUD-${selectedDate.replace(/-/g, '')}-${String(auditLogs.length + 1).padStart(4, '0')}`,
      timestamp: timeStr,
      date: selectedDate,
    };
    setAuditLogs((prev) => [newLog, ...prev]);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    // 宿主 Toast 总线透传（内部 Toast + 宿主 Toast 双通道，与旧版接线口径一致）
    hostToast?.(msg, true);
    setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  };

  // Date-based filter label
    const selectedDateLabel =
    datePreset === 'today'
      ? `今日 ${selectedDate.slice(5).replace('-', '/')}`
      : datePreset === 'yesterday'
      ? '昨日 10/01'
      : datePreset === 'before-yesterday'
      ? '前日 09/30'
      : datePreset === 'last7'
      ? '近7天'
      : datePreset === 'all'
      ? '全量'
      : selectedDate.slice(5).replace('-', '/');

  // Filter orders by date
  const dateFilteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const oDate = order.date || '2026-10-02';
      if (datePreset === 'all') return true;
      if (datePreset === 'last7') {
        return oDate >= '2026-09-25' && oDate <= '2026-10-02';
      }
      return oDate === selectedDate;
    });
  }, [orders, datePreset, selectedDate]);

  // Compute metrics based on date selection
  const totalRevenue = useMemo(
    () => dateFilteredOrders.reduce((sum, o) => sum + o.netAmount, 0),
    [dateFilteredOrders]
  );

  const occupancyRate = useMemo(() => {
    const total = tables.length;
    if (total === 0) return 0;
    const occupied = tables.filter((t) => t.status === 'dining').length;
    return Math.round((occupied / total) * 100);
  }, [tables]);

  // Business Action Handlers
  const handleToggleDishStrike = (orderId: string, itemId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        return {
          ...order,
          items: order.items.map((item) =>
            item.id === itemId ? { ...item, struck: !item.struck } : item
          ),
        };
      })
    );
    // 档2 接线：KDS 划菜回写宿主桌台菜品进度（按名称匹配；struck 取翻转前的值，
    // 故 serveStatus 取反：翻转前已 struck → 翻转后恢复 'cooking'，反之 'served'）
    const targetOrder = orders.find((o) => o.id === orderId);
    const targetItem = targetOrder?.items.find((it) => it.id === itemId);
    if (targetOrder && targetItem) {
      hostBridge?.onSyncOrderItems?.(orderId, [
        {
          name: targetItem.name,
          quantity: Number(targetItem.quantity ?? 1),
          price: Number(targetItem.price ?? 0),
          serveStatus: targetItem.struck ? 'cooking' : 'served',
        },
      ]);
    }
  };

  const handleBatchStrikeStation = (station: 'grill' | 'bar' | 'dessert') => {
    setOrders((prev) =>
      prev.map((order) => ({
        ...order,
        items: order.items.map((item) =>
          item.station === station ? { ...item, struck: true } : item
        ),
      }))
    );
  };

  const handleTableSwitch = (newTable: string, newPeople: number) => {
    if (!tableSwitchOrder) return;
    setOrders((prev) =>
      prev.map((o) =>
        o.id === tableSwitchOrder.id
          ? {
              ...o,
              tableInfo: o.tableInfo
                ? { ...o.tableInfo, table: newTable, people: newPeople }
                : { table: newTable, people: newPeople, server: '系统调度', canRefund: true },
            }
          : o
      )
    );
    sound.playCompleteChime();
    showToast(`工单 #${tableSwitchOrder.id} 已成功转台至 ${newTable} (${newPeople}位)`);
    setTableSwitchOrder(null);
  };

  const handleDepositLocker = (bayNumber: string) => {
    if (!lockerDepositOrder) return;
    const orderId = lockerDepositOrder.id;
    const pickupCode = Math.floor(1000 + Math.random() * 9000).toString();
    setLockers((prev) =>
      prev.map((l) =>
        l.bayNumber === bayNumber
          ? {
              ...l,
              status: 'ready',
              orderId,
              pickupCode,
            }
          : l
      )
    );
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              pickupInfo: {
                lockerName: `${bayNumber}号仓`,
                pickupCode,
                tempHumid: '55°C / 42%',
                baySensor: '正常',
              },
            }
          : o
      )
    );
    sound.playCompleteChime();
    showToast(`餐品已存入 ${bayNumber}号自提柜，取餐码 [${pickupCode}]`);
    setLockerDepositOrder(null);
  };

  const handleVerifyPickup = (order: Order) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, isCompleted: true, status: 'done' } : o))
    );
    // 档1 接线：自提核销回写宿主（done ↔ completed，云端可追溯）
    hostBridge?.onAdvanceOrderStatus?.(order.id, 'completed');
    sound.playCompleteChime();
    showToast(`工单 #${order.id} 自提核销成功！`);
    setPickupVerifyOrder(null);
  };

  const handleUnlockLocker = (bayNumber: string) => {
    sound.playLockerBeep();
    showToast(`已向 ${bayNumber}号自提柜下发远程电磁开锁指令！`);
    addAuditLog({
      category: 'hardware_iot',
      categoryLabel: '硬件IoT',
      severity: 'warning',
      actionName: '远程电磁强制弹门指令',
      operator: { id: 'OP-02', name: '阿豪', role: '当班调度员' },
      terminal: '车载主控制台 CAN-04',
      targetType: 'locker',
      targetId: `${bayNumber}号仓`,
      description: `调度员下发远程电磁解锁脉冲，格门开锁弹开`,
      supervisorAuth: {
        required: true,
        approvedBy: '张主管 (PIN鉴权通过)',
        reason: '顾客现场取餐/人工远程强开',
      },
      diff: [
        { field: 'lock', label: '电磁闭锁状态', before: 'LOCKED', after: 'POP_OPEN' },
      ],
      ipOrCanId: 'CAN-ID: 0x4A2 (格门驱动)',
    });
  };

  const handleResolveAlert = (id: string) => {
    const targetAlert = alerts.find((a) => a.id === id);
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, resolved: true } : a))
    );
    sound.playTick();
    showToast('已确认并解除当前系统预警');
    addAuditLog({
      category: 'emergency_risk',
      categoryLabel: '风控预警',
      severity: 'notice',
      actionName: '人工处置并解除系统预警',
      operator: { id: 'OP-02', name: '阿豪', role: '当班调度员' },
      terminal: '车载主控制台 CAN-04',
      targetType: 'system',
      targetId: targetAlert?.title || id,
      description: `调度员确认现场状况，解除系统预警「${targetAlert?.title || id}」`,
      diff: [
        { field: 'resolved', label: '处置状态', before: 'ACTIVE (生效中)', after: 'RESOLVED (已解除)' },
      ],
      ipOrCanId: 'DISPATCH-TERMINAL: 192.168.4.11',
    });
  };

  const handleAddOrder = (newOrderData: Partial<Order>) => {
    const newId = (1000 + Math.floor(Math.random() * 9000)).toString();
    const order: Order = {
      id: newId,
      type: newOrderData.type || 'dine-in',
      channelLabel:
        newOrderData.type === 'dine-in'
          ? '堂食外摆'
          : newOrderData.type === 'pickup'
          ? '到店自提'
          : '美团外卖',
      status: 'pending',
      statusText: '制作中',
      totalAmount: newOrderData.totalAmount || 88,
      netAmount: newOrderData.netAmount || 88,
      paymentMethod: '微信支付',
      createdAt: new Date().toTimeString().slice(0, 5),
      date: selectedDate,
      isCompleted: false,
      priority: newOrderData.priority || 'normal',
      items: newOrderData.items || [
        {
          id: 'item-1',
          name: '主厨招牌黑椒炙烤和牛排',
          spec: '五分熟 / 现磨黑胡椒',
          quantity: 1,
          struck: false,
          station: 'grill',
        },
      ],
      tableInfo:
        newOrderData.type === 'dine-in'
          ? newOrderData.tableInfo || { table: 'A01', people: 2, server: '调度员', canRefund: true }
          : undefined,
      pickupInfo:
        newOrderData.type === 'pickup'
          ? {
              lockerName: '02号仓',
              pickupCode: '8821',
              tempHumid: '55°C / 45%',
              baySensor: '正常',
            }
          : undefined,
    };

    setOrders((prev) => [order, ...prev]);
    sound.playCompleteChime();
    showToast(`已成功录入新工单 #${newId}！`);
    setIsNewOrderModalOpen(false);
  };

  const handleSaveEditOrder = (updatedOrder: Order) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
    );
    // 档1 接线：改单的菜品状态（划菜/上桌）回写宿主桌台菜品进度（按名称匹配同步）。
    // 已知边界：宿主通道仅同步 serveStatus/prepProgress/serveTime，新增菜品的增补不在本通道。
    hostBridge?.onSyncOrderItems?.(updatedOrder.id, hubItemsToHostDishItems(updatedOrder));
    sound.playCompleteChime();
    showToast(`工单 #${updatedOrder.id} 变更已成功保存！`);
    setEditOrder(null);
  };

  return (
    <div className={`rtk-scope${embedded ? ' rtk-embed' : ''} min-h-screen bg-[#f4f6f8] text-[#1a1a17] flex justify-center selection:bg-[#35404e] selection:text-white font-sans antialiased overflow-x-hidden`}>
      {/* Toast Notification Capsule */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 400 }}
            className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-[#111827]/95 backdrop-blur-md text-white px-3.5 py-1.5 rounded-[4px] shadow-lg text-[12px] font-semibold tracking-wide flex items-center gap-2 border border-[#37352f]/80 pointer-events-none max-w-[90vw] truncate"
          >
            <span className="material-symbols-outlined text-[15px] text-[#8a99ad] shrink-0">
              notifications_active
            </span>
            <span className="truncate">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container - Standard Mobile Viewport 430px */}
      <div className="w-full max-w-[430px] min-h-screen flex flex-col bg-[#f4f6f8] relative border-x border-[#e5e7eb] shadow-sm pb-2">
        {/* Top Header Bar */}
        <Header
          alertCount={alerts.filter((a) => !a.resolved).length}
          totalRevenue={totalRevenue}
          totalOrdersCount={dateFilteredOrders.length}
          avgPrepTime="4.8m"
          selectedDateLabel={selectedDateLabel}
          selectedDate={selectedDate}
          datePreset={datePreset}
          onBack={() => {
            if (activeTab !== 'tables') {
              setActiveTab('tables');
              showToast('已返回堂食台位大盘');
            } else if (tableEmbeddedView !== 'metrics-donut') {
              setTableEmbeddedView('metrics-donut');
              showToast('已返回工作台概览');
            } else {
              showToast('当前已在工作台中枢主页');
            }
          }}
          onSelectDate={(date, preset) => {
            setSelectedDate(date);
            setDatePreset(preset);
            if (preset === 'today') showToast('已切换至今日实时数据');
            else if (preset === 'yesterday') showToast('已切换至昨日历史数据');
            else if (preset === 'before-yesterday') showToast('已切换至前日历史数据');
            else if (preset === 'last7') showToast('已聚合近7天数据流水');
            else if (preset === 'all') showToast('已展示全量历史数据');
            else showToast(`已检索 ${date} 历史记录`);
          }}
          onOpenAlerts={() => setIsAlertsModalOpen(true)}
          onOpenStaff={() => setIsStaffModalOpen(true)}
          onOpenNodeStatus={() => setIsNodeStatusModalOpen(true)}
          onOpenAuditLog={() => setIsAuditModalOpen(true)}
          onTriggerNewOrder={() => setIsNewOrderModalOpen(true)}
          onOpenPickupVerify={() => {
            const pickupOrder = orders.find((o) => o.type === 'pickup' && !o.isCompleted) || orders[0];
            setPickupVerifyOrder(pickupOrder);
          }}
          onBatchPrint={() => {
            sound.playCompleteChime();
            showToast(`🖨️ 已成功向厨房与前台下发批打指令！`);
          }}
          onToggleVoice={(enabled) => {
            showToast(enabled ? '📢 语音对讲与出单播报系统已上线' : '🔇 语音调度系统已静音');
          }}
        />

        {/* Main Content Area - 纯手机端紧凑布局 */}
        <main className="flex-1 flex flex-col w-full pt-12 pb-2 px-0 bg-[#fcfcfb]">
          {/* Tab 0: 全渠道工单总控台 (包含6大状态分栏、4渠道、扫码核销、划菜补偿、退单审核、全息抽屉及4大顶栏内嵌视图) */}
          {activeTab === 'orders' && (
            <div key="orders" className="flex-1 flex flex-col w-full animate-tab-view">
              <OmnichannelOrdersView
                orders={dateFilteredOrders}
                onUpdateOrders={setOrders}
                selectedDateLabel={selectedDateLabel}
                datePreset={datePreset}
                embeddedView={orderEmbeddedView}
                onSelectEmbeddedView={setOrderEmbeddedView}
                onPrintSingleOrder={(o) => setPrintOrder(o)}
                onEditOrder={(o) => setEditOrder(o)}
                onOpenDepositLocker={(o) => setLockerDepositOrder(o)}
                onOpenCallRider={(o) => setCallRiderOrder(o)}
                onOpenPickupVerify={(o) => setPickupVerifyOrder(o)}
                onOpenAuditDrawer={() => setIsAuditModalOpen(true)}
                onOpenTableSwitch={(o) => setTableSwitchOrder(o)}
                onTriggerNewOrder={() => setIsNewOrderModalOpen(true)}
                onOpenNodeStatus={() => setIsNodeStatusModalOpen(true)}
                onNavigateToTables={() => setActiveTab('tables')}
                showToast={showToast}
                hostBridge={hostBridge}
              />
            </div>
          )}

          {/* Tab 1: 堂食台位精密矩阵 V2 (核心一级主屏) */}
          {activeTab === 'tables' && (
            <div key="tables" className="flex-1 flex flex-col w-full animate-tab-view">
              <TableMatrixView
                orders={orders}
                tables={tables}
                queue={queue}
                onUpdateTables={setTables}
                onUpdateQueue={setQueue}
                onPrintOrder={(o) => setPrintOrder(o)}
                onSwitchTable={(o) => setTableSwitchOrder(o)}
                onCheckoutOrder={(o) => setCheckoutOrder(o)}
                showToast={showToast}
                embeddedView={tableEmbeddedView}
                onSelectEmbeddedView={setTableEmbeddedView}
              />
            </div>
          )}

          {/* Tab 2: 档口划菜出单屏 (KDS) */}
          {activeTab === 'ticket-expedite' && (
            <div key="ticket-expedite" className="animate-tab-view">
              <KdsView
                orders={orders}
                onToggleDishStrike={handleToggleDishStrike}
                onBatchStrikeStation={handleBatchStrikeStation}
                showToast={showToast}
              />
            </div>
          )}

          {/* Tab 3: 突发插单与告警应急 */}
          {activeTab === 'rush-alerts' && (
            <div key="rush-alerts" className="animate-tab-view">
              <AlertsView
                onResolveAlert={handleResolveAlert}
                onOpenNewOrderModal={() => setIsNewOrderModalOpen(true)}
                showToast={showToast}
                hostDishes={hostDishes}
                hostBridge={hostBridge}
              />
            </div>
          )}

          {/* Tab 4: 恒温柜位与车位遥测 */}
          {activeTab === 'bay-monitoring' && (
            <div key="bay-monitoring" className="flex-1 flex flex-col w-full animate-tab-view min-h-0">
              <BayMonitoringView
                lockers={lockers}
                orders={orders}
                onUnlockLocker={handleUnlockLocker}
                onResetLocker={(bayNumber) => {
                  setLockers((prev) =>
                    prev.map((l) =>
                      l.bayNumber === bayNumber
                        ? {
                            ...l,
                            status: 'empty',
                            orderId: undefined,
                            pickupCode: undefined,
                          }
                        : l
                    )
                  );
                  showToast(`已完成 ${bayNumber}号自提仓餐品提取结单，格位已恢复空闲`);
                }}
                showToast={showToast}
              />
            </div>
          )}
        </main>

        {/* Fixed Bottom Navigation (工单 · 台位 · 划菜 · 应急 · 柜位) */}
        <BottomNav
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          alertCount={alerts.filter((a) => !a.resolved).length}
          unpaidCreditCount={orders.filter((o) => o.isUnpaidCredit).length}
          totalOrdersCount={dateFilteredOrders.length}
          queueCount={queue.length}
          occupancyRate={occupancyRate}
          currentEmbeddedView={tableEmbeddedView}
          onSelectEmbeddedView={setTableEmbeddedView}
          currentOrderEmbeddedView={orderEmbeddedView}
          onSelectOrderEmbeddedView={setOrderEmbeddedView}
        />

        {/* 诚实标注：等位/恒温柜/告警/审计日志四态种子均为演示数据，非真实接入 */}
        <div className="px-3 py-1.5 bg-[#fdf6e3] border-t border-[#ecd9a8] text-center">
          <span className="text-[10px] font-bold text-[#8f4d00]">
            演示数据 · 等位 / 恒温柜 / 告警 / 审计日志均为演示态，未接入真实数据源
          </span>
        </div>

        {/* Modal Dialogs with Fluid AnimatePresence */}
        <AnimatePresence mode="wait">
          {printOrder && (
            <PrintModal key="print" order={printOrder} onClose={() => setPrintOrder(null)} />
          )}

          {tableSwitchOrder && (
            <TableSwitchModal
              key="tableSwitch"
              order={tableSwitchOrder}
              onClose={() => setTableSwitchOrder(null)}
              onConfirm={handleTableSwitch}
            />
          )}

          {callRiderOrder && callRiderOrder.deliveryInfo && (
            <CallRiderModal
              key="callRider"
              orderId={callRiderOrder.id}
              deliveryInfo={callRiderOrder.deliveryInfo}
              onClose={() => setCallRiderOrder(null)}
            />
          )}

          {pickupVerifyOrder && (
            <PickupVerifyModal
              key="pickupVerify"
              order={pickupVerifyOrder}
              onClose={() => setPickupVerifyOrder(null)}
              onVerified={() => handleVerifyPickup(pickupVerifyOrder)}
            />
          )}

          {checkoutOrder && (
            <CheckoutModal
              key="checkoutModal"
              order={checkoutOrder}
              onClose={() => setCheckoutOrder(null)}
              onCheckoutComplete={(orderId) => {
                // 档1 接线：结算归档回写宿主（done ↔ completed）。
                // 说明：宿主为真源，completed 订单仍在其列表中（随同步回流为「已完成」态），
                // 本地移除仅影响当前视图即时反馈，不产生数据分叉。
                hostBridge?.onAdvanceOrderStatus?.(orderId, 'completed');
                setOrders((prev) => prev.filter((o) => o.id !== orderId));
                showToast(`工单 #${orderId} 结算完成并已归档！`);
                setCheckoutOrder(null);
              }}
            />
          )}

          {lockerDepositOrder && (
            <LockerDepositModal
              key="lockerDeposit"
              order={lockerDepositOrder}
              lockers={lockers}
              onClose={() => setLockerDepositOrder(null)}
              onDeposit={handleDepositLocker}
            />
          )}

          {isAlertsModalOpen && (
            <AlertsModal
              key="alerts"
              alerts={alerts}
              onClose={() => setIsAlertsModalOpen(false)}
              onResolve={handleResolveAlert}
            />
          )}

          {isStaffModalOpen && (
            <StaffModal
              key="staff"
              onClose={() => setIsStaffModalOpen(false)}
              todayRevenue={totalRevenue}
              totalOrders={orders.length}
            />
          )}

          {isNodeStatusModalOpen && (
            <NodeStatusModal key="nodeStatus" onClose={() => setIsNodeStatusModalOpen(false)} />
          )}

          {isNewOrderModalOpen && (
            <NewOrderModal
              key="newOrder"
              onClose={() => setIsNewOrderModalOpen(false)}
              onAddOrder={handleAddOrder}
            />
          )}

          {editOrder && (
            <EditOrderModal
              key="editOrder"
              order={editOrder}
              onClose={() => setEditOrder(null)}
              onSave={handleSaveEditOrder}
            />
          )}

          {isAuditModalOpen && (
            <AuditLogModal
              key="auditLog"
              logs={auditLogs}
              onClose={() => setIsAuditModalOpen(false)}
              showToast={showToast}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
