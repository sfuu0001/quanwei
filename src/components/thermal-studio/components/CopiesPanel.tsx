import React from 'react';
import { ReceiptCopy, TemplateSuite } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface CopiesPanelProps {
  activeSuite?: TemplateSuite;
  copies: ReceiptCopy[];
  activeCopyId: string;
  onSelectCopy: (copyId: string) => void;
}

export const CopiesPanel: React.FC<CopiesPanelProps> = ({
  activeSuite,
  copies,
  activeCopyId,
  onSelectCopy,
}) => {
  return (
    <div className="bento-card p-3.5 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F6F6F4]">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-[#a85b00]">stacks</span>
          <span className="tabular-nums text-xs font-bold text-[#37352F] uppercase tracking-wider">
            经营联别体系 (7/7 联别模板)
          </span>
        </div>
        {activeSuite && (
          <span className="tabular-nums text-[10px] px-2 py-0.5 rounded-full bg-[#fdf6e3] border border-[#ecd9a8] text-[#6b3900] font-bold truncate max-w-[140px]">
            {activeSuite.title.split('·')[0]}
          </span>
        )}
      </div>

      {/* Context reminder */}
      <div className="text-[10px] tabular-nums text-[#8A9096] mb-2 px-1 flex items-center justify-between">
        <span className="text-[#71767B] font-semibold">当前模板的所有小票联别 (共7联)：</span>
        <span className="text-[#8f4d00] font-bold">联动一级结构网格</span>
      </div>

      {/* Copies list */}
      <div className="flex flex-col gap-1.5 overflow-y-auto pr-0.5">
        {copies.map((copy) => {
          const isActive = copy.id === activeCopyId;
          const containerCount = copy.containers?.length || 0;
          const nodeCount = copy.nodes.length;

          return (
            <div
              key={copy.id}
              onClick={() => {
                printerAudio.playBeep();
                onSelectCopy(copy.id);
              }}
              className={`p-2.5 rounded-xl transition cursor-pointer border ${
                isActive
                  ? 'bg-[#fdf6e3]/80 text-[#111827] border-[#c99b3a] shadow-2xs ring-1 ring-[#dcbd7e] font-semibold'
                  : 'bg-white hover:bg-[#FCFCFB] border-[#E2E2DF] text-[#5A5854] hover:border-[#D3D1CB]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? 'bg-[#c26d00] shadow-[0_0_6px_rgba(245,158,11,0.6)]' : 'bg-[#D3D1CB]'
                    }`}
                  ></span>
                  <span className="text-xs font-bold text-[#111827]">
                    {copy.title}
                  </span>
                </div>
                <span
                  className={`tabular-nums text-[9.5px] px-1.5 py-0.5 rounded font-bold ${
                    isActive
                      ? 'bg-[#c26d00] text-white shadow-2xs'
                      : 'bg-[#F6F6F4] border border-[#E2E2DF] text-[#71767B]'
                  }`}
                >
                  {isActive ? '当前编辑中' : copy.tag}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] pl-4 mt-1.5">
                <span className="tabular-nums text-[10px] text-[#8A9096] truncate max-w-[210px]">
                  {copy.subtitle}
                </span>
                <div className="flex items-center gap-1.5 tabular-nums text-[9px] text-[#A8A6A1] shrink-0">
                  <span className="text-[#7a4200] font-bold bg-[#fdf6e3] px-1 rounded border border-[#ecd9a8]/60">
                    {containerCount} 容器
                  </span>
                  <span>·</span>
                  <span>{nodeCount} 节点</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
