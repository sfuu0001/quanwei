import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../context/UiEditorContext';
import { useBidirectionalScrollReveal } from '../hooks/useScrollChoreography';
import { SubpageSkeleton } from './LoadingPrimitives';

interface SubpageSheetProps {
  open: boolean;
  title: string;
  loading?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const SubpageSheet: React.FC<SubpageSheetProps> = ({
  open,
  title,
  loading = false,
  onClose,
  children,
}) => {
  const { getRootProps, getText } = useUiComponent('subpageSheet');
  const uiRoot = getRootProps();
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [sheetScrollTop, setSheetScrollTop] = useState(0);
  const [sheetScrollProgress, setSheetScrollProgress] = useState(0);
  const startYRef = useRef(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useBidirectionalScrollReveal(bodyRef, '0px 0px -12px 0px', true, `${open}-${loading}-${title}`);

  useEffect(() => {
    if (open) {
      prevFocusedRef.current = document.activeElement as HTMLElement | null;
      setRendered(true);
      setDragY(0);
      setSheetScrollTop(0);
      setSheetScrollProgress(0);
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
          closeBtnRef.current?.focus({ preventScroll: true });
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      setVisible(false);
      const timer = setTimeout(() => {
        setRendered(false);
        setDragY(0);
        prevFocusedRef.current?.focus?.({ preventScroll: true });
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: PointerEvent) => {
      setDragY(Math.max(0, e.clientY - startYRef.current));
    };
    const handleUp = () => {
      setDragging(false);
      if (dragY > 85) {
        onClose();
      } else {
        setDragY(0);
      }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragging, dragY, onClose]);

  if (!rendered) return null;

  const dragAlpha = Math.max(0, 0.5 * (1 - Math.min(dragY / 260, 1)));
  const sheetScrolled = sheetScrollTop > 6;

  return (
    <div
      id="subpage-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subpage-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={
        dragging
          ? {
              backgroundColor: `rgba(17, 19, 18, ${dragAlpha.toFixed(3)})`,
              transition: 'none',
            }
          : undefined
      }
      className={`fixed inset-0 z-40 flex flex-col items-center justify-end lg:justify-center lg:p-lg bg-obsidian-dark/50 transition-opacity duration-[240ms] ease-[var(--ease-obsidian)] ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={sheetRef}
        id="subpage-sheet"
        {...uiRoot}
        style={{
          ...uiRoot.style,
          transform: dragging ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? 'none' : undefined,
        }}
        className={`relative w-full max-w-md lg:max-w-lg bg-canvas rounded-t-xl lg:rounded-xl border-t border-x lg:border border-line shadow-2xl max-h-[85vh] flex flex-col transform transition-transform duration-[240ms] ease-[var(--ease-spring)] ${
          visible ? 'translate-y-0 lg:scale-100' : 'translate-y-full lg:translate-y-4 lg:scale-[0.98]'
        }`}
      >
        {/* Drag Handle Header */}
        <div
          id="subpage-handle"
          data-scrolled={sheetScrolled ? 'true' : undefined}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('#subpage-back')) return;
            setDragging(true);
            startYRef.current = e.clientY;
            setDragY(0);
          }}
          className={`relative group bg-card rounded-t-xl border-b border-line px-md pt-xs pb-sm flex flex-col gap-xs shrink-0 cursor-grab active:cursor-grabbing touch-none transition-shadow duration-200 ${
            sheetScrolled ? 'shadow-[0_8px_18px_-12px_rgba(17,19,18,0.2)]' : ''
          }`}
        >
          <div className="trans-state w-10 h-1 rounded-full bg-line group-hover:bg-muted/50 mx-auto" />
          <div className="flex items-center justify-between gap-md">
            <h2 id="subpage-title" className="font-headline text-title-md text-ink">
              {getText('titlePrefix', '')}
              {title}
            </h2>
            <button
              ref={closeBtnRef}
              id="subpage-back"
              type="button"
              aria-label="关闭弹窗"
              onClick={onClose}
              className="icon-box pressable trans-state w-10 h-10 rounded-full bg-surface-subtle hover:bg-line text-ink-secondary inline-flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
          {/* Sheet scroll progress bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-transparent overflow-hidden"
          >
            <div
              className="h-full bg-live-dot origin-left transition-opacity duration-150"
              style={{
                transform: `scaleX(${sheetScrollProgress.toFixed(4)})`,
                opacity: sheetScrolled ? 0.85 : 0,
              }}
            />
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={bodyRef}
          id="subpage-body"
          onScroll={(e) => {
            const el = e.currentTarget;
            const top = el.scrollTop;
            const max = Math.max(1, el.scrollHeight - el.clientHeight);
            setSheetScrollTop(top);
            setSheetScrollProgress(el.scrollHeight > el.clientHeight + 8 ? Math.min(1, top / max) : 0);
          }}
          className="flex-1 overflow-y-auto overscroll-y-contain scroll-smooth p-md flex flex-col gap-sm pb-lg"
        >
          {loading ? <SubpageSkeleton /> : children}
        </div>

        {/* Floating Sheet Back-to-Top */}
        <button
          type="button"
          aria-label="回到子页顶部"
          onClick={() => bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`pressable trans-state absolute bottom-4 right-4 z-20 px-sm py-1.5 rounded-full bg-obsidian-dark/88 text-light-on-primary border border-white/15 backdrop-blur-md shadow-md text-label-sm inline-flex items-center gap-0.5 cursor-pointer ${
            sheetScrollTop > 140
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-2 scale-90 pointer-events-none'
          }`}
        >
          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
            arrow_upward
          </span>
          <span>顶部</span>
        </button>
      </div>
    </div>
  );
};
