/**
 * couponWalletThemeEngine.ts —— 侧边栏「优惠券包」标签主题色引擎（2026-11-20）
 * ----------------------------------------------------------------------------
 * 商家端可自定义顾客端侧边栏「优惠券包」标签的主题色（默认红色）。
 * - 本地存储：obsidian_coupon_wallet_themes（Record<truckId, { color, updatedAt }>）
 * - 跨端同步：publishDomainChange('menu', { couponWalletThemes }) 实时广播；
 *   刷新后从本地读回（轻量装饰配置，不动 WB 云表 schema）
 * - 顾客端 App.tsx 监听 menu 域 payload.couponWalletThemes 应用远端配色。
 */
import { publishDomainChange } from './realtimeSync';

export const COUPON_WALLET_THEME_KEY = 'obsidian_coupon_wallet_themes';
export const COUPON_WALLET_THEME_EVENT = 'obsidian_coupon_wallet_themes_changed';

/** 顾客端默认主题色：红色（需求 2026-11-20） */
export const DEFAULT_COUPON_WALLET_COLOR = '#FF3B30';

/** 商家端预设色板（与项目工业黑金风协调） */
export const COUPON_WALLET_COLOR_PRESETS: { key: string; label: string; value: string }[] = [
  { key: 'red', label: '经典红', value: '#FF3B30' },
  { key: 'orange', label: '活力橙', value: '#FF9500' },
  { key: 'gold', label: '黑金', value: '#D4A017' },
  { key: 'emerald', label: '翠绿', value: '#10B981' },
  { key: 'purple', label: '紫罗兰', value: '#8B5CF6' },
  { key: 'ink', label: '墨黑', value: '#181818' }
];

export interface CouponWalletTheme {
  color: string;
  updatedAt?: string;
}

type ThemeMap = Record<string, CouponWalletTheme>;

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
}

export function getAllCouponWalletThemes(): ThemeMap {
  try {
    const raw = localStorage.getItem(COUPON_WALLET_THEME_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** 某店的券包标签主题色（无配置/非法值回退默认红） */
export function getCouponWalletColor(truckId: string): string {
  const theme = getAllCouponWalletThemes()[truckId];
  return isHexColor(theme?.color) ? theme.color : DEFAULT_COUPON_WALLET_COLOR;
}

function saveLocalThemes(themes: ThemeMap): void {
  localStorage.setItem(COUPON_WALLET_THEME_KEY, JSON.stringify(themes));
  window.dispatchEvent(new CustomEvent(COUPON_WALLET_THEME_EVENT, { detail: themes }));
}

/** 商家端写入某店主题色：本地落盘 + menu 域跨端广播（顾客端实时生效） */
export function setCouponWalletColor(truckId: string, color: string): void {
  if (!isHexColor(color)) return;
  const themes = getAllCouponWalletThemes();
  themes[truckId] = { color, updatedAt: new Date().toISOString() };
  saveLocalThemes(themes);
  publishDomainChange('menu', { couponWalletThemes: themes });
}

/** 商家端恢复默认红（清除该店自定义） */
export function resetCouponWalletColor(truckId: string): void {
  const themes = getAllCouponWalletThemes();
  delete themes[truckId];
  saveLocalThemes(themes);
  publishDomainChange('menu', { couponWalletThemes: themes });
}

/** 跨端同步入口：远端全量主题覆盖本地（只收合法色值） */
export function applyRemoteCouponWalletThemes(remote: unknown): void {
  if (!remote || typeof remote !== 'object') return;
  const next: ThemeMap = {};
  for (const [truckId, theme] of Object.entries(remote as Record<string, unknown>)) {
    const t = theme as CouponWalletTheme | undefined;
    if (t && isHexColor(t.color)) next[truckId] = { color: t.color, updatedAt: t.updatedAt };
  }
  saveLocalThemes(next);
}
