import React, { useState, useEffect } from 'react';
import { ArrowDownToLine, X, Check, Calendar, DollarSign, Scale, Clock, Warehouse, UserCheck } from 'lucide-react';
import { SkuParamItem } from '../../../types';
import { getMerchantSession } from '../../../utils/staffAndRiderAuthEngine';

interface SkuStockInModalProps {
  sku: SkuParamItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (data: {
    quantity: number;
    purchasePrice: number;
    standardYieldRate: number;
    batchNo: string;
    shelfLifeDays: number;
    productionDate: string;
    storageLocation: string;
    operator: string;
    notes: string;
  }) => void;
}

export const SkuStockInModal: React.FC<SkuStockInModalProps> = ({
  sku,
  isOpen,
  onClose,
  onConfirm
}) => {
  const operatorName = getMerchantSession()?.name || '当前操作人未登录';

  const [form, setForm] = useState({
    quantity: 15,
    purchasePrice: 50,
    standardYieldRate: 0.75,
    batchNo: '',
    shelfLifeDays: 5,
    productionDate: new Date().toISOString().slice(0, 10),
    storageLocation: '',
    operator: operatorName,
    notes: '冷链到货，验收入库合格'
  });

  useEffect(() => {
    if (sku) {
      setForm({
        quantity: sku.reorderSuggestion || 15,
        purchasePrice: sku.purchasePrice || 50,
        standardYieldRate: sku.standardYieldRate || 0.75,
        batchNo: `LOT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(10 + Math.random() * 90)}`,
        shelfLifeDays: sku.shelfLifeDays || 5,
        productionDate: new Date().toISOString().slice(0, 10),
        storageLocation: sku.storageLocation || '冷库 A-01 (0-4℃)',
        operator: operatorName,
        notes: '冷链专车送达，封签完好，温控合格'
      });
    }
  }, [sku]);

  if (!isOpen || !sku) return null;

  const computeExpiry = (pDate: string, days: number) => {
    try {
      const d = new Date(pDate);
      d.setDate(d.getDate() + Number(days));
      return d.toISOString().slice(0, 10);
    } catch {
      return '';
    }
  };

  const expiryDate = computeExpiry(form.productionDate, form.shelfLifeDays);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(form);
  };

  const labelCls = 'block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1';
  const inputCls = 'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container';
  const numCls = 'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
          <div className="flex items-center gap-space-sm">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <ArrowDownToLine className="w-3.5 h-3.5 text-signal-live-strong" />
            </div>
            <div>
              <h3 className="font-headline-sm font-bold text-white">物资验收入库 · 转为在库现货</h3>
              <p className="font-label-micro text-white/60">{sku.name} ({sku.sku})</p>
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

        <form onSubmit={handleSubmit}>
          <div className="p-space-md space-y-space-sm max-h-[75vh] overflow-y-auto">
            <div className="bg-signal-live-surface p-space-sm rounded-console border border-signal-live-border font-label-micro text-signal-live-text leading-relaxed">
              当前状态: <strong>{sku.stockStatus === 'pending_in' ? '待入库/冷链在途' : '未在库/缺货'}</strong>。
              入库验收将把物资转为「在库现货」，并记录本次进货单价、出肉率实测值与保质期。
            </div>

            <div className="grid grid-cols-2 gap-space-sm">
              <div>
                <label className={labelCls}>
                  本次入库数量 ({sku.unit}) <span className="text-signal-critical-text">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className={numCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  实际采购单价 (元/{sku.unit}) <span className="text-signal-critical-text">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 font-label-sm text-text-muted">¥</span>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={form.purchasePrice}
                    onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })}
                    className="w-full h-8 pl-6 pr-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-text-prominent focus:outline-none focus:border-dark-container"
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>
                  实测出肉率 (0.50 - 1.00) <span className="text-signal-critical-text">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.4"
                  max="1.0"
                  required
                  value={form.standardYieldRate}
                  onChange={(e) => setForm({ ...form, standardYieldRate: Number(e.target.value) })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num font-bold text-signal-live-strong focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>保质期 (天)</label>
                <input
                  type="number"
                  value={form.shelfLifeDays}
                  onChange={(e) => setForm({ ...form, shelfLifeDays: Number(e.target.value) })}
                  className={numCls}
                />
              </div>

              <div>
                <label className={labelCls}>生产批次编号</label>
                <input
                  type="text"
                  value={form.batchNo}
                  onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console tabular-nums font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className={labelCls}>生产/包装日期</label>
                <input
                  type="date"
                  value={form.productionDate}
                  onChange={(e) => setForm({ ...form, productionDate: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>预计保质到期</label>
                <div className="bg-page-bg border border-border-main rounded-console h-8 px-2 flex items-center tabular-nums font-label-sm text-text-secondary">
                  {expiryDate}
                </div>
              </div>

              <div>
                <label className={labelCls}>存放库位与温区</label>
                <input
                  type="text"
                  value={form.storageLocation}
                  onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>验收说明与冷链温控备注</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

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
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5 text-signal-live-strong" />
              <span>确认验收入库</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
