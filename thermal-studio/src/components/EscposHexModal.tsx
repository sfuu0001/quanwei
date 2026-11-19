import React, { useState } from 'react';
import { ReceiptCopy, MechanicalSettings } from '../types/receipt';
import { generateEscPosHex, downloadEscPosBinary } from '../utils/escpos';

interface EscposHexModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCopy: ReceiptCopy;
  settings: MechanicalSettings;
  onShowToast: (msg: string) => void;
}

export const EscposHexModal: React.FC<EscposHexModalProps> = ({
  isOpen,
  onClose,
  activeCopy,
  settings,
  onShowToast,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const blocks = generateEscPosHex(activeCopy.nodes, settings);
  const fullHex = blocks.map((b) => b.hex).join(' ');

  const handleCopy = () => {
    navigator.clipboard.writeText(fullHex);
    setCopied(true);
    onShowToast('✓ ESC/POS 原始十六进制指令流已复制到剪贴板');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 font-sans">
      <div className="bg-white border border-slate-200/90 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-700">terminal</span>
            <div className="flex flex-col">
              <span className="font-mono text-sm font-bold text-slate-800 uppercase tracking-wider">
                ESC/POS 指令流调试器 (Hex / Opcode Inspector)
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                联别: {activeCopy.title} · 编码: GB18030 / UTF-8 · 203 DPI (8 dots/mm)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Command Blocks List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3 bg-[#111827] text-gray-200 font-mono text-xs">
          {blocks.map((block, idx) => (
            <div
              key={idx}
              className="bg-[#1f2937] p-2.5 rounded-xl border border-gray-700/80 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-[11px] text-emerald-400 font-semibold border-b border-gray-700 pb-1">
                <span>{block.title}</span>
                <span className="text-[10px] text-gray-400">OFFSET: +{idx * 16}B</span>
              </div>
              <div className="text-[11px] text-amber-300 font-bold tracking-widest break-all select-all">
                {block.hex}
              </div>
              <div className="text-[10px] text-gray-400 italic">
                ↳ {block.decoded}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <span className="font-mono text-[11px] text-slate-500">
            总指令块: {blocks.length} 组 · 数据包就绪
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[15px]">content_copy</span>
              <span>{copied ? '已复制！' : '复制 HEX 指令'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                downloadEscPosBinary(activeCopy.nodes, settings, `escpos_${activeCopy.id}.bin`);
                onShowToast('✓ ESC/POS 二进制文件已下载');
              }}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>下载 .BIN</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
