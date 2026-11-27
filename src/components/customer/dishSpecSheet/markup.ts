/* 由设计稿 code.html 逐字转换而来（scripts/../dishSpecSheet/build 说明见提交信息）。
   DOM 结构与 class 保持原样，便于后续接线时逐块替换；图片已换成本地素材。 */
export const DISH_SPEC_SHEET_HTML = `<div class="min-h-[884px] max-w-md mx-auto bg-obs-bg flex flex-col relative pb-36" data-stitch-vh="min-h-[884px]===min-h-screen">

    
    <header class="sticky top-0 z-30 bg-obs-bg/95 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-2 border-b border-obs-border/60">
      <div id="obs-top-loader" class="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 overflow-hidden">
        <div id="obs-top-loader-bar" class="w-full h-full bg-gradient-to-r from-obs-green via-obs-amber to-obs-green animate-loader-sweep"></div>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obs-bg border border-obs-border text-xs font-semibold text-obs-ink hover:bg-obs-surface hover:border-obs-ink/40 active:scale-95 transition-all">
          <span class="material-symbols-outlined text-base" aria-hidden="true">qr_code_2</span>
          <span>专属码</span>
        </button>
        <button type="button" id="open-promo-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-obs-bg border border-obs-border text-xs font-semibold text-obs-ink hover:border-obs-ink active:scale-95 transition-all">
          <span class="material-symbols-outlined text-base text-obs-amber" aria-hidden="true">confirmation_number</span>
          <span>活动与优惠券</span>
        </button>
      </div>
      <button type="button" aria-label="关闭详情" class="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink hover:border-obs-ink/40 active:scale-95 transition-all shrink-0">
        <span class="material-symbols-outlined text-base" aria-hidden="true">close</span>
      </button>
    </header>

    
    <main class="flex-1 flex flex-col animate-vertical-peek">

      
      <section class="px-0 obs-enter obs-delay-1">
        <div class="relative rounded-none overflow-hidden bg-obs-ink">
          <img id="obs-img" src="/img/dish-noodle-braised-beef.webp" alt="红烧牛肉面" class="w-full h-64 object-cover transition-opacity duration-200">

          
          <span id="obs-counter" class="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-obs-ink/75 text-obs-bg font-customer-mono text-xs tabular-nums">1/2</span>

          
          <span id="obs-caption" class="absolute bottom-3 left-3 px-2 py-0.5 rounded-md bg-obs-ink/75 text-obs-bg text-xs font-semibold">主图</span>

          
          <button type="button" id="obs-prev" aria-label="上一张" class="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-obs-ink/60 text-obs-bg inline-flex items-center justify-center hover:bg-obs-ink/85">
            <span class="material-symbols-outlined text-base" aria-hidden="true">chevron_left</span>
          </button>
          <button type="button" id="obs-next" aria-label="下一张" class="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-obs-ink/60 text-obs-bg inline-flex items-center justify-center hover:bg-obs-ink/85">
            <span class="material-symbols-outlined text-base" aria-hidden="true">chevron_right</span>
          </button>

          
          <div class="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
            <span id="obs-dot-0" class="w-3.5 h-1.5 rounded-full bg-obs-bg"></span>
            <span id="obs-dot-1" class="w-1.5 h-1.5 rounded-full bg-obs-bg/50"></span>
          </div>
        </div>
      </section>

      
      <section id="dish-title-section" class="scroll-mt-16 px-4 pt-4 pb-4 border-b border-obs-border flex flex-col gap-2 obs-enter obs-delay-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 text-xs text-obs-muted">
            <span>面食工坊</span>
            <span>·</span>
            <span class="inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-sm" aria-hidden="true">schedule</span>
              <span>约8分钟现制</span>
            </span>
            <span>·</span>
            <span class="text-obs-amber font-semibold">招牌</span>
          </div>

          
          <button type="button" id="hero-scroll-guide" aria-label="向下滚动查看红烧牛肉面详情" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-semibold shrink-0 hover:border-obs-ink transition-colors">
            <span class="material-symbols-outlined text-xs text-obs-amber animate-scroll-down-nudge" aria-hidden="true">swipe_vertical</span>
            <span>下滑看更多</span>
            <span class="material-symbols-outlined text-xs text-obs-amber animate-scroll-down-nudge" aria-hidden="true">keyboard_double_arrow_down</span>
          </button>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <h1 class="text-2xl font-bold text-obs-ink tracking-tight">红烧牛肉面</h1>
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-amber text-obs-bg text-xs font-bold">
            <span class="material-symbols-outlined text-xs" style="font-variation-settings: &#39;FILL&#39; 1;" aria-hidden="true">workspace_premium</span>
            <span>招牌</span>
          </span>
        </div>

        <p class="text-xs text-obs-muted leading-relaxed">
          牛骨高汤小火慢炖 4 小时，牛腩切块厚实软烂，碱水面现煮弹牙，汤浓面香一碗见底。
        </p>

        <div class="flex items-baseline gap-2 pt-1 flex-wrap">
          <p id="obs-unit-price" class="font-display text-2xl font-bold text-obs-green tracking-tight tabular-nums">¥10.00</p>
          <span id="obs-orig-price" class="font-display text-sm text-obs-muted line-through tracking-tight tabular-nums">¥12.50</span>
          <span id="obs-discount-tag" class="px-1.5 py-0.5 rounded-md bg-obs-bg border border-obs-amber text-obs-amber font-customer-mono text-xs font-bold">8折</span>
        </div>
      </section>

      
      <section id="portion-ingredients-section" class="py-4 border-b border-obs-border flex flex-col gap-3 obs-enter obs-delay-3">
        <div class="px-4 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="material-symbols-outlined text-base text-obs-green" aria-hidden="true">restaurant</span>
            <h2 class="text-sm font-bold text-obs-ink">产品配料</h2>
            <span id="ing-portion-name" class="px-2 py-0.5 rounded-full bg-obs-ink text-obs-bg text-[11px] font-semibold">小份</span>
          </div>

          
          <div id="ing-swipe-hint" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-semibold">
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">swipe</span>
            <span>左右滑动看更多</span>
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">double_arrow</span>
          </div>
        </div>

        <div class="relative">
          <div id="ing-track" class="px-4 pt-2 grid grid-flow-col auto-cols-[23.5%] gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar animate-track-peek">
            <div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink">
              <span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">盒马生鲜</span>
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                <img src="/img/dish-noodle-zhajiang.webp" alt="碱水面" class="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105">
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">碱水面</span>
              <span id="ing-noodles-qty" class="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">250g</span>
            </div>

            <div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink">
              <span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">盒马生鲜</span>
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                <img src="/img/dish-braised-pork-chop.webp" alt="炖牛腩" class="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105">
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">炖牛腩</span>
              <span id="ing-beef-qty" class="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">3块</span>
            </div>

            <div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink">
              <span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">盒马生鲜</span>
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                <img src="/img/dish-noodle-beef-offal.webp" alt="牛骨汤" class="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105">
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">牛骨汤</span>
              <span id="ing-broth-qty" class="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">350ml</span>
            </div>

            <div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink">
              <span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">盒马生鲜</span>
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                <img src="/img/dish-braised-kelp.webp" alt="小青菜" class="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105">
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">小青菜</span>
              <span id="ing-greens-qty" class="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">2棵</span>
            </div>

            <div class="ing-card snap-start relative p-1.5 rounded-2xl bg-obs-bg flex flex-col items-center gap-1.5 text-obs-ink">
              <span class="absolute -top-1.5 right-0.5 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-bold leading-none shadow-sm ring-1 ring-white">盒马生鲜</span>
              <div class="w-16 h-16 rounded-xl overflow-hidden bg-obs-bg shrink-0">
                <img src="/img/dish-braised-egg.webp" alt="秘制卤蛋" class="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105">
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">秘制卤蛋</span>
              <span id="ing-egg-qty" class="px-1.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink font-display tracking-tight text-[11px] font-bold leading-none tabular-nums">1颗</span>
            </div>
          </div>

          
          <div id="ing-fade-right" class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-1 transition-opacity duration-300">
            <button type="button" id="ing-scroll-btn" aria-label="向右查看更多配料" class="pointer-events-auto w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge">
              <span class="material-symbols-outlined text-sm" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        </div>

        
        <div id="ing-dots" class="flex items-center justify-center gap-1.5" aria-hidden="true">
          <span id="ing-dot-0" class="w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200"></span>
          <span id="ing-dot-1" class="w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200"></span>
        </div>
      </section>

      
      <section class="py-4 border-b border-obs-border flex flex-col gap-3 obs-enter obs-delay-4">
        <div class="px-4 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-bold text-obs-ink">份量</h2>
            <span class="text-xs text-obs-muted">必选</span>
          </div>
          
          <div id="portion-swipe-hint" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-semibold">
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">swipe</span>
            <span>左右滑动选更多</span>
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">double_arrow</span>
          </div>
        </div>

        <div class="relative">
          <div id="portion-track" class="px-4 grid grid-flow-col grid-rows-2 auto-cols-[46%] gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar animate-track-peek">
            
            <button type="button" data-extra="0" data-label="小份" data-ingredients="250g|3块|350ml|2棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-ink text-obs-bg border border-obs-ink text-left flex items-center gap-2 transition-colors">
              <img src="/img/dish-noodle-braised-beef.webp" alt="小份红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">小份</span>
                  <span class="obs-check material-symbols-outlined text-sm shrink-0" aria-hidden="true">check_circle</span>
                </div>
                <p class="obs-sub text-[11px] opacity-80 leading-tight mt-0.5 truncate">250g面+3块肉</p>
              </div>
            </button>

            
            <button type="button" data-extra="-2" data-label="迷你碗" data-ingredients="180g|2块|280ml|1棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-bg text-obs-ink border border-obs-border text-left flex items-center gap-2 hover:border-obs-ink transition-colors">
              <img src="/img/dish-noodle-braised-beef.webp" alt="迷你碗红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">迷你碗</span>
                  <span class="obs-price-tag font-customer-mono text-lg font-bold text-obs-green shrink-0 leading-none">-¥2</span>
                </div>
                <p class="obs-sub text-[11px] text-obs-muted leading-tight mt-0.5 truncate">180g面+2块肉</p>
              </div>
            </button>

            
            <button type="button" data-extra="1" data-label="标准份" data-ingredients="300g|4块|400ml|2棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-bg text-obs-ink border border-obs-border text-left flex items-center gap-2 hover:border-obs-ink transition-colors">
              <img src="/img/dish-noodle-braised-beef.webp" alt="标准份红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">标准份</span>
                  <span class="obs-price-tag font-customer-mono text-lg font-bold text-obs-amber shrink-0 leading-none">+¥1</span>
                </div>
                <p class="obs-sub text-[11px] text-obs-muted leading-tight mt-0.5 truncate">300g面+4块肉</p>
              </div>
            </button>

            
            <button type="button" data-extra="3" data-label="大份" data-ingredients="350g|5块|450ml|3棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-bg text-obs-ink border border-obs-border text-left flex items-center gap-2 hover:border-obs-ink transition-colors">
              <img src="/img/dish-noodle-beef-offal.webp" alt="大份红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">大份</span>
                  <span class="obs-price-tag font-customer-mono text-lg font-bold text-obs-amber shrink-0 leading-none">+¥3</span>
                </div>
                <p class="obs-sub text-[11px] text-obs-muted leading-tight mt-0.5 truncate">350g面+5块肉</p>
              </div>
            </button>

            
            <button type="button" data-extra="6" data-label="加肉双拼" data-ingredients="350g|8块|450ml|3棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-bg text-obs-ink border border-obs-border text-left flex items-center gap-2 hover:border-obs-ink transition-colors">
              <img src="/img/dish-noodle-beef-offal.webp" alt="加肉双拼红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">加肉双拼</span>
                  <span class="obs-price-tag font-customer-mono text-lg font-bold text-obs-amber shrink-0 leading-none">+¥6</span>
                </div>
                <p class="obs-sub text-[11px] text-obs-muted leading-tight mt-0.5 truncate">350g面+8块肉</p>
              </div>
            </button>

            
            <button type="button" data-extra="10" data-label="豪华霸王碗" data-ingredients="500g|10块|550ml|4棵" class="obs-portion snap-start relative p-2 rounded-2xl bg-obs-bg text-obs-ink border border-obs-border text-left flex items-center gap-2 hover:border-obs-ink transition-colors">
              <img src="/img/dish-noodle-beef-offal.webp" alt="豪华霸王碗红烧牛肉面" class="w-11 h-11 rounded-xl object-cover shrink-0 bg-obs-surface">
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate">霸王碗</span>
                  <span class="obs-price-tag font-customer-mono text-lg font-bold text-obs-amber shrink-0 leading-none">+¥10</span>
                </div>
                <p class="obs-sub text-[11px] text-obs-muted leading-tight mt-0.5 truncate">500g面+10块肉</p>
              </div>
            </button>
          </div>

          
          <div id="portion-fade-right" class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-1 transition-opacity duration-300">
            <button type="button" id="portion-scroll-btn" aria-label="向右查看更多份量" class="pointer-events-auto w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge">
              <span class="material-symbols-outlined text-sm" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        </div>

        
        <div class="flex items-center justify-center gap-1.5" aria-hidden="true">
          <span id="portion-dot-0" class="w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200"></span>
          <span id="portion-dot-1" class="w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200"></span>
        </div>
      </section>

      
      <section class="py-4 flex flex-col gap-3 obs-enter obs-delay-5">
        <div class="px-4 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-bold text-obs-ink">佐料克重规格</h2>
            <span class="text-xs text-obs-muted">点击调克重</span>
          </div>
          
          <div id="spec-swipe-hint" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-obs-surface border border-obs-border text-obs-ink text-[11px] font-semibold">
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">swipe</span>
            <span>左右滑动看更多</span>
            <span class="material-symbols-outlined text-xs text-obs-amber animate-swipe-nudge" aria-hidden="true">double_arrow</span>
          </div>
        </div>

        
        <div class="px-4">
          <div id="spice-mode-bar" class="inline-flex items-center self-start flex-wrap gap-1 p-1 rounded-xl bg-obs-surface border border-obs-border" role="group" aria-label="辣度快捷模式">
            <button type="button" data-spice-mode="none" aria-pressed="false" class="spice-mode-btn py-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-obs-muted hover:text-obs-ink transition-colors inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-xs" aria-hidden="true">block</span>
              <span>统一不辣</span>
            </button>
            <button type="button" data-spice-mode="default" aria-pressed="true" class="spice-mode-btn py-1.5 px-2.5 rounded-lg bg-obs-ink text-obs-bg text-[11px] font-bold shadow-sm transition-colors inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-xs" aria-hidden="true">local_fire_department</span>
              <span>默认辣</span>
            </button>
            <button type="button" data-spice-mode="custom" aria-pressed="false" class="spice-mode-btn py-1.5 px-2.5 rounded-lg text-[11px] font-semibold text-obs-muted hover:text-obs-ink transition-colors inline-flex items-center gap-1">
              <span class="material-symbols-outlined text-xs" aria-hidden="true">tune</span>
              <span>用户自加辣</span>
            </button>
          </div>
        </div>

        <div class="relative">
          <div id="spec-track" class="px-4 grid grid-flow-col auto-cols-[23.5%] gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar animate-track-peek">
          
          <button type="button" data-key="chili" data-name="辣椒" data-min="0" data-max="30" data-step="5" data-grams="10" data-default="10" aria-expanded="false" class="obs-spec-card p-1.5 rounded-2xl bg-obs-bg border-2 border-obs-green flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
            <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
              <img src="/img/dish-noodle-zhajiang.webp" alt="辣椒" class="w-full h-full object-cover">
              <div class="obs-red-mask hidden absolute inset-0 bg-red-600/80 flex items-center justify-center">
                <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
              </div>
            </div>
            <span class="text-xs font-bold text-obs-ink leading-none">辣椒</span>
            <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-obs-green text-obs-bg font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
              <span class="obs-gram-val">10g</span>
              <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
            </span>
          </button>

          
          <button type="button" data-key="scallion" data-name="葱花" data-min="0" data-max="25" data-step="5" data-grams="10" data-default="10" aria-expanded="false" class="obs-spec-card p-1.5 rounded-2xl bg-obs-bg border-2 border-obs-green flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
            <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
              <img src="/img/dish-noodle-pea.webp" alt="葱花" class="w-full h-full object-cover">
              <div class="obs-red-mask hidden absolute inset-0 bg-red-600/80 flex items-center justify-center">
                <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
              </div>
            </div>
            <span class="text-xs font-bold text-obs-ink leading-none">葱花</span>
            <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-obs-green text-obs-bg font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
              <span class="obs-gram-val">10g</span>
              <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
            </span>
          </button>

          
          <button type="button" data-key="cilantro" data-name="香菜" data-min="0" data-max="25" data-step="5" data-grams="0" data-default="10" aria-expanded="false" class="obs-spec-card p-1.5 rounded-2xl bg-obs-bg border border-obs-border flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
            <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
              <img src="/img/dish-braised-kelp.webp" alt="香菜" class="w-full h-full object-cover">
              <div class="obs-red-mask absolute inset-0 bg-red-600/80 flex items-center justify-center">
                <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
              </div>
            </div>
            <span class="text-xs font-bold text-obs-ink leading-none">香菜</span>
            <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
              <span class="obs-gram-val">0g</span>
              <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
            </span>
          </button>

          
          <button type="button" data-key="sauce" data-name="酱汁" data-min="0" data-max="50" data-step="5" data-grams="25" data-default="25" aria-expanded="false" class="obs-spec-card p-1.5 rounded-2xl bg-obs-bg border-2 border-obs-green flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
            <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
              <img src="/img/dish-noodle-braised-beef.webp" alt="酱汁" class="w-full h-full object-cover">
              <div class="obs-red-mask hidden absolute inset-0 bg-red-600/80 flex items-center justify-center">
                <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
              </div>
            </div>
            <span class="text-xs font-bold text-obs-ink leading-none">酱汁</span>
            <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-obs-green text-obs-bg font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
              <span class="obs-gram-val">25g</span>
              <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
            </span>
          </button>
            
            <button type="button" data-key="garlic" data-name="蒜泥" data-min="0" data-max="30" data-step="5" data-grams="10" data-default="10" aria-expanded="false" class="obs-spec-card snap-start p-1.5 rounded-2xl bg-obs-bg border-2 border-obs-green flex flex-col items-center gap-1.5 text-obs-ink transition-colors">
              <div class="relative w-16 h-16 rounded-xl overflow-hidden bg-obs-surface shrink-0">
                <img src="/img/dish-braised-pork-chop.webp" alt="蒜泥" class="w-full h-full object-cover">
                <div class="obs-red-mask hidden absolute inset-0 bg-red-600/80 flex items-center justify-center">
                  <span class="material-symbols-outlined text-lg text-white" aria-hidden="true">block</span>
                </div>
              </div>
              <span class="text-xs font-bold text-obs-ink leading-none">蒜泥</span>
              <span class="obs-gram-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-obs-green text-obs-bg font-display tracking-tight tabular-nums text-[11px] font-bold leading-none">
                <span class="obs-gram-val">10g</span>
                <span class="obs-chevron material-symbols-outlined text-xs transition-transform duration-200" aria-hidden="true">expand_more</span>
              </span>
            </button>
          </div>

          
          <div id="spec-fade-right" class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-obs-bg via-obs-bg/75 to-transparent flex items-center justify-end pr-1 transition-opacity duration-300">
            <button type="button" id="spec-scroll-btn" aria-label="向右查看更多佐料" class="pointer-events-auto w-6 h-6 rounded-full bg-obs-ink/85 text-obs-bg shadow-sm inline-flex items-center justify-center animate-swipe-nudge">
              <span class="material-symbols-outlined text-sm" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        </div>

        
        <div id="spec-dots" class="flex items-center justify-center gap-1.5" aria-hidden="true">
          <span id="spec-dot-0" class="w-4 h-1.5 rounded-full bg-obs-ink transition-all duration-200"></span>
          <span id="spec-dot-1" class="w-1.5 h-1.5 rounded-full bg-obs-border transition-all duration-200"></span>
        </div>

        
        <div class="px-4">
          <div id="spec-dropdown" class="hidden relative overflow-hidden rounded-2xl border border-white/90 ring-1 ring-obs-ink/10 shadow-[0_14px_30px_-10px_rgba(15,19,26,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] p-3.5 flex flex-col gap-3 backdrop-blur-md backdrop-saturate-150" style="background: linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(247,248,250,0.72) 55%, rgba(255,255,255,0.82) 100%), radial-gradient(circle at 15% 20%, rgba(21,128,61,0.10), transparent 55%), radial-gradient(circle at 88% 85%, rgba(180,83,9,0.08), transparent 55%);">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span id="spec-dropdown-title" class="text-xs font-bold text-obs-ink">辣椒克重调节</span>
              <span id="spec-dropdown-val" class="px-2 py-0.5 rounded-full bg-obs-green text-obs-bg font-display tracking-tight tabular-nums text-xs font-bold tabular-nums shadow-sm">10g</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="spec-zero-btn" class="px-2.5 py-1 rounded-full bg-white/80 border border-obs-border/80 text-[11px] font-semibold text-red-700 hover:border-red-400 transition-colors shadow-sm">
                不加 (0g)
              </button>
              <button type="button" id="spec-close-btn" aria-label="收起调节菜单" class="w-6 h-6 rounded-full bg-white/80 border border-obs-border/80 inline-flex items-center justify-center text-obs-muted hover:text-obs-ink shadow-sm">
                <span class="material-symbols-outlined text-sm" aria-hidden="true">expand_less</span>
              </button>
            </div>
          </div>

          <div class="flex flex-col gap-2 pt-1">
            <div id="spec-tree-slider" class="relative h-12 px-2 rounded-xl bg-white/60 border border-white/90 ring-1 ring-obs-ink/5 shadow-[inset_0_1px_2px_rgba(15,19,26,0.05)] flex items-center select-none touch-none cursor-ew-resize">
              
              <div id="spec-tree-bars" class="w-full h-9 flex items-center justify-between px-1 pointer-events-none">
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-green transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
                <span class="spec-bar w-1 rounded-full bg-obs-border transition-colors duration-150" data-base="12" style="height: 12px;"></span>
              </div>

              
              <div id="spec-ripple-thumb" class="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-[5] will-change-transform" style="left: 33.3%;">
                <span id="spec-ripple-ring" class="absolute top-1/2 left-1/2 w-6 h-6 rounded-full bg-obs-green/35 animate-ripple-ring"></span>
                <span id="spec-thumb-dot" class="relative block w-4 h-4 rounded-full bg-obs-green border-2 border-obs-bg shadow-md"></span>
              </div>

              
              <input id="spec-slider" type="range" min="0" max="30" step="1" value="10" aria-label="佐料克重滑块" class="sr-only">
            </div>

            <div class="flex items-center justify-between text-[11px] font-customer-mono text-obs-muted px-0.5">
              <span id="spec-min-label">0g</span>
              <span id="spec-mid-label">15g</span>
              <span id="spec-max-label">30g</span>
            </div>
          </div>
        </div>
        </div>
      </section>

    </main>

    
    <div id="breakdown-sheet" class="hidden fixed inset-0 z-20 bg-obs-ink/40 flex items-end justify-center">
      <div class="w-full max-w-md bg-obs-bg rounded-t-3xl border-t border-obs-border px-5 pt-5 pb-32 flex flex-col gap-3.5 shadow-lg animate-sheet-up">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-obs-ink">折扣合计明细</h2>
            <span id="bd-discount-badge" class="px-2 py-0.5 rounded-full bg-obs-green/10 text-obs-green text-[11px] font-bold">8折</span>
          </div>
          <button type="button" id="close-breakdown-btn" aria-label="收起明细" class="w-7 h-7 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink">
            <span class="material-symbols-outlined text-sm" aria-hidden="true">keyboard_arrow_down</span>
          </button>
        </div>

        <div class="rounded-2xl bg-obs-surface border border-obs-border p-3.5 flex flex-col gap-2.5 text-xs">
          <div class="flex items-center justify-between text-obs-ink">
            <span class="text-obs-muted">菜品原价 <span id="bd-qty-label" class="font-customer-mono">×1</span></span>
            <span id="bd-orig-total" class="font-customer-mono font-medium tabular-nums">¥12.50</span>
          </div>
          <div class="flex items-center justify-between text-obs-ink">
            <span class="text-obs-muted">份量加价 <span id="bd-portion-label">(小份)</span></span>
            <span id="bd-extra-total" class="font-customer-mono font-medium tabular-nums">+¥0.00</span>
          </div>
          <div class="flex items-center justify-between text-obs-green">
            <span>招牌限时折扣立减</span>
            <span id="bd-discount-saved" class="font-customer-mono font-semibold tabular-nums">-¥2.50</span>
          </div>
          <div class="border-t border-obs-border pt-2.5 flex items-center justify-between">
            <span class="text-sm font-bold text-obs-ink">折后合计</span>
            <span id="bd-final-total" class="font-customer-mono text-base font-bold text-obs-green tabular-nums">¥10.00</span>
          </div>
        </div>
      </div>
    </div>

    
    <footer class="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto bg-obs-bg/95 backdrop-blur-md border-t border-obs-border flex flex-col">
      
      <div id="quick-portion-dock" class="px-4 py-2 border-b border-obs-border bg-obs-surface/90 flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
          <button type="button" data-label="小份" class="quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-ink text-obs-bg border border-obs-ink text-[11px] font-bold transition-colors">
            小份
          </button>
          <button type="button" data-label="标准份" class="quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-bg text-obs-ink border border-obs-border text-[11px] font-semibold hover:border-obs-ink transition-colors">
            标准份 <span class="text-obs-amber font-display">+¥1</span>
          </button>
          <button type="button" data-label="大份" class="quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-bg text-obs-ink border border-obs-border text-[11px] font-semibold hover:border-obs-ink transition-colors">
            大份 <span class="text-obs-amber font-display">+¥3</span>
          </button>
          <button type="button" data-label="霸王碗" class="quick-portion-chip shrink-0 px-2.5 py-1 rounded-full bg-obs-bg text-obs-ink border border-obs-border text-[11px] font-semibold hover:border-obs-ink transition-colors">
            霸王碗 <span class="text-obs-amber font-display">+¥10</span>
          </button>
        </div>

        <button type="button" id="quick-multi-toggle" aria-pressed="false" class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-obs-bg border border-obs-border text-[11px] font-bold text-obs-ink hover:border-obs-ink transition-colors">
          <span class="material-symbols-outlined text-xs" aria-hidden="true">checklist</span>
          <span id="quick-multi-label">多选</span>
        </button>
      </div>

      
      <div class="px-4 py-2.5 flex items-center justify-between gap-3">
        
        <div class="inline-flex items-center rounded-full border border-obs-border bg-obs-bg px-1 py-0.5 shrink-0">
          <button type="button" id="obs-minus" aria-label="减少数量" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-obs-muted hover:text-obs-ink hover:bg-obs-surface active:scale-90 transition-all">
            <span class="material-symbols-outlined text-base" aria-hidden="true">remove</span>
          </button>
          <span id="obs-qty" class="w-7 text-center font-customer-mono text-sm font-bold text-obs-ink tabular-nums">1</span>
          <button type="button" id="obs-plus" aria-label="增加数量" class="w-8 h-8 rounded-full inline-flex items-center justify-center text-obs-ink hover:bg-obs-surface active:scale-90 transition-all">
            <span class="material-symbols-outlined text-base" aria-hidden="true">add</span>
          </button>
        </div>

        
        <button type="button" id="toggle-breakdown-btn" aria-expanded="false" aria-controls="breakdown-sheet" class="flex flex-col items-start min-w-0 text-left group">
          <span class="inline-flex items-center gap-1 text-[11px] text-obs-muted group-hover:text-obs-ink transition-colors whitespace-nowrap">
            <span>合计</span>
            <span id="obs-saved-inline" class="font-medium text-obs-green">已省¥2.50</span>
            <span id="breakdown-arrow" class="material-symbols-outlined text-sm transition-transform duration-200" aria-hidden="true">keyboard_arrow_up</span>
          </span>
          <span id="obs-total" class="font-display text-lg font-bold text-obs-green tracking-tight tabular-nums leading-tight">¥10.00</span>
        </button>

        
        <button type="button" id="obs-add-cart-btn" class="shrink-0 px-5 py-2.5 rounded-full bg-obs-ink text-obs-bg text-xs font-bold inline-flex items-center gap-1.5 hover:bg-obs-ink/90 hover:-translate-y-0.5 hover:shadow-md active:scale-95 transition-all">
          <span id="obs-add-cart-icon" class="material-symbols-outlined text-base" aria-hidden="true">shopping_bag</span>
          <span id="obs-add-cart-label">加入购物车</span>
        </button>
      </div>
    </footer>

    
    <div id="obs-cart-toast" role="status" aria-live="polite" class="hidden fixed bottom-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold shadow-lg flex items-center gap-1.5 animate-sheet-up whitespace-nowrap">
      <span class="material-symbols-outlined text-sm text-emerald-400" aria-hidden="true">check_circle</span>
      <span id="obs-cart-toast-text">已加入购物车</span>
    </div>

    
    <div id="promo-modal" class="hidden fixed inset-0 z-40 bg-obs-ink/50 flex items-end justify-center">
      <div class="w-full max-w-md bg-obs-bg rounded-t-3xl p-5 flex flex-col gap-4 border-t border-obs-border animate-sheet-up">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold text-obs-ink">菜品活动与优惠券</h2>
          <button type="button" id="close-promo-btn" aria-label="关闭弹窗" class="w-8 h-8 rounded-full bg-obs-surface border border-obs-border inline-flex items-center justify-center text-obs-muted hover:text-obs-ink">
            <span class="material-symbols-outlined text-base" aria-hidden="true">close</span>
          </button>
        </div>

        
        <div role="tablist" aria-label="活动与优惠券" class="grid grid-cols-2 p-1 rounded-full bg-obs-surface border border-obs-border gap-1">
          <button type="button" role="tab" aria-selected="true" data-tab="activities" class="promo-tab py-1.5 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold transition-colors">
            相关活动 (3)
          </button>
          <button type="button" role="tab" aria-selected="false" data-tab="coupons" class="promo-tab py-1.5 rounded-full text-obs-muted text-xs font-semibold transition-colors">
            可用优惠券 (2)
          </button>
        </div>

        
        <div id="panel-activities" role="tabpanel" class="flex flex-col gap-2.5">
          <div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-start gap-2.5">
            <span class="px-2 py-0.5 rounded-md bg-obs-amber text-obs-bg text-xs font-bold shrink-0">8折</span>
            <div>
              <p class="text-xs font-bold text-obs-ink">招牌牛肉面限时特惠</p>
              <p class="text-xs text-obs-muted mt-0.5">当前下单立省 ¥2.50，与份量加价同享</p>
            </div>
          </div>
          <div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-start gap-2.5">
            <span class="px-2 py-0.5 rounded-md bg-obs-ink text-obs-bg text-xs font-bold shrink-0">赠礼</span>
            <div>
              <p class="text-xs font-bold text-obs-ink">大份牛腩面加赠卤蛋</p>
              <p class="text-xs text-obs-muted mt-0.5">选择大份（350g面+5块牛腩）自动随餐赠送</p>
            </div>
          </div>
          <div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-start gap-2.5">
            <span class="px-2 py-0.5 rounded-md bg-obs-green text-obs-bg text-xs font-bold shrink-0">满减</span>
            <div>
              <p class="text-xs font-bold text-obs-ink">搭配冰皮煎饺立减 ¥4</p>
              <p class="text-xs text-obs-muted mt-0.5">加购 4 个黑猪冰皮煎饺自动触发套餐立减</p>
            </div>
          </div>
        </div>

        
        <div id="panel-coupons" role="tabpanel" class="hidden flex flex-col gap-2.5">
          <div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="px-2.5 py-1.5 rounded-xl bg-obs-bg border border-obs-border text-center shrink-0">
                <p class="font-customer-mono text-base font-bold text-obs-green">¥3</p>
                <p class="text-[10px] text-obs-muted">满10可用</p>
              </div>
              <div>
                <p class="text-xs font-bold text-obs-ink">面食工坊立减券</p>
                <p class="text-xs text-obs-muted mt-0.5">有效期至今日 23:59</p>
              </div>
            </div>
            <button type="button" class="claim-coupon shrink-0 px-3 py-1.5 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold">立即领取</button>
          </div>

          <div class="p-3 rounded-2xl bg-obs-surface border border-obs-border flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="px-2.5 py-1.5 rounded-xl bg-obs-bg border border-obs-border text-center shrink-0">
                <p class="font-customer-mono text-base font-bold text-obs-green">¥5</p>
                <p class="text-[10px] text-obs-muted">满25可用</p>
              </div>
              <div>
                <p class="text-xs font-bold text-obs-ink">招牌热食通用券</p>
                <p class="text-xs text-obs-muted mt-0.5">外卖 / 堂食 / 自提通用</p>
              </div>
            </div>
            <button type="button" class="claim-coupon shrink-0 px-3 py-1.5 rounded-full bg-obs-ink text-obs-bg text-xs font-semibold">立即领取</button>
          </div>
        </div>
      </div>
    </div>

  </div>`;
