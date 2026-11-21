import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
  duration?: number;
  action?: ToastAction;
  timestamp: number;
}

export type ToastInput = 
  | string 
  | (Omit<ToastMessage, 'id' | 'timestamp'> & { timestamp?: number });

interface ToastContextType {
  showToast: (toast: ToastInput) => void;
  success: (title: string, description?: string, action?: ToastAction) => void;
  error: (title: string, description?: string, action?: ToastAction) => void;
  warning: (title: string, description?: string, action?: ToastAction) => void;
  info: (title: string, description?: string, action?: ToastAction) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timerMapRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastToastRef = useRef<{ title: string; type: ToastType; timestamp: number } | null>(null);

  const clearTimer = useCallback((id: string) => {
    const timer = timerMapRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timerMapRef.current.delete(id);
    }
  }, []);

  const removeToast = useCallback((id: string) => {
    clearTimer(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, [clearTimer]);

  const scheduleDismiss = useCallback((id: string, duration: number = 3200) => {
    clearTimer(id);
    if (duration > 0) {
      const timer = setTimeout(() => {
        removeToast(id);
      }, duration);
      timerMapRef.current.set(id, timer);
    }
  }, [clearTimer, removeToast]);

  const showToast = useCallback(
    (input: ToastInput) => {
      const normalized: Omit<ToastMessage, 'id' | 'timestamp'> = 
        typeof input === 'string'
          ? { title: input, type: 'info', duration: 3200 }
          : { ...input, type: input.type || 'info', duration: input.duration ?? 3200 };

      const now = Date.now();

      // 防抖去重：如果 1.2 秒内重复触发完全相同的 title 和 type，则刷新计时器，不重复叠加卡片
      if (
        lastToastRef.current &&
        lastToastRef.current.title === normalized.title &&
        lastToastRef.current.type === normalized.type &&
        now - lastToastRef.current.timestamp < 1200
      ) {
        lastToastRef.current.timestamp = now;
        // 找到当前匹配的最新 toast 刷新计时器
        setToasts((prev) => {
          const match = prev.find((t) => t.title === normalized.title && t.type === normalized.type);
          if (match) {
            scheduleDismiss(match.id, normalized.duration);
          }
          return prev;
        });
        return;
      }

      lastToastRef.current = { title: normalized.title, type: normalized.type, timestamp: now };

      const id = `toast-${now}-${Math.random().toString(36).substring(2, 7)}`;
      const newToast: ToastMessage = {
        id,
        title: normalized.title,
        description: normalized.description,
        type: normalized.type,
        duration: normalized.duration,
        action: normalized.action,
        timestamp: now,
      };

      // 最多保留最新 3 条，避免刷屏
      setToasts((prev) => [...prev.slice(-2), newToast]);
      scheduleDismiss(id, newToast.duration);
    },
    [scheduleDismiss]
  );

  const pauseToast = useCallback((id: string) => {
    clearTimer(id);
  }, [clearTimer]);

  const resumeToast = useCallback((id: string, duration: number = 2000) => {
    scheduleDismiss(id, duration);
  }, [scheduleDismiss]);

  const dismissAll = useCallback(() => {
    timerMapRef.current.forEach((t) => clearTimeout(t));
    timerMapRef.current.clear();
    setToasts([]);
  }, []);

  const success = useCallback(
    (title: string, description?: string, action?: ToastAction) => 
      showToast({ title, description, type: 'success', action }),
    [showToast]
  );

  const error = useCallback(
    (title: string, description?: string, action?: ToastAction) => 
      showToast({ title, description, type: 'error', action, duration: 4200 }),
    [showToast]
  );

  const warning = useCallback(
    (title: string, description?: string, action?: ToastAction) => 
      showToast({ title, description, type: 'warning', action, duration: 3800 }),
    [showToast]
  );

  const info = useCallback(
    (title: string, description?: string, action?: ToastAction) => 
      showToast({ title, description, type: 'info', action }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, success, error, warning, info, dismissAll }}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="操作反馈提示"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-24px)] max-w-[404px] pointer-events-none space-y-2"
        >
          {toasts.map((item) => {
            const Icon =
              item.type === 'success'
                ? CheckCircle2
                : item.type === 'warning'
                  ? AlertTriangle
                  : item.type === 'error'
                    ? XCircle
                    : Info;
            const iconTone =
              item.type === 'success'
                ? 'text-emerald-600'
                : item.type === 'warning'
                  ? 'text-amber-600'
                  : item.type === 'error'
                    ? 'text-rose-600'
                    : 'text-[#141413]';
            const barTone =
              item.type === 'success'
                ? 'bg-emerald-500'
                : item.type === 'warning'
                  ? 'bg-amber-500'
                  : item.type === 'error'
                    ? 'bg-rose-500'
                    : 'bg-[#141413]';

            return (
              <div
                key={item.id}
                role="status"
                onMouseEnter={() => pauseToast(item.id)}
                onMouseLeave={() => resumeToast(item.id, 1800)}
                style={{ '--toast-duration': `${item.duration ?? 3200}ms` } as React.CSSProperties}
                className="toast-slide-enter pointer-events-auto relative overflow-hidden rounded-2xl bg-white/92 backdrop-blur-xl border border-black/[0.08] shadow-[0_14px_34px_-10px_rgba(20,20,19,0.22)] px-3.5 py-2.5 flex items-start gap-2.5"
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconTone}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#141413] leading-snug">
                    {item.title}
                  </div>
                  {item.description && (
                    <div className="text-[11px] text-neutral-500 leading-snug mt-0.5">
                      {item.description}
                    </div>
                  )}
                  {item.action && (
                    <button
                      type="button"
                      onClick={() => {
                        item.action?.onClick();
                        removeToast(item.id);
                      }}
                      className="mt-1.5 text-[11px] font-black text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(item.id)}
                  aria-label="关闭提示"
                  className="w-6 h-6 rounded-lg hover:bg-black/[0.05] text-neutral-400 hover:text-[#141413] flex items-center justify-center shrink-0 tap-feedback cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <span
                  aria-hidden="true"
                  className={`toast-progress-bar absolute left-0 right-0 bottom-0 h-[2px] ${barTone}`}
                />
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
};
