import React from 'react';
import { PageModuleId } from '../types/uiEditor';

interface DraggableModuleShellProps {
  moduleId: PageModuleId;
  label: string;
  icon: string;
  dragMode: boolean;
  isHidden: boolean;
  column: 'left' | 'right';
  isDesktop: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isDragging: boolean;
  dropPosition: 'before' | 'after' | null;
  dragStyle?: React.CSSProperties;
  onStartDrag: (id: PageModuleId, e: React.PointerEvent) => void;
  onMoveStep: (id: PageModuleId, dir: -1 | 1) => void;
  onToggleColumn: (id: PageModuleId) => void;
  onToggleHidden: (id: PageModuleId) => void;
  children: React.ReactNode;
}

export const DraggableModuleShell: React.FC<DraggableModuleShellProps> = ({
  moduleId,
  label,
  icon,
  dragMode,
  isHidden,
  column,
  isDesktop,
  canMoveUp,
  canMoveDown,
  isDragging,
  dropPosition,
  dragStyle,
  onStartDrag,
  onMoveStep,
  onToggleColumn,
  onToggleHidden,
  children,
}) => {
  if (!dragMode && isHidden) {
    return null;
  }

  if (!dragMode) {
    return (
      <div data-scroll-reveal="" data-layout-module={moduleId}>
        {children}
      </div>
    );
  }

  return (
    <div
      data-layout-module={moduleId}
      data-dnd-group="page-modules"
      data-dnd-id={moduleId}
      data-dnd-dragging={isDragging ? 'true' : undefined}
      style={dragStyle}
      className={`relative rounded-md transition-all duration-150 ${
        isDragging
          ? 'ring-2 ring-live-dot shadow-2xl opacity-95'
          : 'ring-1 ring-dashed ring-live-dot/65 bg-live-dot/[0.03] p-1'
      }`}
    >
      {/* Top Drop Insertion Indicator */}
      {dropPosition === 'before' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 inset-x-1 h-1 rounded-full bg-live-dot shadow-[0_0_10px_rgba(18,163,95,0.65)] z-30"
        />
      )}

      {/* Module Drag Handle & Quick Controls */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          onStartDrag(moduleId, e);
        }}
        className="mb-1 px-sm py-1 rounded-xs bg-obsidian-dark/92 text-light-on-primary flex items-center justify-between gap-xs select-none touch-none cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-xs min-w-0">
          <span
            className="material-symbols-outlined text-[16px] text-live-dot shrink-0"
            aria-hidden="true"
          >
            drag_indicator
          </span>
          <span className="material-symbols-outlined text-[14px] text-light-on-primary/80 shrink-0" aria-hidden="true">
            {icon}
          </span>
          <span className="text-label-sm font-semibold truncate">{label}</span>
          {isHidden && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-badge/20 text-amber-badge shrink-0">
              已隐藏
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {isDesktop && (
            <button
              type="button"
              title="切换桌面端所在列"
              onClick={() => onToggleColumn(moduleId)}
              className="pressable px-1.5 py-0.5 rounded-xs bg-card/12 hover:bg-card/25 text-[10px] font-mono text-light-on-primary/90 cursor-pointer"
            >
              {column === 'left' ? '左栏' : '右栏'}
            </button>
          )}
          <button
            type="button"
            disabled={!canMoveUp}
            aria-label={`上移${label}`}
            onClick={() => onMoveStep(moduleId, -1)}
            className="pressable w-6 h-6 rounded-xs hover:bg-card/20 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              arrow_upward
            </span>
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            aria-label={`下移${label}`}
            onClick={() => onMoveStep(moduleId, 1)}
            className="pressable w-6 h-6 rounded-xs hover:bg-card/20 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              arrow_downward
            </span>
          </button>
          <button
            type="button"
            aria-label={isHidden ? `显示${label}` : `隐藏${label}`}
            onClick={() => onToggleHidden(moduleId)}
            className={`pressable w-6 h-6 rounded-xs inline-flex items-center justify-center cursor-pointer ${
              isHidden
                ? 'bg-amber-badge/25 text-amber-badge hover:bg-amber-badge/35'
                : 'hover:bg-card/20 text-light-on-primary/85'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {isHidden ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
      </div>

      {/* Module Body or Hidden Placeholder */}
      {isHidden ? (
        <div className="bg-surface-subtle/80 border border-dashed border-line rounded-md px-md py-md flex items-center justify-between gap-sm">
          <span className="text-label-sm text-ink-secondary">
            「{label}」已隐藏，正式浏览时不会展示
          </span>
          <button
            type="button"
            onClick={() => onToggleHidden(moduleId)}
            className="pressable px-sm py-1 rounded-xs bg-obsidian-dark text-light-on-primary text-label-sm font-medium cursor-pointer shrink-0"
          >
            恢复显示
          </button>
        </div>
      ) : (
        children
      )}

      {/* Bottom Drop Insertion Indicator */}
      {dropPosition === 'after' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-2 inset-x-1 h-1 rounded-full bg-live-dot shadow-[0_0_10px_rgba(18,163,95,0.65)] z-30"
        />
      )}
    </div>
  );
};
