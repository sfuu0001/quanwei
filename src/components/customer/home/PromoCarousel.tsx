import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Ticket, UtensilsCrossed, Truck } from 'lucide-react';
import { getTruckPromotions, claimedPromoIdsByTruck, type PromoAccent, type TruckPromo } from '../../../data/truckPromotions';

/* 主题色映射（对齐设计稿 obs-amber / obs-green / obs-ink） */
const ACCENT: Record<PromoAccent, { border: string; iconBox: string; iconColor: string; amount: string }> = {
  amber: { border: 'border-l-[#B45309]', iconBox: 'bg-amber-50 border border-amber-200/80', iconColor: 'text-[#B45309]', amount: 'text-[#B45309]' },
  green: { border: 'border-l-[#15803D]', iconBox: 'bg-emerald-50 border border-emerald-200/80', iconColor: 'text-[#15803D]', amount: 'text-[#15803D]' },
  ink: { border: 'border-l-[#0F131A]', iconBox: 'bg-[#F7F8FA] border border-[#E5E7EB]', iconColor: 'text-[#0F131A]', amount: 'text-[#0F131A]' }
};

/* lucide 图标映射（替代设计稿 Material Symbols 连字——线上图标字体子集不含新连字） */
const PROMO_ICONS: Record<string, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>> = {
  confirmation_number: Ticket,
  lunch_dining: UtensilsCrossed,
  local_shipping: Truck
};

interface PromoCarouselProps {
  truckId: string;
  showToast?: (msg: string) => void;
}

/**
 * 优惠信息轮播 —— 数据按餐车隔离（truckId）。
 * 已领状态存 claimedPromoIdsByTruck[truckId]，切车互不影响。
 */
export const PromoCarousel: React.FC<PromoCarouselProps> = ({ truckId, showToast }) => {
  const bundle = useMemo(() => getTruckPromotions(truckId), [truckId]);
  const promos = bundle.promos;
  const total = promos.length;

  /* 已领状态按餐车隔离 */
  const claimedSet = useMemo(() => {
    if (!claimedPromoIdsByTruck[truckId]) claimedPromoIdsByTruck[truckId] = new Set<string>();
    return claimedPromoIdsByTruck[truckId];
  }, [truckId]);
  const [claimTick, setClaimTick] = useState(0);

  const [current, setCurrent] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const goTo = (idx: number) => setCurrent(((idx % total) + total) % total);

  const stopAuto = () => { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; } };
  const startAuto = () => {
    stopAuto();
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    timerRef.current = setInterval(() => setCurrent((c) => (c + 1) % total), 3600);
  };
  useEffect(() => { startAuto(); return stopAuto; }, [total]);

  const claim = (p: TruckPromo) => {
    if (claimedSet.has(p.id)) { showToast?.('该优惠已在卡包中，结算自动抵扣'); return; }
    claimedSet.add(p.id);
    setClaimTick((t) => t + 1);
    showToast?.(`已领取：${p.title} ${p.amount}`);
  };
  const claimAll = () => {
    let newly = 0;
    promos.forEach((p, idx) => {
      if (!claimedSet.has(p.id)) {
        newly++;
        setTimeout(() => { claimedSet.add(p.id); setClaimTick((t) => t + 1); }, idx * 70);
      }
    });
    showToast?.(newly > 0 ? `已为您一键领取全部 ${total} 项优惠` : '全部优惠已在卡包中');
  };

  const claimedCount = promos.filter((p) => claimedSet.has(p.id)).length;
  const allClaimed = claimedCount === total;

  return (
    <section className="px-4 py-4 flex flex-col gap-2.5 obs-enter obs-delay-2 obs-live-section">
      <div className="flex items-end justify-between gap-2">
        <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">优惠信息</h2>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-sm border border-obs-border bg-obs-surface overflow-hidden">
            <button type="button" aria-label="上一张优惠" onClick={() => { goTo(current - 1); startAuto(); }} className="w-6 h-6 flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-bg transition-colors cursor-pointer">
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden />
            </button>
            <span className="font-customer-mono text-[10px] font-bold text-obs-ink px-1.5 tabular-nums border-x border-obs-border">{String(current + 1).padStart(2, '0')}/{String(total).padStart(2, '0')}</span>
            <button type="button" aria-label="下一张优惠" onClick={() => { goTo(current + 1); startAuto(); }} className="w-6 h-6 flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-bg transition-colors cursor-pointer">
              <ChevronRight className="w-3.5 h-3.5" aria-hidden />
            </button>
          </div>
          <button
            type="button"
            onClick={claimAll}
            className={`px-2 py-1 rounded-sm text-[11px] font-semibold cursor-pointer ${allClaimed ? 'bg-obs-chip border border-obs-border text-obs-muted' : 'bg-obs-surface border border-obs-border text-obs-ink hover:border-obs-ink hover:bg-obs-bg'}`}
          >
            {allClaimed ? '已全部领取' : '一键全领'}
          </button>
        </div>
      </div>

      <div
        className="rounded-sm border border-obs-border bg-obs-bg overflow-hidden"
        onMouseEnter={stopAuto}
        onMouseLeave={startAuto}
        onTouchStart={stopAuto}
        onTouchEnd={startAuto}
      >
        <div className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ transform: `translateX(-${current * 100}%)` }}>
          {promos.map((p) => {
            const a = ACCENT[p.accent];
            const isClaimed = claimedSet.has(p.id);
            const Icon = PROMO_ICONS[p.icon] || Ticket;
            return (
              <div key={p.id} className={`w-full shrink-0 p-3.5 border-l-[3px] ${a.border} flex flex-col gap-3`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 ${a.iconBox}`}>
                      <Icon className={`w-4 h-4 ${a.iconColor}`} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded-sm ${p.accent === 'green' ? 'bg-emerald-50 text-obs-green' : p.accent === 'amber' ? 'bg-amber-100 text-obs-amber' : 'bg-obs-chip text-obs-ink'} text-[9.5px] font-bold`}>{p.kind}</span>
                        <span className="font-customer-mono text-[10px] text-obs-muted">{p.scope}</span>
                      </div>
                      <h3 className="text-[14.5px] font-bold text-obs-ink leading-tight mt-0.5 truncate">{p.title}</h3>
                    </div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <span className={`font-display text-[22px] font-bold leading-none block ${a.amount}`}>{p.amount}</span>
                    <span className="text-[10px] text-obs-muted block mt-0.5">{p.amountLabel}</span>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-dashed border-obs-border flex items-center justify-between gap-2">
                  <span className="text-[11px] text-obs-muted tabular-nums">{p.footnote}</span>
                  <button
                    type="button"
                    onClick={() => claim(p)}
                    className={`px-3 py-1.5 rounded-sm text-[11.5px] font-bold whitespace-nowrap cursor-pointer obs-pop ${isClaimed ? 'bg-obs-chip text-obs-muted' : 'bg-obs-ink text-white hover:bg-obs-ink/85'}`}
                  >
                    {isClaimed ? '已领取' : p.cta}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-obs-surface border-t border-obs-border px-3 py-2 flex items-center justify-between text-[11px] text-obs-muted tabular-nums">
          <span>已领 <strong key={claimTick} className="inline-block text-obs-ink obs-pop">{claimedCount}</strong> / {total} 项</span>
          <div className="flex items-center gap-1.5" role="tablist" aria-label="优惠轮播指示">
            {promos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-label={`第${i + 1}张优惠`}
                onClick={() => { goTo(i); startAuto(); }}
                className={`h-1.5 rounded-sm transition-all duration-300 cursor-pointer ${i === current ? 'w-4 bg-obs-ink' : 'w-1.5 bg-obs-border hover:bg-obs-muted'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
