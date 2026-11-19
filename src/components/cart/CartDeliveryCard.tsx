import React from 'react';
import { Star, ChevronRight, Utensils, Clock, QrCode } from 'lucide-react';
import { DiningMode } from '../DiningModeSelector';
import { BoundTableInfo } from '../../types';

interface CartDeliveryCardProps {
  diningMode: DiningMode;
  deliveryAddress: string;
  onOpenAddress?: () => void;
  isVIPActive: boolean;
  boundTable: BoundTableInfo | null;
  onOpenTableBindModal: () => void;
  truckName?: string;
  truckLocation?: string;
  distanceDesc?: string;
  recipientName?: string;
  recipientPhone?: string;
  houseNumber?: string;
  remarks?: string;
}

export const CartDeliveryCard: React.FC<CartDeliveryCardProps> = ({
  diningMode,
  deliveryAddress,
  onOpenAddress,
  isVIPActive,
  boundTable,
  onOpenTableBindModal,
  truckName = '黑曜石 01 号餐车',
  truckLocation = '静安大悦城北座 1F 中庭',
  distanceDesc = '直距 420m',
  recipientName = '张先生',
  recipientPhone = '138****8821',
  houseNumber,
  remarks
}) => {
  if (diningMode === 'delivery') {
    return (
      <section
        className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px]"
        data-purpose="location-info"
      >
        {/* Header: Route Header & VIP Priority Tag */}
        <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ipc-border)]">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-bold text-[var(--ipc-text)]">配送路径详情</span>
            <span className="text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] px-1 py-0.5 rounded-[3px] font-medium">
              专人直送 · 约 12-15min
            </span>
          </div>
          {isVIPActive && (
            <div className="shrink-0 flex items-center gap-1 bg-[var(--ipc-amber-bg)] text-[var(--ipc-amber)] text-[11px] font-semibold px-1 py-0.5 rounded-[3px] border border-[var(--ipc-amber-border)]">
              <Star className="w-3 h-3 text-[var(--ipc-amber)] fill-[var(--ipc-amber)]" />
              <span>VIP优先制作</span>
            </div>
          )}
        </div>

        {/* Route Body: Origin to Destination with Connector */}
        <div className="pt-1.5 relative flex items-start gap-1">
          {/* Vertical Step Indicator Line */}
          <div className="flex flex-col items-center pt-1.5 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ipc-dark)] ring-2 ring-[var(--ipc-border)]" />
            <span className="w-0.5 h-8 bg-[var(--ipc-border)] my-0.5" />
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ipc-green)] ring-2 ring-[var(--ipc-green-border)]" />
          </div>

          {/* Route Text Details */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {/* Origin */}
            <div className="flex items-center justify-between text-xs gap-1 min-w-0">
              <div className="truncate min-w-0 flex-1">
                <span className="inline-block text-[10px] text-[var(--ipc-muted)] bg-[var(--ipc-bg)] px-1 py-0.5 rounded-[3px] mr-1 font-medium shrink-0 border border-[var(--ipc-border)]">
                  起送点
                </span>
                <span className="font-medium text-[var(--ipc-text)]">{truckName}</span>
                <span className="text-[var(--ipc-faint)] text-[11px] ml-1">({truckLocation})</span>
              </div>
              <span className="text-[10px] text-[var(--ipc-faint)] shrink-0 tabular-nums">{distanceDesc}</span>
            </div>

            {/* Destination */}
            <div className="flex items-center justify-between text-xs gap-1 min-w-0">
              <div className="truncate min-w-0 flex-1">
                <span className="inline-block text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] px-1 py-0.5 rounded-[3px] mr-1 font-bold shrink-0">
                  收货点
                </span>
                <span className="font-bold text-[var(--ipc-text)] truncate">{deliveryAddress}</span>
                <div className="text-[var(--ipc-muted)] text-[11px] mt-0.5 font-normal truncate">
                  {recipientName} · {recipientPhone}
                  {houseNumber ? ` · ${houseNumber}` : ''}
                </div>
                {remarks && (
                  <div className="text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] px-1 py-0.5 rounded-[3px] mt-0.5 inline-block border border-[var(--ipc-green-border)] font-medium truncate max-w-full">
                    备注: {remarks}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenAddress}
                className="shrink-0 text-xs text-[var(--ipc-muted)] hover:text-[var(--ipc-text)] font-medium px-2 py-1 rounded-[3px] border border-[var(--ipc-border-strong)] cursor-pointer active:scale-95 flex items-center gap-0.5 transition-colors bg-[var(--ipc-surface)] whitespace-nowrap"
              >
                <span>修改</span>
                <ChevronRight className="w-3 h-3 text-[var(--ipc-muted)]" />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (diningMode === 'dine_in') {
    return (
      <section
        className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px]"
        data-purpose="dinein-info"
      >
        <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ipc-border)]">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-bold text-[var(--ipc-text)]">堂食餐位详情</span>
            <span className="text-[10px] text-[var(--ipc-amber)] bg-[var(--ipc-amber-bg)] border border-[var(--ipc-amber-border)] px-1 py-0.5 rounded-[3px] font-medium">
              即烤现切 · 传菜到桌
            </span>
          </div>
          {isVIPActive && (
            <div className="shrink-0 flex items-center gap-1 bg-[var(--ipc-amber-bg)] text-[var(--ipc-amber)] text-[11px] font-semibold px-1 py-0.5 rounded-[3px] border border-[var(--ipc-amber-border)]">
              <Star className="w-3 h-3 text-[var(--ipc-amber)] fill-[var(--ipc-amber)]" />
              <span>VIP优先排单</span>
            </div>
          )}
        </div>

        <div className="pt-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1 min-w-0">
            <div className="w-8 h-8 rounded-[3px] bg-[var(--ipc-amber)] text-white flex items-center justify-center font-black text-xs shrink-0">
              {boundTable ? boundTable.code : <Utensils className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-bold text-xs text-[var(--ipc-text)]">
                  {boundTable ? `就餐桌台: ${boundTable.code} 号桌` : '未选定堂食桌位'}
                </span>
                {boundTable && (
                  <span className="text-[10px] bg-[var(--ipc-amber-bg)] text-[var(--ipc-amber)] px-1 py-0.2 rounded-[3px] font-medium border border-[var(--ipc-amber-border)]">
                    {boundTable.zoneLabel} · {boundTable.guests}人
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--ipc-muted)] mt-0.5 truncate">
                {boundTable
                  ? `服务员: ${boundTable.serverName} · 后厨将精准传菜至此桌`
                  : '请先扫码或选择桌台，以便餐车精准派餐'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTableBindModal}
            className="shrink-0 text-xs bg-[var(--ipc-amber)] hover:opacity-90 text-white font-semibold px-1 py-1.5 rounded-[3px] border border-[var(--ipc-amber)] cursor-pointer active:scale-95 flex items-center gap-1 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{boundTable ? '换桌' : '选桌'}</span>
          </button>
        </div>
      </section>
    );
  }

  // Pickup Mode
  return (
    <section
      className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px]"
      data-purpose="pickup-info"
    >
      <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ipc-border)]">
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-bold text-[var(--ipc-text)]">餐车自提详情</span>
          <span className="text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] border border-[var(--ipc-green-border)] px-1 py-0.5 rounded-[3px] font-medium">
            免排队 · 提货码秒取
          </span>
        </div>
        <div className="shrink-0 flex items-center gap-1 bg-[var(--ipc-green-bg)] text-[var(--ipc-green)] text-[11px] font-semibold px-1 py-0.5 rounded-[3px] border border-[var(--ipc-green-border)]">
          <Clock className="w-3 h-3 text-[var(--ipc-green)]" />
          <span>预计 8-10min 备齐</span>
        </div>
      </div>

      <div className="pt-1.5 flex items-center justify-between text-xs">
        <div className="min-w-0 pr-1">
          <div className="font-bold text-[var(--ipc-text)] truncate">
            自提窗口: {truckName} ({truckLocation})
          </div>
          <p className="text-[11px] text-[var(--ipc-muted)] mt-0.5">
            下单制作完成后将生成 4 位专属提货码，直接到车窗凭码取餐
          </p>
        </div>
        <span className="shrink-0 text-[10px] text-[var(--ipc-green)] bg-[var(--ipc-green-bg)] px-1 py-1.5 rounded-[3px] font-bold border border-[var(--ipc-green-border)]">
          免配送费
        </span>
      </div>
    </section>
  );
};
