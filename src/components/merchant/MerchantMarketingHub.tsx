import React, { useState, useEffect } from 'react';
import { publishDomainChange } from '../../utils/realtimeSync';
import {
  CreditCard,
  Percent,
  ShieldCheck,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Flame,
  Sparkles,
  Sliders,
  DollarSign,
  ShieldAlert,
  Info,
  Ticket,
  Bike,
  HelpCircle,
  RefreshCw,
  SlidersHorizontal,
  CheckCircle2,
  X,
  Layers,
  ArrowRight,
  Send,
  Zap,
  Shuffle,
  Users,
  Award,
  Scan
} from 'lucide-react';
import {
  PaymentDiscountRule,
  ActivityPromoRule,
  ActivityDiscountTier,
  AntiAbuseConfig,
  PromotionStackingSettings,
  DEFAULT_PAYMENT_RULES,
  DEFAULT_ACTIVITY_RULES,
  DEFAULT_ANTI_ABUSE_CONFIG,
  saveStoredAntiAbuseConfig,
  DEFAULT_STACKING_SETTINGS,
  getStoredStackingSettings,
  saveStoredStackingSettings,
  getStoredActivityRules,
  saveStoredActivityRules,
  calculateOrderDiscounts
} from '../../utils/promotionEngine';
import {
  DeliverySettings,
  DEFAULT_DELIVERY_SETTINGS,
  getDeliverySettings,
  saveDeliverySettings,
  DELIVERY_SETTINGS_EVENT
} from '../../utils/deliverySettings';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { mergeLocalPrefs, fetchPrefsFromCloud } from '../../utils/workspacePreferences';
import { MerchantCouponsView } from './MerchantCouponsView';
import { CouponRedemptionLogView } from './coupon/CouponRedemptionLogView';
import { getMerchantCoupons } from '../../utils/couponEngine';
import { useDomainReload } from '../../utils/useDomainReload';
import type { CouponItem } from '../../types/coupon';
import { QrAndScannerDiagnosticView } from './QrAndScannerDiagnosticView';

interface MerchantMarketingHubProps {
  showToast: (msg: string) => void;
  /** 【P3-b】菜品档案，供指定菜品券选择 */
  dishes?: import('../../types').DishItem[];
}

/** 营销中心子页签类型（localStorage 记忆键 obsidian_merchant_marketing_subtab） */
type MarketingSubTab =
  | 'coupons' | 'activity' | 'stacking_matrix' | 'payment'
  | 'delivery_threshold' | 'anti_abuse' | 'redemption_log' | 'qr_diagnostics';

/** 子页签清单 —— 数据驱动渲染，避免 7 段重复 JSX */
const MKT_SUBTABS: Array<{ id: MarketingSubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'coupons', label: '优惠券发放与设计', icon: Ticket },
  { id: 'activity', label: '自动满减阶梯活动', icon: Flame },
  { id: 'stacking_matrix', label: '优惠叠加与互斥矩阵', icon: Shuffle },
  { id: 'payment', label: '支付渠道立减', icon: CreditCard },
  { id: 'delivery_threshold', label: '外卖起送门槛', icon: Bike },
  { id: 'anti_abuse', label: '防叠加风控', icon: ShieldAlert },
  { id: 'redemption_log', label: '核销流水', icon: CheckCircle2 },
  { id: 'qr_diagnostics', label: '二维码/桌号/扫码枪检测', icon: Scan }
];

export const MerchantMarketingHub: React.FC<MerchantMarketingHubProps> = ({ showToast, dishes = [] }) => {
  const [activeSubTab, setActiveSubTab] = useState<MarketingSubTab>(() => {
    return safeGetStorage('obsidian_merchant_marketing_subtab', 'coupons');
  });

  // 核销流水筛选用券清单（订阅 marketing 保持最新）
  const [logCoupons, setLogCoupons] = useState<CouponItem[]>(() => getMerchantCoupons());
  useDomainReload(['marketing'], () => setLogCoupons(getMerchantCoupons()));

  const handleSelectSubTab = (tab: typeof activeSubTab) => {
    setActiveSubTab(tab);
    safeSetStorage('obsidian_merchant_marketing_subtab', tab);
    // v3 偏好云端绑定：子页签记忆双写
    try { mergeLocalPrefs({ marketingSubTab: tab }); } catch { /* 云同步失败不影响本地 */ }
  };

  // v3 自愈：本地子页签键缺失而云端有值时回写
  useEffect(() => {
    try {
      if (localStorage.getItem('obsidian_merchant_marketing_subtab')) return;
      fetchPrefsFromCloud().then((cloud) => {
        if (cloud?.marketingSubTab) {
          safeSetStorage('obsidian_merchant_marketing_subtab', cloud.marketingSubTab);
          setActiveSubTab(cloud.marketingSubTab as typeof activeSubTab);
        }
      });
    } catch { /* 自愈失败静默降级 */ }
  }, []);

  // 1. Payment Rules State
  const [paymentRules, setPaymentRules] = useState<PaymentDiscountRule[]>(() => {
    return safeGetStorage<PaymentDiscountRule[]>('obsidian_payment_rules', DEFAULT_PAYMENT_RULES);
  });

  // 2. Activity Rules State
  const [activityRules, setActivityRules] = useState<ActivityPromoRule[]>(() => {
    return getStoredActivityRules();
  });

  // 3. Stacking Settings State
  const [stackingSettings, setStackingSettings] = useState<PromotionStackingSettings>(() => {
    return getStoredStackingSettings();
  });

  // 4. Anti Abuse Rules State
  const [antiAbuseConfig, setAntiAbuseConfig] = useState<AntiAbuseConfig>(() => {
    return safeGetStorage<AntiAbuseConfig>('obsidian_anti_abuse', DEFAULT_ANTI_ABUSE_CONFIG);
  });

  // 5. Delivery Threshold & Settle Rules State
  const [deliverySettings, setDeliverySettingsState] = useState<DeliverySettings>(() => {
    return getDeliverySettings();
  });

  // Sandbox Simulation State
  const [simSpendSubtotal, setSimSpendSubtotal] = useState<number>(118);
  const [simDiningMode, setSimDiningMode] = useState<'delivery' | 'dine_in' | 'pickup'>('delivery');
  const [simCouponCode, setSimCouponCode] = useState<string>('UR-LUNCH10');
  const [simIsVIP, setSimIsVIP] = useState<boolean>(true);
  const [simPaymentMethod, setSimPaymentMethod] = useState<'wechat' | 'alipay' | 'card' | 'enterprise'>('wechat');

  // 数字输入草稿态：onChange 只写草稿，onBlur 才落盘（避免逐字符触发保存与 toast 连弹）
  const [draftDelivery, setDraftDelivery] = useState<Record<string, string>>({});
  const commitDeliveryNumber = (field: 'deliveryFee' | 'freeDeliveryThreshold' | 'vipDiscount' | 'minDeliveryAmount', msg?: string) => {
    const raw = draftDelivery[field];
    if (raw === undefined) return;
    setDraftDelivery((d) => { const n2 = { ...d }; delete n2[field]; return n2; });
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0) return; // 非法输入丢弃草稿，保留原值
    handleUpdateDeliverySetting({ [field]: v }, msg);
  };
  const [draftAntiAbuse, setDraftAntiAbuse] = useState<Record<string, string>>({});
  const commitAntiAbuseNumber = (field: 'maxDiscountRatio' | 'minPayAmount') => {
    const raw = draftAntiAbuse[field];
    if (raw === undefined) return;
    setDraftAntiAbuse((d) => { const n2 = { ...d }; delete n2[field]; return n2; });
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) return;
    const updated = { ...antiAbuseConfig, [field]: v };
    saveAntiAbuseConfig(updated);
  };

  useEffect(() => {
    const handleSettingsEvent = (e: Event) => {
      const customEvent = e as CustomEvent<DeliverySettings>;
      if (customEvent.detail) {
        setDeliverySettingsState(customEvent.detail);
      }
    };
    window.addEventListener(DELIVERY_SETTINGS_EVENT, handleSettingsEvent);
    return () => {
      window.removeEventListener(DELIVERY_SETTINGS_EVENT, handleSettingsEvent);
    };
  }, []);

  // New Activity Modal State
  const [isAddActivityOpen, setIsAddActivityOpen] = useState(false);

  // 新建活动弹窗：ESC 关闭
  useEffect(() => {
    if (!isAddActivityOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsAddActivityOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAddActivityOpen]);
  const [newActType, setNewActType] = useState<
    'tiered_threshold' | 'threshold_cut' | 'every_threshold' | 'percent_discount'
  >('tiered_threshold');
  const [newActName, setNewActName] = useState('');
  const [newActThreshold, setNewActThreshold] = useState('50');
  const [newActCut, setNewActCut] = useState('6');
  const [newActEveryStep, setNewActEveryStep] = useState('50');
  const [newActEveryCut, setNewActEveryCut] = useState('5');
  const [newActDiscountRate, setNewActDiscountRate] = useState('0.88');
  const [newActAllowCoupon, setNewActAllowCoupon] = useState(true);
  const [newActAllowVIP, setNewActAllowVIP] = useState(true);
  const [newActDescription, setNewActDescription] = useState('全场自动计算最优梯度立减');

  // Multi-tier editor state
  const [newActTiers, setNewActTiers] = useState<ActivityDiscountTier[]>([
    { threshold: 50, cutAmount: 6, label: '满50减6' }
  ]);

  // Save changes to localStorage and broadcast
  const savePaymentRules = (updated: PaymentDiscountRule[]) => {
    setPaymentRules(updated);
    safeSetStorage('obsidian_payment_rules', updated)
    publishDomainChange('payment', { rules: updated });
    showToast('支付渠道立减规则已更新并全网生效！');
  };

  const handleSaveActivityRules = (updated: ActivityPromoRule[]) => {
    setActivityRules(updated);
    saveStoredActivityRules(updated);
    showToast('满减促销活动已更新并全网实时同步！');
  };

  const handleUpdateStackingSettings = (patch: Partial<PromotionStackingSettings>) => {
    const updated = { ...stackingSettings, ...patch };
    setStackingSettings(updated);
    saveStoredStackingSettings(updated);
    showToast('优惠同享与互斥规则矩阵已更新！');
  };

  const saveAntiAbuseConfig = (updated: AntiAbuseConfig) => {
    setAntiAbuseConfig(updated);
    safeSetStorage('obsidian_anti_abuse', updated);
    // 2026-11-19：促销引擎 calculateOrderDiscounts 缺省即读 obsidian_anti_abuse（getStoredAntiAbuseConfig），
    // 并补跨设备广播（marketing 域已注册 antiAbuse → obsidian_anti_abuse 映射）
    try { publishDomainChange('marketing', { antiAbuse: updated }); } catch { /* 云通道不可用 */ }
    showToast('风控策略已保存，促销引擎结算即时生效！');
  };

  const handleUpdateDeliverySetting = (patch: Partial<DeliverySettings>, message?: string) => {
    const updated = saveDeliverySettings(patch);
    setDeliverySettingsState(updated);
    showToast(message || `外卖起送结算金额已更新为 ¥${updated.minDeliveryAmount}（已广播至客户端）`);
  };

  const handleTogglePaymentRule = (id: string) => {
    const updated = paymentRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    savePaymentRules(updated);
  };

  const handleUpdatePaymentValue = (id: string, field: 'discountValue' | 'minThreshold' | 'maxDiscountCap', val: number) => {
    const updated = paymentRules.map((r) => (r.id === id ? { ...r, [field]: val } : r));
    savePaymentRules(updated);
  };

  const handleToggleActivityRule = (id: string) => {
    const updated = activityRules.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
    handleSaveActivityRules(updated);
  };

  const handleToggleActivityCouponStack = (id: string) => {
    const updated = activityRules.map((a) =>
      a.id === id ? { ...a, allowStackWithCoupon: !a.allowStackWithCoupon } : a
    );
    handleSaveActivityRules(updated);
    showToast('活动与优惠券同享/互斥状态已切换！');
  };

  const handleDeleteActivityRule = (id: string) => {
    const updated = activityRules.filter((a) => a.id !== id);
    handleSaveActivityRules(updated);
  };

  const handleAddActivity = () => {
    if (!newActName.trim()) {
      showToast('请输入活动名称');
      return;
    }

    const newRule: ActivityPromoRule = {
      id: `act-${Date.now()}`,
      name: newActName.trim(),
      type: newActType,
      threshold: parseFloat(newActThreshold) || 50,
      cutAmount: parseFloat(newActCut) || 6,
      discountRate: parseFloat(newActDiscountRate) || 0.88,
      tiers: newActType === 'tiered_threshold' ? newActTiers : undefined,
      everyStep: newActType === 'every_threshold' ? parseFloat(newActEveryStep) || 50 : undefined,
      everyCut: newActType === 'every_threshold' ? parseFloat(newActEveryCut) || 5 : undefined,
      allowStackWithCoupon: newActAllowCoupon,
      allowStackWithVIP: newActAllowVIP,
      allowStackWithPayment: true,
      allowStackWithDishDiscount: true,
      applicableChannels: ['delivery', 'dine_in', 'pickup'],
      enabled: true,
      description: newActDescription
    };

    const updated = [newRule, ...activityRules];
    // 直接落盘（handleSaveActivityRules 会再弹一条 toast，造成一次发布弹两条）
    setActivityRules(updated);
    saveStoredActivityRules(updated);
    setIsAddActivityOpen(false);
    showToast(`活动【${newRule.name}】已发布，前台结算自动生效！`);
  };

  // Run calculation sandbox
  const simResult = calculateOrderDiscounts({
    subtotal: simSpendSubtotal,
    diningMode: simDiningMode,
    paymentMethod: simPaymentMethod,
    couponCode: simCouponCode || null,
    isVIPActive: simIsVIP,
    activityRules,
    paymentRules,
    stackingSettings,
    antiAbuse: antiAbuseConfig
  });

  return (
    <div id="merchant-marketing-hub" className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 0. 统一页头甲板 —— ConsoleTopDeck 同构（编号 19 复用侧栏 tabIndexMap） */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span className="font-label-micro font-bold tabular-nums px-1.5 py-1 rounded-console bg-dark-container text-white leading-none">19</span>
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">营销活动</h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">v2.5-MKT</span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">SYS_REF: SZ04-MKT-ENGINE</span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              多阶梯自动满减 · 优惠券同享互斥矩阵 · 支付立减与风控兜底 —— 配置写入促销引擎，结算实时生效。
            </p>
          </div>

          {/* 实时遥测胶囊组（只读派生自既有促销配置） */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">COUPONS</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{logCoupons.length}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Flame className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">ACTIVITY RULES</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{activityRules.length}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <CreditCard className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">PAY RULES</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{paymentRules.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 子页签 —— 动作子横带形态 */}
        <div className="mt-space-md pt-space-sm flex flex-wrap items-center justify-between gap-space-sm bg-page-bg border border-border-main p-space-xs rounded-console">
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            {MKT_SUBTABS.map(({ id, label, icon: Icon }) => {
              const selected = activeSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectSubTab(id)}
                  className={`h-8 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-dark-container text-white border-dark-container shadow-console-1'
                      : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg hover:text-text-prominent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-white' : 'text-text-muted'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <span className="font-label-micro text-text-muted uppercase hidden sm:inline">PROMO ENGINE · REALTIME APPLY</span>
        </div>
      </section>

      {/* SUBTAB 1: 优惠券管理与精准定向发放 (MerchantCouponsView) */}
      {activeSubTab === 'coupons' && <MerchantCouponsView showToast={showToast} dishes={dishes} />}

      {/* SUBTAB 2: 全场阶梯自动满减活动管理 */}
      {activeSubTab === 'activity' && (
        <div className="space-y-4">
          <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border-main pb-3 flex-wrap gap-2">
              <div>
                <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-signal-amber-strong" />
                  <span>自动满减与阶梯折扣活动</span>
                </h3>
                <p className="font-label-sm text-text-muted mt-0.5">
                  顾客加购达到指定门槛时系统自动触发对应阶梯立减，无需手动领券；可自定义是否与优惠券同享。
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAddActivityOpen(true)}
                className="h-8 px-3 bg-dark-container text-white hover:bg-dark-container-hover rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新建自动满减/折扣活动</span>
              </button>
            </div>

            {/* List of Activities —— 母版矩阵形态：分隔线行，不是行内小卡 */}
            <div className="bg-card-bg rounded-console border border-border-main overflow-hidden divide-y divide-border-main">
              {activityRules.map((act) => (
                <div
                  key={act.id}
                  className={`px-space-md py-space-sm transition-colors ${act.enabled ? 'bg-card-bg' : 'bg-page-bg opacity-60'}`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-console bg-signal-amber-bg text-signal-amber-strong border border-signal-amber flex flex-col items-center justify-center font-bold shrink-0">
                        <span className="font-label-micro text-signal-amber-strong">满减</span>
                        <span className="font-code-sm text-sm leading-tight text-signal-amber-strong">
                          {act.type === 'tiered_threshold' ? '阶梯' : `¥${act.cutAmount}`}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-text-prominent">{act.name}</span>
                          {act.type === 'tiered_threshold' && (
                            <span className="px-2 py-0.5 bg-signal-amber-bg text-signal-amber-strong border border-signal-amber rounded-console font-label-micro font-bold">
                              多阶梯自动匹配
                            </span>
                          )}
                          {act.type === 'every_threshold' && (
                            <span className="px-2 py-0.5 bg-signal-sky-surface text-signal-sky-strong border border-signal-sky-border rounded-console font-label-micro font-bold">
                              每满减
                            </span>
                          )}
                          <span className="font-label-micro font-code-sm text-text-muted">ID: {act.id}</span>
                        </div>

                        {/* Tiers display */}
                        {act.type === 'tiered_threshold' && act.tiers && act.tiers.length > 0 ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-label-sm text-text-muted">阶梯档位：</span>
                            {act.tiers.map((t, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 bg-card-bg border border-signal-amber text-signal-amber-strong rounded-console font-code-sm font-bold font-label-sm"
                              >
                                {t.label || `满¥${t.threshold}减¥${t.cutAmount}`}
                              </span>
                            ))}
                          </div>
                        ) : act.type === 'every_threshold' ? (
                          <div className="font-label-sm text-text-body">
                            每满 <strong className="font-code-sm text-signal-sky-strong">¥{act.everyStep || 50}</strong> 立减{' '}
                            <strong className="font-code-sm text-signal-sky-strong">¥{act.everyCut || 5}</strong>
                            {act.everyMaxCap && <span> (最高封顶立减 ¥{act.everyMaxCap})</span>}
                          </div>
                        ) : (
                          <div className="font-label-sm text-text-body">
                            满 <strong className="font-code-sm text-signal-amber-strong">¥{act.threshold}</strong> 立减{' '}
                            <strong className="font-code-sm text-signal-amber-strong">¥{act.cutAmount}</strong>
                          </div>
                        )}

                        <p className="font-label-sm text-text-muted">{act.description}</p>

                        {/* Stacking tags */}
                        <div className="flex items-center gap-2 pt-1 flex-wrap font-label-micro">
                          {(() => {
                            // 全局互斥策略关闭时，单活动同享开关被引擎 AND 覆盖 —— 置灰并提示，避免「点了没效果」
                            const globalOff = !stackingSettings.allowActivityStackCoupon;
                            return (
                              <button
                                type="button"
                                onClick={() => { if (!globalOff) handleToggleActivityCouponStack(act.id); }}
                                disabled={globalOff}
                                className={`px-2 py-0.5 rounded-console border font-label-micro font-bold cursor-pointer transition-colors ${
                                  globalOff
                                    ? 'bg-page-bg text-text-light-mono border-border-main cursor-not-allowed'
                                    : act.allowStackWithCoupon
                                    ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                                    : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber'
                                }`}
                                title={globalOff ? '全局矩阵已将「满减×优惠券」设为互斥，此处开关不生效' : '点击切换是否与优惠券同享'}
                              >
                                {globalOff
                                  ? '全局互斥策略覆盖 · 单活动开关失效'
                                  : act.allowStackWithCoupon
                                  ? '✓ 可与优惠券同享 (点击切换)'
                                  : '✕ 与优惠券互斥 (独享最优)'}
                              </button>
                            );
                          })()}

                          <span className="px-1.5 py-0.5 bg-page-bg text-text-body rounded-console">
                            {act.allowStackWithVIP ? '支持VIP会员叠加' : '不叠VIP'}
                          </span>

                          <span className="px-1.5 py-0.5 bg-page-bg text-text-body rounded-console">
                            渠道: {(act.applicableChannels || []).map((c) => (c === 'delivery' ? '外卖' : c === 'dine_in' ? '堂食' : '自提')).join('/') || '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleActivityRule(act.id)}
                        className={`h-8 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                          act.enabled
                            ? 'bg-signal-live-surface text-signal-live-text border-signal-live-border'
                            : 'bg-page-bg text-text-muted border-border-main'
                        }`}
                      >
                        {act.enabled ? (
                          <>
                            <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-live" />
                            活动进行中
                          </>
                        ) : (
                          '已暂停'
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteActivityRule(act.id)}
                        className="p-1.5 text-text-light-mono hover:text-signal-critical-text hover:bg-signal-critical-surface rounded-console cursor-pointer transition-colors"
                        title="删除活动"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: 优惠叠加与互斥规则矩阵 (Discount Stacking Matrix) */}
      {activeSubTab === 'stacking_matrix' && (
        <div className="space-y-4">
          <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-4">
            <div className="border-b border-border-main pb-3">
              <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-2">
                <Shuffle className="w-4 h-4 text-signal-sky-strong" />
                <span>全域优惠同享与互斥策略矩阵</span>
              </h3>
              <p className="font-label-sm text-text-muted mt-0.5">
                精细化配置「满减活动」、「优惠券」、「VIP会员折扣」和「支付立减」之间的同享与互斥规则，防止利润倒挂。
              </p>
            </div>

            {/* Matrix Rule Switches */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Card 1: 满减 ⟷ 优惠券 */}
              <div className="p-3.5 rounded-console border border-border-main bg-page-bg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-console bg-signal-amber-strong text-white flex items-center justify-center font-bold text-xs">
                      1
                    </div>
                    <div>
                      <div className="font-bold text-xs text-text-prominent">满减活动 与 优惠券 同享开关</div>
                      <div className="font-label-micro text-text-muted">控制活动满减能否与领取的优惠券同时抵扣</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateStackingSettings({
                        allowActivityStackCoupon: !stackingSettings.allowActivityStackCoupon
                      })
                    }
                    className={`px-2.5 py-1 rounded-console text-xs font-bold transition cursor-pointer border ${
                      stackingSettings.allowActivityStackCoupon
                        ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                        : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber'
                    }`}
                  >
                    {stackingSettings.allowActivityStackCoupon ? '✓ 允许同享' : '✕ 互斥(仅择一)'}
                  </button>
                </div>
                <p className="font-label-micro text-text-muted bg-card-bg p-2 rounded-console border border-border-main">
                  {stackingSettings.allowActivityStackCoupon
                    ? '已开启：顾客可同时享受阶梯满减与优惠券立减，刺激大单消费。'
                    : '已互斥：系统将在结算时自动比对满减与卡券，自动选择优惠金额最大的一项。'}
                </p>
              </div>

              {/* Card 2: 满减 ⟷ VIP会员权益 */}
              <div className="p-3.5 rounded-console border border-border-main bg-page-bg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-console bg-signal-amber-strong text-white flex items-center justify-center font-bold text-xs">
                      2
                    </div>
                    <div>
                      <div className="font-bold text-xs text-text-prominent">满减活动 与 VIP会员权益 同享</div>
                      <div className="font-label-micro text-text-muted">控制黑金/银卡VIP专享折扣是否叠满减</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateStackingSettings({
                        allowActivityStackVIP: !stackingSettings.allowActivityStackVIP
                      })
                    }
                    className={`px-2.5 py-1 rounded-console text-xs font-bold transition cursor-pointer border ${
                      stackingSettings.allowActivityStackVIP
                        ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                        : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber'
                    }`}
                  >
                    {stackingSettings.allowActivityStackVIP ? '✓ 允许同享' : '✕ 互斥'}
                  </button>
                </div>
                <p className="font-label-micro text-text-muted bg-card-bg p-2 rounded-console border border-border-main">
                  {stackingSettings.allowActivityStackVIP
                    ? '已开启：VIP会员享受专属尊享立减的同时仍可享受餐车阶梯满减。'
                    : '已互斥：VIP会员权益不可与大额满减同享。'}
                </p>
              </div>

              {/* Card 3: 优惠券 ⟷ VIP会员权益 */}
              <div className="p-3.5 rounded-console border border-border-main bg-page-bg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-console bg-dark-container text-white flex items-center justify-center font-bold text-xs">
                      3
                    </div>
                    <div>
                      <div className="font-bold text-xs text-text-prominent">优惠券 与 VIP会员权益 同享</div>
                      <div className="font-label-micro text-text-muted">控制会员在使用卡券时能否额外享受尊享减免</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateStackingSettings({
                        allowCouponStackVIP: !stackingSettings.allowCouponStackVIP
                      })
                    }
                    className={`px-2.5 py-1 rounded-console text-xs font-bold transition cursor-pointer border ${
                      stackingSettings.allowCouponStackVIP
                        ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                        : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber'
                    }`}
                  >
                    {stackingSettings.allowCouponStackVIP ? '✓ 允许同享' : '✕ 互斥'}
                  </button>
                </div>
                <p className="font-label-micro text-text-muted bg-card-bg p-2 rounded-console border border-border-main">
                  {stackingSettings.allowCouponStackVIP
                    ? '已开启：VIP会员可用券且享有VIP专享减免。'
                    : '已互斥：用券订单不享受VIP会员折扣。'}
                </p>
              </div>

              {/* Card 4: 支付立减 ⟷ 全域叠加 */}
              <div className="p-3.5 rounded-console border border-border-main bg-page-bg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-console bg-signal-live-strong text-white flex items-center justify-center font-bold text-xs">
                      4
                    </div>
                    <div>
                      <div className="font-bold text-xs text-text-prominent">支付渠道立减 全额叠加</div>
                      <div className="font-label-micro text-text-muted">微信/支付宝/银行卡立减是否为最终收银兜底叠减</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateStackingSettings({
                        allowPaymentStackAll: !stackingSettings.allowPaymentStackAll
                      })
                    }
                    className={`px-2.5 py-1 rounded-console text-xs font-bold transition cursor-pointer border ${
                      stackingSettings.allowPaymentStackAll
                        ? 'bg-signal-live-surface text-signal-live-strong border-signal-live-border'
                        : 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber'
                    }`}
                  >
                    {stackingSettings.allowPaymentStackAll ? '✓ 全额叠加' : '✕ 条件互斥'}
                  </button>
                </div>
                <p className="font-label-micro text-text-muted bg-card-bg p-2 rounded-console border border-border-main">
                  已开启：在完成所有营销减免后，顾客在支付阶段仍可享受银行或支付机构渠道立减（如-¥3.00）。
                </p>
              </div>
            </div>

            {/* Auto Pick Best Combo Switch */}
            <div className="p-3.5 rounded-console bg-signal-sky-surface border border-signal-sky-border flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-signal-sky-strong shrink-0" />
                <div>
                  <span className="font-bold text-xs text-signal-sky-strong block">
                    互斥时智能推荐与最优算价方案 (Auto-Pick Best Option)
                  </span>
                  <span className="font-label-sm text-signal-sky-strong/80">
                    当用户选中的活动与优惠券互斥时，系统智能模拟多套组合，自动选择帮顾客省钱最多的最优组合并向顾客提示。
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleUpdateStackingSettings({
                    autoPickBestCombo: !stackingSettings.autoPickBestCombo
                  })
                }
                className={`px-3 py-1 rounded-console text-xs font-bold cursor-pointer transition border ${
                  stackingSettings.autoPickBestCombo
                    ? 'bg-dark-container text-white border-deck-info'
                    : 'bg-card-bg text-signal-sky-strong border-signal-sky-border'
                }`}
              >
                {stackingSettings.autoPickBestCombo ? '✓ 智能最优解 (已启用)' : '手动选择'}
              </button>
            </div>
          </div>

          {/* Interactive Simulation Sandbox —— 本地演算，非前台真实订单 */}
          <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border-main pb-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-signal-live-text" />
                <span className="font-headline-sm text-text-prominent font-bold">算价沙盘（本地模拟）</span>
              </div>
              <span className="font-label-micro uppercase tracking-wider text-text-muted">按上方配置即时演算 · 本地计算，非前台真实订单</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">测试订单金额 (元)</label>
                <input
                  type="number"
                  value={simSpendSubtotal}
                  onChange={(e) => setSimSpendSubtotal(Math.max(0, Number(e.target.value)))}
                  className="w-full bg-page-bg border border-border-main rounded-console px-2.5 py-1.5 font-code-sm font-bold text-xs text-text-prominent"
                />
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">用餐场景</label>
                <select
                  value={simDiningMode}
                  onChange={(e) => setSimDiningMode(e.target.value as any)}
                  className="w-full bg-page-bg border border-border-main rounded-console px-2.5 py-1.5 text-xs text-text-prominent"
                >
                  <option value="delivery">外卖专送</option>
                  <option value="dine_in">餐车堂食</option>
                  <option value="pickup">到店自提</option>
                </select>
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">测试优惠券</label>
                <input
                  type="text"
                  value={simCouponCode}
                  onChange={(e) => setSimCouponCode(e.target.value)}
                  placeholder="如 UR-LUNCH10"
                  className="w-full bg-page-bg border border-border-main rounded-console px-2.5 py-1.5 text-xs text-text-prominent font-code-sm"
                />
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">VIP会员身份</label>
                <select
                  value={simIsVIP ? 'true' : 'false'}
                  onChange={(e) => setSimIsVIP(e.target.value === 'true')}
                  className="w-full bg-page-bg border border-border-main rounded-console px-2.5 py-1.5 text-xs text-text-prominent"
                >
                  <option value="true">黑金 VIP 会员</option>
                  <option value="false">普通注册顾客</option>
                </select>
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">支付渠道</label>
                <select
                  value={simPaymentMethod}
                  onChange={(e) => setSimPaymentMethod(e.target.value as any)}
                  className="w-full bg-page-bg border border-border-main rounded-console px-2.5 py-1.5 text-xs text-text-prominent"
                >
                  {/* 渠道立减金额读真实配置，不写死演示数字 */}
                  {paymentRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}{r.enabled && r.discountValue > 0 ? ` (配置立减¥${r.discountValue})` : ' (未配置立减)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Sandbox Output Banner */}
            <div className="bg-page-bg p-3.5 rounded-console border border-border-main space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-label-sm font-bold text-text-prominent">沙盘计算结果：</span>
                  <span className="px-2 py-0.5 bg-signal-live-surface text-signal-live-strong rounded-console font-label-sm font-bold">
                    {simResult.stackingExplanation}
                  </span>
                  {simResult.isAbusePrevented && (
                    <span className="px-2 py-0.5 bg-signal-amber-bg text-signal-amber-strong border border-signal-amber rounded-console font-label-micro font-bold">
                      ⚠ 风控已截断
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-label-sm text-text-muted">原价: ¥{simResult.subtotal.toFixed(2)}</span>
                  <span className="font-label-sm text-signal-critical-text font-bold">总优惠: -¥{simResult.cappedDiscount.toFixed(2)}</span>
                  <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-text-prominent">
                    实付: ¥{simResult.grandTotal.toFixed(2)}
                  </span>
                </div>
              </div>
              {simResult.isAbusePrevented && simResult.abuseReason && (
                <p className="font-label-micro text-signal-amber-strong">{simResult.abuseReason}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-label-sm">
                <div className="bg-card-bg p-2 rounded-console border border-border-main">
                  <span className="text-text-muted">自动满减：</span>
                  <span className="font-code-sm font-bold text-signal-amber-strong ml-1">
                    {simResult.activityDiscount > 0 ? `-¥${simResult.activityDiscount.toFixed(2)}` : '未触发'}
                  </span>
                </div>
                <div className="bg-card-bg p-2 rounded-console border border-border-main">
                  <span className="text-text-muted">优惠券抵扣：</span>
                  <span className="font-code-sm font-bold text-signal-sky-strong ml-1">
                    {simResult.couponDiscount > 0 ? `-¥${simResult.couponDiscount.toFixed(2)}` : '未使用'}
                  </span>
                </div>
                <div className="bg-card-bg p-2 rounded-console border border-border-main">
                  <span className="text-text-muted">VIP专享立减：</span>
                  <span className="font-code-sm font-bold text-signal-amber-strong ml-1">
                    {simResult.vipDiscount > 0 ? `-¥${simResult.vipDiscount.toFixed(2)}` : '无'}
                  </span>
                </div>
                <div className="bg-card-bg p-2 rounded-console border border-border-main">
                  <span className="text-text-muted">支付渠道立减：</span>
                  <span className="font-code-sm font-bold text-signal-live-text ml-1">
                    {simResult.paymentDiscount > 0 ? `-¥${simResult.paymentDiscount.toFixed(2)}` : '无'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: 支付渠道立减配置 */}
      {activeSubTab === 'payment' && (
        <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-border-main pb-3">
            <div>
              <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-signal-live-text" />
                <span>支付渠道立减补贴设置</span>
              </h3>
              <p className="font-label-sm text-text-muted mt-0.5">
                针对微信、支付宝、银行卡及企业签单等不同渠道，设置满额自动立减金额与封顶上限。
              </p>
            </div>
            <span className="font-label-micro uppercase tracking-wider text-text-muted font-code-sm bg-page-bg border border-border-main px-2 py-0.5 rounded-console">
              写入促销引擎 · 结算时读取
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {paymentRules.map((rule) => (
              <div
                key={rule.id}
                className={`p-space-md rounded-console border transition-colors space-y-space-sm ${
                  rule.enabled ? 'bg-card-bg border-border-main' : 'bg-page-bg border-border-main opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{rule.icon}</span>
                    <div>
                      <div className="font-label-md font-bold text-text-prominent flex items-center gap-1.5">
                        <span>{rule.name}</span>
                        <span className="font-label-micro font-normal text-signal-live-strong bg-signal-live-surface border border-signal-live-border px-1 rounded">
                          {rule.tag}
                        </span>
                      </div>
                      <p className="font-label-micro text-text-muted">{rule.description}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTogglePaymentRule(rule.id)}
                    className={`h-8 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                      rule.enabled
                        ? 'bg-signal-live-surface text-signal-live-text border-signal-live-border'
                        : 'bg-page-bg text-text-muted border-border-main'
                    }`}
                  >
                    {rule.enabled ? '已启用立减' : '已暂停'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-main font-code-sm font-label-sm">
                  <div>
                    <label className="font-label-micro text-text-muted font-sans block mb-0.5">满额门槛 (¥):</label>
                    <input
                      type="number"
                      value={rule.minThreshold}
                      disabled={!rule.enabled}
                      onChange={(e) => handleUpdatePaymentValue(rule.id, 'minThreshold', parseFloat(e.target.value) || 0)}
                      className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console focus:outline-none focus:border-dark-container font-code-sm font-bold text-text-prominent"
                    />
                  </div>
                  <div>
                    <label className="font-label-micro text-text-muted font-sans block mb-0.5">立减优惠 (¥):</label>
                    <input
                      type="number"
                      value={rule.discountValue}
                      disabled={!rule.enabled}
                      onChange={(e) => handleUpdatePaymentValue(rule.id, 'discountValue', parseFloat(e.target.value) || 0)}
                      className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console focus:outline-none focus:border-dark-container font-code-sm font-bold text-signal-live-strong"
                    />
                  </div>
                  <div>
                    <label className="font-label-micro text-text-muted font-sans block mb-0.5">封顶上限 (¥):</label>
                    <input
                      type="number"
                      value={rule.maxDiscountCap}
                      disabled={!rule.enabled}
                      onChange={(e) => handleUpdatePaymentValue(rule.id, 'maxDiscountCap', parseFloat(e.target.value) || 0)}
                      className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console focus:outline-none focus:border-dark-container font-code-sm font-bold text-text-prominent"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 5: 外卖起送门槛与剔除优惠结算规则配置 */}
      {activeSubTab === 'delivery_threshold' && (
        <div className="space-y-4">
          <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border-main pb-3 flex-wrap gap-2">
              <div>
                <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-2">
                  <Bike className="w-4 h-4 text-signal-sky-strong" />
                  <span>客户端外卖起送门槛与结算规则</span>
                </h3>
                <p className="font-label-sm text-text-body mt-0.5">
                  设置客户端外卖专送最低起送金额；起送判定已固定按「剔除优惠后的实付金额」校验（excludeDiscountsFromMinSpend）。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-label-micro font-code-sm font-bold bg-page-bg text-text-secondary border border-border-main px-2 py-0.5 rounded-console flex items-center gap-1" title={deliverySettings.updatedAt ? `最后保存：${deliverySettings.updatedAt}` : '尚未保存过'}>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{deliverySettings.updatedAt ? `已保存 ${deliverySettings.updatedAt}` : '未保存'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    handleUpdateDeliverySetting(DEFAULT_DELIVERY_SETTINGS, '已恢复系统默认外卖起送与结算规则');
                  }}
                  className="px-2 py-0.5 rounded-console border border-border-main text-text-muted hover:text-text-prominent hover:bg-page-bg font-label-sm flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>重置默认</span>
                </button>
              </div>
            </div>

            {/* Core Threshold Input Block */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="p-space-md bg-card-bg border border-border-main rounded-console space-y-space-sm lg:col-span-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-console bg-signal-live-strong text-white flex items-center justify-center font-bold text-sm">
                      ¥
                    </div>
                    <div>
                      <span className="font-bold text-sm text-text-prominent block">外卖专送起送结算金额</span>
                      <span className="font-label-sm text-text-muted">
                        低于此金额将禁止购物车结算并引导凑单
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-signal-live-text block">
                      ¥{deliverySettings.minDeliveryAmount.toFixed(2)}
                    </span>
                    <span className="font-label-sm text-text-body block">起送标准</span>
                  </div>
                </div>

                {/* Presets */}
                <div>
                  <label className="font-label-sm font-bold text-text-muted mb-1.5 block">
                    快捷推荐预设档位:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '无门槛', val: 0 },
                      { label: '¥20 起送', val: 20 },
                      { label: '¥30 起送', val: 30 },
                      { label: '¥35 起送', val: 35 },
                      { label: '¥48 起送', val: 48 },
                      { label: '¥58 起送', val: 58 },
                      { label: '¥88 起送', val: 88 }
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => handleUpdateDeliverySetting({ minDeliveryAmount: preset.val })}
                        className={`h-8 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider transition-colors cursor-pointer border ${
                          deliverySettings.minDeliveryAmount === preset.val
                            ? 'bg-dark-container text-white border-dark-container'
                            : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg hover:text-text-prominent'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="font-label-sm text-text-muted">自定义:</span>
                    <span className="font-label-sm text-text-light-mono">¥</span>
                    <input
                      type="number"
                      min="0"
                      value={draftDelivery.minDeliveryAmount ?? String(deliverySettings.minDeliveryAmount)}
                      onChange={(e) => setDraftDelivery((d) => ({ ...d, minDeliveryAmount: e.target.value }))}
                      onBlur={() => commitDeliveryNumber('minDeliveryAmount', `外卖起送结算金额已更新为 ¥${Number(draftDelivery.minDeliveryAmount).toFixed(2)}（已同步至客户端）`)}
                      className="w-20 h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent text-center focus:outline-none focus:border-dark-container"
                    />
                  </div>
                </div>
              </div>

              {/* Box 2: 配送费与包邮门槛 */}
              <div className="p-4 bg-page-bg border border-border-main rounded-console space-y-3 flex flex-col justify-between">
                <div>
                  <span className="font-bold text-xs text-text-prominent block">配送服务费与满额包邮</span>
                  <p className="font-label-micro text-text-muted mt-0.5">
                    设置基础配送运费及满额免配送费阶梯
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-prominent">基础配送费:</span>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-text-light-mono">¥</span>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={draftDelivery.deliveryFee ?? String(deliverySettings.deliveryFee)}
                        onChange={(e) => setDraftDelivery((d) => ({ ...d, deliveryFee: e.target.value }))}
                        onBlur={() => commitDeliveryNumber('deliveryFee', `基础配送费已更新为 ¥${Number(draftDelivery.deliveryFee).toFixed(2)}（已同步至客户端）`)}
                        className="w-16 h-8 px-1 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent text-center focus:outline-none focus:border-dark-container"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-prominent">满额免配送费:</span>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-text-light-mono">¥</span>
                      <input
                        type="number"
                        min="0"
                        max="999"
                        value={draftDelivery.freeDeliveryThreshold ?? String(deliverySettings.freeDeliveryThreshold)}
                        onChange={(e) => setDraftDelivery((d) => ({ ...d, freeDeliveryThreshold: e.target.value }))}
                        onBlur={() => commitDeliveryNumber('freeDeliveryThreshold', `满额免配送费门槛已更新为 ¥${Number(draftDelivery.freeDeliveryThreshold).toFixed(2)}（已同步至客户端）`)}
                        className="w-16 h-8 px-1 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent text-center focus:outline-none focus:border-dark-container"
                      />
                    </div>
                  </div>

                  {/* 2026-11-12：VIP 立减改为可配置项（此前顾客端写死 3 元、落库写死 5 元，口径不一） */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-prominent">
                      VIP 专享立减:
                      <span className="ml-1 font-label-micro text-text-light-mono">0 = 不启用</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-text-light-mono">¥</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={draftDelivery.vipDiscount ?? String(deliverySettings.vipDiscount ?? 0)}
                        onChange={(e) => setDraftDelivery((d) => ({ ...d, vipDiscount: e.target.value }))}
                        onBlur={() => commitDeliveryNumber('vipDiscount', `VIP 专享立减已更新为 ¥${Number(draftDelivery.vipDiscount).toFixed(2)}（已同步至客户端）`)}
                        className="w-16 h-8 px-1 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent text-center focus:outline-none focus:border-dark-container"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 6: 防叠加风控保护 */}
      {activeSubTab === 'anti_abuse' && (
        <div className="bg-card-bg rounded-console border border-border-main p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-border-main pb-3">
            <div>
              <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-signal-critical" />
                <span>防过度叠加与薅羊毛风控引擎</span>
              </h3>
              <p className="font-label-sm text-text-muted mt-0.5">
                设置整单最大折扣比例截断、最低实付兜底保护等风控规则，保障餐车经营利润安全。
              </p>
            </div>
            <span className="font-label-micro uppercase font-bold tracking-wider bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border px-2 py-0.5 rounded-console inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-critical" />
              结算实时生效
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-space-md rounded-console border border-border-main bg-page-bg space-y-space-xs">
              <label className="block font-label-micro uppercase tracking-wider text-text-muted font-bold">整单最大折扣比例截断</label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="0.9"
                value={draftAntiAbuse.maxDiscountRatio ?? String(antiAbuseConfig.maxDiscountRatio)}
                onChange={(e) => setDraftAntiAbuse((d) => ({ ...d, maxDiscountRatio: e.target.value }))}
                onBlur={() => commitAntiAbuseNumber('maxDiscountRatio')}
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent focus:outline-none focus:border-dark-container"
              />
              <p className="font-label-micro text-text-muted">
                例如 0.65 表示无论如何多重叠加，优惠总额不得超过订单金额的 65%，确保实付至少保留 35%。
              </p>
            </div>

            <div className="p-space-md rounded-console border border-border-main bg-page-bg space-y-space-xs">
              <label className="block font-label-micro uppercase tracking-wider text-text-muted font-bold">特惠单最低实付兜底金额 (¥)</label>
              <input
                type="number"
                step="0.5"
                min="0.01"
                value={draftAntiAbuse.minPayAmount ?? String(antiAbuseConfig.minPayAmount)}
                onChange={(e) => setDraftAntiAbuse((d) => ({ ...d, minPayAmount: e.target.value }))}
                onBlur={() => commitAntiAbuseNumber('minPayAmount')}
                className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-signal-live-strong focus:outline-none focus:border-dark-container"
              />
              <p className="font-label-micro text-text-muted">
                严禁 0 元免单或负数订单，即使优惠券面额超出，实付也必须保留此兜底金额。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB: 核销流水（实时） */}
      {activeSubTab === 'redemption_log' && (
        <CouponRedemptionLogView coupons={logCoupons} showToast={showToast} />
      )}

      {/* SUBTAB 7: 全系统二维码与扫码枪完整性检测中心 */}
      {activeSubTab === 'qr_diagnostics' && (
        <div className="bg-card-bg rounded-console border border-border-main p-3 sm:p-4">
          <QrAndScannerDiagnosticView showToast={showToast} />
        </div>
      )}

      {/* MODAL: Create New Activity */}
      {isAddActivityOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setIsAddActivityOpen(false); }}
        >
          <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in fade-in zoom-in-95 duration-fast my-6">
            <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <Flame className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">新建自动满减与营销活动</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddActivityOpen(false)}
                className="text-white/60 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-space-md space-y-space-sm max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">活动名称 *</label>
                <input
                  type="text"
                  value={newActName}
                  onChange={(e) => setNewActName(e.target.value)}
                  placeholder="如：晚市阶梯满减"
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm font-bold text-text-prominent placeholder:text-text-light-mono placeholder:font-normal focus:outline-none focus:border-dark-container"
                />
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">活动优惠模式</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewActType('tiered_threshold')}
                    className={`p-2 rounded-console border text-left cursor-pointer transition ${
                      newActType === 'tiered_threshold'
                        ? 'bg-dark-container text-white border-dark-container font-bold'
                        : 'bg-page-bg border-border-main text-text-secondary'
                    }`}
                  >
                    <div className="text-xs">多阶梯满减 (推荐)</div>
                    <div className="font-label-micro font-normal mt-0.5">满50减6, 满100减15...</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewActType('every_threshold')}
                    className={`p-2 rounded-console border text-left cursor-pointer transition ${
                      newActType === 'every_threshold'
                        ? 'bg-dark-container text-white border-dark-container font-bold'
                        : 'bg-page-bg border-border-main text-text-secondary'
                    }`}
                  >
                    <div className="text-xs">每满减 (聚餐狂欢)</div>
                    <div className="font-label-micro font-normal mt-0.5">每满50减5，上不封顶</div>
                  </button>
                </div>
              </div>

              {/* Tiers configuration */}
              {newActType === 'tiered_threshold' && (
                <div className="space-y-2 bg-page-bg p-3 rounded-console border border-border-main">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-text-prominent">阶梯档位配置：</span>
                    <button
                      type="button"
                      onClick={() => {
                        const last = newActTiers[newActTiers.length - 1];
                        const th = Math.max(0, Number(last?.threshold) || 0) + 50;
                        const cut = Math.max(0, Number(last?.cutAmount) || 0) + 9;
                        setNewActTiers([...newActTiers, { threshold: th, cutAmount: cut, label: `满${th}减${cut}` }]);
                      }}
                      className="font-label-micro text-signal-sky-strong font-bold hover:underline cursor-pointer"
                    >
                      + 增加阶梯
                    </button>
                  </div>

                  {newActTiers.map((t, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="font-label-sm text-text-muted w-12">第{idx + 1}档:</span>
                      <div className="flex items-center gap-1">
                        <span className="font-label-sm">满</span>
                        <input
                          type="number"
                          value={t.threshold}
                          onChange={(e) => {
                            const updated = [...newActTiers];
                            updated[idx].threshold = Number(e.target.value);
                            updated[idx].label = `满${updated[idx].threshold}减${updated[idx].cutAmount}`;
                            setNewActTiers(updated);
                          }}
                          className="w-16 h-8 px-1 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-text-prominent text-center focus:outline-none focus:border-dark-container"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-label-sm">减</span>
                        <input
                          type="number"
                          value={t.cutAmount}
                          onChange={(e) => {
                            const updated = [...newActTiers];
                            updated[idx].cutAmount = Number(e.target.value);
                            updated[idx].label = `满${updated[idx].threshold}减${updated[idx].cutAmount}`;
                            setNewActTiers(updated);
                          }}
                          className="w-16 h-8 px-1 bg-card-bg border border-border-main rounded-console font-code-sm font-bold text-signal-critical-text text-center focus:outline-none focus:border-dark-container"
                        />
                      </div>
                      {newActTiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setNewActTiers(newActTiers.filter((_, i) => i !== idx))}
                          className="text-signal-critical hover:text-signal-critical-strong p-1 cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Stacking settings */}
              <div className="space-y-2 pt-1 border-t border-border-main">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm font-medium text-text-prominent">是否允许与优惠券同享</span>
                  <input
                    type="checkbox"
                    checked={newActAllowCoupon}
                    onChange={(e) => setNewActAllowCoupon(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-label-sm font-medium text-text-prominent">是否允许与VIP会员立减同享</span>
                  <input
                    type="checkbox"
                    checked={newActAllowVIP}
                    onChange={(e) => setNewActAllowVIP(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label-sm text-text-muted font-medium mb-1">活动说明与标语</label>
                <input
                  type="text"
                  value={newActDescription}
                  onChange={(e) => setNewActDescription(e.target.value)}
                  className="w-full h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container"
                />
              </div>
            </div>

            <div className="bg-page-bg px-space-md py-space-sm border-t border-border-main flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddActivityOpen(false)}
                className="h-8 px-3 rounded-console bg-card-bg text-text-secondary border border-border-main hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddActivity}
                className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>立即发布活动</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
