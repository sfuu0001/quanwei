import React, { useState } from 'react';
import { Plus, X, Tag, DollarSign, Warehouse, CheckCircle2 } from 'lucide-react';
import { SkuParamItem, SkuHistoryLog } from '../../../types';
import { getMerchantSession } from '../../../utils/staffAndRiderAuthEngine';

interface SkuCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (item: SkuParamItem) => void;
  categories: string[];
  totalExistingCount: number;
}

const labelCls = 'block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1';
const inputCls =
  'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container';
const numCls = `${inputCls} tabular-nums font-bold`;

const statusCardBase =
  'block p-space-sm rounded-console border text-center cursor-pointer transition-colors';
const statusCardIdle =
  'bg-card-bg border-border-main text-text-secondary hover:bg-page-bg';

export const SkuCreateModal: React.FC<SkuCreateModalProps> = ({
  isOpen,
  onClose,
  onCreate,
  categories,
  totalExistingCount
}) => {
  const [formData, setFormData] = useState<Partial<SkuParamItem>>({
    name: '',
    sku: `SKU-RM-${String(totalExistingCount + 1).padStart(3, '0')}`,
    category: '肉类原料',
    purchasePrice: 45.0,
    standardYieldRate: 0.75,
    skewersPerKg: 30.0,
    shelfLifeDays: 5,
    stockStatus: 'out_of_stock',
    isInStock: false,
    currentStock: 0,
    unit: 'kg',
    safetyStock: 10.0,
    reorderSuggestion: 20.0,
    storageLocation: '冷库 A-02 (0-4℃)',
    batchNo: `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
    spec: '20kg/箱 (冷鲜真空)',
    supplier: '中粮安达直供冷链',
    productionDate: new Date().toISOString().slice(0, 10),
    meatYieldDesc: '去筋膜修边后标准出肉率75%'
  });

  if (!isOpen) return null;

  const computeExpiryDate = (prodDate?: string, days?: number) => {
    if (!prodDate || !days) return '';
    try {
      const d = new Date(prodDate);
      d.setDate(d.getDate() + Number(days));
      return d.toISOString().slice(0, 10);
    } catch {
      return '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.sku) return;

    const pPrice = Number(formData.purchasePrice) || 0;
    const yRate = Number(formData.standardYieldRate) || 0.75;
    const sLife = Number(formData.shelfLifeDays) || 7;
    const initStock = formData.stockStatus === 'in_stock' ? (Number(formData.currentStock) || 0) : 0;
    const isActuallyInStock = formData.stockStatus === 'in_stock' && initStock > 0;
    const expDate = computeExpiryDate(formData.productionDate, sLife);
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);

    const initialLog: SkuHistoryLog = {
      timestamp: nowStr,
      field: '初始建档与参数录入',
      before: '系统无档案',
      after: `初始建档: ${formData.stockStatus === 'in_stock' ? `在库 ${initStock}${formData.unit}` : formData.stockStatus === 'pending_in' ? '待入库/在途' : '未在库/仅建档'} | 采购单价 ¥${pPrice}/${formData.unit} | 标杆出肉率 ${(yRate * 100).toFixed(0)}% | 保质期 ${sLife}天 | 批次 ${formData.batchNo || '未定'}`,
      operator: getMerchantSession()?.name || '当前操作人未登录'
    };

    const newItem: SkuParamItem = {
      id: `sku-p-${Date.now()}`,
      sku: formData.sku.toUpperCase(),
      name: formData.name,
      category: (formData.category as any) || '肉类原料',
      purchasePrice: pPrice,
      safetyStock: Number(formData.safetyStock) || 10,
      reorderSuggestion: Number(formData.reorderSuggestion) || 20,
      shelfLifeDays: sLife,
      currentStock: initStock,
      unit: formData.unit || 'kg',
      standardYieldRate: yRate,
      skewersPerKg: Number(formData.skewersPerKg) || 30.0,
      storageLocation: formData.storageLocation || '冷库 A-01 (0-4℃)',
      stockValue: initStock * pPrice,
      stockStatus: formData.stockStatus || (isActuallyInStock ? 'in_stock' : 'out_of_stock'),
      isInStock: isActuallyInStock,
      batchNo: formData.batchNo || `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`,
      spec: formData.spec || '标准包装',
      supplier: formData.supplier || '精选供应商',
      productionDate: formData.productionDate || new Date().toISOString().slice(0, 10),
      expiryDate: expDate,
      meatYieldDesc: formData.meatYieldDesc || `标准出肉率${(yRate * 100).toFixed(0)}%`,
      sparklineHistory: [yRate * 100 - 2, yRate * 100 - 1, yRate * 100, yRate * 100 + 1, yRate * 100],
      historyLogs: [initialLog]
    };

    onCreate(newItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div className="bg-card-bg w-full max-w-2xl rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
        {/* Header */}
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
          <div className="flex items-center gap-space-sm">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <Plus className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <div>
              <h3 className="font-headline-sm font-bold text-white">新增原材料 SKU & 库存数字参数档案</h3>
              <p className="font-label-micro text-white/60">区分在库/未在库状态 · 精确录入采购单价、标杆出肉率与保质期天数</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/60 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="p-space-md space-y-space-sm max-h-[75vh] overflow-y-auto">
            {/* Section 1: 基础属性与在库状态 */}
            <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-sm">
              <div className="font-label-micro uppercase font-bold tracking-wider text-text-prominent flex items-center gap-space-xs">
                <Tag className="w-3.5 h-3.5 text-signal-sky-strong" />
                <span>① 物品基础信息与在库状态区分</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                <div>
                  <label className={labelCls}>
                    物品名称 <span className="text-signal-critical-text">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="例: 鲜切羊排肉"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    SKU 编码 <span className="text-signal-critical-text">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className={`${inputCls} tabular-nums font-bold`}
                  />
                </div>

                <div>
                  <label className={labelCls}>所属品类</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className={inputCls}
                  >
                    {categories.filter((c) => c !== '全部').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Stock Status Selector */}
              <div>
                <label className={`${labelCls} mb-space-xs`}>
                  初始在库状态 <span className="text-signal-critical-text">*</span>
                </label>
                <div className="grid grid-cols-3 gap-space-xs">
                  <label className={`${statusCardBase} ${
                    formData.stockStatus === 'in_stock'
                      ? 'bg-signal-live-surface border-signal-live-border text-signal-live-strong font-bold'
                      : statusCardIdle
                  }`}>
                    <input
                      type="radio"
                      name="stockStatus"
                      className="sr-only"
                      checked={formData.stockStatus === 'in_stock'}
                      onChange={() => setFormData({ ...formData, stockStatus: 'in_stock', isInStock: true, currentStock: formData.currentStock || 10 })}
                    />
                    <div className="font-label-sm flex items-center justify-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-signal-live shrink-0" />
                      在库现货
                    </div>
                    <div className="font-label-micro mt-0.5 opacity-80">有实物库存直接可用</div>
                  </label>

                  <label className={`${statusCardBase} ${
                    formData.stockStatus === 'pending_in'
                      ? 'bg-signal-amber-bg border-signal-amber-surface text-signal-amber-strong font-bold'
                      : statusCardIdle
                  }`}>
                    <input
                      type="radio"
                      name="stockStatus"
                      className="sr-only"
                      checked={formData.stockStatus === 'pending_in'}
                      onChange={() => setFormData({ ...formData, stockStatus: 'pending_in', isInStock: false, currentStock: 0 })}
                    />
                    <div className="font-label-sm flex items-center justify-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-signal-amber shrink-0" />
                      待入库 / 在途
                    </div>
                    <div className="font-label-micro mt-0.5 opacity-80">采购已下发在途冷链</div>
                  </label>

                  <label className={`${statusCardBase} ${
                    formData.stockStatus === 'out_of_stock'
                      ? 'bg-signal-critical-surface border-signal-critical-border text-signal-critical-text font-bold'
                      : statusCardIdle
                  }`}>
                    <input
                      type="radio"
                      name="stockStatus"
                      className="sr-only"
                      checked={formData.stockStatus === 'out_of_stock'}
                      onChange={() => setFormData({ ...formData, stockStatus: 'out_of_stock', isInStock: false, currentStock: 0 })}
                    />
                    <div className="font-label-sm flex items-center justify-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-signal-critical shrink-0" />
                      未在库 / 仅建档
                    </div>
                    <div className="font-label-micro mt-0.5 opacity-80">建立参数标准待采购</div>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm">
                <div>
                  <label className={labelCls}>
                    初始存量 {formData.stockStatus !== 'in_stock' && '(未在库默认为0)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    disabled={formData.stockStatus !== 'in_stock'}
                    value={formData.currentStock}
                    onChange={(e) => setFormData({ ...formData, currentStock: Number(e.target.value) })}
                    className={`${numCls} disabled:bg-page-bg disabled:text-text-light-mono`}
                  />
                </div>

                <div>
                  <label className={labelCls}>计量单位</label>
                  <select
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className={inputCls}
                  >
                    <option value="kg">kg (千克)</option>
                    <option value="只">只 (个/头)</option>
                    <option value="瓶">瓶 (听/盒)</option>
                    <option value="个">个 (包材/签)</option>
                    <option value="箱">箱 (原件)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>包装规格</label>
                  <input
                    type="text"
                    placeholder="例: 20kg/箱 (冷鲜真空包装)"
                    value={formData.spec}
                    onChange={(e) => setFormData({ ...formData, spec: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: 采购单价、出肉率与保质期天数 */}
            <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-sm">
              <div className="font-label-micro uppercase font-bold tracking-wider text-text-prominent flex items-center gap-space-xs">
                <DollarSign className="w-3.5 h-3.5 text-signal-live-strong" />
                <span>② 核心数字指标 (采购单价 · 标杆出肉率 · 保质期天数)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                <div>
                  <label className={labelCls}>
                    采购单价 (元/{formData.unit || 'kg'}) <span className="text-signal-critical-text">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 font-label-sm text-text-muted">¥</span>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={formData.purchasePrice}
                      onChange={(e) => setFormData({ ...formData, purchasePrice: Number(e.target.value) })}
                      className={`${numCls} pl-5`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>
                    标杆出肉率 (0.50 - 1.00) <span className="text-signal-critical-text">*</span>
                  </label>
                  <div className="flex items-center gap-space-xs">
                    <input
                      type="number"
                      step="0.01"
                      min="0.4"
                      max="1.0"
                      required
                      value={formData.standardYieldRate}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormData({
                          ...formData,
                          standardYieldRate: val,
                          skewersPerKg: Number((val * 40).toFixed(1))
                        });
                      }}
                      className={`${numCls} text-signal-live-strong`}
                    />
                    <span className="tabular-nums font-label-sm font-bold text-signal-live-strong whitespace-nowrap">
                      {((formData.standardYieldRate || 0) * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>
                    保质期天数 (天) <span className="text-signal-critical-text">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.shelfLifeDays}
                    onChange={(e) => setFormData({ ...formData, shelfLifeDays: Number(e.target.value) })}
                    className={numCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm pt-space-xs border-t border-border-main">
                <div>
                  <label className={labelCls}>标杆每公斤出串数 (串/kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.skewersPerKg}
                    onChange={(e) => setFormData({ ...formData, skewersPerKg: Number(e.target.value) })}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelCls}>出肉属性与刀工备注</label>
                  <input
                    type="text"
                    placeholder="例: 去筋膜修边后标准出肉率75%，单串25g"
                    value={formData.meatYieldDesc}
                    onChange={(e) => setFormData({ ...formData, meatYieldDesc: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Section 3: 批次、仓储与安全预警 */}
            <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-sm">
              <div className="font-label-micro uppercase font-bold tracking-wider text-text-prominent flex items-center gap-space-xs">
                <Warehouse className="w-3.5 h-3.5 text-text-secondary" />
                <span>③ 批次溯源、存放温区与警戒线</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                <div>
                  <label className={labelCls}>生产批次号</label>
                  <input
                    type="text"
                    value={formData.batchNo}
                    onChange={(e) => setFormData({ ...formData, batchNo: e.target.value })}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>

                <div>
                  <label className={labelCls}>生产/入库日期</label>
                  <input
                    type="date"
                    value={formData.productionDate}
                    onChange={(e) => setFormData({ ...formData, productionDate: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>预估到期日期</label>
                  <div className="w-full h-8 px-2 bg-page-bg border border-border-main rounded-console flex items-center tabular-nums font-label-sm text-text-secondary">
                    {computeExpiryDate(formData.productionDate, formData.shelfLifeDays) || '自动计算'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                <div>
                  <label className={labelCls}>预设存放温区与库位</label>
                  <input
                    type="text"
                    value={formData.storageLocation}
                    onChange={(e) => setFormData({ ...formData, storageLocation: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>安全库存警戒线 ({formData.unit})</label>
                  <input
                    type="number"
                    value={formData.safetyStock}
                    onChange={(e) => setFormData({ ...formData, safetyStock: Number(e.target.value) })}
                    className={`${numCls} text-signal-critical-text`}
                  />
                </div>

                <div>
                  <label className={labelCls}>建议补货量 ({formData.unit})</label>
                  <input
                    type="number"
                    value={formData.reorderSuggestion}
                    onChange={(e) => setFormData({ ...formData, reorderSuggestion: Number(e.target.value) })}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>直通供货商</label>
                <input
                  type="text"
                  placeholder="例: 中粮安达直供冷链"
                  value={formData.supplier}
                  onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="bg-page-bg px-space-md py-space-sm border-t border-border-main flex items-center justify-end gap-space-sm">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent flex items-center gap-1 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover flex items-center gap-1 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-accent-orange" />
              <span>确认建档并生成在库标准</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
