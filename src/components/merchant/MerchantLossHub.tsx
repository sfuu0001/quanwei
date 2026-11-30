import React, { useState, useMemo, useEffect } from 'react';
import { publishDomainChange } from '../../utils/realtimeSync';
import {
  Scissors,
  AlertTriangle,
  Flame,
  Plus,
  Scale,
  User,
  Search,
  FileSpreadsheet,
  ArrowRight
} from 'lucide-react';
import { ProcessingLossRecord, LossTrackingRecord } from '../../types';
/* 【阶段 E3】损耗台账按车隔离 */
import { getActiveTruckId } from '../../utils/businessStatusEngine';
import { readTruckScopedList, writeTruckScopedList, TruckScoped } from '../../utils/scopedList';
import { INITIAL_PROCESSING_RECORDS, INITIAL_LOSS_RECORDS } from '../../data/mockEnhancedData';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { DateRangeFilter } from '../common/DateRangeFilter';
import { DateFilterState, resolveDateRange, isWithinRange } from '../../utils/dateFilter';

/* ============================================================================
 * 损耗监控（菜品供应 / 损耗监控）
 * ----------------------------------------------------------------------------
 * 设计底座：INDUSTRIAL PRECISION CONSOLE（与「菜品与多渠道沽清」母版同源）
 * 结构：
 *   ① PageTopDeck   标题 + LIVE / vPROD / SYS_REF + 时间区间 + 主行为
 *   ② MetricsDeck   4 张独立指标卡（出成率 / 初加工损耗 / 高危超损 / 报损总成本）
 *   ③ DeckBar       双通道切换（初加工核算 / 报损登记）+ 检索 + 录入动作
 *   ④ 录入表单      （条件展开，同母版卡片几何）
 *   ⑤ 双通道台账    移动端卡片 + 桌面端方正表格，空态明确
 * 说明：纯皮肤/骨架改造。出成率计算、预警阈值、双通道 state、持久化与域同步逻辑
 *       一字未改；唯一新增为「检索框」（本地过滤，不改变任何写路径）。
 * ========================================================================== */

interface MerchantLossHubProps {
  showToast: (msg: string) => void;
}

const STATUS_META = {
  normal: { label: '合格 NORMAL', badge: 'bg-signal-live-surface text-signal-live-strong border-signal-live-border', text: 'text-signal-live-strong' },
  warning: { label: '关注 WARNING', badge: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber', text: 'text-signal-amber-strong' },
  critical: { label: '超标 CRITICAL', badge: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft', text: 'text-signal-critical-text' }
} as const;

const STATION_LABEL: Record<string, string> = {
  grill: '烧烤档',
  cold: '生鲜档',
  bar: '水吧小吃',
  all: '全店通用'
};

export const MerchantLossHub: React.FC<MerchantLossHubProps> = ({ showToast }) => {
  const [subTab, setSubTab] = useState<'processing' | 'tracking'>('processing');
  // 时间区间筛选（记录 date: 'YYYY-MM-DD HH:mm'）
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: 'all' });
  const dateRange = useMemo(() => resolveDateRange(dateFilter), [dateFilter]);
  // 台账检索（纯前端过滤）
  const [query, setQuery] = useState<string>('');

  // Processing state
  // 【2026-11-19 归一批次二】初加工核算接真持久化（原 useState(INITIAL) 刷新即丢）。
  // 数据键沿用 ProcessingLossView 的 obsidian_processing_loss_records，出肉核算独立 tab 下线后数据不迁移不丢。
  /* 【阶段 E3】初加工损耗按车隔离（读过滤 + 写保留他车） */
  const [processingRecords, setProcessingRecords] = useState<(ProcessingLossRecord & TruckScoped)[]>(() =>
    readTruckScopedList<ProcessingLossRecord & TruckScoped>(
      'obsidian_processing_loss_records', INITIAL_PROCESSING_RECORDS as (ProcessingLossRecord & TruckScoped)[], getActiveTruckId()
    )
  );
  useEffect(() => {
    writeTruckScopedList(
      'obsidian_processing_loss_records', processingRecords, getActiveTruckId(),
      INITIAL_PROCESSING_RECORDS as (ProcessingLossRecord & TruckScoped)[]
    );
    publishDomainChange('inventory', { processingLoss: processingRecords });
  }, [processingRecords]);
  const [isAddingProcessing, setIsAddingProcessing] = useState(false);
  const [newGross, setNewGross] = useState<string>('10.0');
  const [newNet, setNewNet] = useState<string>('7.2');
  const [newMaterial, setNewMaterial] = useState<string>('原切羊后腿肉 (Lamb Leg)');
  const [newUnitPrice, setNewUnitPrice] = useState<string>('76.0');
  const [newStandardRate, setNewStandardRate] = useState<string>('0.75');
  const [newOperator, setNewOperator] = useState<string>('王厨师长');
  const [newReason, setNewReason] = useState<string>('正常去骨去筋膜损耗');

  // Loss Tracking state
  // 【2026-11-09 接线修复】损耗记录持久化（原 useState(INITIAL) 刷新即丢）
  /* 【阶段 E3】损耗记录按车隔离 */
  const [lossRecords, setLossRecords] = useState<(LossTrackingRecord & TruckScoped)[]>(() =>
    readTruckScopedList<LossTrackingRecord & TruckScoped>(
      'obsidian_loss_records', INITIAL_LOSS_RECORDS as (LossTrackingRecord & TruckScoped)[], getActiveTruckId()
    )
  );
  useEffect(() => {
    writeTruckScopedList(
      'obsidian_loss_records', lossRecords, getActiveTruckId(),
      INITIAL_LOSS_RECORDS as (LossTrackingRecord & TruckScoped)[]
    );
    publishDomainChange('inventory', { loss: lossRecords });
  }, [lossRecords]);
  const [isAddingLoss, setIsAddingLoss] = useState(false);
  const [lossItemName, setLossItemName] = useState<string>('蒜蓉炭烤生蚝');
  const [lossCategory, setLossCategory] = useState<'grill' | 'expire' | 'staff' | 'spill' | 'other'>('grill');
  const [lossQty, setLossQty] = useState<string>('2');
  const [lossUnit, setLossUnit] = useState<string>('份');
  const [lossCost, setLossCost] = useState<string>('32');
  const [lossPerson, setLossPerson] = useState<string>('刘烤师');
  const [lossStation, setLossStation] = useState<'grill' | 'cold' | 'bar' | 'all'>('grill');
  const [lossReasonText, setLossReasonText] = useState<string>('炭火过旺表面微焦，主动报损重烤');

  // 时间区间筛选结果（需在两个 records state 声明之后定义）
  const filteredProcessingRecords = useMemo(
    () => processingRecords.filter((r) => isWithinRange(new Date(String(r.date || '')).getTime(), dateRange)),
    [processingRecords, dateRange]
  );
  const filteredLossRecords = useMemo(
    () => lossRecords.filter((r) => isWithinRange(new Date(String(r.date || '')).getTime(), dateRange)),
    [lossRecords, dateRange]
  );

  // 检索叠加（在时间区间之上再过滤一层，仅影响展示）
  const q = query.trim().toLowerCase();
  const shownProcessing = useMemo(
    () =>
      !q
        ? filteredProcessingRecords
        : filteredProcessingRecords.filter((r) =>
            [r.id, r.materialName, r.category, r.operator, r.lossReason]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q))
          ),
    [filteredProcessingRecords, q]
  );
  const shownLoss = useMemo(
    () =>
      !q
        ? filteredLossRecords
        : filteredLossRecords.filter((l) =>
            [l.id, l.itemName, l.categoryLabel, l.responsiblePerson, l.reason]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q))
          ),
    [filteredLossRecords, q]
  );

  // Summary Metrics
  const totalProcessingKg = processingRecords.reduce((acc, r) => acc + r.grossWeight, 0);
  const totalNetKg = processingRecords.reduce((acc, r) => acc + r.netWeight, 0);
  const avgYieldRate = totalProcessingKg > 0 ? (totalNetKg / totalProcessingKg) * 100 : 0;
  const totalProcessingLossAmount = processingRecords.reduce((acc, r) => acc + r.lossAmount, 0);
  const criticalCount = processingRecords.filter((r) => r.status === 'critical').length;
  const totalTrackingLossAmount = lossRecords.reduce((acc, r) => acc + r.estimatedCost, 0);

  // Submit new processing record
  const handleCreateProcessing = (e: React.FormEvent) => {
    e.preventDefault();
    const gross = parseFloat(newGross) || 0;
    const net = parseFloat(newNet) || 0;
    const unitPrice = parseFloat(newUnitPrice) || 0;
    const standardRate = parseFloat(newStandardRate) || 0.75;

    if (gross <= 0 || net <= 0) {
      showToast('请输入有效的毛重与净重！');
      return;
    }

    const yieldRate = net / gross;
    const lossKg = Math.max(0, gross - net);
    const lossAmount = lossKg * unitPrice;
    const lossRate = 1 - yieldRate;

    let status: 'normal' | 'warning' | 'critical' = 'normal';
    if (yieldRate < standardRate - 0.05) {
      status = 'critical';
    } else if (yieldRate < standardRate) {
      status = 'warning';
    }

    const newRecord: ProcessingLossRecord = {
      id: `prc-${Date.now().toString().slice(-4)}`,
      date: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      materialName: newMaterial,
      category: '肉类原料',
      grossWeight: gross,
      netWeight: net,
      yieldRate,
      standardRate,
      lossRate,
      operator: newOperator,
      lossKg,
      unitPrice,
      lossAmount,
      lossReason: newReason,
      notes: status === 'critical' ? '实际出成率显著低于标准，触发高危损耗预警' : '常规初加工核算',
      status
    };

    setProcessingRecords([newRecord, ...processingRecords]);
    setIsAddingProcessing(false);
    showToast(`初加工核算已录入！实际出成率: ${(yieldRate * 100).toFixed(1)}%`);
  };

  // Submit new loss tracking record
  const handleCreateLoss = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(lossQty) || 1;
    const cost = parseFloat(lossCost) || 0;

    const categoryLabels: Record<string, string> = {
      grill: '烧烤制作失误',
      expire: '临期变质报损',
      staff: '员工试吃与赠客',
      spill: '掉地与污染报损',
      other: '其他异常损耗'
    };

    const newLoss: LossTrackingRecord = {
      id: `loss-${Date.now().toString().slice(-4)}`,
      date: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      itemName: lossItemName,
      category: lossCategory,
      categoryLabel: categoryLabels[lossCategory] || '异常损耗',
      quantity: qty,
      unit: lossUnit,
      estimatedCost: cost,
      responsiblePerson: lossPerson,
      station: lossStation,
      reason: lossReasonText,
      isFromRefund: false
    };

    setLossRecords([newLoss, ...lossRecords]);
    setIsAddingLoss(false);
    showToast(`报损登记成功！已计入今日报损成本 ¥${cost.toFixed(2)}`);
  };

  const fieldCls =
    'w-full h-8 bg-page-bg border border-border-main rounded-console px-2.5 font-label-sm text-text-prominent placeholder-text-light-mono focus:outline-none focus:border-dark-container focus:bg-card-bg';
  const labelCls = 'block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1';

  return (
    <div id="merchant-loss-hub" className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* ① PAGE TOP DECK */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <Flame className="w-5 h-5 shrink-0 text-text-prominent" strokeWidth={2} />
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                全维度损耗监控中枢
              </h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border border-signal-live-border rounded-console bg-signal-live-surface">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="flex items-center gap-1 font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-text-muted" />
                v3.9-LOSS
              </span>
              <span className="flex items-center gap-1 font-label-micro text-text-muted uppercase hidden sm:inline">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-text-light-mono" />
                SYS_REF: SZ04-LOSS-HUB
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              初加工出成率核算与全维度报损登记双通道 · 成本直通打烊日结与门店损益
            </p>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            <DateRangeFilter value={dateFilter} onChange={setDateFilter} compact />
            <button
              type="button"
              onClick={() => (subTab === 'processing' ? setIsAddingProcessing(!isAddingProcessing) : setIsAddingLoss(!isAddingLoss))}
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-accent-orange" />
              <span>{subTab === 'processing' ? '录入记录' : '登记报损'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ② METRICS DECK */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-space-md">
        {[
          {
            eyebrow: 'TODAY YIELD RATE',
            title: '今日初加工出成率',
            value: avgYieldRate.toFixed(1),
            unit: '%',
            bar: Math.max(0, Math.min(100, avgYieldRate)),
            barTone: 'bg-signal-live',
            tone: 'text-signal-live-text',
            note: `毛料 ${totalProcessingKg.toFixed(1)}kg / 净料 ${totalNetKg.toFixed(1)}kg`
          },
          {
            eyebrow: 'PROCESSING LOSS',
            title: '初加工损耗金额',
            value: `¥${totalProcessingLossAmount.toFixed(1)}`,
            unit: '',
            bar: Math.min(100, Math.round(totalProcessingLossAmount / 10)),
            barTone: 'bg-status-terracotta',
            tone: 'text-text-prominent',
            note: `累计损耗 ${(totalProcessingKg - totalNetKg).toFixed(1)}kg`
          },
          {
            eyebrow: 'CRITICAL ALERT',
            title: '高危超损预警',
            value: String(criticalCount),
            unit: '项',
            bar: Math.min(100, criticalCount * 25),
            barTone: criticalCount > 0 ? 'bg-signal-critical' : 'bg-text-muted',
            tone: criticalCount > 0 ? 'text-signal-critical' : 'text-text-prominent',
            note: '低于标准阈值 5pp 以上'
          },
          {
            eyebrow: 'TOTAL WRITE-OFF',
            title: '全维度报损总成本',
            value: `¥${totalTrackingLossAmount.toFixed(1)}`,
            unit: '',
            bar: Math.min(100, Math.round(totalTrackingLossAmount / 5)),
            barTone: 'bg-text-prominent',
            tone: 'text-text-prominent',
            note: `已记录 ${lossRecords.length} 笔报损单`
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

      {/* ③ DECK BAR：双通道切换 + 检索 */}
      <section className="w-full bg-card-bg border border-border-main rounded-console">
        <div className="px-space-md py-space-sm flex flex-col lg:flex-row lg:items-center justify-between gap-space-sm">
          <div className="flex items-center gap-1 p-0.5 bg-page-bg border border-border-main rounded-console shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('processing')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 ${
                subTab === 'processing'
                  ? 'bg-dark-container text-white border border-dark-container'
                  : 'text-text-body hover:text-text-prominent hover:bg-card-bg'
              }`}
            >
              <Scissors className="w-3 h-3" />
              <span>
                <span className="sm:hidden">初加工核算</span>
                <span className="hidden sm:inline">初加工出成率核算</span>
              </span>
              <span className={`tabular-nums ${subTab === 'processing' ? 'text-white/60' : 'text-text-light-mono'}`}>
                {processingRecords.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tracking')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 ${
                subTab === 'tracking'
                  ? 'bg-dark-container text-white border border-dark-container'
                  : 'text-text-body hover:text-text-prominent hover:bg-card-bg'
              }`}
            >
              <Flame className="w-3 h-3" />
              <span>
                <span className="sm:hidden">报损登记</span>
                <span className="hidden sm:inline">全维度报损登记</span>
              </span>
              <span className={`tabular-nums ${subTab === 'tracking' ? 'text-white/60' : 'text-text-light-mono'}`}>
                {lossRecords.length}
              </span>
            </button>
          </div>

          <div className="relative flex-1 min-w-0 max-w-xs">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="检索单号 / 原料 / 责任人…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-7 bg-page-bg border border-border-main rounded-console pl-8 pr-2 font-label-micro text-text-prominent placeholder-text-light-mono focus:outline-none focus:border-dark-container focus:bg-card-bg"
            />
          </div>
        </div>
      </section>

      {/* ④ 录入表单：初加工核算 */}
      {isAddingProcessing && subTab === 'processing' && (
        <form
          onSubmit={handleCreateProcessing}
          className="bg-card-bg border border-border-main rounded-console animate-in fade-in duration-fast"
        >
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-2">
            <h4 className="font-headline-sm font-bold text-text-prominent flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-signal-live-strong" />
              <span>录入食材初加工出成率核算单</span>
            </h4>
            <span className="font-label-micro text-text-muted hidden sm:inline">
              系统将根据净重 / 毛重自动计算出肉率与预警
            </span>
          </div>

          <div className="p-space-md grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
            <div>
              <label className={labelCls}>原料名称</label>
              <input type="text" value={newMaterial} onChange={(e) => setNewMaterial(e.target.value)} className={fieldCls} required />
            </div>
            <div>
              <label className={labelCls}>毛料重量 (kg)</label>
              <input type="number" step="0.1" value={newGross} onChange={(e) => setNewGross(e.target.value)} className={`${fieldCls} font-code-sm font-bold tabular-nums`} required />
            </div>
            <div>
              <label className={labelCls}>净料重量 (kg)</label>
              <input type="number" step="0.1" value={newNet} onChange={(e) => setNewNet(e.target.value)} className={`${fieldCls} font-code-sm font-bold tabular-nums`} required />
            </div>
            <div>
              <label className={labelCls}>原料单价 (¥/kg)</label>
              <input type="number" step="1" value={newUnitPrice} onChange={(e) => setNewUnitPrice(e.target.value)} className={`${fieldCls} font-code-sm font-bold tabular-nums`} required />
            </div>
            <div>
              <label className={labelCls}>标准出成率阈值 (0.75 = 75%)</label>
              <input type="number" step="0.01" value={newStandardRate} onChange={(e) => setNewStandardRate(e.target.value)} className={`${fieldCls} font-code-sm font-bold tabular-nums`} required />
            </div>
            <div>
              <label className={labelCls}>责任加工师傅</label>
              <input type="text" value={newOperator} onChange={(e) => setNewOperator(e.target.value)} className={fieldCls} required />
            </div>
            <div className="sm:col-span-3">
              <label className={labelCls}>加工损耗原因与备注</label>
              <input
                type="text"
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                className={fieldCls}
                placeholder="例如：修除多余白色脂肪，去除筋膜损耗"
              />
            </div>
          </div>

          <div className="px-space-md py-1.5 border-t border-border-main bg-page-bg flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setIsAddingProcessing(false)}
              className="h-8 px-3 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              确认核算并入库
            </button>
          </div>
        </form>
      )}

      {/* ④ 录入表单：报损登记 */}
      {isAddingLoss && subTab === 'tracking' && (
        <form onSubmit={handleCreateLoss} className="bg-card-bg border border-border-main rounded-console animate-in fade-in duration-fast">
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-2">
            <h4 className="font-headline-sm font-bold text-text-prominent flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-accent-orange" />
              <span>登记全维度报损记录 (Loss Write-off)</span>
            </h4>
            <span className="font-label-micro text-text-muted hidden sm:inline">已制作退菜将自动关联至此处汇总</span>
          </div>

          <div className="p-space-md grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
            <div>
              <label className={labelCls}>报损品项</label>
              <input type="text" value={lossItemName} onChange={(e) => setLossItemName(e.target.value)} className={fieldCls} required />
            </div>
            <div>
              <label className={labelCls}>报损归属分类</label>
              <select value={lossCategory} onChange={(e) => setLossCategory(e.target.value as any)} className={`${fieldCls} cursor-pointer`}>
                <option value="grill">烧烤制作失误 (grill)</option>
                <option value="expire">临期变质报损 (expire)</option>
                <option value="staff">员工试吃与赠客 (staff)</option>
                <option value="spill">掉地与污染 (spill)</option>
                <option value="other">其他异常损耗 (other)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>所属档口</label>
              <select value={lossStation} onChange={(e) => setLossStation(e.target.value as any)} className={`${fieldCls} cursor-pointer`}>
                <option value="grill">烧烤档 (Grill)</option>
                <option value="cold">凉菜/生鲜档 (Cold)</option>
                <option value="bar">酒水/小吃档 (Bar)</option>
                <option value="all">全店通用</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>报损数量与单位</label>
              <div className="flex gap-1.5">
                <input type="number" step="0.5" value={lossQty} onChange={(e) => setLossQty(e.target.value)} className={`${fieldCls} w-2/3 font-code-sm font-bold tabular-nums`} required />
                <input type="text" value={lossUnit} onChange={(e) => setLossUnit(e.target.value)} className={`${fieldCls} w-1/3`} required />
              </div>
            </div>
            <div>
              <label className={labelCls}>估算成本 (¥)</label>
              <input type="number" step="0.1" value={lossCost} onChange={(e) => setLossCost(e.target.value)} className={`${fieldCls} font-code-sm font-bold tabular-nums`} required />
            </div>
            <div>
              <label className={labelCls}>责任人</label>
              <input type="text" value={lossPerson} onChange={(e) => setLossPerson(e.target.value)} className={fieldCls} required />
            </div>
            <div className="sm:col-span-3">
              <label className={labelCls}>报损详细原因</label>
              <input type="text" value={lossReasonText} onChange={(e) => setLossReasonText(e.target.value)} className={fieldCls} required />
            </div>
          </div>

          <div className="px-space-md py-1.5 border-t border-border-main bg-page-bg flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setIsAddingLoss(false)}
              className="h-8 px-3 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              确认登记报损
            </button>
          </div>
        </form>
      )}

      {/* ⑤ 台账：初加工损耗核算记录 */}
      {subTab === 'processing' && (
        <section className="bg-card-bg border border-border-main rounded-console overflow-hidden">
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <Scissors className="w-4 h-4 shrink-0 text-text-secondary" />
              <span className="font-headline-sm text-text-prominent font-bold truncate">初加工损耗核算记录</span>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase shrink-0">
                {shownProcessing.length} / {processingRecords.length}
              </span>
            </div>
            <span className="font-label-micro text-text-muted uppercase shrink-0 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              合格 / 关注 / 超标三级预警
            </span>
          </div>

          {/* 移动端卡片 */}
          <div className="md:hidden divide-y divide-border-main">
            {shownProcessing.length === 0 ? (
              <div className="p-6 text-center font-label-sm text-text-muted">当前条件下没有初加工核算记录</div>
            ) : (
              shownProcessing.map((r) => {
                const yieldPct = (r.yieldRate * 100).toFixed(1);
                const stdPct = (r.standardRate * 100).toFixed(1);
                const diffPct = ((r.yieldRate - r.standardRate) * 100).toFixed(1);
                const meta = STATUS_META[r.status as keyof typeof STATUS_META] || STATUS_META.normal;

                return (
                  <div key={r.id} className="p-space-md space-y-2 hover:bg-page-bg transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-headline-sm font-bold text-text-prominent block truncate">{r.materialName}</span>
                        <div className="flex items-center gap-1.5 font-label-micro text-text-muted mt-0.5">
                          <span className="font-code-sm">{r.id}</span>
                          <span>·</span>
                          <span>{r.date}</span>
                          <span>·</span>
                          <span className="truncate">{r.category}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`font-code-num font-bold block tabular-nums ${meta.text}`}>{yieldPct}%</span>
                        <span className="font-label-micro text-text-muted tabular-nums">
                          标杆 {stdPct}% · 偏差 {parseFloat(diffPct) > 0 ? `+${diffPct}` : diffPct}%
                        </span>
                      </div>
                    </div>

                    <div className="bg-page-bg rounded-[2px] border border-border-subtle px-2 py-1.5 flex items-center justify-between font-code-sm">
                      <span className="text-text-muted tabular-nums">
                        毛料 <span className="text-text-prominent font-bold">{r.grossWeight}kg</span>
                        <ArrowRight className="w-3 h-3 inline mx-1 text-text-light-mono" />
                        净料 <span className="text-signal-live-strong font-bold">{r.netWeight}kg</span>
                      </span>
                      <span className="text-text-secondary tabular-nums">
                        -{r.lossKg}kg <span className="text-status-terracotta font-bold">(-¥{r.lossAmount.toFixed(1)})</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-micro text-text-muted flex items-center gap-1 truncate">
                        <User className="w-3 h-3" />
                        {r.operator}
                      </span>
                      <span className={`inline-block px-1.5 py-0.5 rounded-console border font-label-micro font-bold whitespace-nowrap ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </div>

                    {r.lossReason && (
                      <p className="font-label-micro text-text-body bg-page-bg border border-border-subtle rounded-[2px] px-2 py-1.5">
                        {r.lossReason}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* 桌面端表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-page-bg text-text-muted border-b border-border-main">
                <tr className="font-label-micro uppercase tracking-wider">
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">单号 / 时间</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">原料名称</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">毛重 → 净重</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">出成率 vs 标准</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">损耗量 &amp; 成本</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">责任人</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">预警状态与原因</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {shownProcessing.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center font-label-sm text-text-muted">
                      当前条件下没有初加工核算记录
                    </td>
                  </tr>
                ) : (
                  shownProcessing.map((r) => {
                    const yieldPct = (r.yieldRate * 100).toFixed(1);
                    const stdPct = (r.standardRate * 100).toFixed(1);
                    const diffPct = ((r.yieldRate - r.standardRate) * 100).toFixed(1);
                    const meta = STATUS_META[r.status as keyof typeof STATUS_META] || STATUS_META.normal;

                    return (
                      <tr key={r.id} className="hover:bg-page-bg transition-colors">
                        <td className="p-2 whitespace-nowrap">
                          <span className="font-code-sm font-bold text-text-prominent block">{r.id}</span>
                          <span className="font-label-micro text-text-muted">{r.date}</span>
                        </td>
                        <td className="p-2 min-w-0">
                          <span className="font-label-sm font-bold text-text-prominent block truncate">{r.materialName}</span>
                          <span className="font-label-micro text-text-muted">{r.category}</span>
                        </td>
                        <td className="p-2 whitespace-nowrap font-code-sm tabular-nums">
                          <span className="text-text-muted">{r.grossWeight}kg</span>
                          <ArrowRight className="w-3 h-3 inline mx-1 text-text-light-mono" />
                          <span className="text-signal-live-strong font-bold">{r.netWeight}kg</span>
                        </td>
                        <td className="p-2 text-right whitespace-nowrap">
                          <span className={`font-code-num font-bold tabular-nums ${meta.text}`}>{yieldPct}%</span>
                          <div className="font-label-micro text-text-muted tabular-nums">
                            标杆 {stdPct}% · {parseFloat(diffPct) > 0 ? `+${diffPct}` : diffPct}%
                          </div>
                        </td>
                        <td className="p-2 text-right whitespace-nowrap">
                          <span className="font-code-sm font-bold text-text-prominent block tabular-nums">-{r.lossKg}kg</span>
                          <span className="font-label-micro text-status-terracotta tabular-nums">
                            ¥{r.lossAmount.toFixed(1)} (@¥{r.unitPrice}/kg)
                          </span>
                        </td>
                        <td className="p-2">
                          <span className="font-label-sm text-text-secondary flex items-center gap-1">
                            <User className="w-3 h-3 text-text-muted" />
                            <span className="truncate">{r.operator}</span>
                          </span>
                        </td>
                        <td className="p-2">
                          <div className="space-y-1">
                            <span className={`inline-block px-1.5 py-0.5 rounded-console border font-label-micro font-bold whitespace-nowrap ${meta.badge}`}>
                              {meta.label}
                            </span>
                            <p className="font-label-micro text-text-muted max-w-xs">{r.lossReason}</p>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ⑤ 台账：全维度报损登记流水 */}
      {subTab === 'tracking' && (
        <section className="bg-card-bg border border-border-main rounded-console overflow-hidden">
          <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-text-secondary" />
              <span className="font-headline-sm text-text-prominent font-bold truncate">全维度报损登记流水</span>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase shrink-0">
                {shownLoss.length} / {lossRecords.length}
              </span>
            </div>
            <span className="font-label-micro text-text-muted uppercase shrink-0">已制作退菜自动联动 · 成本直通日报</span>
          </div>

          {/* 移动端卡片 */}
          <div className="md:hidden divide-y divide-border-main">
            {shownLoss.length === 0 ? (
              <div className="p-6 text-center font-label-sm text-text-muted">当前条件下没有报损登记记录</div>
            ) : (
              shownLoss.map((l) => (
                <div key={l.id} className="p-space-md space-y-2 hover:bg-page-bg transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-headline-sm font-bold text-text-prominent truncate">{l.itemName}</span>
                        {l.isFromRefund && (
                          <span className="font-label-micro px-1 py-0.5 rounded-console border border-signal-critical-border-soft bg-signal-critical-surface text-signal-critical-strong whitespace-nowrap">
                            退菜联动
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 font-label-micro text-text-muted mt-0.5">
                        <span className="font-code-sm">{l.id}</span>
                        <span>·</span>
                        <span>{l.date}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-code-num font-bold text-signal-critical-text block tabular-nums">
                        ¥{l.estimatedCost.toFixed(2)}
                      </span>
                      <span className="font-label-micro text-text-muted tabular-nums">
                        {l.quantity} {l.unit}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block px-1.5 py-0.5 bg-page-bg border border-border-main rounded-console font-label-micro text-text-secondary truncate">
                      {l.categoryLabel} · {STATION_LABEL[l.station] || '—'}
                    </span>
                    <span className="font-label-micro text-text-muted flex items-center gap-1 shrink-0">
                      <User className="w-3 h-3" />
                      {l.responsiblePerson}
                    </span>
                  </div>

                  {l.reason && (
                    <p className="font-label-micro text-text-body bg-page-bg border border-border-subtle rounded-[2px] px-2 py-1.5">
                      {l.reason}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* 桌面端表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-page-bg text-text-muted border-b border-border-main">
                <tr className="font-label-micro uppercase tracking-wider">
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">单号 / 时间</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">报损品项</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">报损分类 &amp; 档口</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">报损数量</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted text-right">估算成本</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">责任人</th>
                  <th className="p-2 font-label-micro uppercase tracking-wider text-text-muted">报损原因</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {shownLoss.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center font-label-sm text-text-muted">
                      当前条件下没有报损登记记录
                    </td>
                  </tr>
                ) : (
                  shownLoss.map((l) => (
                    <tr key={l.id} className="hover:bg-page-bg transition-colors">
                      <td className="p-2 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span className="font-code-sm font-bold text-text-prominent">{l.id}</span>
                          {l.isFromRefund && (
                            <span className="font-label-micro px-1 py-0.5 rounded-console border border-signal-critical-border-soft bg-signal-critical-surface text-signal-critical-strong">
                              退菜联动
                            </span>
                          )}
                        </div>
                        <span className="font-label-micro text-text-muted block">{l.date}</span>
                      </td>
                      <td className="p-2 font-label-sm font-bold text-text-prominent truncate">{l.itemName}</td>
                      <td className="p-2">
                        <span className="inline-block px-1.5 py-0.5 bg-page-bg border border-border-main rounded-console font-label-micro text-text-secondary whitespace-nowrap">
                          {l.categoryLabel}
                        </span>
                        <span className="font-label-micro text-text-muted block mt-0.5">
                          档口 {STATION_LABEL[l.station] || '—'}
                        </span>
                      </td>
                      <td className="p-2 text-right font-code-sm text-text-prominent tabular-nums whitespace-nowrap">
                        {l.quantity} {l.unit}
                      </td>
                      <td className="p-2 text-right font-code-num font-bold text-signal-critical-text tabular-nums whitespace-nowrap">
                        ¥{l.estimatedCost.toFixed(2)}
                      </td>
                      <td className="p-2">
                        <span className="font-label-sm text-text-secondary flex items-center gap-1">
                          <User className="w-3 h-3 text-text-muted" />
                          <span className="truncate">{l.responsiblePerson}</span>
                        </span>
                      </td>
                      <td className="p-2 font-label-sm text-text-body max-w-sm truncate" title={l.reason}>
                        {l.reason}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
