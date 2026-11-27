import React, { useState } from 'react';
import { RotateCcw, ChevronDown, SlidersHorizontal, ChevronUp } from 'lucide-react';

export interface GalleryConfig {
  font: string;
  bend: number; // 弯曲水平 e.g. 0 (-5 to 5 or 0 to 5)
  borderRadius: number; // 边界半径 e.g. 0.04
  scrollSpeed: number; // 滚动速度 e.g. 3.1
  scrollEase: number; // 滚动轻松度 e.g. 0.1
}

export const DEFAULT_GALLERY_CONFIG: GalleryConfig = {
  font: 'Figtree (默认)',
  bend: 0,
  borderRadius: 0.04,
  scrollSpeed: 3.1,
  scrollEase: 0.1,
};

interface GalleryCustomizerProps {
  config: GalleryConfig;
  onChange: (newConfig: GalleryConfig) => void;
  onReset: () => void;
}

export const GalleryCustomizer: React.FC<GalleryCustomizerProps> = ({
  config,
  onChange,
  onReset,
}) => {
  // Collapsible dropdown state (defaults to collapsed as a compact widget)
  const [isOpen, setIsOpen] = useState(false);

  const updateField = <K extends keyof GalleryConfig>(key: K, value: GalleryConfig[K]) => {
    onChange({
      ...config,
      [key]: value,
    });
  };

  return (
    <div className="bg-[#18181b] text-white rounded-lg border border-white/10 shadow-lg transition duration-slow overflow-hidden">
      {/* Collapsible Dropdown Widget Trigger Bar */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="px-4 py-2.5 flex items-center justify-between cursor-pointer hover:bg-white/5 transition-colors select-none"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-6 h-6 rounded bg-white/10 flex items-center justify-center text-[#D3D1CB]">
            <SlidersHorizontal size={13} />
          </div>
          <span className="font-bold text-[13px] tracking-wide text-white">
            定制属性面板
          </span>
          <span className="hidden sm:inline-flex text-[11px] text-[#A8A6A1] bg-white/5 px-2 py-0.5 rounded border border-white/5">
            CIRCULAR GALLERY WIDGET
          </span>

          {/* Quick Summary Pill Tags when collapsed */}
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-[#A8A6A1] ml-1">
            <span className="bg-[#37352F]/80 px-2 py-0.5 rounded text-[#D3D1CB] border border-white/5">
              弯曲: {config.bend}
            </span>
            <span className="bg-[#37352F]/80 px-2 py-0.5 rounded text-[#D3D1CB] border border-white/5">
              半径: {config.borderRadius.toFixed(2)}
            </span>
            <span className="bg-[#37352F]/80 px-2 py-0.5 rounded text-[#D3D1CB] border border-white/5">
              速度: {config.scrollSpeed.toFixed(1)}
            </span>
            <span className="bg-[#37352F]/80 px-2 py-0.5 rounded text-[#D3D1CB] border border-white/5">
              阻尼: {config.scrollEase.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={onReset}
            className="flex items-center gap-1 text-[11px] text-[#A8A6A1] hover:text-white transition-colors cursor-pointer px-2 py-1 rounded hover:bg-white/5"
            type="button"
            title="恢复预设参数"
          >
            <RotateCcw size={12} className="text-[#A8A6A1]" />
            <span>重置</span>
          </button>

          <button
            onClick={() => setIsOpen(!isOpen)}
            className="flex items-center gap-1 text-[12px] font-medium text-[#D3D1CB] hover:text-white transition-colors cursor-pointer bg-white/10 hover:bg-white/15 px-2.5 py-1 rounded"
            type="button"
          >
            <span>{isOpen ? '收起配置' : '展开定制'}</span>
            {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* Dropdown Expandable Body (Matching image.png layout) */}
      {isOpen && (
        <div className="p-4 pt-3 border-t border-white/10 bg-[#161618] animate-in fade-in slide-in-from-top-2 duration-normal">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Row 1, Col 1: 字体 */}
            <div className="bg-[#27272a]/70 hover:bg-[#27272a] border border-white/5 rounded-md px-3.5 py-2.5 flex items-center justify-between transition-colors">
              <span className="text-[13px] text-[#D3D1CB] font-medium">字体</span>
              <div className="relative flex items-center gap-1">
                <select
                  value={config.font}
                  onChange={(e) => updateField('font', e.target.value)}
                  className="appearance-none bg-transparent text-[13px] text-white pr-5 pl-1 focus:outline-none cursor-pointer font-medium"
                >
                  <option value="Figtree (默认)" className="bg-[#18181b] text-white">
                    Figtree (默认)
                  </option>
                  <option value="Space Grotesk" className="bg-[#18181b] text-white">
                    Space Grotesk
                  </option>
                  <option value="Hanken Grotesk" className="bg-[#18181b] text-white">
                    Hanken Grotesk
                  </option>
                </select>
                <ChevronDown
                  size={14}
                  className="text-[#A8A6A1] pointer-events-none absolute right-0"
                />
              </div>
            </div>

            {/* Row 1, Col 2: 弯曲水平 */}
            <div className="bg-[#27272a]/70 hover:bg-[#27272a] border border-white/5 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors">
              <span className="text-[13px] text-[#D3D1CB] font-medium shrink-0">弯曲水平</span>
              <div className="flex-1 flex items-center gap-2 relative">
                <input
                  type="range"
                  min="-5"
                  max="5"
                  step="0.5"
                  value={config.bend}
                  onChange={(e) => updateField('bend', parseFloat(e.target.value))}
                  className="w-full accent-white h-1 bg-[#71767B] rounded-lg appearance-none cursor-pointer"
                />
              </div>
              <span className="text-[13px] font-bold text-white shrink-0 w-8 text-right tabular-nums">
                {config.bend}
              </span>
            </div>

            {/* Row 1, Col 3: 边界半径 */}
            <div className="bg-[#27272a]/70 hover:bg-[#27272a] border border-white/5 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors">
              <span className="text-[13px] text-[#D3D1CB] font-medium shrink-0">边界半径</span>
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="0.1"
                  step="0.01"
                  value={config.borderRadius}
                  onChange={(e) => updateField('borderRadius', parseFloat(e.target.value))}
                  className="w-full accent-white h-1 bg-[#71767B] rounded-lg appearance-none cursor-pointer"
                />
              </div>
              <span className="text-[13px] font-bold text-white shrink-0 w-11 text-right tabular-nums">
                {config.borderRadius.toFixed(2)}
              </span>
            </div>

            {/* Row 2, Col 1: 滚动速度 */}
            <div className="bg-[#27272a]/70 hover:bg-[#27272a] border border-white/5 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors">
              <span className="text-[13px] text-[#D3D1CB] font-medium shrink-0">滚动速度</span>
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="range"
                  min="1"
                  max="8"
                  step="0.1"
                  value={config.scrollSpeed}
                  onChange={(e) => updateField('scrollSpeed', parseFloat(e.target.value))}
                  className="w-full accent-white h-1 bg-[#71767B] rounded-lg appearance-none cursor-pointer"
                />
              </div>
              <span className="text-[13px] font-bold text-white shrink-0 w-8 text-right tabular-nums">
                {config.scrollSpeed.toFixed(1)}
              </span>
            </div>

            {/* Row 2, Col 2: 滚动轻松度 */}
            <div className="bg-[#27272a]/70 hover:bg-[#27272a] border border-white/5 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors">
              <span className="text-[13px] text-[#D3D1CB] font-medium shrink-0">滚动轻松度</span>
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="range"
                  min="0.02"
                  max="0.5"
                  step="0.02"
                  value={config.scrollEase}
                  onChange={(e) => updateField('scrollEase', parseFloat(e.target.value))}
                  className="w-full accent-white h-1 bg-[#71767B] rounded-lg appearance-none cursor-pointer"
                />
              </div>
              <span className="text-[13px] font-bold text-white shrink-0 w-8 text-right tabular-nums">
                {config.scrollEase.toFixed(1)}
              </span>
            </div>

            {/* Row 2, Col 3: 提示与快捷操作 */}
            <div className="bg-[#27272a]/40 border border-white/5 rounded-md px-3.5 py-2 flex items-center justify-between text-[11px] text-[#A8A6A1]">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76] animate-pulse"></span>
                滚轮滚动 / 点击边缘切换
              </span>
              <span className="text-[#8A9096]">MAX 3 VISIBLE</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
