import React from 'react';
import { GlideSelect, GlideOption } from './GlideSelect';
import { FuseButton } from './FuseButton';

interface ToolbarProps {
  viewMode: 'grid' | 'list' | 'gallery';
  onViewModeChange: (mode: 'grid' | 'list' | 'gallery') => void;
  tiltedHoverEnabled: boolean;
  onToggleTiltedHover: () => void;
  gridMotionEnabled: boolean;
  onToggleGridMotion: () => void;
  onPingAll: () => void;
  onAutocutCheck: () => void;
  onOpenPairModal: () => void;
  onOpenStyleStudio: () => void;
  statusFilter: string;
  onStatusFilterChange: (filter: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  totalPrintersCount?: number;
  printingCount?: number;
  standbyCount?: number;
  warningCount?: number;
  offlineCount?: number;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  viewMode,
  onViewModeChange,
  tiltedHoverEnabled,
  onToggleTiltedHover,
  gridMotionEnabled,
  onToggleGridMotion,
  onPingAll,
  onAutocutCheck,
  onOpenPairModal,
  onOpenStyleStudio,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  totalPrintersCount = 6,
  printingCount = 1,
  standbyCount = 2,
  warningCount = 1,
  offlineCount = 1,
}) => {
  // Glide Select Options for View Mode
  const viewModeOptions: GlideOption[] = [
    { id: 'grid', label: '卡片矩阵', icon: 'grid_view' },
    { id: 'list', label: '表单列表', icon: 'table_rows' },
    { id: 'gallery', label: '横向画廊', icon: 'view_carousel' },
  ];

  // Glide Select Options for Status Filter
  const statusFilterOptions: GlideOption[] = [
    { id: 'all', label: '全部', badge: totalPrintersCount },
    { id: 'printing', label: '出单中', dotColor: '#2C682C', badge: printingCount },
    { id: 'standby', label: '待命中', dotColor: '#006494', badge: standbyCount },
    { id: 'warning', label: '需换纸', dotColor: '#D97706', badge: warningCount },
    { id: 'offline', label: '离线', dotColor: '#ba1a1a', badge: offlineCount },
  ];

  return (
    <div className="bg-white border border-[#c4c7c8]/50 rounded-[4px] p-3 shadow-xs space-y-2.5 select-none">
      {/* Upper Track: View Mode, Kinetic Toggles, Search & Global Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left Side: View Mode GlideSelect & Unified Kinetics Cluster */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Label */}
          <span className="text-[11px] font-bold text-[#444748] tracking-wider uppercase hidden sm:flex items-center gap-1 shrink-0">
            <span className="material-symbols-outlined text-[15px] text-[#006494]">tune</span>
            视图模式
          </span>

          {/* Glide Select for View Mode (React Bits pattern) */}
          <GlideSelect
            options={viewModeOptions}
            value={viewMode}
            onChange={(mode) => onViewModeChange(mode as 'grid' | 'list' | 'gallery')}
            size="md"
            style={{ backgroundColor: '#fefefe' }}
            ariaLabel="视图切换选择器"
          />

          {/* Unified Kinetics Switch Cluster */}
          <div className="hidden sm:flex items-center gap-1 p-0.5 bg-[#f3f4f6] border border-[#c4c7c8]/40 rounded-[4px]">
            {/* 3D Tilt Toggle */}
            <button
              type="button"
              onClick={onToggleTiltedHover}
              title="切换 React Bits 3D 动力学倾斜与光斑跟随效果"
              className={`h-7 px-2 rounded-[3px] flex items-center gap-1.5 text-[11px] transition-colors cursor-pointer ${
                tiltedHoverEnabled
                  ? 'bg-white text-[#001e30] font-bold shadow-2xs'
                  : 'text-[#5f6368] hover:text-[#1a1c1c]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[14px] ${
                  tiltedHoverEnabled ? 'text-[#006494]' : 'text-[#A8A6A1]'
                }`}
              >
                3d_rotation
              </span>
              <span>3D倾斜</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  tiltedHoverEnabled ? 'bg-[#006494]' : 'bg-[#D3D1CB]'
                }`}
              />
            </button>

            {/* Grid Motion Toggle */}
            <button
              type="button"
              onClick={onToggleGridMotion}
              title="切换 React Bits 卡片网格动力学交替位移"
              className={`h-7 px-2 rounded-[3px] flex items-center gap-1.5 text-[11px] transition-colors cursor-pointer ${
                gridMotionEnabled
                  ? 'bg-white text-[#001e30] font-bold shadow-2xs'
                  : 'text-[#5f6368] hover:text-[#1a1c1c]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[14px] ${
                  gridMotionEnabled ? 'text-[#006494]' : 'text-[#A8A6A1]'
                }`}
              >
                grid_4x4
              </span>
              <span>网格交错</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  gridMotionEnabled ? 'bg-[#006494]' : 'bg-[#D3D1CB]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Right Side: Search Box & High-Priority Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Search */}
          <div className="relative">
            <input
              type="text"
              placeholder="搜索节点或IP..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              style={{ backgroundColor: '#ffffff' }}
              className="h-8 pl-7 pr-7 border border-[#c4c7c8]/50 rounded-[3px] text-[11px] text-[#1a1c1c] placeholder:text-[#747878] focus:outline-none focus:border-[#006494] w-36 sm:w-44 transition-colors"
            />
            <span className="material-symbols-outlined absolute left-1.5 top-2 text-[14px] text-[#747878] pointer-events-none">
              search
            </span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                className="absolute right-2 top-2 text-[12px] text-[#A8A6A1] hover:text-[#71767B] cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          {/* Ping All FuseButton */}
          <FuseButton
            label="测通全网"
            icon="radar"
            fusingLabel="探测中..."
            doneLabel="全网通畅 ✓"
            size="md"
            fuseDuration={1500}
            fuseColor="#006494"
            commitOn="press"
            onCommit={onPingAll}
            title="对全网在线打印机并发执行双向握手"
            className="px-2.5 shadow-2xs"
          />

          {/* Autocut Check FuseButton */}
          <FuseButton
            label="切刀巡检"
            icon="content_cut"
            fusingLabel="自检中..."
            doneLabel="切刀正常 ✓"
            size="md"
            fuseDuration={1800}
            fuseColor="#2C682C"
            commitOn="press"
            onCommit={onAutocutCheck}
            title="对各节点切刀步进电机进行依次巡检行程自检"
            className="px-2.5 shadow-2xs"
          />

          {/* Thermal Studio: 票面样式设计器入口（独立弹窗，零污染副本） */}
          <button
            type="button"
            onClick={onOpenStyleStudio}
            title="打开热敏票面样式设计器（所见即所得排版 / 美学预设 / 机械参数）"
            className="h-8 px-3 bg-white border border-[#7c5cbf]/60 text-[#7c5cbf] hover:bg-[#f4effc] text-[12px] font-semibold rounded-[3px] flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer active:translate-y-px shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">palette</span>
            <span>票面设计器</span>
          </button>

          {/* Primary Action Button: Pair New Printer */}
          <button
            className="h-8 px-3.5 bg-[#006494] text-white hover:bg-[#004e75] text-[12px] font-bold rounded-[3px] flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer active:translate-y-px shrink-0"
            onClick={onOpenPairModal}
            type="button"
            title="广播扫描并添加新的打印机节点"
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            <span>+ 配对新打印机</span>
          </button>
        </div>
      </div>

      {/* Lower Track: Status Bus GlideSelect Filter & Live Cluster Summary */}
      <div className="pt-2.5 border-t border-[#c4c7c8]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {/* Left: Glide Select Status Filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <span className="text-[10px] text-[#5f6368] font-semibold uppercase tracking-wider flex items-center gap-1 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#006494]" />
            状态过滤:
          </span>

          <GlideSelect
            options={statusFilterOptions}
            value={statusFilter}
            onChange={onStatusFilterChange}
            size="sm"
            variant="solid"
            style={{ backgroundColor: '#fbfbfb' }}
            ariaLabel="状态分类筛选器"
          />

          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onStatusFilterChange('all')}
              className="text-[10px] text-[#006494] hover:underline cursor-pointer ml-1 shrink-0"
            >
              重置过滤
            </button>
          )}
        </div>

        {/* Right: Live Filter Indicator Telemetry */}
        <div className="hidden md:flex items-center gap-2 text-[10px] text-[#747878] shrink-0">
          <span>
            已纳管 <b className="text-[#1a1c1c]">{totalPrintersCount}</b> 节点
          </span>
          <span>•</span>
          <span className="text-[#2C682C] font-semibold flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]" />
            {printingCount + standbyCount} 在线就绪
          </span>
        </div>
      </div>
    </div>
  );
};
