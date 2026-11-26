import React, { useState } from 'react';
import {
  LayoutGrid,
  UtensilsCrossed,
  Bike,
  Store,
  Search,
  Printer,
  List,
  SlidersHorizontal,
  ChevronDown,
  X
} from 'lucide-react';

export type ChannelFilterType = 'all' | 'dine_in' | 'delivery' | 'pickup';
export type DateRangeType = 'all' | 'today' | 'yesterday' | '7days' | '30days' | 'month' | 'custom';
export type ViewModeType = 'matrix' | 'table';

interface DesktopChannelFilterStripProps {
  channel: ChannelFilterType;
  onChangeChannel: (ch: ChannelFilterType) => void;
  channelCounts: {
    all: number;
    dine_in: number;
    delivery: number;
    pickup: number;
  };
  viewMode: ViewModeType;
  onChangeViewMode: (mode: ViewModeType) => void;
  filteredCount: number;
  /** 二级条搜索（对齐手机版「搜索单号/渠道/尾号」） */
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  /** 状态药丸行（对齐手机版 6 大状态分栏） */
  statusFilter: string;
  onChangeStatusFilter: (s: string) => void;
  statusCounts: {
    all: number;
    pending: number;
    cooking: number;
    deliveryOrPickup: number;
    refund: number;
    completed: number;
  };
  /** 挂账未结计数（红色描边徽标） */
  unpaidCreditCount: number;
  onBatchPrint?: () => void;
  onOpenScanner?: () => void;
  /** 提示回调（替代手机版 toast） */
  onNotify?: (msg: string) => void;
}

/** 状态药丸行配置（对齐手机版 6 大状态 Tab：全部/待接单/后厨现制/待出餐/退单审核/已完成） */
const STATUS_TABS = (counts: DesktopChannelFilterStripProps['statusCounts']) => [
  { key: 'all', label: '全部', count: counts.all },
  { key: 'pending', label: '待接单', count: counts.pending, alert: counts.pending > 0 },
  { key: 'cooking', label: '后厨现制', count: counts.cooking },
  { key: 'delivery_pickup', label: '待出餐', count: counts.deliveryOrPickup },
  { key: 'refund', label: '退单审核', count: counts.refund, danger: counts.refund > 0 },
  { key: 'completed', label: '已完成', count: counts.completed }
];

export const DesktopChannelFilterStrip: React.FC<DesktopChannelFilterStripProps> = ({
  channel,
  onChangeChannel,
  channelCounts,
  viewMode,
  onChangeViewMode,
  filteredCount,
  searchQuery,
  onChangeSearchQuery,
  statusFilter,
  onChangeStatusFilter,
  statusCounts,
  unpaidCreditCount,
  onBatchPrint,
  onOpenScanner,
  onNotify
}) => {
  // 快捷工具下拉开关
  const [isToolsOpen, setIsToolsOpen] = useState(false);

  const [isChannelMenuOpen, setIsChannelMenuOpen] = useState(false);

  // 渠道行配置（对齐手机版：全渠道/堂食外摆/专送外卖/到车自提）
  const CHANNELS = [
    { key: 'all' as ChannelFilterType, label: '全渠道', icon: LayoutGrid, count: channelCounts.all },
    { key: 'dine_in' as ChannelFilterType, label: '堂食外摆', icon: UtensilsCrossed, count: channelCounts.dine_in },
    { key: 'delivery' as ChannelFilterType, label: '专送外卖', icon: Bike, count: channelCounts.delivery },
    { key: 'pickup' as ChannelFilterType, label: '到车自提', icon: Store, count: channelCounts.pickup }
  ];

  // 今日日期标签（对齐手机版「今日 11/13」格式）
  const now = new Date();
  const todayLabel = `${now.getMonth() + 1}/${now.getDate()}`;

  return (
    <div className="bg-white border-b border-[#e8e8e4] px-4 py-2 flex flex-col gap-2 select-none font-sans animate-intro-up">
      {/* ==================== Row 1：二级条（绿点全渠道工单 · 搜索 · 今日计数 · 挂账未结） ==================== */}
      <div className="flex items-center justify-between gap-2">
        {/* 主标题徽标（绿点呼吸） */}
        <div className="h-8 px-2.5 rounded-[6px] border border-[#006494] bg-white text-[#1a1c1c] text-[12px] font-bold shadow-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span>全渠道工单</span>
        </div>

        {/* 搜索输入（图标内嵌） */}
        <div className="relative flex-1 flex items-center bg-white rounded-[6px] border border-[#e8e8e4] shadow-sm h-8 px-2 hover:border-[#dcdcd6] focus-within:border-[#006494] focus-within:ring-2 focus-within:ring-[#006494]/15 transition-all">
          <Search className="w-3.5 h-3.5 text-[#6b6b63] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="搜索单号 / 渠道 / 尾号..."
            className="w-full pl-1.5 pr-6 h-full bg-transparent text-[12px] font-medium text-[#1a1c1c] placeholder:text-[#6b6b63] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              className="text-[#dcdcd6] hover:text-[#6b6b63] cursor-pointer transition-colors"
              title="清空搜索"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 今日过滤结果计数胶囊 */}
        <div className="h-8 px-2.5 rounded-[6px] bg-[#f0f9ff] border border-[#bae6fd] text-[#006494] text-[12px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap shadow-sm">
          <span className="text-[#6b6b63]">今日 {todayLabel}</span>
          <span>·</span>
          <span className="tabular-nums font-bold tabular-nums text-[12.5px]">{filteredCount}</span>
          <span>笔</span>
        </div>

        {/* 挂账未结风控入口（红色描边） */}
        <button
          type="button"
          onClick={() => onChangeStatusFilter('refund')}
          className="h-8 px-2.5 rounded-[6px] bg-[#fff1f2] border border-[#fecdd3] text-[#be123c] text-[12px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap hover:bg-[#ffe4e6] transition-colors cursor-pointer shadow-sm active:scale-[0.98]"
          title="挂账未结风控工单定位"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping shrink-0" />
          <span>挂账未结</span>
          <span className="tabular-nums font-bold tabular-nums text-[11px]">{unpaidCreditCount}</span>
        </button>
      </div>

      {/* ==================== Row 2：工具条（批量打印 · 卡片/列表分段 · 快捷工具下拉） ==================== */}
      <div className="flex items-center justify-between gap-2">
        {/* 批量打印描边按钮 */}
        <button
          type="button"
          onClick={onBatchPrint}
          className="h-8 px-3 rounded-[6px] bg-white border border-[#e8e8e4] hover:border-[#006494] text-[#1a1c1c] text-[12px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
        >
          <Printer className="w-3.5 h-3.5 text-[#006494]" />
          <span>
            批量打印 (<span className="tabular-nums">{filteredCount}</span>)
          </span>
        </button>

        {/* 视图分段：卡片 / 列表（选中=白底品牌字） */}
        <div className="flex items-center rounded-[6px] border border-[#e8e8e4] bg-[#f0efea] p-0.5 shadow-sm shrink-0">
          <button
            type="button"
            onClick={() => onChangeViewMode('matrix')}
            className={`h-6.5 px-2.5 rounded-[4px] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all duration-200 ${
              viewMode === 'matrix' ? 'bg-white text-[#006494] shadow-sm' : 'text-[#5f5f58] hover:text-[#1a1c1c]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>卡片</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('table')}
            className={`h-6.5 px-2.5 rounded-[4px] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all duration-200 ${
              viewMode === 'table' ? 'bg-white text-[#006494] shadow-sm' : 'text-[#5f5f58] hover:text-[#1a1c1c]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>列表</span>
          </button>
        </div>

        {/* 快捷工具下拉（收纳原工具栏动作：导出/打印/刷新/扫码） */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsToolsOpen(!isToolsOpen)}
            className={`h-8 px-2.5 rounded-[6px] border text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-sm ${
              isToolsOpen
                ? 'bg-[#006494] border-[#006494] text-white'
                : 'bg-white border-[#e8e8e4] text-[#1a1c1c] hover:bg-[#fafaf8]'
            }`}
            title="快捷配置与审计工具箱"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>快捷工具</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isToolsOpen ? 'rotate-180' : ''}`} />
          </button>

          {isToolsOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsToolsOpen(false)} />
              <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-[6px] border border-[#e8e8e4] shadow-lg p-1 z-40 animate-intro-down text-left">
                <div className="text-[10px] font-bold text-[#6b6b63] px-2 py-1 border-b border-[#f0efea] flex items-center justify-between">
                  <span>快捷功能配置</span>
                  <span className="tabular-nums text-[9px] text-[#006494] bg-[#f0f9ff] px-1 rounded font-bold">4项工具</span>
                </div>

                {/* 批量出票 */}
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onBatchPrint?.();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fafaf8] flex items-center justify-between text-[11px] text-[#1a1c1c] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Printer className="w-3.5 h-3.5 text-[#006494]" />
                    <span>批量出票</span>
                  </span>
                  <span className="text-[10px] text-[#6b6b63]">热敏机</span>
                </button>

                {/* 扫码核销 */}
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenScanner?.();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fafaf8] flex items-center justify-between text-[11px] text-[#1a1c1c] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5 text-[#006494]" />
                    <span>扫码核销</span>
                  </span>
                  <span className="text-[10px] text-[#6b6b63]">探头</span>
                </button>

                {/* 导出报表 */}
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onNotify?.(`已导出当前筛选的 ${filteredCount} 笔工单报表`);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fafaf8] flex items-center justify-between text-[11px] text-[#1a1c1c] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <List className="w-3.5 h-3.5 text-[#006494]" />
                    <span>导出报表</span>
                  </span>
                  <span className="text-[10px] text-[#6b6b63]">CSV</span>
                </button>

                {/* 刷新推流 */}
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onNotify?.('已刷新全渠道订单推流');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#fafaf8] flex items-center justify-between text-[11px] text-[#1a1c1c] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#006494]" />
                    <span>刷新推流</span>
                  </span>
                  <span className="text-[10px] text-[#047857] tabular-nums">实时</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ==================== Row 3：状态药丸行（6 大状态，选中深蓝实底白字） ==================== */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {STATUS_TABS(statusCounts).map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeStatusFilter(tab.key)}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-all duration-200 ${
                isActive
                  ? 'bg-[#006494] border-[#006494] text-white shadow-sm scale-[1.02]'
                  : tab.danger
                  ? 'bg-white border-[#fecdd3] text-[#be123c] hover:bg-[#fff1f2]'
                  : tab.alert
                  ? 'bg-white border-[#fed7aa] text-[#c2410c] hover:bg-[#fff7ed]'
                  : 'bg-white border-[#e8e8e4] text-[#5f5f58] hover:bg-[#fafaf8] hover:text-[#1a1c1c]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded-full font-bold leading-none tabular-nums transition-colors ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : tab.danger
                    ? 'bg-[#be123c] text-white'
                    : tab.alert
                    ? 'bg-[#ea580c] text-white'
                    : 'bg-[#f0efea] text-[#5f5f58] border border-[#e8e8e4]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}

        {/* 渠道筛选：原型中收在「全部 N ⌄」下拉内，桌面同样收进下拉，避免多占一行 */}
        <div className="relative shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setIsChannelMenuOpen((v) => !v)}
            className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              channel !== 'all'
                ? 'bg-[#f0f9ff] border-[#bae6fd] text-[#006494]'
                : 'bg-white border-[#e8e8e4] text-[#5f5f58] hover:bg-[#fafaf8]'
            }`}
            title="按履约渠道筛选"
          >
            <span>{CHANNELS.find((c) => c.key === channel)?.label || '全渠道'}</span>
            <ChevronDown className={`w-3 h-3 transition-transform ${isChannelMenuOpen ? 'rotate-180' : ''}`} />
          </button>
          {isChannelMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsChannelMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-[6px] border border-[#e8e8e4] shadow-lg py-1 z-40 animate-intro-down">
                {CHANNELS.map((ch) => {
                  const Icon = ch.icon;
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() => { onChangeChannel(ch.key); setIsChannelMenuOpen(false); }}
                      className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                        channel === ch.key ? 'bg-[#f0f9ff] text-[#006494] font-bold' : 'text-[#5f5f58] hover:bg-[#fafaf8]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{ch.label}</span>
                      <span className="ml-auto tabular-nums text-[10px] text-[#6b6b63] tabular-nums">{ch.count}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

    </div>
  );
};
