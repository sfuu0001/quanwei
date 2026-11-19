import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';

/**
 * 菜品品类注册表（2026-11-09 新增）
 *
 * 背景：品类原本是两头硬编码 —— `types.ts` 的 `CategoryType` 联合类型、
 * `ConsoleMatrix` 的 `CATEGORY_LABEL`、`stationAdapter` 的 `CATEGORY_LABELS`。
 * 商家无法自行增删品类，每加一个品类都要改代码重新发布。
 *
 * 本模块把「品类」抽成可管理的注册表：
 *   · BUILTIN_CATEGORIES —— 内置品类（不可删除，可改名）
 *   · 用户自定义品类 —— 存 `obsidian_dish_categories`，可增删改名
 *   · 变更后派发 `obsidian_dish_categories_changed` 事件，宿主与本体同步刷新
 *
 * 注意：内置品类的 **id 不可变**（菜品数据里存的就是 id），只允许改显示名。
 */

export const DISH_CATEGORY_STORAGE_KEY = 'obsidian_dish_categories';
export const DISH_CATEGORY_EVENT = 'obsidian_dish_categories_changed';

/** 品类主题色（沿用现有 8 个品类的色调，新增的循环取用） */
export type CategoryTone = 'navy' | 'terracotta' | 'orange' | 'olive' | 'indigo' | 'amber' | 'rose' | 'teal' | 'violet' | 'slate';

export interface DishCategoryDef {
  /** 稳定标识，写进菜品数据的 category 字段；内置项不可变 */
  id: string;
  /** 商家端展示名（可改） */
  name: string;
  /** 顾客端侧栏名（可空，回退 name） */
  sidebarName?: string;
  enName?: string;
  icon?: string;
  tone?: CategoryTone;
  /** 内置品类不可删除 */
  builtin: boolean;
  /** 排序权重，越小越靠前 */
  order: number;
}

/** 内置品类：现有 8 个 + 2026-11-09 新增的 面食 / 蒸炖 / 焗煲 */
export const BUILTIN_CATEGORIES: DishCategoryDef[] = [
  { id: 'skewers', name: '炭烤串串', sidebarName: '炭烤串串', enName: 'Charcoal Skewers', icon: '🍢', tone: 'terracotta', builtin: true, order: 10 },
  { id: 'yakitori', name: '日式烧鸟', sidebarName: '日式烧鸟', enName: 'Yakitori', icon: '🔥', tone: 'navy', builtin: true, order: 20 },
  { id: 'noodles', name: '面食工坊', sidebarName: '面食', enName: 'Noodles', icon: '🍜', tone: 'amber', builtin: true, order: 30 },
  { id: 'steamed', name: '蒸炖煨汤', sidebarName: '蒸炖', enName: 'Steamed & Stewed', icon: '🍲', tone: 'teal', builtin: true, order: 40 },
  { id: 'claypot', name: '砂锅焗煲', sidebarName: '焗煲', enName: 'Claypot', icon: '🥘', tone: 'orange', builtin: true, order: 50 },
  { id: 'baked', name: '芝士焗类', sidebarName: '芝士焗物', enName: 'Baked Cheese', icon: '🧀', tone: 'orange', builtin: true, order: 60 },
  { id: 'western', name: '精致西餐', sidebarName: '精致西餐', enName: 'Western', icon: '🍽️', tone: 'indigo', builtin: true, order: 70 },
  { id: 'mains', name: '主食简餐', sidebarName: '单点主食', enName: 'Mains', icon: '🍚', tone: 'olive', builtin: true, order: 80 },
  { id: 'snacks', name: '风味小吃', sidebarName: '酥脆小食', enName: 'Snacks', icon: '🍟', tone: 'amber', builtin: true, order: 90 },
  { id: 'desserts', name: '手作甜品', sidebarName: '法式甜品', enName: 'Desserts', icon: '🍰', tone: 'rose', builtin: true, order: 100 },
  { id: 'drinks', name: '特调冷萃', sidebarName: '特调饮品', enName: 'Drinks', icon: '🥤', tone: 'teal', builtin: true, order: 110 },
];

export const CATEGORY_TONE_CYCLE: CategoryTone[] = ['navy', 'terracotta', 'orange', 'olive', 'indigo', 'amber', 'rose', 'teal', 'violet', 'slate'];

/** 用户自定义品类（持久化部分） */
function loadCustom(): DishCategoryDef[] {
  const list = safeGetStorage<DishCategoryDef[]>(DISH_CATEGORY_STORAGE_KEY, []);
  return Array.isArray(list) ? list.filter((c) => c && typeof c.id === 'string' && c.id) : [];
}

function saveCustom(list: DishCategoryDef[]): void {
  safeSetStorage(DISH_CATEGORY_STORAGE_KEY, list);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DISH_CATEGORY_EVENT, { detail: list }));
  }
}

/** 全部品类（内置 + 自定义），按 order 升序；同名/同 id 去重（内置优先） */
export function getAllCategories(): DishCategoryDef[] {
  const custom = loadCustom().filter((c) => !BUILTIN_CATEGORIES.some((b) => b.id === c.id));
  return [...BUILTIN_CATEGORIES, ...custom].sort((a, b) => a.order - b.order);
}

/** 仅返回「菜品实际有值」的品类（用于筛选下拉，避免空品类干扰） */
export function getCategoryDef(id: string): DishCategoryDef | undefined {
  return getAllCategories().find((c) => c.id === id);
}

export function getCategoryLabel(id: string, fallback = '全部'): string {
  return getCategoryDef(id)?.name || fallback;
}

export function getCategorySidebarName(id: string, fallback = '全部'): string {
  const def = getCategoryDef(id);
  return def?.sidebarName || def?.name || fallback;
}

/** 生成稳定 id：英文名优先，非法字符转 -，重名自动加序号 */
export function makeCategoryId(input: string): string {
  const base = (input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const slug = /^[a-z0-9-]+$/.test(base) ? base : `cat-${Date.now().toString(36)}`;
  const taken = new Set(getAllCategories().map((c) => c.id));
  if (!taken.has(slug)) return slug;
  let i = 2;
  while (taken.has(`${slug}-${i}`)) i += 1;
  return `${slug}-${i}`;
}

export interface AddCategoryResult {
  ok: boolean;
  id?: string;
  error?: string;
}

/** 新增自定义品类 */
export function addCategory(name: string): AddCategoryResult {
  const trimmed = (name || '').trim();
  if (!trimmed) return { ok: false, error: '品类名称不能为空' };
  if (trimmed.length > 12) return { ok: false, error: '品类名称请控制在 12 个字以内' };
  const all = getAllCategories();
  if (all.some((c) => c.name === trimmed)) return { ok: false, error: '已存在同名品类' };

  const id = makeCategoryId(trimmed);
  const custom = loadCustom();
  const maxOrder = Math.max(...all.map((c) => c.order), 0);
  custom.push({
    id,
    name: trimmed,
    sidebarName: trimmed,
    enName: '',
    icon: '🏷️',
    tone: CATEGORY_TONE_CYCLE[custom.length % CATEGORY_TONE_CYCLE.length],
    builtin: false,
    order: maxOrder + 10,
  });
  saveCustom(custom);
  return { ok: true, id };
}

/** 重命名（内置品类也允许改显示名，id 不变） */
export function renameCategory(id: string, name: string): AddCategoryResult {
  const trimmed = (name || '').trim();
  if (!trimmed) return { ok: false, error: '品类名称不能为空' };
  if (trimmed.length > 12) return { ok: false, error: '品类名称请控制在 12 个字以内' };
  const all = getAllCategories();
  const target = all.find((c) => c.id === id);
  if (!target) return { ok: false, error: '品类不存在' };
  if (all.some((c) => c.id !== id && c.name === trimmed)) return { ok: false, error: '已存在同名品类' };

  if (target.builtin) {
    // 内置品类的改名同样落进自定义层（覆盖显示名），不污染内置定义
    const custom = loadCustom().filter((c) => c.id !== id);
    custom.push({ ...target, name: trimmed, sidebarName: trimmed, builtin: true });
    saveCustom(custom);
  } else {
    const custom = loadCustom().map((c) => (c.id === id ? { ...c, name: trimmed, sidebarName: trimmed } : c));
    saveCustom(custom);
  }
  return { ok: true, id };
}

/**
 * 删除自定义品类。
 * @param usageCount 该品类下仍有菜品时拒绝删除（防止菜品变孤儿）
 */
export function removeCategory(id: string, usageCount = 0): AddCategoryResult {
  const target = getCategoryDef(id);
  if (!target) return { ok: false, error: '品类不存在' };
  if (target.builtin) return { ok: false, error: '内置品类不可删除，只能改名' };
  if (usageCount > 0) return { ok: false, error: `该品类下还有 ${usageCount} 道菜品，请先移走再删除` };
  saveCustom(loadCustom().filter((c) => c.id !== id));
  return { ok: true };
}

/** 恢复内置品类被改过的名字（清空自定义层的同名覆盖） */
export function resetBuiltinNames(): void {
  const onlyCustom = loadCustom().filter((c) => !c.builtin);
  saveCustom(onlyCustom);
}

/** 该品类是否允许删除 */
export function isCategoryRemovable(id: string): boolean {
  const def = getCategoryDef(id);
  return Boolean(def && !def.builtin);
}
