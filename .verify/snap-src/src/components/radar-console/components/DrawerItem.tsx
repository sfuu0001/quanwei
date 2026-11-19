import React, { useState } from 'react';
import { Order, ViewMode } from '../types/radar';
import type { RadarOrderWithHost } from '../data/hostAdapter';

interface DrawerItemProps {
  order: Order & Partial<RadarOrderWithHost>;
  isOpen: boolean;
  isSelectedForArbitration: boolean;
  viewMode: ViewMode;
  onToggle: () => void;
  onSelectForArbitration: () => void;
  onActionClick: (action: string, order: Order) => void;
  /** ↓ 宿主接线回调（MerchantContingencyHub 同款功能补全） */
  onApproveRefund?: () => void;
  onRejectRefund?: (reason: string) => void;
  onOpenChat?: () => void;
  onAdvanceStatus?: (target: 'cooking' | 'ready' | 'delivering' | 'completed') => void;
}

export const DrawerItem: React.FC<DrawerItemProps> = ({
  order,
  isOpen,
  isSelectedForArbitration,
  viewMode,
  onToggle,
  onSelectForArbitration,
  onActionClick,
  onApproveRefund,
  onRejectRefund,
  onOpenChat,
  onAdvanceStatus,
}) => {
  // 退款仲裁驳回原因（本卡片局部状态，同 MerchantContingencyHub 交互）
  const [rejectReason, setRejectReason] = useState('');
  // If viewMode is 'card', always show expanded body
  const showBody = viewMode === 'card' || isOpen;

  // Format currency
  const formattedAmount = `¥${order.amount.toFixed(2)}`;

  const getOrderStatusIcon = () => {
    if (order.statusSeverity === 'error') return 'error';
    if (order.statusSeverity === 'warning') return 'schedule';
    if (order.statusBadge.includes('制作') || order.statusBadge.includes('出餐')) return 'soup_kitchen';
    if (order.statusBadge.includes('待取')) return 'inventory_2';
    return 'check_circle';
  };

  const getDishStatusIcon = (status: string) => {
    if (status.includes('外溢') || status.includes('异常') || status.includes('破损')) return 'report_problem';
    if (status.includes('烹制') || status.includes('备餐') || status.includes('待') || status.includes('排队')) return 'timelapse';
    return 'check_circle';
  };

  if (viewMode === 'compact') {
    return (
      <article
        onClick={() => {
          onToggle();
          onSelectForArbitration();
        }}
        className={`drawer-item rounded-[5px] h-10 min-h-[40px] px-3 flex items-center justify-between cursor-pointer hover:bg-white/80 transition text-[12px] font-mono tabular-nums ${
          isSelectedForArbitration ? 'active-drawer' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 overflow-x-auto min-w-0">
          {/* Col 1: Order ID (width matched to widest ID across rows) */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-id-w, auto)' }}
          >
            <span
              data-col="id"
              className="w-full h-6 inline-flex items-center justify-center font-bold text-[12px] leading-none bg-white/75 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[#334155] px-2 rounded-[3px] whitespace-nowrap"
            >
              {order.id}
            </span>
          </div>

          {/* Col 2: Type Capsule (column width matched to widest Type across rows) */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-type-w, auto)' }}
          >
            <span
              data-col="type"
              className="w-fit shrink-0 h-6 inline-flex items-center justify-start text-left px-2.5 bg-[#f5fbff]/85 backdrop-blur-md text-[#001e30] rounded-full text-[11px] leading-none font-medium border border-[#006494]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,100,148,0.05)] whitespace-nowrap"
            >
              {order.typeLabel}
            </span>
          </div>

          {/* Col 3: Status Badge Capsule (column width matched to widest Status across rows) */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-status-w, auto)' }}
          >
            <span
              data-col="status"
              className={`w-fit shrink-0 h-6 inline-flex items-center justify-start text-left gap-1 px-2.5 rounded-full text-[11px] leading-none font-medium backdrop-blur-md whitespace-nowrap ${
                order.statusSeverity === 'error'
                  ? 'bg-[#ffdad6]/90 text-[#ba1a1a] font-bold border border-[#ba1a1a]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                  : order.statusSeverity === 'warning'
                  ? 'bg-[#ffe082]/90 text-[#e65100] border border-[#e65100]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                  : 'bg-white/75 border border-[#cbd5e1]/80 text-[#1a1c1c] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
              }`}
            >
              <span className="material-symbols-outlined shrink-0">
                {getOrderStatusIcon()}
              </span>
              <span className="leading-none">{order.statusBadge}</span>
            </span>
          </div>

          {/* Col 4: UID (column width matched to widest UID across rows) */}
          <div
            className="shrink-0 hidden sm:flex items-center justify-start text-[#747878]"
            style={{ width: 'var(--col-uid-w, auto)' }}
          >
            <span data-col="uid" className="w-fit whitespace-nowrap leading-none">
              UID: {order.uid}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 ml-2">
          <span
            className={`text-[11px] font-bold ${
              order.slaRiskLevel === 'HIGH' || order.slaRiskLevel === 'CRIT'
                ? 'text-[#ba1a1a]'
                : 'text-[#006494]'
            }`}
          >
            {order.slaValue}
          </span>
          <span className="font-bold text-[#1a1c1c] text-[14px]">
            {formattedAmount}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelectForArbitration();
            }}
            className="px-2.5 h-6 glass-btn-primary text-[11px] rounded-[3px] cursor-pointer font-semibold flex items-center justify-center"
          >
            仲裁
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`drawer-item rounded-[6px] overflow-hidden ${
        isSelectedForArbitration ? 'active-drawer' : ''
      }`}
    >
      {/* Accordion Header (Always Visible Summary - 40px Height, Frosted Glass) */}
      <div
        onClick={() => {
          onToggle();
          onSelectForArbitration();
        }}
        className="h-10 min-h-[40px] px-3.5 bg-[#ffffff] flex items-center justify-between cursor-pointer hover:bg-white/85 transition-colors border-b border-[#e2e8f0]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
      >
        <div className="flex items-center gap-2 min-w-0 overflow-hidden whitespace-nowrap">
          {viewMode !== 'card' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggle();
              }}
              className={`h-6 w-5 text-[12.5px] text-[#1a1c1c] transition-transform duration-normal cursor-pointer inline-flex items-center justify-center ${
                showBody ? 'rotate-0' : '-rotate-90'
              }`}
            >
              <span className="material-symbols-outlined">expand_more</span>
            </button>
          )}

          {/* Col 1: Order ID */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-id-w, auto)' }}
          >
            <span
              data-col="id"
              className="w-full h-6 inline-flex items-center justify-center font-mono tabular-nums text-[12.5px] leading-none font-bold tracking-tight bg-white/75 backdrop-blur-md border border-[#cbd5e1]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] text-[#334155] px-2 rounded-[3.5px] whitespace-nowrap"
            >
              {order.id}
            </span>
          </div>

          {/* Col 2: Capsule Button: Type */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-type-w, auto)' }}
          >
            <span
              data-col="type"
              className="w-fit shrink-0 h-6 px-2.5 text-[11px] leading-none font-mono tabular-nums bg-[#f5fbff]/85 backdrop-blur-md text-[#001e30] rounded-full inline-flex items-center justify-start text-left gap-1 border border-[#006494]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,100,148,0.05)] whitespace-nowrap"
            >
              <span className="material-symbols-outlined shrink-0">{order.typeIcon}</span>
              <span className="leading-none">{order.typeLabel}</span>
            </span>
          </div>

          {/* Col 3: Capsule Button: Status & Warning */}
          <div
            className="shrink-0 flex items-center justify-start"
            style={{ width: 'var(--col-status-w, auto)' }}
          >
            <span
              data-col="status"
              className={`w-fit shrink-0 h-6 px-2.5 text-[11px] leading-none font-semibold rounded-full inline-flex items-center justify-start text-left gap-1 backdrop-blur-md whitespace-nowrap ${
                order.statusSeverity === 'error'
                  ? 'bg-[#ba1a1a]/92 text-white border border-white/25 shadow-[0_2px_6px_rgba(186,26,26,0.2),inset_0_1px_0_rgba(255,255,255,0.3)]'
                  : order.statusSeverity === 'warning'
                  ? 'bg-[#ffe082]/90 text-[#b71c1c] font-bold border border-[#b71c1c]/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                  : 'bg-white/75 border border-[#cbd5e1]/80 text-[#444748] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
              }`}
            >
              <span className="material-symbols-outlined shrink-0">
                {getOrderStatusIcon()}
              </span>
              <span className="leading-none">{order.statusBadge}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono tabular-nums shrink-0 ml-2">
          <div className="text-right">
            <span className="text-[10px] text-[#747878] block leading-none">
              {order.slaTitle}
            </span>
            <span
              className={`text-[11.5px] font-bold leading-tight ${
                order.slaRiskLevel === 'HIGH' || order.slaRiskLevel === 'CRIT'
                  ? 'text-[#ba1a1a]'
                  : 'text-[#006494]'
              }`}
            >
              {order.slaValue}
            </span>
          </div>
          <span className="font-bold text-[17px] text-[#1a1c1c]">
            {formattedAmount}
          </span>
        </div>
      </div>

      {/* Quick Metrics Bar (Frosted Glass Strip) */}
      <div className="px-3.5 py-1.5 bg-[#ffffff] flex items-center justify-between text-[#444748] font-mono tabular-nums text-[11px] border-b border-[#e2e8f0]/75 whitespace-nowrap overflow-x-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
        <div className="flex items-center gap-3 leading-none">
          <span>
            UID: <strong className="text-[#1a1c1c]">{order.uid}</strong>
            {order.customerName && ` (${order.customerName})`}
          </span>
          <span>|</span>
          {order.courierName && (
            <>
              <span>
                骑手:{' '}
                <strong className="text-[#006494]">
                  {order.courierName} ({order.courierId})
                </strong>
              </span>
              <span>|</span>
            </>
          )}
          {order.tableNumber && (
            <>
              <span>
                叫号:{' '}
                <strong className="text-[#006494] font-bold">
                  {order.tableNumber}
                </strong>
              </span>
              <span>|</span>
            </>
          )}
          {order.pickupCode && (
            <>
              <span>
                取件码:{' '}
                <strong className="text-[#006494] font-bold">
                  {order.pickupCode}
                </strong>
              </span>
              <span>|</span>
              <span>格口: {order.lockerSlot}</span>
              <span>|</span>
            </>
          )}
          <span>下发: {order.dispatchTime}</span>
        </div>

        <div
          className={`inline-flex items-center gap-1 font-semibold ml-2 text-[11px] leading-none ${
            order.quickAlert.isError ? 'text-[#ba1a1a]' : 'text-[#444748]'
          }`}
        >
          <span className="material-symbols-outlined">
            {order.quickAlert.icon}
          </span>
          <span className="leading-none">{order.quickAlert.text}</span>
        </div>
      </div>

      {/* Expandable Drawer Body (Frosted Glass Container) */}
      {showBody && (
        <div className="p-3 flex flex-col gap-2 bg-white/55 backdrop-blur-xl border-t border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          {/* 骑手拒单风控预警横幅（接线自宿主 rejectionCount/lastRejectionReason） */}
          {!!order.rejectionCount && order.rejectionCount > 0 && (
            <div className="rounded-[5px] p-2.5 bg-[#ffdad6]/85 backdrop-blur-md border border-[#ba1a1a]/25 text-[12px] space-y-1">
              <div className="flex items-center justify-between text-[#ba1a1a] font-semibold leading-none">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">warning</span>
                  <span className="leading-none">触发骑手拒单风控预警（已拒单 {order.rejectionCount} 次）</span>
                </span>
                <span className="text-[10.5px] font-mono tabular-nums bg-red-100 px-1.5 py-0.5 rounded-[2px]">系统已启动二次加权转派</span>
              </div>
              <p className="text-[11px] text-[#747878] leading-relaxed">
                <strong className="text-[#ba1a1a]">最后拒接事由：</strong>
                {order.lastRejectionReason || '超出配送极限半径 (>5km)，已自动追加调度加急赏金重新广播周边骑手'}
              </p>
            </div>
          )}

          {/* 退款仲裁横幅（接线自宿主 refundStatus/refundReason/refundFeedback） */}
          {order.refundPending && (
            <div className="rounded-[5px] p-3 bg-[#ffe082]/70 backdrop-blur-md border border-[#e65100]/25 text-[12px] space-y-2">
              <div className="flex items-center justify-between text-[#1a1c1c] font-semibold leading-none">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#e65100]">schedule</span>
                  <span className="leading-none">顾客发起售后退款申请（审核中）</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[#747878]">申请时间: {order.refundAppliedAt || '刚刚'}</span>
              </div>
              <div className="bg-white/85 p-2 border border-[#e65100]/20 rounded-[3px] text-[11.5px] space-y-1">
                <div>
                  <span className="text-[#747878]">退单原因: </span>
                  <strong className="text-[#1a1c1c]">{order.refundReason || '临时有事 / 行程变更'}</strong>
                </div>
                {order.refundFeedback && (
                  <div>
                    <span className="text-[#747878]">顾客说明: </span>
                    <span className="italic text-[#444748]">"{order.refundFeedback}"</span>
                  </div>
                )}
              </div>
              <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="驳回原因（如：餐品已入炉高温炙烤）"
                  className="flex-1 px-2.5 py-1 bg-white border border-[#e65100]/30 text-[12px] rounded-[3px] outline-none text-[#1a1c1c] focus:border-[#006494]"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRejectRefund?.(rejectReason.trim() || '餐品已下锅高温炙烤，无法中途取消');
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-[#ffdad6] text-[#ba1a1a] border border-[#ba1a1a]/30 text-[11.5px] font-semibold rounded-[3px] cursor-pointer shadow-2xs"
                  >
                    驳回退单
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onApproveRefund?.();
                    }}
                    className="px-3 py-1 bg-[#2b593f] hover:bg-[#204430] text-white text-[11.5px] font-semibold rounded-[3px] cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[13px]">check</span>
                    <span className="leading-none">同意退单并原路退款</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Dishes Table (Frosted Glass Inner Container) */}
          <div className="rounded-[5px] glass-inner bg-white/65 backdrop-blur-xl border border-[#e2e8f0]/85 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03),inset_0_1px_0_rgba(255,255,255,0.95)] overflow-hidden font-mono tabular-nums text-[12px]">
            <div className="px-2.5 py-1.5 bg-white/60 backdrop-blur-md flex items-center justify-between border-b border-[#e2e8f0]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#1a1c1c] text-[12px] leading-none inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-white/90 backdrop-blur-md border border-[#cbd5e1] text-[10px] inline-flex items-center justify-center shrink-0 shadow-2xs">
                    <span className="material-symbols-outlined text-[#006494]">
                      restaurant_menu
                    </span>
                  </span>
                  <span className="leading-none">
                    餐品清单明细 (共{order.dishesTotal.dishCount}品{order.dishesTotal.itemCount}件)
                  </span>
                </span>
                {order.dishesTotal.tagText && (
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-[#cbe6ff]/85 backdrop-blur-md text-[#001e30] text-[10px] leading-none font-medium inline-flex items-center border border-[#006494]/20">
                    {order.dishesTotal.tagText}
                  </span>
                )}
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] leading-none text-[#444748]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#006494]"></span>
                <span className="leading-none">{order.dishesTotal.completionText}</span>
              </div>
            </div>

            <div className="flex flex-col divide-y divide-[#e2e8f0]/70">
              {order.dishes.map((dish, idx) => (
                <div
                  key={dish.id}
                  className="px-2.5 py-1.5 flex items-center justify-between bg-white/35 hover:bg-white/80 backdrop-blur-xs transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0 text-[12px] leading-none">
                    <span className="w-4 h-4 rounded-full bg-white/90 backdrop-blur-md border border-[#cbd5e1] text-[#1a1c1c] font-mono tabular-nums text-[10px] leading-none font-bold inline-flex items-center justify-center shrink-0 shadow-2xs">
                      {idx + 1}
                    </span>
                    <span className="text-[#1a1c1c] font-semibold truncate leading-none">
                      {dish.name}
                    </span>
                    <span className="text-[11px] text-[#747878] truncate leading-none">
                      {dish.spec}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span
                      className={`h-5 px-2 rounded-[3px] text-[11px] leading-none whitespace-nowrap inline-flex items-center gap-1 backdrop-blur-md ${
                        dish.statusClass || 'bg-white/80 border border-[#e2e8f0] text-[#444748] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]'
                      }`}
                    >
                      <span className="material-symbols-outlined shrink-0 text-[#006494]">
                        {getDishStatusIcon(dish.status)}
                      </span>
                      <span className="leading-none">{dish.status}</span>
                    </span>
                    <span className="h-5 px-1.5 rounded-[3px] bg-white/80 backdrop-blur-md border border-[#e2e8f0] font-mono tabular-nums text-[11px] leading-none font-bold text-[#1a1c1c] min-w-[28px] inline-flex items-center justify-center whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                      ×{dish.qty}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Destination & ETA Info (Frosted Glass Strip) */}
          <div className="px-2.5 py-1.5 rounded-[4px] bg-white/60 backdrop-blur-md border border-[#e2e8f0]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-between text-[12px] leading-none text-[#444748]">
            <span className="inline-flex items-center gap-1 min-w-0 truncate pr-2 text-[12px] leading-none">
              <span className="material-symbols-outlined text-[#006494] shrink-0">
                distance
              </span>
              <span className="truncate leading-none">{order.destinationText}</span>
            </span>
            <span
              className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 text-[11px] leading-none ${
                order.isEtaDelayed ? 'text-[#ba1a1a]' : 'text-[#006494]'
              }`}
            >
              {order.etaText}
            </span>
          </div>

          {/* 权威防篡改流转存证（接线自宿主 auditLogs） */}
          {!!order.auditLogs && order.auditLogs.length > 0 && (
            <div className="rounded-[5px] bg-white/70 backdrop-blur-md p-2 border border-[#e2e8f0]/80 text-[11px] space-y-1">
              <span className="font-semibold text-[#444748] block leading-none inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[13px] text-[#006494]">verified_user</span>
                权威防篡改流转存证:
              </span>
              <div className="space-y-0.5 max-h-20 overflow-y-auto font-mono tabular-nums text-[10.5px]">
                {order.auditLogs.map((log, lIdx) => (
                  <div key={lIdx} className="text-[#747878] flex items-center gap-2">
                    <span>{log.time}</span>
                    <span className="font-semibold text-[#1a1c1c]">[{log.operator}]</span>
                    <span>{log.action}</span>
                    {log.note && <span className="text-[#747878]">({log.note})</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 权威状态推进 + 三端联络室（接线自宿主状态机，同 MerchantContingencyHub 推进逻辑） */}
          {onAdvanceStatus && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChat?.();
                }}
                className="h-7 px-2.5 rounded-[3px] bg-[#1a1c1c] hover:bg-black text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
                title="开启三端即时气泡联络室"
              >
                <span className="material-symbols-outlined text-[14px] text-emerald-400">chat_bubble</span>
                气泡联络室
              </button>
              {(() => {
                const s = order.hostStatus;
                const dineIn = order.isDineIn;
                const pickup = order.isPickup;
                if (s === 'pending') {
                  return (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onAdvanceStatus('cooking'); }}
                      className="h-7 px-3.5 rounded-[3px] bg-[#e65100] hover:bg-[#bf360c] text-white text-[11.5px] font-semibold cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      权威接单 (进入制作)
                    </button>
                  );
                }
                if (s === 'cooking') {
                  return (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onAdvanceStatus(dineIn ? 'delivering' : 'ready'); }}
                      className="h-7 px-3.5 rounded-[3px] bg-[#e65100] hover:bg-[#bf360c] text-white text-[11.5px] font-semibold cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      {dineIn ? '制作完成 · 传菜上桌' : '出餐完毕 (推进至待取)'}
                    </button>
                  );
                }
                if (s === 'ready') {
                  return (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onAdvanceStatus(pickup ? 'completed' : 'delivering'); }}
                      className="h-7 px-3.5 rounded-[3px] bg-[#1a1c1c] hover:bg-black text-white text-[11.5px] font-semibold cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      {pickup ? '确认已取 (流转终态)' : '确认已取餐 (推进至配送)'}
                    </button>
                  );
                }
                if (s === 'delivering') {
                  return (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onAdvanceStatus('completed'); }}
                      className="h-7 px-3.5 rounded-[3px] bg-[#2b593f] hover:bg-[#204430] text-white text-[11.5px] font-semibold cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      {dineIn ? '结账翻台 (推进至终态)' : '完成妥投 (推进至终态)'}
                    </button>
                  );
                }
                if (s === 'completed') {
                  return (
                    <span className="inline-flex items-center gap-1 text-[#2b593f] font-semibold px-3 py-1 text-[11.5px] bg-[#edfff5] border border-[#2b593f]/25 rounded-[3px]">
                      <span className="material-symbols-outlined text-[14px]">check_circle</span>
                      已妥投交付完成
                    </span>
                  );
                }
                return null;
              })()}
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between pt-1.5 pb-0.5 border-t border-[#c4c7c8]/60 gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {order.actions.map((act) => (
                <button
                  key={act}
                  onClick={(e) => {
                    e.stopPropagation();
                    onActionClick(act, order);
                  }}
                  className="capsule-action-btn w-fit inline-flex justify-start text-left gap-1.5 items-center shadow-2xs text-[11.5px] leading-none lg:font-semibold px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
                  type="button"
                >
                  <span className="relative z-10 text-left leading-none">{act}</span>
                  <svg
                    className="capsule-arrow-icon relative z-10 w-3.5 h-3.5 rounded-full p-[2px] shrink-0"
                    viewBox="0 0 16 19"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M7 18C7 18.5523 7.44772 19 8 19C8.55228 19 9 18.5523 9 18H7ZM8.70711 0.292893C8.31658 -0.0976311 7.68342 -0.0976311 7.29289 0.292893L0.928932 6.65685C0.538408 7.04738 0.538408 7.68054 0.928932 8.07107C1.31946 8.46159 1.95262 8.46159 2.34315 8.07107L8 2.41421L13.6569 8.07107C14.0474 8.46159 14.6805 8.46159 15.0711 8.07107C15.4616 7.68054 15.4616 7.04738 15.0711 6.65685L8.70711 0.292893ZM9 18L9 1H7L7 18H9Z" />
                  </svg>
                </button>
              ))}
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelectForArbitration();
              }}
              className="capsule-action-btn w-fit inline-flex justify-start text-left gap-1.5 items-center shadow-2xs text-[11.5px] leading-none lg:font-semibold px-2.5 py-1 rounded-full cursor-pointer shrink-0 ml-2 whitespace-nowrap"
              type="button"
            >
              <span className="relative z-10 text-left leading-none">加载仲裁证据链</span>
              <svg
                className="capsule-arrow-icon relative z-10 w-3.5 h-3.5 rounded-full p-[2px] shrink-0"
                viewBox="0 0 16 19"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M7 18C7 18.5523 7.44772 19 8 19C8.55228 19 9 18.5523 9 18H7ZM8.70711 0.292893C8.31658 -0.0976311 7.68342 -0.0976311 7.29289 0.292893L0.928932 6.65685C0.538408 7.04738 0.538408 7.68054 0.928932 8.07107C1.31946 8.46159 1.95262 8.46159 2.34315 8.07107L8 2.41421L13.6569 8.07107C14.0474 8.46159 14.6805 8.46159 15.0711 8.07107C15.4616 7.68054 15.4616 7.04738 15.0711 6.65685L8.70711 0.292893ZM9 18L9 1H7L7 18H9Z" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
