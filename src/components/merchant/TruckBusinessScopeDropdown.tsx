import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Truck,
  ChevronDown,
  Power,
  UtensilsCrossed,
  Bike,
  ShoppingBag,
  Sliders,
  X,
  Layers,
  Lock,
  Building2,
  Crown,
  Pencil,
  Plus
} from 'lucide-react';
import { createPortal } from 'react-dom';
/* 【2026-11-30 阶段 A】权威车视图模式 */
import { useViewScope } from '../../contexts/ViewScopeContext';
import { AUTHORITY_VIEW_ID } from '../../utils/scopeGuard';
import { motion, AnimatePresence } from 'motion/react';
import {
  BusinessStatusConfig,
  getTruckBusinessStatus,
  getAllTruckBusinessStatuses,
  toggleTruckOperating,
  toggleTruckChannelOperating
} from '../../utils/businessStatusEngine';
import { getUnifiedTruckName } from '../../utils/truckNaming';
import {
  globalFranchiseEngine,
  FRANCHISE_TENANT_EVENT,
  FRANCHISE_POLICY_EVENT
} from '../../utils/franchiseTenantEngine';
import { FranchiseTenantContext, FranchiseDishPolicy } from '../../types/franchise';
import { getSessions } from '../../utils/tableSessionEngine';
import {
  getAllTruckConfigs,
  TRUCK_LOCATION_EVENT
} from '../../utils/truckLocationEngine';
import { renameTruck, createTruck } from '../../utils/truckRegistry';
import { getMerchantSession } from '../../utils/staffAndRiderAuthEngine';

export interface TruckScopeItem {
  truckId: string;
  truckName: string;
  status?: string;
  address?: string;
  [key: string]: any;
}

/**
 * 由定位引擎派生管控列表：名称/地址以 getAllTruckConfigs()（已叠加云端覆盖）为准。
 * status 沿用旧逻辑：配置里没有就给 'active'。
 */
const deriveFleetTrucks = (): TruckScopeItem[] => {
  try {
    return getAllTruckConfigs().map((t) => ({
      truckId: t.id,
      truckName: t.name,
      address: ((t as any).address as string) || '',
      status: ((t as any).status as string) || 'active'
    }));
  } catch {
    return [];
  }
};

interface TruckBusinessScopeDropdownProps {
  selectedTruckId: string;
  onSelectTruck: (truckId: string) => void;
  merchantTruckConfigs: TruckScopeItem[];
  businessStatus: BusinessStatusConfig;
  onOpenDetailedModal: () => void;
  showToast: (msg: string) => void;
  onOpenHQModal?: () => void;
}

export const TruckBusinessScopeDropdown: React.FC<TruckBusinessScopeDropdownProps> = ({
  selectedTruckId,
  onSelectTruck,
  merchantTruckConfigs,
  businessStatus,
  onOpenDetailedModal,
  showToast,
  onOpenHQModal
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 站点列表改为定位引擎驱动：改名/新建后由 TRUCK_LOCATION_EVENT 触发重算
  const [fleetTrucks, setFleetTrucks] = useState<TruckScopeItem[]>(() => deriveFleetTrucks());

  // 行内编辑：同一时间只展开一行
  const [editingTruckId, setEditingTruckId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ name: string; address: string }>({
    name: '',
    address: ''
  });
  const [editError, setEditError] = useState('');

  // 内联新建表单
  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState<{ name: string; address: string }>({
    name: '',
    address: ''
  });
  const [createError, setCreateError] = useState('');

  // 防止重复提交（编辑/新建共用）
  const [submitting, setSubmitting] = useState(false);

  // 权限：仅总部账号（scope === 'all'）可改名/新建
  const isHqScope = getMerchantSession()?.scope === 'all';

  // Multi-tenant franchise context & policy states
  const [franchiseContext, setFranchiseContext] = useState<FranchiseTenantContext>(() =>
    globalFranchiseEngine.getContext()
  );
  const [policies, setPolicies] = useState<FranchiseDishPolicy[]>(() =>
    globalFranchiseEngine.getPolicies()
  );

  // Maintain reactive dictionary of all trucks' business configs
  const [allStatuses, setAllStatuses] = useState<Record<string, BusinessStatusConfig>>(() =>
    getAllTruckBusinessStatuses()
  );

  // Live in-session dining tables count
  const [activeTableCount, setActiveTableCount] = useState<number>(() => {
    try {
      const sessions = getSessions();
      const count = sessions.filter((s) => s.status === 'open').length;
      return count > 0 ? count : 7;
    } catch {
      return 7;
    }
  });

  useEffect(() => {
    const handleTenant = (e: Event) => {
      const custom = e as CustomEvent<FranchiseTenantContext>;
      if (custom.detail) setFranchiseContext(custom.detail);
      else setFranchiseContext(globalFranchiseEngine.getContext());
    };
    const handlePolicy = (e: Event) => {
      const custom = e as CustomEvent<FranchiseDishPolicy[]>;
      if (custom.detail) setPolicies(custom.detail);
      else setPolicies(globalFranchiseEngine.getPolicies());
    };

    window.addEventListener(FRANCHISE_TENANT_EVENT, handleTenant);
    window.addEventListener(FRANCHISE_POLICY_EVENT, handlePolicy);
    return () => {
      window.removeEventListener(FRANCHISE_TENANT_EVENT, handleTenant);
      window.removeEventListener(FRANCHISE_POLICY_EVENT, handlePolicy);
    };
  }, []);

  // Update open tables count when opened or periodically
  useEffect(() => {
    if (!isOpen) return;
    try {
      const sessions = getSessions();
      const count = sessions.filter((s) => s.status === 'open').length;
      setActiveTableCount(count > 0 ? count : 7);
    } catch {
      // fallback
    }
  }, [isOpen]);

  // Keep allStatuses reactive to external updates
  useEffect(() => {
    const handleStatusSync = () => {
      setAllStatuses(getAllTruckBusinessStatuses());
    };
    window.addEventListener('business-status-change', handleStatusSync);
    window.addEventListener('storage', handleStatusSync);
    return () => {
      window.removeEventListener('business-status-change', handleStatusSync);
      window.removeEventListener('storage', handleStatusSync);
    };
  }, []);

  // 改名/新建会由引擎广播 TRUCK_LOCATION_EVENT：挂载一次监听并卸载清理，确保列表即时重算
  useEffect(() => {
    const handleTruckLocation = () => setFleetTrucks(deriveFleetTrucks());
    window.addEventListener(TRUCK_LOCATION_EVENT, handleTruckLocation);
    return () => window.removeEventListener(TRUCK_LOCATION_EVENT, handleTruckLocation);
  }, []);

  // Keyboard escape handler & body scroll lock (prioritize dismissing inline forms)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingTruckId !== null) {
          setEditingTruckId(null);
          setEditError('');
        } else if (isCreating) {
          setIsCreating(false);
          setCreateError('');
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, editingTruckId, isCreating]);

  const lockedCount = policies.filter((p) => p.isHqLocked).length;

  const activeTruckStatus =
    allStatuses[selectedTruckId] || businessStatus || getTruckBusinessStatus(selectedTruckId);

  const currentTruck = merchantTruckConfigs.find((t) => t.truckId === selectedTruckId) || {
    truckId: selectedTruckId,
    truckName: getUnifiedTruckName(selectedTruckId, 'short'),
    status: 'active'
  };

  const getTruckLabel = (
    t: { truckId?: string; truckName?: string; id?: string; name?: string } | string,
    format: 'short' | 'standard' | 'full' = 'standard'
  ) => {
    return getUnifiedTruckName(t, format);
  };

  // --- Real Functional Handlers for any specific truck ---

  // 1. Toggle master switch for a given truck
  const handleToggleTruckMaster = (truckId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    /* 【阶段 A】虚拟权威车只读：任何营业/渠道开关都拒绝 */
    if (truckId === AUTHORITY_VIEW_ID) {
      showToast('🔒 权威视角为只读聚合，请切换到具体餐车后操作');
      return;
    }
    const isAccessible =
      franchiseContext.isHqUser || franchiseContext.accessibleTruckIds.includes(truckId);
    const label = getTruckLabel({ truckId, truckName: '' }, 'short');

    if (!isAccessible) {
      showToast(`🔒【沙箱保护】您属于加盟商沙箱，无权管控非管辖餐车【${label}】`);
      return;
    }

    const targetStatus = allStatuses[truckId] || getTruckBusinessStatus(truckId);
    const nextIsOpen = !targetStatus.isOpen;

    const updated = toggleTruckOperating(truckId, nextIsOpen);
    setAllStatuses((prev) => ({ ...prev, [truckId]: updated }));

    if (nextIsOpen) {
      showToast(`🟢 【${label}】营业总开关已开启：该餐车全网恢复接单！`);
    } else {
      showToast(`🔴 【${label}】营业总开关已关闭：该餐车已暂停接单`);
    }
  };

  // 2, 3, 4. Toggle specific channel for a given truck
  const handleToggleTruckChannel = (
    truckId: string,
    channel: 'dine_in' | 'delivery' | 'pickup',
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    /* 【阶段 A】虚拟权威车只读：任何营业/渠道开关都拒绝 */
    if (truckId === AUTHORITY_VIEW_ID) {
      showToast('🔒 权威视角为只读聚合，请切换到具体餐车后操作');
      return;
    }
    const isAccessible =
      franchiseContext.isHqUser || franchiseContext.accessibleTruckIds.includes(truckId);
    const label = getTruckLabel({ truckId, truckName: '' }, 'short');

    if (!isAccessible) {
      showToast(`🔒【沙箱保护】您属于加盟商沙箱，无权修改非管辖餐车【${label}】渠道`);
      return;
    }

    const targetStatus = allStatuses[truckId] || getTruckBusinessStatus(truckId);
    const currentVal =
      channel === 'dine_in'
        ? targetStatus.dineInOpen !== false
        : channel === 'delivery'
        ? targetStatus.deliveryOpen !== false
        : targetStatus.pickupOpen !== false;
    const nextVal = !currentVal;

    const updated = toggleTruckChannelOperating(truckId, channel, nextVal);
    setAllStatuses((prev) => ({ ...prev, [truckId]: updated }));

    const channelNames = {
      dine_in: '堂食',
      delivery: '外卖',
      pickup: '自提'
    };
    const icon = channel === 'dine_in' ? '🍽️' : channel === 'delivery' ? '🛵' : '🛍️';

    showToast(
      nextVal
        ? `${icon} 【${label}】${channelNames[channel]}渠道已开启：正常接单中`
        : `${icon} 【${label}】${channelNames[channel]}渠道已暂停：停止该渠道接单`
    );
  };

  // --- 门店改名 / 改地址（仅总部） ---

  const openEditTruck = (t: TruckScopeItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isHqScope) return;
    if (editingTruckId === t.truckId) {
      // 再次点击同一行收起编辑条
      setEditingTruckId(null);
      setEditError('');
      return;
    }
    setEditingTruckId(t.truckId);
    setEditForm({ name: t.truckName || '', address: t.address || '' });
    setEditError('');
    setIsCreating(false);
    setCreateError('');
  };

  const closeEditTruck = () => {
    setEditingTruckId(null);
    setEditError('');
  };

  const saveEditTruck = async (truckId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isHqScope || submitting) return;
    const name = editForm.name.trim();
    if (!name) {
      setEditError('门店名称不能为空');
      return;
    }
    setSubmitting(true);
    setEditError('');
    try {
      const res = await renameTruck(
        truckId,
        { name, address: editForm.address },
        getMerchantSession()?.phone
      );
      if (res.ok) {
        closeEditTruck();
        setFleetTrucks(deriveFleetTrucks());
        showToast(`✅ 【${name}】门店信息已更新`);
      } else {
        setEditError(res.message || '保存失败，请重试');
      }
    } catch {
      setEditError('保存失败，请检查网络后重试');
    } finally {
      setSubmitting(false);
    }
  };

  // --- 新建餐车（仅总部） ---

  const toggleCreateForm = () => {
    if (!isHqScope) return;
    setIsCreating((prev) => !prev);
    setCreateForm({ name: '', address: '' });
    setCreateError('');
    setEditingTruckId(null);
    setEditError('');
  };

  const submitCreateTruck = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isHqScope || submitting) return;
    const name = createForm.name.trim();
    if (!name) {
      setCreateError('请填写门店名称');
      return;
    }
    setSubmitting(true);
    setCreateError('');
    try {
      const res = await createTruck(
        { name, address: createForm.address },
        getMerchantSession()?.phone
      );
      if (res.ok) {
        setIsCreating(false);
        setCreateForm({ name: '', address: '' });
        setFleetTrucks(deriveFleetTrucks());
        if (res.truckId) {
          onSelectTruck(res.truckId);
          globalFranchiseEngine.switchTruck(res.truckId);
        }
        showToast(`✅ 新门店【${name}】已创建`);
      } else {
        setCreateError(res.message || '创建失败，请重试');
      }
    } catch {
      setCreateError('创建失败，请检查网络后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const isDineInActive = activeTruckStatus.dineInOpen !== false;
  const isDeliveryActive = activeTruckStatus.deliveryOpen !== false;
  const isPickupActive = activeTruckStatus.pickupOpen !== false;

  /* 【阶段 A】权威车作为虚拟首行插入（仅 HQ 可见）——不写 storage、不进真实车队配置，
     避免任何下游把 '__authority__' 当 truckId 使用。 */
  const { mode: viewMode, canUseAuthority, enterAuthority, exitAuthority } = useViewScope();
  const isAuthorityView = viewMode === 'authority' && canUseAuthority;
  const truckList: TruckScopeItem[] = useMemo(() => {
    const authorityRow: TruckScopeItem = {
      truckId: AUTHORITY_VIEW_ID,
      truckName: '00号·权威车',
      address: '全网聚合只读视角',
      status: 'active'
    };
    return canUseAuthority ? [authorityRow, ...fleetTrucks] : fleetTrucks;
  }, [canUseAuthority, fleetTrucks]);

  return (
    <div
      ref={containerRef}
      id="truck-business-scope-dropdown-container"
      className="relative shrink-0 flex items-center"
    >
      {/* 手机端：单图标按钮 */}
      <button
        type="button"
        id="truck-business-scope-dropdown-trigger-mobile"
        onClick={() => setIsOpen(true)}
        className="sm:hidden relative h-8 w-8 bg-white hover:bg-[var(--sc-surface-alt)] active:scale-95 text-[var(--sc-ink-strong)] rounded-[var(--sc-radius-sm)] transition cursor-pointer border border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] flex items-center justify-center shrink-0"
        title={`餐车站台与渠道调度 (${getTruckLabel(currentTruck as any, 'short')}) · ${activeTruckStatus.isOpen ? '营业中' : '已暂停'}`}
        aria-label="打开餐车站台与渠道调度中枢"
        aria-expanded={isOpen}
      >
        <Truck className="w-4 h-4 text-[var(--sc-brand-primary)]" />
        <span
          className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full shrink-0 ${
            activeTruckStatus.isOpen ? 'bg-[var(--sc-brand-primary)]' : 'bg-[var(--sc-state-danger)]'
          }`}
          title={activeTruckStatus.isOpen ? '营业中' : '已暂停'}
        />
      </button>

      {/* 桌面与平板端：单层极简门店调度触发器 */}
      <button
        type="button"
        id="truck-business-scope-dropdown-trigger"
        onClick={() => setIsOpen(true)}
        className="group/scope hidden sm:flex items-center gap-1.5 h-8 px-2.5 bg-white hover:bg-[var(--sc-surface-high)] border border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] rounded-[var(--sc-radius-sm)] shrink-0 transition cursor-pointer text-left outline-none"
        title={`点击打开多餐车站台营业与渠道调度中枢（${franchiseContext.isHqUser ? '总部权限' : '加盟沙箱'}）`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        {(() => {
          const allConfigs = getAllTruckConfigs();
          const trkConfig = allConfigs.find((cfg) => cfg.id === selectedTruckId);
          const logo = trkConfig?.logo || trkConfig?.image;
          return logo ? (
            <div className="w-4 h-4 rounded-[var(--sc-radius-xs)] overflow-hidden border border-[var(--sc-line-soft)] shrink-0 transition-transform duration-fast group-hover/scope:scale-105">
              <img loading="lazy" decoding="async" src={logo} alt="Logo" className="w-full h-full object-cover" />
            </div>
          ) : (
            <Truck className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] shrink-0 transition-transform duration-fast group-hover/scope:scale-110" />
          );
        })()}

        <span className="text-[12px] font-bold text-[var(--sc-ink-strong)] truncate max-w-[128px] lg:max-w-[168px] whitespace-nowrap">
          {isAuthorityView ? '00号·权威车 · 聚合视图' : getTruckLabel(currentTruck as any, 'standard')}
        </span>

        <span className="text-[var(--sc-line-strong)] text-[11px]" aria-hidden="true">·</span>

        <span
          className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
            activeTruckStatus.isOpen ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-state-danger)]'
          }`}
        >
          {activeTruckStatus.isOpen ? '营业中' : '已打烊'}
        </span>

        <span className="hidden lg:inline text-[var(--sc-line-strong)] text-[11px]" aria-hidden="true">·</span>

        <span className="hidden lg:inline-flex items-center gap-0.5 text-[11px] font-medium whitespace-nowrap shrink-0">
          <span
            className={
              isDineInActive && activeTruckStatus.isOpen
                ? 'text-[var(--sc-ink-body)]'
                : 'text-[var(--sc-ink-muted)] line-through'
            }
            title={`堂食: ${isDineInActive ? '开启' : '关闭'}`}
          >
            堂
          </span>
          <span className="text-[var(--sc-line-strong)]">/</span>
          <span
            className={
              isDeliveryActive && activeTruckStatus.isOpen
                ? 'text-[var(--sc-ink-body)]'
                : 'text-[var(--sc-ink-muted)] line-through'
            }
            title={`外卖: ${isDeliveryActive ? '开启' : '关闭'}`}
          >
            外
          </span>
          <span className="text-[var(--sc-line-strong)]">/</span>
          <span
            className={
              isPickupActive && activeTruckStatus.isOpen
                ? 'text-[var(--sc-ink-body)]'
                : 'text-[var(--sc-ink-muted)] line-through'
            }
            title={`自提: ${isPickupActive ? '开启' : '关闭'}`}
          >
            提
          </span>
        </span>

        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--sc-ink-muted)] shrink-0 transition-transform duration-normal ${
            isOpen ? 'rotate-180 text-[var(--sc-brand-primary)]' : ''
          }`}
        />
      </button>

      {/* 2026-11-22：改 portal 到 body。顶栏带 transform 入场动画，
          会让 fixed inset-0 以 header 为包含块，弹窗塌成一条细边 */}
      {createPortal(
        <>
          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                id="truck-business-scope-modal-backdrop"
                className="fixed inset-0 z-[100] bg-[#111827]/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto select-none"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setIsOpen(false);
                }}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  id="truck-business-scope-modal-card"
                  data-purpose="dispatch-modal-card"
                  className="w-full max-w-[580px] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-2xl flex flex-col overflow-hidden text-[13px] leading-snug my-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* BEGIN: HeaderSection */}
                  <header className="px-4 py-3 border-b border-[var(--sc-line-soft)] bg-[var(--sc-surface-base)] flex items-start justify-between shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary-soft)] border border-[var(--sc-brand-primary)]/30 text-[var(--sc-brand-primary)] flex items-center justify-center shrink-0">
                        <Truck className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                      </div>
                      <div>
                        <h1 className="text-[14px] font-bold text-[var(--sc-ink-strong)]">
                          多餐车站台营业与渠道调度
                        </h1>
                        <p className="text-[11px] text-[var(--sc-ink-body)] mt-0.5">
                          整车营业总控与堂食 / 外卖 / 自提渠道独立调度
                        </p>
                      </div>
                    </div>

                    <button
                      aria-label="关闭控制台"
                      className="group text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] p-1 rounded-[var(--sc-radius-sm)] transition duration-fast cursor-pointer"
                      type="button"
                      onClick={() => setIsOpen(false)}
                    >
                      <X className="w-4 h-4 transition-transform duration-fast group-hover:rotate-90" />
                    </button>
                  </header>
                  {/* END: HeaderSection */}

                  {/* BEGIN: GovernanceBar */}
                  <section className="px-4 py-2 bg-[var(--sc-surface-raised)] border-b border-[var(--sc-line-soft)] flex flex-wrap items-center justify-between text-[11px] shrink-0 gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                          franchiseContext.isHqUser
                            ? 'text-[var(--sc-state-warn)]'
                            : 'text-[var(--sc-brand-primary)]'
                        }`}
                      >
                        {franchiseContext.isHqUser ? (
                          <Crown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{franchiseContext.isHqUser ? '品牌总部 (HQ)' : '特许加盟沙箱'}</span>
                        {isAuthorityView && (
                          <span className="ml-1 px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] bg-[var(--sc-state-warn-soft)] text-[var(--sc-state-warn)] text-[10px] font-bold">
                            权威视角
                          </span>
                        )}
                      </span>
                      <span className="text-[var(--sc-line-strong)]" aria-hidden="true">·</span>
                      <span className="text-[var(--sc-ink-body)] font-medium whitespace-nowrap">
                        {franchiseContext.operatorName || '黑曜石品控中心'}
                      </span>
                      <span className="hidden xs:inline text-[var(--sc-line-strong)]" aria-hidden="true">·</span>
                      <span className="hidden xs:inline text-[var(--sc-ink-muted)] tabular-nums whitespace-nowrap">
                        管辖 {franchiseContext.isHqUser ? fleetTrucks.length : (franchiseContext.accessibleTruckIds?.length || 1)} 辆
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenHQModal) {
                          setIsOpen(false);
                          onOpenHQModal();
                        } else {
                          showToast(`已锁定 ${lockedCount} 款核心爆品`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-[11px] px-2.5 py-1 bg-white hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] border border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] rounded-[var(--sc-radius-sm)] transition shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3 h-3 text-[var(--sc-state-warn)] shrink-0" />
                      <span className="tabular-nums">爆品锁定 {lockedCount} 款</span>
                      <span className="text-[var(--sc-ink-muted)]" aria-hidden="true">·</span>
                      <span className="text-[var(--sc-brand-primary)]">HQ中枢</span>
                    </button>
                  </section>
                  {/* END: GovernanceBar */}

                  {/* Scrollable Content Zone */}
                  <main className="custom-scrollbar overflow-y-auto max-h-[calc(86vh-128px)] p-3.5 sm:p-4 space-y-3.5 bg-[var(--sc-surface-sunken)]">
                    {/* BEGIN: FocusedVehicleSection */}
                    <section className="border border-[var(--sc-line-soft)] rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-base)] p-3.5 space-y-3">
                      {/* Unified Focused Vehicle & Master Switch Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] text-[var(--sc-ink-muted)] font-medium shrink-0">当前管控</span>
                          <span className="text-[13.5px] font-bold text-[var(--sc-ink-strong)] truncate">
                            {getTruckLabel(currentTruck as any, 'standard')}
                          </span>
                          <span
                            className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] shrink-0 ${
                              activeTruckStatus.isOpen
                                ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                                : 'bg-[#FDECEC] text-[var(--sc-state-danger)]'
                            }`}
                          >
                            {activeTruckStatus.isOpen ? '营业中' : '已暂停'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleToggleTruckMaster(selectedTruckId, e)}
                          className={`group h-7 px-2.5 border font-semibold text-[11px] rounded-[var(--sc-radius-sm)] flex items-center gap-1.5 transition shrink-0 cursor-pointer whitespace-nowrap ${
                            activeTruckStatus.isOpen
                              ? 'bg-white border-[var(--sc-line-strong)] hover:border-[var(--sc-state-danger)]/60 hover:bg-[#FDECEC] text-[var(--sc-ink-strong)] hover:text-[var(--sc-state-danger)]'
                              : 'bg-[var(--sc-brand-primary)] border-[var(--sc-brand-primary)] hover:bg-[#00527A] text-white'
                          }`}
                          title={activeTruckStatus.isOpen ? '点击暂停整车接单' : '点击恢复整车接单'}
                        >
                          <Power
                            className={`w-3 h-3 shrink-0 transition-transform duration-fast group-hover:scale-110 ${
                              activeTruckStatus.isOpen ? 'text-[var(--sc-state-danger)]' : 'text-white'
                            }`}
                          />
                          <span>{activeTruckStatus.isOpen ? '暂停接单' : '开启接单'}</span>
                        </button>
                      </div>

                      {/* 3 Independent Order Channels (Compact Single-Level Grid) */}
                      <div className="pt-2.5 border-t border-[var(--sc-line-soft)] space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-[var(--sc-ink-muted)]">
                          <span>渠道独立开关</span>
                          <span>点击卡片即时切换</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {/* Channel 1: Dine-in */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTruckChannel(selectedTruckId, 'dine_in', e)}
                            className={`group sc-card-hover active:scale-[0.985] border px-3 py-2.5 rounded-[var(--sc-radius-sm)] flex items-center justify-between sm:flex-col sm:items-start sm:justify-between gap-2 text-left transition cursor-pointer ${
                              isDineInActive
                                ? 'bg-white border-[var(--sc-brand-primary)]/45 hover:border-[var(--sc-brand-primary)]'
                                : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] hover:border-[var(--sc-line-strong)] opacity-75 hover:opacity-95'
                            }`}
                            title="点击切换堂食渠道接单状态"
                          >
                            <div className="flex items-center justify-between w-full gap-2">
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-6 h-6 flex items-center justify-center rounded-[var(--sc-radius-xs)] shrink-0 transition-transform duration-fast group-hover:scale-110 ${
                                    isDineInActive
                                      ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                                      : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)]'
                                  }`}
                                >
                                  <UtensilsCrossed className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[12px] font-bold text-[var(--sc-ink-strong)]">堂食</span>
                              </div>
                              <span
                                className={`text-[10.5px] font-bold transition-colors duration-fast ${
                                  isDineInActive ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-ink-muted)]'
                                }`}
                              >
                                {isDineInActive ? '已开启' : '已暂停'}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-[var(--sc-ink-body)] tabular-nums shrink-0">
                              {isDineInActive ? `${activeTableCount} 桌在席` : '暂停堂食'}
                            </span>
                          </button>

                          {/* Channel 2: Takeout Delivery */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTruckChannel(selectedTruckId, 'delivery', e)}
                            className={`group sc-card-hover active:scale-[0.985] border px-3 py-2.5 rounded-[var(--sc-radius-sm)] flex items-center justify-between sm:flex-col sm:items-start sm:justify-between gap-2 text-left transition cursor-pointer ${
                              isDeliveryActive
                                ? 'bg-white border-[var(--sc-brand-primary)]/45 hover:border-[var(--sc-brand-primary)]'
                                : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] hover:border-[var(--sc-line-strong)] opacity-75 hover:opacity-95'
                            }`}
                            title="点击切换外卖渠道接单状态"
                          >
                            <div className="flex items-center justify-between w-full gap-2">
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-6 h-6 flex items-center justify-center rounded-[var(--sc-radius-xs)] shrink-0 transition-transform duration-fast group-hover:scale-110 ${
                                    isDeliveryActive
                                      ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                                      : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)]'
                                  }`}
                                >
                                  <Bike className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[12px] font-bold text-[var(--sc-ink-strong)]">外卖</span>
                              </div>
                              <span
                                className={`text-[10.5px] font-bold transition-colors duration-fast ${
                                  isDeliveryActive ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-ink-muted)]'
                                }`}
                              >
                                {isDeliveryActive ? '已开启' : '已暂停'}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-[var(--sc-ink-body)] shrink-0">
                              美团 / 饿了么
                            </span>
                          </button>

                          {/* Channel 3: Self Pickup */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTruckChannel(selectedTruckId, 'pickup', e)}
                            className={`group sc-card-hover active:scale-[0.985] border px-3 py-2.5 rounded-[var(--sc-radius-sm)] flex items-center justify-between sm:flex-col sm:items-start sm:justify-between gap-2 text-left transition cursor-pointer ${
                              isPickupActive
                                ? 'bg-white border-[var(--sc-state-warn)]/45 hover:border-[var(--sc-state-warn)]'
                                : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] hover:border-[var(--sc-line-strong)] opacity-75 hover:opacity-95'
                            }`}
                            title="点击切换自提渠道接单状态"
                          >
                            <div className="flex items-center justify-between w-full gap-2">
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-6 h-6 flex items-center justify-center rounded-[var(--sc-radius-xs)] shrink-0 transition-transform duration-fast group-hover:scale-110 ${
                                    isPickupActive
                                      ? 'bg-[#FFF8EB] text-[var(--sc-state-warn)]'
                                      : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)]'
                                  }`}
                                >
                                  <ShoppingBag className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[12px] font-bold text-[var(--sc-ink-strong)]">自提</span>
                              </div>
                              <span
                                className={`text-[10.5px] font-bold transition-colors duration-fast ${
                                  isPickupActive ? 'text-[var(--sc-state-warn)]' : 'text-[var(--sc-ink-muted)]'
                                }`}
                              >
                                {isPickupActive ? '已开启' : '已暂停'}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-[var(--sc-ink-body)] shrink-0">
                              恒温提餐柜
                            </span>
                          </button>
                        </div>
                      </div>
                    </section>
                    {/* END: FocusedVehicleSection */}

                    {/* BEGIN: FleetOverviewList */}
                    <section className="space-y-2">
                      {/* List Header */}
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Layers className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] shrink-0" />
                          <span className="font-bold text-[12px] text-[var(--sc-ink-strong)] truncate">
                            全部餐车站台
                          </span>
                          <span className="tabular-nums text-[11px] text-[var(--sc-ink-muted)]">
                            ({fleetTrucks.length})
                          </span>
                        </div>
                        {isHqScope && (
                          <button
                            type="button"
                            onClick={toggleCreateForm}
                            className="group inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--sc-brand-primary)]/40 bg-white hover:bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] text-[11px] font-bold rounded-[var(--sc-radius-sm)] cursor-pointer transition"
                            title="总部账号可新建流动餐车"
                          >
                            <Plus className={`w-3 h-3 transition-transform duration-fast ${isCreating ? 'rotate-45' : 'group-hover:rotate-90'}`} />
                            <span>新建餐车</span>
                          </button>
                        )}
                      </div>

                      {/* 新建餐车内联表单（仅总部，不弹新弹窗） */}
                      {isCreating && isHqScope && (
                        <div
                          className="animate-sc-inline px-3 py-2.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-brand-primary)]/40 bg-[var(--sc-brand-primary-soft)]/50 space-y-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--sc-brand-primary)]">
                            <Plus className="w-3.5 h-3.5" />
                            新建流动餐车
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-[var(--sc-ink-body)]">门店名称（必填）</span>
                              <input
                                type="text"
                                autoFocus
                                value={createForm.name}
                                maxLength={30}
                                placeholder="如：06 号流动餐车"
                                onChange={(e) => {
                                  setCreateForm((f) => ({ ...f, name: e.target.value }));
                                  if (createError) setCreateError('');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void submitCreateTruck();
                                  }
                                }}
                                className="w-full px-2 py-1 text-[12px] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] bg-white text-[var(--sc-ink-strong)] outline-none focus:border-[var(--sc-brand-primary)] placeholder:text-[var(--sc-ink-muted)]"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[10px] text-[var(--sc-ink-body)]">门店地址（可留空）</span>
                              <input
                                type="text"
                                value={createForm.address}
                                maxLength={60}
                                placeholder="门店地址（可留空）"
                                onChange={(e) => {
                                  setCreateForm((f) => ({ ...f, address: e.target.value }));
                                  if (createError) setCreateError('');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void submitCreateTruck();
                                  }
                                }}
                                className="w-full px-2 py-1 text-[12px] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] bg-white text-[var(--sc-ink-strong)] outline-none focus:border-[var(--sc-brand-primary)] placeholder:text-[var(--sc-ink-muted)]"
                              />
                            </label>
                          </div>
                          {createError && (
                            <p className="text-[11px] text-[var(--sc-state-danger)] leading-snug">{createError}</p>
                          )}
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={toggleCreateForm}
                              className="px-2.5 py-1 text-[11px] border border-[var(--sc-line-strong)] bg-white text-[var(--sc-ink-body)] rounded-[var(--sc-radius-sm)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={submitCreateTruck}
                              className="px-2.5 py-1 text-[11px] border border-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary)] text-white rounded-[var(--sc-radius-sm)] hover:bg-[#00527A] cursor-pointer disabled:opacity-50 font-semibold"
                            >
                              创建
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Unified Fleet Table Card */}
                      <div className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-soft)] rounded-[var(--sc-radius-sm)] overflow-hidden divide-y divide-[var(--sc-line-soft)]">
                        {/* Column Header Bar */}
                        <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--sc-surface-raised)] text-[10.5px] font-semibold text-[var(--sc-ink-muted)]">
                          <span className="flex-1 min-w-0">餐车站台</span>
                          <div className="grid grid-cols-4 gap-1.5 shrink-0 text-center">
                            <span className="w-8" title="整车营业总控开关">总控</span>
                            <span className="w-8" title="堂食独立渠道">堂食</span>
                            <span className="w-8" title="外卖独立渠道">外卖</span>
                            <span className="w-8" title="自提独立渠道">自提</span>
                          </div>
                        </div>

                        {/* Vehicles Rows */}
                        {truckList.map((t) => {
                          const isVirtual = t.truckId === AUTHORITY_VIEW_ID;
                          /* 【阶段 A】虚拟权威车高亮看视图模式；实车在权威模式下不高亮 */
                          const isSelected = isVirtual
                            ? isAuthorityView
                            : (!isAuthorityView && t.truckId === selectedTruckId);
                          const isAccessible = isVirtual
                            ? canUseAuthority
                            : franchiseContext.isHqUser ||
                              franchiseContext.accessibleTruckIds.includes(t.truckId);
                          const tStatus = allStatuses[t.truckId] || getTruckBusinessStatus(t.truckId);
                          const tDineIn = tStatus.dineInOpen !== false;
                          const tDelivery = tStatus.deliveryOpen !== false;
                          const tPickup = tStatus.pickupOpen !== false;

                          return (
                            <div key={t.truckId}>
                              <article
                                className={`px-3 py-2 transition flex items-center justify-between gap-2 ${
                                  isSelected
                                    ? 'bg-[var(--sc-brand-primary-soft)]/55'
                                    : 'bg-[var(--sc-surface-base)] hover:bg-[var(--sc-surface-high)]'
                                }`}
                              >
                                {/* Station label & selection trigger */}
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => {
                                    /* 【阶段 A】虚拟权威车：只切视图模式，绝不传 truckId 给下游客车引擎 */
                                    if (t.truckId === AUTHORITY_VIEW_ID) {
                                      enterAuthority();
                                      showToast('已进入【00号·权威车】全网聚合只读视角；切换具体餐车可退出');
                                      return;
                                    }
                                    exitAuthority();
                                    onSelectTruck(t.truckId);
                                    globalFranchiseEngine.switchTruck(t.truckId);
                                    showToast(
                                      `已切换当前重点管控餐车至: 【${getTruckLabel(t as any, 'standard')}】${
                                        !isAccessible ? ' (非管辖·只读沙箱)' : ''
                                      }`
                                    );
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.target !== e.currentTarget) return;
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      /* 【阶段 A】虚拟权威车键盘操作与点击同口径 */
                                      if (t.truckId === AUTHORITY_VIEW_ID) {
                                        enterAuthority();
                                        showToast('已进入【00号·权威车】全网聚合只读视角；切换具体餐车可退出');
                                        return;
                                      }
                                      exitAuthority();
                                      onSelectTruck(t.truckId);
                                      globalFranchiseEngine.switchTruck(t.truckId);
                                      showToast(
                                        `已切换当前重点管控餐车至: 【${getTruckLabel(t as any, 'standard')}】${
                                          !isAccessible ? ' (非管辖·只读沙箱)' : ''
                                        }`
                                      );
                                    }
                                  }}
                                  className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer group rounded-[var(--sc-radius-xs)] focus-visible:outline-2 focus-visible:outline-[var(--sc-brand-primary)]"
                                  title={
                                    isAccessible
                                      ? '点击切换为此餐车为当前重点管控'
                                      : '非管辖餐车（只读沙箱）'
                                  }
                                >
                                  {(() => {
                                    const allConfigs = getAllTruckConfigs();
                                    const trkConfig = allConfigs.find((cfg) => cfg.id === t.truckId);
                                    const logo = trkConfig?.logo || trkConfig?.image;
                                    return logo ? (
                                      <div className="w-5 h-5 rounded-[var(--sc-radius-xs)] overflow-hidden border border-[var(--sc-line-soft)] shrink-0 transition-transform duration-fast group-hover:scale-105">
                                        <img loading="lazy" decoding="async" src={logo} alt="Logo" className="w-full h-full object-cover" />
                                      </div>
                                    ) : (
                                      <Truck
                                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-fast group-hover:scale-110 ${
                                          isSelected ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-ink-muted)]'
                                        }`}
                                      />
                                    );
                                  })()}
                                  <span
                                    className={`text-[12px] truncate ${
                                      isSelected
                                        ? 'font-bold text-[var(--sc-brand-primary)]'
                                        : 'font-semibold text-[var(--sc-ink-strong)]'
                                    }`}
                                  >
                                    {getTruckLabel(t as any, 'standard')}
                                  </span>
                                  {isSelected && (
                                    <span className="text-[10px] font-bold text-[var(--sc-brand-primary)] shrink-0">
                                      · 当前
                                    </span>
                                  )}
                                  {!isAccessible && (
                                    <span className="text-[10px] text-[var(--sc-ink-muted)] shrink-0">
                                      只读
                                    </span>
                                  )}
                                  {isHqScope && !isVirtual && (
                                    <button
                                      type="button"
                                      onClick={(e) => openEditTruck(t, e)}
                                      className="p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-brand-primary)] hover:bg-white transition shrink-0 cursor-pointer opacity-70 group-hover:opacity-100"
                                      title={editingTruckId === t.truckId ? '收起编辑条' : '编辑门店名称与地址'}
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>

                                {/* 4 Clean Switch Buttons (No Corner Dots) */}
                                <div className="grid grid-cols-4 gap-1.5 shrink-0 tabular-nums">
                                  {/* Switch 1: 总控 */}
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleTruckMaster(t.truckId, e)}
                                    className={`w-8 h-7 rounded-[var(--sc-radius-sm)] border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                                      !isAccessible
                                        ? 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                                        : tStatus.isOpen
                                        ? 'border-[var(--sc-brand-primary)]/40 bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] hover:bg-[#DCEDF8]'
                                        : 'border-[var(--sc-state-danger)]/45 bg-[#FDECEC] text-[var(--sc-state-danger)] hover:bg-[#FADADA]'
                                    }`}
                                    title={
                                      isAccessible
                                        ? `总控开关: ${tStatus.isOpen ? '营业中 (点击打烊)' : '已暂停 (点击营业)'}`
                                        : '受沙箱保护无权修改'
                                    }
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Switch 2: 堂食 */}
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleTruckChannel(t.truckId, 'dine_in', e)}
                                    className={`w-8 h-7 rounded-[var(--sc-radius-sm)] border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                                      !isAccessible
                                        ? 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                                        : tDineIn
                                        ? 'border-[var(--sc-brand-primary)]/40 bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] hover:bg-[#DCEDF8]'
                                        : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] text-[var(--sc-ink-muted)] hover:bg-[var(--sc-surface-chip)]'
                                    }`}
                                    title={
                                      isAccessible
                                        ? `堂食渠道: ${tDineIn ? '开启中' : '已暂停接单'}`
                                        : '受沙箱保护无权修改'
                                    }
                                  >
                                    <UtensilsCrossed className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Switch 3: 外卖 */}
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleTruckChannel(t.truckId, 'delivery', e)}
                                    className={`w-8 h-7 rounded-[var(--sc-radius-sm)] border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                                      !isAccessible
                                        ? 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                                        : tDelivery
                                        ? 'border-[var(--sc-brand-primary)]/40 bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] hover:bg-[#DCEDF8]'
                                        : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] text-[var(--sc-ink-muted)] hover:bg-[var(--sc-surface-chip)]'
                                    }`}
                                    title={
                                      isAccessible
                                        ? `外卖渠道: ${tDelivery ? '开启中' : '已暂停接单'}`
                                        : '受沙箱保护无权修改'
                                    }
                                  >
                                    <Bike className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Switch 4: 自提 */}
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleTruckChannel(t.truckId, 'pickup', e)}
                                    className={`w-8 h-7 rounded-[var(--sc-radius-sm)] border flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                                      !isAccessible
                                        ? 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                                        : tPickup
                                        ? 'border-[var(--sc-state-warn)]/45 bg-[#FFF8EB] text-[var(--sc-state-warn)] hover:bg-[#FFEFD1]'
                                        : 'border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] text-[var(--sc-ink-muted)] hover:bg-[var(--sc-surface-chip)]'
                                    }`}
                                    title={
                                      isAccessible
                                        ? `自提渠道: ${tPickup ? '开启中' : '已暂停接单'}`
                                        : '受沙箱保护无权修改'
                                    }
                                  >
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </article>

                              {/* 行内编辑条：改名 + 改地址（仅总部，同一时间只展开一行） */}
                              {editingTruckId === t.truckId && isHqScope && (
                                <div
                                  className="animate-sc-inline px-3 py-2.5 border-t border-[var(--sc-line-soft)] bg-[var(--sc-brand-primary-soft)]/40 space-y-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--sc-brand-primary)]">
                                    <Pencil className="w-3.5 h-3.5" />
                                    编辑门店 · {getTruckLabel(t as any, 'short')}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <label className="flex flex-col gap-1">
                                      <span className="text-[10px] text-[var(--sc-ink-body)]">门店名称</span>
                                      <input
                                        type="text"
                                        autoFocus
                                        value={editForm.name}
                                        maxLength={30}
                                        onChange={(e) => {
                                          setEditForm((f) => ({ ...f, name: e.target.value }));
                                          if (editError) setEditError('');
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void saveEditTruck(t.truckId);
                                          }
                                        }}
                                        className="w-full px-2 py-1 text-[12px] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] bg-white text-[var(--sc-ink-strong)] outline-none focus:border-[var(--sc-brand-primary)]"
                                      />
                                    </label>
                                    <label className="flex flex-col gap-1">
                                      <span className="text-[10px] text-[var(--sc-ink-body)]">门店地址</span>
                                      <input
                                        type="text"
                                        value={editForm.address}
                                        maxLength={60}
                                        placeholder="门店地址（可留空）"
                                        onChange={(e) => {
                                          setEditForm((f) => ({ ...f, address: e.target.value }));
                                          if (editError) setEditError('');
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            void saveEditTruck(t.truckId);
                                          }
                                        }}
                                        className="w-full px-2 py-1 text-[12px] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] bg-white text-[var(--sc-ink-strong)] outline-none focus:border-[var(--sc-brand-primary)] placeholder:text-[var(--sc-ink-muted)]"
                                      />
                                    </label>
                                  </div>
                                  {editError && (
                                    <p className="text-[11px] text-[var(--sc-state-danger)] leading-snug">{editError}</p>
                                  )}
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={closeEditTruck}
                                      className="px-2.5 py-1 text-[11px] border border-[var(--sc-line-strong)] bg-white text-[var(--sc-ink-body)] rounded-[var(--sc-radius-sm)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                                    >
                                      取消
                                    </button>
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={(e) => saveEditTruck(t.truckId, e)}
                                      className="px-2.5 py-1 text-[11px] border border-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary)] text-white rounded-[var(--sc-radius-sm)] hover:bg-[#00527A] cursor-pointer disabled:opacity-50 font-semibold"
                                    >
                                      保存
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                    {/* END: FleetOverviewList */}
                  </main>

                  {/* BEGIN: FooterSection */}
                  <footer className="px-4 py-2.5 bg-[var(--sc-surface-raised)] border-t border-[var(--sc-line-soft)] flex items-center justify-between shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onOpenDetailedModal();
                      }}
                      className="group inline-flex items-center gap-1.5 text-[11px] text-[var(--sc-ink-body)] hover:text-[var(--sc-brand-primary)] transition-colors cursor-pointer font-semibold"
                    >
                      <Sliders className="w-3.5 h-3.5 transition-transform duration-normal group-hover:rotate-90" />
                      <span className="underline underline-offset-2">
                        打烊原因与恢复时间设置
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="h-8 px-5 bg-[var(--sc-brand-primary)] hover:bg-[#00527a] text-white font-bold text-[11px] rounded-[var(--sc-radius-sm)] transition cursor-pointer"
                    >
                      完成
                    </button>
                  </footer>
                  {/* END: FooterSection */}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </>,
        document.body
      )}
    </div>
  );
};
