import { safeGetStorage, safeSetStorage } from './safeStorage';
import type { Order, TableItem, KdsTicket, DishItem } from '../types';

/**
 * 远端业务数据的「落地」函数（2026-11-09）
 *
 * 背景：实时广播只带 payload，接收端要把 payload 写回本地权威存储，
 * 再由宿主 setState 触发重渲染。跨设备场景下本地根本没有对方的写入，
 * 所以每个域都需要一个「把远端数据落到本地」的函数。
 *
 * 统一约定：
 *   · 入参是广播 payload（结构由发送端定义，一般是 `{ xxx: [...] }`）
 *   · 返回「落地后的完整数据」；payload 不合法返回 null（调用方据此跳过）
 *   · 只写 storage，不碰 React state —— setState 由调用方做，便于统一控制
 */

const KEY_ORDERS = 'obsidian_truck_orders';
const KEY_TABLES = 'obsidian_merchant_tables';
const KEY_TICKETS = 'obsidian_merchant_tickets';
const KEY_SOLDOUT_MAP = 'obsidian_sold_out_map';
const KEY_DISHES = 'obsidian_truck_dishes';

/** 订单：`{ orders: Order[] }` */
export function mergeRemoteOrders(payload: unknown): Order[] | null {
  const p = payload as { orders?: unknown } | null;
  if (!p || !Array.isArray(p.orders)) return null;
  const orders = p.orders as Order[];
  safeSetStorage(KEY_ORDERS, orders);
  return orders;
}

/** 台位：`{ tables: TableItem[] }` */
export function mergeRemoteTables(payload: unknown): TableItem[] | null {
  const p = payload as { tables?: unknown } | null;
  if (!p || !Array.isArray(p.tables)) return null;
  const tables = p.tables as TableItem[];
  safeSetStorage(KEY_TABLES, tables);
  return tables;
}

/** 后厨工单：`{ tickets: KdsTicket[] }` */
export function mergeRemoteTickets(payload: unknown): KdsTicket[] | null {
  const p = payload as { tickets?: unknown } | null;
  if (!p || !Array.isArray(p.tickets)) return null;
  const tickets = p.tickets as KdsTicket[];
  safeSetStorage(KEY_TICKETS, tickets);
  return tickets;
}

/** 盘点沽清映射：`{ map: Record<string, boolean> }`（与菜品沽清覆盖层是两套，需一起刷新） */
export function mergeRemoteSoldOutMap(payload: unknown): Record<string, boolean> | null {
  const p = payload as { map?: unknown } | null;
  if (!p || !p.map || typeof p.map !== 'object') return null;
  const map = p.map as Record<string, boolean>;
  safeSetStorage(KEY_SOLDOUT_MAP, map);
  return map;
}

/** 读取当前本地订单（供宿主在收到远端更新后直接使用） */
export function readStoredOrders<T = Order[]>(): T {
  return safeGetStorage<T>(KEY_ORDERS, [] as unknown as T);
}


/** 菜品主数据：`{ dishes: DishItem[] }` —— 改价/改名/换图/改分类等（沽清走覆盖层，不走这里） */
export function mergeRemoteDishes(payload: unknown): DishItem[] | null {
  const p = payload as { dishes?: unknown } | null;
  if (!p || !Array.isArray(p.dishes)) return null;
  const dishes = p.dishes as DishItem[];
  safeSetStorage(KEY_DISHES, dishes);
  return dishes;
}


/**
 * 通用域落地规则：payload 键 → 权威 storage key。
 * 用于「结构简单、整表覆盖即可」的域（会员/营销/库存/交班），避免为每个域写一个 merge 函数。
 */
const GENERIC_RULES: Record<string, Array<{ payload: string; storage: string }>> = {
  // 2026-11-23 补 dishes 域：第三方 useDomainReload(['dishes']) 依赖此规则落地，
  // 此前缺失导致「订阅 dishes 的组件收到广播后 storage 未写、reload 读到旧值」
  dishes: [
    { payload: 'dishes', storage: 'obsidian_truck_dishes' },
    { payload: 'availability', storage: 'obsidian_dish_availability_overrides' },
    { payload: 'channel', storage: 'obsidian_dish_channel_overrides' },
  ],
  members: [
    { payload: 'members', storage: 'obsidian_members_crm' },
    { payload: 'recharges', storage: 'obsidian_member_recharges' },
    { payload: 'staff', storage: 'obsidian_staff_members' },
  ],
  marketing: [
    { payload: 'coupons', storage: 'obsidian_merchant_coupons' },
    { payload: 'userCoupons', storage: 'obsidian_user_coupons' },
    { payload: 'redemptionLogs', storage: 'obsidian_coupon_redemption_logs' },
    { payload: 'activityRules', storage: 'obsidian_activity_rules' },
    { payload: 'stackingSettings', storage: 'obsidian_stacking_settings' },
    { payload: 'antiAbuse', storage: 'obsidian_anti_abuse' },
    { payload: 'deliverySettings', storage: 'obsidian_delivery_settings' },
  ],
  inventory: [
    { payload: 'stock', storage: 'obsidian_inventory_stock' },
    { payload: 'materials', storage: 'obsidian_truck_materials' },
    { payload: 'loss', storage: 'obsidian_loss_records' },
    { payload: 'processingLoss', storage: 'obsidian_processing_loss_records' },
  ],
  shifts: [
    { payload: 'shifts', storage: 'obsidian_shift_records' },
    { payload: 'reservations', storage: 'obsidian_shift_reservations' },
    { payload: 'heldOrders', storage: 'obsidian_merchant_held_orders' },
  ],
  payment: [
    { payload: 'rules', storage: 'obsidian_payment_rules' },
    { payload: 'channels', storage: 'obsidian_merchant_payment_channels' },
  ],
  printer: [
    { payload: 'baseline', storage: 'obsidian_autoprint_watcher_baseline_v1' },
  ],
  sku: [
    { payload: 'params', storage: 'obsidian_sku_params' },
  ],
};

/** 按规则把 payload 里的键写回对应 storage；返回是否有写入
 *  【P1-c】members 域按 truckId 写分车键：payload 带 truckId 时，
 *  obsidian_members_crm → obsidian_members_crm::truckId，杜绝 A 车广播覆盖 B 车裸键。
 *  coupons/userCoupons 是全局共享数据（券可跨车适用），保持整表覆盖语义。 */
export function applyGenericDomainPayload(domain: string, payload: unknown): boolean {
  const rules = GENERIC_RULES[domain];
  if (!rules || !payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  const truckId = typeof p.truckId === 'string' && p.truckId ? p.truckId : '';
  let changed = false;
  for (const r of rules) {
    if (p[r.payload] === undefined) continue;
    /* 【P1-c】members 域按车分键落地 */
    const scopedStorage =
      domain === 'members' && truckId && (r.storage === 'obsidian_members_crm' || r.storage === 'obsidian_member_recharges')
        ? `${r.storage}::${truckId}`
        : r.storage;
    safeSetStorage(scopedStorage, p[r.payload]);
    changed = true;
  }
  return changed;
}


/** 餐车配置（位置/围栏/营业状态）：`{ configs: TruckLocationConfig[] }` */
export function mergeRemoteTruckConfigs(payload: unknown): boolean {
  const p = payload as { configs?: unknown } | null;
  if (!p || !Array.isArray(p.configs)) return false;
  safeSetStorage('obsidian_truck_location_configs', p.configs);
  return true;
}
