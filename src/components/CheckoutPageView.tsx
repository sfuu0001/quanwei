import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  ShoppingBag,
  MapPin,
  Clock,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  ChevronDown,
  Check,
  Edit2,
  Lock,
  Tag,
  Gift,
  CheckCircle2,
  X,
  Sparkles,
  Zap,
  Radio,
  FileText,
  QrCode,
  Smartphone,
  CreditCard,
  Building,
  RefreshCw,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CartItem, BoundTableInfo } from '../types';
import { DiningMode } from './DiningModeSelector';
import { useTableSessionUi } from './table/useTableSessionUi';

// 2026-11-12 首屏瘦身：TableBindModal 改为按需懒加载（结算页与购物车共用，避免重复打包进首屏）。
const TableBindModal = lazy(() =>
  import('./table/TableBindModal').then((m) => ({ default: m.TableBindModal }))
);
import { AddressSelectorModal } from './AddressSelectorModal';
import { getCurrentBoundTable } from '../utils/tableStorage';
import { computeOrderTotals } from '../utils/orderTotals';
import { getDeliverySettings } from '../utils/deliverySettings';
import { useToast } from './ui/ToastContext';
import { PaymentChannelId, PaymentVoucher } from '../types/payment';
// 2026-11-10 性能手术：渠道立减单源已抽到 utils/channelDiscount，避免结算页被 getChannelDiscount 的调用方钉死在首屏。
import { CHANNEL_DISCOUNTS } from '../utils/channelDiscount';
import { ElectronicPaymentVoucherModal } from './payment/ElectronicPaymentVoucherModal';
import { matchDishImageUrl } from '../utils/dishImageMatcher';
import { userJourneyTracker } from '../utils/userJourneyTracker';
import { CouponItem, UserCouponRecord } from '../types/coupon';
import {
  getAvailableUserCoupons,
  getMerchantCoupons,
  getUserCouponRecords,
  saveUserCouponRecords,
  pickBestAvailableCoupon,
  resolveCouponByCode
} from '../utils/couponEngine';
import {
  createPaymentVoucher,
  broadcastPaymentVoiceReceipt
} from '../utils/paymentSecurityEngine';
import { getActiveTruckConfig } from '../utils/truckLocationEngine';
import { getStoredPaymentRules, PaymentDiscountRule } from '../utils/promotionEngine';
// 取餐核对码生成（4 位随机码、当日去重）。具体实现由另一 agent 在 pickupCodeEngine 中落地。
import { generateUniquePickupCode } from '../utils/pickupCodeEngine';

export interface CheckoutPageViewProps {
  items: CartItem[];
  deliveryAddress: string;
  onChangeAddress: (newAddress: string) => void;
  onOpenAddressModal?: () => void;
  diningMode: DiningMode;
  onDiningModeChange: (mode: DiningMode) => void;
  isVIPActive: boolean;
  onBackToMenu: () => void;
  onUpdateCartQuantity: (cartItemId: string, newQty: number) => void;
  onRemoveCartItem: (cartItemId: string) => void;
  onCompleteCheckout: (
    remark: string,
    couponCode: string | null,
    paymentMethod: string,
    paymentVoucher: PaymentVoucher | undefined,
    pickupCode?: string
  ) => void;
  onGoToTracking: (orderId?: string) => void;
  onGoToOrders: () => void;
}

// 支付方式选项定义
export type PaymentMethodKey = 'wechat' | 'alipay' | 'unionpay' | 'ecny' | 'corp';

interface PaymentChannelOption {
  key: PaymentMethodKey;
  channelId: PaymentChannelId;
  name: string;
  badge: string;
  desc: string;
  discount: number;
  iconBg: string;
  iconColor: string;
  // 该渠道当前是否可用于线上收款：规则停用 → false；无规则回退常量 → true
  payable?: boolean;
}

// 支付渠道静态信息（名称 / 图标 / 描述等不变）。立减金额与 badge 改为运行时读商家「营销中心」配置：
//   · 规则存在且启用 → 取 rule.discountValue；
//   · 规则被商家停用 → 立减记 0 且 badge 标「商家已停用」（不再显示「立减」）；
//   · 无对应规则（如数字人民币 dcep）→ 回退 CHANNEL_DISCOUNTS[channelId] ?? 0，保持原展示。
const PAYMENT_OPTION_BASE: Array<
  Omit<PaymentChannelOption, 'discount' | 'badge'> & { defaultBadge: string }
> = [
  { key: 'wechat', channelId: 'wechat', name: '微信支付', defaultBadge: '推荐 · 首单立减', desc: '官方安全直连 · 支持指纹 / 面容免密', iconBg: '#07c160', iconColor: '#ffffff' },
  { key: 'alipay', channelId: 'alipay', name: '支付宝', defaultBadge: '芝麻免密 · 花呗分期', desc: '蚂蚁保驾护航 · 快捷转账与红包直抵', iconBg: '#1677ff', iconColor: '#ffffff' },
  { key: 'unionpay', channelId: 'card', name: '银联 / 云闪付 · Apple Pay', defaultBadge: 'NFC 碰一碰', desc: '招商银行储蓄卡(9201) · 笔笔立减随机返', iconBg: '#d92d20', iconColor: '#ffffff' },
  { key: 'ecny', channelId: 'dcep', name: '数字人民币 (e-CNY)', defaultBadge: '央行0费率 · 双离线', desc: '国家法定数字货币 · 硬钱包智能合约收兑', iconBg: '#a01616', iconColor: '#ffffff' },
  { key: 'corp', channelId: 'enterprise', name: '大悦城企业餐补直扣', defaultBadge: '白名单免密', desc: '企业授信额度结存：¥348.50 · 每月自动报销', iconBg: '#1a1a17', iconColor: '#ffffff' }
];

// 2026-11-10 性能手术：getChannelDiscount 已迁移到 utils/channelDiscount（抽离后结算页可被懒加载）。
// 此处保留 re-export 以兼容任何潜在外部引用，行为完全等价。
export { getChannelDiscount } from '../utils/channelDiscount';

// 读取 localStorage 中既有订单的全部非空取餐核对码，供 generateUniquePickupCode 当日去重。
const readExistingPickupCodes = (): string[] => {
  try {
    const raw = localStorage.getItem('obsidian_truck_orders');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((o) => (o && typeof o.pickupCode === 'string' ? o.pickupCode : ''))
      .filter((c) => c && c.trim().length > 0);
  } catch {
    return [];
  }
};

export const CheckoutPageView: React.FC<CheckoutPageViewProps> = ({
  items,
  deliveryAddress,
  onChangeAddress,
  onOpenAddressModal,
  diningMode,
  onDiningModeChange,
  isVIPActive,
  onBackToMenu,
  onUpdateCartQuantity,
  onRemoveCartItem,
  onCompleteCheckout,
  onGoToTracking,
  onGoToOrders
}) => {
  const toast = useToast();

  // 当前主阶段：Stage 1 确认明细 <-> Stage 2 安全收兑
  const [activeStage, setActiveStage] = useState<1 | 2>(1);

  // 选中的支付方式（默认微信支付）
  const [selectedMethodKey, setSelectedMethodKey] = useState<PaymentMethodKey>('wechat');
  const [isMethodDropdownOpen, setIsMethodDropdownOpen] = useState(false);

  // 备注与忌口偏好
  const [remarkInput, setRemarkInput] = useState('');
  const [isRemarkOpen, setIsRemarkOpen] = useState(false);
  const [quickTags, setQuickTags] = useState<string[]>([]);

  // 优惠券状态
  const [couponCode, setCouponCode] = useState<string>('');
  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [customCouponInput, setCustomCouponInput] = useState('');

  // 堂食绑定桌台状态
  const [boundTable, setBoundTable] = useState<BoundTableInfo | null>(() => getCurrentBoundTable());
  const [isTableBindModalOpen, setIsTableBindModalOpen] = useState(false);
  // T3 会话状态（单例）：开台会话存在时优先展示会话信息，绑定验证统一由 TableBindModal 承担
  const tableSession = useTableSessionUi();

  // 地址选择器弹窗
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  // 二维码倒计时（Stage 2）
  const [qrCountdown, setQrCountdown] = useState(60);

  // 支付完成与凭据状态
  const [isPaidSuccess, setIsPaidSuccess] = useState(false);
  // 支付金额快照：下单后购物车被清空，实时 totals 会归零，弹窗必须用快照值
  const [paidAmountSnapshot, setPaidAmountSnapshot] = useState(0);
  const [createdOrderNo, setCreatedOrderNo] = useState('');
  const [completedVoucher, setCompletedVoucher] = useState<PaymentVoucher | null>(null);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [isPayingNow, setIsPayingNow] = useState(false);
  // 是否走线下到店支付分支（offlineOnly 时下单，不创建线上凭据）
  const [isOfflineOrder, setIsOfflineOrder] = useState(false);
  // 取餐核对码快照：支付/下单成功弹窗展示，并写入存证防跑单
  const [pickupCodeSnapshot, setPickupCodeSnapshot] = useState('');

  // 监听桌台绑定变化
  useEffect(() => {
    const handleBoundTableChanged = (e: Event) => {
      const customEvent = e as CustomEvent<BoundTableInfo | null>;
      setBoundTable(customEvent.detail ?? getCurrentBoundTable());
    };
    window.addEventListener('obsidian_bound_table_changed', handleBoundTableChanged);
    return () => window.removeEventListener('obsidian_bound_table_changed', handleBoundTableChanged);
  }, []);

  // Stage 2 二维码倒计时刷新
  useEffect(() => {
    if (activeStage !== 2) return;
    const timer = setInterval(() => {
      setQrCountdown((prev) => {
        if (prev <= 1) {
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeStage]);

  // 费用计算引擎
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.calculatedPrice, 0), [items]);
  const totalQuantity = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  // 支付渠道选项（立减金额与 badge 读商家「营销中心」配置，单一可信来源）
  const paymentOptions = useMemo<PaymentChannelOption[]>(() => {
    const rules = getStoredPaymentRules();
    const ruleById = new Map<string, PaymentDiscountRule>(rules.map((r) => [r.id, r]));
    // 2026-11-12 语义：商家只要配置过任一支付规则，就视为「渠道以规则为准」——
    // 未配置规则的渠道（如 dcep）视为未开通线上收款；完全未配置（出厂态）才回退默认常量。
    const anyRuleConfigured = rules.length > 0;
    return PAYMENT_OPTION_BASE.map((base) => {
      const rule = ruleById.get(base.channelId);
      if (rule && rule.enabled) {
        // 规则存在且启用 → 渠道可线上收款
        return { ...base, discount: rule.discountValue, badge: base.defaultBadge, payable: true };
      }
      if (rule && !rule.enabled) {
        // 规则被商家停用 → 立减记 0、标「商家已停用」、且不可线上收款
        return { ...base, discount: 0, badge: '商家已停用', payable: false };
      }
      if (anyRuleConfigured) {
        // 商家已接管渠道配置，但本渠道未开通 → 不可线上收款
        return { ...base, discount: 0, badge: '未开通', payable: false };
      }
      // 完全无规则（出厂态）→ 回退 CHANNEL_DISCOUNTS 常量，渠道默认可用
      return { ...base, discount: CHANNEL_DISCOUNTS[base.channelId] ?? 0, badge: base.defaultBadge, payable: true };
    });
  }, []);

  // 渠道可用性判定：所有「可线上收款」渠道均被停用 → 本期只能线下到店支付
  const payableChannels = paymentOptions.filter((o) => o.payable !== false);
  const offlineOnly = payableChannels.length === 0;

  // 当前选中的支付方式（默认微信支付）
  const currentMethod = useMemo(
    () => paymentOptions.find((p) => p.key === selectedMethodKey) || paymentOptions[0],
    [selectedMethodKey, paymentOptions]
  );

  // 统一金额引擎：包装费 / 配送费 / 券 / 渠道立减 / VIP 立减 / 实付 一次性算清。
  // 购物车页与落库调用同一 computeOrderTotals，保证三处数字严格一致。
  const totals = useMemo(
    () =>
      computeOrderTotals({
        /* 【P3-c】带 dishId 供指定菜品券同源解析 */
        items: items.map((i) => ({ calculatedPrice: i.calculatedPrice, quantity: i.quantity, dishId: i.dish?.id })),
        diningMode,
        couponCode,
        paymentMethod: currentMethod.channelId,
        isVIPActive,
        packagingCount: totalQuantity
      }),
    [items, diningMode, couponCode, currentMethod, isVIPActive, totalQuantity]
  );

  // 免配送门槛（读商家配送配置，不再写死 80）
  const freeDeliveryThreshold = getDeliverySettings().freeDeliveryThreshold;

  // 向下兼容的显示变量（保持 JSX 中既有引用名不变）
  const packagingFee = totals.packagingFee;
  const activeDeliveryFee = totals.deliveryFee;
  const effectiveCouponDiscount = totals.couponDiscount;
  const vipDiscount = totals.vipDiscount;
  const totalDiscount = totals.totalDiscount;
  const finalAmount = totals.payable;
  // 展示用金额：支付成功后购物车被清空，底部条继续显示本次真实支付额（快照），避免出现 ¥0.00
  const displayPayable = isPaidSuccess ? paidAmountSnapshot : finalAmount;

  // 优惠券匹配（仅用于 UI 提示：券是否可用 / 券标题等；金额以 totals 为准）
  const itemCategoryList = useMemo(() => items.map((i) => i.dish?.category as string), [items]);
  const couponEligibility = useMemo(() => {
    if (!couponCode || totalQuantity === 0) return null;
    return resolveCouponByCode(couponCode, {
      subtotal,
      deliveryFee: activeDeliveryFee,
      diningMode: diningMode as any,
      itemCategories: itemCategoryList,
      /* 【P3-c】指定菜品券命中判定 */
      dishIds: items.map((i) => i.dish?.id).filter((id): id is string => !!id),
      dishLines: items.map((i) => ({ dishId: i.dish?.id || '', price: i.calculatedPrice }))
    });
  }, [couponCode, subtotal, activeDeliveryFee, diningMode, totalQuantity, itemCategoryList]);

  // 自动推荐最优优惠券
  useEffect(() => {
    if (totalQuantity === 0) return;
    const best = pickBestAvailableCoupon({
      subtotal,
      deliveryFee: activeDeliveryFee,
      diningMode: diningMode as any,
      itemCategories: itemCategoryList,
      /* 【P3-c】指定菜品券命中判定 */
      dishIds: items.map((i) => i.dish?.id).filter((id): id is string => !!id),
      dishLines: items.map((i) => ({ dishId: i.dish?.id || '', price: i.calculatedPrice }))
    });
    if (best) {
      setCouponCode(best.coupon.code);
    }
  }, [subtotal, totalQuantity, activeDeliveryFee, diningMode, itemCategoryList]);

  // 履约模式切换
  const handleFulfillmentSelect = (mode: DiningMode) => {
    onDiningModeChange(mode);
    if (mode === 'dine_in' && !boundTable) {
      setIsTableBindModalOpen(true);
    }
    const label = mode === 'delivery' ? '外卖配送' : mode === 'pickup' ? '到车自提' : '堂食餐位';
    toast.info(`已切换履约方式为：${label}`);
  };

  // 快捷备注切换
  const handleToggleTag = (tag: string) => {
    setQuickTags((prev) => {
      const next = prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag];
      return next;
    });
  };

  // 组合备注文本
  const finalRemarkText = useMemo(() => {
    const parts: string[] = [];
    if (quickTags.length > 0) parts.push(quickTags.join('、'));
    if (remarkInput.trim()) parts.push(remarkInput.trim());
    return parts.join('；') || '无特殊偏好要求';
  }, [quickTags, remarkInput]);

  // 提交支付
  const handleExecutePayment = () => {
    if (isPayingNow) return;
    setIsPayingNow(true);

    // 2026-11-12 修复：下单成功后主应用会清空购物车，totals.payable 随即变 0，
    // 导致「支付成功」弹窗显示「实付 ¥0.00」。此处先快照本次真实支付金额。
    const amountSnapshot = finalAmount;
    setPaidAmountSnapshot(amountSnapshot);

    // 取餐核对码：支付成功弹窗展示，并写入存证防止跑单（当日去重）
    const pickupCode = generateUniquePickupCode(readExistingPickupCodes());
    setPickupCodeSnapshot(pickupCode);
    setIsOfflineOrder(false);

    const generatedOrderNo = `ORD-${Date.now().toString().slice(-5)}`;
    const itemsSnapshot = items.map((i) => ({
      name: i.dish.name,
      quantity: i.quantity,
      price: i.calculatedPrice / i.quantity
    }));

    // 生成安全电子存证凭据
    const voucher = createPaymentVoucher({
      orderNo: generatedOrderNo,
      channelId: currentMethod.channelId,
      paidAmount: amountSnapshot,
      originalAmount: subtotal + packagingFee + activeDeliveryFee,
      discountAmount: totalDiscount,
      diningMode,
      itemsSnapshot
    });
    // 将取餐核对码并入存证（覆盖引擎默认保全码，便于店员报码核销）
    const voucherWithCode: PaymentVoucher = { ...voucher, offlineRecoveryCode: pickupCode };

    setTimeout(() => {
      try {
        setIsPayingNow(false);
        setCompletedVoucher(voucherWithCode);
        setCreatedOrderNo(generatedOrderNo);
        setIsPaidSuccess(true);

        // 车载 4G 云音箱播报语音仿真
        broadcastPaymentVoiceReceipt(currentMethod.channelId, amountSnapshot);

        // 调用主应用下单流水（追加第 5 参取餐核对码）
        onCompleteCheckout(
          finalRemarkText,
          couponCode || null,
          currentMethod.channelId,
          voucherWithCode,
          pickupCode
        );

        toast.success('支付成功 · 存证已入库', `凭据号: ${voucherWithCode.voucherNo} · 主厨已接收订单`);
      } catch (err) {
        // 失败兜底：提示用户可改走线下到店支付分支（本期线下分支仅由 offlineOnly 触发）
        setIsPayingNow(false);
        toast.error('支付未成功，请重试', '若线上收款异常，可选择到店支付方式下单');
      }
    }, 600);
  };

  // 线下到店支付下单：复用支付骨架但不创建（伪造）线上支付凭据
  const handleOfflineOrder = () => {
    if (isPayingNow) return;
    setIsPayingNow(true);

    const amountSnapshot = finalAmount;
    setPaidAmountSnapshot(amountSnapshot);

    // 取餐核对码：线下单同样生成，供到店报码核对
    const pickupCode = generateUniquePickupCode(readExistingPickupCodes());
    setPickupCodeSnapshot(pickupCode);
    setIsOfflineOrder(true);

    const generatedOrderNo = `ORD-${Date.now().toString().slice(-5)}`;

    setTimeout(() => {
      try {
        setIsPayingNow(false);
        setCreatedOrderNo(generatedOrderNo);
        setIsPaidSuccess(true);
        // 不创建 PaymentVoucher —— 不造假凭据，餐费到店由商家核对收取

        // 调用主应用下单流水（paymentMethod='cash'，voucher 传 undefined，追加取餐核对码）
        onCompleteCheckout(finalRemarkText, couponCode || null, 'cash', undefined, pickupCode);

        toast.success('下单成功 · 待商家核对收款', `取餐核对码 ${pickupCode} · 餐费到店由商家核对收取`);
      } catch (err) {
        setIsPayingNow(false);
        toast.error('下单未成功，请重试', '若系统异常，可稍后到店由商家协助下单');
      }
    }, 600);
  };

  // 购物车为空视图
  if (items.length === 0 && !isPaidSuccess) {
    return (
      <div className="w-full h-full bg-[#fcfcfb] flex items-center justify-center p-4">
        <div className="max-w-[430px] w-full bg-white border border-[#e2e2dc] rounded-[5px] p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-[5px] bg-[#f7f7f5] border border-[#e2e2dc] flex items-center justify-center mx-auto text-[#71767b]">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#1a1a17]">选购清单暂无餐品</h3>
            <p className="text-xs text-[#71767b] leading-relaxed">
              黑曜石 01 号移动餐车已就绪，快去菜单挑选炭火现制招牌美味吧！
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="w-full py-2.5 bg-[#1a1a17] hover:bg-black text-white text-xs font-semibold rounded-[5px] transition shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回挑选餐品</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-[#fcfcfb] relative overflow-hidden select-none">
      {/* ========================================================
          TOP STATUS & GLOBAL NAVIGATION
         ======================================================== */}
      <header className="shrink-0 z-30 bg-[#fcfcfb]/95 backdrop-blur-md px-4 pt-3 pb-0 border-b border-[#e2e2dc]">
          {/* 系统状态条 */}
          <div className="flex justify-between items-center text-[10px] text-[#71767b] tabular-nums pb-2">
            <span>09:41</span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[#2b593f] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f] animate-pulse" />
                专线连接
              </span>
              <span>5G · 100%</span>
            </div>
          </div>

          {/* 导航栏 */}
          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-2.5" style={{ height: '27.7778px' }}>
              <button
                type="button"
                id="globalBackBtn"
                onClick={() => {
                  if (activeStage === 2) {
                    setActiveStage(1);
                  } else {
                    onBackToMenu();
                  }
                }}
                className="w-8 h-8 rounded-[5px] bg-white border border-[#e2e2dc] flex items-center justify-center text-[#1a1a17] hover:bg-[#f7f7f5] active:scale-95 transition shadow-2xs cursor-pointer"
                title="返回"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-base font-black tracking-tight text-[#1a1a17]">
                  {activeStage === 1 ? '订单结算' : '安全收兑'}
                </h1>
                <p className="text-[10.5px] text-[#71767b]">
                  {activeStage === 1
                    ? '黑曜石流动餐车 · 极速专线'
                    : `${currentMethod.name} · 官方安全收单`}
                </p>
              </div>
            </div>

            {/* 加密保障徽章 */}
            <div className="flex items-center gap-1 bg-[#eafaf1] text-[#2b593f] border border-[#bbf0d4] px-2 py-0.5 rounded-[5px] text-[10px] font-medium shadow-2xs">
              <ShieldCheck className="w-3 h-3 text-[#2b593f]" />
              <span>加密保障</span>
            </div>
          </div>

          {/* ========================================================
              【1号区域步骤导航重构】：左对齐双步骤 Tab
             ======================================================== */}
          <nav className="flex justify-start gap-8 mt-1 border-t border-[#f0f0eb] pt-2 text-xs font-medium">
            <button
              type="button"
              id="stepTab1"
              onClick={() => setActiveStage(1)}
              className={`pb-2 border-b-2 transition cursor-pointer ${
                activeStage === 1
                  ? 'border-[#1a1a17] font-bold text-[#1a1a17]'
                  : 'border-transparent text-[#71767b] hover:text-[#1a1a17]'
              }`}
            >
              1. 确认明细
            </button>
            <button
              type="button"
              id="stepTab2"
              onClick={() => setActiveStage(2)}
              className={`pb-2 border-b-2 transition cursor-pointer ${
                activeStage === 2
                  ? 'border-[#1a1a17] font-bold text-[#1a1a17]'
                  : 'border-transparent text-[#71767b] hover:text-[#1a1a17]'
              }`}
            >
              2. 安全收兑
            </button>
          </nav>
        </header>

        {/* ========================================================
            SCROLLABLE CONTENT AREA
           ======================================================== */}
        <main className="flex-1 overflow-y-auto px-4 py-3 space-y-3 pb-6 overscroll-contain">
          {/* ====================================================
              STAGE 1: 确认明细
             ==================================================== */}
          {activeStage === 1 && (
            <div id="stage1-container" className="space-y-3">
              {/* ====================================================
                  【2号区域模式切换重构】：靠左对齐 Tab 模式选择
                 ==================================================== */}
              <div className="flex justify-start gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleFulfillmentSelect('delivery')}
                  className={`px-3.5 py-1.5 rounded-[5px] transition cursor-pointer ${
                    diningMode === 'delivery'
                      ? 'bg-[#1a1a17] text-white shadow-xs'
                      : 'bg-white text-[#71767b] border border-[#e2e2dc] hover:text-[#1a1a17]'
                  }`}
                >
                  外卖配送
                </button>
                <button
                  type="button"
                  onClick={() => handleFulfillmentSelect('pickup')}
                  className={`px-3.5 py-1.5 rounded-[5px] transition cursor-pointer ${
                    diningMode === 'pickup'
                      ? 'bg-[#1a1a17] text-white shadow-xs'
                      : 'bg-white text-[#71767b] border border-[#e2e2dc] hover:text-[#1a1a17]'
                  }`}
                >
                  到车自提
                </button>
                <button
                  type="button"
                  onClick={() => handleFulfillmentSelect('dine_in')}
                  className={`px-3.5 py-1.5 rounded-[5px] transition cursor-pointer ${
                    diningMode === 'dine_in'
                      ? 'bg-[#1a1a17] text-white shadow-xs'
                      : 'bg-white text-[#71767b] border border-[#e2e2dc] hover:text-[#1a1a17]'
                  }`}
                >
                  堂食餐位
                </button>
              </div>

              {/* 履约方式卡片 */}
              <div className="bg-white rounded-[5px] p-3 border border-[#e2e2dc] shadow-xs space-y-2">
                {diningMode === 'delivery' ? (
                  <>
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="bg-[#1a1a17] text-white text-[9.5px] px-1.5 py-0.5 rounded-[5px] font-medium">
                            公司
                          </span>
                          <span className="font-bold text-sm text-[#1a1a17]">
                            {deliveryAddress || '静安大悦城 · 商务座 16F 前台'}
                          </span>
                        </div>
                        <p className="text-xs text-[#71767b]">
                          李先生 (先锋食客) <span className="tabular-nums ml-1">138****9201</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenAddressModal) {
                            onOpenAddressModal();
                          } else {
                            setIsAddressModalOpen(true);
                          }
                        }}
                        className="text-xs text-[#1a1a17] font-semibold underline hover:opacity-75 cursor-pointer shrink-0"
                      >
                        修改
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#2b593f] bg-[#eafaf1] px-2 py-1 rounded-[5px] font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      <span>极速出餐专线：预计 12 分钟内 骑手送达</span>
                    </div>
                  </>
                ) : diningMode === 'pickup' ? (
                  <>
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="bg-[#1a1a17] text-white text-[9.5px] px-1.5 py-0.5 rounded-[5px] font-medium">
                            自提
                          </span>
                          <span className="font-bold text-sm text-[#1a1a17]">
                            黑曜石流动餐车 01 号（大悦城北座中庭）
                          </span>
                        </div>
                        <p className="text-xs text-[#71767b]">
                          餐车当前泊位：大悦城北广场下沉庭院 · 距您 120 米
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#2b593f] bg-[#eafaf1] px-2 py-1 rounded-[5px] font-medium">
                      <Zap className="w-3.5 h-3.5" />
                      <span>到车出示提货码即取 · 炭火恒温柜免排队</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="bg-[#1a1a17] text-white text-[9.5px] px-1.5 py-0.5 rounded-[5px] font-medium">
                            堂食
                          </span>
                          <span className="font-bold text-sm text-[#1a1a17]">
                            {tableSession.activeSession
                              ? `${tableSession.activeSession.tableCode} 号桌 · ${tableSession.activeSession.participants.filter((p) => !p.removedAt).length} 人同桌`
                              : boundTable
                              ? `${boundTable.zoneLabel || '餐车外摆区'} · ${boundTable.code} 号桌`
                              : '尚未绑定堂食餐位'}
                          </span>
                        </div>
                        <p className="text-xs text-[#71767b]">
                          {tableSession.activeSession
                            ? `会话 ${tableSession.activeSession.sessionId.slice(-6)} · 你的身份 ${tableSession.myParticipant?.maskedId ?? '—'}${
                                tableSession.myParticipant?.role === 'owner' ? '（桌主）' : ''
                              }`
                            : boundTable
                            ? `${boundTable.guests} 位食客 · 专职服务员 ${boundTable.serverName || '阿豪'}`
                            : '请点击右侧扫码或输入餐桌台号'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsTableBindModalOpen(true)}
                        className="text-xs text-[#1a1a17] font-semibold underline hover:opacity-75 cursor-pointer shrink-0"
                      >
                        {tableSession.activeSession || boundTable ? '更换餐位' : '绑定餐台'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#2b593f] bg-[#eafaf1] px-2 py-1 rounded-[5px] font-medium">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>主厨现烹现传 · 约 8-10 分钟直接送至座位</span>
                    </div>
                  </>
                )}
              </div>

              {/* ====================================================
                  【3号区域整合为单个一体化卡片】：
                  餐品明细与费用 + 优惠备注与偏好 + 默认支付方式入口
                 ==================================================== */}
              <div className="bg-white rounded-[5px] border border-[#e2e2dc] shadow-xs overflow-hidden">
                {/* ---------------- 第一子区块：餐品明细与费用 ---------------- */}
                <div className="p-3">
                  <div className="flex justify-between items-center text-xs pb-2 border-b border-[#f0f0eb] mb-2.5">
                    <span className="font-bold text-[#1a1a17] flex items-center gap-1.5">
                      {(() => {
                        const trk = getActiveTruckConfig();
                        const logo = trk?.logo || trk?.image;
                        return logo ? (
                          <span className="w-4 h-4 rounded-xs overflow-hidden border border-[#4d7a45]/50 inline-block shrink-0">
                            <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async" src={logo} alt="Logo" className="w-full h-full object-cover" />
                          </span>
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f]" />
                        );
                      })()}
                      {getActiveTruckConfig()?.name || '黑曜石餐车'} · 主厨现制订单
                    </span>
                    <span className="tabular-nums text-[#71767b] text-[11px]">ORD-89214</span>
                  </div>

                  {/* 餐品列表 */}
                  <div className="space-y-3">
                    {items.map((item) => {
                      const imageSrc = item.dish?.imageUrl || matchDishImageUrl(item.dish || { name: '' });
                      const itemOptions = Object.values(item.selectedOptions || {}).filter(Boolean);
                      const unitPrice = (item.calculatedPrice / item.quantity).toFixed(2);

                      return (
                        <div key={item.cartItemId} className="flex gap-2.5 items-start">
                          <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                            src={imageSrc}
                            alt={item.dish?.name}
                            className="w-12 h-12 rounded-[5px] object-cover bg-[#f7f7f5] shrink-0 border border-[#e2e2dc]"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start">
                              <h4 className="font-bold text-xs text-[#1a1a17] truncate">
                                {item.dish?.name}
                              </h4>
                              <span className="font-customer-amount tabular-nums font-bold text-xs text-[#1a1a17] ml-2 shrink-0">
                                ¥{item.calculatedPrice.toFixed(2)}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-[#71767b] truncate mt-0.5">
                              {itemOptions.length > 0
                                ? itemOptions.join(' · ')
                                : '主厨秘制配方 · 现点现做'}
                            </p>
                            <div className="flex justify-between items-center mt-1.5">
                              <span className="bg-[#f7f7f5] text-[#1a1a17] text-[9.5px] px-1 py-0.5 rounded-[5px] font-medium border border-[#e2e2dc]">
                                主厨热卖
                              </span>
                              {/* 数量调整步进器 */}
                              <div className="flex items-center gap-1.5 bg-[#fcfcfb] border border-[#e2e2dc] rounded-[5px] px-1 py-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.quantity <= 1) {
                                      onRemoveCartItem(item.cartItemId);
                                      toast.info('已移除餐品', item.dish.name);
                                    } else {
                                      onUpdateCartQuantity(item.cartItemId, item.quantity - 1);
                                    }
                                  }}
                                  className="w-4 h-4 flex items-center justify-center text-[#71767b] hover:text-[#1a1a17] active:scale-90"
                                >
                                  {item.quantity <= 1 ? <Trash2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                                </button>
                                <span className="font-customer-mono tabular-nums font-bold text-xs px-1 text-[#1a1a17]">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateCartQuantity(item.cartItemId, item.quantity + 1)}
                                  className="w-4 h-4 flex items-center justify-center text-[#71767b] hover:text-[#1a1a17] active:scale-90"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 费用明细行 */}
                  <div className="pt-3 mt-2 border-t border-[#f0f0eb] space-y-1.5 text-xs text-[#71767b]">
                    <div className="flex justify-between items-center">
                      <span>环保降解餐盒与保温袋</span>
                      <span className="font-amount text-[#1a1a17]">¥{packagingFee.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-1">
                        <span>专线配送费</span>
                        {subtotal >= freeDeliveryThreshold && (
                          <span className="text-[10px] text-[#2b593f] bg-[#eafaf1] px-1 rounded-[5px]">
                            满 ¥{freeDeliveryThreshold} 免配送
                          </span>
                        )}
                      </div>
                      <span className="font-amount text-[#1a1a17]">
                        {activeDeliveryFee === 0 ? (
                          <>
                            <span className="line-through text-[#71767b] mr-1 text-[11px] font-amount">¥{getDeliverySettings().deliveryFee.toFixed(2)}</span>
                            <span className="text-[#2b593f] font-bold font-amount">¥0.00</span>
                          </>
                        ) : (
                          `¥${activeDeliveryFee.toFixed(2)}`
                        )}
                      </span>
                    </div>
                    {/* 满减活动（读商家「营销中心」配置） */}
                    {totals.activityDiscount > 0 && (
                      <div className="flex justify-between items-center">
                        <span>满减活动 · {totals.activityLabel}</span>
                        <span className="font-amount text-[#1a1a17]">-¥{totals.activityDiscount.toFixed(2)}</span>
                      </div>
                    )}
                    {/* 支付渠道立减（读商家「营销中心」配置） */}
                    {totals.paymentDiscount > 0 && (
                      <div className="flex justify-between items-center">
                        <span>支付立减{totals.paymentLabel ? ` · ${totals.paymentLabel}` : ''}</span>
                        <span className="font-amount text-[#1a1a17]">-¥{totals.paymentDiscount.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                  {/* 优惠互斥说明（一行灰字，不弹窗、不阻塞支付） */}
                  {totals.stackingConflict && totals.stackingNote && (
                    <p className="text-[10px] text-[#71767b] pt-1.5">{totals.stackingNote}</p>
                  )}
                </div>

                {/* ---------------- 第二子区块：折扣券与偏好 ---------------- */}
                <div className="p-3 bg-[#fcfcfb]/50 border-t border-[#f0f0eb] space-y-2 text-xs">
                  {/* 餐车专属折扣券 */}
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1 text-[#1a1a17] font-medium">
                      <Tag className="w-3.5 h-3.5 text-[#2b593f]" />
                      <span>餐车专属折扣券</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCouponModalOpen(true)}
                      className="font-medium text-[#2b593f] flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      {effectiveCouponDiscount > 0 ? (
                        <>已立减 -¥{effectiveCouponDiscount.toFixed(2)}</>
                      ) : (
                        <span className="text-[#71767b]">暂无选用 · 点此选择</span>
                      )}
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  </div>

                  {/* 企业餐补 / 满减抵扣 */}
                  <div className="flex justify-between items-center">
                    <span className="text-[#71767b] flex items-center gap-1">
                      <Gift className="w-3.5 h-3.5 text-[#71767b]" />
                      <span>渠道直减 & 阶梯满减</span>
                    </span>
                    <span className="tabular-nums text-[#2b593f] font-semibold">
                      -¥{(totals.paymentDiscount + totals.vipDiscount).toFixed(2)}
                    </span>
                  </div>

                  {/* 备注与偏好设置 */}
                  <div className="pt-2 border-t border-[#f0f0eb]">
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-[#71767b] font-medium">备注与忌口偏好</span>
                      <button
                        type="button"
                        onClick={() => setIsRemarkOpen((v) => !v)}
                        className="text-[11px] text-[#1a1a17] underline hover:opacity-80 cursor-pointer"
                      >
                        {isRemarkOpen ? '收起自定义' : '展开自定义备注'}
                      </button>
                    </div>

                    {/* 快捷标签 */}
                    <div className="flex flex-wrap gap-1.5">
                      {['免葱蒜香菜', '放置前台置物架', '多放炭火烤酱', '需要一次性餐具', '免辣微甜'].map((tag) => {
                        const isSelected = quickTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleTag(tag)}
                            className={`text-[10.5px] px-2 py-0.5 rounded-[5px] border transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#1a1a17] text-white border-[#1a1a17]'
                                : 'bg-white text-[#71767b] border-[#e2e2dc] hover:text-[#1a1a17]'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    {/* 自定义备注展开输入框 */}
                    {isRemarkOpen && (
                      <div className="mt-2">
                        <textarea
                          rows={2}
                          value={remarkInput}
                          onChange={(e) => setRemarkInput(e.target.value)}
                          placeholder="填写其他特殊打包或配送偏好要求（如放挂钩、敲门放门把手等）"
                          className="w-full text-xs p-2 bg-white border border-[#e2e2dc] rounded-[5px] text-[#1a1a17] placeholder:text-[#71767b] focus:outline-none focus:border-[#1a1a17] resize-none"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* ---------------- 第三子区块：默认支付方式入口与下拉选择浮层 ---------------- */}
                {offlineOnly ? (
                  // 线下到店支付：不渲染线上渠道选择，改为浅琥珀说明条
                  <div className="p-3 border-t border-[#f0f0eb]">
                    <div className="p-3 bg-[#fef6e7] border border-[#f4d79e] rounded-[5px] space-y-1">
                      <div className="flex items-start gap-2">
                        <Info className="w-4 h-4 text-[#b45309] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold text-[#92400e]">商家未开通线上收款</p>
                          <p className="text-[11px] text-[#b45309] mt-0.5 leading-relaxed">
                            本单支持先下单，餐费到店由商家核对收取
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 border-t border-[#f0f0eb] relative">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-bold text-[#1a1a17]">支付渠道选择</span>
                    <span className="text-[10.5px] text-[#71767b]">已启用极速双重验密收兑</span>
                  </div>

                  {/* 默认/选中支付方式入口 */}
                  <div
                    onClick={() => setIsMethodDropdownOpen((v) => !v)}
                    className="flex items-center justify-between p-2.5 bg-[#fcfcfb] border border-[#e2e2dc] rounded-[5px] cursor-pointer hover:border-[#1a1a17] transition shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-[5px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: currentMethod.iconBg, color: currentMethod.iconColor }}
                      >
                        {selectedMethodKey === 'wechat' ? (
                          <Smartphone className="w-4 h-4" />
                        ) : selectedMethodKey === 'alipay' ? (
                          <Zap className="w-4 h-4" />
                        ) : selectedMethodKey === 'unionpay' ? (
                          <CreditCard className="w-4 h-4" />
                        ) : selectedMethodKey === 'ecny' ? (
                          <QrCode className="w-4 h-4" />
                        ) : (
                          <Building className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#1a1a17]">{currentMethod.name}</span>
                          <span className="text-[9.5px] bg-[#eafaf1] text-[#2b593f] px-1.5 py-0.2 rounded-[5px] font-medium">
                            {currentMethod.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#71767b] truncate max-w-[210px]">
                          {currentMethod.desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#71767b]">
                      <span className="text-[11px] font-medium">切换渠道</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-normal ${
                          isMethodDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* 下拉浮层支付方式菜单 */}
                  <AnimatePresence>
                    {isMethodDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mt-2 bg-white border border-[#e2e2dc] rounded-[5px] p-1.5 shadow-lg space-y-1 z-20"
                      >
                        {paymentOptions.map((opt) => {
                          const isSelected = selectedMethodKey === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                setSelectedMethodKey(opt.key);
                                setIsMethodDropdownOpen(false);
                                toast.success(`已切换支付方式为：${opt.name}`);
                              }}
                              className={`w-full flex items-center justify-between p-2 rounded-[5px] transition text-left cursor-pointer ${
                                isSelected ? 'bg-[#f7f7f5] border border-[#e2e2dc]' : 'hover:bg-[#fcfcfb]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div
                                  className="w-7 h-7 rounded-[5px] flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: opt.iconBg, color: opt.iconColor }}
                                >
                                  {opt.key === 'wechat' ? (
                                    <Smartphone className="w-3.5 h-3.5" />
                                  ) : opt.key === 'alipay' ? (
                                    <Zap className="w-3.5 h-3.5" />
                                  ) : opt.key === 'unionpay' ? (
                                    <CreditCard className="w-3.5 h-3.5" />
                                  ) : opt.key === 'ecny' ? (
                                    <QrCode className="w-3.5 h-3.5" />
                                  ) : (
                                    <Building className="w-3.5 h-3.5" />
                                  )}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-[#1a1a17]">{opt.name}</span>
                                    <span className="text-[9px] bg-[#eafaf1] text-[#2b593f] px-1 py-0.2 rounded-[5px]">
                                      {opt.badge}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-[#71767b]">{opt.desc}</p>
                                </div>
                              </div>
                              <div className="shrink-0 pl-2">
                                <div
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    isSelected
                                      ? 'border-[#1a1a17] bg-[#1a1a17] text-white'
                                      : 'border-[#e2e2dc] bg-white'
                                  }`}
                                >
                                  {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                )}
              </div>
            </div>
          )}

          {/* ====================================================
              STAGE 2: 安全收兑 (官方安全收兑与动态扫码)
             ==================================================== */}
          {activeStage === 2 && (
            <div id="stage2-container" className="space-y-3">
              {offlineOnly ? (
                // 线下到店支付：不渲染线上收款二维码，改为浅琥珀说明条
                <div className="bg-[#fef6e7] border border-[#f4d79e] rounded-[5px] p-5 shadow-xs text-center space-y-3">
                  <div className="flex items-center justify-center gap-2 text-[#b45309]">
                    <Info className="w-5 h-5" />
                    <span className="font-bold text-sm">商家未开通线上收款</span>
                  </div>
                  <p className="text-xs text-[#92400e] leading-relaxed">
                    本单支持先下单，餐费到店由商家核对收取
                  </p>
                  <p className="text-[11px] text-[#b45309]">
                    请在下方点击「提交订单（到店支付）」，生成取餐核对码后到店核销
                  </p>
                </div>
              ) : (
              <>
              <div
                className="rounded-[5px] p-4 text-white shadow-xs relative overflow-hidden"
                style={{
                  backgroundColor:
                    selectedMethodKey === 'wechat'
                      ? '#07c160'
                      : selectedMethodKey === 'alipay'
                      ? '#1677ff'
                      : selectedMethodKey === 'ecny'
                      ? '#a01616'
                      : selectedMethodKey === 'unionpay'
                      ? '#d92d20'
                      : '#1a1a17'
                }}
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-[5px] bg-white/20 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-bold text-xs tracking-tight">
                      {currentMethod.name} · 官方安全收银
                    </span>
                  </div>
                  <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full tabular-nums backdrop-blur-xs flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    实时回查中
                  </span>
                </div>

                <div className="mt-4">
                  <span className="text-[11px] opacity-90 block">
                    向商户「黑曜石流动餐车（大悦城站）」付款
                  </span>
                  <div className="font-amount text-3xl font-black tabular-nums tracking-tight mt-0.5 flex items-baseline gap-1">
                    <span className="text-xl">¥</span>
                    <span>{finalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* 动态收款二维码展示容器 */}
              <div className="bg-white rounded-[5px] p-5 border border-[#e2e2dc] shadow-xs text-center space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[#1a1a17]">
                    出示付款码或直接手机扫码
                  </h3>
                  <p className="text-[11px] text-[#71767b]">
                    支持微信“扫一扫”、云闪付或长按识别直接收兑
                  </p>
                </div>

                {/* 矢量二维码展示画板 */}
                <div className="inline-block p-3 bg-white border border-[#e2e2dc] rounded-[5px] shadow-xs relative">
                  <svg
                    className="w-44 h-44 mx-auto text-[#1a1a17]"
                    viewBox="0 0 100 100"
                    fill="currentColor"
                  >
                    {/* 左上角定位角 */}
                    <rect x="5" y="5" width="26" height="26" fill="#1a1a17" rx="3" />
                    <rect x="9" y="9" width="18" height="18" fill="white" rx="2" />
                    <rect x="13" y="13" width="10" height="10" fill="#1a1a17" rx="1.5" />

                    {/* 右上角定位角 */}
                    <rect x="69" y="5" width="26" height="26" fill="#1a1a17" rx="3" />
                    <rect x="73" y="9" width="18" height="18" fill="white" rx="2" />
                    <rect x="77" y="13" width="10" height="10" fill="#1a1a17" rx="1.5" />

                    {/* 左下角定位角 */}
                    <rect x="5" y="69" width="26" height="26" fill="#1a1a17" rx="3" />
                    <rect x="9" y="73" width="18" height="18" fill="white" rx="2" />
                    <rect x="13" y="77" width="10" height="10" fill="#1a1a17" rx="1.5" />

                    {/* 拟真数据栅格 */}
                    <rect x="36" y="8" width="5" height="5" />
                    <rect x="46" y="8" width="8" height="5" />
                    <rect x="58" y="8" width="6" height="5" />
                    <rect x="36" y="18" width="9" height="5" />
                    <rect x="49" y="18" width="5" height="5" />
                    <rect x="58" y="18" width="6" height="5" />

                    <rect x="8" y="36" width="5" height="5" />
                    <rect x="18" y="36" width="9" height="5" />
                    <rect x="36" y="36" width="5" height="5" />
                    <rect x="46" y="36" width="9" height="5" />
                    <rect x="60" y="36" width="5" height="5" />
                    <rect x="70" y="36" width="8" height="5" />
                    <rect x="83" y="36" width="9" height="5" />

                    <rect x="8" y="46" width="8" height="5" />
                    <rect x="21" y="46" width="5" height="5" />
                    <rect x="36" y="46" width="6" height="6" />
                    <rect x="58" y="46" width="7" height="5" />
                    <rect x="70" y="46" width="5" height="5" />
                    <rect x="80" y="46" width="12" height="5" />

                    <rect x="8" y="56" width="5" height="5" />
                    <rect x="18" y="56" width="5" height="5" />
                    <rect x="36" y="56" width="8" height="5" />
                    <rect x="49" y="56" width="7" height="5" />
                    <rect x="60" y="56" width="5" height="5" />
                    <rect x="70" y="56" width="12" height="5" />
                    <rect x="86" y="56" width="6" height="5" />

                    <rect x="36" y="69" width="5" height="5" />
                    <rect x="46" y="69" width="9" height="5" />
                    <rect x="60" y="69" width="5" height="5" />
                    <rect x="70" y="69" width="6" height="5" />
                    <rect x="81" y="69" width="11" height="5" />

                    <rect x="36" y="79" width="7" height="5" />
                    <rect x="48" y="79" width="7" height="5" />
                    <rect x="60" y="79" width="5" height="5" />
                    <rect x="70" y="79" width="9" height="5" />
                    <rect x="84" y="79" width="8" height="5" />

                    {/* 中心品牌 LOGO 贴片 */}
                    <rect x="41" y="41" width="18" height="18" fill="white" rx="3" />
                    <rect
                      x="43"
                      y="43"
                      width="14"
                      height="14"
                      fill={currentMethod.iconBg}
                      rx="2"
                    />
                  </svg>

                  {/* 倒计时刷新胶囊 */}
                  <div className="absolute bottom-1 right-1 bg-[#f7f7f5] text-[#71767b] tabular-nums text-[9px] px-1.5 py-0.5 rounded-[5px] border border-[#e2e2dc] flex items-center gap-1">
                    <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                    <span>{qrCountdown}s 自动更新</span>
                  </div>
                </div>

                {/* 订单防伪校验码 */}
                <div className="space-y-1">
                  <div className="tabular-nums text-[10.5px] text-[#71767b]">
                    TX-20250519-89214732948-WXPAY
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#2b593f] bg-[#eafaf1] py-1.5 px-3 rounded-[5px] font-medium border border-[#bbf0d4]">
                    <span className="w-2 h-2 rounded-full bg-[#2b593f] animate-pulse" />
                    <span>4G 云音箱与车载打印机已连线待出单</span>
                  </div>
                </div>
              </div>
              </>
              )}
            </div>
          )}
        </main>

        {/* ========================================================
            FIXED BOTTOM ACTION BAR
            data-purpose="checkout-bar"：给右下角缩放控件（uiZoom.ts）报高度用。
            缺这个标记时，控件会停在 bottom:16px，直接压住「去支付」按钮右侧约 100px，
            点那里触发的是缩放而不是支付（2026-11-20 实测截图发现）。
           ======================================================== */}
        <footer data-purpose="checkout-bar" className="shrink-0 z-30 bg-[#fcfcfb]/95 backdrop-blur-md border-t border-[#e2e2dc] p-3">
          {activeStage === 1 ? (
            <div id="footer-stage1" className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#71767b] flex items-center gap-1">
                  <span>应付总额</span>
                  {totalDiscount > 0 && (
                    <span className="text-[10px] text-[#2b593f] bg-[#eafaf1] px-1 rounded-[5px] font-medium font-amount">
                      省¥{totalDiscount.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="text-xl font-black font-amount text-[#1a1a17]">
                  <span className="text-sm">¥</span>
                  {displayPayable.toFixed(2)}
                </div>
              </div>

              <button
                type="button"
                id="btn-goto-stage2"
                onClick={() => setActiveStage(2)}
                className="flex-1 bg-[#1a1a17] text-white py-2.5 rounded-[5px] font-bold text-xs hover:bg-black active:scale-[0.98] transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>去支付</span>
                <span className="font-amount">¥{finalAmount.toFixed(2)}</span>
              </button>
            </div>
          ) : (
            <div id="footer-stage2" className="flex items-center gap-2">
              <button
                type="button"
                id="btn-back-to-stage1"
                onClick={() => setActiveStage(1)}
                className="px-3.5 py-2.5 bg-white border border-[#e2e2dc] text-[#1a1a17] rounded-[5px] text-xs font-semibold hover:bg-[#f7f7f5] active:scale-95 transition cursor-pointer"
              >
                返回明细
              </button>
              {offlineOnly ? (
                <button
                  type="button"
                  id="btn-offline-order"
                  disabled={isPayingNow}
                  onClick={handleOfflineOrder}
                  className="flex-1 bg-[#b45309] text-white py-2.5 rounded-[5px] font-bold text-xs active:scale-[0.98] transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isPayingNow ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>正在提交订单...</span>
                    </>
                  ) : (
                    <>
                      <Info className="w-4 h-4" />
                      <span>提交订单（到店支付）</span>
                    </>
                  )}
                </button>
              ) : (
              <button
                type="button"
                id="btn-simulate-pay"
                disabled={isPayingNow}
                onClick={handleExecutePayment}
                className="flex-1 text-white py-2.5 rounded-[5px] font-bold text-xs active:scale-[0.98] transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor:
                    selectedMethodKey === 'wechat'
                      ? '#07c160'
                      : selectedMethodKey === 'alipay'
                      ? '#1677ff'
                      : '#1a1a17'
                }}
              >
                {isPayingNow ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>正在双重对账验密...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>立即支付 ¥{displayPayable.toFixed(2)}</span>
                  </>
                )}
              </button>
              )}
            </div>
          )}
        </footer>

        {/* ========================================================
            PAYMENT SUCCESS MODAL DIALOG
           ======================================================== */}
        <AnimatePresence>
          {isPaidSuccess && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 10 }}
                className="bg-white border border-[#e2e2dc] rounded-[5px] p-6 max-w-xs w-full text-center space-y-4 shadow-xl"
              >
                <div className="w-12 h-12 bg-[#eafaf1] text-[#2b593f] rounded-[5px] border border-[#bbf0d4] flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>

                <div className="space-y-1">
                  <h3 className="font-black text-base text-[#1a1a17]">
                    {isOfflineOrder ? '下单成功 · 待商家核对收款' : '支付成功 · 正在配餐'}
                  </h3>
                  <p className="text-xs text-[#71767b]">
                    {isOfflineOrder ? (
                      `餐费到店由商家核对收取 · 实付 ¥${paidAmountSnapshot.toFixed(2)}`
                    ) : (
                      <>
                        实付 ¥{paidAmountSnapshot.toFixed(2)} · 厨房已接收订单，取餐号{' '}
                        <span className="tabular-nums font-bold text-[#1a1a17]">
                          #{createdOrderNo ? createdOrderNo.slice(-4) : 'A082'}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {/* 取餐核对码大字块（防止跑单，向店员报码核销） */}
                {pickupCodeSnapshot && (
                  <div className="p-3 bg-[#f7f7f5] rounded-[5px] border border-[#e2e2dc] space-y-1.5">
                    <div className="text-[10px] text-[#71767b] font-medium text-left">取餐核对码</div>
                    <div className="tabular-nums text-3xl tracking-[0.3em] text-[#1a1a17] font-black text-center">
                      {pickupCodeSnapshot}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-[#71767b]">向店员出示或报码核对，防止跑单</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard
                            ?.writeText(pickupCodeSnapshot)
                            .then(() => toast.info('取餐核对码已复制', pickupCodeSnapshot))
                            .catch(() => toast.warning('复制失败，请手动记录', pickupCodeSnapshot));
                        }}
                        className="text-[10px] text-[#2b593f] font-semibold underline cursor-pointer shrink-0"
                      >
                        复制
                      </button>
                    </div>
                  </div>
                )}

                {/* 存证防伪标签 */}
                <div className="p-2 bg-[#fcfcfb] rounded-[5px] border border-[#e2e2dc] text-left text-[11px] space-y-1">
                  <div className="flex justify-between text-[#71767b]">
                    <span>订单流水</span>
                    <span className="tabular-nums text-[#1a1a17]">{createdOrderNo || 'ORD-89214'}</span>
                  </div>
                  <div className="flex justify-between text-[#71767b]">
                    <span>支付渠道</span>
                    <span className="text-[#2b593f] font-medium">
                      {isOfflineOrder ? '现金 · 到店支付' : currentMethod.name}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPaidSuccess(false);
                      onGoToTracking(createdOrderNo);
                    }}
                    className="w-full py-2.5 bg-[#1a1a17] hover:bg-black text-white text-xs font-bold rounded-[5px] shadow-xs cursor-pointer"
                  >
                    查看订单出餐进度
                  </button>
                  {completedVoucher && (
                    <button
                      type="button"
                      onClick={() => setIsVoucherModalOpen(true)}
                      className="w-full py-2 bg-white hover:bg-[#f7f7f5] text-[#1a1a17] border border-[#e2e2dc] text-xs font-semibold rounded-[5px] cursor-pointer"
                    >
                      查看防伪电子凭据
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 优惠券选择弹窗 */}
        <AnimatePresence>
          {isCouponModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white border border-[#e2e2dc] rounded-[5px] p-5 max-w-sm w-full space-y-4 shadow-xl text-[#1a1a17]"
              >
                <div className="flex justify-between items-center border-b border-[#f0f0eb] pb-2">
                  <h3 className="font-bold text-sm">选择餐车优惠券</h3>
                  <button
                    type="button"
                    onClick={() => setIsCouponModalOpen(false)}
                    className="text-[#71767b] hover:text-[#1a1a17]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 兑换码手动输入 */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customCouponInput}
                    onChange={(e) => setCustomCouponInput(e.target.value.toUpperCase())}
                    placeholder="输入券码如 OBSIDIAN10"
                    className="flex-1 text-xs px-2.5 py-1.5 border border-[#e2e2dc] rounded-[5px] uppercase tabular-nums focus:outline-none focus:border-[#1a1a17]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customCouponInput.trim()) {
                        toast.warning('请输入券码');
                        return;
                      }
                      setCouponCode(customCouponInput.trim());
                      toast.success(`已应用优惠券 [${customCouponInput.trim()}]`);
                      setCustomCouponInput('');
                      setIsCouponModalOpen(false);
                    }}
                    className="px-3 py-1.5 bg-[#1a1a17] text-white text-xs font-semibold rounded-[5px] hover:bg-black"
                  >
                    兑换
                  </button>
                </div>

                {/* 券列表 */}
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {getAvailableUserCoupons().map((item) => {
                    const isSelected = couponCode === item.coupon.code;
                    return (
                      <div
                        key={item.userCouponId}
                        onClick={() => {
                          setCouponCode(item.coupon.code);
                          toast.success(`已选用 ${item.coupon.title}`);
                          setIsCouponModalOpen(false);
                        }}
                        className={`p-2.5 rounded-[5px] border cursor-pointer transition ${
                          isSelected
                            ? 'border-[#2b593f] bg-[#eafaf1]'
                            : 'border-[#e2e2dc] bg-white hover:border-[#1a1a17]'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <div>
                            <h4 className="font-bold text-xs">{item.coupon.title}</h4>
                            <p className="text-[10px] text-[#71767b]">满 ¥{item.coupon.minSpend} 可用</p>
                          </div>
                          <div className="text-right">
                            <span className="tabular-nums font-bold text-sm text-[#2b593f]">
                              ¥{item.coupon.discountValue}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setCouponCode('');
                      toast.info('已取消选用优惠券');
                      setIsCouponModalOpen(false);
                    }}
                    className="w-full py-1.5 text-center text-xs text-[#71767b] hover:text-[#1a1a17] border border-dashed border-[#e2e2dc] rounded-[5px]"
                  >
                    不使用优惠券
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 地址选择弹窗 */}
        <AddressSelectorModal
          isOpen={isAddressModalOpen}
          onClose={() => setIsAddressModalOpen(false)}
          currentAddress={deliveryAddress}
          onSelectAddress={(addr) => {
            onChangeAddress(addr);
            setIsAddressModalOpen(false);
            toast.info('配送地址已切换', addr);
          }}
        />

        {/* 堂食绑桌弹窗（懒加载：仅在打开时拉取） */}
        {isTableBindModalOpen && (
          <Suspense fallback={null}>
            <TableBindModal
              isOpen={isTableBindModalOpen}
              onClose={() => setIsTableBindModalOpen(false)}
              currentBoundTable={boundTable}
              onBindTable={(tbl) => {
                setBoundTable(tbl);
                setIsTableBindModalOpen(false);
                toast.success('堂食桌台已绑定', `${tbl.zoneLabel} · ${tbl.code}号桌`);
              }}
            />
          </Suspense>
        )}

        {/* 电子回执与存证凭据弹窗 */}
        <ElectronicPaymentVoucherModal
          isOpen={isVoucherModalOpen}
          onClose={() => setIsVoucherModalOpen(false)}
          voucher={completedVoucher}
          onGoToOrderTracking={(orderNo) => {
            setIsVoucherModalOpen(false);
            onGoToTracking(orderNo);
          }}
        />
      </div>
  );
};
