import React, { useMemo, useState } from 'react';
import {
  COMPONENT_META,
  COMPONENT_META_MAP,
  ComponentStyleOverride,
  DEFAULT_GLOBAL_UI,
  DEFAULT_UI_LAYOUT,
  EditableComponentId,
  EditorInteractionMode,
  ElementStyleOverride,
  FONT_PRESETS,
  FontWeightChoice,
  GlobalUiConfig,
  ICON_STYLE_OPTIONS,
  IconStyle,
  THEME_PRESETS,
  UiEditorConfig,
  UiLayoutConfig,
  createDefaultUiEditorConfig,
  cssColorToHex,
  isLayoutCustomized,
  normalizeUiLayout,
  synthesizeCssPreview,
} from '../types/uiEditor';
import { LayoutBuilderTab } from './LayoutBuilderTab';

export type EditorTab = 'element' | 'component' | 'layout' | 'theme' | 'css';

export interface SelectedElementSnapshot {
  selector: string;
  componentId: EditableComponentId | null;
  tagLabel: string;
  canEditText: boolean;
  canSelectParent: boolean;
  initialText: string;
  computedBg: string;
  computedText: string;
  computedBorder: string;
  computedFontSizePx: number;
  computedRadiusPx: number;
  computedPaddingPx: number;
}

interface WysiwygEditorPanelProps {
  open: boolean;
  dockExpanded: boolean;
  panelCollapsedToBar: boolean;
  activeTab: EditorTab;
  inspectMode: boolean;
  layoutDragMode: boolean;
  selectedId: EditableComponentId;
  selectedElement: SelectedElementSnapshot | null;
  config: UiEditorConfig;
  activeSubpageKindLabel: string | null;
  onChangeTab: (tab: EditorTab) => void;
  onToggleExpandDock: () => void;
  onToggleCollapseToBar: (collapsed: boolean) => void;
  onClose: () => void;
  onSetInteractionMode: (mode: EditorInteractionMode) => void;
  onSelectComponent: (id: EditableComponentId, openPreview?: boolean) => void;
  onUpdateGlobal: (patch: Partial<GlobalUiConfig>) => void;
  onUpdateComponent: (id: EditableComponentId, patch: Partial<ComponentStyleOverride>) => void;
  onUpdateComponentText: (id: EditableComponentId, key: string, value: string) => void;
  onUpdateElement: (selector: string, patch: Partial<ElementStyleOverride>) => void;
  onUpdateLayout: (patch: Partial<UiLayoutConfig>) => void;
  onResetLayout: () => void;
  onSelectParentElement: () => void;
  onResetElement: (selector: string) => void;
  onResetComponent: (id: EditableComponentId) => void;
  onResetAll: () => void;
  onImportConfig: (next: UiEditorConfig) => void;
  onPreviewSubpage: (id: EditableComponentId) => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

const QUICK_SWATCHES = [
  '#111312',
  '#ffffff',
  '#12a35f',
  '#0f7a4f',
  '#c2871e',
  '#ba1a1a',
  '#2563eb',
  '#f4f4f2',
];

const COLOR_TOKENS: Array<{
  key: keyof GlobalUiConfig;
  label: string;
}> = [
  { key: 'canvasColor', label: '画布背景' },
  { key: 'cardColor', label: '卡片底色' },
  { key: 'obsidianColor', label: '黑曜主卡' },
  { key: 'inkColor', label: '主文字色' },
  { key: 'inkSecondaryColor', label: '次文字色' },
  { key: 'lineColor', label: '边框线色' },
  { key: 'verifiedGreenColor', label: '主题绿' },
  { key: 'liveDotColor', label: '高亮脉冲绿' },
];

export const WysiwygEditorPanel: React.FC<WysiwygEditorPanelProps> = ({
  open,
  dockExpanded,
  panelCollapsedToBar,
  activeTab,
  inspectMode,
  layoutDragMode,
  selectedId,
  selectedElement,
  config,
  activeSubpageKindLabel,
  onChangeTab,
  onToggleExpandDock,
  onToggleCollapseToBar,
  onClose,
  onSetInteractionMode,
  onSelectComponent,
  onUpdateGlobal,
  onUpdateComponent,
  onUpdateComponentText,
  onUpdateElement,
  onUpdateLayout,
  onResetLayout,
  onSelectParentElement,
  onResetElement,
  onResetComponent,
  onResetAll,
  onImportConfig,
  onPreviewSubpage,
  onShowToast,
}) => {
  const [importText, setImportText] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);
  const [showSubpagePicker, setShowSubpagePicker] = useState(false);

  const selectedMeta = COMPONENT_META_MAP[selectedId];
  const compOverride = config.components[selectedId] ?? {};
  const elOverride: ElementStyleOverride = selectedElement
    ? config.elements[selectedElement.selector] ?? {}
    : {};

  const cssPreview = useMemo(() => synthesizeCssPreview(config), [config]);

  const currentLayout = config.layout ?? DEFAULT_UI_LAYOUT;

  const totalOverridesCount = useMemo(() => {
    const cCount = Object.values(config.components).filter(
      (ov) => ov && Object.keys(ov).length > 0
    ).length;
    const eCount = Object.values(config.elements ?? {}).filter(
      (ov) => ov && Object.keys(ov).length > 0
    ).length;
    const lCount = isLayoutCustomized(currentLayout) ? 1 : 0;
    return cCount + eCount + lCount;
  }, [config.components, config.elements, currentLayout]);

  if (!open) return null;

  const handleCopyCss = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cssPreview).catch(() => {});
    }
    onShowToast('已复制实时生成的 CSS 样式代码');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(config, null, 2);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(json).catch(() => {});
    }
    setImportText(json);
    setShowImportBox(true);
    onShowToast('已复制 JSON 主题配置');
  };

  const handleApplyImport = () => {
    try {
      const parsed = JSON.parse(importText) as Partial<UiEditorConfig>;
      const def = createDefaultUiEditorConfig();
      onImportConfig({
        global: { ...def.global, ...(parsed.global ?? {}) },
        components: parsed.components ?? {},
        elements: parsed.elements ?? {},
        layout: normalizeUiLayout(parsed.layout),
      });
      setShowImportBox(false);
      onShowToast('已导入并应用自定义 UI 配置');
    } catch {
      onShowToast('JSON 格式无效，请检查后重试', 'err');
    }
  };

  const toggleGlassMode = () => {
    const nextGlass = !config.global.glassMode;
    if (nextGlass) {
      const glassPreset = THEME_PRESETS.find((p) => p.id === 'frosted-glass');
      if (glassPreset) {
        onUpdateGlobal(glassPreset.global);
        onShowToast('已开启晨雾毛玻璃主题');
        return;
      }
    }
    onUpdateGlobal({
      ...DEFAULT_GLOBAL_UI,
      glassMode: false,
    });
    onShowToast('已恢复纯纸面默认质感');
  };

  const subpageItems = COMPONENT_META.filter((m) => Boolean(m.subpageTarget));

  // Slim Ready-to-Pick Glass Floating Bar
  if (panelCollapsedToBar) {
    return (
      <aside
        id="wysiwyg-editor-panel"
        aria-label="所见即所得快速直改条"
        className="fixed bottom-3.5 inset-x-0 z-50 max-w-md mx-auto px-sm anim-enter"
      >
        {showSubpagePicker && (
          <div className="mb-sm bg-white/88 backdrop-blur-2xl border border-white/75 ring-1 ring-black/[0.06] rounded-md p-sm shadow-[0_16px_40px_-10px_rgba(17,19,18,0.22)] flex flex-col gap-xs anim-panel-expand">
            <div className="flex items-center justify-between px-xs text-label-sm text-ink-secondary">
              <span className="font-semibold text-ink">快速打开子页进行点选直改</span>
              <button
                type="button"
                onClick={() => setShowSubpagePicker(false)}
                className="text-ink-secondary hover:text-ink cursor-pointer"
              >
                收起
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {subpageItems.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onPreviewSubpage(m.id);
                    onSelectComponent(m.id, true);
                    setShowSubpagePicker(false);
                  }}
                  className="pressable px-sm py-1 rounded-xs border border-black/10 bg-white/75 hover:bg-white hover:border-obsidian-dark text-label-sm text-ink inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[13px] text-verified-green" aria-hidden="true">
                    {m.icon}
                  </span>
                  <span>{m.shortName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="bg-[#111312]/88 backdrop-blur-2xl text-white border border-white/15 ring-1 ring-black/15 rounded-full px-sm py-1.5 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.42)] flex items-center justify-between gap-xs">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSetInteractionMode(inspectMode ? 'normal' : 'inspect')}
              className={`pressable trans-state px-2.5 py-1 rounded-full text-label-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                inspectMode
                  ? 'bg-[#12a35f] text-[#0c1411] shadow-[0_0_12px_rgba(18,163,95,0.45)]'
                  : 'bg-white/12 text-white hover:bg-white/20'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {inspectMode ? 'ads_click' : 'touch_app'}
              </span>
              <span>{inspectMode ? '直改中' : '直改'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSetInteractionMode(layoutDragMode ? 'normal' : 'drag')}
              className={`pressable trans-state px-2.5 py-1 rounded-full text-label-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                layoutDragMode
                  ? 'bg-[#12a35f] text-[#0c1411] shadow-[0_0_12px_rgba(18,163,95,0.45)]'
                  : 'bg-white/12 text-white hover:bg-white/20'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                drag_pan
              </span>
              <span>{layoutDragMode ? '拖拽中' : '布局'}</span>
            </button>
          </div>

          <span className="hidden sm:inline text-[11px] text-white/75 truncate px-1">
            {layoutDragMode
              ? '拖动卡片/子项调位置'
              : inspectMode
                ? '轻点画面任意处即改'
                : '正常交互中'}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleGlassMode}
              title="一键切换毛玻璃主题"
              className={`pressable px-2 py-1 rounded-full text-label-sm font-medium inline-flex items-center gap-0.5 cursor-pointer ${
                config.global.glassMode
                  ? 'bg-sky-400/25 text-sky-200 border border-sky-300/35'
                  : 'bg-white/12 hover:bg-white/20 text-white/90'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                blur_on
              </span>
              <span>毛玻璃</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubpagePicker((v) => !v)}
              className="pressable px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/20 text-label-sm text-white cursor-pointer"
            >
              子页
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeTab('theme');
                onToggleCollapseToBar(false);
              }}
              className="pressable px-2.5 py-1 rounded-full bg-white/16 hover:bg-white/25 text-label-sm text-white font-medium cursor-pointer"
            >
              面板
            </button>
            <button
              type="button"
              aria-label="关闭编辑器"
              onClick={onClose}
              className="pressable w-6 h-6 rounded-full bg-white/10 hover:bg-white/22 text-white/85 inline-flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      id="wysiwyg-editor-panel"
      aria-label="所见即所得静态 UI 编辑器"
      className="fixed bottom-0 inset-x-0 z-50 max-w-md lg:max-w-xl mx-auto anim-enter"
    >
      <div
        className={`bg-white/86 backdrop-blur-2xl border-t border-x border-white/80 ring-1 ring-black/[0.06] rounded-t-[20px] shadow-[0_-18px_48px_-12px_rgba(17,19,18,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col transition-[height] duration-200 ease-[var(--ease-spring)] ${
          dockExpanded ? 'h-[66vh]' : 'h-[40vh]'
        }`}
      >
        {/* Subtle Handle & Top Control Strip */}
        <div className="px-md pt-1.5 pb-2 border-b border-black/[0.06] flex flex-col gap-1.5 shrink-0">
          <div className="w-8 h-1 rounded-full bg-black/15 mx-auto" aria-hidden="true" />
          <div className="flex items-center justify-between gap-xs">
            <div className="flex items-center gap-1 min-w-0">
              <button
                id="btn-wysiwyg-inspect"
                type="button"
                onClick={() => onSetInteractionMode(inspectMode ? 'normal' : 'inspect')}
                className={`pressable trans-state px-2 py-1 rounded-full text-label-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 border ${
                  inspectMode
                    ? 'bg-[#12a35f] text-[#0c1411] border-[#12a35f] shadow-[0_2px_10px_rgba(18,163,95,0.28)]'
                    : 'bg-black/[0.05] text-ink border-black/10 hover:border-black/30'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  {inspectMode ? 'ads_click' : 'touch_app'}
                </span>
                <span>{inspectMode ? '点选直改' : '点选'}</span>
              </button>
              <button
                id="btn-wysiwyg-drag"
                type="button"
                onClick={() => onSetInteractionMode(layoutDragMode ? 'normal' : 'drag')}
                className={`pressable trans-state px-2 py-1 rounded-full text-label-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 border ${
                  layoutDragMode
                    ? 'bg-[#12a35f] text-[#0c1411] border-[#12a35f] shadow-[0_2px_10px_rgba(18,163,95,0.28)]'
                    : 'bg-black/[0.05] text-ink border-black/10 hover:border-black/30'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  drag_pan
                </span>
                <span>{layoutDragMode ? '拖拽中' : '拖拽'}</span>
              </button>
              <span className="text-label-sm font-medium text-ink truncate pl-0.5">
                {layoutDragMode
                  ? '模块化拖拽'
                  : selectedElement
                    ? `${selectedElement.tagLabel}${selectedElement.initialText ? ` · ${selectedElement.initialText}` : ''}`
                    : selectedMeta.name}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowSubpagePicker((v) => !v)}
                className={`pressable px-2 py-1 rounded-xs text-[11px] font-medium border cursor-pointer ${
                  showSubpagePicker
                    ? 'bg-[#111312] text-white border-[#111312]'
                    : 'bg-white/75 text-ink-secondary border-black/10 hover:text-ink'
                }`}
              >
                跳子页
              </button>
              <button
                type="button"
                aria-label={dockExpanded ? '收窄面板' : '展开面板'}
                onClick={onToggleExpandDock}
                className="pressable w-7 h-7 rounded-xs bg-black/[0.045] hover:bg-black/[0.09] text-ink-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {dockExpanded ? 'expand_more' : 'expand_less'}
                </span>
              </button>
              <button
                type="button"
                title="收起为悬浮点选条"
                aria-label="收起为悬浮条"
                onClick={() => onToggleCollapseToBar(true)}
                className="pressable w-7 h-7 rounded-xs bg-black/[0.045] hover:bg-black/[0.09] text-ink-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  vertical_align_bottom
                </span>
              </button>
              <button
                type="button"
                aria-label="关闭编辑器"
                onClick={onClose}
                className="pressable w-7 h-7 rounded-xs bg-black/[0.045] hover:bg-black/[0.09] text-ink-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Optional Quick Subpage Strip */}
        {showSubpagePicker && (
          <div className="px-md py-xs bg-black/[0.03] border-b border-black/[0.06] flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {subpageItems.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onPreviewSubpage(m.id);
                  onSelectComponent(m.id, true);
                  setShowSubpagePicker(false);
                }}
                className="pressable shrink-0 px-sm py-1 rounded-xs border border-black/10 bg-white/80 hover:border-obsidian-dark text-label-sm text-ink inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px] text-verified-green" aria-hidden="true">
                  {m.icon}
                </span>
                <span>{m.shortName}</span>
              </button>
            ))}
          </div>
        )}

        {/* Segmented Pill Tabs */}
        <div className="px-md py-1.5 border-b border-black/[0.06] shrink-0">
          <div className="bg-black/[0.05] p-0.5 rounded-sm grid grid-cols-5 gap-0.5">
            {(
              [
                { id: 'element', label: '元素' },
                { id: 'component', label: '整卡' },
                { id: 'layout', label: '布局' },
                { id: 'theme', label: '换肤' },
                { id: 'css', label: `CSS(${totalOverridesCount})` },
              ] as Array<{ id: EditorTab; label: string }>
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`trans-state py-1 rounded-xs text-label-md cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#111312] font-semibold shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-md py-sm flex flex-col gap-sm">
          {/* TAB 1: DIRECT ELEMENT EDITING */}
          {activeTab === 'element' && (
            <>
              {!selectedElement ? (
                <div className="bg-white/70 border border-black/[0.08] rounded-md p-md flex flex-col items-center text-center gap-xs shadow-2xs">
                  <div className="w-9 h-9 rounded-full bg-[#ecfdf5] border border-[#d7e8dd] text-[#12a35f] flex items-center justify-center">
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      ads_click
                    </span>
                  </div>
                  <div className="text-title-sm text-ink font-semibold">
                    轻点上方页面中的任意文字、按钮或卡片
                  </div>
                  <p className="text-label-sm text-ink-secondary">
                    点哪里改哪里，文字、配色、字体、圆角与间距实时呈现
                  </p>
                  <button
                    type="button"
                    onClick={() => onToggleCollapseToBar(true)}
                    className="pressable mt-xs px-md py-1.5 rounded-xs bg-[#111312] text-white text-label-md font-semibold cursor-pointer"
                  >
                    收起为悬浮条，露出全屏画面
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-sm">
                  {/* Breadcrumb */}
                  <div className="flex items-center justify-between gap-xs bg-white/75 border border-black/[0.08] rounded-sm px-sm py-1.5 shadow-2xs">
                    <div className="flex items-center gap-1 min-w-0 text-label-sm">
                      {selectedElement.componentId && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectComponent(selectedElement.componentId!, false);
                              onChangeTab('component');
                            }}
                            className="text-verified-green font-semibold hover:underline truncate cursor-pointer"
                          >
                            {COMPONENT_META_MAP[selectedElement.componentId].shortName}
                          </button>
                          <span className="text-muted">&gt;</span>
                        </>
                      )}
                      <span className="text-ink font-semibold truncate">
                        {selectedElement.tagLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {selectedElement.canSelectParent && (
                        <button
                          type="button"
                          onClick={onSelectParentElement}
                          className="pressable px-xs py-0.5 rounded-xs border border-black/10 bg-white hover:border-obsidian-dark text-[10.5px] text-ink cursor-pointer"
                        >
                          选上级
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onResetElement(selectedElement.selector);
                          onShowToast('已还原此元素默认外观');
                        }}
                        className="pressable px-xs py-0.5 rounded-xs border border-black/10 bg-white hover:border-error-toast hover:text-error-toast text-[10.5px] text-ink-secondary cursor-pointer"
                      >
                        还原元素
                      </button>
                    </div>
                  </div>

                  {/* Direct Text Input */}
                  {selectedElement.canEditText && (
                    <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs shadow-2xs">
                      <div className="flex items-center justify-between text-label-sm">
                        <span className="text-ink font-semibold">实时修改文字</span>
                        {elOverride.text !== undefined && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateElement(selectedElement.selector, { text: undefined })
                            }
                            className="text-verified-green hover:underline cursor-pointer"
                          >
                            恢复原文字
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={elOverride.text ?? selectedElement.initialText}
                        onChange={(e) =>
                          onUpdateElement(selectedElement.selector, {
                            label: selectedElement.tagLabel,
                            text: e.target.value,
                          })
                        }
                        placeholder="输入新文字，实时替换画面内容"
                        className="input-field w-full bg-white border border-black/12 rounded-xs px-sm py-1.5 text-body-sm text-ink"
                      />
                    </div>
                  )}

                  {/* Quick Icon Style Switch when an icon is selected */}
                  {selectedElement.tagLabel === '图标' && (
                    <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs shadow-2xs">
                      <div className="flex items-center justify-between text-label-sm">
                        <span className="text-ink font-semibold">全局图标风格</span>
                        <span className="text-[10.5px] text-ink-secondary">实时切换锐利 / 柔和</span>
                      </div>
                      <div className="grid grid-cols-3 gap-xs">
                        {ICON_STYLE_OPTIONS.map((opt) => {
                          const active = (config.global.iconStyle ?? 'default') === opt.id;
                          return (
                            <button
                              key={`el-icon-${opt.id}`}
                              type="button"
                              onClick={() => {
                                onUpdateGlobal({ iconStyle: opt.id as IconStyle });
                                onShowToast(`已切换为「${opt.label}」图标风格`);
                              }}
                              className={`pressable py-1.5 px-xs rounded-xs border flex items-center justify-center gap-1 cursor-pointer ${
                                active
                                  ? 'bg-[#111312] text-white border-[#111312] font-semibold'
                                  : 'bg-white text-ink border-black/10 hover:border-black/40'
                              }`}
                            >
                              <span
                                data-icon-preview="true"
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                                style={{
                                  fontFamily: opt.fontFamily,
                                  fontVariationSettings: `"FILL" ${opt.sampleFill}, "wght" ${opt.id === 'sharp' ? 500 : 400}`,
                                }}
                              >
                                diamond
                              </span>
                              <span className="text-label-sm">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Quick Color Chips & Pickers */}
                  <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs shadow-2xs">
                    <div className="grid grid-cols-3 gap-xs">
                      {(
                        [
                          {
                            key: 'textColor',
                            label: '文字色',
                            fallback: selectedElement.computedText,
                          },
                          {
                            key: 'bgColor',
                            label: '背景色',
                            fallback: selectedElement.computedBg,
                          },
                          {
                            key: 'borderColor',
                            label: '边框色',
                            fallback: selectedElement.computedBorder,
                          },
                        ] as Array<{
                          key: 'textColor' | 'bgColor' | 'borderColor';
                          label: string;
                          fallback: string;
                        }>
                      ).map((c) => {
                        const val = elOverride[c.key] ?? '';
                        return (
                          <div
                            key={c.key}
                            className="bg-white border border-black/[0.08] rounded-xs px-xs py-1 flex items-center justify-between gap-1"
                          >
                            <span className="text-[10.5px] text-ink truncate">{c.label}</span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <input
                                type="color"
                                aria-label={c.label}
                                value={cssColorToHex(val, c.fallback)}
                                onChange={(e) =>
                                  onUpdateElement(selectedElement.selector, {
                                    label: selectedElement.tagLabel,
                                    [c.key]: e.target.value,
                                  })
                                }
                                className="w-5 h-5 rounded-xs border border-black/15 bg-transparent cursor-pointer p-0"
                              />
                              {val && (
                                <button
                                  type="button"
                                  aria-label={`清除${c.label}`}
                                  onClick={() =>
                                    onUpdateElement(selectedElement.selector, { [c.key]: undefined })
                                  }
                                  className="text-muted hover:text-error-toast cursor-pointer inline-flex items-center"
                                >
                                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                    close
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-xs pt-0.5">
                      <span className="text-[10px] text-ink-secondary shrink-0">文字色:</span>
                      <div className="flex items-center gap-1.5">
                        {QUICK_SWATCHES.map((hex) => (
                          <button
                            key={`tx-${hex}`}
                            type="button"
                            aria-label={`文字色 ${hex}`}
                            onClick={() =>
                              onUpdateElement(selectedElement.selector, {
                                label: selectedElement.tagLabel,
                                textColor: hex,
                              })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                              elOverride.textColor === hex
                                ? 'border-[#12a35f] ring-2 ring-[#12a35f]/35 scale-110'
                                : 'border-black/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-xs">
                      <span className="text-[10px] text-ink-secondary shrink-0">背景色:</span>
                      <div className="flex items-center gap-1.5">
                        {QUICK_SWATCHES.map((hex) => (
                          <button
                            key={`bg-${hex}`}
                            type="button"
                            aria-label={`背景色 ${hex}`}
                            onClick={() =>
                              onUpdateElement(selectedElement.selector, {
                                label: selectedElement.tagLabel,
                                bgColor: hex,
                              })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                              elOverride.bgColor === hex
                                ? 'border-[#12a35f] ring-2 ring-[#12a35f]/35 scale-110'
                                : 'border-black/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Font, Radius, Padding, Align */}
                  <div className="bg-white/75 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-sm shadow-2xs">
                    <div className="grid grid-cols-2 gap-sm">
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-label-sm text-ink-secondary">
                          <span>字号</span>
                          <span className="font-mono text-ink tabular-nums">
                            {elOverride.fontSizePx ?? selectedElement.computedFontSizePx}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={9}
                          max={42}
                          step={1}
                          value={elOverride.fontSizePx ?? selectedElement.computedFontSizePx}
                          onChange={(e) =>
                            onUpdateElement(selectedElement.selector, {
                              label: selectedElement.tagLabel,
                              fontSizePx: Number(e.target.value),
                            })
                          }
                          className="ui-range"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-label-sm text-ink-secondary">
                          <span>圆角</span>
                          <span className="font-mono text-ink tabular-nums">
                            {elOverride.borderRadiusPx ?? selectedElement.computedRadiusPx}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={32}
                          step={1}
                          value={elOverride.borderRadiusPx ?? selectedElement.computedRadiusPx}
                          onChange={(e) =>
                            onUpdateElement(selectedElement.selector, {
                              label: selectedElement.tagLabel,
                              borderRadiusPx: Number(e.target.value),
                            })
                          }
                          className="ui-range"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-label-sm text-ink-secondary">
                          <span>内边距</span>
                          <span className="font-mono text-ink tabular-nums">
                            {elOverride.paddingPx ?? selectedElement.computedPaddingPx}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={32}
                          step={1}
                          value={elOverride.paddingPx ?? selectedElement.computedPaddingPx}
                          onChange={(e) =>
                            onUpdateElement(selectedElement.selector, {
                              label: selectedElement.tagLabel,
                              paddingPx: Number(e.target.value),
                            })
                          }
                          className="ui-range"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-label-sm text-ink-secondary">
                          <span>字距</span>
                          <span className="font-mono text-ink tabular-nums">
                            {(elOverride.letterSpacingPx ?? 0).toFixed(1)}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={6}
                          step={0.2}
                          value={elOverride.letterSpacingPx ?? 0}
                          onChange={(e) =>
                            onUpdateElement(selectedElement.selector, {
                              label: selectedElement.tagLabel,
                              letterSpacingPx: Number(e.target.value),
                            })
                          }
                          className="ui-range"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-xs pt-xs border-t border-black/[0.06]">
                      <div className="flex items-center gap-0.5">
                        {(
                          [
                            { v: 'default', l: '默认' },
                            { v: '400', l: '细' },
                            { v: '600', l: '中粗' },
                            { v: '700', l: '加粗' },
                          ] as Array<{ v: FontWeightChoice; l: string }>
                        ).map((w) => (
                          <button
                            key={w.v}
                            type="button"
                            onClick={() =>
                              onUpdateElement(selectedElement.selector, {
                                label: selectedElement.tagLabel,
                                fontWeight: w.v,
                              })
                            }
                            className={`flex-1 py-1 rounded-xs text-[10px] border cursor-pointer ${
                              (elOverride.fontWeight ?? 'default') === w.v
                                ? 'bg-[#111312] text-white border-[#111312]'
                                : 'bg-white text-ink-secondary border-black/10'
                            }`}
                          >
                            {w.l}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-0.5">
                        {(
                          [
                            { v: 'left', icon: 'format_align_left' },
                            { v: 'center', icon: 'format_align_center' },
                            { v: 'right', icon: 'format_align_right' },
                          ] as const
                        ).map((a) => (
                          <button
                            key={a.v}
                            type="button"
                            aria-label={`对齐 ${a.v}`}
                            onClick={() =>
                              onUpdateElement(selectedElement.selector, {
                                label: selectedElement.tagLabel,
                                textAlign: elOverride.textAlign === a.v ? undefined : a.v,
                              })
                            }
                            className={`flex-1 py-1 rounded-xs border flex items-center justify-center cursor-pointer ${
                              elOverride.textAlign === a.v
                                ? 'bg-[#111312] text-white border-[#111312]'
                                : 'bg-white text-ink-secondary border-black/10'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              {a.icon}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={elOverride.customCss ?? ''}
                      onChange={(e) =>
                        onUpdateElement(selectedElement.selector, {
                          label: selectedElement.tagLabel,
                          customCss: e.target.value,
                        })
                      }
                      placeholder="直写该元素 CSS：如 border-style: dashed; opacity: 0.9;"
                      className="input-field w-full bg-white border border-black/12 rounded-xs px-sm py-1 font-mono text-[10.5px] text-ink"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: COMPONENT LEVEL */}
          {activeTab === 'component' && (
            <>
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-xs">
                  <span className="text-label-md text-ink font-semibold">
                    全站 14 个组件精修
                  </span>
                  {selectedMeta.subpageTarget && (
                    <button
                      type="button"
                      onClick={() => onPreviewSubpage(selectedId)}
                      className="pressable trans-state text-label-sm text-verified-green hover:underline font-medium inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>
                        {activeSubpageKindLabel === selectedMeta.shortName ? '预览中' : '打开子页预览'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {COMPONENT_META.map((item) => {
                    const active = item.id === selectedId;
                    const ov = config.components[item.id];
                    const hasOv = Boolean(ov && Object.keys(ov).length > 0);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectComponent(item.id, Boolean(item.subpageTarget))}
                        className={`pressable trans-state shrink-0 px-sm py-1 rounded-xs border text-label-sm inline-flex items-center gap-1 cursor-pointer ${
                          active
                            ? 'bg-[#111312] text-white border-[#111312] font-semibold shadow-xs'
                            : 'bg-white/75 text-ink border-black/10 hover:border-black/40'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span>{item.shortName}</span>
                        {hasOv && <span className="w-1.5 h-1.5 rounded-full bg-[#12a35f] inline-block" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-sm bg-white/75 border border-black/[0.08] rounded-sm p-sm shadow-2xs">
                <div className="flex items-center justify-between gap-sm">
                  <div className="text-title-sm text-ink font-semibold truncate">
                    {selectedMeta.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onResetComponent(selectedId);
                      onShowToast(`已重置「${selectedMeta.shortName}」样式`);
                    }}
                    className="pressable px-sm py-0.5 rounded-xs border border-black/10 bg-white hover:border-error-toast hover:text-error-toast text-[10.5px] text-ink-secondary cursor-pointer shrink-0"
                  >
                    重置整卡
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-xs">
                  {(
                    [
                      {
                        key: 'bgColor',
                        label: '卡片背景色',
                        fallback: selectedMeta.isDarkHero
                          ? DEFAULT_GLOBAL_UI.obsidianColor
                          : DEFAULT_GLOBAL_UI.cardColor,
                      },
                      {
                        key: 'textColor',
                        label: '卡片文字色',
                        fallback: selectedMeta.isDarkHero ? '#ffffff' : DEFAULT_GLOBAL_UI.inkColor,
                      },
                      {
                        key: 'accentColor',
                        label: '卡片强调色',
                        fallback: DEFAULT_GLOBAL_UI.liveDotColor,
                      },
                      {
                        key: 'borderColor',
                        label: '卡片边框色',
                        fallback: DEFAULT_GLOBAL_UI.lineColor,
                      },
                    ] as Array<{
                      key: 'bgColor' | 'textColor' | 'accentColor' | 'borderColor';
                      label: string;
                      fallback: string;
                    }>
                  ).map((field) => {
                    const val = compOverride[field.key] ?? '';
                    return (
                      <div
                        key={field.key}
                        className="bg-white border border-black/[0.08] rounded-xs px-sm py-1 flex items-center justify-between gap-xs"
                      >
                        <span className="text-label-sm text-ink truncate">{field.label}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="color"
                            aria-label={field.label}
                            value={cssColorToHex(val, field.fallback)}
                            onChange={(e) =>
                              onUpdateComponent(selectedId, { [field.key]: e.target.value })
                            }
                            className="w-5 h-5 rounded-xs border border-black/15 bg-transparent cursor-pointer p-0"
                          />
                          {val && (
                            <button
                              type="button"
                              aria-label={`清除${field.label}`}
                              onClick={() =>
                                onUpdateComponent(selectedId, { [field.key]: undefined })
                              }
                              className="text-muted hover:text-error-toast cursor-pointer inline-flex items-center"
                            >
                              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                close
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-sm">
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-label-sm text-ink-secondary">
                      <span>字号缩放</span>
                      <span className="font-mono text-ink tabular-nums">
                        {typeof compOverride.fontScale === 'number'
                          ? `${Math.round(compOverride.fontScale * 100)}%`
                          : '全局'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.3}
                      step={0.02}
                      value={compOverride.fontScale ?? config.global.fontScale}
                      onChange={(e) =>
                        onUpdateComponent(selectedId, { fontScale: Number(e.target.value) })
                      }
                      className="ui-range"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-label-sm text-ink-secondary">
                      <span>卡片圆角</span>
                      <span className="font-mono text-ink tabular-nums">
                        {typeof compOverride.borderRadiusPx === 'number'
                          ? `${compOverride.borderRadiusPx}px`
                          : '默认'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={compOverride.borderRadiusPx ?? config.global.baseRadiusPx}
                      onChange={(e) =>
                        onUpdateComponent(selectedId, { borderRadiusPx: Number(e.target.value) })
                      }
                      className="ui-range"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-xs pt-xs border-t border-black/[0.06]">
                  <span className="text-label-sm text-ink font-semibold">静态文案快速修改</span>
                  {selectedMeta.textFields.map((tf) => {
                    const current = compOverride.textOverrides?.[tf.key] ?? '';
                    return (
                      <div key={tf.key} className="flex items-center gap-xs">
                        <label className="w-20 shrink-0 text-[10.5px] text-ink-secondary truncate">
                          {tf.label}
                        </label>
                        <input
                          type="text"
                          value={current}
                          placeholder={tf.defaultValue || tf.placeholder || '输入新文案'}
                          onChange={(e) =>
                            onUpdateComponentText(selectedId, tf.key, e.target.value)
                          }
                          className="input-field flex-1 min-w-0 bg-white border border-black/12 rounded-xs px-sm py-1 text-body-sm text-ink"
                        />
                        {current !== '' && (
                          <button
                            type="button"
                            onClick={() => onUpdateComponentText(selectedId, tf.key, '')}
                            className="text-[10px] text-muted hover:text-ink px-1 cursor-pointer shrink-0"
                          >
                            还原
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={compOverride.customCss ?? ''}
                  onChange={(e) => onUpdateComponent(selectedId, { customCss: e.target.value })}
                  placeholder="整卡自定义 CSS（如 border-style: dashed; border-width: 2px;）"
                  className="input-field w-full bg-white border border-black/12 rounded-xs px-sm py-1 font-mono text-[10.5px] text-ink"
                />
              </div>
            </>
          )}

          {/* TAB 2.5: MODULAR DRAG-AND-DROP LAYOUT */}
          {activeTab === 'layout' && (
            <LayoutBuilderTab
              layout={currentLayout}
              layoutDragMode={layoutDragMode}
              onToggleCanvasDrag={() => onSetInteractionMode(layoutDragMode ? 'normal' : 'drag')}
              onUpdateLayout={onUpdateLayout}
              onResetLayout={onResetLayout}
              onShowToast={onShowToast}
            />
          )}

          {/* TAB 3: GLOBAL THEME & FROSTED GLASS */}
          {activeTab === 'theme' && (
            <>
              {/* Frosted Glass Hero Quick Switch */}
              <div className="bg-gradient-to-r from-[#e9f2f4] via-[#eef6f2] to-[#e4edf5] border border-white/90 ring-1 ring-black/[0.06] rounded-sm px-sm py-2 flex items-center justify-between gap-sm shadow-2xs">
                <div className="flex items-center gap-sm min-w-0">
                  <span className="w-8 h-8 rounded-xs bg-white/75 backdrop-blur-md border border-white text-[#0f7a4f] inline-flex items-center justify-center shrink-0 shadow-2xs">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      blur_on
                    </span>
                  </span>
                  <div className="min-w-0">
                    <div className="text-title-sm text-[#131a18] font-semibold">晨雾毛玻璃质感</div>
                    <div className="text-[10.5px] text-[#45524f] truncate">
                      全局透光磨砂层叠 + 高光描边 + 柔光弥散底景
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleGlassMode}
                  className={`pressable shrink-0 px-sm py-1 rounded-full text-label-sm font-semibold cursor-pointer border ${
                    config.global.glassMode
                      ? 'bg-[#12a35f] text-[#0c1411] border-[#12a35f]'
                      : 'bg-white/85 text-[#131a18] border-black/12 hover:border-[#111312]'
                  }`}
                >
                  {config.global.glassMode ? '已启用' : '一键启用'}
                </button>
              </div>

              {/* Theme Presets */}
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-ink font-semibold">主题风格预设</span>
                  <button
                    type="button"
                    onClick={onResetAll}
                    className="text-label-sm text-ink-secondary hover:text-error-toast cursor-pointer"
                  >
                    恢复全部默认
                  </button>
                </div>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {THEME_PRESETS.map((preset) => {
                    const isPresetActive =
                      preset.id === 'frosted-glass'
                        ? config.global.glassMode
                        : !config.global.glassMode &&
                          config.global.canvasColor === preset.global.canvasColor &&
                          config.global.obsidianColor === preset.global.obsidianColor;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onUpdateGlobal(preset.global);
                          onShowToast(`已应用「${preset.name}」主题`);
                        }}
                        className={`pressable shrink-0 border rounded-sm px-sm py-xs flex flex-col gap-1 text-left cursor-pointer min-w-[104px] transition-colors ${
                          isPresetActive
                            ? 'bg-white border-[#12a35f] ring-1 ring-[#12a35f]/35 shadow-xs'
                            : 'bg-white/75 border-black/10 hover:border-black/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            {preset.swatch.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3 h-3 rounded-full border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {preset.isGlass && (
                            <span className="material-symbols-outlined text-[13px] text-sky-600" aria-hidden="true">
                              blur_on
                            </span>
                          )}
                        </div>
                        <span className="text-label-md text-ink font-semibold">{preset.name}</span>
                        <span className="text-[9.5px] text-ink-secondary truncate">{preset.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-xs">
                {COLOR_TOKENS.map((tok) => {
                  const val = String(config.global[tok.key]);
                  const hexVal = cssColorToHex(val, '#111312');
                  return (
                    <div
                      key={tok.key}
                      className="bg-white/75 border border-black/[0.08] rounded-xs px-sm py-1 flex items-center justify-between gap-xs shadow-2xs"
                    >
                      <span className="text-label-sm text-ink truncate">{tok.label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="color"
                          aria-label={tok.label}
                          value={hexVal}
                          onChange={(e) =>
                            onUpdateGlobal({ [tok.key]: e.target.value } as Partial<GlobalUiConfig>)
                          }
                          className="w-5 h-5 rounded-xs border border-black/15 bg-transparent cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={val}
                          maxLength={28}
                          onChange={(e) =>
                            onUpdateGlobal({ [tok.key]: e.target.value } as Partial<GlobalUiConfig>)
                          }
                          className="w-[58px] bg-white border border-black/10 rounded-xs px-1 py-0.5 text-[10px] font-mono text-ink"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-xs bg-white/75 border border-black/[0.08] rounded-sm p-sm shadow-2xs">
                <div className="grid grid-cols-2 gap-xs">
                  {FONT_PRESETS.map((fp) => {
                    const active = config.global.fontPreset === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => onUpdateGlobal({ fontPreset: fp.id })}
                        className={`pressable px-sm py-xs rounded-xs border text-left text-label-sm cursor-pointer truncate ${
                          active
                            ? 'bg-[#111312] text-white border-[#111312] font-semibold'
                            : 'bg-white text-ink border-black/10 hover:border-black/40'
                        }`}
                      >
                        {fp.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-sm pt-xs">
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-label-sm text-ink-secondary">
                      <span>全局字号</span>
                      <span className="font-mono text-ink tabular-nums">
                        {Math.round(config.global.fontScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.25}
                      step={0.01}
                      value={config.global.fontScale}
                      onChange={(e) => onUpdateGlobal({ fontScale: Number(e.target.value) })}
                      className="ui-range"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between text-label-sm text-ink-secondary">
                      <span>全局圆角</span>
                      <span className="font-mono text-ink tabular-nums">
                        {config.global.baseRadiusPx}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      step={1}
                      value={config.global.baseRadiusPx}
                      onChange={(e) => onUpdateGlobal({ baseRadiusPx: Number(e.target.value) })}
                      className="ui-range"
                    />
                  </label>
                </div>

                    <div className="flex items-center justify-between pt-xs border-t border-black/[0.06]">
                  <span className="text-label-sm text-ink">暗面网格纹理 (.obsidian-grid)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGlobal({ showObsidianGrid: !config.global.showObsidianGrid })
                    }
                    className={`pressable px-sm py-0.5 rounded-full text-label-sm cursor-pointer ${
                      config.global.showObsidianGrid
                        ? 'bg-[#111312] text-white'
                        : 'bg-white border border-black/10 text-ink-secondary'
                    }`}
                  >
                    {config.global.showObsidianGrid ? '显示网格' : '纯色净面'}
                  </button>
                </div>
              </div>

              {/* Icon Style Selector: Default / Sharp / Soft */}
              <div className="flex flex-col gap-xs bg-white/75 border border-black/[0.08] rounded-sm p-sm shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-label-md text-ink font-semibold">图标风格设置</span>
                  <span className="text-[10.5px] text-ink-secondary">
                    {(ICON_STYLE_OPTIONS.find((i) => i.id === config.global.iconStyle) ?? ICON_STYLE_OPTIONS[0]).desc}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-xs">
                  {ICON_STYLE_OPTIONS.map((opt) => {
                    const active = (config.global.iconStyle ?? 'default') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateGlobal({ iconStyle: opt.id });
                          onShowToast(`图标已切换为「${opt.label}」风格`);
                        }}
                        className={`pressable rounded-sm border p-xs flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#111312] text-white border-[#111312] shadow-xs'
                            : 'bg-white text-ink border-black/10 hover:border-black/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 py-0.5">
                          <span
                            data-icon-preview="true"
                            className="material-symbols-outlined text-[16px]"
                            aria-hidden="true"
                            style={{
                              fontFamily: opt.fontFamily,
                              fontVariationSettings: `"FILL" ${opt.sampleFill}, "wght" ${opt.id === 'sharp' ? 500 : 400}`,
                            }}
                          >
                            workspace_premium
                          </span>
                          <span
                            data-icon-preview="true"
                            className="material-symbols-outlined text-[16px]"
                            aria-hidden="true"
                            style={{
                              fontFamily: opt.fontFamily,
                              fontVariationSettings: `"FILL" ${opt.sampleFill}, "wght" ${opt.id === 'sharp' ? 500 : 400}`,
                            }}
                          >
                            confirmation_number
                          </span>
                        </div>
                        <span className="text-label-sm font-semibold">{opt.label}</span>
                        <span
                          className={`text-[9.5px] ${
                            active ? 'text-white/75' : 'text-ink-secondary'
                          }`}
                        >
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* TAB 4: CSS / EXPORT */}
          {activeTab === 'css' && (
            <div className="flex flex-col gap-sm">
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={handleCopyCss}
                  className="pressable flex-1 bg-[#111312] hover:opacity-90 text-white rounded-xs py-1.5 text-label-md font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    content_copy
                  </span>
                  <span>复制实时 CSS</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="pressable flex-1 bg-white/85 hover:border-black/40 border border-black/12 text-ink rounded-xs py-1.5 text-label-md font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    data_object
                  </span>
                  <span>导出 / 导入</span>
                </button>
                <button
                  type="button"
                  onClick={onResetAll}
                  className="pressable px-sm py-1.5 bg-white/85 border border-error-toast/40 text-error-toast hover:bg-error-toast/5 rounded-xs text-label-md font-semibold cursor-pointer"
                >
                  全清重置
                </button>
              </div>

              {showImportBox && (
                <div className="bg-white/80 border border-black/[0.08] rounded-sm p-sm flex flex-col gap-xs">
                  <div className="flex items-center justify-between text-label-sm text-ink-secondary">
                    <span>粘贴 JSON 配置并应用</span>
                    <button
                      type="button"
                      onClick={() => setShowImportBox(false)}
                      className="text-ink hover:underline cursor-pointer"
                    >
                      收起
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    className="input-field w-full bg-white border border-black/12 rounded-xs p-xs font-mono text-[10px] text-ink"
                  />
                  <button
                    type="button"
                    onClick={handleApplyImport}
                    className="pressable bg-[#0f7a4f] text-white rounded-xs py-1 text-label-md font-semibold cursor-pointer"
                  >
                    应用导入配置
                  </button>
                </div>
              )}

              <pre className="bg-[#111312] text-white/90 rounded-sm p-sm font-mono text-[10.5px] leading-relaxed overflow-x-auto max-h-[180px] border border-black/15">
                {cssPreview}
              </pre>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
