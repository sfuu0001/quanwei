/* 菜品规格选择界面 —— 交互引擎
   来源：设计稿内置脚本（原 IIFE），此处包成 init 函数：
     · addEventListener 统一登记，卸载时成对移除
     · setTimeout / requestAnimationFrame 统一登记，卸载时取消
   2026-11-28 接线：数据由 model 注入，价格口径与旧 DishDetailModal 一致，
   加购时通过 actions.onAddToCart 回调业务层。 */
import { useEffect } from 'react';
import type { SpecSheetModel } from './model';

type Disposer = () => void;

export interface SpecAddLine {
  portionId: string;
  portionLabel: string;
  options: Record<string, string>;
  total: number;
}

export interface SpecAddPayload {
  qty: number;
  lines: SpecAddLine[];
  summary: string;
}

export interface SpecSheetActions {
  onAddToCart?: (payload: SpecAddPayload) => void;
  onOpenQr?: () => void;
  onSwitchToPickup?: () => void;
  /** 领券：返回业务层结果（失败要拦下 UI） */
  onClaimCoupon?: (code: string) => { success: boolean; message?: string } | void;
  onToast?: (title: string, desc?: string) => void;
}

export function mountDishSpecSheetEngine(
  model: SpecSheetModel,
  actions: SpecSheetActions = {},
): Disposer {
  const listeners: Array<() => void> = [];
  const timers: number[] = [];
  const frames: number[] = [];

  function listen(target: any, type: string, handler: any, options?: any) {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  }
  function later(fn: () => void, ms?: number) {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
    return id;
  }
  function frame(fn: FrameRequestCallback) {
    const id = window.requestAnimationFrame(fn);
    frames.push(id);
    return id;
  }
  // DOM 取值助手：原脚本按浏览器 JS 写，属性访问不做类型收敛
  const byId = (id: string): any => document.getElementById(id);
  const one = (sel: string): any => document.querySelector(sel);
  const all = (sel: string): any[] => Array.from(document.querySelectorAll(sel));

  const promoModal = byId('promo-modal');
        byId('open-promo-btn').addEventListener('click', function () {
          promoModal.classList.remove('hidden');
        });
        byId('close-promo-btn').addEventListener('click', function () {
          promoModal.classList.add('hidden');
        });
        all('.promo-tab').forEach(function (tab) {
          listen(tab, 'click', function () {
            all('.promo-tab').forEach(function (t) {
              t.setAttribute('aria-selected', 'false');
              t.classList.remove('bg-obs-ink', 'text-obs-bg');
              t.classList.add('text-obs-muted');
            });
            tab.setAttribute('aria-selected', 'true');
            tab.classList.add('bg-obs-ink', 'text-obs-bg');
            tab.classList.remove('text-obs-muted');
            const target = tab.getAttribute('data-tab');
            byId('panel-activities').classList.toggle('hidden', target !== 'activities');
            byId('panel-coupons').classList.toggle('hidden', target !== 'coupons');
          });
        });
        all('.claim-coupon').forEach(function (btn) {
          listen(btn, 'click', function () {
            if (btn.getAttribute('data-claimed') === '1') return;
            const code = btn.getAttribute('data-code') || '';
            const res = actions.onClaimCoupon ? actions.onClaimCoupon(code) : undefined;
            if (res && res.success === false) {
              actions.onToast && actions.onToast('领取失败', res.message);
              return;
            }
            btn.textContent = '已在券包';
            btn.setAttribute('data-claimed', '1');
            btn.classList.remove('bg-obs-ink', 'text-obs-bg');
            btn.classList.add('bg-obs-bg', 'border', 'border-obs-border', 'text-obs-muted');
            actions.onToast && actions.onToast('领取成功', '已放入可用券包');
          });
        });
        const slides = model.slides.map(function (s, i) {
          return { src: s.src, caption: s.caption, counter: (i + 1) + '/' + model.slides.length };
        });
        let slideIdx = 0;
        const basePrice = model.basePrice;
        const origBase = model.origBase;
        const channelDiscount = model.channelDiscount;
        let multiSelectMode = false;
        const defaultPortion = model.portions.filter(function (p) { return p.isDefault && !p.disabled; })[0]
          || model.portions.filter(function (p) { return !p.disabled; })[0]
          || model.portions[0];
        let selectedLabels = [defaultPortion ? defaultPortion.label : ''];
        let lastFocusedLabel = defaultPortion ? defaultPortion.label : '';
        let qty = 1;

        // 规格选项（加料 / 口味 / 出餐方式 / 辣度）：组内单选，组间独立
        const optionState: Record<string, string> = {};
        model.optionGroups.forEach(function (g) {
          const first = g.choices.filter(function (c) { return c.label === g.defaultLabel; })[0] || g.choices[0];
          if (first) optionState[g.name] = first.label;
        });
        const remarkState: string[] = [];

        const portionBtns = Array.from(all('.obs-portion'));
        const quickChips = Array.from(all('.quick-portion-chip'));
        const quickMultiToggle = byId('quick-multi-toggle');
        const quickMultiLabel = byId('quick-multi-label');
        const addCartLabel = byId('obs-add-cart-label');

        function getPortionData(label?: any) {
          const btn = portionBtns.find(function (b) { return b.getAttribute('data-label') === label; });
          return {
            extra: btn ? Number(btn.getAttribute('data-extra') || 0) : 0,
            id: btn ? (btn.getAttribute('data-id') || '') : '',
            ingredients: btn ? (btn.getAttribute('data-ingredients') || '').split('|') : []
          };
        }

        /** 选项加价：所选每个选项组当前项的 extraPrice 之和（按份计） */
        function optionsExtra() {
          let sum = 0;
          model.optionGroups.forEach(function (g) {
            const picked = optionState[g.name];
            const hit = g.choices.filter(function (c) { return c.label === picked; })[0];
            if (hit) sum += Number(hit.extraPrice) || 0;
          });
          return sum;
        }

        /** 组装购物车选项串：键必须稳定，值要顾客可读 */
        function buildOptions(label: string) {
          const opts: Record<string, string> = {};
          if (label) opts['规格'] = label;
          model.optionGroups.forEach(function (g) {
            const picked = optionState[g.name];
            if (picked) opts[g.name] = picked;
          });
          model.weights.forEach(function (w) {
            const btn = one('.obs-spec-card[data-key="' + w.id + '"]');
            const grams = btn ? Number(btn.getAttribute('data-grams') || 0) : w.grams;
            // 购物车只渲染选项「值」，所以值要自解释：辣椒10g / 不加香菜
            opts[w.name] = grams > 0 ? w.name + grams + 'g' : '不加' + w.name;
          });
          if (remarkState.length > 0) opts['备注'] = remarkState.join('、');
          return opts;
        }

        /** 单份单价：基准价 + 规格加价 − 渠道立减 + 选项加价 */
        function unitPriceOf(label: string) {
          return Math.max(0, basePrice + getPortionData(label).extra - channelDiscount + optionsExtra());
        }

        const topLoaderBar = byId('obs-top-loader-bar');
        function triggerTopLoader() {
          if (!topLoaderBar) return;
          topLoaderBar.classList.remove('animate-loader-sweep');
          void topLoaderBar.offsetWidth;
          topLoaderBar.classList.add('animate-loader-sweep');
        }

        function animatePricePop(el?: any) {
          if (!el) return;
          el.classList.remove('animate-price-pop');
          void el.offsetWidth;
          el.classList.add('animate-price-pop');
        }

        function updatePrices() {
          const count = selectedLabels.length || 1;
          const focusData = getPortionData(lastFocusedLabel);
          const optExtra = optionsExtra();

          // 单份单价 = 基准价 + 规格加价 − 渠道立减 + 选项加价（与旧弹窗同口径）
          const unit = Math.max(0, basePrice + focusData.extra - channelDiscount + optExtra);
          const orig = origBase + focusData.extra;
          // 折扣只看菜品本身的划线价，不因加料/规格加价而漂移
          const baseDiscount = Math.max(0, origBase - basePrice);
          const discount = baseDiscount > 0 && origBase > 0
            ? (Math.max(0, basePrice - channelDiscount) / origBase * 10).toFixed(1).replace(/\.0$/, '')
            : '';

          let sumExtra = 0;
          selectedLabels.forEach(function (lbl) {
            sumExtra += getPortionData(lbl).extra;
          });

          const totalOrig = origBase * count * qty;
          const totalExtra = sumExtra * qty;
          const totalOption = optExtra * count * qty;
          const totalChannel = channelDiscount * count * qty;
          const totalBaseDiscount = baseDiscount * count * qty;
          const finalTotal = Math.max(
            0,
            (basePrice - channelDiscount) * count * qty + (sumExtra + optExtra * count) * qty,
          );
          const totalSaved = totalBaseDiscount + totalChannel;
          const portionSummary = selectedLabels.join(' + ');

          const unitEl = byId('obs-unit-price');
          const totalEl = byId('obs-total');
          if (unitEl) unitEl.textContent = '¥' + unit.toFixed(2);
          const origEl = byId('obs-orig-price');
          if (origEl) origEl.textContent = '¥' + orig.toFixed(2);
          const tagEl = byId('obs-discount-tag');
          if (tagEl) {
            if (discount) tagEl.textContent = discount + '折';
            else tagEl.classList.add('hidden');
          }
          if (totalEl) totalEl.textContent = '¥' + finalTotal.toFixed(2);
          animatePricePop(unitEl);
          animatePricePop(totalEl);
          const savedEl = byId('obs-saved-inline');
          if (savedEl) {
            if (totalSaved <= 0) {
              savedEl.classList.add('hidden');
              savedEl.textContent = '';
            } else {
              savedEl.classList.remove('hidden');
              savedEl.textContent = count > 1
                ? '已选' + count + '种 · 省¥' + totalSaved.toFixed(2)
                : '已省¥' + totalSaved.toFixed(2);
            }
          }

          const bdBadge = byId('bd-discount-badge');
          if (bdBadge) {
            if (discount) bdBadge.textContent = discount + '折';
            else bdBadge.classList.add('hidden');
          }
          const setIf = function (id: string, v: string) {
            const el = byId(id);
            if (el) el.textContent = v;
          };
          setIf('bd-qty-label', count > 1 ? '×' + qty + '组 (' + (count * qty) + '碗)' : '×' + qty);
          setIf('bd-orig-total', '¥' + totalOrig.toFixed(2));
          setIf('bd-portion-label', '(' + portionSummary + ')');
          setIf('bd-extra-total', (totalExtra >= 0 ? '+¥' : '-¥') + Math.abs(totalExtra).toFixed(2));
          setIf('bd-option-total', '+¥' + totalOption.toFixed(2));
          setIf('bd-channel-saved', '-¥' + totalChannel.toFixed(2));
          setIf('bd-discount-saved', (totalBaseDiscount > 0 ? '-¥' : '¥') + totalBaseDiscount.toFixed(2));
          setIf('bd-final-total', '¥' + finalTotal.toFixed(2));

          if (addCartLabel && !model.soldOut && !model.outOfRange) {
            const totalBowls = count * qty;
            addCartLabel.textContent = totalBowls > 1 ? '加入购物车 (' + totalBowls + ')' : '加入购物车';
          }
        }

        function syncPortionUI(focusLabel?: any) {
          if (focusLabel) lastFocusedLabel = focusLabel;

          portionBtns.forEach(function (b) {
            const lbl = b.getAttribute('data-label');
            const active = selectedLabels.indexOf(lbl) !== -1;
            b.classList.toggle('bg-obs-ink', active);
            b.classList.toggle('text-obs-bg', active);
            b.classList.toggle('border-obs-ink', active);
            b.classList.toggle('bg-obs-bg', !active);
            b.classList.toggle('border-obs-border', !active);
            b.classList.toggle('text-obs-ink', !active);
            const sub = b.querySelector('p');
            if (sub) {
              sub.classList.toggle('opacity-80', active);
              sub.classList.toggle('text-obs-muted', !active);
            }
            const check = b.querySelector('.obs-check');
            if (check) check.classList.toggle('hidden', !active);
            const tag = b.querySelector('.obs-price-tag');
            if (tag) {
              tag.classList.toggle('text-obs-amber', !active && !tag.textContent?.startsWith('-'));
              tag.classList.toggle('text-obs-green', !active && Boolean(tag.textContent?.startsWith('-')));
              tag.classList.toggle('text-obs-bg', active);
            }
          });

          quickChips.forEach(function (chip) {
            const lbl = chip.getAttribute('data-label');
            const active = selectedLabels.indexOf(lbl) !== -1;
            chip.classList.toggle('bg-obs-ink', active);
            chip.classList.toggle('text-obs-bg', active);
            chip.classList.toggle('border-obs-ink', active);
            chip.classList.toggle('font-bold', active);
            chip.classList.toggle('bg-obs-bg', !active);
            chip.classList.toggle('text-obs-ink', !active);
            chip.classList.toggle('border-obs-border', !active);
            chip.classList.toggle('font-semibold', !active);
          });

          const focusData = getPortionData(lastFocusedLabel);
          const ingPortionEl = byId('ing-portion-name');
          if (ingPortionEl) {
            ingPortionEl.textContent = selectedLabels.length > 1 ? selectedLabels.join(' + ') : lastFocusedLabel;
          }
          // 配料用量随份量走：按卡片顺序取该规格的用量数组（数量由数据决定，不再写死 4 个 id）
          all('.ing-card').forEach(function (card, idx) {
            const qty = focusData.ingredients[idx];
            const el = card.querySelector('.obs-ing-qty');
            if (el && qty) el.textContent = qty;
          });

          updatePrices();
        }

        function handlePortionSelect(label?: any) {
          if (!label) return;
          if (multiSelectMode) {
            const idx = selectedLabels.indexOf(label);
            if (idx !== -1) {
              if (selectedLabels.length > 1) {
                selectedLabels.splice(idx, 1);
              }
            } else {
              selectedLabels.push(label);
            }
            const nextFocus = selectedLabels.indexOf(label) !== -1 ? label : selectedLabels[selectedLabels.length - 1];
            syncPortionUI(nextFocus);
          } else {
            selectedLabels = [label];
            syncPortionUI(label);
          }
        }

        function renderSlide() {
          const s = slides[slideIdx];
          if (!s) return;
          const img = byId('obs-img');
          if (img) {
            img.src = s.src;
            img.alt = model.dishName;
          }
          const cap = byId('obs-caption');
          if (cap) cap.textContent = s.caption;
          const counter = byId('obs-counter');
          if (counter) counter.textContent = s.counter;
          all('.obs-dot').forEach(function (d, i) {
            d.className = i === slideIdx ? 'obs-dot w-3.5 h-1.5 rounded-full bg-obs-bg' : 'obs-dot w-1.5 h-1.5 rounded-full bg-obs-bg/50';
          });
        }

        const prevBtn = byId('obs-prev');
        const nextBtn = byId('obs-next');
        if (prevBtn) {
          listen(prevBtn, 'click', function () {
            slideIdx = (slideIdx - 1 + slides.length) % slides.length;
            renderSlide();
          });
        }
        if (nextBtn) {
          listen(nextBtn, 'click', function () {
            slideIdx = (slideIdx + 1) % slides.length;
            renderSlide();
          });
        }

        portionBtns.forEach(function (btn) {
          listen(btn, 'click', function () {
            handlePortionSelect(btn.getAttribute('data-label') || '小份');
          });
        });

        quickChips.forEach(function (chip) {
          listen(chip, 'click', function () {
            handlePortionSelect(chip.getAttribute('data-label') || '小份');
          });
        });

        // 规格选项（加料 / 口味 / 出餐方式 / 辣度）：同组内单选
        all('.obs-option-chip').forEach(function (chip) {
          listen(chip, 'click', function () {
            const gi = Number(chip.getAttribute('data-group') || 0);
            const group = model.optionGroups[gi];
            if (!group) return;
            const label = chip.getAttribute('data-label') || '';
            optionState[group.name] = label;
            all('.obs-option-chip[data-group="' + gi + '"]').forEach(function (c) {
              const on = c === chip;
              c.setAttribute('aria-pressed', on ? 'true' : 'false');
              c.classList.toggle('bg-obs-ink', on);
              c.classList.toggle('text-obs-bg', on);
              c.classList.toggle('border-obs-ink', on);
              c.classList.toggle('font-bold', on);
              c.classList.toggle('bg-obs-bg', !on);
              c.classList.toggle('text-obs-ink', !on);
              c.classList.toggle('border-obs-border', !on);
              c.classList.toggle('font-semibold', !on);
            });
            updatePrices();
          });
        });

        // 特别偏好（备注）：可多选
        all('.obs-remark-chip').forEach(function (chip) {
          listen(chip, 'click', function () {
            const text = chip.getAttribute('data-remark') || '';
            const idx = remarkState.indexOf(text);
            if (idx >= 0) remarkState.splice(idx, 1);
            else remarkState.push(text);
            const on = remarkState.indexOf(text) >= 0;
            chip.setAttribute('aria-pressed', on ? 'true' : 'false');
            chip.classList.toggle('bg-obs-ink', on);
            chip.classList.toggle('text-obs-bg', on);
            chip.classList.toggle('border-obs-ink', on);
            chip.classList.toggle('bg-obs-bg', !on);
            chip.classList.toggle('text-obs-ink', !on);
            chip.classList.toggle('border-obs-border', !on);
          });
        });

        // 菜品专属二维码
        const qrBtn = byId('obs-qr-btn');
        if (qrBtn && actions.onOpenQr) {
          listen(qrBtn, 'click', function () {
            actions.onOpenQr && actions.onOpenQr();
          });
        }

        if (quickMultiToggle) {
          listen(quickMultiToggle, 'click', function () {
            multiSelectMode = !multiSelectMode;
            quickMultiToggle.setAttribute('aria-pressed', multiSelectMode ? 'true' : 'false');
            quickMultiToggle.classList.toggle('bg-obs-ink', multiSelectMode);
            quickMultiToggle.classList.toggle('text-obs-bg', multiSelectMode);
            quickMultiToggle.classList.toggle('border-obs-ink', multiSelectMode);
            quickMultiToggle.classList.toggle('bg-obs-bg', !multiSelectMode);
            quickMultiToggle.classList.toggle('text-obs-ink', !multiSelectMode);
            quickMultiToggle.classList.toggle('border-obs-border', !multiSelectMode);
            if (quickMultiLabel) {
              quickMultiLabel.textContent = multiSelectMode ? '多选中' : '多选';
            }
            if (!multiSelectMode && selectedLabels.length > 1) {
              selectedLabels = [lastFocusedLabel];
              syncPortionUI(lastFocusedLabel);
            }
          });
        }

        const ingTrack = byId('ing-track');
        const ingFadeRight = byId('ing-fade-right');
        const ingScrollBtn = byId('ing-scroll-btn');
        const ingSwipeHint = byId('ing-swipe-hint');
        const ingDots = byId('ing-dots');
        const ingDot0 = byId('ing-dot-0');
        const ingDot1 = byId('ing-dot-1');

        if (ingTrack) {
          const hasMoreIng = ingTrack.querySelectorAll('.ing-card').length > 4;
          if (ingSwipeHint) ingSwipeHint.classList.toggle('hidden', !hasMoreIng);
          if (ingFadeRight) ingFadeRight.classList.toggle('hidden', !hasMoreIng);
          if (ingDots) ingDots.classList.toggle('hidden', !hasMoreIng);
          if (!hasMoreIng) {
            ingTrack.classList.remove('grid-flow-col', 'auto-cols-[23.5%]', 'overflow-x-auto', 'snap-x', 'snap-mandatory', 'animate-track-peek');
            ingTrack.classList.add('grid-cols-4');
          }
          if (ingScrollBtn) {
            listen(ingScrollBtn, 'click', function () {
              ingTrack.scrollBy({ left: 160, behavior: 'smooth' });
            });
          }
          listen(ingTrack, 'scroll', function () {
            const maxScroll = ingTrack.scrollWidth - ingTrack.clientWidth;
            const scrolled = ingTrack.scrollLeft;
            const pastHalf = maxScroll > 0 && scrolled > maxScroll * 0.45;
            const atEnd = maxScroll > 0 && scrolled >= maxScroll - 8;

            if (ingDot0 && ingDot1) {
              ingDot0.className = pastHalf
                ? 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200'
                : 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200';
              ingDot1.className = pastHalf
                ? 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200'
                : 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200';
            }
            if (ingFadeRight) {
              ingFadeRight.classList.toggle('opacity-0', atEnd);
              ingFadeRight.classList.toggle('pointer-events-none', atEnd);
            }
            if (ingSwipeHint && scrolled > 12) {
              ingSwipeHint.querySelectorAll('.animate-swipe-nudge').forEach(function (el) {
                el.classList.remove('animate-swipe-nudge');
              });
            }
          });
        }

        const specTrack = byId('spec-track');
        const specFadeRight = byId('spec-fade-right');
        const specScrollBtn = byId('spec-scroll-btn');
        const specSwipeHint = byId('spec-swipe-hint');
        const specDots = byId('spec-dots');
        const specDot0 = byId('spec-dot-0');
        const specDot1 = byId('spec-dot-1');

        if (specTrack) {
          const hasMoreSpec = specTrack.querySelectorAll('.obs-spec-card').length > 4;
          if (specSwipeHint) specSwipeHint.classList.toggle('hidden', !hasMoreSpec);
          if (specFadeRight) specFadeRight.classList.toggle('hidden', !hasMoreSpec);
          if (specDots) specDots.classList.toggle('hidden', !hasMoreSpec);
          if (!hasMoreSpec) {
            specTrack.classList.remove('grid-flow-col', 'auto-cols-[23.5%]', 'overflow-x-auto', 'snap-x', 'snap-mandatory', 'animate-track-peek');
            specTrack.classList.add('grid-cols-4');
          }
          if (specScrollBtn) {
            listen(specScrollBtn, 'click', function () {
              specTrack.scrollBy({ left: 160, behavior: 'smooth' });
            });
          }
          listen(specTrack, 'scroll', function () {
            const maxScroll = specTrack.scrollWidth - specTrack.clientWidth;
            const scrolled = specTrack.scrollLeft;
            const pastHalf = maxScroll > 0 && scrolled > maxScroll * 0.45;
            const atEnd = maxScroll > 0 && scrolled >= maxScroll - 8;

            if (specDot0 && specDot1) {
              specDot0.className = pastHalf
                ? 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200'
                : 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200';
              specDot1.className = pastHalf
                ? 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200'
                : 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200';
            }
            if (specFadeRight) {
              specFadeRight.classList.toggle('opacity-0', atEnd);
              specFadeRight.classList.toggle('pointer-events-none', atEnd);
            }
            if (specSwipeHint && scrolled > 12) {
              specSwipeHint.querySelectorAll('.animate-swipe-nudge').forEach(function (el) {
                el.classList.remove('animate-swipe-nudge');
              });
            }
          });
        }

        const portionTrack = byId('portion-track');
        const portionFadeRight = byId('portion-fade-right');
        const portionScrollBtn = byId('portion-scroll-btn');
        const portionSwipeHint = byId('portion-swipe-hint');
        const portionDot0 = byId('portion-dot-0');
        const portionDot1 = byId('portion-dot-1');

        if (portionTrack && portionScrollBtn) {
          listen(portionScrollBtn, 'click', function () {
            portionTrack.scrollBy({ left: 180, behavior: 'smooth' });
          });

          listen(portionTrack, 'scroll', function () {
            const maxScroll = portionTrack.scrollWidth - portionTrack.clientWidth;
            const scrolled = portionTrack.scrollLeft;
            const pastHalf = maxScroll > 0 && scrolled > maxScroll * 0.45;
            const atEnd = maxScroll > 0 && scrolled >= maxScroll - 8;

            if (portionDot0 && portionDot1) {
              portionDot0.className = pastHalf
                ? 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200'
                : 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200';
              portionDot1.className = pastHalf
                ? 'w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200'
                : 'w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200';
            }
            if (portionFadeRight) {
              portionFadeRight.classList.toggle('opacity-0', atEnd);
              portionFadeRight.classList.toggle('pointer-events-none', atEnd);
            }
            if (portionSwipeHint && scrolled > 12) {
              portionSwipeHint.querySelectorAll('.animate-swipe-nudge').forEach(function (el) {
                el.classList.remove('animate-swipe-nudge');
              });
            }
          });
        }

        const specDropdown = byId('spec-dropdown');
        const specTitle = byId('spec-dropdown-title');
        const specDropdownVal = byId('spec-dropdown-val');
        const specSlider = byId('spec-slider');
        const specMinLabel = byId('spec-min-label');
        const specMidLabel = byId('spec-mid-label');
        const specMaxLabel = byId('spec-max-label');
        const specZeroBtn = byId('spec-zero-btn');
        const specCloseBtn = byId('spec-close-btn');
        let activeSpecCard = null;

        const specTreeSlider = byId('spec-tree-slider');
        const specRippleThumb = byId('spec-ripple-thumb');
        const specRippleRing = byId('spec-ripple-ring');
        const specThumbDot = byId('spec-thumb-dot');
        const specBars = all('#spec-tree-bars .spec-bar');
        let barRandomOffsets = Array.from({ length: specBars.length }, function () {
          return Math.random() * 7;
        });

        function randomizeLandingBars() {
          barRandomOffsets = Array.from({ length: specBars.length }, function () {
            return Math.random() * 7;
          });
        }

        function renderTreeSlider(ratio?: any, selected?: any) {
          const clampedRatio = Math.max(0, Math.min(1, ratio));

          if (specRippleThumb && specBars.length > 1) {
            const firstBar = specBars[0];
            const lastBar = specBars[specBars.length - 1];
            const firstCenter = firstBar.offsetLeft + firstBar.offsetWidth / 2;
            const lastCenter = lastBar.offsetLeft + lastBar.offsetWidth / 2;
            if (lastCenter > firstCenter) {
              specRippleThumb.style.left = (firstCenter + clampedRatio * (lastCenter - firstCenter)).toFixed(2) + 'px';
            } else {
              specRippleThumb.style.left = (clampedRatio * 100) + '%';
            }
          }
          if (specRippleRing && specThumbDot) {
            specRippleRing.classList.toggle('bg-obs-green/35', selected);
            specRippleRing.classList.toggle('bg-red-500/35', !selected);
            specThumbDot.classList.toggle('bg-obs-green', selected);
            specThumbDot.classList.toggle('bg-red-600', !selected);
          }

          const total = specBars.length;
          specBars.forEach(function (bar, idx) {
            const base = 9 + (barRandomOffsets[idx] || 0);
            const pos = total > 1 ? idx / (total - 1) : 0;
            const dist = Math.abs(pos - clampedRatio);
            const rippleLift = Math.exp(-(dist * dist) / 0.01);
            bar.style.height = (base + rippleLift * 18).toFixed(1) + 'px';

            bar.classList.remove('bg-obs-green', 'bg-red-600', 'bg-obs-border', 'w-1', 'w-1.5');
            if (!selected && idx === 0) {
              bar.classList.add('bg-red-600', 'w-1.5');
            } else if (selected && pos <= clampedRatio + 0.015) {
              bar.classList.add('bg-obs-green', 'w-1.5');
            } else {
              bar.classList.add('bg-obs-border', 'w-1');
            }
          });
        }

        function updateSpecCardUI(card?: any, grams?: any, exactRatio?: any) {
          const selected = grams > 0;
          const redMask = card.querySelector('.obs-red-mask');
          const gramPill = card.querySelector('.obs-gram-pill');
          const gramVal = card.querySelector('.obs-gram-val');

          card.setAttribute('data-grams', String(grams));
          gramVal.textContent = grams + 'g';

          if (selected) {
            card.classList.remove('border', 'border-obs-border');
            card.classList.add('border-2', 'border-obs-green');
            redMask.classList.add('hidden');
            gramPill.classList.remove('bg-red-50', 'text-red-700');
            gramPill.classList.add('bg-obs-green', 'text-obs-bg');
          } else {
            card.classList.remove('border-2', 'border-obs-green');
            card.classList.add('border', 'border-obs-border');
            redMask.classList.remove('hidden');
            gramPill.classList.remove('bg-obs-green', 'text-obs-bg');
            gramPill.classList.add('bg-red-50', 'text-red-700');
          }

          if (card === activeSpecCard) {
            const min = Number(card.getAttribute('data-min') || 0);
            const max = Number(card.getAttribute('data-max') || 30);
            const ratio = typeof exactRatio === 'number'
              ? exactRatio
              : (max > min ? (grams - min) / (max - min) : 0);

            specDropdownVal.textContent = selected ? grams + 'g' : '0g (未选)';
            if (selected) {
              specDropdownVal.classList.remove('bg-red-50', 'text-red-700');
              specDropdownVal.classList.add('bg-obs-green', 'text-obs-bg');
            } else {
              specDropdownVal.classList.remove('bg-obs-green', 'text-obs-bg');
              specDropdownVal.classList.add('bg-red-50', 'text-red-700');
            }
            renderTreeSlider(ratio, selected);
          }

          if (card.getAttribute('data-key') === 'chili' && !isCustomSpiceActive) {
            const defGrams = Number(card.getAttribute('data-default') || 10);
            if (grams === 0) {
              setSpiceModeUI('none');
            } else if (grams === defGrams) {
              setSpiceModeUI('default');
            } else {
              setSpiceModeUI('custom');
            }
          }
        }

        let isCustomSpiceActive = false;
        const spiceModeBtns = Array.from(all('.spice-mode-btn'));
        const chiliCard = one('.obs-spec-card[data-key="chili"]');

        function setSpiceModeUI(mode?: any) {
          spiceModeBtns.forEach(function (btn) {
            const active = btn.getAttribute('data-spice-mode') === mode;
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.classList.toggle('bg-obs-ink', active);
            btn.classList.toggle('text-obs-bg', active);
            btn.classList.toggle('font-bold', active);
            btn.classList.toggle('shadow-sm', active);
            btn.classList.toggle('text-obs-muted', !active);
            btn.classList.toggle('font-semibold', !active);
          });
        }

        function openSpecCard(card?: any) {
          all('.obs-spec-card').forEach(function (c) {
            c.setAttribute('aria-expanded', 'false');
            c.querySelector('.obs-chevron').classList.remove('rotate-180');
          });

          activeSpecCard = card;
          card.setAttribute('aria-expanded', 'true');
          card.querySelector('.obs-chevron').classList.add('rotate-180');

          const name = card.getAttribute('data-name') || '';
          const min = Number(card.getAttribute('data-min') || 0);
          const max = Number(card.getAttribute('data-max') || 30);
          const grams = Number(card.getAttribute('data-grams') || 0);

          specTitle.textContent = name + '克重调节';
          specSlider.min = String(min);
          specSlider.max = String(max);
          specSlider.step = '1';
          specSlider.value = String(grams);
          specMinLabel.textContent = min + 'g';
          specMidLabel.textContent = Math.round((min + max) / 2) + 'g';
          specMaxLabel.textContent = max + 'g';

          specDropdown.classList.remove('hidden');
          randomizeLandingBars();
          updateSpecCardUI(card, grams);
        }

        spiceModeBtns.forEach(function (btn) {
          listen(btn, 'click', function () {
            const mode = btn.getAttribute('data-spice-mode');
            if (!chiliCard) return;

            if (mode === 'none') {
              isCustomSpiceActive = false;
              setSpiceModeUI('none');
              updateSpecCardUI(chiliCard, 0, 0);
              if (activeSpecCard === chiliCard) {
                closeSpecDropdown();
              }
            } else if (mode === 'default') {
              isCustomSpiceActive = false;
              setSpiceModeUI('default');
              const defGrams = Number(chiliCard.getAttribute('data-default') || 10);
              updateSpecCardUI(chiliCard, defGrams);
            } else if (mode === 'custom') {
              isCustomSpiceActive = true;
              setSpiceModeUI('custom');
              const curGrams = Number(chiliCard.getAttribute('data-grams') || 0);
              if (curGrams === 0) {
                const defGrams = Number(chiliCard.getAttribute('data-default') || 10);
                chiliCard.setAttribute('data-grams', String(defGrams));
              }
              openSpecCard(chiliCard);
              isCustomSpiceActive = false;
            }
          });
        });

        function closeSpecDropdown() {
          specDropdown.classList.add('hidden');
          all('.obs-spec-card').forEach(function (c) {
            c.setAttribute('aria-expanded', 'false');
            c.querySelector('.obs-chevron').classList.remove('rotate-180');
          });
          activeSpecCard = null;
        }

        all('.obs-spec-card').forEach(function (card) {
          listen(card, 'click', function () {
            if (activeSpecCard === card && !specDropdown.classList.contains('hidden')) {
              closeSpecDropdown();
              return;
            }
            openSpecCard(card);
          });
        });

        let currentRatio = 0;
        let targetRatio = 0;
        let dampFrameId = null;
        let isDraggingSlider = false;

        function runDampedLoop() {
          if (!activeSpecCard) {
            dampFrameId = null;
            return;
          }
          const diff = targetRatio - currentRatio;
          const damping = isDraggingSlider ? 0.34 : 0.2;
          if (Math.abs(diff) < 0.001) {
            currentRatio = targetRatio;
            const min = Number(activeSpecCard.getAttribute('data-min') || 0);
            const max = Number(activeSpecCard.getAttribute('data-max') || 30);
            const grams = Math.round(min + currentRatio * (max - min));
            specSlider.value = String(grams);
            updateSpecCardUI(activeSpecCard, grams, currentRatio);
            dampFrameId = null;
            return;
          }
          currentRatio += diff * damping;
          const min = Number(activeSpecCard.getAttribute('data-min') || 0);
          const max = Number(activeSpecCard.getAttribute('data-max') || 30);
          const grams = Math.round(min + currentRatio * (max - min));
          specSlider.value = String(grams);
          updateSpecCardUI(activeSpecCard, grams, currentRatio);
          dampFrameId = frame(runDampedLoop);
        }

        function setTargetFromPointer(clientX?: any, snapToDetent?: any) {
          if (!activeSpecCard || !specTreeSlider) return;
          const rect = specTreeSlider.getBoundingClientRect();
          let rawRatio = rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
          const min = Number(activeSpecCard.getAttribute('data-min') || 0);
          const max = Number(activeSpecCard.getAttribute('data-max') || 30);
          const step = Number(activeSpecCard.getAttribute('data-step') || 5);
          const rawGrams = min + rawRatio * (max - min);
          const snappedGrams = Math.round(rawGrams / step) * step;
          const snappedRatio = max > min ? (snappedGrams - min) / (max - min) : 0;

          if (snapToDetent) {
            targetRatio = snappedRatio;
            randomizeLandingBars();
          } else {
            // Subtle magnetic pull toward nearest 5g detent while dragging
            const distToDetent = Math.abs(rawRatio - snappedRatio);
            const pull = distToDetent < 0.04 ? 0.45 : 0;
            targetRatio = rawRatio + (snappedRatio - rawRatio) * pull;
          }

          if (!dampFrameId) {
            dampFrameId = frame(runDampedLoop);
          }
        }

        if (specTreeSlider) {
          listen(specTreeSlider, 'pointerdown', function (e) {
            if (activeSpecCard) {
              const min = Number(activeSpecCard.getAttribute('data-min') || 0);
              const max = Number(activeSpecCard.getAttribute('data-max') || 30);
              const grams = Number(activeSpecCard.getAttribute('data-grams') || 0);
              currentRatio = max > min ? (grams - min) / (max - min) : 0;
            }
            isDraggingSlider = true;
            specTreeSlider.setPointerCapture(e.pointerId);
            setTargetFromPointer(e.clientX, false);
          });
          listen(specTreeSlider, 'pointermove', function (e) {
            if (!isDraggingSlider) return;
            setTargetFromPointer(e.clientX, false);
          });
          listen(specTreeSlider, 'pointerup', function (e) {
            if (!isDraggingSlider) return;
            isDraggingSlider = false;
            setTargetFromPointer(e.clientX, true);
          });
          listen(specTreeSlider, 'pointercancel', function (e) {
            if (!isDraggingSlider) return;
            isDraggingSlider = false;
            setTargetFromPointer(e.clientX, true);
          });
        }

        listen(specSlider, 'input', function () {
          if (activeSpecCard) {
            updateSpecCardUI(activeSpecCard, Number(specSlider.value));
          }
        });

        listen(specZeroBtn, 'click', function () {
          if (activeSpecCard) {
            specSlider.value = '0';
            updateSpecCardUI(activeSpecCard, 0);
          }
        });

        listen(specCloseBtn, 'click', closeSpecDropdown);

        byId('obs-minus').addEventListener('click', function () {
          if (qty > 1) {
            qty -= 1;
            byId('obs-qty').textContent = String(qty);
            updatePrices();
          }
        });

        byId('obs-plus').addEventListener('click', function () {
          qty += 1;
          byId('obs-qty').textContent = String(qty);
          updatePrices();
        });

        const breakdownSheet = byId('breakdown-sheet');
        const toggleBreakdownBtn = byId('toggle-breakdown-btn');
        const breakdownArrow = byId('breakdown-arrow');
        const closeBreakdownBtn = byId('close-breakdown-btn');

        function setBreakdownOpen(open?: any) {
          breakdownSheet.classList.toggle('hidden', !open);
          toggleBreakdownBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
          breakdownArrow.classList.toggle('rotate-180', open);
        }

        listen(toggleBreakdownBtn, 'click', function () {
          const isOpen = !breakdownSheet.classList.contains('hidden');
          setBreakdownOpen(!isOpen);
        });

        listen(closeBreakdownBtn, 'click', function () {
          setBreakdownOpen(false);
        });

        listen(breakdownSheet, 'click', function (e) {
          if (e.target === breakdownSheet) {
            setBreakdownOpen(false);
          }
        });

        const dishTitleSection = byId('dish-title-section');
        const heroScrollGuide = byId('hero-scroll-guide');

        function scrollToDishTitle() {
          if (!dishTitleSection) return;
          const headerOffset = 58;
          const targetY = dishTitleSection.getBoundingClientRect().top + window.scrollY - headerOffset;
          window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
        }

        if (heroScrollGuide) {
          listen(heroScrollGuide, 'click', scrollToDishTitle);
        }

        if (dishTitleSection && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          later(function () {
            if (window.scrollY < 16) {
              scrollToDishTitle();
            }
          }, 900);
        }

        const addCartBtn = byId('obs-add-cart-btn');
        const addCartIcon = byId('obs-add-cart-icon');
        const cartToast = byId('obs-cart-toast');
        const cartToastText = byId('obs-cart-toast-text');
        let cartBusy = false;
        let toastTimer = null;

        // 售罄 / 超出配送范围：先把底部按钮锁掉，避免顾客点了才发现下不了单
        if (model.soldOut) {
          if (addCartBtn) {
            addCartBtn.disabled = true;
            addCartBtn.classList.remove('bg-obs-ink');
            addCartBtn.classList.add('bg-obs-muted', 'cursor-not-allowed');
          }
          if (addCartLabel) addCartLabel.textContent = '已售罄';
          if (addCartIcon) addCartIcon.textContent = 'block';
        } else if (model.outOfRange) {
          if (addCartLabel) addCartLabel.textContent = '超出配送范围 · 改自提';
          if (addCartIcon) addCartIcon.textContent = 'storefront';
        }

        if (addCartBtn && addCartIcon && addCartLabel) {
          listen(addCartBtn, 'click', function () {
            if (cartBusy || model.soldOut) return;
            if (model.outOfRange) {
              actions.onSwitchToPickup && actions.onSwitchToPickup();
              return;
            }
            cartBusy = true;
            addCartBtn.setAttribute('aria-busy', 'true');
            addCartBtn.disabled = true;
            addCartIcon.textContent = 'progress_activity';
            addCartIcon.classList.add('animate-obs-spin');
            addCartLabel.textContent = '正在加入...';
            triggerTopLoader();

            // 组装业务载荷：每个选中规格各一行（多选时逐行入车）
            const lines = selectedLabels.map(function (label) {
              const p = getPortionData(label);
              return {
                portionId: p.id,
                portionLabel: label,
                options: buildOptions(label),
                total: Number((unitPriceOf(label) * qty).toFixed(2)),
              };
            });
            const grandTotal = lines.reduce(function (s, l) { return s + l.total; }, 0);
            const summary = selectedLabels.join('+') + ' ×' + qty + ' · ¥' + grandTotal.toFixed(2);
            actions.onAddToCart && actions.onAddToCart({ qty, lines, summary });

            later(function () {
              addCartIcon.classList.remove('animate-obs-spin');
              addCartIcon.textContent = 'check_circle';
              addCartBtn.classList.remove('bg-obs-ink');
              addCartBtn.classList.add('bg-obs-green');
              addCartLabel.textContent = '已加入餐车';

              if (cartToast && cartToastText) {
                cartToastText.textContent = '已加入' + model.dishName + ' (' + summary + ')';
                cartToast.classList.remove('hidden');
                if (toastTimer) window.clearTimeout(toastTimer);
                toastTimer = later(function () {
                  cartToast.classList.add('hidden');
                }, 2200);
              }

              later(function () {
                addCartBtn.disabled = false;
                addCartBtn.removeAttribute('aria-busy');
                addCartBtn.classList.remove('bg-obs-green');
                addCartBtn.classList.add('bg-obs-ink');
                addCartIcon.textContent = 'shopping_bag';
                const totalBowls = (selectedLabels.length || 1) * qty;
                addCartLabel.textContent = totalBowls > 1 ? '加入购物车 (' + totalBowls + ')' : '加入购物车';
                cartBusy = false;
              }, 1300);
            }, 550);
          });
        }

        // 初始渲染：把设计稿里的静态文案换成真实数据
        renderSlide();
        syncPortionUI(lastFocusedLabel);

  return function dispose() {
    listeners.forEach((off) => off());
    timers.forEach((id) => window.clearTimeout(id));
    frames.forEach((id) => window.cancelAnimationFrame(id));
  };
}

/** 组件内使用：DOM 就绪后初始化，DOM 重建或卸载时清理 */
export function useDishSpecSheetEngine(
  active: boolean,
  model: SpecSheetModel | null,
  actions: SpecSheetActions = {},
  htmlKey = '',
) {
  useEffect(() => {
    if (!active || !model) return;
    let dispose: Disposer | undefined;
    // 等 DOM 真正插入后再跑（dangerouslySetInnerHTML 在 commit 阶段完成）
    const id = window.setTimeout(() => {
      try {
        dispose = mountDishSpecSheetEngine(model, actions);
      } catch (err) {
        console.error('[DishSpecSheet] 引擎初始化失败', err);
      }
    }, 0);
    return () => {
      window.clearTimeout(id);
      dispose?.();
    };
    // htmlKey 变化 = innerHTML 被整体替换，旧监听全部失效，必须重挂
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, htmlKey]);
}
