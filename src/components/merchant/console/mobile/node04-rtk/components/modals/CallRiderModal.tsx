import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { DeliveryInfo } from '../../types';
import { sound } from '../../utils/audio';

interface CallRiderModalProps {
  orderId: string;
  deliveryInfo: DeliveryInfo;
  onClose: () => void;
}

export const CallRiderModal: React.FC<CallRiderModalProps> = ({ orderId, deliveryInfo, onClose }) => {
  const [callState, setCallState] = useState<'idle' | 'calling' | 'connected' | 'ended'>('idle');
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (callState === 'calling') {
      sound.playTick();
      timer = setTimeout(() => {
        setCallState('connected');
      }, 2000);
    } else if (callState === 'connected') {
      timer = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [callState]);

  const handleStartCall = () => {
    setCallState('calling');
  };

  const handleEndCall = () => {
    setCallState('ended');
    sound.playTick();
    setTimeout(() => {
      onClose();
    }, 600);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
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
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9F7] border-b border-[#d1d5db]">
          <div className="flex items-center gap-1.5 font-bold text-[#0f172a] text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#006699]">encrypted</span>
            <span>加密调度专线 (SIP Trunking)</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Rider Profile Card */}
        <div className="p-4 space-y-4">
          <div className="flex items-center gap-3 bg-[#FAF9F7] p-3 rounded-[4px] border border-[#d1d5db]">
            <div className="relative w-12 h-12 rounded-full bg-sky-100 text-[#006699] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[28px]">sports_motorsports</span>
              {callState === 'calling' && (
                <span className="absolute inset-0 rounded-full border-2 border-[#006699] animate-ping pointer-events-none"></span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[14px] text-[#0f172a]">{deliveryInfo.riderName}</span>
                <span className="tabular-nums text-[#006699] text-[12px] font-bold">专送骑手</span>
              </div>
              <div className="tabular-nums text-[12px] text-slate-500">{deliveryInfo.riderPhone}</div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                <span className="flex items-center gap-0.5">
                  <span className="material-symbols-outlined text-[12px] text-emerald-600">gps_fixed</span>
                  <span>距餐车约 480m</span>
                </span>
                <span>·</span>
                <span>预计 {deliveryInfo.eta}</span>
              </div>
            </div>
          </div>

          {/* Destination */}
          <div className="p-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db]">
            <div className="text-[10px] text-slate-500">配送目的地 (工单 #{orderId})</div>
            <div className="text-[12px] font-medium text-[#0f172a] mt-0.5 leading-snug">
              {deliveryInfo.address}
            </div>
          </div>

          {/* Call Status Display */}
          <div className="text-center py-2">
            {callState === 'idle' && (
              <div className="text-[12px] text-slate-500">
                点击下方按钮通过虚拟隐私专线联系骑手
              </div>
            )}
            {callState === 'calling' && (
              <div className="flex flex-col items-center gap-1 text-[#006699]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#006699] animate-ping"></span>
                <span className="tabular-nums text-[13px] font-bold">正在接入流动餐车站端网关...</span>
              </div>
            )}
            {callState === 'connected' && (
              <div className="flex flex-col items-center gap-0.5 text-emerald-600">
                <div className="flex items-center gap-1 tabular-nums font-bold text-[18px]">
                  <span className="material-symbols-outlined text-[16px] text-emerald-500 animate-pulse">call</span>
                  <span>{formatTimer(seconds)}</span>
                </div>
                <div className="text-[11px] text-slate-500">SIP 语音信道已连接 · 高清降噪模式</div>
              </div>
            )}
            {callState === 'ended' && (
              <div className="text-[12px] text-slate-500">通话已挂断</div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-3 bg-[#FAF9F7] border-t border-[#d1d5db] flex items-center justify-between">
          <span className="text-[10px] tabular-nums text-slate-500">NODE-04 SIP·VOIP</span>
          {callState === 'idle' ? (
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={handleStartCall}
              className="flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#006699] text-white text-[12px] font-bold hover:bg-[#005580] shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">call</span>
              <span>呼叫骑手</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleEndCall}
              className="flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-rose-600 text-white text-[12px] font-bold hover:bg-rose-700 shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">call_end</span>
              <span>结束通话</span>
            </motion.button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
