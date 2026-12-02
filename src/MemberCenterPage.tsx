/**
 * ==============================================================================
 * MemberCenterPage —— 「我的」换皮界面（2026-12-02 从新皮工程整段植入）
 * ------------------------------------------------------------------------------
 * 源：AI Studio 新皮工程 App.tsx 全文（通行卡/四模块卡/八子页/可视化编辑器）。
 * 植入改造：① 导出名 App → MemberCenterPage（props: onBack）；
 *          ② editor 全局 CSS var/属性注入局部化到组件容器（appShellRef）。
 * 其余逻辑（MemberState 持久化/四卡/八子页/下拉刷新/KeyGate）原样保留。
 * 位置：src 根（与原版 App.tsx 同位，imports 原样）。
 * ==============================================================================
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLocalDeviceCode } from './utils/identityBinding';
import { getUserCouponRecords } from './utils/couponEngine';
import { AccountServicesCard } from './components/AccountServicesCard';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DraggableModuleShell } from './components/DraggableModuleShell';
import { FooterActionsCard } from './components/FooterActionsCard';
import { KeyGateModal } from './components/KeyGateModal';
import { ObsidianPassCard } from './components/ObsidianPassCard';
import { PullToRefreshTray } from './components/PullToRefreshTray';
import { SubpageSheet } from './components/SubpageSheet';
import { VipPerksCard } from './components/VipPerksCard';
import {
  EditorTab,
  SelectedElementSnapshot,
  WysiwygEditorPanel,
} from './components/WysiwygEditorPanel';
import { AuthSubpage } from './components/subpages/AuthSubpage';
import { CouponsSubpage } from './components/subpages/CouponsSubpage';
import { DevSubpage } from './components/subpages/DevSubpage';
import { DeviceSubpage } from './components/subpages/DeviceSubpage';
import { FinanceSubpage } from './components/subpages/FinanceSubpage';
import { PaymentSubpage } from './components/subpages/PaymentSubpage';
import { ProfileSubpage } from './components/subpages/ProfileSubpage';
import { SecuritySubpage } from './components/subpages/SecuritySubpage';
import { UiEditorProvider } from './context/UiEditorContext';
import { useIsDesktop } from './hooks/useIsDesktop';
import { DropPosition, reorderArray } from './hooks/usePointerDragReorder';
import {
  PTR_THRESHOLD_PX,
  useBidirectionalScrollReveal,
  usePullToRefresh,
  useWindowScrollState,
} from './hooks/useScrollChoreography';
import {
  COMPONENT_META_MAP,
  ComponentStyleOverride,
  DEFAULT_GLOBAL_UI,
  DEFAULT_UI_LAYOUT,
  EditableComponentId,
  EditorInteractionMode,
  ElementStyleOverride,
  GlobalUiConfig,
  PAGE_MODULE_META,
  PageModuleId,
  UiEditorConfig,
  UiLayoutConfig,
  buildElementSelector,
  createDefaultUiEditorConfig,
  cssColorToHex,
  describeElementTag,
  getComponentInlineStyle,
  getGlobalStyleVars,
  isLayoutCustomized,
  isLeafEditableTextElement,
  loadUiEditorConfig,
  normalizeUiLayout,
  saveUiEditorConfig,
  synthesizeElementsOnlyCss,
} from './types/uiEditor';
import {
  AccountKey,
  AuthTab,
  MemberState,
  NOTIFY_STORAGE_KEY,
  PerkKey,
  TierId,
  getActionDelayMs,
  getLatencyMs,
  loadMemberState,
  resetMemberStateStorage,
  safeRemoveStorage,
  safeSetStorage,
  saveMemberState,
  upsertUsedIdentity,
  waitDelay,
} from './types/member';

type ActiveSubpage =
  | { kind: 'coupons' }
  | { kind: 'auth'; mode: AuthTab }
  | { kind: 'account'; key: AccountKey }
  | null;

const SUBPAGE_TITLES: Record<AccountKey, string> = {
  finance: '资金与对账',
  device: '同桌设备身份',
  profile: '个人资料与常用地址',
  payment: '支付方式管理',
  security: '隐私与安全中心',
  dev: '开发者调试中枢',
};

export interface MemberCenterPageProps {
  onBack?: () => void;
  /** 【2026-12-02 接线】现役真实身份（App userProfile 真源）——覆盖新皮自持 mock */
  userProfile?: {
    uid?: string;
    nickname?: string;
    phone?: string;
    points?: number;
    balance?: number;
    membershipTier?: string;
    isVIPActive?: boolean;
    avatar?: string;
  };
}

export function MemberCenterPage({ onBack, userProfile }: MemberCenterPageProps) {
  const [state, setState] = useState<MemberState>(() => {
    const base = loadMemberState();
    /* 【2026-12-02 接线】现役真源优先：身份/积分/余额/设备码不再是新皮自持 mock */
    const real = {
      ...base,
      isGuest: !userProfile?.uid,
      nickname: userProfile?.nickname || base.nickname,
      uid: userProfile?.uid || base.uid,
      phone: userProfile?.phone || base.phone,
      points: typeof userProfile?.points === 'number' ? userProfile.points : base.points,
      balance: typeof userProfile?.balance === 'number' ? userProfile.balance : base.balance,
      deviceCode: (() => { try { return getLocalDeviceCode() || base.deviceCode; } catch { return base.deviceCode; } })(),
      /* 【2026-12-02 全部推进·券接线】现役 couponEngine 记录 → 新皮券模型（列表/状态/核销全走真实数据） */
      coupons: (() => {
        try {
          const records = getUserCouponRecords();
          if (!Array.isArray(records) || records.length === 0) return base.coupons;
          return records.map((r) => ({
            id: r.userCouponId || r.couponId,
            title: r.coupon?.title || '专享礼券',
            desc: (r.coupon as { desc?: string; condition?: string })?.desc
              || (r.coupon as { desc?: string; condition?: string })?.condition
              || '',
            status: r.status === 'available' ? 'available' : 'used',
          })) as typeof base.coupons;
        } catch {
          return base.coupons;
        }
      })(),
      /* 【2026-12-02 全部推进·流水】现役钱包无交易流水表——不伪造，置空由 FinanceSubpage 空态承载 */
      transactions: [] as typeof base.transactions,
    };
    return real;
  });
  const [selectedPerk, setSelectedPerk] = useState<PerkKey | null>(null);
  const [activeSubpage, setActiveSubpage] = useState<ActiveSubpage>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('刚刚已同步');
  const [subpageLoading, setSubpageLoading] = useState(false);
  const subpageTimerRef = useRef<number | null>(null);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    saveMemberState(state);
  }, [state]);

  const [uiConfig, setUiConfig] = useState<UiEditorConfig>(() => loadUiEditorConfig());
  const [editorOpen, setEditorOpen] = useState(false);
  const [keyGateOpen, setKeyGateOpen] = useState(false);
  const [keyGateSessionBypass, setKeyGateSessionBypass] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [panelCollapsedToBar, setPanelCollapsedToBar] = useState(true);
  const [editorTab, setEditorTab] = useState<EditorTab>('element');
  const [inspectMode, setInspectMode] = useState(false);
  const [layoutDragMode, setLayoutDragMode] = useState(false);
  const [selectedUiId, setSelectedUiId] = useState<EditableComponentId>('obsidianCard');
  const [selectedElement, setSelectedElement] = useState<SelectedElementSnapshot | null>(null);
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  const isDesktop = useIsDesktop(1024);
  const currentLayout = uiConfig.layout ?? DEFAULT_UI_LAYOUT;
  const [draggingModule, setDraggingModule] = useState<PageModuleId | null>(null);
  const [moduleDragOffset, setModuleDragOffset] = useState({ x: 0, y: 0 });
  const [moduleDropTarget, setModuleDropTarget] = useState<{
    id: PageModuleId;
    position: DropPosition;
  } | null>(null);
  const [moduleDropColumn, setModuleDropColumn] = useState<'left' | 'right' | null>(null);
  const layoutRef = useRef(currentLayout);
  layoutRef.current = currentLayout;
  const isDesktopRef = useRef(isDesktop);
  isDesktopRef.current = isDesktop;

  const syncElementTextOverrides = useCallback(
    (elementsMap: Record<string, ElementStyleOverride>) => {
      const root = appShellRef.current;
      if (!root) return;
      // Restore previously overridden nodes whose override was removed
      const touched = root.querySelectorAll<HTMLElement>('[data-ui-orig-text]');
      touched.forEach((node) => {
        const { selector } = buildElementSelector(node);
        const wanted = elementsMap[selector]?.text;
        if (wanted === undefined) {
          const orig = node.getAttribute('data-ui-orig-text');
          if (orig !== null && node.firstChild?.nodeType === Node.TEXT_NODE) {
            node.firstChild.nodeValue = orig;
          }
          node.removeAttribute('data-ui-orig-text');
        }
      });

      for (const [selector, ov] of Object.entries(elementsMap)) {
        if (ov.text === undefined) continue;
        try {
          const targets = root.querySelectorAll<HTMLElement>(selector);
          targets.forEach((node) => {
            if (!isLeafEditableTextElement(node)) return;
            if (!node.hasAttribute('data-ui-orig-text')) {
              node.setAttribute('data-ui-orig-text', node.textContent ?? '');
            }
            if (node.firstChild?.nodeType === Node.TEXT_NODE) {
              if (node.firstChild.nodeValue !== ov.text) {
                node.firstChild.nodeValue = ov.text!;
              }
            }
          });
        } catch {
          // ignore invalid selector
        }
      }
    },
    []
  );

  useEffect(() => {
    saveUiEditorConfig(uiConfig);
    const vars = getGlobalStyleVars(uiConfig.global) as Record<string, string>;
    /* 【植入局部化】全局 CSS var 改注入组件容器，不污染宿主根节点 */
    const rootEl = appShellRef.current ?? document.documentElement;
    for (const [k, v] of Object.entries(vars)) {
      if (k.startsWith('--')) rootEl.style.setProperty(k, v);
    }
    if (uiConfig.global.glassMode) {
      rootEl.setAttribute('data-theme-glass', 'true');
    } else {
      rootEl.removeAttribute('data-theme-glass');
    }
    rootEl.setAttribute('data-icon-style', uiConfig.global.iconStyle ?? 'default');

    let styleEl = document.getElementById('wysiwyg-live-element-styles') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'wysiwyg-live-element-styles';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = synthesizeElementsOnlyCss(uiConfig.elements ?? {});

    syncElementTextOverrides(uiConfig.elements ?? {});
  }, [uiConfig, syncElementTextOverrides]);

  useEffect(() => {
    const root = appShellRef.current;
    if (!root) return;
    const observer = new MutationObserver(() => {
      syncElementTextOverrides(uiConfig.elements ?? {});
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [uiConfig.elements, syncElementTextOverrides]);

  useEffect(() => {
    if (!editorOpen || !inspectMode) {
      if (hoveredElRef.current) {
        hoveredElRef.current.removeAttribute('data-ui-el-hover');
        hoveredElRef.current = null;
      }
    }
    if (!editorOpen && activeElRef.current) {
      activeElRef.current.removeAttribute('data-ui-el-active');
      activeElRef.current = null;
    }
  }, [editorOpen, inspectMode]);

  const hasCustomUi = useMemo(() => {
    const gChanged = (Object.keys(DEFAULT_GLOBAL_UI) as Array<keyof GlobalUiConfig>).some(
      (k) => uiConfig.global[k] !== DEFAULT_GLOBAL_UI[k]
    );
    const cChanged = Object.values(uiConfig.components).some(
      (ov) => ov && Object.keys(ov).length > 0
    );
    const eChanged = Object.values(uiConfig.elements ?? {}).some(
      (ov) => ov && Object.keys(ov).length > 0
    );
    const lChanged = isLayoutCustomized(uiConfig.layout ?? DEFAULT_UI_LAYOUT);
    return gChanged || cChanged || eChanged || lChanged;
  }, [uiConfig]);

  const globalStyleVars = useMemo(() => getGlobalStyleVars(uiConfig.global), [uiConfig.global]);

  const [toast, setToast] = useState<{
    msg: string;
    type: 'ok' | 'err';
    visible: boolean;
    bump: number;
  }>({
    msg: '',
    type: 'ok',
    visible: false,
    bump: 0,
  });
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast((prev) => ({ msg, type, visible: true, bump: prev.bump + 1 }));
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 2400);
  }, []);

  const openSubpage = useCallback(
    (next: ActiveSubpage) => {
      if (subpageTimerRef.current) window.clearTimeout(subpageTimerRef.current);
      setActiveSubpage(next);
      const latency = getLatencyMs(state.devLatency);
      if (next && !(next.kind === 'account' && next.key === 'dev') && latency > 0) {
        setSubpageLoading(true);
        subpageTimerRef.current = window.setTimeout(() => {
          setSubpageLoading(false);
        }, Math.min(latency, 900));
      } else {
        setSubpageLoading(false);
      }
    },
    [state.devLatency]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (subpageTimerRef.current) window.clearTimeout(subpageTimerRef.current);
    };
  }, []);

  const handleBack = () => {
    if (activeSubpage) {
      setActiveSubpage(null);
    } else if (selectedPerk) {
      setSelectedPerk(null);
    } else if (window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      showToast('已在会员中心首页');
    }
  };

  const performRefresh = useCallback((): Promise<void> => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;
    setIsRefreshing(true);
    const delay = Math.max(460, getLatencyMs(state.devLatency));
    const p = new Promise<void>((resolve) => {
      window.setTimeout(() => {
        setIsRefreshing(false);
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setLastSyncedAt(`${hh}:${mm} 已同步`);
        showToast(state.devOffline ? '本地档案已校验' : '会员状态已刷新');
        refreshPromiseRef.current = null;
        resolve();
      }, delay);
    });
    refreshPromiseRef.current = p;
    return p;
  }, [state.devLatency, state.devOffline, showToast]);

  const handleRefresh = () => {
    void performRefresh();
  };

  const { scrollY, scrollProgress, isScrolled } = useWindowScrollState();
  const { pullY, status: ptrStatus, isDragging } = usePullToRefresh({
    disabled:
      activeSubpage !== null ||
      keyGateOpen ||
      (editorOpen && (inspectMode || layoutDragMode)),
    onRefresh: performRefresh,
  });

  useBidirectionalScrollReveal(
    mainRef,
    '0px 0px -20px 0px',
    false,
    `${activeSubpage ? 'sub' : 'main'}-${isDesktop}-${currentLayout.pageOrder.join(',')}-${Object.values(
      currentLayout.moduleColumns
    ).join(',')}`
  );

  const handleToggleNotify = () => {
    setState((prev) => {
      const next = !prev.notifyOn;
      safeSetStorage(NOTIFY_STORAGE_KEY, String(next));
      showToast(next ? '已开启提醒' : '已关闭提醒');
      return { ...prev, notifyOn: next };
    });
  };

  const handleSelectTier = (tierId: TierId) => {
    setState((prev) => ({
      ...prev,
      inspectedTier: prev.inspectedTier === tierId ? null : tierId,
    }));
  };

  const handleSelectPerk = (perk: PerkKey) => {
    setSelectedPerk((prev) => (prev === perk ? null : perk));
  };

  const handleClaimGift = () => {
    setState((prev) => {
      if (prev.giftClaimed) return prev;
      return {
        ...prev,
        giftClaimed: true,
        points: prev.points + 100,
      };
    });
    showToast('已领 +100 积分');
  };

  const handleTogglePrioritySupport = () => {
    setState((prev) => {
      const next = !prev.prioritySupportOn;
      showToast(next ? 'VIP 优先接线已启用' : 'VIP 优先接线已暂停');
      return { ...prev, prioritySupportOn: next };
    });
  };

  const handleOpenAccount = (key: AccountKey) => {
    if (state.isGuest && key !== 'dev') {
      showToast('当前为访客模式，请先登录', 'err');
      openSubpage({ kind: 'auth', mode: 'sms' });
      return;
    }
    openSubpage({ kind: 'account', key });
  };

  const handleAuthAction = () => {
    if (state.isGuest) {
      openSubpage({ kind: 'auth', mode: 'sms' });
    } else {
      setConfirmLogoutOpen(true);
    }
  };

  const handleConfirmLogout = () => {
    setConfirmLogoutOpen(false);
    setState((prev) => ({
      ...prev,
      isGuest: true,
      points: 0,
      balance: 0,
      inspectedTier: null,
    }));
    setSelectedPerk(null);
    setActiveSubpage(null);
    showToast('已安全退出登录');
  };

  const handleConfirmTopup = async (amt: number) => {
    await waitDelay(getActionDelayMs(state.devLatency, 360));
    if (state.devPayResult === '余额不足') {
      showToast('支付失败：银行卡余额不足', 'err');
      return;
    }
    if (state.devPayResult === '超时') {
      showToast('支付请求超时，请稍后重试', 'err');
      return;
    }
    setState((prev) => ({
      ...prev,
      balance: prev.balance + amt,
      transactions: [
        {
          id: `tx_${Date.now()}`,
          title: '齿轮递增储值',
          time: '刚刚',
          amount: amt,
          type: '充值',
        },
        ...prev.transactions,
      ],
    }));
    showToast(`储值成功 +¥${amt}`);
  };

  const getSubpageTitle = () => {
    if (!activeSubpage) return '';
    if (activeSubpage.kind === 'coupons') return '优惠券包';
    if (activeSubpage.kind === 'auth') {
      return activeSubpage.mode === 'presets' ? '切换身份' : '登录与身份认证';
    }
    return SUBPAGE_TITLES[activeSubpage.key];
  };

  const headerMeta = COMPONENT_META_MAP.header;
  const headerOv = uiConfig.components.header;
  const headerText = (key: string, fallback: string) => {
    const val = headerOv?.textOverrides?.[key];
    return val !== undefined && val !== '' ? val : fallback;
  };

  const cloudStatusText = isRefreshing
    ? '同步中...'
    : state.devOffline
      ? headerText('offlineText', '本地降级')
      : headerText('onlineText', '云端在线');

  const activeSubpageKindLabel = activeSubpage
    ? activeSubpage.kind === 'coupons'
      ? '优惠券包'
      : activeSubpage.kind === 'auth'
        ? '登录认证'
        : COMPONENT_META_MAP[
            activeSubpage.key === 'finance'
              ? 'financeSubpage'
              : activeSubpage.key === 'device'
                ? 'deviceSubpage'
                : activeSubpage.key === 'profile'
                  ? 'profileSubpage'
                  : activeSubpage.key === 'payment'
                    ? 'paymentSubpage'
                    : activeSubpage.key === 'security'
                      ? 'securitySubpage'
                      : 'devSubpage'
          ].shortName
    : null;

  const handlePreviewSubpageByUiId = (id: EditableComponentId) => {
    const target = COMPONENT_META_MAP[id].subpageTarget;
    if (!target) return;
    if (subpageTimerRef.current) window.clearTimeout(subpageTimerRef.current);
    setSubpageLoading(false);
    setActiveSubpage(target);
  };

  const resolveInspectTarget = (rawTarget: EventTarget | null): HTMLElement | null => {
    let el = rawTarget as HTMLElement | null;
    if (!el || el.closest('#wysiwyg-editor-panel') || el.closest('#btn-wysiwyg')) return null;
    if (el.tagName.toLowerCase() === 'path' || el.tagName.toLowerCase() === 'rect' || el.tagName.toLowerCase() === 'svg') {
      const parentBox = el.closest<HTMLElement>('button, div, span');
      if (parentBox) el = parentBox;
    }
    const compRoot = el.closest<HTMLElement>('[data-ui-id]');
    if (!compRoot) return null;
    return el;
  };

  const handleInspectHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editorOpen || !inspectMode) return;
    const target = resolveInspectTarget(e.target);
    if (hoveredElRef.current && hoveredElRef.current !== target) {
      hoveredElRef.current.removeAttribute('data-ui-el-hover');
      hoveredElRef.current = null;
    }
    if (target) {
      target.setAttribute('data-ui-el-hover', 'true');
      hoveredElRef.current = target;
    }
  };

  const selectInspectElement = (target: HTMLElement) => {
    const { selector, componentId } = buildElementSelector(target);
    if (componentId) {
      setSelectedUiId(componentId);
    }

    if (activeElRef.current && activeElRef.current !== target) {
      activeElRef.current.removeAttribute('data-ui-el-active');
    }
    target.setAttribute('data-ui-el-active', 'true');
    activeElRef.current = target;

    const cs = window.getComputedStyle(target);
    const canEditText = isLeafEditableTextElement(target);
    const initialText = canEditText
      ? target.getAttribute('data-ui-orig-text') ?? (target.textContent ?? '').trim()
      : '';
    const tagLabel = describeElementTag(target);
    const canSelectParent =
      target.parentElement !== null &&
      target.parentElement.closest('[data-ui-id]') !== null;

    setSelectedElement({
      selector,
      componentId,
      tagLabel,
      canEditText,
      canSelectParent,
      initialText,
      computedBg: cssColorToHex(cs.backgroundColor, '#ffffff'),
      computedText: cssColorToHex(cs.color, '#111312'),
      computedBorder: cssColorToHex(cs.borderTopColor, '#e2e2df'),
      computedFontSizePx: Math.max(9, Math.min(42, Math.round(parseFloat(cs.fontSize) || 12))),
      computedRadiusPx: Math.max(0, Math.min(32, Math.round(parseFloat(cs.borderRadius) || 0))),
      computedPaddingPx: Math.max(0, Math.min(32, Math.round(parseFloat(cs.paddingTop) || 0))),
    });

    setEditorTab('element');
    setPanelCollapsedToBar(false);
  };

  const handleCaptureInspect = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editorOpen || !inspectMode) return;
    const target = resolveInspectTarget(e.target);
    if (!target) return;

    e.preventDefault();
    e.stopPropagation();
    selectInspectElement(target);
  };

  const handleSelectParentElement = () => {
    const parent = activeElRef.current?.parentElement;
    if (!parent || !parent.closest('[data-ui-id]')) return;
    selectInspectElement(parent);
  };

  const handleUpdateLayout = useCallback((patch: Partial<UiLayoutConfig>) => {
    setUiConfig((prev) => ({
      ...prev,
      layout: {
        ...(prev.layout ?? DEFAULT_UI_LAYOUT),
        ...patch,
      },
    }));
  }, []);

  const handleSetInteractionMode = useCallback(
    (mode: EditorInteractionMode) => {
      if (mode === 'inspect') {
        setInspectMode(true);
        setLayoutDragMode(false);
        showToast('已开启点选直改：点画面任意元素即可修改');
      } else if (mode === 'drag') {
        setInspectMode(false);
        setLayoutDragMode(true);
        showToast('已开启模块化拖拽：可拖动卡片及子模块调整位置');
      } else {
        setInspectMode(false);
        setLayoutDragMode(false);
        showToast('已恢复正常交互模式');
      }
    },
    [showToast]
  );

  const handleMoveModuleStep = useCallback(
    (id: PageModuleId, dir: -1 | 1) => {
      const order = layoutRef.current.pageOrder;
      const idx = order.indexOf(id);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
      const copy = [...order];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      handleUpdateLayout({ pageOrder: copy });
      const meta = PAGE_MODULE_META.find((m) => m.id === id);
      showToast(`已调整「${meta?.shortName ?? id}」位置`);
    },
    [handleUpdateLayout, showToast]
  );

  const handleToggleModuleColumn = useCallback(
    (id: PageModuleId) => {
      const currCol = layoutRef.current.moduleColumns[id];
      const nextCol = currCol === 'left' ? 'right' : 'left';
      handleUpdateLayout({
        moduleColumns: {
          ...layoutRef.current.moduleColumns,
          [id]: nextCol,
        },
      });
      const meta = PAGE_MODULE_META.find((m) => m.id === id);
      showToast(`已将「${meta?.shortName ?? id}」移至${nextCol === 'left' ? '左栏' : '右栏'}`);
    },
    [handleUpdateLayout, showToast]
  );

  const handleToggleModuleHidden = useCallback(
    (id: PageModuleId) => {
      const hidden = Boolean(layoutRef.current.hiddenModules[id]);
      handleUpdateLayout({
        hiddenModules: {
          ...layoutRef.current.hiddenModules,
          [id]: !hidden,
        },
      });
      const meta = PAGE_MODULE_META.find((m) => m.id === id);
      showToast(!hidden ? `已隐藏「${meta?.shortName ?? id}」` : `已恢复「${meta?.shortName ?? id}」`);
    },
    [handleUpdateLayout, showToast]
  );

  const handleStartModuleDrag = useCallback(
    (id: PageModuleId, e: React.PointerEvent) => {
      if (!editorOpen || !layoutDragMode) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      let activated = false;
      let latestTarget: { id: PageModuleId; position: DropPosition } | null = null;
      let latestColumn: 'left' | 'right' | null = null;

      const handleMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!activated) {
          if (Math.hypot(dx, dy) < 4) return;
          activated = true;
          setDraggingModule(id);
        }
        setModuleDragOffset({ x: dx, y: dy });

        const hits = document.elementsFromPoint(ev.clientX, ev.clientY);
        let foundTarget: { id: PageModuleId; position: DropPosition } | null = null;
        let foundCol: 'left' | 'right' | null = null;

        for (const el of hits) {
          if (!(el instanceof HTMLElement)) continue;
          if (!foundTarget) {
            const modEl = el.closest<HTMLElement>('[data-layout-module]');
            if (modEl) {
              const targetId = modEl.getAttribute('data-layout-module') as PageModuleId | null;
              if (targetId && targetId !== id) {
                const rect = modEl.getBoundingClientRect();
                const position: DropPosition =
                  ev.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                foundTarget = { id: targetId, position };
                if (isDesktopRef.current) {
                  foundCol = layoutRef.current.moduleColumns[targetId];
                }
              }
            }
          }
          if (!foundCol && isDesktopRef.current) {
            const colEl = el.closest<HTMLElement>('[data-layout-column]');
            const colVal = colEl?.getAttribute('data-layout-column') as 'left' | 'right' | null;
            if (colVal) foundCol = colVal;
          }
        }

        latestTarget = foundTarget;
        latestColumn = foundCol;
        setModuleDropTarget(foundTarget);
        setModuleDropColumn(foundCol);
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);

        if (activated) {
          const prevLayout = layoutRef.current;
          let nextOrder = prevLayout.pageOrder;
          let nextCols = prevLayout.moduleColumns;
          let changed = false;

          if (latestTarget) {
            const reordered = reorderArray(
              prevLayout.pageOrder,
              id,
              latestTarget.id,
              latestTarget.position
            );
            if (reordered.join(',') !== prevLayout.pageOrder.join(',')) {
              nextOrder = reordered;
              changed = true;
            }
          }
          if (isDesktopRef.current && latestColumn && prevLayout.moduleColumns[id] !== latestColumn) {
            nextCols = {
              ...prevLayout.moduleColumns,
              [id]: latestColumn,
            };
            changed = true;
          }
          if (changed) {
            handleUpdateLayout({
              pageOrder: nextOrder,
              moduleColumns: nextCols,
            });
            const meta = PAGE_MODULE_META.find((m) => m.id === id);
            showToast(`已调整「${meta?.shortName ?? id}」位置`);
          }
        }

        setDraggingModule(null);
        setModuleDragOffset({ x: 0, y: 0 });
        setModuleDropTarget(null);
        setModuleDropColumn(null);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [editorOpen, layoutDragMode, handleUpdateLayout, showToast]
  );

  const renderPageModule = (id: PageModuleId) => {
    switch (id) {
      case 'obsidianCard':
        return (
          <ObsidianPassCard
            state={state}
            isRefreshing={isRefreshing}
            onToggleNotify={handleToggleNotify}
            onSelectTier={handleSelectTier}
          />
        );
      case 'vipPerks':
        return (
          <VipPerksCard
            state={state}
            isRefreshing={isRefreshing}
            selectedPerk={selectedPerk}
            onSelectPerk={handleSelectPerk}
            onClosePerk={() => setSelectedPerk(null)}
            onClaimGift={handleClaimGift}
            onTogglePrioritySupport={handleTogglePrioritySupport}
            onCallSupport={() => showToast('15 秒内接入专属客服')}
            onRequireAuth={() => {
              showToast('请先登录后使用该权益', 'err');
              openSubpage({ kind: 'auth', mode: 'sms' });
            }}
          />
        );
      case 'accountServices':
        return (
          <AccountServicesCard
            state={state}
            isRefreshing={isRefreshing}
            onOpenCoupons={() => openSubpage({ kind: 'coupons' })}
            onOpenAccount={handleOpenAccount}
          />
        );
      case 'footerActions':
        return (
          <FooterActionsCard
            isGuest={state.isGuest}
            onSwitchAccount={() => openSubpage({ kind: 'auth', mode: 'presets' })}
            onAuthAction={handleAuthAction}
          />
        );
    }
  };

  const renderModuleShell = (id: PageModuleId, idx: number, total: number) => {
    const meta = PAGE_MODULE_META.find((m) => m.id === id)!;
    const isDraggingThis = draggingModule === id;
    const dropPos = moduleDropTarget?.id === id ? moduleDropTarget.position : null;

    return (
      <DraggableModuleShell
        key={id}
        moduleId={id}
        label={meta.name}
        icon={meta.icon}
        dragMode={editorOpen && layoutDragMode}
        isHidden={Boolean(currentLayout.hiddenModules[id])}
        column={currentLayout.moduleColumns[id]}
        isDesktop={isDesktop}
        canMoveUp={idx > 0}
        canMoveDown={idx < total - 1}
        isDragging={isDraggingThis}
        dropPosition={dropPos}
        dragStyle={
          isDraggingThis
            ? {
                transform: `translate3d(${moduleDragOffset.x}px, ${moduleDragOffset.y}px, 0) scale(1.015)`,
                zIndex: 45,
                pointerEvents: 'none',
                position: 'relative',
                transition: 'none',
              }
            : undefined
        }
        onStartDrag={handleStartModuleDrag}
        onMoveStep={handleMoveModuleStep}
        onToggleColumn={handleToggleModuleColumn}
        onToggleHidden={handleToggleModuleHidden}
      >
        {renderPageModule(id)}
      </DraggableModuleShell>
    );
  };

  const leftDesktopModules = useMemo(
    () => currentLayout.pageOrder.filter((id) => currentLayout.moduleColumns[id] === 'left'),
    [currentLayout.pageOrder, currentLayout.moduleColumns]
  );
  const rightDesktopModules = useMemo(
    () => currentLayout.pageOrder.filter((id) => currentLayout.moduleColumns[id] === 'right'),
    [currentLayout.pageOrder, currentLayout.moduleColumns]
  );

  return (
    <UiEditorProvider
      value={{
        config: uiConfig,
        editorOpen,
        inspectMode,
        layoutDragMode,
        selectedId: selectedUiId,
        showComponentOutline: editorTab === 'component',
        onUpdateLayout: handleUpdateLayout,
        onShowToast: showToast,
      }}
    >
      <div
        ref={appShellRef}
        id="app-shell"
        data-theme-glass={uiConfig.global.glassMode ? 'true' : undefined}
        data-icon-style={uiConfig.global.iconStyle ?? 'default'}
        data-ui-inspecting={editorOpen && inspectMode ? 'true' : undefined}
        onMouseOverCapture={handleInspectHover}
        onMouseLeave={() => {
          if (hoveredElRef.current) {
            hoveredElRef.current.removeAttribute('data-ui-el-hover');
            hoveredElRef.current = null;
          }
        }}
        onClickCapture={handleCaptureInspect}
        style={globalStyleVars}
        className={`member-center-scope min-h-screen max-w-md lg:max-w-4xl mx-auto bg-canvas flex flex-col ${
          editorOpen && !panelCollapsedToBar ? 'pb-[42vh]' : 'pb-24'
        }`}
      >
        {/* 统一页头 UnifiedPageHeader */}
        <header
          data-ui-id="header"
          data-scrolled={isScrolled ? 'true' : undefined}
          data-ui-selected={editorOpen && editorTab === 'component' && selectedUiId === 'header' ? 'true' : undefined}
          style={getComponentInlineStyle(headerOv, headerMeta)}
          className="anim-header sticky top-0 z-30 bg-card/92 border-b border-line px-lg py-md flex items-center justify-between gap-md"
        >
          <button
            id="btn-back"
            type="button"
            aria-label="返回上一页"
            onClick={handleBack}
            className="icon-box pressable w-10 h-10 rounded bg-surface-subtle hover:bg-line text-ink-secondary inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              arrow_back
            </span>
          </button>

          <div className="flex-1 min-w-0 text-left">
            <h1 className="font-headline text-headline-lg text-ink leading-tight truncate">
              {headerText('title', '会员中心')}
            </h1>
            <div className="flex items-center justify-start gap-xs">
              <span
                className={`w-1.5 h-1.5 rounded-full inline-block trans-state ${
                  state.devOffline ? 'bg-amber-badge' : 'bg-live-dot anim-dot-live'
                }`}
              />
              <span
                id="cloud-status-text"
                className={`font-body text-mono-xs uppercase trans-state ${
                  state.devOffline ? 'text-amber-badge' : 'text-verified-green'
                }`}
              >
                {cloudStatusText}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-xs shrink-0">
            <button
              id="btn-wysiwyg"
              type="button"
              aria-expanded={editorOpen || keyGateOpen}
              aria-label={keyGateSessionBypass ? '打开所见即所得 UI 编辑器' : '密钥核验门禁 · 打开 UI 编辑器'}
              title={keyGateSessionBypass ? '所见即所得直改编辑器' : '密钥核验门禁入口'}
              onClick={() => {
                if (editorOpen) {
                  setEditorOpen(false);
                  setInspectMode(false);
                  setLayoutDragMode(false);
                } else if (keyGateSessionBypass) {
                  setEditorOpen(true);
                  setInspectMode(true);
                  setLayoutDragMode(false);
                  setPanelCollapsedToBar(true);
                  setSelectedElement(null);
                  showToast('点选直改已开启：点击画面任意处即可修改');
                } else {
                  setKeyGateOpen(true);
                }
              }}
              className={`icon-box pressable relative w-10 h-10 rounded inline-flex items-center justify-center cursor-pointer transition-colors ${
                editorOpen
                  ? 'bg-obsidian-dark text-light-on-primary'
                  : keyGateOpen
                    ? 'bg-obsidian-dark text-live-dot'
                    : 'bg-surface-subtle hover:bg-line text-ink-secondary'
              }`}
            >
              <span
                className={`material-symbols-outlined text-base ${editorOpen || keyGateOpen ? 'text-live-dot' : ''}`}
                aria-hidden="true"
              >
                {keyGateSessionBypass || editorOpen ? 'tune' : 'vpn_key'}
              </span>
              {!editorOpen && (hasCustomUi || !keyGateSessionBypass) && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                    hasCustomUi ? 'bg-live-dot' : 'bg-amber-badge'
                  }`}
                />
              )}
            </button>

            <button
              id="btn-refresh"
              type="button"
              disabled={isRefreshing}
              aria-busy={isRefreshing}
              aria-label="刷新会员档案"
              onClick={handleRefresh}
              className="icon-box pressable w-10 h-10 rounded bg-surface-subtle hover:bg-line disabled:opacity-70 text-ink-secondary inline-flex items-center justify-center cursor-pointer"
            >
              <span
                id="refresh-icon"
                className={`material-symbols-outlined text-base trans-state ${isRefreshing ? 'anim-spin-smooth text-verified-green' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
            </button>
          </div>

          {/* 顶部纵向滚动进度细线 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] overflow-hidden"
          >
            <div
              className="h-full bg-live-dot origin-left transition-opacity duration-150"
              style={{
                transform: `scaleX(${scrollProgress.toFixed(4)})`,
                opacity: isScrolled ? 0.88 : 0,
              }}
            />
          </div>
        </header>

        {/* 主内容区舞台：顶部下拉刷新托盘 + 单列长滚动 */}
        <div className="relative flex-1 overflow-x-clip">
          <PullToRefreshTray
            pullY={pullY}
            threshold={PTR_THRESHOLD_PX}
            status={ptrStatus}
            lastSyncedLabel={lastSyncedAt}
          />

          <main
            ref={mainRef}
            id="main-content"
            aria-busy={isRefreshing || ptrStatus === 'refreshing'}
            style={{
              transform: pullY > 0 ? `translate3d(0, ${pullY.toFixed(1)}px, 0)` : undefined,
              transition: isDragging ? 'none' : 'transform 260ms var(--ease-spring)',
            }}
            className={`px-md lg:px-lg py-md ${
              isDesktop ? 'grid grid-cols-12 items-start gap-md' : 'flex flex-col gap-sm'
            } ${isRefreshing ? 'anim-loading' : ''}`}
          >
            {isDesktop ? (
              <>
                <div
                  data-layout-column="left"
                  className={`col-span-5 flex flex-col gap-md rounded-md transition-colors ${
                    editorOpen && layoutDragMode && draggingModule && moduleDropColumn === 'left'
                      ? 'ring-2 ring-dashed ring-live-dot/70 bg-live-dot/[0.03] p-1 -m-1'
                      : ''
                  } ${
                    editorOpen && layoutDragMode && leftDesktopModules.length === 0
                      ? 'min-h-[120px] border border-dashed border-line items-center justify-center p-md'
                      : ''
                  }`}
                >
                  {leftDesktopModules.length > 0 ? (
                    leftDesktopModules.map((id) =>
                      renderModuleShell(
                        id,
                        currentLayout.pageOrder.indexOf(id),
                        currentLayout.pageOrder.length
                      )
                    )
                  ) : (
                    editorOpen &&
                    layoutDragMode && (
                      <span className="text-label-sm text-muted">左栏为空，可拖拽模块到此</span>
                    )
                  )}
                </div>

                <div
                  data-layout-column="right"
                  className={`col-span-7 flex flex-col gap-md rounded-md transition-colors ${
                    editorOpen && layoutDragMode && draggingModule && moduleDropColumn === 'right'
                      ? 'ring-2 ring-dashed ring-live-dot/70 bg-live-dot/[0.03] p-1 -m-1'
                      : ''
                  } ${
                    editorOpen && layoutDragMode && rightDesktopModules.length === 0
                      ? 'min-h-[120px] border border-dashed border-line items-center justify-center p-md'
                      : ''
                  }`}
                >
                  {rightDesktopModules.length > 0 ? (
                    rightDesktopModules.map((id) =>
                      renderModuleShell(
                        id,
                        currentLayout.pageOrder.indexOf(id),
                        currentLayout.pageOrder.length
                      )
                    )
                  ) : (
                    editorOpen &&
                    layoutDragMode && (
                      <span className="text-label-sm text-muted">右栏为空，可拖拽模块到此</span>
                    )
                  )}
                </div>
              </>
            ) : (
              currentLayout.pageOrder.map((id, idx) =>
                renderModuleShell(id, idx, currentLayout.pageOrder.length)
              )
            )}
          </main>
        </div>

      {/* Subpage Slide-Up Sheet / Desktop Modal */}
      <SubpageSheet
        open={activeSubpage !== null}
        title={getSubpageTitle()}
        loading={subpageLoading}
        onClose={() => setActiveSubpage(null)}
      >
        {activeSubpage?.kind === 'coupons' && (
          <CouponsSubpage
            state={state}
            onShowToast={showToast}
            onUseCoupon={(id) => {
              const target = state.coupons.find((c) => c.id === id);
              if (!target) return;
              setState((prev) => ({
                ...prev,
                coupons: prev.coupons.map((c) =>
                  c.id === id ? { ...c, status: 'used', desc: '已于刚才模拟核销' } : c
                ),
              }));
              showToast(`已核销「${target.title}」`);
            }}
            onClaimCoupon={(id) => {
              const target = state.coupons.find((c) => c.id === id);
              if (!target) return;
              setState((prev) => ({
                ...prev,
                coupons: prev.coupons.map((c) =>
                  c.id === id ? { ...c, status: 'available' } : c
                ),
              }));
              showToast(`已领取「${target.title}」`);
            }}
            onClaimAllCoupons={() => {
              const count = state.coupons.filter((c) => c.status === 'claimable').length;
              if (count === 0) return;
              setState((prev) => ({
                ...prev,
                coupons: prev.coupons.map((c) =>
                  c.status === 'claimable' ? { ...c, status: 'available' } : c
                ),
              }));
              showToast(`已全部领取 ${count} 张礼券，已放入「可用」`);
            }}
            onRedeemCode={(code, title, desc) => {
              if (state.redeemedCodes.includes(code)) {
                showToast('该兑换码已领取过', 'err');
                return false;
              }
              setState((prev) => ({
                ...prev,
                redeemedCodes: [...prev.redeemedCodes, code],
                coupons: [
                  { id: `c_rd_${Date.now()}`, title, desc, status: 'available' },
                  ...prev.coupons,
                ],
              }));
              showToast('兑换成功，已放入「可用」券包');
              return true;
            }}
          />
        )}

        {activeSubpage?.kind === 'auth' && (
          <AuthSubpage
            state={state}
            initialTab={activeSubpage.mode}
            onShowToast={showToast}
            onLoginSuccess={({ nickname, uid, phone, points, authMethod, toastMsg }) => {
              setState((prev) => {
                const nextPhone = phone ?? prev.phone;
                return {
                  ...prev,
                  isGuest: false,
                  nickname,
                  uid,
                  phone: nextPhone,
                  points,
                  authMethod,
                  balance: prev.balance === 0 ? 286.5 : prev.balance,
                  usedIdentities: upsertUsedIdentity(prev.usedIdentities, {
                    uid,
                    nickname,
                    points,
                    authMethod,
                    deviceCode: prev.deviceCode,
                    lastUsedAt: '刚刚 · 当前设备',
                    phone: nextPhone,
                  }),
                };
              });
              setActiveSubpage(null);
              showToast(toastMsg);
            }}
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'finance' && (
          <FinanceSubpage
            state={state}
            onChangeTopupAmount={(amt) =>
              setState((prev) => ({ ...prev, topupAmount: amt }))
            }
            onConfirmTopup={handleConfirmTopup}
            onChangeTxFilter={(txFilter) =>
              setState((prev) => ({ ...prev, txFilter }))
            }
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'device' && (
          <DeviceSubpage
            state={state}
            onShowToast={showToast}
            onCopyCode={() => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(state.deviceCode).catch(() => {});
              }
              showToast(`已复制识别码 ${state.deviceCode}`);
            }}
            onRegenCode={() => {
              const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
              const pick = (n: number) =>
                Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
              const nextCode = `${pick(4)}-${pick(2)}`;
              setState((prev) => ({
                ...prev,
                deviceCode: nextCode,
                identityAligned: false,
                usedIdentities: prev.isGuest
                  ? prev.usedIdentities
                  : upsertUsedIdentity(prev.usedIdentities, {
                      uid: prev.uid,
                      nickname: prev.nickname,
                      points: prev.points,
                      authMethod: prev.authMethod,
                      deviceCode: nextCode,
                      lastUsedAt: '刚刚 · 设备码更新',
                      phone: prev.phone,
                    }),
              }));
              showToast('已更新设备识别码，请重新对齐');
            }}
            onAlignIdentity={(label) => {
              setState((prev) => ({
                ...prev,
                identityAligned: true,
                lastAlignedAt: label,
              }));
            }}
            onRestoreIdentity={(sourceLabel) => {
              setState((prev) => ({
                ...prev,
                isGuest: false,
                nickname: '先锋食客 (8001)',
                uid: 'tcb_u_8001',
                points: 3420,
                balance: 286.5,
                identityAligned: true,
                lastAlignedAt: '刚刚 · 恢复对齐',
                usedIdentities: upsertUsedIdentity(prev.usedIdentities, {
                  uid: 'tcb_u_8001',
                  nickname: '先锋食客 (8001)',
                  points: 3420,
                  authMethod: '档案恢复',
                  deviceCode: prev.deviceCode,
                  lastUsedAt: `刚刚 · ${sourceLabel}`,
                  phone: prev.phone,
                }),
              }));
              showToast(`身份恢复成功（${sourceLabel}）`);
            }}
            onSwitchUsedIdentity={(item) => {
              setState((prev) => ({
                ...prev,
                isGuest: false,
                uid: item.uid,
                nickname: item.nickname,
                points: item.points,
                authMethod: item.authMethod,
                phone: item.phone ?? prev.phone,
                balance: prev.balance === 0 ? 286.5 : prev.balance,
                identityAligned: true,
                lastAlignedAt: '刚刚 · 历史身份切换',
                inspectedTier: null,
                usedIdentities: upsertUsedIdentity(prev.usedIdentities, {
                  ...item,
                  deviceCode: prev.deviceCode,
                  lastUsedAt: '刚刚 · 当前设备',
                }),
              }));
              showToast(`已切换为「${item.nickname}」`);
            }}
            onRemoveUsedIdentity={(uid) => {
              setState((prev) => ({
                ...prev,
                usedIdentities: prev.usedIdentities.filter((item) => item.uid !== uid),
              }));
              showToast('已从本机使用记录移除');
            }}
            onToggleSameTable={() => {
              setState((prev) => {
                const next = !prev.sameTableSync;
                showToast(next ? '已开启同桌自动同步' : '已关闭同桌同步');
                return { ...prev, sameTableSync: next };
              });
            }}
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'profile' && (
          <ProfileSubpage
            state={state}
            onShowToast={showToast}
            onSaveBasicProfile={(payload) => {
              setState((prev) => ({ ...prev, ...payload }));
              showToast('基础资料已保存');
            }}
            onSetDefaultAddress={(id) => {
              setState((prev) => ({
                ...prev,
                addresses: prev.addresses.map((a) => ({ ...a, isDefault: a.id === id })),
              }));
              showToast('已设为默认地址');
            }}
            onDeleteAddress={(id) => {
              setState((prev) => ({
                ...prev,
                addresses: prev.addresses.filter((a) => a.id !== id),
              }));
              showToast('地址已删除');
            }}
            onAddAddress={(addr) => {
              setState((prev) => ({
                ...prev,
                addresses: [
                  ...prev.addresses,
                  { ...addr, id: `a_${Date.now()}`, isDefault: prev.addresses.length === 0 },
                ],
              }));
              showToast('已添加常用地址');
            }}
            onToggleTastePref={(pref) => {
              setState((prev) => ({
                ...prev,
                tastePrefs: prev.tastePrefs.includes(pref)
                  ? prev.tastePrefs.filter((x) => x !== pref)
                  : [...prev.tastePrefs, pref],
              }));
            }}
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'payment' && (
          <PaymentSubpage
            state={state}
            onSelectPayment={(method) => {
              setState((prev) => ({ ...prev, defaultPayment: method }));
              showToast(`默认支付已切换为 ${method}`);
            }}
            onToggleNopass={() => {
              setState((prev) => {
                const next = !prev.nopassAuthorized;
                showToast(next ? '已开启本机免密授权' : '已暂停本机免密授权');
                return { ...prev, nopassAuthorized: next };
              });
            }}
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'security' && (
          <SecuritySubpage
            state={state}
            onShowToast={showToast}
            onVerifySecSms={() =>
              setState((prev) => ({ ...prev, secSmsVerified: true }))
            }
            onSaveNewPassword={() => {
              setState((prev) => ({
                ...prev,
                hasPassword: true,
                secSmsVerified: true,
              }));
              showToast('手机校验通过，登录密码已更新');
            }}
            onToggleAnonymous={() => {
              setState((prev) => {
                const next = !prev.anonymousOrder;
                showToast(next ? '已开启匿名点单' : '已关闭匿名点单');
                return { ...prev, anonymousOrder: next };
              });
            }}
            onToggleAutoLogin={() => {
              setState((prev) => {
                const next = !prev.autoLoginOn;
                showToast(next ? '已开启指纹自动登录' : '已关闭指纹自动登录');
                return { ...prev, autoLoginOn: next };
              });
            }}
            onClearCache={() => {
              safeRemoveStorage(NOTIFY_STORAGE_KEY);
              showToast('已清空本机缓存凭据');
            }}
          />
        )}

        {activeSubpage?.kind === 'account' && activeSubpage.key === 'dev' && (
          <DevSubpage
            state={state}
            onToggleAdmin={() => {
              setState((prev) => {
                const next = !prev.isAdminDeveloper;
                showToast(next ? '已进入管理员调试态' : '已退出管理员态');
                return { ...prev, isAdminDeveloper: next };
              });
            }}
            onApplyPoints={(pts) => {
              setState((prev) => ({
                ...prev,
                isGuest: false,
                points: pts,
                inspectedTier: null,
                usedIdentities: upsertUsedIdentity(prev.usedIdentities, {
                  uid: prev.uid,
                  nickname: prev.nickname,
                  points: pts,
                  authMethod: prev.authMethod,
                  deviceCode: prev.deviceCode,
                  lastUsedAt: '刚刚 · 积分重算',
                  phone: prev.phone,
                }),
              }));
              showToast(`积分已设为 ${pts}，等级已重算`);
            }}
            onSetLatency={(devLatency) => {
              setState((prev) => ({ ...prev, devLatency }));
              showToast(`延迟模拟设为 ${devLatency}`);
            }}
            onSetPayResult={(devPayResult) => {
              setState((prev) => ({ ...prev, devPayResult }));
              showToast(`支付模拟设为「${devPayResult}」`);
            }}
            onToggleOffline={() => {
              setState((prev) => {
                const next = !prev.devOffline;
                showToast(next ? '已切换为本地离线降级' : '已恢复云端在线');
                return { ...prev, devOffline: next };
              });
            }}
            onResetDemo={() => {
              setState(resetMemberStateStorage());
              showToast('已恢复初始演示数据');
            }}
          />
        )}
      </SubpageSheet>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="确认退出登录？"
        description={`退出「${state.nickname}」后将切换为访客浏览模式，需重新认证才能查看会员余额与管理账户。`}
        confirmLabel="退出登录"
        tone="danger"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
      />

      <KeyGateModal
        open={keyGateOpen}
        deviceCode={state.deviceCode}
        nickname={state.nickname}
        devLatency={state.devLatency}
        onClose={() => setKeyGateOpen(false)}
        onShowToast={showToast}
        onVerified={(remember) => {
          setKeyGateOpen(false);
          if (remember) setKeyGateSessionBypass(true);
          setEditorOpen(true);
          setInspectMode(true);
          setLayoutDragMode(false);
          setPanelCollapsedToBar(true);
          setSelectedElement(null);
        }}
      />

      {/* Docked WYSIWYG Static UI Editor */}
      <WysiwygEditorPanel
        open={editorOpen}
        dockExpanded={dockExpanded}
        panelCollapsedToBar={panelCollapsedToBar}
        activeTab={editorTab}
        inspectMode={inspectMode}
        layoutDragMode={layoutDragMode}
        selectedId={selectedUiId}
        selectedElement={selectedElement}
        config={uiConfig}
        activeSubpageKindLabel={activeSubpageKindLabel}
        onChangeTab={(tab) => setEditorTab(tab)}
        onToggleExpandDock={() => setDockExpanded((v) => !v)}
        onToggleCollapseToBar={(collapsed) => setPanelCollapsedToBar(collapsed)}
        onClose={() => {
          setEditorOpen(false);
          setInspectMode(false);
          setLayoutDragMode(false);
          setSelectedElement(null);
        }}
        onSetInteractionMode={handleSetInteractionMode}
        onSelectComponent={(id, openPreview) => {
          setSelectedUiId(id);
          if (openPreview && COMPONENT_META_MAP[id].subpageTarget) {
            handlePreviewSubpageByUiId(id);
          } else if (!COMPONENT_META_MAP[id].subpageTarget && activeSubpage !== null) {
            setActiveSubpage(null);
          }
        }}
        onUpdateGlobal={(patch) =>
          setUiConfig((prev) => ({
            ...prev,
            global: { ...prev.global, ...patch },
          }))
        }
        onUpdateComponent={(id, patch: Partial<ComponentStyleOverride>) =>
          setUiConfig((prev) => {
            const nextComp: ComponentStyleOverride = { ...(prev.components[id] ?? {}), ...patch };
            return {
              ...prev,
              components: {
                ...prev.components,
                [id]: nextComp,
              },
            };
          })
        }
        onUpdateComponentText={(id, key, value) =>
          setUiConfig((prev) => {
            const curr = prev.components[id] ?? {};
            const nextTexts = { ...(curr.textOverrides ?? {}) };
            if (value === '') {
              delete nextTexts[key];
            } else {
              nextTexts[key] = value;
            }
            return {
              ...prev,
              components: {
                ...prev.components,
                [id]: {
                  ...curr,
                  textOverrides: nextTexts,
                },
              },
            };
          })
        }
        onUpdateElement={(selector, patch) =>
          setUiConfig((prev) => {
            const prevEl = prev.elements?.[selector] ?? {};
            const nextEl: ElementStyleOverride = { ...prevEl, ...patch };
            return {
              ...prev,
              elements: {
                ...(prev.elements ?? {}),
                [selector]: nextEl,
              },
            };
          })
        }
        onUpdateLayout={handleUpdateLayout}
        onResetLayout={() => {
          handleUpdateLayout(normalizeUiLayout());
          showToast('已恢复默认模块布局');
        }}
        onSelectParentElement={handleSelectParentElement}
        onResetElement={(selector) =>
          setUiConfig((prev) => {
            const nextEls = { ...(prev.elements ?? {}) };
            delete nextEls[selector];
            return {
              ...prev,
              elements: nextEls,
            };
          })
        }
        onResetComponent={(id) =>
          setUiConfig((prev) => {
            const next = { ...prev.components };
            delete next[id];
            return { ...prev, components: next };
          })
        }
        onResetAll={() => {
          setUiConfig(createDefaultUiEditorConfig());
          showToast('已恢复全站默认视觉样式与布局');
        }}
        onImportConfig={(nextCfg) => setUiConfig(nextCfg)}
        onPreviewSubpage={handlePreviewSubpageByUiId}
        onShowToast={showToast}
      />

      {/* 滚动回顶部快捷按钮 */}
      <div className="pointer-events-none fixed bottom-5 inset-x-0 z-30 max-w-md lg:max-w-4xl mx-auto px-md lg:px-lg flex justify-end">
        <button
          id="btn-scroll-top"
          type="button"
          aria-label="回到页面顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`pressable trans-state px-sm py-1.5 rounded-full bg-obsidian-dark/88 text-light-on-primary border border-white/15 backdrop-blur-md shadow-md text-label-sm inline-flex items-center gap-0.5 cursor-pointer ${
            scrollY > 150 && !activeSubpage && !editorOpen && !keyGateOpen
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-2 scale-90 pointer-events-none'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            arrow_upward
          </span>
          <span>顶部</span>
        </button>
      </div>

      {/* Global Toast */}
      <div
        id="toast"
        role="status"
        aria-live="polite"
        className={`trans-state fixed left-1/2 bottom-20 -translate-x-1/2 z-[60] px-lg py-sm rounded text-body-sm whitespace-nowrap pointer-events-none ${
          toast.type === 'err'
            ? 'bg-error-toast text-light-on-error'
            : 'bg-obsidian-dark text-light-on-primary'
        } ${toast.visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-2 scale-95'}`}
      >
        <span key={toast.bump} className={toast.visible ? 'anim-pop-feedback inline-block' : 'inline-block'}>
          {toast.msg}
        </span>
      </div>
      </div>
    </UiEditorProvider>
  );
}
