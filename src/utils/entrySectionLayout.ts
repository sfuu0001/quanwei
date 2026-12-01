/**
 * entrySectionLayout.ts —— 食客端入口页可插拔区块布局（2026-12-01 P0）
 * ---------------------------------------------------------------------------
 * 对齐 specLayout.ts（菜品规格页）同款模式：
 *  - 区块显隐 + 排序（入口页为单列流，无栅格模式）；
 *  - 存储 obsidian_entry_layout::<truckId> 按车隔离；
 *  - 总部下发层 obsidian_entry_layout::*（truckId='*'，写入需 isHqSession 鉴权）；
 *  - 读合并：门店层 > 总部下发层 > 默认布局；
 *  - 读路径 normalizeEntryLayout 清洗（越权审计 V6：非法 id 丢弃 / 类型钳制）。
 */

import { isHqSession } from './craftTemplateStore';
import { guardTruckWrite } from './truckWriteGuard';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';

export type EntrySectionId =
  | 'header'      // 顶栏（车切换 / 会员码）
  | 'hero'        // 招牌大图
  | 'modeEntry'   // 选择用餐方式（三栏 + CTA）
  | 'promotions'  // 优惠信息
  | 'schedule'    // 出摊排期日历
  | 'poster'      // 门店主题海报（P0 新增）
  | 'location'    // 摊位位置与指引（P0 新增）
  | 'orderQueue'  // 订单队列（P0 新增，只读映射真实订单）
  | 'activity';   // 活动福利 / 集章（P3 启用，默认隐藏）

export interface EntrySectionConfig {
  id: EntrySectionId;
  visible: boolean;
  /** 排序（小在前） */
  order: number;
}

export interface EntryLayout {
  version: 1;
  sections: EntrySectionConfig[];
}

/** 区块展示名（商家端装修面板 P1 用） */
export const ENTRY_SECTIONS: Array<{ id: EntrySectionId; label: string; desc: string }> = [
  { id: 'header', label: '顶栏', desc: '餐车切换 / 会员码入口' },
  { id: 'hero', label: '招牌大图', desc: '主图 / 卖点 / 营业时间' },
  { id: 'modeEntry', label: '选择用餐方式', desc: '堂食 / 外卖 / 自提 + 点餐 CTA' },
  { id: 'promotions', label: '优惠信息', desc: '券轮播与快速领券' },
  { id: 'schedule', label: '出摊排期日历', desc: '月度出摊 / 休摊 / 夜宵延长' },
  { id: 'poster', label: '门店主题海报', desc: '三种风格海报（真实车数据渲染）' },
  { id: 'location', label: '摊位位置', desc: '地址 / 状态 / 步行指引' },
  { id: 'orderQueue', label: '订单队列', desc: '现煮中 / 待取餐 实时队列' },
  { id: 'activity', label: '活动福利', desc: '套餐卡与按车集章（真实订单计章）' }
];

/** 默认布局：既有区块保持原顺序；P3 起 activity（活动福利/集章）默认启用 */
export const DEFAULT_ENTRY_LAYOUT: EntryLayout = {
  version: 1,
  sections: ENTRY_SECTIONS.map((s, i) => ({
    id: s.id,
    visible: true,
    order: i
  }))
};

/** 清洗外部传入的 layout（V6 防御）：非法 id 丢弃、缺失项按默认补、order 钳制为非负整数 */
export function normalizeEntryLayout(raw: unknown): EntryLayout {
  if (!raw || typeof raw !== 'object') return DEFAULT_ENTRY_LAYOUT;
  const r = raw as Partial<EntryLayout>;
  const validIds = new Set(ENTRY_SECTIONS.map((s) => s.id));
  const incoming = Array.isArray(r.sections)
    ? r.sections.filter((s) => s && validIds.has(s?.id))
    : [];
  const byId = new Map(incoming.map((s) => [s.id as EntrySectionId, s]));
  const sections: EntrySectionConfig[] = ENTRY_SECTIONS.map((meta, i) => {
    const found = byId.get(meta.id);
    return {
      id: meta.id,
      visible: found ? found.visible !== false : true,
      order: typeof found?.order === 'number' && Number.isFinite(found.order)
        ? Math.max(0, Math.trunc(found.order))
        : i
    };
  });
  return { version: 1, sections };
}

/** 按 order 排序后的可见区块 */
export function orderedVisibleEntrySections(layout: EntryLayout): EntrySectionConfig[] {
  return layout.sections.filter((s) => s.visible).slice().sort((a, b) => a.order - b.order);
}

/* ---------------- 存储与鉴权 ---------------- */

const LAYOUT_KEY_PREFIX = 'obsidian_entry_layout';
const layoutKey = (truckId: string) => `${LAYOUT_KEY_PREFIX}::${truckId}`;

function readLayoutRaw(truckId: string): EntryLayout | null {
  const raw = safeGetStorage<unknown>(layoutKey(truckId), null);
  return raw ? normalizeEntryLayout(raw) : null;
}

/**
 * 读取入口页布局（读合并：门店层 > 总部下发层 '*' > 默认）。
 * 总部层读取不鉴权（下发内容本就面向全部门店展示）。
 */
export function getEntryLayout(truckId: string): EntryLayout {
  const store = readLayoutRaw(truckId);
  if (store) return store;
  const hq = readLayoutRaw('*');
  if (hq) return hq;
  return DEFAULT_ENTRY_LAYOUT;
}

/**
 * 保存入口页布局（V4 写鉴权 + 总部下发鉴权）：
 *  - truckId='*' 为总部下发层，必须 isHqSession()（scope==='all'）；
 *  - 普通车写入走 guardTruckWrite（登录 + 归属校验）。
 * 保存成功后 publishDomainChange('truck') 广播，入口页实时联动。
 */
export function saveEntryLayout(truckId: string, layout: EntryLayout): boolean {
  const isHqLayer = truckId === '*';
  if (isHqLayer && !isHqSession()) {
    guardTruckWrite('*', '入口页布局总部下发（非总部会话）');
    return false;
  }
  if (!guardTruckWrite(isHqLayer ? '*' : truckId, '入口页布局写入')) return false;
  safeSetStorage(layoutKey(truckId), normalizeEntryLayout(layout));
  publishDomainChange('truck', { scope: 'entryLayout', truckId });
  return true;
}

/** 删除指定车布局（回退总部层/默认）；'*' 层删除同样需总部会话 */
export function resetEntryLayout(truckId: string): boolean {
  return saveEntryLayoutRaw(truckId);
}

function saveEntryLayoutRaw(truckId: string): boolean {
  const isHqLayer = truckId === '*';
  if (isHqLayer && !isHqSession()) {
    guardTruckWrite('*', '入口页布局总部层重置（非总部会话）');
    return false;
  }
  if (!guardTruckWrite(isHqLayer ? '*' : truckId, '入口页布局重置')) return false;
  try {
    window.localStorage.removeItem(layoutKey(truckId));
  } catch { /* 隐私模式等忽略 */ }
  publishDomainChange('truck', { scope: 'entryLayout', truckId });
  return true;
}
