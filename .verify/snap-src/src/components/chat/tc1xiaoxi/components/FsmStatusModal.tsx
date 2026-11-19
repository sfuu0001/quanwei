import React, { useState } from 'react';
import {
  Order,
  StateMachineStatus,
  StateMachineCategory,
  FSM_GROUPS,
  getFsmBadgeClass,
  getFsmDotColor,
  getFsmShortLabel,
} from '../utils/order-pipeline';

interface FsmStatusModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectStatus: (orderId: string, status: StateMachineStatus) => void;
}

export const FsmStatusModal: React.FC<FsmStatusModalProps> = ({
  order,
  isOpen,
  onClose,
  onSelectStatus,
}) => {
  const [activeTab, setActiveTab] = useState<StateMachineCategory | '全部'>('全部');
  const [filterQuery, setFilterQuery] = useState('');

  if (!isOpen || !order) return null;

  const handleSelect = (status: StateMachineStatus) => {
    onSelectStatus(order.id, status);
    onClose();
  };

  const filteredGroups = FSM_GROUPS.map((group) => {
    if (activeTab !== '全部' && group.category !== activeTab) {
      return null;
    }
    const matchingStatuses = group.statuses.filter((st) =>
      filterQuery ? st.includes(filterQuery.trim()) : true
    );
    if (matchingStatuses.length === 0) return null;
    return {
      ...group,
      statuses: matchingStatuses,
    };
  }).filter(Boolean) as typeof FSM_GROUPS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fsm-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[4px] border border-[#D3D1CB] w-full max-w-[480px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#0f172a]"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-[#D3D1CB] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[#006494] text-[20px]">
              reorder
            </span>
            <div className="flex flex-col min-w-0">
              <h2 id="fsm-modal-title" className="font-headline-sm font-bold text-sm text-slate-900 truncate">
                流转动态状态机 · {order.id}
              </h2>
              <span className="text-[10px] text-slate-500 font-mono truncate">
                {order.truckName} · {order.channelLabel}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭状态机面板"
            className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-[3px] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        {/* Current Status Banner */}
        <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">当前工况状态:</span>
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] font-bold text-[11px] border ${getFsmBadgeClass(order.fsmStatus)}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: getFsmDotColor(order.fsmStatus) }}
              />
              <span className="font-bold underline decoration-slate-400/50">[{getFsmShortLabel(order.fsmStatus)}]</span>
              <span className="font-medium text-slate-700">{order.fsmStatus}</span>
            </span>
          </div>
        </div>

        {/* Category Tabs & Quick Search */}
        <div className="p-3 border-b border-slate-200 bg-white flex flex-col gap-2">
          {/* Quick Search */}
          <div className="flex items-center bg-slate-50 px-2.5 h-7 rounded-[3px] border border-slate-200 gap-1.5">
            <span className="material-symbols-outlined text-slate-400 text-[15px]">search</span>
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="搜索状态机指令 (例: 炙烤 / 转派 / 妥投 / 退款)"
              className="bg-transparent w-full text-slate-800 placeholder:text-slate-400 text-xs focus:outline-none"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                className="text-slate-400 hover:text-slate-600"
              >
                <span className="material-symbols-outlined text-[13px]">cancel</span>
              </button>
            )}
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(['全部', '制作链路', '配送链路', '终态', '异常'] as const).map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-2 h-6 shrink-0 rounded-[3px] text-[11px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#006494] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Groups List */}
        <div className="p-3 overflow-y-auto flex flex-col gap-3 text-xs flex-1">
          {filteredGroups.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs flex flex-col items-center gap-1">
              <span className="material-symbols-outlined text-[24px]">search_off</span>
              <span>未匹配到相关状态机文本</span>
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.category} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 px-1">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#006494]">
                      {group.icon}
                    </span>
                    <span>{group.title}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {group.statuses.length}项
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {group.statuses.map((status) => {
                    const isSelected = order.fsmStatus === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => handleSelect(status)}
                        className={`px-2.5 py-2 rounded-[3px] border text-left flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#006494] text-white border-[#006494] font-bold shadow-xs'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 pr-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: isSelected ? '#ffffff' : group.dotColor,
                            }}
                          />
                          <span
                            className={`text-[10px] px-1 py-0.2 rounded font-mono font-bold shrink-0 ${
                              isSelected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {getFsmShortLabel(status)}
                          </span>
                          <span className="truncate text-[11px] leading-tight">
                            {status}
                          </span>
                        </div>
                        {isSelected ? (
                          <span className="material-symbols-outlined text-[15px] text-white shrink-0">
                            check
                          </span>
                        ) : (
                          <span className="material-symbols-outlined text-[14px] text-slate-300 shrink-0">
                            chevron_right
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500 font-mono">
            点击任意工况即刻更新车机遥测与履约流水
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-[3px] transition-colors cursor-pointer"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
};
