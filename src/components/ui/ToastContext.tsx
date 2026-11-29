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

/** 统一 2 秒自动关闭（2026-11-29 用户指定：弹出后 2 秒关闭） */
const TOAST_DURATION = 2000;
/** 退出动画时长（与 toastBannerOut 同步） */
const EXIT_ANIM_MS = 220;

/**
 * 【2026-11-29 内嵌式顶部通知条】替代原「独立弹窗」式浮层：
 * - 容器 fixed 贴 Header 下缘、全宽横幅（非居中小卡浮层），视觉上内嵌在页面顶部
 * - 顶部滑入 → 2 秒自动滑出关闭；hover 暂停计时（移动端无 hover 不影响）
 * - 进度条/滑入/滑出动画在本文件内定义（原 toast-slide-enter 等类从未在 CSS 定义过）
 */
export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [exitingIds, setExitingIds] = useState<Set<string>>(() => new Set());
  const timerMapRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const exitTimerMapRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastToastRef = useRef<{ title: string; type: ToastType; timestamp: number } | null>(null);

  const clearTimer = useCallback((id: string) => {
    const timer = timerMapRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timerMapRef.current.delete(id);
    }
  }, []);

  /** 先播放退出动画，动画结束后真正从列表移除 */
  const removeToast = useCallback((id: string) => {
    clearTimer(id);
    const pendingExit = exitTimerMapRef.current.get(id);
    if (pendingExit) return; // 已在退出流程中
    setExitingIds((prev) => {
      const s = new Set(prev);
      s.add(id);
      return s;
    });
    const t = setTimeout(() => {
      exitTimerMapRef.current.delete(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
      setExitingIds((prev) => {
        const s = new Set(prev);
        s.delete(id);
        return s;
      });
    }, EXIT_ANIM_MS);
    exitTimerMapRef.current.set(id, t);
  }, [clearTimer]);

  const scheduleDismiss = useCallback((id: string, duration: number = TOAST_DURATION) => {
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
          ? { title: input, type: 'info', duration: TOAST_DURATION }
          : { ...input, type: input.type || 'info', duration: input.duration ?? TOAST_DURATION };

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

  const resumeToast = useCallback((id: string, duration: number = TOAST_DURATION) => {
    scheduleDismiss(id, duration);
  }, [scheduleDismiss]);

  const dismissAll = useCallback(() => {
    timerMapRef.current.forEach((t) => clearTimeout(t));
    timerMapRef.current.clear();
    exitTimerMapRef.current.forEach((t) => clearTimeout(t));
    exitTimerMapRef.current.clear();
    setToasts([]);
    setExitingIds(new Set());
  }, []);

  const success = useCallback(
    (title: string, description?: string, action?: ToastAction) =>
      showToast({ title, description, type: 'success', action }),
    [showToast]
  );

  const error = useCallback(
    (title: string, description?: string, action?: ToastAction) =>
      showToast({ title, description, type: 'error', action }),
    [showToast]
  );

  const warning = useCallback(
    (title: string, description?: string, action?: ToastAction) =>
      showToast({ title, description, type: 'warning', action }),
    [showToast]
  );

  const info = useCallback(
    (title: string, description?: string, action?: ToastAction) =>
      showToast({ title, description, type: 'info', action }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, success, error, warning, info, dismissAll }}>
      {/* 内嵌式通知条动画（原 toast-slide-enter/toast-progress-bar 类从未在 CSS 定义，此处补齐） */}
      <style>{`
        @keyframes toastBannerIn {
          from { opacity: 0; transform: translateY(-16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes toastBannerOut {
          from { opacity: 1; transform: translateY(0); }
          to { opacity: 0; transform: translateY(-14px); }
        }
        @keyframes toastBannerProgress {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        .toast-banner-enter { animation: toastBannerIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .toast-banner-exit { animation: toastBannerOut 0.22s ease-in both; }
        .toast-progress-bar {
          transform-origin: left;
          animation: toastBannerProgress linear forwards;
          animation-duration: var(--toast-duration, 2000ms);
        }
      `}</style>

      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="操作反馈提示"
          className="fixed top-[53px] left-0 right-0 z-[60] pointer-events-none"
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
                ? 'text-[#2b593f]'
                : item.type === 'warning'
                  ? 'text-[#a85b00]'
                  : item.type === 'error'
                    ? 'text-[#a01616]'
                    : 'text-[#141413]';
            const barTone =
              item.type === 'success'
                ? 'bg-[#4d7a45]'
                : item.type === 'warning'
                  ? 'bg-[#c26d00]'
                  : item.type === 'error'
                    ? 'bg-[#ba1a1a]'
                    : 'bg-[#141413]';
            const isExiting = exitingIds.has(item.id);

            return (
              <div
                key={item.id}
                role="status"
                onMouseEnter={() => !isExiting && pauseToast(item.id)}
                onMouseLeave={() => !isExiting && resumeToast(item.id, TOAST_DURATION)}
                style={{ '--toast-duration': `${item.duration ?? TOAST_DURATION}ms` } as React.CSSProperties}
                className={`pointer-events-auto relative overflow-hidden bg-white/95 backdrop-blur-xl border-b border-black/[0.08] px-3.5 py-2 flex items-start gap-2.5 ${isExiting ? 'toast-banner-exit' : 'toast-banner-enter'}`}
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconTone}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#141413] leading-snug">
                    {item.title}
                  </div>
                  {item.description && (
                    <div className="text-[11px] text-[#8A9096] leading-snug mt-0.5">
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
                      className="mt-1.5 text-[11px] font-black text-[#244c35] hover:text-[#1f4230] cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(item.id)}
                  aria-label="关闭提示"
                  className="w-6 h-6 rounded-lg hover:bg-black/[0.05] text-[#A8A6A1] hover:text-[#141413] flex items-center justify-center shrink-0 tap-feedback cursor-pointer"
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
