import React, { useState } from 'react';
import {
  UtensilsCrossed,
  Bike,
  Store,
  MessageSquare,
  Printer,
  Ban,
  ArrowLeftRight,
  FileEdit,
  Trash2,
  ChevronDown,
  Clock,
  CheckCircle2,
  MapPin,
  Volume2,
  MoreHorizontal,
  ChefHat,
  Archive,
  Truck
} from 'lucide-react';
import { Order } from '../../../../types';

/**
 * 电脑端「全渠道订单中心」订单卡
 * ----------------------------------------------------------------------------
 * 2026-11-13 重新复刻：以**手机版工单卡**（NODE-04·RTK `OmnichannelOrdersView` 订单卡）
 * 为原型 1:1 复刻结构与视觉，不是"换配色"。逐段对应：
 *   ① 顶行：勾选框 + 状态竖条 + `#单号`(Space Grotesk) + 展开箭头 + 渠道胶囊
 *          + 右侧进度胶囊（n/m 道 · %，制作中带 halo 点）+ 状态微标
 *   ② 2.5px 流光进度条（progress-shimmer-bar + animate-progress-grow）
 *   ③ 上下文条（桌台 / 存餐柜 / 骑手 + 下单时刻，暖白底 #fafaf8）
 *   ④ 菜品行（序号 + 站点圆点标签 + 菜名 ×数量 + 金额；次行现制口味 + 温控徽标）
 *   ⑤ 底部统合操作行（实付 + 净额 + 叫号/打印/沟通/更多 + 单一主动作）
 *   ⑥ 取餐核对码块（自提/堂食未核销时，浅黄底 + 码 + 未核对徽标 + 核对出餐）
 * 动画类（animate-making-halo / progress-shimmer-bar / animate-progress-grow）
 * 由 `.rtk-scope` 作用域提供，父容器已带该类。
 */
export interface ConsoleCardOrder extends Omit<Order, 'truckName' | 'statusText' | 'estimatedDeliveryTime' | 'etaMinutes' | 'deliveryAddress' | 'progressPercent'> {
  channelType?: 'dine_in' | 'delivery' | 'pickup';
  tableCode?: string;
  tableZone?: string;
  dinerCount?: number;
  pickupLocker?: string;
  riderName?: string;
  riderPhone?: string;
  riderFee?: number;
  platformFee?: number;
  netEarn?: number;
  serverName?: string;
  truckName?: string;
  statusText?: string;
  estimatedDeliveryTime?: string;
  etaMinutes?: number;
  deliveryAddress?: string;
  progressPercent?: number;
  uid?: string;
}

interface DesktopOrderMatrixCardProps {
  order: ConsoleCardOrder;
  onAdvanceStatus?: (orderId: string) => void;
  onPrintReceipt?: (order: ConsoleCardOrder) => void;
  onCallIntercom?: (order: ConsoleCardOrder) => void;
  onVoidOrder?: (order: ConsoleCardOrder) => void;
  onModifyOrder?: (order: ConsoleCardOrder) => void;
  onDeleteOrder?: (orderId: string) => void;
  onShowDetail?: (order: ConsoleCardOrder) => void;
  onItemCompensate?: (orderId: string, itemName: string) => void;
  /** 勾选态（批量合并打印）——手机版同款 */
  selected?: boolean;
  onToggleSelect?: (orderId: string) => void;
  /** 双列模式：渠道/状态标签用缩写，隐藏次要信息（手机版 gridColumns===2 语义） */
  compact?: boolean;
}

export const DesktopOrderMatrixCard: React.FC<DesktopOrderMatrixCardProps> = ({
  order,
  onAdvanceStatus,
  onPrintReceipt,
  onCallIntercom,
  onVoidOrder,
  onModifyOrder,
  onDeleteOrder,
  onShowDetail,
  onItemCompensate,
  selected = false,
  onToggleSelect,
  compact = false
}) => {
  const [isDrillOpen, setIsDrillOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const channel = order.channelType || (order.tableCode ? 'dine_in' : order.pickupCode ? 'pickup' : 'delivery');
  const isDineIn = channel === 'dine_in';
  const isPickup = channel === 'pickup';
  const isDelivery = channel === 'delivery';

  const isCooking = order.status === 'cooking' || !order.status || order.status === 'pending';
  const isCompleted = order.status === 'completed';
  const isRefund = order.status === 'refund_pending' || order.status === 'cancel_requested';

  const totalDishes = order.items?.length || 0;
  const servedDishes = isCompleted ? totalDishes : Math.min(totalDishes, order.progressPercent ? Math.round((order.progressPercent / 100) * totalDishes) : totalDishes);
  const progressPercent = totalDishes > 0 ? Math.round((servedDishes / totalDishes) * 100) : 0;

  const netEarnings = order.netEarn !== undefined
    ? order.netEarn
    : order.totalAmount - (order.platformFee || 0) - (order.riderFee || 0);

  // 状态竖条配色（对齐手机版 indicatorBarColor）
  const indicatorColor = isCompleted ? 'bg-[#10b981]' : isRefund ? 'bg-[#be123c]' : order.status === 'pending' ? 'bg-[#ea580c]' : 'bg-[#0284c7]';

  const channelChip = isDineIn
    ? { label: compact ? '堂食' : '堂食外摆', cls: 'bg-[#cbe6ff] text-[#0b4a63] border-[#bae6fd]' }
    : isPickup
    ? { label: compact ? '自提' : '到车自提', cls: 'bg-[#f0efea] text-[#3a3a34] border-[#e5e5e0]' }
    : { label: compact ? '专送' : '专送外卖', cls: 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]' };

  const statusChip = isCompleted
    ? { label: compact ? '结清' : '已结清', cls: 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]' }
    : isRefund
    ? { label: compact ? '退审' : '退单审核', cls: 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c]' }
    : order.status === 'pending'
    ? { label: compact ? '待接' : '待接单', cls: 'bg-[#fffbeb] border-[#fde68a] text-[#b45309]' }
    : isDelivery && !isCooking
    ? { label: compact ? '配送' : '外卖配送', cls: 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]' }
    : { label: compact ? '现制' : '后厨现制', cls: 'bg-[#e0f2fe] border-[#bae6fd] text-[#0369a1]' };

  const primaryLabel = isDineIn ? '上桌' : isPickup ? '出餐' : '呼叫骑手';
  const handlePrimary = () => {
    if (isDelivery) onCallIntercom?.(order);
    else onAdvanceStatus?.(order.orderNo || order.id);
  };

  const showPickupCode = (isPickup || isDineIn) && !order.pickupVerifiedAt && order.pickupCode;

  return (
    <div
      className={`bg-white rounded-xl border p-2.5 flex flex-col gap-2 transition-all overflow-hidden shadow-sm hover:shadow-md ${
        selected ? 'ring-2 ring-[#006494] border-[#006494]' : 'border-[#e8e8e4] hover:border-[#dcdcd6]'
      }`}
    >
      {/* ① 顶行 */}
      <div className="flex items-center justify-between gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
        <div className="flex items-center gap-1.5 min-w-0 flex-nowrap whitespace-nowrap">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect?.(order.id)}
            className="w-3.5 h-3.5 accent-[#006494] rounded cursor-pointer shrink-0"
            title="勾选加入批量合并打印"
          />
          <span className={`w-1.5 h-4.5 rounded-full shrink-0 transition-colors duration-500 ${indicatorColor}`} />

          <button
            type="button"
            onClick={() => setIsDrillOpen((v) => !v)}
            className="font-['Space_Grotesk'] text-[14px] font-bold text-[#2b2b26] hover:text-[#006494] flex items-center gap-0.5 cursor-pointer tracking-tight shrink-0 whitespace-nowrap"
            title="展开订单穿透信息"
          >
            <span className="tabular-nums">#{order.orderNo?.replace(/^#/, '') || order.id.slice(-4)}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-[#707068] transition-transform ${isDrillOpen ? 'rotate-180' : ''}`} />
          </button>

          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0 whitespace-nowrap border ${channelChip.cls}`}>
            {channelChip.label}
          </span>

          {!compact && order.uid && (
            <span className="tabular-nums text-[9.5px] text-[#707068] truncate whitespace-nowrap min-w-0">
              凭条:{order.uid.replace(/^UID-/, '')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap whitespace-nowrap">
          <span
            className={`px-2 py-0.5 rounded-full tabular-nums text-[10px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap border ${
              isCompleted ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]' : 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
            )}
            <span className="tabular-nums">
              {servedDishes}/{totalDishes}
              {!compact && <> 道 · {progressPercent}%</>}
            </span>
          </span>

          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none border shrink-0 whitespace-nowrap ${statusChip.cls}`}>
            {order.status === 'pending' && <span className="w-1.5 h-1.5 rounded-full bg-[#d97706] animate-pulse shrink-0" />}
            {isRefund && <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] animate-ping shrink-0" />}
            {order.status === 'cooking' && <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />}
            <span>{statusChip.label}</span>
          </span>
        </div>
      </div>

      {/* ② 流光进度条 */}
      <div className="w-full h-[2.5px] bg-[#e8e8e4] flex overflow-hidden rounded-full animate-progress-grow">
        <div
          className={`h-full transition-all duration-700 ease-out progress-shimmer-bar ${isCompleted ? 'bg-[#10b981]' : 'bg-[#006494]'}`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* 探针信息（点击单号展开，替代手机版行内穿透条） */}
      {isDrillOpen && (
        <div className="animate-intro-down bg-[#fafaf8] border border-[#e8e8e4] rounded-xl px-2 py-1.5 text-[11px] text-[#5f5f58] space-y-1">
          <div className="flex justify-between gap-2">
            <span>订单 ID</span>
            <span className="tabular-nums text-[#2b2b26] truncate">{order.id}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>履约渠道</span>
            <span className="text-[#2b2b26]">{channelChip.label}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>下单时刻</span>
            <span className="tabular-nums text-[#2b2b26]">{order.createdTime || '—'}</span>
          </div>
          <button
            type="button"
            onClick={() => onShowDetail?.(order)}
            className="w-full mt-0.5 py-1 rounded-full bg-white border border-[#e5e5e0] hover:border-[#006494] hover:text-[#006494] text-[11px] font-bold transition-colors"
          >
            打开工单审计详情
          </button>
        </div>
      )}

      {/* ③ 上下文条 */}
      <div className="bg-[#fafaf8] rounded-xl border border-[#e8e8e4] px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] flex-nowrap whitespace-nowrap min-w-0 overflow-hidden">
        <div className="truncate text-[#5f5f58] font-medium flex items-center gap-1 min-w-0">
          {isDineIn && (
            <>
              <UtensilsCrossed className="w-3 h-3 text-[#707068] shrink-0" />
              <span className="truncate">
                桌台: <strong className="text-[#2b2b26] font-bold">{order.tableCode || '—'}</strong>
                {!compact && <> · 服务: <span className="text-[#5f5f58]">{order.serverName || '—'}</span></>}
                {order.dinerCount ? <> · {order.dinerCount}人</> : null}
              </span>
            </>
          )}
          {isPickup && (
            <>
              <Archive className="w-3 h-3 text-[#006494] shrink-0" />
              <span className="truncate">
                存餐柜: <strong className="text-[#006494] font-bold">{order.pickupLocker || '未分配存餐柜'}</strong>
                {' · '}码: <strong className="tabular-nums text-[#2b2b26] font-bold">{order.pickupCode || '—'}</strong>
              </span>
            </>
          )}
          {isDelivery && (
            <>
              <span className="w-7 h-7 -my-1 rounded-xl shrink-0 bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] flex items-center justify-center">
                <Truck className="w-3.5 h-3.5" />
              </span>
              <span className="truncate">
                骑手: <strong className="text-[#047857] font-bold">{order.riderName || '待分配'}</strong>
                {order.etaMinutes ? ` (${order.etaMinutes} 分钟)` : ''}
                {!compact && order.deliveryAddress ? <span className="text-[#707068]"> · {order.deliveryAddress}</span> : null}
              </span>
            </>
          )}
        </div>
        <span className="tabular-nums text-[9.5px] text-[#707068] shrink-0 flex items-center gap-0.5 whitespace-nowrap">
          <Clock className="w-3 h-3" />
          {order.createdTime || '刚刚'}
        </span>
      </div>

      {/* ④ 菜品行 */}
      <div className="flex flex-col gap-1.5 my-0.5">
        {(order.items || []).map((item, idx) => (
          <div key={`${item.name}-${idx}`} className="bg-white rounded-lg border border-[#efefe9] px-2 py-1.5 hover:border-[#e5e5e0] transition-colors">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="tabular-nums text-[10px] text-[#707068] shrink-0 tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isCooking ? 'bg-[#0284c7] animate-making-halo' : 'bg-[#10b981]'}`} />
              <span className="px-1.5 py-0.5 rounded-full bg-[#e0f2fe] text-[#0369a1] text-[9.5px] font-bold shrink-0">
                {isDineIn ? (idx % 2 === 0 ? '现炙烤台' : '西点烘焙') : isPickup ? '恒温取餐柜' : '餐车吧台'}
              </span>
              <span className="text-[12px] font-bold text-[#2b2b26] truncate min-w-0">{item.name}</span>
              <span className="tabular-nums text-[10px] text-[#6b6b63] shrink-0">x{item.quantity}</span>
              <span className="ml-auto tabular-nums font-bold text-[12px] text-[#2b2b26] shrink-0">
                ¥{(item.price * item.quantity).toFixed(0)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 pl-[26px] min-w-0">
              <ChefHat className="w-3 h-3 text-[#707068] shrink-0" />
              <span className="text-[10px] text-[#5f5f58] truncate min-w-0">
                现制: {item.options || '标准出餐'}
              </span>
              <span className="text-[9.5px] text-[#707068] bg-[#fafaf8] border border-[#e5e5e0] rounded-full px-1.5 shrink-0">
                温控 55°C
              </span>
              {onItemCompensate && (
                <button
                  type="button"
                  onClick={() => onItemCompensate(order.id, item.name)}
                  className="ml-auto text-[9.5px] font-bold text-[#be123c] bg-[#fff1f2] border border-[#fecdd3] rounded-full px-1.5 py-0.5 hover:bg-[#f7dcda] transition-colors shrink-0"
                >
                  划菜补偿
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ⑤ 统合操作行 */}
      <div className="pt-1.5 flex items-center justify-between gap-1.5 flex-nowrap whitespace-nowrap min-w-0 overflow-hidden border-t border-[#e8e8e4]">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <div className="flex items-baseline gap-0.5">
            <span className="text-[#707068] text-[10px] font-medium">实付:</span>
            <strong className="font-['Space_Grotesk'] text-[#2b2b26] text-[13.5px] font-bold tracking-tight tabular-nums">
              ¥{order.totalAmount.toFixed(0)}
            </strong>
            <span className="text-[#047857] tabular-nums font-bold text-[9.5px] bg-[#ecfdf5] px-1.5 rounded-full border border-[#a7f3d0] ml-0.5 tabular-nums">
              净¥{netEarnings.toFixed(0)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 border-l border-[#e8e8e4] pl-2">
          <button
            type="button"
            onClick={() => onCallIntercom?.(order)}
            className="h-7 px-2 rounded-full bg-white border border-[#e5e5e0] hover:border-[#dcbd7e] hover:bg-[#fdf6e3] text-[#4a4a44] text-[10.5px] font-bold flex items-center gap-0.5 transition-colors"
            title="广播叫号"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#c2410c]" />
            <span className="tabular-nums text-[#707068]">x0</span>
          </button>
          <button
            type="button"
            onClick={() => onPrintReceipt?.(order)}
            className="w-7 h-7 rounded-full bg-white border border-[#e5e5e0] text-[#4a4a44] hover:text-[#006494] hover:border-[#006494] flex items-center justify-center transition-colors"
            title="打印小票"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onShowDetail?.(order)}
            className="w-7 h-7 rounded-full bg-[#e0f2fe] border border-[#bae6fd] text-[#0369a1] hover:bg-[#dbe6f5] flex items-center justify-center transition-colors"
            title="联系食客/骑手"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMoreOpen((v) => !v)}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
                isMoreOpen ? 'bg-[#006494] border-[#006494] text-white' : 'bg-white border-[#e5e5e0] text-[#4a4a44] hover:bg-[#fafaf8]'
              }`}
              title="更多操作"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
            {isMoreOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsMoreOpen(false)} />
                <div className="absolute right-0 bottom-full mb-1 w-36 bg-white rounded-xl border border-[#e5e5e0] shadow-lg py-1 z-40 text-[11px] font-medium animate-intro-up">
                  <button type="button" onClick={() => { setIsMoreOpen(false); onModifyOrder?.(order); }} className="w-full px-2.5 py-1.5 text-left hover:bg-[#fafaf8] flex items-center gap-1.5 text-[#3a3a34]">
                    <FileEdit className="w-3 h-3" />编辑工单
                  </button>
                  <button type="button" onClick={() => { setIsMoreOpen(false); onAdvanceStatus?.(order.orderNo || order.id); }} className="w-full px-2.5 py-1.5 text-left hover:bg-[#ecfdf5] flex items-center gap-1.5 text-[#047857]">
                    <ArrowLeftRight className="w-3 h-3" />流转下一状态
                  </button>
                  <button type="button" onClick={() => { setIsMoreOpen(false); onVoidOrder?.(order); }} className="w-full px-2.5 py-1.5 text-left hover:bg-[#fdf0ef] flex items-center gap-1.5 text-[#be123c]">
                    <Ban className="w-3 h-3" />作废工单
                  </button>
                  <button type="button" onClick={() => { setIsMoreOpen(false); onDeleteOrder?.(order.id); }} className="w-full px-2.5 py-1.5 text-left hover:bg-[#fdf0ef] flex items-center gap-1.5 text-[#be123c]">
                    <Trash2 className="w-3 h-3" />删除工单
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handlePrimary}
            className="h-7 ml-0.5 px-3 rounded-full bg-[#006494] hover:bg-[#016b9d] active:scale-[0.98] text-white text-[11px] font-bold flex items-center gap-1 transition-all shadow-sm"
          >
            {isDelivery ? <Bike className="w-3.5 h-3.5" /> : <UtensilsCrossed className="w-3.5 h-3.5" />}
            {primaryLabel}
          </button>
        </div>
      </div>

      {/* ⑥ 取餐核对码块（自提/堂食未核销） */}
      {showPickupCode && (
        <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl px-2 py-1.5 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#707068]">取餐核对码</span>
            <span className="tabular-nums font-black text-[#2b2b26] tracking-wider tabular-nums">{order.pickupCode}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[#b45309] font-bold bg-[#fffbeb] border border-[#fde68a] px-1.5 py-0.5 rounded-full text-[10px]">
              <Clock className="w-3 h-3" />未核对
            </span>
            <button
              type="button"
              onClick={() => onAdvanceStatus?.(order.orderNo || order.id)}
              className="flex-1 py-1 rounded-full bg-[#2b2b26] hover:bg-black active:scale-[0.99] text-white text-[11px] font-bold transition-all"
            >
              核对出餐
            </button>
          </div>
        </div>
      )}

      {/* 已完成态：核对信息（只读） */}
      {order.pickupVerifiedAt && (
        <div className="flex items-center gap-1 text-[10px] text-[#047857] bg-[#ecfdf5] border border-[#a7f3d0] rounded-full px-2 py-1">
          <CheckCircle2 className="w-3 h-3" />
          已核对 · <span className="tabular-nums">{order.pickupVerifiedBy || '商家手工核销'}</span>
        </div>
      )}

      {/* 配送定位提示（外卖） */}
      {isDelivery && !compact && (
        <div className="flex items-center gap-1 text-[10px] text-[#4a4a44] bg-[#fafaf8] border border-[#e8e8e4] rounded-full px-2 py-1">
          <MapPin className="w-3 h-3 text-[#707068]" />
          <span className="truncate">{order.deliveryAddress || '未填写配送地址'}</span>
        </div>
      )}
    </div>
  );
};

export default DesktopOrderMatrixCard;
