import React, { useState } from 'react';
import { AestheticPreset } from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface SavePresetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (preset: AestheticPreset) => void;
}

export const SavePresetModal: React.FC<SavePresetModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    printerAudio.playBeep();
    const newPreset: AestheticPreset = {
      id: `custom-${Date.now()}`,
      name: name.trim(),
      desc: desc.trim() || '自定义用户排版参数',
      fontType: 'hei',
      primaryWrap: 'black_invert_banner',
      align: 'center',
      lineSpacing: 4,
      fontSizePt: 9.5,
      tableScale: '3x',
      invertTable: true,
    };
    onSave(newPreset);
    setName('');
    setDesc('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 font-sans">
      <div className="bg-white border border-slate-200/90 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-slate-700">bookmark_add</span>
            <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
              另存为美学预设
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-700">预设名称 (Preset Name)</label>
            <input
              type="text"
              required
              placeholder="例如: 赛博朋克·反白巨幕"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300 focus:border-slate-400 font-medium"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-700">描述标签 (Description)</label>
            <input
              type="text"
              placeholder="例如: 居中黑底 · 齿孔副券 · 12CPI"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300 focus:border-slate-400 font-medium"
            />
          </div>

          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-600 font-mono">
            提示: 当前画布上的字号、放大倍率、行间距与左右留白参数将一并固化存储。
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-4 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition-colors cursor-pointer shadow-xs"
            >
              确认保存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
