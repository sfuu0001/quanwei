import React, { useState } from 'react';
import { PrinterNode } from '../types';

interface TicketPreviewModalProps {
  printer: PrinterNode | null;
  isOpen: boolean;
  onClose: () => void;
  onSendPrint: (printer: PrinterNode) => void;
}

export const TicketPreviewModal: React.FC<TicketPreviewModalProps> = ({
  printer,
  isOpen,
  onClose,
  onSendPrint,
}) => {
  const [ticketWidth, setTicketWidth] = useState<'80mm' | '58mm'>('80mm');

  if (!isOpen || !printer) return null;

  return (
    <div className="fixed inset-0 bg-[#2f3131]/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#c4c7c8]/60 rounded-[3px] w-full max-w-lg shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-normal">
        {/* Modal Header */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-b border-[#c4c7c8]/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#006494]">receipt</span>
            <span className="font-['Space_Grotesk'] text-[15px] font-bold text-[#1a1c1c]">
              热敏票据样式矢量渲染预览 — {printer.name}
            </span>
          </div>
          <button
            className="w-7 h-7 text-[#444748] hover:text-[#1a1c1c] flex items-center justify-center rounded-[2px] hover:bg-[#E2E2DF] transition-colors cursor-pointer"
            onClick={onClose}
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Paper format selector */}
        <div className="px-3.5 py-2 bg-[#f9f9f9] border-b border-[#c4c7c8]/20 flex items-center justify-between text-[12px]">
          <div className="flex items-center gap-2">
            <span className="text-[#444748]">纸卷规格模拟:</span>
            <button
              onClick={() => setTicketWidth('80mm')}
              className={`px-2 py-0.5 rounded-[2px] cursor-pointer ${
                ticketWidth === '80mm'
                  ? 'bg-[#006494] text-white font-bold'
                  : 'bg-[#eeeeee] text-[#1a1c1c] hover:bg-[#e8e8e8]'
              }`}
            >
              80mm 标准联
            </button>
            <button
              onClick={() => setTicketWidth('58mm')}
              className={`px-2 py-0.5 rounded-[2px] cursor-pointer ${
                ticketWidth === '58mm'
                  ? 'bg-[#006494] text-white font-bold'
                  : 'bg-[#eeeeee] text-[#1a1c1c] hover:bg-[#e8e8e8]'
              }`}
            >
              58mm 紧凑联
            </button>
          </div>
          <span className="text-[#8A9096] text-[11px]">切刀对齐点: 4mm 自动补偿</span>
        </div>

        {/* Realistic Thermal Paper Simulation */}
        <div className="p-4 bg-[#e8e8e8] flex justify-center items-center max-h-[70vh] overflow-y-auto">
          <div
            className={`bg-[#fffef9] text-black shadow-lg p-5 text-[12px] transition relative border-t-4 border-dashed border-[#D3D1CB] ${
              ticketWidth === '80mm' ? 'w-[320px]' : 'w-[250px]'
            }`}
          >
            {/* Top jagged cut */}
            <div className="text-center space-y-1 pb-3 border-b-2 border-dashed border-black">
              <h2 className="text-[17px] font-bold tracking-tight">URBAN RADAR 档口</h2>
              <div className="text-[11px]">【前台收银 · 结账总联】</div>
              <div className="text-[10px] text-[#5A5854]">设备ID: {printer.id} | {printer.tag}</div>
            </div>

            <div className="py-2 text-[11px] space-y-0.5 border-b border-[#A8A6A1]">
              <div className="flex justify-between">
                <span>单号: #8841-A</span>
                <span>台号: A-08</span>
              </div>
              <div className="flex justify-between">
                <span>出单员: 02# 前台</span>
                <span>用餐: 堂食</span>
              </div>
              <div className="text-[10px] text-[#71767B]">时间: 2026-09-26 14:28:11</div>
            </div>

            {/* Order Items */}
            <div className="py-2.5 space-y-2 border-b-2 border-dashed border-black">
              <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-[#D3D1CB]">
                <span>品名规格</span>
                <span>数量</span>
                <span>小计</span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">秘制炭烤牛肋条 (大份)</span>
                  <span>x1</span>
                  <span>¥68.00</span>
                </div>
                <div className="text-[10px] text-[#71767B] pl-2">微辣 / 孜然加倍 / 免葱</div>

                <div className="flex justify-between">
                  <span className="font-semibold">冷萃茉莉乌龙 (去冰)</span>
                  <span>x2</span>
                  <span>¥36.00</span>
                </div>

                <div className="flex justify-between">
                  <span className="font-semibold">自制酥香烤馕</span>
                  <span>x1</span>
                  <span>¥12.00</span>
                </div>
              </div>
            </div>

            {/* Totals */}
            <div className="py-2 space-y-1 border-b border-[#A8A6A1] text-[11px]">
              <div className="flex justify-between">
                <span>商品金额 (4件)</span>
                <span>¥116.00</span>
              </div>
              <div className="flex justify-between text-[#71767B]">
                <span>会员立减</span>
                <span>-¥10.00</span>
              </div>
              <div className="flex justify-between text-[14px] font-bold pt-1">
                <span>实收金额</span>
                <span>¥106.00</span>
              </div>
              <div className="flex justify-between text-[10px] text-[#8A9096]">
                <span>支付方式</span>
                <span>微信刷脸支付 (已结清)</span>
              </div>
            </div>

            {/* Barcode / QR Simulation */}
            <div className="pt-3 text-center space-y-2">
              <div className="inline-block p-1 bg-white border border-[#D3D1CB]">
                <div className="w-20 h-20 bg-[#111827] mx-auto flex items-center justify-center text-white text-[10px] relative">
                  <div className="absolute inset-1 border border-white flex flex-col justify-center items-center">
                    <span className="text-[8px]">QR VERIFY</span>
                    <span className="text-[8px] font-bold">#8841-A</span>
                  </div>
                </div>
              </div>
              <div className="text-[9px] text-[#71767B]">扫码开具电子发票 · 凭单取餐</div>
              <div className="text-[9px] text-[#8A9096]">—— 谢谢惠顾，欢迎再次光临 ——</div>

              {/* Cut Line Indicator */}
              <div className="pt-2 flex items-center gap-1 text-[9px] text-[#A8A6A1]">
                <div className="flex-1 border-b border-dashed border-[#A8A6A1]"></div>
                <span className="material-symbols-outlined text-[12px]">content_cut</span>
                <span>自动全切裁纸线 (AUTOCUT)</span>
                <div className="flex-1 border-b border-dashed border-[#A8A6A1]"></div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-3.5 py-2.5 bg-[#f3f3f4] border-t border-[#c4c7c8]/30 flex items-center justify-between text-[11px]">
          <span className="text-[#444748]">ESC/POS 指令流格式验证通过 (CRC32 OK)</span>
          <div className="flex items-center gap-2">
            <button
              className="h-7 px-3 bg-white border border-[#c4c7c8]/40 text-[#1a1c1c] rounded-[3px] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
              onClick={onClose}
              type="button"
            >
              关闭
            </button>
            <button
              className="h-7 px-3.5 bg-[#006494] text-white rounded-[3px] font-bold hover:bg-[#006494]/90 flex items-center gap-1 cursor-pointer shadow-xs active:translate-y-px"
              onClick={() => {
                onSendPrint(printer);
                onClose();
              }}
              type="button"
            >
              <span className="material-symbols-outlined text-[14px]">print</span>
              发送指令出单
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
