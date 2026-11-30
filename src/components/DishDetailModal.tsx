import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Minus,
  ShoppingBag,
  QrCode,
  Flame,
  Check,
  AlertCircle,
  Clock,
  ChevronRight,
  ImageIcon
} from 'lucide-react';
import { DishItem, DiningMode, DishVariant, type DishOptionGroupDisplayMode } from '../types';
/* 【简介富文本】 */
import { DishDescription } from './customer/DishDescription';
import type { ResolvedDish } from '../utils/dishStoreEngine';

// 【2026-11-18 多店】顾客端菜品在 DishItem 上附带门店解析字段（价格/售罄/库存）
type StoreDish = DishItem & Partial<Pick<ResolvedDish, 'storeSoldOut' | 'soldOutReason' | 'storeStock' | 'linkedHidden' | 'basePrice' | 'storePrice'>>;
import { useFlyingCart } from '../utils/FlyingCartContext';
import { DishMediaCarousel } from './DishMediaCarousel';
import { DishQrCodeModal } from './common/DishQrCodeModal';
import { CATEGORY_TAXONOMY } from '../data/categoryTaxonomy';

interface DishDetailModalProps {
  dish: StoreDish | null;
  diningMode?: DiningMode;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (
    dish: DishItem,
    quantity: number,
    selectedOptions: Record<string, string>,
    totalPrice: number,
    selectedVariant?: DishVariant
  ) => void;
  onQuickPay?: (
    dish: DishItem,
    quantity: number,
    selectedOptions: Record<string, string>,
    totalPrice: number,
    selectedVariant?: DishVariant
  ) => void;
  isOutOfRange?: boolean;
  deliveryRadiusKm?: number;
  currentDistanceKm?: number;
  onSwitchToPickup?: () => void;
  onChangeAddress?: () => void;
}

export const DishDetailModal: React.FC<DishDetailModalProps> = ({
  dish,
  diningMode = 'delivery',
  isOpen,
  onClose,
  onAddToCart,
  isOutOfRange = false,
  deliveryRadiusKm = 3.0,
  currentDistanceKm = 0.65,
  onSwitchToPickup,
}) => {
  const { triggerFlyToCart } = useFlyingCart();
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedRemarks, setSelectedRemarks] = useState<string[]>([]);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const heroImageRef = useRef<HTMLElement | null>(null);

  // 当菜品改变或弹窗打开时重置状态
  useEffect(() => {
    if (dish && isOpen) {
      setQuantity(1);
      setSelectedRemarks([]);

      // 默认选中第一个可用规格
      if (dish.variants && dish.variants.length > 0) {
        const defaultVar =
          dish.variants.find((v) => v.isDefault && v.available !== false) ||
          dish.variants.find((v) => v.available !== false) ||
          dish.variants[0];
        setSelectedVariantId(defaultVar ? defaultVar.id : null);
      } else {
        setSelectedVariantId(null);
      }

      // 初始化各选项组的默认选项
      const initial: Record<string, string> = {};
      if (dish.optionGroups) {
        dish.optionGroups.forEach((group) => {
          if (group.choices.length > 0) {
            initial[group.name] = group.choices[0].label;
          }
        });
      }
      if (dish.spicinessOptions && dish.spicinessOptions.length > 0) {
        initial['辣度'] = dish.spicinessLevel || dish.spicinessOptions[0];
      }
      if (dish.flavorOptions && dish.flavorOptions.length > 0) {
        initial['口味'] = dish.flavor || dish.flavorOptions[0];
      }
      // 【2026-11-09】出餐方式：仅在商家开放给顾客自选时，才进入选项表（默认选中商家设置的默认值）
      if (dish.preparationSelectable) {
        initial['出餐方式'] = dish.preparationMode === 'quick_prefab' ? '快速预制' : '新鲜现制';
      }
      setSelectedOptions(initial);
    }
  }, [dish, isOpen]);

  // 当前选中的规格
  const activeVariant = useMemo(() => {
    if (!dish || !dish.variants || dish.variants.length === 0) return null;
    return dish.variants.find((v) => v.id === selectedVariantId) || dish.variants[0];
  }, [dish, selectedVariantId]);

  // 计算当前单价（规格基准价 + 加料增量）
  const effectiveUnitPrice = useMemo(() => {
    if (!dish) return 0;
    // 规格基准价
    let base = activeVariant ? activeVariant.price : dish.price;

    // 渠道折扣
    if (diningMode === 'delivery' && dish.deliveryDiscount) {
      base = Math.max(0, base - dish.deliveryDiscount);
    } else if (diningMode === 'dine_in' && dish.dineInDiscount) {
      base = Math.max(0, base - dish.dineInDiscount);
    }

    // 选项额外加价
    let optionsDelta = 0;
    if (dish.optionGroups) {
      dish.optionGroups.forEach((group) => {
        const chosenLabel = selectedOptions[group.name];
        if (chosenLabel) {
          const choice = group.choices.find((c) => c.label === chosenLabel);
          if (choice && choice.extraPrice) {
            optionsDelta += choice.extraPrice;
          }
        }
      });
    }

    return Math.max(0, base + optionsDelta);
  }, [dish, activeVariant, diningMode, selectedOptions]);

  // 【2026-11-18 多店】门店售罄/库存（顾客端唯一来源是 resolveDishesForStore）
  const storeSoldOut = Boolean((dish as ResolvedDish | null)?.storeSoldOut);
  const soldOutReason = (dish as ResolvedDish | null)?.soldOutReason ?? null;
  const storeStock = (dish as ResolvedDish | null)?.storeStock ?? null;

  // 计算原价与优惠信息
  const hasOriginalPrice = typeof dish?.originalPrice === 'number' && dish.originalPrice > dish.price;
  const originalSavings = hasOriginalPrice ? Number((dish!.originalPrice! - dish!.price).toFixed(1)) : 0;
  const discountBadgeText =
    diningMode === 'delivery' && dish?.deliveryDiscount
      ? `外卖立减¥${dish.deliveryDiscount}`
      : diningMode === 'dine_in' && dish?.dineInDiscount
        ? `堂食立减¥${dish.dineInDiscount}`
        : dish?.discountTag || (hasOriginalPrice ? `省¥${originalSavings}` : null);

  const categoryName = dish?.category ? CATEGORY_TAXONOMY[dish.category]?.name || '招牌料理' : '现制美味';

  /* 快捷备注预设（2026-11-27）：商家在参数弹层可改文案并逐项配图；
     未配置时回落到内置 5 项，保证老数据照常可用。 */
  const remarkPresets = useMemo(() => {
    const defaults = ['少放辣', '免葱花', '免香菜', '酱汁另装', '打包加厚'];
    const custom = dish?.remarkPresets?.filter((x) => x && x.trim());
    return custom && custom.length > 0 ? custom : defaults;
  }, [dish?.remarkPresets]);
  const remarkPresetImages = dish?.remarkPresetImages;

  const toggleRemark = (preset: string) => {
    setSelectedRemarks((prev) =>
      prev.includes(preset) ? prev.filter((r) => r !== preset) : [...prev, preset]
    );
  };

  const handleAddToCart = () => {
    if (!dish || storeSoldOut) return;

    // 整合备注到选项记录中
    const finalOptions = { ...selectedOptions };
    if (activeVariant) {
      finalOptions['规格'] = activeVariant.name;
    }
    if (selectedRemarks.length > 0) {
      finalOptions['备注'] = selectedRemarks.join('、');
    }

    const calculatedTotal = effectiveUnitPrice * quantity;

    // 飞入购物车抛物线动效
    if (heroImageRef.current) {
      triggerFlyToCart(heroImageRef.current, dish.imageUrl);
    }

    onAddToCart(dish, quantity, finalOptions, calculatedTotal, activeVariant || undefined);
    onClose();
  };

  if (!isOpen || !dish) return null;

  return (
    <>
      {/* 遮罩背景 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${dish.name} 菜品详情`}
        className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
        onClick={onClose}
      >
        {/* 抽屉弹窗主体：纯净白底 */}
        <div
          className="bg-white text-[#111827] w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[90vh] sm:max-h-[85vh] flex flex-col shadow-2xl border border-[#F6F6F4] overflow-hidden animate-in slide-in-from-bottom-8 duration-300"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 顶部手柄与工具条 */}
          <div className="relative pt-2.5 pb-1 px-4 flex items-center justify-between shrink-0 border-b border-[#F6F6F4]/80 bg-white">
            {/* 手机端拖拽小胶囊 */}
            <div className="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-[#E2E2DF] rounded-full sm:hidden" />

            {/* 左侧：专属二维码直达入口 */}
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E2E2DF] bg-[#FCFCFB] hover:bg-[#F6F6F4] active:scale-95 text-[#5A5854] text-xs font-semibold cursor-pointer transition-all shadow-2xs mt-1 sm:mt-0"
              title="查看菜品专属二维码"
            >
              <QrCode className="w-3.5 h-3.5 text-[#37352F]" />
              <span>专属码</span>
            </button>

            {/* 右侧：关闭按钮 */}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#F6F6F4] hover:bg-[#E2E2DF] active:scale-95 text-[#71767B] hover:text-black flex items-center justify-center transition-colors cursor-pointer"
              title="关闭详情 (Esc)"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>

          {/* 可滚动的主内容区 */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-3 space-y-5">
            {/* 1. 顶部居中透明底悬浮大图展台 —— 多媒体旋转木马（图片/GIF/视频，2026-11-20） */}
            <div className="relative w-full py-2 select-none">
              <DishMediaCarousel
                dish={dish}
                alt={dish.name}
                variant="stack"
                containerRef={heroImageRef}
              />
            </div>

            {/* 2. 菜品标题与价格信息 */}
            <div className="border-b border-[#F6F6F4] pb-4">
              <div className="flex items-center gap-2 text-xs text-[#A8A6A1] font-medium">
                <span>{categoryName}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#A8A6A1]" />
                  约{dish.prepTime || '8-12m'}现制
                </span>
                {dish.badgeText && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#a85b00] font-semibold">{dish.badgeText}</span>
                  </>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-[#001020] mt-1 tracking-tight leading-snug">
                {dish.name}
              </h2>

              {dish.description && (
                <p className="text-xs sm:text-sm text-[#71767B] leading-relaxed mt-2">
                  {dish.descriptionSegments?.length ? (
                    <DishDescription description={dish.description} segments={dish.descriptionSegments} />
                  ) : dish.description}
                </p>
              )}

              {/* 实时单价展示 */}
              <div className="flex items-baseline gap-2 mt-3 font-amount">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#001020]">
                  ¥{effectiveUnitPrice.toFixed(2)}
                </span>
                {hasOriginalPrice && (
                  <span className="text-sm text-[#A8A6A1] line-through">
                    ¥{dish.originalPrice!.toFixed(2)}
                  </span>
                )}
                {discountBadgeText && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8]/80">
                    {discountBadgeText}
                  </span>
                )}
              </div>
              {/* 【2026-11-18 多店】售罄原因 / 本店余量提示 */}
              {storeSoldOut && soldOutReason && (
                <p className="text-[11px] text-[#a01616] mt-2">{soldOutReason}</p>
              )}
              {storeStock !== null && (
                <p className="text-[11px] text-[#8A9096] mt-1">本店仅剩 {storeStock} 份</p>
              )}
            </div>

            {/* 3. 份量/单品规格选配 (Variants) */}
            {dish.variants && dish.variants.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#111827]">份量 / 规格</span>
                  <span className="text-[11px] text-[#A8A6A1] font-normal">单选</span>
                </div>
                {/* items-start：同一行里纯图卡会把行高撑到 108，纯文字胶囊不能被拉伸 */}
                <div className="flex flex-wrap items-start gap-2">
                  {dish.variants.map((v) => {
                    const isSelected = v.id === selectedVariantId;
                    const diff = v.price - dish.price;
                    /* 【2026-11-27】规格也支持商家自设呈现方式；未设时按有无变体图自动判定 */
                    const vMode: DishOptionGroupDisplayMode =
                      v.displayMode ?? (dish.variants?.some((x) => x.imageUrl) ? 'both' : 'text');

                    if (vMode === 'image') {
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          aria-pressed={isSelected}
                          className={`w-[86px] shrink-0 rounded-xl border overflow-hidden transition-all cursor-pointer text-left ${
                            isSelected ? 'border-[#001020] ring-2 ring-[#111827]/10' : 'border-[#E2E2DF] hover:border-[#D3D1CB]'
                          }`}
                        >
                          <span className="block w-full aspect-square bg-[#F6F6F4] overflow-hidden">
                            {v.imageUrl ? (
                              <img
                                src={v.imageUrl}
                                alt={v.name}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full grid place-items-center text-[#D3D1CB]">
                                <ImageIcon className="w-5 h-5" />
                              </span>
                            )}
                          </span>
                          <span
                            className={`flex items-center justify-between gap-1 px-1.5 py-1 text-[11px] leading-tight ${
                              isSelected ? 'bg-[#001020] text-white font-semibold' : 'bg-white text-[#71767B]'
                            }`}
                          >
                            <span className="truncate">{v.name}</span>
                            {diff !== 0 && (
                              <span className={`font-customer-mono shrink-0 ${isSelected ? 'text-[#dcbd7e]' : 'text-[#A8A6A1]'}`}>
                                {diff > 0 ? `+¥${diff}` : `-¥${Math.abs(diff)}`}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        aria-pressed={isSelected}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[#001020] text-white border-[#001020] shadow-xs'
                            : 'bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4] hover:border-[#D3D1CB]'
                        }`}
                      >
                        {/* 图文胶囊模式才显示缩略图；纯文字模式不显示 */}
                        {vMode === 'both' && v.imageUrl && (
                          <img
                            src={v.imageUrl}
                            alt={v.name}
                            loading="lazy"
                            decoding="async"
                            className={`h-5 w-5 rounded-md object-cover shrink-0 ${
                              isSelected ? 'ring-1 ring-white/50' : 'ring-1 ring-[#E2E2DF]'
                            }`}
                          />
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{v.name}</span>
                        {diff !== 0 && (
                          <span
                            className={`font-customer-mono text-[10px] font-bold ${
                              isSelected ? 'text-[#dcbd7e]' : 'text-[#A8A6A1]'
                            }`}
                          >
                            {diff > 0 ? `+¥${diff}` : `-¥${Math.abs(diff)}`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. 口味定制组 (Option Groups) */}
            {dish.optionGroups &&
              dish.optionGroups.map((group) => {
                /* 【2026-11-27】商家可自设呈现方式；未设置时按数据自动判定：
                   任一项有实物图 → 图文胶囊，否则纯文字。 */
                const mode: DishOptionGroupDisplayMode =
                  group.displayMode ?? (group.choices.some((c) => c.imageUrl) ? 'both' : 'text');
                return (
                <div key={group.name} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#111827]">{group.name}</span>
                    <span className="text-[11px] text-[#A8A6A1] font-normal">
                      {group.required ? '必选' : '可选'}
                    </span>
                  </div>

                  {mode === 'image' ? (
                    /* 纯图卡：方图 + 图下标题，适合蘸酱/小食这类靠卖相决策的选项 */
                    <div className="flex flex-wrap items-start gap-2">
                      {group.choices.map((choice) => {
                        const isSelected = selectedOptions[group.name] === choice.label;
                        return (
                          <button
                            key={choice.label}
                            type="button"
                            onClick={() => setSelectedOptions((prev) => ({ ...prev, [group.name]: choice.label }))}
                            aria-pressed={isSelected}
                            className={`w-[86px] shrink-0 rounded-xl border overflow-hidden transition-all cursor-pointer text-left ${
                              isSelected
                                ? 'border-[#001020] ring-2 ring-[#111827]/10'
                                : 'border-[#E2E2DF] hover:border-[#D3D1CB]'
                            }`}
                          >
                            <span className="block w-full aspect-square bg-[#F6F6F4] overflow-hidden">
                              {choice.imageUrl ? (
                                <img
                                  src={choice.imageUrl}
                                  alt={choice.label}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="w-full h-full grid place-items-center text-[#D3D1CB]">
                                  <ImageIcon className="w-5 h-5" />
                                </span>
                              )}
                            </span>
                            <span
                              className={`flex items-center justify-between gap-1 px-1.5 py-1 text-[11px] leading-tight ${
                                isSelected ? 'bg-[#001020] text-white font-semibold' : 'bg-white text-[#71767B]'
                              }`}
                            >
                              <span className="truncate">{choice.label}</span>
                              {Boolean(choice.extraPrice && choice.extraPrice > 0) && (
                                <span className={`font-customer-amount shrink-0 ${isSelected ? 'text-[#dcbd7e]' : 'text-[#A8A6A1]'}`}>
                                  +¥{choice.extraPrice}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    /* 文字 / 图文胶囊 */
                    <div className="flex flex-wrap items-start gap-2">
                      {group.choices.map((choice) => {
                        const isSelected = selectedOptions[group.name] === choice.label;
                        return (
                          <button
                            key={choice.label}
                            type="button"
                            onClick={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [group.name]: choice.label,
                              }))
                            }
                            aria-pressed={isSelected}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? 'bg-[#001020] text-white border-[#001020] shadow-xs'
                                : 'bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4] hover:border-[#D3D1CB]'
                            }`}
                          >
                            {mode === 'both' && choice.imageUrl && (
                              <img
                                src={choice.imageUrl}
                                alt={choice.label}
                                loading="lazy"
                                decoding="async"
                                className={`h-5 w-5 rounded-md object-cover shrink-0 ${
                                  isSelected ? 'ring-1 ring-white/50' : 'ring-1 ring-[#E2E2DF]'
                                }`}
                              />
                            )}
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            <span>{choice.label}</span>
                            {Boolean(choice.extraPrice && choice.extraPrice > 0) && (
                              <span
                                className={`font-customer-amount text-[10px] font-bold ${
                                  isSelected ? 'text-[#dcbd7e]' : 'text-[#A8A6A1]'
                                }`}
                              >
                                +¥{choice.extraPrice}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                );
              })}

            {/* 【2026-11-09】出餐方式：商家开放时顾客可自选 */}
            {dish.preparationSelectable && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#111827]">出餐方式</span>
                  <span className="text-[11px] text-[#A8A6A1] font-normal">单选</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: '新鲜现制', hint: '现做锅气足' },
                    { label: '快速预制', hint: '出餐更快' }
                  ].map((opt) => {
                    const isSelected = selectedOptions['出餐方式'] === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setSelectedOptions((prev) => ({ ...prev, 出餐方式: opt.label }))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[#001020] text-white border-[#001020] shadow-xs'
                            : 'bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{opt.label}</span>
                        <span className={`text-[10px] ${isSelected ? 'text-white/70' : 'text-[#A8A6A1]'}`}>
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5. 辣度选项 (如独立存在于属性中) */}
            {dish.spicinessOptions && dish.spicinessOptions.length > 0 && !dish.optionGroups?.some(g => g.name.includes('辣')) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#111827]">辣度选择</span>
                  <span className="text-[11px] text-[#A8A6A1] font-normal">单选</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {dish.spicinessOptions.map((opt) => {
                    const isSelected = selectedOptions['辣度'] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setSelectedOptions((prev) => ({ ...prev, 辣度: opt }))
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[#001020] text-white border-[#001020] shadow-xs'
                            : 'bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. 风味选择 (如独立存在于属性中) */}
            {dish.flavorOptions && dish.flavorOptions.length > 0 && !dish.optionGroups?.some(g => g.name.includes('风味') || g.name.includes('口味')) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#111827]">风味定制</span>
                  <span className="text-[11px] text-[#A8A6A1] font-normal">单选</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {dish.flavorOptions.map((opt) => {
                    const isSelected = selectedOptions['口味'] === opt;
                    const optImg = dish.flavorOptionImages?.[opt];
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setSelectedOptions((prev) => ({ ...prev, 口味: opt }))
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[#001020] text-white border-[#001020] shadow-xs'
                            : 'bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF] hover:bg-[#F6F6F4]'
                        }`}
                      >
                        {/* 口味专属图（文字+图片；无图则纯文本展示） */}
                        {optImg && (
                          <img
                            src={optImg}
                            alt={opt}
                            loading="lazy"
                            decoding="async"
                            className={`h-5 w-5 rounded-md object-cover shrink-0 ${
                              isSelected ? 'ring-1 ring-white/50' : 'ring-1 ring-[#E2E2DF]'
                            }`}
                          />
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 7. 主厨快捷偏好备注 */}
            <div className="space-y-2 pt-1 border-t border-[#F6F6F4]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#111827]">特别偏好备注</span>
                <span className="text-[11px] text-[#A8A6A1] font-normal">可多选</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {remarkPresets.map((preset) => {
                  const isChecked = selectedRemarks.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => toggleRemark(preset)}
                      aria-pressed={isChecked}
                      className={`px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer flex items-center gap-1 border ${
                        isChecked
                          ? 'bg-[#001020] text-white border-[#001020] font-semibold shadow-xs'
                          : 'bg-[#F6F6F4] text-[#A8A6A1] border-[#E2E2DF] font-normal hover:bg-[#E2E2DF]/70 hover:text-[#8A9096]'
                      }`}
                    >
                      {remarkPresetImages?.[preset] && (
                        <img
                          src={remarkPresetImages[preset]}
                          alt={preset}
                          loading="lazy"
                          decoding="async"
                          className={`h-[18px] w-[18px] rounded object-cover shrink-0 ${
                            isChecked ? 'ring-1 ring-white/50' : 'ring-1 ring-[#D3D1CB]/70'
                          }`}
                        />
                      )}
                      {isChecked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      <span>{preset}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 超出配送范围提示条 */}
            {isOutOfRange && (
              <div className="p-3 rounded-xl bg-[#fdf6e3] border border-[#ecd9a8]/80 flex items-center justify-between gap-2 text-xs text-[#6b3900]">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#a85b00] shrink-0" />
                  <span>当前地址超出 {deliveryRadiusKm}km 外送范围</span>
                </div>
                {onSwitchToPickup && (
                  <button
                    type="button"
                    onClick={onSwitchToPickup}
                    className="px-2 py-1 rounded-lg bg-[#a85b00] text-white font-semibold text-[11px] hover:bg-[#8f4d00] transition cursor-pointer shrink-0"
                  >
                    切为自提
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 底部吸底操作栏：数量步进 + 总价 + 加入购物车 */}
          <div className="sticky bottom-0 bg-white/95 backdrop-blur-md border-t border-[#F6F6F4] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
            {/* 数量加减步进器 */}
            <div className="flex items-center border border-[#E2E2DF] rounded-xl p-0.5 bg-[#FCFCFB] shrink-0">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A5854] hover:bg-white active:bg-[#E2E2DF] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                title="减少数量"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-customer-mono w-8 text-center font-bold text-sm text-[#111827] tabular-nums select-none">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A5854] hover:bg-white active:bg-[#E2E2DF] transition-colors cursor-pointer"
                title="增加数量"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 合计总价与结算加购主按钮 */}
            <div className="flex items-center gap-3 flex-1 justify-end min-w-0">
              <div className="flex flex-col text-right shrink-0">
                <span className="text-[10px] text-[#A8A6A1] font-medium">合计金额</span>
                <span className="text-xl sm:text-2xl font-extrabold text-[#001020] font-amount tabular-nums">
                  ¥{(effectiveUnitPrice * quantity).toFixed(2)}
                </span>
              </div>

              <button
                id="add-to-cart-cta-btn"
                type="button"
                onClick={handleAddToCart}
                disabled={storeSoldOut}
                className={`flex-1 max-w-[170px] sm:max-w-[200px] h-11 text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                  storeSoldOut
                    ? 'bg-[#D3D1CB] cursor-not-allowed'
                    : 'bg-[#001020] hover:bg-black active:scale-95 cursor-pointer'
                }`}
              >
                {storeSoldOut ? (
                  <span>本店已售罄</span>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 text-[#dcbd7e]" />
                    <span>加入购物车</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 菜品专属二维码弹窗 (完整保留) */}
      <DishQrCodeModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        dish={dish}
        initialVariantId={selectedVariantId}
        initialQty={quantity}
      />
    </>
  );
};
