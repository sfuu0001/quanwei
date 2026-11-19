import React, { useState, useRef, useEffect } from 'react';
import { ChannelType, ViewMode } from '../types/radar';

interface FilterBarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  activeChannel: ChannelType;
  onSelectChannel: (channel: ChannelType) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  highRiskOnly: boolean;
  onToggleHighRiskOnly: () => void;
  counts: Record<ChannelType, string | number>;
  isPolling: boolean;
  onTogglePolling: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  viewMode,
  onViewModeChange,
  activeChannel,
  onSelectChannel,
  onExpandAll,
  onCollapseAll,
  highRiskOnly,
  onToggleHighRiskOnly,
  counts,
  isPolling,
  onTogglePolling,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const tabs: { id: ChannelType; label: string; icon: string; count: string | number; desc?: string }[] = [
    { id: 'all', label: '全链路监控', icon: 'account_tree', count: counts.all, desc: '包含全部7类节点与全量异常' },
    { id: 'intake_timeout', label: '1. 接单超时兜底', icon: 'notifications_active', count: counts.intake_timeout, desc: '超时未接单自动触发报警' },
    { id: 'kitchen_sla', label: '2. 后厨重制/超时', icon: 'skillet', count: counts.kitchen_sla, desc: '后厨制作延时及出餐卡单' },
    { id: 'courier_dispatch', label: '3. 骑手拒接/二次调度', icon: 'published_with_changes', count: counts.courier_dispatch, desc: '超时无人接单与运力改派' },
    { id: 'transit_exception', label: '4. 配送在途异常', icon: 'two_wheeler', count: counts.transit_exception, desc: '轨迹偏航/失联/超速/严重超时' },
    { id: 'refund_dispute', label: '5. 售后退款仲裁', icon: 'gavel', count: counts.refund_dispute, desc: '餐品受损与即时争议裁决' },
  ];

  const currentTab = tabs.find((t) => t.id === activeChannel) || tabs[0];

  return (
    <div className="flex flex-col gap-2 w-full mb-3">
      {/* View Mode & Drawer Operations Bar (Unified Frosted Glass Design) */}
      <div className="h-11 rounded-[6px] px-3.5 bg-white/75 backdrop-blur-xl border border-[#e2e8f0] shadow-[0_2px_10px_-2px_rgba(15,23,42,0.05),inset_0_1px_0_0_rgba(255,255,255,0.95)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="h-8 inline-flex items-center text-[11.5px] font-mono tabular-nums font-semibold text-[#475569] uppercase tracking-wide leading-none whitespace-nowrap">
            视图模式:
          </span>
          <div className="h-8 p-1 flex items-center gap-1 bg-[#f1f5f9]/75 backdrop-blur-md border border-[#cbd5e1]/70 rounded-[5px] shadow-2xs">
            <button
              onClick={() => onViewModeChange('card')}
              className={`h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] cursor-pointer transition inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                viewMode === 'card'
                  ? 'glass-btn-active backdrop-blur-md shadow-[0_1px_4px_rgba(0,133,195,0.25)]'
                  : 'bg-white/80 backdrop-blur-md border border-white/90 text-[#334155] hover:bg-white hover:text-[#006494] hover:border-[#cbd5e1] font-medium shadow-2xs'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined">grid_view</span>
              <span className="leading-none">大卡片</span>
            </button>
            <button
              onClick={() => onViewModeChange('compact')}
              className={`h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] cursor-pointer transition inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                viewMode === 'compact'
                  ? 'glass-btn-active backdrop-blur-md shadow-[0_1px_4px_rgba(0,133,195,0.25)]'
                  : 'bg-white/80 backdrop-blur-md border border-white/90 text-[#334155] hover:bg-white hover:text-[#006494] hover:border-[#cbd5e1] font-medium shadow-2xs'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined">view_headline</span>
              <span className="leading-none">紧凑行</span>
            </button>
            <button
              onClick={() => onViewModeChange('drawer')}
              className={`h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] cursor-pointer transition inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                viewMode === 'drawer'
                  ? 'glass-btn-active backdrop-blur-md shadow-[0_1px_4px_rgba(0,133,195,0.25)]'
                  : 'bg-white/80 backdrop-blur-md border border-white/90 text-[#334155] hover:bg-white hover:text-[#006494] hover:border-[#cbd5e1] font-medium shadow-2xs'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined">dns</span>
              <span className="leading-none">折叠抽屉</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-8 inline-flex items-center text-[11.5px] font-mono tabular-nums font-semibold text-[#475569] uppercase tracking-wide leading-none whitespace-nowrap">
            DRAWER OPS:
          </span>
          <div className="h-8 p-1 flex items-center gap-1 bg-[#f1f5f9]/75 backdrop-blur-md border border-[#cbd5e1]/70 rounded-[5px] shadow-2xs">
            <button
              onClick={onExpandAll}
              className="h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] cursor-pointer transition bg-white/80 backdrop-blur-md border border-white/90 hover:bg-white hover:border-[#cbd5e1] text-[#334155] hover:text-[#006494] font-medium shadow-2xs inline-flex items-center justify-center gap-1 whitespace-nowrap"
              type="button"
            >
              <span className="material-symbols-outlined text-[#006494]">unfold_more</span>
              <span className="leading-none">全量展开抽屉</span>
            </button>
            <button
              onClick={onCollapseAll}
              className="h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] cursor-pointer transition bg-white/80 backdrop-blur-md border border-white/90 hover:bg-white hover:border-[#cbd5e1] text-[#334155] hover:text-[#006494] font-medium shadow-2xs inline-flex items-center justify-center gap-1 whitespace-nowrap"
              type="button"
            >
              <span className="material-symbols-outlined text-[#64748b]">unfold_less</span>
              <span className="leading-none">全部折叠</span>
            </button>
            <button
              onClick={onToggleHighRiskOnly}
              className={`h-6 px-2.5 text-[12px] leading-none rounded-[3.5px] transition cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                highRiskOnly
                  ? 'bg-[#dc2626] border border-[#dc2626] text-white font-semibold shadow-[0_1px_4px_rgba(220,38,38,0.25)]'
                  : 'bg-white/80 backdrop-blur-md border border-white/90 hover:bg-[#fef2f2] hover:border-[#fecaca] text-[#dc2626] font-medium shadow-2xs'
              }`}
              type="button"
            >
              <span className="material-symbols-outlined">
                {highRiskOnly ? 'check_circle' : 'filter_alt'}
              </span>
              <span className="leading-none">{highRiskOnly ? '正在过滤高危SLA' : '仅滤高危SLA'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-navigation Dropdown Selector & Stream Indicator (Frosted Glass Container) */}
      <div className="w-full h-11 px-3.5 rounded-[6px] bg-white/70 backdrop-blur-xl border border-[#e2e8f0]/90 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.04),inset_0_1px_0_0_rgba(255,255,255,0.95)] flex items-center justify-between relative z-30">
        <div className="flex items-center gap-3">
          {/* Channel Dropdown Menu */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="h-8 inline-flex items-center gap-2 px-3 rounded-[4px] bg-white/80 backdrop-blur-md border border-[#cbd5e1]/85 text-[#1a1c1c] hover:bg-white hover:border-[#006494] transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.04)] text-[12px] leading-none"
              type="button"
              aria-haspopup="listbox"
              aria-expanded={isDropdownOpen}
            >
              <div className="inline-flex items-center gap-1.5 text-[12px] leading-none">
                <span className="material-symbols-outlined text-[#006494]">hub</span>
                <span className="text-[#747878] font-mono tabular-nums text-[12px] uppercase leading-none">监控信道:</span>
                <span className="font-bold text-[#1a1c1c] text-[12px] leading-none">{currentTab.label}</span>
              </div>

              <span className="font-mono tabular-nums px-1.5 h-5 inline-flex items-center justify-center rounded-[2px] text-[11px] leading-none font-bold bg-[#cbe6ff] text-[#001e30] border border-[#006494]/30 shadow-2xs">
                {currentTab.count}
              </span>

              <span
                className={`material-symbols-outlined text-[#747878] transition-transform duration-normal ${
                  isDropdownOpen ? 'rotate-180 text-[#006494]' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* Dropdown Popover */}
            {isDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-80 glass-card bg-white/95 backdrop-blur-2xl border border-[#c4c7c8]/80 shadow-2xl rounded-[4px] py-1.5 z-50 animate-fade-in font-mono tabular-nums">
                <div className="px-3 py-1.5 border-b border-[#e2e2e2]/80 flex items-center justify-between text-[11px] text-[#747878]">
                  <span>切换应急监控信道 (共 6 个)</span>
                  <span className="text-[#006494] font-semibold">CAN-BUS SYNC</span>
                </div>

                <div className="max-h-80 overflow-y-auto py-1 flex flex-col gap-0.5">
                  {tabs.map((tab) => {
                    const isActive = activeChannel === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => {
                          onSelectChannel(tab.id);
                          setIsDropdownOpen(false);
                        }}
                        className={`flex items-center justify-between px-3 py-2 text-left text-[12px] transition cursor-pointer ${
                          isActive
                            ? 'bg-[#cbe6ff]/40 text-[#006494] font-bold border-l-3 border-[#006494]'
                            : 'text-[#444748] hover:bg-white/80 hover:text-[#1a1c1c]'
                        }`}
                        type="button"
                      >
                        <div className="flex flex-col min-w-0 pr-2">
                          <div className="inline-flex items-center gap-1.5 text-[12.5px] leading-none">
                            <span className="material-symbols-outlined text-[#006494] shrink-0">
                              {tab.icon}
                            </span>
                            <span className="font-semibold leading-none">{tab.label}</span>
                            {isActive && (
                              <span className="material-symbols-outlined text-[#006494]">
                                check
                              </span>
                            )}
                          </div>
                          {tab.desc && (
                            <span className="text-[10px] text-[#747878] truncate mt-0.5">
                              {tab.desc}
                            </span>
                          )}
                        </div>

                        <span
                          className={`font-mono tabular-nums px-1.5 py-0.5 rounded-[2px] text-[11px] font-bold shrink-0 ${
                            isActive
                              ? 'bg-[#cbe6ff] text-[#001e30] border border-[#006494]/30'
                              : 'glass-badge text-[#747878]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="px-3 py-1.5 border-t border-[#e2e2e2]/80 text-[10px] text-[#747878] flex justify-between bg-white/60">
                  <span>支持根据单号和SLA阈值实时联动</span>
                  <kbd className="px-1 py-0.2 bg-white border border-[#c4c7c8] rounded text-[9px]">ESC 关闭</kbd>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pl-3 shrink-0">
          <button
            onClick={onTogglePolling}
            className="h-8 inline-flex items-center gap-1.5 px-2.5 glass-btn text-[#006494] rounded-[3px] font-mono tabular-nums text-[11px] leading-none font-semibold hover:border-[#006494] transition-colors cursor-pointer"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full bg-[#006494] ${
                isPolling ? 'animate-ping' : ''
              }`}
            ></span>
            STREAM: {isPolling ? 'AUTO-POLL (1.0s)' : 'PAUSED'}
          </button>
          <span className="h-8 inline-flex items-center font-mono tabular-nums text-[11px] leading-none text-[#444748] glass-btn px-2.5 rounded-[3px]">
            抽屉联动模式: ACTIVE
          </span>
        </div>
      </div>
    </div>
  );
};
