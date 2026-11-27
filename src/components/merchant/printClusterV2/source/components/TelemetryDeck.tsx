import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Layers, Activity } from 'lucide-react';
import { PrinterNode } from '../types';

interface TelemetryDeckProps {
  printers: PrinterNode[];
  latencyAvg: number | null;
  spoolerPendingCount: number;
  spoolerPendingKb: number;
}

export const TelemetryDeck: React.FC<TelemetryDeckProps> = ({
  printers,
  latencyAvg,
  spoolerPendingCount,
  spoolerPendingKb,
}) => {
  // Collapsed / Docked storage state
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('urban_radar_telemetry_docked') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('urban_radar_telemetry_docked', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const onlineCount = printers.filter(
    (p) =>
      p.status === 'PRINTING' ||
      p.status === 'STANDBY' ||
      p.status === 'GAP_LOCKED' ||
      p.status === 'LOW_PAPER'
  ).length;
  const totalSlots = printers.length;
  const idleCount = printers.filter((p) => p.status === 'IDLE_SLOT').length;
  const availRate = ((onlineCount / Math.max(totalSlots, 1)) * 100).toFixed(1);

  // Consumable aggregate calculation (excluding empty slots)
  const activePrinters = printers.filter((p) => p.status !== 'IDLE_SLOT');
  const totalPaper = activePrinters.reduce((acc, curr) => acc + curr.paperRemaining, 0);
  const aggPaper = activePrinters.length > 0 ? (totalPaper / activePrinters.length).toFixed(1) : '0.0';
  const lowPaperCount = printers.filter(
    (p) => p.paperRemaining < 20 && p.status !== 'IDLE_SLOT'
  ).length;
  const lowPaperItem = printers.find(
    (p) => p.paperRemaining < 20 && p.status !== 'IDLE_SLOT'
  );

  return (
    <div className="w-full transition duration-slow ease-in-out select-none">
      {/* COLLAPSED COMPACT DOCK VIEW (收纳紧凑态) */}
      {isCollapsed ? (
        <div className="w-full bg-white border border-[#c4c7c8]/50 rounded-[4px] px-3 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 text-[11px] animate-in fade-in duration-normal">
          {/* Left Title & Status Pills */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-[#006494] font-bold uppercase tracking-wider text-[11px]">
              <Activity size={14} className="animate-pulse" />
              <span>四维遥测指标</span>
              <span className="px-1.5 py-0.2 bg-[#cbe6ff] text-[#001e30] text-[9px] rounded font-bold">
                已收纳
              </span>
            </span>

            <span className="text-[#c4c7c8] hidden sm:inline">|</span>

            {/* Metric 1 Pill: Topology */}
            <div className="flex items-center gap-1.5 bg-[#f3f4f6] px-2 py-0.5 rounded-[3px] border border-[#c4c7c8]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]" />
              <span className="text-[#5f6368]">拓扑:</span>
              <b className="text-[#1a1c1c]">{onlineCount}/{totalSlots} 在线</b>
              <span className="text-[#006494] text-[10px]">({availRate}%)</span>
            </div>

            {/* Metric 2 Pill: Spooler Buffer */}
            <div className="flex items-center gap-1.5 bg-[#f3f4f6] px-2 py-0.5 rounded-[3px] border border-[#c4c7c8]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#006494]" />
              <span className="text-[#5f6368]">队列:</span>
              <b className="text-[#1a1c1c]">{spoolerPendingCount} PEN</b>
              <span className="text-[#2C682C] text-[10px]">
                {spoolerPendingCount === 0 ? 'ZERO LOSS' : `${spoolerPendingKb}KB`}
              </span>
            </div>

            {/* Metric 3 Pill: Latency */}
            <div className="flex items-center gap-1.5 bg-[#f3f4f6] px-2 py-0.5 rounded-[3px] border border-[#c4c7c8]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#006494]" />
              <span className="text-[#5f6368]">延迟:</span>
              <b className="text-[#1a1c1c] tabular-nums">
                {latencyAvg === null ? '未采样' : `${latencyAvg.toFixed(1)}ms`}
              </b>
              <span className="text-[#5f6368] text-[10px]">AVG</span>
            </div>

            {/* Metric 4 Pill: Consumable */}
            <div
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] border ${
                lowPaperCount > 0
                  ? 'bg-[#fdf6e3] border-[#D97706]/40 text-[#92400E]'
                  : 'bg-[#f3f4f6] border-[#c4c7c8]/30 text-[#1a1c1c]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  lowPaperCount > 0 ? 'bg-[#D97706] animate-pulse' : 'bg-[#2C682C]'
                }`}
              />
              <span className="text-[#5f6368]">存纸:</span>
              <b className={lowPaperCount > 0 ? 'text-[#B45309]' : 'text-[#1a1c1c]'}>
                {aggPaper}%
              </b>
              {lowPaperCount > 0 && (
                <span className="text-[10px] text-[#D97706] font-bold">
                  ({lowPaperCount}台待换)
                </span>
              )}
            </div>
          </div>

          {/* Right Expand Button */}
          <button
            type="button"
            onClick={toggleCollapse}
            className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#f3f4f6] border border-[#c4c7c8]/60 hover:border-[#006494] text-[#006494] font-bold rounded-[3px] shadow-2xs transition-colors cursor-pointer shrink-0 active:translate-y-px"
          >
            <span>展开四维看板</span>
            <ChevronDown size={13} />
          </button>
        </div>
      ) : (
        /* EXPANDED 4-CARD FULL DECK (展开完整态) */
        <div className="space-y-1.5 animate-in fade-in duration-normal">
          {/* Top subtle storage dock toggle bar */}
          <div className="flex items-center justify-between px-0.5 text-[10px] text-[#5f6368]">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#006494]" />
              <span className="font-bold text-[#444748] uppercase tracking-wider">
                集群核心运行指标 (4-NODE TELEMETRY)
              </span>
            </div>

            <button
              type="button"
              onClick={toggleCollapse}
              title="点击收纳为单行紧凑状态条，释放更多卡片浏览空间"
              className="flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-[#f3f4f6] border border-[#c4c7c8]/50 hover:border-[#006494] text-[#444748] hover:text-[#006494] rounded-[3px] transition-colors cursor-pointer shadow-2xs"
            >
              <Layers size={11} />
              <span>收纳指标看板</span>
              <ChevronUp size={12} />
            </button>
          </div>

          {/* 4 Major KPI Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Metric 1: Cluster Nodes */}
            <div className="bg-white border border-[#c4c7c8]/40 rounded-[3px] p-3 flex flex-col justify-between shadow-2xs relative overflow-hidden">
              <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full bg-[#006494]/5 pointer-events-none anim-radar-ping" />
              <div className="flex items-center justify-between">
                <span className=" text-[11px] uppercase tracking-wider text-[#444748] flex items-center gap-1.5 font-semibold">
                  <span className="relative flex h-2 w-2">
                    <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#2C682C] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2C682C]" />
                  </span>
                  CLUSTER_NODES // 拓扑状态
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#cbe6ff] text-[#001e30] font-semibold anim-pulse-badge">
                  {availRate}% AVAIL
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] text-[#1a1c1c] font-bold leading-none">
                    {onlineCount}
                  </span>
                  <span className=" text-[14px] text-[#444748] font-semibold">
                    / {totalSlots} ONLINE
                  </span>
                </div>
                <span className="text-[11px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-[#006494] anim-probe-spin">
                    lan
                  </span>
                  {idleCount > 0 ? `${idleCount}台待配对槽位` : '槽位全部分配'}
                </span>
              </div>
              <div className="mt-2.5 h-1 w-full bg-[#e8e8e8] rounded-full overflow-hidden relative">
                <div
                  className="h-full bg-[#006494] rounded-full relative overflow-hidden transition duration-500"
                  style={{ width: `${(onlineCount / Math.max(totalSlots, 1)) * 100}%` }}
                >
                  <span className="absolute inset-0 bg-white/30 anim-pulse-badge" />
                </div>
              </div>
            </div>

            {/* Metric 2: Spooler Buffer */}
            <div className="bg-white border border-[#c4c7c8]/40 rounded-[3px] p-3 flex flex-col justify-between shadow-2xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className=" text-[11px] uppercase tracking-wider text-[#444748] flex items-center gap-1.5 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#006494]" />
                  SPOOLER_BUFFER // 打印队列
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#EEF7EE] text-[#2C682C] border border-[#C6E2C6] font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C] animate-pulse" />
                  {spoolerPendingCount === 0 ? 'ZERO LOSS' : `${spoolerPendingCount} QUEUED`}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] text-[#1a1c1c] font-bold leading-none">
                    {spoolerPendingCount}
                  </span>
                  <span className=" text-[14px] text-[#444748] font-semibold">
                    PEN / {spoolerPendingKb} KB
                  </span>
                </div>
                <span className="text-[11px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px] text-[#006494]">speed</span>
                  MAX 256 KB 缓冲区保活
                </span>
              </div>
              <div className="mt-2.5 h-1 w-full bg-[#e8e8e8] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#006494] transition duration-slow"
                  style={{ width: `${Math.min((spoolerPendingKb / 256) * 100, 100)}%` }}
                />
              </div>
            </div>

            {/* Metric 3: RTK Dispatch Latency */}
            <div className="bg-white border border-[#c4c7c8]/40 rounded-[3px] p-3 flex flex-col justify-between shadow-2xs relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className=" text-[11px] uppercase tracking-wider text-[#444748] flex items-center gap-1.5 font-semibold">
                  <span className="relative flex h-2 w-2">
                    <span className="anim-radar-wave absolute inline-flex h-full w-full rounded-full bg-[#006494] opacity-60" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#006494]" />
                  </span>
                  RTK-DISPATCH // 出纸延迟
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#e8e8e8] text-[#1a1c1c] font-semibold">
                  CAN 500Kbps
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] text-[#1a1c1c] font-bold leading-none tabular-nums">
                    {latencyAvg === null ? '—' : latencyAvg.toFixed(1)}
                  </span>
                  <span className=" text-[14px] text-[#444748] font-semibold">ms AVG</span>
                </div>
                <span className="text-[11px] text-[#444748] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px] text-[#006494] anim-pulse-badge">
                    sync_alt
                  </span>
                  J1939 SYNC 双向流转
                </span>
              </div>
              <div className="mt-2.5 h-1 w-full bg-[#e8e8e8] rounded-full overflow-hidden relative">
                <div
                  className="h-full bg-[#006494] rounded-full transition duration-slow"
                  style={{
                    width: `${latencyAvg === null ? 0 : Math.min((latencyAvg / 50) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Metric 4: Consumable Status */}
            <div
              className={`bg-white border rounded-[3px] p-3 flex flex-col justify-between shadow-2xs relative overflow-hidden transition ${
                lowPaperCount > 0
                  ? 'border-[#D97706]/50 anim-amber-glow'
                  : 'border-[#c4c7c8]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={` text-[11px] uppercase tracking-wider flex items-center gap-1.5 font-semibold ${
                    lowPaperCount > 0 ? 'text-[#B45309]' : 'text-[#444748]'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span
                      className={`anim-radar-wave absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        lowPaperCount > 0 ? 'bg-[#D97706]' : 'bg-[#2C682C]'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        lowPaperCount > 0 ? 'bg-[#D97706]' : 'bg-[#2C682C]'
                      }`}
                    />
                  </span>
                  CONSUMABLE // 纸卷存量
                </span>
                {lowPaperCount > 0 ? (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#ffdad6] text-[#93000a] font-semibold anim-warning-shake flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] animate-pulse" />
                    {lowPaperCount} 台待更换
                  </span>
                ) : (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#EEF7EE] text-[#2C682C] font-semibold">
                    全部充足
                  </span>
                )}
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] text-[#1a1c1c] font-bold leading-none tabular-nums">
                    {aggPaper}
                  </span>
                  <span className=" text-[14px] text-[#444748] font-semibold">% AGG</span>
                </div>
                {lowPaperItem ? (
                  <span className="text-[11px] text-[#B45309] font-semibold flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-[13px] anim-pulse-badge">
                      priority_high
                    </span>
                    {lowPaperItem.name.split(' ')[0]} {lowPaperItem.paperRemaining}% 低纸卷报警
                  </span>
                ) : (
                  <span className="text-[11px] text-[#2C682C] font-semibold flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    各档口存纸健康
                  </span>
                )}
              </div>
              <div className="mt-2.5 h-1 w-full bg-[#e8e8e8] rounded-full overflow-hidden">
                <div
                  className={`h-full transition duration-500 ${
                    Number(aggPaper) < 30
                      ? 'bg-[#ba1a1a]'
                      : Number(aggPaper) < 60
                      ? 'bg-[#D97706]'
                      : 'bg-[#006494]'
                  }`}
                  style={{ width: `${Math.min(Number(aggPaper), 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
