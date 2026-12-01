import React, { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown, true);
      prevFocusRef.current?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-lg bg-obsidian-dark/55 backdrop-blur-xs anim-enter"
    >
      <div className="anim-scale-in w-full max-w-xs bg-card border border-line rounded-md p-lg shadow-2xl flex flex-col gap-md">
        <div className="flex items-start gap-sm">
          <div
            className={`icon-box w-9 h-9 rounded flex items-center justify-center shrink-0 ${
              tone === 'danger'
                ? 'bg-error-toast/10 text-error-toast border border-error-toast/25'
                : 'bg-surface-subtle text-ink border border-line'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {tone === 'danger' ? 'warning' : 'help'}
            </span>
          </div>
          <div className="min-w-0 flex flex-col gap-xs">
            <h3 id="confirm-dialog-title" className="text-title-md text-ink font-semibold">
              {title}
            </h3>
            <p id="confirm-dialog-desc" className="text-body-sm text-ink-secondary leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-sm pt-xs">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="pressable trans-state min-h-[42px] px-md py-sm rounded-xs border border-line bg-surface-subtle hover:border-obsidian-dark text-ink text-label-lg font-medium cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`pressable trans-state min-h-[42px] px-md py-sm rounded-xs text-label-lg font-semibold cursor-pointer ${
              tone === 'danger'
                ? 'bg-error-toast hover:opacity-90 text-light-on-error'
                : 'bg-obsidian-dark hover:bg-obsidian-hover text-light-on-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
