import React from 'react';
import { useUiComponent, useUiLayout } from '../context/UiEditorContext';
import { usePointerDragReorder } from '../hooks/usePointerDragReorder';
import { FooterButtonKey } from '../types/uiEditor';

interface FooterActionsCardProps {
  isGuest: boolean;
  onSwitchAccount: () => void;
  onAuthAction: () => void;
}

export const FooterActionsCard: React.FC<FooterActionsCardProps> = ({
  isGuest,
  onSwitchAccount,
  onAuthAction,
}) => {
  const { getRootProps, getText } = useUiComponent('footerActions');
  const { layout, dragMode, reorderFooterButtons } = useUiLayout();

  const { startDrag, getItemProps, justDraggedRef } = usePointerDragReorder<FooterButtonKey>({
    items: layout.footerOrder,
    groupKey: 'footer-canvas',
    enabled: dragMode,
    axis: 'horizontal',
    onReorder: reorderFooterButtons,
  });

  return (
    <section
      {...getRootProps()}
      className="anim-enter anim-delay-3 grid grid-cols-2 gap-sm pt-xs lg:pt-0 rounded"
    >
      {layout.footerOrder.map((btnKey) => {
        const dnd = getItemProps(btnKey);
        const isSwitch = btnKey === 'switch';

        return (
          <button
            key={btnKey}
            id={isSwitch ? 'btn-switch-account' : 'btn-auth-action'}
            type="button"
            data-dnd-group={dnd['data-dnd-group']}
            data-dnd-id={dnd['data-dnd-id']}
            data-dnd-dragging={dnd['data-dnd-dragging']}
            data-dnd-drop={dnd['data-dnd-drop']}
            style={dnd.dragStyle}
            onPointerDown={(e) => {
              if (dragMode) startDrag(btnKey, e);
            }}
            onClick={() => {
              if (dragMode || justDraggedRef.current) return;
              if (isSwitch) onSwitchAccount();
              else onAuthAction();
            }}
            className={`pressable trans-state relative rounded py-md px-md text-title-sm font-semibold inline-flex items-center justify-center gap-xs ${
              dragMode ? 'cursor-grab active:cursor-grabbing touch-none ring-1 ring-dashed ring-live-dot/60' : 'cursor-pointer'
            } ${
              isSwitch
                ? 'bg-card border border-line hover:border-obsidian-dark text-ink'
                : isGuest
                  ? 'bg-verified-green text-light-on-secondary'
                  : 'bg-error-toast text-light-on-error'
            }`}
          >
            {dragMode && (
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[14px] opacity-75 shrink-0"
              >
                drag_indicator
              </span>
            )}
            <span
              id={isSwitch ? undefined : 'auth-action-icon'}
              className="material-symbols-outlined text-base"
              aria-hidden="true"
            >
              {isSwitch ? 'switch_account' : isGuest ? 'login' : 'logout'}
            </span>
            <span id={isSwitch ? undefined : 'auth-action-label'}>
              {isSwitch
                ? getText('switchLabel', '切换账号')
                : isGuest
                  ? getText('loginLabel', '立即登录')
                  : getText('logoutLabel', '退出登录')}
            </span>
          </button>
        );
      })}
    </section>
  );
};
