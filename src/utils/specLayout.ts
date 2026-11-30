/**
 * specLayout.ts —— 规格页可插拔区块布局（2026-12-01）
 * ---------------------------------------------------------------------------
 * 12 个区块全开放，支持一栏/两栏/网格排版、显隐、拖拽排序。
 * 同一份配置同时驱动「工艺中台预览」和「顾客端真实规格页」——所见即所得同源。
 * 食客端不传 layout 时用 DEFAULT_SPEC_LAYOUT（与原顺序一致，零变化）。
 */

export type SpecSectionId =
  | 'hero'           // 主图轮播
  | 'titlePrice'     // 标题/角标/描述/价格
  | 'ingredients'    // 产品配料
  | 'portions'       // 份量规格
  | 'weights'        // 佐料克重
  | 'spiciness'      // 辣度选择
  | 'flavorOptions'  // 风味选项
  | 'flavorTags'     // 风味标签
  | 'craftSop'       // 工艺 SOP
  | 'ingredientTrace'// 食材溯源
  | 'remarkPresets'  // 备注预设
  | 'coupons';       // 活动与优惠券

export type SpecLayoutMode = 'single' | 'two_col' | 'grid';

export interface SpecSectionConfig {
  id: SpecSectionId;
  visible: boolean;
  /** 拖拽排序后的顺序（小在前） */
  order: number;
  /** 栅格占列数（1/2/3）；single 模式忽略 */
  span?: 1 | 2 | 3;
}

export interface SpecLayout {
  version: 1;
  mode: SpecLayoutMode;
  sections: SpecSectionConfig[];
}

/** 12 个区块的展示名（中台组件池用） */
export const SPEC_SECTIONS: Array<{ id: SpecSectionId; label: string; desc: string }> = [
  { id: 'hero', label: '主图轮播', desc: '商品实拍/CAD 图轮播' },
  { id: 'titlePrice', label: '标题与价格', desc: '菜名/角标/简介/价格' },
  { id: 'ingredients', label: '产品配料', desc: '配料清单与用量' },
  { id: 'portions', label: '份量规格', desc: '份量卡片选择' },
  { id: 'weights', label: '佐料克重', desc: '佐料克重滑块' },
  { id: 'spiciness', label: '辣度选择', desc: '辣度档位' },
  { id: 'flavorOptions', label: '风味选项', desc: '风味选项池' },
  { id: 'flavorTags', label: '风味标签', desc: '风味标签展示' },
  { id: 'craftSop', label: '工艺 SOP', desc: '工艺标准步骤' },
  { id: 'ingredientTrace', label: '食材溯源', desc: '产地/供应商溯源' },
  { id: 'remarkPresets', label: '备注预设', desc: '快捷备注标签' },
  { id: 'coupons', label: '活动优惠券', desc: '促销与领券入口' }
];

/** 默认布局：与原 NativeSheet 渲染顺序一致 */
export const DEFAULT_SPEC_LAYOUT: SpecLayout = {
  version: 1,
  mode: 'single',
  sections: SPEC_SECTIONS.map((s, i) => ({ id: s.id, visible: true, order: i, span: 1 }))
};

/** 清洗外部传入的 layout（防畸形数据）：非法 id 丢弃、缺失项按默认补 */
export function normalizeSpecLayout(raw: unknown): SpecLayout {
  if (!raw || typeof raw !== 'object') return DEFAULT_SPEC_LAYOUT;
  const r = raw as Partial<SpecLayout>;
  const validIds = new Set(SPEC_SECTIONS.map((s) => s.id));
  const incoming = Array.isArray(r.sections)
    ? r.sections.filter((s) => s && validIds.has(s.id))
    : [];
  const byId = new Map(incoming.map((s) => [s.id, s]));
  const sections: SpecSectionConfig[] = SPEC_SECTIONS.map((meta, i) => {
    const found = byId.get(meta.id);
    return {
      id: meta.id,
      visible: found?.visible !== false,
      order: typeof found?.order === 'number' ? found.order : i,
      span: found?.span === 2 || found?.span === 3 ? found.span : 1
    };
  });
  return {
    version: 1,
    mode: r.mode === 'two_col' || r.mode === 'grid' ? r.mode : 'single',
    sections
  };
}

/** 按 order 排序后的可见区块 */
export function orderedVisibleSections(layout: SpecLayout): SpecSectionConfig[] {
  return layout.sections.filter((s) => s.visible).slice().sort((a, b) => a.order - b.order);
}

/** 栅格 class（一栏/两栏/网格） */
export function specGridClass(mode: SpecLayoutMode): string {
  if (mode === 'grid') return 'grid grid-cols-2 gap-2';
  if (mode === 'two_col') return 'grid grid-cols-2 gap-3';
  return 'flex flex-col';
}

/** 区块占列 class */
export function specSpanClass(mode: SpecLayoutMode, span?: number): string {
  if (mode === 'single') return '';
  if (span === 3) return 'col-span-2'; // 手机壳两列，3 视为整行
  if (span === 2) return 'col-span-2';
  return 'col-span-1';
}
