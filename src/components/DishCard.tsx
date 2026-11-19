import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Tag, Check } from 'lucide-react';
import { DishItem, DiningMode } from '../types';
import type { ResolvedDish } from '../utils/dishStoreEngine';

// 【2026-11-18 多店】顾客端菜品在 DishItem 上附带门店解析字段（价格/售罄/库存）
type StoreDish = DishItem & Partial<Pick<ResolvedDish, 'storeSoldOut' | 'soldOutReason' | 'storeStock' | 'linkedHidden' | 'basePrice' | 'storePrice'>>;
import { useFlyingCart } from '../utils/FlyingCartContext';
import { useDevSimulation } from '../context/DevSimulationContext';
import { DishDiscountBanner } from './DishDiscountBanner';
import { CompanionDishBadge, CompanionDishInteraction } from './table/CompanionDishBadge';
import { DishArtisanCapsuleToggle, DishArtisanDropdownCard } from './DishArtisanCapsuleCard';
import { useCardScrollReveal, organicCardScrollVariants } from '../utils/useCardScrollReveal';
import { safeVibrate } from '../utils/haptics';

interface DishCardProps {
  dish: StoreDish;
  diningMode?: DiningMode;
  cartQuantity?: number;
  onSelect: (dish: DishItem) => void;
  onQuickAdd: (dish: DishItem, e: React.MouseEvent) => void;
  isMultiSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (dish: DishItem, e: React.MouseEvent) => void;
  isOutOfRange?: boolean;
  deliveryRadiusKm?: number;
  currentDistanceKm?: number;
  onOutOfRangeClick?: () => void;
  companionInteraction?: CompanionDishInteraction;
  onCompanionBadgeClick?: (message: string) => void;
  searchQuery?: string;
  className?: string;
  style?: React.CSSProperties;
}

const highlightCardText = (text: string, query?: string): React.ReactNode => {
  if (!query || !query.trim() || !text) return text;
  const q = query.trim().toLowerCase();
  const lower = text.toLowerCase();
  const index = lower.indexOf(q);
  if (index === -1) return text;
  const before = text.slice(0, index);
  const matched = text.slice(index, index + q.length);
  const after = text.slice(index + q.length);
  return (
    <>
      {before}
      <span className="bg-amber-200/90 text-amber-950 font-black px-0.5 rounded-[2px]">{matched}</span>
      {highlightCardText(after, query)}
    </>
  );
};

export const DishCard: React.FC<DishCardProps> = ({
  dish,
  diningMode = 'delivery',
  cartQuantity = 0,
  onSelect,
  onQuickAdd,
  isMultiSelectMode = false,
  isSelected = false,
  onToggleSelect,
  isOutOfRange = false,
  onOutOfRangeClick,
  companionInteraction,
  onCompanionBadgeClick,
  searchQuery,
  className,
  style
}) => {
  const { elementRef, isNearViewport } = useCardScrollReveal();
  const { simulatedOutOfStockDishIds } = useDevSimulation();
  const isSimulatedStockOut = simulatedOutOfStockDishIds.includes(dish.id);
  // 【2026-11-18 多店】门店售罄/库存（顾客端唯一来源是 resolveDishesForStore）
  const storeSoldOut = Boolean((dish as ResolvedDish).storeSoldOut);
  const soldOutReason = (dish as ResolvedDish).soldOutReason ?? null;
  const storeStock = (dish as ResolvedDish).storeStock ?? null;
  const showLowStock = !storeSoldOut && typeof storeStock === 'number' && storeStock > 0 && storeStock <= 5;
  const isAvailable = dish.available && !isOutOfRange && !isSimulatedStockOut && !storeSoldOut;
  const { triggerFlyToCart } = useFlyingCart();
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isArtisanOpen, setIsArtisanOpen] = useState(false);

  const getSpecRatioLabel = () => {
    if (dish.specRatio) return dish.specRatio;
    const name = dish.name.toLowerCase();
    if (name.includes('玉棋') || name.includes('意面')) return '16克';
    if (name.includes('汉堡') || name.includes('slider')) return '150克';
    if (name.includes('m9') || name.includes('和牛')) return 'M9 和牛';
    if (name.includes('串') || name.includes('烧鸟') || dish.category === 'skewers') return '3串入';
    return '1份';
  };

  const hasOriginalPrice = typeof dish.originalPrice === 'number' && dish.originalPrice > dish.price;
  const deliveryDiscount = dish.deliveryDiscount || 0;
  const discountAmount = hasOriginalPrice
    ? Number((dish.originalPrice! - dish.price).toFixed(2))
    : deliveryDiscount > 0
    ? deliveryDiscount
    : 0;

  const handleClick = (e: React.MouseEvent) => {
    if (isOutOfRange) {
      if (onOutOfRangeClick) onOutOfRangeClick();
      else onSelect(dish);
      return;
    }

    if (isMultiSelectMode) {
      if (isAvailable && onToggleSelect) onToggleSelect(dish, e);
    } else {
      onSelect(dish);
    }
  };

  const handleQuickAddClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    safeVibrate(10);
    if (isMultiSelectMode) {
      handleClick(e);
      return;
    }
    triggerFlyToCart(e.currentTarget, dish.imageUrl);
    onQuickAdd(dish, e);
  };

  const hasOptions = Boolean(dish.optionGroups && dish.optionGroups.length > 0) || Boolean(dish.variants && dish.variants.length > 0);

  if (!isNearViewport) {
    return (
      <div
        ref={elementRef as any}
        data-reveal="hidden-down"
        className={`organic-card-reveal bg-white p-2 sm:p-2.5 border border-[#E2E4E8] flex flex-col justify-between min-w-0 select-none ${className || ''}`}
        style={style}
      >
        <div className="flex items-center justify-between pb-1 mb-1.5 border-b border-gray-100">
          <div className="h-2.5 w-14 bg-neutral-100 rounded" />
          <div className="h-2.5 w-5 bg-neutral-100 rounded" />
        </div>
        <div className="w-full aspect-square bg-neutral-100/70 border border-gray-100 mb-1.5" />
        <div className="space-y-1">
          <div className="h-3 bg-neutral-100 rounded w-4/5" />
          <div className="h-2 bg-neutral-100 rounded w-1/2" />
          <div className="flex justify-between items-center pt-1.5 mt-1 border-t border-gray-100">
            <div className="h-3.5 w-12 bg-neutral-100 rounded" />
            <div className="w-6 h-6 bg-neutral-100 rounded-[2px]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={elementRef as any}
      data-reveal="hidden-down"
      onClick={handleClick}
      id={`dish-item-${dish.id}`}
      data-dish-id={dish.id}
      className={`organic-card-reveal bg-white p-2 sm:p-2.5 border border-[#E2E4E8] flex flex-col justify-between cursor-pointer select-none transition-colors duration-fast hover:border-black relative min-w-0 ${
        isSelected ? 'bg-neutral-100/70 ring-1 ring-black' : ''
      } ${!isAvailable ? 'opacity-70' : ''} ${className || ''}`}
      style={style}
    >
      {/* Multi-Select Checkbox */}
      {!isOutOfRange && (isMultiSelectMode || isSelected) && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (isAvailable && onToggleSelect) onToggleSelect(dish, e);
          }}
          className="absolute top-2 right-2 z-30 cursor-pointer"
        >
          {isSelected ? (
            <div className="w-5 h-5 rounded-[2px] bg-black text-white flex items-center justify-center">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
          ) : (
            <div className="w-5 h-5 rounded-[2px] bg-white border border-gray-300" />
          )}
        </div>
      )}

      {/* Top Tag Header with Capsule Switch（2026-11-11：胶囊保留为工艺小卡入口，仅去除匠人/料号文字） */}
      <div className="flex items-center justify-between font-sans text-[9px] text-gray-500 pb-1 mb-1.5 border-b border-gray-100 min-w-0 gap-1">
        <DishArtisanCapsuleToggle
          dish={dish}
          isOpen={isArtisanOpen}
          onToggle={() => setIsArtisanOpen(!isArtisanOpen)}
          compact
        />
      </div>

      {/* Dropdown Mini Card */}
      <DishArtisanDropdownCard
        dish={dish}
        isOpen={isArtisanOpen}
        onClose={() => setIsArtisanOpen(false)}
        onViewBlueprint={() => onSelect(dish)}
        compact
      />

      {/* Product Image & Details with Focus Blur when mini spec card is open */}
      <div
        onClick={isArtisanOpen ? (e) => { e.stopPropagation(); setIsArtisanOpen(false); } : undefined}
        className={`flex-1 flex flex-col justify-between transition duration-slow min-w-0 ${
          isArtisanOpen
            ? 'filter blur-[1.5px] opacity-50 scale-[0.99] select-none cursor-pointer'
            : ''
        }`}
      >
        {/* Product Image */}
        <div className="w-full aspect-square relative bg-black border border-gray-200 overflow-hidden mb-1.5">
        <img /* 性能手术：非首屏图片懒加载（lazy/决定权在原属性，此处仅补 decoding） */ decoding="async"
          alt={dish.name}
          className={`w-full h-full object-cover transition-opacity duration-normal ${
            imageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          src={dish.imageUrl}
          onLoad={() => setImageLoaded(true)}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
        {/* 【2026-11-18 多店】门店售罄遮罩 + 角标（贴合方形图区圆角） */}
        {storeSoldOut && (
          <div className="absolute inset-0 z-10 bg-black/55 flex items-center justify-center">
            <span className="px-2 py-0.5 rounded bg-black/70 text-white text-[11px] font-bold tracking-wide">售罄</span>
          </div>
        )}
        {showLowStock && (
          <span className="absolute bottom-0 left-0 z-20 bg-black/70 text-white text-[9px] font-semibold px-1 rounded-sm">
            仅剩 {storeStock}
          </span>
        )}
        {/* 同桌好友正在看/已选状态微标联动 */}
        {companionInteraction ? (
          <div className="absolute top-1 left-1 z-20">
            <CompanionDishBadge
              interaction={companionInteraction}
              variant="card"
              dishName={dish.name}
              onBadgeClick={(_, msg) => onCompanionBadgeClick?.(msg)}
            />
          </div>
        ) : dish.badgeText ? (
          /* 【2026-11-20 招牌徽章】左上角升级为文字徽章：badgeText 有值显示文字，含「招牌」金色字突出 */
          <span
            className={`absolute top-1 left-1 z-10 font-sans text-[9px] font-bold px-1.5 py-[3px] rounded-[2px] leading-none tracking-wide max-w-[76px] truncate ${
              dish.badgeText.includes('招牌')
                ? 'bg-[#121212] text-[#E8C36A] shadow-[0_1px_2px_rgba(0,0,0,0.35)]'
                : 'bg-black/75 text-white'
            }`}
          >
            {dish.badgeText}
          </span>
        ) : (
          <span className="absolute top-1 left-1 bg-black/60 text-white p-0.5 rounded-[1px] text-[8px]">
            <Tag className="w-2.5 h-2.5" />
          </span>
        )}
        <span className="absolute bottom-0 right-0 bg-black/80 text-gray-200 font-sans text-[8px] px-1 font-semibold">
          {getSpecRatioLabel()}
        </span>

        {/* 集成到图片中新位置：右上角智能折扣/降价自动渐显淡出提示组件 */}
        <DishDiscountBanner
          dish={dish}
          diningMode={diningMode}
          cartQuantity={cartQuantity}
        />
      </div>

      {/* Details */}
      <div className="flex-1 flex flex-col justify-between min-w-0">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-black tracking-tight truncate leading-tight">
            {highlightCardText(dish.name, searchQuery)}
          </h3>
          {storeSoldOut && soldOutReason && (
            <p className="text-[10px] text-ink-tertiary truncate mt-0.5">{soldOutReason}</p>
          )}
        </div>

        {/* Price & Action Row */}
        <div className="flex items-end justify-between pt-1.5 border-t border-gray-100 mt-1.5 gap-1 min-w-0">
          <div className="font-amount min-w-0 flex-1">
            <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 leading-none">
              <span className="text-base sm:text-lg font-bold text-black leading-none">
                ¥{dish.price.toFixed(2)}
              </span>
              {hasOriginalPrice && (
                <span className="text-[11px] text-gray-400 line-through font-amount leading-none">
                  ¥{dish.originalPrice!.toFixed(2)}
                </span>
              )}
            </div>
            {discountAmount > 0 && (
              <div className="text-[10.5px] text-[#00A86B] font-semibold mt-1 font-amount leading-none truncate">
                立减¥{discountAmount.toFixed(0)}
              </div>
            )}
          </div>

          {/* Action */}
          <div className="shrink-0">
            {storeSoldOut ? (
              <button
                type="button"
                disabled
                className="px-3 py-1.5 bg-neutral-200 text-neutral-500 text-[12px] font-semibold rounded-[3px] cursor-not-allowed whitespace-nowrap"
              >
                售罄
              </button>
            ) : isOutOfRange ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onOutOfRangeClick) onOutOfRangeClick();
                  else onSelect(dish);
                }}
                className="px-2 py-1 border border-[#FF9900]/60 bg-[#FF9900]/5 text-[#FF9900] text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap"
              >
                改自提
              </button>
            ) : hasOptions && !isMultiSelectMode ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(dish);
                }}
                className="px-2.5 py-1.5 bg-[#121212] hover:bg-black text-white text-[12px] font-semibold rounded-[3px] flex items-center space-x-1 cursor-pointer select-none whitespace-nowrap"
              >
                <span>选规格</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleQuickAddClick}
                className="w-7 h-7 sm:w-8 sm:h-8 bg-[#121212] hover:bg-black active:scale-90 text-white flex items-center justify-center rounded-[3px] text-lg sm:text-xl font-bold shadow-xs cursor-pointer select-none relative transition-transform duration-100"
              >
                +
                {cartQuantity > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-[#FF3B30] text-white font-sans text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center leading-none">
                    {cartQuantity}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  </div>
);
};
