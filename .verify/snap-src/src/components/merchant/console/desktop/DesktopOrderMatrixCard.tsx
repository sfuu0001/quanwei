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
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MapPin,
  CheckCircle2,
  Phone,
  Radio,
  Lock,
  Route,
  Grid3X3,
  Volume2
} from 'lucide-react';
// 修复(2026-10-03)：本文件位于 src/components/merchant/console/desktop/，
// 到 src/types 需上溯 4 层；原写 '../../../types' 会解析到 src/components/types（不存在）。
// 与同目录的 DesktopOperationsConsole.tsx 保持一致的导入深度。
import { Order } from '../../../../types';

// 控制台卡片是「演示/占位卡片」的宽松子集：truckName 允许缺省（卡片会回落到默认餐车名），
// 因此用 Omit 剥离必填约束后再声明为可选，避免 TypeScript 报子类型收窄冲突。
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
  onItemCompensate
}) => {
  const [isItemsExpanded, setIsItemsExpanded] = useState(true);

  const channel = order.channelType || (order.tableCode ? 'dine_in' : order.pickupCode ? 'pickup' : 'delivery');
  const isDineIn = channel === 'dine_in';
  const isPickup = channel === 'pickup';
  const isDelivery = channel === 'delivery';

  // Compute status presentation
  const isCooking = order.status === 'cooking' || !order.status || order.status === 'pending';
  const isDelivering = order.status === 'delivering' || (isDelivery && !isCooking && order.status !== 'completed');
  const isCompleted = order.status === 'completed';

  const orderTimeStr = order.createdTime || '刚刚';
  const netEarnings = order.netEarn !== undefined ? order.netEarn : (order.totalAmount - (order.platformFee || 0) - (order.riderFee || 0));

  return (
    <div className="bg-white border border-deck-line-1 rounded-[3px] flex flex-col justify-between shadow-xs hover:border-deck-brand transition-colors duration-fast select-none font-sans">
      <div className="flex flex-col">
        {/* Card Top Bar */}
        <div className="px-3 py-2 border-b border-deck-line-1 bg-deck-surface-1/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              style={{ backgroundColor: 'var(--color-deck-surface-0)' }}
              className="font-bold text-[12px] px-2 py-0.5 rounded-[2px] border border-deck-line-1/60 text-deck-ink-1 truncate"
            >
              {order.orderNo}
            </span>
            {isDineIn && (
              <span className="text-[11px] text-deck-brand bg-deck-brand/10 px-1.5 py-0.5 rounded-[2px] font-semibold shrink-0">
                堂食外摆
              </span>
            )}
            {isPickup && (
              <span className="text-[11px] text-deck-warn-accent bg-deck-warn-bg px-1.5 py-0.5 rounded-[2px] font-semibold border border-deck-warn-line/40 shrink-0">
                到车自提
              </span>
            )}
            {isDelivery && (
              <span className="text-[11px] text-deck-brand bg-deck-brand/10 px-1.5 py-0.5 rounded-[2px] font-semibold shrink-0">
                专送 · GPS
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isCooking && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-deck-warn animate-ping" />
                <span className="text-[11px] font-bold text-deck-warn-strong bg-deck-warn-bg border border-deck-warn-line/50 px-2 py-0.5 rounded-[2px]">
                  后厨现制中
                </span>
              </>
            )}
            {isDelivering && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-deck-brand animate-pulse" />
                <span className="text-[11px] font-bold text-deck-brand bg-deck-info-bg border border-deck-brand/30 px-2 py-0.5 rounded-[2px]">
                  专送中 (约6m)
                </span>
              </>
            )}
            {isCompleted && (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-deck-success" />
                <span className="text-[11px] font-bold text-deck-success-strong bg-deck-success-bg border border-deck-success/30 px-2 py-0.5 rounded-[2px]">
                  已妥投完成
                </span>
              </>
            )}
          </div>
        </div>

        {/* Meta Dispatch Info */}
        <div
          style={{ backgroundColor: 'var(--color-deck-surface-1)' }}
          className="px-3 py-2 border-b border-deck-line-1 text-xs flex flex-col gap-1"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-deck-ink-1 truncate">
              {isDineIn && (
                <>
                  <span className="text-deck-ink-2 shrink-0">桌台:</span>
                  <strong className="font-bold truncate">
                    {order.tableZone || '餐车外摆区'}·{order.tableCode || 'A2'}号桌 ({order.dinerCount || 3}人)
                  </strong>
                </>
              )}
              {isPickup && (
                <>
                  <span className="text-deck-ink-2 shrink-0">存餐柜位:</span>
                  <strong className="font-bold text-deck-brand truncate">
                    {order.pickupLocker || '02号智能恒温柜'}
                  </strong>
                </>
              )}
              {isDelivery && (
                <>
                  <span className="text-deck-ink-2 shrink-0">履约:</span>
                  <strong className="font-bold truncate">骑手 {order.riderName || '陈志远'}</strong>
                  <span className="text-deck-brand text-[11px] bg-deck-brand/10 px-1.5 py-0.2 rounded-[2px] shrink-0 ml-1 font-semibold">
                    {order.riderPhone || '138****0921'}
                  </span>
                </>
              )}
            </div>

            {isPickup ? (
              <span className="font-bold text-[11px] bg-deck-warn-bg text-deck-warn-deep px-1.5 py-0.5 rounded-[2px] shrink-0 border border-deck-warn-line/50">
                自提码: #{order.pickupCode || 'PK-6688'}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onShowDetail?.(order)}
                className="text-deck-brand hover:underline text-[11px] flex items-center shrink-0 ml-1 cursor-pointer font-medium"
              >
                <span>详情</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-deck-ink-2 text-[11px]">
            {isDineIn && (
              <>
                <span>服务员: {order.serverName || '阿豪 (No.02)'}</span>
                <span>下单 {orderTimeStr}</span>
              </>
            )}
            {isPickup && (
              <>
                <span>温区: 55°C保温恒湿</span>
                <span>下单 {orderTimeStr}</span>
              </>
            )}
            {isDelivery && (
              <>
                <span>柜格: {order.pickupShelfCode || '03号保温取餐格'}</span>
                <span>下单 {orderTimeStr}</span>
              </>
            )}
          </div>

          <div className="flex items-center justify-between text-deck-ink-3 text-[10px] pt-0.5">
            <span>UID: {order.uid || `tcb_${order.id.slice(-8)}`}</span>
            <span className="flex items-center gap-1">
              <span className="text-deck-brand">{order.truckName || '01号·旗舰车'}</span>
              <CheckCircle2 className="w-3 h-3 text-deck-success" />
              <span className="text-deck-success-strong font-semibold">
                {isPickup ? '自提码已推送' : '允许退单'}
              </span>
            </span>
          </div>
        </div>

        {/* Order Items Section */}
        <div className="p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-deck-line-1 pb-1.5">
            <div className="flex items-center gap-1.5 text-sm font-bold text-deck-ink-1">
              <UtensilsCrossed className="w-4 h-4 text-deck-brand" />
              <span>菜品清单</span>
              <span className="text-xs text-deck-ink-2 font-normal">
                (共{order.items.length}品{order.items.reduce((s, i) => s + i.quantity, 0)}件)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsItemsExpanded(!isItemsExpanded)}
              className="deck-btn deck-btn-xs text-deck-ink-2 hover:text-deck-ink-1 bg-deck-line-2 border border-deck-line-1/60 flex items-center transition cursor-pointer"
            >
              <span>{isDineIn ? '现制明细' : isPickup ? '自提取餐' : '专送配送'}</span>
              {isItemsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Items list */}
          {isItemsExpanded && (
            <div className="flex flex-col gap-2 text-sm">
              {order.items.map((item, idx) => (
                <div
                  key={idx}
                  className={`flex items-start justify-between pb-2 ${
                    idx < order.items.length - 1 ? 'border-b border-deck-line-1/30' : ''
                  }`}
                >
                  <div className="flex flex-col pr-2 min-w-0">
                    <span className="font-bold text-deck-ink-1 text-[13px] truncate">{item.name}</span>
                    <span className="text-[11px] text-deck-ink-2 mt-0.5 truncate">
                      {item.options ? `[${item.options}]` : '[招牌特调口味]'}
                    </span>
                  </div>
                  <div className="flex gap-1.5 shrink-0 items-center">
                    <span className="font-bold text-deck-ink-1 text-xs">x{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onItemCompensate?.(order.id, item.name)}
                      className="deck-btn deck-btn-2xs bg-deck-danger-bg text-deck-danger hover:bg-deck-danger hover:text-white border border-deck-danger/20 transition cursor-pointer"
                      title="后厨划菜或品质异常登记"
                    >
                      划菜补偿
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Location Indicator */}
          <div
            style={{ backgroundColor: 'var(--color-deck-surface-1)' }}
            className="px-2.5 py-1.5 rounded-[3px] border border-deck-line-1/80 flex items-center gap-1.5 text-xs text-deck-ink-1 mt-1"
          >
            {isDineIn && <MapPin className="w-4 h-4 text-deck-brand shrink-0" />}
            {isPickup && <Store className="w-4 h-4 text-deck-warn-accent shrink-0" />}
            {isDelivery && <Bike className="w-4 h-4 text-deck-brand shrink-0" />}
            <span className="truncate text-[11px]">
              {isDineIn && `${order.tableZone || '餐车外摆区'} · ${order.tableCode || 'A2'} 号桌 (${order.dinerCount || 3}人就餐)`}
              {isPickup && `01号·旗舰车自提点 (${order.pickupShelfCode || '大悦城北广场侧面'})`}
              {isDelivery && (order.deliveryAddress || '西藏北路 166 号大悦城商务座 1204 室')}
            </span>
          </div>
        </div>
      </div>

      {/* Financial Tally & Action Dock */}
      <div className="flex flex-col border-t border-deck-line-1 bg-deck-surface-1">
        <div
          style={{ backgroundColor: 'var(--color-deck-surface-0)' }}
          className="px-3 py-2 flex items-center justify-between border-b border-deck-line-1 text-xs"
        >
          <div className="flex flex-col">
            <span className="text-deck-ink-2 text-[11px]">在线微信支付已结算</span>
            <span className="text-[10px] text-deck-ink-3 tracking-tight">
              {isDelivery ? `骑手 ¥${order.riderFee || 15}.0 · 佣金 ¥${order.platformFee || 20.4}` : '骑手 ¥0.0 · 佣金 ¥0.0'}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[11px] text-deck-success-strong font-bold">
              餐车净得: ¥{netEarnings.toFixed(2)}
            </span>
            <span className="text-base font-bold text-deck-ink-1 tracking-tight">
              ¥{order.totalAmount.toFixed(2)}
            </span>
          </div>
        </div>

        <div
          style={{ backgroundColor: 'var(--color-deck-surface-1)' }}
          className="p-2.5 flex flex-col gap-2"
        >
          {/* 6-Button Icon Utility Row */}
          <div className="grid grid-cols-6 gap-1">
            <button
              type="button"
              style={{ backgroundColor: 'var(--color-deck-surface-0)' }}
              onClick={() => onCallIntercom?.(order)}
              className="deck-btn deck-btn-lg hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-ink-1 cursor-pointer"
              title="对讲呼叫"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onPrintReceipt?.(order)}
              className="deck-btn deck-btn-lg bg-white hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-ink-1 cursor-pointer"
              title="补打客单"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onVoidOrder?.(order)}
              className="deck-btn deck-btn-lg bg-white hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-ink-1 cursor-pointer"
              title="作废订单"
            >
              <Ban className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isDineIn) onModifyOrder?.(order);
                else if (isPickup) onModifyOrder?.(order);
                else onModifyOrder?.(order);
              }}
              className="deck-btn deck-btn-lg bg-white hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-ink-1 cursor-pointer"
              title={isDineIn ? '换桌转台' : isPickup ? '重新分配柜格' : '重新调度骑手'}
            >
              {isDineIn && <ArrowLeftRight className="w-4 h-4" />}
              {isPickup && <Grid3X3 className="w-4 h-4" />}
              {isDelivery && <Route className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onModifyOrder?.(order)}
              className="deck-btn deck-btn-lg bg-white hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-ink-1 cursor-pointer"
              title="工单修改"
            >
              <FileEdit className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteOrder?.(order.id)}
              className="deck-btn deck-btn-lg bg-white hover:border-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition text-deck-danger cursor-pointer"
              title="移入回收站"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Action Buttons (Tailored per Channel) */}
          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            {isDineIn && (
              <button
                type="button"
                onClick={() => onAdvanceStatus?.(order.id)}
                className="deck-btn deck-btn-xl deck-btn-cta shrink-0"
              >
                <UtensilsCrossed className="w-4 h-4 text-deck-warn" />
                <span>制作完成 · 传菜上桌</span>
              </button>
            )}

            {isPickup && (
              <>
                <button
                  type="button"
                  onClick={() => onCallIntercom?.(order)}
                  className="deck-btn deck-btn-xl bg-deck-surface-2 hover:bg-deck-line-2 text-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition font-bold shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-deck-ink-2" />
                  <span>叫号取餐</span>
                </button>
                <button
                  type="button"
                  onClick={() => onShowDetail?.(order)}
                  className="deck-btn deck-btn-xl bg-deck-surface-2 hover:bg-deck-line-2 text-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition font-bold shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-deck-brand" />
                  <span>自提核销</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAdvanceStatus?.(order.id)}
                  className="deck-btn deck-btn-xl bg-deck-brand hover:bg-deck-brand-strong text-white flex items-center justify-center transition font-bold shadow-xs shrink-0 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-white" />
                  <span>出餐入柜</span>
                </button>
              </>
            )}

            {isDelivery && (
              <>
                <button
                  type="button"
                  onClick={() => onCallIntercom?.(order)}
                  className="deck-btn deck-btn-xl bg-deck-surface-2 hover:bg-deck-line-2 text-deck-ink-1 border border-deck-line-1 flex items-center justify-center transition font-bold shrink-0 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-deck-brand" />
                  <span>呼叫骑手</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAdvanceStatus?.(order.id)}
                  className="deck-btn deck-btn-xl deck-btn-cta shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4 text-deck-success" />
                  <span>送达妥投</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
