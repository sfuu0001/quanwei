import { publishDomainChange } from '../../utils/realtimeSync';
import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Truck,
  FileText,
  MapPin,
  Activity,
  Ticket,
  Save,
  Radio,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  Sliders,
  Battery,
  Thermometer,
  Zap,
  Plus,
  Image as ImageIcon,
  Upload,
  RefreshCw,
  Eye,
  Camera
} from 'lucide-react';
import {
  TruckLocationConfig,
  saveTruckConfig,
  getAllTruckConfigs,
  todayDateKey,
  TruckHardwareStatus
} from '../../utils/truckLocationEngine';
import {
  getAnnouncements,
  publishAnnouncement,
  deleteAnnouncement,
  isAnnouncementActive
} from '../../utils/announcementHistory';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { getTruckEntryConfig, saveTruckEntryConfig } from '../../utils/truckEntryConfig';
import { EntryLayoutDesigner } from './EntryLayoutDesigner';
import { EntryThemeCustomizer } from './EntryThemeCustomizer';
import { factoryResetEntry } from '../../utils/entryFactoryReset';
import { getTruckSchedule, type ScheduleMonth } from '../../data/truckSchedules';
import { CouponItem } from '../../types/coupon';

interface TruckQuickConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  truckId: string;
  onSaved?: (updatedConfig: TruckLocationConfig) => void;
}

export const TruckQuickConfigModal: React.FC<TruckQuickConfigModalProps> = ({
  isOpen,
  onClose,
  truckId,
  onSaved
}) => {
  const [activeTab, setActiveTab] = useState<'brand_logo' | 'card_bg' | 'announcement' | 'station' | 'telemetry' | 'coupons' | 'entry'>('brand_logo');
  const [currentTruck, setCurrentTruck] = useState<TruckLocationConfig | null>(null);

  // Logo & Brand states
  const [logoUrl, setLogoUrl] = useState('');
  const [logoInputText, setLogoInputText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 2026-11-19 卡片背景图（按车独立）：食客端车队瓦片 / 展开详情 / 全息大卡共用
  const [cardBgUrl, setCardBgUrl] = useState('');
  const [cardBgInputText, setCardBgInputText] = useState('');
  const [cardBgOverlay, setCardBgOverlay] = useState(88); // 白色遮罩强度 %
  const [cardBgBlur, setCardBgBlur] = useState(0); // 背景虚化 px
  const cardBgFileRef = useRef<HTMLInputElement>(null);

  // Form states
  const [chefAnnouncement, setChefAnnouncement] = useState('');
  const [locationName, setLocationName] = useState('');
  const [parkingSpotDetail, setParkingSpotDetail] = useState('');
  const [businessHours, setBusinessHours] = useState('');
  const [minDeliveryAmount, setMinDeliveryAmount] = useState(35);
  const [baseDeliveryFee, setBaseDeliveryFee] = useState(5);
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(3.0);
  const [stationNotice, setStationNotice] = useState('');

  // Hardware states
  const [holdingCabinetTemp, setHoldingCabinetTemp] = useState(70);
  const [coldStorageTemp, setColdStorageTemp] = useState(4);
  const [batteryLevel, setBatteryLevel] = useState(92);
  const [gpsSatellites, setGpsSatellites] = useState(18);
  const [queueOrders, setQueueOrders] = useState(2);
  const [powerStatus, setPowerStatus] = useState<'normal' | 'charging' | 'low'>('normal');
  const [sanitationLevel, setSanitationLevel] = useState('A级 · 今日已封签消杀');

  // Coupon states
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [showAddCoupon, setShowAddCoupon] = useState(false);
  const [newCouponTitle, setNewCouponTitle] = useState('');
  const [newCouponAmount, setNewCouponAmount] = useState(10);
  const [newCouponMinSpend, setNewCouponMinSpend] = useState(50);

  // 2026-11-29 食客首屏配置（卖点 / 营业时间 / Hero 主图 / 出摊排期）
  const [entrySellingPoints, setEntrySellingPoints] = useState('现熬汤底,手工碱面');
  const [entryOpenHours, setEntryOpenHours] = useState('10:30 - 22:30');
  const [entryHeroImage, setEntryHeroImage] = useState('/img/hero/landing-hero.webp?v=1');
  const [entryScheduleText, setEntryScheduleText] = useState('');
  // 2026-12-01 P3：今日限量碗数（空 = 不展示碗数条）与堂食角标随排班自动（显式开关，默认关）
  const [entryDailyLimit, setEntryDailyLimit] = useState('');
  const [entryAutoStatus, setEntryAutoStatus] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 2026-11-11 营业时间增强（今日临时调整 / 周计划）与通告历史
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideHours, setOverrideHours] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [weeklyEnabled, setWeeklyEnabled] = useState(false);
  const [weeklyHoursState, setWeeklyHoursState] = useState<
    Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', string>>
  >({});
  const [announcementExpiresAt, setAnnouncementExpiresAt] = useState('');
  const [historyTick, setHistoryTick] = useState(0); // 历史列表增删后触发重渲染

  const WEEK_EDIT_LABELS: Array<{ key: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'; label: string }> = [
    { key: 'mon', label: '周一' },
    { key: 'tue', label: '周二' },
    { key: 'wed', label: '周三' },
    { key: 'thu', label: '周四' },
    { key: 'fri', label: '周五' },
    { key: 'sat', label: '周六' },
    { key: 'sun', label: '周日' }
  ];

  // 官方预设徽标候选
  const PRESET_LOGOS = [
    {
      name: '黑曜石·极简炭烤',
      url: '/img/e6d3cd09dcc4.webp'
    },
    {
      name: '冷萃咖啡·商务专享',
      url: '/img/e40cf8476d37.webp'
    },
    {
      name: '水岸夜市·气泡特饮',
      url: '/img/85bd707e8717.webp'
    },
    {
      name: '24H专送·和牛汉堡',
      url: '/img/7fe55dfdf9a2.webp'
    },
    {
      name: '日式居酒·极速出餐',
      url: '/img/dd434d885e3c.webp'
    },
    {
      name: '精酿特饮·露营先锋',
      url: '/img/df3efcdfdc3b.webp'
    }
  ];

  useEffect(() => {
    if (!isOpen) return;
    const all = getAllTruckConfigs();
    const target = all.find((t) => t.id === truckId) || all[0];
    if (target) {
      setCurrentTruck(target);
      const activeLogo = target.logo || target.image || PRESET_LOGOS[0].url;
      setLogoUrl(activeLogo);
      setLogoInputText(activeLogo);
      // 卡片背景图回填（Base64 不回显进输入框，避免几万字符糊满界面）
      const bg = target.cardBackground;
      setCardBgUrl(bg?.url || '');
      setCardBgInputText(bg?.url && !bg.url.startsWith('data:') ? bg.url : '');
      setCardBgOverlay(Math.round((bg?.overlay ?? 0.88) * 100));
      setCardBgBlur(Math.max(0, Math.min(12, bg?.blur ?? 0)));
      setChefAnnouncement(target.chefAnnouncement || '');
      setLocationName(target.locationName || '');
      setParkingSpotDetail(target.parkingSpotDetail || '');
      setBusinessHours(target.businessHours || '10:30 - 22:30');
      setMinDeliveryAmount(target.minDeliveryAmount ?? 35);
      setBaseDeliveryFee(target.baseDeliveryFee ?? 5);
      setDeliveryRadiusKm(target.deliveryRadiusKm ?? 3.0);
      setStationNotice(target.stationNotice || '');

      // 2026-11-11 回填：今日临时调整 / 周计划 / 通告有效期（过期覆盖自动清空表单）
      const today = todayDateKey();
      const ov = target.businessHoursOverride;
      const ovToday = Boolean(ov && ov.date === today && ov.hours);
      setOverrideEnabled(ovToday);
      setOverrideHours(ovToday ? ov!.hours : '');
      setOverrideReason(ovToday ? ov!.reason || '' : '');
      setWeeklyEnabled(Boolean(target.weeklyHours && Object.keys(target.weeklyHours).length > 0));
      setWeeklyHoursState(target.weeklyHours || {});
      setAnnouncementExpiresAt(
        target.chefAnnouncementExpiresAt ? target.chefAnnouncementExpiresAt.slice(0, 16) : ''
      );

      const hw = target.hardwareStatus || {
        holdingCabinetTemp: 70,
        coldStorageTemp: 4,
        batteryLevel: 92,
        gpsSatellites: 18,
        queueOrders: 2,
        powerStatus: 'normal',
        sanitationLevel: 'A级 · 今日已封签消杀'
      };
      setHoldingCabinetTemp(hw.holdingCabinetTemp);
      setColdStorageTemp(hw.coldStorageTemp);
      setBatteryLevel(hw.batteryLevel);
      setGpsSatellites(hw.gpsSatellites);
      setQueueOrders(hw.queueOrders);
      setPowerStatus(hw.powerStatus || 'normal');
      setSanitationLevel(hw.sanitationLevel || 'A级 · 今日已封签消杀');
    }

    // 2026-11-29 食客首屏配置回填（未配置时用当前排期作为编辑基线）
    const entryCfg = getTruckEntryConfig(truckId);
    setEntrySellingPoints((entryCfg.sellingPoints || ['现熬汤底', '手工碱面']).join(','));
    setEntryOpenHours(entryCfg.openHours || target?.businessHours || '10:30 - 22:30');
    setEntryHeroImage(entryCfg.heroImage || '/img/hero/landing-hero.webp?v=1');
    setEntryScheduleText(JSON.stringify(entryCfg.schedule || getTruckSchedule(truckId), null, 2));
    setEntryDailyLimit(entryCfg.dailyLimit !== undefined ? String(entryCfg.dailyLimit) : '');
    setEntryAutoStatus(entryCfg.autoStatusFromSchedule === true);

    // Load coupons
    const merchantCoupons = safeGetStorage<CouponItem[]>('obsidian_merchant_coupons', []);
    setCoupons(merchantCoupons);
  }, [isOpen, truckId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // 本地文件上传与压缩为 Data URL
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('⚠️ 请上传图片文件 (JPG / PNG / WEBP / SVG)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (readerEvent) => {
      const img = new window.Image();
      img.onload = () => {
        // 创建 Canvas 进行智能等比缩放
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 400; // 400x400 超清规格
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
          setLogoUrl(compressedDataUrl);
          setLogoInputText(compressedDataUrl.slice(0, 48) + '... (本地上传图像已压缩)');
          showToast('✅ 图片已成功导入并压缩，点击下方保存即可全网生效！');
        }
      };
      img.src = readerEvent.target?.result as string;
    };
    reader.readAsDataURL(file);

    e.target.value = '';
  };

  // 2026-11-19 卡片背景图：本地压缩到 720px 宽（卡片实宽 199~812 CSS px，2x DPR 足够清晰）
  const handleCardBgFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('⚠️ 请选择图片文件 (JPG / PNG / WEBP)');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      showToast('⚠️ 图片超过 6MB，请先在手机/电脑里压一压再传');
      return;
    }
    const reader = new FileReader();
    reader.onload = (readerEvent) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_W = 720;
        const MAX_H = 540;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_W) { height = Math.round((height * MAX_W) / width); width = MAX_W; }
        } else {
          if (height > MAX_H) { width = Math.round((width * MAX_H) / height); height = MAX_H; }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 220 * 1024) {
          // 极端长图兜底：再压一档，避免 localStorage 与实时通道被撑爆
          const ctx2 = canvas.getContext('2d');
          if (ctx2) {
            canvas.width = Math.round(width * 0.72);
            canvas.height = Math.round(height * 0.72);
            ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
            setCardBgUrl(canvas.toDataURL('image/jpeg', 0.72));
          }
        } else {
          setCardBgUrl(dataUrl);
        }
        setCardBgInputText('（已上传本地图片并压缩）');
        showToast('✅ 背景图已导入，可拖动下方遮罩滑杆调整清晰度，保存后食客端即时生效');
      };
      img.src = readerEvent.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveAndBroadcast = () => {
    if (!currentTruck) return;
    setIsSaving(true);

    const updatedHardware: TruckHardwareStatus = {
      holdingCabinetTemp: Number(holdingCabinetTemp) || 70,
      coldStorageTemp: Number(coldStorageTemp) || 4,
      batteryLevel: Math.min(100, Math.max(0, Number(batteryLevel) || 90)),
      gpsSatellites: Math.max(0, Number(gpsSatellites) || 16),
      queueOrders: Math.max(0, Number(queueOrders) || 0),
      powerStatus,
      sanitationLevel,
      voltage: 220
    };

    const finalLogo = logoUrl.trim() || currentTruck.logo || currentTruck.image || PRESET_LOGOS[0].url;

    const updatedConfig: Partial<TruckLocationConfig> & { id: string } = {
      id: currentTruck.id,
      logo: finalLogo,
      image: finalLogo,
      chefAnnouncement: chefAnnouncement.trim(),
      chefAnnouncementExpiresAt: announcementExpiresAt
        ? new Date(announcementExpiresAt).toISOString()
        : undefined,
      locationName: locationName.trim() || currentTruck.locationName,
      parkingSpotDetail: parkingSpotDetail.trim(),
      businessHours: businessHours.trim(),
      // 2026-11-11：今日临时调整（仅当天生效，次日自动回退）与周计划
      businessHoursOverride:
        overrideEnabled && overrideHours.trim()
          ? { date: todayDateKey(), hours: overrideHours.trim(), reason: overrideReason.trim() || undefined }
          : undefined,
      weeklyHours: weeklyEnabled ? weeklyHoursState : undefined,
      minDeliveryAmount: Number(minDeliveryAmount) || 35,
      baseDeliveryFee: Number(baseDeliveryFee) || 0,
      deliveryRadiusKm: Number(deliveryRadiusKm) || 3.0,
      stationNotice: stationNotice.trim(),
      // 2026-11-19：卡片背景图（空 URL = 清除该车背景，食客端回落到纯白卡片）
      cardBackground: cardBgUrl.trim()
        ? {
            url: cardBgUrl.trim(),
            overlay: Math.min(96, Math.max(50, cardBgOverlay)) / 100,
            blur: Math.min(12, Math.max(0, cardBgBlur)),
            updatedAt: new Date().toISOString()
          }
        : undefined,
      hardwareStatus: updatedHardware,
      updatedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };

    saveTruckConfig(updatedConfig);

    // 2026-11-29 食客首屏配置：卖点/时间/主图/排期，保存后食客入口页实时联动
    let scheduleData: ScheduleMonth[] | undefined;
    let scheduleError = false;
    try {
      const parsed = JSON.parse(entryScheduleText);
      if (Array.isArray(parsed)) scheduleData = parsed as ScheduleMonth[];
      else scheduleError = true;
    } catch { scheduleError = true; }
    saveTruckEntryConfig(truckId, {
      sellingPoints: entrySellingPoints.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
      openHours: entryOpenHours.trim() || '10:30 - 22:30',
      heroImage: entryHeroImage.trim(),
      dailyLimit: entryDailyLimit.trim() ? Number(entryDailyLimit.trim()) : undefined,
      autoStatusFromSchedule: entryAutoStatus,
      ...(scheduleData ? { schedule: scheduleData } : {})
    });

    // 2026-11-11：通告改为「追加历史」——内容变化才归档，避免重复点保存刷屏
    const annText = chefAnnouncement.trim();
    if (annText && annText !== (currentTruck.chefAnnouncement || '')) {
      publishAnnouncement(currentTruck.id, annText, {
        expiresAt: announcementExpiresAt ? new Date(announcementExpiresAt).toISOString() : undefined
      });
      setHistoryTick((t) => t + 1);
    }
    setIsSaving(false);
    showToast(scheduleError
      ? '⚠️ 已保存，但排期 JSON 格式有误，排期未更新'
      : '✨ Logo、通告、工况、卡片背景与食客首屏配置已全网热更新生效！');

    const fresh = getAllTruckConfigs().find((t) => t.id === currentTruck.id);
    if (fresh) {
      setCurrentTruck(fresh);
      if (onSaved) onSaved(fresh);
    }

    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleApplyPresetNotice = (text: string) => {
    setChefAnnouncement(text);
  };

  const handleAddCustomCoupon = () => {
    if (!newCouponTitle.trim()) return;
    const newCoupon: CouponItem = {
      id: `cpn-custom-${Date.now()}`,
      code: `UR-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      title: newCouponTitle.trim(),
      subtitle: `${currentTruck?.name || '流动餐车'} 专属特惠立减券`,
      couponType: 'no_threshold',
      discountValue: newCouponAmount,
      minSpend: newCouponMinSpend,
      truckScopeType: 'specific_trucks',
      applicableTruckIds: [currentTruck?.id || 'truck-01'],
      applicableTruckNames: [currentTruck?.name || '指定餐车'],
      antiBrushEnabled: true,
      maxUniversalBurnLimit: 200,
      scopeType: 'all_dishes',
      timeSlotType: 'all_day',
      timeSlotLabel: '全天通用',
      dayRestriction: 'all_week',
      dayRestrictionLabel: '全周有效',
      designStyle: 'minimal_silver',
      badgeText: '专属特惠',
      themeColor: '#2b593f',
      totalQuantity: 500,
      issuedCount: 120,
      usedCount: 45,
      status: 'active',
      expireDate: '2026-10-31',
      createdAt: new Date().toISOString().slice(0, 10)
    };

    const updated = [newCoupon, ...coupons];
    safeSetStorage('obsidian_merchant_coupons', updated);
    publishDomainChange('marketing', { coupons: updated });
    setCoupons(updated);
    setShowAddCoupon(false);
    setNewCouponTitle('');
    showToast('已新增并绑定当前餐车专属优惠券！');
  };

  if (!isOpen || !currentTruck) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#001020]/60 backdrop-blur-xs animate-in fade-in duration-normal">
      <div className="bg-white rounded-2xl border border-[#E2E2DF]/90 shadow-2xl max-w-xl lg:max-w-3xl w-full flex flex-col max-h-[90vh] overflow-hidden">
        {/* 顶部标题栏 */}
        <div className="p-3.5 sm:px-4 sm:py-3.5 border-b border-[#F6F6F4] flex items-center justify-between bg-[#FCFCFB]/50">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc]/80 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs sm:text-sm font-bold text-[#111827] truncate">
                  商家端实时控制台 · {currentTruck.name}
                </h3>
                <span className="text-[10px] font-bold px-1.5 py-0.2 bg-[#F6F6F4] text-[#5A5854] rounded border border-[#E2E2DF] shrink-0">
                  {currentTruck.id}
                </span>
              </div>
              <p className="text-[10px] text-[#71767B] truncate">
                修改后一键全网热更新，食客端及协同联络室实时同步
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border border-[#E2E2DF] hover:bg-[#F6F6F4] text-[#71767B] hover:text-[#111827] flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 极简白底分段控制器 (统一遵循 AGENTS.md 规范) */}
        <div className="p-2 sm:px-4 bg-[#FCFCFB]/30 border-b border-[#F6F6F4]">
          <div className="flex items-center justify-start gap-1.5 overflow-x-auto scrollbar-none py-0.5">
            {[
              { id: 'brand_logo', label: '品牌与Logo', icon: ImageIcon },
              { id: 'card_bg', label: '卡片背景图', icon: Camera },
              { id: 'announcement', label: '主厨通告热更新', icon: FileText },
              { id: 'station', label: '真实驻点营运', icon: MapPin },
              { id: 'telemetry', label: '车载硬件工况', icon: Activity },
              { id: 'coupons', label: '专属福利卡券', icon: Ticket },
              { id: 'entry', label: '食客首屏', icon: Sparkles }
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer border ${
                    isSelected
                      ? 'bg-white text-[#244c35] border-[#2b593f] ring-1.5 ring-[#2b593f]/15 shadow-xs font-bold'
                      : 'bg-white text-[#5A5854] border-[#E2E2DF]/90 hover:bg-[#FCFCFB] hover:text-[#111827]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#244c35]' : 'text-[#8A9096]'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 模态框主体内容 */}
        <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-3.5 text-xs">
          {/* TAB 0: 品牌与Logo 自定义上传 */}
          {activeTab === 'brand_logo' && (
            <div className="space-y-4">
              {/* 隐藏的本地文件 input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />

              {/* 顶层主视口：当前生效 Logo 与 多重拟真效果预览 */}
              <div className="p-3.5 rounded-xl border border-[#E2E2DF] bg-[#FCFCFB]/60 flex flex-col sm:flex-row items-center gap-4">
                <div className="flex items-center gap-3 shrink-0">
                  {/* 1. 圆形拟态头像 (消息列表与聊天室气泡) */}
                  <div className="text-center">
                    <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#2b593f]/40 p-0.5 shadow-sm bg-white relative group">
                      <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                        src={logoUrl}
                        alt="Logo Preview"
                        className="w-full h-full object-cover rounded-full"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = PRESET_LOGOS[0].url;
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute inset-0 bg-black/40 text-white rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-[9px] font-bold"
                      >
                        <Camera className="w-3.5 h-3.5 mb-0.5" />
                        <span>更换</span>
                      </button>
                    </div>
                    <span className="text-[10px] text-[#71767B] font-medium block mt-1">联络室头像</span>
                  </div>

                  {/* 2. 圆角矩形卡片 (消息会话列表与餐车条) */}
                  <div className="text-center">
                    <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E2E2DF] p-0.5 shadow-2xs bg-white relative group">
                      <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                        src={logoUrl}
                        alt="Logo Preview Box"
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = PRESET_LOGOS[0].url;
                        }}
                      />
                      <span className="absolute bottom-0 right-0 bg-[#244c35] text-white text-[8px] font-bold px-1 rounded-tl">
                        当前
                      </span>
                    </div>
                    <span className="text-[10px] text-[#71767B] font-medium block mt-1">消息入口</span>
                  </div>
                </div>

                {/* 描述与核心操作 */}
                <div className="flex-1 min-w-0 space-y-2 text-left">
                  <div>
                    <h4 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                      <span>{currentTruck.name} · 专属品牌徽标</span>
                      <span className="text-[9px] font-semibold bg-[#dfe9dc] text-[#1f4230] px-1.5 py-0.2 rounded">
                        实时全网接线
                      </span>
                    </h4>
                    <p className="text-[10.5px] text-[#71767B] mt-0.5">
                      支持本地文件快速压缩上传，全网同步至食客端餐车Banner、消息入口会话列表及实时联络室。
                    </p>
                  </div>

                  {/* 上传与重置双按钮 */}
                  <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3.5 rounded-lg bg-[#244c35] hover:bg-[#1f4230] text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>从本地选取图片上传</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const fallback = PRESET_LOGOS[0].url;
                        setLogoUrl(fallback);
                        setLogoInputText(fallback);
                        showToast('已重置为官方默认黑曜石徽标');
                      }}
                      className="h-8 px-3 rounded-lg border border-[#E2E2DF] bg-white hover:bg-[#F6F6F4] text-[#5A5854] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                    >
                      <RefreshCw className="w-3 h-3 text-[#8A9096]" />
                      <span>恢复默认</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 手动输入网络图片链接 */}
              <div>
                <label className="block text-[11.5px] font-bold text-[#111827] mb-1">
                  或直接填入图床/网络图片 URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={logoInputText}
                    onChange={(e) => {
                      setLogoInputText(e.target.value);
                      if (e.target.value.trim().startsWith('http') || e.target.value.trim().startsWith('data:')) {
                        setLogoUrl(e.target.value.trim());
                      }
                    }}
                    placeholder="https://... 或直接点击上方上传本地图片"
                    className="flex-1 h-8 px-3 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none bg-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (logoInputText.trim()) {
                        setLogoUrl(logoInputText.trim());
                        showToast('已更新预览图');
                      }
                    }}
                    className="h-8 px-3 rounded-lg border border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#5A5854] text-[11px] font-bold shrink-0 cursor-pointer shadow-2xs"
                  >
                    应用
                  </button>
                </div>
              </div>

              {/* 官方精选餐车品牌徽标一键选用 */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11.5px] font-bold text-[#111827] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#c26d00]" />
                    <span>官方精选工控极简徽标 (点击一键换用)</span>
                  </span>
                  <span className="text-[10px] text-[#8A9096]">免上传即点即用</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PRESET_LOGOS.map((item, idx) => {
                    const isPicked = logoUrl === item.url;
                    return (
                      <div
                        key={idx}
                        onClick={() => {
                          setLogoUrl(item.url);
                          setLogoInputText(item.url);
                          showToast(`已套用【${item.name}】徽标`);
                        }}
                        className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition bg-white ${
                          isPicked
                            ? 'border-[#2b593f] ring-1.5 ring-[#2b593f]/20 shadow-xs'
                            : 'border-[#E2E2DF] hover:border-[#E2E2DF] hover:bg-[#FCFCFB]'
                        }`}
                      >
                        <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                          src={item.url}
                          alt={item.name}
                          className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#E2E2DF]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-[#111827] truncate">{item.name}</div>
                          <div className="text-[9.5px] text-[#8A9096] truncate">
                            {isPicked ? '✓ 当前已选中' : '点击选用'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: 主厨通告 */}
          {/* TAB 1: 卡片背景图（2026-11-19）——按车独立，食客端瓦片/详情/全息大卡共用 */}
          {activeTab === 'card_bg' && (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 lg:items-start">
              <input
                type="file"
                ref={cardBgFileRef}
                onChange={handleCardBgFileChange}
                accept="image/*"
                className="hidden"
              />

              {/* 顶部说明 */}
              <div className="p-3 rounded-xl border border-[#E2E2DF] bg-[#FCFCFB]/60 lg:col-span-2">
                <h4 className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                  <span>{currentTruck.name} · 食客端卡片背景</span>
                  <span className="text-[9px] font-semibold bg-[#dfe9dc] text-[#1f4230] px-1.5 py-0.5 rounded">
                    按车独立生效
                  </span>
                </h4>
                <p className="text-[10.5px] text-[#71767B] mt-1 leading-relaxed">
                  这张图会铺在食客端「车队矩阵」瓦片、展开详情卡与全息大卡底层，上面自动叠一层白色遮罩保证数字可读。
                  建议横图 16:9；上传后会自动压缩到 720px 宽，不必自己处理尺寸。
                </p>
              </div>

              {/* 实时预览：1:1 复刻食客端瓦片构图 */}
              <div className="rounded-xl border border-[#E2E2DF] overflow-hidden">
                <div className="px-3 py-1.5 bg-white border-b border-[#F6F6F4] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#111827]">实时预览（遮罩 / 虚化即时生效）</span>
                  <span className="text-[9px] tabular-nums text-[#8A9096]">
                    {cardBgUrl ? `约 ${Math.round(cardBgUrl.length * 0.75 / 1024)} KB` : '未设置背景'}
                  </span>
                </div>
                <div className="bg-[#F6F6F4] p-3 lg:h-full lg:flex lg:items-center">
                  <div className="relative w-full max-w-[280px] mx-auto rounded-[4px] border border-[#E2E2DF] bg-white overflow-hidden">
                    {cardBgUrl && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0"
                        style={{
                          backgroundImage: `linear-gradient(rgba(255,255,255,${cardBgOverlay / 100}), rgba(255,255,255,${cardBgOverlay / 100})), url("${cardBgUrl.replace(/"/g, '%22')}")`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                          filter: cardBgBlur > 0 ? `blur(${cardBgBlur}px)` : undefined,
                          transform: cardBgBlur > 0 ? 'scale(1.12)' : undefined
                        }}
                      />
                    )}
                    <div className="relative px-2 pt-1.5 pb-1.5">
                      <div className="flex items-center justify-between">
                        <span className="tabular-nums text-[10px] font-bold text-[#3f4a5b]">#{currentTruck.id}</span>
                        <span className="text-[8.5px] font-bold px-1 py-[2px] rounded-[2px] border text-[#244c35] bg-[#edf3ec] border-[#c4dcbc]">
                          服务中
                        </span>
                      </div>
                      <div className="mt-1 h-[28px]">
                        <div className="text-[12px] font-bold leading-[15px] text-[#111827] truncate">{currentTruck.name}</div>
                        <div className="text-[9px] leading-[12px] text-[#71767B] truncate">{locationName || '停靠点名称'}</div>
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[9px] text-[#5A5854]">
                        <span className="w-1 h-1 rounded-full bg-[#c26d00] shrink-0" />
                        <span className="truncate">
                          {chefAnnouncement.replace(/^【[^】]*】/, '') || '主厨通告会显示在这里'}
                        </span>
                      </div>
                      <div className="mt-1.5 pt-1 border-t border-dashed border-[#E2E2DF] grid grid-cols-3 gap-0.5">
                        <div>
                          <div className="tabular-nums text-[11.5px] font-bold text-[#111827] leading-none">
                            0.2<span className="text-[8px] text-[#71767B] ml-0.5">km</span>
                          </div>
                          <div className="text-[8px] text-[#8A9096] mt-[2px]">距离</div>
                        </div>
                        <div>
                          <div className="tabular-nums text-[11.5px] font-bold text-[#111827] leading-none">
                            2<span className="text-[8px] text-[#71767B] ml-0.5">单</span>
                          </div>
                          <div className="text-[8px] text-[#8A9096] mt-[2px]">排队</div>
                        </div>
                        <div>
                          <div className="tabular-nums text-[11.5px] font-bold text-[#111827] leading-none">
                            4.5<span className="text-[8px] text-[#71767B] ml-0.5">h</span>
                          </div>
                          <div className="text-[8px] text-[#8A9096] mt-[2px]">余时</div>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1">
                        <div className="flex-1 h-1 bg-[#E2E2DF] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#7fae76]" style={{ width: '45%' }} />
                        </div>
                        <span className="text-[8px] tabular-nums text-[#8A9096]">展开</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 基准指挥台预览（同一张图，白色遮罩 · 深色字） */}
              <div className="border-t border-[#F6F6F4] bg-white px-3 py-2.5">
                <div className="text-[10px] font-bold text-[#71767B] mb-1.5">
                  基准指挥台预览（食客端顶部浅色卡 · 同一张图自动转白色遮罩）
                </div>
                <div className="relative w-full max-w-[280px] mx-auto rounded-[4px] border border-[#D3D1CB] overflow-hidden isolate bg-white/95 backdrop-blur-md">
                  {cardBgUrl && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        backgroundImage: `linear-gradient(rgba(255,255,255,${Math.min(0.96, cardBgOverlay / 100)}), rgba(255,255,255,${Math.min(0.96, cardBgOverlay / 100)})), url("${cardBgUrl.replace(/"/g, '%22')}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        filter: cardBgBlur > 0 ? `blur(${cardBgBlur}px)` : undefined,
                        transform: cardBgBlur > 0 ? 'scale(1.12)' : undefined
                      }}
                    />
                  )}
                  <div className="relative px-2.5 pt-2 pb-2">
                    <div className="flex items-center gap-1 tabular-nums text-[7px] uppercase tracking-[0.14em] text-[#8a9096]">
                      <span className="w-1 h-1 rounded-full bg-[#4d7a45] animate-pulse" />
                      BASELINE DECK · 基准指挥台
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5 min-w-0">
                      <span className="shrink-0 tabular-nums text-[9px] font-bold text-[#174578] bg-[#eef3fa] px-1 rounded-[2px]">#{currentTruck.id}</span>
                      <span className="text-[13px] font-bold text-[#111827] truncate">{currentTruck.name}</span>
                    </div>
                    <div className="mt-0.5 text-[9px] text-[#8A9096] truncate">
                      {locationName || '停靠点名称'} / {businessHours || '10:30 - 22:30'}
                    </div>
                    <div className="mt-2 grid grid-cols-4 border-t border-[#E2E2DF]/80 divide-x divide-[#E2E2DF]/80">
                      {[
                        { k: 'QUEUE', v: '2', u: '单' },
                        { k: 'OPEN', v: '4.5', u: 'h' },
                        { k: 'MIN', v: '¥35', u: '' },
                        { k: 'RADIUS', v: '2.5', u: 'km' }
                      ].map((c) => (
                        <div key={c.k} className="pt-1.5 px-1.5 first:pl-0 last:pr-0">
                          <div className="tabular-nums text-[6.5px] uppercase tracking-[0.1em] text-[#8a9096]">{c.k}</div>
                          <div className="mt-0.5 tabular-nums text-[12px] font-bold text-[#111827] leading-none">
                            {c.v}
                            {c.u && <span className="text-[7px] text-[#8a9096] ml-0.5">{c.u}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-[#E2E2DF]/80 flex items-center gap-1.5">
                      <span className="flex-1 truncate text-[9px] text-[#71767B]">
                        {chefAnnouncement.replace(/^【[^】]*】/, '') || '主厨通告会显示在这里'}
                      </span>
                      <span className="shrink-0 bg-[#eef3fa] text-[#174578] border border-[#c9d8ec] text-[8px] font-bold px-1.5 py-0.5 rounded-[2px]">
                        呼叫备餐
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 右栏：操作 / 滑杆 / URL（lg 起与预览并排） */}
              <div className="space-y-3">
              {/* 操作：上传 / 清除 */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => cardBgFileRef.current?.click()}
                  className="h-8 px-3.5 rounded-lg bg-[#244c35] hover:bg-[#1f4230] text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{cardBgUrl ? '更换背景图片' : '从本地上传背景图片'}</span>
                </button>
                {cardBgUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCardBgUrl('');
                      setCardBgInputText('');
                      showToast('已移除背景图，保存后食客端恢复纯白卡片');
                    }}
                    className="h-8 px-3 rounded-lg border border-[#E2E2DF] bg-white hover:bg-[#F6F6F4] text-[#5A5854] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                  >
                    <RefreshCw className="w-3 h-3 text-[#8A9096]" />
                    <span>移除背景</span>
                  </button>
                )}
              </div>

              {/* 遮罩 / 虚化 滑杆 */}
              <div className="p-3 rounded-xl border border-[#E2E2DF] bg-white space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11.5px] font-bold text-[#111827]">白色遮罩强度</label>
                    <span className="text-[10px] tabular-nums text-[#71767B]">{cardBgOverlay}%（越大文字越清楚）</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={96}
                    step={1}
                    value={cardBgOverlay}
                    onChange={(e) => setCardBgOverlay(Number(e.target.value))}
                    className="w-full accent-[#244c35] cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11.5px] font-bold text-[#111827]">背景虚化</label>
                    <span className="text-[10px] tabular-nums text-[#71767B]">
                      {cardBgBlur === 0 ? '关闭' : `${cardBgBlur}px`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={cardBgBlur}
                    onChange={(e) => setCardBgBlur(Number(e.target.value))}
                    className="w-full accent-[#244c35] cursor-pointer"
                  />
                </div>
              </div>

              {/* 网络图 URL 兜底入口 */}
              <div>
                <label className="block text-[11.5px] font-bold text-[#111827] mb-1">
                  或填入图床 / 网络图片 URL（不走本地上传时用）
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={cardBgInputText}
                    onChange={(e) => {
                      setCardBgInputText(e.target.value);
                      if (e.target.value.trim().startsWith('http') || e.target.value.trim().startsWith('data:')) {
                        setCardBgUrl(e.target.value.trim());
                      }
                    }}
                    placeholder="https://... 图床直链"
                    className="flex-1 h-8 px-3 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none bg-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (cardBgInputText.trim()) {
                        setCardBgUrl(cardBgInputText.trim());
                        showToast('已应用预览，保存后全网生效');
                      }
                    }}
                    className="h-8 px-3 rounded-lg border border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#5A5854] text-[11px] font-bold shrink-0 cursor-pointer shadow-2xs"
                  >
                    应用
                  </button>
                </div>
              </div>
              </div>
            </div>
          )}

          {activeTab === 'announcement' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11.5px] font-bold text-[#111827] mb-1">
                  主厨通告与站台公告文本 (实时热广播)
                </label>
                <textarea
                  value={chefAnnouncement}
                  onChange={(e) => setChefAnnouncement(e.target.value)}
                  rows={4}
                  className="w-full p-2.5 rounded-xl border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] transition outline-none resize-none"
                  placeholder="请输入今日餐车主厨的通告、今日特惠或上新通知..."
                />
                <div className="flex items-center justify-between text-[10px] text-[#8A9096] mt-1">
                  <span>支持表情与福利公告格式</span>
                  <span>{chefAnnouncement.length} 字</span>
                </div>
                {/* 2026-11-11：通告有效期（留空 = 长期有效；过期后顾客端自动隐藏） */}
                <div className="flex items-center justify-between mt-1.5">
                  <span className="text-[10.5px] text-[#71767B]">有效期至（留空 = 长期有效）</span>
                  <input
                    type="datetime-local"
                    value={announcementExpiresAt}
                    onChange={(e) => setAnnouncementExpiresAt(e.target.value)}
                    className="h-7 px-2 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] text-[10.5px] text-[#111827] outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[10.5px] font-semibold text-[#71767B] mb-1.5">
                  常用快捷通告模板（点击一键套用）：
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {[
                    {
                      label: '午市快抢立减',
                      text: `【午市福利】${currentTruck.name}今日特惠立减！现磨冷萃与热狗套餐凭券满 50 减 10，无需排队极速出餐。`
                    },
                    {
                      label: '老饕社群集结',
                      text: `【主厨寄语】${currentTruck.name}老饕群已全面开启，入群每日限量抢炭火和牛包与专属折扣，欢迎加入！`
                    },
                    {
                      label: '夜市狂欢派对',
                      text: `【水岸夜市集结令】常驻苏河湾滨水木栈道，凭任意餐车订单可至水岸服务台免费核销特调冰爽特饮一杯！`
                    },
                    {
                      label: '24H 恒温专送',
                      text: `【24H 专送保障】配备 70℃ 车载恒温舱巡航与骑手无缝接驳，深夜热食 15 分钟极速直达！`
                    }
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => handleApplyPresetNotice(tpl.text)}
                      className="p-2 rounded-lg border border-[#E2E2DF] hover:border-[#4d7a45] hover:bg-[#edf3ec]/30 text-left transition cursor-pointer group"
                    >
                      <div className="text-[11px] font-bold text-[#111827] group-hover:text-[#244c35] flex items-center justify-between">
                        <span>{tpl.label}</span>
                        <Sparkles className="w-3 h-3 text-[#8A9096] group-hover:text-[#2b593f]" />
                      </div>
                      <div className="text-[9.5px] text-[#71767B] line-clamp-1 mt-0.5">{tpl.text}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2026-11-11 历史通告（发布自动归档；可重新发布 / 删除） */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10.5px] font-semibold text-[#71767B]">历史通告（最多 50 条 · 可重新发布）</span>
                  <span className="text-[9.5px] text-[#8A9096]">
                    {getAnnouncements(currentTruck.id).length} 条
                  </span>
                </div>
                <div key={historyTick} className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                  {getAnnouncements(currentTruck.id).length === 0 ? (
                    <div className="text-[10.5px] text-[#8A9096] py-2 text-center">
                      暂无历史通告，保存一次即自动归档
                    </div>
                  ) : (
                    getAnnouncements(currentTruck.id).map((a) => {
                      const active = isAnnouncementActive(a);
                      return (
                        <div
                          key={a.id}
                          className="flex items-start gap-1.5 p-1.5 rounded-lg border border-[#E2E2DF] bg-white"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[9.5px] text-[#8A9096] tabular-nums">
                              {new Date(a.createdAt).toLocaleString('zh-CN', {
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                              {a.expiresAt ? (active ? ' · 有效期内' : ' · 已过期') : ' · 长期有效'}
                            </div>
                            <div className="text-[10.5px] text-[#5A5854] line-clamp-2">{a.content}</div>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setChefAnnouncement(a.content)}
                              className="text-[10px] text-[#244c35] font-bold hover:underline cursor-pointer"
                            >
                              重新发布
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteAnnouncement(a.id);
                                setHistoryTick((t) => t + 1);
                              }}
                              className="text-[10px] text-[#a01616] hover:underline cursor-pointer"
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 真实驻点营运数据 */}
          {activeTab === 'station' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">驻点商圈与主路口</label>
                  <input
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                    placeholder="如：西藏北路曲阜路交叉口"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">精准车位 / 停靠泊位</label>
                  <input
                    type="text"
                    value={parkingSpotDetail}
                    onChange={(e) => setParkingSpotDetail(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                    placeholder="如：大悦城南广场 01 号流动餐车专用泊位"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">营业驻点时段</label>
                  <input
                    type="text"
                    value={businessHours}
                    onChange={(e) => setBusinessHours(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                    placeholder="如：10:30 - 22:30"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">起送金额门槛 (元)</label>
                  <input
                    type="number"
                    value={minDeliveryAmount}
                    onChange={(e) => setMinDeliveryAmount(Number(e.target.value))}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">配送范围半径 (公里)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={deliveryRadiusKm}
                    onChange={(e) => setDeliveryRadiusKm(Number(e.target.value))}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                  />
                </div>
              </div>

              {/* 2026-11-11 今日临时调整（仅今天生效，次日自动回退常规时段） */}
              <div className="p-2.5 rounded-xl border border-[#ecd9a8] bg-[#fdf6e3]/50 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[11px] font-bold text-[#111827]">
                    今日临时调整
                    <span className="text-[10px] font-normal text-[#8f4d00] ml-1.5">仅今天生效，次日自动恢复</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={overrideEnabled}
                    onChange={(e) => setOverrideEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#a85b00] cursor-pointer"
                  />
                </label>
                {overrideEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={overrideHours}
                      onChange={(e) => setOverrideHours(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-[#dcbd7e] bg-white focus:border-[#c26d00] focus:ring-1 focus:ring-[#c26d00]/20 text-xs text-[#111827] outline-none"
                      placeholder="今日时段，如 14:00 - 22:30"
                    />
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg border border-[#dcbd7e] bg-white focus:border-[#c26d00] focus:ring-1 focus:ring-[#c26d00]/20 text-xs text-[#111827] outline-none"
                      placeholder="调整原因，如 设备检修 / 原料补货"
                    />
                  </div>
                )}
              </div>

              {/* 2026-11-11 周计划（留空的星期回退常规时段） */}
              <div className="p-2.5 rounded-xl border border-[#E2E2DF] bg-[#FCFCFB]/40 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[11px] font-bold text-[#111827]">
                    周计划营业时段
                    <span className="text-[10px] font-normal text-[#71767B] ml-1.5">留空 = 用上方常规时段</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={weeklyEnabled}
                    onChange={(e) => setWeeklyEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#2b593f] cursor-pointer"
                  />
                </label>
                {weeklyEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {WEEK_EDIT_LABELS.map(({ key, label }) => (
                      <div key={key} className="flex items-center gap-1.5">
                        <span className="text-[10px] text-[#71767B] w-7 shrink-0">{label}</span>
                        <input
                          type="text"
                          value={weeklyHoursState[key] || ''}
                          onChange={(e) =>
                            setWeeklyHoursState((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-[#E2E2DF] bg-white focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-[11px] text-[#111827] outline-none"
                          placeholder="10:30 - 22:30"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#5A5854] mb-1">
                  驻点交规、准入凭证与消杀说明
                </label>
                <input
                  type="text"
                  value={stationNotice}
                  onChange={(e) => setStationNotice(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] focus:border-[#2b593f] focus:ring-1 focus:ring-[#2b593f]/20 text-xs text-[#111827] outline-none"
                  placeholder="如：市政特许移动餐饮备案 SH-JA-20260901 · 严禁占道经营"
                />
              </div>
            </div>
          )}

          {/* TAB 3: 车载硬件工况遥测 */}
          {activeTab === 'telemetry' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border border-[#E2E2DF]/90 bg-[#FCFCFB]/40">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-[#111827] flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-[#a01616]" />
                      车载 70℃ 恒温箱温度
                    </span>
                    <span className="text-xs font-bold text-[#881313]">{holdingCabinetTemp} ℃</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="85"
                    value={holdingCabinetTemp}
                    onChange={(e) => setHoldingCabinetTemp(Number(e.target.value))}
                    className="w-full accent-[#a01616] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-[#8A9096] mt-1">
                    <span>50℃ 预热</span>
                    <span className="text-[#2b593f] font-semibold">70℃ 标准巡航</span>
                    <span>85℃ 极限保温</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[#E2E2DF]/90 bg-[#FCFCFB]/40">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-[#111827] flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-[#1a4d88]" />
                      车载冷藏保鲜箱温度
                    </span>
                    <span className="text-xs font-bold text-[#174578]">{coldStorageTemp} ℃</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    value={coldStorageTemp}
                    onChange={(e) => setColdStorageTemp(Number(e.target.value))}
                    className="w-full accent-[#1a4d88] cursor-pointer"
                  />
                  <div className="flex justify-between text-[9px] text-[#8A9096] mt-1">
                    <span>0℃ 强效冷鲜</span>
                    <span className="text-[#2b593f] font-semibold">4℃ 黄金保鲜</span>
                    <span>10℃ 预警</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl border border-[#E2E2DF]/90 bg-white">
                  <span className="text-[10.5px] font-bold text-[#5A5854] flex items-center gap-1 mb-1">
                    <Battery className="w-3.5 h-3.5 text-[#2b593f]" />
                    车载电池电量 (%)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={batteryLevel}
                    onChange={(e) => setBatteryLevel(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-lg border border-[#E2E2DF] text-xs font-bold text-[#111827] outline-none"
                  />
                </div>

                <div className="p-2.5 rounded-xl border border-[#E2E2DF]/90 bg-white">
                  <span className="text-[10.5px] font-bold text-[#5A5854] flex items-center gap-1 mb-1">
                    <Radio className="w-3.5 h-3.5 text-[#3f4a5b]" />
                    北斗/GPS 卫星数
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="32"
                    value={gpsSatellites}
                    onChange={(e) => setGpsSatellites(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-lg border border-[#E2E2DF] text-xs font-bold text-[#111827] outline-none"
                  />
                </div>

                <div className="p-2.5 rounded-xl border border-[#E2E2DF]/90 bg-white">
                  <span className="text-[10.5px] font-bold text-[#5A5854] flex items-center gap-1 mb-1">
                    <Clock className="w-3.5 h-3.5 text-[#a85b00]" />
                    排队待出餐单数
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={queueOrders}
                    onChange={(e) => setQueueOrders(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-lg border border-[#E2E2DF] text-xs font-bold text-[#111827] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">车载供电状态</label>
                  <select
                    value={powerStatus}
                    onChange={(e) => setPowerStatus(e.target.value as typeof powerStatus)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] text-xs text-[#111827] outline-none bg-white"
                  >
                    <option value="normal">市政绿电直供 (正常运行)</option>
                    <option value="charging">充电桩补能充能中</option>
                    <option value="low">蓄电池储能模式 (低电预警)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5A5854] mb-1">食品安全消杀评级</label>
                  <input
                    type="text"
                    value={sanitationLevel}
                    onChange={(e) => setSanitationLevel(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[#E2E2DF] text-xs text-[#111827] outline-none"
                    placeholder="如：A级 · 今日已封签消杀"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: 专属福利卡券 */}
          {activeTab === 'coupons' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-[11.5px] font-bold text-[#111827]">当前餐车专属优惠券与进群券</h4>
                  <p className="text-[10px] text-[#71767B]">食客在展开细则时可直接领取并抵扣</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddCoupon(!showAddCoupon)}
                  className="h-8 px-3 rounded-lg bg-white border border-[#E2E2DF] hover:bg-[#FCFCFB] text-[#111827] text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5 text-[#2b593f]" />
                  <span>新增专属券</span>
                </button>
              </div>

              {showAddCoupon && (
                <div className="p-3 rounded-xl border border-[#c4dcbc] bg-[#edf3ec]/40 space-y-2.5">
                  <div className="text-[11px] font-bold text-[#1a3b29]">为 {currentTruck.name} 发行专属券</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-[#5A5854] mb-0.5">优惠券名称</label>
                      <input
                        type="text"
                        value={newCouponTitle}
                        onChange={(e) => setNewCouponTitle(e.target.value)}
                        placeholder="如：冷萃咖啡立减券"
                        className="w-full h-7 px-2 rounded border border-[#E2E2DF] text-xs bg-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-[#5A5854] mb-0.5">立减金额 (¥)</label>
                      <input
                        type="number"
                        value={newCouponAmount}
                        onChange={(e) => setNewCouponAmount(Number(e.target.value))}
                        className="w-full h-7 px-2 rounded border border-[#E2E2DF] text-xs bg-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-[#5A5854] mb-0.5">使用门槛 (满¥)</label>
                      <input
                        type="number"
                        value={newCouponMinSpend}
                        onChange={(e) => setNewCouponMinSpend(Number(e.target.value))}
                        className="w-full h-7 px-2 rounded border border-[#E2E2DF] text-xs bg-white outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAddCoupon(false)}
                      className="h-7 px-2.5 rounded text-[10.5px] border border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#5A5854] cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomCoupon}
                      className="h-7 px-3 rounded text-[10.5px] font-bold bg-[#244c35] text-white hover:bg-[#1f4230] cursor-pointer shadow-2xs"
                    >
                      确定发行
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {coupons
                  .filter(
                    (c) =>
                      c.truckScopeType === 'all_trucks' ||
                      c.applicableTruckIds?.includes(currentTruck.id)
                  )
                  .map((cpn) => (
                    <div
                      key={cpn.id}
                      className="p-2.5 rounded-xl border border-[#E2E2DF]/90 bg-white flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#fdf0ef] text-[#a01616] border border-[#f0c9c6]/80 font-bold text-xs flex items-center justify-center shrink-0">
                          ¥{cpn.discountValue}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-bold text-[#111827] truncate">{cpn.title}</div>
                          <div className="text-[10px] text-[#71767B] truncate">
                            门槛：满 ¥{cpn.minSpend} 抵扣 · {cpn.truckScopeType === 'all_trucks' ? '全车通用' : '当前车专属'}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-[#244c35] bg-[#edf3ec] px-2 py-0.5 rounded-full border border-[#c4dcbc] shrink-0">
                        生效中
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* TAB 6: 食客首屏（入口页 Hero + 出摊排期）—— 2026-11-29 审计修复 */}
          {activeTab === 'entry' && (
            <div className="space-y-4">
              <div className="p-3 rounded-console border border-border-main bg-page-bg">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#244c35]">
                    <Sparkles className="w-3.5 h-3.5" />
                    食客端入口页展示配置
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm(`确认将餐车 ${truckId} 的入口页恢复出厂默认？\n将清除：布局装修 / 主题外观 / 首屏配置 / 集章进度（不可撤销）`)) return;
                      const r = factoryResetEntry(truckId);
                      showToast(r.message);
                      if (r.ok) {
                        /* 回填编辑态为出厂默认，避免表单残留旧值误导再次保存 */
                        const fresh = getTruckEntryConfig(truckId);
                        setEntrySellingPoints((fresh.sellingPoints || ['现熬汤底', '手工碱面']).join(','));
                        setEntryOpenHours(fresh.openHours || '10:30 - 22:30');
                        setEntryHeroImage(fresh.heroImage || '/img/hero/landing-hero.webp?v=1');
                        setEntryScheduleText(JSON.stringify(fresh.schedule || [], null, 2));
                        setEntryDailyLimit(fresh.dailyLimit !== undefined ? String(fresh.dailyLimit) : '');
                        setEntryAutoStatus(fresh.autoStatusFromSchedule === true);
                      }
                    }}
                    className="px-2 py-1 rounded-console border border-[#d3d1cb] bg-white text-[10px] font-semibold text-[#5b6168] hover:border-[#c0392b] hover:text-[#c0392b] cursor-pointer shrink-0"
                    data-testid="entry-factory-reset-btn"
                    title="清除布局/主题/首屏配置/集章进度，恢复预设默认（V4 守卫 + 审计留痕）"
                  >
                    恢复出厂
                  </button>
                </div>
                <p className="text-[10px] text-[#8A9096] leading-relaxed mt-1">
                  保存后，食客端统一入口页的 Hero 卖点 / 营业时间 / 主图与出摊排期日历实时联动，按当前餐车独立隔离。
                </p>
              </div>

              <label className="block space-y-1.5">
                <span className="block font-label-sm font-bold text-text-prominent">Hero 卖点短语</span>
                <span className="block font-label-micro text-text-muted">中英文逗号分隔，展示在门店名下方</span>
                <input
                  type="text"
                  value={entrySellingPoints}
                  onChange={(e) => setEntrySellingPoints(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-console border border-border-main bg-white text-xs text-text-prominent outline-none focus:border-[#2b593f]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block font-label-sm font-bold text-text-prominent">Hero 营业时间</span>
                <input
                  type="text"
                  value={entryOpenHours}
                  onChange={(e) => setEntryOpenHours(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-console border border-border-main bg-white text-xs text-text-prominent outline-none focus:border-[#2b593f]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block font-label-sm font-bold text-text-prominent">Hero 主图 URL</span>
                <span className="block font-label-micro text-text-muted">留空则使用默认牛肉面图；换图请在 URL 末尾加版本号避免缓存</span>
                <input
                  type="text"
                  value={entryHeroImage}
                  onChange={(e) => setEntryHeroImage(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-console border border-border-main bg-white text-xs text-text-prominent outline-none focus:border-[#2b593f]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block font-label-sm font-bold text-text-prominent">出摊排期（月表 JSON）</span>
                <span className="block font-label-micro text-text-muted">
                  字段：year / month / days / firstWeekday / restDays / extendedDays / notes。格式错误时本次不更新排期。
                </span>
                <textarea
                  value={entryScheduleText}
                  onChange={(e) => setEntryScheduleText(e.target.value)}
                  rows={10}
                  className="w-full px-2.5 py-2 rounded-console border border-border-main bg-white text-[10px] text-text-prominent outline-none focus:border-[#2b593f] tabular-nums"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="block font-label-sm font-bold text-text-prominent">今日限量碗数</span>
                <span className="block font-label-micro text-text-muted">留空不展示；剩余碗数按当日真实履约订单自动扣减（2026-12-01 P3）</span>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  value={entryDailyLimit}
                  onChange={(e) => setEntryDailyLimit(e.target.value)}
                  placeholder="如：80"
                  className="w-full h-8 px-2.5 rounded-console border border-border-main bg-white text-xs text-text-prominent outline-none focus:border-[#2b593f]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-2.5 rounded-console border border-border-main bg-white">
                <span className="min-w-0">
                  <span className="block font-label-sm font-bold text-text-prominent">堂食角标随排班自动</span>
                  <span className="block font-label-micro text-text-muted">开启后休摊日整店自动打烊、延日展示延时文案；渠道开关仍手动（默认关）</span>
                </span>
                <input
                  type="checkbox"
                  checked={entryAutoStatus}
                  onChange={(e) => setEntryAutoStatus(e.target.checked)}
                  className="w-4 h-4 accent-[#2b593f] shrink-0 cursor-pointer"
                />
              </label>

              {/* P1 2026-12-01：食客首屏区块装修（显隐/拖拽排序，即改即存；写路径内置 V4 守卫） */}
              <EntryLayoutDesigner truckId={truckId} showToast={showToast} />

              {/* P2 2026-12-01：外观定制器（5 预设/配色/圆角/字重/字体，即改即存；写路径内置 V4 守卫） */}
              <EntryThemeCustomizer truckId={truckId} showToast={showToast} />
            </div>
          )}
        </div>

        {/* 底部操作与广播状态条 */}
        <div className="p-3 sm:px-4 border-t border-[#F6F6F4] flex items-center justify-between gap-2 bg-[#FCFCFB]/50">
          <div className="flex items-center gap-1.5 text-[11px] text-[#71767B] min-w-0">
            {toastMessage ? (
              <span className="text-[#244c35] font-bold flex items-center gap-1 truncate">
                <Check className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />
                {toastMessage}
              </span>
            ) : (
              <span className="text-[#8A9096] truncate">
                保存后立即向全网广播并更新 URL Hash
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border border-[#E2E2DF] bg-white hover:bg-[#F6F6F4] text-[#5A5854] text-[11px] font-semibold transition cursor-pointer shadow-2xs"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAndBroadcast}
              className="h-8 px-4 rounded-lg bg-[#244c35] hover:bg-[#1f4230] active:scale-95 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? '正在广播...' : '保存并全网热更新'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
