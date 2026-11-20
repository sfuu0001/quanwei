/**
 * Urban Radar · 界面等比例缩放（参考浏览器缩放）
 * ----------------------------------------------------------------------------
 * 用途：客食端界面（含 CCTV 镜像实例）支持等比例放大 / 缩小，
 *      便于商家在大屏协助时放大看清内容、或缩小纵览全页。
 *
 * 快捷键（与浏览器一致）：
 *   Ctrl/Cmd + "+" / "="   → 放大 10%
 *   Ctrl/Cmd + "-"         → 缩小 10%
 *   Ctrl/Cmd + "0"         → 恢复 100%
 *   Ctrl/Cmd + 滚轮上/下   → 放大 / 缩小（带修饰键，不与协助滚轮中继冲突）
 *
 * 实现：CSS `zoom`（Chromium/Edge 原生支持）。
 *   ★ 与远程协助坐标自洽：zoom 会同时改变元素布局与 getBoundingClientRect，
 *     注入端使用的「归一化坐标（0-1 相对视口）」在缩放下仍命中同一元素。
 *
 * 范围：0.5 ~ 2.0（步进 0.1）；持久化到 localStorage（键 ur_ui_zoom）。
 */
const ZOOM_KEY = 'ur_ui_zoom';
const MIN = 0.5;
const MAX = 2.0;
const STEP = 0.1;

let current = 1;
let indicator: HTMLDivElement | null = null;
let indicatorTimer: number | null = null;

function clamp(v: number): number {
  return Math.min(MAX, Math.max(MIN, Math.round(v * 100) / 100));
}

/** 应用缩放（写 CSS zoom + 持久化 + 指示器） */
export function applyZoom(level: number, opts?: { silent?: boolean }): number {
  const z = clamp(level);
  current = z;
  try {
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = String(z);
  } catch {
    /* 不支持 zoom 时静默 */
  }
  try {
    window.localStorage.setItem(ZOOM_KEY, String(z));
  } catch {
    /* ignore */
  }
  // 通知控件等订阅者
  try {
    window.dispatchEvent(new CustomEvent('ur:zoom', { detail: z }));
  } catch {
    /* ignore */
  }
  if (!opts?.silent) showIndicator(z);
  return z;
}

export function getZoom(): number {
  return current;
}

export function zoomIn(): number {
  return applyZoom(current + STEP);
}

export function zoomOut(): number {
  return applyZoom(current - STEP);
}

export function zoomReset(): number {
  return applyZoom(1);
}

/** 缩放百分比指示器（参考浏览器顶部短暂提示） */
function showIndicator(z: number): void {
  if (typeof document === 'undefined') return;
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.style.cssText = [
      'position:fixed',
      'top:12px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:99999',
      'padding:6px 14px',
      'border-radius:8px',
      'background:rgba(17,17,17,0.88)',
      'color:#fff',
      'font:600 13px/1.4 -apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif',
      'letter-spacing:0.5px',
      'pointer-events:none',
      'transition:opacity .25s',
      'opacity:0',
    ].join(';');
    document.body.appendChild(indicator);
  }
  indicator.textContent = '缩放 ' + Math.round(z * 100) + '%';
  indicator.style.opacity = '1';
  if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
  indicatorTimer = window.setTimeout(() => {
    if (indicator) indicator.style.opacity = '0';
  }, 1200);
}

/** 右下角缩放控件：− 100% + 按钮组（参考浏览器/常见应用） */
let controlEl: HTMLDivElement | null = null;
export function mountZoomControl(): () => void {
  if (typeof document === 'undefined' || controlEl) return () => undefined;

  const wrap = document.createElement('div');
  wrap.id = 'ur-zoom-control';
  wrap.style.cssText = [
    'position:fixed',
    'right:16px',
    // 抬到底部导航栏之上：bottom 读底栏实测高度变量（无底栏时为 0）
    // —— 2026-10-02 实测：控件原本贴着 bottom:16px，正好压住底栏最右侧的「我的」页签，
    //    导致该页签点不中（CCTV 协助注入也被它吃掉）。有了 --ur-bottom-nav-h 后不再冲突。
    'bottom:calc(var(--ur-bottom-nav-h, 0px) + 16px)',
    'z-index:99998',
    'display:flex',
    'align-items:center',
    'gap:2px',
    'padding:4px',
    'border-radius:9999px',
    'background:rgba(255,255,255,0.94)',
    'border:1px solid rgba(0,0,0,0.10)',
    'box-shadow:0 2px 10px rgba(0,0,0,0.12)',
    'backdrop-filter:blur(8px)',
    'font:600 12px/1 -apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif',
    'color:#1a1c1b',
    'user-select:none',
    'opacity:0.72',
    'transition:opacity .18s',
  ].join(';');
  wrap.addEventListener('mouseenter', () => { wrap.style.opacity = '1'; });
  wrap.addEventListener('mouseleave', () => { wrap.style.opacity = '0.72'; });

  const btnStyle = [
    'width:26px',
    'height:26px',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'border-radius:9999px',
    'border:none',
    'background:transparent',
    'color:#1a1c1b',
    'font:600 16px/1 -apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif',
    'cursor:pointer',
    'transition:background .15s',
  ].join(';');

  const mkBtn = (label: string, title: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.style.cssText = btnStyle;
    b.addEventListener('mouseenter', () => { b.style.background = 'rgba(0,0,0,0.06)'; });
    b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; });
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  const minus = mkBtn('−', '缩小 (Ctrl -)', () => zoomOut());
  const plus = mkBtn('+', '放大 (Ctrl +)', () => zoomIn());

  const pct = document.createElement('button');
  pct.type = 'button';
  pct.title = '恢复 100% (Ctrl 0)';
  pct.style.cssText = [
    'min-width:46px',
    'height:26px',
    'padding:0 8px',
    'border-radius:9999px',
    'border:none',
    'background:transparent',
    'color:#1a1c1b',
    'font:600 12px/1 -apple-system,BlinkMacSystemFont,"Microsoft YaHei",sans-serif',
    'cursor:pointer',
    'transition:background .15s',
  ].join(';');
  pct.addEventListener('mouseenter', () => { pct.style.background = 'rgba(0,0,0,0.06)'; });
  pct.addEventListener('mouseleave', () => { pct.style.background = 'transparent'; });
  pct.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    zoomReset();
  });

  const sync = (z: number) => {
    pct.textContent = Math.round(z * 100) + '%';
    minus.style.opacity = z <= MIN + 0.001 ? '0.35' : '1';
    plus.style.opacity = z >= MAX - 0.001 ? '0.35' : '1';
    minus.style.cursor = z <= MIN + 0.001 ? 'not-allowed' : 'pointer';
    plus.style.cursor = z >= MAX - 0.001 ? 'not-allowed' : 'pointer';
  };
  sync(getZoom());

  const onZoomEvt = (e: Event) => {
    const z = Number((e as CustomEvent).detail);
    if (Number.isFinite(z)) sync(z);
  };
  window.addEventListener('ur:zoom', onZoomEvt);

  wrap.appendChild(minus);
  wrap.appendChild(pct);
  wrap.appendChild(plus);
  document.body.appendChild(wrap);
  controlEl = wrap;

  /**
   * 动态避让底部动作区（2026-10-02 实测修复）
   * --------------------------------------------------------------------------
   * 控件是 fixed，会压住底部的一切固定元素：
   *   ① 系统主导航栏（最右「我的」页签）→ 用 --ur-bottom-nav-h 抬起；
   *   ② 购物车/结算页的贴底动作条（[data-purpose=checkout-bar]，「前往结算」按钮）
   *      → 再抬高该动作条的高度。
   * 这样控件永远浮在底部动作区**之上**，不再吃掉任何按钮的点击。
   */
  const applyBottom = () => {
    if (typeof document === 'undefined') return;
    // 【2026-11-21】优先按「贴底动作条」的真实位置定位。
    // 原实现依赖 CSS 变量 --ur-bottom-nav-h，但该变量并非在所有页面/布局下都被写入
    // （新版购物车控制台实测读不到，值为 0），于是控件落到 bottom:16px，
    // 正好压住「前往结算」按钮右侧，点击会被缩放控件吃掉。
    // 改为直接读结算条自身的 rect：视口底部到它顶边的距离，就是控件该抬的高度。
    let next: string;
    const bar = document.querySelector('[data-purpose="checkout-bar"]');
    if (bar) {
      const rect = bar.getBoundingClientRect();
      // 只在动作条确实处于视口下半部时采用（避免它被滚出视口时把控件顶飞）
      if (rect.height > 0 && rect.top > window.innerHeight * 0.4) {
        const lift = Math.round(window.innerHeight - rect.top) + 8;
        next = `${lift}px`;
      } else {
        next = `calc(var(--ur-bottom-nav-h, 0px) + 16px)`;
      }
    } else {
      next = `calc(var(--ur-bottom-nav-h, 0px) + 16px)`;
    }
    if (wrap.dataset.lastBottom !== next) {
      wrap.dataset.lastBottom = next;
      wrap.style.bottom = next;
    }
  };
  applyBottom();
  // 性能（2026-10-02 实测）：这里原本是 1000ms 轮询，实测会与 MerchantSystemView
  // 的 1Hz 时钟叠加成每秒一个长帧。但底栏高度/结算条高度只在**布局真的变了**时
  // 才需要重算 —— 所以把「轮询」换成「事件驱动 + 低频兜底」：
  //   ① ResizeObserver 监听底栏与结算条的真实尺寸变化（毫秒级响应，零空转）；
  //   ② 保留 2s 兜底轮询，覆盖尺寸不变但 CSS 变量（如 --ur-bottom-nav-h）变化的场景。
  const bottomTargets = () =>
    [wrap, ...Array.from(document.querySelectorAll<HTMLElement>('[data-purpose="checkout-bar"]'))].filter(Boolean);
  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    let raf = 0;
    ro = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        applyBottom();
      });
    });
    bottomTargets().forEach((el) => ro!.observe(el));
  }
  const bottomTimer = window.setInterval(applyBottom, 2000);
  window.addEventListener('resize', applyBottom);

  return () => {
    window.removeEventListener('ur:zoom', onZoomEvt);
    window.removeEventListener('resize', applyBottom);
    window.clearInterval(bottomTimer);
    ro?.disconnect();
    wrap.remove();
    controlEl = null;
  };
}

/** 安装快捷键与滚轮缩放（幂等；返回卸载函数） */
let installed = false;
export function initUiZoom(): () => void {
  if (typeof window === 'undefined' || installed) return () => undefined;
  installed = true;

  // 恢复上次缩放
  try {
    const saved = Number(window.localStorage.getItem(ZOOM_KEY));
    if (Number.isFinite(saved) && saved >= MIN && saved <= MAX) applyZoom(saved, { silent: true });
  } catch {
    /* ignore */
  }

  const onKey = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomIn();
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomOut();
    } else if (e.key === '0') {
      e.preventDefault();
      zoomReset();
    }
  };

  const onWheel = (e: WheelEvent) => {
    // 仅带修饰键的滚轮缩放（普通滚轮留给页面滚动 / 协助中继）
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    if (e.deltaY < 0) zoomIn();
    else if (e.deltaY > 0) zoomOut();
  };

  window.addEventListener('keydown', onKey, { passive: false });
  window.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('wheel', onWheel);
    installed = false;
  };
}
