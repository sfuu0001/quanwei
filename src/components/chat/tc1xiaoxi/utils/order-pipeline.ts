export type StateMachineCategory = '制作链路' | '配送链路' | '终态' | '异常';

export type StateMachineStatus =
  // 制作链路
  | '后厨现制中'
  | '后厨炙烤中'
  | '待出炉'
  | '已备齐'
  | '已出餐'
  | '已出杯'
  | '堂食陆续出餐上桌中'
  // 配送链路
  | '骑手正在赶往商家'
  | '专线骑手配送中'
  | '骑手已拒单·智能转派中'
  | '餐车主理人已启动兜底自送'
  // 终态
  | '已安全妥投'
  | '已由商家核验拍照妥投存证'
  | '已妥投交付·工单归档结清'
  | '制作完成·已结单'
  // 异常
  | '客户申请终止订单'
  | '商家已拒单·已退款'
  | '已全额退款取消'
  | '后厨现制中(退款已驳回)';

export interface FsmGroupDefinition {
  category: StateMachineCategory;
  title: string;
  badgeClass: string;
  dotColor: string;
  icon: string;
  statuses: StateMachineStatus[];
}

export const FSM_GROUPS: FsmGroupDefinition[] = [
  {
    category: '制作链路',
    title: '制作链路 (Kitchen)',
    badgeClass: 'bg-[#fdf6e3] text-[#7a4200] border-[#dcbd7e]',
    dotColor: '#c26d00',
    icon: 'skillet',
    statuses: [
      '后厨现制中',
      '后厨炙烤中',
      '待出炉',
      '已备齐',
      '已出餐',
      '已出杯',
      '堂食陆续出餐上桌中',
    ],
  },
  {
    category: '配送链路',
    title: '配送链路 (Delivery)',
    badgeClass: 'bg-[#eef3fa] text-[#143c68] border-[#adc4dd]',
    dotColor: '#3f4a5b',
    icon: 'two_wheeler',
    statuses: [
      '骑手正在赶往商家',
      '专线骑手配送中',
      '骑手已拒单·智能转派中',
      '餐车主理人已启动兜底自送',
    ],
  },
  {
    category: '终态',
    title: '终态 (Completed)',
    badgeClass: 'bg-[#edf3ec] text-[#1f4230] border-[#a3c79a]',
    dotColor: '#2b593f',
    icon: 'task_alt',
    statuses: [
      '已安全妥投',
      '已由商家核验拍照妥投存证',
      '已妥投交付·工单归档结清',
      '制作完成·已结单',
    ],
  },
  {
    category: '异常',
    title: '异常 (Exceptions)',
    badgeClass: 'bg-[#fdf0ef] text-[#751010] border-[#e5aba6]',
    dotColor: '#ba1a1a',
    icon: 'error',
    statuses: [
      '客户申请终止订单',
      '商家已拒单·已退款',
      '已全额退款取消',
      '后厨现制中(退款已驳回)',
    ],
  },
];

export function getFsmCategory(status: StateMachineStatus): StateMachineCategory {
  for (const group of FSM_GROUPS) {
    if (group.statuses.includes(status)) {
      return group.category;
    }
  }
  return '制作链路';
}

export function getFsmBadgeClass(status?: StateMachineStatus): string {
  if (!status) return 'bg-[#FCFCFB] text-[#5A5854] border-[#D3D1CB]';
  for (const group of FSM_GROUPS) {
    if (group.statuses.includes(status)) {
      return group.badgeClass;
    }
  }
  return 'bg-[#fdf6e3] text-[#7a4200] border-[#dcbd7e]';
}

export function getFsmDotColor(status?: StateMachineStatus): string {
  if (!status) return '#8a9096';
  for (const group of FSM_GROUPS) {
    if (group.statuses.includes(status)) {
      return group.dotColor;
    }
  }
  return '#c26d00';
}

export const FSM_SHORT_LABELS: Record<StateMachineStatus, string> = {
  // 制作链路
  '后厨现制中': '现制中',
  '后厨炙烤中': '炙烤中',
  '待出炉': '待出炉',
  '已备齐': '已备齐',
  '已出餐': '已出餐',
  '已出杯': '已出杯',
  '堂食陆续出餐上桌中': '上桌中',
  // 配送链路
  '骑手正在赶往商家': '赶店中',
  '专线骑手配送中': '配送中',
  '骑手已拒单·智能转派中': '转派中',
  '餐车主理人已启动兜底自送': '车长自送',
  // 终态
  '已安全妥投': '已妥投',
  '已由商家核验拍照妥投存证': '存证妥投',
  '已妥投交付·工单归档结清': '妥投结清',
  '制作完成·已结单': '已结单',
  // 异常
  '客户申请终止订单': '申请终止',
  '商家已拒单·已退款': '已拒退款',
  '已全额退款取消': '已退款',
  '后厨现制中(退款已驳回)': '退款驳回',
};

export function getFsmShortLabel(status?: StateMachineStatus): string {
  if (!status) return '工况';
  return FSM_SHORT_LABELS[status] || status;
}

export interface DishItem {
  id: string;
  name: string;
  spec: string;
  statusText: string;
  statusType: 'done' | 'alert' | 'cooking';
  iconType: 'check' | 'pulse';
}

export interface StepperStep {
  label: string;
  status: 'done' | 'current' | 'pending';
  extra?: string;
}

export interface DrawerAction {
  label: string;
  icon: string;
  primary?: boolean;
  actionType: 'edit' | 'print' | 'ptt' | 'complete' | 'resend_code' | 'unlock_locker' | 'track_rider' | 'call_rider';
}

export interface Order {
  id: string;
  truckName: string;
  fsmStatus: StateMachineStatus;
  channel: '堂食' | '专送' | '保温格';
  channelLabel: string;
  time: string;
  price: number;
  image: string;
  status: 'pending' | 'cooking' | 'delivery' | 'completed';
  isOvertime: boolean;
  progressRatio: {
    current: number;
    total: number;
    label?: string;
    percent?: number;
    isCheckmark?: boolean;
  };
  stepper: StepperStep[];
  telemetryBar?: Array<{
    icon: string;
    text: string;
    color?: string;
  }>;
  sla?: {
    standard: string;
    elapsed: string;
    overflow?: string;
    overflowSeconds?: number;
    progressPercent: number;
  };
  dishes: DishItem[];
  detailDrawer?: {
    info1: string;
    info2: string;
    actions: DrawerAction[];
  };
  hasRedAnchor?: boolean;
}

export interface PipelineAggregates {
  pending: number;
  cooking: number;
  delivery: number;
  overtime: number;
  total: number;
}

export function calculateAggregates(orders: Order[]): PipelineAggregates {
  let pending = 8;
  let cooking = 14;
  let delivery = 6;
  let overtime = 1;

  // Track any orders completed dynamically by user
  const completedCount = orders.filter((o) => o.status === 'completed' && o.id !== '#UR-9762').length;
  if (completedCount > 0) {
    cooking = Math.max(0, cooking - completedCount);
    overtime = orders.some((o) => o.isOvertime) ? 1 : 0;
  }

  return {
    pending,
    cooking,
    delivery,
    overtime,
    total: 29,
  };
}

export type TreeFilterSelection =
  | { type: 'all'; value: 'all'; label: string }
  | { type: 'truck'; value: string; label: string }
  | { type: 'status'; value: string; label: string };

export type PipelineFilter = TreeFilterSelection;

export function filterOrders(
  orders: Order[],
  channelFilter: string,
  searchQuery: string,
  extraFilter?: PipelineFilter
): Order[] {
  const query = searchQuery.trim().toLowerCase();

  return orders.filter((order) => {
    // Channel filter
    if (channelFilter !== '全部' && order.channel !== channelFilter) {
      return false;
    }

    // Extra filter (truck or status)
    if (extraFilter && extraFilter.type !== 'all') {
      if (extraFilter.type === 'truck') {
        if (!order.truckName.includes(extraFilter.value)) {
          return false;
        }
      } else if (extraFilter.type === 'status') {
        if (extraFilter.value === 'cooking' && order.status !== 'cooking') {
          return false;
        }
        if (extraFilter.value === 'delivering' && order.status !== 'delivery') {
          return false;
        }
        if (extraFilter.value === 'ready' && order.status !== 'pending') {
          return false;
        }
        if (extraFilter.value === 'completed' && order.status !== 'completed') {
          return false;
        }
        if (
          extraFilter.value === '制作链路' ||
          extraFilter.value === '配送链路' ||
          extraFilter.value === '终态' ||
          extraFilter.value === '异常'
        ) {
          if (getFsmCategory(order.fsmStatus) !== extraFilter.value) {
            return false;
          }
        }
      }
    }

    // Search query filter
    if (!query) return true;

    const matchesId = order.id.toLowerCase().includes(query);
    const matchesTruck = order.truckName.toLowerCase().includes(query);
    const matchesChannel = order.channelLabel.toLowerCase().includes(query);
    const matchesFsm = order.fsmStatus ? order.fsmStatus.toLowerCase().includes(query) : false;
    const matchesDish = order.dishes.some(
      (d) => d.name.toLowerCase().includes(query) || d.spec.toLowerCase().includes(query)
    );

    return matchesId || matchesTruck || matchesChannel || matchesFsm || matchesDish;
  });
}

export function updateOrderStatusMachine(
  orders: Order[],
  orderId: string,
  newFsmStatus: StateMachineStatus
): Order[] {
  const category = getFsmCategory(newFsmStatus);
  return orders.map((order) => {
    if (order.id !== orderId) return order;

    let updatedStatus = order.status;
    let updatedIsOvertime = order.isOvertime;
    let updatedHasRedAnchor = order.hasRedAnchor;

    if (category === '终态') {
      updatedStatus = 'completed';
      updatedIsOvertime = false;
      updatedHasRedAnchor = false;
    } else if (category === '异常') {
      updatedHasRedAnchor = true;
    } else if (category === '配送链路') {
      updatedStatus = 'delivery';
    } else if (category === '制作链路') {
      if (updatedStatus === 'completed') {
        updatedStatus = 'cooking';
      }
    }

    return {
      ...order,
      fsmStatus: newFsmStatus,
      status: updatedStatus,
      isOvertime: updatedIsOvertime,
      hasRedAnchor: updatedHasRedAnchor,
    };
  });
}

export function markOrderComplete(orders: Order[], orderId: string): Order[] {
  return orders.map((order) => {
    if (order.id !== orderId) return order;

    const updatedDishes: DishItem[] = order.dishes.map((d) => ({
      ...d,
      statusText: '已上桌',
      statusType: 'done',
      iconType: 'check',
    }));

    const updatedStepper: StepperStep[] = order.stepper.map((step) => ({
      ...step,
      status: 'done',
    }));

    const finalFsm: StateMachineStatus =
      order.channel === '专送' ? '已妥投交付·工单归档结清' : '制作完成·已结单';

    return {
      ...order,
      fsmStatus: finalFsm,
      status: 'completed',
      isOvertime: false,
      hasRedAnchor: false,
      progressRatio: {
        current: order.progressRatio.total,
        total: order.progressRatio.total,
        isCheckmark: true,
      },
      stepper: updatedStepper,
      dishes: updatedDishes,
    };
  });
}

export function batchCompleteAllOrders(orders: Order[]): Order[] {
  return orders.map((order) => {
    if (order.status === 'completed') return order;
    const finalFsm: StateMachineStatus =
      order.channel === '专送' ? '已妥投交付·工单归档结清' : '制作完成·已结单';
    return {
      ...order,
      fsmStatus: finalFsm,
      status: 'completed',
      isOvertime: false,
      hasRedAnchor: false,
      progressRatio: {
        current: order.progressRatio.total,
        total: order.progressRatio.total,
        isCheckmark: true,
      },
      stepper: order.stepper.map((s) => ({ ...s, status: 'done' })),
      dishes: order.dishes.map((d) => ({
        ...d,
        statusText: '已完成',
        statusType: 'done',
        iconType: 'check',
      })),
    };
  });
}

export function formatSecondsToTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
