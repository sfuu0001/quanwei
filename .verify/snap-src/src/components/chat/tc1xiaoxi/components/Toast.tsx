import React, { useEffect } from 'react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  detail?: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-60 w-11/12 max-w-sm flex flex-col gap-2 pointer-events-none">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 3200);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const getColors = () => {
    switch (toast.type) {
      case 'success':
        return 'border-emerald-500 bg-white text-emerald-950 shadow-md';
      case 'warning':
        return 'border-amber-500 bg-white text-amber-950 shadow-md';
      case 'error':
        return 'border-red-500 bg-white text-red-950 shadow-md';
      case 'info':
      default:
        return 'border-[#006494] bg-white text-slate-900 shadow-md';
    }
  };

  const getIcon = () => {
    switch (toast.type) {
      case 'success':
        return <span className="material-symbols-outlined text-emerald-600 text-[18px]">check_circle</span>;
      case 'warning':
        return <span className="material-symbols-outlined text-amber-600 text-[18px]">warning</span>;
      case 'error':
        return <span className="material-symbols-outlined text-red-600 text-[18px]">error</span>;
      case 'info':
      default:
        return <span className="material-symbols-outlined text-[#006494] text-[18px]">info</span>;
    }
  };

  return (
    <div
      className={`pointer-events-auto p-2.5 rounded-[3px] border ${getColors()} flex items-center justify-between gap-2 text-xs animate-in fade-in slide-in-from-top-2 duration-200`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {getIcon()}
        <div className="flex flex-col min-w-0">
          <span className="font-bold text-[11px] leading-tight truncate">{toast.title}</span>
          {toast.detail && <span className="text-[10px] text-slate-500 font-mono truncate">{toast.detail}</span>}
        </div>
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-slate-400 hover:text-slate-600 p-1 rounded-sm"
        aria-label="关闭提示"
      >
        <span className="material-symbols-outlined text-[14px]">close</span>
      </button>
    </div>
  );
};
