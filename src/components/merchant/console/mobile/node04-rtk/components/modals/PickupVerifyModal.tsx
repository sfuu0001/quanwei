import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';

interface PickupVerifyModalProps {
  order: Order;
  onClose: () => void;
  onVerified: () => void;
}

export const PickupVerifyModal: React.FC<PickupVerifyModalProps> = ({ order, onClose, onVerified }) => {
  const defaultCode = order.pickupInfo?.pickupCode?.replace('#', '') || 'PK-6688';
  const [verifyMode, setVerifyMode] = useState<'scan' | 'manual'>('scan');
  const [inputCode, setInputCode] = useState(defaultCode);
  const [isScanning, setIsScanning] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleExecuteVerify = (codeToVerify: string) => {
    sound.playLockerBeep();
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      setSuccess(true);
      setTimeout(() => {
        onVerified();
        onClose();
      }, 1100);
    }, 600);
  };

  const isCurbside = order.type === 'pickup' || order.channelLabel?.includes('自提') || order.tableInfo?.table?.includes('车');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-md w-full rounded-[6px] shadow-2xl border border-[#d1d5db] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#006494] text-white">
          <div className="flex items-center gap-1.5 font-bold text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#38bdf8]">qr_code_scanner</span>
            <span>到车自提 · 取件码与扫码核销中枢</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-[12px] font-bold">
          <button
            type="button"
            onClick={() => { sound.playTick(); setVerifyMode('scan'); }}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              verifyMode === 'scan'
                ? 'bg-white text-[#006494] border-b-2 border-[#006494]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">qr_code_scanner</span>
            <span>车载/光学相机扫码核销</span>
          </button>
          <button
            type="button"
            onClick={() => { sound.playTick(); setVerifyMode('manual'); }}
            className={`flex-1 py-2.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              verifyMode === 'manual'
                ? 'bg-white text-[#006494] border-b-2 border-[#006494]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">keyboard</span>
            <span>取件码数字手动输入</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-3.5 text-[12px] text-slate-700">
          {/* Order & Curbside info badge */}
          <div className="p-3 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db] space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">工单编号 / UID:</span>
              <span className="tabular-nums font-bold text-[#0f172a]">#{order.id} ({order.uid || 'UID-102938'})</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">自提方式 / 柜位:</span>
              <span className="tabular-nums font-bold text-[#006494]">
                {isCurbside ? '🚗 到车自提 (A区 04号泊位)' : order.pickupInfo?.lockerName || '02号智能恒温柜'}
              </span>
            </div>
            {isCurbside && (
              <div className="flex justify-between items-center text-[11.5px]">
                <span className="text-slate-500">车牌与车型:</span>
                <span className="font-bold text-indigo-700">京A·88899 (黑色特斯拉Model Y)</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-slate-500">系统预设提货码:</span>
              <span className="tabular-nums font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                #{defaultCode}
              </span>
            </div>
          </div>

          {verifyMode === 'scan' ? (
            <div className="space-y-3">
              {/* Simulated Camera Viewfinder */}
              <div className="relative h-40 bg-[#090d16] rounded-[4px] flex flex-col items-center justify-center overflow-hidden border border-slate-700">
                <div
                  className="absolute inset-0 opacity-15"
                  style={{
                    backgroundImage: 'linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)',
                    backgroundSize: '20px 20px',
                  }}
                />
                <div className="relative w-28 h-28 border border-[#38bdf8]/50 rounded-[4px] flex items-center justify-center">
                  <span className="absolute -top-0.5 -left-0.5 w-3.5 h-3.5 border-t-2 border-l-2 border-[#10b981]" />
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 border-t-2 border-r-2 border-[#10b981]" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-3.5 h-3.5 border-b-2 border-l-2 border-[#10b981]" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-b-2 border-r-2 border-[#10b981]" />

                  <motion.div
                    animate={{ y: [-42, 42, -42] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="w-full h-[2px] bg-gradient-to-r from-transparent via-[#10b981] to-transparent shadow-[0_0_8px_#10b981]"
                  />
                  <span className="material-symbols-outlined text-[36px] text-white/20">qr_code_2</span>
                </div>

                <div className="mt-2 flex items-center gap-1.5 tabular-nums text-[10.5px] text-slate-300 z-10">
                  <span className="w-2 h-2 rounded-full bg-[#10b981] animate-ping" />
                  <span>{isScanning ? '光学解码匹配中...' : 'HID 扫码枪就绪 / 将提货码/车牌码对准取景框'}</span>
                </div>
              </div>

              {/* Quick Scan Demo Chips */}
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1.5">快速点击模拟扫码枪 / 车载镜头识别：</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: `#${defaultCode} (本单)`, code: defaultCode },
                    { label: '#PK-6690 (04柜)', code: 'PK-6690' },
                    { label: '#CAR-A4 (到车自提)', code: 'CAR-A4' },
                  ].map((chip, idx) => (
                    <button
                      key={`${chip.code}-${idx}`}
                      type="button"
                      onClick={() => handleExecuteVerify(chip.code)}
                      className="py-1.5 px-2 rounded-[4px] bg-white border border-[#cbd5e1] hover:border-[#006494] text-[#006494] tabular-nums text-[10px] font-bold cursor-pointer shadow-2xs active:scale-95 transition-all truncate"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 py-4">
              <label className="block text-slate-600 text-[12px] font-semibold">请输入顾客出示的 4 位数字提货码：</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 tabular-nums font-bold text-[14px]">#</span>
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                  className="w-full pl-7 pr-3 py-2.5 bg-[#FAF9F7] border border-[#d1d5db] rounded-[4px] tabular-nums font-bold text-[18px] text-[#0f172a] tracking-widest focus:outline-hidden focus:border-[#006494]"
                  placeholder="PK-6688"
                />
              </div>
              <p className="text-[11px] text-slate-400">支持智能恒温柜自动开锁或到车自提车位语音播报妥投</p>
            </div>
          )}

          {/* Success Notification Banner */}
          <AnimatePresence>
            {success && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                className="p-3 bg-emerald-50 border border-emerald-200 rounded-[4px] flex items-center gap-2.5 text-emerald-800"
              >
                <span className="material-symbols-outlined text-[22px] text-emerald-600 animate-bounce">verified</span>
                <div className="text-[12px]">
                  <div className="font-bold">核销验证成功 · 柜门/自提已放行</div>
                  <div className="text-[11px] text-emerald-700">
                    {isCurbside ? '已通知泊位专员及播报语音：到车自提已妥投' : '02号智能恒温柜磁吸锁已弹开，工单状态已更新为已完成'}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-3 bg-[#FAF9F7] border-t border-[#d1d5db]">
          <span className="text-[11px] text-slate-400 tabular-nums">通道: #{order.id} · 安全加密核销</span>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-[4px] bg-white border border-[#d1d5db] text-slate-700 text-[12px] font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              取消
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => handleExecuteVerify(inputCode)}
              disabled={success}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-[4px] bg-[#006494] hover:bg-[#004e75] text-white text-[12px] font-bold disabled:opacity-50 shadow-2xs transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">verified</span>
              <span>{success ? '核销成功' : verifyMode === 'scan' ? '确认扫码核销' : '核销并弹开柜门'}</span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
