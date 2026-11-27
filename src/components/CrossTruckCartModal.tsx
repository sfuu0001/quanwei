import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Truck,
  Trash2,
  ArrowRight,
  ShoppingBag,
  X,
  Sparkles
} from 'lucide-react';
import { DishItem } from '../types';

export interface CrossTruckCartModalProps {
  isOpen: boolean;
  currentTruckName: string;
  currentCartItemCount: number;
  currentCartTotal: number;
  newTruckName: string;
  newDishItem?: DishItem | null;
  onConfirmSwitchAndClear: () => void;
  onCancelKeepExisting: () => void;
}

export const CrossTruckCartModal: React.FC<CrossTruckCartModalProps> = ({
  isOpen,
  currentTruckName,
  currentCartItemCount,
  currentCartTotal,
  newTruckName,
  newDishItem,
  onConfirmSwitchAndClear,
  onCancelKeepExisting
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancelKeepExisting}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs cursor-pointer"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#e2e2df] overflow-hidden z-10"
        >
          {/* Header Bar */}
          <div className="bg-[#fdf6e3]/80 border-b border-[#ecd9a8]/80 px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#f7e9c9] border border-[#dcbd7e] text-[#8f4d00] flex items-center justify-center shrink-0 shadow-2xs">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#111827] tracking-tight">
                  跨餐车点餐冲突拦截
                </h3>
                <p className="text-[11px] text-[#7a4200] font-medium">
                  每笔外卖/堂食仅支持从单一餐车站台发货
                </p>
              </div>
            </div>
            <button
              onClick={onCancelKeepExisting}
              className="text-[#A8A6A1] hover:text-[#5A5854] p-1 rounded-lg hover:bg-[#F6F6F4] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-5 space-y-4 text-xs text-[#37352f]">
            {/* Visual Contrast Cards */}
            <div className="grid grid-cols-1 gap-2.5">
              {/* Current Cart */}
              <div className="p-3 bg-[#fcfcfb] rounded-xl border border-[#e8e8e4] flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-[#8A9096] uppercase tracking-wider block">
                    当前购物车归属
                  </span>
                  <div className="flex items-center gap-1.5 font-bold text-[#111827]">
                    <Truck className="w-3.5 h-3.5 text-[#71767B] shrink-0" />
                    <span>{currentTruckName}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-[#8A9096] block">共 {currentCartItemCount} 件餐品</span>
                  <span className="tabular-nums font-bold text-xs text-[#37352F]">
                    ¥{currentCartTotal.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Arrow Divider */}
              <div className="flex items-center justify-center text-[#A8A6A1]">
                <ArrowRight className="w-4 h-4 rotate-90 sm:rotate-0" />
              </div>

              {/* Target Truck */}
              <div className="p-3 bg-[#edf3ec]/60 rounded-xl border border-[#c4dcbc]/80 flex items-center justify-between">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-[#244c35] uppercase tracking-wider block">
                    新选餐品餐车归属
                  </span>
                  <div className="flex items-center gap-1.5 font-bold text-[#2b593f]">
                    <Sparkles className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />
                    <span>{newTruckName}</span>
                  </div>
                </div>
                {newDishItem && (
                  <div className="text-right">
                    <span className="text-[11px] text-[#1f4230] font-bold block">{newDishItem.name}</span>
                    <span className="tabular-nums font-bold text-xs text-[#244c35]">
                      ¥{newDishItem.price.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Explanation Note */}
            <div className="bg-[#f7f7f5] p-3 rounded-xl border border-[#ecece9] text-[11.5px] leading-relaxed text-[#5a5854]">
              💡 <strong>系统说明</strong>：黑曜石流动餐车分布在上海不同重点商圈，烹饪出餐与骑手取货路径完全独立。若切换至【{newTruckName}】，系统将为您清空原选购单并开启新餐车下单流程。
            </div>
          </div>

          {/* Action Footer */}
          <div className="bg-[#fcfcfb] border-t border-[#e8e8e4] px-5 py-3.5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancelKeepExisting}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#5A5854] bg-white border border-[#d3d1cb] hover:bg-[#FCFCFB] transition-colors shadow-2xs cursor-pointer"
            >
              保留原购物车
            </button>
            <button
              type="button"
              onClick={onConfirmSwitchAndClear}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#a01616] hover:bg-[#881313] active:scale-95 transition shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清空原车并切换点餐</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
