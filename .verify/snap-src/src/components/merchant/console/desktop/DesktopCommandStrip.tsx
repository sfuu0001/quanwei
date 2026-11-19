import React, { useState } from 'react';
import {
  SlidersHorizontal,
  Search,
  Power,
  Volume2,
  VolumeX,
  QrCode,
  Printer,
  ChevronDown,
  Check,
  RotateCcw
} from 'lucide-react';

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
  onSwitchToClassic?: () => void;
}

export const DesktopCommandStrip: React.FC<DesktopCommandStripProps> = ({
  filters,
  onUpdateFilters,
  statusCounts,
  onOpenScanner,
  onBatchPrint,
  onSwitchToClassic
}) => {
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);

  const STATUS_OPTIONS = [
    { key: 'all', label: '全部订单', count: statusCounts.all },
    { key: 'pending', label: '待接单', count: statusCounts.pending },
    { key: 'cooking', label: '制作中', count: statusCounts.cooking },
    { key: 'delivery_pickup', label: '待取/专送', count: statusCounts.deliveryOrPickup },
    { key: 'refund', label: '退单申请', count: statusCounts.refund },
    { key: 'completed', label: '已完成', count: statusCounts.completed }
  ];

  const currentOption = STATUS_OPTIONS.find((o) => o.key === filters.statusFilter) || STATUS_OPTIONS[0];

  return (
    <div className="bg-white border-b border-deck-line-1 py-2 px-4 flex flex-wrap items-center justify-between gap-y-2.5 select-none font-sans">
      {/* Left: Status Filter Dropdown & Quick Status Badges */}
      <div className="flex items-center gap-3">
        {/* Industrial Status Dropdown Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
            className="deck-btn deck-btn-lg flex items-center bg-white border border-deck-line-1 hover:border-deck-brand transition cursor-pointer shadow-2xs"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-deck-brand shrink-0" />
            <span className="text-deck-ink-2 text-[11px] uppercase tracking-wider shrink-0">工单状态:</span>
            <div className="flex items-center gap-1.5 pl-0.5">
              <span className="w-2 h-2 rounded-full bg-deck-brand animate-pulse" />
              <span className="font-bold text-deck-ink-1">{currentOption.label}</span>
              <span className="bg-deck-line-2 text-deck-brand px-1.5 py-0.2 rounded-[2px] text-[11px] font-bold border border-deck-line-1/60">
                {currentOption.count}
              </span>
            </div>
            <ChevronDown className={`w-3.5 h-3.5 text-deck-ink-2 ml-1 transition-transform ${isStatusDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isStatusDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-deck-line-1 rounded-[3px] shadow-lg py-1 z-30">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onUpdateFilters({ statusFilter: opt.key });
                    setIsStatusDropdownOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-deck-surface-2 transition cursor-pointer ${
                    filters.statusFilter === opt.key ? 'bg-deck-info-bg text-deck-brand font-bold' : 'text-deck-ink-1'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {filters.statusFilter === opt.key && <Check className="w-3 h-3 text-deck-brand" />}
                    <span>{opt.label}</span>
                  </div>
                  <span className="text-[11px] px-1.5 py-0.2 bg-deck-line-2 rounded-[2px] border border-deck-line-1/50 text-deck-ink-2">
                    {opt.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Status Summary Badges Strip (matching screen.png) */}
        <div className="hidden xl:flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => onUpdateFilters({ statusFilter: 'pending' })}
            className={`deck-btn deck-btn-md deck-btn-pill bg-white border flex items-center transition cursor-pointer ${
 filters.statusFilter === 'pending'
 ? 'border-deck-brand bg-deck-info-bg text-deck-brand font-bold ring-1 ring-deck-brand/20'
 : 'border-deck-line-1 text-deck-ink-2 hover:text-deck-ink-1 hover:bg-neutral-50'
 }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-deck-line-1" />
            <span>待接单</span>
            <span className="font-bold">{statusCounts.pending}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ statusFilter: 'cooking' })}
            className={`deck-btn deck-btn-md deck-btn-pill bg-white border flex items-center transition cursor-pointer font-bold ${
 filters.statusFilter === 'cooking'
 ? 'border-deck-warn bg-deck-warn-bg-soft text-deck-warn-strong ring-1 ring-deck-warn/30'
 : 'border-deck-warn/40 text-deck-warn-strong hover:bg-deck-warn-bg-soft'
 }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-deck-warn animate-ping" />
            <span>制作中</span>
            <span>{statusCounts.cooking}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ statusFilter: 'delivery_pickup' })}
            className={`deck-btn deck-btn-md deck-btn-pill bg-white border flex items-center transition cursor-pointer font-bold ${
 filters.statusFilter === 'delivery_pickup'
 ? 'border-deck-brand bg-deck-info-bg text-deck-brand ring-1 ring-deck-brand/30'
 : 'border-deck-brand/30 text-deck-brand hover:bg-deck-info-bg'
 }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-deck-brand" />
            <span>待取/专送</span>
            <span>{statusCounts.deliveryOrPickup}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ statusFilter: 'refund' })}
            className={`deck-btn deck-btn-md deck-btn-pill bg-white border flex items-center transition cursor-pointer ${
 filters.statusFilter === 'refund'
 ? 'border-deck-danger bg-deck-danger-bg text-deck-danger font-bold ring-1 ring-deck-danger/20'
 : 'border-deck-line-1 text-deck-ink-2 hover:text-deck-danger hover:bg-deck-danger-bg'
 }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-deck-danger" />
            <span>退单申请</span>
            <span className="font-bold">{statusCounts.refund}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ statusFilter: 'completed' })}
            className={`deck-btn deck-btn-md deck-btn-pill bg-white border flex items-center transition cursor-pointer font-bold ${
 filters.statusFilter === 'completed'
 ? 'border-deck-success bg-deck-success-bg text-deck-success-strong ring-1 ring-deck-success/30'
 : 'border-deck-success/30 text-deck-success-strong hover:bg-deck-success-bg'
 }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-deck-success" />
            <span>已完成</span>
            <span>{statusCounts.completed}</span>
          </button>
        </div>
      </div>

      {/* Right: Quick Operations Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Search Box Capsule */}
        <div className="relative flex items-center">
          <Search className="absolute left-2.5 w-3.5 h-3.5 text-deck-ink-2" />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => onUpdateFilters({ searchQuery: e.target.value })}
            placeholder="搜索单号 / 手机尾号 / 提货码..."
            className="h-8 pl-8 pr-12 w-56 lg:w-64 text-xs text-deck-ink-1 border border-deck-line-1 rounded-[3px] focus:outline-none focus:border-deck-brand transition placeholder:text-deck-ink-3 bg-white"
          />
          <span className="absolute right-2 px-1.5 py-0.2 border border-deck-line-1 bg-deck-surface-1 rounded-[2px] text-[10px] text-deck-ink-2 font-bold">
            ⌘K
          </span>
        </div>

        {/* Accept Switch Indicator Capsule */}
        <button
          type="button"
          onClick={() => onUpdateFilters({ isAcceptingOrders: !filters.isAcceptingOrders })}
          className={`deck-btn deck-btn-lg bg-white border flex items-center transition shadow-2xs cursor-pointer ${
 filters.isAcceptingOrders
 ? 'border-deck-danger/30 text-deck-danger hover:bg-deck-danger-bg'
 : 'border-deck-line-1 text-deck-ink-3 hover:bg-deck-surface-2'
 }`}
          title="接单开关状态控制"
        >
          <Power className="w-3.5 h-3.5 shrink-0" />
          <span className="opacity-80">接单:</span>
          <span className="font-bold">{filters.isAcceptingOrders ? '开' : '关'}</span>
        </button>

        {/* Voice Switch Capsule (Amber Unified) */}
        <button
          type="button"
          onClick={() => onUpdateFilters({ isVoiceEnabled: !filters.isVoiceEnabled })}
          className={`deck-btn deck-btn-lg bg-white border flex items-center transition shadow-2xs cursor-pointer ${
 filters.isVoiceEnabled
 ? 'border-deck-warn/40 text-deck-warn-strong hover:bg-deck-warn-bg-soft'
 : 'border-deck-line-1 text-deck-ink-3 hover:bg-deck-surface-2'
 }`}
          title="语音播报开关"
        >
          {filters.isVoiceEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-deck-warn shrink-0" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-deck-ink-3 shrink-0" />
          )}
          <span>语音: {filters.isVoiceEnabled ? '开' : '关'}</span>
        </button>

        {/* Scan Barcode Capsule */}
        <button
          type="button"
          onClick={onOpenScanner}
          className="deck-btn deck-btn-lg bg-white hover:bg-neutral-50 border border-deck-line-1 flex items-center text-deck-ink-1 transition shadow-2xs cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5 text-deck-brand shrink-0" />
          <span>扫码核销</span>
        </button>

        {/* Print Dispatch Capsule */}
        <button
          type="button"
          onClick={onBatchPrint}
          className="deck-btn deck-btn-lg bg-white hover:bg-neutral-50 border border-deck-line-1 flex items-center text-deck-ink-1 transition shadow-2xs cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5 text-deck-ink-2 shrink-0" />
          <span>批量打印</span>
        </button>

        {/* Toggle back to classic if needed */}
        {onSwitchToClassic && (
          <button
            type="button"
            onClick={onSwitchToClassic}
            className="deck-btn deck-btn-lg bg-white hover:bg-deck-surface-2 border border-deck-line-1 flex items-center text-deck-ink-2 transition cursor-pointer"
            title="切回经典版订单中心"
          >
            <RotateCcw className="w-3 h-3 text-deck-ink-3" />
            <span>经典版</span>
          </button>
        )}
      </div>
    </div>
  );
};
