import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';

interface EditOrderModalProps {
  order: Order;
  onClose: () => void;
  onSave: (updatedOrder: Order) => void;
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({ order, onClose, onSave }) => {
  const [table, setTable] = useState(order.tableInfo?.table || '');
  const [notes, setNotes] = useState(order.notes || '');
  const [paymentMethod, setPaymentMethod] = useState(order.paymentMethod);
  const [items, setItems] = useState(order.items);

  const handleQuantityChange = (itemId: string, delta: number) => {
    sound.playTick();
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      })
    );
  };

  const handleConfirm = () => {
    sound.playCompleteChime();
    const updatedOrder: Order = {
      ...order,
      notes,
      paymentMethod,
      tableInfo: order.tableInfo ? { ...order.tableInfo, table } : undefined,
      items,
    };
    onSave(updatedOrder);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-[390px] w-[92vw] max-h-[88vh] rounded-[6px] shadow-2xl border border-[#cbd5e1] overflow-hidden flex flex-col"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#f8fafc] border-b border-[#e2e8f0]">
          <div className="flex items-center gap-1.5 font-bold text-[#1e293b] text-[15px]">
            <span className="material-symbols-outlined text-[18px] text-[#006494]">edit_document</span>
            <span>工单修改 · #{order.id}</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded text-[#64748b] hover:text-[#0f172a] hover:bg-[#e2e8f0] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 space-y-3.5 text-[13px] text-[#334155] max-h-[75vh] overflow-y-auto">
          {/* Order Info Summary */}
          <div className="flex items-center justify-between p-2.5 rounded-[4px] bg-[#f1f5f9] tabular-nums text-[12px]">
            <span>渠道: <strong>{order.channelLabel}</strong></span>
            <span>时间: <strong>{order.createdAt}</strong></span>
            <span>状态: <strong>{order.statusText}</strong></span>
          </div>

          {/* Table / Location (if dine-in) */}
          {order.type === 'dine-in' && (
            <div>
              <label className="block text-[#475569] font-semibold mb-1 text-[12px]">桌号与就餐区域</label>
              <input
                type="text"
                value={table}
                onChange={(e) => setTable(e.target.value)}
                className="w-full px-3 py-1.5 rounded-[4px] border border-[#cbd5e1] focus:border-[#006494] outline-hidden text-[13px] form-input-focus"
                placeholder="例如: A2号桌 (3人)"
              />
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-[#475569] font-semibold mb-1 text-[12px]">特别烹饪备注与客诉记录</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-1.5 rounded-[4px] border border-[#cbd5e1] focus:border-[#006494] outline-hidden text-[13px] form-input-focus"
              placeholder="例如: 少油微辣、免葱、加双份酱料、加急制作等"
            />
          </div>

          {/* Items count adjustment */}
          <div>
            <label className="block text-[#475569] font-semibold mb-1.5 text-[12px]">
              已点菜品明细与份数微调
            </label>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2 rounded-[4px] bg-[#f8fafc] border border-[#e2e8f0] transition-colors hover:border-[#cbd5e1]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#1e293b] truncate text-[13px]">{item.name}</div>
                    <div className="text-[11px] text-[#64748b] truncate">{item.spec}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.86 }}
                      onClick={() => handleQuantityChange(item.id, -1)}
                      className="w-6 h-6 rounded bg-white border border-[#cbd5e1] text-[#475569] hover:bg-[#e2e8f0] flex items-center justify-center font-bold cursor-pointer"
                    >
                      -
                    </motion.button>
                    <span className="tabular-nums font-bold text-[13px] w-6 text-center text-[#0f172a]">
                      {item.quantity}
                    </span>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.86 }}
                      onClick={() => handleQuantityChange(item.id, 1)}
                      className="w-6 h-6 rounded bg-white border border-[#cbd5e1] text-[#475569] hover:bg-[#e2e8f0] flex items-center justify-center font-bold cursor-pointer"
                    >
                      +
                    </motion.button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-[#f8fafc] border-t border-[#e2e8f0]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onClose}
            className="px-3 py-1.5 rounded-[4px] bg-white border border-[#cbd5e1] text-[#475569] hover:bg-[#f1f5f9] text-[12px] font-semibold transition-colors cursor-pointer"
          >
            取消
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={handleConfirm}
            className="px-4 py-1.5 rounded-[4px] bg-[#006494] text-white hover:brightness-110 text-[12px] font-bold shadow-xs transition-all cursor-pointer"
          >
            保存工单修改
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
