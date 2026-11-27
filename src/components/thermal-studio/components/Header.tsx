import React from 'react';
import { FontType, TemplateSuite, RenderMode } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface HeaderProps {
  rollWidth: '58' | '80';
  setRollWidth: (w: '58' | '80') => void;
  renderMode: RenderMode;
  setRenderMode: (m: RenderMode) => void;
  fontType: FontType;
  setFontType: (f: FontType) => void;
  dockPosition?: 'left' | 'bottom';
  setDockPosition?: (pos: 'left' | 'bottom') => void;
  activeSuite?: TemplateSuite;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenPrint: () => void;
  onOpenTour: () => void;
  onOpenHex: () => void;
  onOpenShowcase?: () => void;
  onOpenDocs?: () => void;
  isLeftNavOpen?: boolean;
  onToggleLeftNav?: () => void;
  isRightInspectorOpen?: boolean;
  onToggleRightInspector?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  rollWidth,
  setRollWidth,
  renderMode,
  setRenderMode,
  dockPosition = 'left',
  setDockPosition,
  activeSuite,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onOpenPrint,
  onOpenTour,
  onOpenHex,
  onOpenShowcase,
  onOpenDocs,
  isLeftNavOpen = true,
  onToggleLeftNav,
  isRightInspectorOpen = true,
  onToggleRightInspector,
}) => {
  return (
    <header className="h-12 bg-white border-b border-[#E5E2D9] px-2 sm:px-4 flex items-center justify-between z-30 flex-shrink-0 select-none overflow-x-auto scrollbar-none gap-2">
      {/* Brand & Breadcrumb */}
      <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
        {/* Left Sidebar Toggle Button */}
        {onToggleLeftNav && (
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onToggleLeftNav();
            }}
            title={isLeftNavOpen ? '收起左侧大纲树与构件库' : '展开左侧大纲树与构件库'}
            className={`p-1.5 rounded-lg border transition cursor-pointer flex items-center justify-center ${
              isLeftNavOpen
                ? 'bg-[#18181B] border-[#18181B] text-white shadow-2xs'
                : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:text-[#18181B] hover:bg-[#F4F2EC]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">
              {isLeftNavOpen ? 'view_sidebar' : 'menu'}
            </span>
          </button>
        )}

        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 rounded bg-[#18181B] text-white flex items-center justify-center tabular-nums text-[11px] font-bold tracking-tighter shadow-2xs">
            TS
          </div>
          <div className="flex items-baseline space-x-1.5">
            <span className="font-bold tracking-tight text-[#18181B] text-[13px] whitespace-nowrap">
              Thermal Studio
            </span>
            <span className="hidden xl:inline text-[10px] text-[#A9A496] tabular-nums tracking-wider uppercase">
              Typographer IDE
            </span>
          </div>
        </div>

        <div className="h-3.5 w-px bg-[#E5E2D9] hidden md:block"></div>
        <div className="hidden md:flex items-center space-x-1.5 text-[11px] text-[#7B776C]">
          <span className="px-1.5 py-0.5 rounded bg-[#F4F2EC] text-[#524F47] tabular-nums text-[10px] whitespace-nowrap">
            v3.4 Minimal
          </span>
          <span className="hidden lg:inline">/</span>
          <span className="hidden lg:inline text-[#201F1C] font-medium truncate max-w-[140px] xl:max-w-[200px]">
            {activeSuite ? activeSuite.title : 'Noir & Or · 黑金私享会所全案'}
          </span>
        </div>

        {/* Undo / Redo Actions */}
        <div className="hidden sm:flex items-center space-x-0.5 sm:pl-1 sm:border-l sm:border-[#E5E2D9]">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="撤销上一步操作 (Ctrl+Z)"
            className={`p-1 rounded-md transition-colors ${
              canUndo ? 'text-[#34322C] hover:bg-[#F4F2EC] cursor-pointer' : 'text-[#D5D0C3] cursor-not-allowed'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="重做操作 (Ctrl+Y)"
            className={`p-1 rounded-md transition-colors ${
              canRedo ? 'text-[#34322C] hover:bg-[#F4F2EC] cursor-pointer' : 'text-[#D5D0C3] cursor-not-allowed'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3" />
            </svg>
          </button>
        </div>
      </div>

      {/* Center: Mode Selector & Hardware Specs */}
      <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
        {/* View Switcher */}
        <div className="inline-flex p-0.5 bg-[#F4F2EC]/90 rounded-lg border border-[#E5E2D9] text-[11px]">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setRenderMode('fancy');
            }}
            className={`px-2 sm:px-2.5 py-1 rounded-md transition cursor-pointer ${
              renderMode === 'fancy'
                ? 'bg-white text-[#18181B] font-medium shadow-2xs'
                : 'text-[#7B776C] hover:text-[#201F1C]'
            }`}
          >
            <span className="sm:hidden">版式</span>
            <span className="hidden sm:inline">版式视觉</span>
          </button>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setRenderMode('standard_text');
            }}
            className={`px-2 sm:px-2.5 py-1 rounded-md transition cursor-pointer ${
              renderMode === 'standard_text'
                ? 'bg-white text-[#18181B] font-medium shadow-2xs'
                : 'text-[#7B776C] hover:text-[#201F1C]'
            }`}
          >
            <span className="sm:hidden">光栅</span>
            <span className="hidden sm:inline">点阵光栅</span>
          </button>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onOpenHex();
            }}
            className="px-2 sm:px-2.5 py-1 rounded-md text-[#7B776C] hover:text-[#201F1C] tabular-nums text-[10px] transition cursor-pointer"
          >
            <span className="sm:hidden">ESC</span>
            <span className="hidden sm:inline">ESC 汇编</span>
          </button>
        </div>

        {/* Paper width indicator & toggle */}
        <button
          type="button"
          onClick={() => {
            printerAudio.playBeep();
            setRollWidth(rollWidth === '80' ? '58' : '80');
          }}
          title="点击切换 80mm / 58mm 热敏纸宽"
          className="flex items-center space-x-1 sm:space-x-1.5 bg-white border border-[#E5E2D9] hover:border-[#D5D0C3] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] transition cursor-pointer shadow-2xs shrink-0"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45]"></span>
          <span className="font-medium text-[#34322C]">{rollWidth}mm</span>
          <span className="text-[#D5D0C3] hidden md:inline">·</span>
          <span className="text-[#A9A496] tabular-nums text-[10px] hidden md:inline">
            {rollWidth === '80' ? '576 dots' : '384 dots'}
          </span>
        </button>

        {/* Dock position mode toggle */}
        {setDockPosition && (
          <div className="hidden xl:inline-flex p-0.5 bg-[#F4F2EC]/90 rounded-lg border border-[#E5E2D9] text-[10px]">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setDockPosition('left');
              }}
              title="切换为左侧数控大纲视图"
              className={`px-2 py-1 rounded-md transition cursor-pointer ${
                dockPosition === 'left' ? 'bg-white text-[#18181B] font-medium shadow-2xs' : 'text-[#7B776C]'
              }`}
            >
              左侧导航
            </button>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setDockPosition('bottom');
              }}
              title="切换为底部浮动弹性 Dock 视图"
              className={`px-2 py-1 rounded-md transition cursor-pointer ${
                dockPosition === 'bottom' ? 'bg-white text-[#18181B] font-medium shadow-2xs' : 'text-[#7B776C]'
              }`}
            >
              底部 Dock
            </button>
          </div>
        )}
      </div>

      {/* Right: Operational Controls */}
      <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0 mr-[118px]">
        {/* Component Architecture & Documentation Manual button */}
        {onOpenDocs && (
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onOpenDocs();
            }}
            className="flex items-center space-x-1 sm:space-x-1.5 px-2 sm:px-3 py-1.5 rounded-lg border border-[#E5E2D9] hover:bg-[#F4F2EC]/80 text-[#18181B] text-[11px] font-medium transition cursor-pointer shadow-2xs"
            title="查看 Thermal Studio 全景组件架构手册与工程设计说明"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#1a4d88] inline-block animate-pulse"></span>
            <span className="hidden sm:inline font-semibold">组件手册</span>
            <span className="text-[9px] tabular-nums px-1 py-0.2 rounded bg-[#F6F6F4] text-[#8A9096]">Docs</span>
          </button>
        )}

        {/* Calibration button */}
        <button
          type="button"
          onClick={() => {
            printerAudio.playBeep();
            onOpenTour();
          }}
          className="hidden md:flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E2D9] hover:bg-[#F4F2EC]/70 text-[#34322C] text-[11px] font-medium transition cursor-pointer shadow-2xs"
          title="启动小票结构与标定母版向导"
        >
          <svg className="w-3.5 h-3.5 text-[#7B776C]" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
          </svg>
          <span className="hidden lg:inline">标定母版</span>
        </button>

        {/* Multi-copy carousel dropdown */}
        {onOpenShowcase && (
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onOpenShowcase();
            }}
            className="flex items-center space-x-1 sm:space-x-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-[#F4F2EC] border border-[#E5E2D9] text-[#201F1C] text-[11px] font-medium hover:bg-[#EFECE3] transition cursor-pointer shadow-2xs"
            title="查看 7 套小票模板全景展台"
          >
            <span className="w-2 h-2 rounded-full bg-[#a85b00] inline-block"></span>
            <span className="hidden sm:inline">7套全案</span>
            <span className="sm:hidden">全案</span>
          </button>
        )}

        {/* Hardware Print Proof */}
        <button
          type="button"
          onClick={() => {
            printerAudio.playBeep();
            onOpenPrint();
          }}
          className="flex items-center space-x-1 sm:space-x-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#18181B] hover:bg-black text-white text-[11px] font-medium shadow-xs transition cursor-pointer shrink-0"
          title="生成 203 DPI 硬件实体打印样张"
        >
          <svg className="w-3.5 h-3.5 text-[#7fae76]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          <span className="hidden sm:inline">硬件实体打样</span>
          <span className="sm:hidden">打样</span>
        </button>

        {/* Right Inspector Toggle Button */}
        {onToggleRightInspector && (
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onToggleRightInspector();
            }}
            title={isRightInspectorOpen ? '收起右侧属性与参数检视器' : '展开右侧属性与参数检视器'}
            className={`p-1.5 rounded-lg border transition cursor-pointer flex items-center justify-center ${
              isRightInspectorOpen
                ? 'bg-[#18181B] border-[#18181B] text-white shadow-2xs'
                : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:text-[#18181B] hover:bg-[#F4F2EC]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">
              tune
            </span>
          </button>
        )}
      </div>
    </header>
  );
};
