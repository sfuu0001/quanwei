import React, { useState } from 'react';
import {
  SlidersHorizontal,
  Bell,
  CalendarDays,
  Power,
  Volume2,
  VolumeX,
  QrCode,
  Printer,
  ChevronDown,
  ReceiptText,
  Radar,
  Landmark,
  CircleCheck
} from 'lucide-react';
import { DateRangeType } from './DesktopChannelFilterStrip';

export interface CommandStripFilters {
  statusFilter: string;
  searchQuery: string;
  isAcceptingOrders: boolean;
  isVoiceEnabled: boolean;
}

interface DesktopCommandStripProps {
  filters: CommandStripFilters;
  onUpdateFilters: (partial: Partial<CommandStripFilters>) => void;
  statusCounts: {
    all: number;
    pending: number;
    cooking: number;
    deliveryOrPickup: number;
    refund: number;
    completed: number;
  };
  onOpenScanner?: () => void;
  onBatchPrint?: () => void;
  /** 顶栏日期档期（可点胶囊展开筛选） */
  dateRange: DateRangeType;
  onChangeDateRange: (range: DateRangeType) => void;
  /** 今日营收（胶囊展示） */
  totalRevenue: number;
  /** 告警提示回调（替代手机版 toast） */
  onNotify?: (msg: string) => void;
}

/** 顶栏一级 4 页签：仅「工单总控」为真实视图，其余模块点击提示暂未开放 */
const PRIMARY_TABS = [
  { key: 'dispatch', label: '工单总控', icon: ReceiptText, active: true },
  { key: 'radar', label: '履约雷达', icon: Radar, active: false },
  { key: 'risk', label: '清分风控', icon: Landmark, active: false },
  { key: 'scan', label: '核销骑手', icon: QrCode, active: false }
];

/** 顶栏胶囊的日期档期预设（对齐手机版 Header 日期弹层） */
const DATE_OPTIONS: { key: DateRangeType; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: '7days', label: '近7天' },
  { key: '30days', label: '近30天' },
  { key: 'month', label: '本月' },
  { key: 'all', label: '全量' },
  { key: 'custom', label: '自定义' }
];

export const DesktopCommandStrip: React.FC<DesktopCommandStripProps> = ({
  filters,
  onUpdateFilters,
  statusCounts,
  onOpenScanner,
  onBatchPrint,
  dateRange,
  onChangeDateRange,
  totalRevenue,
  onNotify
}) => {
  // 顶栏两组弹层状态：日期档期 / 快捷动作
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [isQuickOpen, setIsQuickOpen] = useState(false);

  // 今日日期标签（对齐手机版「今日 11/13」格式）
  const now = new Date();
  const todayLabel = `${now.getMonth() + 1}/${now.getDate()}`;
  const currentRangeLabel = DATE_OPTIONS.find((o) => o.key === dateRange)?.label || '今日';

  // 告警计数 = 待接单 + 退单审核（驱动铃铛红点）
  const alertCount = statusCounts.pending + statusCounts.refund;

  // 当前选中的一级页签（桌面端固定为工单总控）
  const activeTab = PRIMARY_TABS.find((t) => t.active) || PRIMARY_TABS[0];

  return (
    <div className="bg-white border-b border-[#e8e8e4] px-4 pt-2.5 pb-2 flex flex-col gap-2 select-none font-sans animate-intro-down">
      {/* ==================== Row A：顶栏（今日胶囊 · 告警铃铛 · 快捷下拉） ==================== */}
      <div className="flex items-center justify-between gap-2">
        {/* 左侧：今日·日期+营收 胶囊（可点展开日期档期筛选） */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsDateOpen(!isDateOpen);
              setIsQuickOpen(false);
            }}
            className={`h-8 px-3 rounded-[6px] border flex items-center gap-1.5 text-[12px] transition-all duration-200 cursor-pointer shadow-sm ${
              isDateOpen
                ? 'bg-[#f0f9ff] border-[#3f4a5b] text-[#3f4a5b]'
                : 'bg-white border-[#e8e8e4] text-[#111827] hover:border-[#3f4a5b]/50 hover:bg-[#fcfcfb]'
            }`}
            title="点击筛选日期档期"
          >
            <CalendarDays className="w-3.5 h-3.5 text-[#3f4a5b] shrink-0" />
            <span className="font-bold whitespace-nowrap">{currentRangeLabel} {todayLabel}</span>
            <span className="text-[#dcdcd6] text-[11px]">·</span>
            <span className="tabular-nums font-bold text-[#2b593f] tabular-nums tracking-tight">
              ¥{Math.round(totalRevenue).toLocaleString('zh-CN')}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#6b6b63] transition-transform duration-200 ${isDateOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* 日期档期下拉浮层 */}
          {isDateOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsDateOpen(false)} />
              <div className="absolute top-full left-0 mt-1.5 w-52 bg-white rounded-[6px] border border-[#e8e8e4] shadow-lg p-1 z-40 animate-intro-down">
                <div className="text-[10px] font-bold text-[#6b6b63] px-2 py-1 border-b border-[#f0efea] flex items-center justify-between">
                  <span>档期检索与数据复盘</span>
                  <span className="tabular-nums text-[#3f4a5b]">DATE-DECK</span>
                </div>
                {DATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onChangeDateRange(opt.key);
                      setIsDateOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-[4px] text-left text-[11px] font-bold flex items-center justify-between hover:bg-[#fcfcfb] transition-colors cursor-pointer ${
                      dateRange === opt.key ? 'text-[#3f4a5b] bg-[#f0f9ff]' : 'text-[#111827]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {dateRange === opt.key && <CircleCheck className="w-3.5 h-3.5 text-[#3f4a5b]" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* 右侧：告警铃铛 + 快捷动作下拉 */}
        <div className="flex items-center gap-2">
          {/* 告警铃铛（红点 animate-ping） */}
          <button
            type="button"
            onClick={() => onNotify?.(`告警中心：当前 ${alertCount} 笔工单待处置（待接单 ${statusCounts.pending} / 退单审核 ${statusCounts.refund}）`)}
            className="relative w-8 h-8 rounded-[6px] bg-white border border-[#e8e8e4] hover:border-[#f0c9c6] hover:bg-[#fdf0ef] flex items-center justify-center text-[#5f5f58] transition-colors cursor-pointer active:scale-[0.98]"
            title={`${alertCount} 笔系统告警待处置`}
          >
            <Bell className="w-4 h-4" />
            {alertCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-0.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#ba1a1a] opacity-75 animate-ping" />
                <span className="relative inline-flex h-4 min-w-4 px-0.5 rounded-full bg-[#ba1a1a] text-white text-[9px] tabular-nums font-bold items-center justify-center">
                  {alertCount}
                </span>
              </span>
            )}
          </button>

          {/* 快捷动作下拉（收纳原工具栏快捷动作） */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsQuickOpen(!isQuickOpen);
                setIsDateOpen(false);
              }}
              className={`h-8 px-2.5 rounded-[6px] border flex items-center gap-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
                isQuickOpen
                  ? 'bg-[#3f4a5b] border-[#3f4a5b] text-white'
                  : 'bg-white border-[#e8e8e4] text-[#111827] hover:bg-[#fcfcfb]'
              }`}
              title="快捷动作"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>快捷</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isQuickOpen ? 'rotate-180' : ''}`} />
            </button>

            {isQuickOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsQuickOpen(false)} />
                <div className="absolute top-full right-0 mt-1.5 w-52 bg-white rounded-[6px] border border-[#e8e8e4] shadow-lg p-1 z-40 animate-intro-down">
                  <div className="text-[10px] font-bold text-[#6b6b63] px-2 py-1 border-b border-[#f0efea] flex items-center justify-between">
                    <span>中枢快捷操作</span>
                    <span className="tabular-nums text-[#3f4a5b]">HUB</span>
                  </div>

                  {/* 接单开关 */}
                  <button
                    type="button"
                    onClick={() => onUpdateFilters({ isAcceptingOrders: !filters.isAcceptingOrders })}
                    className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fcfcfb] flex items-center justify-between text-[11px] text-[#111827] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Power className="w-3.5 h-3.5 text-[#3f4a5b]" />
                      <span>接单模式</span>
                    </span>
                    <span
                      className={`tabular-nums text-[9.5px] px-1.5 py-0.5 rounded font-bold ${
                        filters.isAcceptingOrders ? 'bg-[#edf3ec] text-[#244c35]' : 'bg-[#f0efea] text-[#6b6b63]'
                      }`}
                    >
                      {filters.isAcceptingOrders ? '营业中' : '暂停接单'}
                    </span>
                  </button>

                  {/* 语音播报开关 */}
                  <button
                    type="button"
                    onClick={() => onUpdateFilters({ isVoiceEnabled: !filters.isVoiceEnabled })}
                    className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fcfcfb] flex items-center justify-between text-[11px] text-[#111827] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      {filters.isVoiceEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#3f4a5b]" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-[#6b6b63]" />
                      )}
                      <span>语音播报</span>
                    </span>
                    <span
                      className={`tabular-nums text-[9.5px] px-1.5 py-0.5 rounded font-bold ${
                        filters.isVoiceEnabled ? 'bg-[#f0f9ff] text-[#3f4a5b]' : 'bg-[#f0efea] text-[#6b6b63]'
                      }`}
                    >
                      {filters.isVoiceEnabled ? '开启' : '静音'}
                    </span>
                  </button>

                  {/* 扫码核销 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickOpen(false);
                      onOpenScanner?.();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fcfcfb] flex items-center justify-between text-[11px] text-[#111827] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-[#3f4a5b]" />
                      <span>扫码核销</span>
                    </span>
                    <span className="text-[10px] text-[#6b6b63]">提货码</span>
                  </button>

                  {/* 批量打印 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickOpen(false);
                      onBatchPrint?.();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fcfcfb] flex items-center justify-between text-[11px] text-[#111827] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Printer className="w-3.5 h-3.5 text-[#3f4a5b]" />
                      <span>批量打印</span>
                    </span>
                    <span className="text-[10px] text-[#6b6b63]">全量工单</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ==================== Row B：一级 4 页签（等宽描边卡，仅工单总控为真实视图） ==================== */}
      <div className="grid grid-cols-4 gap-2">
        {PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.active;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                if (!isActive) onNotify?.('该模块在电脑端暂未开放');
              }}
              className={`h-9 flex items-center justify-center gap-1.5 rounded-[6px] border text-[12px] font-semibold transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-[#3f4a5b] border-[#3f4a5b] text-white font-bold shadow-sm active:scale-[0.98]'
                  : 'bg-white border-[#e8e8e4] text-[#5f5f58] hover:border-[#3f4a5b]/50 hover:text-[#111827] hover:bg-[#fcfcfb] active:scale-[0.98]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
