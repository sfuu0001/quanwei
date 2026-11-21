import React from 'react';
import { Layers, Warehouse, Truck, AlertTriangle } from 'lucide-react';
import { SkuParamItem } from '../../../types';

interface SkuMetricsStripProps {
  skuList: SkuParamItem[];
  categoryCount?: number;
}

/**
 * 参数规范 · 指标带（母版 INDUSTRIAL PRECISION CONSOLE 骨架）
 * 读数全部来自真实 skuList 派生，无写死演示值。
 */
export const SkuMetricsStrip: React.FC<SkuMetricsStripProps> = ({ skuList, categoryCount }) => {
  const totalSkuCount = skuList.length;
  const inStockList = skuList.filter(
    (s) => s.stockStatus === 'in_stock' || (s.currentStock > 0 && s.stockStatus !== 'out_of_stock' && s.stockStatus !== 'pending_in')
  );
  const pendingInList = skuList.filter((s) => s.stockStatus === 'pending_in');
  const outOfStockList = skuList.filter(
    (s) => s.stockStatus === 'out_of_stock' || (s.currentStock <= 0 && s.stockStatus !== 'pending_in')
  );

  const inStockCount = inStockList.length;
  const pendingInCount = pendingInList.length;
  const outOfStockCount = outOfStockList.length;

  // 均值出肉率：过滤掉缺失（0 / undefined）的样本再求均值，避免兜底值污染
  const yieldSamples = skuList.map((s) => s.standardYieldRate || 0).filter((v) => v > 0);
  const avgYield = yieldSamples.length
    ? (yieldSamples.reduce((sum, v) => sum + v, 0) / yieldSamples.length) * 100
    : 0;
  const totalStockAssetValue = inStockList.reduce(
    (sum, s) => sum + (s.currentStock * s.purchasePrice),
    0
  );
  // 在途货值：在途批次 × 建议补货量 × 采购单价
  const pendingAssetValue = pendingInList.reduce(
    (sum, s) => sum + Math.max(0, s.reorderSuggestion || 0) * s.purchasePrice,
    0
  );
  const catTotal = categoryCount ?? new Set(skuList.map((s) => s.category)).size;
  const inStockRatio = totalSkuCount > 0 ? (inStockCount / totalSkuCount) * 100 : 0;

  const cardCls =
    'bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-visible rounded-console';
  const eyebrowCls =
    'font-label-micro uppercase font-bold tracking-wider text-text-muted truncate flex items-center gap-1.5';
  // 母版 ConsoleMetricsDeck L91 容量条规格
  const trackCls = 'w-full bg-page-bg border border-border-main h-2 overflow-hidden flex rounded-console';

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-space-md">
      {/* 01 维护档案总数 */}
      <div className={cardCls}>
        <div className="flex items-start justify-between gap-space-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate flex items-center gap-1.5">
              <Layers className="w-3 h-3 shrink-0 text-text-muted" />
              ARCHIVE TOTAL
            </span>
            <span className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">维护档案总数</span>
          </div>
          <span className="font-label-micro text-slate-blue uppercase tracking-wider shrink-0">TOTAL</span>
        </div>
        <div className="flex items-baseline gap-2 my-space-md">
          <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-text-prominent">
            {totalSkuCount}
          </span>
          <span className="font-label-sm text-text-body">个 SKU</span>
        </div>
        {/* 总量无真实容量上限，不绘制比例条，只报绝对读数 */}
        <div className={trackCls}>
          <div
            className="h-full bg-dark-container transition-all"
            style={{ width: `${totalSkuCount > 0 ? 100 : 0}%` }}
            title={`TOTAL ${totalSkuCount} 项`}
          />
        </div>
        <div className="font-label-micro text-text-muted mt-1 truncate">
          TOTAL {totalSkuCount} 项 · 覆盖 {catTotal} 大标准原料品类
        </div>
      </div>

      {/* 02 在库现货 */}
      <div className={cardCls}>
        <div className="flex items-start justify-between gap-space-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate flex items-center gap-1.5">
              <Warehouse className="w-3 h-3 shrink-0 text-signal-live-text" />
              IN STOCK
            </span>
            <span className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">在库现货品类</span>
          </div>
          <span className="font-label-micro text-signal-live-text uppercase tracking-wider shrink-0">
            {inStockRatio.toFixed(0)}%
          </span>
        </div>
        <div className="flex items-baseline gap-2 my-space-md">
          <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-signal-live-text">
            {inStockCount}
          </span>
          <span className="font-label-sm text-text-body">种在库</span>
        </div>
        <div className={trackCls}>
          <div
            className="h-full bg-signal-live transition-all"
            style={{ width: `${Math.min(100, inStockRatio)}%` }}
          />
        </div>
        <div className="font-label-micro text-text-muted mt-1 truncate">
          理论在库资产 ¥{totalStockAssetValue.toFixed(1)}
        </div>
      </div>

      {/* 03 待入库 / 在途 */}
      <div className={cardCls}>
        <div className="flex items-start justify-between gap-space-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate flex items-center gap-1.5">
              <Truck className="w-3 h-3 shrink-0 text-signal-amber-strong" />
              INBOUND / PENDING
            </span>
            <span className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">待入库 / 在途</span>
          </div>
          <span className="font-label-micro text-signal-amber-strong uppercase tracking-wider shrink-0">
            TRANSIT
          </span>
        </div>
        <div className="flex items-baseline gap-2 my-space-md">
          <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-signal-amber-strong">
            {pendingInCount}
          </span>
          <span className="font-label-micro text-text-muted">批次在途</span>
        </div>
        <div className={trackCls}>
          <div
            className="h-full bg-signal-amber transition-all"
            style={{ width: `${totalSkuCount > 0 ? Math.min(100, (pendingInCount / totalSkuCount) * 100) : 0}%` }}
          />
        </div>
        <div className="font-label-micro text-text-muted mt-1 truncate">
          {pendingInCount > 0 ? `在途预估货值 ¥${pendingAssetValue.toFixed(1)}` : '当前无在途批次'}
        </div>
      </div>

      {/* 04 未在库 / 缺货告急 */}
      <div className={`${cardCls} ${outOfStockCount > 0 ? 'border-signal-critical-border-soft' : ''}`}>
        <div className="flex items-start justify-between gap-space-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted truncate flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${outOfStockCount > 0 ? 'bg-signal-critical animate-pulse' : 'bg-text-light-mono'}`} />
              EXPIRY / OUT
            </span>
            <span className="font-headline-sm text-text-prominent font-bold mt-0.5 truncate">未在库 / 缺货告急</span>
          </div>
          <AlertTriangle
            className={`w-3.5 h-3.5 shrink-0 ${outOfStockCount > 0 ? 'text-signal-critical-text' : 'text-text-light-mono'}`}
          />
        </div>
        <div className="flex items-baseline gap-2 my-space-md">
          <span
            className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${
              outOfStockCount > 0 ? 'text-signal-critical' : 'text-text-prominent'
            }`}
          >
            {outOfStockCount}
          </span>
          <span className="font-label-sm text-text-body">种缺货</span>
        </div>
        <div className={trackCls}>
          <div
            className="h-full bg-signal-critical transition-all"
            style={{ width: `${totalSkuCount > 0 ? Math.min(100, (outOfStockCount / totalSkuCount) * 100) : 0}%` }}
          />
        </div>
        <div className="font-label-micro text-text-muted mt-1 truncate">
          待处理 {outOfStockCount} 项 · 基准出肉率 {avgYield > 0 ? `${avgYield.toFixed(1)}%` : '—'}
        </div>
      </div>
    </div>
  );
};
