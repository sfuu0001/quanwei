import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import type { DishConfig, PortionOption, CouponItem, PromoActivity, TenantInfo } from './data';
/* 【可插拔规格页】布局配置：食客端不传则默认顺序，工艺中台传入实现所见即所得 */
import { normalizeSpecLayout, specGridClass, specSpanClass, type SpecLayout, type SpecSectionId } from '../../../utils/specLayout';
import { ResilientImage } from './components/ResilientImage';
/* 【简介富文本】 */
import { DishDescription } from '../DishDescription';
import { WaveTreeSlider } from './components/WaveTreeSlider';
import {
  PromoModal,
  BreakdownSheet,
  type CartItem,
} from './components/ModalsAndSheets';

type SpiceMode = 'none' | 'default' | 'custom';

/** 加购载荷：一种份量一行，与旧弹窗 onAddToCart 对齐 */
export interface NativeAddLine {
  portionId: string;
  portionLabel: string;
  specs: Record<string, number>;
  qty: number;
  total: number;
  summary: string;
}

export interface NativeSheetProps {
  dishConfig: DishConfig;
  coupons: CouponItem[];
  activities: PromoActivity[];
  tenant?: TenantInfo;
  onClose: () => void;
  onAddToCart: (lines: NativeAddLine[]) => void;
  onOpenQr?: () => void;
  onClaimCoupon?: (id: string) => boolean;
  onToast?: (title: string, desc?: string) => void;
  /** 【可插拔规格页】区块布局；不传时用默认顺序（食客端零变化） */
  layout?: SpecLayout;
}

interface TrackScrollState {
  pastHalf: boolean;
  atEnd: boolean;
  hasScrolled: boolean;
}

function useHorizontalTrack(scrollAmount = 160) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<TrackScrollState>({
    pastHalf: false,
    atEnd: false,
    hasScrolled: false,
  });

  const handleScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const scrolled = el.scrollLeft;
    const pastHalf = maxScroll > 0 && scrolled > maxScroll * 0.45;
    const atEnd = maxScroll > 0 && scrolled >= maxScroll - 8;
    setState((prev) => ({
      pastHalf,
      atEnd,
      hasScrolled: prev.hasScrolled || scrolled > 12,
    }));
  }, []);

  const scrollNext = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  }, [scrollAmount]);

  return { trackRef, state, handleScroll, scrollNext };
}

export default function NativeSheet({
  dishConfig,
  coupons,
  activities,
  tenant,
  onClose,
  onAddToCart,
  onOpenQr,
  onClaimCoupon,
  onToast,
  layout,
}: NativeSheetProps) {
  /* 【可插拔规格页】区块样式：显隐 + 排序 + 栅格占列。
     未传 layout 时返回空样式（保持食客端原样）。 */
  const resolvedLayout = useMemo(() => (layout ? normalizeSpecLayout(layout) : null), [layout]);
  const sectionStyle = useCallback((id: SpecSectionId): React.CSSProperties | undefined => {
    if (!resolvedLayout) return undefined;
    const cfg = resolvedLayout.sections.find((s) => s.id === id);
    if (!cfg) return undefined;
    return {
      display: cfg.visible ? undefined : 'none',
      order: cfg.order,
      ...(resolvedLayout.mode !== 'single' ? { gridColumn: cfg.span === 1 ? 'span 1 / span 1' : 'span 2 / span 2' } : {})
    };
  }, [resolvedLayout]);
  const mainClassName = resolvedLayout
    ? `flex-1 ${specGridClass(resolvedLayout.mode)}`
    : 'flex-1 flex flex-col';
  // 菜品为受控 prop；外层用 key={dish.id} 保证换菜时整块重挂载、状态归零
  const activeDish = dishConfig;
  const spicySpec = activeDish.specs.find((s) => s.spiceMode);
  const [slideIdx, setSlideIdx] = useState(0);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedLabels, setSelectedLabels] = useState<string[]>(
    activeDish.portions[0] ? [activeDish.portions[0].label] : []
  );
  const [lastFocusedLabel, setLastFocusedLabel] = useState<string>(
    activeDish.portions[0]?.label || ''
  );
  const [qty, setQty] = useState(1);

  const [specGrams, setSpecGrams] = useState<Record<string, number>>(() =>
    Object.fromEntries(activeDish.specs.map((s) => [s.key, s.initialGrams]))
  );
  const [activeSpecKey, setActiveSpecKey] = useState<string | null>(null);
  const [spiceMode, setSpiceMode] = useState<SpiceMode>(() => {
    if (!spicySpec) return 'default';
    if (spicySpec.initialGrams === 0) return 'none';
    return spicySpec.initialGrams === spicySpec.defaultGrams ? 'default' : 'custom';
  });

  const [promoOpen, setPromoOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const [claimedCouponIds, setClaimedCouponIds] = useState<string[]>([]);

  const [loaderKey, setLoaderKey] = useState(1);
  const [pricePopKey, setPricePopKey] = useState(0);
  const [cartState, setCartState] = useState<'idle' | 'loading' | 'success'>('idle');
  const [toastText, setToastText] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const heroSwipeStartRef = useRef<number | null>(null);
  const dishTitleRef = useRef<HTMLElement | null>(null);

  const ingTrack = useHorizontalTrack(160);
  const portionTrack = useHorizontalTrack(180);
  const specTrack = useHorizontalTrack(160);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Esc 关闭
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const triggerTopLoader = useCallback(() => {
    setLoaderKey((k) => k + 1);
  }, []);

  const getPortion = useCallback(
    (label: string): PortionOption => {
      return (
        activeDish.portions.find((p) => p.label === label) ??
        activeDish.portions[0] ?? {
          id: '__default__',
          label: '标准份',
          extra: 0,
          subtitle: '',
          image: '',
          ingredients: [],
        }
      );
    },
    [activeDish]
  );

  const focusPortion = getPortion(lastFocusedLabel);
  // 份量独立配料变体：该份量有 ingredientCards（基础−排除+专属）时优先，否则回退菜品级配料 + index 对齐用量
  const ingCards = focusPortion.ingredientCards && focusPortion.ingredientCards.length > 0
    ? focusPortion.ingredientCards
    : activeDish.ingredients.map((ing, idx) => ({
        ...ing,
        defaultQty: idx < 4 ? focusPortion.ingredients[idx] || ing.defaultQty : ing.defaultQty,
      }));
  const unitPrice = activeDish.basePrice + focusPortion.extra;
  const origUnitPrice = activeDish.origBasePrice + focusPortion.extra;
  const discountRate = ((unitPrice / origUnitPrice) * 10).toFixed(1).replace(/\.0$/, '');

  const pricing = useMemo(() => {
    const count = selectedLabels.length || 1;
    let sumExtra = 0;
    selectedLabels.forEach((lbl) => {
      sumExtra += getPortion(lbl).extra;
    });
    const totalOrig = activeDish.origBasePrice * count * qty;
    const totalExtra = sumExtra * qty;
    const totalSaved = (activeDish.origBasePrice - activeDish.basePrice) * count * qty;
    const preCouponTotal = (activeDish.basePrice * count + sumExtra) * qty;

    // 折扣券按 amount 折（如 8.8 折 = 减 preCouponTotal * (1 - 0.88)）；金额券按面额减
    const bestCouponDiscount = claimedCouponIds.reduce((best, cid) => {
      const coupon = coupons.find((c) => c.id === cid);
      if (!coupon || preCouponTotal < coupon.threshold) return best;
      const discount =
        coupon.amountLabel.includes('折') && coupon.amount > 0 && coupon.amount < 10
          ? preCouponTotal * (1 - coupon.amount / 10)
          : coupon.amount;
      return Math.max(best, discount);
    }, 0);

    const finalTotal = Math.max(0.01, Number((preCouponTotal - bestCouponDiscount).toFixed(2)));
    return {
      count,
      totalOrig,
      totalExtra,
      totalSaved,
      couponDiscount: bestCouponDiscount,
      finalTotal,
      portionSummary: selectedLabels.join(' + '),
      totalBowls: count * qty,
    };
  }, [selectedLabels, getPortion, activeDish, qty, claimedCouponIds, coupons]);

  const handlePortionSelect = useCallback(
    (label: string) => {
      if (multiSelectMode) {
        setSelectedLabels((prev) => {
          if (prev.includes(label)) {
            if (prev.length <= 1) return prev;
            const next = prev.filter((l) => l !== label);
            setLastFocusedLabel(next[next.length - 1]);
            return next;
          }
          setLastFocusedLabel(label);
          return [...prev, label];
        });
      } else {
        setSelectedLabels([label]);
        setLastFocusedLabel(label);
      }
      setPricePopKey((k) => k + 1);
    },
    [multiSelectMode]
  );

  const toggleMultiSelectMode = () => {
    setMultiSelectMode((prev) => {
      const next = !prev;
      if (!next && selectedLabels.length > 1) {
        setSelectedLabels([lastFocusedLabel]);
      }
      return next;
    });
  };

  const handleSpecGramsChange = useCallback(
    (key: string, grams: number, isCustomModeOverride = false) => {
      setSpecGrams((prev) => ({ ...prev, [key]: grams }));
      if (spicySpec && key === spicySpec.key && !isCustomModeOverride) {
        const defGrams = spicySpec.defaultGrams;
        if (grams === 0) setSpiceMode('none');
        else if (grams === defGrams) setSpiceMode('default');
        else setSpiceMode('custom');
      }
    },
    [spicySpec]
  );

  const handleSpiceModeClick = (mode: SpiceMode) => {
    if (!spicySpec) return;
    const key = spicySpec.key;

    if (mode === 'none') {
      setSpiceMode('none');
      setSpecGrams((prev) => ({ ...prev, [key]: 0 }));
      if (activeSpecKey === key) setActiveSpecKey(null);
    } else if (mode === 'default') {
      setSpiceMode('default');
      setSpecGrams((prev) => ({ ...prev, [key]: spicySpec.defaultGrams }));
    } else {
      setSpiceMode('custom');
      setSpecGrams((prev) => ({
        ...prev,
        [key]: (prev[key] ?? 0) === 0 ? spicySpec.defaultGrams : prev[key],
      }));
      setActiveSpecKey(key);
    }
  };

  const handleAddToCart = () => {
    if (cartState !== 'idle') return;
    if (activeDish.soldOut || activeDish.outOfRange) {
      onToast?.(
        activeDish.soldOut ? '菜品已售罄' : '超出配送范围',
        activeDish.soldOut ? activeDish.soldOutReason : `当前距离超出 ${activeDish.deliveryRadiusKm}km 配送范围`
      );
      return;
    }
    setCartState('loading');
    triggerTopLoader();

    // 每份量一行；佐料克重作为选项随行；单价按份量加价折算
    const specs: Record<string, number> = { ...specGrams };
    const lines: NativeAddLine[] = selectedLabels.map((label) => {
      const p = getPortion(label);
      const unitPrice = Number((activeDish.basePrice + p.extra).toFixed(2));
      const summaryParts = activeDish.specs
        .filter((s) => (specGrams[s.key] ?? 0) > 0)
        .map((s) => `${s.name}${(specGrams[s.key] ?? 0)}${s.zeroLabel ? '' : 'g'}`);
      return {
        portionId: p.id,
        portionLabel: p.label,
        specs,
        qty,
        total: Number((unitPrice * qty).toFixed(2)),
        summary: `${p.label}${summaryParts.length ? ' · ' + summaryParts.join(' · ') : ''} ×${qty}`,
      };
    });

    window.setTimeout(() => {
      setCartState('success');
      onAddToCart(lines);
      const summary = `${selectedLabels.join('+')} ×${qty}`;
      onToast?.(`已加入${activeDish.title}`, summary);
      window.setTimeout(() => setCartState('idle'), 1300);
    }, 550);
  };

  const scrollToDishTitle = () => {
    if (!dishTitleRef.current) return;
    const headerOffset = 58;
    const targetY = dishTitleRef.current.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
  };

  const activeSpec = activeDish.specs.find((s) => s.key === activeSpecKey) ?? null;
  const quickPortions = activeDish.portions.filter((p) => p.isQuickChip);

  return (
    <div className="min-h-screen max-w-md mx-auto bg-obs-bg md:shadow-[0_0_40px_rgba(15,19,26,0.06)] md:border-x md:border-obs-border/70 flex flex-col relative pb-36">
      {/* Top Utility Bar */}
      <header className="sticky top-0 z-30 bg-obs-bg/95 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-2 border-b border-obs-border/60">
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 overflow-hidden">
          <div
            key={loaderKey}
            className="w-full h-full bg-gradient-to-r from-obs-green via-obs-amber to-obs-green animate-loader-sweep"
          />
        </div>

        <div className="flex items-center gap-2 min-w-0">
          {onOpenQr && (
            <button
              type="button"
              onClick={onOpenQr}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obs-bg border border-obs-border text-xs font-medium text-obs-ink hover:bg-obs-surface hover:border-obs-ink/40 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                qr_code_2
              </span>
              <span>专属码</span>
            </button>
          )}

          {(activities.length > 0 || coupons.length > 0) && (
            <button
              type="button"
              onClick={() => setPromoOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obs-bg border border-obs-border text-xs font-medium text-obs-ink hover:border-obs-ink active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base text-obs-amber" aria-hidden="true">
                confirmation_number
              </span>
              <span>活动与优惠券</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink hover:border-obs-ink/40 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className={mainClassName}>
        {/* Full-Bleed Hero Dish Photo Carousel */}
        <section data-spec-section="hero" style={sectionStyle('hero')} className="px-0 obs-enter obs-delay-1">
          <div
            className="relative rounded-none overflow-hidden bg-obs-bg select-none"
            onPointerDown={(e) => {
              heroSwipeStartRef.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (heroSwipeStartRef.current === null) return;
              const delta = e.clientX - heroSwipeStartRef.current;
              heroSwipeStartRef.current = null;
              if (Math.abs(delta) > 36) {
                setSlideIdx((prev) =>
                  delta < 0
                    ? (prev + 1) % activeDish.slides.length
                    : (prev - 1 + activeDish.slides.length) % activeDish.slides.length
                );
              }
            }}
          >
            <ResilientImage
              src={activeDish.slides[slideIdx]?.src ?? ''}
              alt={activeDish.title}
              className="w-full h-64 object-cover bg-obs-bg transition-opacity duration-200"
            />

            {/* Slide Counter */}
            <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-obs-ink/75 text-obs-bg font-customer-mono text-xs tabular-nums">
              {activeDish.slides[slideIdx]?.counter}
            </span>

            {/* Caption Tag */}
            <span className="absolute bottom-3 left-3 px-2 py-0.5 rounded-md bg-obs-ink/75 text-obs-bg text-xs font-medium">
              {activeDish.slides[slideIdx]?.caption}
            </span>

            {/* Left / Right Controls */}
            <button
              type="button"
              aria-label="上一张"
              onClick={() =>
                setSlideIdx((prev) => (prev - 1 + activeDish.slides.length) % activeDish.slides.length)
              }
              className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-obs-ink/60 text-obs-bg inline-flex items-center justify-center hover:bg-obs-ink/85 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              aria-label="下一张"
              onClick={() => setSlideIdx((prev) => (prev + 1) % activeDish.slides.length)}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-obs-ink/60 text-obs-bg inline-flex items-center justify-center hover:bg-obs-ink/85 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                chevron_right
              </span>
            </button>

            {/* Pagination Dots */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
              {activeDish.slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`第 ${idx + 1} 张图片`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    slideIdx === idx ? 'w-3.5 bg-obs-ink/80' : 'w-1.5 bg-obs-ink/25'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Dish Header & Price */}
        <section
          ref={dishTitleRef}
          id="dish-title-section"
          data-spec-section="titlePrice"
          style={sectionStyle('titlePrice')}
          className="scroll-mt-16 px-4 pt-4 pb-4 border-b border-obs-border flex flex-col gap-2 obs-enter obs-delay-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-obs-muted">
              <span>{activeDish.storeName}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  schedule
                </span>
                <span>{activeDish.prepTime}</span>
              </span>
              <span>·</span>
              <span className="text-obs-amber font-medium">{activeDish.badgeLabel}</span>
            </div>

            <button
              type="button"
              onClick={scrollToDishTitle}
              aria-label={`向下滚动查看${activeDish.title}详情`}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-medium shrink-0 hover:border-obs-ink transition-colors cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-xs text-obs-amber animate-scroll-down-nudge"
                aria-hidden="true"
              >
                swipe_vertical
              </span>
              <span>下滑看更多</span>
              <span
                className="material-symbols-outlined text-xs text-obs-amber animate-scroll-down-nudge"
                aria-hidden="true"
              >
                keyboard_double_arrow_down
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold text-obs-ink tracking-tight">{activeDish.title}</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-amber text-obs-bg text-xs font-semibold">
              <span
                className="material-symbols-outlined text-xs"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                workspace_premium
              </span>
              <span>{activeDish.badgeLabel}</span>
            </span>
          </div>

          <p className="text-xs text-obs-muted leading-relaxed">
            {activeDish.descriptionSegments?.length ? (
              <DishDescription description={activeDish.description} segments={activeDish.descriptionSegments} />
            ) : activeDish.description}
          </p>

          <div className="flex items-baseline gap-2 pt-1 flex-wrap">
            <p
              key={`unit-${pricePopKey}`}
              className="font-display text-2xl font-semibold text-obs-green tracking-tight tabular-nums animate-price-pop"
            >
              ¥{unitPrice.toFixed(2)}
            </p>
            <span className="font-display text-sm text-obs-muted line-through tracking-tight tabular-nums">
              ¥{origUnitPrice.toFixed(2)}
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-obs-bg border border-obs-amber text-obs-amber font-display tabular-nums text-xs font-semibold">
              {discountRate}折
            </span>
          </div>
        </section>

        {/* Product Ingredients */}
        <section
          id="portion-ingredients-section"
          data-spec-section="ingredients"
          style={sectionStyle('ingredients')}
          className="py-4 border-b border-obs-border flex flex-col gap-3 obs-enter obs-delay-3"
        >
          <div className="px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="material-symbols-outlined text-base text-obs-green" aria-hidden="true">
                restaurant
              </span>
              <h2 className="text-sm font-semibold text-obs-ink shrink-0">产品配料</h2>
              {ingCards.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-obs-ink text-obs-bg text-[11px] font-medium truncate max-w-[140px]">
                  {selectedLabels.length > 1 ? selectedLabels.join(' + ') : lastFocusedLabel}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-obs-surface border border-dashed border-obs-border text-obs-muted text-[11px] font-medium shrink-0">
                  待商家配置
                </span>
              )}
            </div>

            {ingCards.length > 4 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-medium shrink-0">
                <span
                  className={`material-symbols-outlined text-xs text-obs-amber ${
                    ingTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                  }`}
                  aria-hidden="true"
                >
                  swipe
                </span>
                <span>左右滑动看更多</span>
                <span
                  className={`material-symbols-outlined text-xs text-obs-amber ${
                    ingTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                  }`}
                  aria-hidden="true"
                >
                  double_arrow
                </span>
              </div>
            )}
          </div>

          {ingCards.length > 0 ? (
          <div className="relative px-2.5">
            <div className="@container">
              <div
                ref={ingTrack.trackRef}
                onScroll={ingTrack.handleScroll}
                className={`no-scrollbar ${
                  ingCards.length > 4
                    ? 'overflow-x-auto snap-x snap-mandatory scroll-px-1.5'
                    : 'overflow-visible'
                }`}
              >
                <div
                  className={`px-1.5 pt-2.5 pb-3.5 grid gap-2 ${
                    ingCards.length > 4
                      ? 'w-max min-w-full grid-flow-col auto-cols-[22.8cqw] animate-track-peek'
                      : 'grid-cols-4'
                  }`}
                >
                  {ingCards.map((ing) => {
                    const qtyText = ing.defaultQty;
                    return (
                      <div
                        key={ing.id}
                        className="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink"
                      >
                        {ing.brand && (
                          <span className="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-semibold leading-none shadow-sm ring-1 ring-white">
                            {ing.brand}
                          </span>
                        )}
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                          <ResilientImage
                            src={ing.image}
                            alt={ing.name}
                            className="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105"
                          />
                        </div>
                        <span className="text-xs font-semibold text-obs-ink leading-none">{ing.name}</span>
                        {qtyText && (
                          <span className="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-semibold leading-none tabular-nums">
                            {qtyText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {ingCards.length > 4 && (
              <div
                className={`pointer-events-none absolute inset-y-0 right-2.5 w-8 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-0.5 transition-opacity duration-300 ${
                  ingTrack.state.atEnd ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={ingTrack.scrollNext}
                  aria-label="向右查看更多配料"
                  className={`w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge cursor-pointer ${
                    ingTrack.state.atEnd ? 'pointer-events-none' : 'pointer-events-auto'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            )}
          </div>
          ) : (
            <div className="mx-2.5 py-6 rounded-2xl bg-obs-surface border border-dashed border-obs-border flex flex-col items-center justify-center gap-2">
              <span className="material-symbols-outlined text-xl text-obs-muted" aria-hidden="true">
                restaurant
              </span>
              <span className="text-xs font-medium text-obs-muted">商家暂未上传配料清单</span>
            </div>
          )}

          {ingCards.length > 4 && (
            <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
              <span
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  ingTrack.state.pastHalf ? 'w-1.5 bg-obs-border' : 'w-4 bg-obs-ink'
                }`}
              />
              <span
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  ingTrack.state.pastHalf ? 'w-4 bg-obs-ink' : 'w-1.5 bg-obs-border'
                }`}
              />
            </div>
          )}
        </section>

        {/* Portion Selection */}
        <section data-spec-section="portions" style={sectionStyle('portions')} className="py-4 border-b border-obs-border flex flex-col gap-2.5 obs-enter obs-delay-4">
          <div className="px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">份量</h2>
              <span className="text-xs text-obs-muted">必选</span>
            </div>

            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-medium">
              <span
                className={`material-symbols-outlined text-xs text-obs-amber ${
                  portionTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                }`}
                aria-hidden="true"
              >
                swipe
              </span>
              <span>左右滑动选更多</span>
              <span
                className={`material-symbols-outlined text-xs text-obs-amber ${
                  portionTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                }`}
                aria-hidden="true"
              >
                double_arrow
              </span>
            </div>
          </div>

          <div className="relative px-2.5">
            <div className="@container">
              <div
                ref={portionTrack.trackRef}
                onScroll={portionTrack.handleScroll}
                className="overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-px-1.5"
              >
                <div className="w-max min-w-full px-1.5 pt-2 pb-3.5 grid grid-flow-col grid-rows-2 auto-cols-[46cqw] gap-2.5 animate-track-peek">
                  {activeDish.portions.map((portion) => {
                    const isActive = selectedLabels.includes(portion.label);
                    return (
                      <button
                        key={portion.id}
                        type="button"
                        onClick={() => handlePortionSelect(portion.label)}
                        className={`obs-portion snap-start relative p-2 rounded-2xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-obs-ink text-obs-bg border-obs-ink'
                            : 'bg-obs-bg text-obs-ink border-obs-border hover:border-obs-ink'
                        }`}
                      >
                        <ResilientImage
                          src={portion.image}
                          alt={`${portion.label}${activeDish.title}`}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold truncate">
                              {portion.shortLabel || portion.label}
                            </span>
                            {portion.extra === 0 ? (
                              <span
                                className={`material-symbols-outlined text-sm shrink-0 ${
                                  isActive ? 'opacity-100' : 'opacity-0'
                                }`}
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                            ) : (
                              <span
                                className={`font-customer-mono text-lg font-semibold shrink-0 leading-none ${
                                  portion.extra < 0 ? 'text-obs-green' : 'text-obs-amber'
                                }`}
                              >
                                {portion.extra < 0 ? `-¥${Math.abs(portion.extra)}` : `+¥${portion.extra}`}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] leading-tight mt-0.5 truncate ${
                              isActive ? 'opacity-80' : 'text-obs-muted'
                            }`}
                          >
                            {portion.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div
              className={`pointer-events-none absolute inset-y-0 right-2.5 w-8 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-0.5 transition-opacity duration-300 ${
                portionTrack.state.atEnd ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={portionTrack.scrollNext}
                aria-label="向右查看更多份量"
                className={`w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge cursor-pointer ${
                  portionTrack.state.atEnd ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            <span
              className={`h-1.5 rounded-full transition-all duration-200 ${
                portionTrack.state.pastHalf ? 'w-1.5 bg-obs-border' : 'w-4 bg-obs-ink'
              }`}
            />
            <span
              className={`h-1.5 rounded-full transition-all duration-200 ${
                portionTrack.state.pastHalf ? 'w-4 bg-obs-ink' : 'w-1.5 bg-obs-border'
              }`}
            />
          </div>
        </section>

        {/* Special Preferences / Seasoning Gram Specs */}
        <section data-spec-section="weights" style={sectionStyle('weights')} className="py-4 flex flex-col gap-2.5 obs-enter obs-delay-5">
          <div className="px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">佐料克重规格</h2>
              <span className="text-xs text-obs-muted">点击调克重</span>
            </div>

            {activeDish.specs.length > 4 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-medium">
                <span
                  className={`material-symbols-outlined text-xs text-obs-amber ${
                    specTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                  }`}
                  aria-hidden="true"
                >
                  swipe
                </span>
                <span>左右滑动看更多</span>
                <span
                  className={`material-symbols-outlined text-xs text-obs-amber ${
                    specTrack.state.hasScrolled ? '' : 'animate-swipe-nudge'
                  }`}
                  aria-hidden="true"
                >
                  double_arrow
                </span>
              </div>
            )}
          </div>

          {/* Spice Mode Quick Switch */}
          {activeDish.specs.length > 0 && (
          <div className="px-4">
            <div
              className="inline-flex items-center self-start flex-wrap gap-1 p-1 rounded-xl bg-obs-surface border border-obs-border"
              role="group"
              aria-label="辣度快捷模式"
            >
              {(
                [
                  { mode: 'none' as const, icon: 'block', label: '统一不辣' },
                  { mode: 'default' as const, icon: 'local_fire_department', label: '默认辣' },
                  { mode: 'custom' as const, icon: 'tune', label: '用户自加辣' },
                ] as const
              ).map((item) => {
                const isActive = spiceMode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSpiceModeClick(item.mode)}
                    className={`py-1.5 px-2.5 rounded-lg text-[11px] transition-colors inline-flex items-center gap-1 cursor-pointer ${
                      isActive
                        ? 'bg-obs-ink text-obs-bg font-semibold shadow-sm'
                        : 'text-obs-muted font-medium hover:text-obs-ink'
                    }`}
                  >
                    <span className="material-symbols-outlined text-xs" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {activeDish.specs.length > 0 ? (
          <div className="relative px-2.5">
            <div className="@container">
              <div
                ref={specTrack.trackRef}
                onScroll={specTrack.handleScroll}
                className={`no-scrollbar ${
                  activeDish.specs.length > 4
                    ? 'overflow-x-auto snap-x snap-mandatory scroll-px-1.5'
                    : 'overflow-visible'
                }`}
              >
                <div
                  className={`px-1.5 pt-2 pb-3.5 grid gap-2 ${
                    activeDish.specs.length > 4
                      ? 'w-max min-w-full grid-flow-col auto-cols-[22.8cqw] animate-track-peek'
                      : 'grid-cols-4'
                  }`}
                >
                  {activeDish.specs.map((spec) => {
                    const grams = specGrams[spec.key] ?? 0;
                    const selected = grams > 0;
                    const isExpanded = activeSpecKey === spec.key;

                    return (
                      <button
                        key={spec.key}
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setActiveSpecKey((prev) => (prev === spec.key ? null : spec.key))
                        }
                        className={`obs-spec-card snap-start p-1.5 rounded-2xl border-[1.5px] flex flex-col items-center gap-1.5 text-obs-ink transition-all cursor-pointer ${
                          selected
                            ? isExpanded
                              ? 'border-obs-green bg-gradient-to-b from-emerald-50/35 to-emerald-50/75 ring-[3px] ring-obs-green/25 shadow-[0_8px_18px_-6px_rgba(21,128,61,0.32)]'
                              : 'border-obs-green/90 bg-gradient-to-b from-obs-bg to-emerald-50/45 ring-2 ring-obs-green/12 shadow-[0_6px_14px_-6px_rgba(21,128,61,0.22)] hover:border-obs-green hover:ring-obs-green/20'
                            : isExpanded
                              ? 'border-red-400/80 bg-obs-bg ring-[3px] ring-red-500/15 shadow-[0_6px_14px_-6px_rgba(220,38,38,0.18)]'
                              : 'border-obs-border bg-obs-bg hover:border-obs-ink/30'
                        }`}
                      >
                        <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
                          <ResilientImage
                            src={spec.image}
                            alt={spec.name}
                            className="w-full h-full object-cover"
                          />
                          {!selected && (
                            <div className="absolute inset-0 bg-red-600/80 flex items-center justify-center">
                              <span className="material-symbols-outlined text-lg text-white" aria-hidden="true">
                                block
                              </span>
                            </div>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-obs-ink leading-none">{spec.name}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-display tracking-tight tabular-nums text-[11px] font-semibold leading-none ${
                            selected
                              ? 'bg-obs-green text-obs-bg'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          <span>{grams}g</span>
                          <span
                            className={`material-symbols-outlined text-xs transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {activeDish.specs.length > 4 && (
              <div
                className={`pointer-events-none absolute inset-y-0 right-2.5 w-8 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-0.5 transition-opacity duration-300 ${
                  specTrack.state.atEnd ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={specTrack.scrollNext}
                  aria-label="向右查看更多佐料"
                  className={`w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge cursor-pointer ${
                    specTrack.state.atEnd ? 'pointer-events-none' : 'pointer-events-auto'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            )}
          </div>
          ) : (
            <div className="mx-2.5 py-6 rounded-2xl bg-obs-surface border border-dashed border-obs-border flex flex-col items-center justify-center gap-2">
              <span className="material-symbols-outlined text-xl text-obs-muted" aria-hidden="true">
                tune
              </span>
              <span className="text-xs font-medium text-obs-muted">商家暂未配置佐料克重</span>
            </div>
          )}

          {activeDish.specs.length > 4 && (
            <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
              <span
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  specTrack.state.pastHalf ? 'w-1.5 bg-obs-border' : 'w-4 bg-obs-ink'
                }`}
              />
              <span
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  specTrack.state.pastHalf ? 'w-4 bg-obs-ink' : 'w-1.5 bg-obs-border'
                }`}
              />
            </div>
          )}

          {/* Frosted Glass Wave-Tree Gram Slider */}
          {activeSpec && (
            <WaveTreeSlider
              spec={activeSpec}
              grams={specGrams[activeSpec.key] ?? 0}
              onChangeGrams={(val) => handleSpecGramsChange(activeSpec.key, val)}
              onClose={() => setActiveSpecKey(null)}
            />
          )}
        </section>

        {/* 【可插拔数据区块】仅当传入 layout（工艺中台预览）时渲染这些区块，
            食客端不传 layout 时保持原样、零变化。 */}
        {resolvedLayout && (
          <>
            <section data-spec-section="flavorTags" style={sectionStyle('flavorTags')} className="px-4 py-4 border-b border-obs-border flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">风味标签</h2>
              <div className="flex flex-wrap gap-1.5">
                {(activeDish.flavorTags || []).length > 0
                  ? activeDish.flavorTags!.map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-full bg-obs-surface border border-obs-border text-xs text-obs-ink">{tag}</span>
                    ))
                  : <span className="text-xs text-obs-muted">商家暂未配置风味标签</span>}
              </div>
            </section>

            <section data-spec-section="craftSop" style={sectionStyle('craftSop')} className="px-4 py-4 border-b border-obs-border flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">工艺标准</h2>
              <p className="text-xs text-obs-muted leading-relaxed">{activeDish.craftStandardNote || '商家暂未配置工艺标准'}</p>
            </section>

            <section data-spec-section="ingredientTrace" style={sectionStyle('ingredientTrace')} className="px-4 py-4 border-b border-obs-border flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">食材溯源</h2>
              <div className="text-xs text-obs-muted leading-relaxed flex flex-col gap-1">
                <span>产地：{activeDish.originSource || '待标注'}</span>
                <span>供应商：{activeDish.supplierName || '待标注'}</span>
              </div>
            </section>

            <section data-spec-section="remarkPresets" style={sectionStyle('remarkPresets')} className="px-4 py-4 border-b border-obs-border flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-obs-ink">备注预设</h2>
              <div className="flex flex-wrap gap-1.5">
                {(activeDish.remarks || []).length > 0
                  ? activeDish.remarks!.map((r: any, i: number) => (
                      <span key={i} className="px-2 py-0.5 rounded-full bg-obs-surface border border-obs-border text-xs text-obs-ink">{typeof r === 'string' ? r : r.label || r.name}</span>
                    ))
                  : <span className="text-xs text-obs-muted">商家暂未配置备注预设</span>}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Discount & Total Breakdown Sheet */}
      <BreakdownSheet
        open={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        discountLabel={discountRate}
        qtyLabel={
          pricing.count > 1
            ? `×${qty}组 (${pricing.totalBowls}碗)`
            : `×${qty}`
        }
        origTotal={pricing.totalOrig}
        portionSummary={pricing.portionSummary}
        totalExtra={pricing.totalExtra}
        totalSaved={pricing.totalSaved}
        couponDiscount={pricing.couponDiscount}
        finalTotal={pricing.finalTotal}
      />

      {/* Sticky Bottom Dock */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-obs-bg/95 backdrop-blur-md border-t border-obs-border flex flex-col">
        {/* Quick Portion Selector Bar */}
        <div className="px-4 py-2 border-b border-obs-border bg-obs-surface/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5 pr-1">
            {quickPortions.map((portion) => {
              const isActive = selectedLabels.includes(portion.label);
              return (
                <button
                  key={portion.id}
                  type="button"
                  onClick={() => handlePortionSelect(portion.label)}
                  className={`quick-portion-chip shrink-0 px-2.5 py-1 rounded-full border text-[11px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-obs-ink text-obs-bg border-obs-ink font-semibold'
                      : 'bg-obs-bg text-obs-ink border-obs-border font-medium hover:border-obs-ink'
                  }`}
                >
                  {portion.shortLabel || portion.label}
                  {portion.extra > 0 && (
                    <span className="text-obs-amber font-display ml-1">+¥{portion.extra}</span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={multiSelectMode}
            onClick={toggleMultiSelectMode}
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
              multiSelectMode
                ? 'bg-obs-ink text-obs-bg border-obs-ink'
                : 'bg-obs-bg text-obs-ink border-obs-border hover:border-obs-ink'
            }`}
          >
            <span className="material-symbols-outlined text-xs" aria-hidden="true">
              checklist
            </span>
            <span>{multiSelectMode ? '多选中' : '多选'}</span>
          </button>
        </div>

        {/* Main Action Row */}
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          {/* Quantity Stepper */}
          <div className="inline-flex items-center rounded-full border border-obs-border bg-obs-bg px-1 py-0.5 shrink-0">
            <button
              type="button"
              aria-label="减少数量"
              onClick={() => {
                if (qty > 1) {
                  setQty((q) => q - 1);
                  setPricePopKey((k) => k + 1);
                }
              }}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-surface active:scale-90 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                remove
              </span>
            </button>
            <span className="w-7 text-center font-customer-mono text-sm font-semibold text-obs-ink tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              aria-label="增加数量"
              onClick={() => {
                setQty((q) => q + 1);
                setPricePopKey((k) => k + 1);
              }}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-obs-ink hover:bg-obs-surface active:scale-90 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                add
              </span>
            </button>
          </div>

          {/* Total Price (Click to expand discount breakdown) */}
          <button
            type="button"
            aria-expanded={breakdownOpen}
            onClick={() => setBreakdownOpen((open) => !open)}
            className="flex flex-col items-start min-w-0 text-left group cursor-pointer"
          >
            <span className="inline-flex items-center gap-1 text-[11px] text-obs-muted group-hover:text-obs-ink transition-colors whitespace-nowrap">
              <span>合计</span>
              <span className="font-medium text-obs-green">
                {pricing.count > 1
                  ? `已选${pricing.count}种 · 省¥${(pricing.totalSaved + pricing.couponDiscount).toFixed(2)}`
                  : `已省¥${(pricing.totalSaved + pricing.couponDiscount).toFixed(2)}`}
              </span>
              <span
                className={`material-symbols-outlined text-sm transition-transform duration-200 ${
                  breakdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              >
                keyboard_arrow_up
              </span>
            </span>
            <span
              key={`total-${pricePopKey}`}
              className="font-display text-lg font-semibold text-obs-green tracking-tight tabular-nums leading-tight animate-price-pop"
            >
              ¥{pricing.finalTotal.toFixed(2)}
            </span>
          </button>

          {/* Primary CTA */}
          <button
            type="button"
            disabled={cartState !== 'idle'}
            aria-busy={cartState === 'loading'}
            onClick={handleAddToCart}
            className={`shrink-0 px-5 py-2.5 rounded-full text-obs-bg text-xs font-semibold inline-flex items-center gap-1.5 hover:-translate-y-0.5 hover:shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
              cartState === 'success'
                ? 'bg-obs-green'
                : 'bg-obs-ink hover:bg-obs-ink/90'
            }`}
          >
            <span
              className={`material-symbols-outlined text-base ${
                cartState === 'loading' ? 'animate-obs-spin' : ''
              }`}
              aria-hidden="true"
            >
              {cartState === 'loading'
                ? 'progress_activity'
                : cartState === 'success'
                  ? 'check_circle'
                  : 'shopping_bag'}
            </span>
            <span>
              {cartState === 'loading'
                ? '正在加入...'
                : cartState === 'success'
                  ? '已加入餐车'
                  : pricing.totalBowls > 1
                    ? `加入购物车 (${pricing.totalBowls})`
                    : '加入购物车'}
            </span>
          </button>
        </div>
      </footer>

      {/* Floating Cart Toast */}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-obs-ink text-obs-bg text-xs font-medium shadow-lg flex items-center gap-1.5 animate-sheet-up whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-sm text-emerald-400" aria-hidden="true">
            check_circle
          </span>
          <span>{toastText}</span>
        </div>
      )}

      {/* 售罄 / 超距提示条 */}
      {(activeDish.soldOut || activeDish.outOfRange) && (
        <div className="px-4 py-2 bg-red-50 text-red-700 text-xs text-center font-medium border-t border-red-200">
          {activeDish.soldOut
            ? `菜品已售罄${activeDish.soldOutReason ? ' · ' + activeDish.soldOutReason : ''}`
            : `超出配送范围（当前 ${activeDish.distanceKm ?? 0}km / 限 ${activeDish.deliveryRadiusKm ?? 3}km）`}
        </div>
      )}

      {/* Dish Promotions & Coupons Modal */}
      <PromoModal
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        activities={activities}
        coupons={coupons}
        claimedCouponIds={claimedCouponIds}
        onClaimCoupon={(id) => {
          const ok = onClaimCoupon ? onClaimCoupon(id) : false;
          if (ok) {
            setClaimedCouponIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
          }
        }}
      />
    </div>
  );
}
