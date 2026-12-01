import { useCallback, useEffect, useRef, useState } from 'react';
import type { PullRefreshStatus } from '../components/PullToRefreshTray';

export const PTR_THRESHOLD_PX = 56;
export const PTR_MAX_PULL_PX = 96;

function rubberBand(rawDistance: number): number {
  if (rawDistance <= 0) return 0;
  return PTR_MAX_PULL_PX * (1 - Math.exp(-rawDistance / 150));
}

export function useWindowScrollState() {
  const [scrollY, setScrollY] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrollDir, setScrollDir] = useState<'up' | 'down'>('down');
  const lastYRef = useRef(0);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const progress = Math.min(1, Math.max(0, y / maxScroll));

      if (Math.abs(y - lastYRef.current) > 2) {
        setScrollDir(y >= lastYRef.current ? 'down' : 'up');
        lastYRef.current = y;
      }
      setScrollY(y);
      setScrollProgress(progress);
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return {
    scrollY,
    scrollProgress,
    scrollDir,
    isScrolled: scrollY > 8,
  };
}

interface UsePullToRefreshOptions {
  disabled?: boolean;
  onRefresh: () => Promise<void>;
}

export function usePullToRefresh({ disabled = false, onRefresh }: UsePullToRefreshOptions) {
  const [pullY, setPullY] = useState(0);
  const [status, setStatus] = useState<PullRefreshStatus>('idle');
  const [isDragging, setIsDragging] = useState(false);

  const statusRef = useRef<PullRefreshStatus>('idle');
  const pullYRef = useRef(0);
  const rawWheelPullRef = useRef(0);
  const wheelSettleTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const atTopSinceRef = useRef<number>(Date.now());

  const setSyncedStatus = useCallback((next: PullRefreshStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const setSyncedPullY = useCallback((next: number) => {
    pullYRef.current = next;
    setPullY(next);
  }, []);

  const runRefreshCycle = useCallback(async () => {
    if (statusRef.current === 'refreshing') return;
    if (doneTimerRef.current) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    setSyncedStatus('refreshing');
    setSyncedPullY(PTR_THRESHOLD_PX);
    try {
      await onRefresh();
    } finally {
      setSyncedStatus('done');
      doneTimerRef.current = window.setTimeout(() => {
        setSyncedStatus('idle');
        setSyncedPullY(0);
        rawWheelPullRef.current = 0;
      }, 420);
    }
  }, [onRefresh, setSyncedPullY, setSyncedStatus]);

  useEffect(() => {
    if (disabled) {
      if (statusRef.current === 'pulling' || statusRef.current === 'ready') {
        setSyncedStatus('idle');
        setSyncedPullY(0);
        setIsDragging(false);
        rawWheelPullRef.current = 0;
      }
    }
  }, [disabled, setSyncedPullY, setSyncedStatus]);

  useEffect(() => {
    const onScrollMarkTop = () => {
      if ((window.scrollY || 0) <= 1) {
        atTopSinceRef.current = Date.now();
      }
    };
    window.addEventListener('scroll', onScrollMarkTop, { passive: true });
    return () => window.removeEventListener('scroll', onScrollMarkTop);
  }, []);

  useEffect(() => {
    let touchActive = false;
    let touchStartY = 0;
    let touchStartX = 0;
    let touchPulling = false;

    let mouseActive = false;
    let mouseStartY = 0;
    let mousePulling = false;

    const isBlockedTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return Boolean(
        el.closest(
          '#wysiwyg-editor-panel, #subpage-overlay, input, textarea, select, [data-no-ptr="true"]'
        )
      );
    };

    const isInteractiveMouseTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return Boolean(
        el.closest(
          'button, a, input, textarea, select, [role="button"], #wysiwyg-editor-panel, #subpage-overlay'
        )
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      if (disabled || statusRef.current === 'refreshing' || statusRef.current === 'done') return;
      if ((window.scrollY || 0) > 2 || isBlockedTarget(e.target)) return;
      if (e.touches.length !== 1) return;
      touchActive = true;
      touchPulling = false;
      touchStartY = e.touches[0].clientY;
      touchStartX = e.touches[0].clientX;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActive || disabled || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - touchStartY;
      const dx = Math.abs(e.touches[0].clientX - touchStartX);
      if (!touchPulling) {
        if (dy > 6 && dy > dx * 1.15 && (window.scrollY || 0) <= 2) {
          touchPulling = true;
          setIsDragging(true);
        } else if (dy < -6 || dx > 14) {
          touchActive = false;
          return;
        }
      }
      if (touchPulling && dy > 0) {
        if (e.cancelable) e.preventDefault();
        const damped = rubberBand(dy * 0.85);
        setSyncedPullY(damped);
        setSyncedStatus(damped >= PTR_THRESHOLD_PX ? 'ready' : 'pulling');
      }
    };

    const finishPull = () => {
      setIsDragging(false);
      if (statusRef.current === 'ready' || pullYRef.current >= PTR_THRESHOLD_PX) {
        void runRefreshCycle();
      } else if (statusRef.current === 'pulling') {
        setSyncedStatus('idle');
        setSyncedPullY(0);
      }
    };

    const onTouchEnd = () => {
      if (!touchActive) return;
      touchActive = false;
      if (touchPulling) {
        touchPulling = false;
        finishPull();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (disabled || statusRef.current === 'refreshing' || statusRef.current === 'done') return;
      if ((window.scrollY || 0) > 2 || isInteractiveMouseTarget(e.target)) return;
      mouseActive = true;
      mousePulling = false;
      mouseStartY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!mouseActive || disabled) return;
      const dy = e.clientY - mouseStartY;
      if (!mousePulling) {
        if (dy > 10 && (window.scrollY || 0) <= 2) {
          mousePulling = true;
          setIsDragging(true);
        } else if (dy < -6) {
          mouseActive = false;
          return;
        }
      }
      if (mousePulling && dy > 0) {
        const damped = rubberBand(dy * 0.78);
        setSyncedPullY(damped);
        setSyncedStatus(damped >= PTR_THRESHOLD_PX ? 'ready' : 'pulling');
      }
    };

    const onPointerUp = () => {
      if (!mouseActive) return;
      mouseActive = false;
      if (mousePulling) {
        mousePulling = false;
        finishPull();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (disabled || statusRef.current === 'refreshing' || statusRef.current === 'done') return;
      if (isBlockedTarget(e.target)) return;
      const y = window.scrollY || 0;
      if (y > 1) {
        if (rawWheelPullRef.current > 0) {
          rawWheelPullRef.current = 0;
          setSyncedPullY(0);
          setSyncedStatus('idle');
        }
        return;
      }

      if (e.deltaY < 0) {
        // Avoid accidental pull immediately as page hits top from momentum scroll
        if (Date.now() - atTopSinceRef.current < 120 && rawWheelPullRef.current === 0) return;
        rawWheelPullRef.current = Math.min(260, rawWheelPullRef.current + Math.min(34, Math.abs(e.deltaY) * 0.55));
        const damped = rubberBand(rawWheelPullRef.current);
        if (damped > 3) {
          setSyncedPullY(damped);
          setSyncedStatus(damped >= PTR_THRESHOLD_PX ? 'ready' : 'pulling');
        }
        if (wheelSettleTimerRef.current) window.clearTimeout(wheelSettleTimerRef.current);
        wheelSettleTimerRef.current = window.setTimeout(() => {
          rawWheelPullRef.current = 0;
          finishPull();
        }, 190);
      } else if (e.deltaY > 0 && rawWheelPullRef.current > 0) {
        rawWheelPullRef.current = Math.max(0, rawWheelPullRef.current - e.deltaY);
        const damped = rubberBand(rawWheelPullRef.current);
        setSyncedPullY(damped);
        setSyncedStatus(damped >= PTR_THRESHOLD_PX ? 'ready' : damped > 2 ? 'pulling' : 'idle');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      if (wheelSettleTimerRef.current) window.clearTimeout(wheelSettleTimerRef.current);
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [disabled, runRefreshCycle, setSyncedPullY, setSyncedStatus]);

  return {
    pullY,
    status,
    isDragging,
    triggerPullRefresh: runRefreshCycle,
  };
}

export function useBidirectionalScrollReveal(
  containerRef: React.RefObject<HTMLElement | null>,
  rootMargin = '0px 0px -24px 0px',
  useContainerAsRoot = false,
  retriggerKey?: unknown
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targets = Array.from(
      container.querySelectorAll<HTMLElement>('[data-scroll-reveal]')
    );
    if (targets.length === 0) return;

    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.setAttribute('data-scroll-state', 'visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.setAttribute('data-scroll-state', 'visible');
          } else {
            const rootTop = entry.rootBounds ? entry.rootBounds.top : 0;
            el.setAttribute(
              'data-scroll-state',
              entry.boundingClientRect.top < rootTop ? 'above' : 'below'
            );
          }
        }
      },
      {
        root: useContainerAsRoot ? container : null,
        rootMargin,
        threshold: 0.06,
      }
    );

    targets.forEach((el) => observer.observe(el));

    const mo = new MutationObserver(() => {
      const fresh = container.querySelectorAll<HTMLElement>(
        '[data-scroll-reveal]:not([data-scroll-observed])'
      );
      fresh.forEach((el) => {
        el.setAttribute('data-scroll-observed', 'true');
        observer.observe(el);
      });
    });
    mo.observe(container, { childList: true, subtree: true });

    targets.forEach((el) => el.setAttribute('data-scroll-observed', 'true'));

    return () => {
      observer.disconnect();
      mo.disconnect();
    };
  }, [containerRef, rootMargin, useContainerAsRoot, retriggerKey]);
}
