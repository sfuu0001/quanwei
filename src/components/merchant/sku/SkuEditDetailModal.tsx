import React, { useState, useEffect } from 'react';
import { Tag, X, Save, History, Download, QrCode, Barcode, Calendar, DollarSign, Scale, Clock, Warehouse } from 'lucide-react';
import { SkuParamItem, SkuHistoryLog } from '../../../types';
import { getMerchantSession } from '../../../utils/staffAndRiderAuthEngine';

interface SkuEditDetailModalProps {
  sku: SkuParamItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: SkuParamItem) => void;
  showToast: (msg: string) => void;
}

export const SkuEditDetailModal: React.FC<SkuEditDetailModalProps> = ({
  sku,
  isOpen,
  onClose,
  onSave,
  showToast
}) => {
  const [formData, setFormData] = useState<SkuParamItem | null>(null);

  useEffect(() => {
    if (sku) {
      setFormData({ ...sku });
    }
  }, [sku]);

  if (!isOpen || !sku || !formData) return null;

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

  const renderBarcodeSvg = (skuCode: string) => {
    const bars = [2, 1, 3, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2];
    return (
      <div className="flex flex-col items-center p-2 bg-card-bg rounded-console border border-border-main">
        <svg width="130" height="34" viewBox="0 0 130 34">
          {bars.map((w, idx) => {
            const x = idx * 7 + 4;
            return <rect key={idx} x={x} y="2" width={w} height="30" fill="#111111" />;
          })}
        </svg>
        <span className="tabular-nums font-label-micro font-bold text-text-prominent tracking-widest mt-0.5">
          {skuCode}
        </span>
      </div>
    );
  };

  const handleSave = () => {
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);
    const changes: string[] = [];

    if (formData.purchasePrice !== sku.purchasePrice) {
      changes.push(`单价 ¥${sku.purchasePrice} → ¥${formData.purchasePrice}`);
    }
    if (formData.standardYieldRate !== sku.standardYieldRate) {
      changes.push(
        `出肉率 ${(sku.standardYieldRate * 100).toFixed(0)}% → ${(formData.standardYieldRate * 100).toFixed(0)}%`
      );
    }
    if (formData.shelfLifeDays !== sku.shelfLifeDays) {
      changes.push(`保质期 ${sku.shelfLifeDays}天 → ${formData.shelfLifeDays}天`);
    }
    if (formData.stockStatus !== sku.stockStatus) {
      const statusMap = { in_stock: '在库现货', pending_in: '待入库/在途', out_of_stock: '未在库/缺货' };
      changes.push(
        `在库状态 ${statusMap[sku.stockStatus || 'in_stock']} → ${statusMap[formData.stockStatus || 'in_stock']}`
      );
    }
    if (formData.currentStock !== sku.currentStock) {
      changes.push(`库存 ${sku.currentStock} → ${formData.currentStock}${formData.unit}`);
    }

    const changeSummary = changes.length > 0 ? changes.join(' | ') : '核心参数微调与校验';

    const newLogs: SkuHistoryLog[] = [
      {
        timestamp: nowStr,
        field: '数字参数维护与调优',
        before: `原配置: ¥${sku.purchasePrice}/单价, ${(sku.standardYieldRate * 100).toFixed(0)}%出肉, ${sku.shelfLifeDays}天保质期`,
        after: changeSummary,
        operator: getMerchantSession()?.name || '当前操作人未登录'
      },
      ...(sku.historyLogs || [])
    ];

    const isNowInStock = formData.stockStatus === 'in_stock';
    const updatedItem: SkuParamItem = {
      ...formData,
      isInStock: isNowInStock,
      expiryDate: computeExpiryDate(formData.productionDate, formData.shelfLifeDays),
      historyLogs: newLogs,
      stockValue: formData.currentStock * formData.purchasePrice
    };

    onSave(updatedItem);
  };

  const labelCls = 'block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1';
  const inputCls = 'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container';
  const numCls = 'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container';
  const statusBtnBase = 'h-8 rounded-console border text-center font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center justify-center gap-1';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div className="bg-card-bg w-full max-w-2xl rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
        {/* Header */}
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
          <div className="flex items-center gap-space-sm">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <Tag className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <div>
              <h3 className="font-headline-sm font-bold text-white">{formData.name}</h3>
              <p className="font-label-micro text-white/60">
                {formData.sku} · {formData.category}
              </p>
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

        {/* Modal Body */}
        <div className="p-space-md space-y-space-sm max-h-[75vh] overflow-y-auto">
          {/* 1: Barcode & QR Label Section */}
          <div className="bg-page-bg p-space-sm rounded-console border border-border-main space-y-space-xs">
            <div className="font-label-sm font-bold text-text-prominent flex items-center justify-between">
              <span>① 条码与二维码标贴</span>
              <button
                type="button"
                onClick={() => {
                  const bars = [2, 1, 3, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2];
                  const rects = bars
                    .map((w, idx) => `<rect x="${idx * 7 + 4}" y="2" width="${w}" height="30" fill="#111111" />`)
                    .join('');
                  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="130" height="34" viewBox="0 0 130 34"><rect width="130" height="34" fill="#ffffff"/>${rects}<text x="65" y="32" font-family="'Space Grotesk', sans-serif" font-size="9" font-weight="bold" fill="#111111" text-anchor="middle" letter-spacing="2">${formData.sku}</text></svg>`;
                  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `barcode_${formData.sku}.svg`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                }}
                className="font-label-micro text-signal-sky-strong hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>下载SVG</span>
              </button>
            </div>

            <div className="flex items-center justify-around bg-card-bg p-space-sm rounded-console border border-border-main">
              {renderBarcodeSvg(formData.sku)}
              <div className="flex flex-col items-center">
                <QrCode className="w-11 h-11 text-text-prominent" />
                <span className="tabular-nums font-label-micro text-text-muted mt-0.5">{formData.sku}</span>
              </div>
            </div>
          </div>

          {/* 2: Status & Digital Fields Form */}
          <div className="space-y-space-sm">
            <div className="font-label-sm font-bold text-text-prominent">② 在库状态与核心数字参数设定</div>

            {/* Status selector */}
            <div className="grid grid-cols-3 gap-space-xs">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, stockStatus: 'in_stock', isInStock: true })}
                className={`${statusBtnBase} ${
                  formData.stockStatus === 'in_stock'
                    ? 'bg-signal-live-surface border-signal-live-border text-signal-live-strong'
                    : 'bg-card-bg border-border-main text-text-secondary hover:bg-page-bg'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-signal-live shrink-0" />
                在库现货
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, stockStatus: 'pending_in', isInStock: false })}
                className={`${statusBtnBase} ${
                  formData.stockStatus === 'pending_in'
                    ? 'bg-signal-amber-bg border-signal-amber-surface text-signal-amber-strong'
                    : 'bg-card-bg border-border-main text-text-secondary hover:bg-page-bg'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-signal-amber shrink-0" />
                待入库 / 在途
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, stockStatus: 'out_of_stock', isInStock: false })}
                className={`${statusBtnBase} ${
                  formData.stockStatus === 'out_of_stock'
                    ? 'bg-signal-critical-surface border-signal-critical-border text-signal-critical-text'
                    : 'bg-card-bg border-border-main text-text-secondary hover:bg-page-bg'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-signal-critical shrink-0" />
                未在库 / 缺货
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-space-sm">
              <div>
                <label className={labelCls}>
                  采购单价 (元/{formData.unit})
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.purchasePrice}
                  onChange={(e) => setFormData({ ...formData, purchasePrice: Number(e.target.value) })}
                  className={numCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  标准出肉率 (0.0 - 1.0)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.4"
                  max="1.0"
                  value={formData.standardYieldRate}
                  onChange={(e) => setFormData({ ...formData, standardYieldRate: Number(e.target.value) })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-signal-live-strong focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>保质期 (天)</label>
                <input
                  type="number"
                  value={formData.shelfLifeDays}
                  onChange={(e) => setFormData({ ...formData, shelfLifeDays: Number(e.target.value) })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console tabular-nums font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>当前库存量 ({formData.unit})</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.currentStock}
                  onChange={(e) => setFormData({ ...formData, currentStock: Number(e.target.value) })}
                  className={numCls}
                />
              </div>

              <div>
                <label className={labelCls}>安全库存警戒线 ({formData.unit})</label>
                <input
                  type="number"
                  value={formData.safetyStock}
                  onChange={(e) => setFormData({ ...formData, safetyStock: Number(e.target.value) })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console tabular-nums font-code-num font-bold text-signal-critical-text focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>建议补货量 ({formData.unit})</label>
                <input
                  type="number"
                  value={formData.reorderSuggestion}
                  onChange={(e) => setFormData({ ...formData, reorderSuggestion: Number(e.target.value) })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console tabular-nums font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>生产批次编号</label>
                <input
                  type="text"
                  value={formData.batchNo || ''}
                  onChange={(e) => setFormData({ ...formData, batchNo: e.target.value })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console tabular-nums font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>预设存放库位与温区</label>
                <input
                  type="text"
                  value={formData.storageLocation}
                  onChange={(e) => setFormData({ ...formData, storageLocation: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 3: Revision History Logs */}
          <div className="space-y-space-xs pt-space-xs border-t border-border-main">
            <div className="font-label-sm font-bold text-text-prominent flex items-center gap-space-xs">
              <History className="w-3.5 h-3.5 text-signal-sky-strong" />
              <span>③ 参数修订与调参审计履历</span>
            </div>
            <div className="divide-y divide-border-main bg-page-bg rounded-console border border-border-main max-h-48 overflow-y-auto">
              {(formData.historyLogs || []).length > 0 ? (
                formData.historyLogs?.map((log, idx) => (
                  <div key={idx} className="p-2 font-label-sm flex items-center justify-between gap-space-sm">
                    <div>
                      <span className="font-bold text-text-prominent">{log.field}: </span>
                      <span className="text-text-secondary mr-1">{log.before}</span>
                      <span className="tabular-nums font-bold text-signal-live-strong">→ {log.after}</span>
                    </div>
                    <div className="font-label-micro text-text-muted whitespace-nowrap">
                      {log.operator} · {log.timestamp}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-2 text-center text-text-light-mono font-label-micro">暂无历史调参记录</div>
              )}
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
            type="button"
            onClick={handleSave}
            className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5 text-accent-orange" />
            <span>保存参数变更</span>
          </button>
        </div>
      </div>
    </div>
  );
};
