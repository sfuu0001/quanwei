import React, { useState } from 'react';
import {
  Store,
  X,
  Flame,
  Clock,
  CheckCircle2,
  Bell,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  BatteryCharging,
  Thermometer,
  DollarSign,
  TrendingUp,
  PackageCheck,
  Bike,
  Layers,
  Truck,
  Sliders,
  Utensils,
  ShoppingBag
} from 'lucide-react';
import { DishItem, Order } from '../types';
import { resolveOrderChannelType } from '../utils/orderNormalizer';

interface MerchantPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  dishes: DishItem[];
  orders: Order[];
  onToggleDishAvailability: (dishId: string) => void;
  onAdvanceOrderStatus: (orderId: string) => void;
  onSwitchToRider: () => void;
}

export const MerchantPortalModal: React.FC<MerchantPortalModalProps> = ({
  isOpen,
  onClose,
  dishes,
  orders,
  onToggleDishAvailability,
  onAdvanceOrderStatus,
  onSwitchToRider
}) => {
  const [activeTab, setActiveTab] = useState<'orders' | 'inventory' | 'metrics'>('orders');
  const [orderFilter, setOrderFilter] = useState<'cooking' | 'delivering' | 'all'>('cooking');

  if (!isOpen) return null;

  const cookingOrders = orders.filter((o) => o.status === 'cooking');
  const deliveringOrders = orders.filter((o) => o.status === 'delivering');
  const completedOrders = orders.filter((o) => o.status === 'completed');

  const displayedOrders =
    orderFilter === 'cooking'
      ? cookingOrders
      : orderFilter === 'delivering'
      ? deliveringOrders
      : orders;

  const totalRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0) + 3820;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex items-center justify-center p-2 sm:p-3">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-normal"
        onClick={onClose}
      />

      {/* Main Console Modal */}
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-[#fcfcfb] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#e2e2df] flex flex-col z-10 animate-in zoom-in-95 duration-normal overflow-hidden">
        {/* Top Header Bar */}
        <div className="bg-black text-white px-3.5 sm:px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#c99b3a] text-black flex items-center justify-center font-black shadow-sm">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-black tracking-tight">
                  黑曜石 01 号车 · 店长出餐中枢
                </h2>
                <span className="text-[9.5px] font-bold bg-[#4d7a45]/20 text-[#a3c79a] border border-[#4d7a45]/40 px-1.5 py-0.2 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76] animate-ping"></span>
                  营业中 (大悦城北座)
                </span>
              </div>
              <p className="text-[11px] text-[#A8A6A1]">
                实时接单、自动化出餐呼叫骑手与实时菜单库存调度
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSwitchToRider}
              className="hidden sm:flex items-center gap-1 text-xs font-bold bg-[#37352F] hover:bg-[#5A5854] text-[#E2E2DF] px-2.5 py-1 rounded-lg border border-[#5A5854] transition-colors cursor-pointer"
              title="切换到闪送骑手端"
            >
              <Bike className="w-3.5 h-3.5 text-[#7fae76]" />
              <span>切换骑手端</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#37352F] hover:bg-[#5A5854] text-[#D3D1CB] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Telemetry Status Bar */}
        <div className="bg-[#111827] text-[#D3D1CB] px-3.5 sm:px-4 py-1.5 flex items-center justify-between text-xs border-b border-[#37352F] flex-wrap gap-1.5 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1 text-[#7fae76] text-[11px]">
              <Thermometer className="w-3 h-3" />
              冷链库温: -18.2℃ (正常)
            </span>
            <span className="flex items-center gap-1 text-[#c99b3a] text-[11px]">
              <Flame className="w-3 h-3" />
              主烤炉温: 280℃ (炙烤状态)
            </span>
            <span className="flex items-center gap-1 text-[#7f9fc4] text-[11px]">
              <BatteryCharging className="w-3 h-3" />
              车载储能: 88% (续航 6.5h)
            </span>
          </div>

          <div className="text-[10.5px] text-[#A8A6A1]">
            今日接单: <strong className="text-white">{orders.length + 42}</strong> 单
          </div>
        </div>

        {/* Tab Switcher Navigation */}
        <div className="px-3 sm:px-4 py-2 bg-white border-b border-[#e2e2df] flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex bg-[#f0f0ed] p-0.5 rounded-xl border border-[#e2e2df]">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>实时出餐工单</span>
              <span className="bg-[#c99b3a] text-black text-[9.5px] font-bold px-1.5 py-0.2 rounded-full">
                {cookingOrders.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>菜品库存与售罄</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('metrics')}
              className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
                activeTab === 'metrics'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-[#5a5854] hover:text-black'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>今日营收与效率</span>
            </button>
          </div>

          {activeTab === 'orders' && (
            <div className="flex items-center gap-0.5 bg-[#f7f7f5] p-0.5 rounded-lg border border-[#e2e2df]">
              <button
                type="button"
                onClick={() => setOrderFilter('cooking')}
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                  orderFilter === 'cooking'
                    ? 'bg-white text-black shadow-2xs'
                    : 'text-[#71767b] hover:text-black'
                }`}
              >
                待制作 ({cookingOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('delivering')}
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                  orderFilter === 'delivering'
                    ? 'bg-white text-black shadow-2xs'
                    : 'text-[#71767b] hover:text-black'
                }`}
              >
                配送中 ({deliveringOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('all')}
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition cursor-pointer ${
                  orderFilter === 'all'
                    ? 'bg-white text-black shadow-2xs'
                    : 'text-[#71767b] hover:text-black'
                }`}
              >
                全部工单 ({orders.length})
              </button>
            </div>
          )}
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 hide-scrollbar">
          {/* TAB 1: ORDERS LIST */}
          {activeTab === 'orders' && (
            <div className="space-y-2">
              {displayedOrders.length === 0 ? (
                <div className="text-center py-8 text-[#71767b]">
                  <CheckCircle2 className="w-10 h-10 text-[#4d7a45] mx-auto mb-1.5" />
                  <p className="font-bold text-xs sm:text-sm text-[#111827]">当前分类下暂无等待工单</p>
                  <p className="text-[11px] text-[#71767b] mt-0.5">
                    所有餐品均已完成制作或配送，实时待命接单中。
                  </p>
                </div>
              ) : (
                displayedOrders.map((order, idx) => {
                  const isCooking = order.status === 'cooking';
                  const isDelivering = order.status === 'delivering';
                  const channel = resolveOrderChannelType(order);
                  const isDineIn = channel === 'dine_in';
                  const isPickup = channel === 'pickup';
                  const isDelivery = channel === 'delivery';

                  return (
                    <div
                      key={`portal-ord-${order.id || order.orderNo || idx}-${idx}`}
                      className="bg-white rounded-xl p-3 border border-[#e2e2df] shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 transition hover:border-[#A8A6A1]"
                    >
                      {/* Left Order Info */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs tabular-nums font-bold bg-[#f7f7f5] text-black px-1.5 py-0.2 rounded border border-[#e2e2df]">
                            {order.orderNo}
                          </span>
                          
                          {/* Channel Badge */}
                          {isDineIn && (
                            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] flex items-center gap-1">
                              <Utensils className="w-3 h-3 text-[#8f4d00]" />
                              <span>堂食就餐 · {order.tableCode ? `${order.tableCode} 号桌` : '外摆台位'}</span>
                            </span>
                          )}
                          {isPickup && (
                            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#dbe6f5] text-[#113258] border border-[#adc4dd] flex items-center gap-1">
                              <ShoppingBag className="w-3 h-3 text-[#174578]" />
                              <span>到店自提</span>
                            </span>
                          )}
                          {isDelivery && (
                            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#dfe9dc] text-[#1a3b29] border border-[#a3c79a] flex items-center gap-1">
                              <Bike className="w-3 h-3 text-[#244c35]" />
                              <span>外卖专送</span>
                            </span>
                          )}

                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              isCooking
                                ? 'bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] animate-pulse'
                                : isDelivering
                                ? 'bg-[#dbe6f5] text-[#113258] border border-[#adc4dd]'
                                : 'bg-[#dfe9dc] text-[#1a3b29] border border-[#a3c79a]'
                            }`}
                          >
                            {isCooking && <Flame className="w-3 h-3 text-[#a85b00]" />}
                            {isDelivering && <Clock className="w-3 h-3 text-[#1a4d88]" />}
                            {order.statusText}
                          </span>
                          <span className="text-[10px] text-[#71767b]">
                            下单时间: {order.createdTime}
                          </span>
                        </div>

                        {/* Order Item Pills */}
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {order.items.map((it, i) => (
                            <div
                              key={i}
                              className="text-[11px] bg-[#fcfcfb] border border-[#e2e2df] px-2 py-0.5 rounded-lg text-[#111827] font-medium"
                            >
                              <strong>{it.name}</strong> × {it.quantity} 份
                              {it.options && (
                                <span className="text-[9.5px] text-[#71767b] ml-1">
                                  ({it.options})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Customer / Table Info */}
                        <div className="text-[11px] text-[#5a5854] flex items-center gap-1.5 pt-0.5 flex-wrap">
                          {isDineIn ? (
                            <>
                              <span>就餐台位: <strong className="text-black">{order.tableZone || '餐车外摆区'} · {order.tableCode || 'A2'}号桌</strong></span>
                              <span>|</span>
                              <span>服务人员: <strong className="text-black">阿豪 (No.02) · 堂食免配送</strong></span>
                            </>
                          ) : isPickup ? (
                            <>
                              <span>取餐窗口: <strong className="text-black">餐车右侧保温取件柜</strong></span>
                              <span>|</span>
                              <span>自提凭证: <strong className="text-black">{order.pickupCode || '801'}</strong></span>
                            </>
                          ) : (
                            <>
                              <span>送达地址: <strong className="text-black">{order.deliveryAddress}</strong></span>
                              <span>|</span>
                              <span>骑士: <strong className="text-black">{order.courierName || '智能调度闪送中'}</strong></span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Right Action Block */}
                      <div className="flex items-center gap-2.5 w-full md:w-auto justify-end border-t md:border-t-0 pt-2 md:pt-0 border-[#f0f0ed]">
                        <div className="text-right">
                          <span className="text-[10px] text-[#71767b] block">实收金额</span>
                          <span className="text-sm sm:text-base font-black text-black">
                            ¥{order.totalAmount.toFixed(2)}
                          </span>
                        </div>

                        {/* Actions for Cooking Stage */}
                        {isCooking && (
                          <>
                            {isDineIn ? (
                              <button
                                type="button"
                                onClick={() => onAdvanceOrderStatus(order.id)}
                                className="bg-[#a85b00] text-white hover:bg-[#8f4d00] text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 flex items-center gap-1 cursor-pointer"
                              >
                                <Utensils className="w-3 h-3 text-white" />
                                <span>制作完成 · 传菜上桌</span>
                              </button>
                            ) : isPickup ? (
                              <button
                                type="button"
                                onClick={() => onAdvanceOrderStatus(order.id)}
                                className="bg-[#1a4d88] text-white hover:bg-[#174578] text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 flex items-center gap-1 cursor-pointer"
                              >
                                <ShoppingBag className="w-3 h-3 text-white" />
                                <span>制作完成 · 入保温柜</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onAdvanceOrderStatus(order.id)}
                                className="bg-black text-white hover:bg-[#37352F] text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 flex items-center gap-1 cursor-pointer"
                              >
                                <Bell className="w-3 h-3 text-[#c99b3a]" />
                                <span>制作完成 · 呼叫骑手</span>
                              </button>
                            )}
                          </>
                        )}

                        {/* Actions for Delivering Stage */}
                        {isDelivering && (
                          <button
                            type="button"
                            onClick={() => onAdvanceOrderStatus(order.id)}
                            className="bg-[#e8e8e6] hover:bg-[#e0e0dc] text-black text-xs font-bold px-3 py-1.5 rounded-xl transition active:scale-95 flex items-center gap-1 cursor-pointer"
                          >
                            <span>{isDineIn ? '餐品齐备 · 结账翻台' : isPickup ? '顾客核销自提' : '确认送达'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: INVENTORY & STOCK MANAGEMENT */}
          {activeTab === 'inventory' && (
            <div className="space-y-2.5">
              <div className="bg-white p-2.5 rounded-xl border border-[#e2e2df] flex items-center justify-between text-xs text-[#5a5854]">
                <span>点击开关可即时控制客户端菜品的可售与售罄状态：</span>
                <span className="text-xs font-bold text-[#244c35]">
                  当前可售 {dishes.filter((d) => d.available).length} 款 / 售罄 {dishes.filter((d) => !d.available).length} 款
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="bg-white p-2.5 rounded-xl border border-[#e2e2df] flex items-center justify-between gap-2.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                        src={dish.imageUrl}
                        alt={dish.name}
                        className="w-10 h-10 rounded-lg object-cover bg-[#F6F6F4] shrink-0 border border-[#e2e2df]"
                      />
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-black truncate">{dish.name}</h4>
                        <p className="text-[10px] text-[#71767b]">
                          ¥{dish.price.toFixed(2)} · {dish.typeTag} · {dish.prepTime}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleDishAvailability(dish.id)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                        dish.available
                          ? 'bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc] hover:bg-[#dfe9dc]'
                          : 'bg-[#F6F6F4] text-[#8A9096] border border-[#D3D1CB] hover:bg-[#E2E2DF]'
                      }`}
                    >
                      {dish.available ? (
                        <>
                          <ToggleRight className="w-3.5 h-3.5 text-[#2b593f]" />
                          <span>供应中</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="w-3.5 h-3.5 text-[#A8A6A1]" />
                          <span>已售罄</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: REVENUE & EFFICIENCY */}
          {activeTab === 'metrics' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="bg-white p-3 rounded-2xl border border-[#e2e2df] shadow-2xs">
                  <span className="text-[11px] text-[#71767b] font-medium block mb-0.5">
                    今日营收流水 (实时)
                  </span>
                  <div className="text-xl font-black text-black">
                    ¥{totalRevenue.toFixed(2)}
                  </div>
                  <span className="text-[10px] text-[#2b593f] font-semibold mt-0.5 inline-block">
                    ↑ 较昨日同期增长 18.4%
                  </span>
                </div>

                <div className="bg-white p-3 rounded-2xl border border-[#e2e2df] shadow-2xs">
                  <span className="text-[11px] text-[#71767b] font-medium block mb-0.5">
                    平均出餐耗时
                  </span>
                  <div className="text-xl font-black text-black">6.8 分钟</div>
                  <span className="text-[10px] text-[#2b593f] font-semibold mt-0.5 inline-block">
                    ✓ 高于系统基准效率 (8.5分)
                  </span>
                </div>

                <div className="bg-white p-3 rounded-2xl border border-[#e2e2df] shadow-2xs">
                  <span className="text-[11px] text-[#71767b] font-medium block mb-0.5">
                    好评满意率
                  </span>
                  <div className="text-xl font-black text-black">99.2%</div>
                  <span className="text-[10px] text-[#a85b00] font-semibold mt-0.5 inline-block">
                    ★ 黑曜石金牌主厨流动站
                  </span>
                </div>
              </div>

              <div className="bg-white p-3 rounded-2xl border border-[#e2e2df] space-y-1.5">
                <h4 className="text-xs font-bold text-black">热销榜单排行动向</h4>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span>1. 碳烤和牛小汉堡双重奏</span>
                    <strong className="text-black">128 份 · 贡献 ¥8,064</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F6F6F4] overflow-hidden">
                    <div className="w-[85%] h-full bg-black rounded-full" />
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span>2. 黑松露墨汁手工玉棋</span>
                    <strong className="text-black">96 份 · 贡献 ¥8,448</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F6F6F4] overflow-hidden">
                    <div className="w-[65%] h-full bg-[#c99b3a] rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          )}


        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-4 py-2 bg-white border-t border-[#e2e2df] flex items-center justify-between shrink-0">
          <span className="text-[11px] text-[#71767b]">
            已与黑曜石流动餐车车控车载系统保持双向毫秒同步
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-black text-white text-xs font-bold rounded-xl hover:bg-[#37352F] transition-colors cursor-pointer"
          >
            返回客户端
          </button>
        </div>
      </div>
    </div>
  );
};
