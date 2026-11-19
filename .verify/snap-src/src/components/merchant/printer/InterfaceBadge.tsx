/**
 * 接口适配矩阵 · 单格状态
 * 编号: OPT-PRT-2026-002 · 批次六（可视化界面）
 * ---------------------------------------------------------------------------
 * 一格 = 一台设备 × 一种接口。
 *
 * 铁律（设计 §4 / §9）：
 *   · verified 必须附**真实**握手耗时；拿不到就显示「未记录耗时」，绝不编造数值
 *   · blocked 必须给出**原因与替代路径**（悬停可见）
 *   · unknown 是默认态，显示「点此探测」而不是猜一个结论
 *   · absent 显示浅灰横杠，**不可点击**
 *   · verified 超过保鲜阈值自动降级为「待重新确认」（stale）
 *
 * 视觉遵循 AGENTS §5：h-8、rounded-lg、白底、三位一体同色 + ring-1.5，
 * 微标 `text-[11px] font-bold px-2 py-0.5 rounded-full leading-none`，禁用 9px 微缩字，
 * 全站无 font-mono。
 */
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Minus,
  Loader2,
  Hand,
  type LucideIcon,
} from 'lucide-react';
import type { InterfaceKind, InterfaceSlot } from '../../../types/printerInterfaceProfile';
import { INTERFACE_LABELS } from '../../../types/printerInterfaceProfile';
import {
  STATE_META,
  SOURCE_LABEL,
  ALTERNATIVE_PATH,
  GESTURE_HINT,
  ageMsOf,
  displayStateOf,
  fmtAgo,
  needsGesture,
  type DisplayState,
} from './interfaceMatrixShared';

/** 各展示态对应的图标（AGENTS §8：用动态图标担纲第一视觉重心，不堆截断文本） */
const STATE_ICON: Record<DisplayState, LucideIcon> = {
  verified: CheckCircle2,
  stale: Clock,
  blocked: AlertTriangle,
  unknown: Search,
  absent: Minus,
};

export interface InterfaceBadgeProps {
  kind: InterfaceKind;
  /** 契约档案里的这一格；undefined = 尚未建档，如实显示「未获取」 */
  slot?: InterfaceSlot;
  /** 上层统一维护的「当前时间」戳，用于保鲜降级判定 */
  now: number;
  /** 该格正在探测（显示旋转指示器，不做假进度） */
  busy?: boolean;
  /** 移动端 / 卡片流里需要把接口名也画进格子里 */
  withLabel?: boolean;
  /** 非 absent 的格子点击回调 —— 触发对应接口的探测/绑定动作 */
  onProbe?: (kind: InterfaceKind) => void;
}

export const InterfaceBadge: React.FC<InterfaceBadgeProps> = ({
  kind,
  slot,
  now,
  busy = false,
  withLabel = false,
  onProbe,
}) => {
  const [hovered, setHovered] = useState(false);
  const display: DisplayState = displayStateOf(slot, now);
  const meta = STATE_META[display];
  const Icon = STATE_ICON[display];

  // 尚未建档：如实显示「未获取」，但仍给一条建档入口（不是伪造任何状态）
  const missing = !slot;
  const clickable = missing ? true : meta.clickable;
  const ageMs = ageMsOf(slot, now);
  const probeMs = slot?.evidence?.probeMs;
  const reason = slot?.evidence?.reason;
  const gesture = needsGesture(kind);

  const cellBase =
    'relative flex h-8 w-full items-center gap-1.5 rounded-lg border px-2 ' +
    'whitespace-nowrap touch-manipulation transition-colors';

  const cellTone = missing
    ? 'border-dashed border-neutral-300 text-neutral-400 bg-white hover:bg-neutral-50'
    : meta.cell + (meta.clickable ? ' hover:brightness-[0.98]' : ' cursor-default');

  return (
    <div
      className="relative min-w-0"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        disabled={!clickable || busy}
        onClick={() => onProbe?.(kind)}
        aria-label={`${INTERFACE_LABELS[kind]}：${missing ? '未获取' : meta.short}`}
        className={`${cellBase} ${cellTone} ${!clickable || busy ? '' : 'active:scale-[0.99]'}`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-neutral-500" />
        ) : (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${missing ? 'bg-neutral-300' : meta.dot}`}
          />
        )}
        {withLabel && (
          <span className="text-[11px] font-medium text-neutral-500 truncate">
            {INTERFACE_LABELS[kind]}
          </span>
        )}
        <span className="text-[11px] font-bold truncate">
          {missing ? '未获取' : meta.short}
        </span>
        {/* 真实握手耗时：只有真测到了才渲染，测不到就彻底不出现（禁止臆造） */}
        {!missing && display === 'verified' && typeof probeMs === 'number' && (
          <span className="ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200/80 tabular-nums">
            {probeMs} ms
          </span>
        )}
        {!missing && display === 'stale' && (
          <Clock className="ml-auto w-3 h-3 shrink-0 animate-pulse text-amber-600" />
        )}
      </button>

      {/* 悬停说明：blocked 的原因与替代路径在这里给全（设计 §4） */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute left-0 bottom-full z-50 mb-1.5 w-[248px] rounded-xl backdrop-blur-xl bg-white/92 border border-neutral-200/90 shadow-xl shadow-neutral-950/10 p-2.5"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-bold text-neutral-950 truncate">
                {INTERFACE_LABELS[kind]}
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0 bg-neutral-900/[0.07] text-neutral-700">
                {missing ? '未获取' : meta.short}
              </span>
            </div>

            <p className="mt-1 text-[11px] leading-snug text-neutral-600">
              {missing ? '尚未建档，点击发起建档与探测' : meta.hint}
            </p>

            {!missing && slot && (
              <div className="mt-1.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-500 shrink-0">结论来源</span>
                  <span className="text-[11px] font-bold text-neutral-800">
                    {SOURCE_LABEL[slot.evidence?.source ?? 'spec']}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-500 shrink-0">结论时间</span>
                  <span className="text-[11px] font-bold text-neutral-800 tabular-nums">
                    {fmtAgo(ageMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-500 shrink-0">握手耗时</span>
                  <span className="text-[11px] font-bold text-neutral-800 tabular-nums">
                    {typeof probeMs === 'number' ? `${probeMs} ms` : '未记录耗时'}
                  </span>
                </div>
              </div>
            )}

            {reason && (
              <p className="mt-1.5 text-[11px] leading-snug text-amber-700">原因：{reason}</p>
            )}

            {!missing && (slot?.state === 'blocked' || slot?.state === 'unknown') && (
              <p className="mt-1 text-[11px] leading-snug text-neutral-700">
                替代路径：{ALTERNATIVE_PATH[kind]}
              </p>
            )}

            {gesture && (
              <p className="mt-1.5 flex items-start gap-1 text-[11px] leading-snug text-neutral-500">
                <Hand className="w-3 h-3 shrink-0 mt-[1px]" />
                <span>{GESTURE_HINT}</span>
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default InterfaceBadge;
