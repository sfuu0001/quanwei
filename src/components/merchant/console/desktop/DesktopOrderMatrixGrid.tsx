import React from 'react';
import { ConsoleCardOrder, DesktopOrderMatrixCard } from './DesktopOrderMatrixCard';
import { ViewModeType } from './DesktopChannelFilterStrip';
import { PackageOpen, UtensilsCrossed, Bike, Store, CheckCircle2 } from 'lucide-react';

interface DesktopOrderMatrixGridProps {
  orders: ConsoleCardOrder[];
  viewMode: ViewModeType;
  onAdvanceStatus?: (orderId: string) => void;
  onPrintReceipt?: (order: ConsoleCardOrder) => void;
  onCallIntercom?: (order: ConsoleCardOrder) => void;
  onVoidOrder?: (order: ConsoleCardOrder) => void;
  onModifyOrder?: (order: ConsoleCardOrder) => void;
  onDeleteOrder?: (orderId: string) => void;
  onShowDetail?: (order: ConsoleCardOrder) => void;
  onItemCompensate?: (orderId: string, itemName: string) => void;
}

export const DesktopOrderMatrixGrid: React.FC<DesktopOrderMatrixGridProps> = ({
  orders,
  viewMode,
  onAdvanceStatus,
  onPrintReceipt,
  onCallIntercom,
  onVoidOrder,
  onModifyOrder,
  onDeleteOrder,
  onShowDetail,
  onItemCompensate
}) => {
  if (orders.length === 0) {
    return (
      <div className="p-12 text-center flex flex-col items-center justify-center bg-[#fafaf8] border border-[#e8e8e4] rounded-xl m-4 select-none font-sans">
        <div className="w-12 h-12 rounded-xl bg-white text-[#707068] flex items-center justify-center mb-2.5">
          <PackageOpen className="w-6 h-6" />
        </div>
        <h4 className="text-[13px] font-bold text-[#1a1c1c]">未检索到符合条件的工单</h4>
        <p className="text-[11px] text-[#707068] mt-1">
          当前分流筛选条件下暂无订单，请切换顶部状态或渠道总控查看全量工单
        </p>
      </div>
    );
  }

  if (viewMode === 'table') {
    return (
      <div className="p-4 bg-white select-none font-sans">
        <div className="border border-[#e8e8e4] rounded-xl overflow-hidden">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-[#fafaf8] text-[#4a4a44] border-b border-[#e8e8e4]">
              <tr>
                <th className="py-2.5 px-3 font-bold">单号</th>
                <th className="py-2.5 px-3 font-bold">渠道/席位</th>
                <th className="py-2.5 px-3 font-bold">状态</th>
                <th className="py-2.5 px-3 font-bold">菜品明细</th>
                <th className="py-2.5 px-3 font-bold">下单时间</th>
                <th className="py-2.5 px-3 font-bold text-right">金额 / 净得</th>
                <th className="py-2.5 px-3 font-bold text-center">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8e8e4]/50 bg-white">
              {orders.map((o) => {
                const channel = o.channelType || (o.tableCode ? 'dine_in' : o.pickupCode ? 'pickup' : 'delivery');
                const net = o.netEarn !== undefined ? o.netEarn : o.totalAmount;
                return (
                  <tr key={o.id} className="hover:bg-[#fafaf8] transition-colors">
                    <td className="py-2.5 px-3 font-bold text-[#1a1c1c] font-mono tabular-nums">{o.orderNo}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        {channel === 'dine_in' && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[#cbe6ff] text-[#0b4a63] font-semibold border border-[#bae6fd]">
                            堂食 {o.tableCode || '—'}{o.dinerCount ? ` (${o.dinerCount}人)` : ''}
                          </span>
                        )}
                        {channel === 'pickup' && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[#f0efea] text-[#3a3a34] font-semibold border border-[#e5e5e0]">
                            自提 {o.pickupCode ? `#${o.pickupCode}` : '待取餐码'}
                          </span>
                        )}
                        {channel === 'delivery' && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[#e0f2fe] text-[#0369a1] font-semibold border border-[#bae6fd]">
                            专送 骑手 {o.riderName || '待分配'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]">
                        {o.status === 'completed' ? '已完成' : o.status === 'delivering' ? '配送中' : '后厨现制中'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#4a4a44] max-w-xs truncate">
                      {o.items.map((i) => `${i.name} x${i.quantity}`).join(' · ')}
                    </td>
                    <td className="py-2.5 px-3 text-[#707068]">{o.createdTime || '刚刚'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex flex-col items-end">
                        <span className="font-bold text-[#1a1c1c] font-mono tabular-nums">¥{o.totalAmount.toFixed(2)}</span>
                        <span className="text-[10px] text-[#047857]">净: ¥{net.toFixed(2)}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onShowDetail?.(o)}
                          className="bg-white hover:bg-[#fafaf8] text-[#4a4a44] cursor-pointer border border-[#e5e5e0] rounded-full text-[11px] font-bold px-2 py-1"
                        >
                          详情
                        </button>
                        <button
                          type="button"
                          onClick={() => onAdvanceStatus?.(o.id)}
                          className="bg-[#006494] hover:bg-[#016b9d] text-white font-bold cursor-pointer border border-[#006494] rounded-full text-[11px] px-2 py-1"
                        >
                          推进
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    // 列表容器自下而上入场（对齐手机版 animate-intro-up），卡片逐个错峰递进
    <div className="p-3 select-none animate-intro-up">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {orders.map((order, idx) => (
          <div
            key={order.id}
            className="animate-intro-down"
            style={{ animationDelay: `${idx * 40}ms` }}
          >
            <DesktopOrderMatrixCard
              order={order}
              onAdvanceStatus={onAdvanceStatus}
              onPrintReceipt={onPrintReceipt}
              onCallIntercom={onCallIntercom}
              onVoidOrder={onVoidOrder}
              onModifyOrder={onModifyOrder}
              onDeleteOrder={onDeleteOrder}
              onShowDetail={onShowDetail}
              onItemCompensate={onItemCompensate}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
