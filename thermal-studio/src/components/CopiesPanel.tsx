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
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-amber-600">stacks</span>
          <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
            经营联别体系 (7/7 联别模板)
          </span>
        </div>
        {activeSuite && (
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold truncate max-w-[140px]">
            {activeSuite.title.split('·')[0]}
          </span>
        )}
      </div>

      {/* Context reminder */}
      <div className="text-[10px] font-mono text-slate-500 mb-2 px-1 flex items-center justify-between">
        <span className="text-slate-600 font-semibold">当前模板的所有小票联别 (共7联)：</span>
        <span className="text-amber-700 font-bold">联动一级结构网格</span>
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
              className={`p-2.5 rounded-xl transition-all cursor-pointer border ${
                isActive
                  ? 'bg-amber-50/80 text-slate-900 border-amber-400 shadow-2xs ring-1 ring-amber-300 font-semibold'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]' : 'bg-slate-300'
                    }`}
                  ></span>
                  <span className="text-xs font-bold text-slate-900">
                    {copy.title}
                  </span>
                </div>
                <span
                  className={`font-mono text-[9.5px] px-1.5 py-0.5 rounded font-bold ${
                    isActive
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'bg-slate-100 border border-slate-200 text-slate-600'
                  }`}
                >
                  {isActive ? '当前编辑中' : copy.tag}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] pl-4 mt-1.5">
                <span className="font-mono text-[10px] text-slate-500 truncate max-w-[210px]">
                  {copy.subtitle}
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[9px] text-slate-400 shrink-0">
                  <span className="text-amber-800 font-bold bg-amber-50 px-1 rounded border border-amber-200/60">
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
