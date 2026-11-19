/**
 * 券面风格令牌映射（2026-11-19）
 *
 * 定案：4 种预设风格 = 4 套令牌映射，不是 4 份 JSX。
 * 列表券卡与设计器预览共用本文件，保证「预览即上线」。
 *
 * 注意：Tailwind 需要静态类名，不能拼接字符串 —— 所以这里全部是完整字面量。
 */
import type { CouponDesignStyle } from '../types/coupon';

export interface CouponFaceTheme {
  /** 主色（面额数字、角标文字） */
  accent: string;
  /** 顶部 2px 语义色条 */
  strip: string;
  /** 面额区底色（空串 = 透明） */
  faceBg: string;
  /** 券卡边框（空串 = 默认 border-border-main） */
  border: string;
  /** 角标底色 */
  badge: string;
  /** 中文名 */
  label: string;
  /** 设计器里的一句话说明 */
  hint: string;
}

export const FACE_THEMES: Record<CouponDesignStyle, CouponFaceTheme> = {
  black_gold: {
    accent: 'text-signal-amber-strong',
    strip: 'bg-signal-amber-strong',
    faceBg: '',
    border: '',
    badge: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber',
    label: '黑金黑曜',
    hint: '深色质感 + 金色面额'
  },
  emerald_fresh: {
    accent: 'text-signal-live-strong',
    strip: 'bg-signal-live',
    faceBg: 'bg-signal-live-surface',
    border: 'border-signal-live-border',
    badge: 'bg-signal-live-surface text-signal-live-text border-signal-live-border',
    label: '森野翠绿',
    hint: '清新绿意，适合蔬食/饮品券'
  },
  ember_orange: {
    accent: 'text-signal-critical-strong',
    strip: 'bg-signal-critical',
    faceBg: 'bg-signal-critical-surface',
    border: 'border-signal-critical-border',
    badge: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border',
    label: '熔岩橙',
    hint: '热烈醒目，适合限时/爆品券'
  },
  minimal_silver: {
    accent: 'text-text-prominent',
    strip: 'bg-text-light-mono',
    faceBg: 'bg-page-bg',
    border: '',
    badge: 'bg-page-bg text-text-secondary border-border-main',
    label: '极简银',
    hint: '克制留白，适合日常通用券'
  },
  custom_image: {
    accent: 'text-white',
    strip: 'bg-white/60',
    faceBg: '',
    border: '',
    badge: 'bg-white/20 text-white border-white/40',
    label: '自定义背景图',
    hint: '上传/粘贴图片作为券底'
  },
  custom_html: {
    accent: 'text-text-prominent',
    strip: 'bg-dark-container',
    faceBg: '',
    border: '',
    badge: 'bg-page-bg text-text-secondary border-border-main',
    label: '自定义 HTML',
    hint: '高级模式：沙箱渲染，仅白名单标签'
  }
};

export const FACE_STYLE_KEYS: CouponDesignStyle[] = [
  'black_gold',
  'emerald_fresh',
  'ember_orange',
  'minimal_silver',
  'custom_image',
  'custom_html'
];

/** 主题色预设（8 色，覆盖常见品牌色） */
export const THEME_COLOR_PRESETS = [
  '#047857', '#10B981', '#0EA5E9', '#0284C7',
  '#B45309', '#EF4444', '#7C3AED', '#111111'
];
