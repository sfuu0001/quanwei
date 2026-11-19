export type OrderType = 'dine-in' | 'pickup' | 'delivery';
export type OrderStatus =
  | 'pending'
  | 'kitchen'
  | 'delivery'
  | 'refund'
  | 'refund_audit'
  | 'done'
  | 'refunded'
  | 'rejected';

export type NavTab = 'orders' | 'tables' | 'ticket-expedite' | 'rush-alerts' | 'bay-monitoring';

export type TableStatus = 'dining' | 'idle' | 'cleaning' | 'reserved';
export type TableArea = 'all' | 'patio' | 'indoor' | 'bar';

export interface DiningTable {
  id: string; // e.g. "A1", "A2", "Z9", "A3"
  name: string;
  area: 'patio' | 'indoor' | 'bar';
  areaLabel: string; // "外摆区", "室内散座", "更多分区"
  capacity: number;
  currentDiners?: number;
  status: TableStatus;
  statusLabel: string;
  waiter?: string;
  durationMinutes?: number;
  currentOrderId?: string;
  order?: Order;
  cleaningMinutes?: number;
  collaborationUser?: string;
  addedAmount?: number;
  reservationTime?: string;
  customerName?: string;
}

export interface WaitingQueueItem {
  id: string; // "W01", "W02"
  customerName: string; // "林女士"
  people: number; // 2
  phone: string; // "138****6621"
  preference: string; // "餐车外摆区"
  waitingMinutes: number; // 14
  pickupTime: string; // "18:25"
  preOrder?: {
    dishCount: number;
    amount: number;
    dishes: string[];
  };
  matchedTableId?: string; // "Z9"
}

export interface OrderItem {
  id: string;
  name: string;
  spec: string;
  quantity: number;
  price?: number;
  struck: boolean;
  station: 'grill' | 'bar' | 'dessert';
  rushCount?: number;
  isServed?: boolean;
  servedTime?: string;
  strikeOffInfo?: {
    reason: string;
    compensationAmount: number;
    compensationGift?: string;
    timestamp: string;
  };
}

export interface TableInfo {
  table: string;
  people: number;
  server: string;
  canRefund: boolean;
}

export interface PickupInfo {
  lockerName: string;
  pickupCode: string;
  tempHumid: string;
  baySensor: string;
}

export interface DeliveryInfo {
  riderName: string;
  riderPhone: string;
  lockerBay: string;
  address: string;
  eta: string;
  riderFee: number;
  commission: number;
}

export interface RefundRequestInfo {
  reason: string;
  requestedAt: string;
  amount: number;
  customerNote?: string;
  auditStatus: 'pending' | 'approved' | 'rejected';
  rejectReason?: string;
}

export interface Order {
  id: string; // e.g. "UR-DIN-7078"
  uid?: string;
  type: OrderType;
  channelLabel: string;
  status: OrderStatus;
  statusText: string;
  createdAt: string;
  date?: string; // e.g. "2026-10-02"
  items: OrderItem[];
  totalAmount: number;
  netAmount: number;
  paymentMethod: string;
  tableInfo?: TableInfo;
  pickupInfo?: PickupInfo;
  deliveryInfo?: DeliveryInfo;
  isCompleted?: boolean;
  isDelivered?: boolean;
  priority?: 'normal' | 'rush';
  notes?: string;
  callCount?: number;
  isUnpaidCredit?: boolean;
  canRefund?: boolean;
  refundRequest?: RefundRequestInfo;
  rejectReason?: string;
  transferDeliveryAudit?: {
    requested: boolean;
    targetAddress: string;
    deliveryFee: number;
    status: 'pending' | 'approved';
  };
}

export type DateFilterPreset = 'today' | 'yesterday' | 'before-yesterday' | 'last7' | 'all' | 'custom';

export interface SystemAlert {
  id: string;
  level: 'warning' | 'critical' | 'info';
  title: string;
  description: string;
  time: string;
  resolved: boolean;
}

export interface ThermalLocker {
  id: string;
  bayNumber: string;
  temperature: number;
  humidity: number;
  status: 'empty' | 'holding' | 'ready' | 'open';
  orderId?: string;
  pickupCode?: string;
  targetTemp: number;
}
