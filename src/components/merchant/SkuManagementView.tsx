import { publishDomainChange } from '../../utils/realtimeSync';
import React, { useState, useEffect, useRef } from 'react';
import {
  Tag,
  Plus,
  Search,
  LayoutGrid,
  List,
  QrCode,
  Grid2X2,
  Edit3,
  Trash2,
  Printer,
  Download,
  Upload,
  Barcode,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  RefreshCw,
  Truck,
  CheckSquare,
  Square,
  Calculator,
  Percent,
  TrendingUp,
  TrendingDown,
  Layers,
  Sparkles
} from 'lucide-react';
import { SkuParamItem, SkuHistoryLog } from '../../types';
import { INITIAL_SKU_PARAMS } from '../../data/mockEnhancedData';
import { SkuMetricsStrip } from './sku/SkuMetricsStrip';
import { SkuYieldCalculatorModal } from './sku/SkuYieldCalculatorModal';
import { SkuStockInModal } from './sku/SkuStockInModal';
import { SkuStockOutModal } from './sku/SkuStockOutModal';
import { SkuEditDetailModal } from './sku/SkuEditDetailModal';
import { SkuCreateModal } from './sku/SkuCreateModal';

const LOCAL_STORAGE_KEY = 'obsidian_sku_params';

interface SkuManagementViewProps {
  showToast: (msg: string) => void;
}

export const SkuManagementView: React.FC<SkuManagementViewProps> = ({ showToast }) => {
  // Load from LocalStorage or Fallback
  const [skuList, setSkuList] = useState<SkuParamItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // fallback
    }
    return INITIAL_SKU_PARAMS;
  });

  // Save to LocalStorage whenever skuList changes
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(skuList));
      // 【2026-11-09 实时同步】参数规范变更 → 多端一致
      publishDomainChange('sku', { params: skuList });
    } catch (e) {
      console.error('Failed to save sku params to localStorage', e);
    }
  }, [skuList]);

  const [activeView, setActiveView] = useState<'label' | 'card' | 'sparkline' | 'quadrant'>('card');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'in_stock' | 'pending_in' | 'out_of_stock'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Multi-select & Batch
  const [isMultiSelectMode, setIsMultiSelectMode] = useState<boolean>(false);
  const [selectedSkuIds, setSelectedSkuIds] = useState<Set<string>>(new Set());

  // Modals state
  const [isNewSkuModalOpen, setIsNewSkuModalOpen] = useState<boolean>(false);
  const [isYieldCalcOpen, setIsYieldCalcOpen] = useState<boolean>(false);
  const [selectedSkuForEdit, setSelectedSkuForEdit] = useState<SkuParamItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [selectedSkuForStockIn, setSelectedSkuForStockIn] = useState<SkuParamItem | null>(null);
  const [isStockInModalOpen, setIsStockInModalOpen] = useState<boolean>(false);
  const [selectedSkuForStockOut, setSelectedSkuForStockOut] = useState<SkuParamItem | null>(null);
  const [isStockOutModalOpen, setIsStockOutModalOpen] = useState<boolean>(false);

  // Hidden File input for JSON Import
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = ['全部', '肉类原料', '海鲜水产', '蔬菜品类', '豆制品类', '饮品辅料', '消耗包材', '主食面点'];

  // Filtered SKUs
  const filteredSkus = skuList.filter((s) => {
    const matchCat = selectedCategory === '全部' || s.category === selectedCategory;

    let matchStatus = true;
    if (stockStatusFilter === 'in_stock') {
      matchStatus =
        s.stockStatus === 'in_stock' ||
        (s.currentStock > 0 && s.stockStatus !== 'out_of_stock' && s.stockStatus !== 'pending_in');
    } else if (stockStatusFilter === 'pending_in') {
      matchStatus = s.stockStatus === 'pending_in';
    } else if (stockStatusFilter === 'out_of_stock') {
      matchStatus =
        s.stockStatus === 'out_of_stock' ||
        (s.currentStock <= 0 && s.stockStatus !== 'pending_in');
    }

    const matchSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.storageLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.batchNo && s.batchNo.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (s.supplier && s.supplier.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchCat && matchStatus && matchSearch;
  });

  // Sparkline generator
  const renderSparkline = (data?: number[]) => {
    if (!data || data.length < 2) return null;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const w = 70;
    const h = 20;

    const points = data
      .map((val, i) => {
        const x = (i / (data.length - 1)) * w;
        const y = h - ((val - min) / range) * (h - 4) - 2;
        return `${x},${y}`;
      })
      .join(' ');

    return (
      <svg width={w} height={h} className="inline-block overflow-visible text-signal-live-strong">
        <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" points={points} />
      </svg>
    );
  };

  // Barcode SVG Generator —— 条宽由 SKU 编码派生，保证每支条码图案唯一
  const renderBarcodeSvg = (skuCode: string) => {
    const seed = String(skuCode).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const bars = Array.from({ length: 28 }, (_, i) => [1, 2, 3][(seed + i * 7) % 3]);
    return (
      <div className="flex flex-col items-center p-1.5 bg-card-bg rounded-console border border-border-main max-w-[132px] mx-auto">
        <svg viewBox="0 0 130 34" className="text-text-prominent w-full h-auto">
          {bars.map((w, idx) => {
            const x = idx * 4.4 + 3;
            return <rect key={idx} x={x} y="2" width={w} height="30" fill="currentColor" />;
          })}
        </svg>
        <span className="font-label-micro font-bold text-text-prominent tracking-widest mt-0.5">
          {skuCode}
        </span>
      </div>
    );
  };

  // Render Status Badge
  const renderStatusBadge = (sku: SkuParamItem) => {
    const isPending = sku.stockStatus === 'pending_in';
    const isOut = sku.stockStatus === 'out_of_stock' || (sku.currentStock <= 0 && !isPending);
    const isIn = !isPending && !isOut;

    if (isIn) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 h-5 rounded-console bg-signal-live-surface text-signal-live-strong border border-signal-live-border font-label-micro font-bold whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-signal-live animate-pulse" />
          在库现货 ({sku.currentStock}{sku.unit})
        </span>
      );
    }
    if (isPending) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 h-5 rounded-console bg-signal-amber-bg text-signal-amber-strong border border-signal-amber font-label-micro font-bold whitespace-nowrap">
          <Truck className="w-3 h-3" />
          待入库 / 在途
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 h-5 rounded-console bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft font-label-micro font-bold whitespace-nowrap">
        <AlertTriangle className="w-3 h-3" />
        未在库 / 缺货
      </span>
    );
  };

  // Selection toggle
  const toggleSelectSku = (id: string) => {
    setSelectedSkuIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedSkuIds.size === filteredSkus.length) {
      setSelectedSkuIds(new Set());
    } else {
      setSelectedSkuIds(new Set(filteredSkus.map((s) => s.id)));
    }
  };

  // Multi-item Batch Actions
  const handleBatchStatus = (status: 'in_stock' | 'pending_in' | 'out_of_stock') => {
    if (selectedSkuIds.size === 0) return;
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);
    const statusMap = { in_stock: '在库现货', pending_in: '待入库/在途', out_of_stock: '未在库/缺货' };

    setSkuList((prev) =>
      prev.map((s) => {
        if (!selectedSkuIds.has(s.id)) return s;
        const isNowIn = status === 'in_stock';
        const newStock = status === 'out_of_stock' ? 0 : s.currentStock;
        const log: SkuHistoryLog = {
          timestamp: nowStr,
          field: '批量在库状态变更',
          before: `原状态: ${statusMap[s.stockStatus || 'in_stock']}`,
          after: `新状态: ${statusMap[status]} (批量操作)`,
          operator: '李店长 (EMP-8001)'
        };
        return {
          ...s,
          stockStatus: status,
          isInStock: isNowIn,
          currentStock: newStock,
          stockValue: newStock * s.purchasePrice,
          historyLogs: [log, ...(s.historyLogs || [])]
        };
      })
    );
    showToast(`已批量更新 ${selectedSkuIds.size} 个 SKU 的在库状态为 [${statusMap[status]}]`);
    setSelectedSkuIds(new Set());
  };

  const handleBatchPriceAdjust = (deltaPercent: number) => {
    if (selectedSkuIds.size === 0) return;
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);

    setSkuList((prev) =>
      prev.map((s) => {
        if (!selectedSkuIds.has(s.id)) return s;
        const oldPrice = s.purchasePrice;
        const newPrice = Number((oldPrice * (1 + deltaPercent / 100)).toFixed(1));
        const log: SkuHistoryLog = {
          timestamp: nowStr,
          field: '批量采购单价调整',
          before: `¥${oldPrice}/${s.unit}`,
          after: `¥${newPrice}/${s.unit} (${deltaPercent > 0 ? '+' : ''}${deltaPercent}%)`,
          operator: '李店长 (EMP-8001)'
        };
        return {
          ...s,
          purchasePrice: newPrice,
          stockValue: s.currentStock * newPrice,
          historyLogs: [log, ...(s.historyLogs || [])]
        };
      })
    );
    showToast(`已将选中的 ${selectedSkuIds.size} 个 SKU 采购单价调整 ${deltaPercent > 0 ? '+' : ''}${deltaPercent}%`);
    setSelectedSkuIds(new Set());
  };

  // Handlers for Stock In, Stock Out, Save, Create
  const handleConfirmStockIn = (data: {
    quantity: number;
    purchasePrice: number;
    standardYieldRate: number;
    batchNo: string;
    shelfLifeDays: number;
    productionDate: string;
    storageLocation: string;
    operator: string;
    notes: string;
  }) => {
    if (!selectedSkuForStockIn) return;
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);

    const d = new Date(data.productionDate);
    d.setDate(d.getDate() + Number(data.shelfLifeDays));
    const expDate = d.toISOString().slice(0, 10);

    const log: SkuHistoryLog = {
      timestamp: nowStr,
      field: '到货验收入库',
      before:
        selectedSkuForStockIn.stockStatus === 'pending_in'
          ? '待入库在途'
          : `未在库 (原存量 ${selectedSkuForStockIn.currentStock}${selectedSkuForStockIn.unit})`,
      after: `在库现货 +${data.quantity}${selectedSkuForStockIn.unit} | 采购单价 ¥${data.purchasePrice}/${selectedSkuForStockIn.unit} | 实测出肉率 ${(data.standardYieldRate * 100).toFixed(0)}% | 批次 ${data.batchNo} | 保质期 ${data.shelfLifeDays}天`,
      operator: data.operator
    };

    const newStock = (selectedSkuForStockIn.currentStock || 0) + Number(data.quantity);
    const updated: SkuParamItem = {
      ...selectedSkuForStockIn,
      currentStock: newStock,
      stockStatus: 'in_stock',
      isInStock: true,
      purchasePrice: Number(data.purchasePrice),
      standardYieldRate: Number(data.standardYieldRate),
      batchNo: data.batchNo,
      shelfLifeDays: Number(data.shelfLifeDays),
      productionDate: data.productionDate,
      expiryDate: expDate,
      storageLocation: data.storageLocation,
      stockValue: newStock * Number(data.purchasePrice),
      sparklineHistory: [
        ...(selectedSkuForStockIn.sparklineHistory || [70, 72, 73]),
        Number(data.standardYieldRate) * 100
      ].slice(-7),
      historyLogs: [log, ...(selectedSkuForStockIn.historyLogs || [])]
    };

    setSkuList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setIsStockInModalOpen(false);
    setSelectedSkuForStockIn(null);
    showToast(`[${updated.name}] 成功验收入库 ${data.quantity}${updated.unit}，已转为「在库现货」`);
  };

  const handleConfirmStockOut = (data: {
    actionType: 'permanent_delete' | 'mark_out_of_stock' | 'kitchen_loss_stock_out';
    quantity: number;
    operator: string;
    reason: string;
  }) => {
    if (!selectedSkuForStockOut) return;
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);

    if (data.actionType === 'permanent_delete') {
      setSkuList((prev) => prev.filter((s) => s.id !== selectedSkuForStockOut.id));
      setIsStockOutModalOpen(false);
      setSelectedSkuForStockOut(null);
      showToast(`SKU 档案 [${selectedSkuForStockOut.name} (${selectedSkuForStockOut.sku})] 已彻底注销`);
    } else if (data.actionType === 'mark_out_of_stock') {
      const log: SkuHistoryLog = {
        timestamp: nowStr,
        field: '全量清库/设为未在库',
        before: `在库存量 ${selectedSkuForStockOut.currentStock}${selectedSkuForStockOut.unit}`,
        after: `未在库/已售尽 (原因: ${data.reason}) | 采购单价记录: ¥${selectedSkuForStockOut.purchasePrice} | 出肉标准: ${(selectedSkuForStockOut.standardYieldRate * 100).toFixed(0)}%`,
        operator: data.operator
      };

      const updated: SkuParamItem = {
        ...selectedSkuForStockOut,
        currentStock: 0,
        stockStatus: 'out_of_stock',
        isInStock: false,
        stockValue: 0,
        historyLogs: [log, ...(selectedSkuForStockOut.historyLogs || [])]
      };

      setSkuList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setIsStockOutModalOpen(false);
      setSelectedSkuForStockOut(null);
      showToast(`[${selectedSkuForStockOut.name}] 已清空库存并变更为「未在库/已售尽」状态`);
    } else if (data.actionType === 'kitchen_loss_stock_out') {
      const outQty = Math.min(Number(data.quantity) || 0, selectedSkuForStockOut.currentStock);
      const remainingStock = Math.max(0, selectedSkuForStockOut.currentStock - outQty);
      const isStillInStock = remainingStock > 0;

      const log: SkuHistoryLog = {
        timestamp: nowStr,
        field: '领料/损耗出库核销',
        before: `在库存量 ${selectedSkuForStockOut.currentStock}${selectedSkuForStockOut.unit}`,
        after: `核销出库 -${outQty}${selectedSkuForStockOut.unit} | 结存 ${remainingStock}${selectedSkuForStockOut.unit} | 单价 ¥${selectedSkuForStockOut.purchasePrice} | 原因: ${data.reason}`,
        operator: data.operator
      };

      const updated: SkuParamItem = {
        ...selectedSkuForStockOut,
        currentStock: remainingStock,
        stockStatus: isStillInStock ? 'in_stock' : 'out_of_stock',
        isInStock: isStillInStock,
        stockValue: remainingStock * selectedSkuForStockOut.purchasePrice,
        historyLogs: [log, ...(selectedSkuForStockOut.historyLogs || [])]
      };

      setSkuList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setIsStockOutModalOpen(false);
      setSelectedSkuForStockOut(null);
      showToast(`[${selectedSkuForStockOut.name}] 成功出库 ${outQty}${selectedSkuForStockOut.unit}，剩余 ${remainingStock}${selectedSkuForStockOut.unit}`);
    }
  };

  const handleSaveEditSku = (updated: SkuParamItem) => {
    setSkuList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setIsEditModalOpen(false);
    setSelectedSkuForEdit(null);
    showToast(`SKU [${updated.name}] 参数与在库属性更新成功`);
  };

  const handleCreateNewSku = (item: SkuParamItem) => {
    setSkuList((prev) => [item, ...prev]);
    showToast(`新 SKU [${item.name}] 创建成功，已录入数字参数档案！`);
  };

  // Import JSON File
  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].sku && parsed[0].name) {
          setSkuList(parsed);
          showToast(`已成功导入 ${parsed.length} 条 SKU 标准与在库配置档案`);
        } else {
          showToast('导入文件格式不合法，请上传标准的 SKU JSON 档案');
        }
      } catch (err) {
        showToast('解析 JSON 文件失败，请检查文件格式');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ═══ 四象限配置（视图 4 使用）═══
  const QUADRANTS: Array<{
    id: string;
    title: string;
    tag: string;
    tone: string;
    desc: string;
    priceTone?: string;
    match: (s: SkuParamItem) => boolean;
    meta: (s: SkuParamItem) => string;
  }> = [
    {
      id: 'q1',
      title: '象限 I: 高单价 · 高货值',
      tag: '重点控损严管',
      tone: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber',
      desc: '单价 ≥ ¥60/kg，重点核验出肉率标准与冷链温控',
      match: (s) => s.purchasePrice >= 60,
      meta: (s) =>
        `出肉标杆 ${(s.standardYieldRate * 100).toFixed(0)}% · 保质 ${s.shelfLifeDays} 天 · 批次 ${s.batchNo || '标准'}`
    },
    {
      id: 'q2',
      title: '象限 II: 短保质期 (≤4天)',
      tag: '控量快销',
      tone: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft',
      desc: '鲜活海产与冷鲜内脏，严禁超量囤货以防变质损耗',
      priceTone: 'text-signal-critical-text',
      match: (s) => s.shelfLifeDays <= 4,
      meta: (s) => `保质仅 ${s.shelfLifeDays} 天 · 出肉率 ${(s.standardYieldRate * 100).toFixed(0)}%`
    },
    {
      id: 'q3',
      title: '象限 III: 高频走量品',
      tag: '批量协议',
      tone: 'bg-signal-live-surface text-signal-live-strong border-signal-live-border',
      desc: '日常高频消耗蔬菜与常规肉类，保持安全线以上储备',
      priceTone: 'text-signal-live-strong',
      match: (s) => s.purchasePrice < 50 && s.shelfLifeDays > 4,
      meta: (s) => `安全线 ${s.safetyStock}${s.unit} · 建议补货 +${s.reorderSuggestion}${s.unit}`
    },
    {
      id: 'q4',
      title: '象限 IV: 长效储备品',
      tag: '定期盘存',
      tone: 'bg-page-bg text-slate-blue border-border-main',
      desc: '保质期长 (≥30 天) 且出成率 100%，定期月盘即可',
      match: (s) => s.shelfLifeDays >= 30,
      meta: (s) => `保质期 ${s.shelfLifeDays} 天 · 出肉/利用率 100%`
    }
  ];

  return (
    <div
      id="sku-management-view"
      className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent"
    >
      {/* ═══ 1. PAGE TOP DECK ═══ */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex items-center gap-space-sm flex-wrap">
              <Tag className="w-4 h-4 text-text-prominent shrink-0" />
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                数字参数与标准管理
              </h1>
              <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-console border bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase tracking-wider font-bold text-signal-live-text">
                  LIVE
                </span>
              </span>
              <span className="inline-flex items-center h-5 px-2 rounded-console border border-border-main bg-page-bg font-label-micro text-text-secondary uppercase tracking-wider">
                v5.0-SKU
              </span>
              <span className="font-label-micro text-text-muted uppercase tracking-wider hidden sm:inline">
                SYS_REF: SZ04-SKU-PARAMS
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal line-clamp-2">
              参数中台 · 在库/未在库追踪 —— 每次增删改独立留痕采购单价、标杆出肉率、保质期及批次属性
            </p>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap shrink-0">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportJson}
              accept=".json"
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setIsYieldCalcOpen(true)}
              className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro uppercase tracking-wider font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">出肉与成本测算器</span>
              <span className="sm:hidden">测算器</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro uppercase tracking-wider font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">导入标准</span>
              <span className="sm:hidden">导入</span>
            </button>

            <button
              type="button"
              onClick={() => {
                try {
                  const dataStr =
                    'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(skuList, null, 2));
                  const dlAnchor = document.createElement('a');
                  dlAnchor.setAttribute('href', dataStr);
                  dlAnchor.setAttribute(
                    'download',
                    `SKU_Standard_Params_${new Date().toISOString().slice(0, 10)}.json`
                  );
                  dlAnchor.click();
                  showToast('已导出 SKU 数字参数与在库标准配置 JSON');
                } catch {
                  showToast('导出配置失败');
                }
              }}
              className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro uppercase tracking-wider font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">导出标准</span>
              <span className="sm:hidden">导出</span>
            </button>

            <button
              id="btn-add-new-sku-material"
              type="button"
              onClick={() => setIsNewSkuModalOpen(true)}
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro uppercase tracking-wider font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-accent-orange" />
              <span className="hidden sm:inline">新增原材料 SKU / 库存录入</span>
              <span className="sm:hidden">新增 SKU</span>
            </button>
          </div>
        </div>
      </section>

      {/* ═══ 2. METRICS DECK ═══ */}
      <SkuMetricsStrip skuList={skuList} categoryCount={categories.length - 1} />

      {/* ═══ 3. FILTER DECK ═══ */}
      <section className="bg-card-bg border border-border-main rounded-console overflow-hidden">
        {/* 3-1 在库状态 + 批量 + 视图切换 */}
        <div className="px-space-md py-space-sm border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap">
          <div className="flex items-center gap-space-sm flex-wrap">
            <span className="font-label-micro text-text-muted uppercase tracking-wider font-bold mr-1">
              在库状态
            </span>
            <button
              type="button"
              onClick={() => setStockStatusFilter('all')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors border ${
                stockStatusFilter === 'all'
                  ? 'bg-dark-container text-white border-dark-container'
                  : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
              }`}
            >
              全部物资 ({skuList.length})
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('in_stock')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold tracking-wider cursor-pointer transition-colors border flex items-center gap-1.5 ${
                stockStatusFilter === 'in_stock'
                  ? 'bg-signal-live-strong text-white border-signal-live-strong'
                  : 'bg-signal-live-surface text-signal-live-strong border-signal-live-border hover:border-signal-live'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  stockStatusFilter === 'in_stock' ? 'bg-white animate-pulse' : 'bg-signal-live'
                }`}
              />
              <span>在库现货</span>
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('pending_in')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold tracking-wider cursor-pointer transition-colors border flex items-center gap-1.5 ${
                stockStatusFilter === 'pending_in'
                  ? 'bg-signal-amber-strong text-white border-signal-amber-strong'
                  : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber hover:border-signal-amber-strong'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  stockStatusFilter === 'pending_in' ? 'bg-white animate-pulse' : 'bg-signal-amber'
                }`}
              />
              <span>待入库/在途</span>
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('out_of_stock')}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold tracking-wider cursor-pointer transition-colors border flex items-center gap-1.5 ${
                stockStatusFilter === 'out_of_stock'
                  ? 'bg-signal-critical-strong text-white border-signal-critical-strong'
                  : 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border-soft hover:border-signal-critical'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  stockStatusFilter === 'out_of_stock' ? 'bg-white animate-pulse' : 'bg-signal-critical'
                }`}
              />
              <span>未在库/缺货</span>
            </button>

            <div className="h-4 w-[1px] bg-border-main mx-1" />

            <button
              type="button"
              onClick={() => {
                setIsMultiSelectMode(!isMultiSelectMode);
                if (isMultiSelectMode) setSelectedSkuIds(new Set());
              }}
              className={`h-7 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors border ${
                isMultiSelectMode
                  ? 'bg-dark-container text-white border-dark-container'
                  : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>{isMultiSelectMode ? '退出批量' : '批量维护'}</span>
            </button>
          </div>

          {/* 4 Views Toggle */}
          <div className="flex items-center divide-x divide-border-main border border-border-main rounded-console overflow-hidden bg-page-bg shrink-0">
            {([
              { k: 'label' as const, icon: Barcode, label: '码表标签', short: '标签', title: '码表标签视图' },
              { k: 'card' as const, icon: LayoutGrid, label: '卡片', short: '卡片', title: '卡片平铺视图' },
              { k: 'sparkline' as const, icon: List, label: '表格走势', short: '走势', title: '表格迷你图视图' },
              { k: 'quadrant' as const, icon: Grid2X2, label: '四象限', short: '象限', title: '四象限分析视图' }
            ]).map((v) => {
              const Icon = v.icon;
              const on = activeView === v.k;
              return (
                <button
                  key={v.k}
                  type="button"
                  onClick={() => setActiveView(v.k)}
                  title={v.title}
                  className={`h-7 px-2 font-label-micro font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1 transition-colors ${
                    on
                      ? 'bg-dark-container text-white'
                      : 'text-text-secondary hover:bg-card-bg'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{v.label}</span>
                  <span className="sm:hidden">{v.short}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-2 批量操作条 */}
        {isMultiSelectMode && (
          <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex items-center justify-between gap-space-sm flex-wrap console-view-fade-in">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="font-label-micro font-bold text-text-prominent hover:underline flex items-center gap-1.5 cursor-pointer"
            >
              {selectedSkuIds.size === filteredSkus.length ? (
                <CheckSquare className="w-3.5 h-3.5 text-text-prominent" />
              ) : (
                <Square className="w-3.5 h-3.5 text-text-muted" />
              )}
              <span>
                全选当前 ({selectedSkuIds.size}/{filteredSkus.length})
              </span>
            </button>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-label-micro text-text-muted uppercase tracking-wider font-bold">
                批量标记
              </span>
              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => handleBatchStatus('in_stock')}
                className="h-7 px-2 rounded-console bg-signal-live-strong text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold cursor-pointer transition-opacity"
              >
                设为在库
              </button>
              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => handleBatchStatus('pending_in')}
                className="h-7 px-2 rounded-console bg-signal-amber-strong text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold cursor-pointer transition-opacity"
              >
                设为在途
              </button>
              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => handleBatchStatus('out_of_stock')}
                className="h-7 px-2 rounded-console bg-signal-critical-strong text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold cursor-pointer transition-opacity"
              >
                设为未在库
              </button>

              <div className="h-4 w-[1px] bg-border-main mx-1" />

              <span className="font-label-micro text-text-muted uppercase tracking-wider font-bold">
                批量调价
              </span>
              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => handleBatchPriceAdjust(5)}
                className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold flex items-center gap-0.5 cursor-pointer transition-colors"
              >
                <TrendingUp className="w-3 h-3 text-signal-critical-text" />
                <span>+5%</span>
              </button>
              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => handleBatchPriceAdjust(-5)}
                className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold flex items-center gap-0.5 cursor-pointer transition-colors"
              >
                <TrendingDown className="w-3 h-3 text-signal-live-strong" />
                <span>-5%</span>
              </button>

              <button
                type="button"
                disabled={selectedSkuIds.size === 0}
                onClick={() => window.print()}
                className="h-7 px-2 ml-1 rounded-console bg-dark-container text-white hover:bg-dark-container-hover disabled:opacity-40 disabled:cursor-not-allowed font-label-micro font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Printer className="w-3 h-3 text-accent-orange" />
                <span>批量打标</span>
              </button>
            </div>
          </div>
        )}

        {/* 3-3 品类切页 + 检索 */}
        <div className="px-space-md py-space-sm flex items-center justify-between gap-space-sm flex-wrap">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 flex-1 min-w-0">
            {categories.map((cat) => {
              const cnt =
                cat === '全部' ? skuList.length : skuList.filter((s) => s.category === cat).length;
              const on = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-7 px-2 rounded-console font-label-micro font-bold whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1 ${
                    on
                      ? 'bg-dark-container text-white border-dark-container'
                      : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`tabular-nums ${on ? 'text-white/60' : 'text-text-light-mono'}`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[200px] shrink-0">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="搜索品名/SKU/批次/供方..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-7 bg-page-bg border border-border-main rounded-console pl-7 pr-2 font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-slate-blue transition-colors"
            />
          </div>
        </div>
      </section>

      {/* ═══ 4. EMPTY STATE ═══ */}
      {filteredSkus.length === 0 && (
        <div className="bg-card-bg border border-border-main rounded-console p-space-xl flex flex-col items-center justify-center gap-space-sm">
          <Sparkles className="w-8 h-8 text-text-light-mono" />
          <div className="font-headline-sm text-text-prominent">当前筛选条件下无匹配 SKU 档案</div>
          <div className="font-label-sm text-text-muted text-center">
            调整「在库状态 / 品类 / 检索词」后重试，或点击右上角「新增原材料 SKU」录入新档案
          </div>
        </div>
      )}

      {/* ═══ 5. MULTI-VIEW RENDERING ═══ */}

      {/* VIEW 1: 码表标签视图 */}
      {activeView === 'label' && filteredSkus.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-space-md console-view-fade-in">
          {filteredSkus.map((sku) => (
            <div
              key={sku.id}
              className={`bg-card-bg border border-border-main rounded-console p-space-md flex flex-col justify-between gap-space-sm transition-colors ${
                selectedSkuIds.has(sku.id)
                  ? 'border-dark-container ring-1 ring-dark-container'
                  : 'border-border-main hover:border-slate-blue'
              }`}
            >
              <div className="flex items-start justify-between gap-space-sm">
                <div className="flex items-start gap-2 min-w-0">
                  {isMultiSelectMode && (
                    <input
                      type="checkbox"
                      checked={selectedSkuIds.has(sku.id)}
                      onChange={() => toggleSelectSku(sku.id)}
                      className="mt-0.5 rounded accent-dark-container cursor-pointer shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-headline-sm text-text-prominent truncate">{sku.name}</div>
                    <div className="font-label-micro text-text-muted mt-0.5 truncate">
                      {sku.category} · 库位 {sku.storageLocation}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="font-code-sm text-slate-blue font-bold">{sku.sku}</span>
                  {renderStatusBadge(sku)}
                </div>
              </div>

              {/* 条码 / 批次标识（QrCode 仅作品类图标，非真实二维码） */}
              <div className="flex items-center justify-between gap-space-sm bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-main">
                <div className="min-w-0 flex-1 overflow-hidden">{renderBarcodeSvg(sku.sku)}</div>
                <div className="flex flex-col items-center bg-card-bg p-1 rounded-console border border-border-main shrink-0">
                  <QrCode className="w-7 h-7 text-text-prominent" />
                  <span className="font-label-micro text-text-muted mt-0.5 truncate max-w-[64px]">
                    条码 / 二维码
                  </span>
                </div>
              </div>

              {/* 三项核心属性 */}
              <div className="grid grid-cols-3 gap-2 bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-subtle">
                <div className="flex flex-col min-w-0">
                  <span className="font-label-micro text-text-muted truncate">采购单价</span>
                  <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                    ¥{sku.purchasePrice}/{sku.unit}
                  </span>
                </div>
                <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                  <span className="font-label-micro text-text-muted truncate">标准出肉率</span>
                  <span className="font-code-sm font-bold text-signal-live-strong mt-0.5 tabular-nums truncate">
                    {(sku.standardYieldRate * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                  <span className="font-label-micro text-text-muted truncate">保质期</span>
                  <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                    {sku.shelfLifeDays} 天
                  </span>
                </div>
              </div>

              <div className="font-label-micro text-text-muted flex items-center justify-between gap-2">
                <span className="truncate">批次: {sku.batchNo || '—'}</span>
                <span className="truncate">到期: {sku.expiryDate || '—'}</span>
              </div>

              {/* 页脚动作 */}
              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-border-main">
                <div className="flex items-center gap-1">
                  {sku.stockStatus !== 'in_stock' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkuForStockIn(sku);
                        setIsStockInModalOpen(true);
                      }}
                      className="h-7 px-2 rounded-console bg-signal-live-surface text-signal-live-strong border border-signal-live-border hover:border-signal-live font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      <span>验收入库</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkuForStockOut(sku);
                        setIsStockOutModalOpen(true);
                      }}
                      className="h-7 px-2 rounded-console bg-signal-amber-bg text-signal-amber-strong border border-signal-amber hover:border-signal-amber-strong font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowUpFromLine className="w-3 h-3" />
                      <span>领料出库</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3 h-3" />
                    <span>打印</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkuForEdit(sku);
                      setIsEditModalOpen(true);
                    }}
                    className="h-7 px-2.5 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3 h-3 text-accent-orange" />
                    <span>调参</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 2: 卡片视图 */}
      {activeView === 'card' && filteredSkus.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-space-md console-view-fade-in">
          {filteredSkus.map((sku) => (
            <div
              key={sku.id}
              className={`bg-card-bg border border-border-main rounded-console p-space-md flex flex-col justify-between gap-space-sm transition-colors ${
                selectedSkuIds.has(sku.id)
                  ? 'border-dark-container ring-1 ring-dark-container'
                  : 'border-border-main hover:border-slate-blue'
              }`}
            >
              <div className="flex flex-col gap-space-sm">
                <div className="flex items-start justify-between gap-space-sm">
                  <div className="flex items-start gap-2 min-w-0">
                    {isMultiSelectMode && (
                      <input
                        type="checkbox"
                        checked={selectedSkuIds.has(sku.id)}
                        onChange={() => toggleSelectSku(sku.id)}
                        className="mt-0.5 rounded accent-dark-container cursor-pointer shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-code-sm text-text-muted font-bold">{sku.sku}</span>
                        <span className="px-1.5 rounded-console bg-page-bg text-text-secondary border border-border-main font-label-micro">
                          {sku.category}
                        </span>
                      </div>
                      <h3 className="font-headline-sm text-text-prominent mt-0.5 truncate">{sku.name}</h3>
                    </div>
                  </div>
                  <div className="shrink-0">{renderStatusBadge(sku)}</div>
                </div>

                {/* 三项核心数值 */}
                <div className="grid grid-cols-3 gap-2 bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-subtle">
                  <div className="flex flex-col min-w-0">
                    <span className="font-label-micro text-text-muted truncate">采购单价</span>
                    <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                      ¥{sku.purchasePrice.toFixed(1)}
                      <span className="font-label-micro font-normal text-text-muted"> /{sku.unit}</span>
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                    <span className="font-label-micro text-text-muted truncate">标杆出肉率</span>
                    <span className="font-code-sm font-bold text-signal-live-strong mt-0.5 tabular-nums truncate">
                      {(sku.standardYieldRate * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                    <span className="font-label-micro text-text-muted truncate">保质期天数</span>
                    <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                      {sku.shelfLifeDays} 天
                    </span>
                  </div>
                </div>

                {/* 溯源明细 */}
                <div className="flex flex-col gap-1 bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-subtle">
                  {[
                    { k: '生产批次号', v: sku.batchNo || '—', mono: true },
                    { k: '规格包装', v: sku.spec || '—', mono: false },
                    {
                      k: '每kg出串数',
                      v: sku.skewersPerKg ? `${sku.skewersPerKg} 串/kg` : '—',
                      mono: true
                    },
                    { k: '安全警戒线', v: `${sku.safetyStock} ${sku.unit}`, mono: true, danger: true },
                    { k: '存放温区库位', v: sku.storageLocation, mono: false }
                  ].map((row) => (
                    <div key={row.k} className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-label-micro text-text-muted shrink-0">{row.k}:</span>
                      <span
                        className={`font-label-micro truncate ${
                          row.danger ? 'text-signal-critical-text font-bold' : 'text-text-prominent'
                        } ${row.mono ? 'tabular-nums' : ''}`}
                      >
                        {row.v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 页脚: 资产读数 + 动作 */}
              <div className="flex items-end justify-between gap-2 pt-2 border-t border-border-main">
                <div className="font-label-micro text-text-muted min-w-0 flex-1">
                  {sku.stockStatus === 'in_stock' ? (
                    <span className="flex flex-wrap items-baseline gap-1">
                      <span className="shrink-0">在库资产</span>
                      <strong className="font-code-sm font-bold text-text-prominent tabular-nums">
                        ¥{sku.stockValue.toFixed(1)}
                      </strong>
                    </span>
                  ) : sku.stockStatus === 'pending_in' ? (
                    <span className="text-signal-amber-strong font-bold">
                      在途预估 ¥{(sku.reorderSuggestion * sku.purchasePrice).toFixed(1)}
                    </span>
                  ) : (
                    <span className="text-signal-critical-text font-bold">
                      建议补货 +{sku.reorderSuggestion}
                      {sku.unit}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {sku.stockStatus !== 'in_stock' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkuForStockIn(sku);
                        setIsStockInModalOpen(true);
                      }}
                      className="h-7 px-2 rounded-console bg-signal-live-strong text-white hover:opacity-90 font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-opacity"
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                      <span>验收入库</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkuForStockOut(sku);
                        setIsStockOutModalOpen(true);
                      }}
                      className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowUpFromLine className="w-3 h-3 text-signal-amber-strong" />
                      <span>出库/清库</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkuForEdit(sku);
                      setIsEditModalOpen(true);
                    }}
                    className="h-7 px-2 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3 h-3 text-accent-orange" />
                    <span>编辑</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 3: 表格迷你图 */}
      {activeView === 'sparkline' && filteredSkus.length > 0 && (
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden console-view-fade-in">
          {/* 移动卡片 */}
          <div className="md:hidden divide-y divide-border-main">
            {filteredSkus.map((sku) => (
              <div key={sku.id} className="p-space-md flex flex-col gap-space-sm hover:bg-page-bg transition-colors">
                <div className="flex items-start justify-between gap-space-sm">
                  <div className="flex items-start gap-2 min-w-0">
                    {isMultiSelectMode && (
                      <input
                        type="checkbox"
                        checked={selectedSkuIds.has(sku.id)}
                        onChange={() => toggleSelectSku(sku.id)}
                        className="mt-0.5 rounded accent-dark-container cursor-pointer shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-headline-sm text-text-prominent truncate">{sku.name}</span>
                        <span className="px-1.5 rounded-console bg-page-bg text-text-secondary border border-border-main font-label-micro">
                          {sku.category}
                        </span>
                      </div>
                      <div className="font-code-sm text-text-muted mt-0.5">{sku.sku}</div>
                    </div>
                  </div>
                  <div className="shrink-0">{renderStatusBadge(sku)}</div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-page-bg p-space-xs px-2 py-1.5 rounded-console border border-border-subtle">
                  <div className="flex flex-col min-w-0">
                    <span className="font-label-micro text-text-muted truncate">采购单价</span>
                    <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                      ¥{sku.purchasePrice.toFixed(1)}
                    </span>
                    <span className="font-label-micro text-text-light-mono">/{sku.unit}</span>
                  </div>
                  <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                    <span className="font-label-micro text-text-muted truncate">标杆出肉率</span>
                    <span className="font-code-sm font-bold text-signal-live-strong mt-0.5 tabular-nums truncate">
                      {(sku.standardYieldRate * 100).toFixed(0)}%
                    </span>
                    <div className="mt-0.5">{renderSparkline(sku.sparklineHistory)}</div>
                  </div>
                  <div className="flex flex-col min-w-0 border-l border-border-subtle pl-2">
                    <span className="font-label-micro text-text-muted truncate">在库现量</span>
                    <span className="font-code-sm font-bold text-text-prominent mt-0.5 tabular-nums truncate">
                      {sku.currentStock} {sku.unit}
                    </span>
                    <span className="font-label-micro text-text-light-mono tabular-nums">
                      ¥{sku.stockValue.toFixed(0)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 font-label-micro text-text-muted">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0">保质 {sku.shelfLifeDays} 天</span>
                    <span className="text-border-main">·</span>
                    <span className="truncate">{sku.storageLocation}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {sku.stockStatus !== 'in_stock' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSkuForStockIn(sku);
                          setIsStockInModalOpen(true);
                        }}
                        className="h-7 px-2 rounded-console bg-signal-live-surface text-signal-live-strong border border-signal-live-border font-label-micro font-bold cursor-pointer hover:border-signal-live transition-colors"
                      >
                        入库
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSkuForStockOut(sku);
                          setIsStockOutModalOpen(true);
                        }}
                        className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-secondary font-label-micro font-bold cursor-pointer hover:bg-page-bg transition-colors"
                      >
                        出库
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSkuForEdit(sku);
                        setIsEditModalOpen(true);
                      }}
                      className="h-7 px-2.5 rounded-console bg-dark-container text-white font-label-micro font-bold cursor-pointer hover:bg-dark-container-hover transition-colors"
                    >
                      编辑
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 桌面表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-page-bg border-b border-border-main">
                <tr className="font-label-micro uppercase tracking-wider text-text-muted">
                  {isMultiSelectMode && <th className="p-2.5 w-8">#</th>}
                  <th className="p-2.5 font-bold">SKU 编码 / 物品名称</th>
                  <th className="p-2.5 font-bold">分类</th>
                  <th className="p-2.5 font-bold">在库状态</th>
                  <th className="p-2.5 text-right font-bold">参考采购单价</th>
                  <th className="p-2.5 text-right font-bold">标杆出肉率</th>
                  <th className="p-2.5 text-center font-bold">出肉率走势</th>
                  <th className="p-2.5 text-right font-bold">保质期</th>
                  <th className="p-2.5 text-right font-bold">在库数量 / 理论价值</th>
                  <th className="p-2.5 font-bold">批次与库位</th>
                  <th className="p-2.5 text-right font-bold">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main">
                {filteredSkus.map((sku) => (
                  <tr key={sku.id} className="hover:bg-page-bg transition-colors">
                    {isMultiSelectMode && (
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={selectedSkuIds.has(sku.id)}
                          onChange={() => toggleSelectSku(sku.id)}
                          className="rounded accent-dark-container cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="p-2.5">
                      <div className="font-headline-sm text-text-prominent">{sku.name}</div>
                      <div className="font-code-sm text-text-muted">{sku.sku}</div>
                    </td>
                    <td className="p-2.5">
                      <span className="px-1.5 rounded-console bg-page-bg text-text-secondary border border-border-main font-label-micro">
                        {sku.category}
                      </span>
                    </td>
                    <td className="p-2.5">{renderStatusBadge(sku)}</td>
                    <td className="p-2.5 text-right font-code-sm font-bold text-text-prominent tabular-nums">
                      ¥{sku.purchasePrice.toFixed(2)}
                      <span className="font-label-micro font-normal text-text-muted"> /{sku.unit}</span>
                    </td>
                    <td className="p-2.5 text-right font-code-sm font-bold text-signal-live-strong tabular-nums">
                      {(sku.standardYieldRate * 100).toFixed(0)}%
                    </td>
                    <td className="p-2.5 text-center">{renderSparkline(sku.sparklineHistory)}</td>
                    <td className="p-2.5 text-right font-code-sm text-text-prominent tabular-nums">
                      {sku.shelfLifeDays} 天
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="font-code-sm font-bold text-text-prominent tabular-nums">
                        {sku.currentStock} {sku.unit}
                      </div>
                      <div className="font-label-micro text-text-muted tabular-nums">
                        ¥{sku.stockValue.toFixed(1)}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-label-micro text-text-body">{sku.storageLocation}</div>
                      <div className="font-code-sm text-text-muted">{sku.batchNo || '—'}</div>
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {sku.stockStatus !== 'in_stock' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSkuForStockIn(sku);
                              setIsStockInModalOpen(true);
                            }}
                            className="h-7 px-2 rounded-console bg-signal-live-surface text-signal-live-strong border border-signal-live-border font-label-micro font-bold hover:border-signal-live cursor-pointer transition-colors"
                          >
                            入库
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSkuForStockOut(sku);
                              setIsStockOutModalOpen(true);
                            }}
                            className="h-7 px-2 rounded-console bg-card-bg border border-border-main text-text-secondary font-label-micro font-bold hover:bg-page-bg cursor-pointer transition-colors"
                          >
                            出库
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSkuForEdit(sku);
                            setIsEditModalOpen(true);
                          }}
                          className="h-7 px-2 rounded-console bg-dark-container text-white font-label-micro font-bold hover:bg-dark-container-hover cursor-pointer transition-colors"
                        >
                          编辑
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: 四象限分析 */}
      {activeView === 'quadrant' && filteredSkus.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md console-view-fade-in">
          {QUADRANTS.map((q) => {
            const rows = skuList.filter(q.match);
            const Tone = q.tone;
            return (
              <div key={q.id} className="bg-card-bg border border-border-main rounded-console p-space-md flex flex-col gap-space-sm">
                <div className="flex items-center justify-between gap-2 border-b border-border-main pb-space-sm">
                  <span className="font-headline-sm text-text-prominent truncate">{q.title}</span>
                  <span className={`shrink-0 px-1.5 h-5 inline-flex items-center rounded-console border font-label-micro font-bold ${Tone}`}>
                    {q.tag}
                  </span>
                </div>
                <p className="font-label-micro text-text-muted">{q.desc}</p>

                <div className="divide-y divide-border-main">
                  {rows.length === 0 && (
                    <div className="py-space-md text-center font-label-micro text-text-light-mono">
                      该象限当前无匹配物资
                    </div>
                  )}
                  {rows.map((s) => (
                    <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-label-sm font-bold text-text-prominent truncate">{s.name}</span>
                          {renderStatusBadge(s)}
                        </div>
                        <div className="font-label-micro text-text-muted mt-0.5 truncate">
                          {q.meta(s)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`font-code-sm font-bold tabular-nums ${q.priceTone || 'text-text-prominent'}`}>
                          ¥{s.purchasePrice}/{s.unit}
                        </div>
                        <div className="font-label-micro text-text-muted tabular-nums">
                          存量 {s.currentStock}
                          {s.unit}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ 6. MODALS ═══ */}

      {/* 1. SkuYieldCalculatorModal */}
      <SkuYieldCalculatorModal
        skuList={skuList}
        isOpen={isYieldCalcOpen}
        onClose={() => setIsYieldCalcOpen(false)}
        onApplyToSku={(skuId, updatedParams) => {
          setSkuList((prev) =>
            prev.map((s) => (s.id === skuId ? { ...s, ...updatedParams } : s))
          );
        }}
        showToast={showToast}
      />

      {/* 2. SkuStockInModal */}
      <SkuStockInModal
        sku={selectedSkuForStockIn}
        isOpen={isStockInModalOpen}
        onClose={() => {
          setIsStockInModalOpen(false);
          setSelectedSkuForStockIn(null);
        }}
        onConfirm={handleConfirmStockIn}
      />

      {/* 3. SkuStockOutModal */}
      <SkuStockOutModal
        sku={selectedSkuForStockOut}
        isOpen={isStockOutModalOpen}
        onClose={() => {
          setIsStockOutModalOpen(false);
          setSelectedSkuForStockOut(null);
        }}
        onConfirm={handleConfirmStockOut}
      />

      {/* 4. SkuEditDetailModal */}
      <SkuEditDetailModal
        sku={selectedSkuForEdit}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedSkuForEdit(null);
        }}
        onSave={handleSaveEditSku}
        showToast={showToast}
      />

      {/* 5. SkuCreateModal */}
      <SkuCreateModal
        isOpen={isNewSkuModalOpen}
        onClose={() => setIsNewSkuModalOpen(false)}
        onCreate={handleCreateNewSku}
        categories={categories}
        totalExistingCount={skuList.length}
      />
    </div>
  );
};
