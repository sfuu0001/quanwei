/**
 * merchantTabRegistry.ts —— 商家端有效 tab id 白名单（2026-11-19 归一批次一）
 * ----------------------------------------------------------------------------
 * 独立小模块：App.tsx（懒加载 MerchantSystemView 前就要校验缓存/深链 tab）
 * 与 MerchantSystemView.tsx（activeTab 初始化兜底）共用，避免循环依赖和 TDZ。
 * 修改 tab 注册表（allTabsConfig / MerchantTab 联合类型）时必须同步维护此清单。
 */
export type MerchantTabId =
  | 'operations_deck' | 'precision_console' | 'orders' | 'staff_center' | 'kds'
  | 'tables' | 'printing_v2' | 'held' | 'contingency'
  | 'data_fallback'
  | 'menu' | 'materials'
  | 'inventory_close' | 'loss'
  | 'analytics' | 'payment_channels' | 'shifts' | 'audit'
  | 'marketing' | 'members' | 'user_data_mgmt' | 'category_brands'
  | 'gps' | 'scanner' | 'cloud_sync' | 'version_tracking';

export const MERCHANT_TAB_IDS: readonly MerchantTabId[] = [
  'operations_deck', 'precision_console', 'orders', 'staff_center', 'kds', 'tables',
  'printing_v2', 'held', 'contingency', 'data_fallback',
  'menu', 'materials', 'inventory_close',
  'loss', 'analytics', 'payment_channels', 'shifts', 'audit',
  'marketing', 'members', 'user_data_mgmt', 'category_brands',
  'gps', 'scanner', 'cloud_sync', 'version_tracking'
];

export function isValidMerchantTab(v: unknown): v is MerchantTabId {
  return typeof v === 'string' && MERCHANT_TAB_IDS.includes(v as MerchantTabId);
}

/** 非法 tab 的安全回落页 */
export const MERCHANT_FALLBACK_TAB: MerchantTabId = 'tables';
