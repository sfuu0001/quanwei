import React from 'react';
import { FontType, TemplateSuite } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface HeaderProps {
  rollWidth: '58' | '80';
  setRollWidth: (w: '58' | '80') => void;
  renderMode: 'fancy' | 'standard_text';
  setRenderMode: (m: 'fancy' | 'standard_text') => void;
  fontType: FontType;
  setFontType: (f: FontType) => void;
  dockPosition?: 'left' | 'bottom';
  setDockPosition?: (pos: 'left' | 'bottom') => void;
  activeSuite?: TemplateSuite;
  onOpenPrint: () => void;
  onOpenTour: () => void;
  onOpenHex: () => void;
  onOpenShowcase?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  rollWidth,
  setRollWidth,
  renderMode,
  setRenderMode,
  dockPosition = 'left',
  setDockPosition,
  activeSuite,
  onOpenPrint,
  onOpenTour,
  onOpenHex,
  onOpenShowcase,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#fafafa]/95 backdrop-blur-md px-4 py-2 border-b border-gray-200/80">
      <div className="max-w-[1920px] mx-auto bg-white border border-gray-200/90 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2.5 shadow-xs">
        {/* Brand & Version */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 pr-2 border-r border-gray-200">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-700 flex items-center justify-center shrink-0">
              <div className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></div>
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[11px] font-bold tracking-wider text-slate-800 uppercase leading-tight">
                THERMAL STUDIO
              </span>
              <span className="font-mono text-[9px] text-slate-400 leading-none">
                v3.4 · ESC/POS HARDWARE IDE
              </span>
            </div>
          </div>

          {/* Mode Tabs (图文竖排 / 大图标 + 文本名称：美化 / 文本) */}
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setRenderMode('fancy');
              }}
              title="美化版"
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2.5 py-1 text-[11px] rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                renderMode === 'fancy'
                  ? 'bg-white text-slate-900 border border-slate-300 font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 font-medium border border-transparent'
              }`}
            >
              <span className={`material-symbols-outlined text-[18px] ${renderMode === 'fancy' ? 'scale-105' : ''}`}>style</span>
              <span className="leading-tight">美化</span>
            </button>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setRenderMode('standard_text');
              }}
              title="纯文本版"
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2.5 py-1 text-[11px] rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                renderMode === 'standard_text'
                  ? 'bg-white text-slate-900 border border-slate-300 font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 font-medium border border-transparent'
              }`}
            >
              <span className={`material-symbols-outlined text-[18px] ${renderMode === 'standard_text' ? 'scale-105' : ''}`}>title</span>
              <span className="leading-tight">文本</span>
            </button>
          </div>
        </div>

        {/* Quick Controls & Actions - 统一缩小文本 */}
        <div className="flex items-center gap-2">
          {/* 纸宽切换 - 统一缩小文本 */}
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setRollWidth('58');
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-1 font-mono text-[10px] rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${
                rollWidth === '58'
                  ? 'bg-white text-slate-900 border border-slate-300 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 font-medium border border-transparent'
              }`}
            >
              <span>58mm</span>
              <span className={rollWidth === '58' ? 'text-slate-700 font-bold text-[9px]' : 'text-slate-400 text-[9px]'}>
                (384d)
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setRollWidth('80');
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-1 font-mono text-[10px] rounded-lg transition-colors flex items-center gap-1 cursor-pointer ${
                rollWidth === '80'
                  ? 'bg-white text-slate-900 border border-slate-300 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 font-medium border border-transparent'
              }`}
            >
              <span>80mm</span>
              <span className={rollWidth === '80' ? 'text-slate-700 font-bold text-[9px]' : 'text-slate-400 text-[9px]'}>
                (576d/72mm可用)
              </span>
            </button>
          </div>

          {/* 硬件桥诊断态 - 统一缩小文本 */}
          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 font-mono text-[10px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-slate-800 text-[10px]">BRIDGE: 203 DPI READY</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500 text-[9.5px]">USB-RAW: OK</span>
          </div>

          {/* ESC/POS Raw Hex Button - 统一缩小文本 */}
          <button
            type="button"
            onClick={onOpenHex}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-mono font-medium border border-slate-200 transition-colors cursor-pointer"
            title="查看 ESC/POS 原始指令流与十六进制"
          >
            <span className="material-symbols-outlined text-[14px]">terminal</span>
            <span>HEX/BIN</span>
          </button>

          {/* 布局切换：左侧竖向 / 底部横向 */}
          {setDockPosition && (
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setDockPosition(dockPosition === 'left' ? 'bottom' : 'left');
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] font-mono font-medium border transition-colors cursor-pointer ${
                dockPosition === 'left'
                  ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
              }`}
              title={dockPosition === 'left' ? '当前布局: 左侧竖向 (点击切为底部横向)' : '当前布局: 底部横向 (点击切为左侧竖向)'}
            >
              <span className="material-symbols-outlined text-[14px]">
                {dockPosition === 'left' ? 'dock_to_left' : 'dock_to_bottom'}
              </span>
              <span>{dockPosition === 'left' ? '左侧竖向' : '底部横向'}</span>
            </button>
          )}

          {/* 7套小票模板全景展台 (Stitch) */}
          {onOpenShowcase && (
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                onOpenShowcase();
              }}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 text-[11px] font-semibold transition-all cursor-pointer shadow-2xs"
              title="查看 7 套小票模板全景展台 (Minimalist Editor Design Tokens)"
            >
              <span className="material-symbols-outlined text-[15px] text-amber-600">view_carousel</span>
              <span>7套全景展台</span>
              {activeSuite && (
                <span className="font-mono text-[9.5px] px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-950 font-bold border border-amber-300/80">
                  {activeSuite.title.split('·')[0]}
                </span>
              )}
            </button>
          )}

          {/* Action Buttons - 统一缩小文本 */}
          <button
            type="button"
            onClick={onOpenTour}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">checklist</span>
            <span>巡检漫游</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrint}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-slate-700 text-white text-[11px] font-semibold hover:bg-slate-800 shadow-2xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">print</span>
            <span>实物打样</span>
          </button>

          <div
            className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors"
            title="操作员: 088 (硬件授权就绪)"
          >
            <span className="material-symbols-outlined text-[16px]">person</span>
          </div>
        </div>
      </div>
    </header>
  );
};
