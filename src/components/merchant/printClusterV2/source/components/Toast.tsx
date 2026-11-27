import React from 'react';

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
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto p-3 rounded-[3px] shadow-lg border text-[12px] flex items-start justify-between gap-2.5 transition duration-slow animate-in slide-in-from-right ${
            toast.type === 'success'
              ? 'bg-[#EEF7EE] border-[#C6E2C6] text-[#2b593f]'
              : toast.type === 'warning'
              ? 'bg-[#f7e9c9] border-[#dcbd7e] text-[#92400E]'
              : toast.type === 'error'
              ? 'bg-[#ffdad6] border-[#ba1a1a]/40 text-[#ba1a1a]'
              : 'bg-white border-[#d3d1cb]/60 text-[#111827]'
          }`}
        >
          <div className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[16px] mt-0.5">
              {toast.type === 'success'
                ? 'check_circle'
                : toast.type === 'warning'
                ? 'warning'
                : toast.type === 'error'
                ? 'error'
                : 'info'}
            </span>
            <div>
              <div className="font-bold text-[12px]">{toast.title}</div>
              {toast.detail && <div className="text-[11px] opacity-90 mt-0.5">{toast.detail}</div>}
            </div>
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            className="text-[#8a9096] hover:text-[#5A5854] cursor-pointer"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
};
