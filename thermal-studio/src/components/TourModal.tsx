import React, { useState } from 'react';
import { printerAudio } from '../utils/audio';

interface TourModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    step: 1,
    title: '1. 经营联别体系 (7 Copies)',
    tag: 'ESC/POS MULTI-TIER',
    desc: '系统预置餐饮与零售全链路的 7 套联别体系：堂食桌台联、顾客自提联、外卖专送联、档口拆单联、传菜复核总联、交接班对账联与硬件自检诊断联。点击左侧卡片即可秒级切换对应的票据排版与数据架构。',
    tip: '每套联别具备专属的点阵构件拓扑与切刀走纸逻辑。',
  },
  {
    step: 2,
    title: '2. 节点大纲数控 (DOM Tree) & 1-Click 字符集',
    tag: 'TREE & GLYPHS',
    desc: '数控大纲完整映射热敏票据的构件树（Logo BMP、桌号横幅 TXT、菜品矩阵 GRID、二维码 QR2D 等）。底部提供 GB18030 专用热敏字符集（✦ ♛ ★ ♥ ✂ ⚡ ☎ ☕ ❖），支持一键点击注入剪贴板与缓冲区。',
    tip: '点击大纲中的任意节点，中央画布将高亮跟随，并同步在右侧 Inspector 展开调校。',
  },
  {
    step: 3,
    title: '3. 203 DPI 硬件光栅仿真视口 (WYSIWYG)',
    tag: '203 DPI DOT-MATRIX',
    desc: '以 0.125mm 物理点径精确实时仿真 576 DOTS (80mm) 或 384 DOTS (58mm) 热敏打印效果。标尺清晰标注 4mm/3mm 物理死区与有效打样幅宽，支持顶部/底部撕纸齿孔及点阵光栅拟真纹理。',
    tip: '点击视口中的构件（如桌号横幅、菜品、VIP卡、副券），即可直接唤起属性编辑器！',
  },
  {
    step: 4,
    title: '4. 美学预设库 (8 Presets)',
    tag: 'AESTHETIC STYLES',
    desc: '精选 8 种高品质热敏票据美学：黑曜精酿·居中殿堂、左翼包豪斯·极简、右岸法式·账单画廊、礼券邮票·副券营销、黑金尊享·会员私享、后厨暴风·巨字防漏等。支持保存自定义预设与一键重置。',
    tip: '预设自动匹配点阵字库（黑体/等宽/衬线）与反白对齐参数。',
  },
  {
    step: 5,
    title: '5. 物理微调阻尼参数与节点调校 (Mechanical & Inspector)',
    tag: 'MECHANICAL SLIDERS',
    desc: '提供工业级物理微调控制：字号阻尼（7~13pt / 24x24 dot）、单号 1x/2x/3x 倍率放大、行间距、左右留白（mm）、顶部留白与走纸切刀预留。Node Inspector 支持实时文案改写、变量注入、ESC E 粗体强化与 GS B 反白高亮。',
    tip: '点击顶部【实物打样】即可体验真实的步进电机发声走纸与半切刀动画！',
  },
];

export const TourModal: React.FC<TourModalProps> = ({ isOpen, onClose }) => {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);

  if (!isOpen) return null;

  const current = TOUR_STEPS[currentStepIdx];
  const isFirst = currentStepIdx === 0;
  const isLast = currentStepIdx === TOUR_STEPS.length - 1;

  const handleNext = () => {
    printerAudio.playBeep();
    if (!isLast) {
      setCurrentStepIdx((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    printerAudio.playBeep();
    if (!isFirst) {
      setCurrentStepIdx((prev) => prev - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 font-sans">
      <div className="bg-white border border-slate-200/90 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-slate-700">checklist</span>
            <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
              THERMAL STUDIO 巡检漫游指引 ({currentStepIdx + 1} / {TOUR_STEPS.length})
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

        {/* Content */}
        <div className="p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              {current.tag}
            </span>
            <div className="flex items-center gap-1">
              {TOUR_STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`w-2 h-2 rounded-full transition-all ${
                    i === currentStepIdx ? 'bg-slate-700 w-4' : 'bg-slate-200'
                  }`}
                ></span>
              ))}
            </div>
          </div>

          <h3 className="text-base font-bold text-slate-800 mt-1 font-mono">
            {current.title}
          </h3>

          <p className="text-xs text-slate-600 leading-relaxed">
            {current.desc}
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start gap-2 text-xs text-slate-600 mt-2 font-mono">
            <span className="material-symbols-outlined text-[16px] text-slate-700 shrink-0 mt-0.5">
              lightbulb
            </span>
            <span>{current.tip}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            disabled={isFirst}
            onClick={handlePrev}
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium transition-colors ${
              isFirst
                ? 'opacity-40 cursor-not-allowed text-slate-400'
                : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
            }`}
          >
            上一步
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-4 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 transition-colors cursor-pointer shadow-xs"
          >
            {isLast ? '完成漫游' : '下一步'}
          </button>
        </div>
      </div>
    </div>
  );
};
