import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { printerAudio } from '../../utils/audio';

interface WakeSliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  className?: string;
  unit?: string;
  marks?: { value: number; label: string }[];
}

/**
 * Wake Slider from React Bits (https://reactbits.dev/c/micro/wake-slider)
 * 
 * Features & Design Specs:
 * - Fluid wake tracking: as the thumb drags, an elastic expansion trail / wake wakes up
 * - Dynamic pill tooltip that levitates above thumb with spring physics
 * - Smooth step snapping & subtle ticking haptics
 * - High precision touch & mouse drag boundaries
 */
export const WakeSlider: React.FC<WakeSliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  className = '',
  unit = '',
  marks,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Compute percentage (0 - 1)
  const range = max - min;
  const progressPercent = Math.min(1, Math.max(0, (value - min) / range));

  // Motion values for smooth fluid wake animation
  const progressMv = useMotionValue(progressPercent);

  useEffect(() => {
    if (!isDragging) {
      progressMv.set(progressPercent);
    }
  }, [progressPercent, isDragging, progressMv]);

  // Spring physics for thumb and wake trail
  const smoothProgress = useSpring(progressMv, {
    stiffness: 400,
    damping: 32,
    mass: 0.2,
  });

  const wakeScale = useSpring(isDragging ? 1.4 : isHovered ? 1.15 : 1, {
    stiffness: 300,
    damping: 20,
  });

  // Convert client coordinate into step-snapped value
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
      className={`relative select-none py-2.5 flex flex-col justify-center ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        if (!isDragging) setIsDragging(false);
      }}
    >
      {/* Track Container */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-full h-3 rounded-full bg-[#E2E2DF]/90 cursor-pointer overflow-visible flex items-center group transition-colors hover:bg-[#D3D1CB]/80"
      >
        {/* React Bits Wake Trail / Fluid Fill Track */}
        <motion.div
          style={{ width: useTransform(smoothProgress, (p) => `${p * 100}%`) }}
          className="absolute left-0 top-0 bottom-0 bg-[#71767B] rounded-full overflow-hidden"
        >
          {/* Subtle glossy wake reflection shimmer */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/20 to-transparent" />
        </motion.div>

        {/* Step Marks Dots on Track (Optional ticks) */}
        {marks && (
          <div className="absolute inset-0 flex justify-between items-center px-1 pointer-events-none">
            {marks.map((m) => {
              const markRatio = (m.value - min) / range;
              const isFilled = markRatio <= progressPercent;
              return (
                <div
                  key={m.value}
                  className={`w-1 h-1 rounded-full transition-colors ${
                    isFilled ? 'bg-white/40' : 'bg-[#A8A6A1]/40'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Wake Thumb with Levitation & Spring Expansion */}
        <motion.div
          style={{
            left: useTransform(smoothProgress, (p) => `${p * 100}%`),
            scale: wakeScale,
          }}
          className="absolute -translate-x-1/2 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center z-20"
        >
          {/* The Outer Elastic Wake Glow */}
          <motion.div
            animate={{
              opacity: isDragging ? 0.35 : isHovered ? 0.2 : 0,
              scale: isDragging ? 1.6 : 1,
            }}
            transition={{ duration: 0.2 }}
            className="absolute w-8 h-8 rounded-full bg-[#5A5854] blur-[3px]"
          />

          {/* Solid Thumb Core */}
          <div className="w-5 h-5 rounded-full bg-white border-2 border-[#71767B] shadow-[0_2px_8px_rgba(0,0,0,0.12)] flex items-center justify-center active:scale-95 transition-transform">
            <div className="w-1.5 h-1.5 rounded-full bg-[#71767B]" />
          </div>

          {/* Floating Levitating Tooltip / Value Pill (React Bits Wake Spec) */}
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.9 }}
            animate={{
              opacity: isDragging || isHovered ? 1 : 0,
              y: isDragging ? -26 : isHovered ? -22 : -18,
              scale: isDragging ? 1.05 : 1,
            }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="absolute -top-3 left-1/2 -translate-x-1/2 pointer-events-none whitespace-nowrap px-2 py-0.5 rounded-md bg-[#37352F] text-white tabular-nums text-[10px] font-bold shadow-md flex items-center gap-0.5 z-30"
          >
            <span>{value}</span>
            {unit && <span className="text-[9px] text-[#D3D1CB] font-normal">{unit}</span>}
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-[#111827] rotate-45" />
          </motion.div>
        </motion.div>
      </div>

      {/* Marks labels */}
      {marks && marks.length > 0 && (
        <div className="flex justify-between tabular-nums text-[10px] text-[#A8A6A1] px-0.5 mt-1 pointer-events-none select-none">
          {marks.map((m) => (
            <span key={m.value}>{m.label}</span>
          ))}
        </div>
      )}
    </div>
  );
};
