import React, { useMemo, useState } from 'react';
import {
  ChefHat,
  Search,
  Flame,
  Scale,
  ChevronRight,
  Network,
  Layers,
  Clock
} from 'lucide-react';
import { CraftStandardItem } from '../../types';
import { INITIAL_CRAFT_ITEMS } from '../../data/mockEnhancedData';
import { CraftDetailModal } from './CraftDetailModal';

/* ============================================================================
 * 烤串工艺与配方标准（菜品供应 / 工艺配方）
 * ----------------------------------------------------------------------------
 * 设计底座：INDUSTRIAL PRECISION CONSOLE（与「菜品与多渠道沽清」母版同源）
 * 结构：
 *   ① PageTopDeck   标题 + LIVE / vPROD / SYS_REF 徽标组 + 右侧遥测胶囊
 *   ② MetricsDeck   4 张独立指标卡（登记品类 / 标准克重均值 / 平均出肉率 / 平均毛利）
 *   ③ FilterDeck    方正检索条 + 视图切换 + 品类切页
 *   ④ Matrix        卡片拓扑（1/2/3 列自适应，三段式「骨架 + 指标内嵌块 + 动作页脚」）
 * 说明：本次为纯样式/布局改造，数据源与交互行为（筛选、检索、详情弹窗）保持原样。
 *       卡片内「标签 / 数值」一律 flex 双列对齐 + min-w-0 截断，禁止绝对叠压。
 * ========================================================================== */

interface CraftStandardViewProps {
  showToast: (msg: string) => void;
}

/**
 * 品类语义色（7 类 7 色，全部取自 index.css 权威令牌，彼此肉眼可区分）
 * -------------------------------------------------------------------------
 * 原方案里 status-terracotta(#D98F0B) 与 signal-amber(#F59E0B) 几乎同色，
 * 特色内脏类的 slate-blue(#555) 又与 text-text-body(#545454) 完全同色 —— 已重排。
 * 色值同时通过「左侧 2px 色条 + 文字」双重编码，不依赖颜色也能区分（色盲可读）。
 */
type CategoryTone = { badge: string; bar: string };

const CATEGORY_TONE: Record<string, CategoryTone> = {
  烤肉类: {
    badge: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft',
    bar: 'bg-signal-critical'
  },
  海鲜类: {
    badge: 'bg-signal-sky-surface text-signal-sky-strong border-signal-sky-border',
    bar: 'bg-signal-sky-strong'
  },
  蔬菜类: {
    badge: 'bg-status-olive-bg text-status-olive border-status-olive-border',
    bar: 'bg-status-olive'
  },
  豆制品类: {
    badge: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber',
    bar: 'bg-signal-amber'
  },
  主食面点类: {
    badge: 'bg-status-terracotta-bg text-status-terracotta border-status-terracotta-border',
    bar: 'bg-status-terracotta'
  },
  特色网红类: {
    badge: 'bg-slate-blue-bg text-slate-blue border-slate-blue-border',
    bar: 'bg-slate-blue'
  },
  特色内脏类: {
    badge: 'bg-card-bg text-text-prominent border-text-prominent',
    bar: 'bg-text-prominent'
  }
};

const FALLBACK_TONE: CategoryTone = {
  badge: 'bg-page-bg text-text-muted border-border-main',
  bar: 'bg-text-light-mono'
};

/**
 * 穿串/切割要领兜底：按品类派生真实工艺口径。
 * 原实现对所有条目统一输出「中火快烤锁汁」，对生蚝/面点/素食属于错配文案。
 * 无品类命中时返回「—」，不编造工艺。
 */
const threadingFallbackOf = (c: CraftStandardItem): string => {
  const sub = c.subCategory || '';
  const name = c.name || '';
  switch (c.category) {
    case 'seafood':
      return '清蒸/白灼为主，保持鲜甜，避免久烤失水';
    case 'tofu':
      return '中火定型、勤翻面，刷酱后快速收汁';
    case 'veg':
    case 'veggie':
      return '急火快炒/快烤，锁色保脆';
    case 'special':
      if (sub === '面点' || sub === '米制品' || /馒头|吐司|年糕|面包|饼/.test(name)) {
        return '醒发充分，蒸汽定型后短烤上色';
      }
      if (sub === '锡纸类') return '锡纸包烤，封汁锁味，出炉再调口';
      return '—';
    case 'meat':
      return `${c.name}标准工艺，中火快烤锁汁`;
    default:
      return '—';
  }
};

export const CraftStandardView: React.FC<CraftStandardViewProps> = ({ showToast }) => {
  const [styleMode, setStyleMode] = useState<'new' | 'original'>('new');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');

  // Detail Modal state
  const [modalCraft, setModalCraft] = useState<CraftStandardItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Categories matching user's full spec
  const categories = [
    '全部',
    '烤肉类',
    '海鲜类',
    '蔬菜类',
    '豆制品类',
    '主食面点类',
    '特色网红类',
    '特色内脏类'
  ];

  const filteredCrafts = INITIAL_CRAFT_ITEMS.filter((item) => {
    // Category match
    const matchCategory =
      selectedCategory === '全部' ||
      item.categoryName === selectedCategory ||
      (selectedCategory === '烤肉类' && item.category === 'meat') ||
      (selectedCategory === '海鲜类' && item.category === 'seafood') ||
      (selectedCategory === '蔬菜类' && (item.category === 'veg' || item.category === 'veggie')) ||
      (selectedCategory === '豆制品类' && item.category === 'tofu') ||
      (selectedCategory === '主食面点类' && (item.categoryName === '主食面点类' || item.subCategory === '面点' || item.subCategory === '米制品')) ||
      (selectedCategory === '特色网红类' && (item.categoryName === '特色网红类' || item.category === 'special' || item.subCategory === '锡纸类' || item.subCategory === '甜品烤物' || item.subCategory === '特色小吃' || item.subCategory === '卷类')) ||
      (selectedCategory === '特色内脏类' && (item.categoryName === '特色内脏类' || item.subCategory === '禽内脏' || item.subCategory === '羊肉类' || item.name.includes('肠') || item.name.includes('腰') || item.name.includes('心') || item.name.includes('胗')));

    // Search query match
    const q = (searchQuery || globalSearchQuery).trim().toLowerCase();
    const matchSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.categoryName && item.categoryName.toLowerCase().includes(q)) ||
      (item.subCategory && item.subCategory.toLowerCase().includes(q)) ||
      (item.flavorTag && item.flavorTag.toLowerCase().includes(q)) ||
      (item.tasteProfile && item.tasteProfile.toLowerCase().includes(q)) ||
      (item.recommendedPart && item.recommendedPart.toLowerCase().includes(q));

    return matchCategory && matchSearch;
  });

  const handleOpenDetail = (craft: CraftStandardItem) => {
    setModalCraft(craft);
    setIsModalOpen(true);
  };

  /* ---- 派生读数：全部取自数据源真实字段，无写死演示值 ---- */
  const yieldOf = (c: CraftStandardItem) =>
    c.yieldRate == null ? null : c.yieldRate <= 1 ? Math.round(c.yieldRate * 100) : c.yieldRate;
  const skewersOf = (c: CraftStandardItem) =>
    c.skewersPerKg ?? (c.standardWeightG && yieldOf(c) != null
      ? Number((((yieldOf(c) as number) / 100 * 1000) / c.standardWeightG).toFixed(1))
      : null);
  const profitOf = (c: CraftStandardItem) =>
    c.estimatedProfit == null ? null : c.estimatedProfit;

  const deck = useMemo(() => {
    const all = INITIAL_CRAFT_ITEMS;
    const catSet = new Set(all.map((x) => x.categoryName).filter(Boolean));
    const weights = all.map((x) => x.standardWeightG).filter((n) => !!n) as number[];
    const yields = all.map(yieldOf).filter((n): n is number => n != null);
    // 毛利只统计「真实录入了 estimatedProfit」的条目；无成本价的条目一律排除，绝不兜底造数
    const margins = all
      .map((x) => {
        const p = profitOf(x);
        return p != null && x.pricePerSkewer > 0 ? (p / x.pricePerSkewer) * 100 : null;
      })
      .filter((n): n is number => n != null);
    const marginPricedCount = all.filter((x) => profitOf(x) != null).length;
    const avg = (arr: number[], digits = 1) =>
      arr.length === 0 ? null : Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(digits));
    const avgYield = avg(yields, 1);
    return {
      total: all.length,
      catCount: catSet.size,
      avgWeight: avg(weights, 0),
      weightMin: weights.length ? Math.min(...weights) : null,
      weightMax: weights.length ? Math.max(...weights) : null,
      avgYield,
      yieldMin: yields.length ? Math.min(...yields) : null,
      avgMargin: avg(margins, 1),
      marginPricedCount
    };
  }, []);

  return (
    <div
      id="craft-standard-view"
      className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent"
    >
      {/* ① PAGE TOP DECK */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <ChefHat className="w-5 h-5 shrink-0 text-text-prominent" strokeWidth={2} />
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                烤串工艺与配方标准
              </h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-page-bg border-border-main">
                <span className="w-2 h-2 rounded-full bg-text-light-mono" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">LOCAL</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                v3.2-CRAFT
              </span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                SYS_REF: SZ04-CRAFT-SOP
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              出肉率核算与标准克重穿串 SOP · 配方基准为内置静态数据，未接入云端同步
            </p>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Layers className="w-3.5 h-3.5 shrink-0 text-text-secondary" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">REGISTERED SKU</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{deck.total} 项工艺</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Network className="w-3.5 h-3.5 shrink-0 text-text-secondary" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">MATCHED</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{filteredCrafts.length} 项在列</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ② METRICS DECK — 4 张独立指标卡 */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-space-md">
        {[
          {
            eyebrow: 'CATEGORY REGISTER',
            title: '登记品类',
            value: String(deck.catCount),
            unit: '类',
            note: '覆盖烤肉 / 海鲜 / 素食 / 面点',
            bar: 100,
            tone: 'text-text-prominent',
            barTone: 'bg-text-prominent',
            footNote: null as string | null
          },
          {
            eyebrow: 'STANDARD WEIGHT',
            title: '标准克重均值',
            value: deck.avgWeight != null ? String(deck.avgWeight) : '—',
            unit: 'g / 串',
            note:
              deck.weightMin != null && deck.weightMax != null
                ? `区间 ${deck.weightMin}g - ${deck.weightMax}g`
                : '未录标准克重',
            bar: deck.weightMax ? Math.round(((deck.avgWeight ?? 0) / deck.weightMax) * 100) : 0,
            tone: 'text-text-prominent',
            barTone: 'bg-slate-blue',
            footNote: null as string | null
          },
          {
            eyebrow: 'YIELD RATIO',
            title: '平均出肉率',
            value: deck.avgYield != null ? String(deck.avgYield) : '—',
            unit: '%',
            note: deck.yieldMin != null ? `最低标准线 ${deck.yieldMin}%` : '未录出肉率标杆',
            bar: deck.avgYield != null ? Math.max(0, Math.min(100, deck.avgYield)) : 0,
            tone: 'text-signal-live-text',
            barTone: 'bg-signal-live',
            footNote: null as string | null
          },
          {
            eyebrow: 'GROSS MARGIN',
            title: '平均毛利率',
            value: deck.avgMargin != null ? String(deck.avgMargin) : '—',
            unit: '%',
            note:
              deck.avgMargin != null
                ? `按 ${deck.marginPricedCount} 项已录毛利条目核算`
                : '按单串售价与估算毛利核算',
            bar: deck.avgMargin != null ? Math.max(0, Math.min(100, deck.avgMargin)) : 0,
            tone: 'text-status-olive',
            barTone: 'bg-status-olive',
            // 无真实成本价时明确说明，而不是用常数兜底出一个看起来合理的数
            footNote: deck.avgMargin == null ? '未录成本价' : null
          }
        ].map((m) => (
          <article
            key={m.eyebrow}
            className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate">
                {m.eyebrow}
              </span>
            </div>
            <div className="my-space-md">
              <div className="flex items-baseline gap-1">
                <span className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${m.tone}`}>{m.value}</span>
                <span className="font-label-sm text-text-body">{m.unit}</span>
              </div>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">{m.title}</p>
            </div>
            <div className="mt-2 w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
              <div className={`h-full ${m.barTone}`} style={{ width: `${m.bar}%` }} />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <p className="font-label-micro text-text-muted truncate">{m.note}</p>
              {m.footNote && (
                <span className="font-label-micro text-text-muted shrink-0">{m.footNote}</span>
              )}
            </div>
          </article>
        ))}
      </section>

      {/* ③ FILTER DECK */}
      <section className="w-full bg-card-bg border border-border-main rounded-console">
        <div className="px-space-md py-space-sm border-b border-border-main flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="搜索串品 / 原料 / 味型 / 推荐部位…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-page-bg border border-border-main rounded-console pl-8 pr-3 py-1.5 font-label-sm text-text-prominent placeholder-text-light-mono focus:outline-none focus:border-slate-blue-border focus:bg-card-bg"
            />
          </div>
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-1 p-0.5 bg-page-bg border border-border-main rounded-console">
              {(
                [
                  { k: 'new', label: '紧凑视图' },
                  { k: 'original', label: '明细清单' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setStyleMode(opt.k)}
                  className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    styleMode === opt.k
                      ? 'bg-dark-container text-white border border-dark-container'
                      : 'border border-transparent text-text-body hover:text-text-prominent hover:bg-card-bg'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {/* 数据源为静态 INITIAL_CRAFT_ITEMS，无云端/本地同步 —— 文案与静态信号点均不得声称「云端」 */}
            <div className="flex items-center gap-1.5 px-2 h-7 border rounded-console bg-page-bg border-border-main">
              <span className="w-1.5 h-1.5 rounded-full bg-text-light-mono" />
              <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">内置基准</span>
            </div>
          </div>
        </div>

        {/* 品类切页 */}
        <div className="px-space-md py-space-sm flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            const count =
              cat === '全部'
                ? INITIAL_CRAFT_ITEMS.length
                : INITIAL_CRAFT_ITEMS.filter((i) => i.categoryName === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer shrink-0 border flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-dark-container text-white border-dark-container'
                    : 'bg-card-bg text-text-secondary hover:text-text-prominent hover:bg-page-bg border-border-main'
                }`}
              >
                <span>{cat}</span>
                <span className={isSelected ? 'text-white/60' : 'text-text-light-mono'}>{count}</span>
              </button>
            );
          })}
        </div>

        {/* ④ MATRIX */}
        <div className="p-space-md border-t border-border-main">
          {filteredCrafts.length === 0 ? (
            <div className="py-12 flex flex-col items-center gap-2 text-text-muted">
              <Search className="w-6 h-6" />
              <p className="font-label-sm">没有匹配的工艺条目</p>
              <p className="font-label-micro text-text-light-mono">调整品类或清空检索关键词后重试</p>
            </div>
          ) : styleMode === 'new' ? (
            /* --- 紧凑视图：卡片拓扑（1 / 2 / 3 列自适应）--- */
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-space-md console-view-fade-in">
              {filteredCrafts.map((craft) => {
                const yieldVal = yieldOf(craft);
                const skewersPerKgVal = skewersOf(craft);
                const displayFlavor = craft.flavorTag || '未标味型';
                const profitVal = profitOf(craft);
                const marginVal =
                  profitVal != null && craft.pricePerSkewer > 0
                    ? Number(((profitVal / craft.pricePerSkewer) * 100).toFixed(1))
                    : null;
                const tone = CATEGORY_TONE[craft.categoryName] || FALLBACK_TONE;

                return (
                  <article
                    key={craft.id}
                    className="relative overflow-hidden bg-card-bg border border-border-main rounded-console flex flex-col justify-between hover:border-slate-blue-border transition-colors group"
                  >
                    {/* 左侧 2px 品类色条：与文字徽标双重编码，色盲亦可辨析同类 */}
                    <span className={`absolute left-0 top-0 bottom-0 w-0.5 ${tone.bar}`} aria-hidden="true" />
                    <div className="p-space-md pl-[calc(var(--spacing-space-md)+2px)]">
                      {/* 头部：品类徽标 + 味型 + 毛利 */}
                      <div className="flex items-start justify-between gap-space-sm mb-space-sm">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span
                            className={`font-label-micro px-1.5 py-0.5 rounded-console border font-bold uppercase tracking-wider truncate ${tone.badge}`}
                          >
                            {craft.categoryName || '未分类'}
                          </span>
                          {craft.subCategory && (
                            <span className="font-label-micro text-text-muted bg-page-bg border border-border-main px-1.5 py-0.5 rounded-console truncate">
                              {craft.subCategory}
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-label-micro font-bold shrink-0 tabular-nums ${
                            marginVal != null ? 'text-status-olive' : 'text-text-light-mono'
                          }`}
                        >
                          {marginVal != null ? `毛利 ${marginVal}%` : '毛利待核'}
                        </span>
                      </div>

                      {/* 名称 + 味型 */}
                      <div className="flex items-start justify-between gap-space-sm">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(craft)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <h3 className="font-headline-sm text-text-prominent font-bold truncate group-hover:text-slate-blue transition-colors">
                            {craft.name}
                          </h3>
                          <span className="font-label-micro text-text-light-mono uppercase tracking-tight block truncate">
                            {craft.tasteProfile || craft.recommendedPart || '—'}
                          </span>
                        </button>
                        <span className="inline-flex items-center gap-1 font-label-micro px-1.5 py-0.5 rounded-console border border-border-main bg-page-bg text-text-secondary font-bold shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-accent-orange" />
                          {displayFlavor}
                        </span>
                      </div>

                      {/* 价格块 */}
                      <div className="flex items-baseline gap-1.5 mt-1.5">
                        <span className="font-headline-sm font-bold text-text-prominent tabular-nums">
                          ¥{craft.pricePerSkewer.toFixed(2)}
                        </span>
                        <span className="font-label-micro text-text-light-mono">/ 串</span>
                        <span
                          className={`font-label-micro font-bold ml-auto tabular-nums ${
                            profitVal != null ? 'text-status-olive' : 'text-text-light-mono'
                          }`}
                        >
                          {profitVal != null ? `毛利 ¥${profitVal.toFixed(2)}` : '毛利 未录'}
                        </span>
                      </div>

                      {/* 指标内嵌块 —— 三列栅格，标签在上、数值在下，杜绝叠压 */}
                      <div className="bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-main mt-space-sm grid grid-cols-3 gap-2">
                        <div className="flex flex-col min-w-0">
                          <span className="font-label-micro text-text-muted truncate">标准克重</span>
                          <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                            {craft.standardWeightG ? `${craft.standardWeightG} g` : '—'}
                          </span>
                        </div>
                        <div className="flex flex-col min-w-0 border-l border-border-main pl-2">
                          <span className="font-label-micro text-text-muted truncate">出肉率</span>
                          <span className="font-code-sm font-bold text-signal-live-strong mt-0.5 tabular-nums truncate">
                            {yieldVal != null ? `${yieldVal}%` : '—'}
                          </span>
                        </div>
                        <div className="flex flex-col min-w-0 border-l border-border-main pl-2">
                          <span className="font-label-micro text-text-muted truncate">每 kg 出串</span>
                          <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                            {skewersPerKgVal != null ? `${skewersPerKgVal} 串` : '—'}
                          </span>
                        </div>
                      </div>

                      {/* SOP 内嵌块 */}
                      <div className="bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-main mt-1.5 space-y-1">
                        <div className="flex items-center justify-between font-label-micro gap-2">
                          <span className="font-bold text-text-prominent flex items-center gap-1 shrink-0">
                            <Scale className="w-3.5 h-3.5 text-text-secondary" strokeWidth={2} />
                            穿串规格
                          </span>
                          <span className="text-text-body truncate">
                            {craft.piecesPerSkewer ? `${craft.piecesPerSkewer} 块 / 串` : '未录'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between font-label-micro pt-0.5 border-t border-border-main gap-2">
                          <span className="text-text-body flex items-center gap-1 shrink-0">
                            <Flame className="w-3.5 h-3.5 text-accent-orange" strokeWidth={2} />
                            炭火工艺
                          </span>
                          <span className="text-text-secondary truncate">
                            {craft.grillTemp || '—'}
                            {craft.grillTimeMin ? ` · ${craft.grillTimeMin} min` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 动作页脚 */}
                    <div className="px-space-md py-1.5 border-t border-border-main bg-page-bg flex items-center justify-between gap-1.5">
                      <span className="font-label-micro text-text-muted flex items-center gap-1 truncate">
                        <Clock className="w-3 h-3 shrink-0" />
                        腌制 {craft.marinadeRecommendedMin ? `${craft.marinadeRecommendedMin} min` : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(craft)}
                        className="h-7 px-2.5 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                      >
                        <span>工艺详情</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* --- 明细清单：单列全宽（SOP + 理论成本）--- */
            <div className="space-y-space-md console-view-fade-in">
              {filteredCrafts.map((craft) => {
                const yieldVal = yieldOf(craft);
                const skewersPerKgVal = skewersOf(craft);
                const displayFlavor = craft.flavorTag || '未标味型';
                const profitVal = profitOf(craft);
                // 无真实毛利时不下发理论成本，避免「售价 - 兜底毛利」造出一个假成本
                const theoreticalCost =
                  profitVal != null ? `¥${(craft.pricePerSkewer - profitVal).toFixed(2)}` : '—';
                const tone = CATEGORY_TONE[craft.categoryName] || FALLBACK_TONE;

                return (
                  <article
                    key={craft.id}
                    className="relative overflow-hidden w-full bg-card-bg border border-border-main rounded-console hover:border-slate-blue-border transition-colors group"
                  >
                    {/* 左侧 2px 品类色条 */}
                    <span className={`absolute left-0 top-0 bottom-0 w-0.5 ${tone.bar}`} aria-hidden="true" />
                    {/* 头部 */}
                    <div className="px-space-md py-space-sm border-b border-border-main flex items-start justify-between gap-space-md">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(craft)}
                            className="cursor-pointer min-w-0"
                          >
                            <h3 className="font-headline-sm text-text-prominent font-bold group-hover:text-slate-blue transition-colors truncate">
                              {craft.name}
                            </h3>
                          </button>
                          <span
                            className={`font-label-micro px-1.5 py-0.5 rounded-console border font-bold uppercase tracking-wider shrink-0 ${tone.badge}`}
                          >
                            {craft.categoryName || '未分类'}
                          </span>
                          {craft.subCategory && (
                            <span className="font-label-micro text-text-muted bg-page-bg border border-border-main px-1.5 py-0.5 rounded-console shrink-0">
                              {craft.subCategory}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="inline-flex items-center gap-1 font-label-micro px-1.5 py-0.5 rounded-console border border-border-main bg-page-bg text-text-secondary font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-accent-orange" />
                            {displayFlavor}
                          </span>
                          <span className="font-label-micro text-text-light-mono truncate">
                            {craft.tasteProfile || '—'}
                          </span>
                        </div>
                      </div>
                      <span className="font-code-sm font-bold text-signal-live-strong shrink-0 tabular-nums">
                        出肉率 {yieldVal != null ? `${yieldVal}%` : '—'}
                      </span>
                    </div>

                    {/* 指标网格（4 列，标签在上数值在下） */}
                    <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-border-main border-b border-border-main">
                      {[
                        { label: '原料肉名称', value: craft.recommendedPart || craft.name, mono: false },
                        {
                          label: '每串标准克重',
                          value: craft.standardWeightG ? `${craft.standardWeightG} g` : '—',
                          mono: true
                        },
                        {
                          label: '毛肉每 kg 出串',
                          value: skewersPerKgVal != null ? `${skewersPerKgVal} 串` : '—',
                          mono: true
                        },
                        { label: '单串理论成本', value: theoreticalCost, mono: true }
                      ].map((cell) => (
                        <div key={cell.label} className="px-space-md py-1.5 min-w-0">
                          <span className="font-label-micro text-text-muted block truncate">{cell.label}</span>
                          <span
                            className={`block mt-0.5 truncate ${
                              cell.mono
                                ? 'font-code-sm font-bold text-text-prominent tabular-nums'
                                : 'font-label-sm text-text-secondary'
                            }`}
                            title={cell.value}
                          >
                            {cell.value}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* SOP 备注 */}
                    <div className="px-space-md py-space-sm">
                      <div className="bg-page-bg px-2 py-1.5 rounded-console border border-border-main font-label-micro leading-relaxed">
                        <span className="font-bold text-text-prominent mr-1">穿串与切割要领:</span>
                        <span className="text-text-body line-clamp-2">
                          {craft.threadingMethod || craft.cutDirection || threadingFallbackOf(craft)}
                        </span>
                      </div>
                    </div>

                    {/* 页脚 */}
                    <div className="px-space-md py-1.5 border-t border-border-main bg-page-bg flex items-center justify-between gap-space-sm">
                      <div className="flex items-center gap-space-md min-w-0">
                        <span className="font-code-sm font-bold text-text-prominent tabular-nums">
                          ¥{craft.pricePerSkewer.toFixed(2)}
                          <span className="font-label-micro font-normal text-text-muted ml-0.5">/ 串</span>
                        </span>
                        <span
                          className={`font-label-micro font-bold tabular-nums truncate ${
                            profitVal != null ? 'text-status-olive' : 'text-text-light-mono'
                          }`}
                        >
                          {profitVal != null ? `毛利 ¥${profitVal.toFixed(2)}` : '毛利 未录'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(craft)}
                        className="h-7 px-2.5 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                      >
                        <span>查看工艺详情</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Detail Modal Component */}
      {isModalOpen && modalCraft && (
        <CraftDetailModal
          craft={modalCraft}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
};

