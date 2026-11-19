import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import {
  Radio,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Zap,
  Copy
} from 'lucide-react';
import { CartItem, DishItem, BoundTableInfo } from '../types';
import { DiningMode } from './DiningModeSelector';
import { UserRole } from './RoleSwitcherDropdown';
import {
  DeliverySettings,
  getDeliverySettings,
  calculateDeliveryThreshold,
  DELIVERY_SETTINGS_EVENT
} from '../utils/deliverySettings';
import { computeOrderTotals } from '../utils/orderTotals';
// 2026-11-10 性能手术：getChannelDiscount 已抽到 utils/channelDiscount。
import { getChannelDiscount } from '../utils/channelDiscount';
import { getCurrentBoundTable } from '../utils/tableStorage';
// 2026-11-12 首屏瘦身：TableBindModal 改为按需懒加载。
// 本组件属于首屏 shared-widgets chunk，静态 import 会把整个绑桌弹窗（含 INITIAL_TABLES、
// 等位队列逻辑）拖进首屏；改为 lazy + 仅打开时渲染后，弹窗变为独立 chunk。
const TableBindModal = lazy(() =>
  import('./table/TableBindModal').then((m) => ({ default: m.TableBindModal }))
);
import { useToast } from './ui/ToastContext';
import {
  PaymentChannelId,
  PaymentVoucher,
  MerchantPaymentSettings,
  DEFAULT_MERCHANT_PAYMENT_SETTINGS
} from '../types/payment';
import {
  validatePaymentChannel,
  getChannelHealthDiagnostics
} from '../utils/paymentSecurityEngine';
import { safeGetStorage } from '../utils/safeStorage';
import { matchDishImageUrl } from '../utils/dishImageMatcher';
import { PaymentConfirmCashierModal } from './payment/PaymentConfirmCashierModal';
import { ElectronicPaymentVoucherModal } from './payment/ElectronicPaymentVoucherModal';
import { CartHeaderSection } from './cart/CartHeaderSection';
import { CartDeliveryCard } from './cart/CartDeliveryCard';
import { CartItemListSection } from './cart/CartItemListSection';
import { CartServiceCard } from './cart/CartServiceCard';
import { CartMinOrderBanner } from './cart/CartMinOrderBanner';
import { CartPriceBreakdownCard } from './cart/CartPriceBreakdownCard';
import { CartBottomCheckoutBar } from './cart/CartBottomCheckoutBar';
import { CartNoteModal, CartCouponModal, CartClearConfirmModal } from './cart/CartModals';
import { getSavedAddresses } from '../utils/truckLocationEngine';
import { generateUniquePickupCode } from '../utils/pickupCodeEngine';

/**
 * ============================================================================
 * 餐车选购清单 · Industrial Precision Console 设计底座（画布内自持令牌）
 * ----------------------------------------------------------------------------
 * 来源：全新设计源码《Industrial Precision Console · 高密折叠收拢版》。
 *
 * 隔离承诺：
 *   · 本对象定义的 CSS 变量只挂在购物车画布根节点上，随 DOM 向下级联；
 *   · 不写入 src/index.css，不新增/修改任何全局 @theme 令牌；
 *   · 其余页面（首页/菜单/商家端…）完全不受影响。
 *
 * 令牌退役清单（购物车画布内一律不再引用）：
 *   shadow-card / shadow-sm  → 改结构化 hairline 边界（border-[var(--ipc-border)]）
 *   rounded-md / rounded-xl  → 改 rounded-[3px]（precision 微圆角）
 *   text-neutral-*           → 改 text-[var(--ipc-*)]
 *   bg-emerald-50 / amber-50 → 改 var(--ipc-green-bg) / var(--ipc-amber-bg)
 *   裸 hex（#e6e6e2 / #f7f7f5 / #121312 …）→ 改 var(--ipc-*)
 * ============================================================================
 */
const IPC_THEME = {
  /* 画布与表面 */
  '--ipc-bg': '#F4F4F2',
  '--ipc-surface': '#FFFFFF',
  '--ipc-dark': '#001020',
  /* 文本层级 */
  '--ipc-text': '#111827',
  '--ipc-muted': '#6B7280',
  '--ipc-faint': '#9CA3AF',
  /* 结构描边（hairline） */
  '--ipc-border': '#E2E2DF',
  '--ipc-border-strong': '#CCCCCC',
  /* 状态：成功 / 标签 */
  '--ipc-green': '#059669',
  '--ipc-green-bg': '#ECFDF5',
  '--ipc-green-border': '#A7F3D0',
  /* 状态：等待 / 告警 */
  '--ipc-amber': '#D97706',
  '--ipc-amber-bg': '#FFFBEB',
  '--ipc-amber-border': '#FDE68A',
  /* 状态：异常 / 删除 */
  '--ipc-red': '#DC2626',
  '--ipc-red-bg': '#FEF2F2',
  '--ipc-red-border': '#FECACA',
  /* 工业级微圆角（precision = 3px） */
  '--ipc-radius': '3px'
} as React.CSSProperties;

export interface CartPageViewProps {
  items: CartItem[];
  onUpdateQuantity: (cartItemId: string, newQty: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onProceedToCheckout: () => void;
  onCheckout?: (orderNotes: string, couponCode?: string, paymentMethod?: string) => void;
  onCompleteCheckout?: (
    orderNotes: string,
    coupon: string,
    paymentMethod: string,
    paymentVoucher?: PaymentVoucher,
    pickupCode?: string
  ) => string | void;
  onGoToMenu: () => void;
  onGoToTracking?: (orderId?: string) => void;
  deliveryAddress: string;
  onOpenAddress?: () => void;
  isVIPActive: boolean;
  diningMode: DiningMode;
  onDiningModeChange: (mode: DiningMode) => void;
  currentRole?: UserRole;
  onSelectRole?: (role: UserRole) => void;
  minDeliveryAmount?: number;
  deliverySettings?: DeliverySettings;
  dishes?: DishItem[];
  onAddToCart?: (dish: DishItem) => void;
  onGoToCategory?: (category: string, subCategory?: string) => void;
}

export const CartPageView: React.FC<CartPageViewProps> = ({
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onProceedToCheckout,
  onCheckout,
  onCompleteCheckout,
  onGoToMenu,
  onGoToTracking,
  deliveryAddress,
  onOpenAddress,
  isVIPActive,
  diningMode,
  onDiningModeChange,
  minDeliveryAmount: propMinDeliveryAmount,
  deliverySettings: propDeliverySettings,
  dishes = [],
  onAddToCart
}) => {
  const toast = useToast();

  // Internal preferences & interactive modal states
  const [orderNotes, setOrderNotes] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(isVIPActive ? 'UR-VIP5' : null);
  const [packagingPreference, setPackagingPreference] = useState<'eco' | 'standard'>('eco');
  const [selectedChannel, setSelectedChannel] = useState<PaymentChannelId>('wechat');

  // Modals state
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);

  // Table Binding state for Dine-in
  const [boundTable, setBoundTable] = useState<BoundTableInfo | null>(() => getCurrentBoundTable());
  const [isTableBindModalOpen, setIsTableBindModalOpen] = useState(false);

  // Cashier & Voucher Modal states
  const [isCashierOpen, setIsCashierOpen] = useState(false);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);
  const [completedVoucher, setCompletedVoucher] = useState<PaymentVoucher | null>(null);
  const [generatedOrderNo, setGeneratedOrderNo] = useState('');

  // Listen to table changes
  useEffect(() => {
    const handleBoundTableChanged = (e: Event) => {
      const customEvent = e as CustomEvent<BoundTableInfo | null>;
      setBoundTable(customEvent.detail ?? getCurrentBoundTable());
    };
    window.addEventListener('obsidian_bound_table_changed', handleBoundTableChanged);
    return () => window.removeEventListener('obsidian_bound_table_changed', handleBoundTableChanged);
  }, []);

  // Dynamic delivery threshold settings
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>(() => {
    return propDeliverySettings || getDeliverySettings();
  });

  useEffect(() => {
    const handleSettingsEvent = (e: Event) => {
      const customEvent = e as CustomEvent<DeliverySettings>;
      if (customEvent.detail) {
        setDeliverySettings(customEvent.detail);
      }
    };
    window.addEventListener(DELIVERY_SETTINGS_EVENT, handleSettingsEvent);
    return () => {
      window.removeEventListener(DELIVERY_SETTINGS_EVENT, handleSettingsEvent);
    };
  }, []);

  const effectiveSettings: DeliverySettings = {
    ...deliverySettings,
    minDeliveryAmount: propMinDeliveryAmount !== undefined ? propMinDeliveryAmount : deliverySettings.minDeliveryAmount
  };

  const subtotal = items.reduce((sum, item) => sum + item.calculatedPrice, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // 统一金额引擎：购物车页与结算页 / 落库共用同一套算价规则。
  // 渠道立减按当前所选支付渠道（默认微信）从配置算好传入；其余费用全部来自配置。
  const channelDiscount = getChannelDiscount(selectedChannel);
  const totals = computeOrderTotals({
    items,
    diningMode,
    couponCode: appliedCoupon,
    channelDiscount,
    isVIPActive,
    packagingCount: totalCount
  });
  const discount = totals.totalDiscount;
  const grandTotal = totals.payable;
  const effectiveDeliveryFee = totals.deliveryFee;

  // Delivery threshold calculation with strict post-discount deduction
  const thresholdCalc = calculateDeliveryThreshold(subtotal, totals.totalDiscount, diningMode, effectiveSettings);
  const {
    isEligible,
    amountNeeded,
    actualAmount,
    minDeliveryAmount,
    freeDeliveryThreshold
  } = thresholdCalc;

  // Retrieve matched address with details (name, phone, houseNumber, remarks)
  const matchedAddr = useMemo(() => {
    const list = getSavedAddresses();
    return list.find(a => 
      deliveryAddress.includes(a.title) || 
      a.title.includes(deliveryAddress) ||
      deliveryAddress.includes(a.detail)
    ) || list.find(a => a.isDefault) || list[0];
  }, [deliveryAddress]);

  // Quick add-on recommendations for quick cart upsell
  const upsellDishes = useMemo(() => {
    const cartDishIds = new Set(items.map((i) => i.dish.id));
    return dishes
      .filter((d) => !cartDishIds.has(d.id))
      .slice(0, 6);
  }, [dishes, items]);

  // Merchant payment settings
  const merchantSettings: MerchantPaymentSettings = useMemo(() => {
    return safeGetStorage<MerchantPaymentSettings>(
      'obsidian_merchant_payment_channels',
      DEFAULT_MERCHANT_PAYMENT_SETTINGS
    );
  }, []);

  // Real-time channel verification result
  const channelValidation = useMemo(() => {
    return validatePaymentChannel({
      channelId: selectedChannel,
      payAmount: grandTotal,
      subtotal,
      discountAmount: discount,
      deliveryFee: effectiveDeliveryFee,
      merchantSettings
    });
  }, [selectedChannel, grandTotal, subtotal, discount, effectiveDeliveryFee, merchantSettings]);

  // Copy cart summary
  const handleCopyCartSummary = () => {
    const listText = items
      .map((i, idx) => `${idx + 1}. ${i.dish.name} ×${i.quantity} (¥${i.calculatedPrice.toFixed(2)})`)
      .join('\n');
    const fullText = `【黑曜石流动餐车 01 号 · 选购清单】\n就餐方式: ${
      diningMode === 'delivery' ? '外卖专送' : diningMode === 'dine_in' ? '堂食现点' : '餐车自提'
    }\n${listText}\n实付总额: ¥${grandTotal.toFixed(2)}`;
    navigator.clipboard?.writeText(fullText);
    toast.success('清单已复制到剪贴板', '可直接发送给好友或拼单群');
  };

  // Direct confirmation payment cashier trigger
  const handleOpenCashierPayment = () => {
    if (items.length === 0) {
      toast.info('选购清单暂无餐品', '请先返回菜单挑选黑曜石现烤餐品');
      onGoToMenu();
      return;
    }

    if (diningMode === 'dine_in' && !boundTable) {
      toast.warning('请先绑定堂食桌台', '堂食下单需先关联桌号，以便餐车后厨精准传菜');
      setIsTableBindModalOpen(true);
      return;
    }

    if (diningMode === 'delivery' && !isEligible) {
      toast.error(
        '未达到外卖起送门槛',
        `外卖专送需实付满 ¥${minDeliveryAmount.toFixed(2)}，当前实付 ¥${actualAmount.toFixed(2)}，还差 ¥${amountNeeded.toFixed(2)} 起送`
      );
      return;
    }

    if (!channelValidation.valid) {
      toast.error('支付渠道校验未通过', channelValidation.message);
      if (channelValidation.recommendedFallbackChannel) {
        setSelectedChannel(channelValidation.recommendedFallbackChannel);
      }
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const modePrefix = diningMode === 'dine_in' ? 'UR-DIN' : diningMode === 'pickup' ? 'UR-PK' : 'UR';
    const tempOrderNo = `${modePrefix}-${randomSuffix}`;
    setGeneratedOrderNo(tempOrderNo);
    setIsCashierOpen(true);
  };

  // Navigation to full checkout page view
  const handleProceedToCheckout = () => {
    if (items.length === 0) {
      toast.info('选购单暂无餐品', '请先挑选餐品后结算');
      onGoToMenu();
      return;
    }

    if (diningMode === 'dine_in' && !boundTable) {
      toast.warning('请先绑定堂食桌台', '堂食下单需先关联桌号');
      setIsTableBindModalOpen(true);
      return;
    }

    if (diningMode === 'delivery' && !isEligible) {
      toast.error(
        '未达到外卖起送标准',
        `还差 ¥${amountNeeded.toFixed(2)} 即可起送，快去挑选招牌餐品吧！`
      );
      return;
    }

    if (onProceedToCheckout) {
      onProceedToCheckout();
    } else if (onCheckout) {
      onCheckout(orderNotes, appliedCoupon || '', selectedChannel);
    }
  };

  // Payment success callback
  const handleCashierPaymentSuccess = (voucher: PaymentVoucher, channel: PaymentChannelId) => {
    setCompletedVoucher(voucher);
    setSelectedChannel(channel);
    setIsCashierOpen(false);

    if (onCompleteCheckout) {
      // 2026-11-12：取餐核对码在收银台路径同样生成（与结算页同口径），防跑单兜底
      const existingCodes = ((): string[] => {
        try {
          const list = JSON.parse(localStorage.getItem('obsidian_truck_orders') || '[]');
          return Array.isArray(list) ? list.map((o: any) => o?.pickupCode).filter(Boolean) : [];
        } catch {
          return [];
        }
      })();
      const pickupCode = generateUniquePickupCode(existingCodes);
      const stampedVoucher = { ...voucher, offlineRecoveryCode: pickupCode };
      onCompleteCheckout(orderNotes, appliedCoupon || '', channel, stampedVoucher, pickupCode);
    } else if (onCheckout) {
      onCheckout(orderNotes, appliedCoupon || '', channel);
    }

    toast.success('支付成功 · 存证已生成', `凭证号: ${voucher.voucherNo}`);
    setIsVoucherOpen(true);
  };

  // 1. Empty Cart State
  if (items.length === 0) {
    return (
      <div
        style={IPC_THEME}
        className="w-full min-h-[80vh] flex items-center justify-center p-2 bg-[var(--ipc-bg)] text-[var(--ipc-text)] relative"
      >
        <button
          type="button"
          onClick={onGoToMenu}
          aria-label="返回"
          title="返回"
          id="cartBackBtnEmpty"
          className="absolute top-2 left-2 z-10 w-7 h-7 flex items-center justify-center rounded-[3px] border border-[var(--ipc-border-strong)] bg-[var(--ipc-surface)] text-[var(--ipc-muted)] hover:text-[var(--ipc-dark)] hover:border-[var(--ipc-dark)] transition cursor-pointer active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="w-full max-w-md bg-[var(--ipc-surface)] rounded-[3px] border border-[var(--ipc-border)] p-3 text-center space-y-3">
          <div className="w-16 h-16 rounded-[3px] bg-[var(--ipc-bg)] border border-[var(--ipc-border)] flex items-center justify-center mx-auto text-[var(--ipc-faint)]">
            <Radio className="w-8 h-8 text-[var(--ipc-muted)] animate-pulse" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-[var(--ipc-text)]">餐车选购清单暂无餐品</h3>
            <p className="text-xs text-[var(--ipc-muted)] leading-relaxed">
              黑曜石 01 号流动餐车距您 180 米，现烤炭火已热，快去选购心仪美味吧！
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onGoToMenu}
              className="w-full py-2.5 bg-[var(--ipc-dark)] hover:bg-black text-white font-bold text-xs rounded-[3px] transition cursor-pointer active:scale-98 inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>返回挑选餐品</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Full Brand New Cart View
  return (
    <div
      style={IPC_THEME}
      className="text-[var(--ipc-text)] min-h-full pb-[calc(var(--ur-bottom-nav-h,0px)+64px)] flex flex-col bg-[var(--ipc-bg)] font-sans"
    >
      {/* Viewport Container（宽度沿用旧令牌 max-w-5xl，仅替换设计系统） */}
      <main className="w-full max-w-5xl mx-auto min-h-full bg-[var(--ipc-bg)] flex flex-col relative overflow-x-hidden">
        {/* Top Header Section with Title, Count Badge, Clear Button & Fulfillment Mode Selector */}
        <CartHeaderSection
          itemCount={totalCount}
          diningMode={diningMode}
          onDiningModeChange={onDiningModeChange}
          onClearClick={() => setIsClearModalOpen(true)}
          onBack={() => onGoToMenu()}
          truckName="黑曜石 01 号车"
        />

        <div className="px-2 pt-2 pb-2 space-y-2 flex-1">
          {/* Delivery & Route Details Card */}
          <CartDeliveryCard
            diningMode={diningMode}
            deliveryAddress={deliveryAddress}
            onOpenAddress={onOpenAddress}
            isVIPActive={isVIPActive}
            boundTable={boundTable}
            onOpenTableBindModal={() => setIsTableBindModalOpen(true)}
            truckName="黑曜石 01 号餐车"
            truckLocation="静安大悦城北座 1F 中庭"
            distanceDesc="直距 420m"
            recipientName={matchedAddr?.receiverName || '张先生'}
            recipientPhone={matchedAddr?.receiverPhone || '138****8821'}
            houseNumber={matchedAddr?.houseNumber}
            remarks={matchedAddr?.remarks}
          />

          {/* Ordered Dish List with Rich/Compact View Switcher, Modifiers, and Stepper Controls */}
          <CartItemListSection
            items={items}
            onUpdateQuantity={onUpdateQuantity}
            onRemoveItem={onRemoveItem}
            diningMode={diningMode}
            currentTable={boundTable?.code || 'A1'}
          />

          {/* Service Preference Card: Voucher & Discount, Eco Packaging, and Chef Notes */}
          <CartServiceCard
            appliedCoupon={appliedCoupon}
            discountAmount={discount}
            onOpenCouponModal={() => setIsCouponModalOpen(true)}
            packagingPreference={packagingPreference}
            onPackagingChange={(pref) => {
              setPackagingPreference(pref);
              toast.success(
                pref === 'eco' ? '已选择甘蔗降解环保盒' : '已选择标准保温铝箔袋',
                pref === 'eco' ? '本次点单减少碳排放 25g' : '锁温 30 分钟'
              );
            }}
            orderNotes={orderNotes}
            onOpenNotesModal={() => setIsNoteModalOpen(true)}
          />

          {/* Minimum Order Threshold Status Banner */}
          <CartMinOrderBanner
            diningMode={diningMode}
            isEligible={isEligible}
            minDeliveryAmount={minDeliveryAmount}
            discountAmount={discount}
            netFood={actualAmount}
            amountNeeded={amountNeeded}
            onGoToMenu={onGoToMenu}
          />

          {/* Collapsible Price Breakdown Card */}
          <CartPriceBreakdownCard
            subtotal={subtotal}
            deliveryFee={effectiveDeliveryFee}
            discount={discount}
            netFood={actualAmount}
            diningMode={diningMode}
            appliedCoupon={appliedCoupon}
            freeDeliveryThreshold={freeDeliveryThreshold}
            activityDiscount={totals.activityDiscount}
            activityLabel={totals.activityLabel}
            couponDiscount={totals.couponDiscount}
            paymentDiscount={totals.paymentDiscount}
            paymentLabel={totals.paymentLabel}
            vipDiscount={totals.vipDiscount}
          />

          {/* Quick Upsell Add-ons Rail */}
          {upsellDishes.length > 0 && (
            <section className="bg-[var(--ipc-surface)] p-2.5 border border-[var(--ipc-border)] rounded-[3px] space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs text-[var(--ipc-text)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--ipc-amber)]" />
                  <span>加份招牌 · 凑单神器</span>
                </div>
                <span className="text-[10px] text-[var(--ipc-faint)]">
                  {!isEligible && diningMode === 'delivery'
                    ? `差 ¥${amountNeeded.toFixed(2)} 起送`
                    : '先锋食客最爱搭档'}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {upsellDishes.map((dish) => {
                  const imgUrl = matchDishImageUrl(dish);
                  return (
                    <div
                      key={`upsell-${dish.id}`}
                      className="w-32 shrink-0 bg-[var(--ipc-bg)] border border-[var(--ipc-border)] rounded-[3px] p-2 flex flex-col justify-between space-y-2 hover:border-[var(--ipc-border-strong)] transition-colors"
                    >
                      <div className="w-full h-16 bg-[var(--ipc-bg)] border border-[var(--ipc-border)] overflow-hidden relative rounded-[3px]">
                        <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                          src={imgUrl}
                          alt={dish.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="min-w-0">
                        <h5 className="font-bold text-[var(--ipc-text)] truncate text-[11px]">{dish.name}</h5>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-[var(--ipc-border)]">
                        <span className="tabular-nums font-bold text-[var(--ipc-text)] text-xs">
                          ¥{dish.price.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onAddToCart?.(dish);
                            toast.success(`已添加【${dish.name}】至清单`);
                          }}
                          className="px-2 py-1 bg-[var(--ipc-dark)] hover:bg-black text-white rounded-[3px] text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          + 加入
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Bottom Security / Sync Assurance Strip */}
          <div className="flex items-center justify-between px-1 pt-1 text-[10.5px] text-[var(--ipc-faint)]">
            <button
              type="button"
              onClick={handleCopyCartSummary}
              className="inline-flex items-center gap-1.5 hover:text-[var(--ipc-text)] cursor-pointer transition-colors"
            >
              <Copy className="w-3 h-3" />
              <span>复制清单</span>
            </button>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--ipc-green)]" />
              <span>全链路加密校验 · 4G云音箱实时联通</span>
            </div>
          </div>
        </div>

        {/* Floating Bottom Checkout Bar */}
        <CartBottomCheckoutBar
          grandTotal={grandTotal}
          itemCount={totalCount}
          isEligible={isEligible || diningMode !== 'delivery'}
          onProceedToCheckout={handleProceedToCheckout}
          onOpenCashierPayment={handleOpenCashierPayment}
        />
      </main>

      {/* Note Editing Modal */}
      <CartNoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        currentNote={orderNotes}
        onSaveNote={(note) => {
          setOrderNotes(note);
          toast.success('制作备注已保存');
        }}
      />

      {/* Coupon Choosing Modal */}
      <CartCouponModal
        isOpen={isCouponModalOpen}
        onClose={() => setIsCouponModalOpen(false)}
        appliedCoupon={appliedCoupon}
        onApplyCoupon={(code) => {
          setAppliedCoupon(code);
          if (code) {
            toast.success(`优惠券 [${code}] 已生效`);
          } else {
            toast.info('已取消使用优惠券');
          }
        }}
      />

      {/* Clear Cart Confirmation Modal */}
      <CartClearConfirmModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        onConfirmClear={() => {
          onClearCart();
          toast.info('选购清单已清空');
        }}
      />

      {/* Table Bind Modal for Dine-in（懒加载：仅在打开时拉取独立 chunk） */}
      {isTableBindModalOpen && (
        <Suspense fallback={null}>
          <TableBindModal
            isOpen={isTableBindModalOpen}
            onClose={() => setIsTableBindModalOpen(false)}
            currentBoundTable={boundTable}
            onConfirmBind={(table) => {
              setBoundTable(table);
              setIsTableBindModalOpen(false);
              toast.success('桌台绑定成功', `已关联【${table.code} 号桌】，后厨将直传该桌`);
            }}
          />
        </Suspense>
      )}

      {/* Payment Confirmation Cashier Modal (安全收银台直通闭环) */}
      <PaymentConfirmCashierModal
        isOpen={isCashierOpen}
        onClose={() => setIsCashierOpen(false)}
        orderNo={generatedOrderNo}
        items={items}
        subtotal={subtotal}
        discountAmount={discount}
        deliveryFee={effectiveDeliveryFee}
        finalAmount={grandTotal}
        diningMode={diningMode}
        deliveryAddress={deliveryAddress}
        tableCode={boundTable?.code}
        initialChannel={selectedChannel}
        onPaymentSuccess={handleCashierPaymentSuccess}
        onViewVoucherRequest={(voucher) => {
          setCompletedVoucher(voucher);
          setIsCashierOpen(false);
          setIsVoucherOpen(true);
        }}
      />

      {/* Electronic Payment Voucher Modal (官方电子支付凭证) */}
      <ElectronicPaymentVoucherModal
        isOpen={isVoucherOpen}
        onClose={() => setIsVoucherOpen(false)}
        voucher={completedVoucher}
        onGoToOrderTracking={() => {
          setIsVoucherOpen(false);
          if (onGoToTracking) {
            onGoToTracking(completedVoucher?.orderNo);
          }
        }}
      />
    </div>
  );
};
