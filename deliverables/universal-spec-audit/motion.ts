/**
 * 通用工业精密控制台规范 · 动效预设
 * -------------------------------------------------------------------------
 * 对照规范 §4.1 的硬指标写成可直接 import 的常量，替换掉各处散落的
 * stiffness: 380 / damping: 26 与 duration-200 的手写值。
 *
 * 规范原文：
 *   全局标准缓动 cubic-bezier(0.22, 1, 0.36, 1)（快起稳停，机械阻尼）
 *   点击缩放 120–140ms
 *   布局状态滑移（共享 layoutId）中等刚度弹簧 stiffness 460~520, damping 34~38
 *   禁止超过 600ms 的慢入场
 */

import type { Transition } from 'motion/react';

/** 全局标准缓动（CSS 侧：var(--ui-ease-standard)） */
export const EASE_STANDARD = [0.22, 1, 0.36, 1] as const;

/** 时长档位（ms） */
export const DURATION = {
  /** 按下缩放：规范 120–140ms */
  press: 0.13,
  /** 常规淡入淡出 / 颜色过渡 */
  quick: 0.18,
  /** 面板展开、抽屉滑入 */
  layout: 0.26,
  /** 镜面扫光：规范 550–650ms */
  sweep: 0.6,
  /** 上限：任何入场都不该超过它 */
  ceiling: 0.6,
} as const;

/** 弹簧：规范 460–520 / 34–38，三种刚度供不同体量选择 */
export const SPRING = {
  /** 小控件（tab 指示块、勾选）—— 偏硬，落位干脆 */
  snap: { type: 'spring', stiffness: 520, damping: 38, mass: 0.6 },
  /** 中体量（卡片位移、侧栏展开）—— 规范基准值 */
  standard: { type: 'spring', stiffness: 480, damping: 36, mass: 0.8 },
  /** 大体量（整页切换、弹层）—— 略软，避免突兀 */
  panel: { type: 'spring', stiffness: 460, damping: 34, mass: 1 },
} as const satisfies Record<string, Transition>;

/** 网格逐项落位（视口感知砌筑，规范 §4.2） */
export const STAGGER = {
  /** 同行相邻单元延迟 45–65ms */
  step: 0.055,
  /** 单次砌筑的入场时长 */
  enter: 0.32,
  /** 单个单元位移距离（px） */
  offsetY: 10,
} as const;

/** 入场单元预设：结合 spring + 淡入上浮 */
export const REVEAL_ITEM: Transition = {
  ...SPRING.standard,
  opacity: { duration: DURATION.quick, ease: EASE_STANDARD },
};

/** SVG 描边绘制（规范 §5）：按真实路径长度驱动，收尾必须清理内联样式 */
export const STROKE_DRAW = {
  /** 单笔画时长 */
  stroke: 0.34,
  /** 同一图标内多笔交错步长 */
  stagger: 0.045,
  /** 总跨度封顶 240ms（规范硬约束） */
  cap: 0.24,
  /** 极短点/线的最小兜底长度 */
  minLength: 2,
} as const;

/** 原生 CSS 版本的过渡串，用于 style 内联或 class */
export const cssTransition = (props = 'all', ms: number = DURATION.quick * 1000) =>
  `${props} ${ms}ms cubic-bezier(0.22, 1, 0.36, 1)`;
