import React, { useState } from 'react';

interface MetricHudProps {
  activeCount: number;
  exceptionRate: string;
  hasCritAlert: boolean;
  critAlertCount: number;
  slaMin: number;
  kitchenLoad: number;
  recoveryRate: string;
}

export const MetricHud: React.FC<MetricHudProps> = ({
  activeCount,
  exceptionRate,
  hasCritAlert,
  critAlertCount,
  slaMin,
  kitchenLoad,
  recoveryRate,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  if (isCollapsed) {
    return (
      <section className="w-full bg-white border-b border-[#e5e7eb] px-6 h-9 flex items-center justify-between text-[12px]">
        <div className="flex items-center gap-4 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="h-6 px-2 rounded-[3px] glass-btn-primary text-[11px] leading-none font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined">
              expand_more
            </span>
            <span className="leading-none">展开核心遥测看板</span>
          </button>

          <div className="flex items-center gap-3 tabular-nums text-[11.5px] text-[#5a5854]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f]"></span>
              <span>在途活跃运单:</span>
              <strong className="text-[#111827]">0{activeCount}</strong>
            </span>
            <span className="text-[#d3d1cb]">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span>调度异常波动:</span>
              <strong className="text-[#a01616]">{exceptionRate}</strong>
              <span className="text-[#a01616] text-[11px]">({critAlertCount}单高危)</span>
            </span>
            <span className="text-[#d3d1cb]">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span>平均介入耗时:</span>
              <strong className="text-[#111827]">{slaMin}min</strong>
            </span>
            <span className="text-[#d3d1cb]">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span>后厨产能负荷:</span>
              <strong className="text-[#111827]">{kitchenLoad}%</strong>
            </span>
            <span className="text-[#d3d1cb]">|</span>
            <span className="inline-flex items-center gap-1.5">
              <span>中枢自愈率:</span>
              <strong className="text-[#3f4a5b]">{recoveryRate}</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="text-[11px] leading-none tabular-nums text-[#3f4a5b] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 ml-3"
        >
          <span className="leading-none">取消收纳</span>
          <span className="material-symbols-outlined">
            unfold_more
          </span>
        </button>
      </section>
    );
  }

  return (
    <section className="w-full bg-white border-b border-[#e5e7eb] relative">
      <div className="grid grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#e5e7eb] px-6 py-3">
        {/* Metric 1: 在途与备餐运单 */}
        <div className="col-span-6 md:col-span-2 pr-4 py-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#71767b]">
            <span className="font-medium whitespace-nowrap">在途活跃运单</span>
            <span className="flex items-center gap-1 text-[11px] text-[#2b593f] tabular-nums shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f]"></span>
              在线
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="tabular-nums text-[24px] text-[#111827] font-bold tracking-tight leading-none">
              0{activeCount}
            </span>
            <span className="text-[12px] text-[#71767b] whitespace-nowrap">
              · 全节点接入
            </span>
          </div>
        </div>

        {/* Metric 2: 调度异常率 */}
        <div className="col-span-6 md:col-span-2 px-4 py-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#71767b]">
            <span className="font-medium whitespace-nowrap">调度异常波动</span>
            <span className="text-[11px] text-[#a01616] tabular-nums font-semibold shrink-0">
              高危关注
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="tabular-nums text-[24px] text-[#a01616] font-bold tracking-tight leading-none">
              {exceptionRate}
            </span>
            <span className="text-[12px] text-[#a01616] font-medium flex items-center gap-1 whitespace-nowrap">
              {hasCritAlert && <span className="w-1.5 h-1.5 rounded-full bg-[#a01616]"></span>}
              {critAlertCount} 单高危预警
            </span>
          </div>
        </div>

        {/* Metric 3: 仲裁响应耗时 */}
        <div className="col-span-6 md:col-span-2 px-4 py-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#71767b]">
            <span className="font-medium whitespace-nowrap">平均介入耗时</span>
            <span className="text-[11px] text-[#71767b] tabular-nums shrink-0">RTK &lt; 2m</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="tabular-nums text-[24px] text-[#111827] font-bold tracking-tight leading-none">
              {slaMin}
              <span className="text-[13px] font-normal text-[#71767b] ml-0.5">min</span>
            </span>
            <span className="text-[12px] text-[#3f4a5b] font-medium whitespace-nowrap">
              · 99.4% 合规
            </span>
          </div>
        </div>

        {/* Metric 4: 热厨产能负荷 */}
        <div className="col-span-6 md:col-span-2 px-4 py-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#71767b]">
            <span className="font-medium whitespace-nowrap">后厨产能负荷</span>
            <span className="text-[11px] tabular-nums text-[#3f4a5b] font-semibold shrink-0">
              运行平稳
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="tabular-nums text-[24px] text-[#111827] font-bold tracking-tight leading-none">
              {kitchenLoad}%
            </span>
            <span className="text-[12px] text-[#71767b] whitespace-nowrap">
              · 双烤架在线
            </span>
          </div>
        </div>

        {/* Metric 5: 异常归因分布 */}
        <div className="col-span-12 md:col-span-4 pl-4 py-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#71767b]">
            <span className="font-medium truncate">
              异常归因分布与中枢自愈率
            </span>
            <span className="tabular-nums text-[11px] text-[#111827] font-semibold whitespace-nowrap">
              自愈率 {recoveryRate}
            </span>
          </div>

          {/* Stacked bar */}
          <div className="w-full flex h-2 rounded-[2px] overflow-hidden bg-[#f6f6f4] my-1.5">
            <div className="bg-[#a01616] w-[45%]" title="路况驻留 45%"></div>
            <div className="bg-[#3f4a5b] w-[30%]" title="后厨超时 30%"></div>
            <div className="bg-[#71767b] w-[15%]" title="恒温待取 15%"></div>
            <div className="bg-[#d3d1cb] w-[10%]" title="其他 10%"></div>
          </div>

          <div className="flex items-center justify-between text-[11px] tabular-nums text-[#71767b]">
            <div className="flex items-center gap-3 whitespace-nowrap">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-[1px] bg-[#a01616]"></span>
                路况驻留 45%
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-[1px] bg-[#3f4a5b]"></span>
                后厨超时 30%
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-[1px] bg-[#71767b]"></span>
                恒温待取 15%
              </span>
            </div>
            <span className="text-[#a01616] font-semibold whitespace-nowrap shrink-0">
              1 高危 · 2 预警
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Drawer Control Strip */}
      <div className="px-6 py-1 bg-[#fcfcfb] border-t border-[#f6f6f4] flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          className="h-5 px-2 rounded-[3px] text-[11px] leading-none tabular-nums text-[#5a5854] hover:text-[#3f4a5b] hover:bg-white border border-transparent hover:border-[#d3d1cb] inline-flex items-center gap-1 transition cursor-pointer"
        >
          <span className="material-symbols-outlined text-[#3f4a5b]">
            keyboard_arrow_up
          </span>
          <span className="leading-none">收纳隐藏遥测指标看板</span>
        </button>
        <span className="text-[10.5px] tabular-nums text-[#8a9096]">
          TELEMETRY HUD · CLICK TO STOW
        </span>
      </div>
    </section>
  );
};
