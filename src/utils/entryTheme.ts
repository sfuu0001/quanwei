/**
 * entryTheme.ts —— 食客端入口页主题系统（2026-12-01 P2）
 * ---------------------------------------------------------------------------
 * remix ThemeScope 模式迁移（obs 化 + 容器级作用域）：
 *  - Tailwind v4 的 bg-obs-* / text-obs-* 等工具类编译为 var(--color-obs-*) 引用，
 *    在入口页容器 style 上覆盖这些变量 → 容器内换肤、容器外（点餐/规格页）零污染；
 *  - 中性色板 6 令牌可换肤；obs-green / obs-amber 是状态语义色（在线/优惠），
 *    预设不改、拾色器允许用户手动覆盖（自由度给用户，语义安全留给默认）；
 *  - 存储 obsidian_entry_theme::<truckId> 按车隔离；总部下发层 '*' 需 isHqSession；
 *  - 读合并：门店层 > 总部层 > 预设默认；
 *  - normalize（越权审计 V6）：hex 正则钳制、枚举钳制、圆角 0-24 钳制。
 */

import { isHqSession } from './craftTemplateStore';
import { guardTruckWrite } from './truckWriteGuard';
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import type { CSSProperties } from 'react';

export type EntryFontMode = 'modern' | 'serif' | 'mono';
export type EntryHeadingWeight = 600 | 700 | 800 | 900;

export interface EntryThemeColors {
  /** 页面底色 → --color-obs-bg */
  pageBg: string;
  /** 卡片/次级浅底 → --color-obs-surface */
  surfaceBg: string;
  /** 徽章/浅底 → --color-obs-chip */
  chipBg: string;
  /** 主文字 → --color-obs-ink */
  textColor: string;
  /** 次文字 → --color-obs-muted */
  mutedColor: string;
  /** 边框 → --color-obs-border */
  borderColor: string;
}

export interface EntryThemeConfig {
  /** 预设 id（切换预设整板覆盖中性色 + 半径/字重/字体） */
  presetId: string;
  colors: EntryThemeColors;
  /** 卡片主圆角 0-24px（按比例生成全套 --radius-*） */
  cardRadius: number;
  /** 标题字重（--font-weight-bold 覆盖） */
  headingWeight: EntryHeadingWeight;
  /** 展示字体族（--font-display 覆盖） */
  fontMode: EntryFontMode;
}

export interface EntryThemePreset {
  id: string;
  label: string;
  desc: string;
  colors: EntryThemeColors;
  cardRadius: number;
  headingWeight: EntryHeadingWeight;
  fontMode: EntryFontMode;
}

/** 5 套 obs 化预设（中性色板；状态语义色 obs-green/amber 不随预设） */
export const ENTRY_THEME_PRESETS: EntryThemePreset[] = [
  {
    id: 'obsidian-black', label: '曜夜黑金', desc: '纯白底 + 墨黑高对比（出厂默认）',
    colors: { pageBg: '#FFFFFF', surfaceBg: '#F7F8FA', chipBg: '#F2F4F7', textColor: '#0F131A', mutedColor: '#6B7280', borderColor: '#E5E7EB' },
    cardRadius: 4, headingWeight: 700, fontMode: 'modern'
  },
  {
    id: 'terracotta-clay', label: '赤陶暖陶', desc: '暖米纸底 + 陶土棕墨',
    colors: { pageBg: '#FAF3EA', surfaceBg: '#F4E9DB', chipBg: '#EFE2D0', textColor: '#3B2A1E', mutedColor: '#8A7263', borderColor: '#E2D3BF' },
    cardRadius: 12, headingWeight: 700, fontMode: 'serif'
  },
  {
    id: 'bamboo-celadon', label: '松烟青竹', desc: '淡青竹纸 + 苍松墨',
    colors: { pageBg: '#F1F5EF', surfaceBg: '#E6EFE6', chipBg: '#DFE9DE', textColor: '#1F3324', mutedColor: '#6F8377', borderColor: '#CFDCCB' },
    cardRadius: 16, headingWeight: 600, fontMode: 'serif'
  },
  {
    id: 'ink-indigo', label: '靛蓝手作', desc: '冷白棉麻 + 蓝染墨',
    colors: { pageBg: '#F7F8FB', surfaceBg: '#EEF0F6', chipBg: '#E8EAF2', textColor: '#14192E', mutedColor: '#6B7290', borderColor: '#D5D8E6' },
    cardRadius: 8, headingWeight: 700, fontMode: 'modern'
  },
  {
    id: 'midnight-stall', label: '曜夜大排档', desc: '深炭底 + 银白高对比（夜摊暗色）',
    colors: { pageBg: '#14161A', surfaceBg: '#1C1F26', chipBg: '#22262E', textColor: '#E8EAF0', mutedColor: '#9AA1AD', borderColor: '#2C313A' },
    cardRadius: 10, headingWeight: 800, fontMode: 'mono'
  }
];

export const DEFAULT_ENTRY_THEME: EntryThemeConfig = {
  presetId: 'obsidian-black',
  colors: ENTRY_THEME_PRESETS[0].colors,
  cardRadius: ENTRY_THEME_PRESETS[0].cardRadius,
  headingWeight: ENTRY_THEME_PRESETS[0].headingWeight,
  fontMode: ENTRY_THEME_PRESETS[0].fontMode
};

/** 展示字体族（覆盖 --font-display；不额外引入 Google Fonts，走系统字体栈） */
const FONT_STACKS: Record<EntryFontMode, string> = {
  modern: "var(--font-display, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', sans-serif)",
  serif: "'Songti SC', 'Noto Serif SC', Georgia, 'STSong', serif",
  mono: "'Source Code Pro', 'MiSans', ui-monospace, SFMono-Regular, Menlo, monospace"
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_RE.test(raw.trim())) return raw.trim().toLowerCase();
  return fallback.toLowerCase();
}

/** normalize（V6）：hex 钳制、枚举钳制、半径 0-24、非法字段回退预设默认 */
export function normalizeEntryTheme(raw: unknown): EntryThemeConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ENTRY_THEME, colors: { ...DEFAULT_ENTRY_THEME.colors } };
  const r = raw as Partial<EntryThemeConfig>;
  const d = DEFAULT_ENTRY_THEME;
  const c = (r.colors && typeof r.colors === 'object' ? r.colors : {}) as Partial<EntryThemeColors>;
  const preset = ENTRY_THEME_PRESETS.find((p) => p.id === r.presetId) || ENTRY_THEME_PRESETS[0];
  return {
    presetId: preset.id,
    colors: {
      pageBg: sanitizeHex(c.pageBg, preset.colors.pageBg),
      surfaceBg: sanitizeHex(c.surfaceBg, preset.colors.surfaceBg),
      chipBg: sanitizeHex(c.chipBg, preset.colors.chipBg),
      textColor: sanitizeHex(c.textColor, preset.colors.textColor),
      mutedColor: sanitizeHex(c.mutedColor, preset.colors.mutedColor),
      borderColor: sanitizeHex(c.borderColor, preset.colors.borderColor)
    },
    cardRadius: typeof r.cardRadius === 'number' && Number.isFinite(r.cardRadius)
      ? Math.min(24, Math.max(0, Math.round(r.cardRadius)))
      : preset.cardRadius,
    headingWeight: ([600, 700, 800, 900] as EntryHeadingWeight[]).includes(r.headingWeight as EntryHeadingWeight)
      ? (r.headingWeight as EntryHeadingWeight)
      : preset.headingWeight,
    fontMode: (['modern', 'serif', 'mono'] as EntryFontMode[]).includes(r.fontMode as EntryFontMode)
      ? (r.fontMode as EntryFontMode)
      : preset.fontMode
  };
}

/** 由基础半径 R 生成全套圆角令牌（remix 比例公式，remix 注明的圆点/票根 rounded-full 不受影响） */
function radiusSet(r: number): Record<string, string> {
  const px = (n: number) => `${Math.round(n)}px`;
  return {
    '--radius-xs': px(r * 0.125),
    '--radius-sm': px(r * 0.25),
    '--radius-md': px(r * 0.375),
    '--radius-lg': px(r * 0.5),
    '--radius-xl': px(r * 0.75),
    '--radius-2xl': px(r),
    '--radius-3xl': px(r * 1.5)
  };
}

/** 生成容器级 CSS 变量 style（只覆盖入口页子树消费的令牌；不触碰 :root 全局） */
export function getEntryThemeScopeStyle(theme: EntryThemeConfig): CSSProperties {
  const style: Record<string, string> = {
    '--color-obs-bg': theme.colors.pageBg,
    '--color-obs-surface': theme.colors.surfaceBg,
    '--color-obs-chip': theme.colors.chipBg,
    '--color-obs-ink': theme.colors.textColor,
    '--color-obs-muted': theme.colors.mutedColor,
    '--color-obs-border': theme.colors.borderColor,
    '--font-weight-bold': String(theme.headingWeight),
    '--font-display': FONT_STACKS[theme.fontMode],
    ...radiusSet(theme.cardRadius)
  };
  return style as CSSProperties;
}

/* ---------------- 存储与鉴权（对齐 entrySectionLayout 模式） ---------------- */

const THEME_KEY_PREFIX = 'obsidian_entry_theme';
const themeKey = (truckId: string) => `${THEME_KEY_PREFIX}::${truckId}`;

function readThemeRaw(truckId: string): EntryThemeConfig | null {
  const raw = safeGetStorage<unknown>(themeKey(truckId), null);
  return raw ? normalizeEntryTheme(raw) : null;
}

/** 读取入口页主题（读合并：门店层 > 总部下发层 '*' > 预设默认；读不鉴权） */
export function getEntryTheme(truckId: string): EntryThemeConfig {
  const store = readThemeRaw(truckId);
  if (store) return store;
  const hq = readThemeRaw('*');
  if (hq) return hq;
  return { ...DEFAULT_ENTRY_THEME, colors: { ...DEFAULT_ENTRY_THEME.colors } };
}

/** 保存入口页主题（V4 写鉴权 + 总部层 isHqSession；成功广播 truck 域实时联动） */
export function saveEntryTheme(truckId: string, theme: EntryThemeConfig): boolean {
  const isHqLayer = truckId === '*';
  if (isHqLayer && !isHqSession()) {
    guardTruckWrite('*', '入口页主题总部下发（非总部会话）');
    return false;
  }
  if (!guardTruckWrite(isHqLayer ? '*' : truckId, '入口页主题写入')) return false;
  safeSetStorage(themeKey(truckId), normalizeEntryTheme(theme));
  publishDomainChange('truck', { scope: 'entryTheme', truckId });
  return true;
}

/** 删除指定车主题（回退总部层/预设默认） */
export function resetEntryTheme(truckId: string): boolean {
  const isHqLayer = truckId === '*';
  if (isHqLayer && !isHqSession()) {
    guardTruckWrite('*', '入口页主题总部层重置（非总部会话）');
    return false;
  }
  if (!guardTruckWrite(isHqLayer ? '*' : truckId, '入口页主题重置')) return false;
  try {
    window.localStorage.removeItem(themeKey(truckId));
  } catch { /* 隐私模式忽略 */ }
  publishDomainChange('truck', { scope: 'entryTheme', truckId });
  return true;
}
