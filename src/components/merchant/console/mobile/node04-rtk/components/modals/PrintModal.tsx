import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';

interface PrintModalProps {
  order: Order;
  onClose: () => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({ order, onClose }) => {
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);

  const handlePrint = () => {
    setPrinting(true);
    sound.playPrintSound();
    setTimeout(() => {
      setPrinting(false);
      setPrinted(true);
      setTimeout(() => {
        onClose();
      }, 900);
    }, 1200);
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
        className="bg-white max-w-sm w-full rounded-[4px] shadow-2xl border border-[#d1d5db] overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9F7] border-b border-[#d1d5db]">
          <div className="flex items-center gap-1.5 font-bold text-[#0f172a] text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#006699]">print</span>
            <span>热敏小票指令预览</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-[#A8A6A1] hover:text-[#5A5854] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Thermal Paper Simulation */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="p-4 overflow-y-auto tabular-nums text-[12px] bg-[#FAF9F7] text-[#111827] border mx-4 my-3 shadow-2xs rounded-[3px] border-dashed border-[#A8A6A1] animate-receipt"
        >
          <div className="text-center font-bold text-[14px] tracking-widest pb-1 border-b border-dashed border-[#A8A6A1]">
            黑曜石流动餐车 01号
          </div>
          <div className="text-center text-[10px] text-[#8A9096] pt-0.5 pb-2">
            RTK-NODE-04 · 档口主厨现制单
          </div>

          <div className="flex justify-between py-1 border-b border-dashed border-[#D3D1CB] text-[11px]">
            <span>单号: #{order.id}</span>
            <span className="font-bold">[{order.channelLabel}]</span>
          </div>

          {order.tableInfo && (
            <div className="flex justify-between py-1 text-[11px]">
              <span>桌号: {order.tableInfo.table}</span>
              <span>服务员: {order.tableInfo.server}</span>
            </div>
          )}

          {order.pickupInfo && (
            <div className="flex justify-between py-1 text-[11px]">
              <span>存餐柜: {order.pickupInfo.lockerName}</span>
              <span className="font-bold">码: {order.pickupInfo.pickupCode}</span>
            </div>
          )}

          {order.deliveryInfo && (
            <div className="py-1 text-[11px]">
              <div>骑手: {order.deliveryInfo.riderName} ({order.deliveryInfo.riderPhone})</div>
              <div className="truncate text-[#71767B]">地址: {order.deliveryInfo.address}</div>
            </div>
          )}

          <div className="text-[10px] text-[#8A9096] pb-1">
            下单时间: 2026-10-02 {order.createdAt}
          </div>

          {/* Dish item list */}
          <div className="border-t border-b border-dashed border-[#A8A6A1] py-1.5 my-1.5 space-y-1">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between items-start text-[11px]">
                <div className="flex-1 pr-2">
                  <div className="font-bold leading-tight">{item.name}</div>
                  <div className="text-[10px] text-[#8A9096]">{item.spec}</div>
                </div>
                <div className="font-bold whitespace-nowrap">x{item.quantity}</div>
              </div>
            ))}
          </div>

          <div className="flex justify-between text-[12px] font-bold pt-1">
            <span>实收金额</span>
            <span className="text-[14px] text-[#006699]">¥{order.netAmount.toFixed(2)}</span>
          </div>
          <div className="text-[10px] text-[#8A9096] pt-0.5">
            支付渠道: {order.paymentMethod}
          </div>

          {/* Simulated Barcode */}
          <div className="mt-3 pt-2 border-t border-dashed border-[#A8A6A1] text-center">
            <div className="tabular-nums tracking-widest text-[9px] text-[#A8A6A1]">
              ||| | |||| | ||| |||| || | |||| |||
            </div>
            <div className="text-[9px] text-[#8A9096] tracking-wider">
              *{order.id.replace(/[^0-9]/g, '')}*
            </div>
          </div>
        </motion.div>

        {/* Modal Actions */}
        <div className="flex items-center justify-between p-3 bg-[#FAF9F7] border-t border-[#d1d5db] gap-2">
          <div className="flex items-center gap-1.5 text-[#8A9096] text-[11px]">
            <span className="w-2 h-2 rounded-full bg-[#4d7a45] animate-pulse"></span>
            <span>主厨热敏: 就绪</span>
          </div>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onClose}
              disabled={printing}
              className="px-3.5 py-1.5 rounded-[4px] bg-white border border-[#d1d5db] text-[#5A5854] text-[12px] font-medium hover:bg-[#FCFCFB] transition-colors cursor-pointer"
            >
              取消
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={handlePrint}
              disabled={printing}
              className="flex items-center gap-1 px-4 py-1.5 rounded-[4px] bg-[#006699] text-white text-[12px] font-bold hover:bg-[#005580] transition-all disabled:opacity-50 shadow-2xs cursor-pointer"
            >
              <span className={`material-symbols-outlined text-[16px] ${printing ? 'animate-spin' : ''}`}>
                {printed ? 'check' : 'print'}
              </span>
              <span>{printing ? '正在出纸...' : printed ? '出纸完毕' : '立即打印'}</span>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
