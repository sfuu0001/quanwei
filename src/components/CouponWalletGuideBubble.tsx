import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Ticket, MousePointerClick, X } from 'lucide-react';

/**
 * CouponWalletGuideBubble —— 「优惠券包」首次入场气泡引导动画（2026-11-20）
 * ----------------------------------------------------------------------------
 * 首次进入点餐首页且菜单加载完成后，在侧边栏「优惠券包」标签旁弹出气泡引导：
 * - 弹簧入场 + 呼吸浮动 + 标签处脉冲圈，吸引首次点击
 * - 点气泡主体 = 直接打开券包界面（引导即演示）；点「知道了」仅关闭
 * - 已读标记：localStorage obsidian_coupon_wallet_guide_dismissed = '1'（永不再弹）
 * - createPortal 挂 document.body（侧边栏有 overflow-y-auto，内嵌会被裁剪，铁律规避）
 */

/** 已读标记 key（App.tsx 判断是否显示引导） */
export const COUPON_WALLET_GUIDE_DISMISSED_KEY = 'obsidian_coupon_wallet_guide_dismissed';

interface CouponWalletGuideBubbleProps {
  visible: boolean;
  /** 主题色（跟随商家自定义券包色） */
  accentColor: string;
  /** 点气泡主体 → 打开券包界面 */
  onOpenWallet: () => void;
  /** 仅关闭不再提示 */
  onDismiss: () => void;
}

/** 定位：跟随侧边栏券包标签的实时位置（含滚动），每帧校准 */
/**
 * 定位：跟随侧边栏券包标签的实时位置（含滚动），每帧校准。
 *
 * 【2026-11-27 修】两个问题：
 *   ① 菜品详情弹层打开时，气泡仍浮在上面盖住主图与偏好芯片 —— 弹层在 z-50，
 *      气泡在 z-48 但仍可见（弹层是 fixed 全屏、气泡后挂 body），实测会压住内容。
 *      现在检测到 aria-modal 弹层就直接不渲染。
 *   ② 窄屏（430px）下 left = 标签右侧 12px 会把气泡推到视口外或横跨内容区。
 *      现在统一 clamp 到视口内，并在右侧空间不足时改放到标签下方。
 */
function useWalletAnchorRect(visible: boolean) {
  const [rect, setRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    placeBelow: boolean;
    maxLeft: number;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    const BUBBLE_W = 248; // 气泡最大占位（含内距）
    const measure = () => {
      const btn = document.querySelector<HTMLElement>('[data-sidebar-wallet="coupon-wallet"]');
      const modalOpen = !!document.querySelector('[aria-modal="true"]');
      if (modalOpen) {
        setRect(null);
      } else if (btn) {
        const r = btn.getBoundingClientRect();
        const preferLeft = r.left + r.width + 12;
        const placeBelow = preferLeft + BUBBLE_W > window.innerWidth - 8;
        setRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          placeBelow,
          maxLeft: Math.max(8, window.innerWidth - BUBBLE_W - 8),
        });
      }
      raf = requestAnimationFrame(measure);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  return rect;
}

export const CouponWalletGuideBubble: React.FC<CouponWalletGuideBubbleProps> = ({
  visible,
  accentColor,
  onOpenWallet,
  onDismiss
}) => {
  const anchor = useWalletAnchorRect(visible);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {visible && anchor && (
        <motion.div
          key="coupon-wallet-guide-bubble"
          initial={{ opacity: 0, x: -14, scale: 0.86 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -8, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          style={{
            position: 'fixed',
            /* 放右侧：垂直居中于标签；右侧空间不足则改放标签下方，并统一限位在视口内 */
            top: anchor.placeBelow ? anchor.top + anchor.height + 10 : anchor.top + anchor.height / 2,
            left: Math.min(anchor.left + anchor.width + 12, anchor.maxLeft),
            transform: anchor.placeBelow ? 'none' : 'translateY(-50%)',
            maxWidth: 248,
            zIndex: 48
          }}
        >
          {/* 指向三角标：正常在左侧瞄准券包标签；改放下方时转成朝上 */}
          <div
            className={
              anchor.placeBelow
                ? 'absolute -top-2 left-5 w-0 h-0 border-x-[7px] border-x-transparent border-b-[9px]'
                : 'absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[7px] border-y-transparent border-r-[9px]'
            }
            style={anchor.placeBelow ? { borderBottomColor: accentColor } : { borderRightColor: accentColor }}
          />

          {/* 气泡主体（呼吸浮动动画） */}
          <motion.button
            type="button"
            onClick={onOpenWallet}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="customer-font-scope relative block text-left rounded-2xl px-3.5 py-2.5 shadow-[0_10px_32px_rgba(0,0,0,0.28)] cursor-pointer border border-white/25 overflow-hidden"
            style={{ backgroundColor: accentColor }}
          >
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                <Ticket className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold text-white tracking-tight">优惠券包上线啦</span>
                  <span className="px-1 py-px rounded-full bg-white/25 text-white text-[8px] font-bold">新功能</span>
                </div>
                <div className="flex items-center gap-1 text-[9.5px] text-white/85 mt-0.5">
                  <MousePointerClick className="w-2.5 h-2.5" />
                  <span>点这里查看你的专属优惠</span>
                </div>
              </div>
            </div>
            {/* 关闭小按钮（阻止冒泡，仅关闭不打开券包） */}
            <span
              role="button"
              aria-label="知道了，不再提示"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss();
              }}
              className="absolute top-1 right-1 z-20 w-5 h-5 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-2.5 h-2.5 text-white" />
            </span>
            {/* 高光纹理 */}
            <div className="absolute -top-6 -right-6 w-16 h-16 rounded-full bg-white/10 pointer-events-none" />
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
