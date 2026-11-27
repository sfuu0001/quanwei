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
        return 'border-[#4d7a45] bg-white text-[#16301f] shadow-md';
      case 'warning':
        return 'border-[#c26d00] bg-white text-[#5e3200] shadow-md';
      case 'error':
        return 'border-[#ba1a1a] bg-white text-[#570c0a] shadow-md';
      case 'info':
      default:
        return 'border-[#3f4a5b] bg-white text-[#111827] shadow-md';
    }
  };

  const getIcon = () => {
    switch (toast.type) {
      case 'success':
        return <span className="material-symbols-outlined text-[#2b593f] text-[18px]">check_circle</span>;
      case 'warning':
        return <span className="material-symbols-outlined text-[#a85b00] text-[18px]">warning</span>;
      case 'error':
        return <span className="material-symbols-outlined text-[#a01616] text-[18px]">error</span>;
      case 'info':
      default:
        return <span className="material-symbols-outlined text-[#3f4a5b] text-[18px]">info</span>;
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
          {toast.detail && <span className="text-[10px] text-[#8A9096] tabular-nums truncate">{toast.detail}</span>}
        </div>
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-[#A8A6A1] hover:text-[#71767B] p-1 rounded-sm"
        aria-label="关闭提示"
      >
        <span className="material-symbols-outlined text-[14px]">close</span>
      </button>
    </div>
  );
};
