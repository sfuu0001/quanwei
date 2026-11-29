/**
 * 食客端入口页（landing）可配置数据 —— 商家端编辑、食客端读取
 * ----------------------------------------------------------------------------
 * 修复审计发现的「商家端改了、入口页根本不读」断层：
 *  - 出摊排期（休摊/延时/备注）
 *  - Hero 卖点、营业时间、主图
 * 全部按 truckId 隔离，落 localStorage 并经 publishDomainChange('truck') 广播，
 * 同页 / 跨标签 / 跨设备均可联动。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import type { ScheduleMonth } from '../data/truckSchedules';

const ENTRY_CONFIG_KEY = 'obsidian_truck_entry_config';

export interface TruckEntryConfig {
  /** Hero 卖点短语（竖线分隔展示） */
  sellingPoints?: string[];
  /** Hero 营业时间文案 */
  openHours?: string;
  /** Hero 主图 URL（空 = 用默认图） */
  heroImage?: string;
  /** 出摊排期月表（空 = 用静态默认数据） */
  schedule?: ScheduleMonth[];
}

/** 读取全部餐车首屏配置 */
export function getTruckEntryConfigs(): Record<string, TruckEntryConfig> {
  return safeGetStorage<Record<string, TruckEntryConfig>>(ENTRY_CONFIG_KEY, {});
}

/** 读取指定餐车首屏配置 */
export function getTruckEntryConfig(truckId: string): TruckEntryConfig {
  return getTruckEntryConfigs()[truckId] || {};
}

/** 保存指定餐车首屏配置并广播（商家端调用） */
export function saveTruckEntryConfig(truckId: string, config: TruckEntryConfig): void {
  const all = getTruckEntryConfigs();
  all[truckId] = config;
  safeSetStorage(ENTRY_CONFIG_KEY, all);
  publishDomainChange('truck', { scope: 'entryConfig', truckId, config });
}
