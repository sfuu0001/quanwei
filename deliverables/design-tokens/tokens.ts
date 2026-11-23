/* ============================================================================
 * 设计令牌 · TypeScript 版本
 * 与 tokens.css 一一对应；用于 Canvas / 图表 / 内联样式等拿不到 CSS 变量的场景。
 *
 * 用法：
 *   import { tokens, cssVar } from '@/design/tokens';
 *   ctx.strokeStyle = tokens.color.lineStrong;
 *   ctx.strokeStyle = cssVar('--ds-brand');   // 需要跟随主题时用这个
 * ========================================================================== */

export const tokens = {
  color: {
    /* 墨色 */
    inkStrong: '#1a1a17',
    ink: '#37352f',
    inkBody: '#5a5854',
    inkMuted: '#787774',
    inkDisabled: '#a8a6a1',

    /* 线与面 */
    lineStrong: '#d3d1cb',
    line: '#e6e6e4',
    lineSoft: '#efefed',
    surface: '#ffffff',
    surfaceSub: '#fbfbfa',
    canvas: '#f7f7f5',
    canvasDeep: '#f0efeb',

    /* 品牌 */
    brand: '#2b593f',
    brandHover: '#204430',
    brandSoft: '#edf3ec',
    brandLine: '#c4dcbc',

    /* 状态 */
    danger: '#ba1a1a',
    dangerSoft: '#fdf0ef',
    warn: '#c26d00',
    warnSoft: '#fdf6e3',
    info: '#1c5598',
    infoSoft: '#eef3fa',
    amber: '#ecd9a8',

    /* 反白 */
    onDark: '#ffffff',
    onDarkMuted: 'rgba(255,255,255,0.66)'
  },

  radius: {
    chip: 2,
    control: 3,
    card: 4
  },

  text: {
    '2xs': 9,
    xs: 10,
    sm: 11,
    md: 12,
    lg: 14,
    kpi: 32,
    display: 40
  },

  leading: {
    tight: 1.35,
    body: 1.5
  },

  space: {
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    6: 24,
    8: 32
  },

  weight: {
    normal: 400,
    medium: 500,
    semibold: 600
  }
} as const;

/** 读取 CSS 变量（会带上 px 以外的原值，如颜色字符串） */
export function cssVar(name: string, fallback = ''): string {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** 状态色三件套：底 / 线 / 字，避免每次手拼 rgba */
export const statusTone = {
  brand: { bg: tokens.color.brandSoft, line: tokens.color.brandLine, text: tokens.color.brand },
  danger: { bg: tokens.color.dangerSoft, line: 'rgba(186,26,26,0.28)', text: tokens.color.danger },
  warn: { bg: tokens.color.warnSoft, line: 'rgba(194,109,0,0.28)', text: tokens.color.warn },
  info: { bg: tokens.color.infoSoft, line: 'rgba(28,85,152,0.24)', text: tokens.color.info },
  neutral: { bg: tokens.color.surfaceSub, line: tokens.color.line, text: tokens.color.inkMuted }
} as const;

export type StatusTone = keyof typeof statusTone;
