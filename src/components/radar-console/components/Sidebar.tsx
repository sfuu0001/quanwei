import React from 'react';
import { ChannelType } from '../types/radar';

interface SidebarTelemetry {
  activeCount: number;
  exceptionRate: string;
  hasCritAlert: boolean;
  critAlertCount: number;
  slaMin: number;
  kitchenLoad: number;
  recoveryRate: string;
}

interface SidebarProps {
  activeChannel: ChannelType;
  onSelectChannel: (channel: ChannelType) => void;
  counts: Record<ChannelType, string | number>;
  onInspectAudit: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  telemetry?: SidebarTelemetry;
  /** 嵌入商家端内容区：fixed 视口定位 → sticky 弹性子项（随内容区滚动，不遮挡商家端侧栏） */
  embedded?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeChannel,
  onSelectChannel,
  counts,
  onInspectAudit,
  isCollapsed = false,
  onToggleCollapse,
  embedded = false,
  telemetry = {
    activeCount: 8,
    exceptionRate: '1.42%',
    hasCritAlert: true,
    critAlertCount: 4,
    slaMin: 1.8,
    kitchenLoad: 45,
    recoveryRate: '88.4%',
  },
}) => {
  const [internalCollapsed, setInternalCollapsed] = React.useState(false);
  const [isTelemetryFolded, setIsTelemetryFolded] = React.useState(false);
  const collapsed = onToggleCollapse ? isCollapsed : internalCollapsed;
  const handleToggle = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const navItems: { id: ChannelType; label: string; icon: string; count: string | number; isOk?: boolean }[] = [
    { id: 'all', label: '全链监控', icon: 'account_tree', count: counts.all || '07' },
    { id: 'intake_timeout', label: '接单兜底', icon: 'notifications_active', count: counts.intake_timeout || '01' },
    { id: 'kitchen_sla', label: '后厨重制', icon: 'skillet', count: counts.kitchen_sla || '02' },
    { id: 'courier_dispatch', label: '骑手重调', icon: 'published_with_changes', count: counts.courier_dispatch || '01' },
    { id: 'transit_exception', label: '在途异常', icon: 'two_wheeler', count: counts.transit_exception || '03' },
    { id: 'refund_dispute', label: '退款仲裁', icon: 'gavel', count: counts.refund_dispute || '01' },
    { id: 'node_audit', label: '巡检审计', icon: 'verified_user', count: 'OK', isOk: true },
  ];

  return (
    <aside
      className={`${
        embedded ? 'sticky top-0 h-screen shrink-0 z-30' : 'fixed left-0 top-0 h-full z-50'
      } ${
        collapsed ? 'w-14' : 'w-60'
      } bg-[#ffffff] flex flex-col justify-between border-r border-[#e2e8f0]/90 shadow-[4px_0_24px_-4px_rgba(15,23,42,0.05)] transition duration-normal overflow-y-auto overflow-x-hidden`}
    >
      <div className="flex flex-col">
        {/* Collapse / Expand Toggle Switch Bar */}
        <div
          className={`h-14 ${
            collapsed ? 'px-2 justify-center' : 'px-3.5 justify-between'
          } flex items-center border-b border-[#e2e8f0]/85 bg-white/65 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] shrink-0`}
        >
          {!collapsed && (
            <span className="inline-flex items-center gap-1.5 text-[12px] leading-none font-mono tabular-nums font-semibold text-[#444748] truncate">
              <span className="material-symbols-outlined text-[#006494]">tune</span>
              <span className="leading-none">侧栏导航</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={!collapsed}
            title={collapsed ? '展开侧边导航栏' : '折叠侧边导航栏'}
            className="h-7 px-2 rounded-full bg-white/80 backdrop-blur-md border border-[#cbd5e1]/85 hover:border-[#006494] text-[11.5px] leading-none font-mono tabular-nums text-[#1a1c1c] hover:text-[#006494] inline-flex items-center gap-1.5 cursor-pointer transition shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.04)] shrink-0"
          >
            <span className="material-symbols-outlined text-[#006494]">
              {collapsed ? 'left_panel_open' : 'left_panel_close'}
            </span>
            {!collapsed && (
              <>
                <span className="leading-none font-medium">折叠</span>
                <span className="w-6 h-3.5 rounded-full bg-[#006494] p-0.5 inline-flex items-center justify-end transition-colors">
                  <span className="w-2.5 h-2.5 rounded-full bg-white shadow-2xs"></span>
                </span>
              </>
            )}
          </button>
        </div>

        {/* Navigation list */}
        <nav className="flex flex-col">
          {navItems.map((item) => {
            const isActive = activeChannel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? `${item.label} (${item.count})` : undefined}
                onClick={() => {
                  onSelectChannel(item.id);
                  if (item.isOk) {
                    onInspectAudit();
                  }
                }}
                className={`flex items-center ${
                  collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
                } transition border-b border-[#e2e8f0]/75 text-left text-[12.5px] cursor-pointer whitespace-nowrap backdrop-blur-md ${
                  isActive
                    ? 'bg-[#f8f8f8] text-[#0f172a] font-bold shadow-[inset_3px_0_0_#0085c3,inset_0_1px_0_rgba(255,255,255,0.95)]'
                    : 'bg-white/50 text-[#444748] hover:bg-white/85 hover:text-[#1a1c1c] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
                }`}
              >
                <span
                  className={`inline-flex items-center ${
                    collapsed ? 'justify-center' : 'gap-2 min-w-0 pr-2'
                  } text-[12.5px] leading-none`}
                >
                  <span
                    className={`material-symbols-outlined shrink-0 ${
                      isActive ? 'text-[#006494]' : 'text-[#64748b]'
                    }`}
                  >
                    {item.icon.toLowerCase()}
                  </span>
                  {!collapsed && <span className="truncate leading-none">{item.label}</span>}
                </span>
                {!collapsed && (
                  <span
                    className={`min-w-[24px] h-[22px] px-1.5 inline-flex items-center justify-center rounded-[3px] font-mono tabular-nums text-[10.5px] leading-none font-bold shrink-0 border backdrop-blur-md ${
                      isActive
                        ? 'bg-white/90 border-[#0085c3]/40 text-[#006494] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(0,100,148,0.08)]'
                        : 'bg-white/75 border-[#cbd5e1]/85 text-[#1a1c1c] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Minimalist Telemetry Grid (Stowed into Sidebar - Frosted Glass Card Container) */}
        {!collapsed ? (
          <div className="p-2.5 bg-white/40 backdrop-blur-xl border-b border-[#e2e8f0]/85 select-none">
            <div className="glass-card rounded-[6px] overflow-hidden border border-[#e2e8f0]/90 bg-white/65 backdrop-blur-2xl shadow-[0_4px_16px_-2px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.95)]">
              {/* Section Header */}
              <div
                onClick={() => setIsTelemetryFolded((prev) => !prev)}
                className="px-3 py-2 bg-white/75 backdrop-blur-xl border-b border-[#e2e8f0]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex items-center justify-between text-[11px] leading-none font-mono tabular-nums text-[#475569] cursor-pointer hover:bg-white/90 transition-colors"
                title={isTelemetryFolded ? '展开核心遥测看板' : '收起核心遥测看板'}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f172a]">
                  <span className="material-symbols-outlined text-[#006494]">grid_view</span>
                  <span className="leading-none">核心遥测看板</span>
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#f0fdf4]/90 border border-[#bbf7d0]/80 text-[9.5px] text-[#16a34a] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]"></span>
                    <span>LIVE</span>
                  </span>
                  <span className="material-symbols-outlined text-[#64748b] text-[13px]">
                    {isTelemetryFolded ? 'expand_more' : 'expand_less'}
                  </span>
                </div>
              </div>

              {!isTelemetryFolded && (
                <>
                  {/* 2x2 Minimalist Frosted Glass Metric Grid */}
                  <div className="p-2 grid grid-cols-2 gap-1.5 bg-white/45 backdrop-blur-md border-b border-[#e2e8f0]/80">
                    {/* Cell 1: 在途活跃运单 */}
                    <div
                      onClick={() => onSelectChannel('all')}
                      className="p-2.5 rounded-[4px] glass-inner bg-white/75 hover:bg-white/95 backdrop-blur-md border border-[#e2e8f0]/90 flex flex-col justify-between gap-1.5 transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_3px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between text-[10.5px] leading-none text-[#64748b]">
                        <span className="truncate font-medium">在途活跃</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] shrink-0"></span>
                      </div>
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-mono tabular-nums text-[17px] font-bold text-[#0f172a] leading-none tracking-tight">
                          {String(telemetry.activeCount).padStart(2, '0')}
                        </span>
                        <span className="text-[10px] text-[#64748b] leading-none whitespace-nowrap">
                          全节点
                        </span>
                      </div>
                    </div>

                    {/* Cell 2: 调度异常波动 */}
                    <div
                      onClick={() => onSelectChannel('transit_exception')}
                      className="p-2.5 rounded-[4px] glass-inner bg-white/75 hover:bg-white/95 backdrop-blur-md border border-[#e2e8f0]/90 flex flex-col justify-between gap-1.5 transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_3px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between text-[10.5px] leading-none text-[#64748b]">
                        <span className="truncate font-medium">异常波动</span>
                        <span className="text-[10px] text-[#dc2626] font-mono tabular-nums font-semibold shrink-0">
                          高危
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-0.5">
                        <span className="font-mono tabular-nums text-[16px] font-bold text-[#dc2626] leading-none tracking-tight">
                          {telemetry.exceptionRate}
                        </span>
                        <span className="text-[9.5px] text-[#dc2626] font-medium leading-none whitespace-nowrap">
                          {telemetry.critAlertCount}单预警
                        </span>
                      </div>
                    </div>

                    {/* Cell 3: 平均介入耗时 */}
                    <div
                      onClick={() => onSelectChannel('intake_timeout')}
                      className="p-2.5 rounded-[4px] glass-inner bg-white/75 hover:bg-white/95 backdrop-blur-md border border-[#e2e8f0]/90 flex flex-col justify-between gap-1.5 transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_3px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between text-[10.5px] leading-none text-[#64748b]">
                        <span className="truncate font-medium">平均介入</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#64748b] shrink-0">
                          &lt;2m
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-0.5">
                        <span className="font-mono tabular-nums text-[16px] font-bold text-[#0f172a] leading-none tracking-tight">
                          {telemetry.slaMin}
                          <span className="text-[10.5px] font-normal text-[#64748b] ml-0.5">m</span>
                        </span>
                        <span className="text-[9.5px] text-[#006494] font-medium leading-none whitespace-nowrap">
                          99.4%合规
                        </span>
                      </div>
                    </div>

                    {/* Cell 4: 后厨产能负荷 */}
                    <div
                      onClick={() => onSelectChannel('kitchen_sla')}
                      className="p-2.5 rounded-[4px] glass-inner bg-white/75 hover:bg-white/95 backdrop-blur-md border border-[#e2e8f0]/90 flex flex-col justify-between gap-1.5 transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_3px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between text-[10.5px] leading-none text-[#64748b]">
                        <span className="truncate font-medium">后厨负荷</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#006494] font-semibold shrink-0">
                          平稳
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-mono tabular-nums text-[17px] font-bold text-[#0f172a] leading-none tracking-tight">
                          {telemetry.kitchenLoad}%
                        </span>
                        <span className="text-[10px] text-[#64748b] leading-none whitespace-nowrap">
                          双烤架
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Cell 5 (Full-Width): 异常归因分布与中枢自愈率 */}
                  <div className="p-2.5 flex flex-col gap-2 bg-white/70 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
                    <div className="flex items-center justify-between text-[11px] leading-none">
                      <span className="text-[#475569] font-medium truncate">
                        异常归因与中枢自愈率
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#006494] font-bold shrink-0">
                        {telemetry.recoveryRate}
                      </span>
                    </div>

                    {/* Minimalist Stacked Bar */}
                    <div className="w-full flex h-1.5 rounded-full overflow-hidden bg-[#f1f5f9]/90 p-[0.5px] border border-[#e2e8f0]/70">
                      <div className="bg-[#dc2626] w-[45%]" title="路况驻留 45%"></div>
                      <div className="bg-[#006494] w-[30%]" title="后厨超时 30%"></div>
                      <div className="bg-[#64748b] w-[15%]" title="恒温待取 15%"></div>
                      <div className="bg-[#cbd5e1] w-[10%]" title="其他 10%"></div>
                    </div>

                    {/* Compact 2x2 Legend Grid */}
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] leading-none font-mono tabular-nums text-[#64748b]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#dc2626] shrink-0"></span>
                        <span>路况驻留 45%</span>
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#006494] shrink-0"></span>
                        <span>后厨超时 30%</span>
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#64748b] shrink-0"></span>
                        <span>恒温待取 15%</span>
                      </span>
                      <span className="text-[#dc2626] font-semibold truncate text-right">
                        1高危 · 2预警
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Collapsed Sidebar Compact Telemetry Strip */
          <div className="flex flex-col divide-y divide-[#e2e8f0]/80 border-b border-[#e2e8f0]/80 bg-white/55 backdrop-blur-md font-mono tabular-nums text-[10px] text-center">
            <div className="py-2 px-1" title={`在途活跃运单: 0${telemetry.activeCount}`}>
              <div className="text-[#64748b] text-[9px] leading-none">活跃</div>
              <div className="font-bold text-[#0f172a] text-[11px] mt-0.5 leading-none">
                {String(telemetry.activeCount).padStart(2, '0')}
              </div>
            </div>
            <div className="py-2 px-1" title={`调度异常波动: ${telemetry.exceptionRate}`}>
              <div className="text-[#64748b] text-[9px] leading-none">异常</div>
              <div className="font-bold text-[#dc2626] text-[10px] mt-0.5 leading-none">
                {telemetry.exceptionRate}
              </div>
            </div>
            <div className="py-2 px-1" title={`后厨产能负荷: ${telemetry.kitchenLoad}%`}>
              <div className="text-[#64748b] text-[9px] leading-none">负荷</div>
              <div className="font-bold text-[#0f172a] text-[10px] mt-0.5 leading-none">
                {telemetry.kitchenLoad}%
              </div>
            </div>
            <div className="py-2 px-1" title={`中枢自愈率: ${telemetry.recoveryRate}`}>
              <div className="text-[#64748b] text-[9px] leading-none">自愈</div>
              <div className="font-bold text-[#006494] text-[10px] mt-0.5 leading-none">
                {telemetry.recoveryRate}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
