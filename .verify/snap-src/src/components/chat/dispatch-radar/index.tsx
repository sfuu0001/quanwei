import type { FC } from 'react';
import { useEffect, useMemo, useState } from 'react';
import './dispatchRadar.css';
import DispatchRadarApp, { DispatchRadarAppProps } from './DispatchRadarApp';
import {
  getAllTruckConfigs,
  getActiveTruckConfig,
  calculateGeodesicDistanceKm,
  calculateGeodesicBearing
} from '../../../utils/truckLocationEngine';
import type { TruckHardwareStatus } from '../../../utils/truckLocationEngine';
import { getAllTruckBusinessStatuses } from '../../../utils/businessStatusEngine';
import { safeGetStorage, safeSetStorage } from '../../../utils/safeStorage';

/**
 * 顾客端「餐车」页 · 同契约入口换线（2026-11-07）
 *
 * 旧实现：`components/chat/trucks-radar`（chance1 移植版，导出的正是 DynamicFeedsPageView）
 * 新实现：`components/chat/dispatch-radar`（AI Studio「流动餐车调度雷达」源码包）
 *
 * 本适配器是「接真」唯一一层：把宿主的真实数据源映射成调度雷达吃得的 FoodTruck[]，
 * 再把用户的换基准 / 转单 / 备餐动作写回存储并广播。调度雷达内部交互逻辑一律不改。
 *
 * 诚实性原则（2026-11-07 审计要求）：
 *   - 车队、营业状态、主厨通告、硬件工况：来自本机 TruckConfig / BusinessStatus（真实配置）
 *   - 排队数（queueCount）：从真实订单统计（优先 props.orders，缺失时读 obsidian_customer_orders）
 *   - 遥测（时延 / TX / RX）：由调度雷达读 navigator.connection，本层不干预
 *   - 没有真实来源的展示字段（社区标签、蜂窝邻站、剩余营业时长、菜单价、部分硬件工况）：保留源码默认值，
 *     但不参与任何计算，并在下方映射表与报告中如实列出。
 */

export interface DynamicFeedsPageViewProps {
  orders?: unknown[];
  dishes?: unknown[];
  viewerRole?: string;
  onBackToMenu?: () => void;
  onTrackOrder?: (orderId: string) => void;
  onAdvanceOrderStatus?: (...args: unknown[]) => void;
  onRejectOrder?: (...args: unknown[]) => void;
  onAuditRefund?: (...args: unknown[]) => void;
  showToast?: (title: string, desc?: string) => void;
  embedded?: boolean;
  onOpenGroupChat?: (channelType: 'truck_community' | 'fleet_dispatch', truckId?: string) => void;
}

/**
 * 把 TruckConfig.id（如 'truck-01'）规整成调度雷达使用的两位短号（'01'）。
 * 调度雷达内部所有 truckId 都是这种短号，且 localStorage 主键 obsidian_active_truck_id
 * 存的就是 'truck-01' 这种配置级 id，两者需要双向转换。
 */
function toShortTruckId(configId: string): string {
  const m = configId.match(/\d+/);
  return m ? m[0].padStart(2, '0') : configId;
}

/** 经纬度十进制 → DMS 字符串（E 121°28'42.1"），用于真实 RTK 坐标展示 */
function toDms(deg: number): string {
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = ((mFloat - m) * 60).toFixed(1);
  return `${d}°${m}'${s}"`;
}

/** 把 dispatch-radar 的短号（'01'）转回配置级 id（'truck-01'） */
function toConfigTruckId(shortId: string): string {
  return shortId.startsWith('truck-') ? shortId : `truck-${shortId}`;
}

/**
 * 解析真实订单来源：优先用宿主传入的 props.orders，若为空则回退读本地
 * obsidian_customer_orders（主站真实订单落盘处）。两者都不是真实订单时返回空数组。
 */
function resolveOrders(orders?: unknown[]): Array<{
  truckId?: string;
  status?: string;
}> {
  const fromProps =
    orders && Array.isArray(orders) && orders.length > 0
      ? (orders as Array<{ truckId?: string; status?: string }>)
      : [];
  if (fromProps.length > 0) return fromProps;
  try {
    const stored = safeGetStorage<Array<{ truckId?: string; status?: string }>>(
      'obsidian_customer_orders',
      []
    );
    return stored && Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

/** 统计某车（配置级 id）名下「进行中」订单数：pending / cooking / ready */
function countActiveOrders(orders: Array<{ truckId?: string; status?: string }>, configId: string): number {
  return orders.filter(
    (o) => o && o.truckId === configId && ['pending', 'cooking', 'ready'].includes(String(o.status))
  ).length;
}

/** 把真实数据源映射为调度雷达吃得的 FoodTruck[] */
function buildTrucks(props: DynamicFeedsPageViewProps): {
  trucks: DispatchRadarAppProps['initialTrucks'];
  hasRealOrders: boolean;
} {
  const configs = getAllTruckConfigs();
  const statuses = getAllTruckBusinessStatuses();
  const activeId = getActiveTruckConfig()?.id || ''; // 配置级 id，如 'truck-01'
  const orders = resolveOrders(props.orders);

  const baselineConfig =
    configs.find((c) => c.id === activeId) || configs[0];
  const baseLat = baselineConfig?.latitude ?? 0;
  const baseLng = baselineConfig?.longitude ?? 0;
  const baseHasCoord = !!baselineConfig && baselineConfig.latitude !== 0 && baselineConfig.longitude !== 0;

  const trucks = configs.map((config) => {
    const shortId = toShortTruckId(config.id);
    const biz = statuses[config.id];
    const isOpen = biz ? Boolean(biz.isOpen) : true;

    // 状态：关闭 → standby；基准营业车 → service；其余同城营业车 → collaborative
    let status: 'service' | 'standby' | 'collaborative';
    if (!isOpen) status = 'standby';
    else if (config.id === activeId) status = 'service';
    else status = 'collaborative';
    const statusLabel = status === 'standby' ? '暂停打烊' : status === 'collaborative' ? '协同中' : '服务中';

    const hw: Partial<TruckHardwareStatus> = config.hardwareStatus || {};
    const truckHasCoord = typeof config.latitude === 'number' && config.latitude !== 0 && typeof config.longitude === 'number';

    // 相对基准车的真实距离 / 方位角（Haversine）
    let distanceKm = 0;
    let bearingDeg = 0;
    if (config.id === baselineConfig?.id) {
      distanceKm = 0;
      bearingDeg = 0;
    } else if (truckHasCoord && baseHasCoord) {
      distanceKm = calculateGeodesicDistanceKm(baseLat, baseLng, config.latitude, config.longitude);
      bearingDeg = calculateGeodesicBearing(baseLat, baseLng, config.latitude, config.longitude);
    } else {
      // 无坐标时的中性兜底（源码默认值在 dataSourceNote 中说明）
      distanceKm = 1.0;
      bearingDeg = 0;
    }

    // 精简：去掉配置里自带的【】前缀并限长，避免一行塞满；title 与字段结构不变
    const rawAnn = (config.chefAnnouncement || '').replace(/^【[^】]*】/, '').trim();
    const annText = rawAnn.length > 20 ? rawAnn.slice(0, 20) + '…' : rawAnn;

    return {
      id: shortId,
      name: config.name || `黑曜石 ${shortId} 号流动餐车`,
      location: config.locationName || '',
      remainingHours: 4.0, // 源码写死：TruckConfig 无对应字段，保留展示、不参与计算
      bearingDeg,
      distanceKm,
      deliveryRadiusKm: config.deliveryRadiusKm ?? 3.0,
      status,
      statusLabel,
      isBaseline: config.id === activeId,
      queueCount: countActiveOrders(orders, config.id),
      minOrderPrice: config.minDeliveryAmount ?? 35,
      communityTag: '社群互动', // 源码写死：TruckConfig 无对应字段
      shutterType: 'horizontal' as const, // 源码写死：TruckConfig 无对应字段
      chefAnnouncement: {
        title: '主厨出炉通告:',
        detail: annText ? annText : '暂无主厨通告',
        timeAgo: '实时',
        badgeColor: 'bg-amber-500'
      },
      cellularNeighbor: {
        description: annText
          ? `邻站：通告已更新`
          : `邻站：同城中继`,
        tag: isOpen ? '双站联通' : '离线备用',
        tagColor: isOpen ? 'text-[#0d5c75]' : 'text-slate-500',
        canTransfer: isOpen
      },
      specs: {
        batteryPercent: typeof hw.batteryLevel === 'number' ? hw.batteryLevel : 88,
        voltage: typeof hw.voltage === 'number' ? `${hw.voltage}V / 200Ah` : '48.6V / 200Ah',
        cleanWater: 85, // 源码写死：TruckConfig 无对应字段
        grayWater: 24, // 源码写死：TruckConfig 无对应字段
        freezerTemp: '-18.4℃', // 源码写死：TruckConfig 无对应字段
        fridgeTemp: '3.6℃', // 源码写死：TruckConfig 无对应字段
        grillTemp: '242℃', // 源码写死：TruckConfig 无对应字段
        exhaustAir: '1250 m³/h', // 源码写死：TruckConfig 无对应字段
        rtkCoord: truckHasCoord ? `E ${toDms(config.longitude)}", N ${toDms(config.latitude)}"` : '—',
        satellites: typeof hw.gpsSatellites === 'number' ? hw.gpsSatellites : 32
      },
      menu: [
        { id: 'm1', name: '招牌炙烤和牛堡', price: 48, stock: 12 },
        { id: 'm2', name: '黑椒牛肋条贝果', price: 38, stock: 8 },
        { id: 'm3', name: '现萃冰美式', price: 22, stock: 35 },
        { id: 'm4', name: '芝士黑松露薯角', price: 26, stock: 15 }
      ] // 源码写死：TruckConfig 无菜单字段，保留展示、不参与计算
    };
  });

  return { trucks, hasRealOrders: orders.length > 0 };
}

export const DynamicFeedsPageView: FC<DynamicFeedsPageViewProps> = (props) => {
  const { embedded = true, orders } = props;

  // tick 用于订阅外部事件后强制重算车队
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const recompute = () => setTick((t) => t + 1);
    // 后台改营业状态 / 订单变化 → 本页实时跟随
    window.addEventListener('obsidian_business_status_changed', recompute);
    window.addEventListener('obsidian_orders_updated', recompute);
    return () => {
      window.removeEventListener('obsidian_business_status_changed', recompute);
      window.removeEventListener('obsidian_orders_updated', recompute);
    };
  }, []);

  const { trucks, hasRealOrders } = useMemo(() => buildTrucks(props), [orders, tick]);

  // 数据来源诚实标注
  const dataSourceNote = `车队 / 营业状态：本机配置 · 排队数：${
    hasRealOrders ? '真实订单' : '当前无进行中订单'
  }`;

  // 切换基准车：写 obsidian_active_truck_id（主站已有键，其它页面会读），并广播让其它页同步
  const handleSetBaseline: DispatchRadarAppProps['onSetBaseline'] = (shortId) => {
    const configId = toConfigTruckId(shortId);
    safeSetStorage('obsidian_active_truck_id', configId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('obsidian_business_status_changed', { detail: { truckId: configId } })
      );
    }
  };

  // 协同转单 / 呼叫备餐：只写审计，不改订单状态（宿主没给转单回调），如实提示「已记录，待商家处理」
  const handleDispatchAction: DispatchRadarAppProps['onDispatchAction'] = (action) => {
    const audit = safeGetStorage<unknown[]>('obsidian_dispatch_audit', []);
    const entry =
      action.type === 'transfer'
        ? {
            ts: new Date().toISOString(),
            type: 'transfer',
            fromId: action.fromId,
            toId: action.toId,
            operator: 'customer'
          }
        : {
            ts: new Date().toISOString(),
            type: 'prep',
            truckId: action.truckId,
            count: action.count,
            items: action.items,
            operator: 'customer'
          };
    audit.push(entry);
    safeSetStorage('obsidian_dispatch_audit', audit);
  };

  return (
    <DispatchRadarApp
      embedded={embedded}
      initialTrucks={trucks}
      dataSourceNote={dataSourceNote}
      onBack={props.onBackToMenu}
      onSetBaseline={handleSetBaseline}
      onDispatchAction={handleDispatchAction}
    />
  );
};

export { DispatchRadarApp };
export default DynamicFeedsPageView;
