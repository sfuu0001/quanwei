/**
 * DishDescription —— 菜品简介富文本渲染（2026-12-01）
 * 把 descriptionSegments 渲染为 React 节点：普通文字 / 彩色文字标签 / 矩形标签。
 * 安全：所有内容走 React 文本节点 + style，绝不用 innerHTML（商家输入不可信）。
 * 兼容：无 segments 时回退 description 纯文本。
 */
import React from 'react';
import type { DescriptionSegment } from '../../types';

interface Props {
  description: string;
  segments?: DescriptionSegment[];
  /** 列表卡片用：整体单行截断；详情/规格页不传 */
  clampOneLine?: boolean;
  className?: string;
}

/** 供后台/搜索拼接纯文本用 */
export function segmentsToPlainText(segments?: DescriptionSegment[]): string {
  if (!Array.isArray(segments)) return '';
  return segments.map((s) => s.text || '').join('');
}

export const DishDescription: React.FC<Props> = ({ description, segments, clampOneLine = false, className = '' }) => {
  if (!Array.isArray(segments) || segments.length === 0) {
    return <span className={className}>{description}</span>;
  }

  const nodes = segments.map((seg, i) => {
    const key = seg.id || `${seg.type}-${i}`;
    const text = seg.text || '';
    if (seg.type === 'inlineTag') {
      return (
        <span
          key={key}
          style={{ color: seg.color || '#c2410c', fontWeight: 600 }}
        >
          {text}
        </span>
      );
    }
    if (seg.type === 'rectTag') {
      return (
        <span
          key={key}
          className="inline-flex items-center px-1 py-[1px] mx-[2px] rounded-[2px] text-[0.92em] font-bold leading-tight align-baseline whitespace-nowrap"
          style={{
            color: seg.color || '#ffffff',
            backgroundColor: seg.bgColor || '#121212',
            border: seg.borderColor ? `1px solid ${seg.borderColor}` : undefined
          }}
        >
          {text}
        </span>
      );
    }
    return (
      <span key={key} style={seg.color ? { color: seg.color } : undefined}>
        {text}
      </span>
    );
  });

  return (
    <span className={`${clampOneLine ? 'block truncate' : ''} ${className}`}>
      {nodes}
    </span>
  );
};
