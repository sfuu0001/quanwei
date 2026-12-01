import React, { createContext, useContext } from 'react';
import type { PerkKey, TierId } from '../types/member';
import {
  AccountRowKey,
  COMPONENT_META_MAP,
  ComponentStyleOverride,
  DEFAULT_UI_LAYOUT,
  EditableComponentId,
  FooterButtonKey,
  UiEditorConfig,
  UiLayoutConfig,
  createDefaultUiEditorConfig,
  getComponentInlineStyle,
} from '../types/uiEditor';

interface UiEditorContextValue {
  config: UiEditorConfig;
  editorOpen: boolean;
  inspectMode: boolean;
  layoutDragMode: boolean;
  selectedId: EditableComponentId;
  showComponentOutline?: boolean;
  onUpdateLayout?: (patch: Partial<UiLayoutConfig>) => void;
  onShowToast?: (msg: string, type?: 'ok' | 'err') => void;
}

const UiEditorContext = createContext<UiEditorContextValue>({
  config: createDefaultUiEditorConfig(),
  editorOpen: false,
  inspectMode: false,
  layoutDragMode: false,
  selectedId: 'obsidianCard',
  showComponentOutline: false,
});

export const UiEditorProvider = UiEditorContext.Provider;

export function useUiLayout() {
  const { config, editorOpen, layoutDragMode, onUpdateLayout, onShowToast } =
    useContext(UiEditorContext);
  const layout = config.layout ?? DEFAULT_UI_LAYOUT;
  const dragMode = Boolean(editorOpen && layoutDragMode);

  const reorderTiers = (tiersOrder: TierId[]) => {
    onUpdateLayout?.({ tiersOrder });
    onShowToast?.('已调整等级阶梯顺序');
  };

  const reorderPerks = (perksOrder: PerkKey[]) => {
    onUpdateLayout?.({ perksOrder });
    onShowToast?.('已调整 VIP 权益顺序');
  };

  const reorderAccountRows = (accountOrder: AccountRowKey[]) => {
    onUpdateLayout?.({ accountOrder });
    onShowToast?.('已调整服务入口顺序');
  };

  const reorderFooterButtons = (footerOrder: FooterButtonKey[]) => {
    onUpdateLayout?.({ footerOrder });
    onShowToast?.('已交换底部按钮位置');
  };

  return {
    layout,
    dragMode,
    reorderTiers,
    reorderPerks,
    reorderAccountRows,
    reorderFooterButtons,
  };
}

export function useUiComponent(id: EditableComponentId) {
  const { config, editorOpen, selectedId, showComponentOutline } = useContext(UiEditorContext);
  const meta = COMPONENT_META_MAP[id];
  const override: ComponentStyleOverride | undefined = config.components[id];
  const isSelected = Boolean(editorOpen && showComponentOutline && selectedId === id);

  const getText = (key: string, fallback: string): string => {
    const val = override?.textOverrides?.[key];
    return val !== undefined && val !== '' ? val : fallback;
  };

  const getRootProps = (options?: {
    applyContainerBox?: boolean;
    extraStyle?: React.CSSProperties;
  }): {
    'data-ui-id': EditableComponentId;
    'data-ui-selected'?: 'true';
    style?: React.CSSProperties;
  } => {
    const baseStyle = getComponentInlineStyle(
      override,
      meta,
      options?.applyContainerBox ?? true
    );
    const mergedStyle = options?.extraStyle
      ? { ...baseStyle, ...options.extraStyle }
      : baseStyle;

    return {
      'data-ui-id': id,
      'data-ui-selected': isSelected ? 'true' : undefined,
      style: Object.keys(mergedStyle).length > 0 ? mergedStyle : undefined,
    };
  };

  return {
    meta,
    override,
    isSelected,
    getText,
    getRootProps,
  };
}
