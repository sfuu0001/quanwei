/* 菜品规格界面 —— 列表项模板（2026-11-28 接线）
 *
 * 设计稿把份量卡 / 配料卡 / 佐料卡 / 券卡都写死成固定几份，
 * 这里把它们抽成模板函数：class 与设计稿逐字一致，只把可变内容换成数据。
 * 生成结果在注入前替换到设计稿对应容器里，视觉零改动。
 */
import type {
  SpecCoupon,
  SpecIngredient,
  SpecOptionGroup,
  SpecPortion,
  SpecRemark,
  SpecWeight,
} from './model';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c] ?? c);

const money = (n: number): string => (Math.abs(n) % 1 === 0 ? String(Math.abs(n)) : Math.abs(n).toFixed(1));

/** 无图占位块：菜品还没传图时，避免浏览器裂图符号 + alt 文字撑破卡片 */
function imgBox(src: string, alt: string, cls: string, fit: 'cover' | 'contain' = 'cover'): string {
  if (!src) {
    return `<div class="${cls} bg-obs-surface shrink-0 grid place-items-center text-obs-muted/70" aria-label="${esc(alt)}">
                <span class="material-symbols-outlined text-base" aria-hidden="true">image</span>
              </div>`;
  }
  return `<img src="${esc(src)}" alt="${esc(alt)}" class="${cls} ${fit === 'contain' ? 'object-contain mix-blend-multiply brightness-105 contrast-105' : 'object-cover'}">`;
}

/** 份量卡（网格内一张，含图/名称/加价/副标题） */
export function portionCard(p: SpecPortion, active: boolean): string {
  const base = active
    ? 'bg-obs-ink text-obs-bg border border-obs-ink'
    : 'bg-obs-bg text-obs-ink border border-obs-border hover:border-obs-ink';
  const disabled = p.disabled ? ' opacity-45 grayscale pointer-events-none' : '';
  // 加价与选中勾同时渲染，交互时由 syncPortionUI 切 hidden（设计稿原来只画了初始态）
  const delta =
    p.extra === 0
      ? ''
      : `<span class="obs-price-tag font-customer-mono text-[11px] font-bold ${p.extra > 0 ? 'text-obs-amber' : 'text-obs-green'} shrink-0">${p.extra > 0 ? '+' : '-'}¥${money(p.extra)}</span>`;
  const check = `<span class="obs-check material-symbols-outlined text-sm shrink-0${active ? '' : ' hidden'}" aria-hidden="true">check_circle</span>`;
  return `<button type="button" data-id="${esc(p.id)}" data-extra="${p.extra}" data-label="${esc(p.label)}" data-disabled="${p.disabled ? '1' : '0'}" data-ingredients="${esc(p.ingredients.join('|'))}" class="obs-portion snap-start relative p-2 rounded-2xl ${base} text-left flex items-center gap-2 transition-colors${disabled}">
              ${imgBox(p.imageUrl, p.label, 'w-11 h-11 rounded-xl')}
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">${esc(p.label)}</span>
                  <span class="obs-price-slot flex items-center gap-1 shrink-0">${delta}${check}</span>
                </div>
                <p class="obs-sub text-[11px] opacity-80 leading-tight mt-0.5 truncate">${esc(p.subtitle || (p.disabled ? '本规格暂不可售' : ''))}</p>
              </div>
            </button>`;
}

/** 底部快捷份量芯片 */
export function quickChip(p: SpecPortion, active: boolean): string {
  const cls = active
    ? 'quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-ink text-obs-bg border border-obs-ink text-[11px] font-bold transition-colors'
    : 'quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-bg text-obs-ink border border-obs-border text-[11px] font-semibold hover:border-obs-ink transition-colors';
  const delta =
    p.extra === 0
      ? ''
      : ` <span class="text-obs-amber font-customer-mono">${p.extra > 0 ? '+' : '-'}¥${money(p.extra)}</span>`;
  const off = p.disabled ? ' opacity-45 pointer-events-none' : '';
  return `<button type="button" data-label="${esc(p.label)}" data-disabled="${p.disabled ? '1' : '0'}" class="${cls}${off}">${esc(p.label)}${delta}</button>`;
}

/** 产品配料卡 */
export function ingredientCard(ing: SpecIngredient, idx: number, qty: string): string {
  const brand = ing.brand
    ? `<span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">${esc(ing.brand)}</span>`
    : '';
  return `<div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink" data-idx="${idx}" data-ing-id="${esc(ing.id)}">
              ${brand}
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                ${imgBox(ing.imageUrl, ing.name, 'w-full h-full', 'contain')}
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none truncate max-w-full">${esc(ing.name)}</span>
              <span class="obs-ing-qty px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">${esc(qty)}</span>
            </div>`;
}

/** 佐料克重卡（可展开滑杆） */
export function weightCard(w: SpecWeight): string {
  const on = w.grams > 0;
  const border = on ? 'border-2 border-obs-green' : 'border border-obs-border';
  const pill = on ? 'bg-obs-green text-obs-bg' : 'bg-red-50 text-red-700';
  const mask = on ? 'hidden' : '';
  return `<button type="button" data-key="${esc(w.id)}" data-name="${esc(w.name)}" data-min="${w.min}" data-max="${w.max}" data-step="${w.step}" data-grams="${w.grams}" data-default="${w.grams}" data-spice="${w.spiceMode ? '1' : '0'}" aria-expanded="false" class="obs-spec-card p-1.5 rounded-2xl bg-obs-bg ${border} flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
            <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
              ${imgBox(w.imageUrl, w.name, 'w-full h-full')}
              <div class="obs-red-mask ${mask} absolute inset-0 bg-red-600/80 flex items-center justify-center">
                <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
              </div>
            </div>
            <span class="text-xs font-bold text-obs-ink leading-none max-w-full truncate">${esc(w.name)}</span>
            <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full ${pill} font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
              <span class="obs-gram-val">${w.grams}g</span>
              <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
            </span>
          </button>`;
}

/** 辣度快捷三档（仅在存在 spiceMode 佐料时渲染） */
export function spiceModeBar(): string {
  const btn = (mode: string, label: string, icon: string, active: boolean) =>
    `<button type="button" data-spice-mode="${mode}" aria-pressed="${active ? 'true' : 'false'}" class="spice-mode-btn py-1.5 px-2.5 rounded-lg text-[11px] ${
      active ? 'bg-obs-ink text-obs-bg font-bold shadow-sm' : 'font-semibold text-obs-muted hover:text-obs-ink'
    } transition-colors inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-xs" aria-hidden="true">${icon}</span>
              <span>${label}</span>
            </button>`;
  return `<div class="px-4">
          <div id="spice-mode-bar" class="inline-flex items-center self-start flex-wrap gap-1 p-1 rounded-xl bg-obs-surface border border-obs-border" role="group" aria-label="辣度快捷模式">
            ${btn('none', '统一不辣', 'block', false)}
            ${btn('default', '默认辣', 'local_fire_department', true)}
            ${btn('custom', '用户自加辣', 'tune', false)}
          </div>
        </div>`;
}

/** 规格选项分组（加料 / 口味 / 出餐方式 / 辣度） */
export function optionGroupBlock(group: SpecOptionGroup, idx: number): string {
  const chips = group.choices
    .map((c, ci) => {
      const active = c.label === group.defaultLabel || (ci === 0 && !group.defaultLabel);
      const cls = active
        ? 'bg-obs-ink text-obs-bg border border-obs-ink font-bold'
        : 'bg-obs-bg text-obs-ink border border-obs-border font-semibold hover:border-obs-ink';
      const delta =
        c.extraPrice > 0
          ? ` <span class="text-obs-amber font-customer-mono">+¥${money(c.extraPrice)}</span>`
          : '';
      return `<button type="button" data-group="${idx}" data-label="${esc(c.label)}" data-extra="${c.extraPrice}" aria-pressed="${active ? 'true' : 'false'}" class="obs-option-chip shrink-0 px-2.5 py-1 rounded-full text-[11px] ${cls} transition-colors">${esc(c.label)}${delta}</button>`;
    })
    .join('\n          ');
  return `<section class="px-4 py-3 border-t border-obs-border flex flex-col gap-2" data-option-group="${idx}">
        <div class="flex items-center gap-1.5">
          <h3 class="text-sm font-bold text-obs-ink">${esc(group.name)}</h3>
          <span class="text-[11px] text-obs-muted">${group.required ? '必选' : '可选'}</span>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${chips}
        </div>
      </section>`;
}

/** 快捷备注芯片 */
export function remarkSection(remarks: SpecRemark[]): string {
  const chips = remarks
    .map(
      (r) => `<button type="button" data-remark="${esc(r.text)}" aria-pressed="false" class="obs-remark-chip shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-obs-bg border border-obs-border text-[11px] font-semibold text-obs-ink transition-colors hover:border-obs-ink">${
        r.imageUrl ? `<img src="${esc(r.imageUrl)}" alt="" class="w-4 h-4 rounded-full object-cover">` : ''
      }<span>${esc(r.text)}</span></button>`,
    )
    .join('\n          ');
  return `<section class="px-4 py-3 border-t border-obs-border flex flex-col gap-2">
        <div class="flex items-center gap-1.5">
          <h3 class="text-sm font-bold text-obs-ink">特别偏好</h3>
          <span class="text-[11px] text-obs-muted">可多选 · 不额外收费</span>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${chips}
        </div>
      </section>`;
}

/** 优惠券卡 */
export function couponCard(c: SpecCoupon): string {
  const btn = c.claimed
    ? '<button type="button" class="claim-coupon shrink-0 px-3 py-1.5 rounded-full bg-obs-bg border border-obs-border text-obs-muted text-xs font-semibold" data-claimed="1">已在券包</button>'
    : `<button type="button" class="claim-coupon shrink-0 px-3 py-1.5 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold" data-code="${esc(c.code)}">立即领取</button>`;
  return `<div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="px-2.5 py-1.5 rounded-xl bg-obs-bg border border-obs-border text-center shrink-0">
                <p class="font-customer-mono text-base font-bold text-obs-green">${esc(c.valueUnit === '折' ? c.value + '折' : '¥' + c.value)}</p>
                <p class="text-[10px] text-obs-muted">${esc(c.threshold)}</p>
              </div>
              <div class="min-w-0">
                <p class="text-xs font-bold text-obs-ink truncate">${esc(c.title)}</p>
                <p class="text-xs text-obs-muted mt-0.5 truncate">${esc(c.subtitle)}</p>
              </div>
            </div>
            ${btn}
          </div>`;
}

/** 轮播圆点 */
export function dot(active: boolean): string {
  return `<span class="obs-dot ${active ? 'w-3.5 h-1.5 rounded-full bg-obs-bg' : 'w-1.5 h-1.5 rounded-full bg-obs-bg/50'}"></span>`;
}
