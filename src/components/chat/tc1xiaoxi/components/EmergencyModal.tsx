import React from 'react';

interface EmergencyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerRelay: (action: string) => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  isOpen,
  onClose,
  onTriggerRelay,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="bg-white rounded-[3px] border border-[#e5aba6] w-full max-w-sm shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-3.5 py-3 border-b border-[#f0c9c6] flex items-center justify-between bg-[#fdf0ef]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ba1a1a] animate-ping"></span>
            <span className="material-symbols-outlined text-[18px] text-[#a01616]">sensors</span>
            <h2 id="emergency-modal-title" className="font-headline-sm font-bold text-sm text-[#66100d]">
              应急中继与故障旁路控制
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭应急窗"
            className="w-7 h-7 flex items-center justify-center text-[#8A9096] hover:text-[#37352F] rounded-[3px]"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 flex flex-col gap-2.5 text-xs">
          <div className="p-2.5 rounded-[3px] bg-[#fdf0ef]/60 border border-[#f0c9c6] text-[#66100d] leading-relaxed">
            <p className="font-bold mb-1 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">warning</span>
              当前频段：CH#04 独立专网 · 差分天线正常
            </p>
            <p className="text-[11px] text-[#881313]">
              若遇主电网掉电、5G掉线或厨房扒炉烟感报警，可一键切换中继模式，自动将订单同步至 02 号或 03 号流动副车。
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => {
                onTriggerRelay('transfer_orders');
                onClose();
              }}
              className="w-full py-2 px-3 rounded-[3px] bg-[#c26d00] hover:bg-[#a85b00] text-white font-bold flex items-center justify-between shadow-xs transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">forward</span>
                <span>订单全量分流至 02 号餐车</span>
              </div>
              <span className="tabular-nums text-[10px] bg-[#a85b00] px-1.5 py-0.5 rounded-[2px]">分流备用</span>
            </button>

            <button
              onClick={() => {
                onTriggerRelay('switch_4g_backup');
                onClose();
              }}
              className="w-full py-2 px-3 rounded-[3px] bg-[#37352F] hover:bg-[#111827] text-white font-bold flex items-center justify-between shadow-xs transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">cell_tower</span>
                <span>强制切换工业 4G 卫星双模中继</span>
              </div>
              <span className="tabular-nums text-[10px] bg-[#5A5854] px-1.5 py-0.5 rounded-[2px]">热备用</span>
            </button>

            <button
              onClick={() => {
                onTriggerRelay('all_stop');
                onClose();
              }}
              className="w-full py-2 px-3 rounded-[3px] bg-[#a01616] hover:bg-[#881313] text-white font-bold flex items-center justify-between shadow-xs transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">emergency_home</span>
                <span>全车声光报警 & 厨房急停</span>
              </div>
              <span className="tabular-nums text-[10px] bg-[#881313] px-1.5 py-0.5 rounded-[2px]">急停</span>
            </button>
          </div>
        </div>

        <div className="p-3 border-t border-[#E2E2DF] bg-[#FCFCFB] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-[3px] bg-white border border-[#D3D1CB] text-[#5A5854] font-bold hover:bg-[#F6F6F4]"
          >
            返回监控
          </button>
        </div>
      </div>
    </div>
  );
};
