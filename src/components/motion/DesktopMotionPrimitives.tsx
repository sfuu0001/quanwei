import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

/**
 * 桌面端全生命周期动效物理常量（对齐 Industrial Precision Console 令牌）
 */
export const DESKTOP_EASE = [0.16, 1, 0.3, 1] as const;

export const DESKTOP_SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 34,
  mass: 0.75,
};

export const DESKTOP_SPRING_PANEL = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const DESKTOP_SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 28,
  mass: 0.95,
};

/**
 * 数值平滑滚动插值器：用于看板计数、上座率、结账折后实付、AA人均等核心指标
 */
interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  durationMs?: number;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  durationMs = 380,
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentRef = useRef<number>(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = Number.isFinite(value) ? value : 0;
    if (Math.abs(startVal - endVal) < 0.001) {
      currentRef.current = endVal;
      setDisplayValue(endVal);
      return;
    }

    // 遵循减弱动态偏好
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      currentRef.current = endVal;
      setDisplayValue(endVal);
      return;
    }

    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // easeOutExpo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const next = startVal + (endVal - startVal) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        currentRef.current = endVal;
        setDisplayValue(endVal);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [value, durationMs]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * 模态弹窗外壳：支持 AnimatePresence 进退场（Scrim 渐变 + 舱体缩放弹簧）
 */
interface DesktopModalBackdropProps {
  onClose: () => void;
  children: React.ReactNode;
  zIndexClass?: string;
  alignClass?: string;
  backdropClass?: string;
  role?: string;
  ariaLabel?: string;
}

export const DesktopModalBackdrop: React.FC<DesktopModalBackdropProps> = ({
  onClose,
  children,
  zIndexClass = 'z-50',
  alignClass = 'items-center justify-center p-4',
  backdropClass = 'bg-black/50 backdrop-blur-xs',
  role = 'dialog',
  ariaLabel,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: DESKTOP_EASE }}
      className={`fixed inset-0 ${zIndexClass} ${backdropClass} flex ${alignClass}`}
      onClick={onClose}
      role={role}
      aria-modal="true"
      aria-label={ariaLabel}
    >
      {children}
    </motion.div>
  );
};

interface DesktopModalPanelProps {
  children: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

export const DesktopModalPanel: React.FC<DesktopModalPanelProps> = ({
  children,
  className = '',
  onClick,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.965, y: 8 }}
      transition={DESKTOP_SPRING_PANEL}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * 锚点浮层气泡容器：用于工具下拉、分区溢出菜单、卡片更多菜单、画布调参浮层
 */
interface DesktopPopoverProps {
  children: React.ReactNode;
  className?: string;
  origin?: 'top' | 'bottom';
  onClick?: (e: React.MouseEvent) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  onMouseEnter?: (e: React.MouseEvent) => void;
  onMouseLeave?: (e: React.MouseEvent) => void;
}

export const DesktopPopover: React.FC<DesktopPopoverProps> = ({
  children,
  className = '',
  origin = 'top',
  onClick,
  onPointerDown,
  onMouseEnter,
  onMouseLeave,
}) => {
  const yOffset = origin === 'top' ? -6 : 6;
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: yOffset * 0.6, scale: 0.97 }}
      transition={{ duration: 0.16, ease: DESKTOP_EASE }}
      style={{ transformOrigin: origin === 'top' ? 'top right' : 'bottom right' }}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * 流畅手风琴展开/收拢容器：用于遥测态势、等位队列、智能撮合、菜品列表展开、AA 均摊区
 */
interface DesktopCollapseProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

export const DesktopCollapse: React.FC<DesktopCollapseProps> = ({
  isOpen,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{
            opacity: 1,
            height: 'auto',
            transition: {
              height: { duration: 0.24, ease: DESKTOP_EASE },
              opacity: { duration: 0.18, delay: 0.04, ease: DESKTOP_EASE },
            },
          }}
          exit={{
            opacity: 0,
            height: 0,
            transition: {
              height: { duration: 0.2, ease: DESKTOP_EASE },
              opacity: { duration: 0.12, ease: DESKTOP_EASE },
            },
          }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
