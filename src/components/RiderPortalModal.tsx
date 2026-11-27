import React, { useState } from 'react';
import {
  Bike,
  X,
  MapPin,
  Phone,
  Navigation,
  CheckCircle2,
  Clock,
  Zap,
  Store,
  DollarSign,
  Award,
  ArrowRight,
  ShieldCheck,
  PackageCheck,
  Check,
  ExternalLink
} from 'lucide-react';
import { Order } from '../types';

interface RiderPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onAdvanceOrderStatus: (orderId: string) => void;
  onSwitchToMerchant: () => void;
}

export const RiderPortalModal: React.FC<RiderPortalModalProps> = ({
  isOpen,
  onClose,
  orders,
  onAdvanceOrderStatus,
  onSwitchToMerchant
}) => {
  const [activeTab, setActiveTab] = useState<'delivering' | 'available' | 'earnings'>('delivering');
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [activeNotification, setActiveNotification] = useState<string | null>(null);
  const [isCashoutSuccess, setIsCashoutSuccess] = useState(false);

  if (!isOpen) return null;

  const showRiderToast = (msg: string) => {
    setActiveNotification(msg);
    setTimeout(() => {
      setActiveNotification((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const deliveringOrders = orders.filter((o) => o.status === 'delivering');
  const cookingOrders = orders.filter((o) => o.status === 'cooking');
  const completedOrders = orders.filter((o) => o.status === 'completed');

  const handleFinishDelivery = (orderId: string) => {
    setJustCompletedId(orderId);
    showRiderToast('订单已确认送达，配送佣金已打入您的骑士账户！');
    setTimeout(() => {
      onAdvanceOrderStatus(orderId);
      setJustCompletedId(null);
    }, 400);
  };

  const handleCallCustomer = (address: string) => {
    showRiderToast(`已启动虚拟隐私号拨打：正在呼叫目的地【${address}】顾客...`);
  };

  const handleStartNav = (address: string) => {
    showRiderToast(`已开启高精车道级骑行导航：已锁定【${address}】，距离约 450 米`);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex items-center justify-center p-2 sm:p-3">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-normal"
        onClick={onClose}
      />

      {/* Main Rider Console */}
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-[#fcfcfb] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#e2e2df] flex flex-col z-10 animate-in zoom-in-95 duration-normal overflow-hidden">
        {/* Header */}
        <div className="bg-[#16301f] text-white px-3.5 sm:px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#7fae76] text-black flex items-center justify-center font-black shadow-sm">
              <Bike className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-black tracking-tight">
                  闪送骑士工作台 · 专线专送
                </h2>
                <span className="text-[9.5px] font-bold bg-[#4d7a45]/30 text-[#c4dcbc] border border-[#7fae76]/40 px-1.5 py-0.2 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#a3c79a] animate-ping"></span>
                  接单中 (接单范围 3.0km)
                </span>
              </div>
              <p className="text-[11px] text-[#a3c79a]/80">
                骑士: 王师傅 (工号 R-8802) · 智能热度巡航指引
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSwitchToMerchant}
              className="hidden sm:flex items-center gap-1 text-xs font-bold bg-[#1a3b29]/80 hover:bg-[#1f4230] text-[#dfe9dc] px-2.5 py-1 rounded-lg border border-[#244c35] transition-colors cursor-pointer"
              title="切换到餐车店长端"
            >
              <Store className="w-3.5 h-3.5 text-[#c99b3a]" />
              <span>切换商家端</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#1a3b29] hover:bg-[#1f4230] text-[#c4dcbc] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Rider KPI Strip */}
        <div className="bg-[#112218] text-[#c4dcbc] px-3.5 sm:px-4 py-1.5 flex items-center justify-between text-xs border-b border-[#1a3b29]/50 flex-wrap gap-1.5 shrink-0">
          <div className="flex items-center gap-3 flex-wrap text-[11px]">
            <span className="flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-[#c99b3a]" />
              今日预计收益: <strong className="text-white text-xs sm:text-sm">¥198.50</strong>
            </span>
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-[#7fae76]" />
              今日送达: <strong className="text-white">{completedOrders.length + 18}</strong> 单
            </span>
            <span className="flex items-center gap-1">
              <Award className="w-3 h-3 text-[#c99b3a]" />
              准时交付率: <strong className="text-white">100%</strong>
            </span>
          </div>

          <div className="text-[10.5px] text-[#a3c79a]">
            保温箱恒温: 65℃ (高温锁鲜)
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-3 sm:px-4 py-2 bg-white border-b border-[#e2e2df] flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex bg-[#f0f0ed] p-0.5 rounded-xl border border-[#e2e2df]">
            <button
              type="button"
              onClick={() => setActiveTab('delivering')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'delivering'
                  ? 'bg-[#16301f] text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>当前配送任务</span>
              <span className="bg-[#7fae76] text-black text-[9.5px] font-bold px-1.5 py-0.2 rounded-full">
                {deliveringOrders.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('available')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'available'
                  ? 'bg-[#16301f] text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>待取餐工单</span>
              <span className="bg-[#c99b3a] text-black text-[9.5px] font-bold px-1.5 py-0.2 rounded-full">
                {cookingOrders.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('earnings')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'earnings'
                  ? 'bg-[#16301f] text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>今日结算明细</span>
            </button>
          </div>
        </div>

        {/* Content Container */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 hide-scrollbar">
          {/* TAB 1: DELIVERING ORDERS */}
          {activeTab === 'delivering' && (
            <div className="space-y-2">
              {deliveringOrders.length === 0 ? (
                <div className="text-center py-8 text-[#71767b]">
                  <CheckCircle2 className="w-10 h-10 text-[#2b593f] mx-auto mb-1.5" />
                  <p className="font-bold text-xs sm:text-sm text-[#111827]">当前无配送中订单</p>
                  <p className="text-[11px] text-[#71767b] mt-0.5">
                    点击上方「待取餐工单」可快速抢单或前往黑曜石餐车站台取餐。
                  </p>
                </div>
              ) : (
                deliveringOrders.map((order, idx) => (
                  <div
                    key={`rider-delivering-${order.id || order.orderNo || idx}-${idx}`}
                    className="bg-white rounded-xl p-3 sm:p-3.5 border-2 border-[#2b593f]/30 shadow-md space-y-2 transition hover:border-[#2b593f]"
                  >
                    {/* Header line */}
                    <div className="flex items-center justify-between flex-wrap gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs tabular-nums font-black bg-[#edf3ec] text-[#1a3b29] px-2 py-0.5 rounded-md border border-[#c4dcbc]">
                          {order.orderNo}
                        </span>
                        <span className="text-[11px] font-bold bg-[#2b593f] text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Bike className="w-3 h-3" />
                          配送中 · 剩余 {order.etaMinutes} 分钟
                        </span>
                      </div>
                      <span className="text-xs font-black text-[#2b593f]">
                        配送费收益: ¥7.50 (含VIP准时奖励)
                      </span>
                    </div>

                    {/* Route Step visual */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-[#f8faf8] p-2.5 rounded-xl border border-[#dfe9dc]">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 text-xs font-bold text-[#37352F]">
                          <Store className="w-3.5 h-3.5 text-[#a85b00] shrink-0" />
                          <span>取餐点: {order.truckName}</span>
                        </div>
                        <p className="text-[10.5px] text-[#71767b] pl-4.5">
                          大悦城北座中庭停靠点 (已取餐入保温箱)
                        </p>
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 text-xs font-bold text-[#16301f]">
                          <MapPin className="w-3.5 h-3.5 text-[#244c35] shrink-0" />
                          <span>送达目标: {order.deliveryAddress}</span>
                        </div>
                        <p className="text-[10.5px] text-[#71767b] pl-4.5">
                          预计 5 分钟内骑行到达楼宇
                        </p>
                      </div>
                    </div>

                    {/* Item list */}
                    <div className="flex items-center justify-between text-xs text-[#5a5854] pt-0.5">
                      <div className="flex flex-wrap gap-1">
                        {order.items.map((it, i) => (
                          <span
                            key={i}
                            className="bg-[#f0f0ed] px-1.5 py-0.2 rounded text-[10.5px] font-medium"
                          >
                            {it.name} × {it.quantity}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11px] text-[#8A9096]">
                        顾客实付: ¥{order.totalAmount.toFixed(2)}
                      </span>
                    </div>

                    {/* Action Bar */}
                    <div className="flex items-center justify-between pt-1.5 border-t border-[#e2e2df] flex-wrap gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCallCustomer(order.deliveryAddress)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#f7f7f5] hover:bg-[#e8e8e6] active:scale-95 text-[#111827] border border-[#e2e2df] cursor-pointer transition"
                        >
                          <Phone className="w-3 h-3 text-[#2b593f]" />
                          <span>联系顾客</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartNav(order.deliveryAddress)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#f7f7f5] hover:bg-[#e8e8e6] active:scale-95 text-[#111827] border border-[#e2e2df] cursor-pointer transition"
                        >
                          <Navigation className="w-3 h-3 text-[#1a4d88]" />
                          <span>开启导航</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleFinishDelivery(order.id)}
                        className="bg-[#244c35] hover:bg-[#1f4230] active:scale-95 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>已妥投 · 确认送达</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: AVAILABLE / PENDING COOKING */}
          {activeTab === 'available' && (
            <div className="space-y-2">
              {cookingOrders.length === 0 ? (
                <div className="text-center py-8 text-[#71767b]">
                  <CheckCircle2 className="w-10 h-10 text-[#A8A6A1] mx-auto mb-1.5" />
                  <p className="font-bold text-xs sm:text-sm text-[#111827]">暂无待取餐订单</p>
                  <p className="text-[11px] text-[#71767b] mt-0.5">餐车后厨正在加紧制作中...</p>
                </div>
              ) : (
                cookingOrders.map((order, idx) => (
                  <div
                    key={`rider-cooking-${order.id || order.orderNo || idx}-${idx}`}
                    className="bg-white rounded-xl p-3 border border-[#e2e2df] shadow-2xs flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs tabular-nums font-bold bg-[#fdf6e3] text-[#6b3900] border border-[#ecd9a8] px-1.5 py-0.2 rounded">
                          {order.orderNo}
                        </span>
                        <span className="text-[11px] font-bold text-[#5a5854]">
                          餐车制作中 · 预计 5 分钟出餐
                        </span>
                      </div>
                      <p className="text-xs text-black font-semibold truncate">
                        送往: {order.deliveryAddress}
                      </p>
                      <p className="text-[10px] text-[#71767b]">
                        餐品: {order.items.map((i) => i.name).join('、')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onAdvanceOrderStatus(order.id);
                        showRiderToast(`工单 ${order.orderNo} 已由您抢单锁定，正在前往流动餐车取餐！`);
                      }}
                      className="bg-black hover:bg-[#37352F] active:scale-95 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition shrink-0 cursor-pointer shadow-xs"
                    >
                      提前锁定抢单
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: EARNINGS */}
          {activeTab === 'earnings' && (
            <div className="space-y-2.5">
              <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-[#e2e2df] shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#71767b] font-bold block">
                    今日配送收益结算明细
                  </span>
                  <span className="text-[10.5px] text-[#244c35] bg-[#edf3ec] px-1.5 py-0.2 rounded font-semibold border border-[#c4dcbc]">
                    5G 实时秒结专线
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 bg-[#fcfcfb] rounded-xl border border-[#e2e2df]">
                    <span className="text-[10.5px] text-[#71767b] block">基础配送费</span>
                    <strong className="text-sm sm:text-base text-black">¥142.50</strong>
                  </div>
                  <div className="p-2.5 bg-[#fcfcfb] rounded-xl border border-[#e2e2df]">
                    <span className="text-[10.5px] text-[#71767b] block">VIP 准时奖励</span>
                    <strong className="text-sm sm:text-base text-[#244c35]">+¥36.00</strong>
                  </div>
                  <div className="p-2.5 bg-[#fcfcfb] rounded-xl border border-[#e2e2df]">
                    <span className="text-[10.5px] text-[#71767b] block">高峰期冲单补贴</span>
                    <strong className="text-sm sm:text-base text-[#8f4d00]">+¥20.00</strong>
                  </div>
                  <div className="p-2.5 bg-[#edf3ec] rounded-xl border border-[#c4dcbc]">
                    <span className="text-[10.5px] text-[#1a3b29] block font-bold">
                      今日可提现总额
                    </span>
                    <strong className="text-base sm:text-lg text-[#1a3b29] font-black">¥198.50</strong>
                  </div>
                </div>

                <div className="pt-1.5 flex items-center justify-between border-t border-[#e2e2df] flex-wrap gap-2">
                  <span className="text-[11px] text-[#71767b]">提现方式：微信零钱钱包 (0 手续费)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCashoutSuccess(true);
                      showRiderToast('提现申请已受理！¥198.50 已通过微信商户专线秒级转入零钱钱包。');
                      setTimeout(() => setIsCashoutSuccess(false), 3000);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-xs ${
                      isCashoutSuccess
                        ? 'bg-[#244c35] text-white'
                        : 'bg-[#1a3b29] hover:bg-[#1f4230] text-white active:scale-95'
                    }`}
                  >
                    {isCashoutSuccess ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>已打款入账</span>
                      </>
                    ) : (
                      <>
                        <DollarSign className="w-3 h-3" />
                        <span>一键全额闪电提现</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic In-Modal Notification Banner */}
        {activeNotification && (
          <div className="mx-3 sm:mx-4 mb-1.5 px-3 py-2 bg-[#181816] text-white rounded-xl shadow-lg border border-[#4d7a45]/30 flex items-center justify-between gap-2 text-xs animate-in slide-in-from-bottom-2 duration-normal shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#7fae76] animate-ping shrink-0" />
              <span className="text-[11px]">{activeNotification}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveNotification(null)}
              className="text-[#A8A6A1] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Footer */}
        <div className="px-3.5 sm:px-4 py-2 bg-white border-t border-[#e2e2df] flex items-center justify-between shrink-0">
          <span className="text-[11px] text-[#71767b]">
            黑曜石闪送雷达网络 · GPS已锁定大悦城商圈
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-[#1a3b29] text-white text-xs font-bold rounded-xl hover:bg-[#1f4230] transition-colors cursor-pointer"
          >
            返回客户端
          </button>
        </div>
      </div>
    </div>
  );
};
