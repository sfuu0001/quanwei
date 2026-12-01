import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { GEAR_STEPS, MemberState, TxFilter, TxType } from '../../types/member';
import { SpinnerIcon } from '../LoadingPrimitives';

interface FinanceSubpageProps {
  state: MemberState;
  onChangeTopupAmount: (amt: number) => void;
  onConfirmTopup: (amt: number) => Promise<void>;
  onChangeTxFilter: (filter: TxFilter) => void;
}

const TX_STYLE_MAP: Record<TxType, { amountCls: string; badgeCls: string; icon: string }> = {
  充值: { amountCls: 'text-verified-green', badgeCls: 'bg-verified-green-bg text-verified-green', icon: 'arrow_downward' },
  赠送: { amountCls: 'text-amber-700', badgeCls: 'bg-amber-500/12 text-amber-700', icon: 'redeem' },
  消费: { amountCls: 'text-error-toast', badgeCls: 'bg-error-toast/10 text-error-toast', icon: 'arrow_upward' },
  退款: { amountCls: 'text-sky-700', badgeCls: 'bg-sky-500/12 text-sky-700', icon: 'replay' },
};

export const FinanceSubpage: React.FC<FinanceSubpageProps> = ({
  state,
  onChangeTopupAmount,
  onConfirmTopup,
  onChangeTxFilter,
}) => {
  const { getRootProps, getText } = useUiComponent('financeSubpage');
  const [submitting, setSubmitting] = useState(false);
  const [displayedBalance, setDisplayedBalance] = useState(state.balance);
  const [balancePopKey, setBalancePopKey] = useState(0);
  const [gearPopKey, setGearPopKey] = useState(0);
  const [highlightTxIds, setHighlightTxIds] = useState<string[]>([]);
  const prevBalanceRef = useRef(state.balance);
  const displayedBalanceRef = useRef(state.balance);
  const prevTopupRef = useRef(state.topupAmount);
  const knownTxIdsRef = useRef<Set<string>>(new Set(state.transactions.map((t) => t.id)));
  const trackRef = useRef<HTMLDivElement | null>(null);
  const teethRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const dragRef = useRef({ active: false, startX: 0, startLeft: 0, dragged: false });

  useEffect(() => {
    const startVal = displayedBalanceRef.current;
    const endVal = state.balance;
    if (prevBalanceRef.current !== endVal) {
      prevBalanceRef.current = endVal;
      setBalancePopKey((k) => k + 1);
    }
    if (Math.abs(startVal - endVal) < 0.005) {
      displayedBalanceRef.current = endVal;
      setDisplayedBalance(endVal);
      return;
    }
    const duration = 380;
    const startTime = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (endVal - startVal) * eased;
      displayedBalanceRef.current = next;
      setDisplayedBalance(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        displayedBalanceRef.current = endVal;
        setDisplayedBalance(endVal);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [state.balance]);

  useEffect(() => {
    const incoming: string[] = [];
    for (const tx of state.transactions) {
      if (!knownTxIdsRef.current.has(tx.id)) {
        knownTxIdsRef.current.add(tx.id);
        incoming.push(tx.id);
      }
    }
    if (incoming.length === 0) return;
    setHighlightTxIds((prev) => Array.from(new Set([...prev, ...incoming])));
    const timer = window.setTimeout(() => {
      setHighlightTxIds((prev) => prev.filter((id) => !incoming.includes(id)));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [state.transactions]);

  useEffect(() => {
    if (prevTopupRef.current !== state.topupAmount) {
      prevTopupRef.current = state.topupAmount;
      setGearPopKey((k) => k + 1);
    }
  }, [state.topupAmount]);

  const filteredTx =
    state.txFilter === '全部'
      ? state.transactions
      : state.transactions.filter((tx) => tx.type === state.txFilter);

  const scrollToGear = (amt: number, smooth: boolean) => {
    const track = trackRef.current;
    const target = teethRefs.current[amt];
    if (!track || !target) return;
    const left = target.offsetLeft - track.clientWidth / 2 + target.offsetWidth / 2;
    track.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
    onChangeTopupAmount(amt);
  };

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const track = trackRef.current;
      const target = teethRefs.current[state.topupAmount];
      if (!track || !target) return;
      const left = target.offsetLeft - track.clientWidth / 2 + target.offsetWidth / 2;
      track.scrollTo({ left, behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const snapNearest = () => {
    const track = trackRef.current;
    if (!track) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    let bestAmt = GEAR_STEPS[0];
    let bestDist = Infinity;
    for (const amt of GEAR_STEPS) {
      const el = teethRefs.current[amt];
      if (!el) continue;
      const tCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(tCenter - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestAmt = amt;
      }
    }
    onChangeTopupAmount(bestAmt);
    return bestAmt;
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (!dragRef.current.active || !trackRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 4) dragRef.current.dragged = true;
      trackRef.current.scrollLeft = dragRef.current.startLeft - dx;
    };
    const handleUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      if (trackRef.current) trackRef.current.classList.remove('cursor-grabbing');
      if (dragRef.current.dragged) {
        const bestAmt = snapNearest();
        if (typeof bestAmt === 'number') {
          scrollToGear(bestAmt, true);
        }
      }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, []);

  const handleDec = () => {
    const idx = GEAR_STEPS.indexOf(state.topupAmount);
    const nextAmt = idx > 0 ? GEAR_STEPS[idx - 1] : Math.max(50, state.topupAmount - 50);
    if (GEAR_STEPS.includes(nextAmt)) scrollToGear(nextAmt, true);
    else onChangeTopupAmount(nextAmt);
  };

  const handleInc = () => {
    const idx = GEAR_STEPS.indexOf(state.topupAmount);
    const nextAmt =
      idx >= 0 && idx < GEAR_STEPS.length - 1
        ? GEAR_STEPS[idx + 1]
        : Math.min(5000, state.topupAmount + 50);
    if (GEAR_STEPS.includes(nextAmt)) scrollToGear(nextAmt, true);
    else onChangeTopupAmount(nextAmt);
  };

  const handleTopupClick = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirmTopup(state.topupAmount);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      <div className="anim-enter bg-obsidian-dark text-light-on-primary obsidian-grid rounded-md p-md flex flex-col gap-xs">
        <div className="flex items-center justify-between">
          <span className="font-body text-mono-xs text-light-on-primary/80 uppercase">
            {getText('balanceLabel', '可用储值余额')}
          </span>
          <span className="font-body text-mono-xs text-live-dot">
            {getText('badgeText', '实时对账')}
          </span>
        </div>
        <div
          key={balancePopKey}
          className={`font-headline text-display-lg-mobile tabular-nums ${
            balancePopKey > 0 ? 'anim-pop-feedback' : ''
          }`}
        >
          ¥{displayedBalance.toFixed(2)}
        </div>
      </div>

      {/* Touch-Snap Gear Wheel Top-Up */}
      <div className="anim-enter anim-delay-1 bg-card border border-line rounded-md p-md flex flex-col gap-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-xs">
            <span className="material-symbols-outlined text-base text-verified-green" aria-hidden="true">
              settings
            </span>
            <span className="text-title-sm text-ink font-semibold">
              {getText('topupTitle', '齿轮递增充值')}
            </span>
            <span className="text-label-sm text-ink-secondary">（滑动吸附）</span>
          </div>
          <div className="flex items-center gap-xs">
            <button
              type="button"
              disabled={submitting}
              aria-label="减少充值金额"
              onClick={handleDec}
              className="pressable trans-state w-9 h-9 rounded-xs bg-surface-subtle border border-line hover:border-obsidian-dark disabled:opacity-50 text-ink flex items-center justify-center text-title-sm cursor-pointer"
            >
              -
            </button>
            <span
              key={gearPopKey}
              className={`min-w-[68px] text-center font-headline text-headline-sm text-ink tabular-nums ${
                gearPopKey > 0 ? 'anim-pop-feedback' : ''
              }`}
            >
              ¥{state.topupAmount}
            </span>
            <button
              type="button"
              disabled={submitting}
              aria-label="增加充值金额"
              onClick={handleInc}
              className="pressable trans-state w-9 h-9 rounded-xs bg-surface-subtle border border-line hover:border-obsidian-dark disabled:opacity-50 text-ink flex items-center justify-center text-title-sm cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        <div className="relative bg-surface-subtle border border-line rounded-sm overflow-hidden">
          {/* Center snap reticle */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 inset-y-0 w-14 border-x border-obsidian-dark bg-card/80 z-10 flex flex-col justify-between items-center py-0.5"
          >
            <span className="w-2 h-1 bg-verified-green block" />
            <span className="w-2 h-1 bg-verified-green block" />
          </div>

          <div
            ref={trackRef}
            role="radiogroup"
            aria-label="充值金额齿轮刻度"
            onScroll={() => snapNearest()}
            onPointerDown={(e) => {
              if (!trackRef.current) return;
              dragRef.current = {
                active: true,
                startX: e.clientX,
                startLeft: trackRef.current.scrollLeft,
                dragged: false,
              };
              trackRef.current.classList.add('cursor-grabbing');
            }}
            className="no-scrollbar relative z-20 flex items-center overflow-x-auto snap-x snap-mandatory select-none cursor-grab py-sm"
          >
            <div className="shrink-0 w-[calc(50%-28px)]" aria-hidden="true" />
            {GEAR_STEPS.map((amt) => {
              const active = state.topupAmount === amt;
              return (
                <button
                  key={amt}
                  ref={(el) => {
                    teethRefs.current[amt] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    if (!dragRef.current.dragged) scrollToGear(amt, true);
                  }}
                  className={`gear-tooth trans-state snap-center shrink-0 w-14 py-xs flex flex-col items-center gap-1 cursor-pointer ${
                    active ? 'text-ink font-bold scale-105' : 'text-ink-secondary opacity-75 hover:opacity-100 hover:text-ink'
                  }`}
                >
                  <span
                    className={`trans-state w-0.5 block ${
                      active ? 'h-3 bg-verified-green' : 'h-1.5 bg-line'
                    }`}
                  />
                  <span className="font-body text-mono-md tabular-nums">¥{amt}</span>
                  <span
                    className={`trans-state w-0.5 block ${
                      active ? 'h-3 bg-verified-green' : 'h-1.5 bg-line'
                    }`}
                  />
                </button>
              );
            })}
            <div className="shrink-0 w-[calc(50%-28px)]" aria-hidden="true" />
          </div>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={handleTopupClick}
          className={`pressable trans-state w-full bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded-xs py-sm text-title-sm font-semibold inline-flex items-center justify-center gap-xs cursor-pointer ${
            submitting ? 'anim-loading' : ''
          }`}
        >
          {submitting && <SpinnerIcon className="text-sm" />}
          <span>{submitting ? '正在结算...' : `确认充值 ¥${state.topupAmount}`}</span>
        </button>
      </div>

      {/* Wallet Transactions */}
      <div className="anim-enter anim-delay-2 bg-card border border-line rounded-md px-md py-xs flex flex-col">
        <div className="py-sm border-b border-line-subtle flex items-center justify-between gap-sm">
          <span className="text-title-sm text-ink font-semibold tabular-nums">
            钱包流水 ({filteredTx.length})
          </span>
          <div className="flex gap-xs">
            {(['全部', '充值', '消费', '退款'] as TxFilter[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChangeTxFilter(t)}
                className={`pressable trans-state px-sm py-xs rounded-xs text-label-sm whitespace-nowrap cursor-pointer ${
                  state.txFilter === t
                    ? 'bg-obsidian-dark text-light-on-primary'
                    : 'bg-surface-subtle text-ink-secondary hover:text-ink'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length > 0 ? (
          filteredTx.map((tx, idx) => {
            const txStyle = TX_STYLE_MAP[tx.type];
            const isHighlighted = highlightTxIds.includes(tx.id);
            return (
              <div
                key={`${state.txFilter}-${tx.id}`}
                data-scroll-reveal="row"
                style={{ animationDelay: `${Math.min(idx * 25, 150)}ms` }}
                className={`anim-row-in ${
                  isHighlighted ? 'anim-tx-highlight' : ''
                } pressable-row -mx-xs px-xs rounded py-sm border-b border-line-subtle last:border-b-0 flex items-center justify-between gap-md`}
              >
                <div className="flex items-center gap-sm min-w-0">
                  <div
                    className={`icon-box w-8 h-8 rounded-xs flex items-center justify-center shrink-0 ${txStyle.badgeCls}`}
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      {txStyle.icon}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-title-sm text-ink truncate">{tx.title}</div>
                    <div className="text-label-sm text-ink-secondary">
                      {tx.time} · {tx.type}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-body text-mono-md font-semibold tabular-nums shrink-0 ${txStyle.amountCls}`}
                >
                  {tx.amount >= 0 ? '+' : '-'}¥{Math.abs(tx.amount).toFixed(2)}
                </span>
              </div>
            );
          })
        ) : (
          <div className="anim-enter py-lg text-center text-body-sm text-ink-secondary">
            该分类暂无流水记录
          </div>
        )}
      </div>
    </div>
  );
};
