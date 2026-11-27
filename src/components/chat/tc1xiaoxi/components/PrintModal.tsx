import React from 'react';
import { Order } from '../utils/order-pipeline';

interface PrintModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmPrint: () => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({
  order,
  isOpen,
  onClose,
  onConfirmPrint,
}) => {
  if (!isOpen || !order) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="bg-white rounded-[3px] border border-[#D3D1CB] w-full max-w-xs shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-[#D3D1CB] flex items-center justify-between bg-[#FCFCFB]">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-[#5A5854]">print</span>
            <h2 id="print-modal-title" className="font-headline-sm font-bold text-xs text-[#37352F]">
              后厨热敏小票补打
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭小票"
            className="w-6 h-6 flex items-center justify-center text-[#8A9096] hover:text-[#37352F] rounded-[3px]"
          >
            <span className="material-symbols-outlined text-[15px]">close</span>
          </button>
        </div>

        {/* Realistic Thermal Receipt Mockup */}
        <div className="p-4 bg-[#fefefe] flex flex-col items-center">
          <div className="w-full bg-[#fdfaf2] p-3 rounded border border-dashed border-[#D3D1CB] tabular-nums text-[11px] text-[#37352F] shadow-inner">
            <div className="text-center font-bold text-sm border-b border-dashed border-[#D3D1CB] pb-1 mb-2">
              *** {order.truckName} ***
            </div>
            <div className="flex justify-between font-bold text-xs mb-1">
              <span>{order.channelLabel}</span>
              <span>{order.id}</span>
            </div>
            <div className="text-[10px] text-[#8A9096] mb-2 border-b border-[#E2E2DF] pb-1">
              打印时间: 2026-10-15 {order.time}
            </div>

            <div className="flex flex-col gap-1.5 my-2 border-b border-dashed border-[#D3D1CB] pb-2">
              {order.dishes.map((dish, i) => (
                <div key={i} className="flex justify-between items-start text-xs">
                  <div className="flex flex-col">
                    <span className="font-bold">{dish.name}</span>
                    <span className="text-[10px] text-[#8A9096]">{dish.spec}</span>
                  </div>
                  <span className="font-bold">x1</span>
                </div>
              ))}
            </div>

            <div className="flex justify-between font-bold text-xs pt-1">
              <span>合计金额:</span>
              <span className="font-amount">¥{order.price}</span>
            </div>

            <div className="text-center text-[9px] text-[#A8A6A1] mt-3">
              [ URBAN RADAR 工控自动打印系统 ]
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-2.5 border-t border-[#D3D1CB] bg-[#FCFCFB] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-[3px] bg-white border border-[#D3D1CB] text-[#5A5854] text-xs font-bold hover:bg-[#F6F6F4]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmPrint();
              onClose();
            }}
            className="px-3 py-1 rounded-[3px] bg-[#3f4a5b] text-white text-xs font-bold hover:bg-[#005077] flex items-center gap-1 shadow-xs"
          >
            <span className="material-symbols-outlined text-[14px]">print</span>
            <span>立即送打</span>
          </button>
        </div>
      </div>
    </div>
  );
};
