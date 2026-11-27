import React from 'react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from './CashRegisterTicker';

export interface TableMetrics {
  total: number;
  idle: number;
  dining: number;
  cleaning: number;
  reserved: number;
  rate: number;
}

interface TableDonutChartProps {
  metrics: TableMetrics;
  statusFilter: 'all' | 'idle' | 'dining' | 'cleaning' | 'reserved';
  onSelectFilter: (status: 'all' | 'idle' | 'dining' | 'cleaning' | 'reserved') => void;
  onSwitchToQueue?: () => void;
  onClose?: () => void;
  queueCount?: number;
}

/**
 * 台位实时态势矩阵卡片 - 严格按照设计图配色与圆角标准
 * rounded-[4px] 圆角、三段式水平分割线、高对比度语义状态色彩与精准进度条
 */
export const TableDonutChart: React.FC<TableDonutChartProps> = ({
  metrics,
  statusFilter,
  onSelectFilter,
  onSwitchToQueue,
  onClose,
  queueCount = 0,
}) => {
  return (
    <div className="bg-white rounded-[4px] border border-[#d3d1cb] p-3 sm:p-3.5 shadow-2xs flex flex-col select-none transition-all">
      {/* Header Row: 态势标题与收拢归一分段操作栏 */}
      <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-[#f1f3f5]">
        <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#111827]">
          <span className="material-symbols-outlined text-[15px] text-[#35404e]">analytics</span>
          <span>台位实时态势</span>
          <span className="tabular-nums text-[10px] text-[#35404e] bg-[#eef3fa] border border-[#c9d8ec] px-1.5 py-0.2 rounded font-bold">
            上座率 {metrics.rate}%
          </span>
        </div>

        <div className="inline-flex items-center rounded-[4px] border border-[#d3d1cb] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
          {onSwitchToQueue && (
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onSwitchToQueue();
              }}
              className="h-6.5 px-2 bg-white hover:bg-[#fdf6e3] text-[#a85b00] text-[10.5px] font-bold cursor-pointer flex items-center gap-1 transition-colors"
              title="进入等位调度工作区"
            >
              <span className="material-symbols-outlined text-[13px]">format_list_bulleted</span>
              <span>等位{queueCount > 0 ? ` (${queueCount})` : ''}</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onClose();
              }}
              className="h-6.5 px-2 bg-white hover:bg-[#F6F6F4] text-[#71767B] hover:text-[#111827] text-[10.5px] font-bold cursor-pointer flex items-center gap-1 transition-colors"
              title="收拢折叠态势卡片"
            >
              <span className="material-symbols-outlined text-[13px]">expand_less</span>
              <span>收拢</span>
            </button>
          )}
        </div>
      </div>
      {/* Row 1: 总台位数 & 空闲待客（从左往右砌筑） */}
      <div className="grid grid-cols-2 gap-4 pb-2 masonry-row-ltr">
        {/* Col 1: 总台位数 */}
        <div
          onClick={() => {
            sound.playTick();
            onSelectFilter('all');
          }}
          className={`flex flex-col cursor-pointer transition-opacity ${
            statusFilter === 'all' ? 'opacity-100' : 'hover:opacity-80'
          }`}
          title="点击查看全部台位"
        >
          <span className="text-[12px] text-[#6b7280]">总台位数</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-[20px] font-bold text-[#111827] font-['Space_Grotesk'] leading-tight">
              <CashRegisterTicker value={metrics.total} />
            </span>
            <span className="text-[12px] text-[#6b7280]">桌</span>
          </div>
        </div>

        {/* Col 2: 空闲待客 */}
        <div
          onClick={() => {
            sound.playTick();
            onSelectFilter(statusFilter === 'idle' ? 'all' : 'idle');
          }}
          className={`flex flex-col cursor-pointer transition-all ${
            statusFilter === 'idle' ? 'opacity-100 ring-1 ring-[#2b593f]/50 rounded-[3px] p-0.5' : 'hover:opacity-80'
          }`}
          title="点击筛选空闲待客台位"
        >
          <span className="flex items-center gap-1.5 text-[12px] text-[#2b593f] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#2b593f] shrink-0"></span>
            <span>空闲待客</span>
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-[20px] font-bold text-[#2b593f] font-['Space_Grotesk'] leading-tight">
              <CashRegisterTicker value={metrics.idle} />
            </span>
            <span className="text-[12px] text-[#6b7280]">桌</span>
          </div>
        </div>
      </div>

      {/* Divider 1 */}
      <div className="border-b border-[#f1f3f5] my-1"></div>

      {/* Row 2: 在席就餐 & 保洁翻台（从左往右砌筑） */}
      <div className="grid grid-cols-2 gap-4 py-2 masonry-row-ltr">
        {/* Col 1: 在席就餐 */}
        <div
          onClick={() => {
            sound.playTick();
            onSelectFilter(statusFilter === 'dining' ? 'all' : 'dining');
          }}
          className={`flex flex-col cursor-pointer transition-all ${
            statusFilter === 'dining' ? 'opacity-100 ring-1 ring-[#3f4a5b]/50 rounded-[3px] p-0.5' : 'hover:opacity-80'
          }`}
          title="点击筛选在席就餐台位"
        >
          <span className="flex items-center gap-1.5 text-[12px] text-[#3f4a5b] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#3f4a5b] shrink-0"></span>
            <span>在席就餐</span>
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-[20px] font-bold text-[#3f4a5b] font-['Space_Grotesk'] leading-tight">
              <CashRegisterTicker value={metrics.dining} />
            </span>
            <span className="text-[12px] text-[#6b7280]">桌</span>
          </div>
        </div>

        {/* Col 2: 保洁翻台 */}
        <div
          onClick={() => {
            sound.playTick();
            onSelectFilter(statusFilter === 'cleaning' ? 'all' : 'cleaning');
          }}
          className={`flex flex-col cursor-pointer transition-all ${
            statusFilter === 'cleaning' ? 'opacity-100 ring-1 ring-[#c26d00]/50 rounded-[3px] p-0.5' : 'hover:opacity-80'
          }`}
          title="点击筛选保洁翻台台位"
        >
          <span className="flex items-center gap-1.5 text-[12px] text-[#c26d00] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#c26d00] shrink-0"></span>
            <span>保洁翻台</span>
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-[20px] font-bold text-[#c26d00] font-['Space_Grotesk'] leading-tight">
              <CashRegisterTicker value={metrics.cleaning} />
            </span>
            <span className="text-[12px] text-[#6b7280]">桌</span>
          </div>
        </div>
      </div>

      {/* Divider 2 */}
      <div className="border-b border-[#f1f3f5] my-1"></div>

      {/* Row 3: 预约锁定 & 实时上座率（从左往右砌筑） */}
      <div className="grid grid-cols-2 gap-4 pt-2 items-end masonry-row-ltr">
        {/* Col 1: 预约锁定 */}
        <div
          onClick={() => {
            sound.playTick();
            onSelectFilter(statusFilter === 'reserved' ? 'all' : 'reserved');
          }}
          className={`flex flex-col cursor-pointer transition-all ${
            statusFilter === 'reserved' ? 'opacity-100 ring-1 ring-[#4a5568]/50 rounded-[3px] p-0.5' : 'hover:opacity-80'
          }`}
          title="点击筛选预约锁定台位"
        >
          <span className="flex items-center gap-1.5 text-[12px] text-[#4a5568] font-bold">
            <span className="w-2 h-2 rounded-full bg-[#4a5568] shrink-0"></span>
            <span>预约锁定</span>
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-[20px] font-bold text-[#4a5568] font-['Space_Grotesk'] leading-tight">
              <CashRegisterTicker value={metrics.reserved} />
            </span>
            <span className="text-[12px] text-[#6b7280]">桌</span>
          </div>
        </div>

        {/* Col 2: 实时上座率 */}
        <div className="flex flex-col">
          <div className="flex items-center justify-between text-[12px] mb-1">
            <span className="text-[#374151] font-medium">实时上座率</span>
            <span className="font-bold text-[#111827] font-['Space_Grotesk'] text-[13px]">
              <CashRegisterTicker value={`${metrics.rate}%`} />
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#e5e7eb] overflow-hidden">
            <div
              className="h-full bg-[#35404e] rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, metrics.rate))}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
