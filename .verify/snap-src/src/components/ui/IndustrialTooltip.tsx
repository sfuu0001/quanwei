/**
 * IndustrialTooltip —— 工业精密工控浮标（温感共享延迟 · 单浮标滑行）
 * ============================================================================
 * 设计原型：React Bits "WarmTooltip" 的交互概念（共享暖窗 / 单浮标滑行），
 * 本文件为面向本项目《Industrial Precision》令牌体系的**独立重写实现**，
 * 未复制其源码；如需对外分发本组件请自行评估第三方许可。
 *
 * 一、核心交互：一组触发点共享一个「热」状态（warm）
 *   - cold    首次悬停 → 等待 delay(400ms) 才弹出（防空扫闪烁）
 *   - warm    上一个浮标收起后 warmWindow(300ms) 内 → 兄弟节点零延迟直出
 *   - instant 键盘 :focus-visible → 立即显示 / 立即收起
 *   - travel  已有浮标开着时切到兄弟 → 不重播弹入，只 spring 滑行
 *
 * 二、结构：整组只渲染 **一个** 浮标 DOM（portal 到 body, fixed），
 *     因此可在触发点之间滑行；ARIA 由各触发点自行持有
 *     （仅注入 aria-describedby，不接管子元素既有行为与 focus ring）。
 *
 * 三、令牌遵循（见 AGENTS.md §4 §5 §6）
 *   - 零等宽：全站禁用 font-mono / 等线，浮标强制 font-sans 比例无衬线；
 *   - 工业黄金标尺：浮标恒为 h-8(32px)，倒角统一 rounded-lg(8px)；
 *   - 三位一体同色高亮：边框 / 文本 / 外圈柔光统一使用 tone 主题色；
 *   - 微标适读底线：快捷键帽 text-[11px] font-bold（禁用 text-[9px] 微缩字）；
 *   - 防视口缩放：触发点 touch-manipulation（禁双击放大）、
 *     浮标 pointer-events-none（永不获得焦点 → 不可能触发输入聚焦缩放）。
 * ============================================================================
 */

import React, {
  cloneElement,
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode
} from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionStyle,
  type Variants
} from 'motion/react';

/* ============================================================================
   一、对外类型契约
   ============================================================================ */

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

/** 主题色阶：与分类筛选条「三位一体同色高亮」一一对应 */
export type TooltipTone = 'neutral' | 'emerald' | 'rose' | 'amber' | 'purple';

export interface IndustrialTooltipGroupProps {
  /** 冷启动等待时长（ms），组级默认，可被单个浮标覆盖 */
  delay?: number;
  /** 暖窗时长（ms）：浮标收起后多久内兄弟节点免等待 */
  warmWindow?: number;
  /** 滑行时长（ms）：0 = 直接瞬移不滑行 */
  travel?: number;
  /** 冷热状态变化回调（可用于联动光标、预加载等） */
  onWarmChange?: (warm: boolean) => void;
  children?: ReactNode;
}

export interface IndustrialTooltipGroupHandle {
  reset: () => void;
}

export interface IndustrialTooltipProps {
  /** 浮标文案：保持精炼，建议 4~14 字 */
  content: ReactNode;
  /** 可选快捷键帽（真实存在才填，避免误导） */
  shortcut?: ReactNode;
  /** 触发元素：仅注入 aria-describedby，其余行为原样保留 */
  children: ReactElement<Record<string, unknown>>;
  side?: TooltipSide;
  tone?: TooltipTone;
  /** 覆盖组级冷启动等待 */
  delay?: number;
  /** 覆盖组级暖窗 */
  warmWindow?: number;
  /** 触发边缘与浮标的间距（px） */
  gap?: number;
  /** 是否显示指向触发点的指针三角 */
  arrow?: boolean;
  /** 是否绘制等待进度「保险丝」（沿触发边缘填充，把等待可视化） */
  showFuse?: boolean;
  /** 触屏长按开启时长（ms）；长按后的 click 会被吞掉 */
  longPress?: number;
  /** 关闭全部开启路径；已开启的浮标立即收起 */
  disabled?: boolean;
  /** 附加到触发点外层的类名（如 shrink-0 / flex-1 等布局参与类） */
  className?: string;
}

/* ============================================================================
   二、令牌常量
   ============================================================================ */

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
/** 同一条缓动曲线的 CSS 形式（供内联过渡复用，保持动效同源） */
const EASE_CSS = 'cubic-bezier(0.23, 1, 0.32, 1)';
const EDGE_MARGIN = 8; // 视口安全边距
const HOLD_SLOP = 10; // 触屏长按位移容差（超过即取消）
const LEAVE_GRACE = 80; // 离开宽限：相邻触发点之间穿行不闪断
const SWAP_SHIFT = 8; // 换标（内容切换）位移
const RISE = 4; // 弹入位移
const SWAP_MS = 0.14; // 换标时长（秒）
const DEFAULT_DELAY = 400;
const DEFAULT_WARM_WINDOW = 300;
const DEFAULT_TRAVEL = 320;
const DEFAULT_GAP = 8;
const DEFAULT_LONG_PRESS = 500;
const POP_MS = 0.16; // 冷弹时长（秒），退场取其 0.8
const POP_SCALE = 0.94;
const POP_BLUR = 4;

/** 三位一体同色高亮：边框 / 文本 / 外圈柔光 + 微标底色（类名全量字面量，便于 Tailwind 扫描） */
const TONES: Record<TooltipTone, { box: string; border: string; chip: string }> = {
  neutral: {
    box: 'border-neutral-300 text-neutral-800 ring-neutral-900/10',
    border: 'border-neutral-300',
    chip: 'bg-neutral-100 text-neutral-600 border-neutral-200/80'
  },
  emerald: {
    box: 'border-emerald-600 text-emerald-700 ring-emerald-600/15',
    border: 'border-emerald-600',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
  },
  rose: {
    box: 'border-rose-500 text-rose-600 ring-rose-500/15',
    border: 'border-rose-500',
    chip: 'bg-rose-50 text-rose-600 border-rose-200/80'
  },
  amber: {
    box: 'border-amber-500 text-amber-600 ring-amber-500/15',
    border: 'border-amber-500',
    chip: 'bg-amber-50 text-amber-600 border-amber-200/80'
  },
  purple: {
    box: 'border-purple-500 text-purple-600 ring-purple-500/15',
    border: 'border-purple-500',
    chip: 'bg-purple-50 text-purple-600 border-purple-200/80'
  }
};

/** 等待「保险丝」取色（与三位一体主题色对齐，内联驱动避免类名顺序歧义） */
const FUSE_COLOR: Record<TooltipTone, string> = {
  neutral: '#a3a3a3', // neutral-400
  emerald: '#059669', // emerald-600
  rose: '#f43f5e', // rose-500
  amber: '#f59e0b', // amber-500
  purple: '#a855f7' // purple-500
};

/** 指针三角所在边（旋转 45° 方块的两个外露侧边） */
const ARROW_EDGE: Record<TooltipSide, { place: string; edge: string }> = {
  top: { place: 'bottom-[-4px]', edge: 'border-r border-b' },
  bottom: { place: 'top-[-4px]', edge: 'border-t border-l' },
  left: { place: 'right-[-4px]', edge: 'border-t border-r' },
  right: { place: 'left-[-4px]', edge: 'border-l border-b' }
};

/** 侧别 → 变换原点：弹入永远从「依附的那条边」长出来 */
const ORIGIN: Record<TooltipSide, string> = {
  top: 'center bottom',
  bottom: 'center top',
  left: 'right center',
  right: 'left center'
};

/** 侧别 → 弹入位移方向符号（背离触发点为正） */
const SIGN: Record<TooltipSide, number> = { top: 1, bottom: -1, left: -1, right: 1 };

/* ============================================================================
   三、组状态机
   ============================================================================ */

type Phase = 'closed' | 'open' | 'closing';
type OpenMode = 'cold' | 'warm' | 'instant' | 'travel';
type Timer = ReturnType<typeof setTimeout> | undefined;

interface Swap {
  dir: number;
  across: boolean;
}

/** 当前浮标携带的全部渲染参数（快照，切换时原子替换） */
interface Payload {
  id: string;
  trigger: HTMLElement;
  content: ReactNode;
  shortcut?: ReactNode;
  side: TooltipSide;
  tone: TooltipTone;
  gap: number;
  arrow: boolean;
  warmWindow: number;
  popMs: number;
}

interface GroupApi {
  id: string;
  delay: number;
  warmWindow: number;
  activeId: string | null;
  isWarm: () => boolean;
  reveal: (payload: Payload, mode: OpenMode) => void;
  requestHide: (tooltipId: string, instant?: boolean) => void;
  reset: () => void;
}

const GroupContext = createContext<GroupApi | null>(null);

/* ============================================================================
   四、几何工具
   ============================================================================ */

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const isHorizontal = (side: TooltipSide) => side === 'top' || side === 'bottom';

/** 触发点矩形 → 依 side 求锚点（浮标与触发边缘相距 gap） */
const anchorOf = (rect: DOMRect, side: TooltipSide, gap: number): [number, number] => {
  if (side === 'top') return [rect.left + rect.width / 2, rect.top - gap];
  if (side === 'bottom') return [rect.left + rect.width / 2, rect.bottom + gap];
  if (side === 'left') return [rect.left - gap, rect.top + rect.height / 2];
  return [rect.right + gap, rect.top + rect.height / 2];
};

/** 锚点 + 浮标尺寸 → 最终落点（含视口夹取，绝不越界） */
const placeOf = (x: number, y: number, width: number, height: number, side: TooltipSide) => {
  if (isHorizontal(side)) {
    const X = clamp(x - width / 2, EDGE_MARGIN, Math.max(EDGE_MARGIN, window.innerWidth - EDGE_MARGIN - width));
    return { X, Y: side === 'top' ? y - height : y };
  }
  const Y = clamp(y - height / 2, EDGE_MARGIN, Math.max(EDGE_MARGIN, window.innerHeight - EDGE_MARGIN - height));
  return { X: side === 'left' ? x - width : x, Y };
};

/** 换标动效：按「上一个触发点 → 下一个触发点」的空间方向进出场 */
const SWAP_VARIANTS: Variants = {
  enter: ({ dir, across }: Swap) => ({
    opacity: dir === 0 ? 1 : 0,
    x: across ? 0 : SWAP_SHIFT * dir,
    y: across ? SWAP_SHIFT * dir : 0,
    filter: dir === 0 ? 'blur(0px)' : 'blur(3px)'
  }),
  show: { opacity: 1, x: 0, y: 0, filter: 'blur(0px)' },
  exit: ({ dir, across }: Swap) => ({
    opacity: 0,
    x: across ? 0 : -SWAP_SHIFT * dir,
    y: across ? -SWAP_SHIFT * dir : 0,
    filter: 'blur(3px)'
  })
};

/* ============================================================================
   五、IndustrialTooltipGroup：温感状态机 + 唯一浮标渲染
   ============================================================================ */

export const IndustrialTooltipGroup = forwardRef<IndustrialTooltipGroupHandle, IndustrialTooltipGroupProps>(
  function IndustrialTooltipGroup(
    { delay = DEFAULT_DELAY, warmWindow = DEFAULT_WARM_WINDOW, travel = DEFAULT_TRAVEL, onWarmChange, children },
    ref
  ) {
    const reduce = useReducedMotion();
    const groupId = useId();

    const [payload, setPayload] = useState<Payload | null>(null);
    const [phase, setPhase] = useState<Phase>('closed');

    // 状态机内部真值（避免高频交互触发 React 重渲染）
    const st = useRef({
      phase: 'closed' as Phase,
      payload: null as Payload | null,
      mode: 'cold' as OpenMode,
      instant: false,
      warmUntil: -Infinity,
      warmFlag: false,
      swap: { dir: 0, across: false } as Swap,
      closeTimer: undefined as Timer,
      leaveTimer: undefined as Timer,
      warmTimer: undefined as Timer
    });

    const labelRef = useRef<HTMLSpanElement | null>(null);
    const actionRef = useRef<{
      reveal: (payload: Payload, mode: OpenMode) => void;
      requestHide: (tooltipId: string, instant?: boolean) => void;
    }>({ reveal: () => {}, requestHide: () => {} });

    // 浮标几何：锚点(ax,ay) / 尺寸(w,h) / 开启度(openness 0→1 单标量)
    const ax = useMotionValue(0);
    const ay = useMotionValue(0);
    const boxW = useMotionValue(0);
    const boxH = useMotionValue(0);
    const openness = useMotionValue(0);

    const place = useTransform([ax, ay, boxW, boxH], ([x, y, width, height]: number[]) => {
      const side = st.current.payload ? st.current.payload.side : 'top';
      const { X, Y } = placeOf(x, y, width, height, side);
      return `translate(${X}px, ${Y}px)`;
    });

    /** 指针三角：盒子被视口夹取后，仍要指向真实锚点 */
    const arrowAt = useTransform([ax, ay, boxW, boxH], ([x, y, width, height]: number[]) => {
      const side = st.current.payload ? st.current.payload.side : 'top';
      const { X, Y } = placeOf(x, y, width, height, side);
      return isHorizontal(side) ? clamp(x - X, 10, width - 10) : clamp(y - Y, 10, height - 10);
    });

    /** 单个开启度派生：缩放 / 位移 / 模糊 / 透明度全部同源 */
    const pop = useTransform(openness, (p) => {
      const cur = st.current.payload;
      if (reduce || !cur) return 'none';
      const scale = POP_SCALE + (1 - POP_SCALE) * p;
      const rise = (1 - p) * RISE * SIGN[cur.side] * (cur.side === 'left' ? -1 : 1);
      const tx = isHorizontal(cur.side) ? 0 : rise;
      const ty = isHorizontal(cur.side) ? 0 : rise;
      return `translate(${tx}px, ${ty}px) scale(${scale})`;
    });

    const popBlur = useTransform(openness, (p) => {
      const cur = st.current.payload;
      return reduce || !cur ? 'none' : `blur(${POP_BLUR * (1 - p)}px)`;
    });

    const isWarm = () => st.current.phase !== 'closed' || nowMs() < st.current.warmUntil;

    const notifyWarm = () => {
      const next = isWarm();
      if (next === st.current.warmFlag) return;
      st.current.warmFlag = next;
      onWarmChange?.(next);
    };

    const finishClose = () => {
      st.current.phase = 'closed';
      st.current.payload = null;
      setPhase('closed');
      setPayload(null);
      notifyWarm();
    };

    actionRef.current.reveal = (next: Payload, mode: OpenMode) => {
      clearTimeout(st.current.closeTimer);
      clearTimeout(st.current.leaveTimer);

      const prev = st.current.payload;
      const fresh = st.current.phase === 'closed';

      // 换标方向：由两个触发点的相对位置决定
      if (prev && prev.id !== next.id) {
        const [px, py] = anchorOf(prev.trigger.getBoundingClientRect(), prev.side, prev.gap);
        const [nx, ny] = anchorOf(next.trigger.getBoundingClientRect(), next.side, next.gap);
        const across = !isHorizontal(next.side);
        st.current.swap = { dir: Math.sign(across ? ny - py : nx - px) || 1, across };
      } else {
        st.current.swap = { dir: 0, across: !isHorizontal(next.side) };
      }

      st.current.mode = fresh ? mode : mode === 'instant' ? 'instant' : 'travel';
      st.current.instant = mode === 'instant';
      st.current.payload = next;
      st.current.phase = 'open';
      setPayload(next);
      setPhase('open');
      notifyWarm();
    };

    const startClose = (instant: boolean) => {
      const cur = st.current.payload;
      if (!cur || st.current.phase !== 'open') return;

      st.current.phase = 'closing';
      setPhase('closing');
      st.current.warmUntil = nowMs() + cur.warmWindow;

      clearTimeout(st.current.warmTimer);
      st.current.warmTimer = setTimeout(notifyWarm, cur.warmWindow + 1);

      if (instant) {
        openness.jump(0);
        finishClose();
        return;
      }
      const closeMs = Math.round(cur.popMs * 0.8);
      animate(openness, 0, { duration: closeMs / 1000, ease: EASE_OUT });
      st.current.closeTimer = setTimeout(finishClose, closeMs);
    };

    actionRef.current.requestHide = (tooltipId: string, instant?: boolean) => {
      const cur = st.current.payload;
      if (!cur || cur.id !== tooltipId || st.current.phase !== 'open') return;
      clearTimeout(st.current.leaveTimer);
      if (instant || st.current.instant) {
        startClose(true);
        return;
      }
      // 离开宽限：在相邻触发点之间穿行时不闪断
      st.current.leaveTimer = setTimeout(() => startClose(false), LEAVE_GRACE);
    };

    const api = useMemo<GroupApi>(
      () => ({
        id: groupId,
        delay,
        warmWindow,
        activeId: payload ? payload.id : null,
        isWarm,
        reveal: (next, mode) => actionRef.current.reveal(next, mode),
        requestHide: (tooltipId, instant) => actionRef.current.requestHide(tooltipId, instant),
        reset: () => {
          if (st.current.payload) actionRef.current.requestHide(st.current.payload.id, true);
          st.current.warmUntil = -Infinity;
          clearTimeout(st.current.warmTimer);
          notifyWarm();
        }
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [groupId, delay, warmWindow, payload]
    );

    useImperativeHandle(ref, () => ({ reset: api.reset }), [api]);

    /** 定位与开启：cold 弹入 / warm·instant 立现 / travel 滑行 */
    useLayoutEffect(() => {
      const cur = st.current.payload;
      const label = labelRef.current;
      if (!cur || !label || phase !== 'open') return;

      const [tx, ty] = anchorOf(cur.trigger.getBoundingClientRect(), cur.side, cur.gap);
      const tw = label.offsetWidth;
      const th = label.offsetHeight;

      if (st.current.mode === 'travel' && !reduce && travel > 0) {
        const spring = { type: 'spring' as const, duration: travel / 1000, bounce: 0.1 };
        animate(ax, tx, spring);
        animate(ay, ty, spring);
        animate(boxW, tw, spring);
        animate(boxH, th, spring);
        animate(openness, 1, { duration: 0.12, ease: EASE_OUT });
        return;
      }

      ax.jump(tx);
      ay.jump(ty);
      boxW.jump(tw);
      boxH.jump(th);
      if (st.current.mode === 'cold') {
        openness.jump(0);
        animate(openness, 1, { duration: cur.popMs / 1000, ease: EASE_OUT });
      } else {
        openness.jump(1);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [payload, phase]);

    /** 滚动 / 缩放跟随：直接推运动值，不触发 React 重渲染 */
    useEffect(() => {
      if (phase === 'closed') return undefined;
      let raf = 0;
      const follow = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const cur = st.current.payload;
          if (!cur) return;
          const [tx, ty] = anchorOf(cur.trigger.getBoundingClientRect(), cur.side, cur.gap);
          ax.jump(tx);
          ay.jump(ty);
        });
      };
      const onVisibility = () => {
        if (document.visibilityState === 'hidden' && st.current.payload) {
          actionRef.current.requestHide(st.current.payload.id, true);
        }
      };
      window.addEventListener('scroll', follow, { capture: true, passive: true });
      window.addEventListener('resize', follow);
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('scroll', follow, { capture: true });
        window.removeEventListener('resize', follow);
        document.removeEventListener('visibilitychange', onVisibility);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase]);

    /** 卸载清理全部计时器 */
    useEffect(
      () => () => {
        clearTimeout(st.current.closeTimer);
        clearTimeout(st.current.leaveTimer);
        clearTimeout(st.current.warmTimer);
      },
      []
    );

    const side = payload ? payload.side : 'top';
    const tone = payload ? TONES[payload.tone] : TONES.neutral;
    const canPortal = typeof document !== 'undefined';

    return (
      <GroupContext.Provider value={api}>
        {children}
        {canPortal && phase !== 'closed' && payload
          ? createPortal(
              <motion.span
                id={groupId}
                role="tooltip"
                data-side={side}
                className="pointer-events-none fixed left-0 top-0 z-[90] block select-none [font-family:inherit]"
                style={
                  {
                    transform: place,
                    width: boxW,
                    height: boxH,
                    '--it-origin': ORIGIN[side]
                  } as MotionStyle
                }
              >
                <motion.span
                  className={`absolute inset-0 rounded-lg border bg-white shadow-xl shadow-neutral-950/10 ring-[1.5px] ${tone.box}`}
                  style={{ transform: pop, opacity: openness, filter: popBlur, transformOrigin: 'var(--it-origin)' }}
                >
                  <AnimatePresence initial={false} custom={st.current.swap}>
                    <motion.span
                      key={payload.id}
                      custom={st.current.swap}
                      variants={SWAP_VARIANTS}
                      initial="enter"
                      animate="show"
                      exit="exit"
                      transition={{ duration: reduce ? 0 : SWAP_MS, ease: EASE_OUT }}
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      {/* 量测基准：h-8 工业黄金标尺 + 11.5px 比例无衬线（零等宽） */}
                      <span
                        ref={(el) => {
                          if (el) labelRef.current = el;
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[11.5px] font-bold leading-none tracking-tight"
                      >
                        {payload.content}
                        {payload.shortcut ? (
                          <kbd
                            className={`inline-flex h-5 shrink-0 items-center rounded-full border px-1.5 text-[11px] font-bold leading-none tabular-nums ${tone.chip}`}
                          >
                            {payload.shortcut}
                          </kbd>
                        ) : null}
                      </span>
                    </motion.span>
                  </AnimatePresence>

                  {payload.arrow ? (
                    <motion.span
                      aria-hidden="true"
                      data-side={side}
                      className={`absolute ${ARROW_EDGE[side].place}`}
                      style={
                        isHorizontal(side)
                          ? { left: arrowAt, marginLeft: -4 }
                          : { top: arrowAt, marginTop: -4 }
                      }
                    >
                      {/* 旋转与描边放在内层，避免与 motion 的 transform 写入冲突 */}
                      <span className={`block h-2 w-2 rotate-45 rounded-[1px] border bg-white ${tone.border} ${ARROW_EDGE[side].edge}`} />
                    </motion.span>
                  ) : null}
                </motion.span>
              </motion.span>,
              document.body
            )
          : null}
      </GroupContext.Provider>
    );
  }
);

/* ============================================================================
   六、触发点（TooltipTrigger）
   ============================================================================ */

type TriggerProps = Required<Omit<IndustrialTooltipProps, 'delay' | 'warmWindow' | 'shortcut'>> &
  Pick<IndustrialTooltipProps, 'delay' | 'warmWindow' | 'shortcut'>;

const TooltipTrigger: React.FC<TriggerProps> = ({
  content,
  shortcut,
  children,
  side,
  tone,
  delay,
  warmWindow,
  gap,
  arrow,
  showFuse,
  longPress,
  disabled,
  className
}) => {
  const group = useContext(GroupContext) as GroupApi;
  const id = useId();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [fuse, setFuse] = useState<'idle' | 'arming'>('idle');
  const [pressing, setPressing] = useState(false);
  const t = useRef({
    open: undefined as Timer,
    press: undefined as Timer,
    press0: null as { x: number; y: number; id: number } | null,
    swallowClick: false
  });

  const active = group.activeId === id;
  const coldDelay = delay ?? group.delay;

  const buildPayload = (): Payload => ({
    id,
    trigger: triggerRef.current as HTMLSpanElement,
    content,
    shortcut,
    side,
    tone,
    gap,
    arrow,
    warmWindow: warmWindow ?? group.warmWindow,
    popMs: POP_MS * 1000
  });

  const hide = (instant?: boolean) => {
    clearTimeout(t.current.open);
    setFuse('idle');
    group.requestHide(id, instant);
  };

  /** 冷热分流：热态零延迟直出，冷态先等 delay */
  const arm = () => {
    if (group.isWarm()) {
      group.reveal(buildPayload(), 'warm');
      return;
    }
    setFuse('arming');
    t.current.open = setTimeout(() => {
      setFuse('idle');
      group.reveal(buildPayload(), 'cold');
    }, coldDelay);
  };

  const cancelPress = () => {
    clearTimeout(t.current.press);
    if (!t.current.press0) return;
    t.current.press0 = null;
    setPressing(false);
    setFuse('idle');
  };

  useEffect(() => {
    if (disabled) {
      cancelPress();
      hide(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  /** 点击外部关闭（捕获阶段，先于业务点击） */
  useEffect(() => {
    if (!active) return undefined;
    const onOutside = (e: PointerEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) hide(false);
    };
    document.addEventListener('pointerdown', onOutside, true);
    return () => document.removeEventListener('pointerdown', onOutside, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(
    () => () => {
      clearTimeout(t.current.open);
      clearTimeout(t.current.press);
    },
    []
  );

  const handlers = disabled
    ? {}
    : {
        onPointerEnter: (e: React.PointerEvent<HTMLSpanElement>) => {
          // 拖拽中（buttons !== 0）不弹，触屏不走 hover 路径
          if (e.pointerType !== 'touch' && e.buttons === 0) arm();
        },
        onPointerLeave: (e: React.PointerEvent<HTMLSpanElement>) => {
          if (e.pointerType !== 'touch') hide(false);
        },
        onPointerDown: (e: React.PointerEvent<HTMLSpanElement>) => {
          if (e.pointerType === 'mouse') {
            hide(false);
            return;
          }
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* 指针捕获失败不影响长按计时 */
          }
          t.current.press0 = { x: e.clientX, y: e.clientY, id: e.pointerId };
          setPressing(true);
          setFuse('arming');
          t.current.press = setTimeout(() => {
            t.current.swallowClick = true;
            t.current.press0 = null;
            setPressing(false);
            setFuse('idle');
            group.reveal(buildPayload(), 'cold');
          }, longPress);
        },
        onPointerMove: (e: React.PointerEvent<HTMLSpanElement>) => {
          const p = t.current.press0;
          if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > HOLD_SLOP) cancelPress();
        },
        onPointerUp: cancelPress,
        onPointerCancel: cancelPress,
        onContextMenu: (e: React.MouseEvent<HTMLSpanElement>) => {
          if (t.current.press0) e.preventDefault();
        },
        onClickCapture: (e: React.MouseEvent<HTMLSpanElement>) => {
          // 长按看过浮标后，吞掉随之而来的那次 click
          if (!t.current.swallowClick) return;
          t.current.swallowClick = false;
          e.preventDefault();
          e.stopPropagation();
        },
        onFocus: (e: React.FocusEvent<HTMLSpanElement>) => {
          if ((e.target as HTMLElement).matches?.(':focus-visible')) group.reveal(buildPayload(), 'instant');
        },
        onBlur: () => hide(true),
        onKeyDown: (e: React.KeyboardEvent<HTMLSpanElement>) => {
          if (e.key === 'Escape') hide(true);
        }
      };

  const inheritedDescribedBy = children.props['aria-describedby'] as string | undefined;

  return (
    <span
      ref={triggerRef}
      data-pressing={pressing ? '' : undefined}
      className={`relative inline-flex shrink-0 touch-manipulation align-middle select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]${
        className ? ` ${className}` : ''
      }`}
      {...handlers}
    >
      {cloneElement(children, { 'aria-describedby': active ? group.id : inheritedDescribedBy })}

      {/* 等待「保险丝」：沿触发边缘按 delay 精确填充，把等待可视化 */}
      {showFuse ? (
        <span
          aria-hidden="true"
          data-side={side}
          data-fuse={fuse}
          style={
            {
              backgroundColor: FUSE_COLOR[tone],
              opacity: fuse === 'arming' ? 1 : 0,
              transform: isHorizontal(side)
                ? `scaleX(${fuse === 'arming' ? 1 : 0})`
                : `scaleY(${fuse === 'arming' ? 1 : 0})`,
              transformOrigin: isHorizontal(side) ? 'left center' : 'center top',
              transitionProperty: 'transform, opacity',
              transitionDuration:
                fuse === 'arming' ? `${t.current.press0 ? longPress : coldDelay}ms, 80ms` : '120ms, 120ms',
              transitionTimingFunction:
                fuse === 'arming'
                  ? `linear, ${EASE_CSS}`
                  : `${EASE_CSS}, ${EASE_CSS}`
            } as CSSProperties
          }
          className={`pointer-events-none absolute rounded-full ${
            isHorizontal(side)
              ? `inset-x-1 h-[2px] ${side === 'top' ? '-top-1' : '-bottom-1'}`
              : `inset-y-1 w-[2px] ${side === 'left' ? '-left-1' : '-right-1'}`
          }`}
        />
      ) : null}
    </span>
  );
};

/* ============================================================================
   七、IndustrialTooltip：可独立使用，组内则自动接入共享暖窗
   ============================================================================ */

export const IndustrialTooltip: React.FC<IndustrialTooltipProps> = ({
  content,
  shortcut,
  children,
  side = 'top',
  tone = 'neutral',
  delay,
  warmWindow,
  gap = DEFAULT_GAP,
  arrow = true,
  showFuse = false,
  longPress = DEFAULT_LONG_PRESS,
  disabled = false,
  className = ''
}) => {
  const inherited = useContext(GroupContext);
  const props: TriggerProps = {
    content,
    shortcut,
    children,
    side,
    tone,
    delay,
    warmWindow,
    gap,
    arrow,
    showFuse,
    longPress,
    disabled,
    className
  };

  // 组内：直接接入共享暖窗；独立使用：自建组（单实例场景）
  if (inherited) return <TooltipTrigger {...props} />;
  return (
    <IndustrialTooltipGroup delay={delay} warmWindow={warmWindow}>
      <TooltipTrigger {...props} />
    </IndustrialTooltipGroup>
  );
};

export default IndustrialTooltip;
