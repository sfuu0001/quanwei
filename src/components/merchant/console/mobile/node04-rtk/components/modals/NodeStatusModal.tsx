import React from 'react';
import { motion } from 'motion/react';
import { sound } from '../../utils/audio';

interface NodeStatusModalProps {
  onClose: () => void;
}

export const NodeStatusModal: React.FC<NodeStatusModalProps> = ({ onClose }) => {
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
            <span className="material-symbols-outlined text-[18px] text-[#006699]">sensors</span>
            <span>NODE-04·RTK 硬件与总线遥测</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 tabular-nums text-[12px] text-slate-700">
          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] space-y-1 border border-[#d1d5db]">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">RTK 差分高精度定位:</span>
              <span className="text-[#006699] font-bold">2.4cm (FIX 锁定)</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">北斗/GPS 双频卫星:</span>
              <span className="text-[#0f172a]">28 颗在线</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">网络往返延迟 (RTT):</span>
              <span className="text-emerald-600 font-bold">14ms · 极优</span>
            </div>
          </div>

          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] space-y-1 border border-[#d1d5db]">
            <div className="text-[11px] font-bold text-slate-500 mb-1">CAN 2.0B / URBAN-RADAR BUS</div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">总线负载率:</span>
              <span className="text-[#0f172a]">18.4% (500 kbps)</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">恒温柜 PID 控温帧:</span>
              <span className="text-[#006699]">OK (周期 100ms)</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">智能地磁感知站格:</span>
              <span className="text-emerald-600">已就绪 (01号流动格)</span>
            </div>
          </div>

          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] space-y-1 border border-[#d1d5db]">
            <div className="text-[11px] font-bold text-slate-500 mb-1">热敏集群通讯 (三机状态)</div>
            <div className="grid grid-cols-3 gap-1 text-[10px] text-center pt-1">
              <div className="p-1 rounded-[3px] bg-white border border-[#d1d5db]">
                <div>主厨热敏</div>
                <div className="text-[#006699] font-bold">READY</div>
              </div>
              <div className="p-1 rounded-[3px] bg-white border border-[#d1d5db]">
                <div>水吧出单</div>
                <div className="text-[#006699] font-bold">READY</div>
              </div>
              <div className="p-1 rounded-[3px] bg-white border border-[#d1d5db]">
                <div>前台标签</div>
                <div className="text-[#006699] font-bold">ONLINE</div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#FAF9F7] border-t border-[#d1d5db] flex items-center justify-between">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              sound.playPrintSound();
            }}
            className="flex items-center gap-1 text-[11px] text-[#006699] hover:underline cursor-pointer font-bold"
          >
            <span className="material-symbols-outlined text-[14px]">receipt_long</span>
            <span>触发热敏自检页</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              sound.playTick();
              onClose();
            }}
            className="px-4 py-1.5 rounded-[4px] bg-[#006699] text-white text-[12px] font-bold hover:bg-[#005580] shadow-2xs cursor-pointer"
          >
            关闭
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
