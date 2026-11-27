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
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F6F6F4]">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-[#5A5854]">
            dashboard_customize
          </span>
          <span className="tabular-nums text-xs font-bold text-[#37352F] uppercase tracking-wider">
            美学预设库 ({presets.length} Presets)
          </span>
        </div>
        <div className="flex items-center gap-2 tabular-nums text-[11px]">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onSavePreset();
            }}
            className="text-[#8A9096] hover:text-[#111827] font-medium transition-colors cursor-pointer"
          >
            另存
          </button>
          <span className="text-[#D3D1CB]">/</span>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onResetPreset();
            }}
            className="text-[#8A9096] hover:text-[#111827] font-medium transition-colors cursor-pointer"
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
              className={`text-left p-2 rounded-xl flex flex-col gap-0.5 cursor-pointer transition ${
                isActive
                  ? 'bg-[#FCFCFB] text-[#37352F] border border-[#A8A6A1] shadow-2xs ring-1 ring-[#D3D1CB]/80 font-semibold'
                  : 'bg-white hover:bg-[#FCFCFB] border border-[#E2E2DF] text-[#5A5854]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${isActive ? 'text-[#37352F]' : 'text-[#37352F]'}`}>
                  {preset.name}
                </span>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45]"></span>}
              </div>
              <span
                className={`tabular-nums text-[10px] truncate ${
                  isActive ? 'text-[#8A9096]' : 'text-[#A8A6A1]'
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
