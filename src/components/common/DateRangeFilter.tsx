/* ============================================================================
 * DateRangeFilter —— 通用时间区间筛选条 (2026-09-16，2026-11 母版换肤)
 * ----------------------------------------------------------------------------
 * 预设档（今日/昨日/近7天/近30天/本月）+ 自定义起止（datetime-local，精确到分钟）。
 * 视觉遵循 Industrial Precision Console 母版：rounded-console 微圆角三段式按钮、
 * 黑底激活 / 白底描边未激活、font-label-micro 微标签字阶、全令牌色。
 * 受控组件：value = DateFilterState，onChange 回传完整状态。
 * ============================================================================*/
import React from 'react';
import { CalendarDays, X } from 'lucide-react';
import {
  DateFilterState,
  DATE_RANGE_PRESETS,
  DateRangePreset
} from '../../utils/dateFilter';

interface DateRangeFilterProps {
  value: DateFilterState;
  onChange: (next: DateFilterState) => void;
  /** 紧凑模式（嵌在小标题行时使用） */
  compact?: boolean;
  className?: string;
}

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  value,
  onChange,
  compact = false,
  className = ''
}) => {
  const selectPreset = (preset: DateRangePreset) => {
    if (preset === 'custom') {
      // 切到自定义时若无数值，预填今日零点 ~ 现在，减少空白态
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      onChange({
        preset: 'custom',
        customStart: value.customStart || `${today}T00:00`,
        customEnd: value.customEnd || `${today}T${pad(now.getHours())}:${pad(now.getMinutes())}`
      });
      return;
    }
    onChange({ ...value, preset });
  };

  const controlHeight = compact ? 'h-6' : 'h-7';

  return (
    <div className={`flex items-center gap-space-sm flex-wrap ${className}`}>
      <span
        className="flex items-center gap-1 font-label-micro uppercase font-bold tracking-wider text-text-muted shrink-0"
        title="按日期/时间段筛选"
      >
        <CalendarDays className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">时间</span>
      </span>
      {DATE_RANGE_PRESETS.map((p) => {
        const isSelected = value.preset === p.value;
        return (
          <button
            key={p.value}
            type="button"
            onClick={() => selectPreset(p.value)}
            className={`${controlHeight} px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
              isSelected
                ? 'bg-dark-container text-white border-dark-container'
                : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg hover:text-text-prominent'
            }`}
          >
            {p.label}
          </button>
        );
      })}
      {value.preset === 'custom' && (
        <span className="flex items-center gap-1 shrink-0">
          <input
            type="datetime-local"
            value={value.customStart || ''}
            onChange={(e) => onChange({ ...value, customStart: e.target.value })}
            className={`${controlHeight} px-2 rounded-console border border-border-main bg-card-bg font-code-sm text-text-prominent cursor-pointer focus:outline-none focus:border-dark-container`}
            title="起始时间"
          />
          <span className="font-label-micro text-text-light-mono">至</span>
          <input
            type="datetime-local"
            value={value.customEnd || ''}
            onChange={(e) => onChange({ ...value, customEnd: e.target.value })}
            className={`${controlHeight} px-2 rounded-console border border-border-main bg-card-bg font-code-sm text-text-prominent cursor-pointer focus:outline-none focus:border-dark-container`}
            title="结束时间"
          />
          {(value.customStart || value.customEnd) && (
            <button
              type="button"
              onClick={() => onChange({ preset: 'all', customStart: undefined, customEnd: undefined })}
              className={`${controlHeight} w-6 rounded-console flex items-center justify-center text-text-muted hover:text-text-prominent hover:bg-page-bg cursor-pointer shrink-0 transition-colors`}
              title="清空自定义时间"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </span>
      )}
    </div>
  );
};
