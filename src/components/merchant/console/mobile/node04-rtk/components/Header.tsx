import React, { useState, useRef, useEffect } from 'react';
import { DateFilterPreset } from '../types';
import { sound } from '../utils/audio';
import { CalendarPicker } from './CalendarPicker';
import { CashRegisterTicker } from './ui/CashRegisterTicker';

interface HeaderProps {
  alertCount: number;
  totalRevenue: number;
  totalOrdersCount: number;
  avgPrepTime?: string;
  selectedDateLabel?: string;
  selectedDate: string;
  datePreset: DateFilterPreset;
  onSelectDate: (date: string, preset: DateFilterPreset) => void;
  onOpenAlerts: () => void;
  onOpenStaff: () => void;
  onOpenNodeStatus: () => void;
  onTriggerNewOrder?: () => void;
  onOpenPickupVerify?: () => void;
  onBatchPrint?: () => void;
  onToggleVoice?: (enabled: boolean) => void;
  onOpenAuditLog?: () => void;
  onBack?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  alertCount,
  totalRevenue,
  totalOrdersCount,
  avgPrepTime = '4.8m',
  selectedDateLabel = '今日 10/02',
  selectedDate,
  datePreset,
  onSelectDate,
  onOpenAlerts,
  onOpenStaff,
  onOpenNodeStatus,
  onTriggerNewOrder,
  onOpenPickupVerify,
  onBatchPrint,
  onToggleVoice,
  onOpenAuditLog,
  onBack,
}) => {
  // 日期筛选弹层状态
  const [isDateOpen, setIsDateOpen] = useState(false);
  const dateDropdownRef = useRef<HTMLDivElement>(null);

  // 中枢快捷操作抽屉/菜单状态
  const [isHubOpen, setIsHubOpen] = useState(false);
  const hubDropdownRef = useRef<HTMLDivElement>(null);

  // 日历是否在日期浮层中展开
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(false);

  // 浅色 / 深色视觉主题
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      document.documentElement.classList.contains('dark') ||
      document.documentElement.getAttribute('data-theme') === 'dark'
    );
  });

  const [autoAccept, setAutoAccept] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('obsidian_merchant_auto_accept') === 'true';
    } catch {
      return false; // 默认关闭，需商家显式开启
    }
  });
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('obsidian_merchant_voice_broadcast');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // 点击外部收起弹层
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (dateDropdownRef.current && !dateDropdownRef.current.contains(e.target as Node)) {
        setIsDateOpen(false);
      }
      if (hubDropdownRef.current && !hubDropdownRef.current.contains(e.target as Node)) {
        setIsHubOpen(false);
      }
    };
    if (isDateOpen || isHubOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('touchstart', handleClickOutside);
      };
    }
  }, [isDateOpen, isHubOpen]);

  const handleToggleTheme = () => {
    sound.playTick();
    const nextDark = !isDarkMode;
    setIsDarkMode(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('theme', 'light');
    }
  };

  const handleToggleAutoAccept = () => {
    const next = !autoAccept;
    setAutoAccept(next);
    try {
      localStorage.setItem('obsidian_merchant_auto_accept', String(next));
    } catch {}
    if (next) {
      onTriggerNewOrder?.();
    }
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    try {
      localStorage.setItem('obsidian_merchant_voice_broadcast', String(next));
    } catch {}
    onToggleVoice?.(next);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && next) {
      try {
        const u = new SpeechSynthesisUtterance('黑曜石餐车语音播报已开启');
        u.lang = 'zh-CN';
        window.speechSynthesis.speak(u);
      } catch {}
    }
  };

  const presets = [
    { key: 'today' as DateFilterPreset, label: '今日', date: '2026-10-02' },
    { key: 'yesterday' as DateFilterPreset, label: '昨日', date: '2026-10-01' },
    { key: 'before-yesterday' as DateFilterPreset, label: '前日', date: '2026-09-30' },
    { key: 'last7' as DateFilterPreset, label: '近7天', date: 'last7' },
    { key: 'all' as DateFilterPreset, label: '全量', date: 'all' },
  ];

  const handlePresetClick = (date: string, preset: DateFilterPreset) => {
    sound.playTick();
    onSelectDate(date, preset);
  };

  const getDayOfWeek = (dateStr: string) => {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      return days[d.getDay()] || '';
    } catch {
      return '';
    }
  };

  const handleStepDay = (step: number) => {
    sound.playTick();
    let baseDate = selectedDate;
    if (datePreset === 'all' || datePreset === 'last7') {
      baseDate = '2026-10-02';
    }
    const d = new Date(baseDate + 'T00:00:00');
    if (!isNaN(d.getTime())) {
      d.setDate(d.getDate() + step);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const nextDateStr = `${yyyy}-${mm}-${dd}`;
      if (nextDateStr === '2026-10-02') {
        onSelectDate('2026-10-02', 'today');
      } else if (nextDateStr === '2026-10-01') {
        onSelectDate('2026-10-01', 'yesterday');
      } else if (nextDateStr === '2026-09-30') {
        onSelectDate('2026-09-30', 'before-yesterday');
      } else {
        onSelectDate(nextDateStr, 'custom');
      }
    }
  };

  return (
    <header className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 h-12 bg-white/85 dark:bg-[#111827]/85 backdrop-blur-xl border-b border-[#E2E2DF]/80 dark:border-[#37352F]/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-colors px-3 flex items-center justify-between">
      {/* 1. 左侧：圆形返回按钮 */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            sound.playTick();
            if (onBack) {
              onBack();
            } else {
              onOpenNodeStatus();
            }
          }}
          className="w-8 h-8 rounded-full flex items-center justify-center bg-[#FCFCFB] dark:bg-[#37352F]/80 hover:bg-[#F6F6F4] dark:hover:bg-[#5A5854]/80 active:scale-95 transition-all cursor-pointer border border-[#E2E2DF]/80 dark:border-[#5A5854]/80 shadow-2xs text-[#5A5854] dark:text-[#E2E2DF]"
          title="返回"
          aria-label="返回"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">
            arrow_back
          </span>
        </button>
      </div>

      {/* 2. 居中：精简日期与流水集成胶囊 */}
      <div className="relative shrink-0" ref={dateDropdownRef}>
        <button
          type="button"
          onClick={() => {
            sound.playTick();
            setIsDateOpen((prev) => !prev);
            setIsHubOpen(false);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[11.5px] font-medium transition-all duration-150 cursor-pointer border ${
            isDateOpen
              ? 'bg-[#eef3fa]/90 dark:bg-[#0e2847]/50 text-[#174578] dark:text-[#adc4dd] border-[#adc4dd] dark:border-[#174578] shadow-xs'
              : 'bg-[#FCFCFB] dark:bg-[#37352F]/60 hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] text-[#5A5854] dark:text-[#E2E2DF] border-[#E2E2DF]/80 dark:border-[#5A5854]/80 shadow-2xs'
          }`}
          title="点击筛选日期或查看流水统计"
        >
          <span className="font-medium whitespace-nowrap text-[#71767B] dark:text-[#D3D1CB] leading-none">
            <CashRegisterTicker value={selectedDateLabel} />
          </span>
          <span className="text-[#D3D1CB] dark:text-[#71767B] font-light text-[11px] leading-none">·</span>
          <span className="font-['Space_Grotesk'] font-bold text-[#2b593f] dark:text-[#7fae76] tracking-tight leading-none">
            <CashRegisterTicker value={`¥${Math.round(totalRevenue).toLocaleString('zh-CN')}`} />
          </span>
          <span
            className={`material-symbols-outlined text-[14px] text-[#8a9096] dark:text-[#8A9096] transition-transform duration-200 leading-none ${
              isDateOpen ? 'rotate-180 text-[#1a4d88] dark:text-[#7f9fc4]' : ''
            }`}
          >
            expand_more
          </span>
        </button>

        {/* 日期选择精致浮层 (Date & Revenue Popover) */}
        {isDateOpen && (
          <div
            className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 w-[320px] bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xl rounded-xl shadow-xl border border-[#E2E2DF] dark:border-[#37352F] p-3 flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-150 text-[#37352F] dark:text-[#E2E2DF]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶栏：标题与返回今日 */}
            <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4] dark:border-[#37352F]/80">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#5A5854] dark:text-[#E2E2DF]">
                <span className="material-symbols-outlined text-[15px] text-[#1a4d88] dark:text-[#7f9fc4]">
                  calendar_today
                </span>
                <span>档期检索与数据复盘</span>
              </div>
              {datePreset !== 'today' && (
                <button
                  type="button"
                  onClick={() => handlePresetClick('2026-10-02', 'today')}
                  className="text-[11px] text-[#1a4d88] dark:text-[#7f9fc4] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[12px]">replay</span>
                  <span>回今日</span>
                </button>
              )}
            </div>

            {/* 档期快捷预设 */}
            <div className="flex items-center gap-1 p-0.5 bg-[#F6F6F4] dark:bg-[#37352F]/70 rounded-lg">
              {presets.map((p) => {
                const isSelected = datePreset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => handlePresetClick(p.date, p.key)}
                    className={`flex-1 py-1 text-[11px] font-medium rounded-md transition-all text-center cursor-pointer ${
                      isSelected
                        ? 'bg-white dark:bg-[#5A5854] text-[#174578] dark:text-[#adc4dd] font-semibold shadow-xs'
                        : 'text-[#71767B] dark:text-[#8a9096] hover:text-[#111827] dark:hover:text-[#E2E2DF]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* 日期微步进切换器 */}
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#FCFCFB] dark:bg-[#37352F]/40 border border-[#E2E2DF]/60 dark:border-[#5A5854]/60 text-[11.5px]">
              <button
                type="button"
                onClick={() => handleStepDay(-1)}
                className="flex items-center gap-0.5 px-2 py-0.5 rounded text-[#71767B] dark:text-[#D3D1CB] hover:bg-[#E2E2DF]/60 dark:hover:bg-[#5A5854]/60 font-medium transition-colors active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_left</span>
                <span>前一天</span>
              </button>

              <div className="flex items-center gap-1 tabular-nums font-semibold text-[#37352F] dark:text-[#F6F6F4]">
                <span>{selectedDate}</span>
                <span className="text-[10px] text-[#8a9096] font-normal">
                  ({getDayOfWeek(selectedDate)})
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleStepDay(1)}
                className="flex items-center gap-0.5 px-2 py-0.5 rounded text-[#71767B] dark:text-[#D3D1CB] hover:bg-[#E2E2DF]/60 dark:hover:bg-[#5A5854]/60 font-medium transition-colors active:scale-95 cursor-pointer"
              >
                <span>后一天</span>
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              </button>
            </div>

            {/* 可展开交互日历 */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setIsCalendarExpanded((prev) => !prev);
                }}
                className="flex items-center justify-between text-[11px] text-[#8A9096] dark:text-[#8a9096] hover:text-[#1a4d88] dark:hover:text-[#7f9fc4] px-1 py-0.5 cursor-pointer"
              >
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                  <span>{isCalendarExpanded ? '收起完整日历' : '展开月历视图选择任意日期'}</span>
                </span>
                <span className="material-symbols-outlined text-[14px]">
                  {isCalendarExpanded ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {isCalendarExpanded && (
                <div className="pt-1">
                  <CalendarPicker
                    selectedDate={selectedDate}
                    onSelectDate={(newDate, preset) => {
                      onSelectDate(newDate, preset);
                    }}
                    onClose={() => setIsCalendarExpanded(false)}
                    activeDatesWithOrders={['2026-10-02', '2026-10-01', '2026-09-30']}
                    currentPreset={datePreset}
                  />
                </div>
              )}
            </div>

            {/* 档期指标数据概览 */}
            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#F6F6F4] dark:border-[#37352F]/80 text-center">
              <div className="bg-[#FCFCFB] dark:bg-[#37352F]/40 p-1.5 rounded-lg">
                <span className="text-[9.5px] text-[#8a9096] block">流水营收</span>
                <span className="font-['Space_Grotesk'] text-[13px] font-bold text-[#2b593f] dark:text-[#7fae76]">
                  <CashRegisterTicker value={`¥${Math.round(totalRevenue)}`} />
                </span>
              </div>
              <div className="bg-[#FCFCFB] dark:bg-[#37352F]/40 p-1.5 rounded-lg">
                <span className="text-[9.5px] text-[#8a9096] block">总单量</span>
                <span className="font-['Space_Grotesk'] text-[13px] font-bold text-[#37352F] dark:text-[#F6F6F4]">
                  <CashRegisterTicker value={totalOrdersCount} />
                  <span className="text-[9.5px] font-normal text-[#8a9096] ml-0.5">单</span>
                </span>
              </div>
              <div className="bg-[#FCFCFB] dark:bg-[#37352F]/40 p-1.5 rounded-lg">
                <span className="text-[9.5px] text-[#8a9096] block">平均出餐</span>
                <span className="font-['Space_Grotesk'] text-[13px] font-bold text-[#1a4d88] dark:text-[#7f9fc4]">
                  <CashRegisterTicker value={avgPrepTime} />
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. 右侧：直接告警指示器 + 中枢快捷动作菜单 */}
      <div className="flex items-center gap-1 shrink-0">
        {/* 告警快捷入口：若有告警则呈现带脉冲的高亮小铃铛 */}
        {alertCount > 0 ? (
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onOpenAlerts();
            }}
            className="relative flex items-center justify-center w-8 h-8 rounded-lg bg-[#fdf0ef] dark:bg-[#570c0a]/40 text-[#a01616] dark:text-[#d4736d] border border-[#f0c9c6]/80 dark:border-[#66100d]/60 active:scale-95 transition-transform cursor-pointer"
            title={`${alertCount} 笔系统告警待处置`}
          >
            <span className="material-symbols-outlined text-[17px] animate-pulse">warning</span>
            <span className="absolute -top-1 -right-1 px-1 min-w-[15px] h-[15px] rounded-full bg-[#a01616] text-white text-[9px] tabular-nums font-bold flex items-center justify-center shadow-xs">
              <CashRegisterTicker value={alertCount} />
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onOpenAlerts();
            }}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-[#8a9096] hover:text-[#71767B] dark:hover:text-[#D3D1CB] hover:bg-[#F6F6F4]/80 dark:hover:bg-[#37352F]/60 transition-colors cursor-pointer"
            title="系统状态正常，暂无未结告警"
          >
            <span className="material-symbols-outlined text-[17px]">notifications_none</span>
          </button>
        )}

        {/* 中枢快捷功能菜单 (Hub Action Menu) */}
        <div className="relative" ref={hubDropdownRef}>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setIsHubOpen((prev) => !prev);
              setIsDateOpen(false);
            }}
            className={`flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 cursor-pointer ${
              isHubOpen
                ? 'bg-[#dbe6f5] dark:bg-[#0e2847]/60 text-[#174578] dark:text-[#adc4dd] ring-1 ring-[#adc4dd] dark:ring-[#174578]'
                : 'text-[#71767B] dark:text-[#D3D1CB] hover:bg-[#F6F6F4]/80 dark:hover:bg-[#37352F]/60'
            }`}
            title="展开中枢调度与系统设置"
          >
            <span className="material-symbols-outlined text-[19px]">tune</span>
          </button>

          {/* 中枢下拉面板 */}
          {isHubOpen && (
            <div
              className="absolute top-full right-0 mt-2 z-50 w-56 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xl rounded-xl shadow-xl border border-[#E2E2DF] dark:border-[#37352F] p-2 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150 text-[#37352F] dark:text-[#E2E2DF]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 标题 */}
              <div className="px-2 py-1 text-[11px] font-semibold text-[#8a9096] dark:text-[#8A9096] border-b border-[#F6F6F4] dark:border-[#37352F]/80 flex items-center justify-between">
                <span>中枢快捷操作</span>
                <span className="tabular-nums text-[#1a4d88] dark:text-[#7f9fc4] text-[10px]">CAN-04</span>
              </div>

              {/* 1. 自动接单切换 */}
              <button
                type="button"
                onClick={handleToggleAutoAccept}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    playlist_add_check
                  </span>
                  <span>接单模式</span>
                </div>
                <span
                  className={`text-[10px] tabular-nums px-1.5 py-0.5 rounded font-semibold ${
                    autoAccept
                      ? 'bg-[#edf3ec] dark:bg-[#16301f]/50 text-[#244c35] dark:text-[#a3c79a]'
                      : 'bg-[#F6F6F4] dark:bg-[#37352F] text-[#8A9096]'
                  }`}
                >
                  {autoAccept ? '自动接单' : '手动接单'}
                </span>
              </button>

              {/* 2. 语音播报开关 */}
              <button
                type="button"
                onClick={handleToggleVoice}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    volume_up
                  </span>
                  <span>语音播报</span>
                </div>
                <span
                  className={`text-[10px] tabular-nums px-1.5 py-0.5 rounded font-semibold ${
                    voiceEnabled
                      ? 'bg-[#eef3fa] dark:bg-[#0e2847]/50 text-[#174578] dark:text-[#adc4dd]'
                      : 'bg-[#F6F6F4] dark:bg-[#37352F] text-[#8A9096]'
                  }`}
                >
                  {voiceEnabled ? '开启' : '静音'}
                </span>
              </button>

              {/* 3. 扫码核销 */}
              <button
                type="button"
                onClick={() => {
                  setIsHubOpen(false);
                  onOpenPickupVerify?.();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    qr_code_scanner
                  </span>
                  <span>扫码核销</span>
                </div>
                <span className="text-[10px] text-[#8a9096]">提货码</span>
              </button>

              {/* 4. 批量打印 */}
              <button
                type="button"
                onClick={() => {
                  setIsHubOpen(false);
                  onBatchPrint?.();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    print
                  </span>
                  <span>批量打印</span>
                </div>
                <span className="text-[10px] text-[#8a9096]">全量工单</span>
              </button>

              <div className="my-0.5 border-t border-[#F6F6F4] dark:border-[#37352F]/80"></div>

              {/* 5. 车载遥测与CAN总线 (原收纳在顶部的遥测) */}
              <button
                type="button"
                onClick={() => {
                  setIsHubOpen(false);
                  onOpenNodeStatus();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    sensors
                  </span>
                  <span>车载遥测监控</span>
                </div>
                <span className="text-[10px] tabular-nums text-[#2b593f] dark:text-[#7fae76]">
                  正常
                </span>
              </button>

              {/* 6. 当班人员 */}
              <button
                type="button"
                onClick={() => {
                  setIsHubOpen(false);
                  onOpenStaff();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#8A9096]">
                    person
                  </span>
                  <span>当班调度 (阿豪)</span>
                </div>
                <span className="text-[10px] text-[#8a9096]">交班</span>
              </button>

              {/* 7. 全域审计留痕 */}
              <button
                type="button"
                onClick={() => {
                  setIsHubOpen(false);
                  onOpenAuditLog?.();
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88] dark:text-[#7f9fc4]">
                    verified_user
                  </span>
                  <span>全域审计留痕</span>
                </div>
                <span className="text-[10px] tabular-nums text-[#1a4d88] dark:text-[#7f9fc4] bg-[#eef3fa] dark:bg-[#0e2847]/50 px-1 rounded font-bold">
                  存根
                </span>
              </button>

              {/* 7. 主题切换 */}
              <button
                type="button"
                onClick={handleToggleTheme}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#F6F6F4] dark:hover:bg-[#37352F] transition-colors text-[12px] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#c26d00]">
                    {isDarkMode ? 'dark_mode' : 'light_mode'}
                  </span>
                  <span>界面主题</span>
                </div>
                <span className="text-[10px] text-[#8a9096]">
                  {isDarkMode ? '🌙 深色夜间' : '☀️ 浅色日间'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
