import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, RotateCcw, X, Check, Tag, Lock } from 'lucide-react';
import {
  getAllCategories,
  addCategory,
  renameCategory,
  removeCategory,
  resetBuiltinNames,
  type DishCategoryDef,
} from '../../data/dishCategories';
import type { DishItem } from '../../types';

interface CategoryManagerModalProps {
  /** 当前全部菜品，用于统计每个品类下的菜品数（删除前守卫） */
  dishes: DishItem[];
  onClose: () => void;
  showToast: (msg: string, isSuccess?: boolean) => void;
}

/**
 * 品类管理弹窗（2026-11-09）
 *
 * 商家可在此新增 / 重命名 / 删除菜品品类，改完立即生效：
 * 商家端筛选下拉、菜单矩阵标签、顾客端点餐分类栏三处同步刷新
 * （通过 dishCategories 的 DISH_CATEGORY_EVENT 广播）。
 *
 * 规则：
 *  · 内置品类（面食/蒸炖/焗煲 等 11 个）只能改名，不能删除 —— 菜品数据里存的是 id
 *  · 自定义品类可改名可删除，但该品类下还有菜品时拒绝删除，避免菜品变孤儿
 */
export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({ dishes, onClose, showToast }) => {
  const [categories, setCategories] = useState<DishCategoryDef[]>(() => getAllCategories());
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const refresh = () => setCategories(getAllCategories());
  useEffect(() => { refresh(); }, []);

  /** 每个品类下的菜品数 */
  const usage = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of dishes || []) {
      const k = String((d as { category?: string }).category || '');
      if (!k) continue;
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [dishes]);

  const handleAdd = () => {
    const res = addCategory(newName);
    if (!res.ok) { showToast(`新增失败：${res.error}`); return; }
    showToast(`已新增品类「${newName.trim()}」，可在顾客端分类栏与菜品编辑中选用`);
    setNewName('');
    refresh();
  };

  const handleRename = (id: string) => {
    const res = renameCategory(id, editingName);
    if (!res.ok) { showToast(`改名失败：${res.error}`); return; }
    showToast('品类名称已更新');
    setEditingId(null);
    setEditingName('');
    refresh();
  };

  const handleRemove = (cat: DishCategoryDef) => {
    const used = usage[cat.id] || 0;
    const res = removeCategory(cat.id, used);
    if (!res.ok) { showToast(`删除失败：${res.error}`); return; }
    showToast(`已删除品类「${cat.name}」`);
    refresh();
  };

  const handleReset = () => {
    resetBuiltinNames();
    showToast('已恢复内置品类的默认名称');
    refresh();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white rounded-[4px] border border-[#e5e5e0] shadow-xl overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#e5e5e0] shrink-0">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#2b593f]" />
            <span className="text-sm font-bold text-[#111110]">品类管理</span>
            <span className="text-[11px] text-[#787774]">
              共 {categories.length} 个品类
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleReset}
              title="恢复内置品类默认名称"
              className="h-7 px-2 rounded-[3px] border border-[#e5e5e0] text-[11px] text-[#5f5e5a] hover:bg-[#f5f5f3] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              恢复默认名
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-[3px] hover:bg-[#f5f5f3] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4 text-[#787774]" />
            </button>
          </div>
        </div>

        {/* 新增区 */}
        <div className="px-4 py-3 border-b border-[#f0f0ee] shrink-0 bg-[#fbfbfa]">
          <div className="flex items-center gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
              placeholder="输入新品类名称，如：卤味 / 烧烤拼盘"
              maxLength={12}
              className="flex-1 h-8 px-2.5 rounded-[3px] border border-[#e5e5e0] bg-white text-xs text-[#111110] placeholder:text-[#b4b2a9] outline-none focus:border-[#2b593f]"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!newName.trim()}
              className="h-8 px-3 rounded-[3px] bg-[#2b593f] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#234a34] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              新增品类
            </button>
          </div>
          <p className="mt-1.5 text-[10.5px] text-[#9a9a96] leading-relaxed">
            新增后立即在「顾客端分类栏」「商家端筛选」「菜品编辑」三处可选；名称最多 12 字。
          </p>
        </div>

        {/* 列表 */}
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {categories.map((cat) => {
            const used = usage[cat.id] || 0;
            const isEditing = editingId === cat.id;
            return (
              <div
                key={cat.id}
                className="flex items-center gap-2 px-2 py-2 rounded-[3px] hover:bg-[#fafaf8] group"
              >
                <span className="text-[15px] w-6 text-center shrink-0">{cat.icon || '🏷️'}</span>

                {isEditing ? (
                  <>
                    <input
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(cat.id);
                        if (e.key === 'Escape') { setEditingId(null); setEditingName(''); }
                      }}
                      maxLength={12}
                      className="flex-1 h-7 px-2 rounded-[3px] border border-[#2b593f] bg-white text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRename(cat.id)}
                      className="w-7 h-7 rounded-[3px] bg-[#2b593f] text-white flex items-center justify-center cursor-pointer"
                      title="保存"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditingId(null); setEditingName(''); }}
                      className="w-7 h-7 rounded-[3px] border border-[#e5e5e0] flex items-center justify-center cursor-pointer"
                      title="取消"
                    >
                      <X className="w-3.5 h-3.5 text-[#787774]" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-w-0 flex items-center gap-1.5">
                      <span className="text-xs font-medium text-[#111110] truncate">{cat.name}</span>
                      {cat.builtin && (
                        <span className="shrink-0 inline-flex items-center gap-0.5 px-1 py-[1px] rounded-[2px] bg-[#f0f0ee] text-[9.5px] text-[#787774]">
                          <Lock className="w-2.5 h-2.5" />
                          内置
                        </span>
                      )}
                      <span className="shrink-0 text-[10px] text-[#9a9a96] tabular-nums">{cat.id}</span>
                    </div>
                    <span className={`shrink-0 text-[10.5px] tabular-nums ${used > 0 ? 'text-[#37352f]' : 'text-[#c4c2bb]'}`}>
                      {used} 道
                    </span>
                    <button
                      type="button"
                      onClick={() => { setEditingId(cat.id); setEditingName(cat.name); }}
                      className="w-6 h-6 rounded-[3px] hover:bg-[#f0f0ee] flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100"
                      title="改名"
                    >
                      <Pencil className="w-3 h-3 text-[#5f5e5a]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(cat)}
                      disabled={cat.builtin}
                      className={`w-6 h-6 rounded-[3px] flex items-center justify-center ${
                        cat.builtin
                          ? 'opacity-0 cursor-not-allowed'
                          : 'hover:bg-[#fdf2f2] cursor-pointer opacity-0 group-hover:opacity-100'
                      }`}
                      title={cat.builtin ? '内置品类不可删除' : used > 0 ? `该品类下还有 ${used} 道菜品` : '删除'}
                    >
                      <Trash2 className={`w-3 h-3 ${cat.builtin ? 'text-[#c4c2bb]' : 'text-[#be123c]'}`} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* 底部 */}
        <div className="px-4 py-2.5 border-t border-[#e5e5e0] bg-[#fbfbfa] shrink-0">
          <p className="text-[10.5px] text-[#9a9a96] leading-relaxed">
            内置品类只能改名不能删除（菜品数据以 id 关联）；自定义品类在该品类下有菜品时会拒绝删除。
          </p>
        </div>
      </div>
    </div>
  );
};
