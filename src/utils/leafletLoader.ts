/**
 * Leaflet 按需加载器（2026-11-21 性能审计）
 * ----------------------------------------------------------------------------
 * 背景：`/leaflet/leaflet.min.js`（44KB）与 `leaflet.min.css` 原先写死在 index.html，
 *       属于**全站静态依赖** —— 客食端点餐首页、账户页、后台控制台都会加载，
 *       而真正需要地图的只有「餐车」页与商户的取点选位弹窗。
 *       实测客食端首屏为此多付 44KB JS + 14KB CSS，占总传输约 5%。
 *
 * 方案：从 index.html 移除，改为首次进入地图视图时注入；同源、只注入一次。
 *       原先写在 index.html 里的 `_leaflet_pos` 防御补丁一并搬到这里，
 *       在脚本 onload 之后安装（顺序与原先 defer + DOMContentLoaded 一致）。
 */

type LeafletGlobal = typeof window & { L?: any };

const CSS_HREF = '/leaflet/leaflet.min.css';
const JS_SRC = '/leaflet/leaflet.min.js';

let inflight: Promise<void> | null = null;

/** 防御已卸载 marker / 动画期间访问 `_leaflet_pos` 抛错（原 index.html 内联补丁） */
function installDomGuards(): void {
  const L = (window as LeafletGlobal).L;
  if (!L || !L.DomUtil || L.__urbanRadarGuarded) return;

  const origGetPosition = L.DomUtil.getPosition;
  L.DomUtil.getPosition = function (el: any) {
    if (!el) return new L.Point(0, 0);
    try {
      return origGetPosition.call(L.DomUtil, el);
    } catch {
      return (el && el._leaflet_pos) || new L.Point(0, 0);
    }
  };

  const origSetPosition = L.DomUtil.setPosition;
  L.DomUtil.setPosition = function (el: any, point: any) {
    if (!el) return;
    try {
      el._leaflet_pos = point;
      if (origSetPosition) origSetPosition.call(L.DomUtil, el, point);
    } catch {
      /* 静默 */
    }
  };

  L.__urbanRadarGuarded = true;
}

export function isLeafletReady(): boolean {
  return typeof window !== 'undefined' && Boolean((window as LeafletGlobal).L);
}

/**
 * 确保 Leaflet 可用。幂等：多次调用共享同一个 Promise。
 * 失败时 reject，调用方可降级（地图区域显示失败态）。
 */
export function ensureLeaflet(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (isLeafletReady()) {
    installDomGuards();
    return Promise.resolve();
  }
  if (inflight) return inflight;

  inflight = new Promise<void>((resolve, reject) => {
    if (!document.querySelector(`link[href="${CSS_HREF}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS_HREF;
      document.head.appendChild(link);
    }

    const existing = document.querySelector(
      `script[src="${JS_SRC}"]`
    ) as HTMLScriptElement | null;

    const onReady = () => {
      installDomGuards();
      resolve();
    };

    if (existing) {
      if (isLeafletReady()) onReady();
      else {
        existing.addEventListener('load', onReady, { once: true });
        existing.addEventListener('error', () => reject(new Error('leaflet load failed')), {
          once: true
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = JS_SRC;
    script.async = true;
    script.onload = onReady;
    script.onerror = () => {
      inflight = null;
      reject(new Error('leaflet load failed'));
    };
    document.head.appendChild(script);
  });

  return inflight;
}
