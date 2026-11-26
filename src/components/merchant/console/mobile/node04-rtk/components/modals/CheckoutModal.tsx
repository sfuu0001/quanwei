import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';

interface CheckoutModalProps {
  order: Order;
  onClose: () => void;
  onCheckoutComplete: (orderId: string) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ order, onClose, onCheckoutComplete }) => {
  const [paymentMethod, setPaymentMethod] = useState<'wechat' | 'alipay' | 'cash' | 'card'>('wechat');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const subtotal = order.netAmount || order.totalAmount || 128;
  const tax = Number((subtotal * 0.06).toFixed(2));
  const serviceFee = Number((subtotal * 0.05).toFixed(2));
  const total = Number((subtotal + tax + serviceFee).toFixed(2));
  const verifyCode = `SETTLE-${order.id}-${Math.floor(1000 + Math.random() * 9000)}`;

  const handleExecuteCheckout = () => {
    sound.playCompleteChime();
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setIsSuccess(true);
      setTimeout(() => {
        onCheckoutComplete(order.id);
        onClose();
      }, 1200);
    }, 800);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-[390px] w-[92vw] max-h-[88vh] rounded-[6px] shadow-2xl border border-[#d1d5db] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#006494] text-white">
          <div className="flex items-center gap-1.5 font-bold text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#38bdf8]">receipt_long</span>
            <span>收银结算中枢 · 动态付款码与核销清单</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-4 text-[12px] text-slate-700 max-h-[75vh] overflow-y-auto">
          {/* Order Meta */}
          <div className="p-3 bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db] flex items-center justify-between">
            <div>
              <div className="tabular-nums font-bold text-[13px] text-[#0f172a]">#{order.id}</div>
              <div className="text-[10.5px] text-slate-500">渠道: {order.channelLabel} · 创建: {order.createdAt}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-400">核销唯一验证码</div>
              <div className="tabular-nums text-[11px] font-bold text-[#006494]">{verifyCode}</div>
            </div>
          </div>

          {/* Itemized Checkout List */}
          <div className="border border-slate-200 rounded-[4px] overflow-hidden">
            <div className="bg-slate-100 px-3 py-1.5 font-bold text-slate-600 text-[11px] flex justify-between">
              <span>菜品明细清单</span>
              <span>金额 (元)</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto p-2 space-y-1">
              {order.items.map((item, idx) => (
                <div key={item.id || idx} className="flex justify-between items-center py-1 text-[11.5px]">
                  <div>
                    <span className="font-bold text-slate-800">{item.name}</span>
                    <span className="text-slate-400 text-[10px] ml-1">x{item.quantity}</span>
                  </div>
                  <span className="tabular-nums font-bold text-slate-900">
                    ¥{((item.price || 58) * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Fee Breakdown */}
          <div className="p-3 bg-slate-50 rounded-[4px] border border-slate-200 space-y-1 text-[11.5px]">
            <div className="flex justify-between text-slate-600">
              <span>菜品小计:</span>
              <span className="tabular-nums font-bold text-slate-800">¥{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>税费 (6%):</span>
              <span className="tabular-nums font-bold text-slate-800">¥{tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>服务费与餐具 (5%):</span>
              <span className="tabular-nums font-bold text-slate-800">¥{serviceFee.toFixed(2)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-[13px] font-extrabold text-[#0f172a]">
              <span>应付总计:</span>
              <span className="tabular-nums text-[#006494] text-[15px]">
                ¥<CashRegisterTicker value={total.toFixed(2)} />
              </span>
            </div>
          </div>

          {/* Payment Method Selector & Dynamic QR Code Generation */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-600">选择收银支付通道与动态二维码生成：</div>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'wechat', label: '微信支付', icon: 'qr_code_2' },
                { id: 'alipay', label: '支付宝', icon: 'account_balance_wallet' },
                { id: 'cash', label: '现金收银', icon: 'payments' },
                { id: 'card', label: '刷卡/NFC', icon: 'credit_card' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { sound.playTick(); setPaymentMethod(m.id as any); }}
                  className={`py-2 px-1 rounded-[4px] border text-center flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                    paymentMethod === m.id
                      ? 'bg-[#006494] text-white border-[#006494] font-bold shadow-2xs'
                      : 'bg-white text-slate-700 border-[#cbd5e1] hover:border-[#006494]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">{m.icon}</span>
                  <span className="text-[10.5px]">{m.label}</span>
                </button>
              ))}
            </div>

            {/* Dynamic Scannable QR Code Box */}
            <div className="p-3 bg-[#090d16] rounded-[4px] flex items-center gap-3 text-white">
              <div className="w-20 h-20 bg-white p-1 rounded-[4px] flex items-center justify-center shrink-0">
                {/* Simulated SVG QR Code */}
                <svg viewBox="0 0 100 100" className="w-full h-full">
                  <path d="M0 0h35v35H0zM10 10h15v15H10zM65 0h35v35H65zM75 10h15v15H75zM0 65h35v35H0zM10 75h15v15H10z" fill="#0f172a" />
                  <path d="M40 10h20v20H40zM40 40h20v20H40zM70 40h20v20H70zM10 40h20v20H10zM40 70h20v20H40zM70 70h20v20H70z" fill="#006494" />
                </svg>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="font-bold text-sky-400">
                  {paymentMethod === 'wechat' ? '微信聚合动态收银码' : paymentMethod === 'alipay' ? '支付宝动态收银码' : '现金/刷卡凭条'}
                </div>
                <div className="text-slate-300">请顾客出示付款码或使用扫码枪扫描此动态二维码完成 ¥{total.toFixed(2)} 收款</div>
                <div className="tabular-nums text-[9.5px] text-emerald-400">状态: 动态码已实时生成 · 等待扫码回调...</div>
              </div>
            </div>
          </div>

          {/* Success Banner */}
          <AnimatePresence>
            {isSuccess && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3 bg-emerald-50 border border-emerald-200 rounded-[4px] flex items-center gap-2.5 text-emerald-800"
              >
                <span className="material-symbols-outlined text-[20px] text-emerald-600 animate-bounce">verified</span>
                <div>
                  <div className="font-bold">结账收款成功 · 联单已自动打印</div>
                  <div className="text-[10.5px] text-emerald-700">系统已生成唯一核销凭证 {verifyCode}，桌台已释放为空闲</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-3 bg-[#FAF9F7] border-t border-[#d1d5db]">
          <span className="text-[11px] text-slate-400 tabular-nums">交易鉴权码: #{order.id}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-[4px] bg-white border border-[#d1d5db] text-slate-700 text-[12px] font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleExecuteCheckout}
              disabled={isProcessing || isSuccess}
              className="px-4 py-1.5 rounded-[4px] bg-[#006494] hover:bg-[#004e75] text-white text-[12px] font-bold disabled:opacity-50 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">check_circle</span>
              <span>{isProcessing ? '正在处理收款...' : isSuccess ? '结账完成' : `确认收款并结账 (¥${total.toFixed(2)})`}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
