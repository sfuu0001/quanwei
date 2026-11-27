import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCcw, Check } from 'lucide-react';

export type FusePhase = 'idle' | 'burning' | 'done';

export interface FuseButtonProps {
  label?: string;
  icon?: string; // Material symbol icon name
  fusingLabel?: string;
  doneLabel?: string;
  onClick?: () => void;
  onCommit?: () => void;
  onUndo?: () => void;
  fuseDuration?: number; // In ms, default 1600ms
  commitOn?: 'press' | 'burnout'; // React Bits spec: commit immediately with undo window, or on burnout
  pauseOnHover?: boolean;
  fuseColor?: string; // Color of the lit fuse wire
  variant?: 'default' | 'accent' | 'success' | 'warning' | 'icon-only';
  size?: 'sm' | 'md';
  disabled?: boolean;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * FuseButton - Inspired by React Bits (https://reactbits.dev/c/micro/fuse-button)
 * Features:
 * - Idle face with icon & text
 * - Lit fuse burn animation along bottom edge with spark head
 * - Undo option during fuse burning window
 * - Blur crossfade between idle, burning, and done states
 * - Tactile micro-press feedback with high-density industrial ergonomics
 */
export const FuseButton: React.FC<FuseButtonProps> = ({
  label,
  icon,
  fusingLabel = '取消执行',
  doneLabel = '完成 ✓',
  onClick,
  onCommit,
  onUndo,
  fuseDuration = 1500,
  commitOn = 'press',
  pauseOnHover = true,
  fuseColor = '#3f4a5b',
  variant = 'default',
  size = 'sm',
  disabled = false,
  title,
  className = '',
  style,
}) => {
  const [phase, setPhase] = useState<FusePhase>('idle');
  const [progress, setProgress] = useState(0); // 0 to 100
  const [isHovered, setIsHovered] = useState(false);

  const startTimeRef = useRef<number>(0);
  const elapsedPausedRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  // Trigger commit callback safely
  const triggerCommit = useCallback(() => {
    if (onCommit) onCommit();
    else if (onClick) onClick();
  }, [onCommit, onClick]);

  const resetToIdle = useCallback(() => {
    setPhase('idle');
    setProgress(0);
    elapsedPausedRef.current = 0;
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  const handleStartFuse = () => {
    if (disabled || phase !== 'idle') return;

    if (commitOn === 'press') {
      triggerCommit();
    }

    setPhase('burning');
    setProgress(0);
    elapsedPausedRef.current = 0;
    startTimeRef.current = performance.now();
  };

  const handleUndo = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onUndo) onUndo();
    resetToIdle();
  };

  // Animation loop for fuse burning
  useEffect(() => {
    if (phase !== 'burning') return;

    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      // If paused on hover, don't advance elapsed time
      if (pauseOnHover && isHovered) {
        lastTimestamp = now;
        animFrameRef.current = requestAnimationFrame(tick);
        return;
      }

      const delta = now - lastTimestamp;
      lastTimestamp = now;
      elapsedPausedRef.current += delta;

      const currentProgress = Math.min((elapsedPausedRef.current / fuseDuration) * 100, 100);
      setProgress(currentProgress);

      if (currentProgress >= 100) {
        // Fuse burned out
        if (commitOn === 'burnout') {
          triggerCommit();
        }
        setPhase('done');
        // Stay in 'done' face briefly, then settle back to idle
        setTimeout(() => {
          resetToIdle();
        }, 850);
      } else {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [phase, isHovered, pauseOnHover, fuseDuration, commitOn, triggerCommit, resetToIdle]);

  const heightClass = size === 'sm' ? 'h-7 text-[11px]' : 'h-8 text-[12px]';

  // Base background & border colors
  let surfaceClass = 'bg-white hover:bg-[#f5f6f8] text-[#111827] border-[#d3d1cb]/60';
  if (variant === 'accent') {
    surfaceClass = 'bg-[#3f4a5b] hover:bg-[#004e75] text-white border-[#3f4a5b] shadow-xs';
  } else if (variant === 'warning') {
    surfaceClass = 'bg-[#f7e9c9] hover:bg-[#ecd9a8] text-[#92400E] border-[#dcbd7e]';
  } else if (variant === 'success') {
    surfaceClass = 'bg-[#EEF7EE] hover:bg-[#DCEDDC] text-[#2b593f] border-[#C6E2C6]';
  } else if (variant === 'icon-only') {
    surfaceClass = 'bg-white hover:bg-[#f3f3f4] text-[#5a5854] border-[#d3d1cb]/60 w-7 shrink-0';
  }

  return (
    <button
      type="button"
      title={title || label}
      disabled={disabled}
      onClick={phase === 'burning' ? handleUndo : handleStartFuse}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={style}
      className={`relative overflow-hidden font-semibold rounded-[3px] border transition duration-fast flex items-center justify-center cursor-pointer select-none active:translate-y-px ${heightClass} ${surfaceClass} ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      } ${className}`}
    >
      {/* Lit Fuse Burning Wire (React Bits Fuse Track) */}
      {phase === 'burning' && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-black/10 overflow-hidden pointer-events-none">
          <div
            style={{
              width: `${100 - progress}%`,
              backgroundColor: fuseColor,
              boxShadow: `0 0 6px ${fuseColor}`,
            }}
            className="h-full relative transition duration-75"
          >
            {/* Burning Spark Head */}
            <span
              style={{
                boxShadow: `0 0 8px 2px ${fuseColor}, 0 0 14px 4px #ffbe0b`,
              }}
              className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white animate-ping"
            />
          </div>
        </div>
      )}

      {/* Crossfade Content Container */}
      <div className="relative z-10 w-full h-full flex items-center justify-center px-1.5 gap-1">
        {/* PHASE 1: IDLE FACE */}
        {phase === 'idle' && (
          <div className="flex items-center justify-center gap-1 transition-opacity duration-fast">
            {icon && (
              <span className="material-symbols-outlined text-[13px] shrink-0">
                {icon}
              </span>
            )}
            {label && <span className="truncate">{label}</span>}
          </div>
        )}

        {/* PHASE 2: BURNING (ARMED & UNDO OFFER) */}
        {phase === 'burning' && (
          <div className="flex items-center justify-center gap-1 text-[10px] text-[#3f4a5b] font-bold animate-in fade-in zoom-in-95 duration-fast">
            <RotateCcw size={10} className="animate-spin text-[#3f4a5b] shrink-0" />
            <span className="truncate">{fusingLabel}</span>
          </div>
        )}

        {/* PHASE 3: DONE FACE (SUCCESS CELEBRATION) */}
        {phase === 'done' && (
          <div className="flex items-center justify-center gap-1 text-[10px] text-[#2b593f] font-bold animate-in fade-in zoom-in-95 duration-fast">
            <Check size={11} className="stroke-[3] text-[#2b593f] shrink-0" />
            <span className="truncate">{doneLabel}</span>
          </div>
        )}
      </div>
    </button>
  );
};
