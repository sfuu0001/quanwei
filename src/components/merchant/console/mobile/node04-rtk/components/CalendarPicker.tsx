import React, { useState, useMemo } from 'react';
import { sound } from '../utils/audio';
import { DateFilterPreset } from '../types';

interface CalendarPickerProps {
  selectedDate: string; // 'YYYY-MM-DD'
  onSelectDate: (date: string, preset: DateFilterPreset) => void;
  activeDatesWithOrders?: string[]; // list of dates that have order records, e.g. ['2026-10-02', '2026-10-01', '2026-09-30']
  currentPreset?: DateFilterPreset;
  onClose?: () => void;
  className?: string;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export const CalendarPicker: React.FC<CalendarPickerProps> = ({
  selectedDate,
  onSelectDate,
  activeDatesWithOrders = ['2026-10-02', '2026-10-01', '2026-09-30'],
  currentPreset = 'custom',
  onClose,
  className = '',
}) => {
  // Parse currently selected date
  const parsedDate = useMemo(() => {
    const parts = (selectedDate || '2026-10-02').split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return { year: parts[0], month: parts[1] - 1, day: parts[2] };
    }
    return { year: 2026, month: 9, day: 2 }; // Default: 2026-10-02 (0-indexed month 9 is Oct)
  }, [selectedDate]);

  // Calendar viewed year & month (can be navigated independently of selected date)
  const [viewYear, setViewYear] = useState<number>(parsedDate.year);
  const [viewMonth, setViewMonth] = useState<number>(parsedDate.month); // 0-11

  // Keep viewed month synced when selected date prop changes from outside
  React.useEffect(() => {
    setViewYear(parsedDate.year);
    setViewMonth(parsedDate.month);
  }, [parsedDate.year, parsedDate.month]);

  // Helpers
  const formatYMD = (year: number, monthIndex: number, day: number): string => {
    const m = String(monthIndex + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${year}-${m}-${d}`;
  };

  const isToday = (year: number, monthIndex: number, day: number): boolean => {
    return year === 2026 && monthIndex === 9 && day === 2; // Fixed app anchor date: 2026-10-02
  };

  const isSelected = (year: number, monthIndex: number, day: number): boolean => {
    const target = formatYMD(year, monthIndex, day);
    return selectedDate === target;
  };

  const hasOrders = (year: number, monthIndex: number, day: number): boolean => {
    const target = formatYMD(year, monthIndex, day);
    return activeDatesWithOrders.includes(target);
  };

  // Navigate months
  const handlePrevMonth = () => {
    sound.playTick();
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    sound.playTick();
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleResetToCurrentMonth = () => {
    sound.playTick();
    setViewYear(2026);
    setViewMonth(9); // Oct 2026
  };

  // Calendar grid calculation
  const calendarCells = useMemo(() => {
    // 1st day of month
    const firstDay = new Date(viewYear, viewMonth, 1);
    const dayOfWeek = firstDay.getDay(); // 0 is Sunday, 1 is Monday
    // Chinese/ISO week starts on Monday:
    const leadingOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

    // Total days in current month
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    // Total days in previous month
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      year: number;
      month: number;
      day: number;
      isCurrentMonth: boolean;
      dateStr: string;
    }> = [];

    // Leading days from previous month
    for (let i = leadingOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        year: prevYear,
        month: prevMonth,
        day: d,
        isCurrentMonth: false,
        dateStr: formatYMD(prevYear, prevMonth, d),
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day: d,
        isCurrentMonth: true,
        dateStr: formatYMD(viewYear, viewMonth, d),
      });
    }

    // Trailing days to fill the complete grid (multiple of 7, 35 or 42 cells)
    const totalSlots = cells.length <= 35 ? 35 : 42;
    const trailingCount = totalSlots - cells.length;
    for (let d = 1; d <= trailingCount; d++) {
      const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        year: nextYear,
        month: nextMonth,
        day: d,
        isCurrentMonth: false,
        dateStr: formatYMD(nextYear, nextMonth, d),
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handleSelectDay = (cell: { year: number; month: number; day: number; dateStr: string }) => {
    sound.playTick();
    // If user clicked a day in another month, switch to that month
    if (cell.month !== viewMonth) {
      setViewYear(cell.year);
      setViewMonth(cell.month);
    }
    let preset: DateFilterPreset = 'custom';
    if (cell.dateStr === '2026-10-02') preset = 'today';
    else if (cell.dateStr === '2026-10-01') preset = 'yesterday';
    else if (cell.dateStr === '2026-09-30') preset = 'before-yesterday';

    onSelectDate(cell.dateStr, preset);
  };

  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-[10px] border border-[#cbd5e1] dark:border-slate-700/80 shadow-md p-3 flex flex-col gap-2.5 select-none w-full animate-in fade-in zoom-in-98 duration-150 transition-colors ${className}`}
    >
      {/* 1. Header: Month / Year Nav & Quick Return */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-bold font-['Space_Grotesk'] text-[#0f172a] dark:text-slate-100 tracking-tight">
            {viewYear}年 {viewMonth + 1}月
          </span>
          {viewYear === 2026 && viewMonth === 9 ? (
            <span className="px-1.5 py-0.2 rounded-full bg-[#e0f2fe] dark:bg-[#006494]/30 text-[#006494] dark:text-[#38bdf8] text-[9px] tabular-nums font-bold">
              当期月份
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResetToCurrentMonth}
              className="text-[9.5px] text-[#006494] dark:text-[#38bdf8] hover:underline cursor-pointer flex items-center gap-0.5"
              title="回到 2026年10月"
            >
              <span className="material-symbols-outlined text-[11px]">my_location</span>
              <span>回当月</span>
            </button>
          )}
        </div>

        {/* Prev / Next Month Arrow Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="w-6 h-6 rounded-[4px] bg-[#f1f5f9] dark:bg-slate-800 hover:bg-[#e2e8f0] dark:hover:bg-slate-700 text-[#334155] dark:text-slate-200 flex items-center justify-center transition-colors active:scale-90 cursor-pointer"
            title="上一月"
          >
            <span className="material-symbols-outlined text-[15px]">chevron_left</span>
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="w-6 h-6 rounded-[4px] bg-[#f1f5f9] dark:bg-slate-800 hover:bg-[#e2e8f0] dark:hover:bg-slate-700 text-[#334155] dark:text-slate-200 flex items-center justify-center transition-colors active:scale-90 cursor-pointer"
            title="下一月"
          >
            <span className="material-symbols-outlined text-[15px]">chevron_right</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 ml-1 rounded-[4px] hover:bg-[#f1f5f9] dark:hover:bg-slate-800 text-[#64748b] dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-slate-100 flex items-center justify-center transition-colors active:scale-90 cursor-pointer"
              title="收起日历"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Weekdays Header */}
      <div className="grid grid-cols-7 gap-1 text-center border-b border-[#f1f5f9] dark:border-slate-800 pb-1">
        {WEEKDAYS.map((w, idx) => (
          <div
            key={w}
            className={`text-[10px] font-bold ${
              idx >= 5 ? 'text-[#006494] dark:text-[#38bdf8]' : 'text-[#64748b] dark:text-slate-400'
            }`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* 3. Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell) => {
          const selected = isSelected(cell.year, cell.month, cell.day);
          const today = isToday(cell.year, cell.month, cell.day);
          const withOrders = hasOrders(cell.year, cell.month, cell.day);

          return (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() => handleSelectDay(cell)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-[6px] text-[11px] font-['Space_Grotesk'] font-medium transition-all duration-120 cursor-pointer active:scale-90 ${
                selected
                  ? 'bg-[#006494] text-white font-bold shadow-xs scale-102 ring-2 ring-[#006494]/30'
                  : cell.isCurrentMonth
                  ? today
                    ? 'border-2 border-[#006494] dark:border-[#38bdf8] text-[#006494] dark:text-[#38bdf8] font-bold bg-[#f0f9ff] dark:bg-[#006494]/20'
                    : 'text-[#1e293b] dark:text-slate-200 hover:bg-[#f1f5f9] dark:hover:bg-slate-800 hover:text-[#006494] dark:hover:text-[#38bdf8]'
                  : 'text-[#94a3b8] dark:text-slate-600 hover:bg-[#f8fafc] dark:hover:bg-slate-800/50 opacity-60'
              }`}
            >
              <span>{cell.day}</span>

              {/* Dots / Indicators */}
              <div className="flex items-center gap-0.5 mt-0.5 h-1">
                {today && !selected && (
                  <span className="w-1 h-1 rounded-full bg-[#006494] dark:bg-[#38bdf8]" title="今日" />
                )}
                {withOrders && (
                  <span
                    className={`w-1 h-1 rounded-full ${
                      selected ? 'bg-emerald-300' : 'bg-emerald-500'
                    }`}
                    title="此日包含工单记录"
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* 4. Bottom Quick Selectors & Legend */}
      <div className="flex items-center justify-between pt-1.5 border-t border-[#f1f5f9] dark:border-slate-800 text-[10px]">
        {/* Order Dots Legend */}
        <div className="flex items-center gap-2 text-[#64748b] dark:text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>有工单</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#006494] dark:bg-[#38bdf8]"></span>
            <span>今日</span>
          </span>
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onSelectDate('2026-10-02', 'today');
              setViewYear(2026);
              setViewMonth(9);
            }}
            className="px-1.5 py-0.5 rounded-[4px] bg-[#f0f9ff] dark:bg-[#006494]/25 text-[#006494] dark:text-[#38bdf8] hover:bg-[#e0f2fe] dark:hover:bg-[#006494]/40 font-semibold transition-colors cursor-pointer"
          >
            回今天
          </button>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onClose();
              }}
              className="px-1.5 py-0.5 rounded-[4px] bg-[#f1f5f9] dark:bg-slate-800 text-[#475569] dark:text-slate-300 hover:bg-[#e2e8f0] dark:hover:bg-slate-700 font-medium transition-colors cursor-pointer"
            >
              确定
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
