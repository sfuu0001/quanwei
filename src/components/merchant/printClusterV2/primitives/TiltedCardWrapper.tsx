import React, { useCallback, useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * TiltedCardWrapper · 指针跟随 3D 倾斜卡片外壳
 * ---------------------------------------------------------------------------
 * 遵循设计归档 DM-UR-2026-004 REV-3「中心焦点卡片原生像素 1:1 绝对零模糊根治规范」：
 *   · **静息态像素契约**：指针在卡片之外时，内联样式恒定且精确为
 *     `transform: translate3d(0,0,0)`、`willChange: 'auto'`、`filter: 'none'`；
 *     不挂 `transform-gpu`、不留 `perspective` 与 `transform-style`，
 *     由浏览器以原生视网膜矢量精度直出，杜绝双线性插值导致的文字发虚；
 *   · **倾斜态**：指针进入后以 `perspective(1000px) rotateX/rotateY` 跟随，
 *     倾角由 `maxTilt` 归一化推导（不做任何缩放，避免非整数倍栅格化）；
 *     指针位移经 rAF 节流后直接写入 DOM，不触发 React 重渲染；
 *   · **回弹**：指针离开以 420ms 弹性缓动平滑归位，归位后异步清理 transition，
 *     恢复绝对纯净的静息内联样式；
 *   · **无障碍**：命中 `prefers-reduced-motion: reduce` 时整体禁用倾斜与高光；
 *   · **资源**：帧请求与回弹定时器在卸载 / 重新进入时彻底撤销，无内存泄漏。
 * 字体：继承默认比例无衬线字体栈，全站零等宽铁律。
 */

export interface TiltedCardWrapperProps {
  children: React.ReactNode;
  className?: string;
  /** 最大倾角（度），默认 6 */
  maxTilt?: number;
  /** 镜面高光层，默认 false */
  glare?: boolean;
}

/** 静息态契约：坐标严格归零，willChange 交还浏览器，滤镜一律不下发 */
const REST_TRANSFORM = 'translate3d(0,0,0)';

const REST_STYLE: React.CSSProperties = {
  transform: REST_TRANSFORM,
  willChange: 'auto',
  filter: 'none'
};

const TRACK_TRANSITION = 'transform 0.12s ease-out';
const SETTLE_TRANSITION = 'transform 0.42s cubic-bezier(0.16, 1, 0.3, 1)';
/** 回弹时长（ms）——略大于过渡时长，确保归位后再清理内联过渡 */
const SETTLE_MS = 460;

interface PointerOrigin {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const TiltedCardWrapper: React.FC<TiltedCardWrapperProps> = ({
  children,
  className = '',
  maxTilt = 6,
  glare = false
}) => {
  const reducedMotion = useReducedMotion() === true;
  /** 减少动态效果 或 倾角为 0 时，整体禁用倾斜追踪 */
  const enabled = !reducedMotion && maxTilt > 0;

  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);
  const engagedRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const pointRef = useRef<{ x: number; y: number } | null>(null);
  /** 进入瞬间缓存几何（布局尺寸不受变换影响），避免倾斜过程中重复测量产生抖动 */
  const originRef = useRef<PointerOrigin | null>(null);

  const cancelFrame = useCallback(() => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  /** 帧内写入倾斜矩阵与高光位置（rAF 节流，直接操作 DOM） */
  const applyTilt = useCallback(() => {
    frameRef.current = null;
    const card = cardRef.current;
    const point = pointRef.current;
    const origin = originRef.current;
    pointRef.current = null;
    if (!card || !point || !origin || !engagedRef.current) return;
    if (origin.width === 0 || origin.height === 0) return;

    const nx = (point.x - origin.left) / origin.width - 0.5;
    const ny = (point.y - origin.top) / origin.height - 0.5;
    const rotateX = (-ny * maxTilt * 2).toFixed(2);
    const rotateY = (nx * maxTilt * 2).toFixed(2);

    card.style.willChange = 'transform';
    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;

    const glareNode = glareRef.current;
    if (glareNode) {
      const glareX = ((nx + 0.5) * 100).toFixed(1);
      const glareY = ((ny + 0.5) * 100).toFixed(1);
      glareNode.style.opacity = '0.18';
      glareNode.style.background = `radial-gradient(circle 320px at ${glareX}% ${glareY}%, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0) 78%)`;
    }
  }, [maxTilt]);

  /** 归位：撤销帧请求，平滑回弹至静息态，并异步交还 willChange */
  const settle = useCallback(() => {
    const card = cardRef.current;
    const engaged = engagedRef.current || frameRef.current !== null || pointRef.current !== null;
    const tilted = card !== null && card.style.transform !== '' && card.style.transform !== REST_TRANSFORM;
    // 从未倾斜：不写样式、不排定时器，静息像素契约保持原样
    if (!engaged && !tilted) return;

    engagedRef.current = false;
    pointRef.current = null;
    originRef.current = null;
    cancelFrame();

    if (card) {
      card.style.transition = SETTLE_TRANSITION;
      card.style.transform = REST_TRANSFORM;
      card.style.willChange = 'auto';
      card.style.filter = 'none';
    }

    const glareNode = glareRef.current;
    if (glareNode) {
      glareNode.style.opacity = '0';
      glareNode.style.background = '';
    }

    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const node = cardRef.current;
      if (!node || engagedRef.current) return;
      node.style.transition = '';
      node.style.transform = REST_TRANSFORM;
      node.style.willChange = 'auto';
      node.style.filter = 'none';
    }, SETTLE_MS);
  }, [cancelFrame, clearSettleTimer]);

  // 倾斜能力被撤销时（减少动态效果 / 倾角归零）立即归位
  useEffect(() => {
    if (!enabled) settle();
  }, [enabled, settle]);

  // 卸载兜底：撤回帧请求与回弹定时器
  useEffect(
    () => () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      frameRef.current = null;
      settleTimerRef.current = null;
      engagedRef.current = false;
      pointRef.current = null;
      originRef.current = null;
    },
    []
  );

  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType !== 'mouse') return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    // 尺寸取布局值（不受 transform 影响），原点取当前左/上边界
    originRef.current = { left: rect.left, top: rect.top, width: card.offsetWidth, height: card.offsetHeight };
    engagedRef.current = true;
    clearSettleTimer();
    card.style.transition = TRACK_TRANSITION;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType !== 'mouse' || !engagedRef.current) return;
    pointRef.current = { x: event.clientX, y: event.clientY };
    if (frameRef.current === null) frameRef.current = window.requestAnimationFrame(applyTilt);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    settle();
  };

  return (
    <div
      ref={cardRef}
      onPointerEnter={enabled ? handlePointerEnter : undefined}
      onPointerMove={enabled ? handlePointerMove : undefined}
      onPointerLeave={enabled ? handlePointerLeave : undefined}
      onPointerCancel={enabled ? handlePointerLeave : undefined}
      style={REST_STYLE}
      className={`relative ${className}`}
    >
      {children}

      {/* 动态镜面高光层（默认关闭，绝不参与静息态渲染） */}
      {glare && (
        <div
          ref={glareRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 z-30 rounded-[3px] transition-opacity duration-slow"
        />
      )}
    </div>
  );
};

export default TiltedCardWrapper;
