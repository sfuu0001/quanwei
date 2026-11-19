import { useState, useEffect } from 'react';
import { INITIAL_ORDERS } from './data/mockOrders';
import {
  Order,
  markOrderComplete,
  batchCompleteAllOrders,
  updateOrderStatusMachine,
  StateMachineStatus,
} from './utils/order-pipeline';
import { Header } from './components/Header';
import { OrderPipelineView } from './components/OrderPipelineView';
import { EmergencyModal } from './components/EmergencyModal';
import { WalkieTalkieModal } from './components/WalkieTalkieModal';
import { PrintModal } from './components/PrintModal';
import { EditOrderModal } from './components/EditOrderModal';
import { FsmStatusModal } from './components/FsmStatusModal';
import { ToastContainer, ToastMessage } from './components/Toast';
import { pipelineItemsToHostDishItems, pipelineStatusToHostStatus, saveOrderNote } from './hostOrderAdapter';
import { printTextViaBridge } from '../../../utils/localPrintBridge';

export interface TcPipelineAppProps {
  /** 宿主映射后的中枢订单（缺省回退演示数据） */
  orders?: Order[];
  /** 卡片点击 → 打开订单会话 */
  onOpenOrderChat?: (orderId: string) => void;
  /** 工况徽标点击 → 宿主追踪该订单 */
  onTrackOrder?: (orderId: string) => void;
  /** 返回点餐（宿主注入时挂接） */
  onBackToMenu?: () => void;
  /** 宿主 Toast 总线（双通道：内部 Toast + 宿主） */
  showToast?: (title: string, desc?: string) => void;
  /** 档1 接线：划齐出餐/批量划齐 → 宿主菜品进度回流 */
  onSyncOrderItems?: (orderNo: string, items: { name: string; quantity: number; price: number; serveStatus: 'preparing' | 'served' }[]) => void;
  /** 档1 接线：FSM 工况流转 → 宿主状态推进 */
  onAdvanceOrderStatus?: (orderId: string, targetStatus?: string, extraDetails?: Record<string, unknown>) => void;
  /** 档2 接线：宿主真实餐车列表（缺省回退源码 TRUCKS） */
  trucks?: { id: string; shortName: string; name: string }[];
  /** 档2 接线：当前餐车名（缺省回退 '黑曜石 01 号'） */
  currentTruck?: string;
  /** 档2 接线：视角角色（customer/user 时隐藏车务批处理入口） */
  viewerRole?: string;
}

export function TcPipelineApp(props: TcPipelineAppProps) {
  const [orders, setOrders] = useState<Order[]>(props.orders ?? INITIAL_ORDERS);
  // 宿主数据变更时同步（数据流入：以宿主为权威源，本地交互态在切换时重算）
  useEffect(() => {
    if (props.orders) setOrders(props.orders);
  }, [props.orders]);
  const currentTruck = props.currentTruck || '黑曜石 01 号';
  /** 档2：顾客视角隐藏车务批处理（批量划齐/应急中继） */
  const showOpsActions = !['customer', 'user'].includes(String(props.viewerRole || ''));

  // Modals state
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [isPTTOpen, setIsPTTOpen] = useState(false);
  const [pttTargetTitle, setPttTargetTitle] = useState<string | undefined>();
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [selectedPrintOrder, setSelectedPrintOrder] = useState<Order | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedEditOrder, setSelectedEditOrder] = useState<Order | null>(null);
  const [isFsmOpen, setIsFsmOpen] = useState(false);
  const [selectedFsmOrder, setSelectedFsmOrder] = useState<Order | null>(null);

  // Status refresh & pulse telemetry signal
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Toast feedback state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: ToastMessage['type'], title: string, detail?: string) => {
    const id = `t-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, title, detail }]);
    props.showToast?.(title, detail);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Actions
  const handleCompleteOrder = (orderId: string) => {
    setOrders((prev) => markOrderComplete(prev, orderId));
    // 档1 接线：划齐出餐回写宿主菜品进度（宿主 handleSyncTableOrderItems 按名称匹配，宿主为真源）
    const target = orders.find((o) => o.id === orderId);
    if (target) props.onSyncOrderItems?.(target.id, pipelineItemsToHostDishItems(target, true));
    addToast('success', `单据 ${orderId} 已划齐出餐`, '全单菜品状态已更新为已完成 (卡片脉冲渲染已激活)');
  };

  const handleBatchComplete = () => {
    setOrders((prev) => batchCompleteAllOrders(prev));
    // 档1 接线：批量划齐逐单回写宿主
    orders.forEach((o) => props.onSyncOrderItems?.(o.id, pipelineItemsToHostDishItems(o, true)));
    setRefreshSignal(Date.now());
    addToast('success', '全车当前流水已全部一键划齐', '所有待出餐菜品已标记出库 (全量卡片脉冲刷新)');
  };

  const handleRefreshData = () => {
    setIsRefreshing(true);
    setRefreshSignal(Date.now());
    addToast('success', '车机工控数据已实时刷新', 'RTK 差分遥测同步，流水卡片已触发脉冲渲染');
    setTimeout(() => {
      setIsRefreshing(false);
    }, 1800);
  };

  const handleOpenEdit = (order: Order) => {
    setSelectedEditOrder(order);
    setIsEditOpen(true);
  };

  const handleOpenPrint = (order: Order) => {
    setSelectedPrintOrder(order);
    setIsPrintOpen(true);
  };

  const handleOpenPTT = (title?: string) => {
    setPttTargetTitle(title);
    setIsPTTOpen(true);
  };

  const handleOpenFsm = (order: Order) => {
    setSelectedFsmOrder(order);
    setIsFsmOpen(true);
  };

  const handleSelectFsmStatus = (orderId: string, status: StateMachineStatus) => {
    setOrders((prev) => updateOrderStatusMachine(prev, orderId, status));
    // 档1 接线：FSM 工况流转回写宿主状态机（21 态就近映射为宿主 15 态，宿主为真源）
    props.onAdvanceOrderStatus?.(orderId, pipelineStatusToHostStatus(status));
    addToast('info', `单据 ${orderId} 状态机已流转`, `当前工况: [${status}]`);
  };

  const handleTriggerAction = (actionType: string, order: Order) => {
    switch (actionType) {
      case 'unlock_locker':
        addToast('info', `自提柜 ${order.channelLabel} 已远程弹开`, '门磁传感器信号正常 (55.4°C 恒温)');
        break;
      case 'resend_code':
        addToast('success', `提单码已重发至顾客手机`, '动态取单凭证已下发');
        break;
      case 'call_rider':
        addToast('info', `正在呼叫专送骑手 #038`, '电话呼叫链路已建立，预计接通中...');
        break;
      case 'track_rider':
        // 档3 接线：轨迹动作 → 宿主追踪页真跳转（无宿主回调时退回 Toast 演示）
        if (props.onTrackOrder) {
          props.onTrackOrder(order.id);
        } else {
          addToast('info', `骑手实时卫星轨迹已加载`, '当前速度 24.2 km/h · 科技园B座9F');
        }
        break;
      default:
        addToast('info', `已执行操作: ${actionType}`, order.id);
    }
  };

  const handleTriggerRelay = (action: string) => {
    if (action === 'transfer_orders') {
      addToast('warning', '应急模式：订单已全量分流至 02 号餐车', '露台分站已接管生产任务');
    } else if (action === 'switch_4g_backup') {
      addToast('info', '已强制切换 4G/卫星双模中继信道', 'RTK 差分链路切换完成');
    } else if (action === 'all_stop') {
      addToast('error', '厨房急停指令已触发', '平扒炉加热回路已断开，警报鸣响中');
    }
  };

  const handleConfirmPrint = () => {
    // 档3 接线：真实出纸 —— 经本机打印桥（127.0.0.1:17778）打印补打小票文本；桥离线按真实结果报错
    const order = selectedPrintOrder;
    const ticketText = order
      ? [
          `单号 ${order.id}`,
          `渠道 ${order.channelLabel}`,
          `时间 ${order.time}`,
          ...order.dishes.map((d) => `${d.name} x1  ${d.statusText}`),
          `合计 ¥${order.price}`,
        ].join('\n')
      : '';
    void printTextViaBridge(ticketText, `补打 ${order?.id || ''}`).then((res) => {
      if (res && res.ok) {
        addToast('success', '后厨热敏小票补打任务已送达', '打印机正常出纸');
      } else {
        addToast('error', '打印失败：打印桥离线或异常', (res && res.error) || '请确认收银电脑已启动 PrintBridge（127.0.0.1:17778）');
      }
    });
  };

  const handleSaveOrderNotes = (orderId: string, note: string) => {
    // 档3 接线：批注本地持久化（localStorage，宿主无批注字段）；适配器回流时追加到首菜品 spec
    saveOrderNote(orderId, note);
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          dishes: o.dishes.map((d, i) =>
            i === 0 ? { ...d, spec: `${d.spec} · [注: ${note}]` } : d
          ),
        };
      })
    );
    addToast('success', `单据 ${orderId} 批注已更新`, note);
  };

  return (
    <div className="flex flex-col min-h-screen w-full max-w-full overflow-x-hidden antialiased bg-[#f4f5f7]">
      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* Header */}
      <Header
        onBack={() => {
          if (props.onBackToMenu) {
            props.onBackToMenu();
          } else {
            addToast('info', '当前已在出餐履约主流水界面', currentTruck);
          }
        }}
        onRefreshData={handleRefreshData}
        onOpenEmergency={() => setIsEmergencyOpen(true)}
        isRefreshing={isRefreshing}
        showEmergency={showOpsActions}
      />

      {/* Main Content Area */}
      <main className="flex flex-col relative w-full max-w-full overflow-x-hidden pt-14 pb-6 min-h-screen bg-white" style={{ backgroundColor: '#ffffff' }}>
        <OrderPipelineView
          orders={orders}
          refreshSignal={refreshSignal}
          onTriggerStatusRefresh={handleRefreshData}
          onCompleteOrder={handleCompleteOrder}
          onBatchComplete={handleBatchComplete}
          onOpenEdit={handleOpenEdit}
          onOpenPrint={handleOpenPrint}
          onOpenPTT={handleOpenPTT}
          onTriggerAction={handleTriggerAction}
          onOpenFsmModal={handleOpenFsm}
          onOpenOrderChat={props.onOpenOrderChat}
          onTrackOrder={props.onTrackOrder}
          trucks={props.trucks}
          showOpsActions={showOpsActions}
        />
      </main>

      {/* Interactive Modals */}
      <EmergencyModal
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
        onTriggerRelay={handleTriggerRelay}
      />

      <WalkieTalkieModal
        isOpen={isPTTOpen}
        onClose={() => setIsPTTOpen(false)}
        targetOrderTitle={pttTargetTitle}
        onSendVoiceMessage={(msg) => addToast('info', '无线电对讲广播已发送', msg)}
      />

      <PrintModal
        order={selectedPrintOrder}
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        onConfirmPrint={handleConfirmPrint}
      />

      <EditOrderModal
        order={selectedEditOrder}
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSaveOrderNotes={handleSaveOrderNotes}
      />

      <FsmStatusModal
        order={selectedFsmOrder}
        isOpen={isFsmOpen}
        onClose={() => setIsFsmOpen(false)}
        onSelectStatus={handleSelectFsmStatus}
      />
    </div>
  );
}
