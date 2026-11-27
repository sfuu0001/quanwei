import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { printerAudio } from '../../utils/audio';

interface GlassSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  className?: string;
  unit?: string;
  valueDisplay?: string | number;
}

/**
 * GlassSlider:
 * - 大容器毛玻璃整体包裹 (Glassmorphism backdrop-blur, semi-transparent white, border, shadow)
 * - 横向排列 (flex flex-row items-center gap-2)
 * - 背景为白色轨道 (White track with subtle border and inner shadow)
 * - 按钮/滑块从左侧位置0到100向右侧平滑滑动 (0 to 100% position)
 * - 右侧有个正方形容器里面文本是数值或文本 (Square container on the right displaying value/text)
 */
export const GlassSlider: React.FC<GlassSliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  className = '',
  unit = '',
  valueDisplay,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Range and percentage calculation (0 to 1)
  const range = max - min || 1;
  const progressPercent = Math.min(1, Math.max(0, (value - min) / range));

  const progressMv = useMotionValue(progressPercent);

  useEffect(() => {
    if (!isDragging) {
      progressMv.set(progressPercent);
    }
  }, [progressPercent, isDragging, progressMv]);

  const smoothProgress = useSpring(progressMv, {
    stiffness: 450,
    damping: 32,
    mass: 0.15,
  });

  const handleMove = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const relativeX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const rawRatio = relativeX / rect.width;
      const rawVal = min + rawRatio * range;

      // Snap to step
      const stepsCount = Math.round((rawVal - min) / step);
      const steppedVal = Math.min(max, Math.max(min, Number((min + stepsCount * step).toFixed(2))));

      if (steppedVal !== value) {
        printerAudio.playBeep();
        onChange(steppedVal);
      }
      progressMv.set((steppedVal - min) / range);
    },
    [min, max, step, range, value, onChange, progressMv]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    handleMove(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    handleMove(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignored
    }
  };

  return (
    <div
      className={`w-full flex flex-row items-center gap-2 p-1.5 rounded-xl bg-white/70 backdrop-blur-md border border-white/60 shadow-[0_4px_16px_rgba(0,0,0,0.04)] select-none transition ${className}`}
    >
      {/* 滑块轨道区：白色背景底轨，从左侧位置0到100向右侧 */}
      <div className="relative flex-1 py-1">
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative w-full h-4 rounded-full bg-white border border-[#E2E2DF]/90 shadow-[inset_0_1px_3px_rgba(0,0,0,0.06)] cursor-pointer flex items-center overflow-visible group"
        >
          {/* 左侧填充渐变轨迹 */}
          <motion.div
            style={{ width: useTransform(smoothProgress, (p) => `${p * 100}%`) }}
            className="absolute left-0 top-0 bottom-0 bg-[#71767B] rounded-full"
          />

          {/* 按钮从左侧位置0到100向右侧 */}
          <motion.div
            style={{
              left: useTransform(smoothProgress, (p) => `${p * 100}%`),
            }}
            className="absolute -translate-x-1/2 top-1/2 -translate-y-1/2 pointer-events-none z-10"
          >
            <div
              className={`w-5 h-5 rounded-full bg-white border-2 border-[#71767B] shadow-[0_2px_6px_rgba(0,0,0,0.12)] flex items-center justify-center transition-transform ${
                isDragging ? 'scale-110' : 'group-hover:scale-105'
              }`}
            >
              <div className="w-1.5 h-1.5 rounded-full bg-[#71767B]" />
            </div>
          </motion.div>
        </div>
      </div>

      {/* 右侧正方形容器：里面文本是数值或文本 */}
      <div className="w-[32px] h-[32px] shrink-0 rounded-lg bg-white/95 border border-[#E2E2DF]/90 shadow-2xs flex flex-col items-center justify-center text-center tabular-nums overflow-hidden">
        <span className="text-xs font-bold text-black leading-tight">
          {valueDisplay !== undefined ? valueDisplay : value}
        </span>
        {unit && (
          <span className="text-[8px] text-[#8A9096] font-medium leading-none tracking-tighter">
            {unit}
          </span>
        )}
      </div>
    </div>
  );
};
