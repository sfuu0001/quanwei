import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Check } from 'lucide-react';
import { DishItem, DiningMode } from '../types';
import { resolveCardImage } from '../data/cardImageFallback';
import type { ResolvedDish } from '../utils/dishStoreEngine';

// 【2026-11-18 多店】顾客端菜品在 DishItem 上附带门店解析字段（价格/售罄/库存）
type StoreDish = DishItem & Partial<Pick<ResolvedDish, 'storeSoldOut' | 'soldOutReason' | 'storeStock' | 'linkedHidden' | 'basePrice' | 'storePrice'>>;
import { useFlyingCart } from '../utils/FlyingCartContext';
/* 【简介富文本】有 segments 走彩色片段渲染，无则保留原纯文本高亮 */
import { DishDescription } from './customer/DishDescription';
import { useDevSimulation } from '../context/DevSimulationContext';
import { DishDiscountBanner } from './DishDiscountBanner';
import { CompanionDishBadge, CompanionDishInteraction } from './table/CompanionDishBadge';
import { DishArtisanCapsuleToggle, DishArtisanDropdownCard } from './DishArtisanCapsuleCard';
import { useCardScrollReveal, organicCardScrollVariants } from '../utils/useCardScrollReveal';

interface DishListRowProps {
  dish: StoreDish;
  diningMode?: DiningMode;
  cartQuantity?: number;
  participantAvatar?: string;
  participantName?: string;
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

const highlightDishText = (text: string, query?: string): React.ReactNode => {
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
      <span className="bg-[#ecd9a8]/90 text-[#5e3200] font-black px-0.5 rounded-[2px]">{matched}</span>
      {highlightDishText(after, query)}
    </>
  );
};

export const DishListRow: React.FC<DishListRowProps> = ({
  dish,
  diningMode = 'delivery',
  cartQuantity = 0,
  participantAvatar,
  participantName,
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

  // 1. Status Highlight（2026-11-20：招牌信息已由顶条 badgeText 徽章表达，此处去重不再显示"已入选招牌"）
  const getStatusHighlight = () => {
    if (isOutOfRange) {
      return <span className="text-xs font-semibold text-[#FF9900]">超送达范围</span>;
    }
    if (dish.deliveryDiscount && dish.deliveryDiscount > 0) {
      return <span className="text-xs font-medium text-[#5A5854]">外卖特惠</span>;
    }
    return <span className="text-xs font-medium text-[#5A5854]">堂食人气</span>;
  };

  // 2. Spec / Ratio Label (e.g. 16克, 150克, 3串入)
  const getSpecRatioLabel = () => {
    if (dish.specRatio) return dish.specRatio;
    const name = dish.name.toLowerCase();
    if (name.includes('玉棋') || name.includes('意面')) return '16克';
    if (name.includes('汉堡') || name.includes('slider')) return '150克';
    if (name.includes('m9') || name.includes('和牛')) return 'M9 和牛';
    if (name.includes('串') || name.includes('烧鸟') || dish.category === 'skewers') return '3串入';
    return '1份';
  };

  // 4. Discounts & Pricing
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
    if (isMultiSelectMode) {
      handleClick(e);
      return;
    }
    triggerFlyToCart(e.currentTarget, resolveCardImage(dish));
    onQuickAdd(dish, e);
  };

  const hasOptions = Boolean(dish.optionGroups && dish.optionGroups.length > 0) || Boolean(dish.variants && dish.variants.length > 0);

  if (!isNearViewport) {
    return (
      <article
        ref={elementRef as any}
        data-reveal="hidden-down"
        className={`organic-card-reveal bg-white p-2.5 sm:p-3 border-b border-[#F6F6F4] select-none relative min-w-0 ${className || ''}`}
        style={style}
      >
        <div className="flex space-x-3 items-center">
          <div className="w-20 sm:w-24 aspect-square bg-[#F6F6F4]/70 rounded-xs shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-[#F6F6F4] rounded w-1/2" />
            <div className="h-2.5 bg-[#F6F6F4] rounded w-1/3" />
            <div className="h-4 bg-[#F6F6F4] rounded w-1/4 mt-2" />
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      ref={elementRef as any}
      data-reveal="hidden-down"
      onClick={handleClick}
      id={`dish-item-${dish.id}`}
      data-dish-id={dish.id}
      className={`organic-card-reveal bg-white p-2.5 sm:p-3 border-b border-black cursor-pointer select-none transition-colors duration-fast hover:bg-[#FCFCFB]/70 relative min-w-0 ${
        isSelected ? 'bg-[#F6F6F4]/70 ring-1 ring-black' : ''
      } ${!isAvailable ? 'opacity-70' : ''} ${className || ''}`}
      style={style}
    >
      {/* Multi-Select Checkbox overlay */}
      {!isOutOfRange && (isMultiSelectMode || isSelected) && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (isAvailable && onToggleSelect) onToggleSelect(dish, e);
          }}
          className="absolute top-2.5 right-2.5 z-30 cursor-pointer"
        >
          {isSelected ? (
            <div className="w-5 h-5 rounded-[2px] bg-black text-white flex items-center justify-center">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
          ) : (
            <div className="w-5 h-5 rounded-[2px] bg-white border border-[#D3D1CB]" />
          )}
        </div>
      )}

      {/* Top Metadata Strip with Capsule Switch（2026-11-20：badgeText 徽章上移至顶条，图片不再遮挡） */}
      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#F6F6F4] min-w-0 gap-1">
        <div className="flex items-center gap-2 min-w-0">
          <DishArtisanCapsuleToggle
            dish={dish}
            isOpen={isArtisanOpen}
            onToggle={() => setIsArtisanOpen(!isArtisanOpen)}
          />
          {dish.badgeText && (
            <span
              className={`font-sans text-[10px] font-bold px-1.5 py-[3px] rounded-[2px] leading-none tracking-wide max-w-[110px] truncate ${
                dish.badgeText.includes('招牌')
                  ? 'bg-[#121212] text-[#E8C36A] shadow-[0_1px_2px_rgba(0,0,0,0.35)]'
                  : 'bg-black/75 text-white'
              }`}
            >
              {dish.badgeText}
            </span>
          )}
        </div>
        <div className="shrink-0">{getStatusHighlight()}</div>
      </div>

      {/* Dropdown Mini Card */}
      <DishArtisanDropdownCard
        dish={dish}
        isOpen={isArtisanOpen}
        onClose={() => setIsArtisanOpen(false)}
        onViewBlueprint={() => onSelect(dish)}
      />

      {/* Main Body (with Focus Blur when mini card is open) */}
      <div
        onClick={isArtisanOpen ? (e) => { e.stopPropagation(); setIsArtisanOpen(false); } : undefined}
        className={`flex gap-2 sm:gap-3 min-w-0 transition duration-slow relative ${
          isArtisanOpen
            ? 'filter blur-[1.5px] opacity-50 scale-[0.99] select-none cursor-pointer'
            : ''
        }`}
      >
        {/* Left Image */}
        <div className="w-[72px] h-[72px] sm:w-[84px] sm:h-[84px] relative bg-black shrink-0 border border-[#E2E2DF] overflow-hidden">
          <img /* 性能手术：非首屏图片懒加载（lazy 已在下方属性，此处仅补 decoding） */ decoding="async"
            alt={dish.name}
            className={`w-full h-full object-cover transition-opacity duration-normal ${
              imageLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            src={resolveCardImage(dish)}
            onLoad={() => setImageLoaded(true)}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          {/* 【2026-11-18 多店】门店售罄遮罩 + 角标 */}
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
          {/* 同桌好友正在看/已选状态微标联动（2026-11-20：badgeText 徽章已上移顶条，图上不再放营销角标） */}
          {companionInteraction && (
            <div className="absolute top-1 left-1 z-20">
              <CompanionDishBadge
                interaction={companionInteraction}
                variant="card"
                dishName={dish.name}
                onBadgeClick={(_, msg) => onCompanionBadgeClick?.(msg)}
              />
            </div>
          )}
          <span className="font-customer-amount absolute bottom-0 right-0 bg-black/80 text-[#E2E2DF] text-[8.5px] sm:text-[9px] px-1 font-semibold leading-tight">
            {getSpecRatioLabel()}
          </span>

          {/* 集成到图片中新位置：右上角智能折扣/降价自动渐显淡出提示组件 */}
          <DishDiscountBanner
            dish={dish}
            diningMode={diningMode}
            cartQuantity={cartQuantity}
          />
        </div>

        {/* Right Information */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-black tracking-tight truncate leading-snug">
              {highlightDishText(dish.name, searchQuery)}
            </h2>
            <p className="text-[10.5px] sm:text-[11px] text-[#8A9096] line-clamp-1 mt-0.5 font-light">
              {dish.descriptionSegments?.length ? (
                <DishDescription description={dish.description} segments={dish.descriptionSegments} clampOneLine />
              ) : highlightDishText(dish.description, searchQuery)}
            </p>
            {storeSoldOut && soldOutReason && (
              <p className="text-[10px] text-ink-tertiary truncate mt-0.5">{soldOutReason}</p>
            )}
          </div>

          <div className="flex items-end justify-between pt-1 gap-1 min-w-0">
            <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 font-amount min-w-0">
              <span className="text-base sm:text-lg font-bold text-black leading-none">
                ¥{dish.price.toFixed(2)}
              </span>
              {hasOriginalPrice && (
                <span className="text-[12px] text-[#A8A6A1] line-through font-amount leading-none">
                  ¥{dish.originalPrice!.toFixed(2)}
                </span>
              )}
              {discountAmount > 0 && (
                <span className="text-[10.5px] text-[#00A86B] border border-[#00A86B]/40 px-1.5 py-0.5 rounded-[2px] font-semibold font-amount leading-none whitespace-nowrap">
                  立减¥{discountAmount.toFixed(0)}
                </span>
              )}
            </div>

            {/* 加购者头像角标（仅多人协同带 participantAvatar 时显示） */}
            {participantAvatar && cartQuantity > 0 && (
              <div
                className="shrink-0 flex items-center gap-1 bg-[#F6F6F4] border border-[#E2E2DF] rounded-full pl-0.5 pr-1.5 py-0.5"
                title={participantName ? `由 ${participantName} 加购` : undefined}
              >
                <span className="w-6 h-6 rounded-full bg-[#E2E2DF] flex items-center justify-center text-[12px] leading-none">
                  {participantAvatar}
                </span>
                <span className="text-[10px] font-semibold text-[#5A5854] leading-none">×{cartQuantity}</span>
              </div>
            )}

            {/* Action button */}
            <div className="shrink-0">
              {storeSoldOut ? (
                <button
                  type="button"
                  disabled
                  className="px-3 py-1.5 bg-[#E2E2DF] text-[#8A9096] text-[12.5px] font-semibold rounded-[3px] cursor-not-allowed whitespace-nowrap"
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
                  className="px-2.5 py-1 border border-[#FF9900]/60 hover:border-[#FF9900] bg-[#FF9900]/5 text-[#FF9900] rounded text-[12.5px] font-semibold tracking-tight cursor-pointer whitespace-nowrap"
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
                  className="px-2 py-[4px] bg-[#121212] hover:bg-black text-white text-[10px] font-semibold rounded-full shadow-xs transition-colors flex items-center space-x-1 cursor-pointer select-none whitespace-nowrap"
                >
                  <span>选规格</span>
                  <ChevronDown className="w-2.5 h-2.5 text-[#D3D1CB]" />
                  {cartQuantity > 0 && (
                    <span className="ml-1 bg-[#FF3B30] text-white text-[8px] font-sans font-bold px-1 rounded-full leading-tight">
                      {cartQuantity}
                    </span>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleQuickAddClick}
                  className="w-5 h-5 sm:w-[22px] sm:h-[22px] bg-[#121212] hover:bg-black text-white flex items-center justify-center rounded-[3px] text-[13px] sm:text-[14px] font-bold shadow-xs transition-colors relative cursor-pointer select-none"
                >
                  +
                  {cartQuantity > 0 && (
                    <span className="absolute -top-1 -right-1 bg-[#FF3B30] text-white font-sans text-[7px] font-bold w-3 h-3 rounded-full flex items-center justify-center leading-none">
                      {cartQuantity}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
