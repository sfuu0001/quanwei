import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  UtensilsCrossed,
  ShoppingBag,
  ChefHat,
  ShieldAlert,
  Radio,
  Tag,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  Store,
  Sparkles,
  Bell,
  SlidersHorizontal,
  Scale,
  Package,
  BookOpen,
  RotateCcw,
  Shield,
  ChevronDown,
  Check,
  Layers,
  Cloud,
  Printer,
  Megaphone,
  UserCheck,
  Users,
  BellRing,
  Award,
  MapPin,
  Barcode,
  Menu as MenuIcon,
  MessageSquareText,
  Truck,
  CreditCard,
  Bike,
  GitBranch,
  Bluetooth,
  Crown,
  Smartphone,
  Fingerprint,
  Maximize2,
  Minimize2,
  Clock,
  Activity,
  ShieldCheck,
  ArrowRightLeft,
  Zap,
  QrCode,
  Settings2,
  Trash2,
  LogOut,
  LayoutDashboard,
  Command
} from 'lucide-react';
import { GlobalTacticalCommandPalette } from '../common/GlobalTacticalCommandPalette';
import { MerchantPrecisionConsoleV2 } from './MerchantPrecisionConsoleV2';
import { MerchantOperationsDeck } from './MerchantOperationsDeck';
// 【2026-11-19 归一批次三】operations_deck+master_control、materials+sku_params 合并壳
import { OperationsControlHub } from './OperationsControlHub';
import { MaterialSkuHub } from './MaterialSkuHub';
import { MerchantOperationsConsoleReplica } from './console/MerchantOperationsConsoleReplica';
// 档3-lite：RTK 中枢演示域的种子数据与状态契约（宿主持有单一数据源，见 scopedTables 下方状态块）
import { INITIAL_QUEUE } from './console/mobile/node04-rtk/data/mockTables';
import { INITIAL_ALERTS, INITIAL_LOCKERS } from './console/mobile/node04-rtk/data/mockOrders';
import { INITIAL_AUDIT_LOGS } from './console/mobile/node04-rtk/data/mockAuditLogs';
import type { SystemAlert, ThermalLocker, WaitingQueueItem } from './console/mobile/node04-rtk/types';
import type { AuditLogItem } from './console/mobile/node04-rtk/types/audit';
import { MerchantSession, getMerchantSession, maskPhoneNumber } from '../../utils/staffAndRiderAuthEngine';
import { canAccessMerchantTab, getActiveManagerOverride, ROLE_LEVEL_META } from '../../utils/rbacEngine';
import { PermissionDeniedGuard } from '../auth/PermissionDeniedGuard';
import { StaffShiftHandoverModal } from '../auth/StaffShiftHandoverModal';
import { DishItem, Order, TruckInfo, TableItem, KdsTicket, HeldOrder, TableDishItem } from '../../types';
import { INITIAL_TABLES, INITIAL_KDS_TICKETS, INITIAL_HELD_ORDERS } from '../../data/posMockData';
import { resolveOrderChannelType, normalizeOrderKey, isOrderMatch } from '../../utils/orderNormalizer';
import { merchantBackupEngine } from '../../utils/merchantBackupEngine';
import { syncSingleModuleToCloud, pullSingleModuleFromCloud } from '../../utils/cloudbase';
import { CloudbaseStatusModal } from '../CloudbaseStatusModal';
import { OrderHistoryMessagesModal } from '../chat/OrderHistoryMessagesModal';
import { MerchantScannerConsole } from './MerchantScannerConsole';
import { globalScannerEngine } from '../../utils/barcodeScannerEngine';
import { rematchAllDishImages } from '../../utils/dishImageMatcher';
import { getMerchantCommissionConfigs, MerchantCommissionConfig } from '../../utils/commissionEngine';
import { globalVersionEngine } from '../../utils/versionPointerEngine';
import { voiceAlerts, hydrateVoiceFromCloudSubset } from '../../utils/voiceAlertEngine';
import { onTableCleanedRelease } from '../../utils/tableStorage';
import { fetchOpenTables, fetchDiningTableRegistry, mergeTableRegistry } from '../../utils/tableOccupancy';

import { MerchantTablesV2 } from './MerchantTablesV2';
import { MerchantTableSessionMonitor } from './table/MerchantTableSessionMonitor';
import { MerchantQrManageModal } from './table/MerchantQrManageModal';
import { MerchantKDS } from './MerchantKDS';
import { MerchantKDSV2 } from './MerchantKDSV2';
import { MerchantHeldOrders } from './MerchantHeldOrders';
import { MerchantStallGPS } from './MerchantStallGPS';
import { MerchantMenuChannel } from './MerchantMenuChannel';
import { publishDomainChange, subscribeDomainChange } from '../../utils/realtimeSync';
import { mergeRemoteTables, mergeRemoteTickets } from '../../utils/realtimeMerge';
import { MerchantAnalytics } from './MerchantAnalytics';
import { MerchantLossHub } from './MerchantLossHub';
import { MerchantInventory } from './MerchantInventory';
import { MerchantCraftSOP } from './MerchantCraftSOP';
import { MerchantShiftRefund } from './MerchantShiftRefund';
import { MerchantAuditLog } from './MerchantAuditLog';
import { MerchantVersionTrackingView } from './MerchantVersionTrackingView';
import { setAvailabilityOverride, setChannelOverride } from '../../utils/dishAvailability';
import { setDishFieldOverride } from '../../utils/dishFieldOverrides';
import { MerchantCloudSyncView } from './MerchantCloudSyncView';
// 【2026-11-19 归一批次二】CraftStandardView（纯展示）降级为菜品页「配方」弹窗，ProcessingLossView 并入 loss 页初加工通道，独立 tab 下线。
import { MerchantMarketingHub } from './MerchantMarketingHub';
import { MaterialView } from './MaterialView';
import { InventoryView } from './InventoryView';
import { SkuManagementView } from './SkuManagementView';
import { MerchantVoiceControls } from './MerchantVoiceControls';
import { PrintClusterV2 } from './printClusterV2/PrintClusterV2';
import { MerchantContingencyHub } from './MerchantContingencyHub';
import { FranchiseHQModal } from './FranchiseHQModal';
import {
  globalFranchiseEngine,
  FRANCHISE_TENANT_EVENT
} from '../../utils/franchiseTenantEngine';
import { FranchiseTenantContext } from '../../types/franchise';
import { MerchantMemberCRM } from './MerchantMemberCRM';
import { MerchantUserDataCenter } from './MerchantUserDataCenter';
import { getUserDataRecords } from '../../utils/userDataRegistry';
import { MerchantStaffCenter } from './MerchantStaffCenter';
import { MerchantCategoryBrandSettings } from './MerchantCategoryBrandSettings';
import { MerchantPaymentChannels } from './MerchantPaymentChannels';
import { MerchantMasterControlCenter } from './MerchantMasterControlCenter';
import { MerchantDataFallbackCenter } from './MerchantDataFallbackCenter';
import { automatedSentinel, SentinelSystemState } from '../../utils/automatedSentinelEngine';
import { reactiveSyncBus } from '../../utils/reactiveSyncBus';
import { MerchantSidebar, TabItemConfig } from './MerchantSidebar';
import { WorkspaceDisplaySettingsPanel } from './WorkspaceDisplaySettingsPanel';
import { RecycleBinModal } from './RecycleBinModal';
import { getRecycleBinCount, subscribeRecycleBin } from '../../utils/recycleBinEngine';
import {
  WorkspacePrefs,
  DEFAULT_WORKSPACE_PREFS,
  loadLocalPrefs,
  saveLocalPrefs,
  fetchPrefsFromCloud,
  mergeLocalPrefs,
  contentWidthClass,
  getWorkspacePrefsSnapshot,
  subscribeWorkspacePrefs,
  getDefaultPinnedTabs
} from '../../utils/workspacePreferences';
import { OmniAggregatedChatHub } from '../chat/OmniAggregatedChatHub';
import { BluetoothSpeakerModal } from './BluetoothSpeakerModal';
import { globalBluetoothAudio } from '../../utils/bluetoothAudioEngine';
import { BusinessStatusModal } from './BusinessStatusModal';
import { TruckBusinessScopeDropdown } from './TruckBusinessScopeDropdown';
import { MerchantHardwareHubModal } from './MerchantHardwareHubModal';
import { GlobalQuickCallModal } from './GlobalQuickCallModal';
import {
  BusinessStatusConfig,
  getBusinessStatus,
  getTruckBusinessStatus,
  toggleBusinessOperating
} from '../../utils/businessStatusEngine';
import { getUnifiedTruckName } from '../../utils/truckNaming';
// 【2026-11-19 归一批次一】tab 白名单（与 App 层共用单一来源，防已下线 tab 白屏）
import { isValidMerchantTab as isValidMerchantTabId, MERCHANT_FALLBACK_TAB } from '../../utils/merchantTabRegistry';

interface MerchantSystemViewProps {
  dishes: DishItem[];
  orders: Order[];
  truck: TruckInfo;
  initialTab?: MerchantTab;
  activeTabControlled?: MerchantTab;
  onTabChange?: (tab: MerchantTab) => void;
  isRoleActive?: boolean;
  onUpdateDishes?: React.Dispatch<React.SetStateAction<DishItem[]>>;
  onAdvanceOrderStatus: (orderId: string, targetStatus?: Order['status'], extraDetails?: Partial<Order>) => void;
  onSyncOrderItems?: (orderNo: string, items: TableDishItem[]) => void;
  onRejectOrder?: (orderId: string, reason: string) => void;
  onDeleteOrder?: (orderId: string, reason?: string) => void;
  onAuditRefund?: (orderId: string, approved: boolean, rejectReason?: string) => void;
  onToggleNonRefundable?: (orderId: string, nonRefundable: boolean) => void;
  onUpdateTruckLocation?: (newLocation: string, radiusKm: number) => void;
  onSwitchRole: (role: 'customer' | 'merchant' | 'rider') => void;
  merchantSession?: MerchantSession | null;
  onOpenPhoneAuth?: () => void;
  onLogoutMerchant?: () => void;
}

export type MerchantTab =
  | 'printing_v2'
  | 'operations_deck'
  | 'precision_console'
  | 'data_fallback'
  | 'tables'
  | 'orders'
  | 'contingency'
  | 'kds'
  | 'held'
  | 'scanner'
  | 'payment_channels'
  | 'marketing'
  | 'category_brands'
  | 'members'
  | 'materials'
  | 'inventory_close'
  | 'loss'
  | 'inventory'
  | 'sop'
  | 'shifts'
  | 'version_tracking'
  | 'cloud_sync'
  | 'audit'
  | 'gps'
  | 'menu'
  | 'user_data_mgmt'
  | 'analytics'
  | 'staff_center';

// 【2026-11-19 归一批次一】tab 白名单迁移至 src/utils/merchantTabRegistry.ts（App 层与组件层共用单一来源）

// Storage helpers
function safeGetStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (e) {
    return fallback;
  }
}

function safeSetStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // ignore
  }
}

export const MerchantSystemView: React.FC<MerchantSystemViewProps> = ({
  dishes,
  orders,
  truck,
  initialTab,
  activeTabControlled,
  onTabChange,
  isRoleActive = true,
  onUpdateDishes,
  onAdvanceOrderStatus,
  onSyncOrderItems,
  onRejectOrder,
  onDeleteOrder,
  onAuditRefund,
  onToggleNonRefundable,
  onUpdateTruckLocation,
  onSwitchRole,
  merchantSession,
  onOpenPhoneAuth,
  onLogoutMerchant
}) => {
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const tabsContainerRef = useRef<HTMLDivElement | null>(null);
  const tabScrollPositionsRef = useRef<Record<string, number>>({});

  const [activeTab, setActiveTabInternal] = useState<MerchantTab>(() => {
    // 【2026-11-19 归一批次一】合法性校验：缓存/受控/深链里的 tab 若已下线（不在白名单），
    // 一律回落 tables，避免渲染 switch 无 default 导致内容区白屏。
    const cached = safeGetStorage<MerchantTab | null>('obsidian_merchant_active_tab', null);
    if (activeTabControlled) return isValidMerchantTabId(activeTabControlled) ? activeTabControlled : MERCHANT_FALLBACK_TAB;
    if (isValidMerchantTabId(cached)) return cached;
    return initialTab || MERCHANT_FALLBACK_TAB;
  });

  // 当外部受控 activeTab 变化时同步
  useEffect(() => {
    if (activeTabControlled && activeTabControlled !== activeTab) {
      setActiveTabInternal(activeTabControlled);
    }
  }, [activeTabControlled]);

  // 【2026-11-19 归一批次三】运营总控合并壳的初始子视图（analytics「实时漏斗」按钮跳 funnel）
  const [operationsInitialView, setOperationsInitialView] = useState<'deck' | 'funnel'>('deck');

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // 全局 Command+K / Ctrl+K 指令中枢快捷键监听
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const scrollActiveTabIntoView = useCallback((tabId: string, smooth: boolean = true) => {
    requestAnimationFrame(() => {
      const container = tabsContainerRef.current || document.getElementById('merchant-quick-tabs-container');
      const targetBtn = document.getElementById(`merchant-tab-btn-${tabId}`);
      if (container && targetBtn) {
        const containerRect = container.getBoundingClientRect();
        const btnRect = targetBtn.getBoundingClientRect();
        const offsetLeft = btnRect.left - containerRect.left;
        const targetScrollLeft = container.scrollLeft + offsetLeft - (containerRect.width / 2) + (btnRect.width / 2);
        container.scrollTo({
          left: Math.max(0, targetScrollLeft),
          behavior: smooth ? 'smooth' : 'auto'
        });
      }
    });
  }, []);

  const setActiveTab = useCallback((nextTab: MerchantTab) => {
    // 1. 记录切换前旧 Tab 的 scrollTop 滚动高度
    if (mainScrollRef.current) {
      tabScrollPositionsRef.current[activeTab] = mainScrollRef.current.scrollTop;
    }

    setActiveTabInternal(nextTab);
    safeSetStorage('obsidian_merchant_active_tab', nextTab);
    // v3 偏好云端绑定：tab 记忆双写（换设备/本地被清自动恢复）
    try { mergeLocalPrefs({ activeTab: nextTab }); } catch { /* 云同步失败不影响本地 */ }
    onTabChange?.(nextTab);

    // 2. 自动平滑对齐并将新激活的视觉标签滚动至横向导航栏居中视线内
    scrollActiveTabIntoView(nextTab, true);

    // 3. 恢复新 Tab 之前的 scrollTop 滚动位置
    requestAnimationFrame(() => {
      if (mainScrollRef.current) {
        const savedTop = tabScrollPositionsRef.current[nextTab] || 0;
        mainScrollRef.current.scrollTop = savedTop;
      }
    });
  }, [activeTab, onTabChange, scrollActiveTabIntoView]);

  // 当角色切换切回商家端（isRoleActive 变为 true）时恢复滚动与视觉焦点
  useEffect(() => {
    if (isRoleActive) {
      requestAnimationFrame(() => {
        if (mainScrollRef.current) {
          const savedTop = tabScrollPositionsRef.current[activeTab] || 0;
          mainScrollRef.current.scrollTop = savedTop;
        }
        scrollActiveTabIntoView(activeTab, false);
      });
    }
  }, [isRoleActive, activeTab, scrollActiveTabIntoView]);

  // 挂载初始定位
  useEffect(() => {
    scrollActiveTabIntoView(activeTab, false);
  }, []);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() =>
    safeGetStorage<boolean>('obsidian_merchant_sidebar_collapsed', false)
  );
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isCloudbaseModalOpen, setIsCloudbaseModalOpen] = useState<boolean>(false);
  const [isMessageFormModalOpen, setIsMessageFormModalOpen] = useState<boolean>(false);
  const [isBluetoothModalOpen, setIsBluetoothModalOpen] = useState<boolean>(false);
  const [isHardwareHubOpen, setIsHardwareHubOpen] = useState<boolean>(false);
  const [isQuickCallModalOpen, setIsQuickCallModalOpen] = useState<boolean>(false);
  const [isShiftHandoverOpen, setIsShiftHandoverOpen] = useState<boolean>(false);
  const [forceRbacTick, setForceRbacTick] = useState<number>(0);
  const [btConfig, setBtConfig] = useState(() => globalBluetoothAudio.getConfig());
  const [activeBtDevice, setActiveBtDevice] = useState(() => globalBluetoothAudio.getActiveDevice());
  const [isQrManageOpen, setIsQrManageOpen] = useState<boolean>(false);
  const [kdsVersion, setKdsVersion] = useState<'v2' | 'v1'>(() =>
    safeGetStorage<'v2' | 'v1'>('obsidian_kds_version', 'v2')
  );

  // 方案 C：全局快捷键 Alt+C 随时唤出即时叫号广播小窗
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.altKey && (e.key === 'c' || e.key === 'C')) ||
        (e.ctrlKey && e.shiftKey && (e.key === 'c' || e.key === 'C'))
      ) {
        e.preventDefault();
        setIsQuickCallModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleBtUpdate = () => {
      setBtConfig(globalBluetoothAudio.getConfig());
      setActiveBtDevice(globalBluetoothAudio.getActiveDevice());
    };
    window.addEventListener('obsidian_bluetooth_speaker_changed', handleBtUpdate);
    return () => window.removeEventListener('obsidian_bluetooth_speaker_changed', handleBtUpdate);
  }, []);

  // 五维自动化安全中枢 (Sentinel State) 订阅与感知注入
  // ============================================================================
  // 性能修正（2026-10-02 实测）：sentinel 引擎每 15s 跑一次 evaluateAutonomousLoop，
  // 且**无论状态是否变化都会 notifyListeners()** → 这里的 setSentinelState 每次都被
  // 调用 → 重渲染 MerchantSystemView **整棵子树**（商家端工作台 / tables 页 /
  // 雷达控制台全在其中）→ 实测每 15s 一个 ~210ms 长帧
  // （长帧间隔实测 15001/15000/14999ms）。
  //
  // 修正：只在**关键字段真的变了**时才 setState（浅比较 + 序列化去重）。
  // 巡检心跳本身不改变任何决策状态时，订阅者零重渲染。
  // ============================================================================
  const [sentinelState, setSentinelState] = useState<SentinelSystemState>(() => automatedSentinel.getState());
  useEffect(() => {
    /** 判定「是否实质变化」的指纹：只关注会驱动 UI 的字段。
     *  **不含** lastEvaluatedAt（每次巡检必变，会让去重失效）。 */
    const fingerprint = (s: SentinelSystemState) =>
      JSON.stringify([
        s.telemetry?.kdsBacklogCount,
        s.telemetry?.kdsAverageWaitMinutes,
        s.overallHealthScore,
        s.threatLevel,
        s.activeDynamicDeliveryRadiusKm,
        s.adaptiveExtraQueueMinutes,
        s.isOnlineOrderAdmissionPaused,
        s.isOfflineSafetyVaultEngaged,
        s.activeDecisions?.length,
        s.activeDecisions?.[s.activeDecisions.length - 1]?.policyId
      ]);
    let last = fingerprint(automatedSentinel.getState());
    const unsub = automatedSentinel.subscribe((next) => {
      const fp = fingerprint(next);
      if (fp === last) return; // 巡检心跳无实质变化 → 跳过重渲染
      last = fp;
      setSentinelState({ ...next });
    });
    return () => unsub();
  }, []);

  // 1. 感知层自动闭环反馈：依据待出餐单量自动研判后厨负载
  useEffect(() => {
    const cookingOrders = orders.filter((o) => o.status === 'cooking');
    const backlogCount = cookingOrders.length;
    const avgWait = Math.max(5, Math.round(backlogCount * 3.5));
    automatedSentinel.reportKitchenStatus(backlogCount, avgWait);
  }, [orders]);

  // Franchise & Tenant Context
  const [isFranchiseHQModalOpen, setIsFranchiseHQModalOpen] = useState<boolean>(false);
  const [franchiseContext, setFranchiseContext] = useState<FranchiseTenantContext>(() =>
    globalFranchiseEngine.getContext()
  );

  // Multi-Truck Tenant Scope Isolation State
  // 登录账号门店作用域：store=仅限本店；all/总部=保留原有跨店体验
  const merchantAuthSession = useMemo(() => getMerchantSession(), []);
  const isHqScoped = merchantAuthSession?.scope === 'all' || merchantAuthSession?.truckId === '*';
  const isStoreScoped =
    !isHqScoped && merchantAuthSession?.scope === 'store' && Boolean(merchantAuthSession?.truckId);
  const scopedTruckId = isStoreScoped ? merchantAuthSession!.truckId! : null;

  const allMerchantTruckConfigs = useMemo(() => getMerchantCommissionConfigs(), []);
  const merchantTruckConfigs = useMemo(() => {
    const accessible = allMerchantTruckConfigs.filter((t) =>
      franchiseContext.accessibleTruckIds.includes(t.truckId)
    );
    // 本店账号：只暴露本店一个选项，从源头移除跨店入口
    if (scopedTruckId) {
      const own = allMerchantTruckConfigs.find((t) => t.truckId === scopedTruckId);
      return own ? [own] : accessible;
    }
    return accessible;
  }, [allMerchantTruckConfigs, franchiseContext.accessibleTruckIds, scopedTruckId]);

  const [selectedTruckId, setSelectedTruckId] = useState<string>(() => {
    const saved = safeGetStorage<string>('obsidian_merchant_selected_truck', 'truck-01');
    const ctx = globalFranchiseEngine.getContext();
    return ctx.accessibleTruckIds.includes(saved) ? saved : (ctx.currentTruckId || 'truck-01');
  });

  // 本店账号挂载时强制锁定所属门店（仅一次），同步租户上下文与本地缓存
  useEffect(() => {
    if (!scopedTruckId) return;
    setSelectedTruckId(scopedTruckId);
    safeSetStorage('obsidian_merchant_selected_truck', scopedTruckId);
    globalFranchiseEngine.switchTruck(scopedTruckId);
    // 仅在挂载时执行一次，避免后续切店回调把视角改回去
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleTenant = (e: Event) => {
      const custom = e as CustomEvent<FranchiseTenantContext>;
      const next = custom.detail || globalFranchiseEngine.getContext();
      // 本店账号：租户事件也不能把视角带离本店
      if (scopedTruckId && next.currentTruckId && next.currentTruckId !== scopedTruckId) {
        setFranchiseContext({ ...next, currentTruckId: scopedTruckId });
        globalFranchiseEngine.switchTruck(scopedTruckId);
        return;
      }
      setFranchiseContext(next);
      if (next.currentTruckId && next.currentTruckId !== selectedTruckId) {
        setSelectedTruckId(next.currentTruckId);
      }
    };
    window.addEventListener(FRANCHISE_TENANT_EVENT, handleTenant);
    return () => window.removeEventListener(FRANCHISE_TENANT_EVENT, handleTenant);
  }, [selectedTruckId, scopedTruckId]);

  const activeTruckConfig = useMemo(() => {
    return merchantTruckConfigs.find((t) => t.truckId === selectedTruckId) || merchantTruckConfigs[0] || allMerchantTruckConfigs[0];
  }, [merchantTruckConfigs, selectedTruckId, allMerchantTruckConfigs]);

  const handleSelectTruck = (truckId: string) => {
    // 本店账号跨店拦截：点击任何切店入口都只提示，不改任何状态
    if (scopedTruckId && truckId !== scopedTruckId) {
      showToast('当前账号仅限本店，如需跨店请联系总部');
      return;
    }
    if (!globalFranchiseEngine.isTruckAccessible(truckId)) {
      showToast(`越权拦截：当前加盟商视角无权访问餐车 [${truckId}]！`);
      return;
    }
    setSelectedTruckId(truckId);
    globalFranchiseEngine.switchTruck(truckId);
    safeSetStorage('obsidian_merchant_selected_truck', truckId);
    const target = allMerchantTruckConfigs.find((t) => t.truckId === truckId);
    showToast(`已切换管理作用域至: 【${target?.truckName || truckId}】`);
  };

  // Subscribe to hardware barcode scanner events in merchant view
  useEffect(() => {
    const unsub = globalScannerEngine.subscribe((result) => {
      if (result.type === 'member') {
        setActiveTab('members');
        showToast(`[扫码枪] 识别会员: ${result.title}，已跳转会员CRM`);
      } else if (result.type === 'order') {
        setActiveTab('orders');
        showToast(`[扫码枪] 识别订单: ${result.title}，已跳转订单中心`);
      } else if (result.type === 'table') {
        setActiveTab('tables');
        showToast(`[扫码枪] 识别桌台: ${result.title}，已跳转堂食管理`);
      } else if (result.type === 'dish') {
        showToast(`[扫码枪] 识别菜品: ${result.title} (${result.subtitle || ''})`);
      } else if (result.type === 'coupon') {
        showToast(`[扫码枪] 核销优惠券: ${result.title}`);
      } else if (result.type === 'material') {
        setActiveTab('materials');
        showToast(`[扫码枪] 识别原料码: ${result.title}，已跳转原物料库存`);
      }
    });
    return () => unsub();
  }, []);

  // Merchant Local/Shared State with persistent local storage
  const [tables, setTables] = useState<TableItem[]>(() =>
    safeGetStorage<TableItem[]>('obsidian_merchant_tables', INITIAL_TABLES)
  );

  // WB 占用真值叠加（2026-10-07）：顾客端开台/关台写入 WorkBuddy 云，
  // 后台 5s 轮询 listOpen 把「已开台」叠加到桌卡状态——否则后台永远看不到顾客开台
  const [wbOccupied, setWbOccupied] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    const tick = () => {
      void fetchOpenTables()
        .then((list) => {
          if (!alive) return;
          const m: Record<string, string> = {};
          list.forEach((t) => { m[t.tableCode.toUpperCase()] = t.sessionId; });
          setWbOccupied(m);
        })
        .catch(() => {});
    };
    tick();
    const timer = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  // 桌台注册表统一（2026-10-07）：∪ WB dining_tables——本地没有的桌（如 A3）自动补入
  useEffect(() => {
    // 2026-11-18 多店：桌台注册表按门店拉取；切店后重新拉，避免 A 店桌台出现在 B 店
    void fetchDiningTableRegistry(selectedTruckId).then((wb) => {
      if (!wb.length) return;
      setTables((prev) => mergeTableRegistry(prev, wb));
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTruckId]);
  const [tickets, setTickets] = useState<KdsTicket[]>(() =>
    safeGetStorage<KdsTicket[]>('obsidian_merchant_tickets', INITIAL_KDS_TICKETS)
  );
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() =>
    safeGetStorage<HeldOrder[]>('obsidian_merchant_held_orders', INITIAL_HELD_ORDERS)
  );
  const [localOrders, setLocalOrders] = useState<Order[]>(orders);
  const [isOmniChatHubOpen, setIsOmniChatHubOpen] = useState(false);

  // Business Status (Open / Closed) Master Switch State for selected truck
  const [businessStatus, setBusinessStatusState] = useState<BusinessStatusConfig>(() =>
    getTruckBusinessStatus(selectedTruckId)
  );
  const [isBusinessStatusModalOpen, setIsBusinessStatusModalOpen] = useState<boolean>(false);

  // Sync state whenever selectedTruckId changes
  useEffect(() => {
    setBusinessStatusState(getTruckBusinessStatus(selectedTruckId));
  }, [selectedTruckId]);

  useEffect(() => {
    const handleStatusChanged = (e: Event) => {
      const custom = e as CustomEvent<{
        truckId?: string;
        status?: BusinessStatusConfig;
        allStatuses?: Record<string, BusinessStatusConfig>;
      }>;
      if (custom.detail?.status && custom.detail.truckId === selectedTruckId) {
        setBusinessStatusState(custom.detail.status);
      } else if (custom.detail?.allStatuses && custom.detail.allStatuses[selectedTruckId]) {
        setBusinessStatusState(custom.detail.allStatuses[selectedTruckId]);
      } else {
        setBusinessStatusState(getTruckBusinessStatus(selectedTruckId));
      }
    };
    window.addEventListener('obsidian_business_status_changed', handleStatusChanged);
    return () => window.removeEventListener('obsidian_business_status_changed', handleStatusChanged);
  }, [selectedTruckId]);
  // 桌台首帧标记:挂载初期先以云端为准，避免本地初始快照直接覆盖云端更新
  const skipFirstTableSyncRef = useRef(true);

  useEffect(() => {
    safeSetStorage('obsidian_merchant_tables', tables);
    // 【2026-11-09 实时同步】台位变更（开台/转台/结账/清台）→ 多端台位矩阵保持一致
    publishDomainChange('tables', { tables });
    // 首次挂载不推送本地初始数据(等待云端拉取结果，防止覆盖其他端更新)
    if (skipFirstTableSyncRef.current) {
      skipFirstTableSyncRef.current = false;
      return;
    }
    // 防抖推送桌台快照至云端集合 obsidian_tables (跨端同步台位占用状态)
    const timer = setTimeout(() => {
      syncSingleModuleToCloud('tables').catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [tables]);

  // 进入商家端时从云端拉取一次桌台状态，覆盖本地(仅当云端真实存在数据时)
  useEffect(() => {
    pullSingleModuleFromCloud('tables')
      .then((res) => {
        // res.error 为空才代表确实来自云端;本地回退(error 含提示)跳过，避免空转覆盖
        if (res.success && !res.error && res.data && Array.isArray(res.data) && res.data.length > 0) {
          setTables(res.data as TableItem[]);
        }
      })
      .catch(() => {});
  }, []);

  // Listen to external table update events (from client dine-in table binding or order creation)
  useEffect(() => {
    const handleTablesUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<TableItem[]>;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setTables(customEvent.detail);
      } else {
        setTables(safeGetStorage<TableItem[]>('obsidian_merchant_tables', INITIAL_TABLES));
      }
    };
    window.addEventListener('obsidian_tables_updated', handleTablesUpdated);
    return () => window.removeEventListener('obsidian_tables_updated', handleTablesUpdated);
  }, []);

  // 监听版本回滚引擎:桌台数据被回滚后，从权威键 obsidian_merchant_tables 重载并刷新台位矩阵
  useEffect(() => {
    const handleDataRestored = (e: Event) => {
      const detail = (e as CustomEvent<{ module?: string; fullRestore?: boolean }>).detail || {};
      if (!detail.module || detail.module === 'tables' || detail.fullRestore) {
        setTables(safeGetStorage<TableItem[]>('obsidian_merchant_tables', INITIAL_TABLES));
      }
    };
    window.addEventListener('obsidian_data_restored', handleDataRestored);
    return () => window.removeEventListener('obsidian_data_restored', handleDataRestored);
  }, []);

  // Automatic match & sync of dine-in orders (such as Order #7078) to merchant tables
  // + Reverse sync: when a dine-in order reaches a terminal state (completed/refunded/cancelled),
  //   release the bound table to cleaning (requires staff to finish cleaning before idle).
  useEffect(() => {
    const dineInOrders = orders.filter(o => resolveOrderChannelType(o) === 'dine_in');
    if (dineInOrders.length === 0) return;

    const TERMINAL_STATUSES = new Set(['completed', 'refunded', 'cancelled', 'merchant_rejected']);
    const activeDineIn = dineInOrders.filter(o => !TERMINAL_STATUSES.has(o.status));
    const terminalDineIn = dineInOrders.filter(o => TERMINAL_STATUSES.has(o.status));

    setTables(prevTables => {
      let hasChanges = false;
      const nextTables = prevTables.map(tbl => {
        // 1) Forward: bind active dine-in order to an idle/matched table
        const matchingOrder = activeDineIn.find(o => {
          if (o.tableCode && o.tableCode.toUpperCase() === tbl.code.toUpperCase()) return true;
          if (o.tableId && o.tableId === tbl.id) return true;
          if (tbl.code === 'A2' && (normalizeOrderKey(o.orderNo) === '7078' || normalizeOrderKey(o.id) === '7078')) return true;
          return false;
        });

        if (matchingOrder) {
          const cleanOrderNo = matchingOrder.orderNo.replace(/^#/, '');
          if (tbl.orderNo !== cleanOrderNo || tbl.status === 'idle') {
            hasChanges = true;
            return {
              ...tbl,
              status: tbl.status === 'idle' ? ('dining' as const) : tbl.status,
              orderNo: cleanOrderNo,
              currentGuests: tbl.currentGuests || 2,
              serverName: tbl.serverName || '小林 (No.04)',
              orderItems: (tbl.orderItems && tbl.orderItems.length > 0)
                ? tbl.orderItems
                : matchingOrder.items.map((it, idx) => ({
                    id: `matched-dish-${idx}`,
                    dishId: it.dishId || `dish-${idx}`,
                    name: it.name,
                    price: it.price,
                    quantity: it.quantity,
                    kitchenStation: 'charcoal' as const,
                    serveStatus: (matchingOrder.stepIndex && matchingOrder.stepIndex >= 3) ? ('served' as const) : ('cooking' as const)
                  }))
            };
          }
        }

        // 2) Reverse: terminal dine-in order bound to this table -> flip to cleaning + clear items
        //    (only when the table is genuinely bound to that terminal orderNo)
        const boundTerminal = terminalDineIn.find(o => {
          const oNo = (o.orderNo || '').replace(/^#/, '');
          const tblNo = (tbl.orderNo || '').replace(/^#/, '');
          if (!oNo || !tblNo) return false;
          return oNo === tblNo;
        });
        if (boundTerminal) {
          const needsClean = tbl.status !== 'cleaning' || (tbl.orderItems && tbl.orderItems.length > 0);
          if (needsClean) {
            hasChanges = true;
            return {
              ...tbl,
              status: 'cleaning' as const,
              tablePhase: undefined,
              orderItems: [],
              elapsedMinutes: 1
            };
          }
        }
        return tbl;
      });

      return hasChanges ? nextTables : prevTables;
    });
  }, [orders]);

  // 【2026-11-09 实时同步】台位 / 后厨工单：其它端（前台、后厨平板）改了，本端热更新
  useEffect(() => {
    const off = subscribeDomainChange(['tables', 'kds'], (e) => {
      if (e.domain === 'tables' && e.payload) {
        // ① 整表载荷（历史路径）
        const next = mergeRemoteTables(e.payload);
        if (next) {
          setTables(next);
        } else {
          // ② 增量载荷（2026-11-18）：{ tableCode, status? } —— 只更新该桌，避免整表重播
          const payload = e.payload as { tableCode?: string; status?: string };
          if (payload && payload.tableCode) {
            const code = String(payload.tableCode).toUpperCase();
            setTables((prev) =>
              prev.map((t) =>
                (t.code || '').toUpperCase() === code && payload.status
                  ? { ...t, status: payload.status as typeof t.status }
                  : t
              )
            );
          }
        }
      }
      if (e.domain === 'kds' && e.payload) {
        const next = mergeRemoteTickets(e.payload);
        if (next) setTickets(next);
      }
    });
    return off;
  }, []);

  useEffect(() => {
    safeSetStorage('obsidian_merchant_tickets', tickets);
    // 【2026-11-09 实时同步】后厨工单变更（划菜/删单/合并）→ 前台与其它端热更新
    publishDomainChange('kds', { tickets });
  }, [tickets]);

  useEffect(() => {
    safeSetStorage('obsidian_merchant_held_orders', heldOrders)
    publishDomainChange('shifts', { heldOrders: heldOrders });;
  }, [heldOrders]);

  // Sync localOrders whenever parent orders prop changes and voice alert on new incoming orders
  const prevOrderIdsRef = useRef<Set<string>>(new Set(orders.map(o => o.id)));
  useEffect(() => {
    setLocalOrders(orders);

    const currentIds = new Set(orders.map(o => o.id));
    const newArrivals = orders.filter(o => !prevOrderIdsRef.current.has(o.id));
    if (newArrivals.length > 0) {
      const latest = newArrivals[0];
      // Real-human voice announcement for new self-operated order
      voiceAlerts.newSelfOperatedOrder(
        latest.orderNo || latest.id,
        latest.totalAmount,
        latest.customerName || '自营专送食客'
      );
    }
    prevOrderIdsRef.current = currentIds;
  }, [orders]);

  // Tenant-Scoped Orders for Current Selected Truck
  const scopedOrders = useMemo(() => {
    return localOrders.filter((o) => {
      // Match explicit truckId or fallback to matching truckName substring
      if (o.truckId) {
        return o.truckId === selectedTruckId;
      }
      if (selectedTruckId === 'truck-01') {
        return !o.truckName || o.truckName.includes('01') || o.truckName.includes('南广场');
      }
      if (selectedTruckId === 'truck-02') {
        return o.truckName?.includes('02') || o.truckName?.includes('科技园');
      }
      if (selectedTruckId === 'truck-03') {
        return o.truckName?.includes('03') || o.truckName?.includes('滨江');
      }
      return false;
    });
  }, [localOrders, selectedTruckId]);

  // Tenant-Scoped Tables for Current Selected Truck
  // 云端占用叠加（2026-10-07）：云上有活跃会话的桌 → 状态提升为「就餐中」；
  // 会话关闭（云上消失）→ 回落本地状态。仅渲染层叠加，不回写本地存储。
  const tablesWithCloud = useMemo(() => {
    return tables.map((t) => {
      const code = String(t.code || '').toUpperCase().replace(/\s+/g, '');
      if (wbOccupied[code] && t.status === 'idle') {
        return { ...t, status: 'dining' as const };
      }
      return t;
    });
  }, [tables, wbOccupied]);

  const scopedTables = useMemo(() => {
    return tablesWithCloud.filter((t) => {
      if (t.truckId) {
        return t.truckId === selectedTruckId;
      }
      return selectedTruckId === 'truck-01';
    });
  }, [tablesWithCloud, selectedTruckId]);

  // 档3-lite（2026-10-15）：RTK 中枢演示域四态的宿主持有源（等位/恒温柜/告警/审计日志）。
  // 宿主为单一数据源，副本纯展示 + 变更回流；种子沿用移植包内置演示数据，
  // 后续接入真实数据源时仅需替换此处（副本零改动）。生命周期与经典版 KDS 票池一致（tab 级）。
  // 注意：以下四态种子均为演示数据，RTK 界面须标注「演示数据」（见 RtkHubApp 标题/页脚）。
  const [hubQueue, setHubQueue] = useState<WaitingQueueItem[]>(INITIAL_QUEUE);
  const [hubLockers, setHubLockers] = useState<ThermalLocker[]>(INITIAL_LOCKERS);
  const [hubAlerts, setHubAlerts] = useState<SystemAlert[]>(INITIAL_ALERTS);
  const [hubAuditLogs, setHubAuditLogs] = useState<AuditLogItem[]>(INITIAL_AUDIT_LOGS);

  // Sync active cooking orders into KDS tickets dynamically for current truck
  useEffect(() => {
    const cookingOrders = scopedOrders.filter((o) => o.status === 'cooking');
    setTickets((prevTickets) => {
      const existingTicketNos = new Set(prevTickets.map((t) => t.ticketNo.replace('#', '')));
      const newTicketsFromOrders: KdsTicket[] = [];

      cookingOrders.forEach((co) => {
        const cleanNo = co.orderNo.replace('#', '');
        if (!existingTicketNos.has(cleanNo)) {
          newTicketsFromOrders.push({
            id: `kds-${co.id}`,
            ticketNo: co.orderNo.startsWith('#') ? co.orderNo : `#${co.orderNo}`,
            tableOrChannel: `${co.truckName || '餐车'} · 专送`,
            channelType: 'delivery',
            orderTime: co.createdTime || '刚刚',
            elapsedMinutes: 1,
            status: 'cooking',
            items: co.items.map((it, idx) => ({
              id: `item-${co.id}-${idx}`,
              dishName: it.name,
              quantity: it.quantity,
              isCompleted: false
            }))
          });
        }
      });

      if (newTicketsFromOrders.length > 0) {
        return [...prevTickets, ...newTicketsFromOrders];
      }
      return prevTickets;
    });
  }, [scopedOrders]);

  const showToast = useCallback((msg: string) => {
    // 采用异步微队列排队更新，防止在子组件渲染周期中直接触发父组件 setState
    setTimeout(() => {
      setToastMessage(msg);
    }, 0);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  const allTabsConfig: TabItemConfig[] = [
    // 实时经营 — 营业核心高频作业链路
    { id: 'operations_deck', label: '运营总控', category: '实时经营', icon: LayoutDashboard },
    { id: 'precision_console', label: '供售打样', category: '实时经营', icon: Radio },
    { id: 'orders', label: '订单中心', category: '实时经营', icon: ShoppingBag, badge: scopedOrders.filter(o => o.status === 'cooking' || o.status === 'pending').length },
    { id: 'staff_center', label: '员工与权限', category: '实时经营', icon: ShieldCheck, description: '在册员工、准入白名单与登录权限' } as TabItemConfig,
    { id: 'kds', label: '后厨看板', category: '实时经营', icon: ChefHat, badge: tickets.length },
    { id: 'tables', label: '台位矩阵', category: '实时经营', icon: UtensilsCrossed, badge: tables.filter(t => t.status === 'dining').length },
    { id: 'printing_v2', label: '打印新版', category: '实时经营', icon: Printer },
    // 【2026-11-19 归一批次三】master_control 实时漏斗并入运营总控子页签「漏斗与容灾」
    { id: 'held', label: '挂账风控', category: '实时经营', icon: Clock, badge: heldOrders.length, badgeAlert: true },
    { id: 'contingency', label: '退款审核', category: '实时经营', icon: ShieldAlert, badge: scopedOrders.filter(o => (o.rejectionCount && o.rejectionCount > 0) || o.refundStatus === 'pending' || o.status === 'refund_pending').length, badgeAlert: true },
    // 【2026-11-19 归一批次四】调度中枢降级为运营总控内「应急调度」入口（新窗口 ?preview=radar-console），删独立 tab
    { id: 'data_fallback', label: '数据容灾', category: '实时经营', icon: ShieldCheck, badgeAlert: true },

    // 菜品供应 — 菜品、原料、库存与损耗
    { id: 'menu', label: '菜品沽清', category: '菜品供应', icon: Tag },
    // 【2026-11-19 归一批次二】craft_standards → 菜品页配方弹窗；processing_loss → loss 页初加工通道
    // 【2026-11-19 归一批次三】materials+sku_params 合并为「物料与SKU」（SKU 子页签保留店长级权限门）
    { id: 'materials', label: '物料与SKU', category: '菜品供应', icon: Package },
    { id: 'inventory_close', label: '打烊盘点', category: '菜品供应', icon: Shield },
    { id: 'loss', label: '损耗监控', category: '菜品供应', icon: TrendingDown },

    // 支付财务
    { id: 'analytics', label: '营收分析', category: '支付财务', icon: TrendingUp },
    { id: 'payment_channels', label: '收款渠道', category: '支付财务', icon: CreditCard },
    { id: 'shifts', label: '交班对账', category: '支付财务', icon: RotateCcw },
    { id: 'audit', label: '操作审计', category: '支付财务', icon: Shield },

    // 营销会员
    { id: 'marketing', label: '营销活动', category: '营销会员', icon: SlidersHorizontal },
    { id: 'members', label: '会员储值', category: '营销会员', icon: Users },
    { id: 'user_data_mgmt', label: '用户档案', category: '营销会员', icon: Fingerprint, badge: getUserDataRecords().length },
    { id: 'category_brands', label: '类目品牌', category: '营销会员', icon: Sparkles },

    // 门店位置
    { id: 'gps', label: '停靠定位', category: '门店位置', icon: Radio },

    // 系统硬件
    { id: 'scanner', label: '扫码枪', category: '系统硬件', icon: Barcode },
    { id: 'cloud_sync', label: '云同步', category: '系统硬件', icon: Cloud },
    { id: 'version_tracking', label: '版本追踪', category: '系统硬件', icon: GitBranch }
  ];

  const currentTabConfig = allTabsConfig.find(t => t.id === activeTab) || allTabsConfig[0];
  const CurrentIcon = currentTabConfig.icon;

  // Categories for grouped menu (ordered by merchant daily workflow)
  // 【2026-10-12 修复】分类名必须与 allTabsConfig 各条目的 category 及 MerchantSidebar 的 CATEGORY_STYLES 严格一致：
  // 此前一次全侧边栏改短标签漏改此处，MerchantSidebar 按 t.category === cat 精确匹配过滤，18/34 个 tab 被静默吞掉
  const categories = ['实时经营', '菜品供应', '支付财务', '营销会员', '门店位置', '系统硬件'];

  // --- Handlers for Tables Matrix ---
  const handleOpenTable = (tableId: string, guests: number, server: string) => {
    setTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'dining',
              currentGuests: guests,
              serverName: server,
              elapsedMinutes: 1,
              totalAmount: 128.0,
              tablePhase: 'cooking',
              orderNo: undefined,
              orderTime: undefined,
              orderItems: [{ name: '碳烤和牛小汉堡双重奏', quantity: 2, price: 128.0 }]
            }
          : t
      )
    );
  };

  const handleCheckoutTable = (tableId: string, discount: number, isAaSplit: boolean) => {
    // 1. 若该桌存在进行中的堂食订单，先联动推进订单至已完成(结账翻台)，保证订单中心与台位矩阵同步
    const boundTable = tables.find((t) => t.id === tableId);
    if (boundTable && boundTable.orderNo) {
      const cleanNo = String(boundTable.orderNo).replace(/^#/, '');
      const matchedOrder = orders.find(
        (o) =>
          resolveOrderChannelType(o) === 'dine_in' &&
          !['completed', 'refunded', 'cancelled', 'merchant_rejected'].includes(o.status) &&
          ((o.orderNo || '').replace(/^#/, '') === cleanNo ||
            (o.tableCode && o.tableCode.toUpperCase() === (boundTable.code || '').toUpperCase()))
      );
      if (matchedOrder && onAdvanceOrderStatus) {
        onAdvanceOrderStatus(matchedOrder.orderNo || matchedOrder.id, 'completed', {
          status: 'completed',
          stepIndex: 4,
          statusText: '餐品全齐·结账翻台'
        });
      }
    }

    // 2. 桌台翻为保洁状态并清空点餐明细与单号残留
    setTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'cleaning',
              elapsedMinutes: 1,
              orderItems: [],
              tablePhase: undefined,
              orderNo: undefined,
              orderTime: undefined,
              currentGuests: undefined
            }
          : t
      )
    );
  };

  const handleTransferTable = (fromTableId: string, toTableId: string) => {
    const fromTable = tables.find((t) => t.id === fromTableId);
    if (!fromTable) return;

    setTables((prev) =>
      prev.map((t) => {
        if (t.id === fromTableId) {
          return { ...t, status: 'cleaning', elapsedMinutes: 1, orderItems: [], orderNo: undefined, orderTime: undefined, tablePhase: undefined, currentGuests: undefined };
        }
        if (t.id === toTableId) {
          return {
            ...t,
            status: 'dining',
            currentGuests: fromTable.currentGuests,
            serverName: fromTable.serverName,
            totalAmount: fromTable.totalAmount,
            orderItems: fromTable.orderItems
          };
        }
        return t;
      })
    );
  };

  const handleReleaseTable = (tableId: string) => {
    const res = onTableCleanedRelease(tableId);
    if (res.transferred && res.waitingItem && res.updatedTable) {
      setTables((prev) => prev.map((t) => (t.id === res.updatedTable!.id ? res.updatedTable! : t)));
      showToast(`桌台 ${res.updatedTable.code} 保洁完成，已自动纳入等位 ${res.waitingItem.code} (${res.waitingItem.guests}人) 入座！`);
    } else {
      setTables((prev) =>
        prev.map((t) =>
          t.id === tableId
            ? {
                ...t,
                status: 'idle',
                elapsedMinutes: 0,
                orderItems: [],
                tablePhase: undefined,
                orderNo: undefined,
                orderTime: undefined,
                totalAmount: undefined,
                currentGuests: undefined,
                serverName: undefined
              }
            : t
        )
      );
    }
  };

  const handleUpdateTable = (updatedTable: TableItem) => {
    setTables((prev) => prev.map((t) => (t.id === updatedTable.id ? updatedTable : t)));
  };

  const handleVoidTableOrder = (tableId: string, reason: string, targetStatus: 'idle' | 'cleaning' = 'idle') => {
    const targetTable = tables.find((t) => t.id === tableId);
    if (!targetTable) return;

    // 1. 若有关联订单，找到并作废/删除
    if (targetTable.orderNo) {
      const cleanOrderNo = String(targetTable.orderNo).replace(/^#/, '');
      const matchedOrder = orders.find(
        (o) =>
          resolveOrderChannelType(o) === 'dine_in' &&
          ((o.orderNo || '').replace(/^#/, '') === cleanOrderNo ||
            (o.tableCode && o.tableCode.toUpperCase() === targetTable.code.toUpperCase()))
      );
      if (matchedOrder) {
        handleDeleteOrder(matchedOrder.orderNo || matchedOrder.id, `堂食台位作废: ${reason}`);
      }
    }

    // 2. 更新桌台状态
    const updatedTable: TableItem = {
      ...targetTable,
      status: targetStatus,
      orderNo: undefined,
      orderTime: undefined,
      orderItems: [],
      totalAmount: 0,
      tablePhase: undefined,
      currentGuests: undefined,
      serverName: undefined,
      elapsedMinutes: 0
    };

    setTables((prev) => prev.map((t) => (t.id === tableId ? updatedTable : t)));

    // 3. 记录多账号协同版本控制快照
    globalVersionEngine.recordDataMutation({
      module: 'tables',
      entityId: targetTable.id,
      entityName: `${targetTable.code} 桌 (${targetTable.name})`,
      actionType: 'void_order',
      beforeData: targetTable,
      afterData: updatedTable,
      customSummary: `作废 ${targetTable.code} 桌堂食订单，原因: ${reason}; 桌位已恢复为 ${targetStatus === 'idle' ? '空闲' : '保洁'}`
    });

    showToast(`桌台 ${targetTable.code} 订单已作废并清台释放！(原因: ${reason})`);
  };

  // --- Handlers for Orders ---
  const handleAcceptOrder = (orderId: string) => {
    showToast(`已接单，工单已自动注入 KDS 后厨制作队列！`);
  };

  const handleRejectOrder = (orderId: string, reason: string) => {
    setLocalOrders((prev) => prev.filter((o) => o.id !== orderId));
    if (onRejectOrder) {
      onRejectOrder(orderId, reason);
    }
  };

  // --- Handlers for KDS ---
  const handleFinishTicket = (ticketId: string) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    // Match corresponding order and advance to ready for delivery / delivering
    const matchedOrder = orders.find(
      (o) =>
        o.id === ticketId ||
        `kds-${o.id}` === ticketId ||
        o.orderNo === ticketId ||
        ticketId.includes(o.orderNo) ||
        o.orderNo.includes(ticketId.replace('#', '').replace('kds-', '').replace('DEL-', 'UR-'))
    );
    if (matchedOrder && matchedOrder.status === 'cooking') {
      onAdvanceOrderStatus(matchedOrder.orderNo || matchedOrder.id, 'delivering');
    }
    showToast(`工单出餐完成，已通知专送骑手取餐！`);
  };

  // 订单中心与后厨删除/作废统一调度
  const handleDeleteOrder = (orderId: string, reason?: string) => {
    // 1. 从商家端本地订单集剔除
    setLocalOrders((prev) => prev.filter((o) => !isOrderMatch(o, orderId)));
    // 2. 从后厨KDS工单队列同步清理关联工单
    const cleanId = orderId.replace(/^#/, '');
    setTickets((prev) => {
      const next = prev.filter((t) => !t.ticketNo.includes(cleanId) && t.id !== orderId);
      safeSetStorage('obsidian_merchant_tickets', next);
      return next;
    });
    // 3. 调用主应用删除持久化
    if (onDeleteOrder) {
      onDeleteOrder(orderId, reason);
    }
  };

  const handleDeleteTicket = (ticketId: string, deleteAssociatedOrder: boolean, reason?: string) => {
    const targetTicket = tickets.find((t) => t.id === ticketId);
    setTickets((prev) => {
      const next = prev.filter((t) => t.id !== ticketId);
      safeSetStorage('obsidian_merchant_tickets', next);
      return next;
    });

    if (targetTicket) {
      merchantBackupEngine.logAction(
        '后厨出餐',
        'delete',
        `作废后厨工单 ${targetTicket.ticketNo}`,
        `桌位/渠道: ${targetTicket.tableOrChannel}, 原因: ${reason || '后厨手动作废删除'}`
      );
    }

    if (deleteAssociatedOrder && targetTicket) {
      const cleanNo = targetTicket.ticketNo.replace(/^#/, '');
      handleDeleteOrder(cleanNo, reason || '后厨出餐看板作废');
    } else {
      showToast(`后厨工单 ${targetTicket?.ticketNo || ticketId} 已从制作队列作废删除！`);
    }
  };

  const handleToggleItemComplete = (ticketId: string, itemId: string) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        return {
          ...t,
          items: t.items.map((it) => (it.id === itemId ? { ...it, isCompleted: !it.isCompleted } : it))
        };
      })
    );
  };

  const handleBatchFinishDish = (dishName: string) => {
    setTickets((prev) =>
      prev.map((t) => ({
        ...t,
        items: t.items.map((it) => (it.dishName === dishName ? { ...it, isCompleted: true } : it))
      }))
    );
  };

  // --- Handlers for Held Orders ---
  const handleResumeCheckout = (heldOrder: HeldOrder) => {
    // 恢复收银：将挂单从风控列表移除并切回桌台/收银视图，便于继续结算
    setHeldOrders((prev) => prev.filter((h) => h.id !== heldOrder.id));
    setActiveTab('tables');
  };

  const handleSendReminder = (orderId: string) => {
    // 真实催付：记录最近一次催付时间（持久化），挂单保留以便追踪回执
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });
    setHeldOrders((prev) =>
      prev.map((h) => (h.id === orderId ? { ...h, lastReminderAt: nowStr } : h))
    );
    showToast('已向顾客手机下发催付账单短信通知！');
  };

  const handleConvertToTakeaway = (orderId: string) => {
    // 真实转外带：将堂食挂单标记为外带打包（持久化），释放堂食桌位风控
    setHeldOrders((prev) =>
      prev.map((h) =>
        h.id === orderId
          ? { ...h, convertedToTakeaway: true, tableName: '外带打包', tableCode: '外带' }
          : h
      )
    );
    showToast('挂单已转为外带保温打包，可交付顾客带走！');
  };

  const handleVoidOrder = (orderId: string) => {
    // 真实作废冲正：取消该笔挂账账单（从风控列表移除）
    setHeldOrders((prev) => prev.filter((h) => h.id !== orderId));
    showToast('挂单已作废冲正，相关账单与库存占用已取消！');
  };

  // --- Handlers for GPS ---
  const handleUpdateGPS = (newLocation: string, radiusKm: number) => {
    if (onUpdateTruckLocation) {
      onUpdateTruckLocation(newLocation, radiusKm);
    }
  };

  // --- Handlers for Menu Dishes ---
  const handleToggleAvailability = (dishId: string) => {
    if (onUpdateDishes) {
      const oldDish = dishes.find((d) => d.id === dishId);
      if (oldDish) {
        const policy = globalFranchiseEngine.getPolicy(dishId);
        const ctx = globalFranchiseEngine.getContext();
        if (policy?.isHqLocked && policy.requireHqApprovalForDelist && !ctx.isHqUser && oldDish.available) {
          showToast(`越权拦截：【${oldDish.name}】为总部核心爆品（全国统配），禁止加盟商擅自下架，需向区域督导报备！`);
          return;
        }

        globalVersionEngine.recordDataMutation({
          module: 'dishes',
          entityId: dishId,
          entityName: oldDish.name,
          actionType: 'update',
          beforeData: { id: dishId, available: oldDish.available },
          afterData: { id: dishId, available: !oldDish.available },
          customSummary: `菜品【${oldDish.name}】状态切换为：${!oldDish.available ? '恢复上架供应' : '下架/沽清'}`
        });
        const nextAvail = !oldDish.available;
        setAvailabilityOverride(dishId, nextAvail);
        setChannelOverride(dishId, {
          delivery: nextAvail,
          dineIn: nextAvail,
          pickup: nextAvail
        });
      }
      onUpdateDishes((prev) =>
        prev.map((d) => (d.id === dishId ? { ...d, available: !d.available } : d))
      );
    }
  };

  /**
   * 【2026-11-09】按「显式目标状态」设置菜品沽清 —— 供 RTK 档口沽清矩阵回写使用。
   * 与 handleToggleAvailability 走同一套写入路径（覆盖层 + onUpdateDishes），
   * 但接收明确的目标值而非取反，避免两端状态漂移后互相打架。
   */
  const handleSetDishSoldOut = (dishId: string, soldOut: boolean) => {
    if (!onUpdateDishes) {
      showToast('当前环境未开放菜品数据写通道，沽清未生效');
      return;
    }
    const target = dishes.find((d) => d.id === dishId);
    if (!target) {
      showToast('未找到对应菜品，沽清未生效');
      return;
    }
    const nextAvail = !soldOut;
    if (target.available === nextAvail) return; // 已是目标状态，幂等返回

    globalVersionEngine.recordDataMutation({
      module: 'dishes',
      entityId: dishId,
      entityName: target.name,
      actionType: 'update',
      beforeData: { id: dishId, available: target.available },
      afterData: { id: dishId, available: nextAvail },
      customSummary: `【档口沽清矩阵】菜品【${target.name}】状态切换为：${soldOut ? '全渠道沽清' : '恢复上架供应'}`
    });

    setAvailabilityOverride(dishId, nextAvail);
    setChannelOverride(dishId, {
      delivery: nextAvail,
      dineIn: nextAvail,
      pickup: nextAvail
    });
    onUpdateDishes((prev) => prev.map((d) => (d.id === dishId ? { ...d, available: nextAvail } : d)));
  };

  const handleUpdateDish = (updatedDish: DishItem) => {
    if (onUpdateDishes) {
      const oldDish = dishes.find((d) => d.id === updatedDish.id);
      if (oldDish) {
        if (updatedDish.price !== oldDish.price) {
          const val = globalFranchiseEngine.validateDishPriceUpdate(
            updatedDish.id,
            updatedDish.name,
            updatedDish.price,
            oldDish.price
          );
          if (!val.allowed) {
            showToast(val.reason || '改价失败：超出总部价格合规红线');
            return;
          }
        }
        const policy = globalFranchiseEngine.getPolicy(updatedDish.id);
        const ctx = globalFranchiseEngine.getContext();
        if (policy?.isHqLocked && !ctx.isHqUser && updatedDish.name !== oldDish.name) {
          showToast(`越权拦截：【${oldDish.name}】为总部品牌受保护菜品，加盟商无权更改菜品名称！`);
          return;
        }

        globalVersionEngine.recordDataMutation({
          module: 'dishes',
          entityId: updatedDish.id,
          entityName: updatedDish.name,
          actionType: 'update',
          beforeData: oldDish,
          afterData: updatedDish
        });
        if (typeof updatedDish.available === 'boolean') {
          setAvailabilityOverride(updatedDish.id, updatedDish.available);
        }
        // 种下「字段级」本地覆盖：名称/价格/描述/图片/分类/规格/排序等商家改动，
        // 刷新后不会被 fetchDishesFromCloud 的云端覆盖冲掉
        setDishFieldOverride(updatedDish.id, updatedDish);
      }
      onUpdateDishes((prev) =>
        prev.map((d) => (d.id === updatedDish.id ? updatedDish : d))
      );
    }
  };

  const handleAddNewDish = (newDish: Partial<DishItem>) => {
    if (onUpdateDishes) {
      const fullDish: DishItem = {
        id: newDish.id || `dish-${Date.now()}`,
        name: newDish.name || '新品',
        enName: newDish.enName || 'New Dish',
        price: newDish.price || 38.0,
        originalPrice: newDish.originalPrice,
        prevPrice: newDish.prevPrice,
        deliveryDiscount: newDish.deliveryDiscount,
        dineInDiscount: newDish.dineInDiscount,
        deliveryDiscountTag: newDish.deliveryDiscountTag,
        dineInDiscountTag: newDish.dineInDiscountTag,
        discountTag: newDish.discountTag,
        discountRuleNote: newDish.discountRuleNote,
        category: newDish.category || 'mains',
        subCategory: newDish.subCategory,
        subCategoryName: newDish.subCategoryName,
        typeTag: newDish.typeTag || '新品上市',
        badgeText: newDish.badgeText,
        description: newDish.description || '',
        prepTime: newDish.prepTime || '约8m',
        imageUrl: newDish.imageUrl || '/img/97615037036a.webp',
        available: newDish.available !== undefined ? newDish.available : true,
        unavailableReason: newDish.unavailableReason,
        orderType: newDish.orderType || 'both',
        optionGroups: newDish.optionGroups,
        nutrition: newDish.nutrition,
        originSource: newDish.originSource,
        chefNotes: newDish.chefNotes,
        galleryImages: newDish.galleryImages,
        spicinessLevel: newDish.spicinessLevel,
        spicinessOptions: newDish.spicinessOptions,
        flavor: newDish.flavor,
        flavorOptions: newDish.flavorOptions,
        flavorTags: newDish.flavorTags,
        cookingStyle: newDish.cookingStyle,
        cookingStyleOptions: newDish.cookingStyleOptions,
        craftStandardNote: newDish.craftStandardNote,
        customTags: newDish.customTags,
        isCloned: newDish.isCloned
      };

      globalVersionEngine.recordDataMutation({
        module: 'dishes',
        entityId: fullDish.id,
        entityName: fullDish.name,
        actionType: 'create',
        beforeData: null,
        afterData: fullDish
      });

      onUpdateDishes((prev) => [fullDish, ...prev]);
    }
  };

  const handleRematchAllImages = () => {
    const rematched = rematchAllDishImages(dishes);
    if (onUpdateDishes) {
      onUpdateDishes(rematched);
    }
    showToast(`已成功重新匹配全部 ${rematched.length} 道菜品的云端高清实拍美食图！`);
  };

  // 商家底栏 5 大核心入口活跃状态与角标计算
  const cookingOrdersCount = useMemo(() => {
    return scopedOrders.filter((o) => o.status === 'cooking' || o.status === 'pending').length;
  }, [scopedOrders]);

  const riskAlertCount = useMemo(() => {
    const pendingRefunds = scopedOrders.filter(
      (o) => (o.rejectionCount && o.rejectionCount > 0) || o.refundStatus === 'pending' || o.status === 'refund_pending'
    ).length;
    return heldOrders.length + pendingRefunds;
  }, [scopedOrders, heldOrders]);



  // 侧边栏打开/关闭切换逻辑 (响应式适配移动端抽屉与桌面端折叠)
  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsMobileSidebarOpen((prev) => !prev);
    } else {
      setIsSidebarCollapsed((prev) => {
        const next = !prev;
        safeSetStorage('obsidian_merchant_sidebar_collapsed', next);
        return next;
      });
    }
  };

  // Desktop workspace full-width toggle
  // v3 迁移：废弃 obsidian_merchant_fullwidth 双轨（曾游离于 wsPrefs 之外、不上云、
  // 且覆盖 contentWidth 三档），统一为 wsPrefs.contentWidth: 'wide' 单一真源。
  // 旧键做一次性读取迁移后移除。
  useEffect(() => {
    try {
      if (localStorage.getItem('obsidian_merchant_fullwidth') === 'true') {
        const cur = getWorkspacePrefsSnapshot();
        if (cur.contentWidth !== 'wide') {
          updateWsPrefs({ contentWidth: 'wide' });
        }
        localStorage.removeItem('obsidian_merchant_fullwidth');
      }
    } catch { /* 迁移失败静默降级 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFullWidthWorkspace = () => {
    const isWideNow = wsPrefs.contentWidth === 'wide' || (wsPrefs.contentWidthPercent ?? 100) >= 100;
    const targetPercent = isWideNow ? 90 : 100;
    updateWsPrefs({
      contentWidth: isWideNow ? 'standard' : 'wide',
      contentWidthPercent: targetPercent,
      userModified: true
    });
    showToast(isWideNow ? `已切换为屏幕占比 ${targetPercent}% 居中工作台` : '已切换为全宽铺满工作台 (100% 视口)');
  };

  // Real-time clock for desktop status bar
  // ============================================================================
  // 性能修正（2026-10-02 实测）：原实现用 setState 每秒重渲染本组件。
  // 本组件是 App 的 **Keep-Alive 保活容器**（含商家端工作台整棵子树：
  // 横向导航、页签内容、雷达控制台…），即使切到 /merchant/tables 也保持挂载，
  // 因此这一次 setState 会连带重渲染整棵子树 → 实测每秒一个 ~150ms 长帧
  // （长帧间隔实测 995~1006ms，帧率被压到 200fps，max 帧间隔 166ms）。
  //
  // 改为**毫秒位 DOM 直写**（与 TableTelemetryHeader 同一模式）：
  //   ① 文本节点只在「显示的字符串真的变了」时才写 → 常规秒级 tick 零 DOM 操作；
  //   ② 整棵树零重渲染，主线程只跑一次字符串格式化。
  // 时间来源用 setTimeout 对齐到下一个整秒，避免 1000ms 固定间隔的漂移累积。
  // ============================================================================
  const clockRef = useRef<HTMLSpanElement>(null);
  const lastClockTextRef = useRef<string>('');
  useEffect(() => {
    const fmt = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });
    let timer = 0;
    const write = () => {
      const el = clockRef.current;
      if (!el) return;
      const txt = fmt();
      if (txt !== lastClockTextRef.current) {
        lastClockTextRef.current = txt;
        el.textContent = txt;
      }
      // 对齐下一个整秒
      timer = window.setTimeout(write, 1000 - (Date.now() % 1000) + 8);
    };
    // 立即写一次（首帧由 JSX 兜底，此处仅同步 last 值）
    lastClockTextRef.current = clockRef.current?.textContent || fmt();
    timer = window.setTimeout(write, 1000 - (Date.now() % 1000) + 8);
    return () => window.clearTimeout(timer);
  }, []);



  // ============ 方向三: 工作台显示偏好（本地 + 云端双向同步）============
  const [wsPrefs, setWsPrefs] = useState<WorkspacePrefs>(() => loadLocalPrefs() ?? DEFAULT_WORKSPACE_PREFS);
  const [wsSyncState, setWsSyncState] = useState<'idle' | 'saving' | 'synced' | 'local_only'>('idle');
  const [wsPanelOpen, setWsPanelOpen] = useState(false);

  // 响应式监听工作台偏好变更（包含按钮显示模式、内容宽度等全局广播）
  useEffect(() => {
    const unsub = subscribeWorkspacePrefs(() => {
      setWsPrefs(getWorkspacePrefsSnapshot());
    });
    return unsub;
  }, []);
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [recycleBinCount, setRecycleBinCount] = useState<number>(() => getRecycleBinCount());
  useEffect(() => {
    const unsub = subscribeRecycleBin(() => setRecycleBinCount(getRecycleBinCount()));
    return unsub;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPrefsFromCloud().then((cloud) => {
      if (cancelled || !cloud) return;
      // 权威应用云端偏好设置，根据云端数据确定本次使用的表单内容最大宽度
      setWsPrefs(cloud);
      saveLocalPrefs(cloud);
      // v3 偏好自愈：本地键缺失而云端有值时回写本地（本地文件被清场景）
      try {
        if (typeof cloud.activeTab === 'string' && !safeGetStorage<MerchantTab | null>('obsidian_merchant_active_tab', null)) {
          safeSetStorage('obsidian_merchant_active_tab', cloud.activeTab as MerchantTab);
          setActiveTabInternal(cloud.activeTab as MerchantTab);
        }
        if (typeof cloud.sidebarCollapsed === 'boolean' && localStorage.getItem('obsidian_merchant_sidebar_collapsed') === null) {
          safeSetStorage('obsidian_merchant_sidebar_collapsed', cloud.sidebarCollapsed);
          setIsSidebarCollapsed(cloud.sidebarCollapsed);
        }
        // v3 批次3：语音播报配置云端自愈（本地键缺失时静默水合，selectedVoiceName 设备级除外）
        if (cloud.voice) {
          hydrateVoiceFromCloudSubset(cloud.voice as Partial<import('../../utils/voiceAlertEngine').VoiceConfig>);
        }
      } catch { /* 自愈失败静默降级 */ }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateWsPrefs = (patch: Partial<WorkspacePrefs>) => {
    // 深合并（基于最新本地快照，避免嵌套字段互相覆盖）→ 本地即时 + 云端异步跟随
    const { merged, cloudSync } = mergeLocalPrefs(patch);
    setWsPrefs(merged);
    setWsSyncState('saving');
    cloudSync
      .then((r) => setWsSyncState(r ? 'synced' : 'local_only'))
      .catch(() => setWsSyncState('local_only'));
  };

  // 顶部常用标签派生计算（完全响应式，从全量 allTabsConfig 动态组装，严格杜绝硬编码）
  const effectivePinnedIds = useMemo(() => {
    if (wsPrefs.pinnedTabs && Array.isArray(wsPrefs.pinnedTabs) && wsPrefs.pinnedTabs.length > 0) {
      return wsPrefs.pinnedTabs;
    }
    // 未配置或新用户时，基于全量已注册模块池动态提取推荐核心项
    return getDefaultPinnedTabs(allTabsConfig.map((t) => t.id));
  }, [wsPrefs.pinnedTabs, allTabsConfig]);

  const activeQuickTabs = useMemo(() => {
    return effectivePinnedIds
      .map((id) => allTabsConfig.find((tab) => tab.id === id))
      .filter((tab): tab is TabItemConfig => Boolean(tab));
  }, [effectivePinnedIds, allTabsConfig]);

  // 权限联动穿透防护：若当前员工角色没有该模块的 RBAC 访问权限，系统自动在快捷栏隐藏，杜绝越权漏洞
  const allowedQuickTabs = useMemo(() => {
    return activeQuickTabs.filter((tab) => {
      const access = canAccessMerchantTab(tab.id, merchantSession);
      return access.allowed;
    });
  }, [activeQuickTabs, merchantSession]);

  const handleTogglePinTab = useCallback(
    (tabId: string) => {
      const currentPinned =
        wsPrefs.pinnedTabs && Array.isArray(wsPrefs.pinnedTabs) && wsPrefs.pinnedTabs.length > 0
          ? wsPrefs.pinnedTabs
          : getDefaultPinnedTabs(allTabsConfig.map((t) => t.id));

      const isPinned = currentPinned.includes(tabId);
      const nextPinned = isPinned
        ? currentPinned.filter((id) => id !== tabId)
        : [...currentPinned, tabId];

      updateWsPrefs({
        pinnedTabs: nextPinned,
        userModified: true
      });

      const tabConfig = allTabsConfig.find((t) => t.id === tabId);
      showToast(
        isPinned
          ? `已从顶部常用栏取消固定: 【${tabConfig?.label || tabId}】`
          : `已固定到顶部常用栏: 【${tabConfig?.label || tabId}】`
      );
    },
    [wsPrefs.pinnedTabs, allTabsConfig, updateWsPrefs, showToast]
  );

  // 顶部员工账号菜单下拉控制
  const [isStaffMenuOpen, setIsStaffMenuOpen] = useState(false);
  // 手机端顶部快捷功能下拉菜单控制
  const [isMobileMoreMenuOpen, setIsMobileMoreMenuOpen] = useState(false);

  return (
    <div className="h-screen w-full bg-[#f7f7f5] text-text-prominent flex flex-col font-sans overflow-hidden select-none selection:bg-[#37352f] selection:text-white">
      {/* 1. Global Navigation Top Bar */}
      <header
        style={{
          paddingLeft: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined,
          paddingRight: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined
        }}
        className={`h-12 sm:h-13 shrink-0 bg-card-bg border-b border-border-main py-1.5 flex items-center justify-between shadow-2xs gap-1.5 sm:gap-3 z-30 transition duration-fast ${
          (wsPrefs.windowSafeMargin ?? 0) > 0 ? '' : 'px-2 sm:px-3'
        }`}
      >
        {/* Left: Mobile Sidebar Toggle + Back + Store Brand + Truck Selector */}
        <div className="flex items-center gap-1 sm:gap-2.5 min-w-0 shrink">
          {/* Mobile Sidebar Toggle Button */}
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="md:hidden p-1.5 bg-white hover:bg-[#f7f7f5] text-text-prominent rounded-console transition cursor-pointer border border-border-main flex items-center justify-center shrink-0 shadow-2xs"
            title={`展开${allTabsConfig.length}个功能模块侧边栏`}
            aria-label="展开功能模块侧边栏"
          >
            <MenuIcon className="w-4 h-4 text-text-prominent" />
          </button>

          {/* Return to Customer Storefront */}
          <button
            type="button"
            onClick={() => onSwitchRole('customer')}
            className="px-2 sm:px-2.5 py-1 bg-white hover:bg-[#f7f7f5] text-[#37352f] border border-[#1a1918] rounded-full transition cursor-pointer flex items-center gap-1 font-normal text-xs shadow-2xs shrink-0 whitespace-nowrap"
            title="返回前台顾客点餐"
            aria-label="返回前台顾客点餐"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="font-normal whitespace-nowrap">切回前台</span>
          </button>

          {/* Vertical Separator */}
          <div className="h-4 w-[1px] bg-[#e6e6e4] shrink-0" />

          {/* Store Brand Badge */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white border border-[#1a1918] text-[#37352f] flex items-center justify-center font-normal text-xs shrink-0 shadow-2xs">
              <Store className="w-3.5 h-3.5 text-[#37352f]" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-normal text-xs sm:text-sm text-[#37352f] whitespace-nowrap tracking-tight">
                商家总控
              </span>
              <span className="text-[10px] font-mono bg-[#edf3ec] text-[#2b593f] border border-[#c4dcbc] px-1.5 py-0.2 rounded-full shrink-0 hidden lg:inline-block font-normal">
                在线
              </span>
            </div>
          </div>

          <div className="h-4 w-[1px] bg-[#e6e6e4] shrink-0 hidden sm:block" />

          {/* Truck Scope & Business Switches Dropdown Popover (含租户沙箱与渠道调度一体化复合胶囊) */}
          <TruckBusinessScopeDropdown
            selectedTruckId={selectedTruckId}
            onSelectTruck={handleSelectTruck}
            merchantTruckConfigs={merchantTruckConfigs}
            businessStatus={businessStatus}
            onOpenDetailedModal={() => setIsBusinessStatusModalOpen(true)}
            showToast={showToast}
            onOpenHQModal={() => setIsFranchiseHQModalOpen(true)}
          />

          {/* 账号门店作用域徽标：本店账号 / 总部账号（紧邻顶部门店名） */}
          {merchantAuthSession && (
            <span
              className={`shrink-0 px-1.5 py-0.5 rounded-[3px] border text-[10px] font-medium whitespace-nowrap ${
                isHqScoped
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}
              title={isHqScoped ? '总部账号：可跨店管理' : '本店账号：仅限所属门店'}
            >
              {isHqScoped ? '总部账号' : '本店账号'}
            </span>
          )}

          <div className="h-4 w-[1px] bg-[#e6e6e4] shrink-0 hidden md:block" />

          {/* Verified Phone Staff Dropdown Capsule (精简折叠卡片) */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setIsStaffMenuOpen((prev) => !prev)}
              className={`h-7 sm:h-8 px-2 rounded-console border text-left flex items-center gap-1.5 transition cursor-pointer ${
                isStaffMenuOpen
                  ? 'bg-white border-[#1a1918] shadow-2xs'
                  : 'bg-white border-[#e8e7e3] hover:border-[#1a1918] hover:bg-[#f7f7f5]'
              }`}
              title="员工账号与当班状态"
            >
              <Smartphone className="w-3 h-3 text-text-prominent shrink-0" />
              <span className="text-[11px] sm:text-[11.5px] font-bold text-text-prominent truncate max-w-[100px]">
                {merchantSession?.name || '张伟 (店长)'}
              </span>
              <span className="font-mono text-[10px] text-[#787770]">
                {merchantSession?.phone ? maskPhoneNumber(merchantSession.phone) : '138****8000'}
              </span>
              <span
                className="text-[9px] bg-emerald-100 text-emerald-800 px-1 py-0.2 rounded font-mono font-bold"
                title="已完成指纹与设备硬件绑定"
              >
                🪪
              </span>
              <ChevronDown
                className={`w-3 h-3 text-[#787770] transition-transform ${
                  isStaffMenuOpen ? 'rotate-180 text-text-prominent' : ''
                }`}
              />
            </button>

            {/* 员工下拉气泡菜单 */}
            {isStaffMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsStaffMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-[#1a1918] rounded-[6px] shadow-xl p-2 z-50 text-xs space-y-1.5">
                  <div className="px-2 py-1.5 bg-[#f9f9f7] rounded-console border border-[#e8e7e3]">
                    <div className="font-bold text-text-prominent text-[11.5px] flex items-center justify-between">
                      <span>{merchantSession?.name || '张伟 (店长)'}</span>
                      <span className="text-[9px] px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded font-bold">在岗执勤</span>
                    </div>
                    <div className="font-mono text-[#787770] text-[10px] mt-0.5">
                      手机号: {merchantSession?.phone ? maskPhoneNumber(merchantSession.phone) : '138****8000'}
                    </div>
                  </div>

                  <div className="pt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsStaffMenuOpen(false);
                        setIsShiftHandoverOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-console text-left hover:bg-page-bg text-text-prominent flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 font-medium"><ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" /> 当班交接班结算</span>
                      <span className="text-[10px] text-[#787770]">对账</span>
                    </button>

                    {onOpenPhoneAuth && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsStaffMenuOpen(false);
                          onOpenPhoneAuth();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-console text-left hover:bg-page-bg text-text-prominent flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-medium"><Smartphone className="w-3.5 h-3.5 text-blue-600" /> 切换员工账号</span>
                        <span className="text-[10px] text-[#787770]">换号</span>
                      </button>
                    )}

                    {onLogoutMerchant && (
                      <>
                        <div className="h-px bg-[#e8e7e3] my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsStaffMenuOpen(false);
                            onLogoutMerchant();
                          }}
                          className="w-full px-2.5 py-1.5 rounded-console text-left hover:bg-rose-50 text-rose-600 flex items-center justify-between cursor-pointer font-bold"
                        >
                          <span className="flex items-center gap-1.5"><LogOut className="w-3.5 h-3.5" /> 退出商家端</span>
                          <span className="text-[10px] text-rose-400">登出</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 五维自动化安全中枢常驻胶囊 (精简版微标) */}
          <button
            type="button"
            id="global-sentinel-status-capsule"
            onClick={() => setActiveTab('data_fallback')}
            className={`hidden md:flex items-center gap-1 h-7 sm:h-8 px-2 rounded-console border text-xs font-mono font-bold cursor-pointer transition ${
              sentinelState.threatLevel === 'SECURE'
                ? 'bg-white text-text-prominent border-[#e8e7e3] hover:border-[#1a1918] hover:bg-page-bg'
                : sentinelState.threatLevel === 'CRITICAL'
                ? 'bg-red-50 text-red-700 border-red-300 animate-pulse'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
            title="五维自动化安全与自闭环中枢 (Sensing-Safety)"
          >
            <Zap className={`w-3 h-3 ${sentinelState.threatLevel === 'SECURE' ? 'text-emerald-600' : 'text-amber-600'}`} />
            <span>{sentinelState.overallHealthScore}</span>
            {sentinelState.activeDecisions.length > 0 && (
              <span className="px-1 py-0.1 rounded-console text-[9px] bg-red-600 text-white font-medium">
                {sentinelState.activeDecisions.length}
              </span>
            )}
          </button>
        </div>

        {/* Top Right Quick Switches */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* 手机端专属：快捷功能下拉菜单 (Mobile Quick Actions Dropdown Menu) */}
          <div className="relative md:hidden">
            <button
              type="button"
              id="mobile-header-quick-menu-trigger"
              onClick={() => setIsMobileMoreMenuOpen((v) => !v)}
              className="px-2 py-1 bg-white hover:bg-neutral-50 active:scale-95 text-text-prominent rounded-console border border-border-main text-xs font-semibold flex items-center gap-1 shadow-2xs cursor-pointer whitespace-nowrap"
              aria-label="快捷工具中枢菜单"
              aria-expanded={isMobileMoreMenuOpen}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="text-[11px] font-medium whitespace-nowrap">快捷中枢</span>
              <ChevronDown className={`w-3 h-3 text-neutral-500 transition-transform ${isMobileMoreMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* 下拉菜单面板 */}
            {isMobileMoreMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMobileMoreMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#1a1918] rounded-[6px] shadow-2xl p-1.5 z-50 text-xs space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                    快捷工具与中枢
                  </div>
                  {/* 1. 即时喊号广播 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setIsQuickCallModalOpen(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Megaphone className="w-3.5 h-3.5 text-amber-600" />
                      <span>全域喊号广播小窗</span>
                    </span>
                    <span className="text-[10px] text-neutral-400">Alt+C</span>
                  </button>
                  {/* 3. 特许加盟与总部爆品 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setIsFranchiseHQModalOpen(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Crown className="w-3.5 h-3.5 text-amber-700" />
                      <span>加盟商/HQ爆品中枢</span>
                    </span>
                    <span className="text-[10px] text-neutral-400">HQ</span>
                  </button>
                  {/* 4. 硬件与协同中枢 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setIsHardwareHubOpen(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-700" />
                      <span>硬件与多设备协同</span>
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  </button>
                  {/* 5. 餐车驻点与工况热配置 (商家专属) */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setActiveTab('gps');
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>餐车驻点与工况热更新</span>
                    </span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-300">
                      商家设置
                    </span>
                  </button>
                  {/* 6. 营业状态与渠道总控 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setIsBusinessStatusModalOpen(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <span className={`w-2.5 h-2.5 rounded-full ${businessStatus.isOpen ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span>营业状态与渠道总控</span>
                    </span>
                    <span className="text-[10px] text-neutral-500">{businessStatus.isOpen ? '营业中' : '已打烊'}</span>
                  </button>
                  {/* 6. 五维安全中枢 */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setActiveTab('data_fallback');
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Zap className="w-3.5 h-3.5 text-emerald-600" />
                      <span>安全与自愈中枢</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-700 font-bold">{sentinelState.overallHealthScore}分</span>
                  </button>
                  {/* 7. 交接班对账 */}
                  <div className="h-px bg-neutral-200 my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMoreMenuOpen(false);
                      setIsShiftHandoverOpen(true);
                    }}
                    className="w-full px-2 py-1.5 rounded-console text-left hover:bg-neutral-100 text-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" />
                      <span>当班交接班对账</span>
                    </span>
                    <span className="text-[10px] text-neutral-400">结算</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* 桌面端/平板端平铺按钮组 (Desktop/Tablet Expanded Buttons: hidden on < md) */}
          <div className="hidden md:flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* 方案 C：全局顶部常驻即时喊号浮窗入口 */}
            <button
              type="button"
              id="global-header-quick-call-btn"
              onClick={() => setIsQuickCallModalOpen(true)}
              className="group/btn p-1.5 sm:px-2 sm:py-1 bg-amber-400 hover:bg-amber-500 active:scale-95 text-slate-950 font-semibold text-xs rounded-console transition cursor-pointer border border-amber-500 flex items-center justify-center shadow-2xs shrink-0"
              title="全域即时叫号广播小窗（自提催取/呼叫骑手/堂食传菜/全域喊客，快捷键: Alt+C）"
              aria-label="喊号广播"
            >
              <Megaphone className="w-3.5 h-3.5 text-slate-950 shrink-0" />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[80px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal font-semibold">喊号广播</span>
            </button>

            {/* 特许加盟与总部爆品中枢 */}
            <button
              type="button"
              id="franchise-hq-hub-btn"
              onClick={() => setIsFranchiseHQModalOpen(true)}
              className="group/btn p-1.5 sm:px-2 sm:py-1 bg-white hover:bg-slate-50 active:scale-95 text-black font-semibold text-xs rounded-console transition cursor-pointer border border-border-main flex items-center justify-center shadow-2xs shrink-0"
              title="特许经营与加盟商多租户中枢 · 核心爆品全国强锁定"
              aria-label="加盟/HQ爆品中枢"
            >
              <Crown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[120px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal font-semibold text-black">加盟/HQ爆品中枢</span>
            </button>
          </div>

          {/* 营业状态总开关 (All devices) */}
          <button
            type="button"
            onClick={() => setIsBusinessStatusModalOpen(true)}
            className={`group/btn p-1.5 sm:px-2 sm:py-1 rounded-console font-semibold text-xs transition cursor-pointer border flex items-center justify-center shadow-2xs shrink-0 whitespace-nowrap ${
              businessStatus.isOpen
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-300 animate-pulse'
            }`}
            title={`流动餐车营业状态总控（当前: ${businessStatus.isOpen ? '营业中' : '已打烊'}）`}
            aria-label={businessStatus.isOpen ? '营业中' : '已打烊'}
          >
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${businessStatus.isOpen ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[60px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal font-semibold">{businessStatus.isOpen ? '营业中' : '已打烊'}</span>
          </button>

          {/* 协同中枢聚合胶囊 (Tablet: md ~ xl) */}
          <button
            type="button"
            onClick={() => setIsHardwareHubOpen(true)}
            className="hidden md:flex xl:hidden group/btn p-1.5 sm:px-2 sm:py-1 bg-white hover:bg-slate-50 text-black rounded-console font-semibold text-xs transition cursor-pointer border border-border-main items-center justify-center shadow-2xs shrink-0"
            title="打开硬件与协同中枢"
            aria-label="硬件与协同中枢"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-black shrink-0" />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[48px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal text-black">协同</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 ml-0.5" />
          </button>

          {/* Desktop Expanded Buttons: Only visible on >= xl screens */}
          <div className="hidden xl:flex items-center gap-1 sm:gap-1.5 shrink-0">
            <MerchantVoiceControls showToast={showToast} />

            {/* Bluetooth Audio Player */}
            <button
              type="button"
              onClick={() => setIsBluetoothModalOpen(true)}
              style={{ backgroundColor: '#ffffff' }}
              className={`group/btn p-1.5 sm:px-2 sm:py-1 bg-white hover:bg-neutral-50 rounded-console font-semibold text-xs transition cursor-pointer border flex items-center shadow-2xs shrink-0 ${
                activeBtDevice && activeBtDevice.status === 'connected'
                  ? 'text-blue-900 border-blue-200'
                  : 'text-neutral-700 border-border-main'
              }`}
              title={`流动餐车蓝牙音箱 · 当前: ${
                activeBtDevice?.status === 'connected' ? activeBtDevice.name : '未连接'
              }`}
            >
              <Bluetooth className={`w-3.5 h-3.5 shrink-0 ${
                activeBtDevice && activeBtDevice.status === 'connected' ? 'text-blue-600' : 'text-neutral-500'
              }`} />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[48px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal">蓝牙</span>
              {activeBtDevice && activeBtDevice.status === 'connected' && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('scanner');
                showToast('已切换至扫码枪');
              }}
              className={`group/btn p-1.5 sm:px-2 sm:py-1 rounded-console font-semibold text-xs transition cursor-pointer border flex items-center shadow-2xs shrink-0 ${
                activeTab === 'scanner'
                  ? 'bg-[#2b593f] text-white border-[#2b593f]'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
              }`}
              title="扫码枪"
            >
              <Barcode className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'scanner' ? 'text-white' : 'text-emerald-700'}`} />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[48px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal">扫码</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 ml-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsMessageFormModalOpen(true)}
              className="group/btn p-1.5 sm:px-2 sm:py-1 bg-white hover:bg-neutral-50 text-neutral-800 rounded-console font-semibold text-xs transition cursor-pointer border border-border-main flex items-center shadow-2xs shrink-0"
              title="订单协同消息与历史表单"
            >
              <div className="relative shrink-0">
                <MessageSquareText className="w-3.5 h-3.5 text-emerald-700 shrink-0 group-hover/btn:scale-110 transition-transform" />
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[48px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal">消息</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCloudbaseModalOpen(true)}
              className="group/btn p-1.5 sm:px-2 sm:py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 rounded-console font-semibold text-xs transition cursor-pointer border border-sky-200 flex items-center shadow-2xs shrink-0"
              title="腾讯云数据同步"
            >
              <Cloud className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[48px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal">同步</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 ml-0.5" />
            </button>
          </div>

          {/* 骑手端入口 */}
          <button
            type="button"
            onClick={() => onSwitchRole('rider')}
            style={{ backgroundColor: '#ffffff' }}
            className="group/btn hidden sm:flex p-1.5 sm:px-2 sm:py-1 bg-white hover:bg-[#f8f8f7] text-text-prominent rounded-console font-semibold text-xs transition cursor-pointer border border-border-main items-center shrink-0 shadow-2xs"
            title="切换至骑手端配送界面"
          >
            <Bike className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover/btn:max-w-[60px] group-hover/btn:opacity-100 group-hover/btn:ml-1 transition duration-normal font-semibold">骑手端</span>
          </button>
        </div>
      </header>

      {/* 2. Main Flex Container: Left Sidebar + Right Workspace (视口纵向已彻底释放，不再受独立横幅挤压) */}
      <div className="flex-1 flex flex-row min-h-0 w-full overflow-hidden relative">
        {/* Left Sidebar Navigation */}
        <MerchantSidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setIsMobileSidebarOpen(false);
          }}
          tabsConfig={allTabsConfig}
          categories={categories}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => {
            setIsSidebarCollapsed((prev) => {
              const next = !prev;
              safeSetStorage('obsidian_merchant_sidebar_collapsed', next);
              // v3 偏好云端绑定：折叠状态双写
              try { mergeLocalPrefs({ sidebarCollapsed: next }); } catch { /* 云同步失败不影响本地 */ }
              return next;
            });
          }}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          truckName={getUnifiedTruckName(selectedTruckId, 'standard')}
          merchantSession={merchantSession}
          pinnedTabs={effectivePinnedIds}
          onTogglePinTab={handleTogglePinTab}
        />

        {/* Right Main Dashboard Workspace */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#f7f7f5]">
          {/* Subheader: Active Module Breadcrumb Capsules + Quick Pill Bar + Inline Right Controls */}
          {/* 修复：回收站/显示设置此前为 absolute 悬浮层（z-30）压在面包屑行（z-20）之上，
              现改为行内右端控制组，随文档流排布，不再遮挡任何面包屑元素 */}
          <div
            style={{
              paddingLeft: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined,
              paddingRight: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined
            }}
            className={`shrink-0 bg-card-bg/95 backdrop-blur-xs border-b border-border-main py-1.5 shadow-2xs flex items-center gap-2 z-20 transition duration-fast ${
              (wsPrefs.windowSafeMargin ?? 0) > 0 ? '' : 'pl-2.5 pr-2 sm:pl-3.5 sm:pr-3'
            }`}
          >
            {/* Active Module Capsule Pill (严格按照图片样式执行设计，移动端与桌面端保持一致可见) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="hidden md:inline-flex px-2.5 py-1 rounded-full bg-white border border-border-main text-[11px] font-normal text-text-secondary whitespace-nowrap shadow-2xs"
                title="所属功能分组"
              >
                {currentTabConfig.category}
              </span>
              <span
                className="h-8 px-3.5 rounded-full bg-white text-neutral-950 border border-neutral-900 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-2xs select-none shrink-0"
                title="当前所在模块"
              >
                <CurrentIcon className="w-3.5 h-3.5 shrink-0 text-neutral-950" />
                <span className="tracking-tight">{currentTabConfig.label}</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                {currentTabConfig.badge !== undefined && currentTabConfig.badge > 0 && (
                  <span
                    className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded-full border ${
                      currentTabConfig.badgeAlert
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : 'bg-neutral-100 text-neutral-900 border-neutral-300'
                    }`}
                  >
                    {currentTabConfig.badge}
                  </span>
                )}
              </span>
            </div>

            {/* Quick Frequent Modules (Desktop & Mobile horizontal scrollable capsule bar) */}
            <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
              <div
                id="merchant-quick-tabs-container"
                ref={tabsContainerRef}
                className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 w-full scroll-smooth"
              >
                {(() => {
                  const displayTabs = allowedQuickTabs;
                  const isIconOnly = wsPrefs.buttonDisplayMode === 'icon_only';

                  return (
                    <>
                      {displayTabs.map((quick) => {
                        const Icon = quick.icon;
                        const isSelected = activeTab === quick.id;
                        return (
                          <button
                            key={quick.id}
                            id={`merchant-tab-btn-${quick.id}`}
                            data-tab-id={quick.id}
                            type="button"
                            title={quick.label}
                            onClick={() => setActiveTab(quick.id as MerchantTab)}
                            className={`rounded-full text-xs font-normal flex items-center transition duration-fast cursor-pointer whitespace-nowrap shrink-0 border group ${
                              isIconOnly ? 'px-2 py-1' : 'px-2.5 py-1 gap-1.5'
                            } ${
                              isSelected
                                ? 'border border-[#1a1918] bg-white text-text-prominent shadow-2xs font-semibold'
                                : 'border border-transparent bg-transparent text-[#5c5a54] hover:border-border-main hover:bg-neutral-50 hover:text-text-prominent'
                            }`}
                          >
                            <Icon className={`w-3 h-3 shrink-0 transition-colors ${isSelected ? 'text-text-prominent' : 'text-[#8c8a85]'}`} />
                            <span
                              className={`font-normal tracking-tight transition duration-normal overflow-hidden whitespace-nowrap ${
                                isIconOnly
                                  ? 'max-w-0 opacity-0 group-hover:max-w-[140px] group-hover:opacity-100 group-hover:ml-1'
                                  : ''
                              }`}
                            >
                              {quick.label}
                            </span>
                            {isSelected && (
                              <span className={`w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 ${isIconOnly ? 'ml-0.5' : ''}`} />
                            )}
                            {quick.badge !== undefined && quick.badge > 0 && (
                              <span
                                className={`text-[9.5px] font-normal px-1.5 py-0.2 rounded-full border shrink-0 ${
                                  isIconOnly ? 'ml-0.5' : ''
                                } ${
                                  isSelected
                                    ? 'bg-neutral-100 text-text-prominent border-neutral-300'
                                    : quick.badgeAlert
                                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                                    : 'bg-page-bg text-[#5c5a54] border-transparent'
                                }`}
                              >
                                {quick.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {/* 自定义顶部常用标签快捷按钮（一键唤起工作台显示设置管理区） */}
                      <button
                        type="button"
                        id="merchant-customize-quick-tabs-btn"
                        onClick={() => setWsPanelOpen(true)}
                        className={`rounded-full text-xs font-normal flex items-center transition duration-fast cursor-pointer whitespace-nowrap shrink-0 border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 shadow-2xs group ${
                          isIconOnly ? 'px-2 py-1' : 'px-2.5 py-1 gap-1'
                        }`}
                        title="自定义固定顶部常用功能标签并同步云端"
                      >
                        <Settings2 className="w-3 h-3 text-emerald-700 shrink-0 group-hover:rotate-45 transition-transform" />
                        <span
                          className={`font-normal tracking-tight transition duration-normal overflow-hidden whitespace-nowrap ${
                            isIconOnly
                              ? 'max-w-0 opacity-0 group-hover:max-w-[140px] group-hover:opacity-100 group-hover:ml-1'
                              : ''
                          }`}
                        >
                          自定义
                        </span>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                          {allowedQuickTabs.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsMobileSidebarOpen(true)}
                        className="md:hidden px-2.5 py-1 rounded-full text-xs font-normal flex items-center gap-1 text-text-secondary hover:bg-page-bg hover:text-text-prominent shrink-0 border border-dashed border-border-main bg-white"
                        title="展开全部功能模块侧边栏"
                      >
                        <MenuIcon className="w-3 h-3 text-text-secondary" />
                        <span className="whitespace-nowrap font-normal">全部</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Right Inline Controls: 回收站 / 显示设置 / 宽度切换（行内排布，支持根据显示偏好折叠为纯图标模式） */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* 指令中枢 (Command+K) 快捷入口 */}
              <button
                type="button"
                onClick={() => setIsCommandPaletteOpen(true)}
                className={`h-7 flex items-center bg-[#1c1e21] hover:bg-black text-white rounded-full text-[11px] font-mono transition cursor-pointer shadow-2xs group ${
                  wsPrefs.buttonDisplayMode === 'icon_only' ? 'px-2' : 'px-2.5 gap-1.5'
                }`}
                title="战术指令中枢 (支持快捷键 Cmd+K / Ctrl+K 穿梭)"
              >
                <Command className="w-3.5 h-3.5 text-emerald-400 shrink-0 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-normal" />
                <span className="hidden sm:inline font-sans text-xs">指令台</span>
                <span className="text-[9px] bg-white/20 px-1 py-0.2 rounded font-mono hidden md:inline">⌘K</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRecycleBinOpen(true)}
                className={`h-7 flex items-center bg-white hover:bg-[#f8f8f7] border border-border-main hover:border-[#000000] rounded-full text-[11px] font-bold text-text-prominent transition cursor-pointer group ${
                  wsPrefs.buttonDisplayMode === 'icon_only' ? 'px-2' : 'px-2 gap-1'
                }`}
                title="统一回收站（删除的业务数据 30 天内可恢复）"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0 group-hover:scale-110 group-hover:text-rose-600 transition duration-normal" />
                <span
                  className={`transition duration-normal overflow-hidden whitespace-nowrap ${
                    wsPrefs.buttonDisplayMode === 'icon_only'
                      ? 'max-w-0 opacity-0 group-hover:max-w-[70px] group-hover:opacity-100 group-hover:ml-1'
                      : 'hidden sm:inline'
                  }`}
                >
                  回收站
                </span>
                {recycleBinCount > 0 && (
                  <span className={`text-[9.5px] font-mono font-bold px-1 rounded-full bg-dark-container text-white shrink-0 ${wsPrefs.buttonDisplayMode === 'icon_only' ? 'ml-1' : ''}`}>
                    {recycleBinCount}
                  </span>
                )}
              </button>
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setWsPanelOpen((v) => !v)}
                  className={`h-7 flex items-center border rounded-full text-[11px] font-bold transition cursor-pointer group ${
                    wsPrefs.buttonDisplayMode === 'icon_only' ? 'px-2' : 'px-2 gap-1'
                  } ${
                    wsPanelOpen
                      ? 'bg-[#000000] text-white border-[#000000]'
                      : 'bg-white text-[#1a1c1b] border-border-main hover:border-[#000000]'
                  }`}
                  title="工作台显示设置（快捷与悬浮按钮显示模式 / 内容宽度 / 订单列数 / 毛利红线 / 客食端预览管控）"
                >
                  <Settings2 className={`w-3.5 h-3.5 shrink-0 transition duration-slow ${wsPanelOpen ? 'rotate-90 text-emerald-400' : 'group-hover:rotate-90 group-hover:text-emerald-600'}`} />
                  <span
                    className={`transition duration-normal overflow-hidden whitespace-nowrap ${
                      wsPrefs.buttonDisplayMode === 'icon_only'
                        ? 'max-w-0 opacity-0 group-hover:max-w-[80px] group-hover:opacity-100 group-hover:ml-1'
                        : 'hidden sm:inline'
                    }`}
                  >
                    显示设置
                  </span>
                </button>
                <WorkspaceDisplaySettingsPanel
                  open={wsPanelOpen}
                  onClose={() => setWsPanelOpen(false)}
                  prefs={wsPrefs}
                  onChange={updateWsPrefs}
                  syncState={wsSyncState}
                  showToast={showToast}
                  allTabs={allTabsConfig}
                />
              </div>
              <button
                type="button"
                onClick={toggleFullWidthWorkspace}
                className={`hidden xl:flex h-7 bg-white hover:bg-[#f8f8f7] text-text-secondary hover:text-text-prominent rounded-full transition cursor-pointer items-center border border-border-main hover:border-border-main shrink-0 text-xs font-medium group ${
                  wsPrefs.buttonDisplayMode === 'icon_only' ? 'px-2' : 'px-2 gap-1'
                }`}
                title={wsPrefs.contentWidth === 'wide' ? '切换为标准居中工作台（宽度三档可在显示设置调节）' : '切换为全宽铺满工作台 (100% Fluid)'}
              >
                {wsPrefs.contentWidth === 'wide' ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 text-text-muted shrink-0 group-hover:scale-110 group-hover:text-neutral-900 transition duration-normal" />
                    <span
                      className={`text-[11px] transition duration-normal overflow-hidden whitespace-nowrap ${
                        wsPrefs.buttonDisplayMode === 'icon_only'
                          ? 'max-w-0 opacity-0 group-hover:max-w-[60px] group-hover:opacity-100 group-hover:ml-1'
                          : 'hidden 2xl:inline'
                      }`}
                    >
                      居中
                    </span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-text-muted shrink-0 group-hover:scale-110 group-hover:text-neutral-900 transition duration-normal" />
                    <span
                      className={`text-[11px] transition duration-normal overflow-hidden whitespace-nowrap ${
                        wsPrefs.buttonDisplayMode === 'icon_only'
                          ? 'max-w-0 opacity-0 group-hover:max-w-[60px] group-hover:opacity-100 group-hover:ml-1'
                          : 'hidden 2xl:inline'
                      }`}
                    >
                      全宽
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
          <RecycleBinModal
            open={isRecycleBinOpen}
            onClose={() => setIsRecycleBinOpen(false)}
            showToast={showToast}
          />

          {/* 3. Main Dashboard Workspace Content */}
          <main
            ref={mainScrollRef as any}
            onScroll={() => {
              if (mainScrollRef.current) {
                tabScrollPositionsRef.current[activeTab] = mainScrollRef.current.scrollTop;
              }
            }}
            style={{
              maxWidth:
                wsPrefs.contentWidth === 'wide' || (wsPrefs.contentWidthPercent && wsPrefs.contentWidthPercent >= 100)
                  ? 'none'
                  : wsPrefs.contentWidthPercent
                  ? `${wsPrefs.contentWidthPercent}%`
                  : undefined,
              paddingLeft: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${wsPrefs.windowSafeMargin}px` : undefined,
              paddingRight: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${wsPrefs.windowSafeMargin}px` : undefined,
              paddingTop: (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${wsPrefs.windowSafeMargin}px` : undefined
            }}
            className={`merchant-workspace-readable font-['Space_Grotesk',sans-serif] flex-1 overflow-y-auto w-full mx-auto transition duration-fast p-2 sm:p-4 lg:p-5 ${
              wsPrefs.contentWidthPercent && wsPrefs.contentWidthPercent >= 100
                ? 'max-w-none'
                : wsPrefs.contentWidthPercent
                ? 'mx-auto'
                : contentWidthClass(wsPrefs.contentWidth)
            } pb-3 md:pb-8 custom-scrollbar`}
          >
          <div className="w-full">
        {(() => {
          const accessCheck = canAccessMerchantTab(activeTab, merchantSession);
          if (!accessCheck.allowed) {
            return (
              <PermissionDeniedGuard
                requirement={accessCheck.requirement}
                merchantSession={merchantSession}
                onBackToAllowedTab={() => setActiveTab('orders')}
                onOpenShiftHandover={() => setIsShiftHandoverOpen(true)}
                onOverrideGranted={() => setForceRbacTick((t) => t + 1)}
                showToast={showToast}
              />
            );
          }
          return (
            <>
        {activeTab === 'data_fallback' && (
          <MerchantDataFallbackCenter
            showToast={showToast}
            onNavigateToModule={(mod) => {
              const m = mod as string;
              if (m === 'tables') setActiveTab('tables');
              else if (m === 'orders') setActiveTab('orders');
              else if (m === 'kds') setActiveTab('kds');
              else if (m === 'calling_queue') setActiveTab('tables'); // 【归一批次一】calling 页下线，等位排队归台位矩阵
              else if (m === 'dishes') setActiveTab('menu');
              else if (m === 'shifts') setActiveTab('shifts');
              else if (m === 'members') setActiveTab('members');
              else if (m === 'fallback') setActiveTab('data_fallback');
            }}
          />
        )}

        {activeTab === 'tables' && (
          <>
            <div className="space-y-3">
              <MerchantTablesV2
                tables={scopedTables}
                orders={scopedOrders}
                menuItems={dishes}
                onOpenTable={handleOpenTable}
                onCheckoutTable={handleCheckoutTable}
                onTransferTable={handleTransferTable}
                onReleaseTable={handleReleaseTable}
                onUpdateTable={handleUpdateTable}
                onSyncOrderItems={onSyncOrderItems}
                onVoidTableOrder={handleVoidTableOrder}
                showToast={showToast}
              />
            </div>
            {/* T3：桌台会话监测台（L1/L2/L3 三层下钻 + 商家兜底队列） */}
            <MerchantTableSessionMonitor
              showToast={showToast}
              onOpenVersionTracking={() => setActiveTab('version_tracking')}
            />
            {/* T3：桌码管理（轮换/启停/打印） */}
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setIsQrManageOpen(true)}
                className="h-9 px-4 rounded-console bg-dark-container hover:bg-neutral-800 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-accent-orange" />
                <span>桌码与二维码管理</span>
              </button>
            </div>
            <MerchantQrManageModal
              open={isQrManageOpen}
              onClose={() => setIsQrManageOpen(false)}
              showToast={showToast}
            />
          </>
        )}

        {activeTab === 'orders' && (
          <MerchantOperationsConsoleReplica
            orders={scopedOrders}
            tables={scopedTables}
            selectedTruckId={selectedTruckId}
            onSelectTruckId={(tid) => handleSelectTruck(tid)}
            showToast={showToast}
            hostBridge={{
              onAdvanceOrderStatus,
              onRejectOrder,
              onDeleteOrder,
              onAuditRefund,
              onToggleNonRefundable,
              onSyncOrderItems,
              onToggleDishSoldOut: handleSetDishSoldOut,
            }}
            dishes={dishes.map((d) => ({
              id: d.id,
              name: d.name,
              category: d.category,
              price: d.price,
              available: d.available,
              stock: (d as { stock?: number }).stock,
            }))}
            hubDomains={{
              queue: hubQueue,
              setQueue: setHubQueue,
              lockers: hubLockers,
              setLockers: setHubLockers,
              alerts: hubAlerts,
              setAlerts: setHubAlerts,
              auditLogs: hubAuditLogs,
              setAuditLogs: setHubAuditLogs,
            }}
          />
        )}

        {activeTab === 'staff_center' && <MerchantStaffCenter showToast={showToast} />}

        {activeTab === 'contingency' && (
          <MerchantContingencyHub
            orders={scopedOrders}
            onAdvanceOrderStatus={onAdvanceOrderStatus}
            onAuditRefund={onAuditRefund}
            showToast={showToast}
          />
        )}

        {activeTab === 'kds' && (
          kdsVersion === 'v2' ? (
            <MerchantKDSV2
              tickets={tickets}
              onFinishTicket={handleFinishTicket}
              onDeleteTicket={handleDeleteTicket}
              onToggleItemComplete={handleToggleItemComplete}
              onBatchFinishDish={handleBatchFinishDish}
              showToast={showToast}
              onSwitchToV1={() => {
                setKdsVersion('v1');
                safeSetStorage('obsidian_kds_version', 'v1');
                showToast('已切换至原版 KDS 看板');
              }}
            />
          ) : (
            <div className="relative">
              <div className="absolute top-2 right-4 z-20">
                <button
                  type="button"
                  onClick={() => {
                    setKdsVersion('v2');
                    safeSetStorage('obsidian_kds_version', 'v2');
                    showToast('已切换至 V2 专属后厨出餐看板');
                  }}
                  className="h-7 px-2.5 rounded-full bg-white hover:bg-neutral-50 text-[#006494] border border-[#006494]/40 text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#006494]" />
                  <span>体验 V2 专属后厨副本</span>
                </button>
              </div>
              <MerchantKDS
                tickets={tickets}
                onFinishTicket={handleFinishTicket}
                onDeleteTicket={handleDeleteTicket}
                onToggleItemComplete={handleToggleItemComplete}
                onBatchFinishDish={handleBatchFinishDish}
                showToast={showToast}
              />
            </div>
          )
        )}

        {/* 【2026-11-19 归一批次一】calling 僵尸占位页已下线（原叫号中枢 2026-10-14 移除） */}

        {/* printing_v2：不得在此再挂 InterfaceMatrixPanel —— PrintClusterV2 内部的
            source/App.tsx 已挂载同一面板（带本页设备状态与绑定回调的正主挂载点），
            再挂一次会上下渲染两遍一模一样的矩阵。
            2026-09-28 会话-02 实测踩坑后摘除冗余挂载，功能层保留于 App 内部。 */}
        {activeTab === 'printing_v2' && <PrintClusterV2 />}

        {activeTab === 'held' && (
          <MerchantHeldOrders
            heldOrders={heldOrders}
            onResumeCheckout={handleResumeCheckout}
            onSendReminder={handleSendReminder}
            onConvertToTakeaway={handleConvertToTakeaway}
            onVoidOrder={handleVoidOrder}
            showToast={showToast}
          />
        )}

        {activeTab === 'materials' && (
          <MaterialSkuHub
            showToast={showToast}
            merchantSession={merchantSession}
          />
        )}

        {activeTab === 'inventory_close' && (
          <InventoryView
            showToast={showToast}
          />
        )}

        {activeTab === 'loss' && (
          <MerchantLossHub
            showToast={showToast}
          />
        )}

        {activeTab === 'inventory' && (
          <MerchantInventory
            showToast={showToast}
            dishes={dishes}
          />
        )}

        {activeTab === 'sop' && (
          <MerchantCraftSOP
            showToast={showToast}
          />
        )}

        {activeTab === 'shifts' && (
          <MerchantShiftRefund
            showToast={showToast}
            orders={localOrders}
            onAuditRefund={onAuditRefund}
            onOpenRefundCenter={() => setActiveTab('contingency')}
          />
        )}

        {/* 【2026-11-19 归一批次一】staff 页已下线（mock 数据源，与 staff_center 同域重复） */}

        {activeTab === 'cloud_sync' && (
          <MerchantCloudSyncView
            showToast={showToast}
          />
        )}

        {activeTab === 'version_tracking' && (
          <MerchantVersionTrackingView
            showToast={showToast}
          />
        )}

        {/* 【2026-11-19 归一批次一】sentinel 独立页已下线（仿真态势演示；仪表盘组件保留，后续降级为系统状态内嵌卡片） */}

        {activeTab === 'audit' && (
          <MerchantAuditLog
            showToast={showToast}
          />
        )}

        {activeTab === 'marketing' && (
          <MerchantMarketingHub
            showToast={showToast}
          />
        )}

        {activeTab === 'category_brands' && (
          <MerchantCategoryBrandSettings
            showToast={showToast}
          />
        )}

        {activeTab === 'members' && (
          <MerchantMemberCRM
            showToast={showToast}
          />
        )}

        {activeTab === 'gps' && (
          <MerchantStallGPS
            truck={truck}
            onUpdateLocation={handleUpdateGPS}
            showToast={showToast}
          />
        )}

        {activeTab === 'user_data_mgmt' && (
          <MerchantUserDataCenter
            showToast={showToast}
          />
        )}

        {activeTab === 'menu' && (
          <MerchantMenuChannel
            dishes={dishes}
            onToggleAvailability={handleToggleAvailability}
            onAddNewDish={handleAddNewDish}
            onUpdateDish={handleUpdateDish}
            onBulkUpdateDishes={onUpdateDishes}
            onRematchAllImages={handleRematchAllImages}
            showToast={showToast}
          />
        )}

        {activeTab === 'scanner' && (
          <MerchantScannerConsole
            dishes={dishes}
            orders={localOrders}
            tables={tables}
            onDishScanned={(scannedDish) => {
              showToast(`[扫码枪] 识别菜品: ${scannedDish.name} (¥${scannedDish.price.toFixed(2)})`);
            }}
            showToast={showToast}
          />
        )}

        {activeTab === 'payment_channels' && (
          <MerchantPaymentChannels
            showToast={showToast}
            truckName={activeTruckConfig?.truckName}
          />
        )}

        {activeTab === 'analytics' && (
          <MerchantAnalytics
            orders={scopedOrders}
            dishes={dishes}
            showToast={showToast}
            onOpenMasterControl={() => {
              // 【2026-11-19 归一批次三】master_control tab 已并入运营总控「漏斗与容灾」子页签
              setOperationsInitialView('funnel');
              setActiveTab('operations_deck');
            }}
          />
        )}

        {activeTab === 'operations_deck' && (
          <OperationsControlHub
            orders={scopedOrders}
            tables={tables}
            dishes={dishes}
            selectedTruckId={selectedTruckId}
            onSelectTruckId={(tid) => handleSelectTruck(tid)}
            onDataRestored={() => {
              showToast('数据已从快照恢复！全系统状态重新校准。');
            }}
            showToast={showToast}
            initialView={operationsInitialView}
          />
        )}

        {activeTab === 'precision_console' && (
          <MerchantPrecisionConsoleV2
            selectedTruckId={selectedTruckId}
            onStationSelect={(stNum) => setSelectedTruckId(`truck-0${stNum}`)}
          />
        )}
      </>
          );
        })()}
          </div>
          </main>

          {/* 4. Desktop Workstation Bottom Status Bar (Hidden on Mobile)
              2026-10-15：订单中心「副本控制台」激活时一并隐藏——该 28px 状态条会把
              主滚动容器挤短（实测底边 872 vs 视口 900），使嵌入中枢的底导航下方
              出现无法覆盖的暴露带（sticky 钉线不能越出滚动容器）；副本控制台要求
              铺满主内容区，故此条让位。 */}
          <footer className={`h-7 shrink-0 bg-card-bg border-t border-border-main px-3 lg:px-4 items-center justify-between text-[11px] text-text-secondary font-medium z-10 select-none ${
            activeTab === 'orders' ? 'hidden' : 'hidden md:flex'
          }`}>
            {/* Left: System Readiness & Connectivity */}
            <div className="flex items-center gap-2 lg:gap-3 min-w-0">
              <div className="flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>POS 实时联机</span>
              </div>
              <span className="text-[#d3d1cb]">|</span>
              <div className="flex items-center gap-1 text-text-muted shrink-0">
                <Truck className="w-3 h-3 text-[#2b593f]" />
                <span className="truncate">{getUnifiedTruckName(selectedTruckId, 'standard')}</span>
                <span className={`text-[9.5px] px-1 py-0.1 rounded font-mono ${
                  businessStatus.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {businessStatus.isOpen ? '营业中' : '已打烊'}
                </span>
              </div>
              <span className="text-[#d3d1cb] hidden lg:inline">|</span>
              <div className="hidden lg:flex items-center gap-1 text-text-muted shrink-0">
                <Cloud className="w-3 h-3 text-sky-600" />
                <span>腾讯云 CloudBase 已就绪</span>
              </div>
              <span className="text-[#d3d1cb] hidden xl:inline">|</span>
              <div className="hidden xl:flex items-center gap-1 text-text-muted shrink-0">
                <Barcode className="w-3 h-3 text-emerald-600" />
                <span>扫码枪即插即用</span>
              </div>
            </div>

            {/* Center / Right: Module hint & Operator & Live Clock */}
            <div className="flex items-center gap-2 lg:gap-3 shrink-0">
              <span className="hidden xl:inline text-text-muted font-mono text-[10.5px]">
                快捷键: Alt+1~4 切换模块组 | Ctrl+Shift+D 调试中枢
              </span>
              <span className="text-[#d3d1cb] hidden xl:inline">|</span>
              <div className="flex items-center gap-1 text-text-prominent">
                <Smartphone className="w-3 h-3 text-[#2b593f]" />
                <span>{merchantSession?.name || '张伟 (店长)'}</span>
              </div>
              <span className="text-[#d3d1cb]">|</span>
              <div className="flex items-center gap-1 font-mono text-text-muted font-bold">
                <Clock className="w-3 h-3 text-text-secondary" />
                <span ref={clockRef}>{new Date().toLocaleTimeString('zh-CN', { hour12: false })}</span>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Omni Aggregated Chat Hub Modal */}
      {isOmniChatHubOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-console max-w-5xl w-full h-[88vh] border border-[#e9e9e7] shadow-2xl overflow-hidden flex flex-col">
            <OmniAggregatedChatHub
              orders={localOrders}
              viewerRole="merchant"
              onAdvanceOrderStatus={onAdvanceOrderStatus}
              onRejectOrder={onRejectOrder}
              onAuditRefund={onAuditRefund}
              showToast={showToast}
              onClose={() => setIsOmniChatHubOpen(false)}
              isModalMode={true}
            />
          </div>
        </div>
      )}

      {/* Global Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-16 right-5 z-50 bg-dark-container text-white px-4 py-2.5 rounded-console shadow-lg text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-fast border border-white/10">
          <Sparkles className="w-4 h-4 text-[#fde047]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Cloudbase Sync Modal */}
      <CloudbaseStatusModal
        isOpen={isCloudbaseModalOpen}
        onClose={() => setIsCloudbaseModalOpen(false)}
        dishes={dishes}
        orders={localOrders}
        onDishesUpdated={(updatedDishes) => {
          if (onUpdateDishes) {
            onUpdateDishes(updatedDishes);
          }
        }}
        isConnected={true}
      />

      {/* Order History Messages Form Modal */}
      <OrderHistoryMessagesModal
        isOpen={isMessageFormModalOpen}
        onClose={() => setIsMessageFormModalOpen(false)}
        orders={localOrders}
        dishes={dishes}
        viewerRole="merchant"
        onAdvanceOrderStatus={onAdvanceOrderStatus}
        onRejectOrder={onRejectOrder}
        onAuditRefund={onAuditRefund}
        showToast={showToast}
      />

      {/* Bluetooth Speaker Link & Binding System Modal */}
      <BluetoothSpeakerModal
        isOpen={isBluetoothModalOpen}
        onClose={() => setIsBluetoothModalOpen(false)}
        showToast={showToast}
      />

      {/* Business Status Master Toggle & Setting Modal */}
      <BusinessStatusModal
        isOpen={isBusinessStatusModalOpen}
        onClose={() => setIsBusinessStatusModalOpen(false)}
        truckId={selectedTruckId}
        truckName={getUnifiedTruckName(selectedTruckId, 'standard')}
        allTrucks={merchantTruckConfigs}
        onStatusChanged={(newStatus) => {
          setBusinessStatusState(newStatus);
        }}
      />

      {/* Merchant Hardware & Multi-Terminal Hub Modal */}
      <MerchantHardwareHubModal
        isOpen={isHardwareHubOpen}
        onClose={() => setIsHardwareHubOpen(false)}
        activeBtDevice={activeBtDevice}
        btConfig={btConfig}
        onOpenBluetoothModal={() => setIsBluetoothModalOpen(true)}
        onOpenScanner={() => {
          setActiveTab('scanner');
          showToast('已切换至扫码枪');
        }}
        onOpenMessageForm={() => setIsMessageFormModalOpen(true)}
        onOpenCloudbaseModal={() => setIsCloudbaseModalOpen(true)}
        onOpenQuickCall={() => setIsQuickCallModalOpen(true)}
        onSwitchToRider={() => onSwitchRole('rider')}
        merchantSession={merchantSession}
        onOpenPhoneAuth={onOpenPhoneAuth}
        onLogoutMerchant={onLogoutMerchant}
        showToast={showToast}
        maskPhoneNumber={maskPhoneNumber}
      />

      {/* Franchise HQ & Multi-Tenant Governance Modal */}
      <FranchiseHQModal
        isOpen={isFranchiseHQModalOpen}
        onClose={() => setIsFranchiseHQModalOpen(false)}
        dishes={dishes}
        showToast={showToast}
        onSelectTruck={handleSelectTruck}
      />

      {/* 方案 C：全局顶部常驻即时喊号浮窗 (全域呼叫广播中枢) */}
      <GlobalQuickCallModal
        isOpen={isQuickCallModalOpen}
        onClose={() => setIsQuickCallModalOpen(false)}
        orders={scopedOrders}
        showToast={showToast}
      />

      {/* 员工在岗交接班与即时岗位权限换乘弹窗 */}
      <StaffShiftHandoverModal
        isOpen={isShiftHandoverOpen}
        onClose={() => setIsShiftHandoverOpen(false)}
        currentSession={merchantSession || null}
        onHandoverSuccess={() => {
          setForceRbacTick((t) => t + 1);
        }}
        showToast={showToast}
      />

      {/* 机电指令中枢 (Command+K 全局指令台) */}
      <GlobalTacticalCommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigateTab={(tabId) => {
          setActiveTab(tabId as MerchantTab);
          setIsCommandPaletteOpen(false);
        }}
        showToast={showToast}
      />
    </div>
  );
};
