import React from 'react';
import { ReceiptNode, NodeWrapStyle, NodeAlign, NodeScale } from '../types/receipt';
import { getByteLength } from '../utils/escpos';
import { printerAudio } from '../utils/audio';
import { SpotlightCard } from './reactbits/SpotlightCard';

interface NodeInspectorPanelProps {
  node?: ReceiptNode;
  onUpdateNode: (updated: Partial<ReceiptNode>) => void;
  className?: string;
}

export const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  onUpdateNode,
  className = '',
}) => {
  if (!node) {
    return (
      <SpotlightCard
        spotlightColor="rgba(0, 0, 0, 0.05)"
        className={`p-4 flex flex-col gap-3 bg-white/95 backdrop-blur-sm border-gray-200 h-full justify-center items-center text-center w-[300px] max-w-full ${className}`}
      >
        <span className="material-symbols-outlined text-[32px] text-gray-300">touch_app</span>
        <div className="text-xs text-gray-500 font-mono">
          Select node in DOM tree or receipt
        </div>
      </SpotlightCard>
    );
  }

  const byteCount = getByteLength(node.text);

  return (
    <SpotlightCard
      spotlightColor="rgba(0, 0, 0, 0.05)"
      className={`p-4 flex flex-col gap-3 bg-white/95 backdrop-blur-sm border-gray-200 h-full w-[300px] max-w-full ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[19px] text-slate-700">tune</span>
          <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
            Node Inspector
          </span>
        </div>
        <span className="font-mono text-xs px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold shadow-2xs">
          ESC-0x1D
        </span>
      </div>

      {/* 节点层级指示器 */}
      <div className="flex items-center justify-between bg-slate-50 border border-slate-200/90 p-2 rounded-xl font-mono text-xs">
        <span className="font-semibold text-slate-800 flex items-center gap-1.5 truncate pr-1">
          <span className="material-symbols-outlined text-[16px] shrink-0 text-slate-600">data_object</span>
          <span className="truncate">Node #{node.id.replace('node-', '')}: {node.name}</span>
        </span>
        <span className="text-[11px] text-slate-500 shrink-0 font-medium px-1.5 py-0.5 rounded bg-slate-200/60">
          {node.path}
        </span>
      </div>

      {/* 文本内容快速编辑 */}
      <div className="flex flex-col gap-1">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-600 font-medium">ESC/POS Buffer</span>
          <span className="font-mono text-[11px] text-slate-500">
            GB18030: <strong className="text-slate-800 font-semibold">{byteCount}</strong> bytes
          </span>
        </div>
        <textarea
          rows={2}
          value={node.text}
          onChange={(e) => onUpdateNode({ text: e.target.value })}
          className="w-full bg-slate-50 border border-slate-200 font-mono text-xs p-2 rounded-xl focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-200 text-slate-800 resize-none transition-all"
        />
      </div>

      {/* 排版对齐 (ESC a n) - 仅保留图标，统一 30x30px */}
      <div className="flex flex-col gap-1">
        <span className="text-xs text-slate-600 font-medium">Align (ESC a n)</span>
        <div className="flex items-center gap-1.5">
          {(['left', 'center', 'right'] as NodeAlign[]).map((align) => (
            <button
              key={align}
              type="button"
              title={align === 'left' ? 'Align Left' : align === 'center' ? 'Align Center' : 'Align Right'}
              onClick={() => {
                printerAudio.playBeep();
                onUpdateNode({ align });
              }}
              style={{ width: '30px', height: '30px' }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! w-[30px] h-[30px] shrink-0 text-xs font-mono rounded-lg transition-all cursor-pointer flex items-center justify-center p-0 ${
                node.align === align
                  ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-medium'
              }`}
            >
              <span className={`material-symbols-outlined text-[17px] leading-none ${node.align === align ? 'font-bold scale-105' : ''}`}>
                {align === 'left' ? 'format_align_left' : align === 'center' ? 'format_align_center' : 'format_align_right'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 字形缩放倍数 (GS ! n) - 宽度统一 30px */}
      <div className="flex flex-col gap-1">
        <span className="text-xs text-slate-600 font-medium">Scale (GS ! n)</span>
        <div className="flex items-center gap-1.5">
          {(['1x', '2x', '3x'] as NodeScale[]).map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                onUpdateNode({ scale });
              }}
              style={{ width: '30px', height: '30px' }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! w-[30px] h-[30px] shrink-0 text-xs font-mono rounded-lg transition-all cursor-pointer flex items-center justify-center p-0 ${
                node.scale === scale
                  ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-medium'
              }`}
            >
              {scale.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* 硬件强调：反白与重打 - 统一 30x30px */}
      <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
        <button
          type="button"
          title="GS B Invert / Reverse Print"
          onClick={() => {
            printerAudio.playBeep();
            onUpdateNode({ invertPrint: !node.invertPrint });
          }}
          style={{ width: '30px', height: '30px' }}
          className={`bg-white/70! backdrop-blur-xl! border! border-white/60! w-[30px] h-[30px] shrink-0 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center justify-center p-0 ${
            node.invertPrint
              ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-medium'
          }`}
        >
          <span className={`material-symbols-outlined text-[17px] leading-none ${node.invertPrint ? 'scale-105' : ''}`}>contrast</span>
        </button>

        <button
          type="button"
          title="ESC E Double Strike / Bold Print"
          onClick={() => {
            printerAudio.playBeep();
            onUpdateNode({ doubleStrike: !node.doubleStrike });
          }}
          style={{ width: '30px', height: '30px' }}
          className={`bg-white/70! backdrop-blur-xl! border! border-white/60! w-[30px] h-[30px] shrink-0 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center justify-center p-0 ${
            node.doubleStrike
              ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
              : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-medium'
          }`}
        >
          <span className={`material-symbols-outlined text-[17px] leading-none ${node.doubleStrike ? 'scale-105' : ''}`}>format_bold</span>
        </button>
      </div>

      {/* 包装容器风格 - 纯英国际化 */}
      <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
        <span className="text-xs text-slate-600 font-medium">Wrap Style</span>
        <select
          value={node.wrapStyle || 'none'}
          onChange={(e) => onUpdateNode({ wrapStyle: e.target.value as NodeWrapStyle })}
          className="w-full bg-slate-50 border border-slate-200 font-mono text-xs p-1.5 rounded-xl focus:outline-none focus:border-slate-400 text-slate-800 cursor-pointer"
        >
          <option value="none">None (Standard)</option>
          <option value="standard_border">1px Solid Border</option>
          <option value="black_invert_banner">Black Invert Banner</option>
          <option value="vip_black_gold">VIP Black Card</option>
          <option value="stamp_voucher">Stamp Voucher</option>
        </select>
      </div>
    </SpotlightCard>
  );
};
