import React, { useState } from 'react';
import { TreeFilterSelection } from '../utils/order-pipeline';

interface TreeFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  selection: TreeFilterSelection;
  onSelect: (selection: TreeFilterSelection) => void;
}

export const TreeFilterModal: React.FC<TreeFilterModalProps> = ({
  isOpen,
  onClose,
  selection,
  onSelect,
}) => {
  const [isTrucksExpanded, setIsTrucksExpanded] = useState(true);
  const [isStatusExpanded, setIsStatusExpanded] = useState(true);

  if (!isOpen) return null;

  const handleReset = () => {
    onSelect({ type: 'all', value: 'all', label: '全部餐车与订单会话 (All)' });
  };

  const isAllActive = selection.type === 'all';

  const trucksList = [
    {
      id: '01',
      name: '黑曜石 01 号',
      title: '黑曜石 01 号流动餐车 · 西藏北路曲阜路交叉口 · 主站驻点',
      displayTitle: '黑曜石 01 号流动餐车 · 西藏北路曲阜路交叉口 · …',
    },
    {
      id: '02',
      name: '黑曜石 02 号',
      title: '黑曜石 02 号流动餐车 · 静安大悦城北座办公楼连廊',
      displayTitle: '黑曜石 02 号流动餐车 · 静安大悦城北座办公楼连廊',
    },
    {
      id: '03',
      name: '黑曜石 03 号',
      title: '黑曜石 03 号流动餐车 · 苏河湾万象天地西里广场',
      displayTitle: '黑曜石 03 号流动餐车 · 苏河湾万象天地西里广场',
    },
    {
      id: '04',
      name: '黑曜石 04 号',
      title: '黑曜石 04 号流动餐车 · 汉中路光复路口 · 静安国际中心',
      displayTitle: '黑曜石 04 号流动餐车 · 汉中路光复路口 · 静安国…',
    },
  ];

  const statusList = [
    {
      key: 'cooking',
      icon: '🔥',
      label: '现烤制作中 (Preparing)',
      valueTag: 'value: cooking',
    },
    {
      key: 'delivering',
      icon: '⚡',
      label: '专送骑手配送中 (Delivering)',
      valueTag: 'value: delivering',
    },
    {
      key: 'ready',
      icon: '⏱',
      label: '待自提/就餐 (Ready)',
      valueTag: 'value: ready',
    },
    {
      key: 'completed',
      icon: '🛡',
      label: '订单已履约送达 (Completed)',
      valueTag: 'value: completed',
    },
    {
      key: '制作链路',
      icon: '🍳',
      label: '状态机 · 制作链路 (7态)',
      valueTag: 'fsm: 制作链路',
    },
    {
      key: '配送链路',
      icon: '🛵',
      label: '状态机 · 配送链路 (4态)',
      valueTag: 'fsm: 配送链路',
    },
    {
      key: '终态',
      icon: '✓',
      label: '状态机 · 终态归档 (4态)',
      valueTag: 'fsm: 终态',
    },
    {
      key: '异常',
      icon: '⚠️',
      label: '状态机 · 异常工单 (4态)',
      valueTag: 'fsm: 异常',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tree-filter-title"
      onClick={onClose}
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[4px] border border-[#D3D1CB] w-full max-w-[420px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#111827]"
      >
        {/* Header: 层级树状筛选器              ↺ 重置全部 */}
        <div className="px-4 py-3 bg-[#FCFCFB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#3f4a5b]">account_tree</span>
            <h2 id="tree-filter-title" className="font-headline-sm font-bold text-sm text-[#111827] tracking-tight">
              层级树状筛选器
            </h2>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleReset}
              className="text-xs text-[#3f4a5b] hover:text-[#004f77] flex items-center gap-1 font-bold cursor-pointer active:scale-95 transition-all select-none px-2 py-1 rounded-[3px] hover:bg-[#E2E2DF]/60"
              title="重置全部筛选条件"
            >
              <span className="material-symbols-outlined text-[15px] leading-none">refresh</span>
              <span>重置全部</span>
            </button>
            <button
              onClick={onClose}
              aria-label="关闭筛选器"
              className="w-7 h-7 flex items-center justify-center text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#E2E2DF]/60 rounded-[3px] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">close</span>
            </button>
          </div>
        </div>

        {/* Divider ───────────────────────────────────────────────────────── */}
        <div className="border-b border-[#E2E2DF] w-full" />

        {/* Tree Content */}
        <div className="p-3.5 overflow-y-auto flex flex-col gap-2.5 text-xs">
          {/* Node 1: ✔ 全部餐车与订单会话 (All)   ← 当前选中（绿底 + ✓） */}
          <button
            onClick={() => {
              onSelect({ type: 'all', value: 'all', label: '全部餐车与订单会话 (All)' });
              onClose();
            }}
            className={`w-full px-3 py-2.5 rounded-[3px] flex items-center justify-between text-left transition-all cursor-pointer ${
              isAllActive
                ? 'bg-[#2b593f] text-white font-bold shadow-xs'
                : 'bg-white text-[#37352F] border border-[#E2E2DF] hover:bg-[#FCFCFB] hover:border-[#D3D1CB]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`text-[14px] font-bold ${isAllActive ? 'text-white' : 'text-[#2b593f]'}`}>
                ✔
              </span>
              <span className="truncate text-[12px] font-semibold tracking-tight">
                全部餐车与订单会话 (All)
              </span>
            </div>
            {isAllActive ? (
              <span className="text-[10px] bg-white/20 text-white px-2 py-0.5 rounded-[2px] font-bold shrink-0 flex items-center gap-1">
                <span>✓</span>
                <span>当前选中</span>
              </span>
            ) : (
              <span className="text-[10px] text-[#A8A6A1] tabular-nums">选择</span>
            )}
          </button>

          {/* Group 1: ▾ 📁 驻点流动餐车 (按餐车)       4辆 */}
          <div className="flex flex-col border border-[#E2E2DF] rounded-[3px] overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => setIsTrucksExpanded(!isTrucksExpanded)}
              className="w-full px-3 py-2 bg-[#FCFCFB] hover:bg-[#F6F6F4] flex items-center justify-between font-bold text-[#37352F] cursor-pointer border-b border-[#E2E2DF] transition-colors select-none"
            >
              <div className="flex items-center gap-1.5 min-w-0 text-[#111827]">
                <span className="material-symbols-outlined text-[16px] text-[#8A9096] leading-none">
                  {isTrucksExpanded ? 'expand_more' : 'chevron_right'}
                </span>
                <span className="text-[13px]">📁</span>
                <span className="truncate text-[12px] font-bold">驻点流动餐车 (按餐车)</span>
              </div>
              <span className="tabular-nums text-[10px] text-[#5A5854] bg-[#E2E2DF]/90 px-2 py-0.5 rounded-[2px] shrink-0 font-bold border border-[#D3D1CB]/50">
                4辆
              </span>
            </button>

            {isTrucksExpanded && (
              <div className="flex flex-col divide-y divide-[#F6F6F4] py-0.5 bg-white">
                {trucksList.map((truck) => {
                  const isSelected = selection.type === 'truck' && selection.value === truck.name;
                  return (
                    <button
                      key={truck.id}
                      onClick={() => {
                        onSelect({ type: 'truck', value: truck.name, label: truck.title });
                        onClose();
                      }}
                      className={`w-full py-2 px-3 text-left flex items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#2b593f] text-white font-bold shadow-xs'
                          : 'text-[#37352F] hover:bg-[#FCFCFB]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pl-3">
                        <span className="text-[13px] shrink-0">🚚</span>
                        <span
                          className={`truncate text-[11px] leading-relaxed ${
                            isSelected ? 'text-white font-bold' : 'text-[#37352F]'
                          }`}
                          title={truck.title}
                        >
                          {truck.displayTitle}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 ml-1.5">
                        {isSelected ? (
                          <span className="text-[10px] bg-white/20 text-white px-1.5 py-0.5 rounded-[2px] font-bold flex items-center gap-1">
                            <span>✓</span>
                            <span>选中</span>
                          </span>
                        ) : (
                          <span className="material-symbols-outlined text-[#D3D1CB] text-[14px]">
                            chevron_right
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Group 2: ▾ 📁 履约工况状态 (按状态)       4类 */}
          <div className="flex flex-col border border-[#E2E2DF] rounded-[3px] overflow-hidden bg-white shadow-2xs">
            <button
              onClick={() => setIsStatusExpanded(!isStatusExpanded)}
              className="w-full px-3 py-2 bg-[#FCFCFB] hover:bg-[#F6F6F4] flex items-center justify-between font-bold text-[#37352F] cursor-pointer border-b border-[#E2E2DF] transition-colors select-none"
            >
              <div className="flex items-center gap-1.5 min-w-0 text-[#111827]">
                <span className="material-symbols-outlined text-[16px] text-[#8A9096] leading-none">
                  {isStatusExpanded ? 'expand_more' : 'chevron_right'}
                </span>
                <span className="text-[13px]">📁</span>
                <span className="truncate text-[12px] font-bold">履约工况状态 (按状态)</span>
              </div>
              <span className="tabular-nums text-[10px] text-[#5A5854] bg-[#E2E2DF]/90 px-2 py-0.5 rounded-[2px] shrink-0 font-bold border border-[#D3D1CB]/50">
                4类
              </span>
            </button>

            {isStatusExpanded && (
              <div className="flex flex-col divide-y divide-[#F6F6F4] py-0.5 bg-white">
                {statusList.map((st) => {
                  const isSelected = selection.type === 'status' && selection.value === st.key;
                  return (
                    <button
                      key={st.key}
                      onClick={() => {
                        onSelect({ type: 'status', value: st.key, label: st.label });
                        onClose();
                      }}
                      className={`w-full py-2 px-3 text-left flex items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#2b593f] text-white font-bold shadow-xs'
                          : 'text-[#37352F] hover:bg-[#FCFCFB]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pl-3">
                        <span className="text-[13px] shrink-0">{st.icon}</span>
                        <span
                          className={`truncate text-[11px] leading-relaxed ${
                            isSelected ? 'text-white font-bold' : 'text-[#37352F] font-medium'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                        <span
                          className={`tabular-nums text-[9px] px-1.5 py-0.5 rounded ${
                            isSelected
                              ? 'bg-white/20 text-white font-bold'
                              : 'bg-[#F6F6F4] text-[#8A9096] border border-[#E2E2DF]'
                          }`}
                        >
                          {st.valueTag}
                        </span>
                        {isSelected && (
                          <span className="text-white text-[12px] font-bold">
                            ✓
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-[#E2E2DF] bg-[#FCFCFB] flex items-center justify-between">
          <div className="text-[11px] text-[#71767B] tabular-nums truncate max-w-[250px] flex items-center gap-1.5">
            <span className="text-[#A8A6A1]">当前筛选:</span>
            <span className="font-bold text-[#3f4a5b] truncate">
              {selection.label || '全部'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-[3px] bg-[#3f4a5b] hover:bg-[#00527b] text-white font-bold text-xs transition-all shadow-xs cursor-pointer active:scale-95"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
