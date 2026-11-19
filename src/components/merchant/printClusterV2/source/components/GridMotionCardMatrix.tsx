import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Gauge } from 'lucide-react';
import { PrinterNode } from '../types';
import { PrinterCard } from './PrinterCard';
import { PrinterSlotCard } from './PrinterSlotCard';
import { TiltedCardWrapper } from './TiltedCardWrapper';
import type { BindingPanel } from '../../bridge/dispatchTarget';

interface GridMotionCardMatrixProps {
  printers: PrinterNode[];
  gridMotionEnabled?: boolean;
  tiltedHoverEnabled?: boolean;
  onPrintTest: (printer: PrinterNode) => void;
  onResetCutter: (printer: PrinterNode) => void;
  onFeedPaper: (printer: PrinterNode) => void;
  onRePairBle: (printer: PrinterNode) => void;
  onPreviewTicket: (printer: PrinterNode) => void;
  onRefillPaper: (printer: PrinterNode) => void;
  onSilenceBuzzer: (printer: PrinterNode) => void;
  onCalibrateGap: (printer: PrinterNode) => void;
  onWakeDevice: (printer: PrinterNode) => void;
  onLocateDevice: (printer: PrinterNode) => void;
  onOpenSettings: (printer: PrinterNode) => void;
  onOpenPairModal: (tab?: 'ble' | 'ip' | 'serial') => void;
  /** 首位大卡片（单机接管总控）。提供时该卡横跨 2 列，行分布随之调整为 1/3 */
  leadingCard?: React.ReactNode;
  /** 是否处于接管模式：被接管的卡片降饱和 + 打「已被接管」标签，但**保留维护按钮** */
  takeoverActive?: boolean;
  /** 接管机名称，用于被接管卡片的说明文案 */
  takeoverMasterName?: string;
  /** 收纳目标接口 id —— 它是**承接方**，本身不应被标记「已被接管」或降级 */
  takeoverMasterId?: string;
  /** 出单去向面板工厂（PRD-PRT-2026-003）：由 App 用统一解析器组装后透传给卡片 */
  bindingFor?: (printer: PrinterNode) => BindingPanel;
}

export const GridMotionCardMatrix: React.FC<GridMotionCardMatrixProps> = ({
  printers,
  gridMotionEnabled = true,
  tiltedHoverEnabled = true,
  onPrintTest,
  onResetCutter,
  onFeedPaper,
  onRePairBle,
  onPreviewTicket,
  onRefillPaper,
  onSilenceBuzzer,
  onCalibrateGap,
  onWakeDevice,
  onLocateDevice,
  onOpenSettings,
  onOpenPairModal,
  leadingCard,
  takeoverActive = false,
  takeoverMasterName,
  takeoverMasterId,
  bindingFor,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const row0Ref = useRef<HTMLDivElement>(null);
  const row1Ref = useRef<HTMLDivElement>(null);

  // Entrance state: 'entering' (CSS keyframes from offscreen 100vw) -> 'interactive' (Lerp & ambient)
  const [phase, setPhase] = useState<'entering' | 'interactive'>('entering');

  // Motion speed gear: 'gentle' (0.5x, extra calm), 'calm' (1x, standard slow)
  const [motionGear, setMotionGear] = useState<'gentle' | 'calm'>('calm');

  // Mouse kinematics for interactive phase (strictly horizontal X, Y = 0)
  const mouseRef = useRef({
    currentX: 0,
    targetX: 0,
  });
  const animFrameRef = useRef<number | null>(null);

  // Divide into Layer 1 (一层, Top Row: 01#, 02#, 03#) and Layer 2 (二层, Bottom Row: 04#, 05#, 06#)
  //
  // 单机接管大卡片接入后（PRD-PRT-2026-001）：大卡横跨首行 2 列，故首行只放得下 1 台档口，
  // 第二行放其余 3 台。**不改动两行独立入场动效的架构**（row0 自右、row1 自左），
  // 代价是可见档口从 6 台降为 4 台——超出部分由下方溢出行如实提示，不静默丢弃。
  const row0Printers = useMemo(
    () => (leadingCard ? printers.slice(0, 1) : printers.slice(0, 3)),
    [printers, leadingCard]
  );
  const row1Printers = useMemo(
    () => (leadingCard ? printers.slice(1, 4) : printers.slice(3, 6)),
    [printers, leadingCard]
  );
  const hiddenCount = useMemo(
    () => (leadingCard ? Math.max(0, printers.length - 4) : Math.max(0, printers.length - 6)),
    [printers, leadingCard]
  );

  // Handle completion of entrance animation: slowed down to a majestic 2.6s
  useEffect(() => {
    const timer = setTimeout(() => {
      setPhase('interactive');
    }, 2650);
    return () => clearTimeout(timer);
  }, []);

  // Mouse listener for continuous interactive phase
  useEffect(() => {
    if (!gridMotionEnabled || phase !== 'interactive') return;

    const container = containerRef.current;
    if (!container) return;

    const maxTranslation = motionGear === 'gentle' ? 16 : 22;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width - 0.5;
      // Gentle, restrained horizontal travel
      mouseRef.current.targetX = relX * maxTranslation;
    };

    const handleMouseLeave = () => {
      mouseRef.current.targetX = 0;
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [gridMotionEnabled, phase, motionGear]);

  // Continuous animation loop for interactive phase (Slow, steady, highly damped)
  useEffect(() => {
    if (phase !== 'interactive') return;

    let angle = 0;

    const animate = () => {
      if (!gridMotionEnabled) {
        if (row0Ref.current) row0Ref.current.style.transform = 'translate3d(0, 0, 0)';
        if (row1Ref.current) row1Ref.current.style.transform = 'translate3d(0, 0, 0)';
        animFrameRef.current = requestAnimationFrame(animate);
        return;
      }

      // Very slow ambient breathing frequency (~3x slower than before)
      const freqStep = motionGear === 'gentle' ? 0.005 : 0.008;
      const amplitude = motionGear === 'gentle' ? 1.5 : 2.4;
      angle += freqStep;
      const ambientX = Math.sin(angle) * amplitude;

      // Heavy industrial damping (lerp factor reduced to 0.028 for silky motion)
      const lerpFactor = motionGear === 'gentle' ? 0.02 : 0.028;
      mouseRef.current.currentX +=
        (mouseRef.current.targetX - mouseRef.current.currentX) * lerpFactor;

      const totalX = mouseRef.current.currentX + ambientX;

      // Layer 1 (一层): Positive displacement along X axis
      if (row0Ref.current) {
        row0Ref.current.style.transform = `translate3d(${totalX.toFixed(2)}px, 0px, 0)`;
      }

      // Layer 2 (二层): Symmetrical opposite displacement along X axis (交错对冲操作逻辑)
      if (row1Ref.current) {
        row1Ref.current.style.transform = `translate3d(${(-totalX).toFixed(2)}px, 0px, 0)`;
      }

      animFrameRef.current = requestAnimationFrame(animate);
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [gridMotionEnabled, phase, motionGear]);

  const renderCard = (printer: PrinterNode, staggerIndex = 0) => {
    if (printer.status === 'IDLE_SLOT') {
      return <PrinterSlotCard onOpenPairModal={onOpenPairModal} />;
    }
    // 收纳目标本身不受接管影响：它是**承接方**，不是被收纳方
    const isMaster = !!takeoverMasterId && printer.id === takeoverMasterId;
    const dimmed = takeoverActive && !isMaster;
    return (
      <PrinterCard
        printer={printer}
        onPrintTest={onPrintTest}
        onResetCutter={onResetCutter}
        onFeedPaper={onFeedPaper}
        onRePairBle={onRePairBle}
        onPreviewTicket={onPreviewTicket}
        onRefillPaper={onRefillPaper}
        onSilenceBuzzer={onSilenceBuzzer}
        onCalibrateGap={onCalibrateGap}
        onWakeDevice={onWakeDevice}
        onLocateDevice={onLocateDevice}
        onOpenSettings={onOpenSettings}
        binding={bindingFor?.(printer)}
        takeoverDimmed={dimmed}
        takeoverMasterName={takeoverMasterName}
        takeoverStaggerMs={staggerIndex * 120}
      />
    );
  };

  return (
    <>
      {/* Dynamic Keyframes for First-Frame Offscreen Interleaved Entrance: Slowed to 2.6s */}
      <style>{`
        @keyframes gridMotionSlideFromRight {
          0% {
            transform: translate3d(100vw, 0px, 0);
          }
          100% {
            transform: translate3d(0px, 0px, 0);
          }
        }
        @keyframes gridMotionSlideFromLeft {
          0% {
            transform: translate3d(-100vw, 0px, 0);
          }
          100% {
            transform: translate3d(0px, 0px, 0);
          }
        }
      `}</style>

      <div
        ref={containerRef}
        className="relative flex flex-col gap-4 overflow-hidden py-1 px-0.5 select-none w-full"
        style={{
          filter: 'none',
          backdropFilter: 'none',
        }}
      >
        {/* Subtle HUD status tag during initial boot sequence */}
        {phase === 'entering' && (
          <div className="absolute top-2 right-3 z-30 flex items-center gap-1.5 px-2.5 py-1 bg-[#006494] text-white text-[10px] font-bold rounded shadow-md animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            <span>GRID-MOTION · 缓速交错平稳推进归位中 (2.6s)</span>
          </div>
        )}

        {/* Speed Dampening Fine-tune Tag in Interactive Phase */}
        {phase === 'interactive' && gridMotionEnabled && (
          <div className="absolute top-0 right-2 z-30 opacity-60 hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() =>
                setMotionGear((prev) => (prev === 'calm' ? 'gentle' : 'calm'))
              }
              title="切换网格交错运动阻尼速度"
              className="flex items-center gap-1 px-2 py-0.5 bg-white/80 hover:bg-white border border-[#c4c7c8]/50 text-[#444748] hover:text-[#006494] text-[10px] rounded shadow-2xs cursor-pointer"
            >
              <Gauge size={10} />
              <span>速度: {motionGear === 'gentle' ? '极缓 0.5x' : '平稳 1.0x'}</span>
            </button>
          </div>
        )}

        {/* 一层 (Layer 1, Row 0): Starts from far right (100vw) outside screen and pushes slowly to the left */}
        <div
          ref={row0Ref}
          style={{
            animation:
              phase === 'entering'
                ? 'gridMotionSlideFromRight 2.6s cubic-bezier(0.2, 1, 0.3, 1) forwards'
                : 'none',
            filter: 'none',
            backdropFilter: 'none',
          }}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transform-gpu will-change-transform"
        >
          {/* 首位大卡片：单机接管总控（横跨 2 列） */}
          {leadingCard && (
            <div
              className="md:col-span-2 xl:col-span-2"
              style={{ filter: 'none', backdropFilter: 'none' }}
            >
              {leadingCard}
            </div>
          )}
          {row0Printers.map((printer, i) => (
            <div key={printer.id} style={{ filter: 'none', backdropFilter: 'none' }}>
              <TiltedCardWrapper
                enabled={tiltedHoverEnabled}
                maxTilt={7}
                scaleOnHover={1.015}
                showGlare={true}
              >
                {renderCard(printer, i)}
              </TiltedCardWrapper>
            </div>
          ))}
        </div>

        {/* 二层 (Layer 2, Row 1): Starts from far left (-100vw) outside screen and pushes slowly to the right */}
        <div
          ref={row1Ref}
          style={{
            animation:
              phase === 'entering'
                ? 'gridMotionSlideFromLeft 2.6s cubic-bezier(0.2, 1, 0.3, 1) forwards'
                : 'none',
            filter: 'none',
            backdropFilter: 'none',
          }}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transform-gpu will-change-transform"
        >
          {row1Printers.map((printer, i) => (
            <div key={printer.id} style={{ filter: 'none', backdropFilter: 'none' }}>
              <TiltedCardWrapper
                enabled={tiltedHoverEnabled}
                maxTilt={7}
                scaleOnHover={1.015}
                showGlare={true}
              >
                {renderCard(printer, row0Printers.length + i)}
              </TiltedCardWrapper>
            </div>
          ))}
        </div>

        {/* 溢出提示：接入大卡片后可见位从 6 降为 4，超出的档口如实告知，不静默丢弃 */}
        {hiddenCount > 0 && (
          <div className="px-1 pt-2 text-[11px] text-[#5f6368] flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px] text-[#006494]">info</span>
            另有 {hiddenCount} 台档口未在本视图显示（大卡片占用了 2 个卡片位，可切「表单列表」查看全部）
          </div>
        )}
      </div>
    </>
  );
};
