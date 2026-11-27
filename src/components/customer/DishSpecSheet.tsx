import { useEffect, useRef } from 'react';
import type { DishItem } from '../../types';
import { DISH_SPEC_SHEET_HTML } from './dishSpecSheet/markup';
import { useDishSpecSheetEngine } from './dishSpecSheet/engine';
import './dishSpecSheet/sheet.css';

interface DishSpecSheetProps {
  /** 触发本界面的菜品；为 null 时不渲染 */
  dish: DishItem | null;
  onClose: () => void;
}

/**
 * 菜品规格选择界面（全新设计稿）
 *
 * 2026-11-28 接入说明：
 *  - 结构、样式、交互均来自设计稿原样移植（markup / sheet.css / engine 三件套）
 *  - **当前未接线**：份量加价、佐料克重、合计与加购都跑设计稿自带的演示数据，
 *    不读写真实购物车与菜品规格；后续接线时只需替换 engine 里的数据源。
 *  - 关闭走头部关闭按钮与 Esc；点击遮罩不关闭（与设计稿一致）
 */
export function DishSpecSheet({ dish, onClose }: DishSpecSheetProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const open = Boolean(dish);

  useDishSpecSheetEngine(open);

  // 头部关闭按钮（设计稿未绑定）与 Esc
  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;

    const closeBtn = host.querySelector<HTMLElement>('[aria-label="关闭详情"]');
    const handleClose = () => onClose();
    closeBtn?.addEventListener('click', handleClose);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      closeBtn?.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  // 打开时锁住背后页面滚动
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!dish) return null;

  return (
    <div
      className="dish-spec-sheet customer-font-scope fixed inset-0 z-[120] bg-white overflow-y-auto no-scrollbar overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="菜品详情与规格"
    >
      {/* 设计稿 DOM 原样注入；key 保证换菜品时整块重挂，交互状态回到初始 */}
      <div key={dish.id} ref={hostRef} dangerouslySetInnerHTML={{ __html: DISH_SPEC_SHEET_HTML }} />
    </div>
  );
}

export default DishSpecSheet;
