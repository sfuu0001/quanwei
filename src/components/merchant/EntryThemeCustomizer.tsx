/**
 * EntryThemeCustomizer —— 食客首屏外观定制器（2026-12-01 P2）
 * ----------------------------------------------------------------------------
 * remix MerchantThemeCustomizer 精简移植：5 套 obs 预设 + 6 中性色拾色器 +
 * 卡片圆角档位 + 标题字重 + 字体族 3 档 + 实时预览卡。
 * 即改即存（saveEntryTheme：V4 守卫 + 按车隔离 + HQ 下发层鉴权 + 广播联动）。
 * 诚实边界：obs-green / obs-amber 为状态语义色（在线/优惠），不随预设与拾色器更换；
 * 展示字体走系统字体栈（不引入 Google Fonts 预载成本），衬线/等宽为系统回退栈。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Palette, RotateCcw, ShieldAlert } from 'lucide-react';
import {
  ENTRY_THEME_PRESETS,
  getEntryTheme,
  getEntryThemeScopeStyle,
  normalizeEntryTheme,
  resetEntryTheme,
  saveEntryTheme,
  type EntryFontMode,
  type EntryHeadingWeight,
  type EntryThemeConfig
} from '../../utils/entryTheme';
import { canWriteTruck } from '../../utils/truckWriteGuard';

const COLOR_FIELDS: Array<{ key: 'pageBg' | 'surfaceBg' | 'chipBg' | 'textColor' | 'mutedColor' | 'borderColor'; label: string }> = [
  { key: 'pageBg', label: '页面底色' },
  { key: 'surfaceBg', label: '卡片浅底' },
  { key: 'chipBg', label: '徽章底' },
  { key: 'textColor', label: '主文字' },
  { key: 'mutedColor', label: '次文字' },
  { key: 'borderColor', label: '边框' }
];

const RADIUS_OPTIONS = [0, 4, 8, 12, 16, 24];
const WEIGHT_OPTIONS: EntryHeadingWeight[] = [600, 700, 800, 900];
const FONT_OPTIONS: Array<{ id: EntryFontMode; label: string }> = [
  { id: 'modern', label: '现代黑体' },
  { id: 'serif', label: '衬线书卷' },
  { id: 'mono', label: '机能等宽' }
];

interface EntryThemeCustomizerProps {
  truckId: string;
  showToast?: (msg: string) => void;
}

export const EntryThemeCustomizer: React.FC<EntryThemeCustomizerProps> = ({ truckId, showToast }) => {
  const [theme, setTheme] = useState<EntryThemeConfig>(() => getEntryTheme(truckId));

  /* 切车重读（参数化，不残留上一车编辑态） */
  useEffect(() => {
    setTheme(getEntryTheme(truckId));
  }, [truckId]);

  const gate = useMemo(() => canWriteTruck(truckId), [truckId]);
  const readonly = !gate.allowed;

  const persist = (next: EntryThemeConfig, actionLabel: string) => {
    const cleaned = normalizeEntryTheme(next);
    if (saveEntryTheme(truckId, cleaned)) {
      setTheme(cleaned);
      showToast?.(`${actionLabel}已实时下发食客端`);
    } else {
      showToast?.(`${actionLabel}被拒：无该餐车写权限（已留痕审计）`);
    }
  };

  const applyPreset = (presetId: string) => {
    if (readonly) return;
    const p = ENTRY_THEME_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    persist({ presetId: p.id, colors: { ...p.colors }, cardRadius: p.cardRadius, headingWeight: p.headingWeight, fontMode: p.fontMode }, `预设「${p.label}」`);
  };

  const setColor = (key: typeof COLOR_FIELDS[number]['key'], hex: string) => {
    if (readonly) return;
    persist({ ...theme, colors: { ...theme.colors, [key]: hex } }, '主题配色');
  };

  const setOption = <K extends 'cardRadius' | 'headingWeight' | 'fontMode'>(key: K, value: EntryThemeConfig[K]) => {
    if (readonly) return;
    persist({ ...theme, [key]: value }, '主题参数');
  };

  const reset = () => {
    if (readonly) return;
    if (resetEntryTheme(truckId)) {
      setTheme(getEntryTheme(truckId));
      showToast?.('主题已恢复预设默认');
    } else {
      showToast?.('重置被拒：无该餐车写权限（已留痕审计）');
    }
  };

  const previewStyle = getEntryThemeScopeStyle(theme);
  const segBtn = (active: boolean) =>
    `px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${active ? 'bg-[#244c35] text-white' : 'text-[#5b6168] hover:bg-[#f2f1ee]'}`;

  return (
    <div className="mt-4 pt-4 border-t border-[#eceae6] space-y-2.5" data-testid="entry-theme-customizer">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#244c35]">
          <Palette className="w-3.5 h-3.5" />
          外观样式
          <span className="font-normal text-[#8A9096]">· 预设 / 配色 / 圆角 / 字重 / 字体，即改即存</span>
        </div>
        <button
          type="button"
          onClick={reset}
          disabled={readonly}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-console border text-[10px] font-semibold ${readonly ? 'border-[#e8e6e2] text-[#b6babd] cursor-not-allowed' : 'border-[#d3d1cb] text-[#5b6168] hover:border-[#2b593f] hover:text-[#2b593f] cursor-pointer'}`}
          title="恢复预设默认"
        >
          <RotateCcw className="w-3 h-3" />
          重置
        </button>
      </div>

      {!gate.allowed && (
        <div className="flex items-start gap-1.5 p-2 rounded-console bg-[#fdf3f2] border border-[#f3c8c4] text-[10px] text-[#a94a42]" data-testid="entry-theme-locked">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{gate.reason}——外观定制只读。请用本车归属账号或总部账号（scope=all）登录后操作。</span>
        </div>
      )}

      {/* 实时预览卡（同 getEntryThemeScopeStyle 变量，所见即所得） */}
      <div style={previewStyle} className="rounded-sm border p-3 space-y-2" data-testid="entry-theme-preview">
        <div className="flex items-center justify-between">
          <span className="font-customer-mono text-[9px] font-bold uppercase tracking-wider text-obs-green">实时效果预览</span>
          <span className="px-1.5 py-0.5 rounded-sm bg-obs-chip text-[9px] font-bold text-obs-ink">徽章 · {theme.presetId}</span>
        </div>
        <div className="font-display text-[16px] font-bold text-obs-ink leading-tight">招牌标题 —— {ENTRY_THEME_PRESETS.find((p) => p.id === theme.presetId)?.label}</div>
        <p className="text-[11px] text-obs-muted">次级文字：卖点短语 · 营业时间 · 排期摘要</p>
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-1 rounded-sm bg-obs-ink text-white text-[10px] font-bold">主按钮</span>
          <span className="px-2 py-1 rounded-sm border border-obs-border bg-obs-surface text-[10px] font-semibold text-obs-ink">次按钮</span>
        </div>
      </div>

      {/* 预设 */}
      <div>
        <div className="text-[10px] font-bold text-[#5b6168] mb-1">风格预设</div>
        <div className="grid grid-cols-5 gap-1.5">
          {ENTRY_THEME_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              disabled={readonly}
              title={p.desc}
              className={`rounded-console border p-1.5 text-center disabled:cursor-not-allowed ${theme.presetId === p.id ? 'border-[#2b593f] ring-1 ring-[#2b593f]' : 'border-[#d3d1cb]'} ${readonly ? 'opacity-50' : 'cursor-pointer hover:border-[#2b593f]'}`}
            >
              <span className="flex gap-0.5 justify-center mb-1">
                {[p.colors.pageBg, p.colors.surfaceBg, p.colors.textColor].map((c) => (
                  <span key={c} className="w-2.5 h-2.5 rounded-sm border border-black/10" style={{ background: c }} />
                ))}
              </span>
              <span className="text-[9px] font-bold text-[#121212] block truncate">{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 配色拾色器 */}
      <div>
        <div className="text-[10px] font-bold text-[#5b6168] mb-1">中性配色（状态色绿/琥珀保持语义不随换肤）</div>
        <div className="grid grid-cols-3 gap-1.5">
          {COLOR_FIELDS.map((f) => (
            <label key={f.key} className="flex items-center gap-1.5 px-2 py-1 rounded-console border border-[#d3d1cb] bg-white">
              <input
                type="color"
                value={theme.colors[f.key]}
                onChange={(ev) => setColor(f.key, ev.target.value)}
                disabled={readonly}
                className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer disabled:cursor-not-allowed"
                aria-label={f.label}
              />
              <span className="text-[9.5px] font-semibold text-[#5b6168] truncate">{f.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* 圆角 / 字重 / 字体 */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="text-[10px] font-bold text-[#5b6168] mb-1">卡片圆角</div>
          <div className="inline-flex rounded-console border border-[#d3d1cb] bg-white overflow-hidden">
            {RADIUS_OPTIONS.map((r) => (
              <button key={r} type="button" onClick={() => setOption('cardRadius', r)} disabled={readonly} className={segBtn(theme.cardRadius === r)}>
                {r === 0 ? '直' : r}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold text-[#5b6168] mb-1">标题字重</div>
          <div className="inline-flex rounded-console border border-[#d3d1cb] bg-white overflow-hidden">
            {WEIGHT_OPTIONS.map((w) => (
              <button key={w} type="button" onClick={() => setOption('headingWeight', w)} disabled={readonly} className={segBtn(theme.headingWeight === w)}>
                {w}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold text-[#5b6168] mb-1">展示字体</div>
          <div className="inline-flex rounded-console border border-[#d3d1cb] bg-white overflow-hidden">
            {FONT_OPTIONS.map((f) => (
              <button key={f.id} type="button" onClick={() => setOption('fontMode', f.id)} disabled={readonly} className={segBtn(theme.fontMode === f.id)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
