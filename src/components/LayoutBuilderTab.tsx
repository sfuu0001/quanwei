import React, { useState } from 'react';
import { usePointerDragReorder } from '../hooks/usePointerDragReorder';
import { PerkKey, TIERS, TierId } from '../types/member';
import {
  AccountRowKey,
  FooterButtonKey,
  PAGE_MODULE_META,
  PageModuleId,
  UiLayoutConfig,
  isLayoutCustomized,
} from '../types/uiEditor';

interface LayoutBuilderTabProps {
  layout: UiLayoutConfig;
  layoutDragMode: boolean;
  onToggleCanvasDrag: () => void;
  onUpdateLayout: (patch: Partial<UiLayoutConfig>) => void;
  onResetLayout: () => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

type SubGroupTab = 'perks' | 'account' | 'tiers' | 'footer';

const PERK_LABELS: Record<PerkKey, { name: string; icon: string }> = {
  radar: { name: '雷达优先排位', icon: 'radar' },
  delivery: { name: '专送免邮', icon: 'local_shipping' },
  support: { name: '1v1 客服', icon: 'support_agent' },
  gift: { name: '本月礼遇', icon: 'redeem' },
};

const ACCOUNT_LABELS: Record<AccountRowKey, { name: string; icon: string }> = {
  coupons: { name: '优惠券包', icon: 'confirmation_number' },
  finance: { name: '资金对账', icon: 'account_balance_wallet' },
  device: { name: '设备身份', icon: 'devices' },
  profile: { name: '资料与地址', icon: 'badge' },
  payment: { name: '支付管理', icon: 'credit_card' },
  security: { name: '隐私安全', icon: 'lock' },
  dev: { name: '调试中枢', icon: 'terminal' },
};

const FOOTER_LABELS: Record<FooterButtonKey, { name: string; icon: string }> = {
  switch: { name: '切换账号按钮', icon: 'switch_account' },
  auth: { name: '登录 / 退出按钮', icon: 'login' },
};

function moveByStep<T extends string>(list: readonly T[], id: T, dir: -1 | 1): T[] {
  const idx = list.indexOf(id);
  const nextIdx = idx + dir;
  if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return [...list];
  const copy = [...list];
  [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
  return copy;
}

export const LayoutBuilderTab: React.FC<LayoutBuilderTabProps> = ({
  layout,
  layoutDragMode,
  onToggleCanvasDrag,
  onUpdateLayout,
  onResetLayout,
  onShowToast,
}) => {
  const [subGroup, setSubGroup] = useState<SubGroupTab>('perks');
  const customized = isLayoutCustomized(layout);

  const pageDnd = usePointerDragReorder<PageModuleId>({
    items: layout.pageOrder,
    groupKey: 'editor-page-list',
    enabled: true,
    axis: 'vertical',
    onReorder: (pageOrder) => {
      onUpdateLayout({ pageOrder });
      onShowToast('已更新主模块顺序');
    },
  });

  const perksDnd = usePointerDragReorder<PerkKey>({
    items: layout.perksOrder,
    groupKey: 'editor-perks-list',
    enabled: subGroup === 'perks',
    axis: 'vertical',
    onReorder: (perksOrder) => {
      onUpdateLayout({ perksOrder });
      onShowToast('已更新权益排列顺序');
    },
  });

  const accountDnd = usePointerDragReorder<AccountRowKey>({
    items: layout.accountOrder,
    groupKey: 'editor-account-list',
    enabled: subGroup === 'account',
    axis: 'vertical',
    onReorder: (accountOrder) => {
      onUpdateLayout({ accountOrder });
      onShowToast('已更新服务列表顺序');
    },
  });

  const tiersDnd = usePointerDragReorder<TierId>({
    items: layout.tiersOrder,
    groupKey: 'editor-tiers-list',
    enabled: subGroup === 'tiers',
    axis: 'vertical',
    onReorder: (tiersOrder) => {
      onUpdateLayout({ tiersOrder });
      onShowToast('已更新等级阶梯顺序');
    },
  });

  const footerDnd = usePointerDragReorder<FooterButtonKey>({
    items: layout.footerOrder,
    groupKey: 'editor-footer-list',
    enabled: subGroup === 'footer',
    axis: 'vertical',
    onReorder: (footerOrder) => {
      onUpdateLayout({ footerOrder });
      onShowToast('已交换底部按钮位置');
    },
  });

  return (
    <div className="flex flex-col gap-sm">
      {/* Direct Canvas Drag Toggle Banner */}
      <div className="bg-obsidian-dark text-light-on-primary rounded-sm px-sm py-2 flex items-center justify-between gap-sm">
        <div className="flex items-center gap-sm min-w-0">
          <span className="icon-box w-8 h-8 rounded-xs bg-card/10 border border-live-dot/40 text-live-dot inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              drag_pan
            </span>
          </span>
          <div className="min-w-0">
            <div className="text-title-sm font-semibold">画布实时拖拽模式</div>
            <div className="text-[10.5px] text-light-on-primary/70 truncate">
              开启后可直接拖动页面卡片、权益、服务行与按钮换位
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCanvasDrag}
          className={`pressable shrink-0 px-sm py-1 rounded-full text-label-sm font-semibold cursor-pointer ${
            layoutDragMode
              ? 'bg-live-dot text-obsidian-dark shadow-[0_0_12px_rgba(18,163,95,0.45)]'
              : 'bg-card/15 hover:bg-card/25 text-light-on-primary'
          }`}
        >
          {layoutDragMode ? '拖拽中' : '开启直拖'}
        </button>
      </div>

      {/* Main Page Modular Blocks */}
      <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs shadow-2xs">
        <div className="flex items-center justify-between gap-xs">
          <span className="text-label-md text-ink font-semibold">
            主页面四大模块（长按拖拽调序）
          </span>
          {customized && (
            <button
              type="button"
              onClick={onResetLayout}
              className="text-label-sm text-error-toast hover:underline cursor-pointer shrink-0"
            >
              重置默认布局
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1">
          {layout.pageOrder.map((id, idx) => {
            const meta = PAGE_MODULE_META.find((m) => m.id === id)!;
            const dnd = pageDnd.getItemProps(id);
            const isHidden = Boolean(layout.hiddenModules[id]);
            const col = layout.moduleColumns[id];

            return (
              <div
                key={id}
                data-dnd-group={dnd['data-dnd-group']}
                data-dnd-id={dnd['data-dnd-id']}
                data-dnd-dragging={dnd['data-dnd-dragging']}
                data-dnd-drop={dnd['data-dnd-drop']}
                style={dnd.dragStyle}
                className={`relative rounded-xs border px-xs py-1.5 flex items-center justify-between gap-xs select-none ${
                  isHidden
                    ? 'bg-black/[0.03] border-dashed border-black/15 opacity-70'
                    : 'bg-white border-black/[0.08]'
                }`}
              >
                <div
                  onPointerDown={(e) => pageDnd.startDrag(id, e)}
                  className="flex items-center gap-xs min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                >
                  <span
                    className="material-symbols-outlined text-[15px] text-muted shrink-0"
                    aria-hidden="true"
                  >
                    drag_indicator
                  </span>
                  <span
                    className="material-symbols-outlined text-[15px] text-verified-green shrink-0"
                    aria-hidden="true"
                  >
                    {meta.icon}
                  </span>
                  <span className="text-label-sm text-ink font-semibold truncate">{meta.name}</span>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    title="切换桌面宽屏所在列"
                    onClick={() =>
                      onUpdateLayout({
                        moduleColumns: {
                          ...layout.moduleColumns,
                          [id]: col === 'left' ? 'right' : 'left',
                        },
                      })
                    }
                    className="pressable px-1.5 py-0.5 rounded-xs border border-black/10 bg-surface-subtle hover:border-obsidian-dark text-[10px] font-mono text-ink-secondary cursor-pointer"
                  >
                    {col === 'left' ? '左栏' : '右栏'}
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label={`上移${meta.shortName}`}
                    onClick={() =>
                      onUpdateLayout({ pageOrder: moveByStep(layout.pageOrder, id, -1) })
                    }
                    className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      arrow_upward
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={idx === layout.pageOrder.length - 1}
                    aria-label={`下移${meta.shortName}`}
                    onClick={() =>
                      onUpdateLayout({ pageOrder: moveByStep(layout.pageOrder, id, 1) })
                    }
                    className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      arrow_downward
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={isHidden ? `显示${meta.shortName}` : `隐藏${meta.shortName}`}
                    onClick={() =>
                      onUpdateLayout({
                        hiddenModules: {
                          ...layout.hiddenModules,
                          [id]: !isHidden,
                        },
                      })
                    }
                    className={`pressable w-6 h-6 rounded-xs inline-flex items-center justify-center cursor-pointer ${
                      isHidden
                        ? 'text-amber-badge bg-amber-badge/10'
                        : 'text-ink-secondary hover:bg-black/[0.06]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {isHidden ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-modules Internal Reordering */}
      <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs shadow-2xs">
        <div className="flex items-center justify-between gap-xs">
          <span className="text-label-md text-ink font-semibold">卡片子模块内部排序</span>
          <span className="text-[10px] text-muted">拖拽或点击箭头换位</span>
        </div>

        <div className="grid grid-cols-4 gap-1 bg-black/[0.04] p-0.5 rounded-xs">
          {(
            [
              { key: 'perks', label: 'VIP权益' },
              { key: 'account', label: '服务列表' },
              { key: 'tiers', label: '等级阶梯' },
              { key: 'footer', label: '底部按钮' },
            ] as Array<{ key: SubGroupTab; label: string }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubGroup(t.key)}
              className={`py-1 rounded-xs text-[10.5px] cursor-pointer transition-colors ${
                subGroup === t.key
                  ? 'bg-white text-ink font-semibold shadow-2xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* SubGroup 1: VIP Perks */}
        {subGroup === 'perks' && (
          <div className="flex flex-col gap-1 pt-0.5">
            {layout.perksOrder.map((k, idx) => {
              const info = PERK_LABELS[k];
              const dnd = perksDnd.getItemProps(k);
              const hidden = Boolean(layout.hiddenPerks[k]);
              return (
                <div
                  key={k}
                  data-dnd-group={dnd['data-dnd-group']}
                  data-dnd-id={dnd['data-dnd-id']}
                  data-dnd-dragging={dnd['data-dnd-dragging']}
                  data-dnd-drop={dnd['data-dnd-drop']}
                  style={dnd.dragStyle}
                  className={`relative rounded-xs border px-xs py-1 flex items-center justify-between gap-xs bg-white border-black/[0.08] ${
                    hidden ? 'opacity-65 border-dashed' : ''
                  }`}
                >
                  <div
                    onPointerDown={(e) => perksDnd.startDrag(k, e)}
                    className="flex items-center gap-xs min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                  >
                    <span className="material-symbols-outlined text-[14px] text-muted" aria-hidden="true">
                      drag_indicator
                    </span>
                    <span className="material-symbols-outlined text-[14px] text-verified-green" aria-hidden="true">
                      {info.icon}
                    </span>
                    <span className="text-label-sm text-ink truncate">{info.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`前移${info.name}`}
                      onClick={() =>
                        onUpdateLayout({ perksOrder: moveByStep(layout.perksOrder, k, -1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_upward
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === layout.perksOrder.length - 1}
                      aria-label={`后移${info.name}`}
                      onClick={() =>
                        onUpdateLayout({ perksOrder: moveByStep(layout.perksOrder, k, 1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_downward
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={hidden ? `显示${info.name}` : `隐藏${info.name}`}
                      onClick={() =>
                        onUpdateLayout({
                          hiddenPerks: { ...layout.hiddenPerks, [k]: !hidden },
                        })
                      }
                      className={`pressable w-6 h-6 rounded-xs inline-flex items-center justify-center cursor-pointer ${
                        hidden ? 'text-amber-badge' : 'text-ink-secondary hover:bg-black/[0.06]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {hidden ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SubGroup 2: Account Rows */}
        {subGroup === 'account' && (
          <div className="flex flex-col gap-1 pt-0.5">
            {layout.accountOrder.map((k, idx) => {
              const info = ACCOUNT_LABELS[k];
              const dnd = accountDnd.getItemProps(k);
              const hidden = Boolean(layout.hiddenAccountRows[k]);
              return (
                <div
                  key={k}
                  data-dnd-group={dnd['data-dnd-group']}
                  data-dnd-id={dnd['data-dnd-id']}
                  data-dnd-dragging={dnd['data-dnd-dragging']}
                  data-dnd-drop={dnd['data-dnd-drop']}
                  style={dnd.dragStyle}
                  className={`relative rounded-xs border px-xs py-1 flex items-center justify-between gap-xs bg-white border-black/[0.08] ${
                    hidden ? 'opacity-65 border-dashed' : ''
                  }`}
                >
                  <div
                    onPointerDown={(e) => accountDnd.startDrag(k, e)}
                    className="flex items-center gap-xs min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                  >
                    <span className="material-symbols-outlined text-[14px] text-muted" aria-hidden="true">
                      drag_indicator
                    </span>
                    <span className="material-symbols-outlined text-[14px] text-verified-green" aria-hidden="true">
                      {info.icon}
                    </span>
                    <span className="text-label-sm text-ink truncate">{info.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`上移${info.name}`}
                      onClick={() =>
                        onUpdateLayout({ accountOrder: moveByStep(layout.accountOrder, k, -1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_upward
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === layout.accountOrder.length - 1}
                      aria-label={`下移${info.name}`}
                      onClick={() =>
                        onUpdateLayout({ accountOrder: moveByStep(layout.accountOrder, k, 1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_downward
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={hidden ? `显示${info.name}` : `隐藏${info.name}`}
                      onClick={() =>
                        onUpdateLayout({
                          hiddenAccountRows: { ...layout.hiddenAccountRows, [k]: !hidden },
                        })
                      }
                      className={`pressable w-6 h-6 rounded-xs inline-flex items-center justify-center cursor-pointer ${
                        hidden ? 'text-amber-badge' : 'text-ink-secondary hover:bg-black/[0.06]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {hidden ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SubGroup 3: Tiers */}
        {subGroup === 'tiers' && (
          <div className="flex flex-col gap-1 pt-0.5">
            {layout.tiersOrder.map((tId, idx) => {
              const t = TIERS.find((item) => item.id === tId)!;
              const dnd = tiersDnd.getItemProps(tId);
              return (
                <div
                  key={tId}
                  data-dnd-group={dnd['data-dnd-group']}
                  data-dnd-id={dnd['data-dnd-id']}
                  data-dnd-dragging={dnd['data-dnd-dragging']}
                  data-dnd-drop={dnd['data-dnd-drop']}
                  style={dnd.dragStyle}
                  className="relative rounded-xs border px-xs py-1 flex items-center justify-between gap-xs bg-white border-black/[0.08]"
                >
                  <div
                    onPointerDown={(e) => tiersDnd.startDrag(tId, e)}
                    className="flex items-center gap-xs min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                  >
                    <span className="material-symbols-outlined text-[14px] text-muted" aria-hidden="true">
                      drag_indicator
                    </span>
                    <span className="material-symbols-outlined text-[14px] text-verified-green" aria-hidden="true">
                      {t.icon}
                    </span>
                    <span className="text-label-sm text-ink truncate">
                      {t.name} ({t.discount})
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`前移${t.shortName}`}
                      onClick={() =>
                        onUpdateLayout({ tiersOrder: moveByStep(layout.tiersOrder, tId, -1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_upward
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === layout.tiersOrder.length - 1}
                      aria-label={`后移${t.shortName}`}
                      onClick={() =>
                        onUpdateLayout({ tiersOrder: moveByStep(layout.tiersOrder, tId, 1) })
                      }
                      className="pressable w-6 h-6 rounded-xs hover:bg-black/[0.06] disabled:opacity-25 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        arrow_downward
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SubGroup 4: Footer Buttons */}
        {subGroup === 'footer' && (
          <div className="flex flex-col gap-1 pt-0.5">
            {layout.footerOrder.map((fKey, idx) => {
              const info = FOOTER_LABELS[fKey];
              const dnd = footerDnd.getItemProps(fKey);
              return (
                <div
                  key={fKey}
                  data-dnd-group={dnd['data-dnd-group']}
                  data-dnd-id={dnd['data-dnd-id']}
                  data-dnd-dragging={dnd['data-dnd-dragging']}
                  data-dnd-drop={dnd['data-dnd-drop']}
                  style={dnd.dragStyle}
                  className="relative rounded-xs border px-xs py-1 flex items-center justify-between gap-xs bg-white border-black/[0.08]"
                >
                  <div
                    onPointerDown={(e) => footerDnd.startDrag(fKey, e)}
                    className="flex items-center gap-xs min-w-0 flex-1 touch-none cursor-grab active:cursor-grabbing"
                  >
                    <span className="material-symbols-outlined text-[14px] text-muted" aria-hidden="true">
                      drag_indicator
                    </span>
                    <span className="material-symbols-outlined text-[14px] text-verified-green" aria-hidden="true">
                      {info.icon}
                    </span>
                    <span className="text-label-sm text-ink truncate">
                      {idx === 0 ? '左侧：' : '右侧：'}
                      {info.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayout({
                        footerOrder: [...layout.footerOrder].reverse() as FooterButtonKey[],
                      })
                    }
                    className="pressable px-xs py-0.5 rounded-xs border border-black/10 bg-surface-subtle hover:border-obsidian-dark text-[10px] text-ink cursor-pointer"
                  >
                    左右互换
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
