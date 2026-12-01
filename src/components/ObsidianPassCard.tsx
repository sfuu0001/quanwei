import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useUiComponent, useUiLayout } from '../context/UiEditorContext';
import { usePointerDragReorder } from '../hooks/usePointerDragReorder';
import { MemberState, TIERS, TierId, deriveTier } from '../types/member';
import { CollapsePanel } from './LoadingPrimitives';

interface ObsidianPassCardProps {
  state: MemberState;
  isRefreshing?: boolean;
  onToggleNotify: () => void;
  onSelectTier: (tierId: TierId) => void;
}

export const ObsidianPassCard: React.FC<ObsidianPassCardProps> = ({
  state,
  isRefreshing = false,
  onToggleNotify,
  onSelectTier,
}) => {
  const { getRootProps, getText } = useUiComponent('obsidianCard');
  const { layout, dragMode, reorderTiers } = useUiLayout();
  const uiRoot = getRootProps();

  const orderedTiers = useMemo(() => {
    const map = new Map(TIERS.map((t) => [t.id, t]));
    return layout.tiersOrder.map((id) => map.get(id)).filter((t): t is (typeof TIERS)[number] => Boolean(t));
  }, [layout.tiersOrder]);

  const { startDrag, getItemProps, justDraggedRef } = usePointerDragReorder<TierId>({
    items: layout.tiersOrder,
    groupKey: 'tiers-canvas',
    enabled: dragMode,
    axis: 'grid',
    onReorder: reorderTiers,
  });

  const [isFlipped, setIsFlipped] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [flipTransform, setFlipTransform] = useState('');
  const [tiltTransform, setTiltTransform] = useState('');
  const [sheenPos, setSheenPos] = useState<{ visible: boolean; x: number; y: number }>({
    visible: false,
    x: 50,
    y: 50,
  });

  const flipLockRef = useRef(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const [displayedPoints, setDisplayedPoints] = useState(state.points);
  const [pointsPopKey, setPointsPopKey] = useState(0);
  const lastPointsRef = useRef(state.points);

  useEffect(() => {
    const start = lastPointsRef.current;
    const target = state.points;
    lastPointsRef.current = target;
    if (start === target) {
      setDisplayedPoints(target);
      return;
    }
    setPointsPopKey((k) => k + 1);

    let rafId = 0;
    const t0 = performance.now();
    const duration = 360;

    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayedPoints(Math.round(start + (target - start) * eased));
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [state.points]);

  const [hasFlippedOnce, setHasFlippedOnce] = useState(false);
  const [tierSweepKey, setTierSweepKey] = useState(0);
  const [identityPopKey, setIdentityPopKey] = useState(0);

  const tier = deriveTier(state.points);
  const prevTierIdRef = useRef<TierId>(tier.id);
  const prevGuestRef = useRef<boolean>(state.isGuest);
  const prevUidRef = useRef<string>(state.uid);

  useEffect(() => {
    const tierChanged = prevTierIdRef.current !== tier.id;
    const authChanged = prevGuestRef.current !== state.isGuest || prevUidRef.current !== state.uid;
    if (tierChanged && !state.isGuest) {
      setTierSweepKey((k) => k + 1);
    }
    if (authChanged || tierChanged) {
      setIdentityPopKey((k) => k + 1);
    }
    prevTierIdRef.current = tier.id;
    prevGuestRef.current = state.isGuest;
    prevUidRef.current = state.uid;
  }, [tier.id, state.isGuest, state.uid]);

  const tierIdx = TIERS.findIndex((t) => t.id === tier.id);
  const nextTier = tierIdx < TIERS.length - 1 ? TIERS[tierIdx + 1] : null;
  const previewTier = state.inspectedTier
    ? TIERS.find((t) => t.id === state.inspectedTier) ?? tier
    : tier;

  const progressText = state.isGuest
    ? '差 1,000 分升 L2'
    : nextTier
      ? `差 ${(nextTier.min - state.points).toLocaleString('en-US')} 分升 ${nextTier.id}`
      : '已达最高等级';

  const progressPct = state.isGuest
    ? 0
    : nextTier
      ? Math.min(100, Math.max(4, Math.round(((state.points - tier.min) / (nextTier.min - tier.min)) * 100)))
      : 100;

  const benefitSummary = state.isGuest
    ? '登录后解锁成长积分与折扣'
    : state.inspectedTier
      ? `${previewTier.id} 权益：${previewTier.perkSummary}`
      : tier.perkSummary;

  const applyCardTilt = (clientX: number, clientY: number) => {
    if (flipLockRef.current || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
    const rx = (0.5 - py) * 5;
    const ry = (px - 0.5) * 6;
    setTiltTransform(`perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`);
    setSheenPos({ visible: true, x: px * 100, y: py * 100 });
  };

  const resetCardTilt = () => {
    setTiltTransform('');
    setSheenPos((prev) => ({ ...prev, visible: false }));
  };

  const handleFlipCard = () => {
    if (flipLockRef.current) return;
    flipLockRef.current = true;
    setHasFlippedOnce(true);
    setFlipTransform('perspective(900px) rotateY(90deg) scale(0.98)');
    setTimeout(() => {
      setIsFlipped((prev) => !prev);
      setFlipTransform('perspective(900px) rotateY(0deg) scale(1)');
      setTimeout(() => {
        setFlipTransform('');
        flipLockRef.current = false;
      }, 160);
    }, 140);
  };

  return (
    <section
      ref={cardRef}
      id="obsidian-card"
      onMouseMove={(e) => applyCardTilt(e.clientX, e.clientY)}
      onMouseLeave={resetCardTilt}
      onTouchMove={(e) => {
        if (e.touches && e.touches[0]) {
          applyCardTilt(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={resetCardTilt}
      {...uiRoot}
      style={{
        ...uiRoot.style,
        transform: flipTransform || tiltTransform || undefined,
      }}
      className="anim-enter relative overflow-hidden bg-obsidian-dark text-light-on-primary rounded-md p-lg obsidian-grid transition-transform duration-150 ease-out"
    >
      <div
        id="card-sheen"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: sheenPos.visible ? 1 : 0,
          background: `radial-gradient(circle at ${sheenPos.x.toFixed(1)}% ${sheenPos.y.toFixed(1)}%, rgba(255,255,255,0.16), transparent 55%)`,
        }}
      />
      {tierSweepKey > 0 && (
        <div
          key={tierSweepKey}
          aria-hidden="true"
          className="anim-sweep-flash pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/20 to-transparent"
        />
      )}

      <div className="flex items-center justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-live-dot anim-dot-live inline-block" />
          <span className="font-body text-mono-xs uppercase text-light-on-primary/80">
            {getText('brandTag', 'OBSIDIAN PASS')}
            {isRefreshing ? ' · SYNCING' : ''}
          </span>
        </div>
        <div className="flex items-center gap-xs">
          <button
            id="btn-flip-card"
            type="button"
            onClick={handleFlipCard}
            className="pressable trans-state min-h-[34px] font-body text-mono-xs px-md py-xs rounded-xs border border-light-on-primary/30 text-light-on-primary/90 hover:text-light-on-primary hover:border-light-on-primary/60 cursor-pointer"
          >
            {isFlipped ? '正面' : '翻面'}
          </button>
          <button
            id="btn-expand-card"
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="pressable trans-state min-h-[34px] font-body text-mono-xs px-md py-xs rounded-xs border border-light-on-primary/30 text-light-on-primary/90 hover:text-light-on-primary hover:border-light-on-primary/60 cursor-pointer"
          >
            {isExpanded ? '收起' : '展开'}
          </button>
        </div>
      </div>

      {/* 会员身份区（收拢至黑曜石卡内） */}
      <div className="flex items-center justify-between gap-md mt-md pb-md border-b border-light-on-primary/15">
        <div className="flex items-center gap-md min-w-0">
          <div
            key={identityPopKey}
            id="avatar-box"
            className={`w-11 h-11 rounded-full bg-card/15 border border-light-on-primary/25 text-light-on-primary flex items-center justify-center font-headline text-headline-sm shrink-0 ${
              identityPopKey > 0 ? 'anim-pop-feedback' : ''
            }`}
          >
            <span id="avatar-initial">{state.isGuest ? '客' : state.nickname.slice(0, 1)}</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-sm">
              <h2
                id="user-nickname"
                className="font-body text-title-md text-light-on-primary truncate"
              >
                {state.isGuest ? '访客' : state.nickname}
              </h2>
              <span
                id="auth-method-pill"
                className="trans-state font-body text-mono-xs px-sm py-xs rounded-full bg-verified-green-bg text-verified-green border border-verified-green-line shrink-0"
              >
                {state.isGuest ? '访客态' : state.authMethod}
              </span>
            </div>
            <div className="flex items-center gap-sm mt-xs">
              <span
                id="user-uid"
                className="font-body text-mono-sm text-light-on-primary/80 tabular-nums"
              >
                {state.isGuest ? 'guest' : state.uid}
              </span>
            </div>
          </div>
        </div>

        {/* 会员通知开关 */}
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <button
            id="toggle-notify"
            type="button"
            role="switch"
            aria-checked={state.notifyOn}
            aria-label="会员实时通知开关"
            onClick={onToggleNotify}
            className="pressable py-1.5 pl-2 flex items-center cursor-pointer"
          >
            <span
              className={`trans-state w-11 h-6 rounded-full p-0.5 flex items-center ${
                state.notifyOn ? 'bg-live-dot' : 'bg-card/20'
              }`}
            >
              <span
                id="notify-knob"
                className={`w-5 h-5 rounded-full bg-card block transition-transform duration-200 ease-[var(--ease-spring)] ${
                  state.notifyOn ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
          <span id="notify-label" className="trans-state font-body text-label-sm text-light-on-primary/80">
            {state.notifyOn ? '提醒开' : '提醒关'}
          </span>
        </div>
      </div>

      {/* 卡面正面 / 背面 */}
      {!isFlipped ? (
        <div id="card-front" className={`mt-md ${hasFlippedOnce ? 'anim-panel-expand' : ''}`}>
          <div className="flex items-baseline justify-between gap-sm">
            <h3
              id="card-tier-title"
              className="trans-state font-headline text-display-lg-mobile text-light-on-primary"
            >
              {state.isGuest ? '访客体验卡' : tier.cardTitle}
            </h3>
            <span
              id="card-vip-badge"
              className="trans-state font-body text-mono-xs px-sm py-xs rounded-full bg-verified-green-bg text-verified-green border border-verified-green-line"
            >
              {state.points >= 1000 && !state.isGuest ? 'VIP' : 'STD'}
            </span>
          </div>
          <div
            id="card-number"
            className="font-body text-mono-md text-light-on-primary/90 tabular-nums mt-sm"
          >
            {getText('cardNumber', 'OB-2026-8001-3420')}
          </div>

          <div className="grid grid-cols-3 gap-sm mt-lg pt-md border-t border-light-on-primary/15">
            <div>
              <div className="font-body text-mono-xs text-light-on-primary/80 uppercase">
                {getText('pointsLabel', '积分')}
              </div>
              {isRefreshing ? (
                <div className="anim-skeleton-dark h-4 w-14 rounded-xs mt-xs" />
              ) : (
                <div
                  key={pointsPopKey}
                  id="card-points"
                  className={`font-body text-mono-md text-light-on-primary tabular-nums mt-xs ${
                    pointsPopKey > 0 ? 'anim-pop-feedback' : ''
                  }`}
                >
                  {displayedPoints.toLocaleString('en-US')}
                </div>
              )}
            </div>
            <div>
              <div className="font-body text-mono-xs text-light-on-primary/80 uppercase">
                {getText('multLabel', '倍率')}
              </div>
              {isRefreshing ? (
                <div className="anim-skeleton-dark h-4 w-10 rounded-xs mt-xs" />
              ) : (
                <div
                  id="card-multiplier"
                  className="trans-state font-body text-mono-md text-light-on-primary tabular-nums mt-xs"
                >
                  {tier.mult}
                </div>
              )}
            </div>
            <div>
              <div className="font-body text-mono-xs text-light-on-primary/80 uppercase">
                {getText('expiryLabel', '有效期')}
              </div>
              <div className="font-body text-mono-md text-light-on-primary tabular-nums mt-xs">
                {getText('expiryValue', '2027.11')}
              </div>
            </div>
          </div>

          {/* 收拢至黑曜石卡内的 L1-L4 等级阶梯 */}
          <CollapsePanel id="tier-window" open={isExpanded}>
            <div className="grid grid-cols-4 gap-xs mt-md pt-md border-t border-light-on-primary/15">
              {orderedTiers.map((t, index) => {
                const isCurrent = !state.isGuest && t.id === tier.id;
                const isUnlocked = !state.isGuest && state.points >= t.min;
                const isInspected = state.inspectedTier === t.id;
                const dnd = getItemProps(t.id);

                let rowClass =
                  'tier-item anim-scale-in pressable-card relative border rounded p-sm flex flex-col items-center text-center gap-xs ';
                if (dragMode) {
                  rowClass += 'cursor-grab active:cursor-grabbing touch-none ';
                } else {
                  rowClass += 'cursor-pointer ';
                }
                if (isCurrent) {
                  rowClass += 'border-live-dot bg-card/15';
                } else if (isInspected) {
                  rowClass += 'border-light-on-primary/60 bg-card/15';
                } else {
                  rowClass += 'border-light-on-primary/15 bg-card/5 hover:border-light-on-primary/35';
                }

                let emblemClass = 'icon-box tier-emblem trans-state w-9 h-9 rounded-full flex items-center justify-center ';
                if (isCurrent) {
                  emblemClass += 'bg-live-dot text-obsidian-dark ring-4 ring-live-dot/20';
                } else if (isUnlocked) {
                  emblemClass += 'bg-live-dot/15 border border-live-dot/35 text-live-dot';
                } else {
                  emblemClass += 'bg-card/10 border border-light-on-primary/20 text-light-on-primary/75';
                }

                const badgeText = isCurrent ? '当前' : isUnlocked ? '已解锁' : '待升级';
                const badgeClass = isCurrent
                  ? 'tier-badge trans-state font-body text-mono-xs px-xs py-xs rounded-full bg-verified-green-bg text-verified-green border border-verified-green-line'
                  : `tier-badge trans-state font-body text-mono-xs px-xs py-xs rounded-full bg-card/10 ${
                      isUnlocked ? 'text-light-on-primary/80' : 'text-light-on-primary/75'
                    }`;

                return (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={isExpanded ? 0 : -1}
                    data-tier={t.id}
                    data-dnd-group={dnd['data-dnd-group']}
                    data-dnd-id={dnd['data-dnd-id']}
                    data-dnd-dragging={dnd['data-dnd-dragging']}
                    data-dnd-drop={dnd['data-dnd-drop']}
                    onPointerDown={(e) => {
                      if (dragMode) startDrag(t.id, e);
                    }}
                    onClick={() => {
                      if (dragMode || justDraggedRef.current) return;
                      onSelectTier(t.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTier(t.id);
                      }
                    }}
                    style={{
                      animationDelay: `${(index + 1) * 20}ms`,
                      ...(dnd.dragStyle ?? {}),
                    }}
                    className={rowClass}
                  >
                    {dragMode && (
                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[12px] text-live-dot/90 absolute top-1 right-1"
                      >
                        drag_indicator
                      </span>
                    )}
                    <div className={emblemClass}>
                      <span
                        className="material-symbols-outlined text-lg"
                        aria-hidden="true"
                        style={{ fontVariationSettings: `"FILL" ${isCurrent || isUnlocked ? 1 : 0}` }}
                      >
                        {t.icon}
                      </span>
                    </div>
                    <span
                      className={`font-body text-label-md whitespace-nowrap ${
                        !isCurrent && !isUnlocked ? 'text-light-on-primary/85' : 'text-light-on-primary'
                      }`}
                    >
                      {t.shortName}
                    </span>
                    <span
                      className={`font-body text-mono-xs tabular-nums ${
                        isCurrent
                          ? 'text-light-on-primary'
                          : isUnlocked
                            ? 'text-light-on-primary/85'
                            : 'text-light-on-primary/80'
                      }`}
                    >
                      {t.discount}
                    </span>
                    <span className={badgeClass}>{badgeText}</span>
                  </div>
                );
              })}

              <div className="col-span-4 bg-card/10 border border-light-on-primary/15 rounded p-sm flex flex-col gap-xs mt-xs">
                <div className="flex items-center justify-between gap-sm">
                  <span
                    key={benefitSummary}
                    id="tier-benefit-summary"
                    className="anim-row-in font-body text-label-sm text-light-on-primary/85"
                  >
                    {benefitSummary}
                  </span>
                  <span
                    id="tier-progress-text"
                    className="font-body text-mono-xs text-light-on-primary tabular-nums shrink-0"
                  >
                    {progressText}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-light-on-primary/15 overflow-hidden">
                  <div
                    id="tier-progress-bar"
                    className="anim-bar-grow h-1.5 rounded-full bg-live-dot transition-[width] duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </CollapsePanel>
        </div>
      ) : (
        <div id="card-back" className="anim-panel-expand mt-md">
          <div className="bg-card/10 border border-light-on-primary/20 rounded p-md flex flex-col gap-sm">
            <div className="flex items-center justify-between">
              <span className="font-body text-mono-xs text-light-on-primary/80 uppercase">
                VERIFICATION
              </span>
              <span className="font-body text-mono-xs text-live-dot">TLS 1.3</span>
            </div>
            <p className="font-body text-body-sm text-light-on-primary/90">
              门店扫码或同桌点餐自动享会员折扣。
            </p>
            <div className="font-body text-mono-sm text-light-on-primary/80 tabular-nums">
              5BB1-0B5D-F8E4-849C
            </div>
          </div>
        </div>
      )}

      {/* 卡面展开详情 */}
      <CollapsePanel id="card-expanded" open={isExpanded}>
        <div className="mt-md pt-md border-t border-light-on-primary/15 flex items-center justify-between text-light-on-primary/85">
          <span className="font-body text-label-sm">
            {getText('footerMatch', '本机指纹已绑定 · 自动识别')}
          </span>
          <span className="font-body text-mono-xs text-live-dot">MATCH</span>
        </div>
      </CollapsePanel>
    </section>
  );
};
