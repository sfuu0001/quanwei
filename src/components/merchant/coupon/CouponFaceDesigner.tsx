/**
 * 券面设计器抽屉（2026-11-19）
 *
 * 定案：不做自由拖拽。左面板调「预设风格 / 主题色 / 背景图 / 角标 / HTML」，
 * 右侧实时预览与列表券卡共用 FACE_THEMES 令牌，保证「预览即上线」。
 * HTML 模式经 sanitize + iframe sandbox 双保险。
 */
import React, { useMemo, useState } from 'react';
import { X, Palette, Image as ImageIcon, Badge as BadgeIcon, Code, Eye, ShieldAlert } from 'lucide-react';
import type { CouponDesignStyle, CouponItem } from '../../../types/coupon';
import { FACE_THEMES, FACE_STYLE_KEYS, THEME_COLOR_PRESETS } from '../../../utils/couponFaceThemes';
import { sanitizeCouponHtml, hasDangerousHtml } from '../../../utils/htmlSanitizer';

export interface CouponFacePatch {
  designStyle: CouponDesignStyle;
  themeColor?: string;
  bgImageUrl?: string;
  badgeText?: string;
  customHtmlCode?: string;
}

interface Props {
  coupon: CouponItem;
  onClose: () => void;
  onSave: (patch: CouponFacePatch) => void;
  showToast?: (msg: string) => void;
}

const PRESET_STYLES: CouponDesignStyle[] = ['black_gold', 'emerald_fresh', 'ember_orange', 'minimal_silver'];

export const CouponFaceDesigner: React.FC<Props> = ({ coupon, onClose, onSave, showToast }) => {
  const [style, setStyle] = useState<CouponDesignStyle>(coupon.designStyle || 'black_gold');
  const [themeColor, setThemeColor] = useState(coupon.themeColor || '');
  const [bgImageUrl, setBgImageUrl] = useState(coupon.bgImageUrl || '');
  const [badgeText, setBadgeText] = useState(coupon.badgeText || '');
  const [html, setHtml] = useState(coupon.customHtmlCode || '');

  const theme = FACE_THEMES[style];
  const sanitized = useMemo(() => (style === 'custom_html' ? sanitizeCouponHtml(html) : ''), [style, html]);
  const dangerous = useMemo(() => hasDangerousHtml(html), [html]);

  const faceValue =
    coupon.couponType === 'discount_percent'
      ? `${(coupon.discountValue * 10).toFixed(1).replace(/\.0$/, '')}折`
      : coupon.couponType === 'delivery_free'
      ? '免配送'
      : `¥${coupon.discountValue}`;

  const save = () => {
    onSave({
      designStyle: style,
      themeColor: themeColor || undefined,
      bgImageUrl: bgImageUrl.trim() || undefined,
      badgeText: badgeText.trim() || undefined,
      customHtmlCode: style === 'custom_html' ? sanitized || undefined : coupon.customHtmlCode
    });
    if (style === 'custom_html' && dangerous) {
      showToast?.('已清洗 HTML 中的脚本与事件属性');
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-card-bg w-full max-w-[1040px] max-h-[92vh] rounded-console border border-border-main shadow-console-2 overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <Palette className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <h3 className="font-headline-sm font-bold text-white">券面设计器 · {coupon.title}</h3>
            <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-white/10 text-white/80 font-code-sm">FACE DESIGN</span>
          </div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row min-h-0">
          <div className="lg:w-[360px] shrink-0 border-r border-border-main p-space-md space-y-space-md overflow-y-auto">
            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">预设风格</div>
              <div className="grid grid-cols-2 gap-2">
                {FACE_STYLE_KEYS.map((k) => {
                  const t = FACE_THEMES[k];
                  const selected = style === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStyle(k)}
                      className={`p-2 rounded-console border text-left cursor-pointer transition-colors ${
                        selected ? 'bg-dark-container text-white border-dark-container' : 'bg-card-bg border-border-main hover:bg-page-bg'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${t.strip}`} />
                        <span className="font-label-sm font-bold">{t.label}</span>
                      </div>
                      <div className={`font-label-micro mt-0.5 ${selected ? 'text-white/60' : 'text-text-muted'}`}>{t.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5">主题色（覆盖面额色）</div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {THEME_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setThemeColor(c)}
                    className={`w-7 h-7 rounded-console border-2 ${themeColor === c ? 'border-dark-container' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
                <input
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  placeholder="#244c35"
                  className="h-7 w-24 px-2 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
                {themeColor && (
                  <button type="button" onClick={() => setThemeColor('')} className="font-label-micro text-text-muted hover:text-text-prominent cursor-pointer">清除</button>
                )}
              </div>
            </div>

            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5 flex items-center gap-1">
                <ImageIcon className="w-3 h-3" />背景图 URL
              </div>
              <input
                value={bgImageUrl}
                onChange={(e) => setBgImageUrl(e.target.value)}
                placeholder="https://... 或 /img/xxx.jpg"
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
              />
              <p className="font-label-micro text-text-light-mono mt-1">留空 = 纯色券面。图片会加深色遮罩保证文字对比度。</p>
            </div>

            <div>
              <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5 flex items-center gap-1">
                <BadgeIcon className="w-3 h-3" />角标文案
              </div>
              <input
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="如：热门 / 限时 / 新人专享"
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
              />
            </div>

            {style === 'custom_html' && (
              <div>
                <div className="font-label-micro uppercase tracking-wider text-text-muted mb-1.5 flex items-center gap-1">
                  <Code className="w-3 h-3" />自定义 HTML（沙箱渲染）
                </div>
                <textarea
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  rows={8}
                  placeholder={'<div class="p-4">…</div>'}
                  className="w-full px-2 py-1.5 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent focus:outline-none focus:border-dark-container resize-y"
                />
                <div className="flex items-center justify-between mt-1">
                  <span className="font-label-micro text-text-light-mono">
                    {html.length}/20000 字符 · 仅白名单标签
                  </span>
                  {dangerous && (
                    <span className="font-label-micro text-signal-amber-strong inline-flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3" />检测到脚本，保存时自动清洗
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 右：实时预览 */}
          <div className="flex-1 bg-page-bg p-space-md overflow-y-auto min-h-[280px]">
            <div className="flex items-center justify-between mb-2">
              <span className="font-label-micro uppercase tracking-wider text-text-muted inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />实时预览（与列表券卡同一套令牌）
              </span>
              <span className="font-label-micro text-text-light-mono">{theme.label}</span>
            </div>

            {style === 'custom_html' ? (
              <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
                <iframe
                  title="券面 HTML 预览"
                  sandbox="allow-same-origin"
                  srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui,-apple-system,"PingFang SC",sans-serif}</style></head><body>${sanitized || '<p style="padding:16px;color:#888;font-size:12px">输入 HTML 后在此预览</p>'}</body></html>`}
                  className="w-full h-[240px] border-0"
                />
              </div>
            ) : (
              <div
                className={`relative bg-card-bg rounded-console border ${theme.border || 'border-border-main'} p-space-md overflow-hidden`}
                style={
                  style === 'custom_image' && bgImageUrl
                    ? { backgroundImage: `url("${bgImageUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : undefined
                }
              >
                <span className={`absolute top-0 left-0 right-0 h-[2px] ${theme.strip}`} />
                {style === 'custom_image' && bgImageUrl && <span className="absolute inset-0 bg-black/45" />}

                <div className={`relative flex items-stretch gap-space-md ${style === 'custom_image' && bgImageUrl ? 'text-white' : ''}`}>
                  <div className={`w-[92px] shrink-0 flex flex-col items-center justify-center pr-space-md border-r border-dashed ${style === 'custom_image' && bgImageUrl ? 'border-white/40' : 'border-border-main'} ${theme.faceBg}`}>
                    <span className={`font-label-micro uppercase tracking-wider ${style === 'custom_image' && bgImageUrl ? 'text-white/70' : 'text-text-muted'}`}>
                      {coupon.couponType === 'discount_percent' ? '折扣' : coupon.couponType === 'delivery_free' ? '免配送' : '立减'}
                    </span>
                    <span
                      className={`font-headline-lg text-[24px] leading-none font-bold tabular-nums mt-0.5 ${themeColor ? '' : theme.accent}`}
                      style={themeColor ? { color: themeColor } : undefined}
                    >
                      {faceValue}
                    </span>
                    <span className={`font-label-micro mt-1 ${style === 'custom_image' && bgImageUrl ? 'text-white/70' : 'text-text-muted'}`}>
                      {coupon.minSpend === 0 ? '无门槛' : `满¥${coupon.minSpend}`}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className={`font-headline-sm font-bold truncate ${style === 'custom_image' && bgImageUrl ? 'text-white' : 'text-text-prominent'}`}>
                        {coupon.title}
                      </h4>
                      {badgeText && (
                        <span className={`font-label-micro px-1.5 py-0.5 rounded-console font-bold uppercase tracking-wider border ${theme.badge}`}>
                          {badgeText}
                        </span>
                      )}
                    </div>
                    <div className={`flex items-center gap-2 font-label-micro mt-1 ${style === 'custom_image' && bgImageUrl ? 'text-white/70' : 'text-text-muted'}`}>
                      <span className={`font-code-sm font-bold px-1.5 py-0.5 rounded-console border ${style === 'custom_image' && bgImageUrl ? 'border-white/40 text-white' : 'bg-page-bg border-border-main text-text-secondary'}`}>
                        {coupon.code}
                      </span>
                      <span>至 {coupon.expireDate}</span>
                    </div>
                    <p className={`font-label-sm truncate mt-1 ${style === 'custom_image' && bgImageUrl ? 'text-white/80' : 'text-text-body'}`}>
                      {coupon.subtitle || '全场餐品通用'}
                    </p>
                  </div>
                </div>

                <div className={`relative mt-space-sm pt-space-sm border-t ${style === 'custom_image' && bgImageUrl ? 'border-white/25' : 'border-border-main'} flex items-center justify-between font-label-micro ${style === 'custom_image' && bgImageUrl ? 'text-white/70' : 'text-text-muted'}`}>
                  <span>已领 {coupon.issuedCount} · 核销 {coupon.usedCount}</span>
                  <span className="tabular-nums">{coupon.totalQuantity > 0 ? `${coupon.issuedCount}/${coupon.totalQuantity}` : '不限量'}</span>
                </div>
              </div>
            )}

            <p className="font-label-micro text-text-light-mono mt-3">
              风格只影响券面局部（色条/面额色/底色/角标），边框、字体与圆角沿用母版规范，不会破坏整页一致性。
            </p>
          </div>
        </div>

        <div className="bg-page-bg border-t border-border-main px-space-md py-space-sm flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => { setStyle('black_gold'); setThemeColor(''); setBgImageUrl(''); setBadgeText(''); setHtml(''); }}
            className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            重置
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={save}
              className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider cursor-pointer"
            >
              保存并应用
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
