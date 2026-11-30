/**
 * CraftSpecLayoutEditor —— 规格页 12 区块可插拔编辑器（2026-12-01）
 * 显隐开关 + motion Reorder 拖拽排序 + 一栏/两栏/网格切换 + 模板另存。
 */
import React, { useCallback } from 'react';
import { Reorder } from 'motion/react';
import { GripVertical, Eye, EyeOff, Save } from 'lucide-react';
import {
  normalizeSpecLayout, orderedVisibleSections, SPEC_SECTIONS,
  type SpecLayout, type SpecLayoutMode, type SpecSectionConfig, type SpecSectionId
} from '../../utils/specLayout';

interface Props {
  value: SpecLayout;
  onChange: (next: SpecLayout) => void;
  onSaveTemplate?: () => void;
  templateName?: string;
  onTemplateNameChange?: (name: string) => void;
  compact?: boolean;
}

const MODE_META: Array<{ id: SpecLayoutMode; label: string }> = [
  { id: 'single', label: '一栏' },
  { id: 'two_col', label: '两栏' },
  { id: 'grid', label: '网格' }
];

export const CraftSpecLayoutEditor: React.FC<Props> = ({
  value, onChange, onSaveTemplate, templateName, onTemplateNameChange, compact = false
}) => {
  const layout = normalizeSpecLayout(value);

  const toggle = useCallback((id: SpecSectionId) => {
    onChange({
      ...layout,
      sections: layout.sections.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s))
    });
  }, [layout, onChange]);

  const setSpan = useCallback((id: SpecSectionId, span: 1 | 2) => {
    onChange({
      ...layout,
      sections: layout.sections.map((s) => (s.id === id ? { ...s, span } : s))
    });
  }, [layout, onChange]);

  const setMode = useCallback((mode: SpecLayoutMode) => {
    onChange({ ...layout, mode });
  }, [layout, onChange]);

  /* 拖拽排序：Reorder 按 order 排；隐藏项也保留（拖到哪都行） */
  const reorder = useCallback((next: SpecSectionConfig[]) => {
    const reordered = next.map((s, i) => ({ ...s, order: i }));
    /* 把未出现在 next 的项补回（防漏） */
    const ids = new Set(reordered.map((s) => s.id));
    const missing = layout.sections.filter((s) => !ids.has(s.id)).map((s) => ({ ...s, order: reordered.length + 1 }));
    onChange({ ...layout, sections: [...reordered, ...missing].sort((a, b) => a.order - b.order) });
  }, [layout, onChange]);

  const visibleCount = orderedVisibleSections(layout).length;

  return (
    <div className="space-y-2">
      {/* 模式 + 模板保存 */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-[#f6f6f4] p-0.5 border border-[#e2e2df]">
          {MODE_META.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                layout.mode === m.id ? 'bg-[#121212] text-white' : 'text-[#5b6168] hover:bg-[#eaeae8]'
              }`}
            >{m.label}</button>
          ))}
        </div>
        <span className="text-[10px] text-[#8A9096]">已显示 {visibleCount}/12 区块 · 拖拽排序</span>
      </div>

      {layout.mode !== 'single' && (
        <div className="text-[10px] text-[#8A9096]">提示：点区块右侧「宽」切换占 1 列 / 2 列</div>
      )}

      {/* 区块列表（可拖拽） */}
      <Reorder.Group
        axis="y"
        values={layout.sections.slice().sort((a, b) => a.order - b.order)}
        onReorder={reorder}
        className="space-y-1"
      >
        {layout.sections.slice().sort((a, b) => a.order - b.order).map((sec) => {
          const meta = SPEC_SECTIONS.find((s) => s.id === sec.id);
          return (
            <Reorder.Item
              key={sec.id}
              value={sec}
              className={`flex items-center gap-2 px-2 py-1.5 border rounded-console bg-white cursor-grab active:cursor-grabbing ${
                sec.visible ? 'border-[#d3d1cb]' : 'border-[#e8e6e2] opacity-60'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5 text-[#8A9096] shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-[#121212] truncate">{meta?.label || sec.id}</div>
                {!compact && <div className="text-[9px] text-[#8A9096] truncate">{meta?.desc}</div>}
              </div>
              {layout.mode !== 'single' && (
                <button
                  type="button"
                  onClick={() => setSpan(sec.id, sec.span === 2 ? 1 : 2)}
                  className="px-1.5 py-0.5 text-[9px] border border-[#d3d1cb] rounded-console text-[#5b6168] cursor-pointer"
                  title="切换占列"
                >{sec.span === 2 ? '宽' : '窄'}</button>
              )}
              <button
                type="button"
                onClick={() => toggle(sec.id)}
                className="p-1 text-[#5b6168] hover:text-[#121212] cursor-pointer"
                title={sec.visible ? '隐藏此区块' : '显示此区块'}
              >
                {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </Reorder.Item>
          );
        })}
      </Reorder.Group>

      {/* 另存模板 */}
      {onSaveTemplate && (
        <div className="flex items-center gap-1.5 pt-1 border-t border-[#e2e2df]">
          <input
            value={templateName || ''}
            onChange={(e) => onTemplateNameChange?.(e.target.value)}
            placeholder="模板名称"
            className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-[#d3d1cb] rounded-console outline-none"
          />
          <button
            type="button"
            onClick={onSaveTemplate}
            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold bg-[#121212] text-white rounded-console cursor-pointer"
          >
            <Save className="w-3 h-3" />另存为模板
          </button>
        </div>
      )}
    </div>
  );
};
