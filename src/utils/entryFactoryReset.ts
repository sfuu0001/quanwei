/**
 * entryFactoryReset.ts —— 食客首屏聚合出厂重置（2026-12-01 P4）
 * ----------------------------------------------------------------------------
 * 一键清空指定车的全部入口页定制（布局/主题/首屏配置/集章进度），回到预设默认态。
 * 安全（对齐审计 V4/V7）：
 *  - 普通车写入走 guardTruckWrite（登录 + 车归属）；
 *  - 总部下发层 '*' 需 isHqSession()；
 *  - entryConfig 是单键分桶结构（obsidian_truck_entry_config 内 Record<truckId, cfg>），
 *    重置 = 删除该车分桶后整体回写（其余车数据不动）。
 */
import { isHqSession } from './craftTemplateStore';
import { guardTruckWrite } from './truckWriteGuard';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';

const ENTRY_CONFIG_KEY = 'obsidian_truck_entry_config';
const scopedKey = (prefix: string, truckId: string) => `${prefix}::${truckId}`;

export interface FactoryResetResult {
  ok: boolean;
  /** 实际清除的键清单（审计用） */
  cleared: string[];
  message: string;
}

/** 聚合出厂重置：清布局 / 主题 / 首屏配置（该车分桶）/ 集章进度 */
export function factoryResetEntry(truckId: string): FactoryResetResult {
  const isHqLayer = truckId === '*';
  if (isHqLayer && !isHqSession()) {
    guardTruckWrite('*', '入口页出厂重置（非总部会话）');
    return { ok: false, cleared: [], message: '总部下发层重置需总部会话（scope=all）' };
  }
  if (!guardTruckWrite(isHqLayer ? '*' : truckId, '入口页出厂重置')) {
    return { ok: false, cleared: [], message: '无该餐车写权限（已留痕审计）' };
  }

  const cleared: string[] = [];
  const layoutKey = scopedKey('obsidian_entry_layout', truckId);
  const themeKey = scopedKey('obsidian_entry_theme', truckId);
  const stampsKey = scopedKey('obsidian_entry_stamps', truckId);

  try { window.localStorage.removeItem(layoutKey); cleared.push(layoutKey); } catch { /* 隐私模式忽略 */ }
  try { window.localStorage.removeItem(themeKey); cleared.push(themeKey); } catch { /* 隐私模式忽略 */ }
  try { window.localStorage.removeItem(stampsKey); cleared.push(stampsKey); } catch { /* 隐私模式忽略 */ }

  /* entryConfig：单键分桶，仅删该车分桶 */
  try {
    const all = safeGetStorage<Record<string, unknown>>(ENTRY_CONFIG_KEY, {});
    if (all && Object.prototype.hasOwnProperty.call(all, truckId)) {
      delete all[truckId];
      safeSetStorage(ENTRY_CONFIG_KEY, all);
      cleared.push(`${ENTRY_CONFIG_KEY}#${truckId}`);
    }
  } catch { /* 分桶清理失败不阻断其余键 */ }

  publishDomainChange('truck', { scope: 'entryFactoryReset', truckId });
  return {
    ok: true,
    cleared,
    message: truckId === '*' ? '总部下发层已重置（全部门店回退预设默认）' : `餐车 ${truckId} 入口页已恢复出厂默认`
  };
}
