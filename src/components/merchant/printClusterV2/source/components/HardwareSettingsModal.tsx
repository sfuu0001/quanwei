import React, { useState } from 'react';
import { PrinterNode } from '../types';

interface HardwareSettingsModalProps {
  printer: PrinterNode | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: PrinterNode) => void;
  onReboot: (printer: PrinterNode) => void;
}

export const HardwareSettingsModal: React.FC<HardwareSettingsModalProps> = ({
  printer,
  isOpen,
  onClose,
  onSave,
  onReboot,
}) => {
  if (!isOpen || !printer) return null;

  const [name, setName] = useState(printer.name);
  const [address, setAddress] = useState(printer.address);
  const [cutterMode, setCutterMode] = useState(printer.cutterMode || '全切带留底');
  const [darkness, setDarkness] = useState(printer.darknessIndex || 12);
  const [baud, setBaud] = useState(printer.baudRate || '115200');

  const handleSave = () => {
    onSave({
      ...printer,
      name,
      address,
      cutterMode,
      darknessIndex: darkness,
      baudRate: baud,
      tempOrDarkness: printer.type === 'label' ? `Darkness: ${darkness} (标定)` : printer.tempOrDarkness,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-[#2f3131]/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#c4c7c8]/60 rounded-[3px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-normal text-[12px]">
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-b border-[#c4c7c8]/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#006494]">settings</span>
            <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#1a1c1c]">
              硬件参数配置 — {printer.id}
            </span>
          </div>
          <button
            className="w-7 h-7 text-[#444748] hover:text-[#1a1c1c] flex items-center justify-center rounded-[2px] hover:bg-[#E2E2DF] transition-colors cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">节点名称</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-[#c4c7c8]/50 rounded-[3px] text-[12px] text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">通信地址 (IP / MAC)</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-8 px-2.5 bg-white border border-[#c4c7c8]/50 rounded-[3px] text-[12px] text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">切刀动作模式</label>
              <select
                value={cutterMode}
                onChange={(e) => setCutterMode(e.target.value)}
                className="w-full h-8 px-2 bg-white border border-[#c4c7c8]/50 rounded-[3px] text-[12px] text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
              >
                <option value="全切带留底">全切带留底 (Partial Cut 2mm)</option>
                <option value="完全切断">完全切断 (Full Cut 0mm)</option>
                <option value="手动手撕">手动手撕 (禁用切刀)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">
                热敏浓度校准 ({darkness}/15)
              </label>
              <input
                type="range"
                min="1"
                max="15"
                value={darkness}
                onChange={(e) => setDarkness(Number(e.target.value))}
                className="w-full h-8 accent-[#006494] cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">串口波特率 / MTU</label>
              <select
                value={baud}
                onChange={(e) => setBaud(e.target.value)}
                className="w-full h-8 px-2 bg-white border border-[#c4c7c8]/50 rounded-[3px] text-[12px] text-[#1a1c1c] focus:outline-none focus:border-[#006494]"
              >
                <option value="115200">115200 BAUD / MTU 512</option>
                <option value="38400">38400 BAUD</option>
                <option value="9600">9600 BAUD</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#444748] mb-1">低纸卷蜂鸣报警</label>
              <div className="h-8 flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    defaultChecked={printer.isBuzzerActive}
                    className="accent-[#006494]"
                  />
                  <span>启用机身蜂鸣提示</span>
                </label>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#c4c7c8]/30 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onReboot(printer);
                onClose();
              }}
              className="px-2.5 py-1 text-[#a01616] border border-[#f0c9c6] hover:bg-[#fdf0ef] rounded-[2px] text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">restart_alt</span>
              软重启热敏控制器
            </button>
            <span className="text-[10px] text-[#8A9096]">固件版本: FW_2026.04.RC</span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-t border-[#c4c7c8]/30 flex items-center justify-end gap-2">
          <button
            className="h-7 px-3 bg-white border border-[#c4c7c8]/40 text-[#1a1c1c] rounded-[3px] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
            onClick={onClose}
            type="button"
          >
            取消
          </button>
          <button
            className="h-7 px-3.5 bg-[#006494] text-white rounded-[3px] font-bold hover:bg-[#006494]/90 cursor-pointer shadow-xs active:translate-y-px"
            onClick={handleSave}
            type="button"
          >
            保存并下发参数
          </button>
        </div>
      </div>
    </div>
  );
};
