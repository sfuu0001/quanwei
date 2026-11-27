import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SystemAlert } from '../../types';
import { sound } from '../../utils/audio';

interface AlertsModalProps {
  alerts: SystemAlert[];
  onClose: () => void;
  onResolve: (alertId: string) => void;
}

export const AlertsModal: React.FC<AlertsModalProps> = ({ alerts, onClose, onResolve }) => {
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
        <div className="flex items-center justify-between px-3 py-2 bg-[#dc2626] text-white">
          <div className="flex items-center gap-1.5 font-bold text-[12px]">
            <span className="material-symbols-outlined text-[16px]">warning</span>
            <span>系统告警 ({alerts.length})</span>
          </div>
          <button
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded hover:bg-black/10 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        <div className="p-3 space-y-2 max-h-[60vh] overflow-y-auto">
          {alerts.length === 0 ? (
            <div className="text-center py-6 text-[#8A9096] text-[12px]">
              <span className="material-symbols-outlined text-[32px] text-[#2b593f] block mb-1">check_circle</span>
              设备运行正常，无活动告警
            </div>
          ) : (
            <AnimatePresence>
              {alerts.map((alert) => (
                <motion.div
                  key={alert.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 20, transition: { duration: 0.2 } }}
                  className="p-2.5 rounded-[4px] border border-[#f0c9c6] bg-[#FAF9F7] flex flex-col gap-1 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[12px] text-[#881313] flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#a01616] animate-ping"></span>
                      {alert.title}
                    </span>
                    <span className="tabular-nums text-[10px] text-[#8A9096]">{alert.time}</span>
                  </div>
                  <p className="text-[11px] text-[#5A5854] leading-relaxed">
                    {alert.description}
                  </p>
                  <div className="flex justify-end pt-0.5">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => {
                        sound.playTick();
                        onResolve(alert.id);
                      }}
                      className="px-2.5 py-1 rounded-[4px] bg-[#006699] text-white hover:bg-[#005580] text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      消警
                    </motion.button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        <div className="p-2.5 bg-surface-container-low border-t border-surface-container flex items-center justify-between">
          <span className="text-[10px] text-on-surface-variant tabular-nums">CAN 2.0B BUS</span>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={onClose}
            className="px-3.5 py-1 rounded-[3px] bg-secondary text-on-secondary text-[11px] font-semibold hover:opacity-95 shadow-xs cursor-pointer"
          >
            关闭
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
