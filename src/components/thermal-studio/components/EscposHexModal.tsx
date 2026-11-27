import React, { useState, useMemo } from 'react';
import { ReceiptCopy, ReceiptNode, MechanicalSettings } from '../types/receipt';
import { generateEscPosHex, downloadEscPosBinary, parseEscPosHexToNodes } from '../utils/escposStudio';
import { printerAudio } from '../utils/audio';

interface EscposHexModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCopy: ReceiptCopy;
  settings: MechanicalSettings;
  onShowToast: (msg: string) => void;
  onImportNodes?: (newNodes: ReceiptNode[]) => void;
  onSelectNode?: (nodeId: string) => void;
}

export const EscposHexModal: React.FC<EscposHexModalProps> = ({
  isOpen,
  onClose,
  activeCopy,
  settings,
  onShowToast,
  onImportNodes,
  onSelectNode,
}) => {
  const [activeTab, setActiveTab] = useState<'disassembly' | 'import'>('disassembly');
  const [copied, setCopied] = useState(false);
  const [searchOpcode, setSearchOpcode] = useState('');
  
  // Reverse Import State
  const [hexInput, setHexInput] = useState('');
  const [parsedPreviewNodes, setParsedPreviewNodes] = useState<ReceiptNode[]>([]);

  const blocks = useMemo(() => {
    return generateEscPosHex(activeCopy.nodes, settings);
  }, [activeCopy.nodes, settings]);

  const fullHex = useMemo(() => {
    return blocks.map((b) => b.hex).join(' ');
  }, [blocks]);

  // Filtered blocks based on opcode search
  const filteredBlocks = useMemo(() => {
    if (!searchOpcode.trim()) return blocks;
    const query = searchOpcode.toLowerCase().trim();
    return blocks.filter(
      (b) =>
        b.title.toLowerCase().includes(query) ||
        b.hex.toLowerCase().includes(query) ||
        b.decoded.toLowerCase().includes(query)
    );
  }, [blocks, searchOpcode]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(fullHex);
    setCopied(true);
    printerAudio.playBeep();
    onShowToast('✓ ESC/POS 原始十六进制指令流已复制到剪贴板');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleParseInput = (text: string) => {
    setHexInput(text);
    if (!text.trim()) {
      setParsedPreviewNodes([]);
      return;
    }
    const nodes = parseEscPosHexToNodes(text);
    setParsedPreviewNodes(nodes);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const buffer = evt.target?.result as ArrayBuffer;
      if (buffer) {
        const uint8 = new Uint8Array(buffer);
        const hex = Array.from(uint8)
          .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
          .join(' ');
        handleParseInput(hex);
        printerAudio.playBeep();
        onShowToast(`已读取二进制文件: ${file.name} (${uint8.length} 字节)`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmImport = () => {
    if (parsedPreviewNodes.length === 0) return;
    if (onImportNodes) {
      onImportNodes(parsedPreviewNodes);
      onClose();
    }
  };

  const loadSampleHex = () => {
    const sample = '1B 40 1B 61 01 1D 42 01 4E 4F 49 52 20 26 20 4F 52 1D 42 00 0A 1B 61 01 1B 45 01 E9 BB 91 E9 87 91 E7 A7 81 E4 BA AB E4 BC 9A E6 89 80 1B 45 00 0A 1B 61 00 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 2D 0A 1B 61 00 E6 97 A5 E6 9C AC 41 35 E5 92 8C E7 89 9B 20 20 20 31 20 20 20 32 38 38 2E 30 30 0A 1B 61 01 1D 21 11 E6 B8 85 E5 8D 95 E6 80 BB E8 AE A1 3A 20 24 35 37 36 2E 30 30 1D 21 00 0A 1D 56 42 04';
    handleParseInput(sample);
    printerAudio.playBeep();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 backdrop-blur-xs p-2 sm:p-4 font-sans">
      <div className="bg-white border border-[#E2E2DF]/90 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#FCFCFB] border-b border-[#E2E2DF] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#111827] text-white flex items-center justify-center tabular-nums text-sm font-bold shadow-xs">
              0x
            </div>
            <div className="flex flex-col">
              <span className="tabular-nums text-sm font-bold text-[#111827] tracking-wider">
                ESC/POS 指令流调试与逆向反编译 (Hex & Opcode Studio)
              </span>
              <span className="tabular-nums text-[10px] text-[#8A9096]">
                联别: {activeCopy.title} · 编码: GB18030 / UTF-8 · 203 DPI (8 dots/mm)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#E2E2DF]/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab Switcher & Search Bar */}
        <div className="px-5 py-2.5 bg-white border-b border-[#E2E2DF] flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex p-0.5 bg-[#F6F6F4] rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('disassembly');
              }}
              className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'disassembly'
                  ? 'bg-white text-[#111827] font-semibold shadow-2xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">terminal</span>
              <span>指令反编译与 Hex 检视</span>
            </button>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setActiveTab('import');
              }}
              className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'import'
                  ? 'bg-white text-[#111827] font-semibold shadow-2xs'
                  : 'text-[#71767B] hover:text-[#111827]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">settings_backup_restore</span>
              <span>逆向指令流反编译导入</span>
            </button>
          </div>

          {activeTab === 'disassembly' && (
            <div className="relative min-w-[220px]">
              <input
                type="text"
                placeholder="搜索操作码 (如 GS !, GS B, 1B 45)..."
                value={searchOpcode}
                onChange={(e) => setSearchOpcode(e.target.value)}
                className="w-full pl-7 pr-3 py-1 text-xs bg-[#FCFCFB] border border-[#E2E2DF] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#37352F]"
              />
              <span className="material-symbols-outlined text-[14px] text-[#A8A6A1] absolute left-2 top-1.5">
                search
              </span>
              {searchOpcode && (
                <button
                  type="button"
                  onClick={() => setSearchOpcode('')}
                  className="absolute right-2 top-1 text-xs text-[#A8A6A1] hover:text-[#71767B]"
                >
                  ✕
                </button>
              )}
            </div>
          )}
        </div>

        {/* Modal Body */}
        {activeTab === 'disassembly' ? (
          /* TAB 1: Disassembly & Hex View */
          <div className="p-4 overflow-y-auto flex-1 space-y-2.5 bg-[#111827] text-[#E2E2DF] tabular-nums text-xs">
            {filteredBlocks.map((block, idx) => (
              <div
                key={idx}
                onClick={() => {
                  if (block.nodeId && onSelectNode) {
                    printerAudio.playBeep();
                    onSelectNode(block.nodeId);
                    onShowToast(`已在画布高亮对应图元: ${block.title}`);
                  }
                }}
                className={`p-2.5 rounded-xl border flex flex-col gap-1.5 transition ${
                  block.nodeId
                    ? 'bg-[#1f2937] hover:bg-[#283548] border-[#5A5854]/80 hover:border-[#4d7a45] cursor-pointer shadow-xs'
                    : 'bg-[#1f2937]/70 border-[#5A5854]/50'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[#7fae76] font-semibold border-b border-[#5A5854]/70 pb-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76]"></span>
                    <span>{block.title}</span>
                    {block.nodeId && (
                      <span className="text-[9px] tabular-nums px-1 py-0.2 rounded bg-[#16301f] text-[#a3c79a] border border-[#1f4230]">
                        点击定位画布
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-[#A8A6A1] font-normal">
                    OFFSET: +{(idx * 16).toString(16).toUpperCase()}B
                  </span>
                </div>
                <div className="text-[11px] text-[#dcbd7e] font-bold tracking-widest break-all select-all py-0.5">
                  {block.hex}
                </div>
                <div className="text-[10px] text-[#A8A6A1] italic">
                  ↳ {block.decoded}
                </div>
              </div>
            ))}

            {filteredBlocks.length === 0 && (
              <div className="py-12 text-center text-[#8A9096] text-xs">
                未找到匹配的操作码或十六进制指令
              </div>
            )}
          </div>
        ) : (
          /* TAB 2: Reverse Decompiler & Import */
          <div className="p-5 overflow-y-auto flex-1 space-y-4 bg-[#FCFCFB] text-xs">
            <div className="bg-white p-3.5 rounded-xl border border-[#E2E2DF] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#111827] text-xs flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88]">upload_file</span>
                  <span>粘贴十六进制指令流或上传 .bin 固件打印包</span>
                </span>
                <button
                  type="button"
                  onClick={loadSampleHex}
                  className="text-xs text-[#1a4d88] hover:text-[#143c68] font-medium underline cursor-pointer"
                >
                  填入示例小票十六进制流
                </button>
              </div>

              <textarea
                rows={4}
                value={hexInput}
                onChange={(e) => handleParseInput(e.target.value)}
                placeholder="例如: 1B 40 1B 61 01 1D 42 01 54 45 53 54 1D 42 00 0A..."
                className="w-full p-2.5 tabular-nums text-xs bg-[#FCFCFB] border border-[#E2E2DF] rounded-lg focus:outline-none focus:border-[#37352F] break-all"
              />

              <div className="flex items-center justify-between text-[#8A9096] text-[11px]">
                <span>支持格式: 0x1B, \x1B, 空格分隔的十六进制字节串</span>
                <label className="px-2.5 py-1 rounded bg-[#F6F6F4] border border-[#E2E2DF] hover:bg-[#E2E2DF] cursor-pointer font-medium text-[#5A5854]">
                  <span>上传 .bin 文件</span>
                  <input type="file" accept=".bin,.dat,.txt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>

            {/* Parsed Nodes Preview */}
            <div className="bg-white p-3.5 rounded-xl border border-[#E2E2DF] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#111827] text-xs flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#2b593f]">inventory_2</span>
                  <span>逆向解析图元预览 ({parsedPreviewNodes.length} 个构件)</span>
                </span>
                {parsedPreviewNodes.length > 0 && (
                  <span className="text-[10px] tabular-nums px-2 py-0.5 rounded bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc]">
                    解析就绪
                  </span>
                )}
              </div>

              {parsedPreviewNodes.length > 0 ? (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {parsedPreviewNodes.map((n, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-[#FCFCFB] border border-[#E2E2DF] flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="w-5 h-5 rounded bg-[#E2E2DF] text-[#5A5854] tabular-nums text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        {n.invertPrint && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-black text-white shrink-0">
                            反白
                          </span>
                        )}
                        <span className="font-bold text-[#37352F] truncate">{n.text}</span>
                      </div>
                      <span className="text-[10px] tabular-nums text-[#A8A6A1] shrink-0">
                        {n.align} · {n.scale}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-[#A8A6A1] text-xs tabular-nums">
                  暂无解析数据，请在上方粘贴十六进制流或点击「填入示例小票十六进制流」
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="p-4 bg-[#FCFCFB] border-t border-[#E2E2DF] flex items-center justify-between flex-wrap gap-2">
          {activeTab === 'disassembly' ? (
            <>
              <span className="tabular-nums text-[11px] text-[#8A9096]">
                总指令块: {blocks.length} 组 · 数据包大小: ~{fullHex.split(' ').length}B
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-[#E2E2DF] hover:bg-[#F6F6F4] text-xs font-semibold text-[#37352F] transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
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
                  className="px-3.5 py-1.5 rounded-xl bg-[#111827] text-white text-xs font-semibold hover:bg-black transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-[15px]">download</span>
                  <span>下载 .BIN</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs text-[#8A9096]">
                导入后将无缝追加到当前小票 [{activeCopy.title}] 的数据大纲中
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHexInput('');
                    setParsedPreviewNodes([]);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-[#E2E2DF] text-xs text-[#71767B] hover:bg-[#F6F6F4] cursor-pointer"
                >
                  清空
                </button>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={parsedPreviewNodes.length === 0}
                  className={`px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-xs ${
                    parsedPreviewNodes.length > 0
                      ? 'bg-[#111827] hover:bg-black text-white cursor-pointer'
                      : 'bg-[#D3D1CB] text-[#8A9096] cursor-not-allowed'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">check_circle</span>
                  <span>确认导入至小票画布 ({parsedPreviewNodes.length})</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
