import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * GlideSelect · 滑行指示器弹出选择器
 * ---------------------------------------------------------------------------
 * 本项目**永久废除浏览器原生 `<select>`**（对齐 AGENTS.md §5.1「废除原生下拉框，统一 Popover」），
 * 本组件即为该契约的落地实现：
 *   · 单排触发器：恒定 `h-8` + `flex-nowrap`，图标与文本 `min-w-0 truncate` 防挤压；
 *   · 毛玻璃弹出层：半透明高阶毛玻璃 + 超柔阴影，展开 / 收起平滑缩放与 Y 轴位移；
 *   · 物理滑行指示器：真实测量目标项几何，以 `translate3d` 滑行（260ms 弹性缓动），
 *     悬停即预览滑行，指针移出弹出层自动滑回当前选中项；
 *   · 键盘可达：↑ / ↓ / Home / End 移动指示器，Enter / Space 落选，Esc 关闭并回焦触发器；
 *   · 外部点击（捕获阶段 pointerdown）与 Esc 关闭，resize 重新测量，监听器全部随卸载撤销。
 * 字体：继承默认比例无衬线字体栈，全站零等宽铁律，不引入任何等宽令牌。
 */

export interface GlideOption {
  value: string;
  label: string;
  hint?: string;
}

export interface GlideSelectProps {
  options: GlideOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const GLIDE_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

export const GlideSelect: React.FC<GlideSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = '请选择',
  disabled = false,
  className = '',
  ariaLabel = '选项选择器'
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [indicator, setIndicator] = useState<{ top: number; height: number } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const baseId = useId();
  const listId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  /** 指示器几何测量：offsetTop / offsetHeight 均相对弹出层内边距原点，天然免疫滚动偏移 */
  const measure = useCallback((index: number) => {
    const item = itemRefs.current[index];
    if (!item) {
      setIndicator(null);
      return;
    }
    setIndicator({ top: item.offsetTop, height: item.offsetHeight });
  }, []);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    const fallback = options.findIndex((option) => option.value === value);
    setActiveIndex(fallback >= 0 ? fallback : 0);
    setOpen(true);
  }, [disabled, options, value]);

  const selectOption = useCallback(
    (index: number, restoreFocus: boolean) => {
      const option = options[index];
      if (!option) {
        close(restoreFocus);
        return;
      }
      onChange(option.value);
      close(restoreFocus);
    },
    [close, onChange, options]
  );

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      setActiveIndex((prev) => {
        const total = options.length;
        if (total === 0) return -1;
        const start = prev < 0 ? (direction === 1 ? -1 : 0) : prev;
        return (start + direction + total) % total;
      });
    },
    [options.length]
  );

  // 展开态 / 指示器目标变化时重新测量（DOM 提交后同步执行，避免首帧闪烁）
  useLayoutEffect(() => {
    if (!open) {
      setIndicator(null);
      return;
    }
    measure(activeIndex);
  }, [open, activeIndex, options, measure]);

  // 展开期间容器尺寸变化需重新测量
  useEffect(() => {
    if (!open) return;
    const handleResize = () => measure(activeIndex);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open, activeIndex, measure]);

  // 外部点击关闭（捕获阶段，指针落在根节点之外即收起）
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      const target = event.target;
      if (root && target instanceof Node && !root.contains(target)) close(false);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [open, close]);

  // Esc 关闭并回焦触发器
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(true);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, close]);

  // 键盘移动时同步滚动活动项（手动校正 scrollTop，杜绝整页滚动位移）
  useLayoutEffect(() => {
    if (!open || activeIndex < 0) return;
    const list = listRef.current;
    const item = itemRefs.current[activeIndex];
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [open, activeIndex]);

  // 卸载兜底：清空元素引用，避免残留节点引用
  useEffect(
    () => () => {
      itemRefs.current = [];
    },
    []
  );

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(options.length ? 0 : -1);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(options.length ? options.length - 1 : -1);
        break;
      case 'Enter':
      case ' ':
      case 'Spacebar':
        event.preventDefault();
        selectOption(activeIndex, true);
        break;
      case 'Tab':
        close(false);
        break;
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      default:
        break;
    }
  };

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        style={{ touchAction: 'manipulation' }}
        className={`h-8 w-full min-w-[136px] flex flex-nowrap items-center justify-between gap-1.5 rounded-[3px] border px-2 text-[11.5px] font-semibold whitespace-nowrap select-none touch-manipulation transition-colors duration-fast ${
          disabled
            ? 'cursor-not-allowed border-neutral-200 bg-neutral-50 text-neutral-400'
            : open
              ? 'cursor-pointer border-neutral-400 bg-neutral-50 text-neutral-900'
              : 'cursor-pointer border-neutral-300/90 bg-white text-neutral-800 hover:border-neutral-400 hover:bg-neutral-50'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={`truncate ${selected ? '' : 'font-medium text-neutral-400'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={12}
          className={`shrink-0 text-neutral-400 transition-transform duration-normal ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          onPointerLeave={() => setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)}
          className="absolute left-0 top-[calc(100%+4px)] z-50 max-h-[248px] w-full min-w-[176px] overflow-y-auto overscroll-contain rounded-[3px] border border-neutral-200/90 bg-white/95 p-1 shadow-xl shadow-neutral-950/10 backdrop-blur-xl"
        >
          {/* 物理滑行指示器：真实几何 + translate3d 滑行 */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1 top-0 rounded-[3px] bg-neutral-900/[0.07] ring-1 ring-neutral-900/5"
            style={{
              transform: `translate3d(0, ${indicator ? indicator.top : 0}px, 0)`,
              height: `${indicator ? indicator.height : 0}px`,
              opacity: indicator ? 1 : 0,
              transition: `transform 0.26s ${GLIDE_EASING}, height 0.26s ${GLIDE_EASING}, opacity 0.15s ease`
            }}
          />

          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                id={optionId(index)}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onClick={() => selectOption(index, false)}
                onPointerEnter={() => setActiveIndex(index)}
                className={`relative z-10 flex h-8 w-full cursor-pointer flex-nowrap items-center justify-between gap-2 whitespace-nowrap rounded-[3px] px-2.5 text-left text-[11.5px] transition-colors duration-fast ${
                  isSelected ? 'font-bold text-neutral-950' : 'font-medium text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">{option.label}</span>
                  {option.hint !== undefined && (
                    <span className="shrink-0 truncate text-[10px] font-medium text-neutral-400">{option.hint}</span>
                  )}
                </span>
                {isSelected && <Check size={12} strokeWidth={3} className="shrink-0 text-emerald-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default GlideSelect;
