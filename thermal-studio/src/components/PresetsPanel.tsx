import React from 'react';
import { AestheticPreset } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface PresetsPanelProps {
  presets: AestheticPreset[];
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  onSavePreset: () => void;
  onResetPreset: () => void;
}

export const PresetsPanel: React.FC<PresetsPanelProps> = ({
  presets,
  activePresetId,
  onSelectPreset,
  onSavePreset,
  onResetPreset,
}) => {
  return (
    <div className="bento-card p-3.5 flex flex-col">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-slate-700">
            dashboard_customize
          </span>
          <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
            美学预设库 ({presets.length} Presets)
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onSavePreset();
            }}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! text-slate-500 hover:text-slate-900 font-medium transition-colors cursor-pointer"
          >
            另存
          </button>
          <span className="text-slate-300">/</span>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onResetPreset();
            }}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! text-slate-500 hover:text-slate-900 font-medium transition-colors cursor-pointer"
          >
            重置
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {presets.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                onSelectPreset(preset.id);
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! text-left p-2 rounded-xl flex flex-col gap-0.5 cursor-pointer transition-all ${
                isActive
                  ? 'bg-slate-50 text-slate-800 border border-slate-400 shadow-2xs ring-1 ring-slate-300/80 font-semibold'
                  : 'bg-white hover:bg-slate-50 border border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${isActive ? 'text-slate-800' : 'text-slate-800'}`}>
                  {preset.name}
                </span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>}
              </div>
              <span
                className={`font-mono text-[10px] truncate ${
                  isActive ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {preset.desc}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
