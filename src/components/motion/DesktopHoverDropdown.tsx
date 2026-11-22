import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { DESKTOP_EASE } from './DesktopMotionPrimitives';

const HOVER_CAPABLE_QUERY = '(hover: hover) and (pointer: fine)';

function canHoverOpen(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia(HOVER_CAPABLE_QUERY).matches;
}

export interface UseHoverDropdownOptions {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  openDelayMs?: number;
  closeDelayMs?: number;
  disabled?: boolean;
  onBeforeOpen?: () => void;
}

/**
 * 桌面端悬停展开下拉菜单状态控制器：
 * - 鼠标悬停触发器自动展开（55ms 轻防抖，避免快速扫过误触）
 * - 鼠标移入浮层保持展开，移出后 160ms 优雅收起（兼顾斜向移动容差）
 * - 自动防止「悬停刚展开 + 习惯性点击」导致瞬间闪烁关闭
 * - 拖拽内部滑块等按住交互期间暂停自动收起，松手后恢复
 */
export function useHoverDropdown({
  isOpen,
  onOpenChange,
  openDelayMs = 55,
  closeDelayMs = 160,
  disabled = false,
  onBeforeOpen,
}: UseHoverDropdownOptions) {
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverAtRef = useRef<number>(0);
  const isPointerDownInsideRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    const handlePointerUp = () => {
      isPointerDownInsideRef.current = false;
    };
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('mouseup', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('mouseup', handlePointerUp);
    };
  }, []);

  const openNow = useCallback(
    (viaHover: boolean) => {
      if (disabled) return;
      clearTimers();
      onBeforeOpen?.();
      if (viaHover) {
        openedByHoverAtRef.current = performance.now();
      }
      onOpenChange(true);
    },
    [clearTimers, disabled, onBeforeOpen, onOpenChange]
  );

  const closeNow = useCallback(() => {
    clearTimers();
    isPointerDownInsideRef.current = false;
    onOpenChange(false);
  }, [clearTimers, onOpenChange]);

  const handleMouseEnter = useCallback(() => {
    if (disabled || !canHoverOpen()) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isOpen) return;
    if (openDelayMs <= 0) {
      openNow(true);
      return;
    }
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      openNow(true);
    }, openDelayMs);
  }, [disabled, isOpen, openDelayMs, openNow]);

  const handleMouseLeave = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!isOpen || !canHoverOpen() || isPointerDownInsideRef.current) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (!isPointerDownInsideRef.current) {
        onOpenChange(false);
      }
    }, closeDelayMs);
  }, [closeDelayMs, isOpen, onOpenChange]);

  const handleTriggerClick = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (disabled) return;
      if (!isOpen) {
        openNow(false);
        return;
      }
      // 刚通过悬停展开后 320ms 内若用户顺手点击，保持展开不闪烁关闭
      if (performance.now() - openedByHoverAtRef.current < 320) {
        openedByHoverAtRef.current = 0;
        clearTimers();
        return;
      }
      closeNow();
    },
    [clearTimers, closeNow, disabled, isOpen, openNow]
  );

  const handlePopoverPointerDown = useCallback(() => {
    isPointerDownInsideRef.current = true;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  return {
    handleMouseEnter,
    handleMouseLeave,
    handleTriggerClick,
    handlePopoverPointerDown,
    closeNow,
    openNow,
    clearTimers,
  };
}

export interface HoverSelectOption {
  value: string;
  label: string;
  group?: string;
  disabled?: boolean;
}

export interface DesktopHoverSelectProps {
  value: string;
  onChange: (nextValue: string) => void;
  options: HoverSelectOption[];
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  emptyText?: string;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
}

/**
 * 桌面端悬停展开选择器（替代原生 <select>）：
 * - 悬停自动展开 + 支持点击/键盘操作
 * - Portal 定位渲染，避免在 overflow-hidden / 滚动弹窗内被裁切
 */
export const DesktopHoverSelect: React.FC<DesktopHoverSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = '请选择',
  autoFocus = false,
  disabled = false,
  className = '',
  triggerClassName = '',
  ariaLabel,
  emptyText = '暂无可选项',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<MenuPosition | null>(null);

  const {
    handleMouseEnter,
    handleMouseLeave,
    handleTriggerClick,
    handlePopoverPointerDown,
    closeNow,
  } = useHoverDropdown({
    isOpen,
    onOpenChange: setIsOpen,
    disabled,
    openDelayMs: 55,
    closeDelayMs: 160,
  });

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const groupedOptions = useMemo(() => {
    const groups: Array<{ groupName: string | null; items: HoverSelectOption[] }> = [];
    options.forEach((opt) => {
      const g = opt.group ?? null;
      const existing = groups.find((entry) => entry.groupName === g);
      if (existing) {
        existing.items.push(opt);
      } else {
        groups.push({ groupName: g, items: [opt] });
      }
    });
    return groups;
  }, [options]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(240, Math.max(56, options.length * 32 + 24));
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    setPos({
      top: openUpward ? rect.top : rect.bottom,
      left: rect.left,
      width: Math.max(rect.width, 160),
      placement: openUpward ? 'top' : 'bottom',
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onScrollOrResize = () => updatePosition();
    const onOutsideMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeNow();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeNow();
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    document.addEventListener('mousedown', onOutsideMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('mousedown', onOutsideMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [closeNow, isOpen, updatePosition]);

  const handleSelectOption = (opt: HoverSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeNow();
  };

  return (
    <div
      className={`relative ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={triggerRef}
        type="button"
        autoFocus={autoFocus}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={handleTriggerClick}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            if (!isOpen) {
              e.preventDefault();
              setIsOpen(true);
            }
          }
        }}
        className={`sc-input sc-btn-press w-full h-8 px-2.5 text-xs flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen
            ? 'border-[var(--sc-brand-primary)] bg-[var(--sc-surface-base)] ring-2 ring-[var(--sc-brand-primary)]/15'
            : ''
        } ${triggerClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption ? 'text-[var(--sc-ink-strong)] font-medium' : 'text-[var(--sc-ink-muted)]'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--sc-ink-muted)] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[var(--sc-brand-primary)]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && pos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                initial={{ opacity: 0, y: pos.placement === 'top' ? 6 : -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.placement === 'top' ? 4 : -4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                onPointerDown={handlePopoverPointerDown}
                style={{
                  position: 'fixed',
                  left: pos.left,
                  width: pos.width,
                  ...(pos.placement === 'top'
                    ? { bottom: window.innerHeight - pos.top }
                    : { top: pos.top }),
                  transformOrigin: pos.placement === 'top' ? 'bottom left' : 'top left',
                }}
                className={`z-[90] ${pos.placement === 'top' ? 'pb-1' : 'pt-1'}`}
              >
                <div className="rounded-[var(--sc-radius-md)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] shadow-xl p-1 max-h-60 overflow-y-auto custom-scrollbar space-y-0.5">
                  {options.length === 0 ? (
                    <div className="px-2.5 py-2 text-[11px] text-[var(--sc-ink-muted)] text-center">
                      {emptyText}
                    </div>
                  ) : (
                    groupedOptions.map((grp, gIdx) => (
                      <div key={grp.groupName ?? `g-${gIdx}`} className="space-y-0.5">
                        {grp.groupName && (
                          <div className="px-2 py-1 text-[10px] font-bold text-[var(--sc-ink-muted)] border-b border-[var(--sc-line-soft)] mt-1 first:mt-0">
                            {grp.groupName}
                          </div>
                        )}
                        {grp.items.map((opt) => {
                          const isSelected = opt.value === value;
                          return (
                            <button
                              key={`${grp.groupName ?? 'default'}-${opt.value}`}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              disabled={opt.disabled}
                              onClick={() => handleSelectOption(opt)}
                              className={`sc-row-hover w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                isSelected
                                  ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] font-bold'
                                  : 'text-[var(--sc-ink-strong)] font-medium'
                              }`}
                            >
                              <span className="truncate">{opt.label}</span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
