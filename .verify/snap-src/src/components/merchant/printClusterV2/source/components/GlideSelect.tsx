import React, { useRef, useState, useEffect, useCallback } from 'react';

export interface GlideOption {
  id: string;
  label: string;
  icon?: string; // Material symbols icon name or custom string
  badge?: string | number;
  badgeColor?: string;
  dotColor?: string;
}

interface GlideSelectProps {
  options: GlideOption[];
  value: string;
  onChange: (id: string) => void;
  size?: 'sm' | 'md';
  variant?: 'solid' | 'ghost';
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

/**
 * GlideSelect - Inspired by React Bits (https://reactbits.dev/c/micro/glide-select)
 * Features:
 * - Fluid gliding indicator that smoothly slides between items
 * - Remembers position and glides back to active item on mouse leave
 * - Supports keyboard navigation, hover preview, badges and status dots
 * - Industrial aesthetic conforming to Urban Radar design specifications
 */
export const GlideSelect: React.FC<GlideSelectProps> = ({
  options,
  value,
  onChange,
  size = 'md',
  variant = 'solid',
  className = '',
  style,
  ariaLabel = '选择器',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Pill geometric state (relative to container)
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    opacity: number;
  }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  // Track hovered item for temporary glide preview
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Active target is either the currently hovered item or the selected value
  const targetId = hoveredId || value;

  const updatePillPosition = useCallback((targetKey: string) => {
    const container = containerRef.current;
    const button = itemsRef.current.get(targetKey);

    if (container && button) {
      const containerRect = container.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();

      const left = buttonRect.left - containerRect.left;
      const width = buttonRect.width;

      setPillStyle({
        left,
        width,
        opacity: 1,
      });
    }
  }, []);

  // Update on value change or container resize
  useEffect(() => {
    updatePillPosition(targetId);

    const handleResize = () => updatePillPosition(targetId);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [targetId, updatePillPosition]);

  // Initial mount alignment
  useEffect(() => {
    const timer = setTimeout(() => {
      updatePillPosition(value);
    }, 40);
    return () => clearTimeout(timer);
  }, [value, updatePillPosition]);

  const heightClass = size === 'sm' ? 'h-7 text-[11px]' : 'h-8 text-[12px]';
  const paddingXClass = size === 'sm' ? 'px-2.5' : 'px-3';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredId(null)}
      style={style}
      className={`relative inline-flex items-center p-0.5 rounded-[4px] select-none ${
        variant === 'solid'
          ? 'bg-[#eceeed] border border-[#c4c7c8]/50 shadow-2xs'
          : 'bg-[#f3f4f6]/80 border border-[#c4c7c8]/40'
      } ${className}`}
    >
      {/* Gliding Pill Highlight (React Bits Glide Select physics) */}
      <div
        aria-hidden="true"
        style={{
          transform: `translate3d(${pillStyle.left}px, 0, 0)`,
          width: `${pillStyle.width}px`,
          opacity: pillStyle.opacity,
          transition: 'transform 0.26s cubic-bezier(0.16, 1, 0.3, 1), width 0.26s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.15s ease',
        }}
        className={`absolute top-0.5 bottom-0.5 left-0 rounded-[3px] pointer-events-none ${
          hoveredId && hoveredId !== value
            ? 'bg-white/80 shadow-xs border border-[#c4c7c8]/40'
            : 'bg-white shadow-xs border border-[#c4c7c8]/60 ring-1 ring-black/[0.04]'
        }`}
      />

      {/* Select Options */}
      {options.map((option) => {
        const isSelected = option.id === value;
        const isHovered = option.id === hoveredId;

        return (
          <button
            key={option.id}
            ref={(el) => {
              if (el) itemsRef.current.set(option.id, el);
              else itemsRef.current.delete(option.id);
            }}
            role="tab"
            aria-selected={isSelected}
            onClick={() => {
              onChange(option.id);
              setHoveredId(null);
            }}
            onMouseEnter={() => setHoveredId(option.id)}
            type="button"
            className={`relative z-10 ${heightClass} ${paddingXClass} rounded-[3px] flex items-center justify-center gap-1.5 font-semibold transition-colors duration-normal cursor-pointer whitespace-nowrap ${
              isSelected
                ? 'text-[#006494] font-bold'
                : isHovered
                ? 'text-[#1a1c1c]'
                : 'text-[#5f6368] hover:text-[#1a1c1c]'
            }`}
          >
            {/* Optional Status Dot */}
            {option.dotColor && (
              <span
                style={{ backgroundColor: option.dotColor }}
                className="w-1.5 h-1.5 rounded-full shrink-0"
              />
            )}

            {/* Optional Material Icon */}
            {option.icon && (
              <span
                className={`material-symbols-outlined shrink-0 text-[15px] ${
                  isSelected ? 'text-[#006494]' : 'text-[#747878]'
                }`}
              >
                {option.icon}
              </span>
            )}

            {/* Label */}
            <span>{option.label}</span>

            {/* Optional Numeric Badge */}
            {option.badge !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                  isSelected
                    ? 'bg-[#cbe6ff] text-[#001e30]'
                    : option.badgeColor || 'bg-[#e1e3e4] text-[#444748]'
                }`}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
