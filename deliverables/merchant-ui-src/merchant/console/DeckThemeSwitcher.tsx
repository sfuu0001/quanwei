/**
 * 工业副本主题切换器 (Deck Theme Switcher) — 2026-10-01
 * ---------------------------------------------------------------------------
 * 三套工业副本配色（同一套令牌名，不同取值）即时换肤：
 *   steel 冷钢工业（默认）· mono 单色工业 · warm 暖调工业
 * 实现：写 html[data-deck-theme]，由 operationsDeckTokens.css 的覆盖层接管；
 *      持久化到 localStorage；支持 URL ?deck=mono 供无头渲染对比与排障。
 * 零影响：纯展示层换肤，不触碰任何业务逻辑与数据结构。
 */
import { useEffect, useState } from 'react';

export type DeckTheme = 'steel' | 'mono' | 'warm';

export const DECK_THEME_KEY = 'obsidian_deck_theme';

export const DECK_THEMES: { id: DeckTheme; label: string; desc: string }[] = [
  { id: 'steel', label: '冷钢', desc: '冷钢工业（默认）：冷灰中性系 + 品牌蓝 #0a5c86，仪表盘级扁平高对比' },
  { id: 'mono', label: '单色', desc: '单色工业：全无彩石墨灰，颜色只用于报警状态，丝印级克制' },
  { id: 'warm', label: '暖调', desc: '暖调工业：延续 v1 暖灰基调与 #006494，仅统一状态语义' },
];

function readInitialTheme(): DeckTheme {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('deck');
    if (fromUrl === 'steel' || fromUrl === 'mono' || fromUrl === 'warm') return fromUrl;
    const saved = localStorage.getItem(DECK_THEME_KEY);
    if (saved === 'steel' || saved === 'mono' || saved === 'warm') return saved as DeckTheme;
  } catch { /* 隐私模式等 */ }
  return 'steel';
}

export function applyDeckTheme(theme: DeckTheme): void {
  try {
    document.documentElement.dataset.deckTheme = theme;
    localStorage.setItem(DECK_THEME_KEY, theme);
  } catch { /* ignore */ }
}

export const DeckThemeSwitcher: React.FC = () => {
  const [theme, setTheme] = useState<DeckTheme>(() => readInitialTheme());

  useEffect(() => {
    applyDeckTheme(theme);
  }, [theme]);

  return (
    <div
      className="inline-flex items-center gap-1 p-0.5 rounded-[3px] border border-deck-line-1 bg-deck-surface-2"
      title="工业副本配色主题（同一套令牌，即时换肤）"
    >
      <span className="material-symbols-outlined text-[12px] text-deck-ink-3 pl-1">palette</span>
      {DECK_THEMES.map((t) => {
        const active = theme === t.id;
        return (
          <button
            key={t.id}
            type="button"
            title={t.desc}
            aria-pressed={active}
            onClick={() => setTheme(t.id)}
            className={`deck-btn deck-btn-2xs cursor-pointer transition-colors ${
 active
 ? 'bg-deck-brand text-deck-ink-inv'
 : 'text-deck-ink-2 hover:bg-deck-surface-0'
 }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
};
