import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useUiComponent, useUiLayout } from '../context/UiEditorContext';
import { usePointerDragReorder } from '../hooks/usePointerDragReorder';
import { AccountKey, MemberState } from '../types/member';
import { AccountRowKey } from '../types/uiEditor';

interface AccountServicesCardProps {
  state: MemberState;
  isRefreshing?: boolean;
  onOpenCoupons: () => void;
  onOpenAccount: (key: AccountKey) => void;
}

export const AccountServicesCard: React.FC<AccountServicesCardProps> = ({
  state,
  isRefreshing = false,
  onOpenCoupons,
  onOpenAccount,
}) => {
  const { getRootProps, getText } = useUiComponent('accountServices');
  const { layout, dragMode, reorderAccountRows } = useUiLayout();

  const availableCoupons = state.isGuest
    ? 0
    : state.coupons.filter((c) => c.status === 'available').length;

  const [couponsPopKey, setCouponsPopKey] = useState(0);
  const prevCouponsRef = useRef(availableCoupons);
  useEffect(() => {
    if (prevCouponsRef.current !== availableCoupons) {
      prevCouponsRef.current = availableCoupons;
      setCouponsPopKey((k) => k + 1);
    }
  }, [availableCoupons]);

  const rowMap = useMemo(() => {
    const entries: Record<
      AccountRowKey,
      {
        key: AccountRowKey;
        icon: string;
        title: string;
        subtitle: string;
        isCoupon?: boolean;
      }
    > = {
      coupons: {
        key: 'coupons',
        icon: 'confirmation_number',
        title: getText('couponsTitle', '优惠券包'),
        subtitle: getText('couponsSub', '堂食 / 专送通用'),
        isCoupon: true,
      },
      finance: {
        key: 'finance',
        icon: 'account_balance_wallet',
        title: getText('financeTitle', '资金对账'),
        subtitle: state.isGuest ? '余额 ¥0.00' : `余额 ¥${state.balance.toFixed(2)}`,
      },
      device: {
        key: 'device',
        icon: 'devices',
        title: getText('deviceTitle', '设备身份'),
        subtitle: `识别码 ${state.deviceCode}`,
      },
      profile: {
        key: 'profile',
        icon: 'badge',
        title: getText('profileTitle', '资料与地址'),
        subtitle: state.isGuest
          ? '0 个地址 · 登录后同步'
          : `${state.addresses.length} 个地址 · 口味偏好`,
      },
      payment: {
        key: 'payment',
        icon: 'credit_card',
        title: getText('paymentTitle', '支付管理'),
        subtitle: `${state.defaultPayment}${state.nopassAuthorized ? '（本机）' : '（需验密）'}`,
      },
      security: {
        key: 'security',
        icon: 'lock',
        title: getText('securityTitle', '隐私安全'),
        subtitle: '密码 · 匿名点单',
      },
      dev: {
        key: 'dev',
        icon: 'terminal',
        title: getText('devTitle', '调试中枢'),
        subtitle: '管理员 · 模拟参数',
      },
    };
    return entries;
  }, [state, getText]);

  const visibleRows = useMemo(
    () =>
      layout.accountOrder
        .filter((k) => !layout.hiddenAccountRows[k])
        .map((k) => rowMap[k]),
    [layout.accountOrder, layout.hiddenAccountRows, rowMap]
  );

  const { startDrag, getItemProps, justDraggedRef } = usePointerDragReorder<AccountRowKey>({
    items: layout.accountOrder,
    groupKey: 'account-canvas',
    enabled: dragMode,
    axis: 'vertical',
    onReorder: reorderAccountRows,
  });

  return (
    <section
      {...getRootProps()}
      className="anim-enter anim-delay-2 bg-card border border-line rounded-md px-md py-xs flex flex-col"
    >
      <div className="py-sm flex items-center justify-between border-b border-line-subtle">
        <span className="font-body text-mono-xs uppercase text-ink-secondary">
          {getText('sectionTitle', '账户与服务')}
        </span>
        <span className="font-body text-mono-xs text-ink-secondary tabular-nums">
          {String(visibleRows.length).padStart(2, '0')}
        </span>
      </div>

      {visibleRows.length === 0 ? (
        <div className="my-sm text-center py-md text-label-sm text-muted bg-surface-subtle rounded border border-dashed border-line">
          当前已隐藏全部服务入口，可在编辑器「布局」中恢复
        </div>
      ) : (
        visibleRows.map((row, idx) => {
          const dnd = getItemProps(row.key);
          const isLast = idx === visibleRows.length - 1;
          return (
            <button
              key={row.key}
              id={row.isCoupon ? 'btn-open-coupons' : undefined}
              type="button"
              data-account={row.isCoupon ? undefined : row.key}
              data-scroll-reveal="row"
              data-dnd-group={dnd['data-dnd-group']}
              data-dnd-id={dnd['data-dnd-id']}
              data-dnd-dragging={dnd['data-dnd-dragging']}
              data-dnd-drop={dnd['data-dnd-drop']}
              style={dnd.dragStyle}
              onPointerDown={(e) => {
                if (dragMode) startDrag(row.key, e);
              }}
              onClick={() => {
                if (dragMode || justDraggedRef.current) return;
                if (row.isCoupon) onOpenCoupons();
                else onOpenAccount(row.key as AccountKey);
              }}
              className={`${row.isCoupon ? '' : 'account-row '}anim-row-in anim-delay-${Math.min(
                idx + 1,
                8
              )} group pressable-row relative -mx-xs px-xs rounded py-sm flex items-center justify-between gap-md text-left hover:text-ink ${
                dragMode ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-pointer'
              } ${!isLast ? 'border-b border-line-subtle' : ''}`}
            >
              <div className="flex items-center gap-md min-w-0">
                {dragMode && (
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[16px] text-verified-green shrink-0"
                  >
                    drag_indicator
                  </span>
                )}
                <div
                  className={`icon-box trans-state group-hover:scale-105 w-8 h-8 rounded flex items-center justify-center shrink-0 ${
                    row.isCoupon
                      ? 'bg-verified-green-bg border border-verified-green-line text-verified-green'
                      : 'bg-surface-subtle text-ink-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {row.icon}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="font-body text-title-sm text-ink">{row.title}</div>
                  {isRefreshing && row.key !== 'dev' && !row.isCoupon ? (
                    <div className="anim-skeleton h-3 w-20 rounded-xs mt-1" />
                  ) : (
                    <div className="font-body text-label-sm text-ink-secondary truncate">
                      {row.subtitle}
                    </div>
                  )}
                </div>
              </div>

              {row.isCoupon ? (
                <div className="flex items-center gap-xs text-ink-secondary shrink-0">
                  {isRefreshing ? (
                    <span
                      className="anim-skeleton h-5 w-14 rounded-full inline-block"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      key={couponsPopKey}
                      id="coupons-pill"
                      className={`trans-state font-body text-mono-xs px-sm py-xs rounded-full bg-verified-green-bg text-verified-green border border-verified-green-line tabular-nums ${
                        couponsPopKey > 0 ? 'anim-pop-feedback' : ''
                      }`}
                    >
                      {availableCoupons} 张可用
                    </span>
                  )}
                  <span
                    className="material-symbols-outlined text-base transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </div>
              ) : (
                <span
                  className="material-symbols-outlined text-base text-ink-secondary transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              )}
            </button>
          );
        })
      )}
    </section>
  );
};
