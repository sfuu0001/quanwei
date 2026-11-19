import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { resolveDishMedia } from '../utils/dishMedia';
import type { DishItem } from '../types';

/**
 * DishMediaCarousel —— 菜品媒体旋转木马（2026-11-20）
 *
 * - 图片 / GIF 用 <img>，视频用 <video controls>；切页自动暂停所有视频
 * - 触摸/鼠标滑动翻页 + 左右箭头 + 指示点 + 计数徽标
 * - prefers-reduced-motion：关闭过渡动画，直接切页
 * - 层级约定：内部控件 z-[5]，宿主覆盖层（售罄/库存/徽标）z-[10]+ 可正常压住
 */
interface Props {
  dish: Pick<DishItem, 'mediaList' | 'imageUrl' | 'galleryImages'>;
  alt?: string;
  /**
   * fill  = 填满宿主（absolute inset-0 + object-cover），用于菜品卡图片区
   * stack = 透明底悬浮展台（object-contain + drop-shadow），用于详情弹窗头部
   */
  variant?: 'fill' | 'stack';
  /** 外部容器 ref（如详情页飞入购物车动效的起始元素） */
  containerRef?: React.MutableRefObject<HTMLElement | null>;
}

export const DishMediaCarousel: React.FC<Props> = ({ dish, alt = '', variant = 'fill', containerRef }) => {
  const isStack = variant === 'stack';
  const reduceMotion = useReducedMotion();
  const items = resolveDishMedia(dish);
  const count = items.length;

  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const pointerStart = useRef<{ x: number; t: number } | null>(null);
  /** 拖动翻页后拦截冒泡 click，避免误触宿主卡片的 onSelect 打开详情 */
  const draggedRef = useRef(false);

  const clamp = (i: number) => (count ? ((i % count) + count) % count : 0);

  useEffect(() => {
    // 越界回正（媒体列表变化时）
    if (index >= count) setIndex(0);
    // 切页暂停所有视频
    videoRefs.current.forEach((v) => {
      try {
        v?.pause();
      } catch {
        /* ignore */
      }
    });
  }, [index, count]);

  if (count === 0) return null;

  const go = (i: number) => setIndex(clamp(i));

  const onPointerDown = (e: React.PointerEvent) => {
    if (count <= 1) return;
    const t = e.target as HTMLElement;
    // 视频与箭头/按钮上的按下不参与拖拽（否则 setPointerCapture 会吞掉它们的 click）
    if (t.tagName === 'VIDEO' || t.closest('button')) return;
    pointerStart.current = { x: e.clientX, t: Date.now() };
    draggedRef.current = false;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointerStart.current || reduceMotion) return;
    const dx = e.clientX - pointerStart.current.x;
    if (Math.abs(dx) > 8) draggedRef.current = true;
    if (Math.abs(dx) > 4) setDragX(dx);
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointerStart.current) return;
    const dx = e.clientX - pointerStart.current.x;
    const dt = Date.now() - pointerStart.current.t;
    pointerStart.current = null;
    setDragX(0);
    if (count <= 1) return;
    if (Math.abs(dx) > 48 || (Math.abs(dx) > 24 && dt < 280)) {
      go(index + (dx < 0 ? 1 : -1));
    }
  };

  /** 拖动过就不让这次手势的 click 冒泡到卡片（防误开详情） */
  const onClickCapture = (e: React.MouseEvent) => {
    if (draggedRef.current) {
      e.stopPropagation();
      e.preventDefault();
      draggedRef.current = false;
    }
  };

  return (
    <div
      ref={(el) => {
        if (containerRef) (containerRef as React.MutableRefObject<HTMLElement | null>).current = el;
      }}
      aria-roledescription="carousel"
      aria-label={`${alt || '菜品'}媒体轮播（${count} 项）`}
      className={
        isStack
          ? `relative w-full flex items-center justify-center select-none overflow-hidden ${
              count > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`
          : `absolute inset-0 overflow-hidden select-none bg-black ${
              count > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={onClickCapture}
    >
      {/* 轨道 */}
      <div
        className="flex h-full w-full"
        style={{
          transform: `translateX(calc(${-index * 100}% + ${dragX}px))`,
          transition: reduceMotion || dragX !== 0 ? 'none' : 'transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1)'
        }}
      >
        {items.map((it, i) => (
          <div
            key={it.id + i}
            className={
              isStack
                ? 'h-48 sm:h-56 w-full shrink-0 relative flex items-center justify-center'
                : 'h-full w-full shrink-0 relative bg-black'
            }
          >
            {it.type === 'video' ? (
              <>
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  src={it.url}
                  poster={it.posterUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className={
                    isStack
                      ? 'max-h-full w-auto object-contain'
                      : 'h-full w-full object-cover'
                  }
                />
                {/* 未播放时居中播放提示（controls 仍可用） */}
                <span className="pointer-events-none absolute left-1.5 top-1.5 z-[5] flex items-center gap-1 rounded-[2px] bg-black/55 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white backdrop-blur">
                  <Play className="h-2.5 w-2.5" />
                  VIDEO
                </span>
              </>
            ) : (
              <img
                src={it.url}
                alt={it.label || alt || '菜品图'}
                className={
                  isStack
                    ? 'max-h-full w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.1)]'
                    : 'h-full w-full object-cover'
                }
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
              />
            )}
            {count > 1 && it.label ? (
              <span className="pointer-events-none absolute bottom-6 left-1.5 z-[5] max-w-[70%] truncate rounded-[2px] bg-black/45 px-1.5 py-0.5 text-[9px] font-medium text-white/90 backdrop-blur">
                {it.label}
              </span>
            ) : null}
          </div>
        ))}
      </div>

      {/* 左右箭头 */}
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="上一张"
            title="上一张"
            onClick={(e) => {
              e.stopPropagation();
              go(index - 1);
            }}
            className="absolute left-1 top-1/2 z-[5] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/65 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="下一张"
            title="下一张"
            onClick={(e) => {
              e.stopPropagation();
              go(index + 1);
            }}
            className="absolute right-1 top-1/2 z-[5] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/65 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}

      {/* 指示点 */}
      {count > 1 && (
        <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-[5] flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/35 px-1.5 py-1 backdrop-blur">
          {items.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all duration-150 ${
                i === clamp(index) ? 'w-3 bg-white' : 'w-1.5 bg-white/45'
              }`}
            />
          ))}
        </div>
      )}

      {/* 计数徽标 */}
      {count > 1 && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 z-[5] rounded-[2px] bg-black/50 px-1.5 py-0.5 text-[9px] font-mono font-bold tabular-nums text-white backdrop-blur">
          {clamp(index) + 1}/{count}
        </span>
      )}
    </div>
  );
};
