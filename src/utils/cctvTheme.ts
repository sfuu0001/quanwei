/**
 * CCTV 主题偏好 (2026-10-01)
 * ---------------------------------------------------------------------------
 * 三套深色主题（令牌取值见 design-tokens/cctvDarkTokens.css）：
 *   steel    常规工控（默认，即原视觉）
 *   night    夜班护眼（降蓝光/降饱和，面层微暖）
 *   contrast 强光高对比（户外餐车白天直射光）
 * 实现：写 html[data-cctv-theme]，persist 到 localStorage；支持 URL ?cctv=night 便于无头对比。
 */
export type CctvTheme = 'steel' | 'night' | 'contrast';

export const CCTV_THEME_KEY = 'obsidian_cctv_theme';

export const CCTV_THEMES: { id: CctvTheme; label: string; desc: string }[] = [
  { id: 'steel', label: '常规', desc: '常规工控深色（默认）：冷调黝黑 + 信号蓝 #3bb4fe' },
  { id: 'night', label: '夜班', desc: '夜班护眼：降低蓝光与高饱和，面层微暖，长时间盯屏更舒适' },
  { id: 'contrast', label: '强光', desc: '强光高对比：面层更深、线条更亮，户外白天直射光下可读' }
];

export function readCctvTheme(): CctvTheme {
  try {
    const fromUrl = new URLSearchParams(location.search).get('cctv');
    if (fromUrl === 'steel' || fromUrl === 'night' || fromUrl === 'contrast') return fromUrl;
    const saved = localStorage.getItem(CCTV_THEME_KEY);
    if (saved === 'steel' || saved === 'night' || saved === 'contrast') return saved as CctvTheme;
  } catch { /* 隐私模式等 */ }
  return 'steel';
}

export function applyCctvTheme(theme: CctvTheme): void {
  try {
    document.documentElement.dataset.cctvTheme = theme;
    localStorage.setItem(CCTV_THEME_KEY, theme);
  } catch { /* ignore */ }
}
