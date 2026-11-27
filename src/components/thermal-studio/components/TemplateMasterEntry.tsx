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
    <div className="relative w-full bg-white border border-[#E2E2DF]/90 rounded-2xl p-3 sm:px-4 sm:py-3 shadow-2xs hover:shadow-xs transition">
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
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#c26d00] to-[#a85b00] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition shrink-0">
            <span className="material-symbols-outlined text-[22px]">layers</span>
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-[#111827] text-sm sm:text-base tracking-tight group-hover:text-[#8f4d00] transition-colors flex items-center gap-1.5">
                <span>穿透模板主入口</span>
                <span className="text-[#A8A6A1] font-normal">/</span>
                <span className="text-[#5A5854] text-xs sm:text-sm font-semibold">7套全景展台</span>
              </span>

              <span className="px-2 py-0.5 rounded-full bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] text-[10px] tabular-nums font-bold leading-none">
                Stitch Design Tokens
              </span>

              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#111827] text-[#dcbd7e] tabular-nums font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76] animate-pulse"></span>
                <span>当前套系: #{suites.findIndex((s) => s.id === activeSuite.id) + 1} {activeSuite.title}</span>
              </span>
            </div>

            <p className="text-[#8A9096] text-xs tabular-nums mt-0.5 leading-snug truncate">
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs tabular-nums font-medium transition-colors cursor-pointer ${
              isDropdownOpen
                ? 'bg-[#c26d00] text-white border-[#a85b00] shadow-2xs font-semibold'
                : 'bg-[#FCFCFB] hover:bg-[#F6F6F4] border-[#E2E2DF] text-[#5A5854]'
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
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#111827] hover:bg-[#37352F] text-[#dcbd7e] border border-[#37352F] text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">view_carousel</span>
            <span>全景大展台 (7×7)</span>
          </button>
        </div>
      </div>

      {/* Horizontal Fast Switcher Tabs for 7 Master Suites */}
      <div className="mt-2.5 pt-2.5 border-t border-[#F6F6F4] flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
        <span className="text-[10px] tabular-nums text-[#A8A6A1] font-bold uppercase shrink-0 mr-1 flex items-center gap-0.5">
          <span className="material-symbols-outlined text-[13px] text-[#a85b00]">hub</span>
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
              className={`px-2.5 py-1 rounded-xl text-xs tabular-nums transition shrink-0 flex items-center gap-1.5 cursor-pointer border ${
                isSelected
                  ? 'bg-[#c26d00] text-white border-[#c26d00] font-bold shadow-2xs ring-1 ring-[#dcbd7e]'
                  : 'bg-[#FCFCFB] hover:bg-[#F6F6F4] text-[#5A5854] border-[#E2E2DF]'
              }`}
              title={`${suite.title} · ${suite.subtitle}`}
            >
              <span className={`text-[10px] font-bold ${isSelected ? 'text-[#f7e9c9]' : 'text-[#A8A6A1]'}`}>
                #{idx + 1}
              </span>
              <span className="truncate max-w-[130px]">{suite.title.split('·')[0]}</span>
              <span
                className={`text-[9px] px-1 py-0.2 rounded tabular-nums ${
                  isSelected ? 'bg-[#a85b00] text-white' : 'bg-[#E2E2DF]/80 text-[#71767B]'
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
        <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-white border border-[#E2E2DF] rounded-2xl shadow-2xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 animate-in fade-in slide-in-from-top-2 duration-fast">
          <div className="col-span-full pb-2 border-b border-[#F6F6F4] flex items-center justify-between text-xs tabular-nums text-[#8A9096]">
            <span className="font-bold text-[#37352F] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#a85b00]">tune</span>
              <span>穿透模板主入口 · 选择激活套系 (经营联别与双级结构将即刻重载)</span>
            </span>
            <span className="text-[10px] text-[#a85b00] font-bold">每套均含 7 个独立业务联别小票</span>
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
                className={`text-left p-3 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-[#fdf6e3]/90 border-[#c99b3a] text-[#111827] ring-2 ring-[#dcbd7e] shadow-xs'
                    : 'bg-white hover:bg-[#FCFCFB] border-[#E2E2DF] text-[#5A5854] hover:border-[#D3D1CB]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#5A5854]">
                    #{idx + 1} {suite.category}
                  </span>
                  <span
                    className={`text-[9.5px] px-1.5 py-0.5 rounded tabular-nums font-bold ${
                      isSelected
                        ? 'bg-[#c26d00] text-white'
                        : 'bg-[#F6F6F4] text-[#8A9096]'
                    }`}
                  >
                    {isSelected ? '当前激活' : suite.badge}
                  </span>
                </div>
                <div className="font-bold text-xs text-[#111827] mb-1">{suite.title}</div>
                <div className="tabular-nums text-[10.5px] text-[#8A9096] line-clamp-1">
                  {suite.subtitle}
                </div>
                <div className="flex items-center justify-between text-[9px] tabular-nums text-[#A8A6A1] mt-2 pt-1.5 border-t border-[#F6F6F4]">
                  <span className="text-[#8f4d00] font-bold">7个业务联别小票</span>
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
