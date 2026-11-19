/**
 * PortalPopover（IA-2026-09-28 出单设备下拉遮挡修复）
 * ---------------------------------------------------------------------------
 * 为什么必须用 Portal：
 *   卡片根节点带 `overflow-hidden`（圆角 + 悬停光效裁剪），内联 absolute 下拉
 *   一旦越过卡片边界就被整段裁掉——z-index 再高也救不回来（裁剪发生在祖先层）。
 *   唯一稳妥做法是把浮层渲染到 document.body，用 fixed 定位锚住触发元素。
 *
 * 行为契约：
 *   · fixed 定位 + 每帧跟随（scroll/resize 重算，capture 捕获卡片内滚动）；
 *   · 下方放不下且上方放得下 → 自动上翻；
 *   · 外点 / Escape 关闭（锚点内的点击交给触发键自己 toggle，不算外点）；
 *   · z-[70]：高于卡片(z-10)与页签，低于模态遮罩无冲突场景（弹窗与浮层不同时开）。
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface PortalPopoverProps {
  open: boolean;
  /** 触发元素（或其容器）的 ref —— 定位与「外点」判定都用它 */
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  children: React.ReactNode;
  /** 显式宽度 class（如 w-64）；缺省时自动取锚点宽度 */
  widthClass?: string;
  /** 最小宽度（px），防止锚点太窄内容挤压 */
  minWidth?: number;
}

export const PortalPopover: React.FC<PortalPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  children,
  widthClass,
  minWidth = 180,
}) => {
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const reposition = () => {
      const anchor = anchorRef.current;
      const pop = popRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const width = pop ? pop.offsetWidth : r.width;
      const height = pop ? pop.offsetHeight : 0;
      // 下方放不下且上方放得下 → 上翻
      const below = r.bottom + 4;
      const top =
        below + height > window.innerHeight - 8 && r.top - height - 4 >= 8
          ? r.top - height - 4
          : below;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      setPos({ top, left, width: Math.max(r.width, minWidth) });
    };
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t)) return;
      if (anchorRef.current?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    // 首帧同步定位（隐藏渲染已挂载，可立即量尺寸）——不能用 rAF：
    // headless 虚拟时间下 rAF 不推进，浮层会永远停在屏外隐藏位。
    reposition();
    const raf = requestAnimationFrame(reposition);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      cancelAnimationFrame(raf);
    };
  }, [open, anchorRef, onClose, minWidth]);

  if (!open) return null;
  const style: React.CSSProperties = pos
    ? { position: 'fixed', top: pos.top, left: pos.left, width: pos.width }
    : { position: 'fixed', top: -9999, left: -9999, visibility: 'hidden' };
  return createPortal(
    <div
      ref={popRef}
      style={style}
      className={`z-[70] rounded-xl backdrop-blur-xl bg-white/95 border border-neutral-200/90 shadow-xl shadow-neutral-950/15 p-1.5 ${
        widthClass || ''
      }`}
    >
      {children}
    </div>,
    document.body
  );
};
