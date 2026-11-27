import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Flame,
  UtensilsCrossed,
  Award,
  Tag,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  Percent,
  ChefHat,
  EyeOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CategoryBrandModalConfig } from '../utils/categoryBrandSettings';

interface CategoryBrandModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: CategoryBrandModalConfig | null;
  onConfirmStartShopping?: () => void;
  onNeverShowAgain?: (categoryId: string) => void;
}

export const CategoryBrandModal: React.FC<CategoryBrandModalProps> = ({
  isOpen,
  onClose,
  config,
  onConfirmStartShopping,
  onNeverShowAgain
}) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [dontShowAgainChecked, setDontShowAgainChecked] = useState(false);

  useEffect(() => {
    if (isOpen && config) {
      setImageLoaded(false);
      if (config.autoCloseSeconds && config.autoCloseSeconds > 0) {
        setCountdown(config.autoCloseSeconds);
        const timer = setInterval(() => {
          setCountdown((prev) => {
            if (prev <= 1) {
              clearInterval(timer);
              onClose();
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
        return () => clearInterval(timer);
      } else {
        setCountdown(0);
      }
    }
  }, [isOpen, config, onClose]);

  if (!isOpen || !config) return null;

  const handleStartShopping = () => {
    if (dontShowAgainChecked && onNeverShowAgain && config) {
      onNeverShowAgain(config.categoryId);
    }
    if (onConfirmStartShopping) {
      onConfirmStartShopping();
    }
    onClose();
  };

  const getAccentStyles = (accent: CategoryBrandModalConfig['accentColor']) => {
    switch (accent) {
      case 'orange':
        return {
          badge: 'bg-[#c26d00] text-white shadow-[#c26d00]/20',
          gradient: 'from-[#c26d00]/15 via-[#c26d00]/5 to-transparent',
          border: 'border-[#c26d00]/30',
          iconColor: 'text-[#c26d00]',
          pillBg: 'bg-[#fdf6e3] text-[#5e3200] border-[#ecd9a8]',
          btnBg: 'bg-gradient-to-r from-[#a85b00] to-[#a85b00] hover:from-[#8f4d00] hover:to-[#8f4d00] text-white shadow-[#a85b00]/30',
          couponBg: 'bg-[#fdf6e3]/80 border-[#ecd9a8]/80 text-[#5e3200]'
        };
      case 'amber':
        return {
          badge: 'bg-[#c26d00] text-black shadow-[#c26d00]/20',
          gradient: 'from-[#c26d00]/15 via-[#c26d00]/5 to-transparent',
          border: 'border-[#c26d00]/30',
          iconColor: 'text-[#c26d00]',
          pillBg: 'bg-[#fdf6e3] text-[#5e3200] border-[#ecd9a8]',
          btnBg: 'bg-gradient-to-r from-[#111827] to-[#5e3200] hover:from-black hover:to-[#111827] text-[#dcbd7e] border border-[#c26d00]/40 shadow-[#111827]/40',
          couponBg: 'bg-[#fdf6e3]/80 border-[#ecd9a8]/80 text-[#5e3200]'
        };
      case 'yellow':
        return {
          badge: 'bg-[#c26d00] text-[#5e3200] shadow-[#c26d00]/20',
          gradient: 'from-[#c26d00]/15 via-[#c26d00]/5 to-transparent',
          border: 'border-[#c26d00]/30',
          iconColor: 'text-[#a85b00]',
          pillBg: 'bg-[#fdf6e3] text-[#5e3200] border-[#ecd9a8]',
          btnBg: 'bg-gradient-to-r from-[#a85b00] to-[#a85b00] hover:from-[#8f4d00] hover:to-[#8f4d00] text-white shadow-[#a85b00]/30',
          couponBg: 'bg-[#fdf6e3]/80 border-[#ecd9a8]/80 text-[#5e3200]'
        };
      case 'rose':
        return {
          badge: 'bg-[#ba1a1a] text-white shadow-[#ba1a1a]/20',
          gradient: 'from-[#ba1a1a]/15 via-[#ba1a1a]/5 to-transparent',
          border: 'border-[#ba1a1a]/30',
          iconColor: 'text-[#ba1a1a]',
          pillBg: 'bg-[#fdf0ef] text-[#570c0a] border-[#f0c9c6]',
          btnBg: 'bg-gradient-to-r from-[#a01616] to-[#a01616] hover:from-[#881313] hover:to-[#881313] text-white shadow-[#a01616]/30',
          couponBg: 'bg-[#fdf0ef]/80 border-[#f0c9c6]/80 text-[#570c0a]'
        };
      case 'emerald':
        return {
          badge: 'bg-[#2b593f] text-white shadow-[#2b593f]/20',
          gradient: 'from-[#4d7a45]/15 via-[#4d7a45]/5 to-transparent',
          border: 'border-[#4d7a45]/30',
          iconColor: 'text-[#2b593f]',
          pillBg: 'bg-[#edf3ec] text-[#16301f] border-[#c4dcbc]',
          btnBg: 'bg-gradient-to-r from-[#244c35] to-[#174578] hover:from-[#1f4230] hover:to-[#143c68] text-white shadow-[#244c35]/30',
          couponBg: 'bg-[#edf3ec]/80 border-[#c4dcbc]/80 text-[#16301f]'
        };
      default:
        return {
          badge: 'bg-[#111827] text-white shadow-black/20',
          gradient: 'from-[#8A9096]/10 via-[#8A9096]/5 to-transparent',
          border: 'border-[#E2E2DF]',
          iconColor: 'text-[#111827]',
          pillBg: 'bg-[#F6F6F4] text-[#111827] border-[#E2E2DF]',
          btnBg: 'bg-[#111827] hover:bg-black text-white shadow-[#111827]/30',
          couponBg: 'bg-[#FCFCFB] border-[#E2E2DF] text-[#111827]'
        };
    }
  };

  const theme = getAccentStyles(config.accentColor);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      {/* Dim Backdrop with blur */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
      />

      {/* Modal Dialog Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 25, stiffness: 320 }}
        className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E2E2DF]/80 overflow-hidden z-10 flex flex-col my-auto"
      >
        {/* Top Cover Image Hero with Gradient Overlay */}
        <div className="relative h-48 sm:h-52 w-full overflow-hidden bg-[#111827] shrink-0">
          {/* Skeleton Shimmer while loading */}
          {!imageLoaded && (
            <div className="absolute inset-0 bg-[#37352F] animate-pulse flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-[#A8A6A1]">
                <ChefHat className="w-8 h-8 animate-bounce text-[#c99b3a]/70" />
                <span className="text-[11px] font-medium tracking-wide">精选风味载入中...</span>
              </div>
            </div>
          )}

          <img /* 性能手术：非首屏图片懒加载（lazy/决定权在原属性，此处仅补 decoding） */ decoding="async"
            src={config.coverImageUrl}
            alt={config.brandTitle}
            onLoad={() => setImageLoaded(true)}
            className={`w-full h-full object-cover transition duration-700 ${
              imageLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
            }`}
            referrerPolicy="no-referrer"
            loading="eager"
          />

          {/* Dark scrim gradient */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

          {/* Top Row: Floating Badge & Close Button */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between z-10">
            <div className="flex items-center gap-1.5">
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-black shadow-md flex items-center gap-1 backdrop-blur-xs ${theme.badge}`}
              >
                <span>{config.badgeText || '✨ 招牌推荐'}</span>
              </span>
              {countdown > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-[10.5px] tabular-nums text-white/90 border border-white/20 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#c99b3a]" />
                  <span>{countdown}s后自动关闭</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md text-white/90 hover:text-white flex items-center justify-center transition cursor-pointer border border-white/20 shadow-md active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Title on Hero */}
          <div className="absolute bottom-3 left-4 right-4 text-white z-10 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xl">{config.categoryIcon || '✨'}</span>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white drop-shadow-md">
                {config.brandTitle}
              </h2>
            </div>
            <p className="text-xs text-white/80 font-medium line-clamp-1 drop-shadow-sm">
              {config.brandSubtitle}
            </p>
          </div>
        </div>

        {/* Modal Body Content */}
        <div className="p-4 sm:p-5 space-y-3.5 flex-1 overflow-y-auto max-h-[58vh]">
          {/* Craft Highlights Badges Matrix */}
          {config.craftHighlights && config.craftHighlights.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#8A9096] uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#c26d00]" />
                <span>工匠标准与甄选特色</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {config.craftHighlights.map((highlight, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shadow-2xs ${theme.pillBg}`}
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${theme.iconColor}`} />
                    <span className="truncate">{highlight}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Category Story / Craftsmanship Description */}
          <div className="p-3 rounded-2xl bg-[#FCFCFB] border border-[#E2E2DF]/80 space-y-1.5">
            <div className="flex items-center gap-1 text-xs font-bold text-[#111827]">
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#5A5854]" />
              <span>品类风味故事</span>
            </div>
            <p className="text-xs text-[#71767B] leading-relaxed text-justify font-normal">
              {config.storyDescription}
            </p>
          </div>

          {/* Featured Dishes List (if available) */}
          {config.featuredDishNames && config.featuredDishNames.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#8A9096] uppercase tracking-wider flex items-center gap-1">
                <Flame className="w-3 h-3 text-[#ba1a1a]" />
                <span>必点招牌佳肴</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.featuredDishNames.map((dishName, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.8 rounded-lg bg-[#F6F6F4] text-[#37352F] text-[11px] font-bold border border-[#E2E2DF]/80"
                  >
                    {dishName}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Special Coupon / Privilege Banner */}
          {config.couponText && (
            <div className={`p-2.5 rounded-2xl border flex items-center gap-2.5 ${theme.couponBg}`}>
              <div className="w-8 h-8 rounded-xl bg-white text-[#111827] flex items-center justify-center font-black shadow-xs shrink-0 border border-[#E2E2DF]">
                <Percent className="w-4 h-4 text-[#ba1a1a]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase text-[#a01616] tracking-wider">
                  限时品类礼遇
                </div>
                <div className="text-xs font-bold truncate text-[#111827]">
                  {config.couponText}
                </div>
              </div>
            </div>
          )}

          {/* Don't show again preference option */}
          <div className="flex items-center gap-2 pt-1">
            <input
              id="dontShowCategoryBrandAgain"
              type="checkbox"
              checked={dontShowAgainChecked}
              onChange={(e) => setDontShowAgainChecked(e.target.checked)}
              className="w-3.5 h-3.5 accent-[#111827] rounded cursor-pointer"
            />
            <label
              htmlFor="dontShowCategoryBrandAgain"
              className="text-[11px] text-[#8A9096] cursor-pointer select-none"
            >
              下次切换到此分类不再自动提示
            </label>
          </div>
        </div>

        {/* Footer Action CTA */}
        <div className="p-3.5 sm:p-4 bg-[#FCFCFB] border-t border-[#E2E2DF]/80 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2.5 rounded-xl border border-[#D3D1CB] hover:bg-[#E2E2DF] text-[#5A5854] text-xs font-bold transition cursor-pointer"
          >
            暂不选购
          </button>
          <button
            type="button"
            onClick={handleStartShopping}
            className={`flex-1 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md active:scale-98 cursor-pointer ${theme.btnBg}`}
          >
            <span>{config.buttonText || `开始选购 ${config.categoryName}`}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>
    </div>
  );
};
