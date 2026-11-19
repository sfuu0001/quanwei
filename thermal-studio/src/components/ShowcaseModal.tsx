import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { TemplateSuite, AestheticPreset } from '../types/receipt';
import { STITCH_PROJECT_INFO } from '../data/receiptTemplates';
import { printerAudio } from '../utils/audio';

interface ShowcaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  suites: TemplateSuite[];
  activeSuiteId: string;
  onSelectSuite: (suiteId: string) => void;
  presets: AestheticPreset[];
  onSelectPreset: (presetId: string) => void;
}

/** 每张卡片的入场间隔 (秒)：决定「连续向右排列」的波次节奏 */
const CARD_STAGGER = 0.085;
/** 卡片自身从底部弹起的时长 (秒) */
const CARD_DURATION = 0.5;
/** 卡片从底部向上弹出的起始位移 (px) */
const RISE_FROM_Y = 44;
/** 界面加载动画的持续时长 (ms) */
const LOAD_MS = 850;

/**
 * 容器变体：只负责编排子卡片的错峰延迟，自身不产生位移。
 * 子卡片通过 custom={index} 读取自己的序号，形成
 * 「第1张先起 → 第2张 → 第3张换行 → 第4张…」的连续向右波次。
 */
const gridVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: CARD_STAGGER, delayChildren: 0.06 },
  },
};

/** 卡片变体：底部向上弹出 + 渐显（同时轻微放大，增强弹出感） */
const cardVariants = {
  hidden: { opacity: 0, y: RISE_FROM_Y, scale: 0.94 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: index * CARD_STAGGER,
      duration: CARD_DURATION,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  }),
};

/* ------------------------------------------------------------------
 * 卡片内部独立动画细节（热敏打印仿真）
 * 每张卡片在自身落位之后，内部再独立演一遍「出纸 + 逐行显影」：
 *   1) 出纸：小票剪影由底向上被裁出（clip-path inset）
 *   2) 打印头：一条发光扫描线自上而下掠过纸面
 *   3) 逐行显影：抬头横幅 → VIP 行 → 品项行 → 实付总额 → 积分为底
 * delay 全部由「卡片序号 × 内部节拍」推导，故每张卡的内部节奏
 * 与其在网格中的位置严格同相，形成连续向右再向下推进的波次。
 * ------------------------------------------------------------------ */

/** 卡片落位后、开始内部动画的基准延迟 (秒) */
const CARD_LAND = 0.36;
/** 同一张卡内相邻两行的显影间隔 (秒) */
const INK_STAGGER = 0.06;
/** 出纸动画时长 (秒) */
const FEED_DURATION = 0.42;
/** 扫描线掠过时长 (秒) */
const SCAN_DURATION = 0.62;

/** 小票整体「出纸」变体：从底部向上被裁出 */
const receiptFeedVariants = {
  hidden: { clipPath: 'inset(100% 0% 0% 0%)', opacity: 0, y: 10 },
  visible: (cardIndex: number) => ({
    clipPath: 'inset(0% 0% 0% 0%)',
    opacity: 1,
    y: 0,
    transition: {
      delay: cardIndex * CARD_STAGGER + CARD_LAND,
      duration: FEED_DURATION,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  }),
};

/** 打印头扫描线变体：仅在出纸阶段可见地掠过一次 */
const printHeadVariants = {
  hidden: { top: '0%', opacity: 0 },
  visible: (cardIndex: number) => ({
    top: ['0%', '100%'],
    opacity: [0, 0.95, 0.95, 0],
    transition: {
      delay: cardIndex * CARD_STAGGER + CARD_LAND + 0.04,
      duration: SCAN_DURATION,
      ease: 'linear' as const,
      times: [0, 0.12, 0.85, 1],
    },
  }),
};

/** 纸面每一行「显影」变体：自下浮起 + 由淡转浓（热敏墨色渐显） */
const inkLineVariants = {
  hidden: { opacity: 0, y: 5, filter: 'blur(1.6px)' },
  visible: (order: number) => ({
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: {
      delay: order,
      duration: 0.3,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  }),
};

/** 计算某张卡第 order 行的显影延迟：卡片错峰 → 卡片落位 → 逐行节拍 */
const inkDelay = (cardIndex: number, lineIndex: number) =>
  cardIndex * CARD_STAGGER + CARD_LAND + FEED_DURATION + 0.06 + lineIndex * INK_STAGGER;

/**
 * 无障碍兜底：系统开启「减少动态效果」时，一律不播放内部动画，
 * 直接呈现最终态（否则内部元素会停留在 hidden 而永久不可见）。
 */
const INNER_STATIC = { initial: false as const, animate: 'visible' as const };

export const ShowcaseModal: React.FC<ShowcaseModalProps> = ({
  isOpen,
  onClose,
  suites,
  activeSuiteId,
  onSelectSuite,
  presets,
  onSelectPreset,
}) => {
  const prefersReducedMotion = useReducedMotion();
  /** 界面加载阶段：显示加载动画，随后再逐张弹出卡片 */
  const [phase, setPhase] = useState<'loading' | 'reveal'>('loading');
  const [progress, setProgress] = useState(0);
  const timersRef = useRef<number[]>([]);

  // 每次打开界面：重置为加载态 → 跑加载动画 → 切换到逐张弹出态
  useEffect(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];

    if (!isOpen) {
      setPhase('loading');
      setProgress(0);
      return;
    }

    setPhase('loading');
    setProgress(0);

    if (prefersReducedMotion) {
      setPhase('reveal');
      setProgress(100);
      return;
    }

    // 加载进度条平滑推进
    const steps = 20;
    const stepMs = LOAD_MS / steps;
    const progressTimer = window.setInterval(() => {
      setProgress((p) => (p >= 100 ? 100 : Math.min(100, p + 100 / steps)));
    }, stepMs);
    timersRef.current.push(progressTimer);

    const revealTimer = window.setTimeout(() => {
      window.clearInterval(progressTimer);
      setProgress(100);
      setPhase('reveal');
    }, LOAD_MS);
    timersRef.current.push(revealTimer);

    return () => {
      window.clearInterval(progressTimer);
      window.clearTimeout(revealTimer);
    };
  }, [isOpen, prefersReducedMotion]);

  // 卸载时清理全部定时器
  useEffect(
    () => () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    },
    []
  );

  const handleSwitchSuite = (suiteId: string, presetId?: string) => {
    printerAudio.playBeep();
    onSelectSuite(suiteId);
    if (presetId) onSelectPreset(presetId);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="showcase-root"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          <motion.div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden"
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-500 shadow-2xs shrink-0">
                  <span className="material-symbols-outlined text-[22px]">layers</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base whitespace-nowrap">
                      7套小票模板全景展台
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold whitespace-nowrap shrink-0">
                      Stitch Design Tokens
                    </span>
                  </div>
                  <p className="text-slate-500 text-xs mt-0.5 truncate">
                    项目: <span className="font-semibold text-slate-700">{STITCH_PROJECT_INFO.title}</span>{' '}
                    <span className="tabular-nums">(ID: {STITCH_PROJECT_INFO.id})</span> · 穿透主入口总控
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.08, rotate: 90 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.18 }}
                onClick={() => {
                  printerAudio.playBeep();
                  onClose();
                }}
                className="bg-white/70! backdrop-blur-xl! border! border-white/60! w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </motion.button>
            </div>

            {/* Content Body
                注意: 加载态的内层是 absolute 定位，本身不贡献高度；必须给外壳
                兜底最小高度，否则加载动画会被 overflow-hidden 裁掉、弹窗塌陷，
                并在切换到卡片网格时产生高度跳变。 */}
            <div className="flex-1 min-h-[480px] sm:min-h-[560px] overflow-y-auto bg-slate-100/50 relative">
              <AnimatePresence mode="wait">
                {phase === 'loading' ? (
                  /* ---------- 界面加载动画 ---------- */
                  <motion.div
                    key="showcase-loading"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-100/50"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="relative w-16 h-16 flex items-center justify-center">
                      {/* 外扩雷达波纹 */}
                      <motion.span
                        className="absolute inset-0 rounded-full border-2 border-amber-400/50"
                        animate={{ scale: [0.85, 1.35], opacity: [0.7, 0] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                      />
                      {/* 反向波纹 */}
                      <motion.span
                        className="absolute inset-0 rounded-full border-2 border-orange-300/40"
                        animate={{ scale: [0.85, 1.55], opacity: [0.6, 0] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut', delay: 0.45 }}
                      />
                      {/* 核心旋转环 */}
                      <motion.span
                        className="absolute inset-2 rounded-full border-[3px] border-slate-200 border-t-amber-500"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                      />
                      {/* 中心图标心跳 */}
                      <motion.span
                        className="material-symbols-outlined text-[22px] text-amber-600"
                        animate={{ scale: [1, 1.14, 1], opacity: [0.75, 1, 0.75] }}
                        transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                      >
                        layers
                      </motion.span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-800 tracking-wide">
                        正在装载 7 套小票模板全景展台
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        初始化 203 DPI 渲染矩阵 · {Math.round(progress)}%
                      </span>
                    </div>

                    {/* 进度条 */}
                    <div className="w-52 h-1 rounded-full bg-slate-200 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                        style={{ width: `${progress}%` }}
                        transition={{ ease: 'easeOut' }}
                      />
                    </div>

                    {/* 逐张索引小方块 */}
                    <div className="flex items-center gap-1.5">
                      {suites.map((s, i) => (
                        <motion.span
                          key={s.id}
                          className="w-1.5 h-1.5 rounded-full bg-amber-400"
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.15, 0.85] }}
                          transition={{
                            duration: 1.1,
                            repeat: Infinity,
                            ease: 'easeInOut',
                            delay: i * 0.1,
                          }}
                        />
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  /* ---------- 卡片逐张从底部弹出渐显 ---------- */
                  <motion.div
                    key="showcase-grid"
                    className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                    variants={gridVariants}
                    initial="hidden"
                    animate="visible"
                    exit={{ opacity: 0, transition: { duration: 0.18 } }}
                  >
                    {suites.map((suite, index) => {
                      const isActive = suite.id === activeSuiteId;
                      const primaryCopy = suite.copies[0];
                      const matchedPreset =
                        presets.find((p) => p.screenId === suite.screenId) || presets[index];

                      return (
                        <motion.div
                          key={suite.id}
                          custom={index}
                          variants={cardVariants}
                          whileHover={prefersReducedMotion ? undefined : { y: -4 }}
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          role="button"
                          tabIndex={0}
                          aria-label={`穿透载入套系 ${suite.title}`}
                          onClick={() => handleSwitchSuite(suite.id, matchedPreset?.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSwitchSuite(suite.id, matchedPreset?.id);
                            }
                          }}
                          className={`bg-white rounded-xl border flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-lg cursor-pointer transition-[border-color,box-shadow] duration-200 ${
                            isActive
                              ? 'border-amber-500 ring-2 ring-amber-400/50'
                              : 'border-slate-200 hover:border-amber-300'
                          }`}
                        >
                          {/* Card Header */}
                          <div className="p-3.5 border-b border-slate-100 bg-white">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold whitespace-nowrap shrink-0">
                                SCREEN #{index + 1} · {suite.category}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${
                                  isActive
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isActive ? '当前套系' : suite.badge}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                              {suite.title}
                            </h4>
                            <p className="text-slate-500 text-[11px] mt-0.5 truncate">
                              {suite.subtitle}
                            </p>
                            {/* 7 Business Copies Pills */}
                            <div className="mt-2 flex flex-wrap gap-1">
                              {suite.copies.map((c) => (
                                <span
                                  key={c.id}
                                  className="text-[8.5px] px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200/70 text-amber-900 font-medium truncate max-w-[90px]"
                                  title={c.title}
                                >
                                  #{c.number} {c.tag}
                                </span>
                              ))}
                            </div>
                            <div className="mt-2 flex items-center gap-1 text-[9px] text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200/60">
                              <span className="text-slate-500 font-semibold shrink-0">ID:</span>
                              <span className="truncate tabular-nums">{suite.screenId}</span>
                            </div>
                          </div>

                          {/* Mini Receipt Preview Simulation — 带独立「热敏出纸 + 逐行显影」动画 */}
                          <div className="p-3 bg-slate-50/70 border-b border-slate-100 flex justify-center items-center">
                            <div className="relative w-full max-w-[240px]">
                              <motion.div
                                custom={index}
                                variants={receiptFeedVariants}
                                {...(prefersReducedMotion ? INNER_STATIC : {})}
                                data-receipt-paper="true"
                                className="w-full bg-white border border-gray-300 shadow-xs p-2.5 text-[9px] text-gray-800 leading-tight space-y-1.5 select-none"
                                style={{
                                  transformOrigin: 'bottom center',
                                  fontFamily:
                                    suite.fontType === 'serif'
                                      ? "Georgia, 'Songti SC', serif"
                                      : suite.fontType === 'mono'
                                      ? "'JetBrains Mono', monospace"
                                      : 'sans-serif',
                                }}
                              >
                                {/* Mini Header — 抬头横幅（第 1 行显影） */}
                                <motion.div
                                  custom={inkDelay(index, 0)}
                                  variants={inkLineVariants}
                                  data-receipt-line="true"
                                  {...(prefersReducedMotion ? INNER_STATIC : {})}
                                  className={`text-center font-bold py-1 px-1 text-[8.5px] truncate ${
                                    primaryCopy?.nodes[0]?.invertPrint
                                      ? 'bg-black text-white'
                                      : 'border border-black'
                                  }`}
                                >
                                  {primaryCopy?.nodes[0]?.text || suite.title}
                                </motion.div>

                                {/* Mini Node 1 preview — 副标题行（第 2 行显影） */}
                                {primaryCopy?.nodes[1] && (
                                  <motion.div
                                    custom={inkDelay(index, 1)}
                                    variants={inkLineVariants}
                                    data-receipt-line="true"
                                    {...(prefersReducedMotion ? INNER_STATIC : {})}
                                    className="text-center text-[8px] text-gray-600 border-b border-dotted border-gray-400 pb-1 truncate"
                                  >
                                    {primaryCopy.nodes[1]?.text}
                                  </motion.div>
                                )}

                                {/* Mini dishes / items sample — 品项行与总额行（第 3、4 行显影） */}
                                <div className="space-y-0.5 text-[7.5px] text-gray-600 py-0.5">
                                  <motion.div
                                    custom={inkDelay(index, 2)}
                                    variants={inkLineVariants}
                                    data-receipt-line="true"
                                    {...(prefersReducedMotion ? INNER_STATIC : {})}
                                    className="flex justify-between"
                                  >
                                    <span className="truncate max-w-[140px]">
                                      {primaryCopy?.nodes[2]?.text || '品项明细'}
                                    </span>
                                    <span className="font-bold">•••</span>
                                  </motion.div>
                                  <motion.div
                                    custom={inkDelay(index, 3)}
                                    variants={inkLineVariants}
                                    data-receipt-line="true"
                                    {...(prefersReducedMotion ? INNER_STATIC : {})}
                                    className="flex justify-between text-black font-bold"
                                  >
                                    <span>{primaryCopy?.nodes[3]?.text || '应收总计'}</span>
                                  </motion.div>
                                </div>

                                {/* Mini voucher or note — 积分为底行（第 5 行显影） */}
                                {primaryCopy?.nodes[4] && (
                                  <motion.div
                                    custom={inkDelay(index, 4)}
                                    variants={inkLineVariants}
                                    data-receipt-line="true"
                                    {...(prefersReducedMotion ? INNER_STATIC : {})}
                                    className="text-[7px] text-center p-1 bg-gray-50 border border-dashed border-gray-300 truncate"
                                  >
                                    {primaryCopy.nodes[4]?.text}
                                  </motion.div>
                                )}

                                {/* 打印头扫描线：出纸时自上而下掠过纸面 */}
                                <motion.span
                                  custom={index}
                                  variants={printHeadVariants}
                                  {...(prefersReducedMotion
                                    ? { initial: { opacity: 0 }, animate: { opacity: 0 } }
                                    : {})}
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-0 right-0 h-[2px] bg-amber-400 shadow-[0_0_8px_2px_rgba(251,191,36,0.85)]"
                                  style={{ position: 'absolute' }}
                                />
                              </motion.div>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="p-3 bg-white flex items-center gap-2">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSwitchSuite(suite.id, matchedPreset?.id);
                              }}
                              className={`bg-white/70! backdrop-blur-xl! border! border-white/60! flex-1 min-w-0 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                                isActive
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : 'border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[15px] shrink-0">
                                {isActive ? 'check_circle' : 'swap_horiz'}
                              </span>
                              <span className="truncate">
                                {isActive ? '正在编辑此套系' : '穿透载入此套系'}
                              </span>
                            </motion.button>

                            {matchedPreset && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.92 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  printerAudio.playBeep();
                                  onSelectPreset(matchedPreset.id);
                                }}
                                title="仅应用该套系的美学排版令牌 (字体/间距/反显)"
                                className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer transition-colors shrink-0"
                              >
                                <span className="material-symbols-outlined text-[15px]">tune</span>
                              </motion.button>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer info */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                <span className="truncate">
                  穿透主入口统管 7 套模板 · 点击任意卡片即可穿透切换
                </span>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  printerAudio.playBeep();
                  onClose();
                }}
                className="bg-white/70! backdrop-blur-xl! border! border-white/60! px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold cursor-pointer transition-colors shrink-0"
              >
                完成选览
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
