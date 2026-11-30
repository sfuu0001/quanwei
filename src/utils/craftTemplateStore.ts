/**
 * craftTemplateStore.ts —— 工艺中台「规格页排版模板」库存（2026-12-01）
 * ---------------------------------------------------------------------------
 * 门店存储（按 truckId 隔离）+ 总部下发需鉴权（scope==='all'）。
 * 模板 = 命名 + 规格页 layout + 模块可见性；可套用到多个菜品。
 * 不改动菜品本身，套用由调用方写 DishItem.craftConsoleConfig。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { getMerchantSession } from './staffAndRiderAuthEngine';
import { normalizeSpecLayout, type SpecLayout } from './specLayout';

const KEY_PREFIX = 'obsidian_craft_templates';

export interface CraftTemplate {
  id: string;
  name: string;
  /** 归属门店；'*' 表示总部下发（仅总部账号可创建/修改） */
  truckId: string;
  layout: SpecLayout;
  /** 模块可见性：id -> visible（模块顺序由布局决定） */
  moduleVisibility?: Record<string, boolean>;
  createdAt: number;
  updatedAt: number;
}

function keyOf(truckId: string): string {
  return `${KEY_PREFIX}::${truckId || 'default'}`;
}

/** 当前账号是否总部（可下发模板到全部门店） */
export function isHqSession(): boolean {
  try {
    const s = getMerchantSession();
    return !!s && s.scope === 'all';
  } catch {
    return false;
  }
}

export function loadTemplates(truckId: string): CraftTemplate[] {
  const list = safeGetStorage<CraftTemplate[]>(keyOf(truckId), []);
  if (!Array.isArray(list)) return [];
  return list.map((t) => ({
    ...t,
    layout: normalizeSpecLayout(t.layout),
    truckId: t.truckId || truckId
  }));
}

export function saveTemplates(truckId: string, list: CraftTemplate[]): void {
  safeSetStorage(keyOf(truckId), list);
}

export function makeTemplateId(): string {
  return `ctpl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** 新建模板（总部下发时需 scope==='all' 鉴权） */
export function createTemplate(
  truckId: string,
  name: string,
  layout: SpecLayout,
  moduleVisibility?: Record<string, boolean>
): CraftTemplate | null {
  const isHq = truckId === '*';
  if (isHq && !isHqSession()) return null;
  const t: CraftTemplate = {
    id: makeTemplateId(),
    name: String(name || '未命名模板').slice(0, 40),
    truckId,
    layout: normalizeSpecLayout(layout),
    moduleVisibility,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  saveTemplates(truckId, [...loadTemplates(truckId), t]);
  return t;
}

export function updateTemplate(truckId: string, id: string, patch: Partial<CraftTemplate>): boolean {
  const list = loadTemplates(truckId);
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return false;
  if (list[idx].truckId === '*' && !isHqSession()) return false;
  list[idx] = { ...list[idx], ...patch, id, updatedAt: Date.now() };
  if (patch.layout) list[idx].layout = normalizeSpecLayout(patch.layout);
  saveTemplates(truckId, list);
  return true;
}

export function deleteTemplate(truckId: string, id: string): boolean {
  const list = loadTemplates(truckId);
  const target = list.find((t) => t.id === id);
  if (!target) return false;
  if (target.truckId === '*' && !isHqSession()) return false;
  saveTemplates(truckId, list.filter((t) => t.id !== id));
  return true;
}

/** 可套用模板列表：本店模板 + 总部下发模板（总部模板只读） */
export function availableTemplates(truckId: string): CraftTemplate[] {
  return [...loadTemplates('*'), ...loadTemplates(truckId)];
}
