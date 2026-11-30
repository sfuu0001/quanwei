import { publishDomainChange } from '../../utils/realtimeSync';
import { CouponHolderDrawer } from './coupon/CouponHolderDrawer';
import { CouponAudienceDrawer } from './coupon/CouponAudienceDrawer';
import { CouponFaceDesigner, type CouponFacePatch } from './coupon/CouponFaceDesigner';
import { FACE_THEMES } from '../../utils/couponFaceThemes';
import { useDomainReload } from '../../utils/useDomainReload';
import React, { useState, useMemo } from 'react';
import {
  Ticket,
  Plus,
  Search,
  Filter,
  Check,
  Edit,
  Trash2,
  Copy,
  Download,
  Send,
  Eye,
  Sparkles,
  Calendar,
  Clock,
  Layers,
  Image,
  Code,
  DollarSign,
  Percent,
  Truck,
  Flame,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  RefreshCw,
  TrendingUp,
  ShieldCheck,
  FileCode,
  Users,
  Palette,
  Award,
  Zap,
  QrCode,
  Share2,
  Gift,
  Scan,
  Radio,
  ExternalLink,
  Lock,
  Globe,
  Sliders
} from 'lucide-react';
import {
  CouponItem,
  CouponType,
  CouponScopeType,
  CouponDayRestriction,
  CouponDesignStyle,
  UserCouponRecord,
  CouponTruckScopeType
} from '../../types/coupon';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import {
  DOMAIN_CLOUD_ENABLED,
  pullCoupons,
  pushCoupons,
  pullUserCoupons,
  pushUserCoupons
} from '../../utils/domainCloudSync';
import { saveUserCouponRecords, validateCouponForTruck, getRedemptionLogs } from '../../utils/couponEngine';
/* 【P1-a】视角过滤：00权威聚合全部券，01单车仅显示适用券 */
import { useViewScope } from '../../contexts/ViewScopeContext';
/* 【P1-b】派券权限门禁：仅总部账号或店长可派券 */
import { getMerchantSession } from '../../utils/staffAndRiderAuthEngine';
import { DateRangeFilter } from '../common/DateRangeFilter';
import {
  DateFilterState,
  resolveDateRange,
  isDayStringWithinRange
} from '../../utils/dateFilter';
import {
  usePermissionGate,
  executeSensitiveAction
} from '../../utils/sensitiveAction';
import { copyTextToClipboard } from '../../utils/clipboard';
import { globalVersionEngine } from '../../utils/versionPointerEngine';
import { generateQrCodeSvg, buildCouponClaimQrUrl } from '../../utils/qrCodeEngine';
import { claimCouponByCode } from '../../utils/couponEngine';
import { playScannerBeep } from '../../utils/barcodeScannerEngine';
import { QrAndScannerDiagnosticView } from './QrAndScannerDiagnosticView';
import { DishItem, TableItem } from '../../types';
import { softDeleteToRecycleBin } from '../../utils/recycleBinEngine';
import { getAllTruckConfigs } from '../../utils/truckLocationEngine';
import { CouponImportModal } from './coupon/CouponImportModal';
import { renderCouponPoster, downloadDataUrl } from '../../utils/couponPoster';

/**
 * 兜底餐车清单（2026-11-19 起仅在真实注册表读不到时使用）
 * 真实来源：truckLocationEngine.getAllTruckConfigs()（商家可自建餐车，热更新）
 */
export const AVAILABLE_TRUCK_OPTIONS = [
  { id: 'truck-01', name: '01号·大悦城旗舰先锋车', shortName: '01号车 (静安/大悦城)' },
  { id: 'truck-02', name: '02号·科技园金融智选车', shortName: '02号车 (张江/科技园)' },
  { id: 'truck-03', name: '03号·滨江潮玩艺术车', shortName: '03号车 (徐汇/滨江)' },
  { id: 'truck-04', name: '04号·徐汇滨江漫游车', shortName: '04号车 (前滩/枢纽)' }
];

/**
 * 读取真实餐车注册表；读不到或为空时回落静态兜底清单。
 * truckLocationEngine 的 TruckLocationConfig 字段：id / name / code / locationName
 */
function readTruckOptions(): Array<{ id: string; name: string; shortName: string }> {
  try {
    const cfgs = getAllTruckConfigs();
    if (Array.isArray(cfgs) && cfgs.length > 0) {
      return cfgs.map((c) => ({
        id: c.id,
        name: c.name,
        shortName: c.locationName || c.name
      }));
    }
  } catch { /* 读不到就回落 */ }
  return AVAILABLE_TRUCK_OPTIONS;
}

interface MerchantCouponsViewProps {
  showToast: (msg: string) => void;
  dishes?: DishItem[];
  tables?: TableItem[];
}

export const MerchantCouponsView: React.FC<MerchantCouponsViewProps> = ({
  showToast,
  dishes = [],
  tables = []
}) => {
  /* 【P1-a】视角口径：authority=聚合管辖全部车；single=仅当前车适用券。
     过滤放在 rangedCoupons 层，列表与四个统计卡同时生效、口径一致。 */
  const { mode: viewMode, selectedTruckId, scopeTruckIds } = useViewScope();
  const isAuthorityView = viewMode === 'authority';
  /* 【P1-b】派券权限：总部(scope=all)或店长(role=manager)才可发放 */
  const session = getMerchantSession();
  const canDispatch = !!session && (session.scope === 'all' || session.role === 'manager');

  // Coupons List
  const [coupons, setCoupons] = useState<CouponItem[]>(() => {
    return safeGetStorage<CouponItem[]>('obsidian_merchant_coupons', []);
  })
  // 【2026-11-09 实时同步】优惠券变更跨端热更新
  useDomainReload(['marketing'], () => {
    const raw = localStorage.getItem('obsidian_merchant_coupons');
    if (raw) { try { setCoupons(JSON.parse(raw)); } catch { /* 忽略损坏数据 */ } }
    setTruckOptions(readTruckOptions());
  });

  // 已成功上行的券模板快照：id -> JSON，用于 saveCoupons 的差异上行
  const couponsPushedRef = React.useRef<Map<string, string>>(new Map());
  // 云拉取是否已定论：未定论前 saveCoupons 只记基线不上行（防止本地种子抢先覆盖云端）
  const couponsCloudReadyRef = React.useRef(false);

  // 监听外部数据恢复广播
  React.useEffect(() => {
    const handleDataRestored = (e: Event) => {
      const customEvt = e as CustomEvent<{ module: string }>;
      if (!customEvt.detail || customEvt.detail.module === 'coupons') {
        const fresh = safeGetStorage<CouponItem[]>('obsidian_merchant_coupons', []);
        setCoupons(fresh);
      }
    };
    window.addEventListener('obsidian_data_restored', handleDataRestored);
    return () => window.removeEventListener('obsidian_data_restored', handleDataRestored);
  }, []);

  // Search and Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterTruckScope, setFilterTruckScope] = useState<string>('all');
  // 时间区间筛选（按券创建日期 createdAt 归日判定；统计卡与列表统一生效）
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: 'all' });
  const dateRange = useMemo(() => resolveDateRange(dateFilter), [dateFilter]);

  // Modal State for Add / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [couponType, setCouponType] = useState<CouponType>('amount_cut');
  const [discountValue, setDiscountValue] = useState('10');
  const [minSpend, setMinSpend] = useState('50');
  const [maxDiscountCap, setMaxDiscountCap] = useState('20');

  // Multi-truck isolation & universal scope state
  const [truckScopeType, setTruckScopeType] = useState<CouponTruckScopeType>('all_trucks');
  const [applicableTruckIds, setApplicableTruckIds] = useState<string[]>(['truck-01', 'truck-02', 'truck-03', 'truck-04']);
  const [truckIsolationStrict, setTruckIsolationStrict] = useState<boolean>(false);
  const [antiBrushEnabled, setAntiBrushEnabled] = useState<boolean>(true);
  const [maxUniversalBurnLimit, setMaxUniversalBurnLimit] = useState<string>('500');
  const [perUserLimit, setPerUserLimit] = useState<string>('3');

  // Diagnostic modal open
  const [isDiagnosticModalOpen, setIsDiagnosticModalOpen] = useState(false);
  const [shareQrSvg, setShareQrSvg] = useState<string>('');
  const [shareQrUrl, setShareQrUrl] = useState<string>('');

  // Stacking & Exclusivity fields
  const [allowStackWithActivity, setAllowStackWithActivity] = useState<boolean>(true);
  const [allowStackWithVIP, setAllowStackWithVIP] = useState<boolean>(true);
  const [isExclusive, setIsExclusive] = useState<boolean>(false);

  // Scope
  const [scopeType, setScopeType] = useState<CouponScopeType>('all_dishes');
  const [selectedCategories, setSelectedCategories] = useState<('mains' | 'drinks' | 'desserts' | 'snacks')[]>(['mains']);

  // Time and Day
  const [timeSlotType, setTimeSlotType] = useState<'all_day' | 'lunch_only' | 'dinner_night' | 'custom'>('all_day');
  const [customTimeStart, setCustomTimeStart] = useState('11:00');
  const [customTimeEnd, setCustomTimeEnd] = useState('14:00');
  const [dayRestriction, setDayRestriction] = useState<CouponDayRestriction>('all_week');

  // Design and Custom Code / Image
  const [designStyle, setDesignStyle] = useState<CouponDesignStyle>('black_gold');
  // 2026-11-19：食客端自助领取与首访弹窗（默认关，避免旧券突然全部可领）
  const [claimable, setClaimable] = useState(false);
  const [showOnFirstVisit, setShowOnFirstVisit] = useState(false);
  // 2026-11-19：自动发放规则（此前字段存在于模型但无入口）
  const [autoDispatchOnRegister, setAutoDispatchOnRegister] = useState(false);
  const [autoDispatchOnOrderDone, setAutoDispatchOnOrderDone] = useState(false);
  const [shareBonusCut, setShareBonusCut] = useState('');
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [customHtmlCode, setCustomHtmlCode] = useState('');
  const [themeColor, setThemeColor] = useState('#d4af37');

  // Inventory and Expiry
  const [totalQuantity, setTotalQuantity] = useState('1000');
  const [expireDate, setExpireDate] = useState('2026-09-30');
  const [status, setStatus] = useState<'active' | 'paused' | 'ended'>('active');

  // Targeted Batch Dispatch Modal
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchCoupon, setDispatchCoupon] = useState<CouponItem | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<'all' | 'new_customers' | 'vip' | 'dormant'>('all');
  const [dispatchQuantityPerUser, setDispatchQuantityPerUser] = useState<number>(1);
  const [dispatchCustomMsg, setDispatchCustomMsg] = useState('黑曜石流动餐车主厨为您送上专属赏味礼券！');

  // Marketing Automation Campaign Switches
  const [autoNewUserCoupon, setAutoNewUserCoupon] = useState<boolean>(() =>
    safeGetStorage<boolean>('obsidian_marketing_auto_new_user_coupon', true)
  );
  const [autoFissionShareCoupon, setAutoFissionShareCoupon] = useState<boolean>(() =>
    safeGetStorage<boolean>('obsidian_marketing_fission_share_coupon', true)
  );

  // 券模板云拉取（2026-11-08）：云端有 → 覆盖本地；云端空 → 播种本地；不可达 → 保持本地
  React.useEffect(() => {
    if (!DOMAIN_CLOUD_ENABLED) {
      couponsCloudReadyRef.current = true;
      return;
    }
    let alive = true;
    (async () => {
      const res = await pullCoupons();
      if (!alive) return;
      if (!res.ok) {
        // 不可达：本地保持原样；解除上行门槛，此后商家改动照常尝试上行
        couponsCloudReadyRef.current = true;
        return;
      }
      if (res.rows.length > 0) {
        safeSetStorage('obsidian_merchant_coupons', res.rows);
        publishDomainChange('marketing', { coupons: res.rows });
        setCoupons(res.rows);
        // 云端内容即基线，避免把刚拉下来的数据又推回去
        for (const c of res.rows) couponsPushedRef.current.set(c.id, JSON.stringify(c));
      } else {
        // 云端空表 → 用本地券模板播种
        const local = safeGetStorage<CouponItem[]>('obsidian_merchant_coupons', []);
        if (local.length > 0) {
          const pushed = await pushCoupons(local);
          if (pushed.ok) {
            for (const c of local) couponsPushedRef.current.set(c.id, JSON.stringify(c));
          }
        }
      }
      couponsCloudReadyRef.current = true;
    })();
    return () => {
      alive = false;
    };
  }, []);

  // QR Code share preview
  const [shareQrModalOpen, setShareQrModalOpen] = useState(false);
  const [shareQrCoupon, setShareQrCoupon] = useState<CouponItem | null>(null);

  const saveCoupons = (newList: CouponItem[]) => {
    /* 【P1-a】权威视角只读：所有券写操作统一在此拒绝（与会员CRM只读铁律一致） */
    if (isAuthorityView) {
      showToast('权威视角为只读聚合，请切换到具体餐车后操作');
      return;
    }
    setCoupons(newList);
    safeSetStorage('obsidian_merchant_coupons', newList);
    publishDomainChange('marketing', { coupons: newList });
    // 差异上行：只推新增或内容变化的券模板（云拉取未定论前只记基线不上行）
    if (!DOMAIN_CLOUD_ENABLED) return;
    const changed = newList.filter((c) => couponsPushedRef.current.get(c.id) !== JSON.stringify(c));
    if (changed.length === 0) return;
    if (!couponsCloudReadyRef.current) {
      for (const c of newList) couponsPushedRef.current.set(c.id, JSON.stringify(c));
      return;
    }
    void pushCoupons(changed).then((res) => {
      if (res.ok) for (const c of changed) couponsPushedRef.current.set(c.id, JSON.stringify(c));
    });
  };

  /* Stats calculation（【P1-a】先按视角车范围过滤，再按时间区间过滤）
     单车：all_trucks 恒适用，specific_trucks 按 applicableTruckIds 判定；
     权威：跳过车过滤，聚合全部券。判定复用 validateCouponForTruck 单一口径。 */
  const rangedCoupons = useMemo(
    () => coupons.filter((c) => {
      if (!isAuthorityView && !validateCouponForTruck(c, selectedTruckId).isApplicable) return false;
      return isDayStringWithinRange(c.createdAt || '', dateRange);
    }),
    [coupons, dateRange, isAuthorityView, selectedTruckId]
  );

  /* 【P2-a】客群规模与会员 CRM/派券抽屉同源：single 读分车键，authority 聚合管辖车 */
  const memberAudienceStats = useMemo(() => {
    try {
      const truckIds = isAuthorityView ? scopeTruckIds : [selectedTruckId];
      const list = truckIds.flatMap((id) => {
        const members = safeGetStorage<any[]>(`obsidian_members_crm::${id}`, []);
        return Array.isArray(members) ? members : [];
      });
      const nowMs = Date.now();
      const dayMs = 24 * 3600 * 1000;
      const vipCount = list.filter((m) => ['diamond', 'gold', 'platinum', 'black_gold'].includes(String(m?.tier))).length;
      const newCount = list.filter((m) => {
        const t = Date.parse(String(m?.registeredAt || ''));
        return Number.isFinite(t) && nowMs - t <= 7 * dayMs;
      }).length;
      const dormantCount = list.filter((m) => {
        const lv = String(m?.lastVisit || '');
        const match = lv.match(/(\d+)\s*天前/);
        return match ? Number(match[1]) >= 30 : false;
      }).length;
      return { total: list.length, vip: vipCount, newCustomers: newCount, dormant: dormantCount, hasData: list.length > 0 };
    } catch {
      return { total: 0, vip: 0, newCustomers: 0, dormant: 0, hasData: false };
    }
  }, [isAuthorityView, scopeTruckIds, selectedTruckId]);

  /* 【P2-a】统计口径修正：
     - 发行/核销仍用模板计数器（P0 去假种子后为真实累积；商家端读不到全量顾客券包，
       改由券包聚合会漏跨设备数据——见方案审计漏洞 A）
     - 让利合计改用核销流水 discountAmount 求和（原把折扣率 0.9/0.88 当"元"相加是错的）
     - activeCount 用与券卡一致的状态机（expireDate + status + 库存），不再只看 status
     - 交叉核验：核销流水条数单独给出，与模板 usedCount 并列暴露差异 */
  const stats = useMemo(() => {
    const totalIssued = rangedCoupons.reduce((sum, c) => sum + (c.issuedCount || 0), 0);
    const totalUsed = rangedCoupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);
    const today = new Date().toISOString().slice(0, 10);
    const activeCount = rangedCoupons.filter((c) => {
      if (c.status !== 'active') return false;
      if (c.expireDate && String(c.expireDate) < today) return false;
      if (c.totalQuantity > 0 && (c.issuedCount || 0) >= c.totalQuantity) return false;
      return true;
    }).length;
    const redemptionRate = totalIssued > 0 ? ((totalUsed / totalIssued) * 100).toFixed(1) : '0.0';
    /* 让利：真实核销流水的 discountAmount 求和；仅统计当前视角券 id */
    const rangedIds = new Set(rangedCoupons.map((c) => c.id));
    const logs = getRedemptionLogs({ limit: 2000 });
    const scopedLogs = logs.filter((l) => rangedIds.has(l.couponId));
    const actualSaving = scopedLogs.reduce((sum, l) => sum + (Number(l.discountAmount) || 0), 0);
    const estimatedGmv = Math.round(actualSaving).toString();
    /* 交叉核验：流水条数 vs 模板核销计数 */
    const redemptionLogCount = scopedLogs.length;

    return { totalIssued, totalUsed, activeCount, redemptionRate, estimatedGmv, redemptionLogCount };
  }, [rangedCoupons]);

  // Filtered coupons
  const filteredCoupons = useMemo(() => {
    return rangedCoupons.filter((c) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchCode = c.code.toLowerCase().includes(q);
        if (!matchTitle && !matchCode) return false;
      }
      if (filterType !== 'all' && c.couponType !== filterType) return false;
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (filterTruckScope !== 'all') {
        const scope = c.truckScopeType || 'all_trucks';
        if (scope !== filterTruckScope) return false;
      }
      return true;
    });
  }, [rangedCoupons, searchQuery, filterType, filterStatus, filterTruckScope]);

  // Open Share Poster Modal with vector QR SVG
  const openSharePoster = async (c: CouponItem) => {
    setShareQrCoupon(c);
    const primaryTruck = c.applicableTruckIds && c.applicableTruckIds.length > 0 ? c.applicableTruckIds[0] : 'truck-01';
    const url = buildCouponClaimQrUrl(c.code, primaryTruck);
    setShareQrUrl(url);
    try {
      const svg = await generateQrCodeSvg(url, { width: 160, margin: 1 });
      setShareQrSvg(svg);
    } catch (err) {
      console.error(err);
    }
    setShareQrModalOpen(true);
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingCoupon(null);
    setTitle('');
    setCode(`UR-${Math.floor(1000 + Math.random() * 9000)}`);
    setSubtitle('黑曜石流动餐车现烤餐品通用');
    setBadgeText('超值特惠');
    setCouponType('amount_cut');
    setDiscountValue('10');
    setMinSpend('50');
    setMaxDiscountCap('20');
    setAllowStackWithActivity(true);
    setAllowStackWithVIP(true);
    setIsExclusive(false);
    setScopeType('all_dishes');
    setSelectedCategories(['mains']);
    setTimeSlotType('all_day');
    setCustomTimeStart('11:00');
    setCustomTimeEnd('14:00');
    setDayRestriction('all_week');
    setDesignStyle('black_gold');
    setClaimable(false);
    setShowOnFirstVisit(false);
    setAutoDispatchOnRegister(false);
    setAutoDispatchOnOrderDone(false);
    setShareBonusCut('');
    setBgImageUrl('');
    setCustomHtmlCode('');
    setThemeColor('#d4af37');
    setTotalQuantity('1000');
    setExpireDate('2026-09-30');
    setStatus('active');
    // Multi-truck isolation & risk defaults
    setTruckScopeType('all_trucks');
    setApplicableTruckIds(['truck-01', 'truck-02', 'truck-03', 'truck-04']);
    setTruckIsolationStrict(false);
    setAntiBrushEnabled(true);
    setMaxUniversalBurnLimit('500');
    setPerUserLimit('3');
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (c: CouponItem) => {
    setEditingCoupon(c);
    setTitle(c.title);
    setCode(c.code);
    setSubtitle(c.subtitle || '');
    setBadgeText(c.badgeText || '');
    setCouponType(c.couponType);
    setDiscountValue(c.couponType === 'discount_percent' ? (c.discountValue * 10).toString() : c.discountValue.toString());
    setMinSpend(c.minSpend.toString());
    setMaxDiscountCap(c.maxDiscountCap ? c.maxDiscountCap.toString() : '20');
    setAllowStackWithActivity(c.allowStackWithActivity !== false);
    setAllowStackWithVIP(c.allowStackWithVIP !== false);
    setIsExclusive(c.isExclusive === true);
    setScopeType(c.scopeType);
    setSelectedCategories(c.scopeCategories || ['mains']);
    setTimeSlotType(c.timeSlotType);
    setCustomTimeStart(c.customTimeStart || '11:00');
    setCustomTimeEnd(c.customTimeEnd || '14:00');
    setDayRestriction(c.dayRestriction);
    setDesignStyle(c.designStyle);
    setClaimable(!!c.claimable);
    setShowOnFirstVisit(!!c.showOnFirstVisit);
    setAutoDispatchOnRegister(!!c.autoDispatchOnRegister);
    setAutoDispatchOnOrderDone(!!c.autoDispatchOnOrderDone);
    setShareBonusCut(c.shareBonusCut ? String(c.shareBonusCut) : '');
    setBgImageUrl(c.bgImageUrl || '');
    setCustomHtmlCode(c.customHtmlCode || '');
    setThemeColor(c.themeColor || '#d4af37');
    setTotalQuantity(c.totalQuantity.toString());
    setExpireDate(c.expireDate);
    setStatus(c.status);
    // Multi-truck isolation & risk fields
    setTruckScopeType(c.truckScopeType || 'all_trucks');
    setApplicableTruckIds(
      c.applicableTruckIds && c.applicableTruckIds.length > 0
        ? c.applicableTruckIds
        : ['truck-01', 'truck-02', 'truck-03', 'truck-04']
    );
    setTruckIsolationStrict(c.truckIsolationStrict ?? false);
    setAntiBrushEnabled(c.antiBrushEnabled ?? true);
    setMaxUniversalBurnLimit(c.maxUniversalBurnLimit ? c.maxUniversalBurnLimit.toString() : '500');
    setPerUserLimit(c.perUserLimit ? c.perUserLimit.toString() : '3');
    setIsModalOpen(true);
  };

  // Toggle status
  const handleToggleStatus = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    const updated = coupons.map((c) => {
      if (c.id === id) {
        const nextStatus = c.status === 'active' ? 'paused' : 'active';
        return { ...c, status: nextStatus as 'active' | 'paused' };
      }
      return c;
    });
    if (target) {
      const nextStatus = target.status === 'active' ? 'paused' : 'active';
      globalVersionEngine.recordDataMutation({
        module: 'coupons',
        entityId: id,
        entityName: target.title,
        actionType: 'update',
        beforeData: target,
        afterData: { ...target, status: nextStatus },
        customSummary: `优惠券【${target.title}】状态切换为：${nextStatus === 'active' ? '上线发放中' : '暂停发放'}`
      });
    }
    saveCoupons(updated);
    showToast('优惠券发放状态已更新！');
  };

  // Delete coupon
  const handleDeleteCoupon = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    const updated = coupons.filter((c) => c.id !== id);
    if (target) {
      globalVersionEngine.recordDataMutation({
        module: 'coupons',
        entityId: id,
        entityName: target.title,
        actionType: 'delete',
        beforeData: target,
        afterData: null,
        customSummary: `删除/下架优惠券【${target.title}】`
      });
      // 统一回收站：软删除入站（30 天保留，可恢复）
      softDeleteToRecycleBin({
        type: 'coupon',
        typeLabel: '优惠券',
        refId: id,
        label: target.title,
        snapshot: target,
        storageKey: 'obsidian_merchant_coupons',
        container: 'array',
        idField: 'id'
      });
    }
    saveCoupons(updated);
    showToast('优惠券已成功下架删除！');
  };

  // ===== 数据治理：发行/核销计数校准（店长专属，留痕审计） =====
  const dataGate = usePermissionGate('marketing:data_correct');
  const [calibratingCoupon, setCalibratingCoupon] = useState<CouponItem | null>(null);
  // 2026-11-19：持券人抽屉（指定客户作废/恢复/删除）与定向圈人抽屉
  const [holderCoupon, setHolderCoupon] = useState<CouponItem | null>(null);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [audienceCouponId, setAudienceCouponId] = useState<string | undefined>(undefined);
  const [designingCoupon, setDesigningCoupon] = useState<CouponItem | null>(null);
  // 2026-11-19：批量选择（批量启停/删除）
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // 2026-11-19：餐车选项改读真实注册表（商家可自建餐车），读不到才回落静态兜底
  const [truckOptions, setTruckOptions] = useState(() => readTruckOptions());
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [calIssued, setCalIssued] = useState<string>('0');
  const [calUsed, setCalUsed] = useState<string>('0');
  const [calNote, setCalNote] = useState<string>('');

  const handleOpenCalibrate = (c: CouponItem) => {
    setCalibratingCoupon(c);
    setCalIssued(String(c.issuedCount));
    setCalUsed(String(c.usedCount));
    setCalNote('');
  };

  const handleConfirmCalibrate = () => {
    if (!calibratingCoupon) return;
    const newIssued = parseInt(calIssued, 10);
    const newUsed = parseInt(calUsed, 10);
    if (Number.isNaN(newIssued) || Number.isNaN(newUsed) || newIssued < 0 || newUsed < 0 || newUsed > newIssued) {
      showToast('校准失败：请输入非负整数，且核销数不可大于发行数');
      return;
    }
    const res = executeSensitiveAction('marketing:data_correct', {
      module: 'marketing',
      actionLabel: '优惠券计数校准',
      entityName: `【${calibratingCoupon.title}】(${calibratingCoupon.code})`,
      detail: `发行 ${calibratingCoupon.issuedCount}→${newIssued}，核销 ${calibratingCoupon.usedCount}→${newUsed}${calNote ? `；原因：${calNote}` : ''}`
    }, () => {
      const updated = coupons.map((c) =>
        c.id === calibratingCoupon.id
          ? { ...c, issuedCount: newIssued, usedCount: newUsed }
          : c
      );
      saveCoupons(updated);
      return true;
    });
    showToast(res.message);
    if (res.ok) setCalibratingCoupon(null);
  };

  // Open targeted dispatch modal
  const handleOpenDispatchModal = (c: CouponItem) => {
    setDispatchCoupon(c);
    setDispatchTarget('all');
    setDispatchQuantityPerUser(1);
    setDispatchCustomMsg(`黑曜石餐车送您【${c.title}】，快去选购心仪现烤炙品吧！`);
    setDispatchModalOpen(true);
  };

  // Confirm targeted batch dispatch
  const handleExecuteDispatch = () => {
    if (!dispatchCoupon) return;

    let userList = safeGetStorage<UserCouponRecord[]>('obsidian_user_coupons', []);

    const targetLabelMap = {
      all: `全部会员客户 (共 ${memberAudienceStats.total} 人)`,
      new_customers: `近7天新注册进店客 (共 ${memberAudienceStats.newCustomers} 人)`,
      vip: `黑金 VIP 尊享会员 (共 ${memberAudienceStats.vip} 人)`,
      dormant: `超30天未消费沉睡客户 (共 ${memberAudienceStats.dormant} 人)`
    };

    const countMap = {
      all: memberAudienceStats.total,
      new_customers: memberAudienceStats.newCustomers,
      vip: memberAudienceStats.vip,
      dormant: memberAudienceStats.dormant
    };

    const targetCount = countMap[dispatchTarget];

    // Create user coupon records
    const newRecords: UserCouponRecord[] = [];
    for (let i = 0; i < dispatchQuantityPerUser; i++) {
      newRecords.push({
        userCouponId: `uc-dispatch-${Date.now()}-${i}`,
        couponId: dispatchCoupon.id,
        coupon: {
          ...dispatchCoupon,
          dispatchMessage: dispatchCustomMsg
        },
        status: 'available',
        acquiredAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
      });
    }

    userList = [...newRecords, ...userList];
    // 2026-11-08：批量派发统一走 couponEngine 单点（本地落盘 + 云差异上行）
    saveUserCouponRecords(userList);

    // Update merchant issued count
    const updatedCoupons = coupons.map((c) =>
      c.id === dispatchCoupon.id
        ? { ...c, issuedCount: c.issuedCount + targetCount * dispatchQuantityPerUser }
        : c
    );
    saveCoupons(updatedCoupons);

    setDispatchModalOpen(false);
    // 2026-11-19 诚实化：本环境无跨设备客群推送通道，真实效果 = 向本机会员券包注入 N 张。
    // 原实现虚报「向 1280 人派 1280 张」却只落 1-3 条记录，账实不符。
    showToast(
      `已向本机会员券包注入 ${newRecords.length} 张【${dispatchCoupon.title}】（演示环境无真实客群推送通道，跨客群派发未接入）`
    );
  };

  // Save Modal Form
  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !code.trim()) {
      showToast('请填写优惠券标题和券码');
      return;
    }

    const numVal = parseFloat(discountValue) || 0;
    const finalVal = couponType === 'discount_percent' ? numVal / 10 : numVal;
    const numMinSpend = parseFloat(minSpend) || 0;
    const numMaxCap = parseFloat(maxDiscountCap) || 20;
    const numTotalQty = parseInt(totalQuantity, 10) || 0;

    const catNameMap: Record<string, string> = {
      mains: '炙烤主餐',
      drinks: '精酿饮品',
      desserts: '时令甜品',
      snacks: '特色小吃'
    };
    const scopeCategoryNames = selectedCategories.map((cat) => catNameMap[cat] || cat);

    let timeSlotLabel = '全天全时段通用';
    if (timeSlotType === 'lunch_only') timeSlotLabel = '午市专享 11:00 - 14:00';
    else if (timeSlotType === 'dinner_night') timeSlotLabel = '晚市夜宵 17:00 - 23:00';
    else if (timeSlotType === 'custom') timeSlotLabel = `限时 ${customTimeStart} - ${customTimeEnd}`;

    let dayRestrictionLabel = '全周通用 (周一至周日)';
    if (dayRestriction === 'workdays_only') dayRestrictionLabel = '仅限工作日 (周一至周五)';
    else if (dayRestriction === 'weekends_only') dayRestrictionLabel = '仅限周末 (周六/周日)';

    const newCoupon: CouponItem = {
      id: editingCoupon ? editingCoupon.id : `cpn-${Date.now()}`,
      code: code.trim().toUpperCase(),
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      couponType,
      discountValue: finalVal,
      minSpend: numMinSpend,
      maxDiscountCap: couponType === 'discount_percent' ? numMaxCap : undefined,
      allowStackWithActivity,
      allowStackWithVIP,
      isExclusive,
      scopeType,
      scopeCategories: scopeType === 'category' ? selectedCategories : undefined,
      scopeCategoryNames: scopeType === 'category' ? scopeCategoryNames : undefined,
      timeSlotType,
      customTimeStart: timeSlotType === 'custom' ? customTimeStart : undefined,
      customTimeEnd: timeSlotType === 'custom' ? customTimeEnd : undefined,
      timeSlotLabel,
      dayRestriction,
      dayRestrictionLabel,
      designStyle,
      bgImageUrl: bgImageUrl.trim() || undefined,
      badgeText: badgeText.trim() || undefined,
      themeColor,
      customHtmlCode: customHtmlCode.trim() || undefined,
      claimable,
      showOnFirstVisit,
      autoDispatchOnRegister,
      autoDispatchOnOrderDone,
      shareBonusCut: Number(shareBonusCut) > 0 ? Number(shareBonusCut) : undefined,
      totalQuantity: numTotalQty,
      issuedCount: editingCoupon ? editingCoupon.issuedCount : 0,
      usedCount: editingCoupon ? editingCoupon.usedCount : 0,
      status,
      expireDate,
      createdAt: editingCoupon ? editingCoupon.createdAt : new Date().toISOString().substring(0, 10),
      // Multi-truck isolation and risk control
      truckScopeType,
      applicableTruckIds:
        truckScopeType === 'specific_trucks'
          ? applicableTruckIds
          : ['truck-01', 'truck-02', 'truck-03', 'truck-04'],
      applicableTruckNames:
        truckScopeType === 'specific_trucks'
          ? applicableTruckIds.map(
              (id) => truckOptions.find((t) => t.id === id)?.name || id
            )
          : ['全车队通用 (01/02/03/04号车)'],
      truckIsolationStrict: truckScopeType === 'specific_trucks' ? truckIsolationStrict : false,
      antiBrushEnabled,
      maxUniversalBurnLimit:
        truckScopeType === 'all_trucks' ? parseFloat(maxUniversalBurnLimit) || 500 : undefined,
      perUserLimit: parseInt(perUserLimit, 10) || 3
    };

    let updated: CouponItem[];
    if (editingCoupon) {
      updated = coupons.map((c) => (c.id === editingCoupon.id ? newCoupon : c));
      globalVersionEngine.recordDataMutation({
        module: 'coupons',
        entityId: newCoupon.id,
        entityName: newCoupon.title,
        actionType: 'update',
        beforeData: editingCoupon,
        afterData: newCoupon,
        customSummary: `修改优惠券配置【${newCoupon.title}】(${newCoupon.code})`
      });
      showToast(`优惠券【${newCoupon.title}】修改已保存并生效！`);
    } else {
      updated = [newCoupon, ...coupons];
      globalVersionEngine.recordDataMutation({
        module: 'coupons',
        entityId: newCoupon.id,
        entityName: newCoupon.title,
        actionType: 'create',
        beforeData: null,
        afterData: newCoupon,
        customSummary: `新增发行优惠券【${newCoupon.title}】(${newCoupon.code})`
      });
      showToast(`🎉 成功创建并上线优惠券【${newCoupon.title}】！`);
    }

    saveCoupons(updated);
    setIsModalOpen(false);
  };

  // Image Upload Helper
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setBgImageUrl(event.target.result as string);
          setDesignStyle('custom_image');
          showToast('封面设计图片已上传成功！');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Fill default template snippet
  const handleInsertHtmlTemplate = () => {
    const template = `<div class="p-3 bg-gradient-to-r from-[#111827] via-[#5e3200] to-[#001020] text-white rounded-xl border border-[#c26d00]/40 flex items-center justify-between ">
  <div class="flex items-center gap-2">
    <div class="w-8 h-8 rounded-lg bg-signal-amber-bg text-signal-amber flex items-center justify-center font-bold text-xs">VIP</div>
    <div>
      <div class="text-xs font-black tracking-wider text-[#dcbd7e]">主厨特选 · 专属特惠</div>
      <div class="font-label-micro text-[#E2E2DF]">黑曜石主厨定制专属金质勋章</div>
    </div>
  </div>
  <span class="text-xs font-code-sm font-bold text-[#dcbd7e] bg-black/60 px-2 py-0.5 rounded border border-signal-amber/30">官方认证</span>
</div>`;
    setCustomHtmlCode(template);
    setDesignStyle('custom_html');
    showToast('已载入自定义卡券设计 HTML 源码模版');
  };

  return (
    <div className="w-full space-y-space-md pb-10 text-text-prominent">
      {/* Top Banner & Stats —— 母版 PageTopDeck */}
      <div className="bg-card-bg rounded-console border border-border-main px-space-md py-space-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md pb-space-sm border-b border-border-main">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-console bg-dark-container text-white flex items-center justify-center shrink-0">
              <Ticket className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-headline-sm text-text-prominent font-bold">优惠券运营中枢</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-console bg-signal-live-surface border border-signal-live-border">
                  <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-live" />
                  <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">{stats.activeCount} 款发放中</span>
                </span>
                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase font-bold">v2.4-COUPON</span>
                <span className="font-label-micro uppercase tracking-wider text-text-muted hidden sm:inline">SYS_REF: SZ04-COUPON-DECK</span>
              </div>
              <p className="font-label-sm text-text-body mt-0.5">
                支持优惠叠加/互斥控制、新老客定向派发、全场/分类时段限制及跨餐车核销隔离风控。
              </p>
            </div>
          </div>

          <div className="flex items-center gap-space-sm self-start sm:self-auto flex-wrap">
            <button
              type="button"
              onClick={() => setIsDiagnosticModalOpen(true)}
              className="h-8 px-2.5 bg-card-bg text-text-secondary hover:bg-page-bg hover:text-text-prominent rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-border-main"
              title="一键检测二维码跳转、桌号、绑定、优惠、扫码枪全链路完整性"
            >
              <Scan className="w-3.5 h-3.5 text-signal-sky-strong" />
              <span>二维码与扫码枪检测</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="h-8 px-3 bg-dark-container text-white hover:bg-dark-container-hover rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建营销优惠券</span>
            </button>
          </div>
        </div>

        {/* 时间区间筛选（统计卡与列表统一按券创建日期过滤） */}
        <div className="pt-2.5 flex items-center justify-between gap-2 flex-wrap">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} compact />
          <span className="font-label-micro text-text-muted">
            统计口径：{dateRange ? dateRange.label : '全部时间'} · {rangedCoupons.length}/{coupons.length} 张券
          </span>
        </div>

        {/* 4 Stats Cards —— 母版指标卡六级结构 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-md pt-space-sm">
          <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
            <div>
              <span className="font-label-micro uppercase tracking-wider text-text-muted">ISSUED / REDEEMED</span>
              <div className="font-headline-sm text-text-prominent font-bold mt-0.5">累计发行与领取</div>
            </div>
            <div className="flex items-baseline gap-1 my-space-md">
              <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-text-prominent">{stats.totalIssued}</span>
              <span className="font-label-sm text-text-body">张</span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 rounded-console overflow-hidden">
              <div className="h-full bg-dark-container" style={{ width: '100%' }} />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-space-xs font-label-micro text-text-muted">
              <span>核销 {stats.totalUsed} 张</span>
              <span className="text-right">库存 {Math.max(0, stats.totalIssued - stats.totalUsed)} 张</span>
            </div>
          </div>

          <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
            <div>
              <span className="font-label-micro uppercase tracking-wider text-text-muted">REDEEMED</span>
              <div className="font-headline-sm text-text-prominent font-bold mt-0.5">累计核销使用</div>
            </div>
            <div className="flex items-baseline gap-1 my-space-md">
              <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-signal-live-text">{stats.totalUsed}</span>
              <span className="font-label-sm text-text-body">张</span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 rounded-console overflow-hidden">
              <div className="h-full bg-signal-live" style={{ width: `${Math.min(100, Number(stats.redemptionRate) || 0)}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-space-xs font-label-micro text-text-muted">
              <span>转化率 {stats.redemptionRate}%</span>
              <span className="text-right" title="模板计数器口径；与核销流水条数交叉核验">流水核验 {stats.redemptionLogCount} 条</span>
            </div>
          </div>

          <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
            <div>
              <span className="font-label-micro uppercase tracking-wider text-text-muted">CONVERSION</span>
              <div className="font-headline-sm text-text-prominent font-bold mt-0.5">核销转化率</div>
            </div>
            <div className="flex items-baseline gap-1 my-space-md">
              <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-signal-amber-strong">{stats.redemptionRate}</span>
              <span className="font-label-sm text-text-body">%</span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 rounded-console overflow-hidden">
              <div className="h-full bg-signal-amber" style={{ width: `${Math.min(100, Number(stats.redemptionRate) || 0)}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-space-xs font-label-micro text-text-muted">
              <span>行业参考 8–15%</span>
              <span className="text-right">按区间筛选</span>
            </div>
          </div>

          <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
            <div>
              <span className="font-label-micro uppercase tracking-wider text-text-muted">EST. SAVING</span>
              <div className="font-headline-sm text-text-prominent font-bold mt-0.5">核销实际抵扣合计</div>
            </div>
            <div className="flex items-baseline gap-1 my-space-md">
              <span className="font-headline-lg text-[32px] leading-none font-bold tabular-nums text-text-prominent">¥{stats.estimatedGmv}</span>
            </div>
            <div className="w-full bg-page-bg border border-border-main h-2 rounded-console overflow-hidden">
              <div className="h-full bg-dark-container" style={{ width: '100%' }} />
            </div>
            <div className="grid grid-cols-2 gap-2 mt-space-xs font-label-micro text-text-muted">
              <span>口径：核销流水实际抵扣</span>
              <span className="text-right">非平台 GMV</span>
            </div>
          </div>
        </div>

        {/* Marketing Automation Campaign Triggers */}
        <div className="mt-2.5 pt-2.5 border-t border-border-main grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="p-2 rounded-console bg-page-bg border border-border-main flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-signal-live-text shrink-0" />
              <div>
                <span className="font-medium text-xs text-text-prominent block">新客进店自动送「新人立减券」</span>
                <span className="font-label-micro text-text-muted">首次扫码/注册顾客自动到账无门槛券，提升首单转化</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !autoNewUserCoupon;
                setAutoNewUserCoupon(next);
                safeSetStorage('obsidian_marketing_auto_new_user_coupon', next);
                showToast(next ? '已开启新人进店自动送券！' : '已暂停新人进店自动送券');
              }}
              className={`px-2 py-0.5 rounded-console font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors border cursor-pointer ${
                autoNewUserCoupon
                  ? 'bg-signal-live-surface text-signal-live-text border-signal-live-border'
                  : 'bg-page-bg text-text-muted border-border-main'
              }`}
            >
              {autoNewUserCoupon ? (
                <><span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-live" />自动派券中</>
              ) : '已暂停'}
            </button>
          </div>

          <div className="p-2 rounded-console bg-page-bg border border-border-main flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-signal-sky-strong shrink-0" />
              <div>
                <span className="font-medium text-xs text-text-prominent block">满¥80订单完成自动赠「裂变返券」</span>
                <span className="font-label-micro text-text-muted">支付后引导分享至同事群，拉动老带新复购</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !autoFissionShareCoupon;
                setAutoFissionShareCoupon(next);
                safeSetStorage('obsidian_marketing_fission_share_coupon', next);
                showToast(next ? '已开启满80裂变返券！' : '已暂停裂变返券');
              }}
              className={`px-2 py-0.5 rounded-console font-label-micro font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors border cursor-pointer ${
                autoFissionShareCoupon
                  ? 'bg-signal-sky-surface text-signal-sky-strong border-signal-sky-border'
                  : 'bg-page-bg text-text-muted border-border-main'
              }`}
            >
              {autoFissionShareCoupon ? (
                <><span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-sky" />自动裂变中</>
              ) : '已暂停'}
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-card-bg rounded-console border border-border-main p-2.5 shadow-none flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 flex-wrap sm:flex-nowrap">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="搜索优惠券名称、券码 (如 UR-VIP5)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1 text-xs bg-card-bg border border-border-main hover:border-border-main focus:border-dark-container rounded-console outline-none text-text-prominent"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-2.5 py-1 bg-card-bg border border-border-main hover:border-border-main rounded-console text-xs font-medium text-text-prominent outline-none cursor-pointer"
          >
            <option value="all">全部券类型</option>
            <option value="amount_cut">满额立减券</option>
            <option value="no_threshold">无门槛立减券</option>
            <option value="discount_percent">折扣券 (打折)</option>
            <option value="delivery_free">免配送费券</option>
          </select>

          <select
            value={filterTruckScope}
            onChange={(e) => setFilterTruckScope(e.target.value)}
            className="px-2.5 py-1 bg-card-bg border border-border-main hover:border-border-main rounded-console text-xs font-medium text-text-prominent outline-none cursor-pointer"
          >
            <option value="all">全部餐车适用范围</option>
            <option value="all_trucks">🌐 全部餐车通用券</option>
            <option value="specific_trucks">🔒 多餐车专属隔离券</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1 bg-card-bg border border-border-main hover:border-border-main rounded-console text-xs font-medium text-text-prominent outline-none cursor-pointer"
          >
            <option value="all">全部状态</option>
            <option value="active">发放中 (在售)</option>
            <option value="paused">已暂停</option>
            <option value="ended">已下架</option>
          </select>
        </div>

        <span className="font-label-sm text-text-muted self-end sm:self-center flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const allIds = filteredCoupons.map((c) => c.id);
              const allSelected = allIds.length > 0 && allIds.every((id) => selectedIds.has(id));
              setSelectedIds(allSelected ? new Set() : new Set(allIds));
            }}
            className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            {filteredCoupons.length > 0 && filteredCoupons.every((c) => selectedIds.has(c.id)) ? '取消全选' : '全选'}
          </button>
          <button
            type="button"
            onClick={() => {
              const header = ['券码', '标题', '类型', '面额', '门槛', '封顶', '发行量', '已领', '已核销', '截止日', '状态', '专属性', '允许自助领取', '首访弹窗'];
              const rows = filteredCoupons.map((c) => [
                c.code, c.title, c.couponType, String(c.discountValue), String(c.minSpend),
                c.maxDiscountCap != null ? String(c.maxDiscountCap) : '',
                String(c.totalQuantity), String(c.issuedCount), String(c.usedCount),
                c.expireDate, c.status,
                c.truckScopeType === 'specific_trucks' ? '限定餐车' : '全车队',
                c.claimable ? '是' : '否', c.showOnFirstVisit ? '是' : '否'
              ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
              const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `优惠券模板-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(a.href);
              showToast(`已导出 ${filteredCoupons.length} 张券模板`);
            }}
            className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            导出 CSV
          </button>
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="h-7 px-2 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            导入 CSV
          </button>
          共找到 <strong className="text-text-prominent font-medium font-code-sm">{filteredCoupons.length}</strong> 张优惠券
        </span>
      </div>

      {/* Coupons Table / Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
        {filteredCoupons.map((coupon) => {
          return (
            <div
              key={coupon.id}
              className={`bg-card-bg rounded-console border p-space-md flex flex-col justify-between gap-space-sm transition-colors relative overflow-hidden ${
                (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).border || 'border-border-main'
              } ${coupon.status === 'active' ? '' : 'opacity-75'}`}
              style={
                coupon.designStyle === 'custom_image' && coupon.bgImageUrl
                  ? { backgroundImage: `url("${coupon.bgImageUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              {/* 风格语义色条（2px）—— 让 designStyle 在列表真实可见 */}
              <span
                className={`absolute top-0 left-0 right-0 h-[2px] ${
                  (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).strip
                }`}
              />
              {coupon.designStyle === 'custom_image' && coupon.bgImageUrl && (
                <span className="absolute inset-0 bg-black/45 pointer-events-none" />
              )}
              {/* ── 面额区 + 主体信息 ── */}
              <div className="flex items-stretch gap-space-md">
                {/* 面额区：三段式（类型 eyebrow → 主数字 → 门槛脚注），右侧虚线裁切保留券感 */}
                <div className={`relative w-[92px] shrink-0 flex flex-col items-center justify-center pr-space-md border-r border-dashed border-border-main ${
                  (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).faceBg
                }`}>
                  <span className="font-label-micro uppercase tracking-wider text-text-muted">
                    {coupon.couponType === 'discount_percent' ? '折扣' : coupon.couponType === 'delivery_free' ? '免配送' : '立减'}
                  </span>
                  {coupon.couponType === 'discount_percent' ? (
                    <div className="flex items-baseline gap-0.5 mt-0.5">
                      <span
                        className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${
                          coupon.themeColor ? '' : (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).accent
                        }`}
                        style={coupon.themeColor ? { color: coupon.themeColor } : undefined}
                      >
                        {(coupon.discountValue * 10).toFixed(1).replace(/\.0$/, '')}
                      </span>
                      <span className="font-label-sm font-bold text-text-secondary">折</span>
                    </div>
                  ) : coupon.couponType === 'delivery_free' ? (
                    <span className="font-headline-lg text-[32px] leading-none font-bold text-signal-sky-strong mt-0.5">免</span>
                  ) : (
                    <div className="flex items-baseline gap-0.5 mt-0.5">
                      <span className="font-label-md font-bold text-text-secondary">¥</span>
                      <span
                        className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${
                          coupon.themeColor ? '' : (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).accent
                        }`}
                        style={coupon.themeColor ? { color: coupon.themeColor } : undefined}
                      >
                        {coupon.discountValue}
                      </span>
                    </div>
                  )}
                  <span className="font-label-micro text-text-muted mt-1 truncate max-w-full">
                    {coupon.minSpend === 0 ? '无门槛' : `满¥${coupon.minSpend}`}
                  </span>
                </div>

                {/* 主体：标题 + 状态徽标 / 券码·有效期 / 副标题 */}
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-headline-sm font-bold text-text-prominent truncate">{coupon.title}</h4>
                        {coupon.badgeText && (
                          <span className={`font-label-micro border px-1.5 py-0.5 rounded-console font-bold uppercase tracking-wider shrink-0 ${
                            (FACE_THEMES[coupon.designStyle || 'black_gold'] || FACE_THEMES.black_gold).badge
                          }`}>
                            {coupon.badgeText}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-label-micro text-text-muted mt-1">
                        <span className="font-code-sm font-bold text-text-secondary bg-page-bg border border-border-main px-1.5 py-0.5 rounded-console">
                          {coupon.code}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-text-muted" />
                          至 {coupon.expireDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(coupon.id)}
                      onChange={(e) => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(coupon.id); else next.delete(coupon.id);
                          return next;
                        });
                      }}
                      className="w-3.5 h-3.5 accent-dark-container cursor-pointer"
                      title="选择该券以批量操作"
                    />
                    {(() => {
                      // 状态四态判定（可用/已领完/已过期/已停用）
                      const isExpired = coupon.expireDate && String(coupon.expireDate) < new Date().toISOString().slice(0, 10);
                      const isSoldOut = coupon.totalQuantity > 0 && coupon.issuedCount >= coupon.totalQuantity;
                      const statusMeta = isExpired
                        ? { label: '已过期', cls: 'bg-page-bg text-text-muted border-border-main', dot: null }
                        : isSoldOut
                        ? { label: '已领完', cls: 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber', dot: null }
                        : coupon.status === 'active'
                        ? { label: '发放中', cls: 'bg-signal-live-surface text-signal-live-text border-signal-live-border', dot: 'bg-signal-live animate-pulse' }
                        : { label: '已暂停', cls: 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border', dot: null };
                      return (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(coupon.id)}
                          className={`px-1.5 py-0.5 rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 border ${statusMeta.cls}`}
                          title="点击切换发放状态"
                        >
                          {statusMeta.dot && <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />}
                          {statusMeta.label}
                        </button>
                      );
                    })()}
                    </div>
                  </div>

                  <p className="font-label-sm text-text-body truncate mt-1">{coupon.subtitle || '全场餐品通用'}</p>
                </div>
              </div>

              {/* ── 规则徽标行：一色一义（风控类彩底，属性类统一灰底 + lucide 图标） ── */}
              <div className="bg-page-bg rounded-console border border-border-main px-space-sm py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {coupon.truckScopeType === 'specific_trucks' ? (
                    <span className="font-label-micro bg-signal-amber-bg border border-signal-amber text-signal-amber-strong px-1.5 py-0.5 rounded-console font-bold inline-flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate max-w-[120px]">
                        {coupon.applicableTruckNames?.join('/') || coupon.applicableTruckIds?.join('/') || '专属餐车'}
                      </span>
                      {coupon.truckIsolationStrict && (
                        <span className="bg-signal-critical-surface text-signal-critical-strong px-1 rounded-console">强隔离</span>
                      )}
                    </span>
                  ) : (
                    <span className="font-label-micro bg-signal-sky-surface border border-signal-sky-border text-signal-sky-strong px-1.5 py-0.5 rounded-console font-bold inline-flex items-center gap-1">
                      <Globe className="w-2.5 h-2.5 shrink-0" />
                      全车队通用
                      {coupon.maxUniversalBurnLimit && (
                        <span className="font-code-sm font-normal opacity-80">日限¥{coupon.maxUniversalBurnLimit}</span>
                      )}
                    </span>
                  )}

                  {coupon.antiBrushEnabled && (
                    <span className="font-label-micro bg-card-bg border border-border-main text-text-secondary px-1.5 py-0.5 rounded-console inline-flex items-center gap-1">
                      <ShieldCheck className="w-2.5 h-2.5 text-text-muted shrink-0" />
                      限{coupon.perUserLimit || 1}张
                    </span>
                  )}

                  <span className="font-label-micro bg-card-bg border border-border-main text-text-secondary px-1.5 py-0.5 rounded-console inline-flex items-center gap-1">
                    <Layers className="w-2.5 h-2.5 text-text-muted shrink-0" />
                    {coupon.scopeType === 'all_dishes' ? '全部菜品' : `分类 ${coupon.scopeCategoryNames?.join('/')}`}
                  </span>

                  <span className="font-label-micro bg-card-bg border border-border-main text-text-secondary px-1.5 py-0.5 rounded-console inline-flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5 text-text-muted shrink-0" />
                    {coupon.timeSlotLabel}
                  </span>

                  <span className="font-label-micro bg-card-bg border border-border-main text-text-secondary px-1.5 py-0.5 rounded-console inline-flex items-center gap-1">
                    <Calendar className="w-2.5 h-2.5 text-text-muted shrink-0" />
                    {coupon.dayRestrictionLabel}
                  </span>

                  <span
                    className={`font-label-micro px-1.5 py-0.5 rounded-console font-bold border ${
                      coupon.allowStackWithActivity !== false
                        ? 'bg-signal-live-surface text-signal-live-text border-signal-live-border'
                        : 'bg-signal-critical-surface text-signal-critical-strong border-signal-critical-border'
                    }`}
                  >
                    {coupon.allowStackWithActivity !== false ? '可叠满减' : '不叠满减'}
                  </span>

                  {coupon.isExclusive && (
                    <span className="font-label-micro bg-signal-amber-bg border border-signal-amber text-signal-amber-strong px-1.5 py-0.5 rounded-console font-bold inline-flex items-center gap-1">
                      <Award className="w-2.5 h-2.5 shrink-0" />
                      独享券
                    </span>
                  )}
                </div>

                {coupon.designStyle === 'custom_html' && coupon.customHtmlCode && (
                  <div
                    className="pt-1 pointer-events-none"
                    dangerouslySetInnerHTML={{ __html: coupon.customHtmlCode }}
                  />
                )}
              </div>

              {/* ── 底部：发行进度条 + 动作组（32px 命中区） ── */}
              <div className="pt-space-sm border-t border-border-main flex items-end justify-between gap-space-sm flex-wrap">
                <div className="flex-1 min-w-[170px]">
                  <div className="flex items-center justify-between font-label-micro text-text-muted">
                    <span>
                      核销 <b className="font-code-sm text-signal-live-text">{coupon.usedCount}</b>
                      {coupon.totalQuantity > 0 && (
                        <>{' · '}剩余 <b className="font-code-sm text-text-prominent">{Math.max(0, coupon.totalQuantity - coupon.issuedCount)}</b></>
                      )}
                    </span>
                    <span className="tabular-nums flex items-center gap-1.5">
                      {coupon.issuedCount}/{coupon.totalQuantity > 0 ? coupon.totalQuantity : '不限量'}
                      {coupon.totalQuantity > 0 &&
                        coupon.totalQuantity - coupon.issuedCount <= Math.max(1, coupon.totalQuantity * 0.2) && (
                          <span className="inline-flex items-center gap-1 px-1 rounded-console bg-signal-amber-bg border border-signal-amber text-signal-amber-strong font-bold">
                            <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-signal-amber" />
                            仅剩 {Math.max(0, coupon.totalQuantity - coupon.issuedCount)} 张
                          </span>
                        )}
                    </span>
                  </div>
                  <div className="w-full bg-page-bg border border-border-main h-2 rounded-console overflow-hidden mt-1">
                    <div
                      className={`h-full ${coupon.totalQuantity > 0 && coupon.issuedCount >= coupon.totalQuantity ? 'bg-signal-amber' : 'bg-dark-container'}`}
                      style={{ width: `${coupon.totalQuantity > 0 ? Math.min(100, (coupon.issuedCount / coupon.totalQuantity) * 100) : 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    /* 【P1-b】权威视角只读 + 无派券权限时禁用 */
                    disabled={isAuthorityView || !canDispatch}
                    title={isAuthorityView ? '权威视角只读，请切换到具体餐车' : !canDispatch ? '仅总部账号或店长可派券' : '按条件圈人后批量发券'}
                    onClick={() => { setAudienceCouponId(coupon.id); setAudienceOpen(true); }}
                    className="h-8 px-2.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3 h-3" />
                    <span>定向派券</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDesigningCoupon(coupon)}
                    className="w-8 h-8 inline-flex items-center justify-center text-text-muted hover:text-text-prominent hover:bg-page-bg rounded-console border border-transparent hover:border-border-main cursor-pointer transition-colors"
                    title="券面设计（风格 / 主题色 / 背景图 / HTML）"
                  >
                    <Palette className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setHolderCoupon(coupon)}
                    className="h-8 px-2.5 bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="查看持券人 · 可对指定客户作废/恢复/删除"
                  >
                    <Users className="w-3 h-3" />
                    <span>持券人</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openSharePoster(coupon)}
                    className="w-8 h-8 inline-flex items-center justify-center text-text-muted hover:text-text-prominent hover:bg-page-bg rounded-console border border-transparent hover:border-border-main cursor-pointer transition-colors"
                    title="生成扫码领券海报与二维码"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(coupon)}
                    className="w-8 h-8 inline-flex items-center justify-center text-text-muted hover:text-text-prominent hover:bg-page-bg rounded-console border border-transparent hover:border-border-main cursor-pointer transition-colors"
                    title="编辑属性"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!dataGate.allowed}
                    onClick={() => handleOpenCalibrate(coupon)}
                    className={`w-8 h-8 inline-flex items-center justify-center rounded-console border border-transparent transition-colors ${
                      dataGate.allowed
                        ? 'text-text-muted hover:text-signal-amber-strong hover:bg-signal-amber-bg hover:border-signal-amber cursor-pointer'
                        : 'text-text-light-mono cursor-not-allowed'
                    }`}
                    title={dataGate.allowed ? '校准发行/核销计数（店长权限，留痕审计）' : dataGate.reason || '需店长权限'}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={!dataGate.allowed}
                    onClick={() => {
                      if (!dataGate.allowed) {
                        showToast(dataGate.reason || '删除优惠券需要店长权限');
                        return;
                      }
                      handleDeleteCoupon(coupon.id);
                    }}
                    className={`w-8 h-8 inline-flex items-center justify-center rounded-console border border-transparent transition-colors ${
                      dataGate.allowed
                        ? 'text-text-muted hover:text-signal-critical-text hover:bg-signal-critical-surface hover:border-signal-critical-border cursor-pointer'
                        : 'text-text-light-mono cursor-not-allowed'
                    }`}
                    title={dataGate.allowed ? '删除（入回收站 30 天可恢复，店长权限）' : dataGate.reason || '需店长权限'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 批量操作 Ribbon */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-dark-container text-white rounded-console shadow-console-2 px-3 py-2 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2">
          <span className="font-label-micro font-bold uppercase tracking-wider">已选 {selectedIds.size} 张</span>
          <span className="w-px h-4 bg-white/20" />
          <button
            type="button"
            onClick={() => {
              const updated = coupons.map((c) => (selectedIds.has(c.id) ? { ...c, status: 'active' as const } : c));
              saveCoupons(updated);
              showToast(`已批量启用 ${selectedIds.size} 张券`);
              setSelectedIds(new Set());
            }}
            className="h-7 px-2 rounded-console bg-white/10 hover:bg-white/20 font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            批量启用
          </button>
          <button
            type="button"
            onClick={() => {
              const updated = coupons.map((c) => (selectedIds.has(c.id) ? { ...c, status: 'paused' as const } : c));
              saveCoupons(updated);
              showToast(`已批量暂停 ${selectedIds.size} 张券`);
              setSelectedIds(new Set());
            }}
            className="h-7 px-2 rounded-console bg-white/10 hover:bg-white/20 font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            批量暂停
          </button>
          <button
            type="button"
            onClick={() => {
              const ids = selectedIds;
              const updated = coupons.filter((c) => !ids.has(c.id));
              saveCoupons(updated);
              showToast(`已删除 ${ids.size} 张券`);
              setSelectedIds(new Set());
            }}
            className="h-7 px-2 rounded-console bg-signal-critical-strong hover:opacity-90 font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            批量删除
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            className="h-7 px-2 rounded-console hover:bg-white/10 font-label-micro font-bold uppercase tracking-wider cursor-pointer text-white/70"
          >
            取消
          </button>
        </div>
      )}

      {/* MODAL: CSV 导入 */}
      {importModalOpen && (
        <CouponImportModal
          existingCoupons={coupons}
          onClose={() => setImportModalOpen(false)}
          showToast={showToast}
          onImport={(items) => {
            const merged = [...items, ...coupons];
            saveCoupons(merged);
            setCoupons(merged);
          }}
        />
      )}

      {/* MODAL 1: Targeted Batch Dispatch Modal */}
      {dispatchModalOpen && dispatchCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-[2px] animate-in fade-in">
          <div className="bg-card-bg w-full max-w-lg rounded-console border border-border-main shadow-console-2 overflow-hidden text-text-prominent animate-in zoom-in-95">
            <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <Send className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">
                  定向精准批量派发优惠券
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                className="text-white/60 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-space-md space-y-space-sm">
              {/* Selected Coupon Card */}
              <div className="p-2.5 bg-page-bg border border-border-main rounded-console flex items-center justify-between">
                <div>
                  <div className="font-medium text-text-prominent">{dispatchCoupon.title}</div>
                  <div className="font-label-micro text-text-muted">
                    券码: <span className="font-code-sm">{dispatchCoupon.code}</span> · 面额:{' '}
                    {dispatchCoupon.couponType === 'discount_percent'
                      ? `${(dispatchCoupon.discountValue * 10).toFixed(1)}折`
                      : `¥${dispatchCoupon.discountValue}`}
                  </div>
                </div>
                <span className="font-label-micro bg-card-bg px-2 py-0.5 rounded-console border border-border-main font-medium text-text-prominent">
                  待派发
                </span>
              </div>

              {/* Target Segment */}
              <div>
                <label className="block font-label-sm font-medium text-text-prominent mb-1.5">
                  选择受众客群分层 (Target Segment)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'all', label: '全部会员客户', desc: `会员档案 ${memberAudienceStats.total} 人${memberAudienceStats.hasData ? '' : '（档案为空）'}`, icon: Users },
                    { id: 'new_customers', label: '新客进店客群', desc: `近7天注册 ${memberAudienceStats.newCustomers} 人`, icon: Sparkles },
                    { id: 'vip', label: '黑金 VIP 尊享', desc: `高等级会员 ${memberAudienceStats.vip} 人`, icon: Award },
                    { id: 'dormant', label: '唤醒沉睡客户', desc: `超30天未消费 ${memberAudienceStats.dormant} 人`, icon: RefreshCw }
                  ].map((seg) => {
                    const IconComp = seg.icon;
                    const isSelected = dispatchTarget === seg.id;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setDispatchTarget(seg.id as any)}
                        className={`p-2 rounded-console border text-left cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-dark-container text-white border-dark-container'
                            : 'bg-card-bg border-border-main hover:bg-page-bg'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-medium text-xs">
                          <IconComp className={`w-3.5 h-3.5 ${isSelected ? 'text-signal-live' : 'text-text-muted'}`} />
                          <span>{seg.label}</span>
                        </div>
                        <div className={`font-label-micro mt-0.5 ${isSelected ? 'text-white/60' : 'text-text-muted'}`}>
                          {seg.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Per User */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-label-sm font-medium text-text-prominent mb-1">每人派发张数</label>
                  <select
                    value={dispatchQuantityPerUser}
                    onChange={(e) => setDispatchQuantityPerUser(parseInt(e.target.value, 10) || 1)}
                    className="w-full p-1.5 bg-card-bg border border-border-main rounded-console font-medium text-xs outline-none"
                  >
                    <option value={1}>每人 1 张</option>
                    <option value={2}>每人 2 张 (双倍惊喜)</option>
                    <option value={3}>每人 3 张 (全周聚餐券)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-label-sm font-medium text-text-prominent mb-1">到账方式</label>
                  <div className="p-1.5 bg-page-bg border border-border-main rounded-console font-label-micro text-text-muted">
                    会员券包内到账（应用内弹窗）；服务号模版消息未接入
                  </div>
                </div>
              </div>

              {/* Custom Marketing Greeting Msg */}
              <div>
                <label className="block font-label-sm font-medium text-text-prominent mb-1">
                  推送赠言与营销话术
                </label>
                <input
                  type="text"
                  value={dispatchCustomMsg}
                  onChange={(e) => setDispatchCustomMsg(e.target.value)}
                  className="w-full p-1.5 bg-card-bg border border-border-main rounded-console text-xs outline-none focus:border-dark-container"
                />
              </div>
            </div>

            <div className="bg-page-bg px-4 py-2.5 border-t border-border-main flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDispatchModalOpen(false)}
                className="px-3 py-1 bg-card-bg border border-border-main rounded-console text-xs font-medium text-text-muted hover:bg-page-bg cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleExecuteDispatch}
                className="px-3.5 py-1 bg-dark-container hover:bg-dark-container-hover text-white rounded-console font-medium text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3 h-3 text-signal-live" />
                <span>立即批量派发</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: QR Code Poster Modal */}
      {shareQrModalOpen && shareQrCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-[2px] animate-in fade-in">
          <div className="bg-card-bg w-full max-w-sm rounded-console border border-border-main shadow-console-2 overflow-hidden text-center animate-in zoom-in-95">
            <div className="bg-dark-container px-space-md py-space-sm flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <QrCode className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">扫码领券海报与二维码</h3>
              </div>
              <button
                type="button"
                onClick={() => setShareQrModalOpen(false)}
                className="text-text-muted hover:text-text-prominent cursor-pointer text-xs p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-page-bg rounded-console border border-border-main space-y-2">
              <div className="font-label-micro font-medium text-text-muted tracking-wider uppercase font-code-sm">URBAN RADAR · 流动餐车</div>
              <div className="text-sm font-medium text-text-prominent">{shareQrCoupon.title}</div>
              
              {/* Truck Scope Pill */}
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-console font-label-micro font-normal bg-card-bg border border-border-main text-text-muted">
                {shareQrCoupon.truckScopeType === 'specific_trucks' ? (
                  <>
                    <Lock className="w-2.5 h-2.5 text-signal-amber-strong" />
                    <span>指定餐车: {shareQrCoupon.applicableTruckNames?.join(' / ') || '专属隔离车'}</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-2.5 h-2.5 text-signal-sky-strong" />
                    <span>全部餐车通用 (全车队通兑)</span>
                  </>
                )}
              </div>

              {/* Vector SVG QR Code Container */}
              <div className="w-40 h-40 mx-auto bg-card-bg rounded-console border border-border-main p-2 flex items-center justify-center overflow-hidden">
                {shareQrSvg ? (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: shareQrSvg }}
                  />
                ) : (
                  <QrCode className="w-32 h-32 text-text-light-mono animate-pulse" />
                )}
              </div>

              <div className="font-label-sm text-text-muted font-code-sm">
                兑换码: <span className="text-text-prominent font-medium tracking-wider">{shareQrCoupon.code}</span>
              </div>
            </div>

            {/* Jump URL preview and copy */}
            <div className="bg-page-bg border border-border-main rounded-console p-2 text-left space-y-1 font-label-sm">
              <div className="text-text-muted font-normal flex items-center justify-between font-label-micro">
                <span>🔗 二维码直达链接:</span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(shareQrUrl);
                    showToast(ok ? '已复制跳转链接！' : '复制链接失败');
                  }}
                  className="text-signal-sky-strong hover:underline cursor-pointer flex items-center gap-0.5"
                >
                  <Copy className="w-2.5 h-2.5" /> 复制
                </button>
              </div>
              <div className="font-code-sm font-label-micro text-text-prominent break-all select-all bg-card-bg p-1 rounded-console border border-border-main">
                {shareQrUrl || `${window.location.origin}/#coupon=${shareQrCoupon.code}`}
              </div>
            </div>

            {/* Quick Test Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const res = claimCouponByCode(shareQrCoupon.code);
                  playScannerBeep('beep_order');
                  showToast(res.message);
                }}
                className="py-1.5 px-2 bg-card-bg hover:bg-page-bg text-text-prominent border border-border-main rounded-console font-medium text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
                title="模拟扫码枪直接读取并领券入包"
              >
                <Scan className="w-3.5 h-3.5 text-signal-amber-strong" />
                <span>模拟扫码枪认领</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (shareQrCoupon) {
                    const shareText = [
                      `【当前餐车 · 优惠领券】${shareQrCoupon.title}`,
                      `兑换码：${shareQrCoupon.code}`,
                      `适用车位：${shareQrCoupon.applicableTruckNames?.join(' / ') || '全车队通用'}`,
                      `扫码领券直达：${shareQrUrl}`
                    ].join('\n');
                    const ok = await copyTextToClipboard(shareText);
                    showToast(ok ? '已复制领券海报图文与兑换码到剪贴板！' : '复制失败，请手动长按选择复制');
                  }
                  setShareQrModalOpen(false);
                }}
                className="py-1.5 px-2 bg-card-bg hover:bg-page-bg text-text-prominent border border-border-main rounded-console font-medium text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>复制海报图文</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (!shareQrCoupon) return;
                  try {
                    const faceText =
                      shareQrCoupon.couponType === 'discount_percent'
                        ? `${(shareQrCoupon.discountValue * 10).toFixed(1).replace(/\.0$/, '')}折`
                        : shareQrCoupon.couponType === 'delivery_free'
                        ? '免配送'
                        : `¥${shareQrCoupon.discountValue}`;
                    const dataUrl = await renderCouponPoster({
                      title: shareQrCoupon.title,
                      faceLabel:
                        shareQrCoupon.couponType === 'discount_percent'
                          ? '折扣'
                          : shareQrCoupon.couponType === 'delivery_free'
                          ? '免配送'
                          : '立减',
                      faceText,
                      code: shareQrCoupon.code,
                      qrSvg: shareQrSvg,
                      subtitle: shareQrCoupon.subtitle || undefined,
                      scopeText:
                        shareQrCoupon.truckScopeType === 'specific_trucks'
                          ? `适用餐车：${shareQrCoupon.applicableTruckNames?.join(' / ') || '专属隔离车'}`
                          : '全部餐车通用（全车队通兑）',
                      expireText: `有效期至 ${shareQrCoupon.expireDate}`
                    });
                    downloadDataUrl(dataUrl, `领券海报-${shareQrCoupon.code}.png`);
                    showToast('海报 PNG 已下载');
                  } catch {
                    showToast('海报生成失败，请重试或改用「复制海报图文」');
                  }
                }}
                className="py-1.5 px-2 bg-dark-container hover:bg-dark-container-hover text-white rounded-console font-medium text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下载 PNG 海报</span>
              </button>
            </div>

            {/* Link to full diagnostic view */}
            <div className="pt-1.5 border-t border-border-main">
              <button
                type="button"
                onClick={() => {
                  setShareQrModalOpen(false);
                  setIsDiagnosticModalOpen(true);
                }}
                className="w-full py-1 text-signal-sky-strong hover:text-signal-sky-strong font-label-micro font-normal flex items-center justify-center gap-1 cursor-pointer"
              >
                <Sliders className="w-3 h-3" />
                <span>前往「二维码与扫码枪完整性检测中心」</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT COUPON MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-2xs animate-in fade-in">
          <div className="bg-card-bg w-full max-w-3xl max-h-[92vh] rounded-console border border-border-main shadow-console-2 flex flex-col overflow-hidden text-text-prominent animate-in zoom-in-95">
            {/* Modal Header —— 母版深色头 */}
            <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                  <Ticket className="w-3.5 h-3.5 text-accent-orange" />
                </div>
                <h3 className="font-headline-sm font-bold text-white">
                  {editingCoupon ? '编辑优惠券属性与规则' : '新建营销优惠券'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/60 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveForm} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
              {/* Section 1: Basic Info */}
              <div className="space-y-2">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  <span>1. 基础信息与券码</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">优惠券名称 *</label>
                    <input
                      type="text"
                      required
                      placeholder="如：午市炙烤专享满减券"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-medium text-text-prominent"
                    />
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">兑换券码 (Code) *</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        required
                        placeholder="如：UR-LUNCH10"
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        className="flex-1 px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none uppercase font-code-sm font-medium text-text-prominent focus:border-dark-container"
                      />
                      <button
                        type="button"
                        onClick={() => setCode(`UR-${Math.floor(1000 + Math.random() * 9000)}`)}
                        className="px-2 py-1 bg-page-bg hover:bg-page-bg border border-border-main rounded-console font-label-micro font-normal text-text-prominent cursor-pointer"
                      >
                        随机生成
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">副标题/宣传语</label>
                    <input
                      type="text"
                      placeholder="如：写字楼工位午间专送"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container text-text-prominent"
                    />
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">右上角标</label>
                    <input
                      type="text"
                      placeholder="如：午市特惠 / VIP专享 / 限量"
                      value={badgeText}
                      onChange={(e) => setBadgeText(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container text-text-prominent"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Type and Discount Value */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  2. 优惠方式与使用门槛
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setCouponType('amount_cut')}
                    className={`p-2 rounded-console border text-center cursor-pointer transition-colors ${
                      couponType === 'amount_cut'
                        ? 'bg-dark-container text-white border-dark-container font-medium'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <DollarSign className="w-3.5 h-3.5 mx-auto mb-1" />
                    <span>满额立减券</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCouponType('no_threshold');
                      setMinSpend('0');
                    }}
                    className={`p-2 rounded-console border text-center cursor-pointer transition-colors ${
                      couponType === 'no_threshold'
                        ? 'bg-dark-container text-white border-dark-container font-medium'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 mx-auto mb-1" />
                    <span>无门槛立减券</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCouponType('discount_percent')}
                    className={`p-2 rounded-console border text-center cursor-pointer transition-colors ${
                      couponType === 'discount_percent'
                        ? 'bg-dark-container text-white border-dark-container font-medium'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5 mx-auto mb-1" />
                    <span>折扣券 (打折)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCouponType('delivery_free');
                      setDiscountValue('5');
                    }}
                    className={`p-2 rounded-console border text-center cursor-pointer transition-colors ${
                      couponType === 'delivery_free'
                        ? 'bg-dark-container text-white border-dark-container font-medium'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 mx-auto mb-1" />
                    <span>免配送费券</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      {couponType === 'discount_percent' ? '折扣比例 (如 8.5 表示8.5折)' : '立减金额 (¥) *'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-code-sm font-medium text-text-prominent"
                    />
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      最低消费门槛 (0为无门槛)
                    </label>
                    <input
                      type="number"
                      value={minSpend}
                      onChange={(e) => setMinSpend(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-code-sm font-medium text-text-prominent"
                    />
                  </div>

                  {couponType === 'discount_percent' && (
                    <div>
                      <label className="font-label-micro font-normal text-text-muted block mb-1">
                        最高优惠封顶上限 (¥)
                      </label>
                      <input
                        type="number"
                        value={maxDiscountCap}
                        onChange={(e) => setMaxDiscountCap(e.target.value)}
                        className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-code-sm font-medium text-text-prominent"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Section 3: Stacking & Exclusivity Rules */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  3. 优惠叠加与互斥规则
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="p-2 rounded-console border border-border-main bg-page-bg flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-medium text-xs text-text-prominent">允许与满减活动同享</div>
                      <div className="font-label-micro text-text-muted">可与全场阶梯满减叠加</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowStackWithActivity}
                      onChange={(e) => setAllowStackWithActivity(e.target.checked)}
                      className="w-3.5 h-3.5 cursor-pointer accent-dark-container"
                    />
                  </label>

                  <label className="p-2 rounded-console border border-border-main bg-page-bg flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-medium text-xs text-text-prominent">允许与VIP会员立减同享</div>
                      <div className="font-label-micro text-text-muted">会员尊享额外立减</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowStackWithVIP}
                      onChange={(e) => setAllowStackWithVIP(e.target.checked)}
                      className="w-3.5 h-3.5 cursor-pointer accent-dark-container"
                    />
                  </label>

                  <label className="p-2 rounded-console border border-border-main bg-page-bg flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="font-medium text-xs text-text-prominent">设为专属独享券</div>
                      <div className="font-label-micro text-text-muted">不可与其他任何优惠同享</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isExclusive}
                      onChange={(e) => setIsExclusive(e.target.checked)}
                      className="w-3.5 h-3.5 cursor-pointer accent-dark-container"
                    />
                  </label>
                </div>
              </div>

              {/* Section 4: Scope and Classification */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  4. 适用菜品范围
                </span>

                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="scopeType"
                      checked={scopeType === 'all_dishes'}
                      onChange={() => setScopeType('all_dishes')}
                      className="accent-dark-container"
                    />
                    <span className="text-xs font-normal text-text-prominent">全场全部菜品通用</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="scopeType"
                      checked={scopeType === 'category'}
                      onChange={() => setScopeType('category')}
                      className="accent-dark-container"
                    />
                    <span className="text-xs font-normal text-text-prominent">限定指定分类菜品</span>
                  </label>
                </div>

                {scopeType === 'category' && (
                  <div className="p-2 bg-page-bg rounded-console border border-border-main space-y-1.5">
                    <span className="font-label-micro font-normal text-text-muted block">勾选适用的菜品大类：</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'mains', label: '炙烤主餐' },
                        { id: 'drinks', label: '精酿饮品' },
                        { id: 'desserts', label: '时令甜品' },
                        { id: 'snacks', label: '特色小吃' }
                      ].map((cat) => {
                        const isChecked = selectedCategories.includes(cat.id as any);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              if (isChecked) {
                                if (selectedCategories.length > 1) {
                                  setSelectedCategories(selectedCategories.filter((c) => c !== cat.id));
                                }
                              } else {
                                setSelectedCategories([...selectedCategories, cat.id as any]);
                              }
                            }}
                            className={`px-2 py-0.5 rounded-console border text-xs font-medium transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-dark-container text-white border-dark-container'
                                : 'bg-card-bg text-text-prominent border-border-main hover:bg-page-bg'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4.1: Multi-truck Scope and Isolation */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <div className="flex items-center justify-between border-b border-border-main pb-1">
                  <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-signal-sky-strong" />
                    4.1 餐车运营范围与分车隔离机制
                  </span>
                  <span className="font-label-micro text-text-muted">多餐车独立核算 / 全车队引流通兑</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    onClick={() => {
                      setTruckScopeType('all_trucks');
                      setTruckIsolationStrict(false);
                    }}
                    className={`p-2.5 rounded-console border cursor-pointer transition-colors flex items-start gap-2 ${
                      truckScopeType === 'all_trucks'
                        ? 'bg-signal-sky-surface border-signal-sky-border text-text-prominent'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <input
                      type="radio"
                      name="truckScopeType"
                      checked={truckScopeType === 'all_trucks'}
                      onChange={() => {
                        setTruckScopeType('all_trucks');
                        setTruckIsolationStrict(false);
                      }}
                      className="accent-dark-container mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium flex items-center gap-1">
                        <Globe className="w-3 h-3 text-signal-sky-strong" />
                        <span>全部餐车通用券 (全队通兑)</span>
                      </div>
                      <p className="font-label-micro text-text-muted leading-relaxed">
                        适用于品牌促销。顾客在各号餐车均可核销，系统自动跨车分摊。
                      </p>
                    </div>
                  </label>

                  <label
                    onClick={() => setTruckScopeType('specific_trucks')}
                    className={`p-2.5 rounded-console border cursor-pointer transition-colors flex items-start gap-2 ${
                      truckScopeType === 'specific_trucks'
                        ? 'bg-signal-amber-bg border-signal-amber text-text-prominent'
                        : 'bg-card-bg border-border-main text-text-prominent hover:bg-page-bg'
                    }`}
                  >
                    <input
                      type="radio"
                      name="truckScopeType"
                      checked={truckScopeType === 'specific_trucks'}
                      onChange={() => setTruckScopeType('specific_trucks')}
                      className="accent-dark-container mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium flex items-center gap-1">
                        <Lock className="w-3 h-3 text-signal-amber-strong" />
                        <span>多餐车专属隔离券 (指定餐车核销)</span>
                      </div>
                      <p className="font-label-micro text-text-muted leading-relaxed">
                        适用于单一站点商圈引流，其他餐车站台将严格阻断核销与盗刷。
                      </p>
                    </div>
                  </label>
                </div>

                {truckScopeType === 'specific_trucks' && (
                  <div className="p-2.5 bg-page-bg rounded-console border border-signal-amber space-y-2 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="font-label-micro font-medium text-text-prominent">
                        勾选允许核销的餐车站点（至少选1辆）：
                      </span>
                      <span className="font-label-micro text-signal-amber-strong font-normal">已选 {applicableTruckIds.length} 辆车</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {truckOptions.map((truck) => {
                        const isChecked = applicableTruckIds.includes(truck.id);
                        return (
                          <button
                            key={truck.id}
                            type="button"
                            onClick={() => {
                              if (isChecked) {
                                if (applicableTruckIds.length > 1) {
                                  setApplicableTruckIds(applicableTruckIds.filter((id) => id !== truck.id));
                                } else {
                                  showToast('多餐车隔离模式下，至少需保留 1 辆适用餐车');
                                }
                              } else {
                                setApplicableTruckIds([...applicableTruckIds, truck.id]);
                              }
                            }}
                            className={`p-1.5 rounded-console border text-left flex items-center justify-between transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-signal-amber-bg border-signal-amber text-text-prominent font-medium'
                                : 'bg-card-bg border-border-main text-text-muted hover:bg-page-bg'
                            }`}
                          >
                            <span className="text-xs">{truck.name}</span>
                            <span
                              className={`font-label-micro px-1 py-0.2 rounded-console font-code-sm ${
                                isChecked ? 'bg-signal-amber-strong text-white font-medium' : 'bg-page-bg text-text-muted'
                              }`}
                            >
                              {isChecked ? '✓ 允许' : '隔离'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-1.5 border-t border-signal-amber/50 flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={truckIsolationStrict}
                          onChange={(e) => setTruckIsolationStrict(e.target.checked)}
                          className="accent-dark-container"
                        />
                        <span className="text-xs font-normal text-signal-critical-strong">
                          启用物理风控强隔离 (非绑定餐车结算时，严禁选用防止跨店盗刷)
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4.2: Marketing Risk Control & Budget Limits */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <div className="flex items-center justify-between border-b border-border-main pb-1">
                  <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-signal-live-text" />
                    4.2 营销风控与核销熔断控制
                  </span>
                  <span className="font-label-micro text-signal-live-strong font-normal">防刷单 / 资损熔断兜底</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      单用户限领/限核销上限
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={perUserLimit}
                        onChange={(e) => setPerUserLimit(e.target.value)}
                        className="w-full px-2 py-1 text-xs bg-card-bg border border-border-main rounded-console text-text-prominent font-code-sm"
                      />
                      <span className="text-xs text-text-muted">张/人</span>
                    </div>
                  </div>

                  {truckScopeType === 'all_trucks' && (
                    <div>
                      <label className="font-label-micro font-normal text-text-muted block mb-1">
                        全车队单日补贴熔断限额
                      </label>
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-text-muted">¥</span>
                        <input
                          type="number"
                          min="50"
                          step="50"
                          value={maxUniversalBurnLimit}
                          onChange={(e) => setMaxUniversalBurnLimit(e.target.value)}
                          className="w-full px-2 py-1 text-xs bg-card-bg border border-border-main rounded-console text-text-prominent font-code-sm"
                        />
                        <span className="text-xs text-text-muted">元/日</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center pt-3">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={antiBrushEnabled}
                        onChange={(e) => setAntiBrushEnabled(e.target.checked)}
                        className="accent-dark-container"
                      />
                      <span className="text-xs font-normal text-text-prominent">
                        开启高频风控防御
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Section 5: Time Slot & Workday Restrictions */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  5. 使用时段与工作日限制
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      适用时段
                    </label>
                    <select
                      value={timeSlotType}
                      onChange={(e) => setTimeSlotType(e.target.value as any)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none font-medium text-text-prominent cursor-pointer"
                    >
                      <option value="all_day">全天全时段通用 (00:00 - 23:59)</option>
                      <option value="lunch_only">午市专享 (11:00 - 14:00)</option>
                      <option value="dinner_night">晚市夜宵专享 (17:00 - 23:00)</option>
                      <option value="custom">自定义指定时段</option>
                    </select>

                    {timeSlotType === 'custom' && (
                      <div className="flex items-center gap-1.5 pt-1.5">
                        <input
                          type="time"
                          value={customTimeStart}
                          onChange={(e) => setCustomTimeStart(e.target.value)}
                          className="px-2 py-0.5 bg-card-bg border border-border-main rounded-console text-xs text-text-prominent"
                        />
                        <span className="text-text-muted">至</span>
                        <input
                          type="time"
                          value={customTimeEnd}
                          onChange={(e) => setCustomTimeEnd(e.target.value)}
                          className="px-2 py-0.5 bg-card-bg border border-border-main rounded-console text-xs text-text-prominent"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      工作日/周末适用限制
                    </label>
                    <select
                      value={dayRestriction}
                      onChange={(e) => setDayRestriction(e.target.value as any)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none font-medium text-text-prominent cursor-pointer"
                    >
                      <option value="all_week">全周通用 (周一至周日)</option>
                      <option value="workdays_only">仅限工作日 (周一至周五)</option>
                      <option value="weekends_only">仅限周末/节假日 (周六/周日)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 6: Expiry & Issuance */}
              <div className="space-y-2 pt-2 border-t border-border-main">
                <span className="font-label-sm font-medium text-text-prominent flex items-center gap-1.5 border-b border-border-main pb-1">
                  6. 发放总量与有效期
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">
                      发行总量 (0为不限量)
                    </label>
                    <input
                      type="number"
                      value={totalQuantity}
                      onChange={(e) => setTotalQuantity(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-code-sm font-medium text-text-prominent"
                    />
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">截止日期 *</label>
                    <input
                      type="date"
                      required
                      value={expireDate}
                      onChange={(e) => setExpireDate(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none focus:border-dark-container font-code-sm font-medium text-text-prominent"
                    />
                  </div>

                  <div>
                    <label className="font-label-micro font-normal text-text-muted block mb-1">上线状态</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                      className="w-full px-2.5 py-1 text-xs bg-card-bg border border-border-main rounded-console outline-none font-medium text-text-prominent cursor-pointer"
                    >
                      <option value="active">立即上线发放</option>
                      <option value="paused">暂时暂停</option>
                    </select>
                  </div>
                </div>

                {/* 2026-11-19：食客端触达开关 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-space-sm">
                  <label className="flex items-start gap-2 p-2 rounded-console border border-border-main bg-page-bg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={claimable}
                      onChange={(e) => setClaimable(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 accent-dark-container"
                    />
                    <span>
                      <span className="block font-label-sm font-bold text-text-prominent">允许顾客自助领取</span>
                      <span className="block font-label-micro text-text-muted">开启后出现在食客「券包 · 可领取」中（仍受库存与限领约束）</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 p-2 rounded-console border border-border-main bg-page-bg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOnFirstVisit}
                      onChange={(e) => setShowOnFirstVisit(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 accent-dark-container"
                    />
                    <span>
                      <span className="block font-label-sm font-bold text-text-prominent">首屏展示（新人礼包）</span>
                      <span className="block font-label-micro text-text-muted">开启后在食客入口页「优惠信息」轮播与三栏快速领券中展示，需同时开启「允许自助领取」</span>
                    </span>
                  </label>
                </div>

                {/* 自动发放规则 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-space-sm">
                  <label className="flex items-center gap-2 p-2 rounded-console border border-border-main bg-page-bg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDispatchOnRegister}
                      onChange={(e) => setAutoDispatchOnRegister(e.target.checked)}
                      className="w-3.5 h-3.5 accent-dark-container"
                    />
                    <span className="font-label-sm text-text-secondary">新客注册自动发</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-console border border-border-main bg-page-bg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDispatchOnOrderDone}
                      onChange={(e) => setAutoDispatchOnOrderDone(e.target.checked)}
                      className="w-3.5 h-3.5 accent-dark-container"
                    />
                    <span className="font-label-sm text-text-secondary">下单完成后自动发</span>
                  </label>
                  <div className="flex items-center gap-2 p-2 rounded-console border border-border-main bg-page-bg">
                    <span className="font-label-sm text-text-secondary shrink-0">裂变双方面额</span>
                    <span className="font-label-sm text-text-light-mono">¥</span>
                    <input
                      type="number"
                      min="0"
                      value={shareBonusCut}
                      onChange={(e) => setShareBonusCut(e.target.value)}
                      placeholder="0"
                      className="w-16 h-7 px-1 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent text-center focus:outline-none focus:border-dark-container"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="pt-2.5 border-t border-border-main flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1 bg-card-bg hover:bg-page-bg text-text-muted font-medium text-xs rounded-console border border-border-main cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1 bg-dark-container hover:bg-dark-container-hover text-white font-medium text-xs rounded-console cursor-pointer"
                >
                  {editingCoupon ? '保存修改' : '立即创建并发布'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    {/* DIAGNOSTIC MODAL */}
    {isDiagnosticModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-2xs animate-in fade-in overflow-y-auto">
        <div className="bg-card-bg w-full max-w-5xl rounded-console border border-border-main shadow-console-2 flex flex-col overflow-hidden max-h-[95vh] my-auto">
          <div className="bg-dark-container text-white px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Scan className="w-4 h-4 text-signal-sky" />
              <span className="font-medium text-xs">全系统二维码与扫码枪完整性风控检测中枢</span>
            </div>
            <button
              type="button"
              onClick={() => setIsDiagnosticModalOpen(false)}
              className="text-text-light-mono hover:text-white cursor-pointer text-xs p-1"
            >
              ✕ 关闭检测
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-page-bg">
            <QrAndScannerDiagnosticView
              showToast={showToast}
              dishes={dishes}
              tables={tables}
            />
          </div>
        </div>
      </div>
    )}

    {/* DRAWER: 持券人（指定客户作废/恢复/删除） */}
    {holderCoupon && (
      <CouponHolderDrawer
        coupon={holderCoupon}
        onClose={() => setHolderCoupon(null)}
        showToast={showToast}
      />
    )}

    {/* DRAWER: 券面设计器（风格/主题色/背景图/HTML） */}
    {designingCoupon && (
      <CouponFaceDesigner
        coupon={designingCoupon}
        onClose={() => setDesigningCoupon(null)}
        showToast={showToast}
        onSave={(patch: CouponFacePatch) => {
          const updated = coupons.map((c) => (c.id === designingCoupon.id ? { ...c, ...patch } : c));
          saveCoupons(updated);
          showToast('券面设计已保存并应用');
        }}
      />
    )}

    {/* DRAWER: 定向圈人发券 */}
    {audienceOpen && (
      <CouponAudienceDrawer
        coupons={coupons}
        initialCouponId={audienceCouponId}
        onClose={() => setAudienceOpen(false)}
        showToast={showToast}
        /* 【P1-b】按当前车派券，权威视角只读 */
        truckId={selectedTruckId}
        readOnly={isAuthorityView}
      />
    )}

    {/* MODAL: 优惠券计数校准（店长专属，留痕审计） */}
    {calibratingCoupon && (
      <div className="fixed inset-0 z-[76] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40 backdrop-blur-2xs" onClick={() => setCalibratingCoupon(null)} />
        <div className="relative w-full max-w-sm bg-card-bg rounded-console border border-border-main shadow-console-2 overflow-hidden animate-in zoom-in-95">
          <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
                <Sliders className="w-3.5 h-3.5 text-accent-orange" />
              </div>
              <span className="font-headline-sm font-bold text-white">校准优惠券计数（店长权限）</span>
            </div>
            <button
              type="button"
              onClick={() => setCalibratingCoupon(null)}
              className="text-white/60 hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-space-md space-y-space-sm">
          <div className="font-label-sm text-text-muted font-code-sm">
            【{calibratingCoupon.title}】券码 {calibratingCoupon.code}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-label-sm font-normal text-text-muted mb-1">发行/领取数</label>
              <input
                type="number"
                min="0"
                value={calIssued}
                onChange={(e) => setCalIssued(e.target.value)}
                className="w-full px-2.5 py-1 border border-border-main rounded-console text-xs font-code-sm focus:outline-none focus:border-dark-container"
              />
            </div>
            <div>
              <label className="block font-label-sm font-normal text-text-muted mb-1">核销使用数</label>
              <input
                type="number"
                min="0"
                value={calUsed}
                onChange={(e) => setCalUsed(e.target.value)}
                className="w-full px-2.5 py-1 border border-border-main rounded-console text-xs font-code-sm focus:outline-none focus:border-dark-container"
              />
            </div>
          </div>
          <div>
            <label className="block font-label-sm font-normal text-text-muted mb-1">校准原因 / 备注</label>
            <input
              type="text"
              value={calNote}
              onChange={(e) => setCalNote(e.target.value)}
              placeholder="如：测试数据更正 / 误发冲正"
              className="w-full px-2.5 py-1 border border-border-main rounded-console text-xs focus:outline-none focus:border-dark-container"
            />
          </div>
          <p className="font-label-micro text-text-muted">
            校准后核销转化率与 GMV 估值自动重算；操作记录店长级审计，核销数不可大于发行数。
          </p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCalibratingCoupon(null)}
              className="h-8 px-3 rounded-console bg-card-bg text-text-secondary border border-border-main hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirmCalibrate}
              className="h-8 px-3 rounded-console bg-signal-critical-strong text-white hover:opacity-90 font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-opacity"
            >
              确认校准
            </button>
          </div>
          </div>
        </div>
      </div>
    )}
    </div>
  );
};
