import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Store } from 'lucide-react';
import { getTruckSchedule, type ScheduleMonth } from '../../../data/truckSchedules';

const WEEK_NAMES = ['一', '二', '三', '四', '五', '六', '日'];

type DayType = 'rest' | 'extended' | 'normal';
interface DayInfo {
  type: DayType;
  badge: string;
  badgeClass: string;
  noteBorder: string;
  time: string;
  note: string;
  weekLabel: string;
}

function getDayInfo(mData: ScheduleMonth, day: number): DayInfo {
  const weekdayIdx = (mData.firstWeekday - 1 + (day - 1)) % 7;
  const weekLabel = '周' + WEEK_NAMES[weekdayIdx];
  if (mData.restDays.includes(day)) {
    return {
      type: 'rest', badge: '休摊整备',
      badgeClass: 'px-1.5 py-0.5 rounded-sm bg-obs-chip text-obs-muted text-[9.5px] font-bold shrink-0',
      noteBorder: 'px-3 py-2.5 border-l-[3px] border-l-obs-border bg-obs-bg flex items-start gap-2',
      time: '今日休息',
      note: mData.notes[day] || '例行设备清洗与食材备料，暂不出摊',
      weekLabel
    };
  }
  if (mData.extendedDays.includes(day)) {
    return {
      type: 'extended', badge: '夜宵延长',
      badgeClass: 'px-1.5 py-0.5 rounded-sm bg-amber-100 text-obs-amber text-[9.5px] font-bold shrink-0',
      noteBorder: 'px-3 py-2.5 border-l-[3px] border-l-obs-amber bg-obs-bg flex items-start gap-2',
      time: '10:30 - 23:30',
      note: mData.notes[day] || '出摊点夜宵延长档 · 供应热汤面与炸物',
      weekLabel
    };
  }
  return {
    type: 'normal', badge: '正常出摊',
    badgeClass: 'px-1.5 py-0.5 rounded-sm bg-emerald-50 text-obs-green text-[9.5px] font-bold shrink-0',
    noteBorder: 'px-3 py-2.5 border-l-[3px] border-l-obs-green bg-obs-bg flex items-start gap-2',
    time: '10:30 - 22:30',
    note: mData.notes[day] || '常规车位出摊 · 现熬汤底全天供应',
    weekLabel
  };
}

/* ============ 时段流转弹窗 ============ */
type SlotStatus = 'open' | 'exception' | 'rest';
interface DaySlot { status: SlotStatus; note: string; }

/** 24 小时分段缓存 —— key 含 truckId，按车隔离 */
const dayHourlyStore: Record<string, DaySlot[]> = {};

function getDaySlots(truckId: string, mData: ScheduleMonth, day: number): DaySlot[] {
  const key = `${truckId}|${mData.year}-${mData.month}-${day}`;
  if (dayHourlyStore[key]) return dayHourlyStore[key];
  const info = getDayInfo(mData, day);
  const slots: DaySlot[] = [];
  for (let h = 0; h < 24; h++) {
    if (info.type === 'rest') {
      slots.push({ status: 'rest', note: '全天休摊整备，设备清洗与熬汤备料' });
    } else if (info.type === 'extended') {
      if (h >= 10 && h < 22) slots.push({ status: 'open', note: '正常营业中 · 招牌面品全档供应' });
      else if (h === 22 || h === 23) slots.push({ status: 'exception', note: '夜宵延长档 · 限量加推浓汤与炸物' });
      else slots.push({ status: 'rest', note: '非营业时段 · 餐车收摊休整' });
    } else {
      if (h === 14) slots.push({ status: 'exception', note: '午后备料补汤时段 · 出餐约慢 5 分钟' });
      else if (h >= 10 && h < 22) slots.push({ status: 'open', note: '正常营业中 · 现熬汤底全天供应' });
      else slots.push({ status: 'rest', note: '非营业时段 · 餐车收摊休整' });
    }
  }
  dayHourlyStore[key] = slots;
  return slots;
}

const polarToXY = (cx: number, cy: number, r: number, deg: number) => {
  const rad = (deg - 90) * (Math.PI / 180);
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

interface ClockFlowModalProps {
  open: boolean;
  onClose: () => void;
  truckId: string;
  monthData: ScheduleMonth;
  day: number;
  showToast?: (msg: string) => void;
}

const ClockFlowModal: React.FC<ClockFlowModalProps> = ({ open, onClose, truckId, monthData, day, showToast }) => {
  const [clockMinutes, setClockMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + (now.getMinutes() >= 30 ? 30 : 0);
  });
  const [rollbackLeft, setRollbackLeft] = useState(0);
  const rollbackTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const isDragging = useRef(false);
  const lastDragDeg = useRef<number | null>(null);
  const dialWrapRef = useRef<HTMLDivElement | null>(null);

  const slots = useMemo(() => getDaySlots(truckId, monthData, day), [truckId, monthData, day]);
  const currentHour = Math.floor(clockMinutes / 60) % 24;
  const mins = clockMinutes % 60;

  const clearRollback = () => {
    if (rollbackTimer.current) { clearInterval(rollbackTimer.current); rollbackTimer.current = null; }
    setRollbackLeft(0);
  };
  const startRollback = () => {
    clearRollback();
    const targetNow = (() => { const n = new Date(); return n.getHours() * 60 + (n.getMinutes() >= 30 ? 30 : 0); })();
    if (clockMinutes === targetNow) return;
    setRollbackLeft(10);
    rollbackTimer.current = setInterval(() => {
      setRollbackLeft((s) => {
        if (s <= 1) {
          clearRollback();
          const n = new Date();
          setClockMinutes(n.getHours() * 60 + (n.getMinutes() >= 30 ? 30 : 0));
          showToast?.('10秒未操作，已自动回到当前时段');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };
  useEffect(() => () => { clearRollback(); }, []);
  useEffect(() => { if (open) clearRollback(); }, [open]);

  const segments = useMemo(() => {
    const segs: { startHour: number; endHour: number; status: SlotStatus }[] = [];
    let cur: { startHour: number; endHour: number; status: SlotStatus } | null = null;
    for (let h = 0; h < 24; h++) {
      const st = slots[h].status;
      if (!cur || cur.status !== st) { cur = { startHour: h, endHour: h + 1, status: st }; segs.push(cur); }
      else cur.endHour = h + 1;
    }
    return segs;
  }, [slots]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = dialWrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let deg = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
    if (deg < 0) deg += 360;
    if (lastDragDeg.current !== null) {
      let delta = deg - lastDragDeg.current;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const deltaMins = Math.round((delta / 360) * 720 / 30) * 30;
      if (deltaMins !== 0) {
        setClockMinutes((m) => ((m + deltaMins) % 1440 + 1440) % 1440);
        lastDragDeg.current = deg;
        startRollback();
      }
    } else {
      lastDragDeg.current = deg;
    }
  };

  if (!open) return null;

  const hourDeg = ((currentHour % 12) + mins / 60) * 30;
  const minDeg = mins * 6;
  const slot = slots[currentHour];
  const info = getDayInfo(monthData, day);

  const statusPill = slot.status === 'open'
    ? { cls: 'bg-emerald-50 border border-emerald-300 text-obs-green', dot: 'bg-obs-green obs-live-dot', label: '营业中' }
    : slot.status === 'exception'
      ? { cls: 'bg-amber-100 border border-amber-300 text-obs-amber', dot: 'bg-obs-amber', label: '异常时段' }
      : { cls: 'bg-obs-chip border border-obs-border text-obs-muted', dot: 'bg-obs-muted', label: '休摊' };

  const cycleStatus = () => {
    const order: SlotStatus[] = ['open', 'exception', 'rest'];
    const next = order[(order.indexOf(slots[currentHour].status) + 1) % 3];
    slots[currentHour].status = next;
    setClockMinutes((m) => m); // 触发重渲染
    startRollback();
    showToast?.(`已切换 ${String(currentHour).padStart(2, '0')}:00 为${next === 'open' ? '营业中' : next === 'exception' ? '异常时段' : '休摊'}`);
  };

  return (
    <div className="fixed inset-0 z-50 hidden:flex items-center justify-center bg-obs-ink/55 backdrop-blur-[2px] px-3" style={{ display: 'flex' }} onClick={(e) => { if (e.target === e.currentTarget) { clearRollback(); onClose(); } }}>
      <div className="obs-modal-card w-full max-w-[366px] rounded-sm bg-obs-bg border border-obs-border shadow-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-obs-border flex items-center justify-between bg-obs-ink text-white">
          <div>
            <span className="font-customer-mono text-[9px] font-bold tracking-widest text-white/60 uppercase block">TIME FLOW · WATCH DIAL</span>
            <h3 className="text-[13.5px] font-bold tracking-tight">{monthData.month}月{day}日 · {info.weekLabel} 时段流转</h3>
          </div>
          <div className="flex items-center gap-2">
            {rollbackLeft > 0 && (
              <span className="px-1.5 py-0.5 rounded-sm bg-white/15 font-customer-mono text-[9.5px] text-amber-300 tabular-nums">{rollbackLeft}s 后回滚</span>
            )}
            <button type="button" onClick={() => { clearRollback(); onClose(); }} className="w-7 h-7 rounded-sm border border-white/20 bg-white/10 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 cursor-pointer">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
          </div>
        </div>

        <div className="p-3.5 grid grid-cols-[152px_minmax(0,1fr)] gap-3 items-stretch">
          <div className="flex flex-col items-center justify-between gap-2">
            <div
              ref={dialWrapRef}
              className="relative w-[152px] h-[152px] select-none touch-none cursor-grab active:cursor-grabbing my-auto"
              onMouseDown={(e) => { isDragging.current = true; lastDragDeg.current = null; updateFromPointer(e.clientX, e.clientY); }}
              onTouchStart={(e) => { isDragging.current = true; lastDragDeg.current = null; if (e.touches[0]) updateFromPointer(e.touches[0].clientX, e.touches[0].clientY); }}
            >
              <svg viewBox="-4 -4 188 188" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="wallClockRimGrad" x1="15%" y1="10%" x2="85%" y2="90%">
                    <stop offset="0%" stopColor="#27272A" /><stop offset="45%" stopColor="#0F131A" /><stop offset="100%" stopColor="#090A0D" />
                  </linearGradient>
                  <radialGradient id="watchFaceGrad" cx="45%" cy="38%" r="65%">
                    <stop offset="0%" stopColor="#FFFFFF" /><stop offset="78%" stopColor="#FAFAFA" /><stop offset="100%" stopColor="#EDEDEF" />
                  </radialGradient>
                </defs>
                <circle cx="90" cy="90" r="88" fill="url(#wallClockRimGrad)" />
                <circle cx="90" cy="90" r="83" fill="url(#watchFaceGrad)" />
                {/* 当前时段扇形（雷达窗） */}
                {(() => {
                  const seg = segments.find((s) => currentHour >= s.startHour && currentHour < s.endHour);
                  if (!seg) return null;
                  const startDeg = (seg.startHour % 12) * 30;
                  const sweepDeg = Math.min((seg.endHour - seg.startHour) * 30, 359);
                  const endDeg = startDeg + sweepDeg;
                  const rO = 80.5;
                  const pS = polarToXY(90, 90, rO, startDeg);
                  const pE = polarToXY(90, 90, rO, endDeg);
                  const largeArc = sweepDeg > 180 ? 1 : 0;
                  const stroke = seg.status === 'open' ? '#10B981' : seg.status === 'exception' ? '#F59E0B' : '#64748B';
                  return (
                    <g>
                      <path d={`M 90 90 L ${pS.x.toFixed(1)} ${pS.y.toFixed(1)} A ${rO} ${rO} 0 ${largeArc} 1 ${pE.x.toFixed(1)} ${pE.y.toFixed(1)} Z`} fill={stroke} fillOpacity="0.14" />
                      <path d={`M ${pS.x.toFixed(1)} ${pS.y.toFixed(1)} A ${rO} ${rO} 0 ${largeArc} 1 ${pE.x.toFixed(1)} ${pE.y.toFixed(1)}`} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
                    </g>
                  );
                })()}
                {/* 刻度与数字 */}
                {Array.from({ length: 60 }, (_, m) => {
                  const p = polarToXY(90, 90, 76, m * 6);
                  return <circle key={m} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={m % 5 === 0 ? '1.85' : '1.05'} fill="#18181B" />;
                })}
                {Array.from({ length: 12 }, (_, i) => {
                  const h = i + 1;
                  const lp = polarToXY(90, 90, 58, h * 30);
                  return <text key={h} x={lp.x.toFixed(1)} y={(lp.y + 6.5).toFixed(1)} textAnchor="middle" fontSize="19" fontWeight="300" fill="#18181B">{h}</text>;
                })}
                <text x="90" y="114" textAnchor="middle" fontSize="6.8" fontWeight="500" letterSpacing="1.4" fill="#334155">QUARTZ</text>
                <text x="90" y="123" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#64748B">{currentHour >= 12 ? 'PM' : 'AM'}</text>
                <g transform={`rotate(${hourDeg.toFixed(1)} 90 90)`}><rect x="87.6" y="46" width="4.8" height="58" rx="2.2" fill="#18181B" /></g>
                <g transform={`rotate(${minDeg.toFixed(1)} 90 90)`}>
                  <rect x="88.3" y="25" width="3.4" height="81" rx="1.7" fill="#18181B" />
                  <circle cx="90" cy="27" r="2.8" fill="#18181B" stroke="#FFFFFF" strokeWidth="0.9" />
                </g>
                <line x1="90" y1="68" x2="90" y2="152" stroke="#18181B" strokeWidth="1" strokeLinecap="round" />
                <circle cx="90" cy="90" r="3" fill="#D4AF37" stroke="#18181B" strokeWidth="0.8" />
              </svg>
            </div>
            <div className="w-full flex items-center justify-between gap-1">
              <button type="button" onClick={() => { setClockMinutes((m) => ((m - 60) % 1440 + 1440) % 1440); startRollback(); }} className="px-2 py-1 rounded-sm border border-obs-border bg-obs-surface text-[10px] font-customer-mono font-bold text-obs-ink hover:border-obs-ink cursor-pointer">-1h</button>
              <button type="button" onClick={() => { clearRollback(); const n = new Date(); setClockMinutes(n.getHours() * 60 + (n.getMinutes() >= 30 ? 30 : 0)); showToast?.('已回到当前时段'); }} className="px-2 py-1 rounded-sm border border-obs-border bg-obs-bg text-[10px] font-semibold text-obs-muted hover:text-obs-ink hover:border-obs-ink cursor-pointer">回当前</button>
              <button type="button" onClick={() => { setClockMinutes((m) => (m + 60) % 1440); startRollback(); }} className="px-2 py-1 rounded-sm border border-obs-border bg-obs-surface text-[10px] font-customer-mono font-bold text-obs-ink hover:border-obs-ink cursor-pointer">+1h</button>
            </div>
          </div>

          <div className="flex flex-col gap-2 min-w-0">
            <div className="rounded-sm border border-obs-border bg-obs-surface px-2.5 py-2 flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-display text-[20px] font-bold text-obs-ink leading-none tabular-nums">{String(currentHour).padStart(2, '0')}:{String(mins).padStart(2, '0')}</span>
                <span className="font-customer-mono text-[9.5px] font-semibold text-obs-muted tabular-nums">{String(currentHour).padStart(2, '0')}:00-{String((currentHour + 1) % 24).padStart(2, '0')}:00</span>
              </div>
              <div className="pt-1.5 border-t border-obs-border/80 flex items-center justify-between gap-1">
                <button type="button" onClick={cycleStatus} className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10.5px] font-bold cursor-pointer ${statusPill.cls}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
                  <span>{statusPill.label}</span>
                </button>
                <span className="font-customer-mono text-[9px] text-obs-muted">点击切换</span>
              </div>
            </div>
            <div className="rounded-sm border border-obs-border bg-obs-surface/50 p-2.5 flex flex-col gap-2 flex-1 min-h-0">
              <div className="flex items-center justify-between border-b border-obs-border/70 pb-1.5">
                <span className="font-display text-[10.5px] font-bold text-obs-ink tracking-tight">分段时段树</span>
                <span className="text-[9.5px] font-medium text-obs-muted">点击吸附</span>
              </div>
              <div className="relative pl-4 space-y-1.5 max-h-[136px] overflow-y-auto">
                {segments.map((seg) => {
                  const isActive = currentHour >= seg.startHour && currentHour < seg.endHour;
                  const st = seg.status;
                  const btnCls = isActive
                    ? 'bg-obs-ink text-white border-obs-ink shadow-sm'
                    : st === 'exception' ? 'bg-amber-50 text-obs-ink border-amber-200 hover:border-amber-400'
                      : st === 'open' ? 'bg-obs-bg text-obs-ink border-emerald-200 hover:border-emerald-500'
                        : 'bg-obs-surface text-obs-muted border-obs-border/80 hover:border-obs-ink hover:text-obs-ink';
                  const badgeCls = isActive
                    ? st === 'open' ? 'bg-emerald-500/25 text-emerald-300' : st === 'exception' ? 'bg-amber-500/25 text-amber-300' : 'bg-white/15 text-white/85'
                    : st === 'open' ? 'bg-emerald-50 text-obs-green' : st === 'exception' ? 'bg-amber-100 text-amber-800' : 'bg-obs-chip text-obs-muted';
                  const dotCls = st === 'open' ? 'bg-obs-green' : st === 'exception' ? 'bg-obs-amber' : 'bg-obs-muted';
                  const stLabel = st === 'open' ? '营业' : st === 'exception' ? '异常' : '休摊';
                  return (
                    <div key={seg.startHour} className="relative flex items-center">
                      <span className={`absolute -left-[13px] top-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${dotCls} ${isActive && st === 'open' ? 'obs-live-dot' : ''} ${isActive ? 'ring-2 ring-obs-ink/20' : ''}`} />
                      <button
                        type="button"
                        onClick={() => { setClockMinutes(seg.startHour * 60); startRollback(); showToast?.(`已吸附至 ${String(seg.startHour).padStart(2, '0')}:00 ${stLabel === '营业' ? '营业中' : stLabel === '异常' ? '异常时段' : '休摊'}`); }}
                        className={`w-full px-2 py-1.5 rounded-sm border text-left flex items-center justify-between gap-1.5 transition-all cursor-pointer ${btnCls}`}
                      >
                        <span className="font-display text-[11px] font-bold tracking-tight tabular-nums leading-none">{String(seg.startHour).padStart(2, '0')}:00–{String(seg.endHour).padStart(2, '0')}:00</span>
                        <span className={`px-1.5 py-0.5 rounded-sm text-[9px] font-bold tracking-wide leading-none shrink-0 ${badgeCls}`}>{stLabel}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="px-3.5 pb-3.5 pt-0">
          <div className={`rounded-sm border border-obs-border border-l-[3px] ${slot.status === 'open' ? 'border-l-obs-green' : slot.status === 'exception' ? 'border-l-obs-amber' : 'border-l-obs-muted'} bg-obs-surface/75 px-3 py-2.5 flex flex-col gap-1.5 transition-colors`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Store className="w-3 h-3 text-obs-muted" aria-hidden />
                <span className="font-display text-[10px] font-bold tracking-wider text-obs-muted uppercase">商家时段说明</span>
              </div>
              <span className="px-1.5 py-0.5 rounded-sm bg-obs-bg border border-obs-border text-[9.5px] font-semibold text-obs-muted tabular-nums">{String(currentHour).padStart(2, '0')}:00–{String((currentHour + 1) % 24).padStart(2, '0')}:00</span>
            </div>
            <p className="text-[12px] font-medium text-obs-ink leading-relaxed">{slot.note}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============ 出摊排期日历（主组件） ============ */
interface TruckScheduleCalendarProps {
  truckId: string;
  /** 骨架屏开关（切换餐车过渡时显示） */
  loading?: boolean;
  showToast?: (msg: string) => void;
}

export const TruckScheduleCalendar: React.FC<TruckScheduleCalendarProps> = ({ truckId, loading, showToast }) => {
  const schedule = useMemo(() => getTruckSchedule(truckId), [truckId]);
  const [monthIdx, setMonthIdx] = useState(1);
  const [activeDay, setActiveDay] = useState(() => new Date().getDate());
  const [clockOpen, setClockOpen] = useState(false);

  /* 按车隔离：切车重置到当月/当天（月数据不足 12 月时夹取） */
  useEffect(() => {
    const now = new Date();
    const idx = schedule.findIndex((m) => m.year === now.getFullYear() && m.month === now.getMonth() + 1);
    setMonthIdx(idx >= 0 ? idx : Math.min(1, schedule.length - 1));
    setActiveDay(now.getDate());
  }, [truckId, schedule]);

  if (loading) {
    return (
      <section className="px-4 py-4 space-y-2.5 obs-live-section">
        <div className="flex justify-between items-center">
          <div className="w-28 h-4 rounded-sm obs-skeleton" />
          <div className="w-20 h-6 rounded-sm obs-skeleton" />
        </div>
        <div className="h-56 rounded-sm obs-skeleton" />
      </section>
    );
  }

  const safeIdx = Math.min(monthIdx, schedule.length - 1);
  const mData = schedule[safeIdx];
  const info = getDayInfo(mData, Math.min(activeDay, mData.days));

  return (
    <section className="obs-enter obs-delay-3 obs-live-section px-4 py-4 border-t border-obs-border flex flex-col gap-2.5">
      <div className="flex items-end justify-between gap-2">
        <div className="flex items-center gap-2 mt-0.5">
          <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">出摊排期日历</h2>
          <span className="px-1.5 py-0.5 rounded-sm bg-emerald-50 border border-emerald-200/80 font-customer-mono text-[9.5px] font-bold text-obs-green tabular-nums">出摊 {mData.days - mData.restDays.length} 天</span>
        </div>
        <div className="inline-flex items-center rounded-sm border border-obs-border bg-obs-bg overflow-hidden">
          <button type="button" aria-label="上个月" onClick={() => { setMonthIdx((safeIdx - 1 + schedule.length) % schedule.length); setActiveDay(1); }} className="w-6 h-6 flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-surface transition-colors cursor-pointer">
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden />
          </button>
          <span className="font-display text-[11px] font-bold text-obs-ink px-2 tabular-nums border-x border-obs-border">{mData.year}.{String(mData.month).padStart(2, '0')}</span>
          <button type="button" aria-label="下个月" onClick={() => { setMonthIdx((safeIdx + 1) % schedule.length); setActiveDay(1); }} className="w-6 h-6 flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-surface transition-colors cursor-pointer">
            <ChevronRight className="w-3.5 h-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <div className="rounded-sm border border-obs-border bg-obs-bg overflow-hidden">
        <div className="grid grid-cols-7 bg-obs-ink text-white">
          {WEEK_NAMES.map((w, i) => (
            <div key={w} className={`py-1.5 text-center text-[10px] font-bold ${i >= 5 ? 'text-amber-300' : 'text-white/80'}`}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-px bg-obs-border" role="grid" aria-label="每月出摊日期表">
          {(() => {
            const leadEmpty = mData.firstWeekday - 1;
            const totalCells = Math.ceil((leadEmpty + mData.days) / 7) * 7;
            const cells: React.ReactNode[] = [];
            for (let i = 0; i < totalCells; i++) {
              const d = i - leadEmpty + 1;
              if (d < 1 || d > mData.days) {
                cells.push(<div key={`e${i}`} className="bg-obs-surface/45 min-h-[46px]" />);
                continue;
              }
              const dInfo = getDayInfo(mData, d);
              const selected = d === activeDay;
              const hasNote = Boolean(mData.notes[d]);
              const topDotCls = dInfo.type === 'rest' ? (selected ? 'bg-white/40' : 'bg-obs-border')
                : dInfo.type === 'extended' ? (selected ? 'bg-amber-300' : 'bg-obs-amber')
                  : (selected ? 'bg-emerald-300' : 'bg-obs-green');
              const subLabel = dInfo.type === 'rest'
                ? <span className={`text-[9px] font-semibold leading-none ${selected ? 'text-white/75' : 'text-obs-muted'}`}>休摊</span>
                : dInfo.type === 'extended'
                  ? <span className={`text-[9px] font-bold leading-none tabular-nums ${selected ? 'text-amber-300' : 'text-amber-800'}`}>夜23:30</span>
                  : <span className={`text-[9px] font-semibold leading-none tabular-nums ${selected ? 'text-emerald-300' : 'text-obs-green'}`}>10:30</span>;
              const accent = dInfo.type === 'extended' ? 'border-b-obs-amber' : dInfo.type === 'rest' ? 'border-b-obs-muted' : 'border-b-obs-green';
              const cellCls = selected
                ? `bg-obs-ink text-white border-b-2 ${accent}`
                : dInfo.type === 'rest' ? 'bg-obs-surface text-obs-muted hover:bg-obs-chip'
                  : dInfo.type === 'extended' ? 'bg-amber-50 text-obs-ink hover:bg-amber-100/70'
                    : 'bg-obs-bg text-obs-ink hover:bg-obs-surface';
              cells.push(
                <button key={d} type="button" data-day={d} aria-pressed={selected} onClick={() => setActiveDay(d)} className={`${cellCls} min-h-[46px] py-1.5 px-1 flex flex-col items-center justify-between transition-colors cursor-pointer`}>
                  <div className="w-full flex items-center justify-between px-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${topDotCls}`} />
                    <span className="text-[12px] font-bold leading-none tabular-nums">{d}</span>
                    <span className="w-1.5 flex justify-end">{hasNote && <span className={`w-1 h-1 rounded-full ${selected ? 'bg-white' : 'bg-obs-ink/60'}`} title="含特别备注" />}</span>
                  </div>
                  {subLabel}
                </button>
              );
            }
            return cells;
          })()}
        </div>

        {/* 选中日期详情 */}
        <div className="bg-obs-bg border-t-2 border-obs-ink flex flex-col">
          <div className="px-3 py-2.5 bg-obs-surface/85 border-b border-obs-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[13.5px] font-bold text-obs-ink tabular-nums tracking-tight">{mData.month}月{Math.min(activeDay, mData.days)}日 · {info.weekLabel}</span>
              <span className={info.badgeClass}>{info.badge}</span>
            </div>
            <button type="button" onClick={() => setClockOpen(true)} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-obs-ink text-white text-[10.5px] font-bold hover:bg-obs-ink/85 shrink-0 cursor-pointer">
              <Clock className="w-3 h-3" aria-hidden />
              <span className="tabular-nums">{info.time}</span>
              <span className="text-white/60 text-[9px] font-normal ml-0.5">流转</span>
            </button>
          </div>
          <div className={`px-3 py-2.5 ${info.noteBorder.replace('px-3 py-2.5 ', '')} flex items-start gap-2`}>
            <span className="px-1.5 py-0.5 rounded-sm bg-obs-surface border border-obs-border font-customer-mono text-[9.5px] font-bold text-obs-muted shrink-0">备注</span>
            <p className="text-[11.5px] text-obs-ink leading-snug">{info.note}</p>
          </div>
          <div className="px-3 py-1.5 bg-obs-surface/60 border-t border-obs-border flex items-center justify-between text-[9.5px] text-obs-muted">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-obs-green" />正常出摊</span>
              <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-obs-amber" />延长夜宵</span>
              <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-obs-muted" />休摊</span>
            </div>
            <span className="font-customer-mono text-[9px]">点击日期切换</span>
          </div>
        </div>
      </div>

      <ClockFlowModal
        open={clockOpen}
        onClose={() => setClockOpen(false)}
        truckId={truckId}
        monthData={mData}
        day={Math.min(activeDay, mData.days)}
        showToast={showToast}
      />
    </section>
  );
};
