import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useUiComponent, useUiLayout } from '../context/UiEditorContext';
import { usePointerDragReorder } from '../hooks/usePointerDragReorder';
import {
  MemberState,
  PERK_COPY,
  PerkKey,
  deriveTier,
  getActionDelayMs,
  waitDelay,
} from '../types/member';
import { CollapsePanel, SpinnerIcon } from './LoadingPrimitives';

interface VipPerksCardProps {
  state: MemberState;
  isRefreshing?: boolean;
  selectedPerk: PerkKey | null;
  onSelectPerk: (perk: PerkKey) => void;
  onClosePerk: () => void;
  onClaimGift: () => void;
  onTogglePrioritySupport: () => void;
  onCallSupport: () => void;
  onRequireAuth?: () => void;
}

const PERK_ITEMS: Array<{
  key: PerkKey;
  icon: string;
  label: string;
  sub: (state: MemberState) => string;
  iconClass?: string;
  subClass?: string;
  fill?: boolean;
}> = [
  {
    key: 'radar',
    icon: 'radar',
    label: '雷达',
    sub: () => '排位 +30%',
  },
  {
    key: 'delivery',
    icon: 'local_shipping',
    label: '专送',
    sub: () => '满 ¥30 免',
  },
  {
    key: 'support',
    icon: 'support_agent',
    label: '客服',
    sub: () => '15s 接入',
  },
  {
    key: 'gift',
    icon: 'redeem',
    label: '礼遇',
    sub: (s) => (s.giftClaimed ? '已领取' : '领 +100'),
    iconClass: 'text-amber-badge',
    subClass: 'text-verified-green',
    fill: true,
  },
];

export const VipPerksCard: React.FC<VipPerksCardProps> = ({
  state,
  isRefreshing = false,
  selectedPerk,
  onSelectPerk,
  onClosePerk,
  onClaimGift,
  onTogglePrioritySupport,
  onCallSupport,
  onRequireAuth,
}) => {
  const { getRootProps, getText } = useUiComponent('vipPerks');
  const { layout, dragMode, reorderPerks } = useUiLayout();
  const [supportCalled, setSupportCalled] = useState(false);
  const [claimingGift, setClaimingGift] = useState(false);
  const [callingSupport, setCallingSupport] = useState(false);
  const [lastPerk, setLastPerk] = useState<PerkKey>('radar');
  const mountedRef = useRef(true);
  const tier = deriveTier(state.points);

  const visiblePerks = useMemo(() => {
    const map = new Map(PERK_ITEMS.map((item) => [item.key, item]));
    return layout.perksOrder
      .filter((k) => !layout.hiddenPerks[k])
      .map((k) => map.get(k))
      .filter((item): item is (typeof PERK_ITEMS)[number] => Boolean(item));
  }, [layout.perksOrder, layout.hiddenPerks]);

  const { startDrag, getItemProps, justDraggedRef } = usePointerDragReorder<PerkKey>({
    items: layout.perksOrder,
    groupKey: 'perks-canvas',
    enabled: dragMode,
    axis: 'grid',
    onReorder: reorderPerks,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (selectedPerk) setLastPerk(selectedPerk);
    setSupportCalled(false);
  }, [selectedPerk]);

  const handleGiftClick = async () => {
    if (state.isGuest) {
      onRequireAuth?.();
      return;
    }
    if (claimingGift || state.giftClaimed) return;
    setClaimingGift(true);
    await waitDelay(getActionDelayMs(state.devLatency, 320));
    if (!mountedRef.current) return;
    setClaimingGift(false);
    onClaimGift();
  };

  const handleSupportCallClick = async () => {
    if (state.isGuest) {
      onRequireAuth?.();
      return;
    }
    if (callingSupport) return;
    setCallingSupport(true);
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (!mountedRef.current) return;
    setCallingSupport(false);
    setSupportCalled(true);
    onCallSupport();
  };

  const vipTag = state.isGuest
    ? '需登录'
    : state.points >= 1000
      ? `${tier.id} 已激活`
      : 'L1 基础';

  return (
    <section
      {...getRootProps()}
      className="anim-enter anim-delay-1 bg-card border border-line rounded-md p-md flex flex-col gap-sm"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-body text-title-md text-ink">{getText('title', 'VIP 权益')}</h3>
        <span
          id="vip-status-tag"
          className="trans-state font-body text-mono-xs text-verified-green inline-flex items-center gap-1"
        >
          {isRefreshing ? (
            <>
              <SpinnerIcon className="text-[12px]" />
              <span>校验中</span>
            </>
          ) : (
            vipTag
          )}
        </span>
      </div>

      {visiblePerks.length === 0 ? (
        <div className="text-center py-sm text-label-sm text-muted bg-surface-subtle rounded border border-dashed border-line">
          当前已隐藏全部权益卡片，可在编辑器「布局」中恢复
        </div>
      ) : (
        <div
          className={`grid gap-xs ${
            visiblePerks.length === 1
              ? 'grid-cols-1'
              : visiblePerks.length === 2
                ? 'grid-cols-2'
                : visiblePerks.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-4'
          }`}
        >
          {visiblePerks.map((item, idx) => {
            const isActive = selectedPerk === item.key;
            const dnd = getItemProps(item.key);
            return (
              <button
                key={item.key}
                type="button"
                data-dnd-group={dnd['data-dnd-group']}
                data-dnd-id={dnd['data-dnd-id']}
                data-dnd-dragging={dnd['data-dnd-dragging']}
                data-dnd-drop={dnd['data-dnd-drop']}
                onPointerDown={(e) => {
                  if (dragMode) startDrag(item.key, e);
                }}
                onClick={() => {
                  if (dragMode || justDraggedRef.current) return;
                  onSelectPerk(item.key);
                }}
                style={{
                  animationDelay: `${(idx + 1) * 20}ms`,
                  ...(dnd.dragStyle ?? {}),
                }}
                className={`perk-btn group anim-scale-in pressable-card relative border rounded p-sm flex flex-col items-center gap-xs ${
                  dragMode ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-pointer'
                } ${
                  isActive
                    ? 'border-obsidian-dark bg-surface-subtle'
                    : 'border-line hover:border-obsidian-dark bg-card'
                }`}
              >
                {dragMode && (
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[12px] text-verified-green absolute top-1 right-1"
                  >
                    drag_indicator
                  </span>
                )}
                <div
                  className={`icon-box trans-state group-hover:scale-110 w-8 h-8 rounded-full bg-surface-subtle flex items-center justify-center ${
                    item.iconClass ?? 'text-ink'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-base"
                    aria-hidden="true"
                    style={item.fill ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  >
                    {item.icon}
                  </span>
                </div>
                <span className="font-body text-label-md text-ink">
                  {getText(`${item.key}Label`, item.label)}
                </span>
                <span
                  id={item.key === 'gift' ? 'gift-badge-sub' : undefined}
                  key={item.key === 'gift' ? (state.giftClaimed ? 'claimed' : 'unclaimed') : undefined}
                  className={`trans-state font-body text-label-sm ${item.subClass ?? 'text-ink-secondary'} ${
                    item.key === 'gift' && state.giftClaimed ? 'anim-pop-feedback' : ''
                  }`}
                >
                  {item.sub(state)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <CollapsePanel id="perk-detail-panel" open={selectedPerk !== null}>
        <div
          key={lastPerk}
          className="anim-panel-expand bg-surface-subtle border border-line rounded p-md flex flex-col gap-sm"
        >
          <div className="flex items-center justify-between">
            <span id="perk-detail-title" className="font-body text-title-sm text-ink">
              {PERK_COPY[lastPerk].title}
            </span>
            <button
              id="btn-close-perk"
              type="button"
              aria-label="收起权益详情"
              onClick={onClosePerk}
              className="pressable w-9 h-9 -mr-1.5 rounded inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-line/60 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                close
              </span>
            </button>
          </div>
          <p id="perk-detail-desc" className="font-body text-body-sm text-ink-secondary">
            {PERK_COPY[lastPerk].desc}
          </p>
          <div id="perk-detail-actions" className="flex items-center justify-between gap-sm pt-xs">
            {lastPerk === 'gift' && (
              <button
                type="button"
                disabled={!state.isGuest && (state.giftClaimed || claimingGift)}
                onClick={handleGiftClick}
                className="pressable trans-state min-h-[38px] bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-60 text-light-on-primary rounded px-md py-xs text-label-lg inline-flex items-center gap-xs cursor-pointer"
              >
                {claimingGift && <SpinnerIcon className="text-xs" />}
                <span>
                  {state.isGuest
                    ? '登录后领取 +100 分'
                    : claimingGift
                      ? '领取中...'
                      : state.giftClaimed
                        ? '已领取'
                        : '领取 +100 分'}
                </span>
              </button>
            )}
            {lastPerk === 'support' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (state.isGuest) {
                      onRequireAuth?.();
                      return;
                    }
                    onTogglePrioritySupport();
                  }}
                  className="pressable trans-state min-h-[38px] border border-line hover:border-obsidian-dark bg-card text-ink rounded px-md py-xs text-label-lg cursor-pointer"
                >
                  {state.isGuest ? '登录后配置' : state.prioritySupportOn ? '优先接线：开' : '优先接线：关'}
                </button>
                <button
                  type="button"
                  disabled={callingSupport}
                  onClick={handleSupportCallClick}
                  className="pressable trans-state min-h-[38px] bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded px-md py-xs text-label-lg inline-flex items-center gap-xs cursor-pointer"
                >
                  {callingSupport && <SpinnerIcon className="text-xs" />}
                  <span>
                    {state.isGuest
                      ? '登录联系专席'
                      : callingSupport
                        ? '接通专席中...'
                        : supportCalled
                          ? '再次呼叫客服'
                          : '呼叫客服'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </CollapsePanel>
    </section>
  );
};
