import React from 'react';
import { motion } from 'motion/react';
import { sound } from '../../utils/audio';

interface StaffModalProps {
  onClose: () => void;
  todayRevenue: number;
  totalOrders: number;
}

export const StaffModal: React.FC<StaffModalProps> = ({ onClose, todayRevenue, totalOrders }) => {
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
            <span className="material-symbols-outlined text-[18px] text-[#006699]">person</span>
            <span>当前当班调度员</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db]">
            <div className="w-12 h-12 rounded-full bg-[#006699] flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-[24px]">account_circle</span>
            </div>
            <div>
              <div className="font-bold text-[15px] flex items-center gap-2 text-[#0f172a]">
                <span>阿豪 (No.02)</span>
                <span className="text-[11px] px-1.5 py-0.2 rounded bg-[#dbe6f5] text-[#006699] font-medium">主值班</span>
              </div>
              <div className="text-[11.5px] text-[#8A9096] tabular-nums">黑曜石01流动餐车 · 调度中枢权限</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db]">
              <div className="text-[11px] text-[#8A9096]">当班实收</div>
              <div className="tabular-nums font-bold text-[18px] text-[#006699] mt-0.5">¥{todayRevenue.toFixed(2)}</div>
            </div>
            <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db]">
              <div className="text-[11px] text-[#8A9096]">调度工单</div>
              <div className="tabular-nums font-bold text-[18px] text-[#0f172a] mt-0.5">{totalOrders} 笔</div>
            </div>
          </div>

          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] text-[11px] space-y-1 border border-[#d1d5db]">
            <div className="flex justify-between text-[#8A9096]">
              <span>当班打卡时间:</span>
              <span className="tabular-nums text-[#0f172a]">10:00:00 (已连续在岗 2.8h)</span>
            </div>
            <div className="flex justify-between text-[#8A9096]">
              <span>终端安全级别:</span>
              <span className="text-[#2b593f] font-semibold">BIO-TOKEN VERIFIED</span>
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#FAF9F7] border-t border-[#d1d5db] flex items-center justify-end gap-2">
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              sound.playTick();
              onClose();
            }}
            className="px-4 py-1.5 rounded-[4px] bg-[#006699] text-white text-[12px] font-bold hover:bg-[#005580] shadow-2xs cursor-pointer"
          >
            确认
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
