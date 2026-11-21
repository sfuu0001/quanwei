import React, { useState, useEffect } from 'react';
import { ArrowUpFromLine, X, AlertTriangle, Check, Trash2 } from 'lucide-react';
import { SkuParamItem } from '../../../types';
import { getMerchantSession } from '../../../utils/staffAndRiderAuthEngine';

interface SkuStockOutModalProps {
  sku: SkuParamItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (data: {
    actionType: 'permanent_delete' | 'mark_out_of_stock' | 'kitchen_loss_stock_out';
    quantity: number;
    operator: string;
    reason: string;
  }) => void;
}

export const SkuStockOutModal: React.FC<SkuStockOutModalProps> = ({
  sku,
  isOpen,
  onClose,
  onConfirm
}) => {
  const [actionType, setActionType] = useState<'permanent_delete' | 'mark_out_of_stock' | 'kitchen_loss_stock_out'>(
    'kitchen_loss_stock_out'
  );
  const [quantity, setQuantity] = useState<number>(0);
  const [operator] = useState<string>(getMerchantSession()?.name || '当前操作人未登录');
  const [reason, setReason] = useState<string>('后厨晚市串肉领料出库');

  useEffect(() => {
    if (sku) {
      if (sku.currentStock > 0) {
        setActionType('kitchen_loss_stock_out');
        setQuantity(sku.currentStock);
        setReason('后厨晚市串肉领料出库');
      } else {
        setActionType('permanent_delete');
        setQuantity(0);
        setReason('SKU档案淘汰或供方停产');
      }
    }
  }, [sku]);

  if (!isOpen || !sku) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      actionType,
      quantity,
      operator,
      reason
    });
  };

  const labelCls = 'block font-label-micro uppercase font-bold tracking-wider text-text-muted mb-1';
  const inputCls = 'w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container';
  const cardBase = 'block p-space-sm rounded-console border cursor-pointer transition-colors';
  const cardIdle = 'bg-card-bg border-border-main text-text-secondary hover:bg-page-bg';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
      <div className="bg-card-bg w-full max-w-md rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast font-label-sm">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
          <div className="flex items-center gap-space-sm">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <ArrowUpFromLine className="w-3.5 h-3.5 text-signal-critical-text" />
            </div>
            <div>
              <h3 className="font-headline-sm font-bold text-white">库存出库 / 状态变更 / 注销</h3>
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
            <div className="bg-page-bg p-space-sm rounded-console border border-border-main font-label-micro text-text-secondary">
              当前在库状态: <strong className="text-text-prominent">{sku.stockStatus === 'in_stock' ? '在库现货' : sku.stockStatus === 'pending_in' ? '待入库在途' : '未在库/缺货'}</strong> · 当前存量: <strong className="text-text-prominent">{sku.currentStock} {sku.unit}</strong> (参考价值 ¥{sku.stockValue.toFixed(1)})
            </div>

            <div>
              <label className={`${labelCls} mb-1.5`}>选择出库/核销操作类型</label>
              <div className="space-y-space-sm">
                <label className={`${cardBase} ${
                  actionType === 'kitchen_loss_stock_out'
                    ? 'bg-signal-amber-bg border-signal-amber-surface text-signal-amber-strong font-semibold'
                    : cardIdle
                }`}>
                  <div className="flex items-center gap-space-sm">
                    <input
                      type="radio"
                      name="deleteActionType"
                      checked={actionType === 'kitchen_loss_stock_out'}
                      onChange={() => {
                        setActionType('kitchen_loss_stock_out');
                        setReason('后厨晚市串肉领料出库');
                      }}
                      className="accent-dark-container cursor-pointer"
                    />
                    <span className="font-label-sm">领料出库 / 烹饪损耗核销</span>
                  </div>
                  <div className="font-label-micro text-text-muted ml-5 mt-0.5">
                    扣减部分或全部在库存量，保留出肉率与采购单价记录留痕
                  </div>
                </label>

                <label className={`${cardBase} ${
                  actionType === 'mark_out_of_stock'
                    ? 'bg-signal-critical-surface border-signal-critical-border text-signal-critical-text font-semibold'
                    : cardIdle
                }`}>
                  <div className="flex items-center gap-space-sm">
                    <input
                      type="radio"
                      name="deleteActionType"
                      checked={actionType === 'mark_out_of_stock'}
                      onChange={() => {
                        setActionType('mark_out_of_stock');
                        setReason('批次售尽清库下架');
                      }}
                      className="accent-dark-container cursor-pointer"
                    />
                    <span className="font-label-sm">清空库存并标为「未在库/售尽缺货」</span>
                  </div>
                  <div className="font-label-micro text-text-muted ml-5 mt-0.5">
                    将库存清零并标记为缺货，保留该 SKU 档案与历史出肉率标准
                  </div>
                </label>

                <label className={`${cardBase} ${
                  actionType === 'permanent_delete'
                    ? 'bg-signal-critical-surface border-signal-critical-strong text-signal-critical-text font-semibold'
                    : cardIdle
                }`}>
                  <div className="flex items-center gap-space-sm">
                    <input
                      type="radio"
                      name="deleteActionType"
                      checked={actionType === 'permanent_delete'}
                      onChange={() => {
                        setActionType('permanent_delete');
                        setReason('SKU档案淘汰或供方停产');
                      }}
                      className="accent-dark-container cursor-pointer"
                    />
                    <span className="font-label-sm">彻底注销该 SKU 档案 (永久移除)</span>
                  </div>
                  <div className="font-label-micro text-signal-critical-text ml-5 mt-0.5">
                    从数字参数中台中彻底移除本原料 SKU
                  </div>
                </label>
              </div>
            </div>

            {actionType === 'kitchen_loss_stock_out' && (
              <div>
                <label className={labelCls}>
                  本次出库数量 ({sku.unit}) (最大 {sku.currentStock}{sku.unit})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={sku.currentStock}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-num text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
            )}

            <div>
              <label className={labelCls}>操作原因与出库留痕说明</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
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
              className="h-8 px-3 rounded-console bg-signal-critical-strong text-white hover:opacity-90 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>确认执行操作</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
