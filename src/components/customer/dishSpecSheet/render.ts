/* 菜品规格界面 —— DOM 装配（2026-11-28 接线）
 *
 * 设计稿是整块 HTML 字符串，这里在注入前用 DOMParser 做一次「打补丁」：
 *  - 单一节点（主图/标题/价格/角标）按 id 回填真数据
 *  - 列表节点（份量/配料/佐料/券）用模板按数据重建
 *  - 业务没配的区块整块加 hidden（节点保留，引擎绑定不会踩空）
 *
 * 之所以不直接删节点：引擎是命令式的，mount 时会直接读一批 id，
 * 节点缺失会抛错；统一用 hidden 隐藏，既安全又便于回滚。
 */
import { DISH_SPEC_SHEET_HTML } from './markup';
import type { SpecSheetModel } from './model';
import { couponCard, dot, ingredientCard, optionGroupBlock, portionCard, quickChip, remarkSection, weightCard } from './templates';

const money = (n: number): string => (Number.isFinite(n) ? n.toFixed(2) : '0.00');
const discountText = (unit: number, orig: number): string => {
  if (!(orig > 0) || unit >= orig) return '';
  const v = (unit / orig) * 10;
  return `${v.toFixed(1).replace(/\.0$/, '')}折`;
};

export function renderSheetHtml(model: SpecSheetModel): string {
  const doc = new DOMParser().parseFromString(DISH_SPEC_SHEET_HTML, 'text/html');
  const q = <T extends Element = HTMLElement>(sel: string): T | null => doc.querySelector(sel) as T | null;
  const qa = (sel: string): HTMLElement[] => Array.from(doc.querySelectorAll(sel)) as HTMLElement[];
  const hide = (el: Element | null | undefined) => el && el.classList.add('hidden');
  const text = (sel: string, v: string) => {
    const el = q(sel);
    if (el) el.textContent = v;
  };

  // ---------- 1. 主图轮播 ----------
  const qrBtn = Array.from(doc.querySelectorAll('header button')).find((b) => (b.textContent || '').includes('专属码'));
  qrBtn?.setAttribute('id', 'obs-qr-btn');

  const slides = model.slides;
  const heroImg = q<HTMLImageElement>('#obs-img');
  if (heroImg) {
    if (slides[0]?.src) {
      heroImg.src = slides[0].src;
      heroImg.alt = model.dishName;
    } else {
      // 连主图都没有：换成占位块，别让浏览器画裂图符号
      const ph = doc.createElement('div');
      ph.id = 'obs-img';
      ph.className = 'w-full h-64 bg-obs-surface grid place-items-center text-obs-muted/60';
      ph.innerHTML = '<span class="material-symbols-outlined text-4xl" aria-hidden="true">image</span>';
      heroImg.replaceWith(ph);
    }
  }
  text('#obs-caption', slides[0]?.caption || '主图');
  text('#obs-counter', `1/${Math.max(1, slides.length)}`);
  const dotHost = q('#obs-dot-0')?.parentElement;
  if (dotHost) dotHost.innerHTML = slides.map((_, i) => dot(i === 0)).join('');
  if (slides.length <= 1) {
    hide(q('#obs-prev'));
    hide(q('#obs-next'));
  }

  // ---------- 2. 标题 / 分类 / 价格 ----------
  const titleEl = q('#dish-title-section h1');
  if (titleEl) titleEl.textContent = model.dishName;
  const descEl = q('#dish-title-section p');
  if (descEl) descEl.textContent = model.description;

  const metaRow = q('#dish-title-section > div:first-child > div');
  if (metaRow) {
    const spans = Array.from(metaRow.children) as HTMLElement[];
    // 结构：[分类] · [工时] · [角标]
    if (spans[0]) spans[0].textContent = model.categoryName || '现制美味';
    const timeSpan = spans[2]?.querySelector('span:last-child');
    if (timeSpan) timeSpan.textContent = model.prepTime ? `约${model.prepTime.replace(/^约/, '')}现制` : '';
    if (spans[2] && !model.prepTime) hide(spans[2]);
    const badgeSpan = spans[4];
    if (badgeSpan) {
      if (model.badgeText) badgeSpan.textContent = model.badgeText;
      else hide(badgeSpan);
    }
  }

  const signaturePill = q('#dish-title-section h1 + span');
  if (signaturePill) {
    const label = signaturePill.querySelector('span:last-child');
    if (label) label.textContent = model.badgeText || '招牌';
    if (!model.isSignature && !model.badgeText) hide(signaturePill);
  }

  const guide = q('#hero-scroll-guide');
  if (guide) guide.setAttribute('aria-label', `向下滚动查看${model.dishName}详情`);

  const unitEl = q('#obs-unit-price');
  if (unitEl) unitEl.textContent = `¥${money(model.basePrice)}`;
  const origEl = q('#obs-orig-price');
  const hasOrig = model.origBase > model.basePrice;
  if (origEl) {
    origEl.textContent = `¥${money(model.origBase)}`;
    if (!hasOrig) hide(origEl);
  }
  const tagEl = q('#obs-discount-tag');
  if (tagEl) {
    const t = discountText(model.basePrice, model.origBase);
    if (t) tagEl.textContent = t;
    else hide(tagEl);
  }

  // ---------- 3. 产品配料 ----------
  // 列表始终按数据重建（哪怕区块要隐藏）：否则设计稿残留的演示卡片会被引擎读到
  const ingTrack = q('#ing-track');
  if (ingTrack) {
    const active = model.portions.find((p) => p.isDefault) || model.portions[0];
    ingTrack.innerHTML = model.ingredients
      .map((ing, i) => ingredientCard(ing, i, active?.ingredients[i] ?? ing.qty))
      .join('\n');
    // 4 张以内取消横向滚动，按实际数量等分铺满
    if (model.ingredients.length <= 4) {
      ingTrack.classList.remove('grid-flow-col', 'auto-cols-[23.5%]', 'overflow-x-auto', 'snap-x', 'snap-mandatory', 'animate-track-peek');
      ingTrack.classList.add('grid-rows-1');
      ingTrack.style.gridTemplateColumns = `repeat(${Math.max(1, model.ingredients.length)}, minmax(0, 1fr))`;
      hide(q('#ing-swipe-hint'));
      hide(q('#ing-fade-right'));
      hide(q('#ing-dots'));
      hide(q('#ing-scroll-btn'));
    }
  }
  if (!model.showIngredientSection) hide(q('#portion-ingredients-section'));

  // ---------- 4. 份量 ----------
  const portionSection = q('#portion-track')?.closest('section') || null;
  const portionTrack = q('#portion-track');
  if (portionTrack) portionTrack.innerHTML = model.portions.map((p) => portionCard(p, p.isDefault)).join('\n');
  const dock = q('#quick-portion-dock > div:first-child');
  if (dock) dock.innerHTML = model.portions.slice(0, 4).map((p) => quickChip(p, p.isDefault)).join('\n');
  if (!model.showPortionSection) {
    hide(portionSection);
    hide(q('#quick-portion-dock'));
  } else if (model.portions.length <= 2 && portionTrack) {
    // 只有 1~2 个份量时不必 2 行横滑：改成并排铺满，右侧不留半屏空白
    portionTrack.classList.remove('grid-rows-2');
    portionTrack.classList.add('grid-rows-1');
    portionTrack.style.gridAutoColumns = 'calc(50% - 6px)';
    hide(q('#portion-swipe-hint'));
    hide(q('#portion-fade-right'));
    hide(q('#portion-dot-0')?.parentElement);
  }

  // ---------- 5. 规格选项（加料 / 口味 / 出餐方式 / 辣度）----------
  if (model.showOptionSection) {
    const html = model.optionGroups.map((g, i) => optionGroupBlock(g, i)).join('\n');
    const anchor = model.showPortionSection ? portionSection : q('#portion-ingredients-section');
    if (anchor) anchor.insertAdjacentHTML('afterend', html);
  }

  // ---------- 6. 佐料克重 ----------
  const weightSection = q('#spec-track')?.closest('section') || null;
  const specTrack = q('#spec-track');
  if (specTrack) specTrack.innerHTML = model.weights.map((w) => weightCard(w)).join('\n');
  if (!model.showWeightSection) {
    hide(weightSection);
  } else {
    // 辣度三档只在有 spiceMode 佐料时有意义；没有就把整条 bar 的容器删掉（少一段空白）
    if (!model.weights.some((w) => w.spiceMode)) {
      q('#spice-mode-bar')?.parentElement?.remove();
    }
    if (model.weights.length <= 4) {
      specTrack?.classList.remove('grid-flow-col', 'auto-cols-[23.5%]', 'overflow-x-auto', 'snap-x', 'snap-mandatory', 'animate-track-peek');
      specTrack?.classList.add('grid-rows-1');
      if (specTrack) specTrack.style.gridTemplateColumns = `repeat(${Math.max(1, model.weights.length)}, minmax(0, 1fr))`;
      hide(q('#spec-swipe-hint'));
      hide(q('#spec-fade-right'));
      hide(q('#spec-dots'));
      hide(q('#spec-scroll-btn'));
    }
  }

  // ---------- 7. 特别偏好（备注）----------
  if (model.showRemarkSection) {
    const anchor = weightSection || q('#portion-ingredients-section');
    anchor?.insertAdjacentHTML('afterend', remarkSection(model.remarks));
  }

  // ---------- 7.1 明细补两行：选项加价 / 渠道立减（设计稿只有 4 行）----------
  const extraRow = q('#bd-extra-total')?.parentElement;
  if (extraRow) {
    const hasOptionFee = model.optionGroups.some((g) => g.choices.some((c) => c.extraPrice > 0));
    if (hasOptionFee) {
      extraRow.insertAdjacentHTML(
        'afterend',
        `<div class="flex items-center justify-between text-obs-ink">
            <span class="text-obs-muted">规格选项加价</span>
            <span id="bd-option-total" class="font-customer-mono font-medium tabular-nums">+¥0.00</span>
          </div>`,
      );
    }
    if (model.channelDiscount > 0) {
      // 排在选项加价之后，保证「加价在前、立减在后」的阅读顺序
      const anchor = q('#bd-option-total')?.parentElement || extraRow;
      anchor.insertAdjacentHTML(
        'afterend',
        `<div class="flex items-center justify-between text-obs-green">
            <span id="bd-channel-label">${model.channelDiscountLabel || '渠道立减'}</span>
            <span id="bd-channel-saved" class="font-customer-mono font-semibold tabular-nums">-¥0.00</span>
          </div>`,
      );
    }
  }

  // ---------- 7.2 售罄 / 超距 / 库存提示（设计稿没有这层，插在价格行下面）----------
  const priceRow = q('#obs-unit-price')?.parentElement;
  if (priceRow) {
    if (model.soldOut) {
      priceRow.insertAdjacentHTML(
        'afterend',
        `<p class="text-[11px] text-red-600 font-semibold">${model.soldOutReason || '本店今日已售罄'}</p>`,
      );
    } else if (model.outOfRange) {
      priceRow.insertAdjacentHTML(
        'afterend',
        `<p class="text-[11px] text-obs-amber font-semibold">超出配送范围（${model.distanceKm}km / ${model.deliveryRadiusKm}km），可改为到车自提</p>`,
      );
    } else if (model.stock !== null && model.stock <= 10) {
      priceRow.insertAdjacentHTML(
        'afterend',
        `<p class="text-[11px] text-obs-muted">本店仅剩 ${model.stock} 份</p>`,
      );
    }
  }

  // ---------- 8. 活动与优惠券 ----------  // 活动无业务模型：整块隐藏，只留优惠券
  hide(q('#panel-activities'));
  const couponTab = q('.promo-tab[data-tab="activities"]');
  const onlyTab = q('.promo-tab[data-tab="coupons"]');
  if (couponTab) {
    couponTab.classList.remove('bg-obs-ink', 'text-obs-bg');
    couponTab.classList.add('text-obs-muted');
    couponTab.setAttribute('aria-selected', 'false');
    couponTab.setAttribute('data-tab', 'coupons-hidden');
  }
  if (onlyTab) {
    onlyTab.classList.add('bg-obs-ink', 'text-obs-bg');
    onlyTab.classList.remove('text-obs-muted');
    onlyTab.setAttribute('aria-selected', 'true');
    onlyTab.textContent = `可用优惠券${model.coupons.length ? ` (${model.coupons.length})` : ''}`;
  }
  const activityHeaderLabel = q('.promo-tab[data-tab="coupons-hidden"]');
  if (activityHeaderLabel) hide(activityHeaderLabel);
  // 只留一个 Tab 时去掉分栏网格的等分
  const tablist = q('#promo-modal [role="tablist"]');
  tablist?.classList.remove('grid-cols-2');

  if (!model.showCouponSection) {
    hide(q('#open-promo-btn'));
    hide(q('#promo-modal'));
  } else {
    const panel = q('#panel-coupons');
    if (panel) {
      panel.classList.remove('hidden');
      panel.innerHTML = model.coupons.map((c) => couponCard(c)).join('\n');
    }
    const titleEl2 = q('#promo-modal h2');
    if (titleEl2) titleEl2.textContent = '可用优惠券';
  }

  return doc.body.innerHTML;
}
