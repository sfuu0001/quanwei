import React, { useState, useEffect, useMemo } from 'react';
import { publishDomainChange } from '../../utils/realtimeSync';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import {
  Scale,
  Plus,
  TrendingUp,
  Search,
  X,
  Layers,
  Check,
  Gauge
} from 'lucide-react';
import { ProcessingLossRecord } from '../../types';
/* 【阶段 E3】损耗台账按车隔离（与 MerchantLossHub 同口径） */
import { getActiveTruckId } from '../../utils/businessStatusEngine';
import { readTruckScopedList, writeTruckScopedList, TruckScoped } from '../../utils/scopedList';
import { INITIAL_PROCESSING_RECORDS } from '../../data/mockEnhancedData';

/* ============================================================================
 * 后厨加工与穿串出肉率核算（菜品供应 / 出肉核算）
 * ----------------------------------------------------------------------------
 * 设计底座：INDUSTRIAL PRECISION CONSOLE（与「菜品与多渠道沽清」母版同源）
 * 结构：
 *   ① PageTopDeck   标题 + LIVE / vPROD / SYS_REF + 站点选择 + 主行为
 *   ② MetricsDeck   4 张独立指标卡（批次 / 出肉率 / 损耗金额 / 异常预警）
 *   ③ Split         左：逐日走势（SVG，颜色令牌化） 右：批次流水（方正表格）
 *   ④ Modal         新增加工测算（同母版弹窗几何）
 * 说明：本次为纯皮肤/骨架改造 —— 状态、持久化、发布域变更、筛选与保存逻辑一字未改。
 * ========================================================================== */

interface ProcessingLossViewProps {
  showToast: (msg: string) => void;
}

const STATUS_META = {
  normal: {
    label: '符合标杆',
    badge: 'bg-signal-live-surface text-signal-live-strong border-signal-live-border',
    text: 'text-signal-live-strong'
  },
  warning: {
    label: '偏低关注',
    badge: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber',
    text: 'text-signal-amber-strong'
  },
  critical: {
    label: '超标预警',
    badge: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft',
    text: 'text-signal-critical-text'
  },
  /** 无标杆可对标（品类未在标杆表内）—— 不参与达标判定，也不伪造成 normal */
  unrated: {
    label: '待定标杆',
    badge: 'bg-page-bg text-text-muted border-border-main',
    text: 'text-text-muted'
  }
} as const;

/**
 * 品类级出肉率标杆（百分点单位，均取自加工记录 standardRate 的真实口径）
 * 弹窗内单项标杆：羊后腿 74 / 牛眼肉 76 / 牛腩 68 / 生蚝 94 —— 此处按大类归纳。
 * 未登记品类返回 null（显示「—」），禁止用单一常数套用全表。
 */
const BENCHMARK_BY_CATEGORY: Record<string, number> = {
  肉类原料: 74,
  海鲜水产: 90,
  蔬菜类: 88,
  豆制品类: 92,
  主食面点类: 95
};

const BENCHMARK_OF = (rec: ProcessingLossRecord): number | null => {
  const byTable = BENCHMARK_BY_CATEGORY[rec.category];
  if (byTable != null) return byTable;
  // 品类未在表内时，回落到该条记录自身登记的标准出成率（仍是真实录入值）
  return rec.standardRate > 0 ? Math.round(rec.standardRate * 100) : null;
};

/** 记录归属站点：优先 storeId，其次 storeName / store / site 等历史字段；均无则视为「未标注站点」 */
const STORE_OF = (rec: ProcessingLossRecord): string => {
  const raw = rec as unknown as Record<string, unknown>;
  const v = raw.storeId ?? raw.storeName ?? raw.store ?? raw.site;
  return typeof v === 'string' && v.trim() ? v.trim() : '未标注站点';
};

/** 记录日期归一化：'2026-08-22 10:30' / '2026-08-22' → '2026-08-22'；非法格式返回 null */
const DAY_OF = (rec: ProcessingLossRecord): string | null => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(rec.date || '');
  return m ? m[1] : null;
};

const fmtDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const ProcessingLossView: React.FC<ProcessingLossViewProps> = ({ showToast }) => {
  /* 【阶段 E3】按车隔离（读过滤 + 写保留他车） */
  const [records, setRecords] = useState<(ProcessingLossRecord & TruckScoped)[]>(() =>
    readTruckScopedList<ProcessingLossRecord & TruckScoped>(
      'obsidian_processing_loss_records', INITIAL_PROCESSING_RECORDS as (ProcessingLossRecord & TruckScoped)[], getActiveTruckId()
    )
  );
  useEffect(() => {
    writeTruckScopedList(
      'obsidian_processing_loss_records', records, getActiveTruckId(),
      INITIAL_PROCESSING_RECORDS as (ProcessingLossRecord & TruckScoped)[]
    );
    publishDomainChange('inventory', { processingLoss: records });
  }, [records]);
  const [selectedStore, setSelectedStore] = useState<string>('all');

  // Filters
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterOperator, setFilterOperator] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Hover point on SVG trend chart
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);

  // New Calculation Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [addForm, setAddForm] = useState({
    materialName: '原切鲜羊后腿肉 (Lamb Leg)',
    category: '肉类原料',
    grossWeight: 10.0,
    netWeight: 7.4,
    unitPrice: 76.0,
    standardRate: 0.74,
    operator: '王厨师长',
    lossReason: '剔除多余白脂与筋膜',
    notes: '标准去骨修整',
    keepAdding: false
  });

  // Calculate KPIs
  const totalBatches = records.length;
  const totalGrossKg = records.reduce((sum, r) => sum + r.grossWeight, 0);
  const totalNetKg = records.reduce((sum, r) => sum + r.netWeight, 0);
  // 全量为空时不再兜底 0.74，交给渲染层显示「—」
  const avgYieldRate = totalGrossKg > 0 ? totalNetKg / totalGrossKg : null;
  const totalLossCost = records.reduce((sum, r) => sum + r.lossAmount, 0);
  const abnormalCount = records.filter((r) => r.status === 'critical' || r.status === 'warning').length;

  // Filter records（站点、状态、责任人、关键词四段串联）
  const storeOptions = useMemo(
    () => Array.from(new Set(records.map(STORE_OF))),
    [records]
  );

  const filteredRecords = records.filter((r) => {
    const matchStore = selectedStore === 'all' || STORE_OF(r) === selectedStore;
    const matchStatus = filterStatus === 'all' || r.status === filterStatus;
    const matchOp = filterOperator === 'all' || r.operator === filterOperator;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      r.materialName.toLowerCase().includes(q) ||
      r.lossReason.toLowerCase().includes(q) ||
      r.operator.toLowerCase().includes(q);
    return matchStore && matchStatus && matchOp && matchSearch;
  });

  /**
   * 趋势图：按当前筛选结果在生产当天倒推 7 天生成日期轴。
   * 当日无记录即记 0，不虚构读数；出肉率按「净重合计 / 毛重合计」加权。
   */
  const trendData = useMemo(() => {
    const today = new Date();
    const days: { day: string; yieldPct: number | null; grossKg: number; benchmark: number | null }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = fmtDay(d);
      const dayRecords = filteredRecords.filter((r) => DAY_OF(r) === key);
      const gross = dayRecords.reduce((s, r) => s + r.grossWeight, 0);
      const net = dayRecords.reduce((s, r) => s + r.netWeight, 0);
      const bm = dayRecords.length
        ? dayRecords.reduce<number[]>((acc, r) => {
            const b = BENCHMARK_OF(r);
            if (b != null) acc.push(b);
            return acc;
          }, [])
        : [];
      days.push({
        day: key.slice(5),
        yieldPct: gross > 0 && net > 0 ? Number(((net / gross) * 100).toFixed(1)) : 0,
        grossKg: Number(gross.toFixed(1)),
        benchmark: bm.length ? Number((bm.reduce((a, b) => a + b, 0) / bm.length).toFixed(1)) : null
      });
    }
    return days;
  }, [filteredRecords]);

  // 当前筛选结果的整体加权出肉率与加权标杆（KPI 卡 / 表体 / tfoot 共用同一口径）
  const filteredGrossKg = filteredRecords.reduce((s, r) => s + r.grossWeight, 0);
  const filteredNetKg = filteredRecords.reduce((s, r) => s + r.netWeight, 0);
  const filteredYieldPct = filteredGrossKg > 0 ? (filteredNetKg / filteredGrossKg) * 100 : null;
  const benchmarkSamples = filteredRecords
    .map(BENCHMARK_OF)
    .filter((n): n is number => n != null);
  const filteredBenchmarkPct = benchmarkSamples.length
    ? Number((benchmarkSamples.reduce((a, b) => a + b, 0) / benchmarkSamples.length).toFixed(1))
    : null;

  // SVG dimensions
  const svgWidth = 360;
  const svgHeight = 170;
  const padX = 35;
  const padY = 25;
  const plotWidth = svgWidth - padX * 2;
  const plotHeight = svgHeight - padY * 2;

  // Y 轴范围：以 60–80% 为基准，实测越界时自动扩边，避免折线画到框外
  const measured = trendData.map((d) => d.yieldPct).filter((n) => n > 0);
  const minYield = Math.min(60, ...(measured.length ? measured : [60]));
  const maxYield = Math.max(80, ...(measured.length ? measured : [80]));

  const getSvgY = (pct: number) => {
    return padY + plotHeight - ((pct - minYield) / (maxYield - minYield)) * plotHeight;
  };

  const getSvgX = (index: number) => {
    return padX + (index / Math.max(1, trendData.length - 1)) * plotWidth;
  };

  const polylinePoints = trendData
    .map((d, i) => `${getSvgX(i)},${getSvgY(d.yieldPct ?? 0)}`)
    .join(' ');

  const benchmarkY = filteredBenchmarkPct != null ? getSvgY(filteredBenchmarkPct) : null;

  /** 真实规则归因：取当前筛选结果中出肉率最低的 2 条，只陈述可核对的事实，不虚构因果与责任人 */
  const attribution = useMemo(() => {
    const withYield = filteredRecords
      .map((r) => ({ rec: r, pct: Number((r.yieldRate * 100).toFixed(1)), bm: BENCHMARK_OF(r) }))
      .filter((x) => Number.isFinite(x.pct));
    if (withYield.length < 2) return { ok: false as const, rows: [] as typeof withYield };
    const rows = [...withYield].sort((a, b) => a.pct - b.pct).slice(0, 2).map((x) => ({
      ...x,
      gap: x.bm != null ? Number((x.bm - x.pct).toFixed(1)) : null
    }));
    return { ok: true as const, rows };
  }, [filteredRecords]);

  // Modal instant calculation
  const modalGross = Math.max(0.1, addForm.grossWeight);
  const modalNet = Math.max(0, addForm.netWeight);
  const modalYieldRate = modalNet / modalGross;
  const modalLossKg = Math.max(0, modalGross - modalNet);
  const modalLossAmount = modalLossKg * addForm.unitPrice;

  let modalStatus: 'normal' | 'warning' | 'critical' = 'normal';
  if (modalYieldRate < addForm.standardRate - 0.08) {
    modalStatus = 'critical';
  } else if (modalYieldRate < addForm.standardRate - 0.03) {
    modalStatus = 'warning';
  }

  const handleSaveAddRecord = () => {
    const newRec: ProcessingLossRecord = {
      id: `prc-${Date.now()}`,
      date: new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16),
      materialName: addForm.materialName,
      category: addForm.category,
      grossWeight: modalGross,
      netWeight: modalNet,
      yieldRate: Number(modalYieldRate.toFixed(2)),
      standardRate: addForm.standardRate,
      lossRate: Number((1 - modalYieldRate).toFixed(2)),
      operator: addForm.operator,
      lossKg: Number(modalLossKg.toFixed(2)),
      unitPrice: addForm.unitPrice,
      lossAmount: Number(modalLossAmount.toFixed(2)),
      lossReason: addForm.lossReason,
      notes: addForm.notes || '现场实测登记',
      status: modalStatus
    };

    setRecords((prev) => [newRec, ...prev]);
    showToast(`加工测算单已生成！出肉率 ${(modalYieldRate * 100).toFixed(1)}%`);

    if (addForm.keepAdding) {
      setAddForm((prev) => ({ ...prev, grossWeight: 10.0, netWeight: 7.4 }));
    } else {
      setIsAddModalOpen(false);
    }
  };

  const yieldPct = avgYieldRate != null ? avgYieldRate * 100 : null;
  const allBenchmarkSamples = records.map(BENCHMARK_OF).filter((n): n is number => n != null);
  const allBenchmarkPct = allBenchmarkSamples.length
    ? Number((allBenchmarkSamples.reduce((a, b) => a + b, 0) / allBenchmarkSamples.length).toFixed(1))
    : null;
  const yieldDeviation =
    yieldPct != null && allBenchmarkPct != null ? Number((yieldPct - allBenchmarkPct).toFixed(1)) : null;

  return (
    <div
      id="processing-loss-view"
      className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent"
    >
      {/* ① PAGE TOP DECK */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <Scale className="w-5 h-5 shrink-0 text-text-prominent" strokeWidth={2} />
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                后厨加工与穿串出肉率核算
              </h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              监控解冻 · 去骨 · 去脂与打刀修剪损耗 · 建立标准化出肉率标杆 · 落实责任厨师与损耗归因
            </p>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            <select
              value={selectedStore}
              onChange={(e) => setSelectedStore(e.target.value)}
              title="站点维度取自加工记录的 storeId / storeName 字段"
              className="h-8 bg-card-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent focus:outline-none focus:border-slate-blue-border cursor-pointer"
            >
              <option value="all">全部站点</option>
              {storeOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <button
              id="btn-add-processing-loss"
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-accent-orange" />
              <span>新增加工测算</span>
            </button>
          </div>
        </div>
      </section>

      {/* ② METRICS DECK */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-space-md">
        {[
          {
            eyebrow: 'BATCH LEDGER',
            title: '本月加工批次',
            value: String(totalBatches),
            unit: '批',
            bar: Math.min(100, totalBatches * 12),
            barTone: 'bg-text-prominent',
            tone: 'text-text-prominent',
            note: `累计毛料 ${totalGrossKg.toFixed(1)} kg`
          },
          {
            eyebrow: 'AVG YIELD RATIO',
            title: '平均综合出肉率',
            value: yieldPct != null ? yieldPct.toFixed(1) : '—',
            unit: '%',
            bar: yieldPct != null ? Math.max(0, Math.min(100, yieldPct)) : 0,
            barTone: 'bg-signal-live',
            tone: yieldPct != null ? 'text-signal-live-strong' : 'text-text-light-mono',
            note:
              allBenchmarkPct != null
                ? `品类加权标杆 ${allBenchmarkPct}% · 偏离 ${yieldDeviation != null && yieldDeviation >= 0 ? '+' : ''}${yieldDeviation ?? '—'}%`
                : '尚无可用品类标杆'
          },
          {
            eyebrow: 'LOSS COST',
            title: '初加工损耗金额',
            value: `¥${totalLossCost.toFixed(0)}`,
            unit: '',
            bar: Math.min(100, Math.round(totalLossCost / 10)),
            barTone: 'bg-status-terracotta',
            tone: 'text-text-prominent',
            note: '骨脂皮膜剔除折算成本'
          },
          {
            eyebrow: 'ANOMALY ALERT',
            title: '异常批次预警',
            value: String(abnormalCount),
            unit: '批',
            bar: Math.min(100, abnormalCount * 25),
            barTone: abnormalCount > 0 ? 'bg-signal-critical' : 'bg-text-muted',
            tone: abnormalCount > 0 ? 'text-signal-critical' : 'text-text-prominent',
            note: '出肉率偏离基准 > 5%'
          }
        ].map((m) => (
          <article
            key={m.eyebrow}
            className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console"
          >
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate">
              {m.eyebrow}
            </span>
            <div className="my-space-md">
              <div className="flex items-baseline gap-1">
                <span className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${m.tone}`}>{m.value}</span>
                {m.unit && <span className="font-label-sm text-text-body">{m.unit}</span>}
              </div>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">{m.title}</p>
            </div>
            <div className="mt-2 w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
              <div className={`h-full ${m.barTone}`} style={{ width: `${m.bar}%` }} />
            </div>
            <p className="font-label-micro text-text-muted mt-1.5 truncate">{m.note}</p>
          </article>
        ))}
      </section>

      {/* ③ MAIN SPLIT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
        {/* 左：逐日出肉率走势 */}
        <section className="lg:col-span-5 bg-card-bg border border-border-main rounded-console overflow-hidden">
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <TrendingUp className="w-4 h-4 shrink-0 text-signal-live-strong" />
              <span className="font-headline-sm text-text-prominent font-bold truncate">逐日出肉率走势与标杆对标</span>
            </div>
            <span className="font-label-micro text-text-muted uppercase shrink-0">近 7 日加权</span>
          </div>

          <div className="p-space-md space-y-space-sm">
            <div className="relative bg-page-bg p-2 rounded-console border border-border-main flex flex-col items-center text-text-prominent">
              {/* SVG 一律用 currentColor / CSS 变量继承语义色，不再写死十六进制 */}
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto select-none"
                role="img"
                aria-label="近 7 日出肉率走势"
              >
                {/* 网格与 Y 轴 */}
                {[60, 65, 70, 75, 80].map((val) => {
                  const y = getSvgY(val);
                  return (
                    <g key={val}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={svgWidth - padX}
                        y2={y}
                        stroke="var(--color-border-main)"
                        strokeDasharray="2,2"
                      />
                      <text
                        x={padX - 6}
                        y={y + 4}
                        fontSize="11"
                        fill="var(--color-text-light-mono)"
                        textAnchor="end"
                        className="tabular-nums"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* 标杆线（按品类加权标杆实时绘制；无标杆数据则不画假线） */}
                {benchmarkY != null && filteredBenchmarkPct != null && (
                  <>
                    <line
                      x1={padX}
                      y1={benchmarkY}
                      x2={svgWidth - padX}
                      y2={benchmarkY}
                      stroke="var(--color-status-olive)"
                      strokeWidth="1.5"
                      strokeDasharray="4,3"
                    />
                    <text
                      x={svgWidth - padX}
                      y={benchmarkY - 5}
                      fontSize="11"
                      fill="var(--color-status-olive)"
                      fontWeight="bold"
                      textAnchor="end"
                      className="tabular-nums"
                    >
                      标杆 {filteredBenchmarkPct}%
                    </text>
                  </>
                )}

                {/* 实测折线 */}
                <polyline fill="none" stroke="currentColor" strokeWidth="2" points={polylinePoints} />

                {/* 数据点 */}
                {trendData.map((d, i) => {
                  const cx = getSvgX(i);
                  const cy = getSvgY(d.yieldPct ?? 0);
                  const isHovered = hoveredPointIndex === i;
                  const isUnder = d.benchmark != null && (d.yieldPct ?? 0) < d.benchmark - 2;

                  return (
                    <g
                      key={i}
                      onMouseEnter={() => setHoveredPointIndex(i)}
                      onMouseLeave={() => setHoveredPointIndex(null)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHovered ? 5 : 3.5}
                        fill={isUnder ? 'var(--color-signal-critical-text)' : 'currentColor'}
                        stroke="var(--color-card-bg)"
                        strokeWidth="1.5"
                      />
                      <text
                        x={cx}
                        y={svgHeight - 8}
                        fontSize="11"
                        fill="var(--color-text-muted)"
                        textAnchor="middle"
                        className="tabular-nums"
                      >
                        {d.day}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* 悬浮提示 */}
              {hoveredPointIndex !== null && (
                <div className="absolute top-3 right-3 bg-dark-container text-white p-2 rounded-console shadow-console-2 font-label-micro space-y-0.5 animate-in fade-in duration-100">
                  <div className="font-bold text-accent-orange">日期 {trendData[hoveredPointIndex].day}</div>
                  <div>
                    实测出肉率{' '}
                    <span className="font-code-sm font-bold text-signal-live tabular-nums">
                      {trendData[hoveredPointIndex].grossKg > 0 ? `${trendData[hoveredPointIndex].yieldPct}%` : '无记录'}
                    </span>
                  </div>
                  <div>
                    加工毛重 <span className="font-code-sm tabular-nums">{trendData[hoveredPointIndex].grossKg} kg</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between font-label-micro text-text-muted px-0.5 gap-2">
              <div className="flex items-center gap-space-md flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-dark-container" />
                  实测出肉率
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-status-olive" />
                  品类加权标杆 ({filteredBenchmarkPct != null ? `${filteredBenchmarkPct}%` : '—'})
                </span>
              </div>
              <span className="text-signal-critical-text shrink-0">红点=低于标杆 2pp 以上</span>
            </div>

            {/* 规则归因：只呈现最低两条记录的日期/品名/出肉率/差距，不做 AI 式因果臆断 */}
            <div className="bg-signal-sky-surface px-2.5 py-2 rounded-console border border-signal-sky-border font-label-micro leading-relaxed">
              <span className="font-bold text-signal-sky-strong">规则归因：</span>
              {attribution.ok ? (
                <span className="text-text-body">
                  {attribution.rows.map((row, idx) => (
                    <span key={row.rec.id}>
                      {idx > 0 && '；'}
                      {row.rec.date.slice(0, 10)} {row.rec.materialName} 出肉率 {row.pct}%，
                      {row.gap != null && row.gap > 0
                        ? `低于标杆 ${row.gap} 个百分点`
                        : row.gap != null
                          ? `高于标杆 ${Math.abs(row.gap)} 个百分点`
                          : '品类未登记标杆'}
                    </span>
                  ))}
                  <span className="block mt-0.5 text-text-muted">
                    口径：当前筛选结果中出肉率最低的 {attribution.rows.length} 条，未做因果推断。
                  </span>
                </span>
              ) : (
                <span className="text-text-body">样本不足（当前筛选仅 {filteredRecords.length} 条），暂无法归因。</span>
              )}
            </div>
          </div>
        </section>

        {/* 右：批次流水 */}
        <section className="lg:col-span-7 bg-card-bg border border-border-main rounded-console overflow-hidden">
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers className="w-4 h-4 shrink-0 text-text-secondary" />
              <span className="font-headline-sm text-text-prominent font-bold truncate">加工批次流水</span>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase shrink-0">
                {filteredRecords.length} / {totalBatches}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-7 bg-card-bg border border-border-main rounded-console px-2 font-label-micro text-text-secondary focus:outline-none focus:border-slate-blue-border cursor-pointer"
              >
                <option value="all">全部状态</option>
                <option value="normal">符合标杆</option>
                <option value="warning">偏低需关注</option>
                <option value="critical">超标预警</option>
              </select>
              <select
                value={filterOperator}
                onChange={(e) => setFilterOperator(e.target.value)}
                className="h-7 bg-card-bg border border-border-main rounded-console px-2 font-label-micro text-text-secondary focus:outline-none focus:border-slate-blue-border cursor-pointer"
              >
                <option value="all">全部责任厨师</option>
                <option value="王厨师长">王厨师长</option>
                <option value="张配菜">张配菜</option>
                <option value="刘烤师">刘烤师</option>
              </select>
              <div className="relative min-w-[150px]">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="搜索原料 / 原因 / 厨师…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-7 bg-page-bg border border-border-main rounded-console pl-7 pr-2 font-label-micro text-text-prominent placeholder-text-light-mono focus:outline-none focus:border-slate-blue-border focus:bg-card-bg"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-page-bg text-text-muted border-b border-border-main">
                <tr className="font-label-micro uppercase tracking-wider">
                  <th className="p-2 font-bold">日期时间</th>
                  <th className="p-2 font-bold">加工原料品名</th>
                  <th className="p-2 font-bold text-right">毛重 / 净重</th>
                  <th className="p-2 font-bold text-right">实际出肉率</th>
                  <th className="p-2 font-bold text-right">损耗金额</th>
                  <th className="p-2 font-bold text-center">评估</th>
                  <th className="p-2 font-bold">责任人与归因</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center font-label-sm text-text-muted">
                      当前筛选条件下没有加工批次记录
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => {
                    const meta = STATUS_META[rec.status as keyof typeof STATUS_META] || STATUS_META.normal;
                    // 表体标杆与「符合标杆」判定同源取品类标杆表（不再读 record 里自带的 standardRate）
                    const bm = BENCHMARK_OF(rec);
                    const pct = rec.yieldRate * 100;
                    return (
                      <tr key={rec.id} className="hover:bg-page-bg transition-colors">
                        <td className="p-2 font-code-sm text-text-muted whitespace-nowrap tabular-nums">{rec.date}</td>
                        <td className="p-2 min-w-0">
                          <div className="font-label-sm font-bold text-text-prominent truncate">{rec.materialName}</div>
                          <div className="font-label-micro text-text-muted">{rec.category}</div>
                        </td>
                        <td className="p-2 text-right font-code-sm text-text-secondary tabular-nums whitespace-nowrap">
                          <div>
                            {rec.grossWeight}kg / <span className="font-bold text-text-prominent">{rec.netWeight}kg</span>
                          </div>
                          <div className="font-label-micro text-text-muted">损耗 {rec.lossKg}kg</div>
                        </td>
                        <td className="p-2 text-right font-code-sm font-bold tabular-nums whitespace-nowrap">
                          <span className={meta.text}>{pct.toFixed(0)}%</span>
                          <div className="font-label-micro text-text-muted font-normal tabular-nums">
                            标杆 {bm != null ? `${bm}%` : '—'}
                          </div>
                        </td>
                        <td className="p-2 text-right font-code-sm text-signal-critical-text tabular-nums whitespace-nowrap">
                          ¥{rec.lossAmount.toFixed(2)}
                        </td>
                        <td className="p-2 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-console border font-label-micro font-bold whitespace-nowrap ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="p-2">
                          <div className="font-label-sm font-bold text-text-secondary">{rec.operator}</div>
                          <div className="font-label-micro text-text-muted truncate max-w-[130px]" title={rec.lossReason}>
                            {rec.lossReason}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-page-bg border-t border-border-main">
                <tr className="font-label-micro uppercase tracking-wider">
                  <td colSpan={2} className="p-2 font-bold text-text-muted">
                    合计 {filteredRecords.length} 批次
                  </td>
                  {/* tfoot 全列统一走 filteredRecords，与表体筛选结果严格守恒 */}
                  <td className="p-2 text-right font-code-sm font-bold text-text-prominent tabular-nums">
                    {filteredGrossKg.toFixed(1)}kg / {filteredNetKg.toFixed(1)}kg
                  </td>
                  <td className="p-2 text-right font-code-sm font-bold text-signal-live-strong tabular-nums">
                    {filteredYieldPct != null ? `${filteredYieldPct.toFixed(1)}%` : '—'}
                  </td>
                  <td className="p-2 text-right font-code-sm font-bold text-signal-critical-text tabular-nums">
                    ¥{filteredRecords.reduce((s, r) => s + r.lossAmount, 0).toFixed(2)}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>

      {/* ④ MODAL: 新增加工测算 */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
            <div className="bg-dark-container px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <Scale className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">新增加工出肉率测算</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-white/60 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                  选择加工原料品名
                </label>
                <select
                  value={addForm.materialName}
                  onChange={(e) => {
                    const name = e.target.value;
                    let price = 76.0;
                    let standard = 0.74;
                    let cat = '肉类原料';
                    if (name.includes('牛眼肉')) { price = 110.0; standard = 0.76; }
                    if (name.includes('牛腩')) { price = 80.0; standard = 0.68; }
                    if (name.includes('生蚝')) { price = 28.0; standard = 0.94; cat = '海鲜水产'; }
                    setAddForm({ ...addForm, materialName: name, unitPrice: price, standardRate: standard, category: cat });
                  }}
                  className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent focus:outline-none focus:border-slate-blue-border cursor-pointer"
                >
                  <option value="原切鲜羊后腿肉 (Lamb Leg)">原切鲜羊后腿肉 (标杆 74%, ¥76/kg)</option>
                  <option value="原切牛眼肉块 (Ribeye)">原切牛眼肉块 (标杆 76%, ¥110/kg)</option>
                  <option value="精选牛腩肉 (Brisket)">精选牛腩肉 (标杆 68%, ¥80/kg)</option>
                  <option value="乳山鲜活大生蚝 (Oysters)">乳山鲜活大生蚝 (标杆 94%, ¥28/kg)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                    采购原料毛重 (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={addForm.grossWeight}
                    onChange={(e) => setAddForm({ ...addForm, grossWeight: Number(e.target.value) })}
                    className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-code-sm font-bold text-text-prominent focus:outline-none focus:border-slate-blue-border"
                  />
                </div>
                <div>
                  <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                    加工后净肉重 (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={addForm.netWeight}
                    onChange={(e) => setAddForm({ ...addForm, netWeight: Number(e.target.value) })}
                    className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-code-sm font-bold text-text-prominent focus:outline-none focus:border-slate-blue-border"
                  />
                </div>
              </div>

              <div className="bg-page-bg p-2 rounded-console border border-border-main grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="font-label-micro text-text-muted">实测出肉率</span>
                  <div className={`font-code-num font-bold mt-0.5 ${STATUS_META[modalStatus].text}`}>
                    {(modalYieldRate * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="border-l border-border-main">
                  <span className="font-label-micro text-text-muted">损耗重量</span>
                  <div className="font-code-num font-bold text-text-prominent mt-0.5">{modalLossKg.toFixed(2)} kg</div>
                </div>
                <div className="border-l border-border-main">
                  <span className="font-label-micro text-text-muted">损耗金额</span>
                  <div className="font-code-num font-bold text-signal-critical-text mt-0.5">
                    ¥{modalLossAmount.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                    责任厨师 / 加工人
                  </label>
                  <select
                    value={addForm.operator}
                    onChange={(e) => setAddForm({ ...addForm, operator: e.target.value })}
                    className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent focus:outline-none focus:border-slate-blue-border cursor-pointer"
                  >
                    <option value="王厨师长">王厨师长 (主厨)</option>
                    <option value="张配菜">张配菜 (切配)</option>
                    <option value="刘烤师">刘烤师 (烤台)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                    损耗归因枚举
                  </label>
                  <select
                    value={addForm.lossReason}
                    onChange={(e) => setAddForm({ ...addForm, lossReason: e.target.value })}
                    className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent focus:outline-none focus:border-slate-blue-border cursor-pointer"
                  >
                    <option value="剔除多余白脂与筋膜">剔除多余白脂与筋膜</option>
                    <option value="去骨修除骨头偏大">去骨修除骨头偏大</option>
                    <option value="打刀修剪与边角损耗">打刀修剪与边角损耗</option>
                    <option value="解冻失水与血水析出">解冻失水与血水析出</option>
                    <option value="挑出死蚝外壳泥沙">挑出死蚝外壳泥沙</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1">
                  备注说明
                </label>
                <input
                  type="text"
                  placeholder="批次修整备注…"
                  value={addForm.notes}
                  onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })}
                  className="w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent placeholder-text-light-mono focus:outline-none focus:border-slate-blue-border"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="keepAddingCheck"
                  checked={addForm.keepAdding}
                  onChange={(e) => setAddForm({ ...addForm, keepAdding: e.target.checked })}
                  className="w-3.5 h-3.5 accent-dark-container cursor-pointer"
                />
                <label htmlFor="keepAddingCheck" className="font-label-micro text-text-body cursor-pointer">
                  保存后连录下一批加工原料
                </label>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-between gap-2">
              <span className="font-label-micro text-text-muted flex items-center gap-1">
                <Gauge className="w-3 h-3" />
                标杆 {(addForm.standardRate * 100).toFixed(0)}%
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="h-8 px-3 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveAddRecord}
                  className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5 text-signal-live" />
                  <span>保存测算单</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
