import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';

/**
 * FuseButton · 熔断微交互按钮（三相动力学）
 * ---------------------------------------------------------------------------
 * 对齐设计归档 DM-UR-2026-012「React Bits Fuse Button 熔断微交互按钮」：
 *   ① 静息相 idle   —— 白底细框工业按键，内嵌矢量图标 + 紧凑中文标签；
 *   ② 引信相 arming —— 按下即刻点燃底缘引信丝（白炽火花 + 黄色扩散光晕），
 *                      底缘引信以 holdMs 为周期烧尽，表面叠加横扫填充与百分比倒计时；
 *                      窗口期内松开 / 移出 / Esc 立即熄灭引信回到静息相（误触防护）；
 *   ③ 熔断相 fired  —— 引信烧至终点触发 onFire 回调，绿色对勾确认闪光，
 *                      短暂停留后平滑回弹归位，等待下一次调度。
 *
 * 无障碍：支持 Space / Enter 长按触发，辅助技术合成的点击（detail === 0）自动进入
 *         点燃窗口并在 holdMs 后自行熔断；aria-busy 与 role="status" 同步播报相位。
 * 资源：requestAnimationFrame 与确认闪光定时器均在卸载 / 相位切换时彻底清理。
 * 字体：全站零等宽铁律，继承默认比例无衬线字体栈，不引入任何等宽令牌。
 */

export type FusePhase = 'idle' | 'arming' | 'fired';

export interface FuseButtonProps {
  label: string;
  icon?: React.ReactNode;
  /** 三相微交互：按下进入 arming，达到 holdMs 后 fired 并回调；中途松开回 idle */
  onFire: () => void;
  holdMs?: number;
  tone?: 'neutral' | 'danger' | 'success';
  disabled?: boolean;
  size?: 'sm' | 'md';
  /** 引信点燃期文案（默认「继续按住」） */
  armingLabel?: string;
  /** 熔断确认期文案（默认「已触发」） */
  firedLabel?: string;
  /** 引信被中途撤回时回调（可选，仅用户主动取消时触发） */
  onCancel?: () => void;
  title?: string;
  className?: string;
}

type FuseTone = NonNullable<FuseButtonProps['tone']>;

interface ToneToken {
  /** 引信丝与火花主色 */
  fuse: string;
  /** 火花外层扩散光晕色 */
  spark: string;
  /** 点燃期横扫填充底色 */
  wash: string;
  /** 静息相文字 */
  idleText: string;
  /** 静息相边框 */
  idleBorder: string;
  /** 点燃相文字 */
  armedText: string;
  /** 点燃相边框 */
  armedBorder: string;
  /** 熔断相文字 */
  firedText: string;
  /** 熔断相边框与底色 */
  firedBorder: string;
  firedBg: string;
}

const TONES: Record<FuseTone, ToneToken> = {
  neutral: {
    fuse: '#3f3f46',
    spark: '#facc15',
    wash: 'rgba(63, 63, 70, 0.06)',
    idleText: 'text-neutral-800',
    idleBorder: 'border-neutral-300/90',
    armedText: 'text-neutral-900',
    armedBorder: 'border-neutral-400',
    firedText: 'text-emerald-700',
    firedBorder: 'border-emerald-400/80',
    firedBg: 'bg-emerald-50'
  },
  danger: {
    fuse: '#e11d48',
    spark: '#fb923c',
    wash: 'rgba(225, 29, 72, 0.07)',
    idleText: 'text-rose-700',
    idleBorder: 'border-rose-200',
    armedText: 'text-rose-700',
    armedBorder: 'border-rose-300',
    firedText: 'text-rose-700',
    firedBorder: 'border-rose-300',
    firedBg: 'bg-rose-50'
  },
  success: {
    fuse: '#059669',
    spark: '#facc15',
    wash: 'rgba(5, 150, 105, 0.07)',
    idleText: 'text-emerald-700',
    idleBorder: 'border-emerald-200',
    armedText: 'text-emerald-700',
    armedBorder: 'border-emerald-300',
    firedText: 'text-emerald-700',
    firedBorder: 'border-emerald-300',
    firedBg: 'bg-emerald-50'
  }
};

/** 熔断确认闪光停留时长（ms）——对齐 DM-UR-2026-012「停留 850ms 庆祝反馈后回弹」的紧凑版 */
const FIRED_FLASH_MS = 760;
/** 引信最短可辨识燃烧周期（ms），避免 holdMs 传入 0 时无法呈现点燃相 */
const MIN_HOLD_MS = 60;

type ArmSource = 'pointer' | 'key' | 'assist';

export const FuseButton: React.FC<FuseButtonProps> = ({
  label,
  icon,
  onFire,
  holdMs = 700,
  tone = 'neutral',
  disabled = false,
  size = 'md',
  armingLabel = '继续按住',
  firedLabel = '已触发',
  onCancel,
  title,
  className = ''
}) => {
  const [phase, setPhase] = useState<FusePhase>('idle');
  const [progress, setProgress] = useState(0);

  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const sourceRef = useRef<ArmSource | null>(null);
  /** 同步守卫：避免同一 tick 内 pointer / click / key 事件重复点燃引信 */
  const activeRef = useRef(false);
  const firedLatchRef = useRef(false);

  const onFireRef = useRef(onFire);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onFireRef.current = onFire;
    onCancelRef.current = onCancel;
  }, [onFire, onCancel]);

  const hold = Math.max(MIN_HOLD_MS, holdMs);
  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);

  const clearRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearFlashTimer = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  }, []);

  const fireRef = useRef<() => void>(() => undefined);

  /** 熔断相：触发回调 → 绿色对勾确认闪光 → 定时回弹归位 */
  const fire = useCallback(() => {
    if (firedLatchRef.current) return;
    firedLatchRef.current = true;
    activeRef.current = false;
    sourceRef.current = null;
    clearRaf();
    setProgress(1);
    setPhase('fired');
    onFireRef.current();

    clearFlashTimer();
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      firedLatchRef.current = false;
      setPhase('idle');
      setProgress(0);
    }, FIRED_FLASH_MS);
  }, [clearFlashTimer, clearRaf]);

  useEffect(() => {
    fireRef.current = fire;
  }, [fire]);

  /** 撤回：熄灭引信回到静息相（用户主动取消时回调 onCancel） */
  const cancel = useCallback(
    (reason: 'user' | 'silent') => {
      if (!activeRef.current) return;
      activeRef.current = false;
      sourceRef.current = null;
      clearRaf();
      setPhase('idle');
      setProgress(0);
      if (reason === 'user') onCancelRef.current?.();
    },
    [clearRaf]
  );

  /** 点燃引信：记录起始时刻，由 rAF 推进进度直至熔断 */
  const beginArm = useCallback(
    (source: ArmSource) => {
      if (disabled || activeRef.current) return;
      clearRaf();
      clearFlashTimer();
      firedLatchRef.current = false;
      activeRef.current = true;
      sourceRef.current = source;
      startRef.current = performance.now();
      setProgress(0);
      setPhase('arming');
    },
    [clearFlashTimer, clearRaf, disabled]
  );

  // 引信燃烧时钟：仅在点燃相挂载，相位切换或卸载时立刻撤销帧请求
  useEffect(() => {
    if (phase !== 'arming') return;
    const started = startRef.current;
    let frame = window.requestAnimationFrame(function tick(now: number) {
      const ratio = Math.min((now - started) / holdRef.current, 1);
      setProgress(ratio);
      if (ratio >= 1) {
        rafRef.current = null;
        fireRef.current();
        return;
      }
      frame = window.requestAnimationFrame(tick);
      rafRef.current = frame;
    });
    rafRef.current = frame;

    return () => {
      window.cancelAnimationFrame(frame);
      if (rafRef.current === frame) rafRef.current = null;
    };
  }, [phase]);

  // 属性侧强制禁用：立即熄灭引信，不回调 onCancel
  useEffect(() => {
    if (disabled) cancel('silent');
  }, [disabled, cancel]);

  // 卸载兜底：帧请求与确认闪光定时器一并清理
  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      rafRef.current = null;
      flashTimerRef.current = null;
      activeRef.current = false;
      sourceRef.current = null;
    },
    []
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || event.button !== 0) return;
    beginArm('pointer');
  };

  const handlePointerRelease = () => {
    if (sourceRef.current === 'pointer') cancel('user');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'Escape') {
      if (activeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        cancel('user');
      }
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Spacebar') return;
    // 阻断按钮默认 click 合成，保证「长按—松开」手势闭环唯一
    event.preventDefault();
    if (event.repeat) return;
    beginArm('key');
  };

  const handleKeyUp = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Spacebar') return;
    if (sourceRef.current === 'key') {
      event.preventDefault();
      cancel('user');
    }
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    // 仅接管辅助技术合成的点击（detail === 0）；指针手势由 pointer 事件闭环处理
    if (event.detail !== 0 || activeRef.current || firedLatchRef.current) return;
    beginArm('assist');
  };

  const token = TONES[tone];
  const isArmed = phase === 'arming';
  const isFired = phase === 'fired';

  const sizeClass = size === 'sm' ? 'h-7 px-2 text-[11px] gap-1' : 'h-8 px-2.5 text-[11.5px] gap-1.5';
  const iconSize = size === 'sm' ? 11 : 12;
  const percent = Math.round(progress * 100);

  const surfaceClass = isFired
    ? `${token.firedBg} ${token.firedBorder} ${token.firedText}`
    : isArmed
      ? `bg-white ${token.armedBorder} ${token.armedText}`
      : `bg-white ${token.idleBorder} ${token.idleText} ${disabled ? '' : 'hover:bg-neutral-50'}`;

  return (
    <button
      type="button"
      title={title ?? label}
      aria-label={label}
      aria-busy={isArmed}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerLeave={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={handlePointerRelease}
      onClick={handleClick}
      onContextMenu={(event) => event.preventDefault()}
      style={{ touchAction: 'manipulation' }}
      className={`relative overflow-hidden inline-flex items-center justify-center select-none shrink-0 rounded-[3px] border font-semibold tracking-tight whitespace-nowrap touch-manipulation transition-colors duration-fast ${sizeClass} ${surfaceClass} ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer active:translate-y-px'
      } ${className}`}
    >
      {/* 点燃期横扫填充：以 scaleX 推进，避免逐帧重排 */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[3px]">
        <span
          className="absolute inset-y-0 left-0 w-full origin-left"
          style={{
            backgroundColor: token.wash,
            transform: `scaleX(${isArmed ? progress : isFired ? 1 : 0})`,
            opacity: isArmed || isFired ? 1 : 0,
            transition: 'opacity 0.15s ease'
          }}
        />
      </span>

      {/* 底缘引信丝 + 白炽火花头（对齐 DM-UR-2026-012 燃烧引信） */}
      {(isArmed || isFired) && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-neutral-900/10">
          <span
            className="absolute inset-y-0 left-0"
            style={{
              width: `${isFired ? 100 : Math.max(0, 100 - percent)}%`,
              backgroundColor: token.fuse,
              boxShadow: `0 0 6px ${token.fuse}`,
              transition: 'width 0.08s linear'
            }}
          >
            {isArmed && (
              <span
                className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white animate-ping"
                style={{ boxShadow: `0 0 8px 2px ${token.fuse}, 0 0 14px 4px ${token.spark}` }}
              />
            )}
          </span>
        </span>
      )}

      {/* 三相交叉渐变内容区 */}
      <span className="relative z-10 inline-flex min-w-0 items-center justify-center gap-1">
        {phase === 'idle' && (
          <>
            {icon !== undefined && <span className="shrink-0 inline-flex items-center">{icon}</span>}
            <span className="truncate">{label}</span>
          </>
        )}

        {isArmed && (
          <>
            <RotateCcw size={iconSize} className="shrink-0 animate-spin" />
            <span className="truncate">{armingLabel}</span>
            <span className="shrink-0 text-[10px] tabular-nums opacity-70">{percent}%</span>
          </>
        )}

        {isFired && (
          <>
            <Check size={iconSize} strokeWidth={3} className="shrink-0" />
            <span className="truncate">{firedLabel}</span>
          </>
        )}
      </span>

      {/* 相位播报：屏幕阅读器可感知引信点燃与熔断完成 */}
      <span role="status" aria-live="polite" className="sr-only">
        {isArmed ? `${label}：${armingLabel}` : isFired ? `${label}：${firedLabel}` : ''}
      </span>
    </button>
  );
};

export default FuseButton;
