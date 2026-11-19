/**
 * Urban Radar · 性能档位（perf tier）
 * ============================================================================
 * 背景（2026-10-02 实测）：CCTV 控台 = 商家端 App + 镜像 iframe（同源 iframe
 * 与宿主**共享同一渲染进程与主线程**）。实测双实例静置时帧率从 239fps 掉到
 * 108fps、p95 帧间隔 16.7ms —— 镜像/预览实例里的任何常驻动画与定时器，
 * 都会直接吃掉主界面的帧。
 *
 * 档位来源：
 *   ① URL `?perf=low`  —— 由镜像 iframe（embed=cctv）与只读预览列显式声明；
 *   ② 系统「减少动态效果」prefers-reduced-motion —— 用户级无障碍偏好。
 *
 * 用途：让**装饰性**动效/定时器在高负载或用户明确要求时自动退场，
 *      而内容布局、交互反馈与真实业务动画完全不受影响。
 */
export const IS_PERF_LOW_URL =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('perf') === 'low';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** 低性能档：装饰性无限动画 / 轮播定时器应当跳过 */
export function isLowPerf(): boolean {
  return IS_PERF_LOW_URL || prefersReducedMotion();
}
