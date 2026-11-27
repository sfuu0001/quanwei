'use client';

import React, {
  useRef,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
  type MouseEventHandler,
  type UIEvent,
} from 'react';
import { motion } from 'motion/react';

export interface AnimatedItemProps {
  children: ReactNode;
  delay?: number;
  index: number;
  onMouseEnter?: MouseEventHandler<HTMLDivElement>;
  onClick?: MouseEventHandler<HTMLDivElement>;
  inViewAmount?: number;
  containerEl?: HTMLDivElement | null;
  className?: string;
  isSelected?: boolean;
}

export const AnimatedItem: React.FC<AnimatedItemProps> = ({
  children,
  delay = 0,
  index,
  onMouseEnter,
  onClick,
  inViewAmount = 0.15,
  containerEl,
  className = '',
  isSelected = false,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(true);

  // Exact ReactBits view-boundary detection with container-level IntersectionObserver
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        // High-contrast entry detection: entering view pops to 1, leaving view contracts to 0.72
        setIsInView(entry.isIntersecting && entry.intersectionRatio >= inViewAmount);
      },
      {
        root: containerEl || null,
        // Small root margin at top/bottom so elements smoothly scale down right as they enter edge gradients
        rootMargin: '-8px 0px -8px 0px',
        threshold: [0, inViewAmount, 0.4, 0.8, 1],
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [containerEl, inViewAmount]);

  return (
    <motion.div
      ref={ref}
      data-index={index}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      // Strict viewport containment: entry springs to scale 1, strictly never scaling > 1 to prevent screen overflow
      initial={{ scale: 0.94, opacity: 0, y: 20 }}
      animate={
        isInView
          ? {
              scale: 1,
              opacity: 1,
              y: 0,
            }
          : {
              scale: 0.94,
              opacity: 0.2,
              y: 20,
            }
      }
      transition={{
        type: 'spring',
        stiffness: 340,
        damping: 24,
        mass: 0.75,
        delay,
      }}
      // Hover only elevates vertically (y: -2), zero horizontal expansion to eliminate overflow
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      className={`relative will-change-transform cursor-pointer transition-shadow w-full max-w-full overflow-hidden ${className}`}
    >
      {children}
    </motion.div>
  );
};

export interface AnimatedListProps<T> {
  items: T[];
  renderItem: (item: T, index: number, isSelected: boolean) => ReactNode;
  getItemKey?: (item: T, index: number) => string | number;
  onItemSelect?: (item: T, index: number) => void;
  showGradients?: boolean;
  gradientColor?: string;
  enableArrowNavigation?: boolean;
  className?: string;
  listClassName?: string;
  itemClassName?: string;
  displayScrollbar?: boolean;
  initialSelectedIndex?: number;
  maxHeight?: string;
  staggerDelay?: number;
  inViewAmount?: number;
  emptyState?: ReactNode;
}

export function AnimatedList<T>({
  items,
  renderItem,
  getItemKey,
  onItemSelect,
  showGradients = true,
  gradientColor = '#f4f6f8',
  enableArrowNavigation = true,
  className = '',
  listClassName = '',
  itemClassName = 'mb-2.5',
  displayScrollbar = false,
  initialSelectedIndex = -1,
  maxHeight = 'calc(100vh - 290px)',
  staggerDelay = 0.05,
  inViewAmount = 0.15,
  emptyState,
}: AnimatedListProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(initialSelectedIndex);
  const [keyboardNav, setKeyboardNav] = useState<boolean>(false);
  const [topGradientOpacity, setTopGradientOpacity] = useState<number>(0);
  const [bottomGradientOpacity, setBottomGradientOpacity] = useState<number>(1);

  // Set ref callback to guarantee container element is tracked in state
  const setRefCallback = useCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    setContainerEl(node);
  }, []);

  const handleItemMouseEnter = useCallback((index: number) => {
    setSelectedIndex(index);
  }, []);

  const handleItemClick = useCallback(
    (item: T, index: number) => {
      setSelectedIndex(index);
      if (onItemSelect) {
        onItemSelect(item, index);
      }
    },
    [onItemSelect]
  );

  // ReactBits scroll-driven gradient calculation with dynamic fade
  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target as HTMLDivElement;
    setTopGradientOpacity(Math.min(scrollTop / 36, 1));
    const bottomDistance = scrollHeight - (scrollTop + clientHeight);
    setBottomGradientOpacity(scrollHeight <= clientHeight ? 0 : Math.min(bottomDistance / 36, 1));
  };

  // Recalculate gradients on items change or container mount
  useEffect(() => {
    if (listRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = listRef.current;
      setTopGradientOpacity(Math.min(scrollTop / 36, 1));
      const bottomDistance = scrollHeight - (scrollTop + clientHeight);
      setBottomGradientOpacity(scrollHeight <= clientHeight ? 0 : Math.min(bottomDistance / 36, 1));
    }
  }, [items, containerEl]);

  // Keyboard navigation (ArrowUp, ArrowDown, Tab, Shift+Tab, Enter)
  useEffect(() => {
    if (!enableArrowNavigation || items.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        setKeyboardNav(true);
        setSelectedIndex((prev) => Math.min(prev + 1, items.length - 1));
      } else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) {
        e.preventDefault();
        setKeyboardNav(true);
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter') {
        if (selectedIndex >= 0 && selectedIndex < items.length) {
          e.preventDefault();
          if (onItemSelect) {
            onItemSelect(items[selectedIndex], selectedIndex);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items, selectedIndex, onItemSelect, enableArrowNavigation]);

  // Smooth auto-scroll when keyboard navigating
  useEffect(() => {
    if (!keyboardNav || selectedIndex < 0 || !listRef.current) return;
    const container = listRef.current;
    const selectedItem = container.querySelector(`[data-index="${selectedIndex}"]`) as HTMLElement | null;
    if (selectedItem) {
      const extraMargin = 45;
      const containerScrollTop = container.scrollTop;
      const containerHeight = container.clientHeight;
      const itemTop = selectedItem.offsetTop;
      const itemBottom = itemTop + selectedItem.offsetHeight;

      if (itemTop < containerScrollTop + extraMargin) {
        container.scrollTo({ top: Math.max(0, itemTop - extraMargin), behavior: 'smooth' });
      } else if (itemBottom > containerScrollTop + containerHeight - extraMargin) {
        container.scrollTo({
          top: itemBottom - containerHeight + extraMargin,
          behavior: 'smooth',
        });
      }
    }
    setKeyboardNav(false);
  }, [selectedIndex, keyboardNav]);

  if (items.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className={`relative w-full ${className}`}>
      <div
        ref={setRefCallback}
        onScroll={handleScroll}
        style={{
          maxHeight: maxHeight || undefined,
          scrollbarWidth: displayScrollbar ? 'thin' : 'none',
          msOverflowStyle: 'none',
        }}
        className={`w-full overflow-y-auto overscroll-contain px-0.5 py-1.5 scroll-smooth no-scrollbar ${
          displayScrollbar
            ? '[&::-webkit-scrollbar]:w-[6px] [&::-webkit-scrollbar-track]:bg-[#e2e2df]/40 [&::-webkit-scrollbar-thumb]:bg-[#8a9096] [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-[#71767b]'
            : '[&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [&::-webkit-scrollbar]:h-0'
        } ${listClassName}`}
      >
        {items.map((item, index) => {
          const key = getItemKey ? getItemKey(item, index) : index;
          const isSelected = selectedIndex === index;
          return (
            <AnimatedItem
              key={key}
              containerEl={containerEl}
              delay={Math.min((index % 6) * staggerDelay, 0.2)}
              index={index}
              inViewAmount={inViewAmount}
              isSelected={isSelected}
              onMouseEnter={() => handleItemMouseEnter(index)}
              onClick={() => handleItemClick(item, index)}
              className={itemClassName}
            >
              {renderItem(item, index, isSelected)}
            </AnimatedItem>
          );
        })}
      </div>

      {showGradients && (
        <>
          {/* Top Fade Gradient with smooth blur & opacity */}
          <div
            className="absolute top-0 left-0 right-0 h-[44px] pointer-events-none transition-opacity duration-200 z-10 rounded-t-[6px]"
            style={{
              opacity: topGradientOpacity,
              background: `linear-gradient(to bottom, ${gradientColor} 20%, transparent)`,
            }}
          />
          {/* Bottom Fade Gradient with smooth blur & opacity */}
          <div
            className="absolute bottom-0 left-0 right-0 h-[60px] pointer-events-none transition-opacity duration-200 z-10 rounded-b-[6px]"
            style={{
              opacity: bottomGradientOpacity,
              background: `linear-gradient(to top, ${gradientColor} 25%, transparent)`,
            }}
          />
        </>
      )}
    </div>
  );
}

export default AnimatedList;
