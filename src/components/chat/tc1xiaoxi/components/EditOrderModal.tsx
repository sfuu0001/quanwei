import React, { useState } from 'react';
import { Order } from '../utils/order-pipeline';

interface EditOrderModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveOrderNotes: (orderId: string, note: string) => void;
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({
  order,
  isOpen,
  onClose,
  onSaveOrderNotes,
}) => {
  const [note, setNote] = useState('');

  if (!isOpen || !order) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-title"
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="bg-white rounded-[3px] border border-[#D3D1CB] w-full max-w-sm shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-3.5 py-3 border-b border-[#D3D1CB] flex items-center justify-between bg-[#FCFCFB]">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-[#3f4a5b]">edit_note</span>
            <h2 id="edit-order-title" className="font-headline-sm font-bold text-sm text-[#37352F]">
              改单与后厨批注 · {order.id}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭改单"
            className="w-7 h-7 flex items-center justify-center text-[#8A9096] hover:text-[#37352F] rounded-[3px]"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 flex flex-col gap-3 text-xs">
          <div className="bg-[#FCFCFB] p-2.5 rounded border border-[#E2E2DF]">
            <div className="flex justify-between font-bold text-[#5A5854]">
              <span>{order.truckName} · {order.channelLabel}</span>
              <span className="tabular-nums text-[#3f4a5b] font-amount">¥{order.price}</span>
            </div>
            <div className="mt-1.5 flex flex-col gap-1">
              {order.dishes.map((dish, i) => (
                <div key={i} className="flex justify-between text-[#71767B]">
                  <span>{dish.name}</span>
                  <span className="tabular-nums text-[10px] text-[#A8A6A1]">{dish.spec}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="order-note-input" className="font-bold text-[#5A5854]">
              加急催菜 / 特殊忌口批注
            </label>
            <textarea
              id="order-note-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：少辣少盐、加急出餐、先上饮品等..."
              rows={3}
              className="w-full p-2 rounded-[3px] border border-[#D3D1CB] text-[#37352F] focus:outline-none focus:border-[#3f4a5b] resize-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {['加急催单', '免葱免蒜', '打包带走', '平扒炉回热', '先上饮品'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setNote((prev) => (prev ? `${prev}，${tag}` : tag))}
                className="px-2 py-0.5 rounded-[2px] bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] tabular-nums text-[10px] border border-[#E2E2DF]"
              >
                +{tag}
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#D3D1CB] bg-[#FCFCFB] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[3px] bg-white border border-[#D3D1CB] text-[#5A5854] font-bold hover:bg-[#F6F6F4]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveOrderNotes(order.id, note || '已加急标记');
              onClose();
            }}
            className="px-4 py-1.5 rounded-[3px] bg-[#3f4a5b] text-white font-bold hover:bg-[#005077] shadow-xs"
          >
            保存并同步厨房
          </button>
        </div>
      </div>
    </div>
  );
};
