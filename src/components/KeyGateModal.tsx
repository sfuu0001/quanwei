import React, { useEffect, useRef, useState } from 'react';
import { DevLatency, getActionDelayMs, waitDelay } from '../types/member';
import { SpinnerIcon } from './LoadingPrimitives';

interface KeyGateModalProps {
  open: boolean;
  deviceCode: string;
  nickname: string;
  devLatency: DevLatency;
  onClose: () => void;
  onVerified: (rememberSession: boolean) => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

const VALID_ACCESS_KEYS = new Set(['OBS-2026', 'OBS-ADMIN', '8001']);
const MAX_ATTEMPTS = 3;
const COOLDOWN_SECONDS = 5;

export const KeyGateModal: React.FC<KeyGateModalProps> = ({
  open,
  deviceCode,
  nickname,
  devLatency,
  onClose,
  onVerified,
  onShowToast,
}) => {
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [rememberSession, setRememberSession] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'verifying' | 'granted'>('idle');
  const [attemptsLeft, setAttemptsLeft] = useState(MAX_ATTEMPTS);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errBump, setErrBump] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    setErrorMsg(null);
    setPhase('idle');

    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (phase === 'verifying' || phase === 'granted') return;
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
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

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown, true);
      prevFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose, phase]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((sec) => {
        if (sec <= 1) {
          setAttemptsLeft(MAX_ATTEMPTS);
          setErrorMsg(null);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  if (!open) return null;

  const isLockedCooldown = cooldownSec > 0;
  const isBusy = phase === 'verifying' || phase === 'granted';

  const triggerError = (msg: string) => {
    setErrorMsg(msg);
    setErrBump((k) => k + 1);
    onShowToast(msg, 'err');
  };

  const handleVerify = async () => {
    if (isBusy || isLockedCooldown) return;
    const normalized = keyInput.trim().toUpperCase();
    if (!normalized) {
      triggerError('请输入访问密钥');
      inputRef.current?.focus();
      return;
    }

    setPhase('verifying');
    setErrorMsg(null);
    await waitDelay(getActionDelayMs(devLatency, 300));
    if (!mountedRef.current) return;

    const accepted =
      VALID_ACCESS_KEYS.has(normalized) ||
      normalized === deviceCode.trim().toUpperCase();

    if (!accepted) {
      const nextAttempts = attemptsLeft - 1;
      setPhase('idle');
      if (nextAttempts <= 0) {
        setAttemptsLeft(0);
        setCooldownSec(COOLDOWN_SECONDS);
        triggerError(`密钥连续错误，门禁已锁定 ${COOLDOWN_SECONDS} 秒`);
      } else {
        setAttemptsLeft(nextAttempts);
        triggerError(`密钥无效，还可重试 ${nextAttempts} 次`);
      }
      return;
    }

    setPhase('granted');
    setAttemptsLeft(MAX_ATTEMPTS);
    onShowToast('密钥核验通过，门禁已放行');
    await waitDelay(340);
    if (!mountedRef.current) return;
    setKeyInput('');
    onVerified(rememberSession);
  };

  const handleFillDemoKey = () => {
    if (isBusy || isLockedCooldown) return;
    setKeyInput('OBS-2026');
    setErrorMsg(null);
    onShowToast('已填入体验密钥 OBS-2026');
    inputRef.current?.focus();
  };

  const statusTone =
    phase === 'granted'
      ? 'text-live-dot'
      : isLockedCooldown
        ? 'text-error-toast'
        : 'text-amber-badge';

  const statusLabel =
    phase === 'granted'
      ? '已放行'
      : phase === 'verifying'
        ? '核验中'
        : isLockedCooldown
          ? `锁定 ${cooldownSec}s`
          : '待核验';

  return (
    <div
      id="key-gate-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-gate-title"
      aria-describedby="key-gate-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
      className="fixed inset-0 z-[65] flex items-center justify-center p-md bg-obsidian-dark/55 backdrop-blur-xs anim-enter"
    >
      <div
        ref={dialogRef}
        id="key-gate-card"
        className="anim-scale-in w-full max-w-[344px] bg-card border border-line rounded-md shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Obsidian Gate Header */}
        <div className="bg-obsidian-dark text-light-on-primary obsidian-grid px-md py-md flex items-center justify-between gap-sm">
          <div className="flex items-center gap-sm min-w-0">
            <div
              className={`icon-box w-10 h-10 rounded-sm border flex items-center justify-center shrink-0 trans-state ${
                phase === 'granted'
                  ? 'bg-live-dot/20 border-live-dot text-live-dot anim-pop-feedback'
                  : isLockedCooldown
                    ? 'bg-error-toast/20 border-error-toast/60 text-error-toast'
                    : 'bg-card/10 border-light-on-primary/20 text-live-dot'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {phase === 'granted' ? 'lock_open' : isLockedCooldown ? 'gpp_bad' : 'vpn_key'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-xs">
                <h2 id="key-gate-title" className="font-headline text-title-md text-light-on-primary leading-tight">
                  密钥核验门禁
                </h2>
                <span className={`font-jetbrains text-mono-xs inline-flex items-center gap-1 ${statusTone}`}>
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full inline-block ${
                      phase === 'granted'
                        ? 'bg-live-dot anim-dot-live'
                        : isLockedCooldown
                          ? 'bg-error-toast'
                          : 'bg-amber-badge'
                    }`}
                  />
                  {statusLabel}
                </span>
              </div>
              <p id="key-gate-desc" className="font-jetbrains text-mono-xs text-light-on-primary/65 truncate mt-0.5">
                ACCESS GATE · 设备 {deviceCode}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            aria-label="关闭门禁核验"
            onClick={onClose}
            className="icon-box pressable w-9 h-9 rounded-full bg-card/10 hover:bg-card/20 disabled:opacity-45 text-light-on-primary/80 hover:text-light-on-primary inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Gate Form Body */}
        <div className="p-md flex flex-col gap-sm">
          <div className="bg-surface-subtle border border-line-subtle rounded-xs px-sm py-xs flex items-center justify-between gap-sm text-label-sm">
            <span className="text-ink-secondary truncate">当前身份：{nickname}</span>
            <span className="font-jetbrains text-mono-xs text-muted shrink-0 tabular-nums">
              余 {attemptsLeft}/{MAX_ATTEMPTS} 次
            </span>
          </div>

          {errorMsg && (
            <div
              key={`gate-err-${errBump}`}
              role="alert"
              className="anim-shake bg-error-toast/10 border border-error-toast/30 text-error-toast rounded-xs px-sm py-xs text-label-sm flex items-center gap-xs"
            >
              <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-sm text-label-sm">
              <label htmlFor="input-gate-key" className="text-ink font-medium">
                门禁访问密钥
              </label>
              <button
                type="button"
                disabled={isBusy || isLockedCooldown}
                onClick={handleFillDemoKey}
                className="pressable trans-state text-verified-green hover:underline disabled:opacity-50 cursor-pointer"
              >
                填入体验密钥 OBS-2026
              </button>
            </div>

            <div className="relative flex items-center">
              <input
                ref={inputRef}
                id="input-gate-key"
                type={showKey ? 'text' : 'password'}
                maxLength={24}
                disabled={isBusy || isLockedCooldown}
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleVerify();
                  }
                }}
                placeholder="输入密钥或设备码（如 OBS-2026）"
                className="input-field w-full min-h-[42px] bg-surface-subtle border border-line rounded-xs pl-3 pr-10 py-xs font-jetbrains text-body-sm text-ink placeholder:font-body placeholder:text-muted tracking-wider uppercase placeholder:normal-case placeholder:tracking-normal disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isBusy}
                aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                onClick={() => setShowKey((v) => !v)}
                className="pressable absolute right-0.5 w-10 h-10 flex items-center justify-center text-muted hover:text-ink cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {showKey ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            <p className="text-label-sm text-muted">
              支持通配密钥 <span className="font-jetbrains">OBS-2026</span> 或本机识别码{' '}
              <span className="font-jetbrains">{deviceCode}</span> 放行
            </p>
          </div>

          <label className="flex items-center gap-xs py-0.5 text-label-sm text-ink-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={isBusy}
              checked={rememberSession}
              onChange={(e) => setRememberSession(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--color-obsidian-dark)] cursor-pointer"
            />
            <span>本次会话免重复核验</span>
          </label>

          <div className="grid grid-cols-2 gap-xs pt-xs">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="pressable trans-state min-h-[42px] px-md py-sm rounded-xs border border-line bg-surface-subtle hover:border-obsidian-dark text-ink text-label-lg font-medium cursor-pointer disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isBusy || isLockedCooldown}
              onClick={() => void handleVerify()}
              className={`pressable trans-state min-h-[42px] px-md py-sm rounded-xs text-label-lg font-semibold inline-flex items-center justify-center gap-xs cursor-pointer disabled:opacity-60 ${
                phase === 'granted'
                  ? 'bg-verified-green text-light-on-secondary'
                  : 'bg-obsidian-dark hover:bg-obsidian-hover text-light-on-primary'
              }`}
            >
              {phase === 'verifying' ? (
                <>
                  <SpinnerIcon className="text-xs" />
                  <span>核验中...</span>
                </>
              ) : phase === 'granted' ? (
                <>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check_circle
                  </span>
                  <span>已放行</span>
                </>
              ) : isLockedCooldown ? (
                <span>冷却中 ({cooldownSec}s)</span>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    verified_user
                  </span>
                  <span>核验并放行</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
