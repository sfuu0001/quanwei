import React, { useState, useEffect } from 'react';
import { ReceiptCopy, MechanicalSettings } from '../types/receipt';
import { printerAudio } from '../utils/audio';
import { downloadEscPosBinary } from '../utils/escpos';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCopy: ReceiptCopy;
  settings: MechanicalSettings;
}

export const PrintModal: React.FC<PrintModalProps> = ({
  isOpen,
  onClose,
  activeCopy,
  settings,
}) => {
  const [printStage, setPrintStage] = useState<'idle' | 'feeding' | 'cutting' | 'completed'>('idle');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setPrintStage('feeding');
      setProgress(10);
      printerAudio.playPrintingSound(2.0);

      const p1 = setTimeout(() => {
        setProgress(65);
      }, 700);

      const p2 = setTimeout(() => {
        setProgress(100);
        setPrintStage('cutting');
      }, 1600);

      const p3 = setTimeout(() => {
        setPrintStage('completed');
      }, 2100);

      return () => {
        clearTimeout(p1);
        clearTimeout(p2);
        clearTimeout(p3);
      };
    } else {
      setPrintStage('idle');
      setProgress(0);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-slate-200/90 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col font-sans">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-700">print</span>
            <span className="font-mono text-sm font-bold text-slate-800 uppercase tracking-wider">
              203 DPI 实物硬件打样输出
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Printer Mouth Simulation Viewport */}
        <div className="p-6 bg-[#22252a] flex flex-col items-center justify-center relative overflow-hidden">
          {/* Printer metallic housing top */}
          <div className="w-80 h-10 bg-[#16181b] border-x border-t border-gray-700 rounded-t-xl flex items-center justify-between px-4 shadow-inner">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  printStage === 'feeding'
                    ? 'bg-amber-400 animate-ping'
                    : printStage === 'cutting'
                    ? 'bg-red-500'
                    : 'bg-emerald-400'
                }`}
              ></span>
              <span className="font-mono text-[10px] text-gray-300 font-semibold">
                PRINTER: {settings.rollWidth}MM THERMAL
              </span>
            </div>
            <span className="font-mono text-[9px] text-gray-400">ESC/POS 203DPI</span>
          </div>

          {/* Printer slot exit slit */}
          <div className="w-80 h-2 bg-[#090a0c] border-x border-gray-800 relative z-20 flex items-center justify-center">
            <div className="w-64 h-0.5 bg-[#000000]"></div>
          </div>

          {/* Paper emerging animation */}
          <div className="w-80 relative flex justify-center bg-[#1a1c20] p-4 border-x border-b border-gray-700 rounded-b-xl min-h-[220px]">
            <div
              className={`bg-white text-black p-3 font-mono shadow-2xl transition-all duration-700 w-64 border border-gray-300 ${
                printStage === 'feeding'
                  ? 'translate-y-2 opacity-90'
                  : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="w-full h-2 bg-white -mt-2 overflow-hidden flex tear-sawtooth-top"></div>
              <div className="text-center font-bold text-[10px] my-1 truncate bg-black text-white py-0.5">
                ✦ {activeCopy.title} ✦
              </div>
              <div className="text-[9px] text-center text-gray-600 mb-2">
                机具: POS-02 · 203 DPI · {settings.rollWidth}mm
              </div>
              <div className="border-t border-b border-dashed border-gray-400 py-1.5 my-1 text-[9px] space-y-1">
                <div className="flex justify-between font-bold">
                  <span>有效打样区:</span>
                  <span>{settings.rollWidth === '80' ? '576 DOTS' : '384 DOTS'}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>字号阻尼:</span>
                  <span>{settings.fontSizePt} pt</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>行距 / 留白:</span>
                  <span>{settings.lineSpacingPx}px / {settings.marginMm}mm</span>
                </div>
              </div>
              <div className="text-center font-bold text-xs py-1">
                ✓ 物理打印样张测试完成
              </div>
              <div className="w-full h-2 bg-white -mb-2 overflow-hidden flex tear-sawtooth-bottom"></div>
            </div>

            {/* Cut blade overlay effect */}
            {printStage === 'cutting' && (
              <div className="absolute top-0 inset-x-8 h-1 bg-red-400 animate-pulse z-30 shadow-lg shadow-red-500/50"></div>
            )}
          </div>

          {/* Progress & Stage Status */}
          <div className="w-80 mt-3 flex items-center justify-between text-[11px] font-mono text-gray-300">
            <span>
              {printStage === 'feeding' && '⚙ 步进电机走纸打样中...'}
              {printStage === 'cutting' && '✂ 自动切刀局部裁切 (Partial Cut)...'}
              {printStage === 'completed' && '✓ 打样完成，请撕取纸张'}
            </span>
            <span className="font-bold text-white">{progress}%</span>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-4 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              downloadEscPosBinary(activeCopy.nodes, settings, `thermal_receipt_${activeCopy.id}.bin`);
            }}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>下载 ESC/POS 二进制包 (.bin)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                window.print();
              }}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>调用系统打印 (Print)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
