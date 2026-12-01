import React, { useState, useMemo, useRef, useEffect, useCallback, useSyncExternalStore, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Header } from './components/Header';
import { LandingPage } from './components/customer/home/LandingPage';
import { CustomerBottomNav } from './components/customer/home/CustomerBottomNav';
import { TruckBanner } from './components/TruckBanner';
import { DishCard } from './components/DishCard';
import { DishListRow } from './components/DishListRow';
import { DishDetailModal } from './components/DishDetailModal';
import { DishSpecSheet } from './components/customer/DishSpecSheet';
import { DishSpecSheetV2 } from './components/customer/dishSpecSheetV2';
import { DishQrCodeModal } from './components/common/DishQrCodeModal';
import { DeliveryCategorySidebar } from './components/DeliveryCategorySidebar';
import { LinkedCategoryFloatingBar } from './components/LinkedCategoryFloatingBar';
import { CartDrawer } from './components/CartDrawer';
import { CartPageView } from './components/CartPageView';
import { computeOrderTotals, computeDeliveryFee } from './utils/orderTotals';
// 2026-11-12 下单落库改读商家配送配置（免配门槛/基础配送费），不再写死 80/5。
import { getDeliverySettings } from './utils/deliverySettings';
// 2026-11-10 性能手术：下列非首屏页面/弹窗改为 React.lazy，按需拉取（写法同 L198–248 先例）。
const CheckoutPageView = lazy(() => import('./components/CheckoutPageView').then((m) => ({ default: m.CheckoutPageView })));
const OrderTrackingView = lazy(() => import('./components/OrderTrackingView').then((m) => ({ default: m.OrderTrackingView })));
import { VIPPerkModal } from './components/VIPPerkModal';
import { WelcomeCouponModal, shouldShowWelcome } from './components/customer/WelcomeCouponModal';
const AddressSelectorModal = lazy(() => import('./components/AddressSelectorModal').then((m) => ({ default: m.AddressSelectorModal })));
import { BottomNavBar, NavTabType } from './components/BottomNavBar';
import { FilterModal } from './components/FilterModal';
import { BatchActionBar } from './components/BatchActionBar';
import { DiningMode } from './components/DiningModeSelector';
import { DynamicTableMorphWidget } from './components/table/DynamicTableMorphWidget';
import { CompanionDishInteraction } from './components/table/CompanionDishBadge';
import { getMemberAvatar } from './utils/tableAvatarHelper';
import { UserRole } from './components/RoleSwitcherDropdown';
const OrdersPageView = lazy(() => import('./components/OrdersPageView').then((m) => ({ default: m.OrdersPageView })));
const ProfilePageView = lazy(() => import('./components/ProfilePageView').then((m) => ({ default: m.ProfilePageView })));
// 【2026-11-21】旧券包页已被新版「礼券中心 · 我的优惠券包」替换，保留文件但不再挂载
// const UserCouponsPageView = lazy(...)
const CouponsCenterView = lazy(() => import('./components/CouponsCenterView').then((m) => ({ default: m.CouponsCenterView })));
const CouponWalletPanel = lazy(() => import('./components/CouponWalletPanel').then((m) => ({ default: m.CouponWalletPanel })));
// 三大角色端视图改为**动态导入**（声明见文件下方「角色端视图按需加载」区块）：
// 它们受 mountedRoles 保活门控，只有角色首次激活时才真正挂载，
// 因此不会进入首屏包，而是在角色切换时按需拉取。
// ⛔ 分辨率锁定：客食端电脑端手机壳视口（iPhone 15 Pro Max 430×932）——尺寸常量禁止修改，见 src/constants/deviceViewport.ts
import { CustomerPhoneFrame } from './components/customer/CustomerPhoneFrame';
// 性能手术：切断首屏静态依赖，改按需加载（聊天相关视图见文件下方 React.lazy 声明，仅在用户进入对应页签时拉取）
const CloudbaseStatusModal = lazy(() => import('./components/CloudbaseStatusModal').then((m) => ({ default: m.CloudbaseStatusModal })));
import { INITIAL_TRUCK_INFO } from './data/mockData';
import { useMobileSwipeNav } from './hooks/useMobileSwipeNav';
import { SwipeGestureIndicator } from './components/SwipeGestureIndicator';
import { CategoryStickyHeaderBar } from './components/CategoryStickyHeaderBar';
// ---- 客食端预览（v3 根层分栏）----
import { CustomerPreviewColumn } from './components/preview/CustomerPreviewColumn';
import { subscribeWorkspacePrefs, getWorkspacePrefsSnapshot, mergeLocalPrefs, fetchPrefsFromCloud, PreviewRoleId } from './utils/workspacePreferences';
import { DESKTOP_MEDIA_QUERY } from './constants/deviceViewport';
import { IS_EMBED_CUSTOMER, IS_READONLY_EMBED, IS_MIRROR_EMBED, installCctvInjectionBridge, connectAssistRelayForMe, setAssistReceiverEnabled } from './utils/embedMode';
import { setOpsSide } from './utils/opsLogger';
import { installMirrorSyncRelayReceiver, shouldInstallMirrorRelay } from './utils/mirrorBridge';

/** 性能档位：?perf=low（CCTV 镜像实例）——关闭装饰性无限动画，减轻同机双实例的合成负担 */
const IS_PERF_LOW = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('perf') === 'low';

/**
 * 菜品规格选择界面替换开关（2026-11-28）
 * true  = 使用新设计稿界面
 * false = 回滚到原 DishDetailModal（完整购物车/规格链路）
 */
const USE_NEW_DISH_SPEC_SHEET = true;

/**
 * 菜品规格详情 V2 开关（2026-11-28）——AI Studio 全新原生 React 实现。
 * true  = 使用 V2 原生组件（全区块 1:1 新设计 + 真实业务数据）
 * false = 回落到 V1 注入方案（dishSpecSheet/ 三件套）
 * 两级回滚：本开关置 false 回 V1；USE_NEW_DISH_SPEC_SHEET 也置 false 回老 DishDetailModal。
 */
const USE_NATIVE_DISH_SPEC_SHEET = true;

/** 角色持久化（embed 预览会话内不写 storage，避免污染宿主账号） */
function persistUserRole(role: UserRole) {
  if (IS_READONLY_EMBED) return;
  safeSetStorage('obsidian_user_role', role);
}
import { CATEGORY_TAXONOMY, getCategoryTaxonomy } from './data/categoryTaxonomy';
import { DISH_CATEGORY_EVENT } from './data/dishCategories';
import { INITIAL_USER_PROFILE } from './data/mockUser';
import {
  DOMAIN_CLOUD_ENABLED,
  pullDishes,
  pushDishes,
  pullUserCoupons,
  diffChanged,
  commitSnapshot,
  pushTruckOrder,
  pullTruckOrders,
  mergeTruckOrderLists
} from './utils/domainCloudSync';
import { generateUniquePickupCode, verifyPickupCode, dispatchPickupVerifiedEvent, getPickupShelfCode } from './utils/pickupCodeEngine';
import { saveUserCouponRecords, markUserCouponCloudBaseline, settleUserCouponCloudBaseline, getUserCouponRecords, USER_COUPONS_KEY } from './utils/couponEngine';
import { CategoryType, DishItem, Order, ViewMode, CartItem, TruckInfo, UserProfile, DishVariant, TableDishItem } from './types';
import { PaymentVoucher } from './types/payment';
import { FilterOptions, INITIAL_FILTER_OPTIONS } from './types/filter';
import { UtensilsCrossed, RefreshCw, FilterX, CheckSquare, Square, Smartphone } from 'lucide-react';
import { FlyingCartProvider } from './utils/FlyingCartContext';
import { ToastProvider, useToast, ToastSurface } from './components/ui/ToastContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { DishSkeletonGrid } from './components/ui/DishSkeletonGrid';
import { safeGetStorage, safeSetStorage } from './utils/safeStorage';
// 免登录令牌时效检查：令牌失效 → 清除会员登录态（见 MainAppContent 挂载 effect）
import { validateDeviceToken } from './utils/smsService';
import { DEVICE_TOKEN_KEY } from './components/user/UserAuthModal';
import { getTruckBusinessStatus, mergeRemoteBusinessStatus, getActiveTruckId } from './utils/businessStatusEngine';
import { applyAvailabilityOverrides, setAvailabilityOverride, isDishAvailableInChannel, mergeRemoteOverrides, reconcileAvailabilityToCloud, flushPendingAvailabilityPatches } from './utils/dishAvailability';
import { reportDishPersistFailure } from './utils/storageBudget';
import { startRealtime, subscribeDomainChange, publishDomainChange, isRealtimeConnected, getRealtimeDiag } from './utils/realtimeSync';
import { mergeRemoteOrders, mergeRemoteTables, mergeRemoteTickets, mergeRemoteSoldOutMap, mergeRemoteDishes, mergeRemoteTruckConfigs, applyGenericDomainPayload } from './utils/realtimeMerge';
import { applyDishFieldOverrides } from './utils/dishFieldOverrides';
import { resolveCouponByCode, markCouponUsed, claimCouponByCode, getAvailableUserCoupons } from './utils/couponEngine';
import { getTruckInfo, saveTruckInfo } from './utils/truckInfo';
import { isOrderMatch, normalizeOrderKey, getCanonicalOrderNo } from './utils/orderNormalizer';
import { getCurrentBoundTable, setCurrentBoundTable, bindOrderToMerchantTable } from './utils/tableStorage';
import { pullLatestTableCart, pushTableCart, hashCart, avatarForId, mergeCartItems, getTableCartSyncDiagnostics, recordLocalDeletions, recordRemoteTombstones, clearTombstones } from './utils/tableCartSync';
import { startPushListener, getTablePushDiagnostics } from './utils/tablePushCloud';
import { settleDineInTable } from './utils/tableSettle';
import { watchTableSession, stopTableWatch } from './utils/tableRealtime';
import { getCachedIdentity, adoptServerDeviceUuid } from './utils/identityBinding';
import { ensureDeviceIdentity, collectCoarseFingerprint } from './utils/deviceIdentity';
import { getCloudSession } from './utils/cloudAuth';
import { sendOrderChatMessage, getUnreadCountForRole, subscribeOrderChat } from './utils/chatHub';
import { rematchAllDishImages } from './utils/dishImageMatcher';
import { safeVibrate } from './utils/haptics';
import { merchantBackupEngine } from './utils/merchantBackupEngine';
import { performAutoLogin } from './utils/autoAuthEngine';
import type { AuthGateRole } from './components/auth/AuthGateView';
/**
 * 【2026-11-21 入口隔离】商户/骑手登录门只在需要核验身份时出现，客食端首屏不该带它。
 * 原静态 import 把 AuthGateView（66KB 源码）整块拖进首屏闭包。
 */
const AuthGateView = lazy(() =>
  import('./components/auth/AuthGateView').then((m) => ({ default: m.AuthGateView }))
);
import { syncCascadeIdentityFromSession } from './utils/cascadeMeshEngine';
import { PlatformAuthModal } from './components/auth/PlatformAuthModal';
import { isPlatformAuthorized } from './utils/platformAuthEngine';
import { automatedSentinel, SentinelSystemState } from './utils/automatedSentinelEngine';
import { initGovernance } from './utils/versionPointerEngine';
import { initRealtimeTransport } from './utils/realtimeBootstrap';
import { reactiveSyncBus } from './utils/reactiveSyncBus';
import { installProbeHooks } from './utils/probeHooks';
// 【2026-11-18 多店】门店×菜品隔离/联动/库存：顾客端菜单唯一解析入口
import { loadDishStoreContext, resolveDishesForStore, deductDishStock, invalidateDishStoreCache, type ResolvedDish } from './utils/dishStoreEngine';

// 白盒探针钩子（2026-10-10）：仅 ?probe=1 时挂 window.__probeAPI（11 个模块函数），
// 供外部 CDP 驱动器做 P0-P9 双机回归；正常页面零挂载零暴露。
installProbeHooks();
import { useTableSessionUi } from './components/table/useTableSessionUi';
import { TableScanLanding } from './components/table/TableScanLanding';
import { TableLinkAlertDialog } from './components/table/TableLinkAlertDialog';
import { TableMembersPanel } from './components/table/TableMembersPanel';
const TableBindModal = lazy(() => import('./components/table/TableBindModal').then((m) => ({ default: m.TableBindModal })));
import {
  isMerchantLoggedIn,
  isRiderLoggedIn,
  getMerchantSession,
  getRiderSession,
  logoutMerchant,
  logoutRider,
  MerchantSession,
  RiderSession,
  EVENT_MERCHANT_AUTH_CHANGED,
  EVENT_RIDER_AUTH_CHANGED
} from './utils/staffAndRiderAuthEngine';
import { playCategoryLinkSound, playCategorySnapSound } from './utils/hapticAudio';
import { 
  ensureCloudbaseAuth, 
  fetchDishesFromCloud, 
  fetchOrdersFromCloud, 
  fetchUserProfileFromCloudFunction,
  fetchTruckLocationsFromCloud,
  fetchTruckInfoFromCloud,
  pushTruckLocationToCloud,
  pushTruckInfoToCloud,
  watchTruckLocations,
  createCloudOrder, 
  updateCloudOrderStatus, 
  watchCloudOrders,
  notifyOrdersChanged,
  syncSingleModuleToCloud,
  TCB_ENV_ID 
} from './utils/cloudbase';
import { subscribeLiveUserProfile, fetchLiveUserProfileFromCloud } from './utils/cloudUserSync';
import { syncEngine } from './utils/syncEngine';
import { globalScannerEngine, ensureDishBarcodes, playScannerBeep } from './utils/barcodeScannerEngine';
import { parseQrScanResult, QrActionPayload } from './utils/qrCodeEngine';
import { globalFranchiseEngine } from './utils/franchiseTenantEngine';
import { globalFranchiseSplitEngine } from './utils/franchiseSplitPayEngine';
import { INITIAL_TABLES } from './data/posMockData';
import {
  CategoryBrandModalConfig,
  getCategoryBrandConfigs,
  subscribeCategoryBrandConfigs,
  shouldShowCategoryBrandModal,
  recordCategoryBrandModalSeen,
  resetSingleCategorySeenRecord
} from './utils/categoryBrandSettings';
import { SandboxStorageGuard } from './utils/sandbox/SandboxManager';
// 性能手术：打印调度引擎移出首屏，按需加载（仅下单支付回调触发，平时不进首屏闭包）
let _dispatchAutoPrintForPaidOrder:
  | typeof import('./utils/autoPrintDispatcherEngine')['dispatchAutoPrintForPaidOrder']
  | null = null;
// 性能手术：切断首屏静态依赖，PrintChainControlFab 已独立成文件，不再静态拖入重型 PrintChainControlModal
// 【2026-11-09 体积优化】改为按需加载：该组件是商家端浮窗，顾客端首屏不需要。
// 原静态 import 会把整条 merchant 依赖链（实测 15 个 chunk / ~100KB gzip）拖进首屏。
const PrintChainControlFab = lazy(() =>
  import('./components/merchant/PrintChainControlFab').then((m) => ({ default: m.PrintChainControlFab }))
);
import { getSyncClientId } from './utils/syncEngine';
import { logHere } from './utils/opsLogger';
import { initUiZoom, mountZoomControl } from './utils/uiZoom';
import { registerAssistEndpoint } from './utils/embedMode';
import { getTableSessionUiSnapshot } from './components/table/useTableSessionUi';
import { userJourneyTracker } from './utils/userJourneyTracker';
import { 
  parseCurrentRoute, 
  syncRouteToBrowser, 
  initRouterPatch, 
  AppRouteLocation 
} from './utils/routerPatch';
import { CategoryBrandModal } from './components/CategoryBrandModal';
import { DeliveryRangeModal } from './components/DeliveryRangeModal';
import {
  getActiveTruckConfig,
  getAllTruckConfigs,
  setActiveTruckId,
  evaluateDeliveryRange,
  subscribeTruckConfigs,
  TRUCK_LOCATION_EVENT,
  DeliveryRangeEvaluation
} from './utils/truckLocationEngine';
import { hydrateTruckOverrides } from './utils/truckRegistry';
// 【2026-11-19 门店独立分类】每店侧边栏分类配置引擎（本地 + WB 云 + 跨端广播）
import {
  applyRemoteStoreCategoryConfigs,
  getStoreCategoryKeys,
  getStoreCategoryLabel,
  pullCloudStoreCategoryConfigs,
  STORE_CATEGORY_EVENT,
  type StoreCategoryConfig
} from './utils/storeCategoryEngine';
// 【2026-11-20 优惠券包】标签主题色引擎（商家端自定义红/任意预设色，menu 域跨端实时同步）
import {
  applyRemoteCouponWalletThemes,
  getCouponWalletColor,
  COUPON_WALLET_THEME_EVENT
} from './utils/couponWalletThemeEngine';
import { CouponWalletGuideBubble, COUPON_WALLET_GUIDE_DISMISSED_KEY } from './components/CouponWalletGuideBubble';
import { DevSimulationProvider } from './context/DevSimulationContext';
// 【2026-10-05 配额优化】模拟调试台仅在开发构建挂载（下方渲染处用 IS_DEV_BUILD 门控）：
// 生产包（COS 线上）不再出现仿真引擎入口，防止无人值守页面长期空转烧穿云开发资源点。
// 注意：IS_DEV_BUILD 必须在下方 dev 懒加载组件之前定义（那些 const 会引用它）。
const IS_DEV_BUILD = Boolean((import.meta as any).env?.DEV);
// 性能手术：dev 调试组件生产环境剔除 —— 仅开发构建挂载；生产构建中 IS_DEV_BUILD 恒 false，
// 动态 import 分支被 rollup 摇掉，dev chunk 不进首屏产物（DevSimulationControlCenter 等重型调试台随之剔除）。
const DevFloatingDock = IS_DEV_BUILD
  ? lazy(() => import('./components/dev/DevFloatingDock').then((m) => ({ default: m.DevFloatingDock })))
  : null;
const DevAuthModal = IS_DEV_BUILD
  ? lazy(() => import('./components/dev/DevAuthModal').then((m) => ({ default: m.DevAuthModal })))
  : null;
const DevSimulationControlCenter = IS_DEV_BUILD
  ? lazy(() => import('./components/dev/DevSimulationControlCenter').then((m) => ({ default: m.DevSimulationControlCenter })))
  : null;
import { CascadeAuthProvider, useCascadeAuth } from './context/CascadeAuthContext';
// 性能手术（2026-10-11）：切断首屏静态依赖——RadarConsoleApp（应急调度中枢，重型子树）
// 仅在 ?preview=radar-console 模式使用，改按需加载，整棵 radar-console 移出首屏闭包。
const RadarConsoleApp = lazy(() =>
  import('./components/radar-console/RadarConsoleApp').then((m) => ({ default: m.RadarConsoleApp }))
);

// -------------------------------------------------------------
// 角色端视图按需加载（配合 mountedRoles Keep-Alive 门控）
// -------------------------------------------------------------
//
// 为什么可行：角色视图由 mountedRoles 保活门控 —— 角色**首次激活**时才挂载，
// 之后常驻并用 CSS 显隐，以免来回切换导致滚动位置与视觉标签重置。
// 因此这三个视图天然适合动态导入：首屏只加载食客端，
// 商户端（约 8.4 万行）/ 平台端（约 1.9 万行）/ 骑手端（约 0.9 万行）
// 只在用户真正切换到对应角色时才拉取。

/** 角色端视图加载占位（仅在首次切换到该角色的极短时间内可见） */
const RoleViewFallback = (
  <div className="w-full min-h-screen grid place-items-center">
    <span className="text-sm text-[#8a8a82]">正在加载视图…</span>
  </div>
);

// 【2026-11-19 归一批次一】tab 白名单校验（缓存/深链防已下线 tab 白屏）
import { isValidMerchantTab, MERCHANT_FALLBACK_TAB } from './utils/merchantTabRegistry';

const MerchantSystemView = lazy(() =>
  import('./components/merchant/MerchantSystemView').then((m) => ({ default: m.MerchantSystemView }))
);
const RiderSystemView = lazy(() =>
  import('./components/rider/RiderSystemView').then((m) => ({ default: m.RiderSystemView }))
);
const PlatformSystemView = lazy(() =>
  import('./components/platform/PlatformSystemView').then((m) => ({ default: m.PlatformSystemView }))
);

// 性能手术：切断首屏静态依赖，改按需加载（下列聊天相关视图体量极大，原本被 entry 静态打包进首屏，
// 现改为 React.lazy，仅在用户真正进入「动态」/「消息」/「订单消息」页签时才动态拉取 chunk）
const OrderHistoryMessagesModal = lazy(() =>
  import('./components/chat/OrderHistoryMessagesModal').then((m) => ({ default: m.OrderHistoryMessagesModal }))
);
const TruckSynergyRoomPageView = lazy(() =>
  import('./components/chat/TruckSynergyRoomPageView').then((m) => ({ default: m.TruckSynergyRoomPageView }))
);

export default function App() {
  // 应急调度中枢完整副本（零污染植入，含手机端 + 电脑端双视图）：
  // ?preview=radar-console 时整页渲染副本，不进入宿主任何 Provider / 路由 /
  // 原有组件树 —— 按需挂载、解耦接入，摘除本分支即完全回退。
  // 商家端正式入口：MerchantSystemView「实时经营」分类「应急调度中枢」页签。
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === 'radar-console'
  ) {
    return (
      <Suspense fallback={null}>
        <RadarConsoleApp />
      </Suspense>
    );
  }
  return (
    <ErrorBoundary>
      <DevSimulationProvider>
        <ToastProvider>
          <CascadeAuthProvider>
            <FlyingCartProvider>
              <MainAppContent />
            </FlyingCartProvider>
          </CascadeAuthProvider>
        </ToastProvider>
      </DevSimulationProvider>
    </ErrorBoundary>
  );
}

// Helper to ensure order list has strictly unique ids
function deduplicateOrders(list: Order[]): Order[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const cleanId = (item.id || '').replace(/^#/, '');
    const cleanNo = (item.orderNo || '').replace(/^#/, '');
    const key = cleanId || cleanNo;
    if (!key || seen.has(cleanId) || seen.has(cleanNo)) return false;
    if (cleanId) seen.add(cleanId);
    if (cleanNo) seen.add(cleanNo);
    return true;
  });
}

function MainAppContent() {
  const toast = useToast();

  // Core state
  const [truck, setTruck] = useState<TruckInfo>(() => getTruckInfo());
  const [dishes, setDishes] = useState<DishItem[]>(() => {
    // 【2026-11-20 菜品污染修复】兜底改空数组（与订单修复同构）：无缓存就从空开始等云端，
    // 不再把 INITIAL_DISHES 演示菜单注入 state —— 否则云端拉取失败后演示菜会经差异上行推上云端并被上架。
    const raw = safeGetStorage<DishItem[]>('obsidian_truck_dishes', []);
    return applyAvailabilityOverrides(
      applyDishFieldOverrides(
        ensureDishBarcodes(rematchAllDishImages(Array.isArray(raw) ? raw : [])),
        truck.id
      ),
      truck.id
    );
  });

  // 【2026-11-18 多店】顾客端菜单按当前门店过滤：truckIds 为空/未设置的菜品全店可见。
  // 只作用于顾客端展示数据；商家端 dishes 状态与上行/落库逻辑保持原样。
  // 依赖 truck.id，切换门店后顾客端菜单、分类统计、搜索结果即时重算（购物车不重置）。
  const activeTruckId = truck.id;
  /* 事件回调（subscribeDomainChange 空依赖）闭包捕获的 truck.id 会过时，
     用 ref 始终读当前车，保证沽清覆盖层按车落地。 */
  const activeTruckIdRef = useRef(activeTruckId);
  activeTruckIdRef.current = activeTruckId;
  const visibleDishes = useMemo(() => {
    /* 【2026-11-29 隔离修复】切车后按当前车重套沽清/渠道覆盖：
       dishes state 可能带着旧车的沽清结果（available=false），若直接沿用会让
       旧车沽清「跟随」到新车（实测 truck-01 沽清后切 truck-02 仍下架）。
       applyAvailabilityOverrides 对已应用结果是幂等的，可安全重算。 */
    const scopedDishes = applyAvailabilityOverrides(dishes, activeTruckId);
    return scopedDishes.filter((d) => {
      const inTruck = !d.truckIds?.length || d.truckIds.includes(activeTruckId);
      if (!inTruck) return false;
      // 门店私有菜只在本店可见；公共池/未标注的全局可见
      if (d.pool === 'store') return d.ownerTruckId === activeTruckId;
      return true;
    });
  }, [dishes, activeTruckId]);

  // 【2026-11-18 多店】门店维度的价格/售罄/库存/联动解析：顾客端一切菜单消费都读 storeDishes。
  const [storeCtx, setStoreCtx] = useState<{ settings: any[]; links: any[]; allSoldOutTriggers: Set<string> }>({
    settings: [], links: [], allSoldOutTriggers: new Set<string>()
  });
  useEffect(() => {
    let alive = true;
    loadDishStoreContext(truck.id).then((c) => { if (alive) setStoreCtx(c); }).catch(() => {});
    return () => { alive = false; };
  }, [truck.id]);
  const storeDishes = useMemo(
    () => resolveDishesForStore(visibleDishes, storeCtx, truck.id),
    [visibleDishes, storeCtx, truck.id]
  );

  // 【2026-11-09】实时同步：其它标签页 / 其它设备（商家端）沽清、上架、打烊开档后，
  // 本端无需手动刷新即可热更新。
  //   · dishes / menu 域 → 把最新覆盖层重新套用到菜品列表（沽清即灰、上架即恢复）
  //   · truck 域        → 递增 tick 触发重渲染，渲染路径里的 getTruckBusinessStatus 会读到新值
  const [realtimeTick, setRealtimeTick] = useState(0);
  // 【2026-11-19 门店独立分类】版本号：本地配置事件 / 云端拉取 / 跨端广播任一变化即自增
  const [storeCategoryVersion, setStoreCategoryVersion] = useState(0);
  useEffect(() => {
    const bump = () => setStoreCategoryVersion((v) => v + 1);
    window.addEventListener(STORE_CATEGORY_EVENT, bump);
    pullCloudStoreCategoryConfigs();
    return () => window.removeEventListener(STORE_CATEGORY_EVENT, bump);
  }, []);
  useEffect(() => {
    startRealtime();
    const off = subscribeDomainChange(
      ['dishes', 'menu', 'truck', 'orders', 'members', 'marketing', 'inventory', 'shifts', 'payment', 'printer', 'sku', 'cart', 'tables'],
      (e) => {
      if (e.domain === 'cart') {
        // 跨设备购物车：按 cartItemId 合并，避免覆盖本端独有条目
        const payload = e.payload as { items?: unknown } | undefined;
        if (payload && Array.isArray(payload.items)) {
          cartFromRemoteRef.current = true;
          setCart((prev) => mergeCartItems(prev, payload.items as CartItem[]));
        }
        return;
      }
      if (e.domain === 'tables') {
        // 桌台/会话状态变更：递增 tick 触发渲染路径重读本地+云端状态
        setRealtimeTick((v) => v + 1);
        return;
      }
      if (e.domain === 'dishes' || e.domain === 'menu') {
        // 【2026-11-28 抖动根治】本页自广播(local)若只是 availability 增量，
        // 本页 setDishes 已生效，无需再套覆盖层重 set（否则回声循环）。
        // 全量 dishes（改价/换图）与跨标签/跨设备事件仍需处理。
        const payload = e.payload as Record<string, unknown> | undefined;
        if (e.source === 'local' && payload && !Array.isArray(payload.dishes)) return;
        // 【2026-11-19 门店独立分类】远端全量配置到达 → 覆盖本地并触发重渲染
        if (payload && payload.storeCategoryConfigs && typeof payload.storeCategoryConfigs === 'object') {
          applyRemoteStoreCategoryConfigs(payload.storeCategoryConfigs as Record<string, StoreCategoryConfig>);
          setStoreCategoryVersion((v) => v + 1);
        }
        // 【2026-11-20 优惠券包】商家端改券包标签主题色 → 远端主题到达（applyRemote 内部广播 EVENT 刷新本端 state）
        if (payload && payload.couponWalletThemes && typeof payload.couponWalletThemes === 'object') {
          applyRemoteCouponWalletThemes(payload.couponWalletThemes);
        }
        if (payload && Array.isArray(payload.dishes)) {
          // 菜品「主数据」：改价/改名/换图/改分类 → 整表落地后再套覆盖层
          const nextDishes = mergeRemoteDishes(payload);
          if (nextDishes) {
            const applied = applyAvailabilityOverrides(nextDishes, activeTruckIdRef.current);
            // 关键：把「刚应用的远端内容」记为已广播签名，避免本端 setDishes 后
            // effect 再把它广播回去（否则两个端会互相回声，各多播一次）
            lastMenuSigRef.current = menuSignatureOf(applied);
            setDishes(applied);
          }
        } else {
          // 覆盖层增量：沽清 / 渠道开关 / 上架
          if (payload) mergeRemoteOverrides(payload);
          setDishes((prev) => applyAvailabilityOverrides(prev, activeTruckIdRef.current));
          // 【2026-11-30】按车设置变更（门店面板售罄/下发等）→ 重读食客端 context，
          // 否则 resolveDishesForStore 用过期 settings，卖态与真实不一致
          if (payload && (payload as any).storeSettingsChanged) {
            invalidateDishStoreCache();
            void loadDishStoreContext(truck.id).then((c) => setStoreCtx(c)).catch(() => {});
          }
        }
      }
      if (e.domain === 'truck' && e.payload) {
        // 跨设备场景：先把远端数据落到本地，再触发重渲染
        const statusChanged = mergeRemoteBusinessStatus(e.payload);   // 营业状态（isOpen/渠道开关）
        mergeRemoteTruckConfigs(e.payload);     // 餐车配置（位置/围栏/停靠状态）
        /* 渠道开关 / 打烊的跨设备即时性：合并后派发本地事件，
           让 DiningModeSelector 等监听方立刻重读状态（否则远端关闭入口，本端要等下一次刷新才知道） */
        if (statusChanged) {
          window.dispatchEvent(new CustomEvent('obsidian_business_status_changed', { detail: { source: 'remote-sync' } }));
        }
      }
      if (e.domain === 'orders' && e.payload) {
        // 【2026-11-09】商家端接单/出餐/完成/取消 → 顾客端订单卡片立即刷新
        const nextOrders = mergeRemoteOrders(e.payload);
        if (nextOrders) setOrders(nextOrders);
      }
      // 【2026-11-09】通用域（会员/营销/库存/交班/支付/打印/参数）：
      // 只把 payload 落到 storage —— 即使对应商家页面未挂载，数据也不丢；
      // 页面挂载时从 storage 初始化即可读到最新值，挂载中则由组件自己的 useDomainReload 触发重渲染。
      if (e.payload) applyGenericDomainPayload(e.domain, e.payload);
      setRealtimeTick((t) => t + 1);
      },
    );
    return off;
  }, []);

  /* 【2026-11-20】商家关闭渠道 → 顾客端正停留的被关入口**静默降级**。
     · 监听 obsidian_business_status_changed（本地渠道开关与跨设备广播都会派发），
       挂载时也执行一次，兜住「页面加载时该渠道已关」的场景。
     · 必须静默 setDiningMode，不能走 handleDiningModeChange——
       那条路径会弹 toast / 开选座弹层，自动降级不该打扰用户。
     · 三个渠道全关时保持原模式不动（Header 会兜底把入口全部保留为暂停态）。 */
  useEffect(() => {
    const fallbackClosedChannel = () => {
      const st = getTruckBusinessStatus(truck.id || 'truck-01');
      const isClosed = (m: DiningMode) =>
        m === 'delivery' ? st.deliveryOpen === false
        : m === 'dine_in' ? st.dineInOpen === false
        : st.pickupOpen === false;
      setDiningMode((cur) => {
        if (!isClosed(cur)) return cur;
        const alt = (['delivery', 'dine_in', 'pickup'] as DiningMode[]).find((m) => m !== cur && !isClosed(m));
        return alt ?? cur;
      });
    };
    fallbackClosedChannel();
    window.addEventListener('obsidian_business_status_changed', fallbackClosedChannel);
    window.addEventListener('obsidian_truck_config_changed', fallbackClosedChannel);
    return () => {
      window.removeEventListener('obsidian_business_status_changed', fallbackClosedChannel);
      window.removeEventListener('obsidian_truck_config_changed', fallbackClosedChannel);
    };
  }, [truck.id]);
  // 菜品已成功上行的快照（id -> JSON），供差异上行比对，避免全量重复推送
  const dishesPushedRef = useRef<Map<string, string>>(new Map());
  // 菜品云拉取是否已定论（成功用云端 / 空表已播种 / 不可达）。未定论前不做差异上行。
  const dishesCloudReadyRef = useRef(false);
  // 【2026-11-08 P1】云播种闸门：同一会话内**只允许播种一次**。
  // 没有它时，启动期「空表 → 用本地菜品播种」与紧随其后的 dishes effect 差异上行会并发跑：
  // 首屏 dishes effect 先于播种完成触发一次 push（把 dishesPushedRef 之外的 50 条全推），
  // 播种逻辑随后再把「它自己那份快照」推一次 → 云端被连打 3 次 POST（50 + 50 + 27）互相覆盖。
  // 置位时机：pullDishes 结论落定的那一刻；此后所有上行统一走差异比对。
  const dishesSeedDoneRef = useRef(false);
  // 【2026-11-18 数据接线审计】订单播种改空数组。
  // 原实现默认值 = INITIAL_ORDERS（3 条演示种子：UR-DIN-7078 / tcb_u_7078xxxx / 「先锋食客 · 7078号」），
  // 首访用户一进「工单」页就看到别人的假单；更糟的是 L1579 的落盘 effect 会把种子写进
  // obsidian_truck_orders，之后 versionPurge 清掉再读默认值又是种子 → 永远清不干净。
  // 现在默认 []：真单只从云端 truck_orders / 本地下单产生。
  // 演示种子仅保留在显式的预览 harness（src/dev/mobileConsoleHarness.tsx）里。
  const [orders, setOrders] = useState<Order[]>(() => {
    const raw = safeGetStorage<Order[]>('obsidian_truck_orders', []);
    return deduplicateOrders(Array.isArray(raw) ? raw : []);
  });
  // FIX(审计P0): 最新订单引用（供 mount 期订阅闭包读取最新值，避免 stale closure）
  const ordersRef = useRef<Order[]>(orders);
  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  /* 【阶段 B4】订单拉取范围：权威模式=管辖全部车，单车模式=[当前车]。
     App 在 ViewScopeProvider 之外，故直接读 storage + franchise engine 派生（与 Provider 同口径）。 */
  const [orderScopeTick, setOrderScopeTick] = useState(0);
  useEffect(() => subscribeDomainChange(['truck'], () => setOrderScopeTick((t) => t + 1)), []);
  const getOrderScopeTruckIds = useCallback((): string[] => {
    const vm = safeGetStorage<string>('obsidian_merchant_view_mode', 'single');
    if (vm === 'authority') {
      return globalFranchiseEngine.getContext().accessibleTruckIds.filter(
        (id) => id !== 'truck-00' && id !== '__authority__'
      );
    }
    return [getActiveTruckId()];
  }, []);

  // 2.5 跨设备订单拉取：云端 truck_orders → 本地合并（取餐码/核销/收款状态跨设备可见）
  useEffect(() => {
    void pullTruckOrders(getOrderScopeTruckIds())
      .then(({ orders: cloudOrders }) => {
        if (!cloudOrders.length) return;
        setOrders((prev) => mergeTruckOrderLists(prev, cloudOrders));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderScopeTick]);

  // 【2026-10-03 P0】店内出票执行端：本机打印桥在线（= 收银机）时，监听订单变化自动出票。
  // 解决「顾客手机点单 / 店外流量点单 → 店里打印机不出纸」的断链（详见 merchantAutoPrintWatcher 头注释）。
  // 只读订单快照，不改变任何通道语义（本机桥 → 接管机 → 档口集群 → 蓝牙 全部保留）。
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    return safeGetStorage<UserProfile>('obsidian_user_profile', INITIAL_USER_PROFILE);
  });
  // 启动期云拉取闭包需要读最新值（避免 stale closure：菜品播种与持券 uid 判定）
  const dishesRef = useRef<DishItem[]>(dishes);
  const profileRef = useRef<UserProfile>(userProfile);
  useEffect(() => {
    dishesRef.current = dishes;
  }, [dishes]);
  useEffect(() => {
    profileRef.current = userProfile;
  }, [userProfile]);

  // 免登录令牌时效检查（仅挂载时跑一次）：令牌到期/无令牌 → 清除会员登录态，
  // 强制重新验证手机号。不清空首屏、不自动弹登录框，留给用户点「我的」时再登。
  useEffect(() => {
    // 启动同步一次云端门店名称/地址覆盖层（失败静默，不阻塞首屏）
    void hydrateTruckOverrides().catch(() => {});

    const t = safeGetStorage<{ token: string } | null>(DEVICE_TOKEN_KEY, null);
    const profile = safeGetStorage<UserProfile>('obsidian_user_profile', INITIAL_USER_PROFILE);
    const phone = (profile?.phone || '').replace(/\D/g, '');
    if (phone.length !== 11) return;

    // 沿用本工程「访客态」口径（与 ProfilePageView.handleSignOut 一致）：uid=guest + phone 清空即未登录
    const clearLoginState = (message?: string) => {
      const guest: UserProfile = {
        ...INITIAL_USER_PROFILE,
        uid: 'guest',
        nickname: '访客食客',
        phone: '',
        membershipTier: 'standard',
        isVIPActive: false,
        points: 0,
        balance: 0,
        addresses: [],
        authProvider: 'anonymous'
      };
      setUserProfile(guest);
      safeSetStorage('obsidian_user_profile', guest);
      safeSetStorage(DEVICE_TOKEN_KEY, null);
      // 标志位：阻止 autoAuthEngine 在本次会话里"自动建档"把登录态补回来，
      // 直到用户完成短信验证（登录成功时会清除）
      try { localStorage.setItem('obsidian_auth_needs_verify', '1'); } catch { /* 忽略 */ }
      toast.error('免登录已到期', message || '请重新验证手机号');
    };

    // 无令牌：未授权免登录，按未登录处理
    if (!t?.token) {
      clearLoginState();
      return;
    }
    // 有令牌：服务端用当前 phoneReverifyDays 重算，管理员改小立即失效；
    // 接口不可达时 validateDeviceToken 返回 valid:true，不误踢用户
    void validateDeviceToken(t.token, profile?.hardwareHash).then((r) => {
      if (!r.valid) clearLoginState(r.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 门店改名后：顾客端 Header 立即跟随活跃餐车的云端名称刷新（复用现有 setTruck 同步口径）
  useEffect(() => {
    const onTruckLocationChanged = () => {
      const active = getActiveTruckConfig();
      setTruck((prev) => ({
        ...prev,
        name: active.name,
        currentLocationName: active.locationName || prev.currentLocationName,
        latitude: active.latitude ?? prev.latitude,
        longitude: active.longitude ?? prev.longitude
      }));
    };
    window.addEventListener(TRUCK_LOCATION_EVENT, onTruckLocationChanged);
    return () => window.removeEventListener(TRUCK_LOCATION_EVENT, onTruckLocationChanged);
  }, []);

  /* 非桌台购物车持久化：刷新后恢复（桌台场景仍由云端同步覆盖，见下方 tableCartSync） */
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('obsidian_cart_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { window.localStorage.setItem('obsidian_cart_v1', JSON.stringify(cart)); } catch { /* 隐私模式忽略 */ }
  }, [cart]);
  /** 【2026-11-21 性能】异步身份认领回调里需要读「此刻」的购物车长度，
   *  用 ref 同步，避免闭包读到启动瞬间的空数组。 */
  const cartLenRef = useRef(0);
  cartLenRef.current = cart.length;
  // 购物车跨端同步：客户端为宿主、CCTV 为代操作端——任一端变更都广播给其他端。
  // 回声抑制（关键）：① 远端来源引发的 setCart 不再回播（cartFromRemoteRef）
  //                 ② 内容与上次广播相同则跳过（lastCartBroadcastRef）——双保险防振荡循环
  const cartSyncReadyRef = React.useRef(false);
  const cartFromRemoteRef = React.useRef(false);
  const lastCartBroadcastRef = React.useRef<string>('');
  useEffect(() => {
    if (IS_READONLY_EMBED) return; // 只读预览实例不参与
    if (!cartSyncReadyRef.current) {
      cartSyncReadyRef.current = true; // 跳过首帧（避免挂载时用空/旧购物车覆盖对端）
      lastCartBroadcastRef.current = JSON.stringify(cart);
      return;
    }
    if (cartFromRemoteRef.current) {
      cartFromRemoteRef.current = false; // 本次变化来自远端广播——不再回播（防回声）
      lastCartBroadcastRef.current = JSON.stringify(cart);
      return;
    }
    const json = JSON.stringify(cart);
    if (json === lastCartBroadcastRef.current) return; // 内容未变——跳过
    lastCartBroadcastRef.current = json;
    syncEngine.broadcast('CART_CHANGED', cart);
    // 【2026-11-18】跨设备购物车同步：BroadcastChannel 只能同浏览器，
    // 这里再走 WS（@cart 主题）广播一次，另一台设备/代操作端无需刷新即可同步。
    try {
      publishDomainChange('cart', { items: cart });
    } catch {
      /* 实时层未就绪时静默 */
    }
  }, [cart]);

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [synergyInitialRoomMode, setSynergyInitialRoomMode] = useState<'order' | 'truck_community' | 'fleet_dispatch' | undefined>(undefined);
  const [synergyInitialTruckId, setSynergyInitialTruckId] = useState<string>('truck-01');
  const [synergySubViewMode, setSynergySubViewMode] = useState<'session_list' | 'chat_room'>('session_list');
  const [categorySortMap, setCategorySortMap] = useState<Record<string, 'DEFAULT' | 'PRICE_ASC' | 'PRICE_DESC' | 'HOT'>>({});

  const handleCycleSort = (catKey: string) => {
    setCategorySortMap((prev) => {
      const current = prev[catKey] || 'DEFAULT';
      const next = current === 'DEFAULT' ? 'PRICE_ASC' : current === 'PRICE_ASC' ? 'PRICE_DESC' : current === 'PRICE_DESC' ? 'HOT' : 'DEFAULT';
      return { ...prev, [catKey]: next };
    });
  };

  const [activeCategory, setActiveCategory] = useState<CategoryType>('popular');
  // 【2026-11-20 优惠券包】侧边栏券包入口模式：true 时右侧滚动区替换为独立券包界面，
  // 正常加载 (默认分类) 下为 false，不渲染券包界面 —— 与菜品滚动流完全独立。
  const [isCouponWalletMode, setIsCouponWalletMode] = useState<boolean>(false);
  const [couponWalletCount, setCouponWalletCount] = useState<number>(0);
  // 券包标签主题色（商家端自定义，默认红；truck 切换重读 + THEME_EVENT 刷新）
  const [couponWalletColor, setCouponWalletColorState] = useState<string>(() => getCouponWalletColor(truck.id));
  // 首次入场气泡引导（已读标记 localStorage 后永不再弹）
  const [showCouponWalletGuide, setShowCouponWalletGuide] = useState<boolean>(false);
  const [categoryScrollProgress, setCategoryScrollProgress] = useState<number>(0);
  const [isScrollingDishes, setIsScrollingDishes] = useState<boolean>(false);
  const [linkageToastInfo, setLinkageToastInfo] = useState<{
    catName: string;
    icon: string;
    count: number;
  } | null>(null);
  const [highlightedCategorySection, setHighlightedCategorySection] = useState<CategoryType | null>(null);
  const [soundFeedbackEnabled, setSoundFeedbackEnabled] = useState<boolean>(true);
  const [activeSubCategory, setActiveSubCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('西藏北路 166 号大悦城商务座 1204 室');
  const [isVIPActive, setIsVIPActive] = useState(true);
  const [isLoadingMenu, setIsLoadingMenu] = useState(false);
  const [onlyDiscountFilter, setOnlyDiscountFilter] = useState(false);

  // Cascade authorization & mesh tier sync
  const { switchTier } = useCascadeAuth();

  // 远程协助注入桥：所有实例安装（CCTV 镜像 + 只读预览 + 真实食客端接收跨端注入）
  // 并连接 WebSocket 中继（跨浏览器/跨设备通道；中继未启动时静默降级）
  useEffect(() => {
    const uninstall = installCctvInjectionBridge();
    connectAssistRelayForMe();
    return uninstall;
  }, []);

  // 跨源镜像：安装数据中继接收器（同源 BC/storage 在跨源下失效，由宿主页转发补上）
  // 同时向父页发出「就绪」握手，宿主据此在跨源加载失败时自动回退同源
  useEffect(() => {
    if (!shouldInstallMirrorRelay()) return;
    return installMirrorSyncRelayReceiver();
  }, []);

  // 性能档位（CCTV 镜像实例）：perf=low → 关闭装饰性无限动画（pulse/ping/bounce/spin），
  // 缓解「同机双 App 实例 + 同主线程」下的合成压力（内容动画与布局完全不受影响）
  useEffect(() => {
    if (!IS_PERF_LOW || typeof document === 'undefined') return;
    document.documentElement.classList.add('ur-perf-low');
    return () => document.documentElement.classList.remove('ur-perf-low');
  }, []);

  // 操作日志端标识 / 注入接收门控：均依赖 currentRole，声明在下方（见 currentRole 之后的 effect）

  // 桌号路由登记：真实客户端以「当前绑定桌号 + 桌主」注册到中继（CCTV 优先路由到它）。
  // CCTV 镜像实例（IS_MIRROR_EMBED）不注册——它不是真实客户端，不能占桌主位。
  useEffect(() => {
    if (IS_MIRROR_EMBED) return;
    const tableCode =
      (getTableSessionUiSnapshot()?.activeSession as { tableCode?: string } | null)?.tableCode ||
      (getTableSessionUiSnapshot()?.identity as { tableCode?: string } | null)?.tableCode ||
      new URLSearchParams(window.location.search).get('table') ||
      '';
    if (!tableCode) return;
    // WS 可能尚未建链（异步），轮询等待 open 后注册；同时每 30s 续约一次
    const tryRegister = () => registerAssistEndpoint(tableCode, 'owner');
    tryRegister();
    const timer = window.setInterval(tryRegister, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Dining Mode & Role State
  //
  // 2026-10-04（ROOT-11 配套）：支持 URL 显式声明就餐模式 `?mode=dine_in|dineout`。
  // 背景：CCTV 手机舱的 iframe src 一直带 `mode=dine_in`（由 TablePlaybackSimulator
  // 拼装），但**全项目没有任何地方消费这个参数** —— 镜像实例因此沿用默认
  // `delivery`，渲染出「配送 0.65km / ¥63 / +加购 / 餐车雷达全景」这一套
  // **外卖界面**（有头模式实测截图确认），商家在监控里看到的是外卖页而非堂食点餐页。
  // 现读取该参数并在缺少时回退到「有桌号即堂食」。
  const [diningMode, setDiningMode] = useState<DiningMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const q = new URLSearchParams(window.location.search);
        const m = q.get('mode');
        if (m === 'dine_in' || m === 'delivery' || m === 'pickup') return m as DiningMode;
        // 携带桌号（扫码/镜像）时默认堂食，避免落到外卖界面
        const table = q.get('table');
        if (table || window.location.pathname.includes('/t/')) return 'dine_in';
      } catch { /* ignore */ }
    }
    return 'delivery';
  });
  const [currentRole, setCurrentRole] = useState<UserRole>(() => {
    if (IS_READONLY_EMBED || IS_MIRROR_EMBED) return 'customer';
    const parsed = parseCurrentRoute();
    if (parsed.role && ['customer', 'merchant', 'rider', 'platform'].includes(parsed.role)) {
      if (parsed.role === 'merchant' && !isMerchantLoggedIn()) {
        return 'customer';
      }
      if (parsed.role === 'rider' && !isRiderLoggedIn()) {
        return 'customer';
      }
      if (parsed.role === 'platform' && !isPlatformAuthorized()) {
        return 'customer';
      }
      return parsed.role;
    }
    /**
     * 【2026-11-21 前后台入口分离】根地址 `/` 恒为客食端前台，不再继承上次的
     * 商户角色：否则「后台登录过 → 打开前台链接却进了控制台」，两个入口就不独立了。
     * 商户/骑手/平台都有各自路径（/merchant、/rider、/platform），从对应链接进即可。
     */
    return 'customer';
  });

  useEffect(() => {
    /**
     * 【2026-11-21 入口隔离】自动出票监听仅商户端（收银机）需要，客食端首屏不加载：
     * 改为进入商户角色时动态引入，并返回清理函数。
     */
    if (currentRole !== 'merchant') return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void import('./utils/merchantAutoPrintWatcher')
      .then((m) => {
        if (cancelled) return;
        dispose = m.installMerchantAutoPrintWatcher({ getOrders: () => ordersRef.current });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (dispose) dispose();
    };
  }, [currentRole]);

  // 注入接收门控：仅「顾客界面」（CCTV 镜像 / 真实食客端）消费协助注入
  useEffect(() => {
    setAssistReceiverEnabled(currentRole === 'customer' || IS_MIRROR_EMBED);
  }, [currentRole]);

  // 首屏新人礼包：延后 2s（等首屏稳定），商家端与已看过的不弹
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.search.includes('role=merchant')) return;
    const t = window.setTimeout(() => {
      try { if (shouldShowWelcome()) setWelcomeCouponOpen(true); } catch { /* 静默 */ }
    }, 2000);
    return () => window.clearTimeout(t);
  }, []);

  // 操作日志端标识：CCTV 宿主页 URL 无 ?role=merchant 会被误判为 client，此处按真实角色声明
  useEffect(() => {
    if (IS_MIRROR_EMBED) {
      setOpsSide('mirror');
      return;
    }
    if (IS_READONLY_EMBED) {
      setOpsSide('client');
      return;
    }
    setOpsSide(currentRole === 'customer' ? 'client' : 'host');
  }, [currentRole]);

  // 界面等比例缩放（参考浏览器 Ctrl +/- / Ctrl+0 / Ctrl+滚轮）——
  // 仅客食端与 CCTV 镜像实例启用，不影响商家端既有布局
  useEffect(() => {
    if (currentRole !== 'customer' && !IS_MIRROR_EMBED) return;
    const uninstall = initUiZoom();
    const unmountCtrl = mountZoomControl();
    return () => {
      uninstall();
      unmountCtrl();
    };
  }, [currentRole]);

  // 消息实时订阅与未读统计 (供顶部标题栏与全局路由感知)
  const [chatTick, setChatTick] = useState(0);
  useEffect(() => {
    const unsub = subscribeOrderChat(undefined, () => {
      setChatTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const totalUnreadMessages = useMemo(() => {
    const normalizedRole = currentRole === 'rider' ? 'rider' : currentRole === 'merchant' ? 'merchant' : 'user';
    return orders.reduce((acc, ord) => {
      const ordNo = (ord.orderNo || '').replace(/^#/, '');
      if (!ordNo) return acc;
      return acc + getUnreadCountForRole(ordNo, normalizedRole);
    }, 0);
  }, [orders, currentRole, chatTick]);

  const [activeTrackingOrderId, setActiveTrackingOrderId] = useState<string | null>(() => {
    const parsed = parseCurrentRoute();
    return parsed.orderId || null;
  });

  // ---- T3 桌台会话：状态聚合 + 扫码参数 + 成员面板开关 ----
  const tableSession = useTableSessionUi();
  const [membersPanelOpen, setMembersPanelOpen] = useState(false);
  const scanParams = useMemo(() => {
    if (typeof window === 'undefined') return { table: undefined, token: undefined, shortCode: undefined };
    const params = new URLSearchParams(window.location.search);
    let table = params.get('table') ?? undefined;
    if (!table && window.location.pathname.includes('/t/')) {
      const parts = window.location.pathname.split('/t/');
      if (parts[1]) {
        table = decodeURIComponent(parts[1].split('/')[0]).toUpperCase();
      }
    }
    const token = params.get('token') ?? params.get('t') ?? undefined;
    const shortCode = params.get('shortCode') ?? params.get('sc') ?? undefined;
    return {
      table,
      token,
      shortCode
    };
  }, []);
  const hasScanParams = useMemo(() => {
    return Boolean(scanParams.table || scanParams.token || scanParams.shortCode);
  }, [scanParams]);

  // 当通过外部扫码、携带桌号链接进入时，自动无缝切换至堂食扫码点餐模式
  useEffect(() => {
    if (scanParams.table) {
      setDiningMode('dine_in');
    }
  }, [scanParams.table]);

  useEffect(() => {
    void tableSession.actions.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * 【阶段四】设备身份：服务端签发 + 心跳撞车检测 + 设备码兜底。
   *
   * 同指纹下若已有记录且**都不活跃**（>30s 无心跳）→ 判定为同一台设备换浏览器，
   * 采纳服务端那个 uuid（实现「同手机多浏览器同 uuid」）；
   * 若已有记录**正在活跃** → 判定为另一台同型号设备，保留自己的 uuid（实现「多设备区分」）。
   *
   * 安全阀：只有在**尚未加入任何桌台**时才允许改写本地身份 —— 否则换 id 会让自己
   * 在已加入的那桌变成陌生人（本项目历史上反复踩过的身份漂移坑）。
   */
  useEffect(() => {
    const pid = tableSession.identity?.participantId;
    if (!pid) return;
    void (async () => {
      try {
        // 已登录 → 认领依据用 auth_uid（同账号任何设备/浏览器都是同一个人）；
        // 未登录 → 退回指纹 + 心跳撞车那套设备身份。登录失败不影响后者。
        const uid = (await getCloudSession())?.uid || null;
        const r = await ensureDeviceIdentity(pid, collectCoarseFingerprint(), uid);
        if (!r.cloudOk) return;
        if (r.adopted && !tableSession.activeSession && r.deviceUuid !== pid) {
          adoptServerDeviceUuid(r.deviceUuid);
          /**
           * 【2026-11-21 性能审计】原先这里无条件整页重载以「用新身份重建会话」。
           * 但该分支只在**未入桌**时才会走到：此时本地没有任何东西绑在旧 pid 上
           * （购物车是纯 React 态、不按身份持久化；桌台会话尚未建立），重建等于空转。
           * 代价却很大：冷启动整页重载 = 全部资源再走一遍，4G 实测 6.8s / 8.2s
           * 各触发一次，首屏从 ~2s 变成 ~5s，正是「无本地缓存时特别慢」的主因之一。
           *
           * 现在：默认静默认领（新 uuid 已写入 storage，下次建会话自然采用）；
           * 仅当购物车已有内容（订单归属需要跟随身份）才重载。
           */
          if (cartLenRef.current > 0) window.location.reload();
        }
      } catch {
        /* 身份认领失败静默：不登录、不断网的情况下行为与改造前一致 */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableSession.identity?.participantId]);

  // 行为节点上报：分类切换（节流在 actions 内）
  useEffect(() => {
    tableSession.actions.reportCategory(activeCategory, activeCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);


  // Staff & Rider Phone Authentication Gating States (强制手机号实名登录，设备硬件指纹保持绑定不变)
  /**
   * 【2026-11-21 入口补齐】/platform 作为平台端独立入口：未授权时直接弹出总控门禁，
   * 而不是静默回落成客食端首页（此前只有 /merchant 与 /rider 是有效入口）。
   */
  const [isPlatformAuthModalOpen, setIsPlatformAuthModalOpen] = useState(() => {
    if (IS_READONLY_EMBED || IS_MIRROR_EMBED) return false;
    const parsed = parseCurrentRoute();
    return parsed.role === 'platform' && !isPlatformAuthorized();
  });
  const [targetAuthRole, setTargetAuthRole] = useState<'merchant' | 'rider'>('merchant');
  // 统一路由登录门：全屏接管式登录（AuthGateView），替代旧的弹窗式登录入口
  /**
   * 【2026-11-21 前后台入口分离】后台地址 /merchant 作为独立入口：
   * 未登录时**直接呈现商户登录门**，而不是静默回落成客食端首页（旧行为会让
   * 后台链接看起来"打开的是同一张点餐页"，等于没分开）。
   * 前台地址 / 永远保持客食端，不受影响。
   */
  const [authGateRole, setAuthGateRole] = useState<AuthGateRole | null>(() => {
    if (IS_READONLY_EMBED || IS_MIRROR_EMBED) return null;
    const parsed = parseCurrentRoute();
    if (parsed.role === 'merchant' && !isMerchantLoggedIn()) return 'merchant';
    if (parsed.role === 'rider' && !isRiderLoggedIn()) return 'rider';
    return null;
  });
  const [merchantSession, setMerchantSession] = useState<MerchantSession | null>(() => getMerchantSession());
  const [riderSession, setRiderSession] = useState<RiderSession | null>(() => getRiderSession());

  useEffect(() => {
    const handleMerchantChange = (e: any) => {
      setMerchantSession(e.detail !== undefined ? e.detail : getMerchantSession());
    };
    const handleRiderChange = (e: any) => {
      setRiderSession(e.detail !== undefined ? e.detail : getRiderSession());
    };
    window.addEventListener(EVENT_MERCHANT_AUTH_CHANGED, handleMerchantChange);
    window.addEventListener(EVENT_RIDER_AUTH_CHANGED, handleRiderChange);
    return () => {
      window.removeEventListener(EVENT_MERCHANT_AUTH_CHANGED, handleMerchantChange);
      window.removeEventListener(EVENT_RIDER_AUTH_CHANGED, handleRiderChange);
    };
  }, []);

  // 自动化安全中枢 (Automated Sentinel) 状态与反应式总线监听
  const [sentinelState, setSentinelState] = useState<SentinelSystemState>(() => automatedSentinel.getState());
  const [peakMitigationNotice, setPeakMitigationNotice] = useState<{
    isActive: boolean;
    queueDelayMinutes: number;
    reason: string;
  } | null>(null);

  useEffect(() => {
    const unsubSentinel = automatedSentinel.subscribe((next) => {
      setSentinelState({ ...next });
    });
    const unsubBus = reactiveSyncBus.subscribe('EMERGENCY_PEAK_MITIGATION', (payload) => {
      if (payload.isActive) {
        setPeakMitigationNotice(payload);
      } else {
        setPeakMitigationNotice(null);
      }
    });
    // FIX(审计P0): 补齐孤儿事件订阅，使已发布的总线事件产生真实联动副作用
    const unsubTruckMoved = reactiveSyncBus.subscribe('TRUCK_LOCATION_MOVED', () => {
      // 餐车 GPS 变更 -> 触发配送范围评估/多餐车配置版本刷新
      setTruckConfigVersion((v) => v + 1);
    });
    const unsubDishChanged = reactiveSyncBus.subscribe('DISH_PRICE_CHANGED', (payload) => {
      // 商家改价/下架 -> 食客菜单即时刷新（含本地覆盖层）
      setDishes((prev) => {
        const mapped = prev.map((d) => {
          if (d.id !== payload.dishId) return d;
          return {
            ...d,
            available: payload.isSoldOut !== undefined ? !payload.isSoldOut : d.available,
            price: payload.newPrice !== undefined ? payload.newPrice : d.price
          };
        });
        safeSetStorage('obsidian_truck_dishes', applyDishFieldOverrides(mapped, activeTruckIdRef.current));
        return mapped;
      });
    });
    const unsubOrderMutated = reactiveSyncBus.subscribe('ORDER_STATUS_MUTATED', () => {
      // 订单流转 -> 广播同步引擎，追踪视图读取最新 orders 自动刷新
      // embed 预览实例不广播（防跨文档回声）
      if (!IS_READONLY_EMBED) syncEngine.broadcast('ORDERS_CHANGED', ordersRef.current);
    });
    return () => {
      unsubSentinel();
      unsubBus();
      unsubTruckMoved();
      unsubDishChanged();
      unsubOrderMutated();
    };
  }, []);

  // ===== 数据层断点修复（2026-10-04 会话-07）：绑定桌台状态化 =====
  // 原：渲染期直读 getCurrentBoundTable()（localStorage），而 setCurrentBoundTable 只写存储
  // 不触发渲染，换桌后要靠「碰巧有别的渲染」才刷新 —— 切桌数据不重拉的根源之一。
  // 现：显式 state，三通道重拉 ——
  //   ① 'obsidian_bound_table_changed'（setCurrentBoundTable 的既有 CustomEvent 约定，同标签页主通道）
  //   ② 'storage'（跨标签页兜底；同标签页 setItem 不触发 storage 事件，故 ① 不可省）
  //   ③ TABLE_SESSION_MUTATED（会话引擎换桌/开台事件）
  const [currentBoundTable, setCurrentBoundTableState] = useState(() => getCurrentBoundTable());
  useEffect(() => {
    const syncBoundTable = () => setCurrentBoundTableState(getCurrentBoundTable());
    const syncBoundTableFromEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setCurrentBoundTableState(detail || getCurrentBoundTable());
    };
    window.addEventListener('obsidian_bound_table_changed', syncBoundTableFromEvent);
    window.addEventListener('storage', syncBoundTable);
    const unsubTableMutated = reactiveSyncBus.subscribe('TABLE_SESSION_MUTATED', syncBoundTable);
    return () => {
      window.removeEventListener('obsidian_bound_table_changed', syncBoundTableFromEvent);
      window.removeEventListener('storage', syncBoundTable);
      unsubTableMutated();
    };
  }, []);

  // Delivery Range Evaluation & Multi-Truck Engine
  const [truckConfigVersion, setTruckConfigVersion] = useState(0);
  const [isDeliveryRangeModalOpen, setIsDeliveryRangeModalOpen] = useState(false);

  useEffect(() => {
    const unsub = subscribeTruckConfigs(() => {
      setTruckConfigVersion((v) => v + 1);
    });
    return unsub;
  }, []);

  // 【2026-11-18 多店】顾客端门店切换器选项：与落库/定位共用同一份餐车配置源。
  const truckOptions = useMemo(
    () => getAllTruckConfigs().map((t) => ({ id: t.id, name: t.name, address: t.locationName })),
    [truckConfigVersion]
  );

  /* 【2026-11-29 首屏入口】切换餐车时的骨架过渡态（对齐设计稿缺失状态补全） */
  const [homeEntryLoading, setHomeEntryLoading] = useState(false);
  const homeEntryLoadingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (homeEntryLoadingTimer.current) clearTimeout(homeEntryLoadingTimer.current); }, []);
  const triggerHomeEntryLoading = () => {
    setHomeEntryLoading(true);
    if (homeEntryLoadingTimer.current) clearTimeout(homeEntryLoadingTimer.current);
    homeEntryLoadingTimer.current = setTimeout(() => setHomeEntryLoading(false), 550);
  };


  /** 切换当前门店：只替换当前餐车对象，不重置购物车；顾客端菜单随 truck.id 自动重过滤。 */
  const handleChangeTruck = (id: string) => {
    // 【2026-11-29 首屏入口】切车走骨架过渡：排期/优惠按车隔离数据随之刷新
    triggerHomeEntryLoading();
    // 【2026-11-18 多店防串】购物车是门店维度的：切店后原车菜品在该店可能不存在、
    // 或价格/沽清不同，继续沿用会造成"别的店的单按本店价结算"。这里直接清空并提示。
    if (id !== truck.id && cart.length > 0) {
      setCart([]);
      toast.info('已清空购物车', '切换门店后需重新选购（各店菜单与价格独立）');
    }
    const cfg = setActiveTruckId(id);
    setTruckConfigVersion((v) => v + 1);
    setTruck((prev) => ({
      ...prev,
      id: cfg.id,
      name: cfg.name,
      code: cfg.code,
      currentLocationName: cfg.locationName || prev.currentLocationName,
      latitude: cfg.latitude ?? prev.latitude,
      longitude: cfg.longitude ?? prev.longitude
    }));
    toast.success('已切换当前门店', `顾客端菜单已更新为 ${cfg.name}`);
    // 【2026-11-19 门店独立分类】新店侧边栏分类集与旧店不同：当前选中分类若不在
    // 新店可见集合里，回退到新店第一个分类，避免停在"幽灵分类"上。
    const nextKeys = getStoreCategoryKeys(cfg.id, ORDERED_CATEGORY_KEYS);
    if (!nextKeys.includes(activeCategory)) {
      setActiveCategory((nextKeys[0] || 'popular') as CategoryType);
      setActiveSubCategory('all');
    }
  };

  const deliveryEvaluation = useMemo(() => {
    const activeTruck = getActiveTruckConfig();
    return evaluateDeliveryRange(activeTruck, deliveryAddress, diningMode);
  }, [deliveryAddress, diningMode, truckConfigVersion]);

  // Filter & Multi-Select states
  const [filterOptions, setFilterOptions] = useState<FilterOptions>(INITIAL_FILTER_OPTIONS);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedDishIds, setSelectedDishIds] = useState<Set<string>>(new Set());

  // Active modals & Navigation tabs
  const [selectedDishForDetail, setSelectedDishForDetail] = useState<DishItem | null>(null);
  /** 规格界面里点「专属码」时打开的菜品（与详情弹窗解耦，避免互相盖住） */
  const [qrDishForSheet, setQrDishForSheet] = useState<DishItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isVIPModalOpen, setIsVIPModalOpen] = useState(false);
  // 2026-11-19：首屏新人礼包（商家端不弹；seen 标记 + 已领记录双保险在 shouldShowWelcome 内）
  const [welcomeCouponOpen, setWelcomeCouponOpen] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isCloudbaseModalOpen, setIsCloudbaseModalOpen] = useState(false);
  const [isMessageFormModalOpen, setIsMessageFormModalOpen] = useState(false);
  const [isTableBindModalOpen, setIsTableBindModalOpen] = useState(false);
  /* 【食客堂食预览模式】点菜品开规格窗的统一入口：
     堂食且未绑桌时，同时弹出桌台绑定窗（绑桌窗层级已提到 z-130，盖在规格窗之上）。
     外卖/自提、已绑桌、扫码深链场景不弹。 */
  const openDishSpec = (dish: DishItem) => {
    setSelectedDishForDetail(dish);
    if (diningMode === 'dine_in' && !getCurrentBoundTable() && !tableSession.activeSession) {
      setIsTableBindModalOpen(true);
    }
  };
  const [isCloudbaseConnected, setIsCloudbaseConnected] = useState(false);
  const [cloudbaseAuthUserId, setCloudbaseAuthUserId] = useState<string | undefined>(undefined);
  const [activeNavTab, setActiveNavTab] = useState<NavTabType>(() => {
    const parsed = parseCurrentRoute();
    /* 只有 URL 显式带 tab 段/参数（扫码直达）才直跳；
       根路径裸开时 parsed.tab 默认 'home' 但 tabExplicit=false → 食客端进统一入口页 */
    if (parsed.role === 'customer' && parsed.tabExplicit && parsed.tab) {
      return parsed.tab;
    }
    return currentRole === 'customer' ? 'landing' : 'home';
  });

  // 镜像实例（CCTV 手机舱）挂载后：主动向真实客户端索要当前视口（补帧）
  useEffect(() => {
    if (!IS_MIRROR_EMBED) return;
    const ask = () => syncEngine.broadcast('VIEWPORT_REQUEST', { role: 'customer' });
    const t1 = window.setTimeout(ask, 1200);
    const t2 = window.setTimeout(ask, 4000);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, []);

  // 视口同步（屏幕互通）：当前页面 + 滚动位置 → 广播给对端（CCTV 镜像 / 真实客户端）
  const viewportRemoteRef = React.useRef(false);
  const lastViewportRef = React.useRef<string>('');
  const viewportTimerRef = React.useRef<number | null>(null);
  useEffect(() => {
    if (IS_READONLY_EMBED) return;
    const push = () => {
      if (viewportRemoteRef.current) { viewportRemoteRef.current = false; return; }
      const scroller = (() => {
        const main = document.querySelector('main') as HTMLElement | null;
        if (main && main.scrollHeight > main.clientHeight + 1) return main;
        const win = document.scrollingElement as HTMLElement | null;
        return win || null;
      })();
      // 滚动按「比例」同步：两端宽度/内容高度不同（镜像 338px 更窄→更高），
      // 绝对像素无法 1:1，比例换算才能落在同一相对位置
      const abs = Math.round(scroller ? scroller.scrollTop : window.scrollY);
      const max = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
      const ratio = max > 0 ? Math.min(1, Math.max(0, abs / max)) : 0;
      const payload = {
        navTab: activeNavTab,
        // role 过滤：仅同角色（customer 客户端 ↔ cctv 镜像）互通，避免商家端页面被推给顾客
        role: currentRole === 'customer' || IS_MIRROR_EMBED ? 'customer' : String(currentRole),
        scrollY: abs,
        scrollRatio: ratio,
        ts: Date.now(),
      };
      const key = payload.navTab + '|' + payload.scrollY;
      if (key === lastViewportRef.current) return;
      lastViewportRef.current = key;
      syncEngine.broadcast('VIEWPORT_CHANGED', payload);
      logHere('viewport-push', payload.navTab + ' y=' + payload.scrollY + ' r=' + (payload.scrollRatio || 0).toFixed(2));
    };
    // 页面切换立即推；滚动节流 400ms
    push();
    const onScroll = () => {
      if (viewportTimerRef.current !== null) window.clearTimeout(viewportTimerRef.current);
      viewportTimerRef.current = window.setTimeout(push, 400);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (viewportTimerRef.current !== null) window.clearTimeout(viewportTimerRef.current);
    };
  }, [activeNavTab]);
  const [navHistory, setNavHistory] = useState<NavTabType[]>(() => {
    const parsed = parseCurrentRoute();
    if (parsed.role === 'customer' && parsed.tabExplicit && parsed.tab && parsed.tab !== 'home') {
      return ['landing', parsed.tab];
    }
    /* 入口页作为食客端历史栈起点（与初始 tab 同步） */
    return currentRole === 'customer' ? ['landing'] : ['home'];
  });

  const navigateTo = (tab: NavTabType) => {
    if (tab === 'order_messages') {
      setSynergyInitialRoomMode(undefined);
      setSynergySubViewMode('session_list');
    }
    if (tab === activeNavTab) {
      if (tab === 'order_messages') {
        // 重复点击消息按钮：强制重置为消息主入口（会话列表）
        setSynergyInitialRoomMode(undefined);
        setSynergySubViewMode('session_list');
      }
      return;
    }
    setNavHistory((prev) => {
      if (prev[prev.length - 1] === tab) return prev;
      return [...prev, tab];
    });
    setActiveNavTab(tab);

    // 写入浏览器路由历史，保障浏览器回退/前进正常工作
    syncRouteToBrowser({
      role: currentRole,
      tab,
      orderId: tab === 'tracking' ? (activeTrackingOrderId || undefined) : undefined
    });

    // 全程监听用户流转节点
    if (tab === 'checkout') {
      userJourneyTracker.trackAction(
        'enter_checkout',
        '进入收银台准备结账',
        { cartItemsCount: cart.length, totalCartPrice },
        'checkout'
      );
    } else if (tab === 'cart') {
      userJourneyTracker.trackAction(
        'view_cart',
        '打开选购单抽屉',
        { cartItemsCount: cart.length, totalCartPrice },
        'cart_active'
      );
    } else if (tab === 'tracking') {
      userJourneyTracker.trackAction(
        'view_tracking',
        '查看雷达配送实时轨迹',
        {},
        'completed'
      );
    }
  };

  const handleBackNav = () => {
    if (activeNavTab === 'checkout') {
      userJourneyTracker.trackAction(
        'cancel_checkout',
        '在结算页面未确认支付，点击返回',
        { cartItemsCount: cart.length, totalCartPrice },
        'checkout'
      );
    }
    // 若浏览器有历史状态，优先配合浏览器原生后退
    if (typeof window !== 'undefined' && window.history.length > 1 && navHistory.length > 1) {
      window.history.back();
      return;
    }

    setNavHistory((prev) => {
      if (prev.length <= 1) {
        setActiveNavTab('home');
        syncRouteToBrowser({ role: currentRole, tab: 'home' });
        return ['home'];
      }
      const nextHistory = prev.slice(0, -1);
      const targetTab = nextHistory[nextHistory.length - 1] || 'home';
      setActiveNavTab(targetTab);
      syncRouteToBrowser({ role: currentRole, tab: targetTab });
      return nextHistory;
    });
  };

  const previousNavTab = useMemo(() => {
    if (navHistory.length >= 2) {
      return navHistory[navHistory.length - 2];
    }
    return 'home';
  }, [navHistory]);

  const [activeCategoryBrandModal, setActiveCategoryBrandModal] = useState<CategoryBrandModalConfig | null>(null);
  const [categoryBrandConfigs, setCategoryBrandConfigs] = useState<Record<string, CategoryBrandModalConfig>>(() =>
    getCategoryBrandConfigs()
  );

  useEffect(() => {
    const unsub = subscribeCategoryBrandConfigs((newConfigs) => {
      setCategoryBrandConfigs(newConfigs);
    });
    return unsub;
  }, []);

  // 全程监听食客端端操作行为会话（embed 预览会话内跳过，降低主线程占用）
  useEffect(() => {
    if (IS_READONLY_EMBED) return;
    userJourneyTracker.initCurrentSession(userProfile?.nickname || '先锋食客');
    userJourneyTracker.generateMockSessionsIfEmpty();
  }, []);

  const [merchantActiveTab, setMerchantActiveTab] = useState<string>(() => {
    const parsed = parseCurrentRoute();
    if (parsed.merchantTab) return parsed.merchantTab;
    const cached = safeGetStorage<string>('obsidian_merchant_active_tab', 'tables');
    // 【2026-11-19 归一批次一】缓存可能携带已下线 tab id（如 sentinel），非法值回落 tables 防白屏
    return isValidMerchantTab(cached) ? cached : MERCHANT_FALLBACK_TAB;
  });

  // 角色端视图保活生命周期管理（Keep-Alive）：避免多端来回切换时 DOM 被销毁重挂载而导致视觉标签与滚动位置重置
  const [mountedRoles, setMountedRoles] = useState<Record<UserRole, boolean>>(() => ({
    /** 【2026-11-21】后台入口不预挂客食端（详见客食端容器注释）。 */
    customer: currentRole === 'customer',
    merchant: currentRole === 'merchant',
    rider: currentRole === 'rider',
    platform: currentRole === 'platform'
  }));

  useEffect(() => {
    setMountedRoles((prev) => {
      if (prev[currentRole]) return prev;
      return { ...prev, [currentRole]: true };
    });
  }, [currentRole]);

  // 监听浏览器原生前进/后退 (PopState/Hash) 与多端深链 (SPA Router Patch)
  useEffect(() => {
    const unbind = initRouterPatch((route: AppRouteLocation) => {
      if (route.role && route.role !== currentRole) {
        if (route.role === 'merchant' && !isMerchantLoggedIn()) {
          setTargetAuthRole('merchant');
          setAuthGateRole('merchant');
          return;
        }
        if (route.role === 'rider' && !isRiderLoggedIn()) {
          setTargetAuthRole('rider');
          setAuthGateRole('rider');
          return;
        }
        if (route.role === 'platform' && !isPlatformAuthorized()) {
          setIsPlatformAuthModalOpen(true);
          return;
        }
        setCurrentRole(route.role);
        persistUserRole(route.role);
      }

      if (route.role === 'customer' && route.tabExplicit && route.tab) {
        setActiveNavTab(route.tab);
        setNavHistory((prev) => (prev[prev.length - 1] === route.tab ? prev : [...prev, route.tab]));
      } else if (route.role === 'customer' && !route.tabExplicit) {
        /* 裸根路径（无显式 tab）：浏览器后退/前进回到它时对应点餐页 home；
           首次加载的默认 landing 由初始 state 决定，不受此分支影响。 */
        setActiveNavTab('home');
        setNavHistory(['home']);
      }
      if (route.merchantTab) {
        setMerchantActiveTab(route.merchantTab);
      }
      if (route.orderId) {
        setActiveTrackingOrderId(route.orderId);
      }
      if (route.table) {
        setDiningMode('dine_in');
      }
    });

    return unbind;
  }, [currentRole]);

  // 初次挂载时将解析出的合法深链参数安全同步回写地址栏
  useEffect(() => {
    const current = parseCurrentRoute();
    syncRouteToBrowser(current, { replace: true });
  }, []);

  // 「菜单界面与活动轮播」模块已下线：一次性清除其本地残留数据（用户确认不保留）
  useEffect(() => {
    try {
      localStorage.removeItem('obsidian_menu_design_system_v2');
    } catch {
      // ignore
    }
  }, []);

  // Ensure page resets to top whenever switching navigation tabs to prevent scroll overflow offsets
  const mainScrollContainerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainScrollContainerRef.current) {
      mainScrollContainerRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeNavTab]);

  const menuSectionRef = useRef<HTMLDivElement>(null);

  // Initialize Tencent CloudBase
  useEffect(() => {
    let isMounted = true;

    // 0. 启动数据治理子系统（幂等）：IndexedDB 持久化、历史存证补链、
    //    持久化出口写入网关（覆盖率 100%）、网关一致性自检
    initGovernance();

    // 0.1 启动跨设备实时通道（幂等，不阻塞界面）。
    //      身份解析与云通道就绪均可能失败，降级为 device_local 是合法状态，
    //      因此这里不 await —— 失败也不能挡住应用启动。
    //      embed 预览实例不启动（避免双份 WebSocket / 健康定时器 / 出箱写盘）。
    if (!IS_READONLY_EMBED) {
      void initRealtimeTransport().catch((err) => {
        console.warn('[Realtime] 实时通道启动异常（降级本地总线）:', err);
      });
    }

    // 0.2 【2026-11-20】补推上次会话没送出去的沽清意图（关页/断网时残留的 pending），
    //      并挂联网自动重试。沽清通道的失败不再依赖「商家再点一次」才恢复。
    //      includeParked：启动与联网都是稀缺机会，连已暂停自动重试的条目也再试一次。
    void flushPendingAvailabilityPatches({ includeParked: true }).catch(() => {});
    const onOnline = () => { void flushPendingAvailabilityPatches({ includeParked: true }).catch(() => {}); };
    window.addEventListener('online', onOnline);

    // 1. 匿名鉴权连接
    ensureCloudbaseAuth()
      .then((authRes) => {
        if (!isMounted) return;
        if (authRes.success) {
          setIsCloudbaseConnected(true);
          setCloudbaseAuthUserId(authRes.userId);
          console.log('[TCB] 腾讯云开发后台连接成功! 环境:', TCB_ENV_ID, 'UID:', authRes.userId);
          // 登录态就绪后强制重新解析身份，把 participantId 从
          // 设备指纹派生值升级为云端 uid 派生值（否则换设备会丢失桌台成员身份）
          if (!IS_READONLY_EMBED) {
            void initRealtimeTransport({ force: true }).catch((err) => {
              console.warn('[Realtime] 身份重绑定失败（保持设备内有效模式）:', err);
            });
          }
        }
      })
      .catch((err) => {
        console.warn('[TCB] 鉴权初始化异常 (降级本地模式):', err);
      });

    // 2. 从云端拉取菜品（主通道：PostgREST；TCB 停服仅作回退）
    if (DOMAIN_CLOUD_ENABLED) {
      void pullDishes().then(async (res) => {
        if (!isMounted) return;
        if (!res.ok) {
          // 【2026-11-20 菜品污染修复】拉取失败时不再置位云端就绪、不建立本地基线
          // → 本次会话对云端菜品只读不上行（1696 行闸门拦截）。
          // 原行为：失败也 commitSnapshot + 置位 ready，随后 ensureDishBarcodes/rematchAllDishImages
          // 造成的 JSON 差异会把本地兜底/缓存里的演示菜以 available=true upsert 上云 —— 菜品莫名多出来被上架的复发机制。
          // 代价：云端不可达期间商家菜品改动只落 localStorage，恢复后刷新页面由正常差异上行补推。
          return;
        }
        if (res.rows.length > 0) {
          setDishes(
            applyAvailabilityOverrides(
              applyDishFieldOverrides(rematchAllDishImages(ensureDishBarcodes(res.rows)), activeTruckIdRef.current),
              activeTruckIdRef.current
            )
          );
          // 云端内容即基线：记入快照，后续只推真正变化的菜品
          for (const d of res.rows) dishesPushedRef.current.set(d.id, JSON.stringify(d));
        } else {
          // 云端可达但空表 → 用当前本地菜品播种，并把这批记为基线
          const seed = dishesRef.current;
          const pushed = await pushDishes(seed);
          if (pushed.ok) commitSnapshot(dishesPushedRef.current, seed);
        }
        // 播种（或确认云端已有数据）结束才解放上行闸门，见 dishesSeedDoneRef 声明处注释
        dishesSeedDoneRef.current = true;
        dishesCloudReadyRef.current = true;

        // 【2026-11-20】加载期对账：把本地沽清覆盖层与云端 available 比一遍。
        // 只对账云端真有的菜（res.rows），本地多出来的菜不在此列——它们属于主数据问题。
        // 这条是「上次 PATCH 静默失败」的历史欠账清理通道：换了设备/清了缓存也能自愈。
        if (res.rows.length > 0) {
          try { reconcileAvailabilityToCloud(res.rows); } catch (err) {
            console.warn('[DishAvailability] 加载期对账异常（不影响菜单渲染）:', err);
          }
        }
      });
    } else {
      fetchDishesFromCloud()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.fromCloud && res.dishes && res.dishes.length > 0) {
          setDishes(applyDishFieldOverrides(applyAvailabilityOverrides(res.dishes, activeTruckIdRef.current), activeTruckIdRef.current));
        }
      })
      .catch((err) => {
        console.warn('[TCB] 拉取菜品异常 (使用本地菜品):', err);
      });
    }

    // 2.5 从云端拉取当前用户券包（云端有数据 → 落本地并广播；空/不可达 → 保持本地）
    if (DOMAIN_CLOUD_ENABLED && !IS_READONLY_EMBED) {
      /* 【P0-C2】无登录用户不拉云端券包，避免假 uid 把陌生云端数据带到本地 */
      const uid = profileRef.current?.uid;
      if (!uid) {
        settleUserCouponCloudBaseline(getUserCouponRecords());
      } else void pullUserCoupons(uid).then((res) => {
        if (!isMounted) return;
        if (!res.ok) {
          // 云不可达：以当前本地记录建立基线（不上行）。这样用户后续的真实操作仍能推云，
          // 而启动期「读后回写」的种子数据不会被误判为用户新增推上云。
          settleUserCouponCloudBaseline(getUserCouponRecords());
          return;
        }
        // 无论云端有数据还是空表，都以云端结果为准建立基线：
        // 空表时基线为空，此后本地新增即真实新增；非空时避免「拉下来再推回去」的回声。
        markUserCouponCloudBaseline(res.rows);
        if (res.rows.length === 0) return;
        saveUserCouponRecords(res.rows);
        try {
          window.dispatchEvent(
            new StorageEvent('storage', {
              key: USER_COUPONS_KEY,
              newValue: localStorage.getItem(USER_COUPONS_KEY) || '',
              storageArea: window.localStorage,
              bubbles: true
            })
          );
        } catch {
          // 忽略：广播失败不影响本地数据
        }
      });
    }

    // 3. 从云端拉取订单
    fetchOrdersFromCloud()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.fromCloud && res.orders && res.orders.length > 0) {
          setOrders(deduplicateOrders(res.orders));
        }
      })
      .catch((err) => {
        console.warn('[TCB] 拉取订单异常 (使用本地订单):', err);
      });

    // 3.5 从腾讯云拉取餐车位置与主信息（若云端尚无则自动兜底并建档）
    fetchTruckLocationsFromCloud()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.configs && res.configs.length > 0) {
          setTruckConfigVersion((v) => v + 1);
          const active = getActiveTruckConfig();
          if (active) {
            setTruck((prev) => ({
              ...prev,
              currentLocationName: active.locationName || prev.currentLocationName,
              latitude: active.latitude ?? prev.latitude,
              longitude: active.longitude ?? prev.longitude
            }));
          }
        }
      })
      .catch((err) => {
        console.warn('[TCB] 拉取餐车位置异常 (使用本地配置):', err);
      });

    fetchTruckInfoFromCloud()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.truck) {
          setTruck((prev) => ({
            ...prev,
            ...res.truck
          }));
          if (res.truck.id) {
            SandboxStorageGuard.updateContext({ truckId: res.truck.id });
          }
        }
      })
      .catch((err) => {
        console.warn('[TCB] 拉取餐车信息异常 (使用本地资料):', err);
      });

    // 4. 无密码智能硬件指纹自动匹配登录 / 新设备自动建档
    performAutoLogin()
      .then((authResult) => {
        if (!isMounted) return;
        if (authResult.success && authResult.user) {
          setUserProfile(authResult.user);
          // 注入沙箱上下文隔离凭据
          SandboxStorageGuard.updateContext({
            userId: authResult.user.uid,
            role: currentRole
          });
          // 如果用户有默认地址，自动同步为当前选中的配送地址
          const defaultAddr = authResult.user.addresses?.find((a) => a.isDefault);
          if (defaultAddr) {
            setDeliveryAddress(`${defaultAddr.address} ${defaultAddr.detail}`);
          }
          if (authResult.isNewUser) {
            console.log(`[智能免密] 识别到新设备 (${authResult.hardwareHash})，已自动创建账户:`, authResult.user.uid);
          } else {
            console.log(`[智能免密] 硬件指纹命中 (${authResult.hardwareHash})，已自动免密登录:`, authResult.user.uid);
          }
        }
      })
      .catch((err) => {
        console.warn('[TCB] 自动登录引擎异常 (使用本地资料保底):', err);
        fetchUserProfileFromCloudFunction()
          .then((res) => {
            if (!isMounted) return;
            if (res.success && res.profile) {
              setUserProfile(res.profile);
            }
          })
          .catch(() => {});
      });

    // 5. 实时监听订单与餐车位点变动（三端同步）
    //    embed 预览实例不参与：不注册 storage 监听、不连云端 watch WebSocket，
    //    仅一次性读取本地快照，防止与宿主形成跨文档回声循环（性能杀手）。
    let watcher: { close: () => void } | null = null;
    let truckWatcher: { close: () => void } | null = null;
    if (!IS_READONLY_EMBED) {
      watcher = watchCloudOrders((liveOrders) => {
        if (!isMounted) return;
        if (liveOrders && liveOrders.length > 0) {
          setOrders(liveOrders);
          syncEngine.broadcast('ORDERS_CHANGED', liveOrders);
        }
      });

      truckWatcher = watchTruckLocations((liveConfigs) => {
        if (!isMounted) return;
        setTruckConfigVersion((v) => v + 1);
        const active = liveConfigs.find((t) => t.id === truck.id || t.id === 'truck-01') || liveConfigs[0];
        if (active) {
          setTruck((prev) => ({
            ...prev,
            currentLocationName: active.locationName || prev.currentLocationName,
            latitude: active.latitude ?? prev.latitude,
            longitude: active.longitude ?? prev.longitude
          }));
        }
      });
    }

    // 6. 订阅五层同步总线 (L5 跨标签页 / 跨端广播监听) —— embed 预览实例不参与
    let unsubSync: (() => void) | null = null;
    if (!IS_READONLY_EMBED) {
      unsubSync = syncEngine.subscribe((event) => {
        if (!isMounted) return;
        if (event.type === 'ORDERS_CHANGED' && event.data && Array.isArray(event.data)) {
          setOrders(event.data);
        } else if (event.type === 'VIEWPORT_REQUEST' && event.data && typeof event.data === 'object') {
          // 新实例索要当前视口 → 回推一次（补帧：历史事件新实例收不到）
          const req = event.data as { role?: string };
          const myRole = currentRole === 'customer' || IS_MIRROR_EMBED ? 'customer' : String(currentRole);
          if (event.sourceId !== getSyncClientId() && req.role === myRole) {
            const sc = (() => {
              const m = document.querySelector('main') as HTMLElement | null;
              if (m && m.scrollHeight > m.clientHeight + 1) return m;
              return document.scrollingElement as HTMLElement | null;
            })();
            const abs2 = Math.round(sc ? sc.scrollTop : window.scrollY);
            const max2 = sc ? sc.scrollHeight - sc.clientHeight : 0;
            syncEngine.broadcast('VIEWPORT_CHANGED', {
              navTab: activeNavTab,
              role: myRole,
              scrollY: abs2,
              scrollRatio: max2 > 0 ? Math.min(1, Math.max(0, abs2 / max2)) : 0,
              ts: Date.now(),
            });
          }
        } else if (event.type === 'VIEWPORT_CHANGED' && event.data && typeof event.data === 'object') {
          // 视口同步：跳到同一页面 + 滚到同一位置（屏幕内容互通）
          if (event.sourceId !== getSyncClientId()) {
            logHere('viewport-recv', String((event.data as { navTab?: string }).navTab || ''));
            const d = event.data as { navTab?: string; scrollY?: number; scrollRatio?: number; role?: string };
            const myRole = currentRole === 'customer' || IS_MIRROR_EMBED ? 'customer' : String(currentRole);
            if (d.role && d.role !== myRole) return; // 跨角色不通（商家端 ≠ 顾客端）
            {
            if (d.navTab && d.navTab !== activeNavTab) {
              viewportRemoteRef.current = true;
              setActiveNavTab(d.navTab as NavTabType);
            }
            if (typeof d.scrollY === 'number' || typeof d.scrollRatio === 'number') {
              viewportRemoteRef.current = true;
              const main2 = document.querySelector('main') as HTMLElement | null;
              const target = main2 && main2.scrollHeight > main2.clientHeight + 1 ? main2 : (document.scrollingElement as HTMLElement | null);
              if (target) {
                const max2 = target.scrollHeight - target.clientHeight;
                const top = typeof d.scrollRatio === 'number' && max2 > 0
                  ? Math.round(d.scrollRatio * max2)
                  : (d.scrollY || 0);
                target.scrollTop = top;
              }
              window.scrollTo({ top: d.scrollY || 0, behavior: 'auto' });
            }
            }
          }
        } else if (event.type === 'CART_CHANGED' && event.data && Array.isArray(event.data)) {
          // 购物车跨端同步：忽略自己发出的广播；远端来源标记为「不回播」（防回声循环）
          if (event.sourceId !== getSyncClientId()) {
            logHere('cart-recv', (event.data as CartItem[]).length + ' items');
            cartFromRemoteRef.current = true;
            // 跨端广播同样按 cartItemId 合并：保留本地独有项与他人的 ownerLeft 标记
            setCart((prev) => mergeCartItems(prev, event.data as CartItem[]));
          }
        } else if (event.type === 'DISHES_CHANGED' && event.data && Array.isArray(event.data)) {
          setDishes(applyDishFieldOverrides(applyAvailabilityOverrides(event.data, activeTruckIdRef.current), activeTruckIdRef.current));
        } else if (event.type === 'OUTBOX_DRAINED') {
          fetchOrdersFromCloud().then((res) => {
            if (res.orders && res.orders.length > 0 && isMounted) {
              setOrders(res.orders);
            }
          });
        }
      });
    }

    // 6.2 embed 预览实例：菜品/店铺信息单向实时同步（只听 storage、永不回写）。
    //     订单的单向同步由 watchCloudOrders 的 embed 分支负责。
    let unsubEmbedSync: (() => void) | null = null;
    if (IS_READONLY_EMBED) {
      const handleEmbedStorage = (e: StorageEvent) => {
        if (!isMounted || !e.newValue) return;
        try {
          if (e.key === 'obsidian_truck_dishes') {
            const parsed = JSON.parse(e.newValue);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setDishes(applyAvailabilityOverrides(applyDishFieldOverrides(rematchAllDishImages(ensureDishBarcodes(parsed)), activeTruckIdRef.current), activeTruckIdRef.current));
            }
          } else if (e.key === 'obsidian_truck_info') {
            const parsed = JSON.parse(e.newValue);
            if (parsed && typeof parsed === 'object') {
              setTruck(parsed as TruckInfo);
            }
          } else if (e.key === 'obsidian_truck_location_configs') {
            setTruckConfigVersion((v) => v + 1);
            const active = getActiveTruckConfig();
            if (active) {
              setTruck((prev) => ({
                ...prev,
                currentLocationName: active.locationName || prev.currentLocationName,
                latitude: active.latitude ?? prev.latitude,
                longitude: active.longitude ?? prev.longitude
              }));
            }
          }
        } catch {
          // ignore
        }
      };
      window.addEventListener('storage', handleEmbedStorage);
      unsubEmbedSync = () => window.removeEventListener('storage', handleEmbedStorage);
    }

    return () => {
      isMounted = false;
      window.removeEventListener('online', onOnline);
      if (watcher) watcher.close();
      if (truckWatcher) truckWatcher.close();
      if (unsubSync) unsubSync();
      if (unsubEmbedSync) unsubEmbedSync();
    };
  }, []);

  // Synchronize orders to secure local storage & sync engine whenever changed
  // embed 预览实例只读不写：写入共享键会向宿主派发 storage 事件（回声循环源头之一）
  useEffect(() => {
    if (IS_READONLY_EMBED) return;
    safeSetStorage('obsidian_truck_orders', orders);
    notifyOrdersChanged(orders);
    // 【2026-11-09 实时同步】订单状态变更 → 其它标签页 / 顾客手机端立即刷新订单卡片
    // 统一挂在这里：接单/出餐/完成/取消/退款全部走 orders state，一处覆盖所有路径
    publishDomainChange('orders', { orders });
  }, [orders]);

  // Synchronize dishes to secure local storage & sync engine whenever changed
  // 2026-11-08 追加：差异上行云 PostgREST —— 只推新增/内容变化的菜品，避免每次 state 变都全量 11 条
  // 云拉取未完成前不上行：否则会把本地种子抢先推上去，与「云端空 → 播种」逻辑打架
  // 【2026-11-09 实时同步】菜品「主数据」签名：name/price/category/图片/描述变化才广播。
  // 刻意排除 available —— 沽清/上架走覆盖层（dishes 域），否则每次沽清都会重播 141 条菜品。
  const lastMenuSigRef = useRef<string>('');
  /**
   * 菜品主数据签名：只比 name/price/category/图片/描述，排除 available（沽清走覆盖层）。
   * 用 function 声明而非 const 箭头：函数声明会提升，订阅回调（定义在更前方）也能安全引用。
   */
  function menuSignatureOf(list: typeof dishes): string {
    return list
      /* 【简介富文本】签名纳入 segments 内容与拼合纯文本：只改简介/标签也会广播+落盘+上行 */
      .map((d) => `${d.id}|${d.name}|${d.price}|${d.category}|${(d as { imageUrl?: string }).imageUrl || ''}|${d.description || ''}|${JSON.stringify(d.descriptionSegments || [])}`)
      .join(';');
  }
  useEffect(() => {
    if (IS_READONLY_EMBED) return;
    // 【2026-11-20】落盘结果不再丢弃：配额超限时 safeSetStorage 返回 false，
    // 原实现忽略返回值 → 「改完刷新就回退」且控制台无任何提示。
    const persisted = safeSetStorage('obsidian_truck_dishes', dishes);
    if (!persisted) reportDishPersistFailure(dishes);

    // 【2026-11-09 实时同步】菜品「主数据」广播 —— 必须放在云计算早退之前，
    // 否则云拉取未定论（弱网下可能一直不 ready）时改价永远广播不出去。
    // 只比 name/price/category/图片/描述，排除 available（沽清走覆盖层），
    // 避免每次沽清都重播 141 条菜品。
    {
      const menuSig = menuSignatureOf(dishes);
      if (menuSig !== lastMenuSigRef.current) {
        const first = lastMenuSigRef.current === '';
        lastMenuSigRef.current = menuSig;
        // 首帧（本地初始化）不广播，避免把种子数据覆盖其它端
        if (!first) publishDomainChange('menu', { dishes });
      }
    }

    // 云拉取/播种未定论前一律不上行（见 dishesSeedDoneRef 注释：否则会与播种并发互覆）
    if (!DOMAIN_CLOUD_ENABLED || !dishesSeedDoneRef.current || !dishesCloudReadyRef.current) return;
    const changed = diffChanged(dishesPushedRef.current, dishes);
    if (changed.length === 0) return;
    void pushDishes(changed).then((res) => {
      if (res.ok) commitSnapshot(dishesPushedRef.current, changed);
    });
  }, [dishes]);

  /**
   * 【2026-11-18 修复 · 沽清广播】
   * 原实现的问题：菜单「主数据」签名刻意排除了 available（避免每次沽清重播 141 条），
   * 但没有任何其它通道补上沽清广播 → 商家在 B 端沽清后，A 端（另一台设备/顾客手机）
   * 只能靠刷新时从云端拉取才能看到，表现为"广播失效/必须手动刷新"。
   *
   * 这里独立比对 available 快照，变化时三路同时发：
   *   ① 本机覆盖层 setAvailabilityOverride（同浏览器顾客端立即生效）
   *   ② publishDomainChange('dishes', { availability })（BroadcastChannel + WS 跨设备）
   *   ③ 同页总线 DISH_PRICE_CHANGED（食客端视图联动）
   */
  const lastAvailabilitySnapshotRef = useRef<Record<string, boolean> | null>(null);
  useEffect(() => {
    const snapshot: Record<string, boolean> = {};
    dishes.forEach((d) => {
      snapshot[d.id] = d.available !== false;
    });
    const prev = lastAvailabilitySnapshotRef.current;
    lastAvailabilitySnapshotRef.current = snapshot;
    if (!prev) return; // 首帧只建档，不广播（避免种子覆盖其它端）

    const changed: Record<string, boolean> = {};
    Object.keys(snapshot).forEach((id) => {
      if (prev[id] !== undefined && prev[id] !== snapshot[id]) changed[id] = snapshot[id];
    });
    const changedIds = Object.keys(changed);
    if (changedIds.length === 0) return;

    /* 【2026-11-30 拆除回声放大器】dishes.available 变化是沽清操作的**结果**，
       源头（矩阵按钮/批量/抽屉/门店面板）已各自写按车覆盖层 + dish_store_settings 并广播。
       这里若再写覆盖层会写错车（activeTruckIdRef 是食客端浏览车，非商家管理车），
       裸键广播还会经 mergeRemoteOverrides 把裸键污染进存储——实测切车后沽清不一致的根因之一。
       现仅保留同页 DISH_PRICE_CHANGED 联动（不落任何键）。 */
    try {
      reactiveSyncBus.publish('DISH_PRICE_CHANGED', {
        dishId: changedIds[0],
        isSoldOut: changed[changedIds[0]] === false,
        operator: 'merchant'
      });
    } catch {
      /* 总线异常静默 */
    }
  }, [dishes]);

  // Synchronize truck (店铺/餐车信息) to secure local storage whenever changed
  useEffect(() => {
    if (IS_READONLY_EMBED) return;
    saveTruckInfo(truck);
  }, [truck]);

  // 【2026-11-23 实时兜底·第三道保险】WS 断连或广播丢回执期间，任何本地手段都收不到
  // 跨设备事件 → 定时/回页/网络恢复时从云端拉一次菜品做对账（15s 节流，仅前台可见时执行）。
  // 这是「任何操作立即更新」的最终防线：三通道全失效时，最多滞后一个对账周期。
  const lastReconcileAtRef = useRef(0);
  const reconcileDishesFromCloud = useCallback(async (reason: string) => {
    if (IS_READONLY_EMBED) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (now - lastReconcileAtRef.current < 15000) return;
    lastReconcileAtRef.current = now;
    try {
      const res = await pullDishes();
      if (!res.ok || res.rows.length === 0) return;
      setDishes(applyAvailabilityOverrides(res.rows, activeTruckIdRef.current));
      try { console.info(`[realtime] 云端对账完成(${reason})：${res.rows.length} 道菜品`); } catch { /* ignore */ }
    } catch { /* 静默：下一周期再试 */ }
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      const d = getRealtimeDiag();
      const broken = !isRealtimeConnected() || d.lastPublishAt > d.lastEchoAt;
      if (broken) void reconcileDishesFromCloud(broken ? 'ws异常' : '定时对账');
    }, 30000);
    const onVis = () => {
      if (document.visibilityState === 'visible' && !isRealtimeConnected()) {
        void reconcileDishesFromCloud('回页补拉');
      }
    };
    const onOnline = () => { void reconcileDishesFromCloud('网络恢复'); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);

    // 沽清云端补推「停车」告警：5 分钟节流，避免批量失败时连环弹窗
    let lastParkedToastAt = 0;
    const onParked = (e: Event) => {
      const now = Date.now();
      if (now - lastParkedToastAt < 300000) return;
      lastParkedToastAt = now;
      const detail = (e as CustomEvent<{ pendingCount?: number; lastError?: string | null }>).detail || {};
      toast.warning(
        `沽清/上架有 ${detail.pendingCount ?? '?'} 条改动暂未保存到云端（网络原因），已保留本地并在恢复后自动补推`
      );
    };
    window.addEventListener('obsidian_dish_patch_parked', onParked);

    // 诊断面板「立即对账」按钮 → 触发云端补拉
    const onManualReconcile = () => { void reconcileDishesFromCloud('手动触发'); };
    window.addEventListener('obsidian_rt_reconcile', onManualReconcile);

    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('obsidian_dish_patch_parked', onParked);
      window.removeEventListener('obsidian_rt_reconcile', onManualReconcile);
    };
  }, [reconcileDishesFromCloud]);

  // 监听版本回滚引擎:菜单/订单数据被回滚到历史版本后，从本地权威键重载进 React state
  useEffect(() => {
    // 修复(P0)：本 effect 内原引用上层 effect 的 isMounted（跨作用域 → TS2304），
    // 导致云端版本清理后拉取档案的 Promise 内抛 ReferenceError，
    // 被 .catch(() => {}) 静默吞掉 → 用户档案永不刷新。此处补本 effect 自有挂载标志。
    let alive = true;
    const handleDataRestored = (e: Event) => {
      const detail = (e as CustomEvent<{ module?: string; fullRestore?: boolean }>).detail || {};
      if (!detail.module || detail.module === 'dishes' || detail.fullRestore) {
        // 【2026-11-20 菜品污染修复】兜底改空数组，版本回滚恢复时不再注入演示菜
        const fresh = safeGetStorage<DishItem[]>('obsidian_truck_dishes', []);
        setDishes(
          applyAvailabilityOverrides(
            applyDishFieldOverrides(
              rematchAllDishImages(ensureDishBarcodes(Array.isArray(fresh) ? fresh : [])),
              activeTruckIdRef.current
            ),
            activeTruckIdRef.current
          )
        );
      }
      if (!detail.module || detail.module === 'orders' || detail.fullRestore) {
        const freshOrders = safeGetStorage<Order[]>('obsidian_truck_orders', []);
        setOrders(deduplicateOrders(freshOrders));
      }
    };
    window.addEventListener('obsidian_data_restored', handleDataRestored);

    // FIX(审计P0): 补订商家业务引擎已派发但无人消费的 CustomEvent，
    // 解决"商家端改单/改菜后，同标签页已挂载的食客/商家视图不即时刷新"问题。
    const handleDishesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<DishItem[]>).detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setDishes(applyDishFieldOverrides(applyAvailabilityOverrides(rematchAllDishImages(detail), activeTruckIdRef.current), activeTruckIdRef.current));
      } else {
        // 【2026-11-20 菜品污染修复】兜底改空数组，不再注入演示菜
        const fresh = safeGetStorage<DishItem[]>('obsidian_truck_dishes', []);
        setDishes(
          applyDishFieldOverrides(
            applyAvailabilityOverrides(
              rematchAllDishImages(Array.isArray(fresh) ? fresh : []),
              activeTruckIdRef.current
            ),
            activeTruckIdRef.current
          )
        );
      }
    };
    const handleOrdersUpdated = (e: Event) => {
      const detail = (e as CustomEvent<Order[]>).detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setOrders(deduplicateOrders(detail));
      } else {
        const freshOrders = safeGetStorage<Order[]>('obsidian_truck_orders', []);
        setOrders(deduplicateOrders(freshOrders));
      }
    };
    window.addEventListener('obsidian_dishes_updated', handleDishesUpdated);
    window.addEventListener('obsidian_orders_updated', handleOrdersUpdated);

    // 监听版本自动清理事件：从云端实时全量拉取最新用户资料与订单
    const handleVersionPurged = () => {
      console.log('[App] 捕获版本清理与云端就绪事件，正在从云端实时拉取权威档案...');
      fetchUserProfileFromCloudFunction()
        .then((res) => {
          if (res.success && res.profile && alive) {
            setUserProfile(res.profile);
          }
        })
        .catch(() => {});
    };
    window.addEventListener('urban-radar:version-purged', handleVersionPurged);

    return () => {
      alive = false;
      window.removeEventListener('obsidian_data_restored', handleDataRestored);
      window.removeEventListener('obsidian_dishes_updated', handleDishesUpdated);
      window.removeEventListener('obsidian_orders_updated', handleOrdersUpdated);
      window.removeEventListener('urban-radar:version-purged', handleVersionPurged);
    };
  }, []);

  // 6.3 权威云端用户实时订阅 (Realtime Watcher: 余额、积分、会员等级与订单状态实时推送)
  useEffect(() => {
    if (!userProfile?.uid || userProfile.uid === 'guest') return;
    const unsub = subscribeLiveUserProfile(userProfile.uid, (liveProfile) => {
      setUserProfile((prev) => ({
        ...prev,
        ...liveProfile
      }));
    });
    return () => {
      unsub();
    };
  }, [userProfile?.uid]);

  // Initialize Global Hardware Barcode Scanner Engine
  useEffect(() => {
    globalScannerEngine.init(() => ({
      dishes,
      orders,
      tables: INITIAL_TABLES
    }));

    const unsubscribe = globalScannerEngine.subscribe((result) => {
      // If in customer role, trigger smart cart addition or perk activation
      if (currentRole === 'customer') {
        if (result.type === 'dish' && result.matchedData) {
          const dish = result.matchedData as DishItem;
          if (dish.available) {
            setCart((prev) => {
              const existing = prev.find((item) => item.dish.id === dish.id);
              if (existing) {
                return prev.map((item) =>
                  item.dish.id === dish.id
                    ? stampCartItem({ ...item, quantity: item.quantity + 1 }, 'qty')
                    : item
                );
              }
              return [
                ...prev,
                stampCartItem(
                  {
                    cartItemId: `cart-${dish.id}-${Date.now()}`,
                    dish,
                    quantity: 1,
                    selectedOptions: {},
                    calculatedPrice: dish.price
                  },
                  'add'
                )
              ];
            });
            toast.success(`[扫码枪] 已自动加入购物车`, `${dish.name} · ¥${dish.price.toFixed(2)}`);
          } else {
            toast.warning(`[扫码枪] 该菜品已沽清`, `${dish.name} 暂不可点`);
          }
        } else if (result.type === 'member') {
          setIsVIPActive(true);
          toast.success(`[扫码枪] 识别会员身份`, `${result.title} · VIP 9折特权已激活！`);
        } else if (result.type === 'coupon') {
          toast.success(`[扫码枪] 优惠券核销成功`, `${result.title} · 下单立减 ¥10！`);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [dishes, orders, currentRole, toast]);

  // Role selection handler: 骑手端和商家端账号登录必须通过手机号，设备绑定的指纹信息不变
  const handleSelectRole = (role: UserRole) => {
    if (role === 'merchant') {
      if (!isMerchantLoggedIn()) {
        setTargetAuthRole('merchant');
        // 统一路由登录：进入全屏登录门，而非弹窗
        setAuthGateRole('merchant');
        return;
      }
      switchTier('L3');
    } else if (role === 'rider') {
      if (!isRiderLoggedIn()) {
        setTargetAuthRole('rider');
        setAuthGateRole('rider');
        return;
      }
      switchTier('L4');
    } else if (role === 'platform') {
      if (!isPlatformAuthorized()) {
        setIsPlatformAuthModalOpen(true);
        return;
      }
      switchTier('L1');
    } else if (role === 'customer') {
      switchTier('CUSTOMER');
    }
    setCurrentRole(role);
    persistUserRole(role);
    syncRouteToBrowser({ role, tab: activeNavTab });
  };

  const handleStaffRiderAuthSuccess = (
    session: MerchantSession | RiderSession,
    authenticatedRole?: AuthGateRole
  ) => {
    // 自动类型辨识，杜绝角色混淆
    const isMerchant = authenticatedRole
      ? authenticatedRole === 'merchant'
      : 'staffNo' in session;

    if (isMerchant) {
      const mSession = session as MerchantSession;
      setMerchantSession(mSession);
      setCurrentRole('merchant');
      setTargetAuthRole('merchant');
      persistUserRole('merchant');
      switchTier('L3');
      syncCascadeIdentityFromSession(mSession, 'merchant');
      syncRouteToBrowser({ role: 'merchant' });
      toast.success(`商户工作台已核验登入：${mSession.name} (${mSession.roleTitle})`);
    } else {
      const rSession = session as RiderSession;
      setRiderSession(rSession);
      setCurrentRole('rider');
      setTargetAuthRole('rider');
      persistUserRole('rider');
      switchTier('L4');
      syncCascadeIdentityFromSession(rSession, 'rider');
      syncRouteToBrowser({ role: 'rider' });
      toast.success(`骑士专送工作台已核验登入：${rSession.name} (${rSession.levelTitle})`);
    }
    setAuthGateRole(null);
  };

  // Toggle dish available state for merchant portal
  const handleToggleDishAvailability = (dishId: string) => {
    const target = dishes.find((d) => d.id === dishId);
    if (target) {
      const nextState = !target.available;
      setAvailabilityOverride(dishId, nextState);
      toast.info(nextState ? `已上架: ${target.name}` : `已下架: ${target.name}`);
      // FIX(审计P0): 上/下架属售罄状态变更，广播给食客端菜单与购物车实时联动
      try {
        reactiveSyncBus.publish('DISH_PRICE_CHANGED', {
          dishId,
          isSoldOut: !nextState,
          operator: 'merchant'
        });
      } catch {
        // 总线异常静默降级
      }
    }
    setDishes((prev) =>
      prev.map((d) => {
        if (d.id === dishId) {
          return { ...d, available: !d.available };
        }
        return d;
      })
    );
  };

  // Dining Mode Change
  const handleDiningModeChange = (mode: DiningMode) => {
    setDiningMode(mode);
    const activeTruckStatus = getTruckBusinessStatus(truck.id || 'truck-01');

    if (!activeTruckStatus.isOpen) {
      toast.warning('当前餐车已打烊', `${activeTruckStatus.closeReason || '暂停接单中'}，预计恢复：${activeTruckStatus.reopenTime}`);
      return;
    }

    if (mode === 'delivery') {
      if (activeTruckStatus.deliveryOpen === false) {
        toast.warning('当前餐车已暂停外卖专送', '该站台暂未开放外送接单，下单前请切换堂食或自提');
      } else if (deliveryEvaluation.isOutOfRange) {
        toast.warning('已切换为外卖模式', '当前地址超出餐车 1.5km 极速配送范围，请核对地址');
      } else {
        toast.success('已切换为外卖专送', `餐车专人直送 · 满¥${getDeliverySettings().freeDeliveryThreshold}免配送费`);
      }
    } else if (mode === 'dine_in') {
      if (activeTruckStatus.dineInOpen === false) {
        toast.warning('当前餐车已暂停堂食就餐', '该站台暂未开放堂食就座点餐，下单前请切换自提或外卖');
      }
      const bound = getCurrentBoundTable();
      const activeCode = tableSession.activeSession?.tableCode || bound?.code;
      if (activeCode) {
        toast.success('已切换为堂食模式', `当前就餐桌位: ${activeCode} 号桌 · 免包装费现点现制`);
      } else {
        /* 【食客堂食预览模式】进入堂食默认只预览、不弹绑桌窗；
           绑桌窗改由「点菜品选规格」时按需弹出（见 openDishSpec）。 */
        toast.info('已切换为堂食模式', '当前为预览模式，选菜时再绑定桌台即可下单');
      }
    } else if (mode === 'pickup') {
      if (activeTruckStatus.pickupOpen === false) {
        toast.warning('当前餐车已暂停到车自提', '该站台暂未开放窗口自提预订，下单前请切换外卖或堂食');
      } else {
        toast.success('已切换为自提模式', '0元配送费 · 凭提货码至餐车窗口秒取');
      }
    }
  };

  // Refresh menu simulation
  const handleRefreshMenu = () => {
    setIsLoadingMenu(true);
    fetchDishesFromCloud().then((res) => {
      setIsLoadingMenu(false);
      if (res.success && res.fromCloud && res.dishes.length > 0) {
        setDishes(applyDishFieldOverrides(applyAvailabilityOverrides(res.dishes, activeTruckIdRef.current), activeTruckIdRef.current));
        toast.success('菜单已从腾讯云同步至最新', '餐车实时库存与促销状态已刷新');
      } else {
        toast.success('菜单已同步至最新', '餐车实时库存与促销状态已刷新');
      }
    }).catch(() => {
      setIsLoadingMenu(false);
      toast.success('菜单已同步至最新');
    });
  };

  // Advance order status flow for merchant & rider portals with robust specified order matching & status sync
  const handleAdvanceOrderStatus = (
    orderIdentifier: string,
    targetStatus?: Order['status'],
    extraDetails?: Partial<Order> & { forceRelease?: boolean }
  ) => {
    // 1. Strict canonical matching via normalizer
    // 【2026-11-18 数据接线审计】删除 INITIAL_ORDERS 兜底：原先找不到真单就去演示种子里捞一份，
    // 捞到后还在 L2242 用 `isFromInitial` 分支把这份假单「注入」进真实 orders 列表。
    // 现在找不到就是找不到（下面 warn + return）。
    const targetOrder = orders.find((o) => isOrderMatch(o, orderIdentifier));

    if (!targetOrder) {
      console.warn(`[handleAdvanceOrderStatus] 未找到匹配订单: ${orderIdentifier}`);
      return;
    }

    // 2.2 防跑单闸门：自提单推进到「已完成」前，必须已核对取餐码，否则拦截并保持原状态
    if (
      targetStatus === 'completed' &&
      targetOrder.channelType === 'pickup' &&
      !targetOrder.pickupVerifiedAt &&
      !extraDetails?.pickupVerifiedAt &&
      !extraDetails?.forceRelease
    ) {
      toast.warning('自提单尚未核对取餐码：请先核销，或使用强制放行');
      try {
        const audit = safeGetStorage<unknown[]>('obsidian_dispatch_audit', []);
        audit.push({
          ts: new Date().toISOString(),
          type: 'pickup_gate_blocked',
          orderNo: targetOrder.orderNo,
          operator: 'merchant'
        });
        safeSetStorage('obsidian_dispatch_audit', audit);
      } catch {
        // 审计写入失败不影响主流程
      }
      return;
    }

    // Determine next status
    const nextStatus = targetStatus || (targetOrder.status === 'cooking' ? 'delivering' : 'completed');
    const targetId = targetOrder.id;
    const targetNo = targetOrder.orderNo;
    // 履约环节时间戳（漏斗/时效用）：进入各分支时按需写入，已有的不覆盖
    const nowIso = new Date().toISOString();

    let updateData: Partial<Order> = {};
    if (nextStatus === 'cooking') {
      toast.success(`订单 ${targetNo} 状态已同步：餐车已接单`, '餐车主理人已确认接单，后厨炭火现制中');
      updateData = {
        status: 'cooking',
        acceptedAt: targetOrder.acceptedAt || nowIso,
        statusText: '餐车已接单 · 现制中',
        merchantAccepted: true,
        progressPercent: 20,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 16,
        stepIndex: 1,
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'merchant',
        senderName: '黑曜石餐车主厨',
        type: 'text',
        text: `【餐车已接单】主理人已接单，炭烤炉台现烤现制中，预计 ${updateData.etaMinutes} 分钟后制作完成！`
      });
    } else if (nextStatus === 'ready') {
      toast.success(`订单 ${targetNo} 状态已同步：已制作完成`, '餐品已封装完毕并置于餐车恒温取餐格，等待骑手取餐');
      updateData = {
        status: 'ready',
        acceptedAt: targetOrder.acceptedAt || nowIso,
        readyAt: targetOrder.readyAt || nowIso,
        statusText: '已制作完成 · 待取餐',
        merchantAccepted: true,
        progressPercent: 40,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 12,
        stepIndex: 2,
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'merchant',
        senderName: '黑曜石餐车出餐台',
        type: 'text',
        text: '【已制作完成】餐品已完成双层食品级锁温封装，已放入 01 号保温取餐格，呼叫专线骑手取餐！'
      });
    } else if (nextStatus === 'rider_heading') {
      toast.success(`订单 ${targetNo} 状态已同步：骑手正在赶往商家`, '专线骑手已接单，正在全速赶往流动餐车站台');
      updateData = {
        status: 'rider_heading',
        statusText: '骑手正在赶往商家',
        merchantAccepted: true,
        riderAccepted: true,
        progressPercent: 50,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 10,
        courierName: extraDetails?.courierName || targetOrder.courierName || '陈志远 (专线骑手 R-8821)',
        courierPhone: extraDetails?.courierPhone || targetOrder.courierPhone || '138-1829-9201',
        stepIndex: 3,
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'rider',
        senderName: updateData.courierName || '陈志远 (专线骑手 R-8821)',
        type: 'text',
        text: '【骑手已接单】专线骑手已接单，开启高德专线导航，正在全速赶往餐车取餐点！'
      });
    } else if (nextStatus === 'waiting_pickup') {
      toast.success(`订单 ${targetNo} 状态已同步：等待骑手取餐`, '骑手已到达流动餐车，正在出示取件码核验');
      updateData = {
        status: 'waiting_pickup',
        statusText: '等待骑手取餐 · 骑手已到店',
        progressPercent: 60,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 9,
        stepIndex: 4,
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'rider',
        senderName: extraDetails?.courierName || targetOrder.courierName || '陈志远 (专线骑手 R-8821)',
        type: 'text',
        text: '【骑手已到店】已到达流动餐车停靠点，正在向主理人出示取件码核销取餐！'
      });
    } else if (nextStatus === 'picked_up') {
      toast.success(`订单 ${targetNo} 状态已同步：骑手已取餐`, '骑手已完成核验与装箱，贴上锁鲜封签');
      updateData = {
        status: 'picked_up',
        pickedAt: targetOrder.pickedAt || nowIso,
        statusText: '骑手已取餐 · 装箱封签',
        merchantAccepted: true,
        riderAccepted: true,
        progressPercent: 70,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 8,
        stepIndex: 5,
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'rider',
        senderName: extraDetails?.courierName || targetOrder.courierName || '陈志远 (专线骑手 R-8821)',
        type: 'text',
        text: '【骑手已取餐】餐品核验无误，已装入 68℃ 恒温智能保温箱贴上锁鲜封签，即将启程配送！'
      });
    } else if (nextStatus === 'delivering') {
      toast.success(
        `订单 ${targetNo} 状态已同步：骑手配送中`,
        `骑手专线极速送餐中（预计 ${extraDetails?.etaMinutes || 6} 分钟送达）`
      );
      updateData = {
        status: 'delivering',
        statusText: '骑手配送中 · 极速专送',
        merchantAccepted: true,
        riderAccepted: true,
        progressPercent: 85,
        stepIndex: 6,
        etaMinutes: extraDetails?.etaMinutes !== undefined ? extraDetails.etaMinutes : 6,
        courierName: extraDetails?.courierName || targetOrder.courierName || '陈志远 (专线骑手 R-8821)',
        courierPhone: extraDetails?.courierPhone || targetOrder.courierPhone || '138-1829-9201',
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'rider',
        senderName: updateData.courierName || '陈志远 (专线骑手 R-8821)',
        type: 'text',
        text: `【专送出发】骑手已从餐车启程专线飞驰，温控 68°C 保持滚烫，预计 ${updateData.etaMinutes} 分钟内送达！`
      });
    } else if (nextStatus === 'completed') {
      toast.success(
        `订单 ${targetNo} 状态已同步：已送达结算`,
        '骑手已妥投送达，已完成报酬结算并实时同步至前端客户端'
      );
      updateData = {
        status: 'completed',
        // 送达仅外卖有；自提在「取走」时若漏了 pickedAt，此处兜底
        ...(targetOrder.channelType === 'delivery'
          ? { deliveredAt: targetOrder.deliveredAt || nowIso, pickedAt: targetOrder.pickedAt || nowIso }
          : targetOrder.channelType === 'pickup'
          ? { pickedAt: targetOrder.pickedAt || nowIso }
          : {}),
        statusText: '已妥投送达',
        progressPercent: 100,
        stepIndex: 7,
        etaMinutes: 0,
        estimatedDeliveryTime: '已送达',
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'rider',
        senderName: extraDetails?.courierName || targetOrder.courierName || '陈志远 (专线骑手 R-8821)',
        type: 'text',
        text: '【送达提醒】您的餐品已顺利妥投送达至指定交付点，保温封签完好，请尽快趁热享用！如有疑问随时在此联络。'
      });
    } else if (nextStatus === 'cancel_requested') {
      toast.info(`订单 ${targetNo}：客户申请终止订单`, '顾客已提交取消申请，等待餐车主理人确认审核');
      updateData = {
        status: 'cancel_requested',
        statusText: '客户申请终止订单',
        refundStatus: 'pending',
        refundReason: extraDetails?.refundReason || '客户申请终止订单',
        refundFeedback: extraDetails?.refundFeedback || '顾客在订单流转中发起了终止订单申请',
        refundAppliedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'system',
        senderName: '系统调度提示',
        type: 'text',
        text: `【终止申请】顾客已提交申请终止订单，理由：${updateData.refundReason}。请餐车主理人加急审核处理！`
      });
      userJourneyTracker.markOrderCancelled(targetNo, extraDetails?.refundReason || '客户申请终止订单');
    } else if (nextStatus === 'merchant_rejected') {
      toast.error(`订单 ${targetNo}：商家已拒单`, '餐车已驳回订单，款项已全额原路退还至支付账户');
      updateData = {
        status: 'merchant_rejected',
        statusText: '商家已拒单 · 已退款',
        refundStatus: 'approved',
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'merchant',
        senderName: '餐车站台主理人',
        type: 'text',
        text: '【商家已拒单】非常抱歉，流动餐车因当前客流满负荷或食材售罄无法接单，支付金额已全额原路自动退还！'
      });
    } else if (nextStatus === 'rider_rejected') {
      toast.info(`订单 ${targetNo}：骑手已拒单`, '原骑手因突发路况改派，系统调度中枢正在智能切换骑手');
      updateData = {
        status: 'rider_rejected',
        statusText: '骑手已拒单 · 智能转派中',
        courierName: '系统调度中枢重新匹配中...',
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'system',
        senderName: '云端调度中枢',
        type: 'text',
        text: '【骑手已拒单】原专送骑手因车辆/突发路况发起转单，系统已记录风控，正在加码补贴重新转派就近骑手！'
      });

      // 自动联动仿真：1.8秒后流转到“正在切换骑手”，再过2.5秒重新由新骑手接单
      setTimeout(() => {
        handleAdvanceOrderStatus(targetNo, 'reassigning_rider', {
          courierName: '调度中枢注入补贴转派中'
        });
        setTimeout(() => {
          handleAdvanceOrderStatus(targetNo, 'rider_heading', {
            courierName: '周强 (特约加急骑手 R-9022)',
            courierPhone: '139-7712-8833'
          });
        }, 2800);
      }, 1800);
    } else if (nextStatus === 'reassigning_rider') {
      toast.info(`订单 ${targetNo}：正在切换骑手`, '调度系统已注入 ¥2.00 调度补贴，正在锁定周边 800m 最优骑手');
      updateData = {
        status: 'reassigning_rider',
        statusText: '正在切换骑手 · 调度中',
        ...extraDetails
      };
      sendOrderChatMessage(targetNo, {
        senderRole: 'system',
        senderName: '云端调度中枢',
        type: 'text',
        text: '【正在切换骑手】已加码 ¥2.00 调度补贴，正在调动周边 800 米高评分专送骑手前往餐车接驾！'
      });
    } else if (nextStatus === 'refunded') {
      toast.info(`订单 ${targetNo}：已全额退款`, '资金已原路退回，订单已关闭');
      updateData = {
        status: 'refunded',
        statusText: '已全额退款',
        refundStatus: 'approved',
        ...extraDetails
      };
    } else {
      updateData = {
        status: nextStatus,
        ...extraDetails
      };
    }

    setOrders((prev) => {
      // 【2026-11-18】不再有「种子单注入真实列表」的分支：targetOrder 必来自 orders 本身
      const updated: Order[] = prev.map((o) => {
        if (isOrderMatch(o, targetId) || isOrderMatch(o, targetNo)) {
          return { ...o, ...updateData };
        }
        return o;
      });
      safeSetStorage('obsidian_truck_orders', updated);
      return updated;
    });

    // 2.2 跨设备上行：推进成功后把合并后的整单上行云端（取餐码/核销/收款状态跨设备可见）
    const updatedOrder: Order = { ...targetOrder, ...updateData };
    void pushTruckOrder(updatedOrder).catch(() => {});

    updateCloudOrderStatus(targetId, updateData, 'merchant_admin');
    if (targetNo && targetNo !== targetId) {
      updateCloudOrderStatus(targetNo, updateData, 'merchant_admin');
    }

    // FIX(审计P0): 订单状态真实流转后发布反应式总线事件，供食客追踪/骑手派送池等联动刷新
    try {
      reactiveSyncBus.publish('ORDER_STATUS_MUTATED', {
        orderId: targetNo || targetId,
        oldStatus: targetOrder?.status || 'unknown',
        newStatus: nextStatus,
        updatedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
      });
    } catch {
      // 总线异常静默降级
    }
  };

  // Merchant Audit Refund Handler
  const handleAuditRefund = (orderId: string, approved: boolean, rejectReason?: string) => {
    const targetOrder = orders.find((o) => isOrderMatch(o, orderId));
    let cloudUpdate: Partial<Order> = {};
    setOrders((prev) =>
      prev.map((o) => {
        if (isOrderMatch(o, orderId)) {
          if (approved) {
            cloudUpdate = {
              status: 'refunded' as const,
              statusText: '已退款',
              refundStatus: 'approved' as const
            };
            return { ...o, ...cloudUpdate };
          } else {
            // Restore status before refund request based on passed step
            const restoredStatus =
              o.refundPassedStep === 3
                ? 'delivering'
                : o.refundPassedStep === 2
                ? 'ready'
                : o.refundPassedStep === 1
                ? 'cooking'
                : 'pending';
            cloudUpdate = {
              status: restoredStatus as any,
              statusText:
                restoredStatus === 'delivering'
                  ? '配送中'
                  : restoredStatus === 'ready'
                  ? '已出餐待取'
                  : restoredStatus === 'cooking'
                  ? '制作中'
                  : '待接单',
              refundStatus: 'rejected' as const,
              refundRejectReason: rejectReason || '商家审核驳回退单'
            };
            return { ...o, ...cloudUpdate };
          }
        }
        return o;
      })
    );
    // 同步审核结果至云端，避免 watch 快照将本地审核回滚
    if (targetOrder && Object.keys(cloudUpdate).length > 0) {
      updateCloudOrderStatus(targetOrder.orderNo || targetOrder.id, cloudUpdate, 'merchant_admin');
    }
    if (approved) {
      toast.success('退单审核已通过', '款项已原路退回至顾客账户');
    } else {
      toast.info('退单申请已驳回', `驳回原因：${rejectReason || '不满足退单条件'}`);
    }
  };

  // Merchant Toggle Non-Refundable Lock Handler
  const handleToggleNonRefundable = (orderId: string, nonRefundable: boolean) => {
    const cleanId = (orderId || '').trim().replace(/^#/, '');
    setOrders((prev) =>
      prev.map((o) => {
        const cleanOrdNo = (o.orderNo || '').trim().replace(/^#/, '');
        const cleanOrdId = (o.id || '').trim().replace(/^#/, '');
        if (cleanOrdId === cleanId || cleanOrdNo === cleanId) {
          return { ...o, nonRefundable };
        }
        return o;
      })
    );
    // 同步不可退锁定状态至云端
    updateCloudOrderStatus(cleanId, { nonRefundable }, 'merchant_admin');
    toast.info(nonRefundable ? '已设置该订单为【不可退单】' : '已解除该订单不可退单锁定');
  };

  // 同步桌台菜品进度到对应堂食订单：商家端台位矩阵的出餐进度回流至顾客端追踪视图
  const handleSyncTableOrderItems = (orderNo: string, items: TableDishItem[]) => {
    const cleanTarget = (orderNo || '').replace(/^#/, '');
    setOrders((prev) =>
      prev.map((o) => {
        const cleanNo = (o.orderNo || '').replace(/^#/, '');
        if (cleanNo !== cleanTarget) return o;
        return {
          ...o,
          items: o.items.map((it) => {
            const match = items.find((di) => (di.id && di.id === it.dishId) || di.name === it.name);
            if (!match) return it;
            return {
              ...it,
              serveStatus: match.serveStatus,
              prepProgress: match.prepProgress,
              serveTime: match.serveTime
            };
          })
        };
      })
    );
  };

  // Customer Apply Refund Feedback Handler (客户端只能做申请反馈)
  const handleApplyRefund = (
    orderId: string,
    reason: string,
    feedback: string,
    passedStep: number | string
  ) => {
    const cleanId = (orderId || '').trim().replace(/^#/, '');
    const target = orders.find((o) => {
      const cleanOrdNo = (o.orderNo || '').trim().replace(/^#/, '');
      const cleanOrdId = (o.id || '').trim().replace(/^#/, '');
      return cleanOrdId === cleanId || cleanOrdNo === cleanId;
    });

    if (target?.nonRefundable) {
      toast.error('该订单为不可退单商品', '商家已锁定该订单退款权限，请直接致电商家沟通！');
      return;
    }

    const timeStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    const refundPayload: Partial<Order> = {
      status: 'refund_pending' as const,
      statusText: '退单审核中',
      refundStatus: 'pending' as const,
      refundReason: reason,
      refundFeedback: feedback,
      refundPassedStep: typeof passedStep === 'number' ? passedStep : 0,
      refundAppliedAt: timeStr
    };
    setOrders((prev) =>
      prev.map((o) => {
        const cleanOrdNo = (o.orderNo || '').trim().replace(/^#/, '');
        const cleanOrdId = (o.id || '').trim().replace(/^#/, '');
        if (cleanOrdId === cleanId || cleanOrdNo === cleanId) {
          return { ...o, ...refundPayload };
        }
        return o;
      })
    );
    // 同步退款申请至云端 (sanitize 已放行 customer 发起 refund_pending 申请)
    updateCloudOrderStatus(cleanId, refundPayload, 'customer');

    // 注入五维自动化安全风控感知 (异动退款监测)
    const targetOrder = orders.find((o) => isOrderMatch(o, cleanId));
    if (targetOrder) {
      automatedSentinel.reportRefundEvent(targetOrder.totalAmount || 0, reason || '食客申请退款');
    }

    toast.success('退单申请已提交', `已在节点 ${passedStep} 提交反馈，等待商家审核处理`);
  };

  // Update truck GPS & location across customer, merchant and rider portals
  const handleUpdateTruckLocation = (
    newLocation: string,
    radiusKm?: number,
    coords?: [number, number]
  ) => {
    setTruck((prev) => {
      const activeCoords: [number, number] = coords || [
        prev.longitude ?? 121.4690,
        prev.latitude ?? 31.2435
      ];
      const updated = {
        ...prev,
        currentLocationName: newLocation,
        longitude: activeCoords[0],
        latitude: activeCoords[1]
      };
      saveTruckInfo(updated); // 商家修改餐车停靠点需落盘，刷新后保留

      // 联动五维自动化安全中枢 (定位合规判定) 与全域反应式总线
      automatedSentinel.reportTruckGPS(activeCoords);
      reactiveSyncBus.publish('TRUCK_LOCATION_MOVED', {
        truckId: updated.id || 'truck-01',
        coordinates: activeCoords,
        radiusKm: radiusKm !== undefined ? radiusKm : (automatedSentinel.getState().activeDynamicDeliveryRadiusKm || 3.0),
        address: newLocation
      });

      // 异步推送云端 (静默双轨同步至腾讯云开发集合)
      void pushTruckInfoToCloud(updated).catch(() => {});
      void syncSingleModuleToCloud('truck_locations').catch(() => {});

      return updated;
    });
    toast.success('餐车停靠位置与GPS已全网广播', `新停靠点：${newLocation}`);
  };

  // Reject / Cancel order flow
  const handleRejectOrder = (orderId: string, reason: string) => {
    const target = orders.find((o) => isOrderMatch(o, orderId));
    // 本地标记为商家拒单终态(而非静默移除)，与云端 watch 保持同步语义
    setOrders((prev) =>
      prev.map((o) => {
        if (isOrderMatch(o, orderId)) {
          return {
            ...o,
            status: 'merchant_rejected' as const,
            statusText: '商家已拒单 · 已退款',
            refundStatus: 'approved' as const,
            rejectionCount: (o.rejectionCount || 0) + 1,
            lastRejectionReason: reason
          };
        }
        return o;
      })
    );
    // 云端同步拒单状态
    if (target) {
      updateCloudOrderStatus(target.orderNo || target.id, {
        status: 'merchant_rejected',
        statusText: '商家已拒单 · 已退款',
        refundStatus: 'approved'
      }, 'merchant_admin');
    }
    toast.error('订单已取消退款', `订单已拒单并原路退款：${reason}`);
  };

  // Delete / Discard order flow (Omnichannel & KDS synchronized deletion)
  const handleDeleteOrder = (orderId: string, reason?: string) => {
    const target = orders.find((o) => isOrderMatch(o, orderId));
    const cleanId = orderId.replace(/^#/, '');

    // 1. 留存安全回滚快照与操作日志
    if (target) {
      merchantBackupEngine.createSnapshot(
        `删除订单 #${cleanId} 快照`,
        `删除理由: ${reason || '商家后台手动删除作废'} (原金额 ¥${target.totalAmount.toFixed(2)})`,
        orders,
        dishes
      );
      const currentDeleted = merchantBackupEngine.getDeletedOrderIds();
      if (!currentDeleted.includes(target.orderNo)) {
        merchantBackupEngine.saveDeletedOrderIds([...currentDeleted, target.orderNo]);
      }
      merchantBackupEngine.logAction(
        '全渠道订单',
        'delete',
        `作废删除订单 #${target.orderNo.replace(/^#/, '')}`,
        `操作人: 商家管理员, 原因: ${reason || '手动作废删除'}, 金额: ¥${target.totalAmount.toFixed(2)}`
      );
    }

    // 2. 本地物理移除并持久化存储
    setOrders((prev) => {
      const next = prev.filter((o) => !isOrderMatch(o, orderId));
      safeSetStorage('obsidian_truck_orders', next);
      return next;
    });

    toast.success(`订单 #${cleanId} 已从系统删除作废！`, reason ? `作废原因: ${reason}` : '已归档并生成安全快照');
  };

  // Active Filter Count
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterOptions.priceRange !== 'all') count++;
    if (filterOptions.orderType !== 'all') count++;
    if (filterOptions.onlyAvailable) count++;
    if (filterOptions.hasDiscount || onlyDiscountFilter) count++;
    if (filterOptions.isChefSpecial) count++;
    return count;
  }, [filterOptions, onlyDiscountFilter]);

  // Sequential category taxonomy order for storefront display
  // 【2026-11-09】品类顺序改为「注册表驱动」：内置品类按 dishCategories 的 order 排，
  // 商家在后台新增的自定义品类自动追加到末尾，无需改代码。
  const [categoryTaxonomy, setCategoryTaxonomy] = useState<Record<string, any>>(() => getCategoryTaxonomy());
  useEffect(() => {
    const refresh = () => setCategoryTaxonomy(getCategoryTaxonomy());
    window.addEventListener(DISH_CATEGORY_EVENT, refresh);
    return () => window.removeEventListener(DISH_CATEGORY_EVENT, refresh);
  }, []);
  const ORDERED_CATEGORY_KEYS: CategoryType[] = useMemo(() => {
    const keys = Object.keys(categoryTaxonomy).filter((k) => k !== 'all' && k !== 'popular');
    return ['popular', ...keys] as CategoryType[];
  }, [categoryTaxonomy]);

  // 【2026-11-19 门店独立分类 + 自动分配】当前门店的侧边栏分类键：
  // - 自动分配模式（默认）：标签自动跟随本店在售菜品分类（伪键 'popular' 表示有热销菜）；
  // - 手动清单模式（autoAssign=false）：按商家勾选排序；
  // - 无配置店：无菜品集合时回退全局 ORDERED_CATEGORY_KEYS。
  const storeDishCategoryIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of storeDishes) {
      if (d.linkedHidden) continue;
      if (!isDishAvailableInChannel(d, diningMode, activeTruckId)) continue;
      if (d.category) set.add(d.category);
      if (d.isPopular) set.add('popular');
    }
    return set;
  }, [storeDishes, diningMode]);

  const storeCategoryKeys = useMemo(
    () => getStoreCategoryKeys(truck.id, ORDERED_CATEGORY_KEYS, storeDishCategoryIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [truck.id, truckConfigVersion, ORDERED_CATEGORY_KEYS, storeCategoryVersion, storeDishCategoryIds]
  );

  // 本店显示名覆盖（catKey → 名称；无覆盖的键不在 map 里）
  const storeCategoryLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const key of storeCategoryKeys) {
      const label = getStoreCategoryLabel(truck.id, key, '');
      if (label) map[key] = label;
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeCategoryKeys, truck.id, truckConfigVersion, storeCategoryVersion]);

  // Group dishes sequentially by category breakpoint for unified continuous flow
  void realtimeTick;
  const categorySections = useMemo(() => {
    // 【2026-11-19 门店独立分类】按当前门店配置遍历分类：被本店隐藏的分类
    // 即使有货也不进侧边栏、不进菜品流；未配置店回退全局 ORDERED_CATEGORY_KEYS。
    return storeCategoryKeys.map((catKey) => {
      const catDef = categoryTaxonomy[catKey];
      if (!catDef) return null;

      const matchingDishes = storeDishes.filter((dish) => {
        // 【2026-11-18 多店】联动规则要求隐藏的菜品，顾客端列表不渲染
        if (dish.linkedHidden) return false;
        const isAvailableInCurrentMode = isDishAvailableInChannel(dish, diningMode, activeTruckId);
        if (!isAvailableInCurrentMode) return false;

        // Category match
        if (catKey === 'popular') {
          if (!dish.isPopular) return false;
        } else {
          if (dish.category !== catKey) return false;
        }

        // SubCategory match (if active category matches this section and a specific subcategory is selected)
        if (
          activeCategory === catKey &&
          activeSubCategory &&
          activeSubCategory !== 'all' &&
          dish.subCategory &&
          dish.subCategory !== activeSubCategory
        ) {
          return false;
        }

        // Price Range filter
        if (filterOptions.priceRange === '0-30' && dish.price > 30) return false;
        if (filterOptions.priceRange === '30-60' && (dish.price <= 30 || dish.price > 60)) return false;
        if (filterOptions.priceRange === '60+' && dish.price <= 60) return false;

        // Order type filter
        if (filterOptions.orderType === 'delivery' && dish.orderType === 'dine_in') return false;
        if (filterOptions.orderType === 'dine_in' && dish.orderType === 'delivery') return false;

        // Availability filter
        if (filterOptions.onlyAvailable && !isAvailableInCurrentMode) return false;

        // Discount filter
        if ((filterOptions.hasDiscount || onlyDiscountFilter) && !dish.discountTag && !dish.originalPrice && !dish.prevPrice) {
          return false;
        }

        // Chef Special filter
        if (filterOptions.isChefSpecial && !dish.isChefSpecial && !dish.badgeText?.includes('招牌')) return false;

        // Search match
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchesName = dish.name.toLowerCase().includes(q);
          const matchesEn = dish.enName.toLowerCase().includes(q);
          const matchesDesc = dish.description.toLowerCase().includes(q);
          const matchesTag = dish.typeTag.toLowerCase().includes(q) || (dish.badgeText && dish.badgeText.toLowerCase().includes(q));
          if (!matchesName && !matchesEn && !matchesDesc && !matchesTag) {
            return false;
          }
        }

        return true;
      });

      // Apply category-level sorting if requested
      const sortMode = categorySortMap[catKey] || 'DEFAULT';
      let sortedDishes = [...matchingDishes];
      if (sortMode === 'PRICE_ASC') {
        sortedDishes.sort((a, b) => a.price - b.price);
      } else if (sortMode === 'PRICE_DESC') {
        sortedDishes.sort((a, b) => b.price - a.price);
      } else if (sortMode === 'HOT') {
        sortedDishes.sort((a, b) => (b.isPopular ? 1 : 0) - (a.isPopular ? 1 : 0));
      }

      return {
        catKey,
        category: catDef,
        dishes: sortedDishes
      };
    }).filter((section): section is { catKey: CategoryType; category: typeof CATEGORY_TAXONOMY[CategoryType]; dishes: ResolvedDish[] } =>
      section !== null && section.dishes.length > 0
    );
  }, [storeDishes, diningMode, activeCategory, activeSubCategory, filterOptions, searchQuery, onlyDiscountFilter, categorySortMap, storeCategoryKeys]);

  // Dynamic available taxonomy category keys for linked floating bar
  const availableTaxonomyKeys = useMemo(() => {
    const activeKeys = categorySections.map((s) => s.catKey);
    return activeKeys.length > 0 ? activeKeys : storeCategoryKeys;
  }, [categorySections, storeCategoryKeys]);

  // Aggregated dishes across all visible sequential sections
  const filteredDishes = useMemo(() => {
    return categorySections.flatMap((s) => s.dishes);
  }, [categorySections]);

  // Category counts (front-end customer menu)
  const categoryCounts = useMemo(() => {
    const availableList = storeDishes.filter((d) => isDishAvailableInChannel(d, diningMode, activeTruckId));
    return {
      all: availableList.length,
      popular: availableList.filter((d) => d.isPopular).length,
      skewers: availableList.filter((d) => d.category === 'skewers').length,
      yakitori: availableList.filter((d) => d.category === 'yakitori').length,
      baked: availableList.filter((d) => d.category === 'baked').length,
      western: availableList.filter((d) => d.category === 'western').length,
      mains: availableList.filter((d) => d.category === 'mains').length,
      drinks: availableList.filter((d) => d.category === 'drinks').length,
      desserts: availableList.filter((d) => d.category === 'desserts').length,
      snacks: availableList.filter((d) => d.category === 'snacks').length
    };
  }, [storeDishes, diningMode]);

  // Subcategory Counts
  const subCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    storeDishes.forEach((d) => {
      if (isDishAvailableInChannel(d, diningMode, activeTruckId) && d.subCategory) {
        counts[d.subCategory] = (counts[d.subCategory] || 0) + 1;
      }
    });
    return counts;
  }, [storeDishes, diningMode]);

  // Cart helper totals
  const totalCartCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  const totalCartPrice = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.calculatedPrice, 0);
  }, [cart]);

  /**
   * 【2026-10-09 阶段三】同桌拆分：底部结算条要能分清「桌上总共多少」和「我点了多少」。
   * 【2026-10-10 方案1 语义修正】同桌人数改用会话成员真源（activeSession 在册未移除
   * 成员数，与 __urTableDump/结算页同一表达式）。原实现按购物车条目 participantId
   * 去重——成员刚加入还没加菜时购物车里只有桌主的 pid，memberCount=1，「同桌 N 人」
   * 协作行不渲染（2026-10-10 手动双端实测）。会话不可用时退回购物车去重兜底；
   * 非堂食返回 0，底栏保持原样（零影响）。
   */
  const tableMemberCount = useMemo(() => {
    if (diningMode !== 'dine_in') return 0;
    const active = tableSession.activeSession;
    if (active && Array.isArray(active.participants)) {
      return active.participants.filter((p: { removedAt?: unknown }) => !p.removedAt).length;
    }
    const ids = new Set<string>();
    cart.forEach((item) => {
      const pid = (item as { participantId?: string }).participantId;
      if (pid) ids.add(pid);
    });
    return ids.size;
  }, [cart, diningMode, tableSession.activeSession]);

  const tableMyTotal = useMemo(() => {
    const myPid = tableSession.identity?.participantId;
    if (!myPid) return 0;
    return cart
      .filter((item) => (item as { participantId?: string }).participantId === myPid)
      .reduce((sum, item) => sum + item.calculatedPrice, 0);
  }, [cart, tableSession.identity?.participantId]);

  // 行为节点上报：购物车摘要（桌台会话内才生效，actions 内部短路）
  useEffect(() => {
    const items = cart.map((item) => ({
      dishId: item.dish.id,
      dishName: item.dish.name,
      quantity: item.quantity,
      price: item.calculatedPrice
    }));
    tableSession.actions.reportCart(cart.length, totalCartPrice, items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, totalCartPrice]);

  // ===== 桌台共享购物车实时同步（2026-10-05）：同桌多端内容级一致 =====
  // 根因修复：购物车本体此前是纯本地 state，桌台会话只同步成员/授权/摘要，
  // 手机 B 绑定桌台后拿不到手机 A 已加购的内容。现以 sessionId 为主键
  // 整车同步上云（obsidian_table_carts），last-write-wins + 哈希防回环。
  const tableCartKey = diningMode === 'dine_in' ? (tableSession.activeSession?.sessionId || null) : null;

  // ⓪ 授权并入自动进桌台视图（2026-10-07）：B 被批准后 activeSession 出现，
  // 若用户还停在外卖/首页（diningMode 非 dine_in）→ 自动切到堂食桌台点餐视图，
  // 直接看到与桌主共享的购物车内容——不再需要手动切模式+进矩阵找人。
  useEffect(() => {
    const sid = tableSession.activeSession?.sessionId;
    if (sid && diningMode !== 'dine_in') {
      setDiningMode('dine_in');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableSession.activeSession?.sessionId]);

  // ① 会话建立 / 换桌：立即拉取云端共享购物车（补齐「后加入端自动获取已有加购」）
  const firstPullDoneRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    if (!tableCartKey) return;
    firstPullDoneRef.current[tableCartKey] = false;
    let cancelled = false;
    const pullOnce = () => {
      void pullLatestTableCart(tableCartKey).then((remote) => {
        if (cancelled) return;
        firstPullDoneRef.current[tableCartKey] = true;
        if (!remote) return;
        setCart((prev) => (hashCart(prev) === remote.hash ? prev : mergeCartItems(prev, remote.items)));
      });
    };
    pullOnce();
    // 首拉失败（瞬态）重试一次，防止加入端首推覆盖桌主内容
    const retry = setTimeout(pullOnce, 1500);
    return () => { cancelled = true; clearTimeout(retry); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableCartKey]);

  // ② 本地购物车变更 → 150ms 内上云（2026-10-09 从 800ms 提速：操作后近乎即刻上云）
  // 防覆盖守卫（2026-10-07）：tableCartKey 切换后的首次拉取完成前，
  // 禁止推送空购物车——否则后加入端会把桌主已上云的内容清空（实测复现）。
  // 【2026-10-09 墓碑对账】每次变更先 diff 上次所见：消失的条目即刻记删除
  // 墓碑（删除入口零侵入）。换桌/换会话（key 变化）不对账，防误杀。
  const lastCartSeenRef = useRef<{ key: string; items: CartItem[] } | null>(null);
  useEffect(() => {
    if (!tableCartKey) return;
    const seen = lastCartSeenRef.current;
    if (seen && seen.key === tableCartKey) {
      recordLocalDeletions(seen.items, cart, tableSession.identity?.participantId || 'unknown');
    }
    lastCartSeenRef.current = { key: tableCartKey, items: cart };
    if (!firstPullDoneRef.current[tableCartKey] && cart.length === 0) return;
    const timer = setTimeout(() => {
      void pushTableCart(tableCartKey, cart, {
        updatedBy: tableSession.identity?.participantId || 'unknown',
        updatedByName: tableSession.myParticipant?.displayName || undefined,
        // 桌号用于推进云端「购物车变更信号位」，同桌各端据此判断是否需要重拉
        tableCode: tableSession.activeSession?.tableCode
      });
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, tableCartKey]);

  // ③ 会话期间 15s 轮询兜底（2026-10-06 降频：watch 为主通道，3s 高频轮询曾烧穿套餐额度致欠费停服）
  useEffect(() => {
    if (!tableCartKey) return;
    const interval = setInterval(() => {
      void pullLatestTableCart(tableCartKey).then((remote) => {
        if (!remote) return;
        setCart((prev) => (hashCart(prev) === remote.hash ? prev : mergeCartItems(prev, remote.items)));
      });
    }, 15000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableCartKey]);

  // ④ 热更新（2026-10-06）：watch 云端会话集合——同桌任意端的写操作（加购/
  //    退菜/退桌/授权）即时回调本端，免轮询延迟。回调内立即热拉共享购物车
  //    （合并语义与 ③ 一致）。watch 断线自动重连，换桌/退桌自动停止。
  useEffect(() => {
    if (!tableCartKey) return;
    const code = tableSession.activeSession?.tableCode;
    if (!code) return;
    watchTableSession(code, () => {
      void pullLatestTableCart(tableCartKey).then((remote) => {
        if (!remote) return;
        setCart((prev) => (hashCart(prev) === remote.hash ? prev : mergeCartItems(prev, remote.items)));
      });
    });
    return () => stopTableWatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableCartKey]);

  // ④-2 推送通道接收端（2026-10-10 迁自建 WS 网关）：绑定桌台即保持长连接
  //（订阅本桌频道）；收到 TABLE_CART_HOT 经既有订阅者合并（幂等），收到
  //「铃」由 tableRealtime 立即补拉真值。失败静默，轮询兜底。
  useEffect(() => {
    if (!tableCartKey) return;
    void startPushListener(tableSession.activeSession?.tableCode || '');
  }, [tableCartKey, tableSession.activeSession?.tableCode]);

  // 热通道接收端（2026-10-08）：TABLE_CART_HOT 携带全量条目直达，免二次拉取。
  // 推送端 = pushTableCart 成功后 publish；自回声靠 hash 比对跳过（本端刚推的内容
  // hash 相同直接返回），merge 本身按 cartItemId+updatedAt 幂等，双保险。
  // ③ 15s 轮询与 ④ 8s 指纹轮询保留作兜底（热通道仅在传输层健康时送达）。
  useEffect(() => {
    if (!tableCartKey) return;
    const unsub = reactiveSyncBus.subscribe('TABLE_CART_HOT', (payload) => {
      if (!payload || payload.sessionId !== tableCartKey) return;
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (items.length === 0) return; // 空推不应用（防覆盖语义与 ② 守卫一致）
      // 2026-10-09 墓碑：热通道下行先并入墓碑（含显式复活清单），
      // mergeCartItems 内部据以过滤——远端删除才能在本端热路径上生效
      recordRemoteTombstones(payload.tombstones, payload.tombstoneClears);
      setCart((prev) => (hashCart(prev) === payload.hash ? prev : mergeCartItems(prev, items)));
    });
    return unsub;
  }, [tableCartKey]);

  // ⑤ 全量状态转储（2026-10-07 收口验证）：
  //    ?urdump=1 门控（验收跑 preview 生产构建，不能用 import.meta.env.DEV）。
  //    用法：window.__urTableDump() —— 调用式，每次返回当前最新状态快照。
  //    交付物：A/B 两端三时点转储 + cartHash 防覆盖断言（② 守卫生效实锤）。
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('urdump')) return;
    (window as unknown as Record<string, unknown>).__urTableDump = () => ({
      ts: new Date().toISOString(),
      role: currentRole,
      isMirror: IS_MIRROR_EMBED,
      diningMode,
      tableCartKey,
      firstPullDone: firstPullDoneRef.current[tableCartKey || ''] ?? null,
      cart: cart.map((item) => ({
        id: item.cartItemId,
        dish: item.dish?.id,
        q: item.quantity,
        pid: item.participantId ?? null,
        left: !!item.ownerLeft,
        at: item.updatedAt ?? null
      })),
      cartHash: hashCart(cart).slice(0, 16),
      sync: getTableCartSyncDiagnostics(),
      push: getTablePushDiagnostics(),
      session: tableSession.activeSession
        ? {
            sid: tableSession.activeSession.sessionId,
            code: tableSession.activeSession.tableCode,
            members: tableSession.activeSession.participants.filter((p) => !p.removedAt).length,
            myPid: tableSession.identity?.participantId || null
          }
        : null,
      ls: {
        // 购物车本体是纯 React 态、无本地持久化键；obsidian_cart_backup 仅为
        // 版本清理网关的备份键 —— 有则报条数，无则 0（并如实标注语义）
        cartLocal: (() => {
          try {
            const parsed = JSON.parse(window.localStorage.getItem('obsidian_cart_backup') || 'null');
            return Array.isArray(parsed) ? parsed.length : 0;
          } catch {
            return 0;
          }
        })(),
        sessionsLocal: (() => {
          try {
            const parsed = JSON.parse(window.localStorage.getItem('obsidian_table_sessions') || 'null');
            return Array.isArray(parsed) ? parsed.length : 0;
          } catch {
            return 0;
          }
        })()
      }
    });
    return () => {
      delete (window as unknown as Record<string, unknown>).__urTableDump;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRole, diningMode, tableCartKey, cart, tableSession.activeSession, tableSession.identity]);

  // ⑥ 屏幕调试徽标（2026-10-08）：同 ?urdump=1 门控。DOM 直写零重渲染，
  //    现场实测时 A/B 两端各截一张图即可判「sessionId 是否一致 / 云端有无购物车」。
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('urdump')) return;
    const el = document.createElement('div');
    el.id = 'ur-debug-badge';
    el.style.cssText =
      'position:fixed;left:6px;bottom:6px;z-index:2147483647;background:rgba(15,18,25,.88);color:#d7e3ff;' +
      'font:11px/1.5 Consolas,monospace;padding:6px 9px;border-radius:8px;max-width:340px;' +
      'white-space:pre-wrap;pointer-events:none; border:1px solid rgba(120,150,220,.35)';
    document.body.appendChild(el);
    let remoteLine = '云: 查询中…';
    let alive = true;
    const render = () => {
      try {
        const d = (window as unknown as { __urTableDump?: () => Record<string, unknown> }).__urTableDump?.();
        if (!d) return;
        const s = d.session as { sid?: string; code?: string; members?: number; myPid?: string } | null;
        const sync = d.sync as { lastPushedKey?: string | null; hasPendingPush?: boolean } | null;
        el.textContent =
          `UR调试 ${String(d.ts).slice(11, 19)}\n` +
          `模式=${String(d.diningMode)} 首拉=${String(d.firstPullDone)}\n` +
          `sid=${s?.sid ? s.sid.slice(-10) : '无'} 桌=${s?.code ?? '-'} 成员=${s?.members ?? '-'}\n` +
          `我=${s?.myPid ? s.myPid.slice(-6) : '-'} 购物车=${(d.cart as unknown[]).length}条 hash=${String(d.cartHash).slice(0, 8)}\n` +
          `推送键=${sync?.lastPushedKey ? String(sync.lastPushedKey).slice(-10) : '无'} 待推=${sync?.hasPendingPush ? '有' : '无'}\n` +
          remoteLine;
      } catch {
        /* 忽略单帧渲染异常 */
      }
    };
    const pollRemote = () => {
      const key = tableCartKey;
      if (!key) {
        remoteLine = '云: 无会话键';
        return;
      }
      void pullLatestTableCart(key)
        .then((remote) => {
          if (!alive) return;
          remoteLine = remote
            ? `云: ${remote.items.length}条 ${remote.updatedByName ? `by ${remote.updatedByName}` : ''} hash=${remote.hash.slice(0, 8)}`
            : getTableCartSyncDiagnostics().lastPushedKey === key
              ? '云: 与本端刚推一致(回环守卫)'
              : '云: 无文档';
          render();
        })
        .catch(() => {
          if (alive) remoteLine = '云: 查询失败';
        });
    };
    render();
    const t1 = window.setInterval(render, 1500);
    const t2 = window.setInterval(pollRemote, 5000);
    pollRemote();
    return () => {
      alive = false;
      window.clearInterval(t1);
      window.clearInterval(t2);
      el.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableCartKey]);

  // 实时同桌点餐协同微标：计算同桌其他用户正在看、已选加购的菜品状态联动
  const [synergyTick, setSynergyTick] = useState(0);

  useEffect(() => {
    if (diningMode !== 'dine_in' || !tableSession.activeSession) return;
    const interval = setInterval(() => setSynergyTick((t) => (t + 1) % 10000), 5000);
    return () => clearInterval(interval);
  }, [diningMode, tableSession.activeSession]);

  const companionDishInteractions = useMemo<Record<string, CompanionDishInteraction>>(() => {
    if (diningMode !== 'dine_in' || !tableSession.activeSession) {
      return {};
    }
    const myId = tableSession.myParticipant?.participantId;
    const participants = tableSession.activeSession.participants.filter(
      (p) => !p.removedAt && p.participantId !== myId
    );
    if (participants.length === 0) return {};

    const now = Date.now();
    const map: Record<string, CompanionDishInteraction> = {};

    participants.forEach((p, idx) => {
      // 参与者无头像字段（类型与数据源均无 avatar），统一由 getMemberAvatar 按 id 派生
      const avatar = getMemberAvatar(p.participantId, idx);

      // 1. 最近查看与挑菜中 (45秒内有效)
      const lastNode = p.lastNode;
      if (lastNode?.at && (lastNode.lastClickedDishId || lastNode.lastClickedDishName)) {
        const diff = now - new Date(lastNode.at).getTime();
        if (diff >= 0 && diff < 45_000) {
          const targetDish = dishes.find(
            (d) =>
              (lastNode.lastClickedDishId && d.id === lastNode.lastClickedDishId) ||
              (lastNode.lastClickedDishName && d.name === lastNode.lastClickedDishName)
          );
          if (targetDish) {
            if (!map[targetDish.id]) {
              map[targetDish.id] = { viewers: [], cartAdders: [] };
            }
            if (!map[targetDish.id].viewers.some((v) => v.participantId === p.participantId)) {
              map[targetDish.id].viewers.push({
                participantId: p.participantId,
                displayName: p.displayName || '同桌食客',
                avatar,
                at: lastNode.at
              });
            }
          }
        }
      }

      // 2. 已加购菜品联动
      if (p.cartSummary?.items && Array.isArray(p.cartSummary.items)) {
        p.cartSummary.items.forEach((ci) => {
          if (!ci || ci.quantity <= 0) return;
          const targetDish = dishes.find(
            (d) =>
              (ci.dishId && d.id === ci.dishId) ||
              (ci.dishName && d.name === ci.dishName)
          );
          if (targetDish) {
            if (!map[targetDish.id]) {
              map[targetDish.id] = { viewers: [], cartAdders: [] };
            }
            const existingAdder = map[targetDish.id].cartAdders.find(
              (ca) => ca.participantId === p.participantId
            );
            if (existingAdder) {
              existingAdder.quantity += ci.quantity;
            } else {
              map[targetDish.id].cartAdders.push({
                participantId: p.participantId,
                displayName: p.displayName || '同桌食客',
                avatar,
                quantity: ci.quantity
              });
            }
          }
        });
      }
    });

    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diningMode, tableSession.activeSession, tableSession.myParticipant, dishes, synergyTick]);

  const totalCartSavings = useMemo(() => {
    const dishSavings = cart.reduce((sum, item) => {
      const orig = item.dish.originalPrice || item.dish.prevPrice || 0;
      const base = item.dish.price;
      const diff = orig > base ? (orig - base) * item.quantity : 0;
      return sum + diff;
    }, 0);
    if (dishSavings > 0) return dishSavings;
    if (isVIPActive) return 5;
    if (cart.length > 0) return 7;
    return 0;
  }, [cart, isVIPActive]);

  // Map of dishId -> quantity in cart for quick badge
  const dishQuantitiesInCart = useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((item) => {
      map[item.dish.id] = (map[item.dish.id] || 0) + item.quantity;
    });
    return map;
  }, [cart]);

  // Aggregated cart quantities per category for delivery sidebar badges
  const categoryCartCounts = useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((item) => {
      const cat = item.dish.category;
      map[cat] = (map[cat] || 0) + item.quantity;
      if (item.dish.isPopular) {
        map.popular = (map.popular || 0) + item.quantity;
      }
    });
    return map;
  }, [cart]);

  // Selected dishes info for batch actions
  const selectedDishes = useMemo(() => {
    return dishes.filter((d) => selectedDishIds.has(d.id));
  }, [dishes, selectedDishIds]);

  const totalSelectedAmount = useMemo(() => {
    return selectedDishes.reduce((sum, d) => sum + d.price, 0);
  }, [selectedDishes]);

  const availableFilteredDishes = useMemo(() => {
    return filteredDishes.filter((d) => d.available);
  }, [filteredDishes]);

  const isAllSelected = useMemo(() => {
    if (availableFilteredDishes.length === 0) return false;
    return availableFilteredDishes.every((d) => selectedDishIds.has(d.id));
  }, [availableFilteredDishes, selectedDishIds]);

  // Multi-select handlers
  const handleToggleSelect = (dish: DishItem) => {
    if (!dish.available) {
      toast.warning('暂不可选', `${dish.name} 现已售罄或暂停供应`);
      return;
    }
    if (!isMultiSelectMode) {
      setIsMultiSelectMode(true);
    }
    setSelectedDishIds((prev) => {
      const next = new Set(prev);
      if (next.has(dish.id)) {
        next.delete(dish.id);
      } else {
        next.add(dish.id);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedDishIds(new Set());
      setIsMultiSelectMode(false);
      toast.info('已清空并退出自选');
    } else {
      const allIds = new Set(availableFilteredDishes.map((d) => d.id));
      setSelectedDishIds(allIds);
      setIsMultiSelectMode(true);
      toast.success('已勾选当前所有在售菜品', `共选中 ${allIds.size} 款菜品，可点击下方批量加入购物车`);
    }
  };

  const handleClearSelection = () => {
    setSelectedDishIds(new Set());
  };

  const handleExitMultiSelect = () => {
    setIsMultiSelectMode(false);
    setSelectedDishIds(new Set());
  };

  const handleBatchAddToCart = () => {
    if (selectedDishes.length === 0) return;

    selectedDishes.forEach((dish) => {
      if (dish.available) {
        handleAddToCart(dish, 1, {}, dish.price, false);
      }
    });

    toast.success('批量加购成功', `已将 ${selectedDishes.length} 件餐品加入选购单`);
    handleClearSelection();
    setActiveNavTab('cart');
  };

  // Cart operations
  // 当前点餐操作者（条目级归属）：身份以 identityBinding 为准，头像由 participantId 哈希取 emoji
  const currentCartOperator = (): {
    participantId: string;
    participantName: string;
    participantAvatar: string;
  } => {
    const cached = getCachedIdentity();
    const participantId = cached?.participantId || 'unknown';
    // ResolvedIdentity 无 displayName 字段；优先用桌台会话成员昵称，再退『顾客』
    const participantName =
      (cached as any)?.displayName || tableSession?.myParticipant?.displayName || '顾客';
    return {
      participantId,
      participantName,
      participantAvatar: avatarForId(participantId)
    };
  };

  // 给购物车条目打上「当前操作者 + 最近动作」戳记（加购/改量时调用）。
  // ownerLeft/leftAt 等退桌字段随 base 透传，本任务不清除（只读取与保留）。
  const stampCartItem = (base: CartItem, lastAction: 'add' | 'qty'): CartItem => {
    const op = currentCartOperator();
    return {
      ...base,
      participantId: op.participantId,
      participantName: op.participantName,
      participantAvatar: op.participantAvatar,
      lastAction,
      updatedAt: new Date().toISOString()
    };
  };

  const handleAddToCart = (
    dish: DishItem,
    quantity: number,
    selectedOptions: Record<string, string>,
    totalPrice: number,
    showToastAlert = true,
    selectedVariant?: DishVariant
  ) => {
    if (!dish.available) {
      toast.error('加购失败', `${dish.name} 暂时缺货`);
      return;
    }

    // 行为节点上报：菜品点击（节流 800ms，未入座时内部短路静默）
    tableSession.actions.reportDishClick(dish.id, dish.name);

    const optionKey = Object.entries(selectedOptions)
      .sort()
      .map(([k, v]) => `${k}:${v}`)
      .join('|');
    const variantKey = selectedVariant ? `var:${selectedVariant.id}` : '';
    const cartItemId = `${dish.id}-${variantKey}-${optionKey}`;
    // 2026-10-09 墓碑复活：确定性 cartItemId 删后重加会撞旧墓碑，
    // 加购即显式摘除（本地 + 待云端摘除），否则新条目会被合并过滤掉
    clearTombstones([cartItemId]);

    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.cartItemId === cartItemId);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const cur = updated[existingIdx];
        // 既有条目追加数量：视为当前操作者的一次『改量』，更新归属戳记
        updated[existingIdx] = stampCartItem(
          {
            ...cur,
            quantity: cur.quantity + quantity,
            calculatedPrice: cur.calculatedPrice + totalPrice
          },
          'qty'
        );
        return updated;
      } else {
        return [
          ...prev,
          stampCartItem(
            {
              cartItemId,
              dish,
              quantity,
              selectedOptions,
              selectedVariant,
              calculatedPrice: totalPrice
            },
            'add'
          )
        ];
      }
    });

    if (showToastAlert) {
      const variantTitle = selectedVariant ? ` (${selectedVariant.name})` : '';
      toast.success('已加入选购单', `${dish.name}${variantTitle} x${quantity} (¥${totalPrice.toFixed(2)})`);
    }

    // 全程监听食客加购行为
    userJourneyTracker.trackAction(
      'add_to_cart',
      `加购餐品: ${dish.name} x${quantity} (¥${totalPrice.toFixed(2)})`,
      { dishId: dish.id, dishName: dish.name, quantity, price: totalPrice, diningMode },
      'cart_active'
    );
  };

  // -------------------------------------------------------------
  // Real Usable QR Code Engine Execution (单点/直接支付/组合扫码加购与直达支付)
  // -------------------------------------------------------------
  const executeQrAction = useCallback(
    (payload: QrActionPayload) => {
      if (!payload) return;

      if (payload.type === 'single') {
        const dish = dishes.find((d) => d.id === payload.dishId);
        if (!dish) {
          toast.error('未找到对应菜品', `菜品 ID: ${payload.dishId} 暂未在当前菜单中发现`);
          return;
        }

        const variant = payload.variantId
          ? dish.variants?.find((v) => v.id === payload.variantId)
          : undefined;

        const unitPrice = variant ? variant.price : dish.price;
        const qty = payload.qty || 1;
        const options = payload.options || {};
        const totalPrice = unitPrice * qty;

        handleAddToCart(dish, qty, options, totalPrice, false, variant);

        if (payload.action === 'quick_pay') {
          setActiveNavTab('checkout');
          setIsCartOpen(false);
          const varText = variant ? ` (${variant.name})` : '';
          toast.success(
            '扫码直达收银台',
            `已为您将【${dish.name}${varText}】加入收银台，请核对并支付`
          );
          playScannerBeep('beep_order');
        } else {
          setActiveNavTab('cart');
          const varText = variant ? ` (${variant.name})` : '';
          toast.success(
            '扫码加购成功',
            `已自动将【${dish.name}${varText} x${qty}】加入选购单`
          );
          playScannerBeep('beep_cart');
        }
      } else if (payload.type === 'combo') {
        let addedCount = 0;
        payload.items.forEach((item) => {
          const dish = dishes.find((d) => d.id === item.dishId);
          if (dish) {
            const variant = item.variantId
              ? dish.variants?.find((v) => v.id === item.variantId)
              : undefined;
            const unitPrice = variant ? variant.price : item.price || dish.price;
            const qty = item.qty || 1;
            const options = item.selectedOptions || {};
            handleAddToCart(dish, qty, options, unitPrice * qty, false, variant);
            addedCount++;
          }
        });

        if (payload.action === 'combo_pay') {
          setActiveNavTab('checkout');
          setIsCartOpen(false);
          toast.success(
            '扫码套餐直达支付',
            `【${payload.comboName}】(共 ${addedCount} 样餐品) 已自动装入收银台，请核对并完成支付`
          );
          playScannerBeep('beep_order');
        } else {
          setActiveNavTab('cart');
          toast.success(
            '扫码套餐加购成功',
            `【${payload.comboName}】(共 ${addedCount} 样餐品) 已自动加入选购单`
          );
          playScannerBeep('beep_cart');
        }
      } else if (payload.type === 'coupon') {
        // 优惠券扫码直领与风控校验
        const claimRes = claimCouponByCode(payload.couponCode, { currentTruckId: truck.id });
        if (claimRes.success) {
          playScannerBeep('beep_coupon');
          toast.success(
            '优惠券领取成功',
            claimRes.message
          );
          userJourneyTracker.trackAction(
            'claim_coupon_qr',
            `扫码领取优惠券: ${payload.couponCode}`,
            { couponCode: payload.couponCode, truckId: truck.id },
            'cart_active'
          );
        } else {
          playScannerBeep('beep_error');
          toast.warning('优惠券领取提示', claimRes.message);
        }
      } else if (payload.type === 'table') {
        // 桌台扫码接入
        setDiningMode('dine_in');
        playScannerBeep('beep_table');
        toast.info(
          '识别就餐桌位二维码',
          `桌号: ${payload.tableCode} · 正在接入点餐台...`
        );
        if (tableSession.ready) {
          tableSession.actions.scan(payload.tableCode, payload.token, payload.shortCode);
        }
      } else if (payload.type === 'pickup') {
        // 订单取餐码核销识别（真闭环：匹配 → 核销落库 + 事件广播；不匹配 → 报错）
        playScannerBeep('beep_order');
        const scanCode = payload.pickupCode;
        const matched = orders.find((o) =>
          verifyPickupCode(scanCode, { pickupCode: o.pickupCode, orderNo: o.orderNo })
        );
        if (matched) {
          const verifiedAt = new Date().toISOString();
          const updatedOrders = orders.map((o) =>
            o.id === matched.id || o.orderNo === matched.orderNo
              ? { ...o, pickupVerifiedAt: verifiedAt, pickupVerifiedBy: '餐车扫码核销' }
              : o
          );
          setOrders(updatedOrders);
          safeSetStorage('obsidian_truck_orders', updatedOrders);
          dispatchPickupVerifiedEvent({
            orderId: matched.id,
            orderNo: matched.orderNo,
            pickupCode: scanCode,
            pickupShelfCode: getPickupShelfCode(matched.orderNo, matched.pickupCode),
            verifiedAt,
            verifiedBy: '餐车扫码核销',
            channel: (matched.channelType as 'delivery' | 'pickup' | 'dine_in') || 'pickup'
          });
          toast.success('取餐核对成功', `取餐核对成功 · 单号 ${matched.orderNo}`);
        } else {
          toast.error('核对码不匹配任何进行中订单');
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dishes, truck.id, tableSession]
  );

  // 1. 挂载时检测 URL 搜索参数（真实手机相机扫码打开 / 浏览器访问）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const search = window.location.search;
    const pathname = window.location.pathname;
    if (!search && !pathname.includes('/t/')) return;
    if (!search.includes('action=') && !search.includes('table=') && !search.includes('coupon=') && !search.includes('dishId=') && !search.includes('combo=') && !pathname.includes('/t/')) return;

    const payload = parseQrScanResult(window.location.href);
    if (payload) {
      if (payload.type === 'table') {
        setDiningMode('dine_in');
      }
      // 避免页面刷新重复加购或领券，在非桌台模式下清理 URL 参数
      if (payload.type !== 'table') {
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);
      }
      setTimeout(() => {
        executeQrAction(payload);
      }, 400);
    }
  }, [executeQrAction]);

  // 2. 监听站内扫码枪/扫码摄像头/仿真调试事件
  useEffect(() => {
    const handleCustomQrAction = (e: Event) => {
      const customEvent = e as CustomEvent<QrActionPayload>;
      if (customEvent.detail) {
        executeQrAction(customEvent.detail);
      }
    };
    window.addEventListener('URBAN_RADAR_QR_ACTION', handleCustomQrAction);
    return () => {
      window.removeEventListener('URBAN_RADAR_QR_ACTION', handleCustomQrAction);
    };
  }, [executeQrAction]);

  const handleQuickAdd = (dish: DishItem, e: React.MouseEvent) => {
    e.stopPropagation();
    // 【2026-11-18 多店】门店售罄/联动售罄：顾客端加购硬拦截（详情弹窗另有一层拦截）
    const target = dish as ResolvedDish;
    if (target?.storeSoldOut) {
      toast.warning('本店已售罄', target.soldOutReason || '该菜品当前不可点');
      return;
    }
    if (!dish.available) {
      toast.warning('暂不可选', `${dish.name} 已售罄或暂时无法供应`);
      return;
    }

    // If has required options or variants, open modal for customization
    if ((dish.optionGroups && dish.optionGroups.length > 0) || (dish.variants && dish.variants.length > 0)) {
      openDishSpec(dish);
      return;
    }

    handleAddToCart(dish, 1, {}, dish.price, true);
  };

  const handleUpdateCartQuantity = (cartItemId: string, newQty: number) => {
    userJourneyTracker.trackAction(
      'modify_cart_qty',
      `修改选购项数量为: ${newQty}`,
      { cartItemId, newQty },
      'cart_active'
    );
    if (newQty <= 0) {
      setCart((prev) => prev.filter((i) => i.cartItemId !== cartItemId));
      toast.info('已移除餐品');
    } else {
      setCart((prev) =>
        prev.map((item) => {
          if (item.cartItemId === cartItemId) {
            const unitPrice = item.calculatedPrice / item.quantity;
            // 数量变更：打上当前操作者 + 『改量』戳记（ownerLeft/leftAt 随条目透传保留）
            return stampCartItem(
              { ...item, quantity: newQty, calculatedPrice: unitPrice * newQty },
              'qty'
            );
          }
          return item;
        })
      );
    }
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((i) => i.cartItemId !== cartItemId));
    toast.info('已从选购单移除');
  };

  const handleClearCart = () => {
    userJourneyTracker.trackAction('clear_cart', '主动清空选购单', {}, 'cart_active');
    setCart([]);
    toast.info('选购单已清空');
  };

  const handleCheckout = (
    notes: string,
    couponCode?: string,
    paymentMethod?: string,
    paymentVoucher?: PaymentVoucher,
    pickupCode?: string
  ): string | void => {
    // 检查当前餐车及对应就餐方式的营业状态
    const activeTruckStatus = getTruckBusinessStatus(truck.id || 'truck-01');
    if (!activeTruckStatus.isOpen) {
      toast.error('当前餐车站台已打烊歇业', `${activeTruckStatus.closeReason || '暂停接单中'}，预计恢复接单时间：${activeTruckStatus.reopenTime}`);
      return;
    }
    if (diningMode === 'dine_in' && activeTruckStatus.dineInOpen === false) {
      toast.error('当前餐车暂停堂食就餐', '该餐车暂未开放堂食就座点单，请在商家后台开启堂食或切换到车自提/外卖配送');
      return;
    }
    if (diningMode === 'delivery' && activeTruckStatus.deliveryOpen === false) {
      toast.error('当前餐车暂停外卖配送', '该餐车暂未开放外卖专送，请在商家后台开启外卖或切换到车自提/堂食');
      return;
    }
    if (diningMode === 'pickup' && activeTruckStatus.pickupOpen === false) {
      toast.error('当前餐车暂停到车自提', '该餐车暂未开放到车自提预订，请在商家后台开启自提或切换外卖/堂食');
      return;
    }

    // T3 授权判定下沉数据层：桌台会话内无下单权限 → 阻断并引导申请加入
    if (diningMode === 'dine_in' && !tableSession.actions.canOrder()) {
      toast.error('暂不能下单', '你需要先加入本桌点餐并获得授权');
      setMembersPanelOpen(true);
      return;
    }
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const isDineIn = diningMode === 'dine_in';
    const isPickup = diningMode === 'pickup';
    const newOrderNo = paymentVoucher?.orderNo || (isDineIn
      ? `UR-DIN-${randomSuffix}`
      : isPickup
      ? `UR-PK-${randomSuffix}`
      : `UR-${randomSuffix}`);

    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

    // FIX(审计P0): 结算优惠券必须从用户券包真实解析抵扣金额并核销，
    // 取代原先写死 `(couponCode || isVIPActive) ? 5 : 0` 的假实现。
    const itemCategories = cart.map((i) => i.dish.category as string);
    // 配送费改由统一引擎按商家配置计算（满免配门槛则 0，自提/堂食恒 0），不再写死 80/5。
    const deliveryFeeForCoupon = computeDeliveryFee(totalCartPrice, diningMode);
    const resolvedCoupon = resolveCouponByCode(couponCode, {
      subtotal: totalCartPrice,
      deliveryFee: deliveryFeeForCoupon,
      diningMode,
      itemCategories,
      /* 【P3-c】指定菜品券命中判定 + 命中金额基数（calculatedPrice） */
      dishIds: cart.map((i) => i.dish.id),
      dishLines: cart.map((i) => ({ dishId: i.dish.id, price: i.calculatedPrice }))
    });
    let couponSaving = 0;
    let appliedCouponCode: string | undefined;
    if (resolvedCoupon?.record && resolvedCoupon.eligibility.usable) {
      couponSaving = resolvedCoupon.eligibility.maxDiscount;
      appliedCouponCode = resolvedCoupon.record.coupon.code;
    } else if (resolvedCoupon?.record) {
      appliedCouponCode = couponCode;
    }
    // FIX(审计P0-收口): 落库金额必须与结算页同源。
    // 此前这里写死 `>=80?0:5` 与 VIP 立减 5，导致结算页显示 60、订单入库 63。
    const orderTotals = computeOrderTotals({
      /* 【P3-c】带 dishId 供落库同源解析指定菜品券 */
      items: cart.map((i) => ({ calculatedPrice: i.calculatedPrice, quantity: i.quantity, dishId: i.dish.id })),
      diningMode,
      couponCode: couponSaving > 0 ? appliedCouponCode || couponCode : null,
      paymentMethod: paymentMethod || 'wechat',
      isVIPActive
    });
    const discount = orderTotals.totalDiscount;
    const deliveryFee = orderTotals.deliveryFee;
    const finalAmount = orderTotals.payable;

    const boundTbl = isDineIn ? getCurrentBoundTable() : null;
    const finalDeliveryAddress = isDineIn
      ? `${boundTbl?.zoneLabel || '餐车外摆区'} · ${boundTbl?.code || 'A2'} 号桌 (${boundTbl?.guests || 2}人就餐)`
      : isPickup
      ? '黑曜石流动餐车 01 号（大悦城北座中庭 · 自提专窗）'
      : deliveryAddress;

    const activeTruckSnapshotConfig = getActiveTruckConfig();
    // 取餐核对码（防跑单）：优先结算页传入的码 → 其次支付凭证的离线恢复码 → 最后本地随机生成（排除已有码）
    const finalPickupCode =
      pickupCode ||
      paymentVoucher?.offlineRecoveryCode ||
      generateUniquePickupCode(orders.map((o) => o.pickupCode).filter(Boolean) as string[]);
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      orderNo: newOrderNo,
      userId: userProfile.uid,
      userPhone: userProfile.phone,
      customerName: userProfile.nickname || '先锋食客',
      truckId: activeTruckSnapshotConfig.id || truck.id || 'truck-01',
      truckName: truck.name,
      truckLocation: activeTruckSnapshotConfig.locationName,
      truckLocationSnapshot: {
        truckId: activeTruckSnapshotConfig.id || truck.id || 'truck-01',
        truckName: truck.name,
        latitude: activeTruckSnapshotConfig.latitude,
        longitude: activeTruckSnapshotConfig.longitude,
        locationName: activeTruckSnapshotConfig.locationName,
        deliveryRadiusKm: activeTruckSnapshotConfig.deliveryRadiusKm,
        snapshotAt: new Date().toISOString()
      },
      channelType: diningMode,
      channel: diningMode,
      tableCode: boundTbl?.code || (isDineIn ? 'A2' : undefined),
      tableId: boundTbl?.id || (isDineIn ? 'tbl-2' : undefined),
      tableZone: boundTbl?.zoneLabel || (isDineIn ? '餐车外摆休闲区' : undefined),
      serverName: boundTbl?.serverName || (isDineIn ? '阿豪 (No.02)' : undefined),
      items: cart.map((i) => ({
        name: i.dish.name,
        quantity: i.quantity,
        price: i.calculatedPrice / i.quantity,
        options: Object.values(i.selectedOptions).join(', ')
      })),
      totalAmount: finalAmount,
      paymentMethod: paymentMethod || 'wechat',
      paymentSettlement: paymentMethod === 'cash' ? 'offline_pending' : 'online_paid',
      pickupCode: finalPickupCode,
      paymentVoucher: paymentVoucher ? { ...paymentVoucher, offlineRecoveryCode: finalPickupCode } : undefined,
      status: 'cooking',
      statusText: isDineIn
        ? '后厨现制出餐中 (堂食)'
        : isVIPActive
        ? 'VIP 优先现制中'
        : '餐车现制中',
      createdTime: timeStr,
      // 【2026-11-25 修】createdTime 是纯时间（"13:23:04"），没有日期。
      // 运营台按日聚合（今日营收/昨日同时段/营收曲线）必须有 ISO 锚点，否则全为 0。
      updatedAt: now.toISOString(),
      estimatedDeliveryTime: isDineIn ? '约 8-10 分钟传菜上桌' : '约 12 分钟后',
      etaMinutes: isDineIn ? 8 : 12,
      courierName: isDineIn ? undefined : '黑曜石专线急速送餐员 (专线 01)',
      courierPhone: isDineIn ? undefined : '138-1829-9201',
      deliveryAddress: finalDeliveryAddress,
      progressPercent: 30
    };

    // 如果是堂食模式，将订单和菜品深度绑定到商家端对应桌台
    if (isDineIn) {
      bindOrderToMerchantTable(
        boundTbl?.code || 'A2',
        newOrderNo,
        cart.map((i) => ({
          name: i.dish.name,
          quantity: i.quantity,
          price: i.calculatedPrice / i.quantity
        })),
        finalAmount,
        boundTbl?.guests || 2
      );
      // 绑定桌台后推送云端桌台集合，保障跨设备商家端可见 (防抖在商家端已有; 此处直接同步一次)
      syncSingleModuleToCloud('tables').catch(() => {});
    }

    setOrders((prev) => [newOrder, ...prev]);
    setActiveTrackingOrderId(newOrder.id);
    // 【2026-11-18 多店】订单落库成功后，按菜品聚合扣减该店库存，并立即刷新顾客端菜单
    void createCloudOrder(newOrder, userProfile.uid).then((res) => {
      if (!res?.success) return;
      const qtyByDish = new Map<string, number>();
      cart.forEach((i) => {
        const dishId = i.dish?.id;
        if (!dishId) return;
        qtyByDish.set(dishId, (qtyByDish.get(dishId) || 0) + i.quantity);
      });
      qtyByDish.forEach((qty, dishId) => {
        void deductDishStock(dishId, truck.id, qty, { reason: 'order', orderNo: newOrderNo });
      });
      // 扣完立即失效缓存并重读，避免菜单继续展示已售罄菜
      invalidateDishStoreCache();
      void loadDishStoreContext(truck.id).then((c) => setStoreCtx(c)).catch(() => {});
    });

    /**
     * 【2026-10-09 阶段三】堂食结算 → 桌台就餐完成 → 清台闭环。
     * 同桌**任意一人**结算都会触发：订单落云 + 桌台置保洁 + 云端会话关闭，
     * 其余成员端靠 5s 轮询对账自动退桌，不需要各自再点一次。
     * 必须在 setCart([]) 之前调用——要用此刻的 cart 快照。
     */
    if (isDineIn && boundTbl?.code) {
      void settleDineInTable({
        tableCode: boundTbl.code,
        sessionId: tableCartKey || tableSession.activeSession?.sessionId,
        orderNo: newOrderNo,
        items: cart.map((i) => ({
          name: i.dish.name,
          quantity: i.quantity,
          price: i.calculatedPrice / i.quantity,
          participantId: i.participantId || '',
          participantName: i.participantName || ''
        })),
        subtotal: totalCartPrice,
        total: finalAmount,
        paidBy: tableSession.identity?.participantId || '',
        paidByName: tableSession.myParticipant?.displayName || undefined
      })
        .then((r) => {
          // 只做提示，绝不反转「订单已生成」这个既成事实
          if (!r.tableCleared || !r.sessionClosed) {
            console.warn('[App] 堂食清台未完全同步:', r.message);
          }
        })
        .catch(() => {});
    }

    setCart([]);

    // 自动化打印流水线：客户在线支付成功后，即时驱动绑定的打印机出纸
    // 性能手术：打印调度引擎移出首屏，按需加载（handleCheckout 非 async，用 .then 链）
    if (!_dispatchAutoPrintForPaidOrder) {
      import('./utils/autoPrintDispatcherEngine').then((m) => {
        _dispatchAutoPrintForPaidOrder = m.dispatchAutoPrintForPaidOrder;
        _dispatchAutoPrintForPaidOrder(newOrder).catch((err) => {
          console.warn('自动化打印流水线调度捕获异常:', err);
        });
      });
    } else {
      _dispatchAutoPrintForPaidOrder(newOrder).catch((err) => {
        console.warn('自动化打印流水线调度捕获异常:', err);
      });
    }

    // FIX(审计P0): 真实券结算后核销该券（标记已使用 + 绑定订单号）
    if (appliedCouponCode && couponSaving > 0) {
      // 2026-11-19：补传实抵金额/订单额/餐车 → 写入核销流水（此前无流水，无法回答「谁核销的」）
      const _orderAny = newOrder as any;
      markCouponUsed(appliedCouponCode, newOrderNo, undefined, {
        discountAmount: couponSaving,
        orderAmount:
          typeof _orderAny?.totalAmount === 'number'
            ? _orderAny.totalAmount
            : typeof _orderAny?.grandTotal === 'number'
            ? _orderAny.grandTotal
            : undefined,
        truckId: _orderAny?.truckId
      });
      userJourneyTracker.trackAction(
        'apply_coupon',
        `结算成功核销优惠券 [${appliedCouponCode}] (立减 ¥${couponSaving.toFixed(2)})`,
        { code: appliedCouponCode, saving: couponSaving, orderNo: newOrderNo },
        'completed'
      );
    }

    // 自动接入特许加盟分账清算引擎 (Phase 4 自动化 D+1 细账归集)
    try {
      const tenantCtx = globalFranchiseEngine.getContext();
      const targetFranId = tenantCtx.isHqUser ? 'FRAN-SH-001' : tenantCtx.currentFranchiseeId;
      globalFranchiseSplitEngine.recordOrderSplit(newOrder, targetFranId, tenantCtx.currentTruckId);
    } catch {
      // 容灾静默降级
    }

    // 全程监听：记录订单成功提交节点
    userJourneyTracker.trackAction(
      'submit_order',
      `成功提交并支付订单: ${newOrderNo} (¥${finalAmount.toFixed(2)})`,
      { orderNo: newOrderNo, amount: finalAmount, channel: diningMode, itemsCount: newOrder.items.length },
      'completed'
    );
    userJourneyTracker.markOrderSuccess(newOrderNo, finalAmount);

    toast.success(
      isDineIn ? '堂食订单已成功提交！' : '订单已成功提交并同步至腾讯云！',
      isDineIn
        ? `订单号 ${newOrderNo} · 已绑定 ${boundTbl?.code || 'A2'} 号桌，后厨火速现制中`
        : `订单号 ${newOrderNo} (UID: ${userProfile.uid.slice(-6)})，餐车正在火速为您现制`
    );
    return newOrderNo;
  };

  const isManualScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleCategorySelect = (cat: CategoryType) => {
    // 【2026-11-20 优惠券包】点击普通分类即退出券包独立界面，回到菜品滚动流
    setIsCouponWalletMode(false);
    setActiveCategory(cat);
    setActiveSubCategory('all');
    setOnlyDiscountFilter(false);
    setCategoryScrollProgress(0);
    setHighlightedCategorySection(cat);

    // 监听分类切换
    userJourneyTracker.trackAction(
      'select_category',
      `切换并浏览品类: ${categoryTaxonomy[cat]?.name || cat}`,
      { category: cat },
      'browsing'
    );

    if (soundFeedbackEnabled) {
      playCategorySnapSound();
    }

    // Set lock flag so scrollspy doesn't override during smooth scroll animation
    isManualScrollingRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isManualScrollingRef.current = false;
      setHighlightedCategorySection(null);
    }, 1100);

    // Smooth scroll to target category section breakpoint
    const sectionEl = document.getElementById(`category-section-${cat}`);
    if (sectionEl) {
      const scrollContainer = mainScrollContainerRef.current;
      if (scrollContainer) {
        const containerTop = scrollContainer.getBoundingClientRect().top;
        const elementTop = sectionEl.getBoundingClientRect().top;
        const currentScroll = scrollContainer.scrollTop;
        const stickyOffset = 6;
        const targetScroll = currentScroll + (elementTop - containerTop) - stickyOffset;
        scrollContainer.scrollTo({
          top: Math.max(0, targetScroll),
          behavior: 'smooth'
        });
      } else {
        const headerEl = document.getElementById('main-unified-header');
        const headerHeight = headerEl ? headerEl.offsetHeight : 52;
        const stickyOffset = headerHeight + 14;
        const elementPosition = sectionEl.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = Math.max(0, elementPosition - stickyOffset);

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    }

    // Trigger Category Brand Popup if conditions are met
    if (cat !== 'all' && cat !== 'popular') {
      const brandConfigs = getCategoryBrandConfigs();
      const cfg = brandConfigs[cat];
      if (cfg && shouldShowCategoryBrandModal(cat, cfg)) {
        setActiveCategoryBrandModal(cfg);
        recordCategoryBrandModalSeen(cat);
      }
    }
  };

  // 【2026-11-20 优惠券包】侧边栏券包入口：唤起右侧独立券包界面 (不触碰 activeCategory，
  // 菜品流状态原样保留；scrollspy 由 isCouponWalletMode 守卫停用，高亮稳定停在券包标签)
  // 徽章计数与 CouponWalletPanel「可使用」tab 同源判定：status=available 且未过期 (排除已过期票)
  const countUsableCoupons = () => {
    try {
      const now = new Date();
      return getAvailableUserCoupons().filter((r) => {
        const exp = r.coupon?.expireDate;
        return !(exp && new Date(`${exp}T23:59:59`) < now);
      }).length;
    } catch {
      return 0;
    }
  };

  const handleCouponWalletSelect = () => {
    setIsCouponWalletMode(true);
    setShowCouponWalletGuide(false); // 引导即完成：打开券包后气泡收回并写已读标记
    try { localStorage.setItem(COUPON_WALLET_GUIDE_DISMISSED_KEY, '1'); } catch { /* ignore */ }
    setHighlightedCategorySection(null);
    // 打开时刷新一次可用券徽章（商家派新券/核销后保持准确）
    setCouponWalletCount(countUsableCoupons());
    userJourneyTracker.trackAction(
      'open_coupon_wallet',
      '打开侧边栏「优惠券包」独立界面',
      {},
      'browsing'
    );
  };

  // 仅关闭引导气泡（不打开券包，写已读标记永不再弹）
  const dismissCouponWalletGuide = () => {
    setShowCouponWalletGuide(false);
    try { localStorage.setItem(COUPON_WALLET_GUIDE_DISMISSED_KEY, '1'); } catch { /* ignore */ }
  };

  // 可用券数量徽章：挂载时初始化一次（进出券包界面时由 handleCouponWalletSelect / onCountChange 刷新）
  useEffect(() => {
    setCouponWalletCount(countUsableCoupons());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 券包标签主题色：切换餐车重读 + 商家改色广播（THEME_EVENT）实时刷新
  useEffect(() => {
    setCouponWalletColorState(getCouponWalletColor(truck.id));
    const bumpColor = () => setCouponWalletColorState(getCouponWalletColor(truck.id));
    window.addEventListener(COUPON_WALLET_THEME_EVENT, bumpColor);
    return () => window.removeEventListener(COUPON_WALLET_THEME_EVENT, bumpColor);
  }, [truck.id]);

  // 首次入场气泡引导：进点餐首页且菜单加载完成后延迟 1.2s 弹出（等侧边栏标签入场动画结束）；
  // 已读标记（obsidian_coupon_wallet_guide_dismissed）存在则永不再弹；
  // 仅顾客端角色弹（商家/骑手端视图加载期间顾客端菜单短暂渲染过，需角色守卫防气泡误弹滞留）
  useEffect(() => {
    if (activeNavTab !== 'home' || isLoadingMenu || isCouponWalletMode || currentRole !== 'customer') return;
    let dismissed = false;
    try { dismissed = localStorage.getItem(COUPON_WALLET_GUIDE_DISMISSED_KEY) === '1'; } catch { /* ignore */ }
    if (dismissed) return;
    const t = setTimeout(() => {
      // 券包标签已渲染（入场动画完成）才弹气泡
      if (document.querySelector('[data-sidebar-wallet="coupon-wallet"]')) {
        setShowCouponWalletGuide(true);
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [activeNavTab, isLoadingMenu, isCouponWalletMode, currentRole]);

  // 菜品穿透锚点定位器 (Dish Penetration Anchor Locator)
  const scrollToDish = (dishId: string) => {
    const targetDish = dishes.find((d) => d.id === dishId);
    if (!targetDish) return;

    // 若当前品类筛选排除了该菜品，重置为主列表视图
    if (activeCategory !== 'all' && activeCategory !== targetDish.category) {
      setActiveCategory('all');
    }
    // 清除顶层搜索词以确保完整菜品流呈现在文档流中
    if (searchQuery) {
      setSearchQuery('');
    }

    // 锁定手动滚动标记，避免 ScrollSpy 在平滑动画中误报
    isManualScrollingRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isManualScrollingRef.current = false;
    }, 1300);

    setTimeout(() => {
      const dishEl = document.getElementById(`dish-item-${dishId}`);
      if (dishEl) {
        const scrollContainer = mainScrollContainerRef.current;
        if (scrollContainer) {
          const containerTop = scrollContainer.getBoundingClientRect().top;
          const elementTop = dishEl.getBoundingClientRect().top;
          const currentScroll = scrollContainer.scrollTop;
          const stickyOffset = 70;
          const targetScroll = currentScroll + (elementTop - containerTop) - stickyOffset;
          scrollContainer.scrollTo({
            top: Math.max(0, targetScroll),
            behavior: 'smooth'
          });
        } else {
          dishEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        // 激活聚光脉冲穿透高亮动画
        dishEl.classList.remove('dish-anchor-highlight');
        void dishEl.offsetWidth; // 触发 DOM 重绘
        dishEl.classList.add('dish-anchor-highlight');
        setTimeout(() => {
          dishEl.classList.remove('dish-anchor-highlight');
        }, 2400);

        toast.success('穿透锚定成功', `已精准定位至「${targetDish.name}」`);
      } else {
        const sectionEl = document.getElementById(`category-section-${targetDish.category}`);
        if (sectionEl) {
          sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }, 100);
  };

  const scrollEndTimerRef = useRef<NodeJS.Timeout | null>(null);
  const toastInfoTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 联动滚动监听器 (ScrollSpy) — 菜品卡片滚动时实时联动侧边栏与微触感反馈机制
  useEffect(() => {
    if (activeNavTab !== 'home') return;
    // 【2026-11-20 优惠券包】券包独立界面模式下停用 scrollspy：
    // 右侧不再渲染菜品流，滚动不应抢走侧边栏的「优惠券包」高亮
    if (isCouponWalletMode) return;

    let ticking = false;
    const scrollContainer = mainScrollContainerRef.current;

    const handleWindowScrollSpy = () => {
      if (isManualScrollingRef.current) return;

      setIsScrollingDishes(true);
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      scrollEndTimerRef.current = setTimeout(() => {
        setIsScrollingDishes(false);
      }, 250);

      if (!ticking) {
        window.requestAnimationFrame(() => {
          ticking = false;
          if (isManualScrollingRef.current) return;

          const sectionElements = document.querySelectorAll<HTMLElement>('[data-category-section]');
          if (sectionElements.length === 0) return;

          // 计算断点激活线：当在独立滚动主容器中时，以容器顶部+35px为判定线
          const containerRect = scrollContainer?.getBoundingClientRect();
          const headerEl = document.getElementById('main-unified-header');
          const headerRect = headerEl?.getBoundingClientRect();
          const activationThreshold = containerRect
            ? containerRect.top + 35
            : (headerRect ? headerRect.bottom + 25 : 77);

          // 页面触底检测：当到达底部附近时，自动高亮最后一个在售品类（如酥脆小食）
          const isNearBottom = scrollContainer
            ? scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 60
            : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;

          if (isNearBottom) {
            const lastSection = sectionElements[sectionElements.length - 1];
            const lastCat = lastSection?.getAttribute('data-category-section') as CategoryType;
            if (lastCat) {
              if (lastCat !== activeCategory) {
                setActiveCategory(lastCat);
                if (soundFeedbackEnabled) {
                  const idx = ORDERED_CATEGORY_KEYS.indexOf(lastCat);
                  playCategoryLinkSound(idx >= 0 ? idx : 0);
                }
              }
              setCategoryScrollProgress(1);
            }
            return;
          }

          let activeSectionId: CategoryType | null = null;
          let currentSectionProgress = 0;

          // 遍历各个分类断点，找到视口激活线下方/交汇的最优断点，并计算该分类内部的滚动进度
          sectionElements.forEach((el) => {
            const sectionCat = el.getAttribute('data-category-section') as CategoryType;
            const rect = el.getBoundingClientRect();
            // 只要断点的 top 小于等于激活线，说明已经滚动进入此分类
            if (rect.top <= activationThreshold) {
              activeSectionId = sectionCat;
              const sectionHeight = Math.max(rect.height, 1);
              const scrolledPast = activationThreshold - rect.top;
              currentSectionProgress = Math.max(0, Math.min(1, scrolledPast / sectionHeight));
            }
          });

          // 若尚未滚入第一分类或者位于页面顶部区域，默认高亮第一个展示分类
          if (!activeSectionId && sectionElements.length > 0) {
            const firstCat = sectionElements[0].getAttribute('data-category-section') as CategoryType;
            if (firstCat) {
              activeSectionId = firstCat;
              currentSectionProgress = 0;
            }
          }

          if (activeSectionId) {
            setCategoryScrollProgress(Number(currentSectionProgress.toFixed(2)));

            if (activeSectionId !== activeCategory) {
              setActiveCategory(activeSectionId);

              // 触发品类切换反馈 (微触感音效 + 联动提示 HUD)
              if (soundFeedbackEnabled) {
                const idx = ORDERED_CATEGORY_KEYS.indexOf(activeSectionId);
                playCategoryLinkSound(idx >= 0 ? idx : 0);
              }

              const cfg = categoryTaxonomy[activeSectionId];
              if (cfg) {
                const count = categoryCounts[activeSectionId] || 0;
                setLinkageToastInfo({
                  catName: cfg.name,
                  icon: cfg.icon || '🍽️',
                  count
                });
                if (toastInfoTimeoutRef.current) clearTimeout(toastInfoTimeoutRef.current);
                toastInfoTimeoutRef.current = setTimeout(() => {
                  setLinkageToastInfo(null);
                }, 1300);
              }
            }
          }
        });
        ticking = true;
      }
    };

    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleWindowScrollSpy, { passive: true });
    }
    window.addEventListener('scroll', handleWindowScrollSpy, { passive: true });
    return () => {
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleWindowScrollSpy);
      }
      window.removeEventListener('scroll', handleWindowScrollSpy);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      if (toastInfoTimeoutRef.current) clearTimeout(toastInfoTimeoutRef.current);
    };
  }, [activeNavTab, activeCategory, soundFeedbackEnabled, categoryCounts, isCouponWalletMode]);

  const handleScrollToMenu = () => {
    if (menuSectionRef.current) {
      menuSectionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavSelect = (tab: NavTabType) => {
    if (tab === 'home') {
      setNavHistory(['home']);
      setActiveNavTab('home');
      /* 底栏切「点餐」也同步 URL，避免视图已变 home 而地址栏仍停在 /landing */
      syncRouteToBrowser({ role: currentRole, tab: 'home' });
      if (mainScrollContainerRef.current) {
        mainScrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'order_messages') {
      setSynergyInitialRoomMode(undefined);
      setSynergySubViewMode('session_list');
      navigateTo('order_messages');
    } else {
      navigateTo(tab);
    }
  };

  const isFullScreenView =
    activeNavTab === 'tracking' ||
    activeNavTab === 'orders' ||
    activeNavTab === 'profile' ||
    activeNavTab === 'order_messages';

  // ============ 客食端预览：根层分栏（v3）· 生效判定链 ============
  const [isDesktopDevice, setIsDesktopDevice] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia(DESKTOP_MEDIA_QUERY).matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsDesktopDevice(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  const wsPrefsLive = useSyncExternalStore(subscribeWorkspacePrefs, getWorkspacePrefsSnapshot);
  const previewRole: PreviewRoleId | null =
    currentRole === 'merchant' || currentRole === 'rider' || currentRole === 'platform' ? currentRole : null;
  const previewFeatureOn = isDesktopDevice && previewRole !== null && wsPrefsLive.previewControl.masterEnabled && wsPrefsLive.previewControl.ends[previewRole];
  const previewColumnOpen = previewFeatureOn && previewRole !== null && wsPrefsLive.previewPanelOpen[previewRole];
  // embed 预览轻量模式：暂停 CSS 装饰动画（html[data-embed-lite] 规则）
  useEffect(() => {
    if (IS_READONLY_EMBED) {
      document.documentElement.dataset.embedLite = '1';
    } else {
      delete document.documentElement.dataset.embedLite;
    }
  }, []);

  // 全站启动时拉取云端工作台设置偏好数据，根据云端数据的值确定本次表单内容最大宽度
  useEffect(() => {
    fetchPrefsFromCloud().catch(() => {});
  }, []);

  const togglePreviewPanel = (open: boolean) => {
    if (previewRole) mergeLocalPrefs({ previewPanelOpen: { [previewRole]: open } as Partial<Record<PreviewRoleId, boolean>> });
  };

  // 手机端全屏横向滑动手势切换核心导航按钮 (点餐 / 专送 / 消息 / 餐车 / 工单 / 我的)
  const isAnyCustomerModalOpen = Boolean(
    selectedDishForDetail ||
    isCartOpen ||
    isVIPModalOpen ||
    isAddressModalOpen ||
    isCloudbaseModalOpen ||
    isMessageFormModalOpen ||
    isTableBindModalOpen ||
    isFilterModalOpen ||
    isDeliveryRangeModalOpen ||
    activeCategoryBrandModal
  );

  const {
    feedback: swipeFeedback,
    touchHandlers: swipeTouchHandlers,
    mouseHandlers: swipeMouseHandlers
  } = useMobileSwipeNav({
    activeTab: activeNavTab,
    onSelectTab: handleNavSelect,
    disabled: currentRole !== 'customer' || isAnyCustomerModalOpen
  });

  return (
    <MotionConfig reducedMotion={IS_READONLY_EMBED ? 'always' : 'user'}>
      {/* 统一路由登录门：需要核验身份时全屏接管（商户端 / 骑手端共用，保持 Hook 计数始终稳定） */}
      {authGateRole ? (
        <Suspense fallback={<div className="h-screen w-full bg-[#0b0b0c]" />}>
        <AuthGateView
          role={authGateRole}
          onSwitchRole={(next) => {
            setAuthGateRole(next);
            setTargetAuthRole(next);
          }}
          onSuccess={(session, role) => {
            handleStaffRiderAuthSuccess(session, role);
          }}
          onOpenPlatform={() => {
            // 【2026-11-21】三端入口统一收在后台：从商户/骑手门禁可直接切到平台总控
            setAuthGateRole(null);
            setIsPlatformAuthModalOpen(true);
            syncRouteToBrowser({ role: 'platform' });
          }}
          onCancel={() => {
            setAuthGateRole(null);
            setCurrentRole('customer');
            switchTier('CUSTOMER');
            persistUserRole('customer');
            syncRouteToBrowser({ role: 'customer', tab: 'home' });
            toast.info('已切回前台顾客点餐');
          }}
        />
        </Suspense>
      ) : (
        <div className="h-screen w-full flex overflow-hidden">
      <div className="flex-1 min-w-0 h-full">
        <>
      {/* 1. 商家端工作台 (Keep-Alive 保活容器，状态、横向导航与滚动位置完全持久化) */}
      {mountedRoles.merchant && (
        <div
          id="role-container-merchant"
          className={`w-full min-h-screen ${currentRole === 'merchant' ? 'block' : 'hidden'}`}
          style={{ display: currentRole === 'merchant' ? 'block' : 'none' }}
        >
          <ToastSurface position="float" />
          <Suspense fallback={RoleViewFallback}>
            <MerchantSystemView
              dishes={dishes}
              orders={orders}
              truck={truck}
              initialTab={merchantActiveTab as any}
              activeTabControlled={merchantActiveTab as any}
              onTabChange={(tab) => {
                setMerchantActiveTab(tab);
                safeSetStorage('obsidian_merchant_active_tab', tab);
                syncRouteToBrowser({ role: 'merchant', merchantTab: tab });
              }}
              isRoleActive={currentRole === 'merchant'}
              merchantSession={merchantSession}
              onOpenPhoneAuth={() => {
                setTargetAuthRole('merchant');
                setAuthGateRole('merchant');
              }}
              onLogoutMerchant={() => {
                logoutMerchant();
                setMerchantSession(null);
                setCurrentRole('customer');
                switchTier('CUSTOMER');
                persistUserRole('customer');
                syncRouteToBrowser({ role: 'customer', tab: 'home' });
                toast.info('已退出商家工作台，切回前台顾客点餐');
              }}
              onUpdateDishes={setDishes}
              onAdvanceOrderStatus={handleAdvanceOrderStatus}
              onRejectOrder={handleRejectOrder}
              onDeleteOrder={handleDeleteOrder}
              onUpdateTruckLocation={handleUpdateTruckLocation}
              onSwitchRole={handleSelectRole}
              onAuditRefund={handleAuditRefund}
              onSyncOrderItems={handleSyncTableOrderItems}
              onToggleNonRefundable={handleToggleNonRefundable}
            />
          </Suspense>
          {/* 出票链路监控与控制台（2026-10-05 会话-07：云端→商家页→打印桥→打印机四节点可视化 + 单次/顺序/强制中断/一键修复） */}
          <Suspense fallback={null}>
            <PrintChainControlFab orders={orders} />
          </Suspense>
        </div>
      )}

      {/* 2. 骑士配送专送工作台 (Keep-Alive 保活容器) */}
      {mountedRoles.rider && (
        <div
          id="role-container-rider"
          className={`w-full min-h-screen ${currentRole === 'rider' ? 'block' : 'hidden'}`}
          style={{ display: currentRole === 'rider' ? 'block' : 'none' }}
        >
          <ToastSurface position="float" />
          <Suspense fallback={RoleViewFallback}>
            <RiderSystemView
              orders={orders}
              truck={truck}
              riderSession={riderSession}
              onOpenPhoneAuth={() => {
                setTargetAuthRole('rider');
                setAuthGateRole('rider');
              }}
              onLogoutRider={() => {
                logoutRider();
                setRiderSession(null);
                setCurrentRole('customer');
                switchTier('CUSTOMER');
                persistUserRole('customer');
                syncRouteToBrowser({ role: 'customer', tab: 'home' });
                toast.info('已退出骑士专送工作台，切回前台顾客点餐');
              }}
              onAdvanceOrderStatus={handleAdvanceOrderStatus}
              onUpdateTruckLocation={handleUpdateTruckLocation}
              onSwitchRole={handleSelectRole}
            />
          </Suspense>
        </div>
      )}

      {/* 3. 平台端总控工作台 (Keep-Alive 保活容器) */}
      {mountedRoles.platform && (
        <div
          id="role-container-platform"
          className={`min-h-screen bg-[#fcfcfb] text-[#111827] flex flex-col antialiased ${currentRole === 'platform' ? 'flex' : 'hidden'}`}
          style={{ display: currentRole === 'platform' ? 'flex' : 'none' }}
        >
          <ToastSurface position="float" />
          <Header
            cartCount={totalCartCount}
            onOpenCart={() => navigateTo('cart')}
            onOpenRadar={() => navigateTo('tracking')}
            onOpenVIP={() => setIsVIPModalOpen(true)}
            isVIPActive={isVIPActive}
            diningMode={diningMode}
            onDiningModeChange={handleDiningModeChange}
            deliveryAddress={deliveryAddress}
            onChangeAddress={() => setIsAddressModalOpen(true)}
            currentRole={currentRole}
            onSelectRole={handleSelectRole}
            onOpenAuthGate={(role) => setAuthGateRole(role)}
            pendingOrdersCount={orders.filter((o) => o.status === 'cooking').length}
            activeNavTab={activeNavTab}
            previousNavTab={previousNavTab}
            onBackToMenu={handleBackNav}
            onOpenCloudbaseModal={() => setIsCloudbaseModalOpen(true)}
            onOpenMessageForm={() => setIsMessageFormModalOpen(true)}
            unreadMessagesCount={totalUnreadMessages}
            isCloudbaseConnected={isCloudbaseConnected}
            deliveryEvaluation={deliveryEvaluation}
            currentTable={
              tableSession.activeSession?.tableCode
                ? `${tableSession.activeSession.tableCode} 号桌`
                : currentBoundTable?.code
                ? `${currentBoundTable.code} 号桌`
                : 'A-08 桌'
            }
            onSwitchTable={() => setIsTableBindModalOpen(true)}
            truckSpotName="黑曜石01车 · 北座中庭"
            onOpenPickupDetail={() => setIsDeliveryRangeModalOpen(true)}
          />
          <main className="w-full px-2 sm:px-4 lg:px-6 py-2 flex-grow">
            <Suspense fallback={RoleViewFallback}>
              <PlatformSystemView
                orders={orders}
                onSelectRole={handleSelectRole}
                showToast={(msg) => toast.info(msg)}
              />
            </Suspense>
          </main>
        </div>
      )}

      {/* 4. 顾客端前台点餐体验区 (Keep-Alive 保活容器) */}
      {/* 【2026-11-21 入口隔离】后台地址 /merchant 启动时 currentRole=merchant，
          mountedRoles.customer 为 false → 客食端整棵树不再挂载。原先该容器无条件渲染，
          导致后台首开要为客食端多付大量请求（实测 2161KB）。
          切回前台时 Keep-Alive 的 effect 会把 customer 置 true 并按需挂载。 */}
      {mountedRoles.customer && (
      <div
        id="role-container-customer"
        className={`customer-font-scope w-full h-full ${currentRole === 'customer' ? 'block' : 'hidden'}`}
        style={{ display: currentRole === 'customer' ? 'block' : 'none' }}
      >
        {/* ⛔ 分辨率锁定 RESOLUTION LOCK（产品负责人 2026-09-16 指定）：
            客食端在电脑端统一装入 iPhone 15 Pro Max 手机壳视口（逻辑 430×932 CSS px）。
            尺寸唯一权威来源 src/constants/deviceViewport.ts —— 任何 AI/开发者修复
            其他问题时禁止改动分辨率；确需变更必须获产品负责人明确授权。 */}
        <CustomerPhoneFrame>
        <div 
          className="absolute inset-0 w-full text-[#121212] flex flex-col bg-white selection:bg-black selection:text-white font-sans antialiased overflow-hidden"
        >
          {/* 【2026-11-29 toast 内嵌置顶槽位】与底部导航栏同级的布局组件：
              toast 出现时在最顶部平滑展开（推挤内容）、2 秒后收起，任何界面始终置顶 */}
          <ToastSurface position="embedded" />

          {/* 手机端横向滑动快速切换按钮浮动反馈 HUD */}
          <SwipeGestureIndicator feedback={swipeFeedback} />

          {/* Full-Screen Container matching requested layout */}
          <div className="w-full h-full bg-white flex flex-col relative overflow-hidden">
        {/* 桌台身份就绪加载态（2026-10-06）：匿名登录在真机上最长需数秒，期间
            identity 未就绪会让桌台相关 UI（矩阵入口/守卫/申请）全部静默缺席，
            用户看起来像「点击没反应/渲染异常」。此处给明确的加载反馈。 */}
        {diningMode === 'dine_in' && !tableSession.ready && (
          <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center bg-page-bg">
            <div className="w-10 h-10 border-3 border-border-main border-t-accent-orange rounded-full animate-spin mb-4" />
            <div className="text-sm text-text-muted font-medium animate-pulse">正在就绪桌台身份…</div>
            <div className="text-xs text-text-muted mt-1">首次进入需要完成云端登录，请稍候</div>
          </div>
        )}
        {/* T3 桌台门禁：仅在存在 URL 扫码参数且未入座、且未打开选座开台弹窗时显示，彻底杜绝双组件同时打开冲突 */}
        {hasScanParams && diningMode === 'dine_in' && tableSession.ready && !tableSession.activeSession && !isTableBindModalOpen && (
          <div className="absolute inset-0 z-[70] overflow-y-auto bg-page-bg">
            <TableScanLanding
              tableCode={scanParams.table}
              token={scanParams.token}
              shortCode={scanParams.shortCode}
              onEntered={() => {
                /* 入座判定由 activeSession 事件驱动，无需手动解除门禁 */
              }}
              onClose={() => {
                setDiningMode('delivery');
                toast.info('已退出扫码点餐', '已切换回外卖专送模式');
              }}
              onOpenMatrix={() => {
                setIsTableBindModalOpen(true);
              }}
              showToast={(msg) => toast.info(msg)}
            />
          </div>
        )}

        {/* T3 同桌成员管理面板 */}
        <TableMembersPanel
          open={membersPanelOpen && !!tableSession.activeSession}
          onClose={() => setMembersPanelOpen(false)}
          showToast={(msg) => toast.info(msg)}
        />

        {/* T3 授权弹窗（2026-10-05 挂载）：组件此前从未挂载到任何页面——数据链路
            （B 申请上云→A 轮询物化）全通但 UI 缺席，桌主收不到授权请求。
            组件自带队列判空（current 为 null 时不渲染），全局挂载安全。 */}
        <TableLinkAlertDialog showToast={(msg) => toast.info(msg)} />

        {/* Top Header with Dynamic Dining Mode Selector, Role Switcher Dropdown (仅在点单等主界面显示，全屏界面由各界面专属标题栏承载) */}
        {!isFullScreenView && activeNavTab !== 'checkout' && activeNavTab !== 'landing' && (
          <div className="shrink-0 w-full z-40">
            <Header
              cartCount={totalCartCount}
              onOpenCart={() => navigateTo('cart')}
              onOpenRadar={() => navigateTo('tracking')}
              onOpenVIP={() => navigateTo('profile')}
              isVIPActive={isVIPActive}
              diningMode={diningMode}
              onDiningModeChange={handleDiningModeChange}
              onGoLanding={() => navigateTo('landing')}
              deliveryAddress={deliveryAddress}
              onChangeAddress={() => setIsAddressModalOpen(true)}
              currentRole={currentRole}
              onSelectRole={handleSelectRole}
              onOpenAuthGate={(role) => setAuthGateRole(role)}
              pendingOrdersCount={orders.filter((o) => o.status === 'cooking').length}
              activeNavTab={activeNavTab}
              previousNavTab={previousNavTab}
              onBackToMenu={handleBackNav}
              onOpenCloudbaseModal={() => setIsCloudbaseModalOpen(true)}
              onOpenMessageForm={() => {
                setSynergyInitialRoomMode(undefined);
                setSynergySubViewMode('session_list');
                navigateTo('order_messages');
              }}
              unreadMessagesCount={totalUnreadMessages}
              isCloudbaseConnected={isCloudbaseConnected}
              deliveryEvaluation={deliveryEvaluation}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              currentTable={
                tableSession.activeSession?.tableCode
                  ? `${tableSession.activeSession.tableCode} 号桌`
                  : currentBoundTable?.code
                  ? `${currentBoundTable.code} 号桌`
                  : 'A-08 桌'
              }
              onSwitchTable={() => setIsTableBindModalOpen(true)}
              truckSpotName="黑曜石01车 · 北座中庭"
              onOpenPickupDetail={() => setIsDeliveryRangeModalOpen(true)}
              currentTruckId={truck.id}
              currentTruckName={truck.name}
              truckOptions={truckOptions}
              onChangeTruck={handleChangeTruck}
              activeCategoryName={categoryTaxonomy[activeCategory]?.name}
              activeOrderNo="8921"
              onOpenFilterModal={() => setIsFilterModalOpen(true)}
              onlyDiscountFilter={onlyDiscountFilter}
              onToggleDiscountFilter={() => setOnlyDiscountFilter((prev) => !prev)}
              allDishes={storeDishes}
              dishQuantitiesInCart={dishQuantitiesInCart}
              onSelectDish={(d) => {
                tableSession.actions.reportDishClick(d.id, d.name);
                openDishSpec(d);
              }}
              onQuickAdd={(d, e) => handleQuickAdd(d, e)}
              onAnchorToDish={(d) => scrollToDish(d.id)}
              onAnchorToCategory={(catKey) => handleCategorySelect(catKey as CategoryType)}
              activeFilterCount={activeFilterCount}
            />
          </div>
        )}

      {/* Main Content Area - Independently scrollable, flex-1, strictly bounded above bottom navbar so navbar never covers content */}
      <main 
        id="main-content-scroll-area"
        ref={mainScrollContainerRef}
        style={{
          WebkitOverflowScrolling: 'touch',
          scrollPaddingTop: isFullScreenView ? '0px' : '64px',
          scrollPaddingBottom: isFullScreenView ? '60px' : '110px'
        }}
        className={`flex-1 min-h-0 w-full relative ${
          activeNavTab === 'checkout' || activeNavTab === 'order_messages'
            ? 'overflow-hidden p-0 m-0 flex flex-col h-full'
            : isFullScreenView
            ? 'overflow-y-auto overflow-x-hidden w-full p-0 m-0 overscroll-contain touch-pan-y scroll-smooth [scrollbar-gutter:stable]'
            : 'overflow-y-auto overflow-x-hidden w-full px-0 sm:px-2 pt-0 pb-16 overscroll-contain touch-pan-y scroll-smooth [scrollbar-gutter:stable]'
        }`}
      >
        {/* 界面无缝极速切换：0 延迟即刻响应，轻量 0.12s 顺滑淡入，告别整屏缩放与卡顿 */}
        <motion.div
          key={activeNavTab}
          id={`tab-view-container-${activeNavTab}`}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: 0.12,
            ease: 'easeOut'
          }}
          className={`w-full flex-1 flex flex-col min-h-0 ${
            activeNavTab === 'checkout' || activeNavTab === 'order_messages'
              ? 'h-full'
              : ''
          }`}
        >
            {/* 【2026-11-29 统一入口页】独立界面：餐车切换顶栏 + Hero + 三栏模式（快速领券）
                + 优惠轮播（按车隔离）+ 出摊排期日历（按车隔离）+ 切车骨架屏。
                点「立即点餐」CTA 进入点餐界面（home 菜单视图）。 */}
            {activeNavTab === 'landing' ? (
              <LandingPage
                truckId={truck.id}
                truckName={truck.name}
                locationName={truck.currentLocationName}
                heroImage="/img/hero/landing-hero.webp?v=1"
                businessStatus={(() => {
                  const st = getTruckBusinessStatus(truck.id || 'truck-01');
                  return {
                    isOpen: st.isOpen,
                    statusLabel: st.statusLabel,
                    closeReason: st.closeReason,
                    reopenTime: st.reopenTime,
                    dineInOpen: st.dineInOpen,
                    deliveryOpen: st.deliveryOpen,
                    pickupOpen: st.pickupOpen
                  };
                })()}
                diningMode={diningMode}
                onDiningModeChange={handleDiningModeChange}
                onChangeTruck={handleChangeTruck}
                truckOptions={truckOptions}
                loading={homeEntryLoading}
                showToast={(msg) => toast.info(msg)}
                onEnterMenu={() => navigateTo('home')}
                orders={orders}
              />
            ) : activeNavTab === 'checkout' ? (
          <Suspense fallback={<div className="w-full min-h-[60vh]" />}>
          <CheckoutPageView
            items={cart}
            deliveryAddress={deliveryAddress}
            onChangeAddress={(addr) => {
              setDeliveryAddress(addr);
              toast.info('配送地址已修改');
            }}
            onOpenAddressModal={() => setIsAddressModalOpen(true)}
            diningMode={diningMode}
            onDiningModeChange={handleDiningModeChange}
            isVIPActive={isVIPActive}
            onBackToMenu={handleBackNav}
            onUpdateCartQuantity={handleUpdateCartQuantity}
            onRemoveCartItem={handleRemoveCartItem}
            onCompleteCheckout={(notes, coupon, paymentMethod, voucher, pickupCode) => {
              return handleCheckout(notes, coupon, paymentMethod, voucher, pickupCode) || '';
            }}
            onGoToTracking={(orderId) => {
              if (orderId) setActiveTrackingOrderId(orderId);
              navigateTo('tracking');
            }}
            onGoToOrders={() => navigateTo('orders')}
          />
          </Suspense>
        ) : activeNavTab === 'cart' ? (
          <CartPageView
            /* 【2026-11-21】新版购物车改为「受控优先」：App 是唯一真源 */
            userProfile={userProfile}
            onBackToMenu={handleBackNav}
            onOpenAddressManager={() => setIsAddressModalOpen(true)}
            items={cart}
            onUpdateQuantity={(cartItemId, newQty) => handleUpdateCartQuantity(cartItemId, newQty)}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onProceedToCheckout={() => navigateTo('checkout')}
            onCompleteCheckout={(notes, coupon, paymentMethod, voucher, pickupCode) => {
              const res = handleCheckout(notes, coupon, paymentMethod, voucher, pickupCode);
              return typeof res === 'string' ? res : '';
            }}
            onGoToTracking={(orderId) => {
              if (orderId) setActiveTrackingOrderId(orderId);
              navigateTo('tracking');
            }}
            deliveryAddress={deliveryAddress}
            onOpenAddress={() => setIsAddressModalOpen(true)}
            isVIPActive={isVIPActive}
            diningMode={diningMode}
            onDiningModeChange={handleDiningModeChange}
            boundTable={currentBoundTable}
            onBindTable={() => setIsTableBindModalOpen(true)}
          />
        ) : activeNavTab === 'tracking' ? (
          (() => {
            // 【2026-11-18 数据接线审计】删掉 INITIAL_ORDERS 兜底与 '#DEL-9912' 假单号兜底：
            // 原来找不到订单就用演示种子顶一份，追踪页会展示一张不存在的单。
            // 现在找不到就是 undefined → OrderTrackingView 走自己的空态。
            const activeTrackingOrder =
              (activeTrackingOrderId ? orders.find((o) => isOrderMatch(o, activeTrackingOrderId)) : null) ||
              orders.find((o) => o.status === 'delivering') ||
              orders.find((o) => o.status === 'cooking') ||
              orders[0];

            return (
              <Suspense fallback={<div className="w-full min-h-[60vh]" />}>
              <OrderTrackingView
                orderId={
                  activeTrackingOrder?.orderNo
                    ? `#${activeTrackingOrder.orderNo.replace(/^#/, '')}`
                    : activeTrackingOrder?.id
                }
                order={activeTrackingOrder}
                truck={truck}
                deliveryAddress={deliveryAddress}
                onBackToMenu={handleBackNav}
                onAdvanceOrderStatus={handleAdvanceOrderStatus}
                onApplyRefund={handleApplyRefund}
              />
              </Suspense>
            );
          })()
        ) : activeNavTab === 'orders' ? (
          <Suspense fallback={<div className="w-full min-h-[60vh]" />}>
          <OrdersPageView
            orders={orders}
            onOpenRadar={(orderId) => {
              if (orderId) setActiveTrackingOrderId(orderId);
              navigateTo('tracking');
            }}
            onOpenVIP={() => setIsVIPModalOpen(true)}
            onGoToMenu={handleBackNav}
            userProfile={userProfile}
            onOrdersUpdated={setOrders}
            onApplyRefund={handleApplyRefund}
            onRefreshOrders={() => {
              // 【2026-11-18 修复】原实现是假刷新：不请求云端，直接把 cooking 改成 delivering，
              // 还提示「订单状态已刷新」。这里改成真拉 truck_orders 并按 orderNo 合并。
              void pullTruckOrders(getOrderScopeTruckIds())
                .then(({ ok, orders: cloudOrders }) => {
                  if (!ok) {
                    toast.error('云端拉取失败', '请检查网络后重试（本地订单不受影响）');
                    return;
                  }
                  if (!cloudOrders.length) {
                    toast.info('云端暂无订单', '当前账号下还没有跨设备订单');
                    return;
                  }
                  setOrders((prev) => mergeTruckOrderLists(prev, cloudOrders));
                  toast.success('已从云端同步订单', `合并 ${cloudOrders.length} 条`);
                })
                .catch(() => toast.error('云端拉取失败', '请稍后重试'));
            }}
          />
          </Suspense>
        ) : activeNavTab === 'profile' ? (
          <Suspense fallback={<div className="w-full min-h-[60vh]" />}>
          <ProfilePageView
            onOpenRadar={() => navigateTo('tracking')}
            onOpenVIP={() => navigateTo('profile')}
            onOpenAddress={() => setIsAddressModalOpen(true)}
            onOpenCoupons={() => navigateTo('coupons')}
            onOpenCloudSync={() => setIsCloudbaseModalOpen(true)}
            onGoToMenu={handleBackNav}
            currentAddress={deliveryAddress}
            isVIPActive={isVIPActive}
            userProfile={userProfile}
            onProfileUpdated={setUserProfile}
            orders={orders}
            onOrdersUpdated={setOrders}
          />
          </Suspense>
        ) : activeNavTab === 'coupons' ? (
          <Suspense fallback={<div className="w-full min-h-[60vh]" />}>
          <CouponsCenterView
            onBack={handleBackNav}
            isVIPActive={isVIPActive}
            onGoToMenu={handleBackNav}
            onSelectCouponToUse={() => {
              // 券的选中态由结算页按「最优可用」自动判定，这里只负责把用户带回下单链路
              navigateTo('cart');
              toast.success('已加入本单可用券池', '结算时将自动抵扣最优金额');
            }}
          />
          </Suspense>
        ) : activeNavTab === 'order_messages' ? (
          <Suspense fallback={RoleViewFallback}>
            <TruckSynergyRoomPageView
              orders={orders}
              dishes={dishes}
              viewerRole={currentRole}
              onBackToMenu={handleBackNav}
              onTrackOrder={(ordId) => {
                setActiveTrackingOrderId(ordId);
                navigateTo('tracking');
              }}
              onAdvanceOrderStatus={handleAdvanceOrderStatus}
              onRejectOrder={handleRejectOrder}
              onAuditRefund={handleAuditRefund}
              onSyncOrderItems={handleSyncTableOrderItems}
              showToast={(t, d) => toast.success(t, d)}
              diningMode={diningMode}
              onSwitchTable={() => setIsTableBindModalOpen(true)}
              initialRoomMode={synergyInitialRoomMode}
              initialCommunityTruckId={synergyInitialTruckId}
              onSubViewModeChange={setSynergySubViewMode}
            />
          </Suspense>
        ) : (
          <>
            {/* A1号桌同桌多人点餐小组件：灵动组件变形效果 + 竖向多头像点餐状态流 */}
            {diningMode === 'dine_in' && (
              <DynamicTableMorphWidget
                currentTable={
                  tableSession.activeSession?.tableCode ||
                  currentBoundTable?.code ||
                  'A1'
                }
                onSwitchTable={() => setIsTableBindModalOpen(true)}
                showToast={(title, desc) => toast.info(title, desc)}
                diningMode={diningMode}
              />
            )}

            {/* Menu Dishes Sequential Content: Displayed by Category in Ordered Sequence with Linked Breakpoints */}
            <div ref={menuSectionRef} className="w-full min-w-0 pt-1">
              {isLoadingMenu ? (
                <DishSkeletonGrid count={6} viewMode={viewMode} />
              ) : categorySections.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-[#e2e2df] space-y-3.5 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-[#F6F6F4] flex items-center justify-center mx-auto text-[#71767b] shadow-2xs">
                    <FilterX className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-black">未找到符合条件的菜品</h3>
                    <p className="text-xs text-[#71767b] max-w-sm mx-auto mt-1">
                      {onlyDiscountFilter
                        ? '当前分类下暂无专属特惠菜品，可重置特惠筛选或查看全部'
                        : '尝试清除搜索关键词或重置筛选条件，查看黑曜石餐车全部招牌佳肴。'}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('popular');
                        setSearchQuery('');
                        setOnlyDiscountFilter(false);
                        setFilterOptions(INITIAL_FILTER_OPTIONS);
                        toast.info('已重置所有筛选条件');
                      }}
                      className="px-4 py-2 bg-black text-white text-xs font-semibold rounded-xl hover:bg-[#37352F] transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <span>重置并查看全部</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRefreshMenu}
                      className="px-3.5 py-2 bg-[#F6F6F4] text-[#37352F] text-xs font-semibold rounded-xl hover:bg-[#E2E2DF] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>刷新数据</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 min-h-0 relative items-start">
                  {/* Left Column: Delivery Category Sidebar */}
                  <DeliveryCategorySidebar
                    categories={storeCategoryKeys}
                    labelOverrides={storeCategoryLabels}
                    activeCategory={activeCategory}
                    onSelectCategory={handleCategorySelect}
                    categoryCounts={categoryCounts}
                    categoryCartCounts={categoryCartCounts}
                    categoryScrollProgress={categoryScrollProgress}
                    isScrolling={isScrollingDishes}
                    soundFeedbackEnabled={soundFeedbackEnabled}
                    onToggleSoundFeedback={() => setSoundFeedbackEnabled((prev) => !prev)}
                    couponWalletActive={isCouponWalletMode}
                    couponWalletCount={couponWalletCount}
                    onSelectCouponWallet={handleCouponWalletSelect}
                    couponWalletColor={couponWalletColor}
                    couponWalletGuidePulse={showCouponWalletGuide}
                  />

                  {/* Right Column: Ordered Category Breakpoints & Dish Stream */}
                  <div className={`flex-1 min-w-0 bg-white ${cart.length > 0 ? 'pb-36' : 'pb-24'} select-none relative transition-[padding] duration-normal`}>
                    {/* 【2026-11-20 优惠券包】券包独立界面模式：替换整个右侧滚动区内容，
                        正常加载下不渲染（isCouponWalletMode 默认 false），与菜品滚动流完全独立 */}
                    {isCouponWalletMode ? (
                      <Suspense fallback={<div className="w-full min-h-[40vh]" />}>
                        <CouponWalletPanel
                          onBackToMenu={() => setIsCouponWalletMode(false)}
                          onCountChange={setCouponWalletCount}
                        />
                      </Suspense>
                    ) : (
                      <>
                    {/* Unified Sticky Header Strip with Vertical Gear-Wheel Mask Transition & Circular Indicator */}
                    <CategoryStickyHeaderBar
                      activeCategory={activeCategory}
                      categorySections={categorySections}
                      categories={storeCategoryKeys}
                      labelOverrides={storeCategoryLabels}
                    />

                    {categorySections.map((section, sectionIdx) => {
                      return (
                        <section
                          key={section.catKey}
                          id={`category-section-${section.catKey}`}
                          data-category-section={section.catKey}
                          className="w-full min-w-0"
                        >
                          {/* Subtle section separator divider when scrolling past first category */}
                          {sectionIdx > 0 && (
                            <div className="pt-3 pb-1 px-3 flex items-center gap-2 select-none opacity-40">
                              <div className="h-[1px] flex-1 bg-[#E2E4E8]" />
                              <span className="text-[9px] tabular-nums uppercase tracking-wider text-[#A8A6A1]">
                                {storeCategoryLabels[section.catKey]?.trim() || section.category.name}
                              </span>
                              <div className="h-[1px] flex-1 bg-[#E2E4E8]" />
                            </div>
                          )}

                          {/* Dishes in this Category Section */}
                          {viewMode === 'grid2' ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-2.5 p-1.5 sm:p-3 bg-white">
                              {section.dishes.map((dish) => {
                                const isDishOutOfRange =
                                  diningMode === 'delivery' &&
                                  deliveryEvaluation.isOutOfRange &&
                                  (dish.orderType === 'delivery' || dish.orderType === 'both');

                                return (
                                  <DishCard
                                    key={dish.id}
                                    dish={dish}
                                    diningMode={diningMode}
                                    searchQuery={searchQuery}
                                    cartQuantity={dishQuantitiesInCart[dish.id] || 0}
                                    onSelect={(d) => {
                                      tableSession.actions.reportDishClick(d.id, d.name);
                                      openDishSpec(d);
                                    }}
                                    onQuickAdd={(d, e) => handleQuickAdd(d, e)}
                                    isMultiSelectMode={isMultiSelectMode}
                                    isSelected={selectedDishIds.has(dish.id)}
                                    onToggleSelect={(d) => handleToggleSelect(d)}
                                    isOutOfRange={isDishOutOfRange}
                                    deliveryRadiusKm={deliveryEvaluation.radiusKm}
                                    currentDistanceKm={deliveryEvaluation.distanceKm}
                                    onOutOfRangeClick={() => setIsDeliveryRangeModalOpen(true)}
                                    companionInteraction={companionDishInteractions[dish.id]}
                                    onCompanionBadgeClick={(msg) => toast.info('同桌点单协同', msg)}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <div className="bg-white">
                              {section.dishes.map((dish) => {
                                const isDishOutOfRange =
                                  diningMode === 'delivery' &&
                                  deliveryEvaluation.isOutOfRange &&
                                  (dish.orderType === 'delivery' || dish.orderType === 'both');

                                return (
                                  <DishListRow
                                    key={dish.id}
                                    dish={dish}
                                    diningMode={diningMode}
                                    searchQuery={searchQuery}
                                    cartQuantity={dishQuantitiesInCart[dish.id] || 0}
                                    onSelect={(d) => {
                                      tableSession.actions.reportDishClick(d.id, d.name);
                                      openDishSpec(d);
                                    }}
                                    onQuickAdd={(d, e) => handleQuickAdd(d, e)}
                                    isMultiSelectMode={isMultiSelectMode}
                                    isSelected={selectedDishIds.has(dish.id)}
                                    onToggleSelect={(d) => handleToggleSelect(d)}
                                    isOutOfRange={isDishOutOfRange}
                                    deliveryRadiusKm={deliveryEvaluation.radiusKm}
                                    currentDistanceKm={deliveryEvaluation.distanceKm}
                                    onOutOfRangeClick={() => setIsDeliveryRangeModalOpen(true)}
                                    companionInteraction={companionDishInteractions[dish.id]}
                                    onCompanionBadgeClick={(msg) => toast.info('同桌点单协同', msg)}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </section>
                      );
                    })}

                    {/* End of Menu Obsidian Guarantee Card */}
                    <div className="pt-6 pb-6 text-center flex flex-col items-center justify-center gap-2 text-[#A8A6A1] select-none">
                      <div className="h-[1px] w-28 bg-[#E2E2DF]" />
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-white border border-[#E2E4E8] text-[11px] font-semibold text-[#5A5854] shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF9900]" />
                        <span>黑曜石 01 号餐车 · 现制热食全品类已浏览完毕</span>
                      </div>
                      <p className="text-[10px] text-[#A8A6A1] tabular-nums">
                        全单即点现烹 · 优质食材锁鲜直达
                      </p>
                    </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
        </motion.div>
      </main>

      {/* 【2026-11-20 优惠券包】首次入场气泡引导（portal 定位到侧边栏券包标签旁；点气泡即打开券包完成引导；仅顾客端角色渲染） */}
      {currentRole === 'customer' && (activeNavTab === 'home' || showCouponWalletGuide) && (
        <CouponWalletGuideBubble
          visible={showCouponWalletGuide && activeNavTab === 'home' && !isCouponWalletMode}
          accentColor={couponWalletColor}
          onOpenWallet={handleCouponWalletSelect}
          onDismiss={dismissCouponWalletGuide}
        />
      )}

      {/* 菜品卡片滚动与侧边栏联动反馈悬浮指示器 (Floating Linked Scroll HUD)
          必须限定在点餐首页：HUD 是 position:fixed 且渲染在 main 之外，
          离开首页后滚动事件仍会写 linkageToastInfo，缺此守卫会跨页残留压住别的页面。 */}
      <AnimatePresence>
        {activeNavTab === 'home' && linkageToastInfo && isScrollingDishes && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-45 pointer-events-none"
          >
            <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#001020]/92 backdrop-blur-md text-white rounded-full shadow-xl border border-[#5A5854]/80 text-xs font-semibold">
              <span className="text-sm select-none">{linkageToastInfo.icon}</span>
              <span className="text-[#c99b3a] font-bold">{linkageToastInfo.catName}</span>
              <span className="text-[#A8A6A1] text-[10.5px] tabular-nums">
                共 {linkageToastInfo.count} 款 · 浏览 {Math.round(categoryScrollProgress * 100)}%
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#c99b3a] animate-pulse" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Batch Action Bar for Multi-Select */}
      <BatchActionBar
        isMultiSelectMode={isMultiSelectMode}
        selectedCount={selectedDishes.length}
        totalSelectedAmount={totalSelectedAmount}
        isAllSelected={isAllSelected}
        onToggleSelectAll={handleToggleSelectAll}
        onClearSelection={handleClearSelection}
        onBatchAddToCart={handleBatchAddToCart}
        onExitMultiSelect={handleExitMultiSelect}
      />

      {/* Advanced Filter Modal */}
      <FilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        options={filterOptions}
        onChange={setFilterOptions}
        resultCount={filteredDishes.length}
      />

      {/* Modals & Drawers */}
      {/* 菜品规格选择界面（2026-11-28 设计稿替换）：暂未接线，交互跑设计稿演示数据。
          回滚方式：把 USE_NEW_DISH_SPEC_SHEET 置 false 即恢复原 DishDetailModal。 */}
      {USE_NEW_DISH_SPEC_SHEET ? (
        <>
          {USE_NATIVE_DISH_SPEC_SHEET ? (
            <DishSpecSheetV2
              dish={selectedDishForDetail}
              diningMode={diningMode}
              onClose={() => setSelectedDishForDetail(null)}
              onAddToCart={(d, qty, opts, price, variant) => handleAddToCart(d, qty, opts, price, true, variant)}
              isOutOfRange={diningMode === 'delivery' && deliveryEvaluation.isOutOfRange}
              deliveryRadiusKm={deliveryEvaluation.radiusKm}
              currentDistanceKm={deliveryEvaluation.distanceKm}
              onOpenQr={() => setQrDishForSheet(selectedDishForDetail)}
              onToast={(title, desc) => toast.info(title, desc)}
              storeName={truck.name}
            />
          ) : (
            <DishSpecSheet
              dish={selectedDishForDetail}
              diningMode={diningMode}
              onClose={() => setSelectedDishForDetail(null)}
              onAddToCart={(d, qty, opts, price, variant) => handleAddToCart(d, qty, opts, price, true, variant)}
              isOutOfRange={diningMode === 'delivery' && deliveryEvaluation.isOutOfRange}
              deliveryRadiusKm={deliveryEvaluation.radiusKm}
              currentDistanceKm={deliveryEvaluation.distanceKm}
              onSwitchToPickup={() => {
                setDiningMode('pickup');
                toast.info('已切换为到车自提模式 (免配送费/无配送范围限制)');
              }}
              onOpenQr={() => setQrDishForSheet(selectedDishForDetail)}
              onToast={(title, desc) => toast.info(title, desc)}
            />
          )}
          <DishQrCodeModal
            isOpen={Boolean(qrDishForSheet)}
            onClose={() => setQrDishForSheet(null)}
            dish={qrDishForSheet}
            showToast={(title, desc) => toast.info(title, desc)}
          />
        </>
      ) : (
        <DishDetailModal
          dish={selectedDishForDetail}
          diningMode={diningMode}
          isOpen={Boolean(selectedDishForDetail)}
          onClose={() => setSelectedDishForDetail(null)}
          onAddToCart={(d, qty, opts, price, variant) => handleAddToCart(d, qty, opts, price, true, variant)}
          isOutOfRange={diningMode === 'delivery' && deliveryEvaluation.isOutOfRange}
          deliveryRadiusKm={deliveryEvaluation.radiusKm}
          currentDistanceKm={deliveryEvaluation.distanceKm}
          onSwitchToPickup={() => {
            setDiningMode('pickup');
            toast.info('已切换为到车自提模式 (免配送费/无配送范围限制)');
          }}
          onChangeAddress={() => setIsAddressModalOpen(true)}
        />
      )}

      {/* Delivery Range Diagnostic & Fleet Switching Modal */}
      <DeliveryRangeModal
        isOpen={isDeliveryRangeModalOpen}
        onClose={() => setIsDeliveryRangeModalOpen(false)}
        evaluation={deliveryEvaluation}
        activeTruck={getActiveTruckConfig()}
        deliveryAddress={deliveryAddress}
        cartItemCount={cart.length}
        onSwitchToPickup={() => {
          setDiningMode('pickup');
          setIsDeliveryRangeModalOpen(false);
          toast.info('已切换为到车自提模式 (免配送费/无配送范围限制)');
        }}
        onChangeAddress={() => {
          setIsDeliveryRangeModalOpen(false);
          setIsAddressModalOpen(true);
        }}
        onSelectTruck={(truckId) => {
          setTruckConfigVersion((v) => v + 1);
          toast.success('已切换当前选定餐车', '商品配送范围与距离已自动重新评估，购物车已平移');
        }}
      />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onCheckout={handleCheckout}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setActiveNavTab('checkout');
        }}
        deliveryAddress={deliveryAddress}
        onOpenAddress={() => setIsAddressModalOpen(true)}
        isVIPActive={isVIPActive}
        diningMode={diningMode}
        onDiningModeChange={handleDiningModeChange}
        currentRole={currentRole}
        onSelectRole={handleSelectRole}
        pendingOrdersCount={orders.filter((o) => o.status === 'cooking').length}
        dishes={dishes}
        onAddToCart={(dish) => {
          handleAddToCart(dish, 1, {}, dish.price, false);
        }}
        onGoToCategory={(cat, subCat) => {
          handleCategorySelect(cat as CategoryType);
          if (subCat) {
            setActiveSubCategory(subCat);
          }
          navigateTo('home');
        }}
      />

      {welcomeCouponOpen && (
        <WelcomeCouponModal
          mode="firstVisit"
          onClose={() => setWelcomeCouponOpen(false)}
        />
      )}

      <VIPPerkModal
        isOpen={isVIPModalOpen}
        onClose={() => setIsVIPModalOpen(false)}
        isVIPActive={isVIPActive}
        onToggleVIP={() => {
          setIsVIPActive((v) => {
            const next = !v;
            toast.info(next ? 'VIP 权益已启用' : 'VIP 权益已暂停');
            return next;
          });
        }}
      />

      {isAddressModalOpen && (
        <Suspense fallback={null}>
          <AddressSelectorModal
            isOpen={isAddressModalOpen}
            onClose={() => setIsAddressModalOpen(false)}
            currentAddress={deliveryAddress}
            onSelectAddress={(addr) => {
              setDeliveryAddress(addr);
              toast.info('配送地址已切换', addr);
            }}
          />
        </Suspense>
      )}

      {isCloudbaseModalOpen && (
        <Suspense fallback={null}>
          <CloudbaseStatusModal
            isOpen={isCloudbaseModalOpen}
            onClose={() => setIsCloudbaseModalOpen(false)}
            dishes={dishes}
            orders={orders}
            onDishesUpdated={setDishes}
            onOrdersUpdated={setOrders}
            isConnected={isCloudbaseConnected}
            authUserId={cloudbaseAuthUserId}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <OrderHistoryMessagesModal
          isOpen={isMessageFormModalOpen}
          onClose={() => setIsMessageFormModalOpen(false)}
          orders={orders}
          dishes={dishes}
          viewerRole={currentRole}
          onAdvanceOrderStatus={handleAdvanceOrderStatus}
          onRejectOrder={handleRejectOrder}
          onAuditRefund={handleAuditRefund}
          showToast={(t, d) => toast.success(t, d)}
          onTrackOrder={() => {
            setIsMessageFormModalOpen(false);
            navigateTo('tracking');
          }}
        />
      </Suspense>

      {/* Category Brand Popup Showcase Modal */}
      <CategoryBrandModal
        isOpen={Boolean(activeCategoryBrandModal)}
        onClose={() => setActiveCategoryBrandModal(null)}
        config={activeCategoryBrandModal}
        onConfirmStartShopping={() => {
          setActiveCategoryBrandModal(null);
          handleScrollToMenu();
        }}
        onNeverShowAgain={(catId) => {
          recordCategoryBrandModalSeen(catId);
          toast.info('已记录偏好', '下次切换该品类将不再自动弹出品牌介绍');
        }}
      />

      {/* 堂食选座开台 / 换桌模态框 */}
      {isTableBindModalOpen && (
        <Suspense fallback={null}>
          <TableBindModal
            isOpen={isTableBindModalOpen}
            onClose={() => {
              setIsTableBindModalOpen(false);
              /* 【食客堂食预览模式】关掉绑桌窗后仍停留在堂食预览，不踢回外卖；
                 用户可继续浏览/选规格，下单时再由结算守卫提示绑桌。 */
            }}
            currentBoundTable={currentBoundTable}
            onConfirmBind={(table) => {
              setCurrentBoundTable(table);
              // 同步 React state：仅写 localStorage 不会触发重渲染（数据层断点修复）
              setCurrentBoundTableState(table);
              // 会话引擎同步换桌：顶栏/CCTV/中继注册都以 activeSession 为权威，缺这步会显示旧桌
              tableSession.actions.rebindTo(table.code, table.guests);
              setIsTableBindModalOpen(false);
              toast.success(`已选定 ${table.code} 号桌`, `${table.zoneLabel} · ${table.guests}人就座`);
            }}
            truckName={truck.name}
          />
        </Suspense>
      )}



      {/* Mobile Responsive Bottom Navigation */}
      {/* 【2026-11-21 入口隔离】下面这个导航不再传 onSelectRole：
          那个「全域工作台」入口能从点餐端直接切进商户/骑手控制台。
          前后台分离后，商户只能通过后台地址 https://urbradar.com/merchant 进入。 */}
      {/* 【2026-11-29 底栏换新】食客端改用 stitch 首屏设计稿的全新导航栏（点餐/消息/工单/我的），
          旧 BottomNavBar 仅保留给商家端/骑手端。购物车入口由 Header 承载，不丢功能。 */}
      {activeNavTab !== 'checkout' && !(activeNavTab === 'order_messages' && synergySubViewMode === 'chat_room') && (
        currentRole === 'customer' ? (
          <CustomerBottomNav
            activeTab={activeNavTab}
            onSelectTab={handleNavSelect}
            unreadMessagesCount={totalUnreadMessages}
          />
        ) : (
        <BottomNavBar
          activeTab={activeNavTab}
          onSelectTab={handleNavSelect}
          cartCount={totalCartCount}
          cartTotal={totalCartPrice}
          cartSavings={totalCartSavings}
          onOpenCart={() => navigateTo('cart')}
          onProceedToCheckout={() => navigateTo('checkout')}
          memberCount={tableMemberCount}
          myTotal={tableMyTotal}
          diningMode={diningMode}
          onDiningModeChange={handleDiningModeChange}
          orders={orders}
          onOpenOrders={() => navigateTo('orders')}
          isVIPActive={isVIPActive}
          onOpenVIP={() => navigateTo('profile')}
          deliveryAddress={deliveryAddress}
          onChangeAddress={() => setIsAddressModalOpen(true)}
          currentRole={currentRole}
          pendingOrdersCount={orders.filter((o) => o.status === 'cooking').length}
          onOpenAuthGate={(role) => setAuthGateRole(role)}
          onOpenCloudbase={() => setIsCloudbaseModalOpen(true)}
          onOpenMessageHub={() => {
            setSynergyInitialRoomMode(undefined);
            setSynergySubViewMode('session_list');
            navigateTo('order_messages');
          }}
        />
        )
      )}

      {/* Developer Frontend Simulation & Diagnostics Station (Admin Gated + DEV-build gated) */}
      {/* 性能手术：dev 调试组件生产环境剔除 —— DevFloatingDock/DevAuthModal/DevSimulationControlCenter
          仅 IS_DEV_BUILD 下为非 null 的 lazy 组件；生产构建恒 false，整段被摇掉。 */}
      {IS_DEV_BUILD && DevFloatingDock && (
        <Suspense fallback={null}><DevFloatingDock /></Suspense>
      )}
      {IS_DEV_BUILD && DevAuthModal && (
        <Suspense fallback={null}><DevAuthModal /></Suspense>
      )}
      {IS_DEV_BUILD && DevSimulationControlCenter && (
        <Suspense fallback={null}>
          <DevSimulationControlCenter
          orders={orders}
          onAdvanceOrderStatus={handleAdvanceOrderStatus}
          dishes={dishes}
          userProfile={userProfile}
          onProfileUpdated={(up) => setUserProfile(up)}
          onInjectSampleOrder={(type) => {
            const sampleDish = dishes[0] || { name: '炭烤和牛小汉堡', price: 68 };
            const newOrder: Order = {
              id: `ord-sim-${Date.now()}`,
              orderNo: `SIM-${Math.floor(1000 + Math.random() * 9000)}`,
              items: [
                {
                  name: sampleDish.name,
                  price: sampleDish.price || 68,
                  quantity: 2,
                  options: '秘制黑椒酱香'
                }
              ],
              totalAmount: (sampleDish.price || 50) * 2,
              status: type === 'cancel_flow' ? 'cancel_requested' : type === 'reassign_flow' ? 'rider_rejected' : 'ready',
              statusText: type === 'cancel_flow' ? '客户申请终止订单' : type === 'reassign_flow' ? '骑手拒单/切换骑手中' : '已制作完成/待取餐',
              createdTime: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
              estimatedDeliveryTime: '约20分钟',
              etaMinutes: 20,
              deliveryAddress: deliveryAddress || '静安区南京西路1601号越洋广场',
              truckName: truck.name,
              progressPercent: type === 'cancel_flow' ? 40 : 35
            };
            setOrders((prev) => [newOrder, ...prev]);
            safeSetStorage('obsidian_truck_orders', [newOrder, ...orders]);
            toast.success(`已注入仿真订单【${newOrder.orderNo}】并进入状态流水！`);
          }}
          onNavigateToTracking={() => navigateTo('tracking')}
          />
        </Suspense>
      )}

      {/* Platform Level-4 Security Access Gatekeeper */}
      <PlatformAuthModal
        isOpen={isPlatformAuthModalOpen}
        onClose={() => {
          setIsPlatformAuthModalOpen(false);
          // 从 /platform 进来又放弃认证：把地址退回前台，避免 URL 与画面不一致
          if (!isPlatformAuthorized()) syncRouteToBrowser({ role: 'customer', tab: 'home' });
        }}
        onSuccess={() => {
          setCurrentRole('platform');
          switchTier('L1');
          persistUserRole('platform');
          syncRouteToBrowser({ role: 'platform' });
          toast.success('平台总控安全门禁认证通过');
        }}
        showToast={(msg) => toast.info(msg)}
      />
        </div>
      </div>
        </CustomerPhoneFrame>
    </div>
      )}

    {/* 全局公用弹窗与硬件/云端连接中心 */}
    {isCloudbaseModalOpen && (
      <Suspense fallback={null}>
        <CloudbaseStatusModal
          isOpen={isCloudbaseModalOpen}
          onClose={() => setIsCloudbaseModalOpen(false)}
          dishes={dishes}
          orders={orders}
          onDishesUpdated={setDishes}
          isConnected={isCloudbaseConnected}
          authUserId={cloudbaseAuthUserId}
        />
      </Suspense>
    )}
    <Suspense fallback={null}>
      <OrderHistoryMessagesModal
        isOpen={isMessageFormModalOpen}
        onClose={() => setIsMessageFormModalOpen(false)}
        orders={orders}
        dishes={dishes}
        viewerRole={currentRole}
        onAdvanceOrderStatus={handleAdvanceOrderStatus}
        onRejectOrder={handleRejectOrder}
        onAuditRefund={handleAuditRefund}
        showToast={(t, d) => toast.success(t, d)}
        onTrackOrder={() => {
          setIsMessageFormModalOpen(false);
          navigateTo('tracking');
        }}
      />
    </Suspense>
  </>
      </div>

      {/* ★ 右栏 · 客食端预览壳容器列（三端共用；customer 本体不渲染） */}
      {previewColumnOpen && previewRole && (
        <CustomerPreviewColumn role={previewRole} onClose={() => togglePreviewPanel(false)} />
      )}

      {/* 收起后的重展开细把手（审计把手正上方，支持仅图标与常驻模式切换） */}
      {previewFeatureOn && !previewColumnOpen && (
        <button
          type="button"
          onClick={() => togglePreviewPanel(true)}
          className={`fixed right-0 z-40 bg-[#185FA5] text-white border border-[#0C447C] border-r-0 rounded-l-[4px] shadow-lg cursor-pointer hover:bg-[#0C447C] transition duration-normal group flex items-center justify-center ${
            wsPrefsLive.buttonDisplayMode === 'icon_only'
              ? 'p-2'
              : 'px-1 py-2.5'
          }`}
          style={{
            top: 'calc(50% - 150px)',
            ...(wsPrefsLive.buttonDisplayMode === 'always'
              ? { writingMode: 'vertical-rl', letterSpacing: '3px', fontSize: '11px', fontWeight: 700 }
              : {})
          }}
          title="展开客食端实时预览列"
        >
          {wsPrefsLive.buttonDisplayMode === 'icon_only' ? (
            <div className="flex items-center gap-1.5 overflow-hidden">
              <Smartphone className="w-3.5 h-3.5 shrink-0 text-white" />
              <span className="max-w-0 opacity-0 group-hover:max-w-[85px] group-hover:opacity-100 transition duration-normal overflow-hidden whitespace-nowrap text-[11px] font-bold">
                客食端预览
              </span>
            </div>
          ) : (
            '客食端预览'
          )}
        </button>
      )}
    </div>
      )}
    </MotionConfig>
  );
}

