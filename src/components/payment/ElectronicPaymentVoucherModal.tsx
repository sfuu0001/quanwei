import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Printer,
  Download,
  X,
  CreditCard,
  Building,
  QrCode,
  Clock,
  FileText,
  AlertCircle,
  Sparkles,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { motion } from 'motion/react';
import { PaymentVoucher } from '../../types/payment';

interface ElectronicPaymentVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  voucher: PaymentVoucher | null;
  onGoToOrderTracking?: (orderNo: string) => void;
  onReprintPrintReceipt?: () => void;
}

export const ElectronicPaymentVoucherModal: React.FC<ElectronicPaymentVoucherModalProps> = ({
  isOpen,
  onClose,
  voucher,
  onGoToOrderTracking,
  onReprintPrintReceipt
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!isOpen || !voucher) return null;

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handlePrint = () => {
    onReprintPrintReceipt?.();
    window.print();
  };

  return (
    <div
      id="electronic-payment-voucher-modal"
      className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-normal"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.2 }}
        className="bg-white rounded-[5px] border border-[#e2e2dc] shadow-2xl max-w-md w-full overflow-hidden text-[#111827] relative"
      >
        {/* Top Dark Header */}
        <div className="bg-[#1a1a17] text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-[5px] bg-[#4d7a45]/20 border border-[#7fae76]/40 flex items-center justify-center text-[#7fae76]">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wide">
                电子支付凭据 · 资金清算回执
              </h3>
              <p className="text-[10px] text-[#A8A6A1] tabular-nums">
                防伪凭证号：{voucher.voucherNo}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[5px] bg-[#37352F] hover:bg-[#5A5854] text-[#D3D1CB] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Official Ticket Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto bg-[#fcfcfb]">
          {/* Main Clearing Stamp Card */}
          <div className="p-4 rounded-xl bg-white border border-[#E2E2DF] shadow-2xs text-center space-y-2 relative overflow-hidden">
            {/* Watermark badge */}
            <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full border-4 border-[#4d7a45]/10 pointer-events-none flex items-center justify-center -rotate-12">
              <span className="text-[10px] font-black text-[#2b593f]/30 uppercase tracking-widest">
                VERIFIED
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#edf3ec] border border-[#c4dcbc] text-[#1f4230] text-[10.5px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2b593f]" />
              <span>资金结算清算成功 · 双轨存证承保</span>
            </div>

            <div className="text-3xl font-black text-[#001020] tabular-nums">
              <span className="text-xl mr-0.5">¥</span>
              {voucher.paidAmount.toFixed(2)}
            </div>

            <p className="text-xs text-[#71767B] font-medium">
              付款渠道：<span className="font-bold text-[#111827]">{voucher.channelName}</span>
            </p>

            {/* Escrow Status Pill */}
            <div className="pt-2 border-t border-[#F6F6F4] flex items-center justify-center gap-2">
              {voucher.escrowStatus === 'verified_synced' && (
                <span className="text-[10px] px-2 py-0.5 bg-[#dfe9dc]/70 text-[#1f4230] rounded font-bold">
                  ● 云端实时对账完成 (同源入账)
                </span>
              )}
              {voucher.escrowStatus === 'local_fallback_escrowed' && (
                <span className="text-[10px] px-2 py-0.5 bg-[#f7e9c9]/80 text-[#7a4200] rounded font-bold">
                  ● 离线兜底承保中 (先行制作出单)
                </span>
              )}
              {voucher.escrowStatus === 'reconciled' && (
                <span className="text-[10px] px-2 py-0.5 bg-[#dbe6f5]/80 text-[#143c68] rounded font-bold">
                  ● 异步补偿对账已归档
                </span>
              )}
            </div>
          </div>

          {/* Detailed Verification Information */}
          <div className="p-3.5 rounded-xl bg-white border border-[#E2E2DF] text-xs space-y-2.5">
            <div className="text-[11px] font-black text-[#37352F] uppercase tracking-wider pb-1 border-b border-[#F6F6F4] flex items-center justify-between">
              <span>清算与对账审计详情</span>
              <span className="tabular-nums text-[9px] text-[#A8A6A1]">AUDIT PASS</span>
            </div>

            <div className="grid grid-cols-2 gap-y-2 text-[11px]">
              <div>
                <span className="text-[#8A9096] block text-[10px]">关联订单单号</span>
                <span className="tabular-nums font-bold text-[#37352F] flex items-center gap-1">
                  {voucher.orderNo}
                  <button
                    type="button"
                    onClick={() => copyToClipboard(voucher.orderNo, 'orderNo')}
                    className="text-[#A8A6A1] hover:text-black cursor-pointer"
                  >
                    {copiedField === 'orderNo' ? (
                      <Check className="w-3 h-3 text-[#2b593f]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </span>
              </div>

              <div>
                <span className="text-[#8A9096] block text-[10px]">清算商户号 / 终端</span>
                <span className="tabular-nums font-bold text-[#37352F]">
                  {voucher.mchId}
                </span>
              </div>

              <div className="col-span-2">
                <span className="text-[#8A9096] block text-[10px]">第三方网联流水号</span>
                <span className="tabular-nums font-bold text-[#37352F] break-all flex items-center justify-between gap-1">
                  <span className="text-[10px]">{voucher.transactionId}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(voucher.transactionId, 'transactionId')}
                    className="text-[#A8A6A1] hover:text-black cursor-pointer shrink-0"
                  >
                    {copiedField === 'transactionId' ? (
                      <Check className="w-3 h-3 text-[#2b593f]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </span>
              </div>

              <div>
                <span className="text-[#8A9096] block text-[10px]">支付完成时间</span>
                <span className="tabular-nums text-[#37352F] text-[10px]">
                  {voucher.paidTimeFormatted}
                </span>
              </div>

              <div>
                <span className="text-[#8A9096] block text-[10px]">就餐方式</span>
                <span className="font-bold text-[#37352F] text-[10px]">
                  {voucher.diningMode}
                </span>
              </div>

              <div className="col-span-2">
                <span className="text-[#8A9096] block text-[10px]">国密/SHA256 防篡改指纹</span>
                <span className="tabular-nums text-[9px] text-[#71767B] break-all bg-[#FCFCFB] p-1.5 rounded border border-[#E2E2DF] block">
                  {voucher.securityHash}
                </span>
              </div>
            </div>
          </div>

          {/* Barcode & Offline Anti-counterfeit representation */}
          <div className="p-3.5 rounded-xl bg-white border border-dashed border-[#D3D1CB] text-center space-y-2">
            <div className="text-[10px] text-[#8A9096] uppercase tracking-widest tabular-nums">
              OFFLINE VERIFICATION BARCODE
            </div>

            {/* Visual Simulated Barcode Strip */}
            <div className="h-10 w-full flex items-center justify-center gap-0.5 overflow-hidden px-4">
              {Array.from({ length: 48 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-full ${
                    i % 2 === 0
                      ? 'bg-[#111827]'
                      : i % 3 === 0
                      ? 'bg-[#5A5854]'
                      : 'bg-transparent'
                  }`}
                  style={{ width: `${(i % 4) + 1.5}px` }}
                />
              ))}
            </div>

            <div className="tabular-nums text-xs font-black tracking-widest text-[#37352F]">
              {voucher.offlineRecoveryCode}
            </div>
            <p className="text-[9.5px] text-[#8A9096]">
              如遇户外离线网络中断，向餐车店员出示此凭据享 100% 优先出餐与赔付保障
            </p>
          </div>

          {/* Ordered Dish Snapshot */}
          {voucher.itemsSnapshot && voucher.itemsSnapshot.length > 0 && (
            <div className="p-3 bg-white rounded-[5px] border border-[#e2e2dc] text-xs space-y-1.5">
              <span className="text-[10px] font-bold text-[#8A9096] uppercase">
                餐品明细快照 ({voucher.itemsSnapshot.length} 款)
              </span>
              <div className="space-y-1">
                {voucher.itemsSnapshot.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-[11px] text-[#5A5854]"
                  >
                    <span className="truncate max-w-[200px]">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="tabular-nums font-bold text-[#111827]">
                      ¥{(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-white border-t border-[#e2e2dc] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-2 rounded-[5px] border border-[#e2e2dc] hover:bg-[#f7f7f5] text-[#5A5854] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>打印小票</span>
          </button>

          {onGoToOrderTracking && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToOrderTracking(voucher.orderNo);
              }}
              className="flex-1 py-2.5 rounded-[5px] bg-[#1a1a17] hover:bg-black text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <span>实时雷达配送追踪</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
