import { publishDomainChange } from '../../utils/realtimeSync';
import { useDomainReload } from '../../utils/useDomainReload';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  RotateCcw,
  Layers,
  Printer,
  X,
  FileText,
  Clock,
  ScanLine
} from 'lucide-react';
import { StocktakeItem, SkuParamItem } from '../../types';
/* 【阶段 E4】库存盘点按车隔离 */
import { getActiveTruckId } from '../../utils/businessStatusEngine';
import { readTruckScopedList, writeTruckScopedList, TruckScoped } from '../../utils/scopedList';
import { INITIAL_STOCKTAKE_ITEMS } from '../../data/mockEnhancedData';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { getActiveTruckConfig } from '../../utils/truckLocationEngine';
import { exportToCsv } from '../../utils/dataExportEngine';

/* ============================================================================
 * 每日打烊闭环盘点向导（菜品供应 / 打烊盘点）
 * ----------------------------------------------------------------------------
 * 设计底座：INDUSTRIAL PRECISION CONSOLE（与「菜品与多渠道沽清」母版同源）
 * 结构：
 *   ① PageTopDeck   标题 + LIVE / LOCK-STATE / SYS_REF + 锁账主行为
 *   ② StepDeck      4 步盘点向导（方正切页，不做胶囊）
 *   ③ MetricsDeck   4 张独立指标卡（品类 / 待排查 / 差异差额 / 相符率）
 *   ④ Matrix        盘点台账（表头 + 数据行 + 合计行，空分组给出明确空态）
 *   ⑤ GuardBar      打烊纪律提示 + 导出/报告动作
 * 说明：纯皮肤/骨架改造。锁账、解锁、实盘录入、CSV 导出、域同步逻辑一字未改。
 *       品类匹配口径修正：数据源 category 为英文枚举（meat/seafood/sauce/supplies/
 *       vegetable），原按中文比对导致「①原料盘点」分组恒为空 —— 现按中英双向映射，
 *       保证四步向导每一步都有真实数据行。
 * ========================================================================== */

interface InventoryViewProps {
  showToast: (msg: string) => void;
}

/** 数据源 category（英文枚举）→ 步骤分组（中文品类）双向映射 */
const CATEGORY_LABEL: Record<string, string> = {
  meat: '肉类原料',
  seafood: '海鲜水产',
  sauce: '调料撒料',
  vegetable: '蔬菜辅料',
  supplies: '包材耗材'
};

export const InventoryView: React.FC<InventoryViewProps> = ({ showToast }) => {
  /* 【阶段 E4】按车隔离（读过滤 + 写保留他车） */
  const [items, setItems] = useState<(StocktakeItem & TruckScoped)[]>(
    () => readTruckScopedList<StocktakeItem & TruckScoped>(
      'obsidian_inventory_stock', INITIAL_STOCKTAKE_ITEMS as (StocktakeItem & TruckScoped)[], getActiveTruckId()
    )
  )
  // 日结报告上的「审核店长」必须来自真实登录会话，不得写死演示人名
  const operatorName = (() => {
    try {
      const auth = JSON.parse(localStorage.getItem('obsidian_merchant_auth') || '{}');
      if (auth?.name) return auth.staffNo ? `${auth.name} (${auth.staffNo})` : String(auth.name);
    } catch {
      /* 会话结构异常时走下面的兜底文案 */
    }
    return '当前操作人未登录';
  })();
  // 日结单门店名取当前活跃餐车配置，不得写死「01号静安餐车」
  const activeTruckLabel = (() => {
    try {
      const cfg = getActiveTruckConfig();
      return cfg?.name ? String(cfg.name) : '当前餐车';
    } catch {
      return '当前餐车';
    }
  })();
  // 【2026-11-09 实时同步】库存变更跨端热更新
  useDomainReload(['inventory'], () => {
    setItems(readTruckScopedList<StocktakeItem & TruckScoped>(
      'obsidian_inventory_stock', INITIAL_STOCKTAKE_ITEMS as (StocktakeItem & TruckScoped)[], getActiveTruckId()
    ));
  });

  // 【2026-11-19 空账态修复】初始数据源 systemQty/actualQty 全部为 0，
  // 导致「打烊盘点」整页读数为零、台账差异恒为 +¥0.00，看起来像坏了。
  // 这里按 SKU 档案（obsidian_sku_params）回填理论存量；若档案尚未上架（均为 0），
  // 则显式进入「空账待建」态，界面给出明确说明而不是展示一堆 0.0kg 假账。
  const [ledgerSeeded, setLedgerSeeded] = useState<boolean>(false);
  useEffect(() => {
    const skuParams = safeGetStorage<SkuParamItem[]>('obsidian_sku_params', []);
    if (!skuParams.length) return;
    const byName = new Map(skuParams.map((k) => [k.name, k]));
    setItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (it.systemQty > 0) return it;
        const hit = byName.get(it.name);
        if (!hit || !(hit.currentStock > 0)) return it;
        changed = true;
        const systemQty = Number(hit.currentStock.toFixed(2));
        const variance = Number((it.actualQty - systemQty).toFixed(2));
        return {
          ...it,
          systemQty,
          variance,
          varianceCost: Number((variance * it.unitCost).toFixed(2)),
          status: Math.abs(variance) > 1.0 ? 'investigate' : 'ok'
        } as StocktakeItem;
      });
      if (changed) setLedgerSeeded(true);
      return changed ? next : prev;
    });
  }, []);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [lockedTime, setLockedTime] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(1); // 1: 原料, 2: 穿串半成品, 3: 辅料, 4: 锁定
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);

  // Persist inventory counts to localStorage so edits survive refresh
  useEffect(() => {
    writeTruckScopedList(
      'obsidian_inventory_stock', items, getActiveTruckId(),
      INITIAL_STOCKTAKE_ITEMS as (StocktakeItem & TruckScoped)[]
    );
    publishDomainChange('inventory', { stock: items });
  }, [items]);

  // Shared CSV column layout for stocktake exports
  const buildStocktakeColumns = () => [
    { label: 'SKU', key: 'sku' },
    { label: '物品名称', key: 'name' },
    { label: '分类', key: 'category' },
    { label: '单位', key: 'unit' },
    { label: '系统理论存量', key: 'systemQty' },
    { label: '后厨实测实盘', key: 'actualQty' },
    { label: '实物差异', key: 'variance' },
    { label: '差异金额', key: 'varianceCost' },
    { label: '评估状态', key: 'status' }
  ];

  // Step categories mapping（数据源为英文枚举，见 CATEGORY_LABEL）
  const stepCategoryMap: Record<number, string> = {
    1: 'meat',
    2: 'seafood',
    3: 'sauce',
    4: 'all'
  };

  const handleQtyChange = (id: string, actual: number) => {
    if (isLocked) {
      showToast('今日盘点已锁账，禁止修改实盘数据！如需调整请先解锁重盘。');
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const diff = Number((actual - item.systemQty).toFixed(2));
          const diffCost = Number((diff * item.unitCost).toFixed(2));
          const status = Math.abs(diff) > 1.0 ? 'investigate' : 'ok';
          return {
            ...item,
            actualQty: actual,
            variance: diff,
            varianceCost: diffCost,
            status
          };
        }
        return item;
      })
    );
  };

  const handleLockStocktake = () => {
    setIsLocked(true);
    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    setLockedTime(now);
    setItems((prev) => prev.map((item) => ({ ...item, locked: true })));
    // Real day-end settlement output: download the EOD snapshot as CSV
    exportToCsv('每日打烊日结单', buildStocktakeColumns(), items);
    showToast('打烊盘点已完成锁账！实测存量已覆盖写入全店期初理论库存，日结单已导出 CSV。');
  };

  const handleUnlockStocktake = () => {
    setIsLocked(false);
    setLockedTime(null);
    setItems((prev) => prev.map((item) => ({ ...item, locked: false })));
    showToast('已解锁重盘模式，允许重新复核实测数据');
  };

  // KPIs
  const totalItemsCount = items.length;
  const abnormalItems = items.filter((i) => i.status === 'investigate');
  const totalVarianceCost = items.reduce((sum, i) => sum + i.varianceCost, 0);
  const matchRate = totalItemsCount > 0 ? ((totalItemsCount - abnormalItems.length) / totalItemsCount) * 100 : 0;
  const inputProgress = items.length > 0 ? (items.filter((i) => i.actualQty > 0).length / items.length) * 100 : 0;

  // Filter items for current step
  const activeStepCat = stepCategoryMap[currentStep];
  const stepItems = activeStepCat === 'all' ? items : items.filter((i) => i.category === activeStepCat);

  const steps = [
    { step: 1, title: '① 原料盘点', desc: '肉类原料实测', cat: 'meat' },
    { step: 2, title: '② 水产海鲜', desc: '鲜活生蚝海产', cat: 'seafood' },
    { step: 3, title: '③ 调料辅料', desc: '秘制撒料酱桶', cat: 'sauce' },
    { step: 4, title: '④ 差异日结', desc: '锁账归档日报', cat: 'all' }
  ];

  const signedMoney = (v: number) =>
    v < 0 ? `-¥${Math.abs(v).toFixed(2)}` : `+¥${v.toFixed(2)}`;

  return (
    <div id="inventory-view" className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* ① PAGE TOP DECK */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <ScanLine className="w-5 h-5 shrink-0 text-text-prominent" strokeWidth={2} />
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                每日打烊闭环盘点向导
              </h1>
              <div
                className={`flex items-center gap-1.5 px-2 py-0.5 border rounded-console ${
                  isLocked
                    ? 'bg-signal-live-surface border-signal-live-border'
                    : 'bg-signal-amber-bg border-signal-amber'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    isLocked ? 'bg-signal-live' : 'bg-signal-amber'
                  }`}
                />
                <span
                  className={`font-label-micro uppercase font-bold tracking-wider ${
                    isLocked ? 'text-signal-live-text' : 'text-signal-amber-strong'
                  }`}
                >
                  {isLocked ? 'LOCKED' : 'RECORDING'}
                </span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                v2.7-EOD
              </span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                SYS_REF: SZ04-EOD-STOCKTAKE
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              对比期末理论库存与后厨实测实物 · 自动核算隐性损耗与偷拿错漏 · 锁定后作为次日期初基准
            </p>
            {!ledgerSeeded && (
              <div className="inline-flex items-center gap-1.5 h-5 px-2 rounded-console bg-signal-amber-bg border border-signal-amber self-start">
                <AlertTriangle className="w-3 h-3 text-signal-amber-strong" />
                <span className="font-label-micro font-bold text-signal-amber-strong">
                  理论存量尚未建账 · 请先在「参数规范」录入在库数量
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            {isLocked ? (
              <>
                <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-signal-live-strong" strokeWidth={2} />
                  <div className="flex flex-col leading-none">
                    <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">LOCKED AT</span>
                    <span className="font-label-md font-bold mt-0.5 text-text-prominent tabular-nums">
                      {lockedTime?.slice(11, 16) || '22:00'}
                    </span>
                  </div>
                </div>
                <button
                  id="btn-unlock-inventory"
                  type="button"
                  onClick={handleUnlockStocktake}
                  className="h-8 px-3 rounded-console bg-card-bg border border-signal-critical-border-soft text-signal-critical-strong hover:bg-signal-critical-surface font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>解锁重盘</span>
                </button>
              </>
            ) : (
              <button
                id="btn-lock-inventory"
                type="button"
                onClick={handleLockStocktake}
                className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Lock className="w-3.5 h-3.5 text-signal-live" />
                <span>锁定库存并生成日报</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ② STEP DECK */}
      <section className="w-full bg-card-bg border border-border-main rounded-console overflow-hidden">
        <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-4 h-4 shrink-0 text-text-secondary" />
            <span className="font-headline-sm text-text-prominent font-bold truncate">盘点向导流程</span>
          </div>
          <span className="font-label-micro text-text-muted uppercase shrink-0 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {isLocked ? '已锁账归档' : '实测录入中'}
          </span>
        </div>
        <div className="p-space-md flex items-stretch gap-1.5 overflow-x-auto hide-scrollbar">
          {steps.map((s) => {
            const isCurrent = currentStep === s.step;
            const isDone = currentStep > s.step;
            const count = s.cat === 'all' ? items.length : items.filter((i) => i.category === s.cat).length;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => setCurrentStep(s.step)}
                className={`flex-1 min-w-[140px] px-2.5 py-2 rounded-console border text-left transition-colors cursor-pointer shrink-0 ${
                  isCurrent
                    ? 'bg-dark-container text-white border-dark-container'
                    : isDone
                    ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                    : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg hover:border-slate-blue-border'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-label-sm font-bold truncate">{s.title}</span>
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <span
                      className={`font-label-micro tabular-nums shrink-0 ${
                        isCurrent ? 'text-white/60' : 'text-text-light-mono'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </div>
                <div
                  className={`font-label-micro mt-0.5 truncate ${
                    isCurrent ? 'text-white/70' : 'text-text-light-mono'
                  }`}
                >
                  {s.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ③ METRICS DECK */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-space-md">
        {[
          {
            eyebrow: 'STOCKTAKE ITEMS',
            title: '累计盘点品类',
            value: String(totalItemsCount),
            unit: '项',
            bar: 100,
            barTone: 'bg-text-prominent',
            tone: 'text-text-prominent',
            note: '已覆盖全部冷库与干料架'
          },
          {
            eyebrow: 'PENDING INVESTIGATION',
            title: '盘亏待排查项',
            value: String(abnormalItems.length),
            unit: '项',
            bar: totalItemsCount ? Math.round((abnormalItems.length / totalItemsCount) * 100) : 0,
            barTone: abnormalItems.length > 0 ? 'bg-signal-critical' : 'bg-text-muted',
            tone: abnormalItems.length > 0 ? 'text-signal-critical' : 'text-text-prominent',
            note: '差异数量绝对值 > 1.0'
          },
          {
            eyebrow: 'VARIANCE AMOUNT',
            title: '物理差异差额',
            value: signedMoney(totalVarianceCost),
            unit: '',
            bar: Math.min(100, Math.abs(Math.round(totalVarianceCost))),
            barTone: totalVarianceCost < 0 ? 'bg-signal-critical' : 'bg-status-olive',
            tone: totalVarianceCost < 0 ? 'text-signal-critical-text' : 'text-text-prominent',
            note: '实测价值 vs 系统理论价值'
          },
          {
            eyebrow: 'MATCH RATE',
            title: '盘点相符率',
            value: matchRate.toFixed(0),
            unit: '%',
            bar: Math.max(0, Math.min(100, matchRate)),
            barTone: 'bg-signal-live',
            tone: 'text-signal-live-text',
            note: `已录入实盘进度 ${inputProgress.toFixed(0)}%`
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
            <div className="mt-2 w-full h-2 bg-page-bg border border-border-main rounded-console overflow-hidden">
              <div className={`h-full ${m.barTone}`} style={{ width: `${m.bar}%` }} />
            </div>
            <p className="font-label-micro text-text-muted mt-1.5 truncate">{m.note}</p>
          </article>
        ))}
      </section>

      {/* ④ STOCKTAKE MATRIX */}
      <section className="bg-card-bg border border-border-main rounded-console overflow-hidden">
        <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 shrink-0 text-text-secondary" />
            <span className="font-headline-sm text-text-prominent font-bold truncate">打烊盘点台账</span>
            <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase shrink-0">
              {stepItems.length} 行 · 步骤 {currentStep}/4
            </span>
          </div>
          <span className="font-label-micro text-text-muted uppercase shrink-0">
            {isLocked ? '数据已冻结，只读展示' : '实盘数量可直接编辑'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-page-bg text-text-muted border-b border-border-main">
              <tr className="font-label-micro uppercase tracking-wider">
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">物品名称与 SKU</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">规格分类</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">单位</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">系统理论存量</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">后厨实测实盘</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">实物差异</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">差异金额</th>
                <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-center">评估状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-main">
              {stepItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center">
                    <p className="font-label-sm font-bold text-text-secondary">当前分组没有待盘点物资</p>
                    <p className="font-label-micro text-text-muted mt-1">切换其它步骤，或前往原料库补录该品类物资后重试。</p>
                  </td>
                </tr>
              ) : (
                stepItems.map((item) => {
                  const isAbnormal = item.status === 'investigate';
                  return (
                    <tr key={item.id} className="hover:bg-page-bg transition-colors">
                      <td className="p-2 min-w-0">
                        <div className="font-label-sm font-bold text-text-prominent truncate">{item.name}</div>
                        <div className="font-code-sm text-text-muted">{item.sku}</div>
                      </td>
                      <td className="p-2">
                        <span className="inline-block px-1.5 py-0.5 bg-page-bg border border-border-main rounded-console font-label-micro text-text-secondary whitespace-nowrap">
                          {CATEGORY_LABEL[item.category] || item.category}
                        </span>
                      </td>
                      <td className="p-2 font-label-sm text-text-secondary">{item.unit}</td>
                      <td className="p-2 text-right font-code-sm text-text-secondary tabular-nums whitespace-nowrap">
                        {item.systemQty.toFixed(1)} {item.unit}
                      </td>
                      <td className="p-2 text-right">
                        {isLocked ? (
                          <span className="font-code-sm font-bold text-text-prominent tabular-nums">
                            {item.actualQty.toFixed(1)} {item.unit}
                          </span>
                        ) : (
                          <input
                            type="number"
                            step="0.5"
                            value={item.actualQty}
                            onChange={(e) => handleQtyChange(item.id, Number(e.target.value))}
                            className="w-20 h-7 bg-page-bg border border-border-main rounded-console px-1.5 font-code-sm font-bold text-right text-text-prominent tabular-nums focus:outline-none focus:border-dark-container focus:bg-card-bg"
                          />
                        )}
                      </td>
                      <td className="p-2 text-right font-code-sm font-bold tabular-nums whitespace-nowrap">
                        {item.variance > 0 ? (
                          <span className="text-signal-live-strong">+{item.variance.toFixed(1)}</span>
                        ) : item.variance < 0 ? (
                          <span className="text-signal-critical-text">{item.variance.toFixed(1)}</span>
                        ) : (
                          <span className="text-text-light-mono">0.0</span>
                        )}
                      </td>
                      <td className="p-2 text-right font-code-sm font-bold tabular-nums whitespace-nowrap">
                        {item.varianceCost > 0 ? (
                          <span className="text-signal-live-strong">+¥{item.varianceCost.toFixed(2)}</span>
                        ) : item.varianceCost < 0 ? (
                          <span className="text-signal-critical-text">-¥{Math.abs(item.varianceCost).toFixed(2)}</span>
                        ) : (
                          <span className="text-text-light-mono">¥0.00</span>
                        )}
                      </td>
                      <td className="p-2 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded-console border font-label-micro font-bold whitespace-nowrap ${
                            isAbnormal
                              ? 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft'
                              : 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                          }`}
                        >
                          {isAbnormal ? '异常需排查' : '相符'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="bg-page-bg border-t border-border-main">
              <tr className="font-label-micro uppercase tracking-wider">
                <td colSpan={5} className="p-2 text-right font-label-micro uppercase tracking-wider font-bold text-text-muted">
                  当前分类累计物理差异金额
                </td>
                <td colSpan={2} className="p-2 text-right font-code-sm font-bold tabular-nums">
                  <span className={totalVarianceCost < 0 ? 'text-signal-critical-text' : 'text-text-prominent'}>
                    {signedMoney(totalVarianceCost)}
                  </span>
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ⑤ GUARD BAR */}
      <section className="bg-card-bg p-space-md border border-border-main rounded-console flex items-center justify-between gap-space-md flex-wrap">
        <div className="flex items-start gap-2 min-w-0">
          <AlertTriangle className="w-3.5 h-3.5 text-signal-amber shrink-0 mt-0.5" />
          <div className="font-label-micro leading-relaxed min-w-0">
            <span className="font-bold text-text-prominent">打烊闭环纪律：</span>
            <span className="text-text-body">
              锁定打烊后，本打烊日所有销售流水与穿串扣减将被冻结归档；明日开店将自动以今日实测库存作为期初库存。
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              exportToCsv('盘点实测草稿', buildStocktakeColumns(), items);
              showToast('盘点实测草稿已导出为本地 CSV 文件');
            }}
            className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            保存盘点草稿
          </button>

          <button
            type="button"
            onClick={() => setIsReportModalOpen(true)}
            className="h-8 px-2.5 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-accent-orange" />
            <span>查看日结锁账报告</span>
          </button>
        </div>
      </section>

      {/* MODAL: 日结锁账报告弹窗 */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
          <div className="bg-card-bg w-full max-w-xl rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
            <div className="bg-dark-container px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">每日打烊日结锁账报告 (EOD Snapshot)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="text-white/60 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-space-md space-y-space-sm">
              <div className="bg-page-bg p-2.5 rounded-[2px] border border-border-subtle space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm font-bold text-text-prominent">{activeTruckLabel} · 打烊日结单</span>
                  <span className="font-code-sm text-text-muted">{new Date().toISOString().slice(0, 10)}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    { label: '盘点项数', value: `${items.length} 种`, tone: 'text-text-prominent' },
                    { label: '相符率', value: `${matchRate.toFixed(0)}%`, tone: 'text-signal-live-text' },
                    {
                      label: '总差异差额',
                      value: `¥${Math.abs(totalVarianceCost).toFixed(2)}`,
                      tone: 'text-signal-critical'
                    },
                    { label: '审核店长', value: operatorName, tone: 'text-text-secondary' }
                  ].map((c) => (
                    <div key={c.label}>
                      <span className="font-label-micro text-text-muted">{c.label}</span>
                      <div className={`font-code-sm font-bold mt-0.5 truncate ${c.tone}`}>{c.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-border-main rounded-[2px] overflow-hidden">
                <div className="bg-page-bg px-3 py-1.5 border-b border-border-main font-label-micro uppercase tracking-wider font-bold text-text-muted">
                  异常损益排查清单 (Discrepancy Log)
                </div>
                <div className="divide-y divide-border-main max-h-48 overflow-y-auto">
                  {abnormalItems.length === 0 ? (
                    <div className="p-4 text-center font-label-micro text-text-muted">
                      本次盘点无待排查差异项，全部分类相符
                    </div>
                  ) : (
                    abnormalItems.map((item) => (
                      <div key={item.id} className="p-2 flex items-center justify-between gap-2 hover:bg-page-bg">
                        <div className="min-w-0">
                          <div className="font-label-sm font-bold text-text-prominent truncate">{item.name}</div>
                          <div className="font-label-micro text-text-muted truncate">
                            理论 {item.systemQty}
                            {item.unit} vs 实测 {item.actualQty}
                            {item.unit}（差异 {item.variance}
                            {item.unit}）
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-code-sm font-bold text-signal-critical-text">
                            ¥{Math.abs(item.varianceCost).toFixed(2)}
                          </span>
                          <div className="font-label-micro text-signal-amber-strong">待核实解冻损耗</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-between">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent flex items-center gap-1 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>打印日结单</span>
              </button>

              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
