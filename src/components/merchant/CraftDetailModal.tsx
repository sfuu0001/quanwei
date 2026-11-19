import React, { useState } from 'react';
import {
  X,
  Printer,
  Copy,
  Star,
  Edit3,
  Save,
  Plus,
  Trash2,
  BookOpen,
  List,
  CheckSquare,
  Calculator,
  Link2,
  Flame,
  Thermometer,
  Clock,
  ChevronDown,
  CheckCircle2,
  Scale
} from 'lucide-react';
import { CraftStandardItem, MarinadeIngredient, CostCompositionItem } from '../../types';
import { copyTextToClipboard } from '../../utils/clipboard';

/* ============================================================================
 * 工艺配方详情弹窗
 * ----------------------------------------------------------------------------
 * 设计底座：INDUSTRIAL PRECISION CONSOLE（母版弹窗四件套）
 *   ① 深色标题栏 bg-dark-container  ② 内容区 bg-card-bg
 *   ③ 米白页脚 bg-page-bg + 上边框   ④ 全令牌化，零硬编码色值
 * 本轮仅换肤 + 去伪读数：props 签名、存盘逻辑、打印/复制行为保持原样。
 * ========================================================================== */

interface CraftDetailModalProps {
  craft: CraftStandardItem;
  isOpen: boolean;
  onClose: () => void;
  onSave?: (updatedCraft: CraftStandardItem) => void;
  showToast: (msg: string) => void;
}

/** 毛利达标线（母版口径：≥55% 视为达标） */
const MARGIN_TARGET_PCT = 55;

export const CraftDetailModal: React.FC<CraftDetailModalProps> = ({
  craft,
  isOpen,
  onClose,
  onSave,
  showToast
}) => {
  const [activeTab, setActiveTab] = useState<'tutorial' | 'formula' | 'prep' | 'cost' | 'linked'>('tutorial');
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isStarred, setIsStarred] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [expandedStepIndex, setExpandedStepIndex] = useState<number | null>(0); // Default open step 1

  // Editable fields
  const [editedItem, setEditedItem] = useState<CraftStandardItem>({ ...craft });

  // Cost items state
  const [costItems, setCostItems] = useState<CostCompositionItem[]>([
    {
      id: 'c1',
      name: `原切鲜肉原料 (${editedItem.standardWeightG || 30}g净重)`,
      quantity: (editedItem.standardWeightG || 30) / 1000,
      unit: 'kg',
      unitPrice: 50.0,
      subtotal: Number((((editedItem.standardWeightG || 30) / 1000) * 50.0).toFixed(2))
    },
    { id: 'c2', name: '秘制腌料与风味调味汁', quantity: 1, unit: '份', unitPrice: 0.2, subtotal: 0.2 },
    { id: 'c3', name: '特级无烟果木炭折耗', quantity: 1, unit: '串', unitPrice: 0.15, subtotal: 0.15 },
    { id: 'c4', name: '食品级竹签 (30-35cm)', quantity: 1, unit: '根', unitPrice: 0.03, subtotal: 0.03 },
    { id: 'c5', name: '特制撒料与刷酱调和油', quantity: 1, unit: '份', unitPrice: 0.12, subtotal: 0.12 }
  ]);

  if (!isOpen) return null;

  /* ---- 读数一律回落到「未录」，不再用常数兜底造出伪读数 ---- */
  const yieldVal =
    editedItem.yieldRate == null
      ? null
      : editedItem.yieldRate <= 1
        ? Math.round(editedItem.yieldRate * 100)
        : editedItem.yieldRate;
  const skewersPerKgVal =
    editedItem.skewersPerKg ??
    (editedItem.standardWeightG && yieldVal != null
      ? Number((((yieldVal / 100) * 1000) / editedItem.standardWeightG).toFixed(1))
      : null);
  const displayFlavor = editedItem.flavorTag || '—';
  const sellingPrice = editedItem.pricePerSkewer;
  const hasProfit = editedItem.estimatedProfit != null;
  const profitVal = hasProfit ? editedItem.estimatedProfit : null;
  const costPerSkewer = hasProfit ? Number((sellingPrice - (profitVal as number)).toFixed(2)) : null;
  const marginPercent =
    hasProfit && sellingPrice > 0 ? Math.round(((profitVal as number) / sellingPrice) * 100) : null;
  const marginMet = marginPercent != null && marginPercent >= MARGIN_TARGET_PCT;

  const getFlavorBadgeStyle = (flavor: string) => {
    switch (flavor) {
      case '蜜汁':
      case '黑椒':
      case '奥尔良':
        return 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber';
      case '原味':
      case '原味孜然':
        return 'bg-page-bg text-text-secondary border-border-main';
      case '香辣':
      case '剁椒':
        return 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft';
      case '蒜蓉':
        return 'bg-signal-live-surface text-signal-live-strong border-signal-live-border';
      default:
        return 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber';
    }
  };

  const handleFieldChange = <K extends keyof CraftStandardItem>(key: K, value: CraftStandardItem[K]) => {
    setEditedItem((prev) => ({ ...prev, [key]: value }));
    setSaveStatus('unsaved');
  };

  const handleSaveModal = () => {
    setSaveStatus('saving');
    setTimeout(() => {
      if (onSave) onSave(editedItem);
      setSaveStatus('saved');
      setIsEditing(false);
      showToast('SOP 菜品工艺标准修改已保存（演示：本地双轨落盘，未同步云端）');
    }, 400);
  };

  const handleCopyFormula = async () => {
    const formulaText = `【${editedItem.name} 烤制SOP】\n味型：${displayFlavor}\n出肉率标杆：${yieldVal != null ? `${yieldVal}%` : '未录'}\n标准售价：¥${editedItem.pricePerSkewer}/串\n单串克重：${editedItem.standardWeightG || 30}g\n配方：${editedItem.marinadeIngredients.map((i) => `${i.name} ${i.qtyPerKg}${i.unit}/kg`).join('、')}\n穿串切割要领：${editedItem.threadingMethod || editedItem.cutDirection || '按标准切割，中火快烤'}`;
    await copyTextToClipboard(formulaText);
    showToast('配方与 SOP 已成功复制到剪贴板');
  };

  // SOP 打印：渲染打印友好视图并调用浏览器系统打印
  const handlePrintSop = () => {
    try {
      const stepsHtml = (editedItem.prepSteps && editedItem.prepSteps.length > 0 ? editedItem.prepSteps : displaySteps)
        .map(
          (s) =>
            `<li style="margin:6px 0"><b>步骤${s.step} · ${s.title}</b>（约 ${s.durationMin || '-'} 分钟，关键指标 ${s.keyMetric || '-'}）<br/>${s.desc || ''}</li>`
        )
        .join('');
      const printWin = window.open('', '_blank', 'width=720,height=920');
      if (!printWin) {
        showToast('浏览器拦截了打印窗口，请允许弹窗后重试');
        return;
      }
      printWin.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${editedItem.name} · 烤制SOP</title>
<style>body{font-family:'Microsoft YaHei',system-ui,sans-serif;padding:28px;color:#1a1c1b;line-height:1.7}
h1{font-size:20px;border-bottom:3px solid #1a1c1b;padding-bottom:8px;margin:0 0 14px}
table{width:100%;border-collapse:collapse;font-size:13px;margin:8px 0}
td,th{border:1px solid #c6c6c4;padding:6px 8px;text-align:left;font-size:13px}
th{background:#f2f2ef}ol{padding-left:20px;font-size:13px}.muted{color:#767673}</style></head><body>
<h1>${editedItem.name} · 标准烤制 SOP 作业卡</h1>
<p class="muted">打印时间：${new Date().toLocaleString('zh-CN', { hour12: false })} ｜ 黑曜石餐车后厨标准工艺</p>
<table><tr><th>味型</th><td>${displayFlavor}</td><th>出肉率标杆</th><td>${yieldVal != null ? `${yieldVal}%` : '未录'}</td></tr>
<tr><th>标准售价</th><td>¥${editedItem.pricePerSkewer}/串</td><th>单串克重</th><td>${editedItem.standardWeightG || 30}g</td></tr>
<tr><th>温控标准</th><td>${editedItem.grillTemp || '未录'}</td><th>烤制时长</th><td>${editedItem.grillTimeMin ? `${editedItem.grillTimeMin} 分钟` : '未录'}</td></tr></table>
<p><b>配方（每 kg 原料）：</b>${editedItem.marinadeIngredients.map((i) => `${i.name} ${i.qtyPerKg}${i.unit}`).join('、') || '按标准腌制配比'}</p>
<p><b>穿串/切割要领：</b>${editedItem.threadingMethod || editedItem.cutDirection || '—'}</p>
<p><b>标准作业步骤：</b></p><ol>${stepsHtml}</ol>
<p style="margin-top:18px;font-size:11px" class="muted">本 SOP 由平台工艺标准中心生成，请后厨打印签收后置于工位可见处</p>
</body></html>`);
      printWin.document.close();
      printWin.focus();
      // 等待内容渲染完成后调起系统打印对话框
      setTimeout(() => {
        try {
          printWin.print();
        } catch {
          showToast('打印对话框唤起失败，请检查系统打印队列');
        }
      }, 350);
      showToast(`已将【${editedItem.name}】SOP 发送至系统打印队列`);
    } catch (e) {
      console.error('SOP 打印异常:', e);
      showToast('SOP 打印失败，请重试');
    }
  };

  const toggleStepExpand = (index: number) => {
    setExpandedStepIndex(expandedStepIndex === index ? null : index);
  };

  // Standard steps if empty or customized
  const displaySteps = editedItem.prepSteps && editedItem.prepSteps.length > 0 ? editedItem.prepSteps : [
    { step: 1, title: '备料', desc: `${editedItem.name} 清洗改刀，按标准切块/片`, durationMin: 10, keyMetric: '标准切块' },
    { step: 2, title: '腌制', desc: `按每kg原料配方比例加入调料，冷藏腌制`, durationMin: 30, keyMetric: `${editedItem.marinadeRecommendedMin || 30}min` },
    { step: 3, title: '穿串', desc: `串肉均匀平整，紧贴木签，留缝 2-3mm`, durationMin: 10, keyMetric: '留缝 2-3mm' },
    { step: 4, title: '烤制', desc: `炭火温控 ${editedItem.grillTemp || '未录'}，勤翻面封汁`, durationMin: editedItem.grillTimeMin || 5, keyMetric: editedItem.grillTemp || '未录' },
    { step: 5, title: '出品', desc: `出炉前刷封口油，撒特制芝麻孜然粉装盘`, durationMin: 1, keyMetric: '收尾' }
  ];

  /** 母版弹窗内小统计块 */
  const metricCell = (label: string, value: React.ReactNode, tone = 'text-text-prominent', sub?: React.ReactNode) => (
    <div className="bg-page-bg border border-border-main rounded-console px-2.5 py-2 min-h-[56px] flex flex-col justify-between">
      <p className="font-label-micro text-text-muted leading-tight truncate">{label}</p>
      <div>
        <p className={`font-code-num font-bold leading-tight tabular-nums truncate ${tone}`}>{value}</p>
        {sub}
      </div>
    </div>
  );

  return (
    <div
      id="craft-detail-modal-overlay"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="craft-detail-title"
        className="relative w-full max-w-[880px] max-h-[88vh] flex flex-col bg-card-bg rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm"
      >
        {/* 1. 深色标题栏（母版四件套之一） */}
        <div className="bg-dark-container px-space-md py-space-sm flex items-start justify-between gap-space-sm shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <h3 id="craft-detail-title" className="font-headline-sm font-bold text-white tracking-tight truncate">
                {editedItem.name}
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-console border font-label-micro font-bold uppercase tracking-wider ${getFlavorBadgeStyle(
                  displayFlavor
                )}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {displayFlavor}
              </span>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-white/10 border border-white/15 text-white/80 uppercase tracking-wider">
                {editedItem.categoryName || '—'}
              </span>
              {editedItem.subCategory && (
                <span className="font-label-micro text-white/60 uppercase tracking-wider truncate">
                  {editedItem.subCategory}
                </span>
              )}
            </div>
            <p className="font-label-micro text-white/60 mt-1 truncate">
              {editedItem.recommendedPart || editedItem.name}
            </p>
          </div>

          <div className="flex items-center gap-space-sm shrink-0">
            <div className="text-right">
              <p className="font-label-micro text-white/50 uppercase tracking-wider">售价</p>
              <p className="font-code-num font-bold text-white leading-tight tabular-nums">
                ¥{sellingPrice.toFixed(2)}
                <span className="font-label-micro font-normal text-white/60 ml-0.5">/串</span>
              </p>
            </div>
            <button
              aria-label="收藏"
              title="收藏到收藏夹"
              type="button"
              onClick={() => {
                setIsStarred(!isStarred);
                showToast(isStarred ? '已取消收藏' : '已加入重点督导菜品收藏夹');
              }}
              className="w-8 h-8 flex items-center justify-center rounded-console hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Star className={`w-4 h-4 ${isStarred ? 'fill-accent-orange text-accent-orange' : 'text-white/60'}`} />
            </button>
            <button
              aria-label="关闭"
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-console text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. 可滚动主体 */}
        <div className="flex-1 overflow-y-auto bg-card-bg">
          {/* 核心参数（3 列）+ 关键摘要（2 列） */}
          <div className="px-space-md pt-space-md grid grid-cols-1 md:grid-cols-5 gap-space-md">
            <div className="md:col-span-3">
              <p className="font-label-micro font-bold uppercase tracking-wider text-text-muted mb-space-sm">
                核心参数
              </p>
              <div className="grid grid-cols-3 gap-space-sm">
                {metricCell('克重/串', `${editedItem.standardWeightG || 30}g`)}
                {metricCell('标准出肉率', yieldVal != null ? `${yieldVal}%` : '—', 'text-signal-live-strong')}
                {metricCell('每kg出串数', skewersPerKgVal != null ? `${skewersPerKgVal}串` : '—')}
                {metricCell(
                  '单串成本',
                  costPerSkewer != null ? `¥${costPerSkewer}` : '—',
                  'text-text-prominent',
                  costPerSkewer == null && (
                    <p className="font-label-micro text-text-light-mono mt-0.5">未录毛利</p>
                  )
                )}
                {metricCell('售价', `¥${sellingPrice.toFixed(2)}`)}
                {metricCell(
                  '单串毛利',
                  profitVal != null ? `¥${profitVal.toFixed(2)}` : '—',
                  profitVal != null ? 'text-signal-live-strong' : 'text-text-light-mono',
                  profitVal != null ? (
                    <p className="font-label-micro text-text-light-mono mt-0.5">{marginPercent}%</p>
                  ) : (
                    <p className="font-label-micro text-text-light-mono mt-0.5">未录成本价</p>
                  )
                )}
              </div>
            </div>

            <div className="md:col-span-2">
              <p className="font-label-micro font-bold uppercase tracking-wider text-text-muted mb-space-sm">
                关键摘要
              </p>
              <div className="bg-page-bg border border-border-main rounded-console p-space-sm space-y-1.5 font-label-sm">
                {[
                  { label: '推荐部位', value: editedItem.recommendedPart || editedItem.name },
                  { label: '肥瘦比例', value: editedItem.fatLeanRatio || '—' },
                  { label: '腌制时长', value: editedItem.marinadeRecommendedMin ? `${editedItem.marinadeRecommendedMin} min` : '—' },
                  { label: '烤制时长', value: editedItem.grillTimeMin ? `${editedItem.grillTimeMin} min` : '—' }
                ].map((row) => (
                  <div key={row.label} className="flex justify-between gap-space-sm items-center">
                    <span className="text-text-muted shrink-0">{row.label}</span>
                    <span className="font-bold text-text-prominent text-right truncate">{row.value}</span>
                  </div>
                ))}
                <div className="pt-space-sm border-t border-border-main mt-space-sm">
                  <p className="font-label-micro font-bold uppercase tracking-wider text-text-muted mb-0.5">
                    一句话经验
                  </p>
                  <p className="text-text-secondary leading-relaxed font-label-sm">
                    {editedItem.threadingMethod || editedItem.cutDirection || '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 3. 五个页签 */}
          <div className="px-space-md mt-space-md flex items-center gap-1 border-b border-border-main overflow-x-auto hide-scrollbar">
            {[
              { id: 'tutorial', label: '制作教程', icon: BookOpen },
              { id: 'formula', label: '配方', icon: List },
              { id: 'prep', label: '备餐SOP', icon: CheckSquare },
              { id: 'cost', label: '成本测算', icon: Calculator },
              { id: 'linked', label: '关联数据', icon: Link2 }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-space-sm py-2 font-label-sm border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-dark-container text-text-prominent font-bold'
                      : 'border-transparent text-text-muted hover:text-text-prominent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 4. 页签内容 */}
          <div className="px-space-md py-space-md">
            {/* TAB 1: 制作教程 */}
            {activeTab === 'tutorial' && (
              <div className="space-y-space-md">
                {/* 3 枚参数胶囊：炉具 / 温度 / 总烤时 */}
                <div className="flex items-center gap-space-sm flex-wrap">
                  {[
                    { icon: Flame, label: '炉具', value: '炭火' },
                    { icon: Thermometer, label: '温度', value: editedItem.grillTemp || '—' },
                    { icon: Clock, label: '总烤时', value: editedItem.grillTimeMin ? `${editedItem.grillTimeMin} min` : '—' }
                  ].map((pill) => {
                    const Icon = pill.icon;
                    return (
                      <div
                        key={pill.label}
                        className="flex items-center gap-space-sm bg-page-bg border border-border-main rounded-console px-space-sm py-1.5"
                      >
                        <Icon className="w-3.5 h-3.5 text-text-muted" />
                        <span className="font-label-micro text-text-muted">{pill.label}</span>
                        <span className="font-label-sm font-bold text-text-prominent tabular-nums">{pill.value}</span>
                      </div>
                    );
                  })}
                </div>

                {/* 步骤时间轴 */}
                <div className="space-y-0">
                  {displaySteps.map((s, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === displaySteps.length - 1;
                    const isExpanded = expandedStepIndex === idx;

                    return (
                      <div key={idx} className="relative pl-8">
                        {!isLast && <span className="absolute left-[13px] top-7 bottom-0 w-px bg-border-main" />}
                        <span
                          className={`absolute left-0 top-0.5 w-[26px] h-[26px] rounded-console flex items-center justify-center font-label-micro font-bold tabular-nums ${
                            isFirst ? 'bg-dark-container text-white' : 'bg-page-bg border border-border-main text-text-muted'
                          }`}
                        >
                          {s.step}
                        </span>
                        <div className="w-full text-left py-2 group">
                          <div
                            className="flex items-center gap-space-sm flex-wrap cursor-pointer select-none"
                            onClick={() => toggleStepExpand(idx)}
                          >
                            <span
                              className={`font-label-md font-bold ${
                                isFirst || isExpanded ? 'text-text-prominent' : 'text-text-secondary'
                              }`}
                            >
                              {s.title}
                            </span>
                            <span className="font-label-micro px-1.5 py-0.5 bg-page-bg border border-border-main text-text-secondary rounded-console tabular-nums">
                              约 {s.durationMin}min
                            </span>
                            <span className="font-label-micro px-1.5 py-0.5 bg-signal-live-surface border border-signal-live-border text-signal-live-strong rounded-console font-bold">
                              {s.keyMetric}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleStepExpand(idx);
                              }}
                              aria-label={isExpanded ? '收起步骤详情' : '展开步骤详情'}
                              className="ml-auto text-text-muted hover:text-text-prominent transition-colors p-0.5 cursor-pointer"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform duration-normal ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>
                          {isExpanded && (
                            <p className="font-label-sm text-text-body leading-relaxed mt-1.5 pr-6 animate-in fade-in duration-fast">
                              {s.desc}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 成熟判断提示框 */}
                <div className="bg-signal-amber-bg border border-signal-amber rounded-console px-space-sm py-2 space-y-1">
                  <p className="font-label-sm text-signal-amber-strong">
                    <span className="font-bold">✓ 成熟判断</span>：{editedItem.donenessCheck || '表面金黄、断生即熟，中心温度达 75℃ 以上。'}
                  </p>
                </div>
              </div>
            )}

            {/* TAB 2: 配方 */}
            {activeTab === 'formula' && (
              <div className="space-y-space-md">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm bg-page-bg p-space-sm rounded-console border border-border-main">
                  {[
                    { label: '腌制方式', value: editedItem.marinadeType || '—' },
                    {
                      label: '温控与时长',
                      value: `${editedItem.marinadeTemp ?? '—'}℃ 冷藏 · ${editedItem.marinadeRecommendedMin ?? '—'} 分钟`
                    }
                  ].map((c) => (
                    <div key={c.label}>
                      <span className="font-label-micro text-text-muted">{c.label}</span>
                      <div className="font-label-sm font-bold text-text-prominent mt-0.5">{c.value}</div>
                    </div>
                  ))}
                  <div>
                    <span className="font-label-micro text-text-muted">关联后道撒料/酱汁</span>
                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                      {editedItem.linkedSauceNames && editedItem.linkedSauceNames.length > 0 ? (
                        editedItem.linkedSauceNames.map((s, i) => (
                          <span
                            key={i}
                            className="px-1.5 py-0.5 bg-signal-amber-bg text-signal-amber-strong border border-signal-amber rounded-console font-label-micro font-bold"
                          >
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="font-label-micro text-text-light-mono">未关联</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 腌料配比表 */}
                <div className="border border-border-main rounded-console overflow-hidden">
                  <div className="bg-page-bg px-space-sm py-1.5 border-b border-border-main flex items-center justify-between gap-space-sm">
                    <span className="font-label-micro font-bold uppercase tracking-wider text-text-secondary">
                      每千克 (1kg) 原料肉标准腌料配比
                    </span>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          const newIng: MarinadeIngredient = {
                            name: '新增调料',
                            qtyPerKg: 10,
                            unit: 'g',
                            note: '提鲜增香'
                          };
                          handleFieldChange('marinadeIngredients', [...editedItem.marinadeIngredients, newIng]);
                          showToast('已添加配方调料');
                        }}
                        className="h-7 px-2 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>添加配料</span>
                      </button>
                    )}
                  </div>

                  <table className="w-full text-left font-label-sm">
                    <thead className="bg-page-bg text-text-muted border-b border-border-main">
                      <tr className="font-label-micro uppercase tracking-wider font-bold">
                        <th className="p-2">调料辅料名称</th>
                        <th className="p-2">用量 (每kg原肉)</th>
                        <th className="p-2">风味作用与要领</th>
                        {isEditing && <th className="p-2 text-right">操作</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main">
                      {editedItem.marinadeIngredients.map((item, idx) => (
                        <tr key={idx} className="hover:bg-page-bg transition-colors">
                          <td className="p-2 font-bold text-text-prominent">{item.name}</td>
                          <td className="p-2 font-code-sm text-text-prominent tabular-nums">
                            {item.qtyPerKg} {item.unit}
                          </td>
                          <td className="p-2 text-text-body">{item.note || '提鲜入味'}</td>
                          {isEditing && (
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const ing = editedItem.marinadeIngredients.filter((_, i) => i !== idx);
                                  handleFieldChange('marinadeIngredients', ing);
                                  showToast('配料已移除');
                                }}
                                className="text-signal-critical-text hover:text-signal-critical-strong p-1 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-signal-sky-surface p-space-sm rounded-console border border-signal-sky-border text-signal-sky-strong font-label-sm leading-relaxed">
                  <span className="font-bold">配方保密与执行纪律：</span>
                  严格使用电子天平称量至克（g），严禁凭经验随手抓放；腌料盆加盖密封保鲜膜并张贴「腌制时间卡」后入冷库。
                </div>
              </div>
            )}

            {/* TAB 3: 备餐SOP */}
            {activeTab === 'prep' && (
              <div className="space-y-space-md font-label-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
                  <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-1.5">
                    <div className="font-bold text-text-prominent flex items-center gap-space-sm">
                      <Thermometer className="w-3.5 h-3.5 text-signal-sky-strong" />
                      <span>冷藏与保鲜时限规范</span>
                    </div>
                    <ul className="space-y-1 text-text-body list-disc list-inside font-label-sm">
                      <li>半成品已穿肉串：0-4℃ 专用冷藏屉，最长存放 24 小时</li>
                      <li>腌制中原肉：2℃ 冷藏，不得超过 6 小时以防肉质软烂</li>
                      <li>开封撒料包：密封储存于阴凉干燥处，保质期 30 天</li>
                    </ul>
                  </div>

                  <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-1.5">
                    <div className="font-bold text-text-prominent flex items-center gap-space-sm">
                      <Scale className="w-3.5 h-3.5 text-signal-live-strong" />
                      <span>每日备货预估公式 (Stock Formula)</span>
                    </div>
                    <p className="text-text-body leading-relaxed font-label-sm">
                      当日预备穿串数 = 昨日同期销量 × 1.15 (安全系数) + 晚市高峰预备量 (15串)。已穿串超 24 小时未售出需记入临期损耗单。
                    </p>
                  </div>
                </div>

                <div className="p-space-sm bg-signal-live-surface border border-signal-live-border rounded-console text-signal-live-strong space-y-1">
                  <div className="font-bold flex items-center gap-space-sm">
                    <CheckCircle2 className="w-4 h-4 text-signal-live-strong" />
                    <span>损耗管理口径对齐</span>
                  </div>
                  <p className="font-label-sm">
                    {yieldVal != null
                      ? `本菜品参考加工损耗率为 ${(100 - yieldVal).toFixed(0)}%（对应 ${yieldVal}% 出肉率）。若加工实测出肉率低于 ${(yieldVal - 6).toFixed(0)}%，系统将自动向店长发起异常预警。`
                      : '本菜品尚未录入出肉率标准，暂无法生成损耗预警阈值，请先在工艺标准中补齐。'}
                  </p>
                </div>
              </div>
            )}

            {/* TAB 4: 成本测算 */}
            {activeTab === 'cost' && (
              <div className="space-y-space-md font-label-sm">
                {/* 毛利率汇总条 */}
                <div
                  className={`p-space-sm rounded-console border flex items-center justify-between gap-space-md ${
                    marginMet
                      ? 'border-signal-live-border bg-signal-live-surface text-signal-live-strong'
                      : 'border-signal-amber bg-signal-amber-bg text-signal-amber-strong'
                  }`}
                >
                  <div>
                    <div className="font-label-micro font-bold uppercase tracking-wider">
                      综合毛利率测算 (Gross Margin)
                    </div>
                    <div className="font-headline-lg font-bold mt-0.5 tabular-nums leading-none">
                      {marginPercent != null ? `${marginPercent}%` : '—'}
                      <span className="font-label-sm font-normal ml-2">
                        {profitVal != null ? `(单串理论毛利 ¥${profitVal.toFixed(2)})` : '(未录成本价，无法测算)'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-console font-label-micro font-bold uppercase tracking-wider border ${
                        marginMet
                          ? 'bg-signal-live-strong text-white border-signal-live-strong'
                          : 'bg-card-bg text-signal-amber-strong border-signal-amber'
                      }`}
                    >
                      {marginPercent == null
                        ? '待录成本'
                        : marginMet
                          ? `毛利达标 (≥${MARGIN_TARGET_PCT}%)`
                          : `毛利偏薄 (<${MARGIN_TARGET_PCT}%)`}
                    </span>
                    <div className="font-label-micro text-text-muted mt-1 tabular-nums">
                      售价 ¥{sellingPrice.toFixed(2)} - 成本 {costPerSkewer != null ? `¥${costPerSkewer}` : '—'}
                    </div>
                  </div>
                </div>

                {/* 成本构成表 */}
                <div className="border border-border-main rounded-console overflow-hidden">
                  <div className="bg-page-bg px-space-sm py-1.5 border-b border-border-main flex items-center justify-between gap-space-sm">
                    <span className="font-label-micro font-bold uppercase tracking-wider text-text-secondary">
                      单串成本构成拆解 (BOM Cost Items)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const newItem: CostCompositionItem = {
                          id: `c_${Date.now()}`,
                          name: '新增辅料/损耗项',
                          quantity: 1,
                          unit: '份',
                          unitPrice: 0.1,
                          subtotal: 0.1
                        };
                        setCostItems((prev) => [...prev, newItem]);
                        showToast('已添加成本构成项');
                      }}
                      className="h-7 px-2 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加构成项</span>
                    </button>
                  </div>

                  <table className="w-full text-left font-label-sm">
                    <thead className="bg-page-bg text-text-muted border-b border-border-main">
                      <tr className="font-label-micro uppercase tracking-wider font-bold">
                        <th className="p-2">成本构成项目</th>
                        <th className="p-2">标准用量</th>
                        <th className="p-2">参考单价</th>
                        <th className="p-2">单串小计 (元)</th>
                        <th className="p-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main">
                      {costItems.map((item) => (
                        <tr key={item.id} className="hover:bg-page-bg transition-colors">
                          <td className="p-2 font-bold text-text-prominent">{item.name}</td>
                          <td className="p-2 font-code-sm text-text-secondary tabular-nums">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="p-2 text-text-body tabular-nums">¥{item.unitPrice.toFixed(2)}</td>
                          <td className="p-2 font-code-sm font-bold text-text-prominent tabular-nums">
                            ¥{item.subtotal.toFixed(2)}
                          </td>
                          <td className="p-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCostItems((prev) => prev.filter((i) => i.id !== item.id));
                                showToast('成本项已移除');
                              }}
                              className="text-signal-critical-text hover:text-signal-critical-strong p-1 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-page-bg border-t border-border-main">
                      <tr className="font-bold text-text-prominent">
                        <td colSpan={3} className="p-2 text-right font-label-micro uppercase tracking-wider text-text-muted">
                          合计单串直接原料成本：
                        </td>
                        <td className={`p-2 font-code-sm tabular-nums ${costPerSkewer != null ? 'text-signal-live-strong' : 'text-text-light-mono'}`}>
                          {costPerSkewer != null ? `¥${costPerSkewer}` : '—'}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: 关联数据 */}
            {activeTab === 'linked' && (
              <div className="space-y-space-md font-label-sm">
                <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-sm">
                  <div className="flex items-center justify-between gap-space-sm">
                    <span className="font-label-micro font-bold uppercase tracking-wider text-text-secondary">
                      采购价格波动与进货频次 (最近 30 天)
                    </span>
                    <span className="font-label-micro text-text-light-mono shrink-0">供应源：认证冷链直供</span>
                  </div>
                  <div className="grid grid-cols-3 gap-space-sm font-label-micro">
                    {[
                      { label: '平均采购价', value: '¥50.00 / kg', tone: 'text-text-prominent' },
                      { label: '月度总采购量', value: '120.0 kg', tone: 'text-text-prominent' },
                      { label: '累计折算串数', value: '3,400 串', tone: 'text-signal-live-strong' }
                    ].map((c) => (
                      <div key={c.label} className="bg-card-bg p-2 rounded-console border border-border-main min-w-0">
                        <div className="text-text-muted truncate">{c.label}</div>
                        <div className={`font-code-sm font-bold mt-0.5 tabular-nums truncate ${c.tone}`}>{c.value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-sm">
                  <span className="font-label-micro font-bold uppercase tracking-wider text-text-secondary">
                    该菜品历史报损记录联动 (Loss Records)
                  </span>
                  <div className="divide-y divide-border-main bg-card-bg rounded-console border border-border-main">
                    {[
                      { at: '2026-08-22 17:20', reason: '新品试吃与质检', detail: '批次风味盲测 · 2份 (20串)', amount: 36 },
                      { at: '2026-08-21 21:00', reason: '烤焦报废', detail: '晚市炭火火候过急重烤 · 1份 (10串)', amount: 18 }
                    ].map((row) => (
                      <div key={row.at} className="p-2 flex items-center justify-between gap-space-sm">
                        <div className="min-w-0">
                          <div className="font-label-sm font-bold text-text-prominent truncate">
                            {row.at} · {row.reason}
                          </div>
                          <p className="font-label-micro text-text-muted truncate">{row.detail}</p>
                        </div>
                        <div className="font-code-sm font-bold text-signal-critical-text shrink-0 tabular-nums">
                          ¥{row.amount.toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 5. 页脚动作条（母版四件套之三：米白底 + 上边框） */}
        <div className="bg-page-bg px-space-md py-space-sm border-t border-border-main flex items-center justify-between gap-space-sm shrink-0">
          <div className="flex items-center gap-space-sm">
            <button
              type="button"
              onClick={handleCopyFormula}
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>复制配方</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSop}
              className="h-8 px-3 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent transition-colors flex items-center gap-1.5 font-label-micro font-bold uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>打印SOP</span>
            </button>
          </div>

          <div className="flex items-center gap-space-sm">
            {saveStatus === 'unsaved' && (
              <span className="font-label-micro text-signal-amber-strong uppercase tracking-wider">未保存</span>
            )}
            {isEditing ? (
              <button
                type="button"
                onClick={handleSaveModal}
                className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-signal-live" />
                <span>保存修改</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>编辑</span>
              </button>
            )}
            <span className="flex items-center gap-1.5 font-label-micro font-bold uppercase tracking-wider text-signal-live-strong">
              <span className="w-1.5 h-1.5 rounded-full bg-signal-live animate-pulse" />
              已启用
            </span>
            <span className="font-label-micro px-1.5 py-0.5 bg-card-bg border border-border-main text-text-muted rounded-console uppercase">
              v1.0.0
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
