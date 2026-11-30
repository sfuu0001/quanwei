/**
 * DishDescriptionEditor —— 商家后台「菜品简介」富文本编辑器（2026-12-01）
 * 支持三类片段、不限个数：text 普通文字 / inlineTag 彩色文字标签 / rectTag 矩形标签
 * 颜色：预设色板一键选 + type=color 拾色器任意 hex（文字色/底色/边框色）
 */
import React, { useMemo } from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown, Type, Highlighter, Square } from 'lucide-react';
import type { DescriptionSegment } from '../../types';
import { segmentsToPlainText } from '../customer/DishDescription';

interface Props {
  value: DescriptionSegment[];
  onChange: (next: DescriptionSegment[]) => void;
}

/** 预设色板：文字色 + 矩形底色一套配好，点一下即成 */
const PRESETS: Array<{ name: string; color: string; bgColor: string; borderColor: string }> = [
  { name: '黑金', color: '#E8C36A', bgColor: '#121212', borderColor: '#3a3226' },
  { name: '炭红', color: '#ffffff', bgColor: '#c2410c', borderColor: '#9a3412' },
  { name: '松绿', color: '#ffffff', bgColor: '#047857', borderColor: '#065f46' },
  { name: '琥珀', color: '#7a4200', bgColor: '#fdf6e3', borderColor: '#ecd9a8' },
  { name: '靛蓝', color: '#ffffff', bgColor: '#1d4ed8', borderColor: '#1e40af' },
  { name: '玫粉', color: '#ffffff', bgColor: '#be185d', borderColor: '#9d174d' },
  { name: '石墨', color: '#374151', bgColor: '#f3f4f6', borderColor: '#d1d5db' }
];

const TYPES: Array<{ id: DescriptionSegment['type']; label: string; icon: React.ReactNode }> = [
  { id: 'text', label: '文字', icon: <Type className="w-3 h-3" /> },
  { id: 'inlineTag', label: '彩字标签', icon: <Highlighter className="w-3 h-3" /> },
  { id: 'rectTag', label: '矩形标签', icon: <Square className="w-3 h-3" /> }
];

function newSegment(type: DescriptionSegment['type']): DescriptionSegment {
  const preset = type === 'rectTag' ? PRESETS[1] : PRESETS[3];
  return {
    id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    text: type === 'text' ? '' : '标签文字',
    color: preset.color,
    ...(type === 'rectTag' ? { bgColor: preset.bgColor, borderColor: preset.borderColor } : {})
  };
}

export const DishDescriptionEditor: React.FC<Props> = ({ value, onChange }) => {
  const segments = useMemo(() => (Array.isArray(value) ? value : []), [value]);
  const plainText = segmentsToPlainText(segments);

  const patch = (i: number, p: Partial<DescriptionSegment>) => {
    onChange(segments.map((s, idx) => (idx === i ? { ...s, ...p } : s)));
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= segments.length) return;
    const next = segments.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const remove = (i: number) => onChange(segments.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-2 border border-border-main rounded-console p-2 bg-page-bg">
      <div className="flex items-center justify-between">
        <span className="font-label-micro font-normal text-text-muted">
          简介片段（{segments.length} 段 · 不限个数）
        </span>
        <span className="font-label-micro text-text-muted">拼合纯文本：{plainText.slice(0, 24) || '（空）'}</span>
      </div>

      {segments.length === 0 && (
        <div className="text-xs text-text-muted py-1">暂无片段，点下方按钮添加。未添加时沿用原简介纯文本。</div>
      )}

      {segments.map((seg, i) => (
        <div key={seg.id || i} className="rounded-console border border-border-main bg-card-bg p-2 space-y-1.5">
          {/* 类型 + 排序 + 删除 */}
          <div className="flex items-center gap-1 flex-wrap">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => patch(i, {
                  type: t.id,
                  color: t.id === 'text' ? undefined : (seg.color || PRESETS[3].color),
                  bgColor: t.id === 'rectTag' ? (seg.bgColor || PRESETS[1].bgColor) : undefined,
                  borderColor: t.id === 'rectTag' ? (seg.borderColor || PRESETS[1].borderColor) : undefined
                })}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-console border text-[10px] cursor-pointer ${
                  seg.type === t.id
                    ? 'bg-dark-container text-white border-dark-container'
                    : 'bg-card-bg text-text-secondary border-border-main'
                }`}
              >
                {t.icon}{t.label}
              </button>
            ))}
            <div className="flex-1" />
            <button type="button" title="上移" onClick={() => move(i, -1)} className="p-1 cursor-pointer text-text-muted hover:text-text-prominent"><ChevronUp className="w-3.5 h-3.5" /></button>
            <button type="button" title="下移" onClick={() => move(i, 1)} className="p-1 cursor-pointer text-text-muted hover:text-text-prominent"><ChevronDown className="w-3.5 h-3.5" /></button>
            <button type="button" title="删除" onClick={() => remove(i)} className="p-1 cursor-pointer text-signal-critical-strong"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>

          {/* 文字 */}
          <input
            value={seg.text}
            onChange={(e) => patch(i, { text: e.target.value })}
            placeholder="输入文字，如：牛骨高汤慢炖 4 小时"
            className="w-full px-2 py-1 text-xs bg-card-bg border border-border-main rounded-console text-text-prominent outline-none"
          />

          {/* 预设色板 */}
          {seg.type !== 'text' && (
            <div className="flex items-center gap-1 flex-wrap">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  onClick={() => patch(i, seg.type === 'rectTag'
                    ? { color: p.color, bgColor: p.bgColor, borderColor: p.borderColor }
                    : { color: p.color })}
                  className="w-5 h-5 rounded-console border border-border-main cursor-pointer"
                  style={{ background: seg.type === 'rectTag' ? p.bgColor : p.color }}
                />
              ))}
            </div>
          )}

          {/* 自定义拾色器 */}
          <div className="flex items-center gap-2 flex-wrap text-[10px] text-text-muted">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              文字色 <input type="color" value={seg.color || '#7a4200'} onChange={(e) => patch(i, { color: e.target.value })} className="w-6 h-6 cursor-pointer" />
            </label>
            {seg.type === 'rectTag' && (
              <>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  底色 <input type="color" value={seg.bgColor || '#121212'} onChange={(e) => patch(i, { bgColor: e.target.value })} className="w-6 h-6 cursor-pointer" />
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  边框 <input type="color" value={seg.borderColor || '#3a3226'} onChange={(e) => patch(i, { borderColor: e.target.value })} className="w-6 h-6 cursor-pointer" />
                </label>
              </>
            )}
            {/* 实时预览 */}
            <span className="ml-auto px-1.5 py-0.5 rounded-[2px] text-[11px] font-bold"
              style={{
                color: seg.color || 'inherit',
                backgroundColor: seg.type === 'rectTag' ? (seg.bgColor || '#121212') : 'transparent',
                border: seg.type === 'rectTag' && seg.borderColor ? `1px solid ${seg.borderColor}` : undefined
              }}>
              {seg.text || '预览'}
            </span>
          </div>
        </div>
      ))}

      {/* 添加按钮 */}
      <div className="flex gap-1">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange([...segments, newSegment(t.id)])}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-console border border-border-main bg-card-bg text-xs text-text-prominent cursor-pointer hover:bg-page-bg"
          >
            <Plus className="w-3 h-3" />{t.icon}添加{t.label}
          </button>
        ))}
      </div>
    </div>
  );
};
