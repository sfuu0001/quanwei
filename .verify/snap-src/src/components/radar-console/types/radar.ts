export type ChannelType = 
  | 'all'
  | 'intake_timeout'
  | 'kitchen_sla'
  | 'courier_dispatch'
  | 'transit_exception'
  | 'refund_dispute'
  | 'node_audit';

export type ViewMode = 'card' | 'compact' | 'drawer';

export type OrderType = 'courier' | 'dine_in' | 'locker';

export type SlaRiskLevel = 'HIGH' | 'NORMAL' | 'ACTIVE' | 'WAITING' | 'CRIT';

export interface DishItem {
  id: string;
  name: string;
  spec: string;
  qty: number;
  status: string;
  statusClass?: string;
}

export interface TimestampEntry {
  time: string;
  event: string;
  delta: string;
  isBreach?: boolean;
}

export interface TrajectoryData {
  startPoint: string;
  currentPoint: string;
  destination: string;
  lat: number;
  lng: number;
  stallDuration: string;
  speed: string;
  statusText: string;
}

export interface TemperatureData {
  containerName: string;
  currentTemp: number;
  targetTemp: string;
  qualified: boolean;
  historyBars: number[];
  initialTemp: number;
  tolerance: string;
}

export interface Order {
  id: string;
  type: OrderType;
  channel: ChannelType;
  typeLabel: string;
  typeIcon: string;
  statusBadge: string;
  statusSeverity: 'error' | 'warning' | 'info' | 'neutral';
  slaTitle: string;
  slaValue: string;
  slaRiskLevel: SlaRiskLevel;
  amount: number;
  uid: string;
  customerName?: string;
  courierName?: string;
  courierId?: string;
  tableNumber?: string;
  pickupCode?: string;
  lockerSlot?: string;
  dispatchTime: string;
  quickAlert: {
    icon: string;
    text: string;
    isError?: boolean;
  };
  dishesTotal: {
    dishCount: number;
    itemCount: number;
    completionText: string;
    tagText?: string;
  };
  dishes: DishItem[];
  destinationText: string;
  etaText: string;
  isEtaDelayed?: boolean;
  ticketLabel?: string;
  notes?: string;
  actions: string[];
  arbitrationState: string;
  timestamps: TimestampEntry[];
  trajectory: TrajectoryData;
  temperature: TemperatureData;
}

export interface TelemetryLog {
  id: string;
  timestamp: string;
  tag: string;
  message: string;
  status: string;
  statusClass?: string;
  isError?: boolean;
}
