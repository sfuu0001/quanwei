import React from 'react';

interface HeaderProps {
  onBack?: () => void;
  onRefreshData: () => void;
  onOpenEmergency: () => void;
  isRefreshing?: boolean;
  /** 档2 接线：应急中继入口显隐（顾客视角隐藏，缺省显示） */
  showEmergency?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onBack,
  onRefreshData,
  onOpenEmergency,
  isRefreshing,
  showEmergency = true,
}) => {
  return (
    /* 【2026-11-21】与「餐车 / 工单 / 我的」统一页头：整宽 430、高 56、左右 12px。
       .hud-header 自带的 1px border-bottom 会让总高变成 57，故用 border-b-0 + 内阴影
       画同一条 1px 细线（线在盒内），并把颜色统一到 rgba(0,0,0,.06)。
       min-h 而非固定高：刘海屏下 pt-safe 仍要占位，内容不被压扁。 */
    <header
      className="fixed top-0 w-full z-50 hud-header pt-safe min-h-14"
      style={{ borderBottom: 'none', boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.06)' }}
    >
      <div className="h-14 px-3 flex items-center justify-between max-w-5xl mx-auto">
        <div className="flex items-center gap-1.5">
          <button
            aria-label="返回点餐"
            onClick={onBack}
            className="w-8 h-8 flex items-center justify-center text-[#006494] hover:bg-slate-100 transition-colors rounded-[3px] bg-white border border-[#D3D1CB] active:scale-95 cursor-pointer shadow-xs"
            title="返回点餐"
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div className="flex flex-col ml-1">
            <div className="flex items-center gap-1.5">
              <h1 className="font-headline-sm text-[16px] font-bold text-slate-900 tracking-tight truncate max-w-[150px] sm:max-w-none">
                消息
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            aria-label="刷新数据"
            onClick={onRefreshData}
            className={`w-8 h-8 flex items-center justify-center rounded-[3px] bg-white border border-[#D3D1CB] text-slate-600 hover:text-slate-900 hover:border-slate-400 transition-all active:scale-95 cursor-pointer shadow-xs ${
              isRefreshing ? 'border-[#006494] text-[#006494]' : ''
            }`}
            title="刷新数据"
            type="button"
          >
            <span
              className={`material-symbols-outlined text-[17px] transition-transform ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            >
              refresh
            </span>
          </button>
          {showEmergency && (
            <button
              aria-label="应急中继"
              onClick={onOpenEmergency}
              className="w-8 h-8 flex items-center justify-center rounded-[3px] bg-white border border-[#D3D1CB] text-slate-600 hover:text-red-600 hover:border-red-300 transition-colors active:scale-95 cursor-pointer shadow-xs"
              title="紧急状态"
              type="button"
            >
              <span className="material-symbols-outlined text-[17px]">sensors</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

