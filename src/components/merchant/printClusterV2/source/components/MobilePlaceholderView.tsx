import React, { useState } from 'react';
import { Monitor, Smartphone, ShieldCheck, ChevronRight, RefreshCw, Cpu } from 'lucide-react';

interface MobilePlaceholderViewProps {
  onlineCount: number;
  totalCount: number;
  onForceDesktopPreview?: () => void;
}

export const MobilePlaceholderView: React.FC<MobilePlaceholderViewProps> = ({
  onlineCount,
  totalCount,
  onForceDesktopPreview,
}) => {
  const [showTechDetails, setShowTechDetails] = useState(false);

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-[#1a1c1c] flex flex-col justify-between p-4 font-sans select-none">
      {/* Top Header */}
      <header className="flex items-center justify-between pb-3 border-b border-[#c4c7c8]/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[3px] bg-[#006494] flex items-center justify-center text-white shadow-sm shrink-0">
            <span className="material-symbols-outlined text-[18px]">router</span>
          </div>
          <div>
            <h1 className="font-['Space_Grotesk'] text-[15px] font-bold tracking-tight text-[#1a1c1c]">
              URBAN RADAR
            </h1>
            <p className="text-[10px] text-[#444748]">
              HARDWARE CLUSTER HUB
            </p>
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-[2px] bg-[#cbe6ff] text-[#001e30] text-[10px] font-bold">
          双端隔离策略
        </span>
      </header>

      {/* Main Center Placeholder Card */}
      <main className="my-auto py-6 flex flex-col items-center text-center max-w-sm mx-auto w-full">
        {/* Visual Device Isolation Graphic */}
        <div className="relative mb-6">
          <div className="w-20 h-20 rounded-2xl bg-white border border-[#c4c7c8]/50 shadow-md flex items-center justify-center relative">
            <Smartphone size={38} className="text-[#006494]" />
            <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#c26d00] text-white flex items-center justify-center text-[10px] font-bold shadow-xs">
              !
            </div>
          </div>
          <div className="absolute -bottom-2 -right-4 w-12 h-12 rounded-xl bg-[#006494] text-white flex items-center justify-center shadow-md border-2 border-white">
            <Monitor size={22} />
          </div>
        </div>

        {/* Status Badge */}
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eef3fa] border border-[#c9d8ec] text-[#006494] text-[11px] font-semibold mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-[#006494] animate-pulse" />
          <span>DESKTOP ONLY // 手机端占位符生效</span>
        </div>

        {/* Title */}
        <h2 className="text-[18px] font-bold text-[#1a1c1c] tracking-tight mb-2">
          移动端安全占位视图
        </h2>

        {/* Description */}
        <p className="text-[13px] text-[#444748] leading-relaxed mb-5">
          本页面为工业级档口打印集群配对与硬件管理中枢，集成 6 路多协议总线探针与 3D 动力学矩阵。
          为保证工效学操作精度，系统已执行<span className="font-semibold text-[#006494]">双端隔离策略</span>，请使用桌面端或工控宽屏终端访问。
        </p>

        {/* Cluster Telemetry Glance */}
        <div className="w-full bg-white border border-[#c4c7c8]/50 rounded-[4px] p-3 text-left shadow-xs mb-4">
          <div className="flex items-center justify-between text-[11px] text-[#444748] pb-2 border-b border-[#e1e3e4]">
            <span className="flex items-center gap-1">
              <Cpu size={13} className="text-[#006494]" />
              后台硬件集群监听中
            </span>
            <span className="text-[#2C682C] font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2C682C]"></span>
              {onlineCount}/{totalCount} 节点在线
            </span>
          </div>

          <div className="pt-2.5 grid grid-cols-2 gap-2 text-[11px] text-[#5f6368]">
            <div className="bg-[#f8f9fa] p-2 rounded-[2px] border border-[#F6F6F4]">
              <div className="text-[10px] text-[#A8A6A1]">建议视口宽度</div>
              <div className="font-bold text-[#1a1c1c] mt-0.5">≥ 768 px</div>
            </div>
            <div className="bg-[#f8f9fa] p-2 rounded-[2px] border border-[#F6F6F4]">
              <div className="text-[10px] text-[#A8A6A1]">工业协议</div>
              <div className="font-bold text-[#1a1c1c] mt-0.5">ESC/POS · TSPL</div>
            </div>
          </div>
        </div>

        {/* Toggle Details Accordion */}
        <button
          type="button"
          onClick={() => setShowTechDetails(!showTechDetails)}
          className="text-[11px] text-[#006494] hover:underline flex items-center gap-1 mb-4 cursor-pointer"
        >
          <span>{showTechDetails ? '收起双端隔离技术说明' : '查看双端隔离技术说明'}</span>
          <ChevronRight
            size={12}
            className={`transition-transform duration-normal ${showTechDetails ? 'rotate-90' : ''}`}
          />
        </button>

        {showTechDetails && (
          <div className="w-full p-3 bg-white border border-[#E2E2DF] rounded-[3px] text-left text-[11px] text-[#444748] space-y-1.5 mb-4 shadow-2xs">
            <div>• <b>隔离机制</b>: 移动端视口 (&lt; 768px) 自动挂起大开销 3D 渲染与滚轮交互。</div>
            <div>• <b>协议安全性</b>: 避免移动手持触摸误触切刀与热敏头重置指令。</div>
            <div>• <b>恢复通道</b>: 在大屏平板、工控触摸机或 PC 浏览器打开即可无缝进入主控台。</div>
          </div>
        )}

        {/* Force Preview Button (for mobile debug/preview) */}
        {onForceDesktopPreview && (
          <button
            type="button"
            onClick={onForceDesktopPreview}
            className="w-full h-9 rounded-[3px] bg-white hover:bg-[#FCFCFB] border border-[#c4c7c8] text-[#1a1c1c] text-[11px] font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Monitor size={14} className="text-[#006494]" />
            <span>临时以桌面视图强制展开 (调试用)</span>
          </button>
        )}
      </main>

      {/* Bottom Footer */}
      <footer className="pt-3 border-t border-[#c4c7c8]/40 flex items-center justify-between text-[10px] text-[#747878]">
        <span>URBAN RADAR // DUAL-ISOLATION</span>
        <span className="flex items-center gap-1">
          <ShieldCheck size={12} className="text-[#2C682C]" />
          安全栅生效中
        </span>
      </footer>
    </div>
  );
};
