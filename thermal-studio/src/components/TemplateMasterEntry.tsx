import React, { useState } from 'react';
import { TemplateSuite } from '../types/receipt';
import { STITCH_PROJECT_INFO } from '../data/receiptTemplates';
import { printerAudio } from '../utils/audio';

interface TemplateMasterEntryProps {
  suites: TemplateSuite[];
  activeSuite: TemplateSuite;
  onSelectSuite: (suiteId: string) => void;
  onOpenShowcaseModal: () => void;
}

export const TemplateMasterEntry: React.FC<TemplateMasterEntryProps> = ({
  suites,
  activeSuite,
  onSelectSuite,
  onOpenShowcaseModal,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  return (
    <div className="relative w-full bg-white border border-slate-200/90 rounded-2xl p-3 sm:px-4 sm:py-3 shadow-2xs hover:shadow-xs transition-all">
      {/* Top row: Title, Badges, Gateway Status, and Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left Side: Penetration Master Entrance Identity */}
        <div
          onClick={() => {
            printerAudio.playBeep();
            setIsDropdownOpen(!isDropdownOpen);
          }}
          className="flex items-center gap-3 cursor-pointer group"
          title="点击展开/收起穿透模板总入口下拉菜单"
        >
          {/* Penetration Master Badge Icon */}
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-all shrink-0">
            <span className="material-symbols-outlined text-[22px]">layers</span>
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-slate-900 text-sm sm:text-base tracking-tight group-hover:text-amber-700 transition-colors flex items-center gap-1.5">
                <span>穿透模板主入口</span>
                <span className="text-slate-400 font-normal">/</span>
                <span className="text-slate-700 text-xs sm:text-sm font-semibold">7套全景展台</span>
              </span>

              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-mono font-bold leading-none">
                Stitch Design Tokens
              </span>

              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900 text-amber-300 font-mono font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>当前套系: #{suites.findIndex((s) => s.id === activeSuite.id) + 1} {activeSuite.title}</span>
              </span>
            </div>

            <p className="text-slate-500 text-xs font-mono mt-0.5 leading-snug truncate">
              主控枢纽 · 模板切换均经由此处穿透 ➔ 联动罗列经营联别 ({activeSuite.copies.length} 联) ➔ 一级网格 ➔ 二级布局 ➔ 节点大纲树
            </p>
          </div>
        </div>

        {/* Right Side: Quick Action & Showcase Trigger */}
        <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
          {/* Quick suite switcher button */}
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setIsDropdownOpen(!isDropdownOpen);
            }}
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-medium transition-colors cursor-pointer ${
              isDropdownOpen
                ? 'bg-amber-500 text-white border-amber-600 shadow-2xs font-semibold'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
            <span>穿透切换套系</span>
            <span className="material-symbols-outlined text-[14px]">
              {isDropdownOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {/* Full showcase gallery button */}
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onOpenShowcaseModal();
            }}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-800 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">view_carousel</span>
            <span>全景大展台 (7×7)</span>
          </button>
        </div>
      </div>

      {/* Horizontal Fast Switcher Tabs for 7 Master Suites */}
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
        <span className="text-[10px] font-mono text-slate-400 font-bold uppercase shrink-0 mr-1 flex items-center gap-0.5">
          <span className="material-symbols-outlined text-[13px] text-amber-600">hub</span>
          <span>7套主模板:</span>
        </span>

        {suites.map((suite, idx) => {
          const isSelected = suite.id === activeSuite.id;
          return (
            <button
              key={suite.id}
              type="button"
              onClick={() => {
                if (!isSelected) {
                  printerAudio.playBeep();
                  onSelectSuite(suite.id);
                }
              }}
              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2.5 py-1 rounded-xl text-xs font-mono transition-all shrink-0 flex items-center gap-1.5 cursor-pointer border ${
                isSelected
                  ? 'bg-amber-500 text-white border-amber-500 font-bold shadow-2xs ring-1 ring-amber-300'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
              title={`${suite.title} · ${suite.subtitle}`}
            >
              <span className={`text-[10px] font-bold ${isSelected ? 'text-amber-100' : 'text-slate-400'}`}>
                #{idx + 1}
              </span>
              <span className="truncate max-w-[130px]">{suite.title.split('·')[0]}</span>
              <span
                className={`text-[9px] px-1 py-0.2 rounded font-mono ${
                  isSelected ? 'bg-amber-600 text-white' : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                7联
              </span>
            </button>
          );
        })}
      </div>

      {/* Dropdown Menu for Detailed Penetration Switching */}
      {isDropdownOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="col-span-full pb-2 border-b border-slate-100 flex items-center justify-between text-xs font-mono text-slate-500">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-amber-600">tune</span>
              <span>穿透模板主入口 · 选择激活套系 (经营联别与双级结构将即刻重载)</span>
            </span>
            <span className="text-[10px] text-amber-600 font-bold">每套均含 7 个独立业务联别小票</span>
          </div>

          {suites.map((suite, idx) => {
            const isSelected = suite.id === activeSuite.id;
            return (
              <button
                key={suite.id}
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  onSelectSuite(suite.id);
                  setIsDropdownOpen(false);
                }}
                className={`bg-white/70! backdrop-blur-xl! border! border-white/60! text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-amber-50/90 border-amber-400 text-slate-900 ring-2 ring-amber-300 shadow-xs'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                    #{idx + 1} {suite.category}
                  </span>
                  <span
                    className={`text-[9.5px] px-1.5 py-0.5 rounded font-mono font-bold ${
                      isSelected
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isSelected ? '当前激活' : suite.badge}
                  </span>
                </div>
                <div className="font-bold text-xs text-slate-900 mb-1">{suite.title}</div>
                <div className="font-mono text-[10.5px] text-slate-500 line-clamp-1">
                  {suite.subtitle}
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 mt-2 pt-1.5 border-t border-slate-100">
                  <span className="text-amber-700 font-bold">7个业务联别小票</span>
                  <span>{suite.fontType.toUpperCase()} · {suite.fontSizePt}pt</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
