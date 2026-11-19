import gsap from 'gsap';
import type { MechanicalSettings } from '../types/receipt';

/**
 * Thermal Studio 动画工具模块（实现级 v2，方案见
 * 设计器GSAP动画方案-实现级v2-2026-09-30.md）
 * ---------------------------------------------------------------------------
 * 全部动画集中此处：组件内只调用函数，不散落 gsap 代码。
 * 统一降级：prefers-reduced-motion 或 __STUDIO_ANIM_OFF__ 时直接终态。
 * 音效同步：调用方负责 printerAudio（声画同长同触发）。
 */

const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)');
export const animEnabled = (): boolean =>
  !(reduced?.matches || false) && !(window as unknown as { __STUDIO_ANIM_OFF__?: boolean }).__STUDIO_ANIM_OFF__;

/** 动画 1 · 出纸：纸张从视口上缘按走纸速度滚出（匀速 = 步进电机无缓动） */
export function animPaperFeed(
  paperEl: HTMLElement,
  opts: { durationSec?: number } = {}
): gsap.core.Timeline {
  const dur = Math.min(3, Math.max(0.6, opts.durationSec ?? 1.2));
  if (!animEnabled()) {
    gsap.set(paperEl, { clearProps: 'y,clipPath' });
    return gsap.timeline();
  }
  const tl = gsap.timeline({
    onComplete: () => gsap.set(paperEl, { clearProps: 'y,clipPath' }),
  });
  gsap.set(paperEl, { y: -dur * 60, clipPath: 'inset(0 0 100% 0)' });
  tl.to(paperEl, { y: 0, duration: dur, ease: 'none' })
    .to(paperEl, { clipPath: 'inset(0 0 0% 0)', duration: dur * 0.9, ease: 'none' }, 0);
  return tl;
}

/** 动画 2 · 切刀收尾：锯齿线顿挫 + 亮度一闪（音效由走纸声结尾自动咔嗒承担） */
export function animCutFinish(paperEl: HTMLElement): void {
  if (!animEnabled()) return;
  const saw = paperEl.querySelector('.perforation-sawtooth');
  gsap
    .timeline()
    .to(paperEl, { y: '+=3', duration: 0.06, ease: 'steps(2)' })
    .to(paperEl, { y: '-=3', duration: 0.08, ease: 'steps(2)' });
  if (saw) {
    gsap.fromTo(saw, { filter: 'brightness(1.6)' }, { filter: 'brightness(1)', duration: 0.2 });
  }
}

/** 动画 3 · 弹窗入场 */
export function animModalIn(shellEl: HTMLElement): void {
  if (!animEnabled()) return;
  gsap.from(shellEl, { scale: 0.96, y: 14, opacity: 0, duration: 0.45, ease: 'back.out(1.4)' });
  if (shellEl.parentElement) gsap.from(shellEl.parentElement, { opacity: 0, duration: 0.3 });
}

/** 动画 3b · 弹窗退场（播完才执行 onDone 卸载） */
export function animModalOut(shellEl: HTMLElement, onDone: () => void): void {
  if (!animEnabled()) { onDone(); return; }
  gsap.to(shellEl, { scale: 0.97, y: 8, opacity: 0, duration: 0.25, ease: 'power2.in', onComplete: onDone });
}

/** 动画 4 · 反白横幅墨刷（逐行 stagger，模拟逐行打印） */
export function animInkSwipe(els: HTMLElement[]): void {
  if (!animEnabled() || els.length === 0) return;
  gsap.fromTo(
    els,
    { clipPath: 'inset(0 100% 0 0)' },
    { clipPath: 'inset(0 0% 0 0)', duration: 0.5, ease: 'power2.out', stagger: 0.06, clearProps: 'clipPath' }
  );
}

/** 动画 5 · 检查器数值滚动 */
export function animNumberTween(el: HTMLElement, to: number, decimals = 1): void {
  if (!animEnabled()) { el.textContent = to.toFixed(decimals); return; }
  const from = parseFloat(el.textContent || '0') || 0;
  const obj = { v: from };
  gsap.to(obj, {
    v: to,
    duration: 0.3,
    ease: 'power1.out',
    onUpdate: () => { el.textContent = obj.v.toFixed(decimals); },
  });
}

/** 走纸时长换算：行数 × 行距 → 秒（clamp 0.6 ~ 3） */
export function feedDurationSec(lineCount: number, lineSpacingPx: number): number {
  return Math.min(3, Math.max(0.6, (lineCount * lineSpacingPx) / 60));
}
