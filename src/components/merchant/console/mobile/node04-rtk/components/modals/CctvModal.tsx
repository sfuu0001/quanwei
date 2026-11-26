import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { sound } from '../../utils/audio';
import { AnimatedButton } from '../ui/AnimatedButton';

interface CctvModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTableId?: string;
}

export const CctvModal: React.FC<CctvModalProps> = ({
  isOpen,
  onClose,
  initialTableId,
}) => {
  const [activeCam, setActiveCam] = useState<'patio' | 'bar' | 'queue'>(
    initialTableId?.startsWith('B') ? 'bar' : 'patio'
  );
  const [timestamp, setTimestamp] = useState<string>('');
  const [isIrMode, setIsIrMode] = useState<boolean>(false);
  const [panOffset, setPanOffset] = useState<number>(0);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimestamp(
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
          now.getDate()
        ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const triggerSnapshot = () => {
    sound.playCompleteChime();
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 200);
    setToastMsg(`📸 已抓拍 CAM-0${activeCam === 'patio' ? '1' : activeCam === 'bar' ? '2' : '3'} 监控存证帧`);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const handlePan = (delta: number) => {
    sound.playTick();
    setPanOffset((prev) => Math.max(-20, Math.min(20, prev + delta)));
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[390px] w-[92vw] max-h-[88vh] bg-[#090d16] text-slate-100 rounded-[8px] border shadow-2xl overflow-hidden flex flex-col transition-colors duration-300 ${
          isIrMode ? 'border-emerald-600 shadow-[0_0_24px_rgba(16,185,129,0.25)]' : 'border-slate-700'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-[#020617]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
            <span className="tabular-nums text-[11px] font-bold tracking-wider text-red-400">
              REC · LIVE 1080P
            </span>
            <span className="text-[11px] text-slate-300 font-medium">
              {activeCam === 'patio' ? '餐车外摆区 CAM-01' : activeCam === 'bar' ? '车内吧台 CAM-02' : '候客队列 CAM-03'}
            </span>
            {isIrMode && (
              <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-950 text-emerald-400 border border-emerald-700 tabular-nums font-bold animate-pulse">
                IR-NIGHT
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onClose();
            }}
            className="p-1 rounded text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        {/* Video Canvas Simulation */}
        <div
          className={`relative w-full aspect-16/10 overflow-hidden flex flex-col items-center justify-center border-b border-slate-800 select-none transition-all duration-300 ${
            isIrMode ? 'bg-[#021f14] filter contrast-125' : 'bg-[#050b14]'
          }`}
        >
          {/* Shutter flash animation */}
          {isFlashing && (
            <div className="absolute inset-0 bg-white/90 z-30 pointer-events-none transition-opacity" />
          )}

          {/* CRT scanline sweep */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25">
            <div className="w-full h-8 bg-gradient-to-b from-transparent via-cyan-400/20 to-transparent animate-hud-scanline" />
          </div>

          {/* Grid lines overlay */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b22_1px,transparent_1px),linear-gradient(to_bottom,#1e293b22_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

          {/* Telemetry info top-left */}
          <div className="absolute top-2.5 left-3 tabular-nums text-[9px] text-emerald-400/90 leading-tight z-10">
            <div>NODE-04·RTK CCTV MATRIX</div>
            <div>FPS: 30.0 / 4.2Mbps / 42ms</div>
            <div>{timestamp}</div>
          </div>

          {/* Telemetry info top-right */}
          <div className="absolute top-2.5 right-3 tabular-nums text-[9px] text-slate-400 text-right z-10">
            <div>PTZ PAN: {panOffset}°</div>
            <div>GPS: 31.2304°N, 121.4737°E</div>
            <div className="text-emerald-400">CAN-BUS: SYNCED</div>
          </div>

          {/* AI Object Detection Bounding Boxes */}
          <div
            className="relative z-10 w-full h-full flex items-center justify-center transition-transform duration-300"
            style={{ transform: `translateX(${panOffset * 2}px)` }}
          >
            {/* AI Box 1: Table Detection */}
            <div className="absolute top-10 left-12 border border-emerald-400/80 rounded-[2px] p-1.5 bg-emerald-950/30 text-emerald-300 tabular-nums text-[9px] animate-reticle">
              <div className="flex items-center gap-1 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>[桌位 A1: 2人] 99% CONF</span>
              </div>
              <div className="text-[8.5px] text-emerald-400/70">就餐时长: 28m · 骨碟就绪</div>
            </div>

            {/* AI Box 2: Staff Detection */}
            <div className="absolute bottom-8 right-14 border border-cyan-400/80 rounded-[2px] p-1.5 bg-cyan-950/30 text-cyan-300 tabular-nums text-[9px] animate-reticle">
              <div className="flex items-center gap-1 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                <span>[传菜员: 阿豪 No.02]</span>
              </div>
              <div className="text-[8.5px] text-cyan-400/70">动作: 传菜送达 · 巡台中</div>
            </div>

            {/* Central Camera HUD Crosshair */}
            <div className="flex flex-col items-center gap-1.5 text-center p-4">
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center border transition-all ${
                  isIrMode
                    ? 'bg-emerald-900/60 border-emerald-400 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                    : 'bg-slate-900/80 border-cyan-500/50 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.25)]'
                }`}
              >
                <span className="material-symbols-outlined text-[22px] animate-pulse">
                  videocam
                </span>
              </div>
              <div className="text-[11.5px] font-bold text-slate-200">
                {initialTableId ? `正在聚焦视察 [${initialTableId}] 动态` : '智能多目云台实时巡视'}
              </div>
              <div className="text-[9.5px] text-slate-400 max-w-[260px]">
                全景视差融合 · 自动跟踪宾客起座与上餐时序
              </div>
            </div>
          </div>

          {/* Quick HUD toast notice */}
          {toastMsg && (
            <div className="absolute top-1/2 -translate-y-1/2 px-3 py-1 bg-black/85 border border-emerald-500/80 text-emerald-300 text-[11px] tabular-nums rounded shadow-lg z-20 animate-bounce">
              {toastMsg}
            </div>
          )}

          {/* Camera controls toolbar on bottom of video */}
          <div className="absolute bottom-2 inset-x-3 flex items-center justify-between text-[10px] z-10 tabular-nums">
            <div className="flex items-center gap-1 bg-black/70 px-2 py-0.5 rounded border border-slate-700/80">
              <button
                type="button"
                onClick={() => handlePan(-5)}
                className="hover:text-emerald-400 cursor-pointer px-0.5"
                title="云台向左微调"
              >
                ◀
              </button>
              <span className="text-slate-400">PAN</span>
              <button
                type="button"
                onClick={() => handlePan(5)}
                className="hover:text-emerald-400 cursor-pointer px-0.5"
                title="云台向右微调"
              >
                ▶
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setIsIrMode(!isIrMode);
                }}
                className={`px-2 py-0.5 rounded border transition-all cursor-pointer flex items-center gap-0.5 ${
                  isIrMode
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-black/70 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[11px]">nightlight</span>
                <span>IR夜视</span>
              </button>

              <button
                type="button"
                onClick={triggerSnapshot}
                className="px-2 py-0.5 rounded bg-black/70 border border-slate-700 text-slate-300 hover:text-white hover:border-cyan-400 transition-all cursor-pointer flex items-center gap-0.5"
              >
                <span className="material-symbols-outlined text-[11px]">photo_camera</span>
                <span>快照</span>
              </button>
            </div>
          </div>
        </div>

        {/* Cam channel switch tabs & finish action */}
        <div className="p-2.5 bg-[#0b101b] flex items-center justify-between gap-1.5 text-[11px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveCam('patio');
              }}
              className={`px-2 py-1 rounded text-[10.5px] font-semibold transition-all cursor-pointer ${
                activeCam === 'patio'
                  ? 'bg-[#006699] text-white shadow-2xs font-bold'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              外摆 CAM-01
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveCam('bar');
              }}
              className={`px-2 py-1 rounded text-[10.5px] font-semibold transition-all cursor-pointer ${
                activeCam === 'bar'
                  ? 'bg-[#006699] text-white shadow-2xs font-bold'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              吧台 CAM-02
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveCam('queue');
              }}
              className={`px-2 py-1 rounded text-[10.5px] font-semibold transition-all cursor-pointer ${
                activeCam === 'queue'
                  ? 'bg-[#006699] text-white shadow-2xs font-bold'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              等位 CAM-03
            </button>
          </div>

          <AnimatedButton
            variant="white"
            size="xs"
            showArrows={false}
            onClick={() => {
              sound.playCompleteChime();
              onClose();
            }}
            leftIcon={<span className="material-symbols-outlined text-[13px] text-[#006699]">check</span>}
            className="h-7 text-[10.5px] font-bold border border-slate-700 text-slate-900 shadow-xs"
          >
            完成巡视
          </AnimatedButton>
        </div>
      </motion.div>
    </motion.div>
  );
};
