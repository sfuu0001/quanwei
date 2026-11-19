import React from 'react';
import { MechanicalSettings } from '../types/receipt';
import { SpotlightCard } from './reactbits/SpotlightCard';
import { AnimatedShinyText } from './reactbits/AnimatedShinyText';
import { WakeSlider } from './reactbits/WakeSlider';
import { GlassSlider } from './reactbits/GlassSlider';

interface MechanicalPanelProps {
  settings: MechanicalSettings;
  setSettings: React.Dispatch<React.SetStateAction<MechanicalSettings>>;
  className?: string;
}

export const MechanicalPanel: React.FC<MechanicalPanelProps> = ({
  settings,
  setSettings,
  className = '',
}) => {
  const dotSize = Math.round(settings.fontSizePt * 2.5);

  return (
    <SpotlightCard
      spotlightColor="rgba(0, 0, 0, 0.05)"
      className={`p-4 flex flex-col gap-3 bg-white/95 backdrop-blur-sm border-gray-200 w-[300px] max-w-full ${className}`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[19px] text-slate-700">tune</span>
          <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
            物理微调阻尼参数 (Mechanical)
          </span>
        </div>
        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 font-semibold">
          203 DPI STEP
        </span>
      </div>

      {/* 1. 正文字号 (CSS selector 1 target) - 使用 React Bits Wake-Slider */}
      <div className="flex flex-col gap-0.5">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-600 font-medium">正文字号 (Font Size)</span>
          <span className="font-mono text-xs text-slate-800 font-semibold">
            {settings.fontSizePt} pt{' '}
            <span className="text-slate-400 font-normal">
              / {dotSize}×{dotSize} dot
            </span>
          </span>
        </div>
        <WakeSlider
          min={7}
          max={13}
          step={0.5}
          unit="pt"
          value={settings.fontSizePt}
          onChange={(newVal) => {
            setSettings((prev) => ({
              ...prev,
              fontSizePt: newVal,
            }));
          }}
          marks={[
            { value: 7, label: '7pt' },
            { value: 9, label: '9pt' },
            { value: 11, label: '11pt' },
            { value: 13, label: '13pt' },
          ]}
        />
      </div>

      {/* 字符点阵缩放比 */}
      <div className="flex flex-col gap-1">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-600 font-medium">字符倍宽倍高 (GS !)</span>
          <span className="font-mono text-xs text-slate-800 font-semibold">
            {settings.tableScale} ({settings.tableScale === '1x' ? '1×1 STD' : settings.tableScale === '2x' ? '2×2 DOUBLE' : '3×3 GIANT'})
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['1x', '2x', '3x'] as const).map((scale) => (
            <button
              key={scale}
              type="button"
              onClick={() => {
                setSettings((prev) => ({ ...prev, tableScale: scale }));
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! py-1 text-xs font-mono rounded-lg transition-all cursor-pointer ${
                settings.tableScale === scale
                  ? 'bg-slate-100 text-slate-800 border-slate-300 font-semibold shadow-2xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 font-medium'
              }`}
            >
              {scale.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* 2. 物理步进行距 (CSS selector 3 target) - 使用 React Bits Wake-Slider */}
      <div className="flex flex-col gap-0.5">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-600 font-medium">步进行间距 (ESC 3 n)</span>
          <span className="font-mono text-xs text-slate-800 font-semibold">
            {settings.lineSpacingPx} px{' '}
            <span className="text-slate-400 font-normal">
              ({Math.round((settings.lineSpacingPx * 25.4) / 203 * 10) / 10}mm)
            </span>
          </span>
        </div>
        <WakeSlider
          min={0}
          max={24}
          step={2}
          unit="px"
          value={settings.lineSpacingPx}
          onChange={(newVal) => {
            setSettings((prev) => ({
              ...prev,
              lineSpacingPx: newVal,
            }));
          }}
          marks={[
            { value: 0, label: '0px(紧致)' },
            { value: 12, label: '12px(标准)' },
            { value: 24, label: '24px(舒展)' },
          ]}
        />
      </div>

      {/* 3. 左右留白边距 (CSS selector 1 target) - 改为滑块式，背景为白色，按钮从左侧位置0到100向右侧，右侧正方形容器，大容器毛玻璃整体包裹，横向排列 */}
      <div className="flex flex-col gap-1">
        <div className="flex justify-between items-center text-xs">
          <span className="text-gray-700 font-medium">左右物理边距 (Margin)</span>
          <span className="font-mono text-[11px] text-gray-500">
            {Math.round((settings.marginMm * 203) / 25.4)} dots
          </span>
        </div>
        <GlassSlider
          min={0}
          max={6}
          step={0.5}
          unit="mm"
          value={settings.marginMm}
          valueDisplay={settings.marginMm}
          onChange={(newVal) => {
            setSettings((prev) => ({
              ...prev,
              marginMm: newVal,
            }));
          }}
        />
      </div>

      {/* 进纸与切纸空走行 - 精炼紧凑 */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
        <div className="relative">
          <input
            type="number"
            min="0"
            max="10"
            value={settings.topFeedRows}
            placeholder="顶空走纸 (行)"
            title="顶空走纸 (行)"
            onChange={(e) => {
              setSettings((prev) => ({
                ...prev,
                topFeedRows: Math.max(0, parseInt(e.target.value, 10) || 0),
              }));
            }}
            className="w-full bg-slate-50 border border-slate-200 font-mono text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-200 text-center text-slate-800"
          />
        </div>
        <div className="relative">
          <input
            type="number"
            min="1"
            max="12"
            value={settings.cutFeedRows}
            placeholder="切刀空走 (GS V)"
            title="切刀空走 (GS V)"
            onChange={(e) => {
              setSettings((prev) => ({
                ...prev,
                cutFeedRows: Math.max(1, parseInt(e.target.value, 10) || 1),
              }));
            }}
            className="w-full bg-slate-50 border border-slate-200 font-mono text-xs px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-200 text-center text-slate-800"
          />
        </div>
      </div>
    </SpotlightCard>
  );
};
