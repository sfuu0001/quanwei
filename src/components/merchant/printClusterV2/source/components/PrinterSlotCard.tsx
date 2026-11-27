import React from 'react';

interface PrinterSlotCardProps {
  onOpenPairModal: (initialTab?: 'ble' | 'ip' | 'serial') => void;
}

export const PrinterSlotCard: React.FC<PrinterSlotCardProps> = ({ onOpenPairModal }) => {
  return (
    <div
      className="bg-white border-2 border-dashed border-[#d3d1cb]/70 hover:border-[#3f4a5b] rounded-[3px] p-3 flex flex-col justify-between items-center text-center space-y-3 shadow-xs transition group cursor-pointer"
      onClick={() => onOpenPairModal('ble')}
    >
      <div className="w-14 h-14 rounded-full bg-[#cbe6ff]/30 border border-[#3f4a5b]/20 flex items-center justify-center text-[#3f4a5b] group-hover:scale-105 transition-transform relative mt-1">
        <span className="material-symbols-outlined text-[30px] relative z-10">add_to_queue</span>
        <span className="absolute inset-0 rounded-full border border-[#3f4a5b]/40 anim-radar-ping pointer-events-none"></span>
        <span className="material-symbols-outlined text-[16px] text-[#3f4a5b] absolute -top-1 -right-1 anim-probe-spin">
          radar
        </span>
      </div>

      <div>
        <div className="flex items-center justify-center gap-1.5">
          <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#111827] block">
            配对新打印设备槽位
          </span>
          <span className="w-2 h-2 rounded-full bg-[#3f4a5b] anim-pulse-badge"></span>
        </div>
        <p className=" text-[12px] text-[#5a5854] mt-1.5 max-w-[270px] leading-relaxed">
          360° 全景雷达实时侦测车载 BLE 5.2 / Wi-Fi 6 广播热点，支持 IP 指定与串口自动嗅探握手
        </p>
      </div>

      <div
        className="w-full flex items-center justify-center gap-2 pt-1 border-t border-dashed border-[#d3d1cb]/40"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onOpenPairModal('ble')}
          className="px-2 py-1 bg-[#eeeeee] text-[#111827] text-[11px] rounded-[2px] flex items-center gap-1 hover:bg-[#cbe6ff] hover:text-[#001e30] transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">
            bluetooth_searching
          </span>
          蓝牙广播
        </button>

        <button
          type="button"
          onClick={() => onOpenPairModal('ip')}
          className="px-2 py-1 bg-[#eeeeee] text-[#111827] text-[11px] rounded-[2px] flex items-center gap-1 hover:bg-[#cbe6ff] hover:text-[#001e30] transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">lan</span>
          IP 直连
        </button>

        <button
          type="button"
          onClick={() => onOpenPairModal('serial')}
          className="px-2 py-1 bg-[#eeeeee] text-[#111827] text-[11px] rounded-[2px] flex items-center gap-1 hover:bg-[#cbe6ff] hover:text-[#001e30] transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">usb</span>
          串口配对
        </button>
      </div>
    </div>
  );
};
