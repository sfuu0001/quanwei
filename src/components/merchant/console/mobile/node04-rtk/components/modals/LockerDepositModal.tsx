import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Order, ThermalLocker } from '../../types';
import { sound } from '../../utils/audio';

interface LockerDepositModalProps {
  order: Order;
  lockers: ThermalLocker[];
  onClose: () => void;
  onDeposit: (lockerBayNumber: string) => void;
}

export const LockerDepositModal: React.FC<LockerDepositModalProps> = ({ order, lockers, onClose, onDeposit }) => {
  const [selectedBay, setSelectedBay] = useState<string>('02');
  const [depositing, setDepositing] = useState(false);

  const handleConfirm = () => {
    setDepositing(true);
    sound.playLockerBeep();
    setTimeout(() => {
      onDeposit(selectedBay);
      onClose();
    }, 800);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-sm w-full rounded-[4px] shadow-2xl border border-[#d1d5db] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9F7] border-b border-[#d1d5db]">
          <div className="flex items-center gap-1.5 font-bold text-[#0f172a] text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#006699]">sensor_door</span>
            <span>出餐入柜分配 · #{order.id}</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          <div className="text-[12px] text-[#8A9096] font-medium">
            选择目标恒温柜格位（55°C保温恒湿区）
          </div>

          <div className="grid grid-cols-3 gap-2">
            {lockers.slice(0, 9).map((locker) => {
              const isOccupied = locker.status !== 'empty' && locker.orderId !== order.id;
              const isCurrent = locker.bayNumber === selectedBay;
              return (
                <motion.button
                  key={locker.id}
                  type="button"
                  whileTap={!isOccupied ? { scale: 0.92 } : undefined}
                  disabled={isOccupied}
                  onClick={() => setSelectedBay(locker.bayNumber)}
                  className={`h-16 p-2 rounded-[4px] border flex flex-col items-center justify-center transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-[#006699] bg-[#eef3fa] text-[#006699] font-bold shadow-2xs'
                      : isOccupied
                      ? 'border-[#e2e8f0] bg-[#F6F6F4] text-[#A8A6A1] cursor-not-allowed'
                      : 'border-[#d1d5db] bg-[#FAF9F7] text-[#5A5854] hover:bg-white'
                  }`}
                >
                  <span className="text-[11px] tabular-nums">{locker.bayNumber}号仓</span>
                  <span className="text-[10px] tabular-nums text-[#006699] font-bold">{locker.temperature}°C</span>
                  <span className="text-[9.5px] text-[#8A9096] mt-0.5">
                    {isOccupied ? '占用' : isCurrent ? '选中' : '空闲'}
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db] text-[11px] space-y-1">
            <div className="flex justify-between">
              <span className="text-[#8A9096]">入柜餐品:</span>
              <span className="font-bold text-[#0f172a]">{order.items.length}品 · {order.items.reduce((s, i) => s + i.quantity, 0)}件</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A9096]">提货码规则:</span>
              <span className="tabular-nums text-[#006699] font-bold">自动下发 SMS 至顾客终端</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-3 bg-[#FAF9F7] border-t border-[#d1d5db]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-[4px] bg-white border border-[#d1d5db] text-[#5A5854] text-[12px] font-medium hover:bg-[#FCFCFB] transition-colors cursor-pointer"
          >
            取消
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={handleConfirm}
            disabled={depositing}
            className="flex items-center gap-1 px-4 py-1.5 rounded-[4px] bg-[#006699] text-white text-[12px] font-bold hover:bg-[#005580] disabled:opacity-50 shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">done</span>
            <span>{depositing ? '入柜校验中...' : `入柜至${selectedBay}号柜`}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
