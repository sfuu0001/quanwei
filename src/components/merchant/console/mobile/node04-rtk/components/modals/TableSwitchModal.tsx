import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';
import { AnimatedButton } from '../ui/AnimatedButton';

interface TableSwitchModalProps {
  order: Order;
  onClose: () => void;
  onConfirm: (newTable: string, newPeople: number) => void;
}

interface TableOption {
  id: string;
  name: string;
  capacity: number;
  area: string;
  zone: 'all' | 'indoor' | 'patio' | 'bar';
  statusLabel: string;
  statusColor: string;
}

const TABLES: TableOption[] = [
  { id: 'A1', name: 'A1号桌', capacity: 4, area: '室内近餐车', zone: 'indoor', statusLabel: '空闲待客', statusColor: '#2b593f' },
  { id: 'A2', name: 'A2号桌', capacity: 4, area: '室内近餐车', zone: 'indoor', statusLabel: '当前占用', statusColor: '#3f4a5b' },
  { id: 'A3', name: 'A3号桌', capacity: 4, area: '室内转角', zone: 'indoor', statusLabel: '待翻台', statusColor: '#c26d00' },
  { id: 'A4', name: 'A4号桌', capacity: 2, area: '室内吧台', zone: 'indoor', statusLabel: '空闲待客', statusColor: '#2b593f' },
  { id: 'B1', name: 'B1号外摆', capacity: 6, area: '露天花园', zone: 'patio', statusLabel: '空闲待客', statusColor: '#2b593f' },
  { id: 'B2', name: 'B2号外摆', capacity: 4, area: '遮阳伞区', zone: 'patio', statusLabel: '空闲待客', statusColor: '#2b593f' },
  { id: 'B3', name: 'B3号外摆', capacity: 2, area: '露台高台', zone: 'patio', statusLabel: '预约锁定', statusColor: '#4a5568' },
  { id: 'C1', name: 'C1号站席', capacity: 2, area: '餐车侧翼', zone: 'bar', statusLabel: '空闲待客', statusColor: '#2b593f' },
];

export const TableSwitchModal: React.FC<TableSwitchModalProps> = ({ order, onClose, onConfirm }) => {
  const currentTableRaw = order.tableInfo?.table || 'A2号桌';
  const currentTableBase = currentTableRaw.split(' ')[0] || 'A2号桌';
  const [selectedTable, setSelectedTable] = useState<string>(
    currentTableBase === 'A2号桌' ? 'A1号桌' : currentTableBase
  );
  const [people, setPeople] = useState<number>(order.tableInfo?.people || 3);
  const [activeZone, setActiveZone] = useState<'all' | 'indoor' | 'patio' | 'bar'>('all');

  const filteredTables = useMemo(() => {
    if (activeZone === 'all') return TABLES;
    return TABLES.filter((t) => t.zone === activeZone);
  }, [activeZone]);

  const targetTableObj = TABLES.find((t) => t.name === selectedTable);
  const isOverCapacity = targetTableObj ? people > targetTableObj.capacity : false;

  const handleSelectTable = (tableName: string) => {
    sound.playTick();
    setSelectedTable(tableName);
  };

  const handleSelectPeople = (num: number) => {
    sound.playTick();
    setPeople(num);
  };

  const handleSave = () => {
    sound.playCompleteChime();
    onConfirm(`${selectedTable} (${people}人)`, people);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#111827]/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        transition={{ type: 'spring', damping: 28, stiffness: 360 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-[440px] w-full rounded-[4px] shadow-2xl border border-[#d3d1cb] overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* 1. Header Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#FAF9F7] border-b border-[#d3d1cb]">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-[3px] bg-[#f0f9ff] border border-[#b9e6fe] text-[#35404e] flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px]">sync_alt</span>
            </div>
            <div className="flex items-center gap-1.5">
              <strong className="text-[13.5px] font-bold text-[#111827] font-['Space_Grotesk']">
                转台调度
              </strong>
              <span className="tabular-nums text-[11px] text-[#71767b] bg-white border border-[#d3d1cb] px-1.5 py-0.2 rounded-[3px]">
                #{order.id}
              </span>
              <span className="text-[10px] text-[#35404e] bg-[#eef3fa] px-1.5 py-0.2 rounded-[3px] font-bold">
                堂食工单
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onClose();
            }}
            className="w-6 h-6 flex items-center justify-center rounded-[3px] text-[#71767b] hover:text-[#111827] hover:bg-[#FAF9F7] transition-colors cursor-pointer"
            title="关闭窗口"
          >
            <span className="material-symbols-outlined text-[17px]">close</span>
          </button>
        </div>

        {/* 2. Modal Body */}
        <div className="p-3.5 space-y-3 overflow-y-auto no-scrollbar">
          {/* Transfer Flow Pipeline Preview Box */}
          <div className="bg-[#FAF9F7] border border-[#d3d1cb] rounded-[4px] p-2.5 flex items-center justify-between gap-2 shadow-2xs">
            {/* Source Table */}
            <div className="flex-1 flex flex-col gap-0.5">
              <span className="text-[10px] text-[#71767b] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8a9096]" />
                <span>原在座席位</span>
              </span>
              <div className="flex items-baseline gap-1">
                <strong className="tabular-nums text-[14px] font-bold text-[#37352f]">
                  {currentTableBase}
                </strong>
                <span className="text-[11px] text-[#71767b] tabular-nums font-medium">
                  ({order.tableInfo?.people || 3}人)
                </span>
              </div>
            </div>

            {/* Transfer Kinetic Indicator */}
            <div className="flex flex-col items-center justify-center shrink-0 px-2">
              <div className="w-6 h-6 rounded-full bg-[#eef3fa] text-[#35404e] flex items-center justify-center border border-[#b9e6fe] shadow-2xs">
                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
              </div>
              <span className="text-[9px] text-[#35404e] tabular-nums font-bold mt-0.5">调转至</span>
            </div>

            {/* Target Table */}
            <div className="flex-1 flex flex-col items-end gap-0.5">
              <span className="text-[10px] text-[#35404e] flex items-center gap-1">
                <span>目标分配席位</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#3f4a5b] animate-pulse" />
              </span>
              <div className="flex items-baseline gap-1">
                <strong className="tabular-nums text-[14px] font-bold text-[#35404e]">
                  {selectedTable}
                </strong>
                <span className="text-[11px] text-[#35404e] tabular-nums font-bold">
                  ({people}人)
                </span>
              </div>
            </div>
          </div>

          {/* Area Filter Segmented Tabs */}
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11.5px] font-bold text-[#1a1a17]">选择目标坐席桌号</span>
            <div className="flex items-center gap-1 bg-[#f6f6f4] p-0.5 rounded-[2px] border border-[#e2e2df] text-[10.5px]">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setActiveZone('all');
                }}
                className={`px-2 py-0.5 rounded-[2px] transition-all cursor-pointer font-medium ${
                  activeZone === 'all'
                    ? 'bg-white text-[#35404e] font-bold shadow-2xs'
                    : 'text-[#71767b] hover:text-[#111827]'
                }`}
              >
                全部({TABLES.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setActiveZone('indoor');
                }}
                className={`px-2 py-0.5 rounded-[2px] transition-all cursor-pointer font-medium ${
                  activeZone === 'indoor'
                    ? 'bg-white text-[#35404e] font-bold shadow-2xs'
                    : 'text-[#71767b] hover:text-[#111827]'
                }`}
              >
                室内
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setActiveZone('patio');
                }}
                className={`px-2 py-0.5 rounded-[2px] transition-all cursor-pointer font-medium ${
                  activeZone === 'patio'
                    ? 'bg-white text-[#35404e] font-bold shadow-2xs'
                    : 'text-[#71767b] hover:text-[#111827]'
                }`}
              >
                外摆
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setActiveZone('bar');
                }}
                className={`px-2 py-0.5 rounded-[2px] transition-all cursor-pointer font-medium ${
                  activeZone === 'bar'
                    ? 'bg-white text-[#35404e] font-bold shadow-2xs'
                    : 'text-[#71767b] hover:text-[#111827]'
                }`}
              >
                站席
              </button>
            </div>
          </div>

          {/* Target Table Cards Grid */}
          <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto no-scrollbar pr-0.5">
            {filteredTables.map((t) => {
              const isSelected = selectedTable === t.name;
              const isCurrent = t.name === currentTableBase;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTable(t.name)}
                  className={`p-2.5 rounded-[2px] text-left border transition-all cursor-pointer relative flex flex-col justify-between gap-1.5 ${
                    isSelected
                      ? 'border-[#35404e] bg-[#f0f9ff] shadow-xs'
                      : isCurrent
                      ? 'border-[#d3d1cb] bg-[#fcfcfb] opacity-80'
                      : 'border-[#e2e2df] bg-white hover:border-[#8a9096] hover:bg-[#fcfcfb]/60 shadow-2xs'
                  }`}
                >
                  {/* Top Row: Name and Check Badge */}
                  <div className="flex items-center justify-between">
                    <span className="font-['Space_Grotesk'] text-[13.5px] font-bold text-[#111827] leading-tight">
                      {t.name}
                    </span>

                    {isSelected ? (
                      <span className="w-4 h-4 rounded-[2px] bg-[#35404e] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-2xs animate-done-burst">
                        ✓
                      </span>
                    ) : isCurrent ? (
                      <span className="text-[9px] px-1 py-0.2 rounded-[2px] bg-[#e2e2df] text-[#71767b] font-medium shrink-0">
                        当前桌
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[9.5px] text-[#71767b]">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: t.statusColor }}
                        />
                        <span className="text-[9.5px]">{t.statusLabel}</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom Row: Area details and Capacity */}
                  <div className="flex items-center justify-between text-[10.5px] text-[#71767b] border-t border-[#f6f6f4] pt-1">
                    <span className="truncate pr-1">{t.area}</span>
                    <span className="tabular-nums text-[#35404e] font-bold shrink-0 bg-[#eef3fa]/60 px-1 py-0.1 rounded-[2px]">
                      限{t.capacity}人
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Diner Count Selector */}
          <div className="pt-1 border-t border-[#f6f6f4] flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-bold text-[#1a1a17]">核对就餐人数</span>
              {isOverCapacity && (
                <span className="text-[10px] text-[#a01616] bg-[#fdf0ef] border border-[#f0c9c6] px-1.5 py-0.2 rounded-[2px] font-bold flex items-center gap-0.5 animate-pulse">
                  <span className="material-symbols-outlined text-[11px]">warning</span>
                  <span>超过目标桌位容量限额 (限{targetTableObj?.capacity}人)</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((num) => {
                const isSelected = people === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSelectPeople(num)}
                    className={`py-1.5 rounded-[2px] text-center tabular-nums font-bold text-[12.5px] border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#35404e] bg-[#35404e] text-white shadow-2xs'
                        : 'border-[#e2e2df] bg-[#fcfcfb] text-[#37352f] hover:bg-white hover:border-[#d3d1cb]'
                    }`}
                  >
                    {num}人
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Action Footer Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#FAF9F7] border-t border-[#d3d1cb]">
          <div className="flex items-center gap-1 text-[10px] text-[#71767b]">
            <span className="material-symbols-outlined text-[13px] text-[#35404e]">info</span>
            <span>后厨划菜屏与各档口将同步联动更新</span>
          </div>

          <div className="flex items-center gap-2">
            <AnimatedButton
              type="button"
              variant="outline"
              size="sm"
              showArrows={false}
              onClick={onClose}
              className="h-8 text-[11px]"
            >
              取消
            </AnimatedButton>

            <AnimatedButton
              type="button"
              variant="primary"
              size="sm"
              showArrows={true}
              onClick={handleSave}
              leftIcon={<span className="material-symbols-outlined text-[13px]">sync_alt</span>}
              className="h-8 text-[11.5px] font-bold"
            >
              确认调台
            </AnimatedButton>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default TableSwitchModal;

