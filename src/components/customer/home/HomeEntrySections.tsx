import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bike, Check, Lock, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import './homeEntry.css';
import { PromoCarousel } from './PromoCarousel';
import { TruckScheduleCalendar } from './TruckScheduleCalendar';
import { EntryActivityCard, EntryLocationCard, EntryOrderQueueCard, EntryPosterCard } from './EntryExtraSections';
import { getEntryLayout, orderedVisibleEntrySections, type EntrySectionId } from '../../../utils/entrySectionLayout';
import { subscribeDomainChange } from '../../../utils/realtimeSync';
import { getTruckEntryConfig, deriveStatusFromSchedule } from '../../../utils/truckEntryConfig';
import { getTruckPromotions, isTruckPromoClaimed, claimTruckPromo } from '../../../data/truckPromotions';
import type { Order } from '../../../types';

export interface HomeBusinessStatus {
  isOpen: boolean;
  statusLabel: string;
  closeReason: string;
  reopenTime: string;
  dineInOpen: boolean;
  deliveryOpen: boolean;
  pickupOpen: boolean;
}

/** App 端 DiningMode 原始值（LandingPage 透传用） */
export type HomeDiningModeAlias = 'dine_in' | 'delivery' | 'pickup';

interface HomeEntrySectionsProps {
  truckId: string;
  truckName: string;
  locationName?: string;
  heroImage?: string;
  /** 营业时间文案（如 10:30 - 22:30） */
  openHours?: string;
  /** 卖点短语（竖线分隔展示） */
  sellingPoints?: string[];
  businessStatus: HomeBusinessStatus;
  /* 对齐 App 端 DiningMode 原始值（dine_in/delivery/pickup），内部再映射设计稿 mode key */
  diningMode: 'dine_in' | 'delivery' | 'pickup';
  onDiningModeChange: (m: 'dine_in' | 'delivery' | 'pickup') => void;
  onEnterMenu: () => void;
  /** 切换餐车过渡骨架屏 */
  loading?: boolean;
  showToast?: (msg: string) => void;
  /** 真实订单流（App orders state；队列卡按 truckId 过滤只读展示） */
  orders?: Order[];
}

type ModeKey = 'dinein' | 'delivery' | 'pickup';

const OPEN_MODE_META: Record<ModeKey, { title: string; badge: string; badgeCls: string; sub: string; footLeft: string; icon: string; iconCls: string; cta: string }> = {
  dinein: { title: '堂食', badge: '推荐', badgeCls: 'bg-obs-ink text-white', sub: '扫码下单', footLeft: '即点即做', icon: 'restaurant', iconCls: 'bg-obs-ink text-white', cta: '立即点餐 · 堂食' },
  delivery: { title: '外卖', badge: '热送', badgeCls: 'bg-amber-50 text-obs-amber', sub: '¥35起送', footLeft: '约28分钟', icon: 'delivery_dining', iconCls: 'bg-obs-bg border border-obs-border text-obs-amber', cta: '选择地址 · 外卖' },
  pickup: { title: '自提', badge: '免等', badgeCls: 'bg-emerald-50 text-obs-green', sub: '到店直取', footLeft: '约3分钟', icon: 'shopping_bag', iconCls: 'bg-obs-bg border border-obs-border text-obs-green', cta: '预约取餐 · 自提' }
};

const CLOSED_MODE_META: Record<ModeKey, { badge: string; sub: string; footLeft: string; toast: string }> = {
  dinein: { badge: '已打烊', sub: '停止扫码', footLeft: '明日 10:30', toast: '堂食已打烊 · 明日 10:30 恢复点餐' },
  delivery: { badge: '已停送', sub: '暂停接单', footLeft: '运力已关闭', toast: '外卖已停送 · 当前运力已关闭' },
  pickup: { badge: '已闭店', sub: '暂停预约', footLeft: '明日 10:30', toast: '自提已闭店 · 暂不支持预约取餐' }
};

/** 三栏模式卡（morph 动画 + 快速领券遮罩 + 闭店态） */
const ModeCards: React.FC<{
  truckId: string;
  selected: ModeKey;
  expanded: boolean;
  /** 全店闭店 */
  closed: boolean;
  /** 单渠道是否关闭（商家关某端时变灰不可选，但仍占位以保持 morph 布局） */
  isModeClosed: (m: ModeKey) => boolean;
  onSelect: (m: ModeKey) => void;
  onQuickClaim: (promoIdx: number) => void;
}> = ({ truckId, selected, expanded, closed, isModeClosed, onSelect, onQuickClaim }) => {
  const bundle = useMemo(() => getTruckPromotions(truckId), [truckId]);
  const modes: ModeKey[] = ['dinein', 'delivery', 'pickup'];

  return (
    <div className={`mode-grid ${expanded && !closed ? 'is-expanded' : ''} ${closed ? 'is-locked' : ''}`} role="radiogroup" aria-label="用餐方式">
      {modes.map((m) => {
        const meta = OPEN_MODE_META[m];
        const closedMeta = CLOSED_MODE_META[m];
        const isActive = m === selected;
        /* 单渠道关闭：全店闭店 or 该渠道被商家关闭 → 变灰不可选（保留占位） */
        const cardClosed = closed || isModeClosed(m);
        const isExpandedCard = isActive && expanded && !cardClosed;
        const isSqueezed = expanded && !cardClosed && !isActive;
        const posCls = isSqueezed ? (modes.indexOf(m) === 2 ? 'pos-b' : 'pos-a') : '';
        const quickIdx = bundle.quickClaimByMode[m] || [];
        const cardCls = cardClosed
          ? 'mode-card is-closed rounded-sm p-2.5 flex items-stretch justify-between text-left text-obs-muted'
          : isExpandedCard
            ? 'mode-card is-expanded cursor-pointer rounded-sm border-2 border-obs-ink bg-obs-bg text-obs-ink p-2.5 flex items-stretch justify-between text-left shadow-[0_4px_12px_-2px_rgba(15,19,26,0.10)]'
            : isSqueezed
              ? 'mode-card is-squeezed cursor-pointer rounded-sm border border-obs-border bg-obs-surface/70 text-obs-ink p-2.5 flex items-stretch justify-between text-left hover:bg-obs-bg hover:border-obs-ink/40'
              : 'mode-card cursor-pointer rounded-sm border border-obs-border bg-obs-surface/70 text-obs-ink p-2.5 flex items-stretch justify-between text-left hover:bg-obs-bg hover:border-obs-ink/40';

        return (
          <div
            key={m}
            data-mode={m}
            role="radio"
            aria-checked={isActive}
            tabIndex={0}
            onClick={() => onSelect(m)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(m); } }}
            className={cardCls}
          >
            <div className="mode-main-col flex-1 min-w-0 flex flex-col justify-between gap-2">
              <div className="w-full flex items-center justify-between">
                <div className={`mode-icon-box w-8 h-8 rounded-sm flex items-center justify-center shrink-0 ${cardClosed ? 'bg-obs-chip border border-obs-border text-obs-muted' : isActive ? 'bg-obs-ink text-white' : meta.iconCls}`}>
                  {(() => {
                    const Icon = m === 'dinein' ? UtensilsCrossed : m === 'delivery' ? Bike : ShoppingBag;
                    return <Icon className={`w-4 h-4 ${cardClosed ? 'text-obs-muted' : 'text-current'}`} aria-hidden />;
                  })()}
                </div>
                <span className={`mode-radio w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${cardClosed ? 'bg-obs-chip border border-obs-border' : isActive ? 'bg-obs-green obs-pop' : 'border border-obs-border bg-obs-bg'}`}>
                  {cardClosed ? (
                    <Lock className="w-2.5 h-2.5 text-obs-muted" aria-hidden />
                  ) : isActive ? (
                    <Check className="w-2.5 h-2.5 text-white font-bold" aria-hidden />
                  ) : (
                    <Check className="w-2.5 h-2.5 text-transparent" aria-hidden />
                  )}
                </span>
              </div>
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="mode-title-text text-[15px] font-bold leading-tight">{meta.title}</span>
                  <span className={`mode-badge px-1 py-0.5 rounded-sm text-[9px] font-semibold leading-none ${cardClosed ? 'bg-obs-chip text-obs-muted' : isActive ? 'bg-obs-ink text-white' : meta.badgeCls}`}>{cardClosed ? closedMeta.badge : meta.badge}</span>
                </div>
                <span className="mode-sub text-[10.5px] text-obs-muted block mt-1 tabular-nums whitespace-nowrap">{cardClosed ? closedMeta.sub : meta.sub}</span>
              </div>
              <div className="mode-foot pt-1.5 border-t border-obs-border/80 flex items-center justify-between text-[9.5px] text-obs-muted tabular-nums">
                <span>{cardClosed ? closedMeta.footLeft : meta.footLeft}</span>
                <span className={`mode-state font-customer-mono text-[9px] font-semibold ${cardClosed ? 'text-obs-muted' : isActive ? 'text-obs-green obs-pop' : 'text-transparent'}`}>{cardClosed ? '不可点' : '已选'}</span>
              </div>
            </div>

            {/* 快速领券遮罩（仅展开卡显示，数据按餐车隔离；渠道关闭时不展示） */}
            {!cardClosed && (
              <div className="mode-coupon-mask flex flex-col justify-between gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-customer-mono text-[9px] font-bold text-obs-amber uppercase tracking-wider whitespace-nowrap">{meta.title}可用券</span>
                  <span className="text-[9px] font-semibold text-obs-muted tabular-nums whitespace-nowrap">{quickIdx.length}张</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {quickIdx.map((idx) => {
                    const p = bundle.promos[idx];
                    if (!p) return null;
                    const isClaimed = isTruckPromoClaimed(truckId, p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onQuickClaim(idx); }}
                        className={`w-full px-1.5 py-1 rounded-sm border text-left flex items-center justify-between gap-1 cursor-pointer obs-btn-press ${isClaimed ? 'bg-obs-chip border-obs-border opacity-70' : p.accent === 'amber' ? 'bg-amber-50 border-amber-200/90 hover:border-obs-amber' : p.accent === 'green' ? 'bg-emerald-50 border-emerald-200/90 hover:border-obs-green' : 'bg-obs-surface border-obs-border hover:border-obs-ink'}`}
                      >
                        <span className="text-[10px] font-bold text-obs-ink truncate">{p.kind}</span>
                        <span className={`font-display text-[11px] font-bold tabular-nums shrink-0 ${p.accent === 'green' ? 'text-obs-green' : 'text-obs-amber'}`}>{p.amount}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[9px] text-obs-muted whitespace-nowrap">点击即领 · 自动抵扣</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const HomeEntrySections: React.FC<HomeEntrySectionsProps> = ({
  truckId, truckName, locationName, heroImage, openHours, sellingPoints,
  businessStatus, diningMode, onDiningModeChange, onEnterMenu, loading, showToast, orders = []
}) => {
  /* 线上 DiningMode('dine_in'|'delivery'|'pickup') ↔ 设计稿 mode key 映射 */
  const toModeKey = (m: 'dine_in' | 'delivery' | 'pickup'): ModeKey => (m === 'dine_in' ? 'dinein' : m);
  const fromModeKey = (m: ModeKey): 'dine_in' | 'delivery' | 'pickup' => (m === 'dinein' ? 'dine_in' : m);
  const selected = toModeKey(diningMode);
  const [expanded, setExpanded] = useState(false);
  /* 快速领券后刷新 ModeCards 的已领态（真实券包 / 持久化态） */
  const [claimTick, setClaimTick] = useState(0);
  useEffect(() => {
    const onClaim = () => setClaimTick((t) => t + 1);
    window.addEventListener('truck-promos-claimed', onClaim);
    return () => window.removeEventListener('truck-promos-claimed', onClaim);
  }, []);

  /* 【P1】布局实时联动 tick（上移至组件顶部：entryCfg/布局均依赖它重算） */
  const [layoutTick, setLayoutTick] = useState(0);
  useEffect(() => subscribeDomainChange(['truck'], () => setLayoutTick((t) => t + 1)), []);

  /* 【P3】碗数/自动档位数据源：今日限量（无配置不渲染碗数条）+ 排班推算（显式开关默认关） */
  const entryCfg = useMemo(() => getTruckEntryConfig(truckId), [truckId, layoutTick]);
  const derivedStatus = useMemo(
    () => (entryCfg.autoStatusFromSchedule ? deriveStatusFromSchedule(entryCfg.schedule) : null),
    [entryCfg]
  );
  /* 自动档位：显式开启且排期可推算时，整店 isOpen 由排期决定（渠道开关仍走商家手动引擎） */
  const allClosed = derivedStatus ? !derivedStatus.isOpen : !businessStatus.isOpen;
  const modeClosed = (m: ModeKey) =>
    allClosed || (m === 'dinein' && !businessStatus.dineInOpen) || (m === 'delivery' && !businessStatus.deliveryOpen) || (m === 'pickup' && !businessStatus.pickupOpen);
  const anySelectable = !allClosed;

  const handleSelect = (m: ModeKey) => {
    if (modeClosed(m)) { showToast?.(CLOSED_MODE_META[m].toast); return; }
    if (m === selected && expanded) { setExpanded(false); return; }
    if (m === selected && !expanded) { setExpanded(true); return; }
    setExpanded(true);
    onDiningModeChange(fromModeKey(m));
  };

  const handleQuickClaim = (promoIdx: number) => {
    const bundle = getTruckPromotions(truckId);
    const p = bundle.promos[promoIdx];
    if (!p) return;
    if (isTruckPromoClaimed(truckId, p)) { showToast?.('该优惠已在卡包中，结算自动抵扣'); return; }
    showToast?.(claimTruckPromo(truckId, p).message);
  };

  if (loading) {
    return (
      <div className="obs-home-entry" data-testid="home-entry-skeleton">
        {/* Hero Skeleton */}
        <div className="h-40 border-b border-obs-border p-4 flex flex-col justify-between bg-obs-surface/60">
          <div className="w-24 h-5 rounded-sm obs-skeleton" />
          <div className="space-y-2">
            <div className="w-48 h-6 rounded-sm obs-skeleton" />
            <div className="w-36 h-3.5 rounded-sm obs-skeleton" />
          </div>
        </div>
        {/* Order Entry Skeleton */}
        <div className="px-4 py-4 border-b border-obs-border space-y-3">
          <div className="flex items-end justify-between">
            <div className="space-y-1.5">
              <div className="w-16 h-2.5 rounded-sm obs-skeleton" />
              <div className="w-24 h-4 rounded-sm obs-skeleton" />
            </div>
            <div className="w-28 h-5 rounded-sm obs-skeleton" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[118px] rounded-sm border border-obs-border p-2.5 flex flex-col justify-between">
                <div className="flex justify-between"><div className="w-8 h-8 rounded-sm obs-skeleton" /><div className="w-4 h-4 rounded-full obs-skeleton" /></div>
                <div className="space-y-1.5"><div className="w-10 h-4 rounded-sm obs-skeleton" /><div className="w-12 h-2.5 rounded-sm obs-skeleton" /></div>
                <div className="w-full h-2.5 rounded-sm obs-skeleton" />
              </div>
            ))}
          </div>
          <div className="w-full h-11 rounded-sm obs-skeleton" />
        </div>
        <PromoCarousel truckId={truckId} loading showToast={showToast} />
        <TruckScheduleCalendar truckId={truckId} loading showToast={showToast} />
      </div>
    );
  }

  /* 【P0 2026-12-01】入口页区块可插拔：显隐/排序由 entrySectionLayout 驱动（对齐 specLayout 模式，总部下发层 '*' 需 isHqSession） */
  const entryLayout = useMemo(() => getEntryLayout(truckId), [truckId, layoutTick]);
  const visibleSections = orderedVisibleEntrySections(entryLayout);
  const truckOrders = useMemo(
    () => orders.filter((o) => !o.truckId || o.truckId === truckId),
    [orders, truckId]
  );

  /* 【P3】当日已完成/履约订单数（碗数条用；ISO 履约时间戳判定当日，旧单无日期不计——宁少勿多） */
  const todayFulfilledCount = useMemo(() => {
    const t = new Date();
    const ymd = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const isToday = (s?: string) => !!s && s.startsWith(ymd);
    return truckOrders.filter((o) =>
      o.status !== 'cancelled' && o.status !== 'refunded' &&
      (isToday(o.deliveredAt) || isToday(o.pickedAt) || isToday(o.readyAt) || isToday(o.acceptedAt) || isToday(o.paidAt))
    ).length;
  }, [truckOrders]);

  const sectionNodes: Partial<Record<EntrySectionId, React.ReactNode>> = {
    /* 招牌大图 */
    hero: (
      <section data-entry-section="hero" className="obs-enter obs-live-section relative h-40 overflow-hidden bg-obs-bg border-b border-obs-border">
        {/* 渐变底层常驻：无图 or 图片加载失败时兜底，避免破图 */}
        <div className="obs-hero-img absolute inset-0 bg-gradient-to-br from-[#1a1c20] via-[#101216] to-black" />
        {heroImage && (
          <img
            src={heroImage}
            alt={truckName}
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
            className="obs-hero-img absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/65 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white/90 via-white/40 to-transparent" />
        <div className="absolute top-3 inset-x-4 flex items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1.5 font-customer-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-sm shadow-sm tabular-nums ${allClosed ? 'bg-obs-ink text-white/90' : 'bg-obs-green text-white'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${allClosed ? 'bg-white/60' : 'bg-white animate-pulse'}`} />
            <span>{allClosed ? '今日已打烊 · 暂不接单' : '约 3 分钟出餐'}</span>
          </span>
        </div>
        <div className="absolute inset-x-4 bottom-3 text-obs-ink">
          <h1 className="font-display text-[20px] font-bold tracking-tight leading-tight">{truckName}</h1>
          <p className="text-[11px] text-obs-muted font-medium mt-1 tabular-nums flex items-center gap-1.5">
            {(sellingPoints || []).map((s, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-obs-border">|</span>}
                <span>{s}</span>
              </React.Fragment>
            ))}
            <span className="text-obs-border">|</span>
            <span>{openHours || '10:30 - 22:30'}</span>
          </p>
          {(() => {
            if (!entryCfg.dailyLimit) return null;
            const remaining = Math.max(0, entryCfg.dailyLimit - todayFulfilledCount);
            const pct = Math.min(100, Math.round((todayFulfilledCount / entryCfg.dailyLimit) * 100));
            return (
              <div data-testid="daily-limit-bar" className="mt-2 max-w-[230px]">
                <div className="flex items-center justify-between text-[9.5px] font-semibold text-obs-muted tabular-nums">
                  <span>今日限量 {entryCfg.dailyLimit} 碗</span>
                  <span>{remaining > 0 ? `剩 ${remaining} 碗` : '今日售罄'}</span>
                </div>
                <div className="h-1.5 rounded-sm bg-obs-border/60 overflow-hidden mt-1">
                  <div className="h-full bg-obs-green rounded-sm transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })()}
        </div>
      </section>
    ),
    /* 三栏模式 + CTA */
    modeEntry: (
      <section data-entry-section="modeEntry" className="obs-enter obs-delay-1 obs-live-section px-4 py-4 border-b border-obs-border flex flex-col gap-3">
        <div className="flex items-end justify-between gap-2">
          <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">选择用餐方式</h2>
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10.5px] font-semibold tabular-nums ${allClosed ? 'bg-obs-chip border border-obs-border text-obs-muted' : 'bg-emerald-50 border border-emerald-200/80 text-obs-green'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${allClosed ? 'bg-obs-muted' : 'bg-obs-green obs-live-dot'}`} />
            <span>{allClosed ? `门店已打烊 · ${businessStatus.reopenTime || '10:30 恢复'}` : `${locationName || '当前门店'} · 实时接单`}</span>
          </span>
        </div>

        <ModeCards
          key={claimTick}
          truckId={truckId}
          selected={selected}
          expanded={expanded}
          closed={allClosed}
          isModeClosed={modeClosed}
          onSelect={handleSelect}
          onQuickClaim={handleQuickClaim}
        />

        <button
          type="button"
          id="entryCtaBtn"
          onClick={() => {
            if (allClosed) { showToast?.(`当前门店已打烊 · ${businessStatus.reopenTime || '明日 10:30'} 恢复接单`); return; }
            /* 当前选中的单渠道被商家关闭时拦截，避免「选了已关渠道仍放行点餐」 */
            if (modeClosed(selected)) { showToast?.(CLOSED_MODE_META[selected].toast); return; }
            onEnterMenu();
          }}
          className={`obs-cta group w-full h-11 rounded-sm px-4 text-[13.5px] font-bold flex items-center justify-between shadow-sm cursor-pointer ${allClosed ? 'bg-obs-chip border border-obs-border text-obs-muted cursor-not-allowed' : 'bg-obs-ink hover:bg-obs-ink/95 text-white'}`}
        >
          <span className="inline-flex items-center gap-1.5 font-customer-mono text-[10.5px] text-white/75 font-normal">
            <span className={`w-1.5 h-1.5 rounded-full ${allClosed ? 'bg-obs-muted' : 'bg-obs-green obs-live-dot'}`} />
            <span className={allClosed ? 'text-obs-muted' : ''}>{allClosed ? `${truckName}已打烊` : `${truckName}实时接单`}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="transition-transform duration-200 obs-pop">{allClosed ? '商家已关闭 · 暂不可点餐' : OPEN_MODE_META[selected].cta}</span>
            {allClosed ? (
              <Lock className="w-4 h-4 text-obs-muted transition-transform duration-200" aria-hidden />
            ) : (
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
            )}
          </span>
        </button>
      </section>
    ),
    /* 优惠信息（按车隔离） */
    promotions: (
      <div data-entry-section="promotions" className="contents">
        <PromoCarousel truckId={truckId} showToast={showToast} />
      </div>
    ),
    /* 出摊排期（按车隔离） */
    schedule: (
      <div data-entry-section="schedule" className="contents">
        <TruckScheduleCalendar truckId={truckId} showToast={showToast} />
      </div>
    ),
    /* 门店主题海报（真实车数据渲染；Canvas 960×1280 导出） */
    poster: (
      <EntryPosterCard truckName={truckName} truckId={truckId} locationLabel={locationName} openHours={openHours} sellingPoints={sellingPoints} />
    ),
    /* 摊位位置（真实地址；互动地图 P1） */
    location: (
      <EntryLocationCard address={locationName} open={!allClosed} statusLabel={derivedStatus?.statusLabel || businessStatus.statusLabel} />
    ),
    /* 订单队列（真实订单流只读映射；叫号/核销在商家端） */
    orderQueue: (
      <EntryOrderQueueCard orders={truckOrders} />
    ),
    /* 活动与福利（套餐卡 + 按车集章，真实订单完成幂等计章） */
    activity: (
      <EntryActivityCard truckId={truckId} orders={truckOrders} showToast={showToast} />
    )
  };

  return (
    <div className="obs-home-entry">
      {visibleSections.map(({ id }) => (
        <React.Fragment key={id}>{sectionNodes[id]}</React.Fragment>
      ))}
    </div>
  );
};
