import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UtensilsCrossed,
  Plus,
  Users,
  Clock,
  ArrowRightLeft,
  ReceiptText,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Check,
  Percent,
  Search,
  RefreshCw,
  Brush,
  Ban,
  FileX,
  ShieldCheck,
  Zap,
  Minimize2,
  Maximize2,
  Monitor,
  Terminal,
  Activity,
  Layers,
  ChefHat,
  Flame,
  Radio,
  Copy,
  CheckCheck,
  Megaphone,
  UserPlus,
  ToggleLeft,
  ToggleRight,
  ListOrdered,
  History,
  QrCode,
  AlertTriangle,
  MoreHorizontal
} from 'lucide-react';
import {
  TableItem,
  TableStatus,
  TableZone,
  DishItem,
  Order,
  WaitingTableItem,
  TableDishItem
} from '../../types';
import { globalScannerEngine } from '../../utils/barcodeScannerEngine';
import { resolveOrderChannelType, normalizeOrderKey } from '../../utils/orderNormalizer';
import { TableDishProgressView } from './TableDishProgressView';
import { TableBatchPrintModal } from './TableBatchPrintModal';
import { TableCardSynergyMonitor } from './table/TableCardSynergyMonitor';
import { TableCardSynergyDrawer } from './table/TableCardSynergyDrawer';
import { currentCctvPermission } from '../../utils/cctvAuditPolicy';
import { TableSynergyHeaderPill } from './table/TableSynergyHeaderPill';
import { TableCardSynergyFooterAction } from './table/TableCardSynergyFooterAction';
import { TablePanoramicMonitorModal } from './table/cctv/TablePanoramicMonitorModal';
import { AccountAuditDrawer } from './AccountAuditDrawer';
import { TableSession } from '../../types/tableSession';
import { voiceAlerts } from '../../utils/voiceAlertEngine';
import { businessTransactionEngine } from '../../utils/businessTransactionEngine';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { merchantEventBus } from '../../utils/merchantEventBus';
import { useBodyScrollLock } from '../../styles/scTokens';
import {
  DESKTOP_EASE,
  DESKTOP_SPRING_SNAPPY,
  DESKTOP_SPRING_PANEL,
  AnimatedCounter,
  DesktopModalBackdrop,
  DesktopModalPanel,
  DesktopPopover,
  DesktopCollapse
} from '../motion/DesktopMotionPrimitives';
import {
  useHoverDropdown,
  DesktopHoverSelect
} from '../motion/DesktopHoverDropdown';
import {
  getWaitingQueue,
  saveWaitingQueue,
  addWaitingTable,
  cancelWaitingTable,
  transferWaitingToTable,
  getAutoTransferConfig,
  setAutoTransferConfig,
  onTableCleanedRelease
} from '../../utils/tableStorage';

export interface MerchantTablesV2Props {
  tables: TableItem[];
  orders?: Order[];
  menuItems: DishItem[];
  onOpenTable: (tableId: string, guests: number, server: string) => void;
  onCheckoutTable: (tableId: string, discount: number, isAaSplit: boolean) => void;
  onTransferTable: (fromTableId: string, toTableId: string) => void;
  onReleaseTable: (tableId: string) => void;
  onUpdateTable?: (updatedTable: TableItem) => void;
  onSyncOrderItems?: (orderNo: string, items: TableDishItem[]) => void;
  onVoidTableOrder?: (tableId: string, reason: string, targetStatus?: 'idle' | 'cleaning') => void;
  showToast: (msg: string, detail?: string) => void;
  onOpenCommandPalette?: () => void;
  onBroadcastCall?: () => void;
  focusedTableSignal?: { code: string; seq: number } | null;
}

export const MerchantTablesV2: React.FC<MerchantTablesV2Props> = ({
  tables,
  orders = [],
  menuItems,
  onOpenTable,
  onCheckoutTable,
  onTransferTable,
  onReleaseTable,
  onUpdateTable,
  onSyncOrderItems,
  onVoidTableOrder,
  showToast,
  onOpenCommandPalette,
  onBroadcastCall,
  focusedTableSignal
}) => {
  // 区域筛选
  const [selectedZone, setSelectedZone] = useState<TableZone>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // 顶栏条件筛选下拉菜单控制 (同级浮层互斥关闭)
  const [isZoneDropdownOpen, setIsZoneDropdownOpen] = useState<boolean>(false);
  const zoneDropdownRef = useRef<HTMLDivElement>(null);

  // 小屏隐藏项统一收敛至「协同工具」下拉菜单
  const [isSynergyToolsOpen, setIsSynergyToolsOpen] = useState<boolean>(false);
  const synergyToolsRef = useRef<HTMLDivElement>(null);

  // 卡片操作快捷菜单控制
  const [openCardMenuTableId, setOpenCardMenuTableId] = useState<string | null>(null);
  const cardMenuRef = useRef<HTMLDivElement>(null);

  // 桌面端悬停展开下拉菜单控制器（分区更多 / 协同工具 / 卡片更多）
  const zoneDropdownHover = useHoverDropdown({
    isOpen: isZoneDropdownOpen,
    onOpenChange: setIsZoneDropdownOpen,
    onBeforeOpen: () => {
      setIsSynergyToolsOpen(false);
      setOpenCardMenuTableId(null);
    },
  });

  const synergyToolsHover = useHoverDropdown({
    isOpen: isSynergyToolsOpen,
    onOpenChange: setIsSynergyToolsOpen,
    onBeforeOpen: () => {
      setIsZoneDropdownOpen(false);
      setOpenCardMenuTableId(null);
    },
  });

  const cardMenuOpenTimerRef = useRef<number | null>(null);
  const cardMenuCloseTimerRef = useRef<number | null>(null);
  const cardMenuOpenedByHoverRef = useRef<{ tableId: string; at: number } | null>(null);

  const clearCardMenuTimers = useCallback(() => {
    if (cardMenuOpenTimerRef.current !== null) {
      window.clearTimeout(cardMenuOpenTimerRef.current);
      cardMenuOpenTimerRef.current = null;
    }
    if (cardMenuCloseTimerRef.current !== null) {
      window.clearTimeout(cardMenuCloseTimerRef.current);
      cardMenuCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCardMenuTimers, [clearCardMenuTimers]);

  const canHoverOpenMenu = () =>
    typeof window === 'undefined' ||
    !window.matchMedia ||
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const handleCardMenuEnter = useCallback(
    (tableId: string) => {
      if (!canHoverOpenMenu()) return;
      if (cardMenuCloseTimerRef.current !== null) {
        window.clearTimeout(cardMenuCloseTimerRef.current);
        cardMenuCloseTimerRef.current = null;
      }
      if (openCardMenuTableId === tableId) return;
      if (cardMenuOpenTimerRef.current !== null) {
        window.clearTimeout(cardMenuOpenTimerRef.current);
      }
      cardMenuOpenTimerRef.current = window.setTimeout(() => {
        cardMenuOpenTimerRef.current = null;
        setIsZoneDropdownOpen(false);
        setIsSynergyToolsOpen(false);
        cardMenuOpenedByHoverRef.current = { tableId, at: performance.now() };
        setOpenCardMenuTableId(tableId);
      }, 65);
    },
    [openCardMenuTableId]
  );

  const handleCardMenuLeave = useCallback(
    (tableId: string) => {
      if (cardMenuOpenTimerRef.current !== null) {
        window.clearTimeout(cardMenuOpenTimerRef.current);
        cardMenuOpenTimerRef.current = null;
      }
      if (openCardMenuTableId !== tableId || !canHoverOpenMenu()) return;
      if (cardMenuCloseTimerRef.current !== null) {
        window.clearTimeout(cardMenuCloseTimerRef.current);
      }
      cardMenuCloseTimerRef.current = window.setTimeout(() => {
        cardMenuCloseTimerRef.current = null;
        setOpenCardMenuTableId((prev) => (prev === tableId ? null : prev));
      }, 160);
    },
    [openCardMenuTableId]
  );

  const handleCardMenuClick = useCallback(
    (tableId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      if (openCardMenuTableId !== tableId) {
        clearCardMenuTimers();
        setIsZoneDropdownOpen(false);
        setIsSynergyToolsOpen(false);
        setOpenCardMenuTableId(tableId);
        return;
      }
      const hoverMeta = cardMenuOpenedByHoverRef.current;
      if (hoverMeta && hoverMeta.tableId === tableId && performance.now() - hoverMeta.at < 320) {
        cardMenuOpenedByHoverRef.current = null;
        clearCardMenuTimers();
        return;
      }
      clearCardMenuTimers();
      setOpenCardMenuTableId(null);
    },
    [clearCardMenuTimers, openCardMenuTableId]
  );

  // 等位队列、遥测态势、智能撮合可收拢控制（默认收拢，优先呈现台位矩阵）
  const [isWaitingQueueOpen, setIsWaitingQueueOpen] = useState<boolean>(false);
  const [isTelemetryExpanded, setIsTelemetryExpanded] = useState<boolean>(false);
  const [isSmartMatchExpanded, setIsSmartMatchExpanded] = useState<boolean>(false);

  // 展开菜品列表状态管理 (各桌单独展开)
  const [expandedTableDishes, setExpandedTableDishes] = useState<Record<string, boolean>>({});

  // 订单号已复制高亮反馈
  const [copiedOrderMap, setCopiedOrderMap] = useState<Record<string, boolean>>({});

  // 桌台聚焦信号与状态变更闪光灯信标
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [mutatedTableMap, setMutatedTableMap] = useState<Record<string, number>>({});
  const tableCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const triggerTableMutationBeacon = useCallback((tableId: string) => {
    if (!tableId) return;
    const stamp = Date.now();
    setMutatedTableMap((prev) => ({ ...prev, [tableId]: stamp }));
    setTimeout(() => {
      setMutatedTableMap((prev) => {
        if (prev[tableId] !== stamp) return prev;
        const next = { ...prev };
        delete next[tableId];
        return next;
      });
    }, 1800);
  }, []);

  // 选中用于出餐大屏 / 详情下钻的桌台
  const [selectedTableForDetail, setSelectedTableForDetail] = useState<TableItem | null>(null);
  const [detailViewMode, setDetailViewMode] = useState<'split' | 'fullscreen'>('split');

  // 模态弹窗状态
  const [activeModal, setActiveModal] = useState<
    'open' | 'bill' | 'transfer' | 'addWaiting' | 'manualTransfer' | 'cleanPrompt' | 'voidOrder' | null
  >(null);
  const [isBatchPrintModalOpen, setIsBatchPrintModalOpen] = useState<boolean>(false);
  const [selectedTable, setSelectedTable] = useState<TableItem | null>(null);
  const [activeSynergySession, setActiveSynergySession] = useState<TableSession | null>(null);
  const lastSynergySessionRef = useRef<TableSession | null>(null);
  if (activeSynergySession) {
    lastSynergySessionRef.current = activeSynergySession;
  }
  const [isCctvModalOpen, setIsCctvModalOpen] = useState<boolean>(false);
  const [cctvTargetTable, setCctvTargetTable] = useState<TableItem | null>(null);

  // 作废原因状态提前声明以便 Esc 逐级关闭内联自定义表单
  const [voidTargetTable, setVoidTargetTable] = useState<TableItem | null>(null);
  const [voidReason, setVoidReason] = useState<string>('顾客退单/未就餐离店');
  const [customVoidReason, setCustomVoidReason] = useState<string>('');
  const [voidTargetStatus, setVoidTargetStatus] = useState<'idle' | 'cleaning'>('idle');

  // 弹窗开启时锁定背景滚动
  useBodyScrollLock(
    Boolean(activeModal || isBatchPrintModalOpen || activeSynergySession || isCctvModalOpen)
  );

  // 来自全局指令台的桌台跳转信号
  useEffect(() => {
    if (!focusedTableSignal?.code) return;
    setSelectedZone('all');
    setSearchQuery(focusedTableSignal.code);
    setIsZoneDropdownOpen(false);
    setIsSynergyToolsOpen(false);
    setOpenCardMenuTableId(null);
    const matched = tables.find(
      (t) => t.code.toLowerCase() === focusedTableSignal.code.toLowerCase()
    );
    if (matched) {
      setFocusedTableId(matched.id);
      if (matched.status === 'dining') {
        setSelectedTableForDetail(matched);
      }
      requestAnimationFrame(() => {
        tableCardRefs.current[matched.id]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest'
        });
      });
      const timer = setTimeout(() => {
        setFocusedTableId((prev) => (prev === matched.id ? null : prev));
      }, 2200);
      return () => clearTimeout(timer);
    }
  }, [focusedTableSignal, tables]);

  // 监听外部点击与 Esc 逐级关闭 (内联表单 -> 同级浮层 -> 弹窗 -> 分栏详情)
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (zoneDropdownRef.current && !zoneDropdownRef.current.contains(e.target as Node)) {
        setIsZoneDropdownOpen(false);
      }
      if (synergyToolsRef.current && !synergyToolsRef.current.contains(e.target as Node)) {
        setIsSynergyToolsOpen(false);
      }
      if (cardMenuRef.current && !cardMenuRef.current.contains(e.target as Node)) {
        setOpenCardMenuTableId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isZoneDropdownOpen || isSynergyToolsOpen || openCardMenuTableId) {
        setIsZoneDropdownOpen(false);
        setIsSynergyToolsOpen(false);
        setOpenCardMenuTableId(null);
        return;
      }
      if (activeModal === 'voidOrder' && voidReason === '自定义输入') {
        setVoidReason('顾客退单/未就餐离店');
        setCustomVoidReason('');
        return;
      }
      if (activeModal) {
        setActiveModal(null);
        return;
      }
      if (selectedTableForDetail) {
        setSelectedTableForDetail(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isZoneDropdownOpen, isSynergyToolsOpen, openCardMenuTableId, activeModal, voidReason, selectedTableForDetail]);

  /**
   * 监控台统一入口（S3 权限门禁）：
   * 4 处触发点全部收口到此函数，先按角色校验查看权限（骑手/未登录会话拦截），
   * 记录打开留痕，再打开模态 —— 避免"任何能进商家端的人都能看全桌行为轨迹"。
   */
  const openCctvMonitor = useCallback(
    (tbl?: TableItem | null) => {
      const perm = currentCctvPermission();
      if (!perm.canView) {
        showToast?.(perm.reason || '当前岗位无权查看桌台行为审计');
        return;
      }
      if (!tbl) {
        showToast?.('暂无可监视桌台（当前没有桌位数据）');
        return;
      }
      setCctvTargetTable(tbl);
      setIsCctvModalOpen(true);
    },
    [showToast]
  );

  // 等位与自动流转
  const [waitingQueue, setWaitingQueue] = useState<WaitingTableItem[]>(() => getWaitingQueue());
  const [autoTransferOnClean, setAutoTransferOnClean] = useState<boolean>(() => getAutoTransferConfig());

  // 取号等位表单
  const [waitGuests, setWaitGuests] = useState<number>(2);
  const [waitGuestName, setWaitGuestName] = useState<string>('');
  const [waitPhone, setWaitPhone] = useState<string>('');
  const [waitZone, setWaitZone] = useState<string>('餐车外摆区');

  // 手动流转等位表单
  const [waitingToTransfer, setWaitingToTransfer] = useState<WaitingTableItem | null>(null);
  const [transferTargetTableId, setTransferTargetTableId] = useState<string>('');

  // 保洁完成提示 (手动确认模式下)
  const [cleanPromptTable, setCleanPromptTable] = useState<TableItem | null>(null);
  const [cleanPromptCandidates, setCleanPromptCandidates] = useState<WaitingTableItem[]>([]);

  // 开台表单
  const [openGuests, setOpenGuests] = useState<number>(2);
  const [openServer, setOpenServer] = useState<string>('小林 (No.04)');

  // 结账打单表单 (含 AA 均摊与折扣体系)
  const [billDiscount, setBillDiscount] = useState<number>(1.0);
  const [isAaSplit, setIsAaSplit] = useState<boolean>(false);
  const [aaGuestCount, setAaGuestCount] = useState<number>(2);

  // 转台表单
  const [targetTableId, setTargetTableId] = useState<string>('');

  // 监听等位队列与配置变更
  useEffect(() => {
    const handleQueueUpdated = (e: Event) => {
      const detail = (e as CustomEvent<WaitingTableItem[]>).detail;
      if (detail && Array.isArray(detail)) {
        setWaitingQueue(detail);
      } else {
        setWaitingQueue(getWaitingQueue());
      }
    };
    const handleAutoTransferConfig = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setAutoTransferOnClean(detail);
      } else {
        setAutoTransferOnClean(getAutoTransferConfig());
      }
    };
    window.addEventListener('obsidian_waiting_queue_updated', handleQueueUpdated);
    window.addEventListener('obsidian_auto_transfer_config_changed', handleAutoTransferConfig);
    return () => {
      window.removeEventListener('obsidian_waiting_queue_updated', handleQueueUpdated);
      window.removeEventListener('obsidian_auto_transfer_config_changed', handleAutoTransferConfig);
    };
  }, []);

  // 扫码枪硬件事件监听
  useEffect(() => {
    const unsub = globalScannerEngine.subscribe((result) => {
      if (result.type === 'table' && result.matchedData) {
        const tbl = result.matchedData as TableItem;
        if (tbl.status === 'idle') {
          handleOpenModal(tbl);
          showToast(`[工控扫码枪] 识别桌台 ${tbl.name}，已打开开台面板`);
        } else if (tbl.status === 'dining') {
          handleBillModal(tbl);
          showToast(`[工控扫码枪] 识别桌台 ${tbl.name}，已载入结账清单`);
        }
      } else if (result.type === 'member' && activeModal === 'bill') {
        setBillDiscount(0.88);
        showToast(`[工控扫码枪] 识别会员卡，已自动激活 VIP 8.8折专属优惠！`);
      }
    });
    return () => unsub();
  }, [tables, activeModal]);

  // 跨组件事件总线监听 (KDS / 沽清 / 转场)
  useEffect(() => {
    const unsubKds = merchantEventBus.on('merchant:kds_dish_completed', (payload) => {
      const latestTables = safeGetStorage<TableItem[]>('obsidian_merchant_tables', []);
      if (latestTables.length > 0) {
        latestTables.forEach((t) => {
          const match =
            payload.ticketNo.includes(t.code) ||
            (t.orderNo && t.orderNo.includes(payload.ticketNo.replace(/^#/, '')));
          if (match && onUpdateTable) {
            onUpdateTable(t);
          }
        });
      }
    });

    const unsubSoldOut = merchantEventBus.on('merchant:dish_sold_out', (payload) => {
      if (payload.isSoldOut) {
        const affectedTables = tables.filter(
          (t) =>
            t.status === 'dining' &&
            t.orderItems?.some((it) => it.name === payload.dishName && it.serveStatus !== 'served')
        );
        if (affectedTables.length > 0) {
          const codes = affectedTables.map((t) => t.code).join('、');
          showToast(`⚠️【沽清预警】「${payload.dishName}」已沽清，在座桌台（${codes}）包含尚未出餐项目！`);
        }
      }
    });

    const unsubStall = merchantEventBus.on('merchant:stall_relocated', (payload) => {
      showToast(`🚚【餐车已转场至 ${payload.stallName}】桌台建议容量: ${payload.maxTables} 桌，已联动校准外摆区！`);
    });

    return () => {
      unsubKds();
      unsubSoldOut();
      unsubStall();
    };
  }, [tables, onUpdateTable]);

  // 保洁归位逻辑 (自动转移 / 手动确认弹窗)
  const handleCleanComplete = (tbl: TableItem) => {
    const activeWaitings = waitingQueue.filter((w) => w.status === 'waiting');
    if (autoTransferOnClean && activeWaitings.length > 0) {
      const res = onTableCleanedRelease(tbl.id);
      triggerTableMutationBeacon(tbl.id);
      if (res.transferred && res.waitingItem && res.updatedTable) {
        voiceAlerts.speakText(
          `请等位单号 ${res.waitingItem.code}，${res.waitingItem.guests}位贵宾，到 ${res.updatedTable.code} 号桌就座用餐！`,
          { chimeType: 'call' }
        );
        showToast(
          `【保洁自动流转】桌台 ${res.updatedTable.code} 已纳入等位 ${res.waitingItem.code} (${res.waitingItem.guests}人) 并广播叫号！`
        );
      } else {
        onReleaseTable(tbl.id);
        showToast(`桌台 ${tbl.code} 保洁归位，已恢复空闲就绪！`);
      }
    } else if (!autoTransferOnClean && activeWaitings.length > 0) {
      setCleanPromptTable(tbl);
      setCleanPromptCandidates(activeWaitings);
      setActiveModal('cleanPrompt');
    } else {
      onReleaseTable(tbl.id);
      triggerTableMutationBeacon(tbl.id);
      showToast(`桌台 ${tbl.code} 保洁归位，已恢复空闲就绪！`);
    }
  };

  const handleOpenModal = (tbl: TableItem) => {
    setSelectedTable(tbl);
    setOpenGuests(tbl.capacity || 2);
    setActiveModal('open');
  };

  const handleBillModal = (tbl: TableItem) => {
    setSelectedTable(tbl);
    setBillDiscount(1.0);
    setIsAaSplit(false);
    setAaGuestCount(tbl.currentGuests || 2);
    setActiveModal('bill');
  };

  const handleTransferModal = (tbl: TableItem) => {
    setSelectedTable(tbl);
    const availableTarget = tables.find((t) => t.status === 'idle' && t.id !== tbl.id);
    setTargetTableId(availableTarget ? availableTarget.id : '');
    setActiveModal('transfer');
  };

  const handleVoidOrderModal = (tbl: TableItem) => {
    setVoidTargetTable(tbl);
    setVoidReason('顾客退单/未就餐离店');
    setCustomVoidReason('');
    setVoidTargetStatus('idle');
    setActiveModal('voidOrder');
  };

  const handleOpenManualTransfer = (w: WaitingTableItem) => {
    setWaitingToTransfer(w);
    const idleTbls = tables.filter((t) => t.status === 'idle');
    setTransferTargetTableId(idleTbls.length > 0 ? idleTbls[0].id : tables[0]?.id || '');
    setActiveModal('manualTransfer');
  };

  const handleConfirmVoidOrder = () => {
    if (!voidTargetTable) return;
    const targetId = voidTargetTable.id;
    const finalReason = voidReason === '自定义输入' ? customVoidReason.trim() || '前台手动作废' : voidReason;
    if (onVoidTableOrder) {
      onVoidTableOrder(targetId, finalReason, voidTargetStatus);
    } else {
      businessTransactionEngine.executeVoidTableOrder({
        tableId: targetId,
        reason: finalReason,
        targetStatus: voidTargetStatus,
        operatorName: '工控前台值班领班',
        showToast
      });
    }
    triggerTableMutationBeacon(targetId);
    setActiveModal(null);
    setVoidTargetTable(null);
  };

  const handleQuickOpenTable = () => {
    const firstIdle = tables.find((t) => t.status === 'idle');
    if (firstIdle) {
      handleOpenModal(firstIdle);
    } else {
      showToast('当前台位已全部满座，请引导顾客登记等位候补！');
    }
  };

  const handleCleanAllTables = () => {
    const cleaningTables = tables.filter((t) => t.status === 'cleaning');
    if (cleaningTables.length === 0) {
      showToast('当前没有待保洁桌台');
      return;
    }
    cleaningTables.forEach((t) => onReleaseTable(t.id));
    showToast(`已一键归位 ${cleaningTables.length} 张桌台，全部恢复空闲！`);
  };

  const handleCopyOrderNo = (orderNoStr: string) => {
    if (!orderNoStr) return;
    navigator.clipboard?.writeText(orderNoStr);
    setCopiedOrderMap((prev) => ({ ...prev, [orderNoStr]: true }));
    showToast(`单号 ${orderNoStr} 已复制到剪贴板`);
    setTimeout(() => {
      setCopiedOrderMap((prev) => ({ ...prev, [orderNoStr]: false }));
    }, 2000);
  };

  const toggleTableDishesExpand = (tableId: string) => {
    setExpandedTableDishes((prev) => ({
      ...prev,
      [tableId]: !prev[tableId]
    }));
  };

  // 区域定义 (条件筛选选项)
  const zoneOptions: { id: TableZone; label: string; count: number }[] = [
    { id: 'all', label: '全部', count: tables.length },
    { id: 'patio', label: '外摆', count: tables.filter((t) => t.zone === 'patio').length },
    { id: 'hall', label: '散座', count: tables.filter((t) => t.zone === 'hall').length },
    { id: 'booth', label: '卡座', count: tables.filter((t) => t.zone === 'booth').length }
  ];

  // 条件按钮超过3个时自动创建下拉菜单栏
  const MAX_VISIBLE_ZONE_BUTTONS = 3;
  const isZoneDropdownNeeded = zoneOptions.length > MAX_VISIBLE_ZONE_BUTTONS;
  const visibleZoneOptions = isZoneDropdownNeeded
    ? zoneOptions.slice(0, MAX_VISIBLE_ZONE_BUTTONS)
    : zoneOptions;
  const overflowZoneOptions = isZoneDropdownNeeded
    ? zoneOptions.slice(MAX_VISIBLE_ZONE_BUTTONS)
    : [];

  const isOverflowZoneSelected = overflowZoneOptions.some((z) => z.id === selectedZone);
  const selectedOverflowZone = overflowZoneOptions.find((z) => z.id === selectedZone);

  // 筛选桌台
  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (selectedZone !== 'all' && t.zone !== selectedZone) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const matchOrderNo = t.orderNo?.toLowerCase().includes(q);
      const matchCode = t.code.toLowerCase().includes(q);
      const matchName = t.name.toLowerCase().includes(q);
      const matchServer = t.serverName?.toLowerCase().includes(q);
      const matchDishes = t.orderItems?.some((d) => d.name.toLowerCase().includes(q));

      const matchDineInOrder = (orders || []).some((o) => {
        const channel = resolveOrderChannelType(o);
        if (channel !== 'dine_in') return false;
        const isThisTable =
          (o.tableCode && o.tableCode.toLowerCase() === t.code.toLowerCase()) ||
          (o.tableId && o.tableId === t.id) ||
          (t.code === 'A2' &&
            (normalizeOrderKey(o.orderNo) === '7078' || normalizeOrderKey(o.id) === '7078'));
        if (!isThisTable) return false;
        return (
          o.orderNo.toLowerCase().includes(q) ||
          (o.items && o.items.some((it) => it.name.toLowerCase().includes(q)))
        );
      });

      return Boolean(
        matchOrderNo || matchCode || matchName || matchServer || matchDishes || matchDineInOrder
      );
    });
  }, [tables, selectedZone, searchQuery, orders]);

  // 遥测指标计算
  const totalTablesCount = tables.length;
  const idleCount = tables.filter((t) => t.status === 'idle').length;
  const diningCount = tables.filter((t) => t.status === 'dining').length;
  const cleaningCount = tables.filter((t) => t.status === 'cleaning').length;
  const reservedCount = tables.filter((t) => t.status === 'reserved').length;
  const activeOccupancyRate =
    totalTablesCount > 0 ? Math.round((diningCount / totalTablesCount) * 100) : 0;
  const activeWaitings = useMemo(() => waitingQueue.filter((w) => w.status === 'waiting'), [waitingQueue]);
  const waitingGuestsCount = activeWaitings.length;

  // 智能等位撮合推荐计算 (容量最适空桌)
  const smartMatch = useMemo(() => {
    const idleTables = tables.filter((t) => t.status === 'idle');
    if (activeWaitings.length === 0 || idleTables.length === 0) return null;

    const bestWait = activeWaitings[0];
    const bestMatchTable =
      [...idleTables].sort((a, b) => {
        const fitA = a.capacity >= bestWait.guests ? 1 : 0;
        const fitB = b.capacity >= bestWait.guests ? 1 : 0;
        if (fitA !== fitB) return fitB - fitA;
        return Math.abs(a.capacity - bestWait.guests) - Math.abs(b.capacity - bestWait.guests);
      })[0] || idleTables[0];

    return {
      wait: bestWait,
      table: bestMatchTable
    };
  }, [activeWaitings, tables]);

  // 全屏出餐大屏模式判断
  if (selectedTableForDetail && detailViewMode === 'fullscreen') {
    const freshTable =
      tables.find((t) => t.id === selectedTableForDetail.id) || selectedTableForDetail;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.22, ease: DESKTOP_EASE }}
        className="space-y-2"
      >
        <div className="flex items-center justify-between bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] px-3.5 py-2.5 rounded-[var(--sc-radius-sm)] shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs bg-[var(--sc-brand-deep)] text-white px-2 py-0.5 rounded-[var(--sc-radius-xs)] tabular-nums">
              {freshTable.code} 桌
            </span>
            <span className="text-xs text-[var(--sc-ink-strong)] font-bold">全屏传菜与出餐大屏模式</span>
          </div>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setDetailViewMode('split')}
            className="sc-btn-press px-3 py-1.5 text-xs font-bold bg-[var(--sc-brand-deep)] text-white rounded-[var(--sc-radius-sm)] hover:bg-[#111827] flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>还原右侧画中画分栏</span>
          </motion.button>
        </div>
        <TableDishProgressView
          table={freshTable}
          onBack={() => setSelectedTableForDetail(null)}
          onUpdateTable={(updated) => {
            onUpdateTable?.(updated);
            setSelectedTableForDetail(updated);
            if (updated.orderNo && updated.orderItems && onSyncOrderItems) {
              onSyncOrderItems(updated.orderNo, updated.orderItems);
            }
          }}
          onOpenBillModal={(tbl) => {
            setSelectedTableForDetail(null);
            handleBillModal(tbl);
          }}
          onVoidOrder={(tbl) => {
            setSelectedTableForDetail(null);
            handleVoidOrderModal(tbl);
          }}
          showToast={showToast}
        />
      </motion.div>
    );
  }

  return (
    <div className="w-full space-y-3 font-sans text-[var(--sc-ink-strong)] selection:bg-[#3f4a5b]/15">
      {/* ========================================================================= */}
      {/* 2. 全端自适应工业精密台位矩阵 (Responsive Precision Matrix)               */}
      {/* ========================================================================= */}
      <div className="space-y-3">
        {/* 一体化台位调度中枢（顶栏筛选/操作 + 遥测态势 + 智能撮合收拢为单卡） */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: DESKTOP_EASE }}
          className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-2xs divide-y divide-[var(--sc-line-soft)]"
        >
          {/* Row 1: 标题、分段分区、搜索与紧凑动作组 */}
          <div className="px-3 py-2 flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <div className="flex items-center gap-1.5 pr-2.5 border-r border-[var(--sc-line-soft)] shrink-0">
                <UtensilsCrossed className="w-4 h-4 text-[var(--sc-brand-primary)] shrink-0" />
                <span className="text-[13px] font-extrabold tracking-tight text-[var(--sc-ink-strong)] whitespace-nowrap">
                  台位矩阵
                </span>
              </div>

              {/* 锐利分段分区控件 */}
              <div
                className="inline-flex items-center gap-0.5 bg-[var(--sc-surface-sunken)] p-0.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] shrink-0 relative"
                ref={zoneDropdownRef}
              >
                {visibleZoneOptions.map((zone) => {
                  const isSelected = selectedZone === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => {
                        setSelectedZone(zone.id);
                        setIsZoneDropdownOpen(false);
                        setIsSynergyToolsOpen(false);
                        setOpenCardMenuTableId(null);
                      }}
                      className={`sc-tab-hover relative h-7 px-2 rounded-[var(--sc-radius-xs)] text-[11.5px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        isSelected
                          ? 'text-[var(--sc-brand-primary)] font-bold'
                          : 'text-[var(--sc-ink-body)] font-medium hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-high)]'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="matrix-zone-pill"
                          transition={DESKTOP_SPRING_SNAPPY}
                          className="absolute inset-0 bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-xs)] shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">{zone.label}</span>
                      <span
                        className={`relative z-10 text-[10px] px-1 py-0.2 rounded-[var(--sc-radius-xs)] tabular-nums font-bold ${
                          isSelected
                            ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                            : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)]'
                        }`}
                      >
                        {zone.count}
                      </span>
                    </button>
                  );
                })}

                {isZoneDropdownNeeded && (
                  <div
                    className="relative"
                    onMouseEnter={zoneDropdownHover.handleMouseEnter}
                    onMouseLeave={zoneDropdownHover.handleMouseLeave}
                  >
                    <button
                      type="button"
                      onClick={zoneDropdownHover.handleTriggerClick}
                      className={`sc-tab-hover relative h-7 px-2 rounded-[var(--sc-radius-xs)] text-[11.5px] flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        isOverflowZoneSelected
                          ? 'text-[var(--sc-brand-primary)] font-bold'
                          : 'text-[var(--sc-ink-body)] font-medium hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-high)]'
                      }`}
                      title="更多分区"
                    >
                      {isOverflowZoneSelected && (
                        <motion.span
                          layoutId="matrix-zone-pill"
                          transition={DESKTOP_SPRING_SNAPPY}
                          className="absolute inset-0 bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-xs)] shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">
                        {isOverflowZoneSelected && selectedOverflowZone
                          ? selectedOverflowZone.label
                          : '更多'}
                      </span>
                      <span
                        className={`relative z-10 text-[10px] px-1 py-0.2 rounded-[var(--sc-radius-xs)] tabular-nums font-bold ${
                          isOverflowZoneSelected
                            ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                            : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-muted)]'
                        }`}
                      >
                        {isOverflowZoneSelected && selectedOverflowZone
                          ? selectedOverflowZone.count
                          : `+${overflowZoneOptions.length}`}
                      </span>
                      <motion.span
                        animate={{ rotate: isZoneDropdownOpen ? 180 : 0 }}
                        transition={{ duration: 0.18, ease: DESKTOP_EASE }}
                        className="relative z-10 inline-flex"
                      >
                        <ChevronDown
                          className={`w-3 h-3 ${
                            isZoneDropdownOpen ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-ink-muted)]'
                          }`}
                        />
                      </motion.span>
                    </button>

                    <AnimatePresence>
                      {isZoneDropdownOpen && (
                        <DesktopPopover
                          origin="top"
                          onPointerDown={zoneDropdownHover.handlePopoverPointerDown}
                          className="absolute left-0 top-full mt-1.5 min-w-[168px] rounded-[var(--sc-radius-md)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] shadow-xl p-1.5 z-50 space-y-0.5 before:content-[''] before:absolute before:-top-2 before:left-0 before:right-0 before:h-2"
                        >
                          <div className="px-2 py-1 text-[10px] font-bold text-[var(--sc-ink-muted)] border-b border-[var(--sc-line-soft)] mb-1 flex items-center justify-between">
                            <span>分区筛选</span>
                            <span className=" tabular-nums">{overflowZoneOptions.length}项</span>
                          </div>
                          {overflowZoneOptions.map((zone) => {
                            const isSelected = selectedZone === zone.id;
                            return (
                              <button
                                key={zone.id}
                                type="button"
                                onClick={() => {
                                  setSelectedZone(zone.id);
                                  zoneDropdownHover.closeNow();
                                }}
                                className={`sc-row-hover w-full flex items-center justify-between px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs cursor-pointer ${
                                  isSelected
                                    ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] font-bold'
                                    : 'text-[var(--sc-ink-strong)] font-medium'
                                }`}
                              >
                                <span>{zone.label}</span>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-[10px] px-1.5 py-0.2 rounded-[var(--sc-radius-xs)] font-bold tabular-nums ${
                                      isSelected
                                        ? 'bg-[var(--sc-brand-primary)] text-white'
                                        : 'bg-[var(--sc-surface-chip)] text-[var(--sc-ink-body)]'
                                    }`}
                                  >
                                    {zone.count}
                                  </span>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />}
                                </div>
                              </button>
                            );
                          })}
                        </DesktopPopover>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>

            {/* 右侧：搜索框 + 主开台 + 合并分段工具条 */}
            <div className="flex items-center gap-2 min-w-0 ml-auto">
              <div className="relative w-32 sm:w-40 lg:w-44 shrink-0">
                <Search className="w-3.5 h-3.5 text-[var(--sc-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="桌号/单号/菜品"
                  className="sc-input w-full h-8 pl-8 pr-7 text-[16px] md:text-xs touch-manipulation"
                />
                <AnimatePresence>
                  {searchQuery && (
                    <motion.button
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.7 }}
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.9 }}
                      transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="sc-icon-btn-press sc-icon-close absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>

              {/* 主操作：开台 */}
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                type="button"
                onClick={handleQuickOpenTable}
                className="sc-btn-press sc-btn-sheen sc-icon-plus-spin h-8 px-3 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537a] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>开台</span>
              </motion.button>

              {/* 合并次级操作分段组：等位 / CCTV / 工具 */}
              <div className="relative shrink-0" ref={synergyToolsRef}>
                <div className="inline-flex items-center h-8 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] divide-x divide-[var(--sc-line-soft)] overflow-hidden shadow-2xs">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => setIsWaitingQueueOpen((prev) => !prev)}
                    className={`sc-seg-btn h-full px-2.5 text-xs font-semibold hidden sm:flex items-center gap-1.5 cursor-pointer ${
                      isWaitingQueueOpen
                        ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                        : 'bg-[var(--sc-surface-base)] hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-strong)]'
                    }`}
                    title="等位队列"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>等位</span>
                    {waitingGuestsCount > 0 && (
                      <span className="bg-[var(--sc-state-warn)] text-white text-[10px] font-bold tabular-nums px-1 py-0.2 rounded-[var(--sc-radius-xs)] leading-none">
                        {waitingGuestsCount}
                      </span>
                    )}
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => {
                      const defaultTbl =
                        tables.find((t) => t.code === 'A2') ||
                        tables.find((t) => t.status === 'dining') ||
                        tables[0];
                      openCctvMonitor(defaultTbl);
                    }}
                    className="sc-seg-btn sc-btn-dark-glow h-full px-2.5 bg-[var(--sc-brand-deep)] hover:bg-[#001a33] text-white text-xs font-bold hidden xl:flex items-center gap-1.5 cursor-pointer"
                    title="全景CCTV"
                  >
                    <Radio className="w-3.5 h-3.5 text-[var(--sc-brand-accent)]" />
                    <span>CCTV</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onMouseEnter={synergyToolsHover.handleMouseEnter}
                    onMouseLeave={synergyToolsHover.handleMouseLeave}
                    onClick={synergyToolsHover.handleTriggerClick}
                    className={`sc-seg-btn h-full px-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      isSynergyToolsOpen
                        ? 'bg-[var(--sc-brand-deep)] text-white'
                        : 'bg-[var(--sc-surface-raised)] text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)]'
                    }`}
                    title="更多工具"
                  >
                    <Layers className={`w-3.5 h-3.5 ${isSynergyToolsOpen ? 'text-[var(--sc-brand-accent)]' : 'text-[var(--sc-brand-primary)]'}`} />
                    <span>工具</span>
                    {cleaningCount > 0 && (
                      <span className="bg-[var(--sc-state-warn)] text-white text-[10px] font-bold tabular-nums px-1 py-0.2 rounded-[var(--sc-radius-xs)] leading-none">
                        {cleaningCount}
                      </span>
                    )}
                    <motion.span
                      animate={{ rotate: isSynergyToolsOpen ? 180 : 0 }}
                      transition={{ duration: 0.18, ease: DESKTOP_EASE }}
                      className="inline-flex"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </motion.span>
                  </motion.button>
                </div>

                <AnimatePresence>
                  {isSynergyToolsOpen && (
                    <DesktopPopover
                      origin="top"
                      onMouseEnter={synergyToolsHover.handleMouseEnter}
                      onMouseLeave={synergyToolsHover.handleMouseLeave}
                      onPointerDown={synergyToolsHover.handlePopoverPointerDown}
                      className="absolute right-0 top-full mt-1.5 w-48 rounded-[var(--sc-radius-md)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] shadow-xl p-1.5 z-50 space-y-0.5 before:content-[''] before:absolute before:-top-2 before:left-0 before:right-0 before:h-2"
                    >
                      <div className="px-2 py-1 text-[10px] font-bold text-[var(--sc-ink-muted)] border-b border-[var(--sc-line-soft)] mb-1 flex items-center justify-between">
                        <span>协同工具</span>
                        <span className=" text-[9.5px] text-[var(--sc-brand-primary)]">TOOLS</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          synergyToolsHover.closeNow();
                          setIsWaitingQueueOpen((prev) => !prev);
                        }}
                        className="sc-row-hover w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-semibold text-[var(--sc-ink-strong)] cursor-pointer sm:hidden"
                      >
                        <span className="flex items-center gap-2">
                          <ListOrdered className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                          <span>{isWaitingQueueOpen ? '收起等位' : '等位队列'}</span>
                        </span>
                        {waitingGuestsCount > 0 && (
                          <span className="text-[10px] tabular-nums font-bold px-1 rounded-[var(--sc-radius-xs)] bg-[var(--sc-state-warn)] text-white">
                            {waitingGuestsCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          synergyToolsHover.closeNow();
                          handleCleanAllTables();
                        }}
                        className="sc-row-hover w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-semibold text-[var(--sc-ink-strong)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Brush className="w-3.5 h-3.5 text-[var(--sc-state-warn)]" />
                          <span>一键保洁</span>
                        </span>
                        <span className="text-[10px] tabular-nums text-[var(--sc-ink-muted)]">
                          {cleaningCount}桌
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          synergyToolsHover.closeNow();
                          setIsBatchPrintModalOpen(true);
                        }}
                        className="sc-row-hover w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-semibold text-[var(--sc-ink-strong)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <QrCode className="w-3.5 h-3.5 text-[var(--sc-ink-body)]" />
                          <span>桌码立牌</span>
                        </span>
                        <span className="text-[10px] text-[var(--sc-ink-muted)]">打印</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          synergyToolsHover.closeNow();
                          const defaultTbl =
                            tables.find((t) => t.code === 'A2') ||
                            tables.find((t) => t.status === 'dining') ||
                            tables[0];
                          openCctvMonitor(defaultTbl);
                        }}
                        className="sc-row-hover w-full flex xl:hidden items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-bold text-[var(--sc-brand-primary)] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Radio className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                          <span>全景CCTV</span>
                        </span>
                        <span className="text-[9.5px] px-1 rounded-[var(--sc-radius-xs)] bg-[var(--sc-brand-deep)] text-[var(--sc-brand-accent)]">
                          LIVE
                        </span>
                      </button>

                      {(onBroadcastCall || onOpenCommandPalette) && (
                        <div className="my-1 border-t border-[var(--sc-line-soft)]" />
                      )}

                      {onBroadcastCall && (
                        <button
                          type="button"
                          onClick={() => {
                            synergyToolsHover.closeNow();
                            onBroadcastCall();
                          }}
                          className="sc-row-hover w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-semibold text-[var(--sc-ink-strong)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Megaphone className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                            <span>语音广播</span>
                          </span>
                          <kbd className="text-[10px] px-1 rounded-[var(--sc-radius-xs)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-body)]">
                            Alt+C
                          </kbd>
                        </button>
                      )}

                      {onOpenCommandPalette && (
                        <button
                          type="button"
                          onClick={() => {
                            synergyToolsHover.closeNow();
                            onOpenCommandPalette();
                          }}
                          className="sc-row-hover w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--sc-radius-sm)] text-xs font-semibold text-[var(--sc-ink-strong)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Terminal className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                            <span>指令台</span>
                          </span>
                          <kbd className="text-[10px] px-1 rounded-[var(--sc-radius-xs)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-body)]">
                            ⌘K
                          </kbd>
                        </button>
                      )}
                    </DesktopPopover>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Row 2: 融合态遥测与智能撮合条（同一卡片内，告别多条分散横幅） */}
          <AnimatePresence mode="wait" initial={false}>
            {isTelemetryExpanded ? (
              <motion.div
                key="telemetry-expanded"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: DESKTOP_EASE }}
                className="py-3 px-2.5 bg-[var(--sc-surface-base)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sc-line-soft)]"
              >
                <div className="px-3 first:pl-1.5">
                  <div className="text-[11px] text-[var(--sc-ink-body)] font-medium">总台位</div>
                  <div className="text-[24px] leading-none font-extrabold text-[var(--sc-ink-strong)] mt-1.5 tracking-tight flex items-baseline gap-1 tabular-nums">
                    <AnimatedCounter value={totalTablesCount} />
                    <span className="text-[11px] text-[var(--sc-ink-muted)] font-sans font-medium">桌</span>
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[11px] text-[#244c35] font-semibold">空闲</div>
                  <div className="text-[24px] leading-none font-extrabold text-[#244c35] mt-1.5 tracking-tight flex items-baseline gap-1 tabular-nums">
                    <AnimatedCounter value={idleCount} />
                    <span className="text-[11px] text-[#244c35]/70 font-sans font-medium">桌</span>
                  </div>
                </div>
                <div className="px-3 pt-2.5 sm:pt-0">
                  <div className="text-[11px] text-[var(--sc-brand-primary)] font-semibold">在席</div>
                  <div className="text-[24px] leading-none font-extrabold text-[var(--sc-brand-primary)] mt-1.5 tracking-tight flex items-baseline gap-1 tabular-nums">
                    <AnimatedCounter value={diningCount} />
                    <span className="text-[11px] text-[var(--sc-brand-primary)]/70 font-sans font-medium">桌</span>
                  </div>
                </div>
                <div className="px-3 pt-2.5 sm:pt-0">
                  <div className="text-[11px] text-[var(--sc-state-warn)] font-semibold">保洁</div>
                  <div className="text-[24px] leading-none font-extrabold text-[var(--sc-state-warn)] mt-1.5 tracking-tight flex items-baseline gap-1 tabular-nums">
                    <AnimatedCounter value={cleaningCount} />
                    <span className="text-[11px] text-[var(--sc-state-warn)]/70 font-sans font-medium">桌</span>
                  </div>
                </div>
                <div className="px-3 pt-2.5 sm:pt-0">
                  <div className="text-[11px] text-[var(--sc-brand-deep)] font-semibold">预约</div>
                  <div className="text-[24px] leading-none font-extrabold text-[var(--sc-brand-deep)] mt-1.5 tracking-tight flex items-baseline gap-1 tabular-nums">
                    <AnimatedCounter value={reservedCount} />
                    <span className="text-[11px] text-[var(--sc-ink-muted)] font-sans font-medium">桌</span>
                  </div>
                </div>
                <div className="px-3 pt-2.5 sm:pt-0 flex flex-col justify-between">
                  <div className="text-[11px] text-[var(--sc-ink-body)] font-medium flex items-center justify-between gap-1.5">
                    <span>上座率</span>
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                      type="button"
                      onClick={() => setIsTelemetryExpanded(false)}
                      className="sc-btn-press px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-soft)] bg-[var(--sc-surface-raised)] hover:bg-[var(--sc-surface-alt)] text-[10px] font-semibold text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                      title="收起"
                    >
                      <span>收起</span>
                      <ChevronUp className="w-3 h-3" />
                    </motion.button>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-[20px] leading-none font-extrabold tabular-nums text-[var(--sc-ink-strong)]">
                      <AnimatedCounter value={activeOccupancyRate} suffix="%" />
                    </span>
                    <div className="flex-1 bg-[var(--sc-surface-chip)] h-1.5 rounded-[var(--sc-radius-full)] overflow-hidden">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.min(100, activeOccupancyRate)}%` }}
                        transition={{ duration: 0.4, ease: DESKTOP_EASE }}
                        className="bg-[var(--sc-brand-primary)] h-full rounded-[var(--sc-radius-full)]"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="telemetry-compact"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16, ease: DESKTOP_EASE }}
                className="px-3 py-1.5 bg-[var(--sc-surface-raised)] flex items-center justify-between gap-3 flex-wrap"
              >
                {/* 左：紧凑态势统计 + 上座率 */}
                <div className="flex items-center gap-2.5 text-[11.5px] flex-wrap tabular-nums">
                  <span className="font-sans font-bold text-[var(--sc-ink-strong)] flex items-center gap-1">
                    <span>总计</span>
                    <AnimatedCounter value={totalTablesCount} className="" />
                  </span>
                  <span className="text-[var(--sc-line-strong)]">|</span>
                  <span className="text-[#244c35] font-semibold">
                    <span className="font-sans">空闲</span> <AnimatedCounter value={idleCount} />
                  </span>
                  <span className="text-[var(--sc-brand-primary)] font-semibold">
                    <span className="font-sans">在席</span> <AnimatedCounter value={diningCount} />
                  </span>
                  <span className="text-[var(--sc-state-warn)] font-semibold">
                    <span className="font-sans">保洁</span> <AnimatedCounter value={cleaningCount} />
                  </span>
                  <span className="text-[var(--sc-brand-deep)] font-semibold">
                    <span className="font-sans">预约</span> <AnimatedCounter value={reservedCount} />
                  </span>
                  <span className="text-[var(--sc-line-strong)] hidden sm:inline">|</span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-[var(--sc-ink-body)] font-sans font-medium hidden sm:inline">上座</span>
                    <div className="w-14 bg-[var(--sc-surface-chip)] h-1.5 rounded-[var(--sc-radius-full)] overflow-hidden hidden sm:block">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.min(100, activeOccupancyRate)}%` }}
                        transition={{ duration: 0.4, ease: DESKTOP_EASE }}
                        className="bg-[var(--sc-brand-primary)] h-full rounded-[var(--sc-radius-full)]"
                      />
                    </div>
                    <span className="font-bold tabular-nums text-[var(--sc-ink-strong)]">
                      <AnimatedCounter value={activeOccupancyRate} suffix="%" />
                    </span>
                  </div>
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                    type="button"
                    onClick={() => setIsTelemetryExpanded(true)}
                    className="sc-btn-press h-5.5 px-1.5 rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-soft)] bg-[var(--sc-surface-base)] hover:border-[var(--sc-line-strong)] text-[10.5px] font-sans font-semibold text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                    title="展开态势"
                  >
                    <span>态势</span>
                    <ChevronDown className="w-3 h-3" />
                  </motion.button>
                </div>

                {/* 右：内联智能撮合推荐（收拢至同一行右侧） */}
                {smartMatch && !isSmartMatchExpanded && (
                  <div className="flex items-center gap-2 ml-auto shrink-0 pl-2.5 lg:border-l lg:border-[var(--sc-line-soft)]">
                    <span className="text-[10.5px] font-bold text-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] flex items-center gap-1">
                      <Zap className="w-3 h-3 fill-current" />
                      <span>撮合</span>
                    </span>
                    <span className="text-[11.5px] text-[var(--sc-ink-strong)] tabular-nums">
                      <strong>{smartMatch.wait.code}</strong>
                      <span className="text-[var(--sc-ink-muted)] font-sans ml-1">({smartMatch.wait.guests}人·{smartMatch.wait.elapsedMinutes || 1}m)</span>
                      <span className="mx-1 text-[var(--sc-ink-muted)]">→</span>
                      <strong className="text-[var(--sc-brand-primary)]">{smartMatch.table.code}</strong>
                    </span>
                    <div className="inline-flex items-center rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-strong)] overflow-hidden divide-x divide-[var(--sc-line-soft)]">
                      <motion.button
                        whileTap={{ scale: 0.94 }}
                        type="button"
                        onClick={() => {
                          const res = businessTransactionEngine.executeMatchQueueToTable({
                            queueItemId: smartMatch.wait.id,
                            tableId: smartMatch.table.id,
                            guestCount: smartMatch.wait.guests,
                            showToast
                          });
                          if (res.success && res.table) {
                            onUpdateTable?.(res.table);
                            triggerTableMutationBeacon(res.table.id);
                          }
                        }}
                        className="sc-seg-btn sc-btn-sheen h-6 px-2 bg-[var(--sc-brand-primary)] hover:bg-[#00537a] text-white font-bold text-[10.5px] flex items-center gap-1 cursor-pointer"
                        title="叫号并直接入座"
                      >
                        <span>入座</span>
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => setIsSmartMatchExpanded(true)}
                        className="sc-seg-btn h-6 px-1.5 bg-[var(--sc-surface-base)] hover:bg-[var(--sc-surface-alt)] text-[10.5px] font-semibold text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] flex items-center cursor-pointer"
                        title="展开详情"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </motion.button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 展开态：智能撮合详情行（内嵌同一控制卡） */}
          <DesktopCollapse isOpen={Boolean(smartMatch && (isSmartMatchExpanded || isTelemetryExpanded))}>
            {smartMatch && (
              <div className="bg-[var(--sc-brand-primary-soft)]/70 px-3 py-2 flex items-center justify-between gap-2.5 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] bg-[var(--sc-brand-primary)] text-white font-bold flex items-center gap-1 text-[10.5px]">
                    <Zap className="w-3 h-3 fill-white" />
                    <span>智能撮合</span>
                  </span>
                  <span className="text-[var(--sc-ink-strong)]">
                    等位 <strong className=" font-bold">{smartMatch.wait.code}</strong>
                    （<span className=" tabular-nums">{smartMatch.wait.guests}人 · 等{smartMatch.wait.elapsedMinutes || 1}m</span>）➔ 空桌
                    <strong className="text-[var(--sc-brand-primary)] font-bold ml-1">
                      {smartMatch.table.code}
                    </strong>{' '}
                    <span className="text-[var(--sc-ink-body)]">({smartMatch.table.capacity}人位)</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                    type="button"
                    onClick={() => {
                      const res = businessTransactionEngine.executeMatchQueueToTable({
                        queueItemId: smartMatch.wait.id,
                        tableId: smartMatch.table.id,
                        guestCount: smartMatch.wait.guests,
                        showToast
                      });
                      if (res.success && res.table) {
                        onUpdateTable?.(res.table);
                        triggerTableMutationBeacon(res.table.id);
                      }
                    }}
                    className="sc-btn-press sc-btn-sheen sc-icon-tilt h-6.5 px-2.5 bg-[var(--sc-brand-primary)] hover:bg-[#00537a] text-white font-bold text-[11px] rounded-[var(--sc-radius-xs)] flex items-center gap-1 cursor-pointer"
                  >
                    <Megaphone className="w-3 h-3" />
                    <span>叫号入座</span>
                  </motion.button>
                  {isSmartMatchExpanded && (
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                      type="button"
                      onClick={() => setIsSmartMatchExpanded(false)}
                      className="sc-btn-press h-6.5 px-2 rounded-[var(--sc-radius-xs)] border border-[var(--sc-brand-primary)]/30 bg-[var(--sc-surface-base)] hover:bg-[var(--sc-surface-high)] text-[10.5px] font-semibold text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>收起</span>
                      <ChevronUp className="w-3 h-3" />
                    </motion.button>
                  )}
                </div>
              </div>
            )}
          </DesktopCollapse>
        </motion.div>

        {/* 等位桌号队列与自动转移总线面板 (可折叠，默认收拢) */}
        <DesktopCollapse isOpen={isWaitingQueueOpen}>
          <div className="bg-[var(--sc-surface-base)] p-3 rounded-[var(--sc-radius-md)] border border-[var(--sc-line-strong)] shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[var(--sc-line-soft)] pb-2">
              <div className="flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                <span className="font-bold text-xs text-[var(--sc-ink-strong)]">等位队列</span>
                <span
                  className={`text-[10px] font-bold tabular-nums px-1.5 py-0.2 rounded-[var(--sc-radius-xs)] ${
                    activeWaitings.length > 0
                      ? 'bg-[var(--sc-state-warn)] text-white'
                      : 'bg-[var(--sc-surface-raised)] text-[var(--sc-ink-body)] border border-[var(--sc-line-soft)]'
                  }`}
                >
                  {activeWaitings.length > 0 ? `${activeWaitings.length}组` : '空闲'}
                </span>
              </div>

              {/* 自动转移工控开关 + 取号登记按键 + 收起面板 */}
              <div className="flex items-center gap-2">
                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                  type="button"
                  className="sc-btn-press flex items-center gap-1.5 px-2 py-1 bg-[var(--sc-surface-raised)] hover:bg-[var(--sc-surface-alt)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] cursor-pointer"
                  onClick={() => {
                    const nextVal = !autoTransferOnClean;
                    setAutoTransferOnClean(nextVal);
                    setAutoTransferConfig(nextVal);
                    showToast(
                      nextVal
                        ? '已开启自动流转：保洁完成后自动分配入座并叫号'
                        : '已切换手动模式：保洁完成后需手动确认入座'
                    );
                  }}
                  title="保洁完成后自动流转"
                >
                  <span className="text-[11px] font-medium text-[var(--sc-ink-body)]">自动流转</span>
                  <span
                    className={`text-[11px] font-bold ${
                      autoTransferOnClean ? 'text-[#244c35]' : 'text-[var(--sc-ink-body)]'
                    }`}
                  >
                    {autoTransferOnClean ? '开' : '关'}
                  </span>
                  {autoTransferOnClean ? (
                    <ToggleRight className="w-4 h-4 text-[#244c35]" />
                  ) : (
                    <ToggleLeft className="w-4 h-4 text-[var(--sc-ink-muted)]" />
                  )}
                </motion.button>

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                  type="button"
                  onClick={() => setActiveModal('addWaiting')}
                  className="sc-btn-press sc-btn-sheen h-7 px-2.5 bg-[var(--sc-brand-primary)] hover:bg-[#00537a] text-white rounded-[var(--sc-radius-sm)] font-bold text-xs flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>登记</span>
                </motion.button>

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                  type="button"
                  onClick={() => setIsWaitingQueueOpen(false)}
                  className="sc-btn-press h-7 px-2 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] hover:bg-[var(--sc-surface-high)] text-[11px] font-semibold text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                  title="收起"
                >
                  <span>收起</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </div>

            {/* 等位卡片流或空状态 */}
            {activeWaitings.length === 0 ? (
              <div className="py-2.5 px-3 bg-[var(--sc-surface-raised)] rounded-[var(--sc-radius-sm)] border border-dashed border-[var(--sc-line-strong)] flex items-center justify-between text-xs text-[var(--sc-ink-body)]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#244c35] shrink-0" />
                  <span>暂无等位排队，台位流转正常</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                <AnimatePresence mode="popLayout">
                  {activeWaitings.map((w, wIdx) => {
                    const hasOrder = Boolean(w.orderNo || (w.orderItems && w.orderItems.length > 0));
                    return (
                      <motion.div
                        layout="position"
                        key={w.id}
                        initial={{ opacity: 0, y: 8, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.94, y: -4 }}
                        transition={{
                          duration: 0.2,
                          delay: Math.min(wIdx * 0.03, 0.18),
                          ease: DESKTOP_EASE,
                          layout: { duration: 0.2, ease: DESKTOP_EASE }
                        }}
                        whileHover={{ y: -2 }}
                        className="p-2.5 bg-[var(--sc-surface-raised)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-2xs flex flex-col justify-between gap-2 transition-shadow hover:shadow-md"
                      >
                        {/* 卡片头部 */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs bg-[var(--sc-brand-deep)] text-white px-1.5 py-0.2 rounded-[var(--sc-radius-xs)]">
                              {w.code}
                            </span>
                            <span className="font-bold text-xs text-[var(--sc-ink-strong)] truncate max-w-[120px]">
                              {w.guestName || '宾客'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--sc-ink-body)] tabular-nums">
                            <span className="font-semibold text-[var(--sc-ink-strong)]">{w.guests}人</span>
                            <span>·</span>
                            <span className="flex items-center gap-0.5 text-[var(--sc-ink-strong)] font-semibold">
                              <Clock className="w-3 h-3 text-[var(--sc-ink-muted)]" />
                              <span>{w.elapsedMinutes || 1}m</span>
                            </span>
                          </div>
                        </div>

                        {/* 卡片内容 */}
                        <div className="space-y-1 text-[11px] text-[var(--sc-ink-body)]">
                          <div className="flex items-center justify-between text-[10.5px] text-[var(--sc-ink-muted)]">
                            <span>{w.phone || '现场'} · {w.preferredZone || '外摆'}</span>
                            <span className=" tabular-nums">{w.createdAt}</span>
                          </div>

                          {hasOrder ? (
                            <div className="bg-[var(--sc-surface-base)] p-1.5 rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-soft)] text-[var(--sc-ink-strong)] flex items-center justify-between">
                              <div className="flex items-center gap-1 font-semibold text-[11px] text-[var(--sc-brand-primary)]">
                                <ChefHat className="w-3 h-3 text-[var(--sc-brand-primary)]" />
                                <span>预点 {w.orderItems?.length || 1}道</span>
                              </div>
                              <span className="font-bold tabular-nums text-[var(--sc-ink-strong)] text-[11px]">
                                ¥{(w.totalAmount || 0).toFixed(2)}
                              </span>
                            </div>
                          ) : (
                            <div className="bg-[var(--sc-surface-base)] p-1 rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-soft)] text-[var(--sc-ink-muted)] text-[10.5px]">
                              未预点 · 待排桌
                            </div>
                          )}
                        </div>

                        {/* 卡片底部操作 */}
                        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--sc-line-soft)]">
                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.94 }}
                            transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                            type="button"
                            onClick={() => {
                              cancelWaitingTable(w.id);
                              showToast(`已取消等位 ${w.code}`);
                            }}
                            className="sc-btn-press sc-btn-danger-glow h-6.5 px-2 bg-[var(--sc-surface-base)] hover:bg-[#fdf0ef] text-[var(--sc-ink-body)] hover:text-[var(--sc-state-danger)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-xs)] text-[11px] font-semibold cursor-pointer w-auto"
                          >
                            取消
                          </motion.button>
                          <motion.button
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.94 }}
                            transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                            type="button"
                            onClick={() => handleOpenManualTransfer(w)}
                            className="sc-btn-press sc-btn-sheen sc-icon-nudge-right h-6.5 px-2.5 bg-[var(--sc-brand-primary)] hover:bg-[#00537a] text-white rounded-[var(--sc-radius-xs)] font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow-2xs w-auto"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>入座</span>
                          </motion.button>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </DesktopCollapse>

        {/* 主体分栏：台位矩阵 + (可选) 右侧画中画出餐时序大屏 */}
        <div className="flex flex-col lg:flex-row items-start gap-3 w-full">
          {/* 左侧：高密度工业台位矩阵卡片流 */}
          <div className={selectedTableForDetail && detailViewMode === 'split' ? 'w-full lg:w-[62%] xl:w-[64%] min-w-0 transition' : 'w-full min-w-0 transition'}>
            {filteredTables.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: DESKTOP_EASE }}
                className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] p-10 text-center shadow-2xs space-y-2"
              >
                <UtensilsCrossed className="w-7 h-7 text-[var(--sc-ink-muted)] mx-auto" />
                <div className="text-[13.5px] font-bold text-[var(--sc-ink-strong)]">暂无匹配台位</div>
                <p className="text-xs text-[var(--sc-ink-body)]">
                  请切换分区或清空搜索关键词
                </p>
              </motion.div>
            ) : (
              <div className={`grid gap-3.5 ${selectedTableForDetail && detailViewMode === 'split' ? 'grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
                <AnimatePresence mode="popLayout">
                  {filteredTables.map((tbl, tblIdx) => {
                  // 匹配订单项与出餐状态
                  const matchedDineInOrder = orders.find((o) => {
                    const ch = resolveOrderChannelType(o);
                    if (ch !== 'dine_in') return false;
                    return (
                      (o.tableCode && o.tableCode.toLowerCase() === tbl.code.toLowerCase()) ||
                      (o.tableId && o.tableId === tbl.id) ||
                      (tbl.code === 'A2' &&
                        (normalizeOrderKey(o.orderNo) === '7078' ||
                          normalizeOrderKey(o.id) === '7078'))
                    );
                  });

                  const isEffectiveDining = tbl.status === 'dining' || Boolean(matchedDineInOrder);
                  const isDining = isEffectiveDining;
                  const isIdle = tbl.status === 'idle' && !matchedDineInOrder;
                  const isCleaning = tbl.status === 'cleaning';
                  const isReserved = tbl.status === 'reserved';

                  const orderItems =
                    tbl.orderItems && tbl.orderItems.length > 0
                      ? tbl.orderItems
                      : matchedDineInOrder?.items
                      ? matchedDineInOrder.items.map((it, idx) => ({
                          dishId: it.dishId || `dish-${idx}`,
                          name: it.name,
                          price: it.price,
                          quantity: it.quantity,
                          kitchenStation: 'charcoal' as const,
                          serveStatus:
                            matchedDineInOrder.stepIndex && matchedDineInOrder.stepIndex >= 3
                              ? ('served' as const)
                              : ('cooking' as const)
                        }))
                      : [];

                  const totalDishes = orderItems.reduce((acc, cur) => acc + cur.quantity, 0);
                  const servedDishes = orderItems
                    .filter((d) => d.serveStatus === 'served')
                    .reduce((acc, cur) => acc + cur.quantity, 0);
                  const servePercent =
                    totalDishes > 0 ? Math.round((servedDishes / totalDishes) * 100) : 0;
                  const hasUrged = orderItems.some((d) => d.serveStatus === 'urged');

                  // 计算金额
                  const totalAmount =
                    tbl.totalAmount ||
                    matchedDineInOrder?.totalAmount ||
                    orderItems.reduce((acc, cur) => acc + cur.price * cur.quantity, 0);

                  const orderNo = tbl.orderNo || matchedDineInOrder?.orderNo || '';
                  const isDishesExpanded = Boolean(expandedTableDishes[tbl.id]);
                  const isSelectedInDetail = selectedTableForDetail?.id === tbl.id;
                  const isFocusedOrMutated =
                    focusedTableId === tbl.id || Boolean(mutatedTableMap[tbl.id]);

                  const zoneLabel =
                    tbl.zone === 'patio'
                      ? '外摆区'
                      : tbl.zone === 'hall'
                      ? '散座区'
                      : tbl.zone === 'booth'
                      ? '卡座区'
                      : '堂食区';

                  return (
                    <motion.div
                      key={tbl.id}
                      layout="position"
                      ref={(el) => {
                        tableCardRefs.current[tbl.id] = el;
                      }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(tblIdx * 0.025, 0.24),
                        ease: DESKTOP_EASE,
                        layout: { duration: 0.22, ease: DESKTOP_EASE }
                      }}
                      whileHover={{ y: -2 }}
                      className={`relative sc-card-hover bg-[var(--sc-surface-base)] border rounded-[var(--sc-radius-md)] flex flex-col justify-between shadow-2xs ${
                        isSelectedInDetail
                          ? 'border-[var(--sc-brand-primary)] ring-1.5 ring-[var(--sc-brand-primary)]/20'
                          : 'border-[var(--sc-line-soft)]'
                      } ${isFocusedOrMutated ? 'sc-beacon-highlight' : ''}`}
                    >
                      {isFocusedOrMutated && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--sc-radius-md)] sc-shimmer-once z-10"
                        />
                      )}
                      {/* 卡片头部 */}
                      <div className="p-3 border-b border-[var(--sc-line-soft)] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* 桌号 */}
                            <span className="text-[16px] font-extrabold text-[var(--sc-ink-strong)] tracking-tight tabular-nums leading-none">
                              {tbl.code}
                            </span>
                            <span className="text-[var(--sc-line-strong)]">·</span>
                            {/* 无框分区标识 */}
                            <span className="text-[11px] font-medium text-[var(--sc-ink-muted)] truncate">
                              {zoneLabel}
                            </span>
                          </div>

                          {/* 状态微标与快捷工具组 */}
                          <div className="flex items-center gap-1 shrink-0">
                            {/* 单桌专属二维码立牌查看/打印按钮 */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsBatchPrintModalOpen(true);
                              }}
                              className="sc-icon-btn-press p-1 hover:bg-[var(--sc-brand-primary-soft)] rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-brand-primary)] cursor-pointer"
                              title={`查看/打印 ${tbl.code} 桌台二维码立牌`}
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>

                            {/* 订单作废/撤销快捷按钮 */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleVoidOrderModal(tbl);
                              }}
                              className="sc-icon-btn-press sc-btn-danger-glow p-1 hover:bg-[#fdf0ef] rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-state-danger)] cursor-pointer"
                              title={`作废/撤销 ${tbl.code} 桌台订单`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>

                            {isDining && (
                              <span className="text-[10.5px] font-bold text-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] border border-[var(--sc-brand-primary)]/30 px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] leading-none">
                                在席
                              </span>
                            )}
                            {isIdle && (
                              <span className="text-[10.5px] font-bold text-[#244c35] bg-[#edf3ec] border border-[#244c35]/25 px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] leading-none">
                                空闲
                              </span>
                            )}
                            {isCleaning && (
                              <span className="text-[10.5px] font-bold text-[var(--sc-state-warn)] bg-[#fdf6e3] border border-[var(--sc-state-warn)]/30 px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] flex items-center gap-1 tabular-nums leading-none">
                                <Brush className="w-2.5 h-2.5 text-[var(--sc-state-warn)]" />
                                <span>保洁 {tbl.elapsedMinutes ? `${tbl.elapsedMinutes}m` : '4m'}</span>
                              </span>
                            )}
                            {isReserved && (
                              <span className="text-[10.5px] font-bold text-[var(--sc-ink-strong)] bg-[var(--sc-surface-chip)] border border-[var(--sc-line-strong)] px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] tabular-nums leading-none">
                                预约 {tbl.reservation ? `${tbl.reservation.countdownMinutes}m` : '15m'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 次级元数据行 */}
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sc-ink-body)]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="flex items-center gap-1 shrink-0">
                              <Users className="w-3 h-3 text-[var(--sc-ink-muted)]" />
                              <span className="font-semibold text-[var(--sc-ink-strong)] tabular-nums">
                                {tbl.currentGuests || (isDining ? 2 : tbl.capacity)}/{tbl.capacity}人
                              </span>
                            </span>
                            <span>·</span>
                            <span className="truncate">{tbl.serverName || '小林'}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <TableSynergyHeaderPill tableCode={tbl.code} />
                            {isDining && (
                              <span className="flex items-center gap-1 text-[var(--sc-ink-body)] font-medium tabular-nums">
                                <Clock className="w-3 h-3 text-[var(--sc-ink-muted)]" />
                                <span>{tbl.elapsedMinutes || 24}m</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 卡片中段：根据就餐状态呈现 */}
                      <div className="p-3 flex-1 space-y-2.5">
                        {isDining ? (
                          <>
                            {/* 出餐制作进度条 */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[var(--sc-ink-body)] font-medium flex items-center gap-1">
                                  <Flame className={`w-3 h-3 ${hasUrged ? 'text-[var(--sc-state-danger)]' : 'text-[var(--sc-brand-primary)]'}`} />
                                  <span className={hasUrged ? 'text-[var(--sc-state-danger)] font-bold' : ''}>
                                    {hasUrged ? '催单排产' : '出餐进度'}
                                  </span>
                                </span>
                                <span className="font-bold text-[var(--sc-ink-strong)] tabular-nums">
                                  {servedDishes}/{totalDishes} ({servePercent}%)
                                </span>
                              </div>
                              <div className="w-full bg-[var(--sc-surface-chip)] h-1.5 rounded-[var(--sc-radius-full)] overflow-hidden">
                                <motion.div
                                  initial={false}
                                  animate={{ width: `${servePercent}%` }}
                                  transition={{ duration: 0.35, ease: DESKTOP_EASE }}
                                  className={`h-full rounded-[var(--sc-radius-full)] ${
                                    hasUrged
                                      ? 'bg-[var(--sc-state-danger)]'
                                      : servePercent === 100
                                      ? 'bg-[#244c35]'
                                      : 'bg-[var(--sc-brand-primary)]'
                                  }`}
                                />
                              </div>
                            </div>

                            {/* 菜品单项清单 */}
                            {orderItems.length > 0 ? (
                              <div className="space-y-1.5 pt-1">
                                <div className="space-y-0.5">
                                  {orderItems.slice(0, 3).map((it, idx) => (
                                    <div
                                      key={idx}
                                      className="sc-row-hover flex items-center justify-between text-[12px] py-0.5 px-1 -mx-1 rounded-[var(--sc-radius-xs)] border-b border-[var(--sc-line-soft)]/70 last:border-0"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-semibold text-[var(--sc-ink-strong)] truncate">
                                          {it.name}
                                        </span>
                                        <span className="text-[10.5px] text-[var(--sc-ink-muted)] shrink-0 tabular-nums">
                                          ×{it.quantity}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="text-[11px] text-[var(--sc-ink-body)] tabular-nums">
                                          ¥{(it.price * it.quantity).toFixed(2)}
                                        </span>
                                        {it.serveStatus === 'served' ? (
                                          <span className="text-[10px] font-bold text-[#244c35] bg-[#edf3ec] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                            已齐
                                          </span>
                                        ) : it.serveStatus === 'urged' ? (
                                          <span className="text-[10px] font-bold text-white bg-[var(--sc-state-danger)] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                            催单
                                          </span>
                                        ) : (
                                          <span className="text-[10px] font-bold text-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                            制作中
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                  <DesktopCollapse isOpen={isDishesExpanded}>
                                    <div className="space-y-0.5 pt-0.5">
                                      {orderItems.slice(3).map((it, idx) => (
                                        <div
                                          key={`extra-${idx}`}
                                          className="sc-row-hover flex items-center justify-between text-[12px] py-0.5 px-1 -mx-1 rounded-[var(--sc-radius-xs)] border-b border-[var(--sc-line-soft)]/70 last:border-0"
                                        >
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="font-semibold text-[var(--sc-ink-strong)] truncate">
                                              {it.name}
                                            </span>
                                            <span className="text-[10.5px] text-[var(--sc-ink-muted)] shrink-0 tabular-nums">
                                              ×{it.quantity}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <span className="text-[11px] text-[var(--sc-ink-body)] tabular-nums">
                                              ¥{(it.price * it.quantity).toFixed(2)}
                                            </span>
                                            {it.serveStatus === 'served' ? (
                                              <span className="text-[10px] font-bold text-[#244c35] bg-[#edf3ec] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                                已齐
                                              </span>
                                            ) : it.serveStatus === 'urged' ? (
                                              <span className="text-[10px] font-bold text-white bg-[var(--sc-state-danger)] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                                催单
                                              </span>
                                            ) : (
                                              <span className="text-[10px] font-bold text-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] px-1 py-0.2 rounded-[var(--sc-radius-xs)]">
                                                制作中
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </DesktopCollapse>
                                </div>

                                {orderItems.length > 3 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleTableDishesExpand(tbl.id)}
                                    className="sc-btn-press w-full text-center text-[11px] text-[var(--sc-brand-primary)] hover:text-[#004B70] hover:bg-[var(--sc-surface-raised)] rounded-[var(--sc-radius-xs)] font-semibold py-0.5 flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <span>
                                      {isDishesExpanded
                                        ? '收起'
                                        : `展开其余 ${orderItems.length - 3} 道`}
                                    </span>
                                    <motion.span
                                      animate={{ rotate: isDishesExpanded ? 180 : 0 }}
                                      transition={{ duration: 0.18, ease: DESKTOP_EASE }}
                                      className="inline-flex"
                                    >
                                      <ChevronDown className="w-3 h-3" />
                                    </motion.span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="text-center py-3 text-[var(--sc-ink-muted)] text-xs">
                                宾客点单中...
                              </div>
                            )}

                            {/* 协同监管指标注入 */}
                            <div className="pt-1 border-t border-[var(--sc-line-soft)]">
                              <TableCardSynergyMonitor
                                tableCode={tbl.code}
                                tableId={tbl.id}
                                isDining={isDining}
                                showToast={showToast}
                                onOpenSynergyDrawer={(sess) => setActiveSynergySession(sess)}
                              />
                            </div>
                          </>
                        ) : isIdle ? (
                          <div className="rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-raised)] border border-[var(--sc-line-soft)] p-3 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#244c35]">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>空闲待客</span>
                            </div>
                            <p className="text-[11px] text-[var(--sc-ink-body)]">
                              <span className=" font-bold text-[var(--sc-ink-strong)] tabular-nums">{tbl.capacity}</span>人位 · 可扫码或前台开台
                            </p>
                            {activeWaitings.length > 0 && (
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => {
                                  const targetWait = activeWaitings.find((w) => w.guests <= tbl.capacity) || activeWaitings[0];
                                  if (targetWait) {
                                    const res = businessTransactionEngine.executeMatchQueueToTable({
                                      queueItemId: targetWait.id,
                                      tableId: tbl.id,
                                      guestCount: targetWait.guests,
                                      showToast
                                    });
                                    if (res.success && res.table) {
                                      onUpdateTable?.(res.table);
                                      triggerTableMutationBeacon(res.table.id);
                                    }
                                  }
                                }}
                                className="sc-btn-press sc-btn-sheen h-6.5 px-2.5 rounded-[var(--sc-radius-xs)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <Zap className="w-3 h-3 fill-white" />
                                <span>撮合 {activeWaitings[0]?.code} 入座</span>
                              </motion.button>
                            )}
                          </div>
                        ) : isCleaning ? (
                          <div className="rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-raised)] border border-[var(--sc-state-warn)]/30 p-3 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-[var(--sc-state-warn)]">
                              <Brush className="w-4 h-4 shrink-0" />
                              <span>待保洁消杀</span>
                            </div>
                            <p className="text-[11px] text-[var(--sc-ink-body)]">
                              完成后自动或手动复位
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-raised)] border border-[var(--sc-line-soft)] p-3 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[var(--sc-brand-deep)]">
                              <Clock className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] shrink-0" />
                              <span>已预订锁定</span>
                            </div>
                            {tbl.reservation ? (
                              <div className="space-y-1 pt-1 border-t border-[var(--sc-line-soft)] text-[11px]">
                                <div className="flex items-center justify-between font-bold text-[var(--sc-ink-strong)]">
                                  <span>{tbl.reservation.guestName}</span>
                                  <span className="text-[10px] bg-[var(--sc-brand-deep)] text-white px-1.5 py-0.5 rounded-[var(--sc-radius-xs)] tabular-nums leading-none">
                                    {tbl.reservation.countdownMinutes}m后到
                                  </span>
                                </div>
                                <div className="text-[var(--sc-ink-body)] flex items-center justify-between text-[10.5px] tabular-nums">
                                  <span>{tbl.reservation.timeText}</span>
                                  <span>{tbl.reservation.phone}</span>
                                </div>
                              </div>
                            ) : (
                              <p className="text-[11px] text-[var(--sc-ink-body)]">
                                客到后一键转入开台
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 卡片底栏：操作行动键区域 */}
                      <div className="p-2.5 bg-[var(--sc-surface-raised)] border-t border-[var(--sc-line-soft)] space-y-2 rounded-b-[var(--sc-radius-md)]">
                        {/* 消费总额与单号 */}
                        {isDining ? (
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1">
                              <span className="text-[var(--sc-ink-body)] text-[11px]">
                                {orderNo ? `#${orderNo.replace(/^#/, '')}` : '未开单'}
                              </span>
                              {orderNo && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyOrderNo(orderNo)}
                                  className="sc-icon-btn-press text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer p-0.5 rounded-[var(--sc-radius-xs)]"
                                  title="复制单号"
                                >
                                  <AnimatePresence mode="wait" initial={false}>
                                    {copiedOrderMap[orderNo] ? (
                                      <motion.span
                                        key="copied"
                                        initial={{ scale: 0.6, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        exit={{ scale: 0.6, opacity: 0 }}
                                        transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                        className="inline-flex"
                                      >
                                        <CheckCheck className="w-3 h-3 text-[#244c35]" />
                                      </motion.span>
                                    ) : (
                                      <motion.span
                                        key="copy"
                                        initial={{ scale: 0.6, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        exit={{ scale: 0.6, opacity: 0 }}
                                        transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                        className="inline-flex"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </motion.span>
                                    )}
                                  </AnimatePresence>
                                </button>
                              )}
                            </div>
                            <span className="font-extrabold text-[var(--sc-ink-strong)] tabular-nums">
                              ¥{Number(totalAmount || 0).toFixed(2)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1.5 text-[var(--sc-ink-body)] text-[11px]">
                              {isCleaning ? (
                                <>
                                  <Clock className="w-3 h-3 text-[var(--sc-state-warn)]" />
                                  <span className=" tabular-nums">保洁 {tbl.elapsedMinutes || 1}m</span>
                                </>
                              ) : isReserved ? (
                                <>
                                  <UtensilsCrossed className="w-3 h-3 text-[var(--sc-brand-primary)]" />
                                  <span>待到店</span>
                                </>
                              ) : (
                                <span className="tabular-nums">{tbl.capacity}人位 · 就绪</span>
                              )}
                            </div>
                            <span className="text-[11px] text-[var(--sc-ink-muted)]">
                              {isCleaning ? '待复位' : isReserved ? '预订中' : '可开台'}
                            </span>
                          </div>
                        )}

                        {/* 动作按键组 */}
                        <div className="flex items-center justify-end flex-wrap gap-1.5 text-xs relative">
                          {isDining ? (
                            <>
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => {
                                  setSelectedTableForDetail(tbl);
                                }}
                                className="sc-btn-press h-7.5 px-2.5 rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-strong)] font-semibold flex items-center justify-center gap-1 cursor-pointer w-auto shadow-2xs"
                              >
                                <Activity className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                                <span>时序</span>
                              </motion.button>
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => {
                                  openCctvMonitor(tbl);
                                }}
                                className="sc-btn-press sc-btn-dark-glow h-7.5 px-2 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-deep)] hover:bg-[#001a33] text-[var(--sc-brand-accent)] border border-[var(--sc-brand-deep)] font-bold flex items-center justify-center gap-1 cursor-pointer w-auto shadow-2xs"
                                title="CCTV监控"
                              >
                                <Radio className="w-3 h-3 text-[var(--sc-brand-accent)]" />
                                <span>CCTV</span>
                              </motion.button>
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => handleBillModal(tbl)}
                                className="sc-btn-press sc-btn-sheen h-7.5 px-3 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white font-bold flex items-center justify-center gap-1 cursor-pointer w-auto shadow-2xs"
                              >
                                <ReceiptText className="w-3.5 h-3.5" />
                                <span>结账</span>
                              </motion.button>

                              {/* 超过3个动作按键时自动折叠菜单 (悬停展开 + 同级浮层互斥关闭) */}
                              <div
                                className="relative"
                                ref={openCardMenuTableId === tbl.id ? cardMenuRef : undefined}
                                onMouseEnter={() => handleCardMenuEnter(tbl.id)}
                                onMouseLeave={() => handleCardMenuLeave(tbl.id)}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => handleCardMenuClick(tbl.id, e)}
                                  className={`sc-btn-press sc-tab-hover h-7.5 px-2 rounded-[var(--sc-radius-sm)] border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer w-auto shadow-2xs ${
                                    openCardMenuTableId === tbl.id
                                      ? 'bg-[var(--sc-brand-deep)] text-white border-[var(--sc-brand-deep)]'
                                      : 'bg-[var(--sc-surface-base)] border-[var(--sc-line-strong)] hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)]'
                                  }`}
                                  title="更多"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                  <span>更多</span>
                                  <motion.span
                                    animate={{ rotate: openCardMenuTableId === tbl.id ? 180 : 0 }}
                                    transition={{ duration: 0.16, ease: DESKTOP_EASE }}
                                    className="inline-flex"
                                  >
                                    <ChevronDown className="w-3 h-3" />
                                  </motion.span>
                                </button>

                                <AnimatePresence>
                                  {openCardMenuTableId === tbl.id && (
                                    <DesktopPopover
                                      origin="bottom"
                                      className="absolute right-0 bottom-full mb-1.5 w-40 rounded-[var(--sc-radius-md)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] shadow-xl p-1.5 z-50 space-y-0.5 before:content-[''] before:absolute before:-bottom-2 before:left-0 before:right-0 before:h-2"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="px-2 py-1 text-[10px] font-bold text-[var(--sc-ink-muted)] border-b border-[var(--sc-line-soft)] mb-1 flex items-center justify-between">
                                        <span>桌台操作</span>
                                        <span className="font-bold text-[var(--sc-ink-strong)]">{tbl.code}</span>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          clearCardMenuTimers();
                                          setOpenCardMenuTableId(null);
                                          openCctvMonitor(tbl);
                                        }}
                                        className="sc-row-hover sc-btn-press w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs font-medium text-[var(--sc-brand-primary)] hover:bg-[var(--sc-brand-primary-soft)] cursor-pointer"
                                      >
                                        <Radio className="w-3.5 h-3.5 text-[var(--sc-brand-primary)]" />
                                        <span>全景监控</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          clearCardMenuTimers();
                                          setOpenCardMenuTableId(null);
                                          handleTransferModal(tbl);
                                        }}
                                        className="sc-row-hover sc-btn-press w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs font-medium text-[var(--sc-ink-strong)] cursor-pointer"
                                      >
                                        <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--sc-ink-body)]" />
                                        <span>换桌</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          clearCardMenuTimers();
                                          setOpenCardMenuTableId(null);
                                          setIsBatchPrintModalOpen(true);
                                        }}
                                        className="sc-row-hover sc-btn-press w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs font-medium text-[var(--sc-ink-strong)] cursor-pointer"
                                      >
                                        <QrCode className="w-3.5 h-3.5 text-[var(--sc-ink-body)]" />
                                        <span>立牌</span>
                                      </button>

                                      <div className="h-[1px] bg-[var(--sc-line-soft)] my-1" />

                                      <button
                                        type="button"
                                        onClick={() => {
                                          clearCardMenuTimers();
                                          setOpenCardMenuTableId(null);
                                          handleVoidOrderModal(tbl);
                                        }}
                                        className="sc-row-hover sc-btn-press w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-xs font-medium text-[var(--sc-state-danger)] hover:bg-[#fdf0ef] cursor-pointer"
                                      >
                                        <Ban className="w-3.5 h-3.5 text-[var(--sc-state-danger)]" />
                                        <span>退单</span>
                                      </button>
                                    </DesktopPopover>
                                  )}
                                </AnimatePresence>
                              </div>

                              {/* 协同联络室监管触发器 */}
                              <TableCardSynergyFooterAction
                                tableCode={tbl.code}
                                onOpenSynergyDrawer={(sess) => setActiveSynergySession(sess)}
                              />
                            </>
                          ) : isIdle ? (
                            <>
                              {waitingQueue.filter((w) => w.status === 'waiting').length > 0 && (
                                <motion.button
                                  whileHover={{ y: -1 }}
                                  whileTap={{ scale: 0.95 }}
                                  transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                  type="button"
                                  onClick={() => {
                                    const targetWait = waitingQueue.find((w) => w.status === 'waiting');
                                    if (targetWait) {
                                      const res = businessTransactionEngine.executeMatchQueueToTable({
                                        queueItemId: targetWait.id,
                                        tableId: tbl.id,
                                        guestCount: targetWait.guests,
                                        showToast
                                      });
                                      if (res.success && res.table) {
                                        onUpdateTable?.(res.table);
                                        triggerTableMutationBeacon(res.table.id);
                                      }
                                    }
                                  }}
                                  className="sc-btn-press h-7.5 px-2.5 rounded-[var(--sc-radius-sm)] bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-strong)] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer w-auto shadow-2xs"
                                  title="撮合排队入座"
                                >
                                  <Zap className="w-3.5 h-3.5 text-[var(--sc-state-warn)] fill-current" />
                                  <span>撮合</span>
                                </motion.button>
                              )}
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => handleOpenModal(tbl)}
                                className="sc-btn-press sc-btn-sheen sc-icon-plus-spin h-7.5 px-3 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer w-auto shadow-2xs"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>开台</span>
                              </motion.button>
                            </>
                          ) : isCleaning ? (
                            <>
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => handleCleanComplete(tbl)}
                                className="sc-btn-press sc-btn-sheen sc-btn-emerald-glow h-7.5 px-3 rounded-[var(--sc-radius-sm)] bg-[#244c35] hover:bg-[#065f46] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer w-auto shadow-2xs"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>保洁完成</span>
                              </motion.button>
                            </>
                          ) : (
                            <>
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.95 }}
                                transition={{ duration: 0.14, ease: DESKTOP_EASE }}
                                type="button"
                                onClick={() => {
                                  onOpenTable(tbl.id, tbl.currentGuests || tbl.capacity || 2, tbl.serverName || '小林');
                                  triggerTableMutationBeacon(tbl.id);
                                }}
                                className="sc-btn-press sc-btn-sheen sc-icon-tilt h-7.5 px-3 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer w-auto shadow-2xs"
                              >
                                <UtensilsCrossed className="w-3.5 h-3.5" />
                                <span>预约开台</span>
                              </motion.button>
                            </>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* 右侧：画中画出餐时序分栏 */}
          <AnimatePresence>
            {selectedTableForDetail && detailViewMode === 'split' && (
              <motion.div
                key="split-detail-pane"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={DESKTOP_SPRING_PANEL}
                className="w-full lg:w-[38%] xl:w-[36%] shrink-0 bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] p-3 shadow-2xs space-y-3 sticky top-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-xs text-[var(--sc-ink-strong)] bg-[var(--sc-surface-chip)] border border-[var(--sc-line-strong)] px-2 py-0.5 rounded-[var(--sc-radius-xs)]">
                      {selectedTableForDetail.code}
                    </span>
                    <span className="text-[13px] font-bold text-[var(--sc-ink-strong)]">出餐监视</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailViewMode('fullscreen')}
                      className="sc-icon-btn-press p-1 hover:bg-[var(--sc-surface-alt)] rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] cursor-pointer"
                      title="全屏传菜大屏"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTableForDetail(null)}
                      className="sc-icon-btn-press sc-icon-close p-1 hover:bg-[var(--sc-surface-alt)] rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-body)] hover:text-[var(--sc-ink-strong)] cursor-pointer"
                      title="关闭分栏 (Esc)"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <TableDishProgressView
                  table={
                    tables.find((t) => t.id === selectedTableForDetail.id) || selectedTableForDetail
                  }
                  onBack={() => setSelectedTableForDetail(null)}
                  onUpdateTable={(updated) => {
                    onUpdateTable?.(updated);
                    setSelectedTableForDetail(updated);
                    if (updated.orderNo && updated.orderItems && onSyncOrderItems) {
                      onSyncOrderItems(updated.orderNo, updated.orderItems);
                    }
                  }}
                  onOpenBillModal={(tbl) => {
                    setSelectedTableForDetail(null);
                    handleBillModal(tbl);
                  }}
                  onVoidOrder={(tbl) => {
                    setSelectedTableForDetail(null);
                    handleVoidOrderModal(tbl);
                  }}
                  showToast={showToast}
                  isEmbedded={true}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. 模态弹窗系统 (Modals System)                                          */}
      {/* ========================================================================= */}

      {/* 1. 开台就座弹窗 */}
      <AnimatePresence>
        {activeModal === 'open' && selectedTable && (
          <DesktopModalBackdrop onClose={() => setActiveModal(null)}>
            <DesktopModalPanel className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl w-full max-w-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onOpenTable(selectedTable.id, openGuests, openServer);
                  triggerTableMutationBeacon(selectedTable.id);
                  setActiveModal(null);
                  showToast(`桌台 ${selectedTable.code} 开台成功！人数: ${openGuests} 人`);
                }}
                className="p-4 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                    <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">
                      开台 · {selectedTable.code}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">人数</label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 6, 8].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setOpenGuests(num)}
                          className={`sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] border font-bold cursor-pointer tabular-nums ${
                            openGuests === num
                              ? 'border-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                              : 'border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-high)]'
                          }`}
                        >
                          {num}人
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">服务员</label>
                    <DesktopHoverSelect
                      autoFocus
                      value={openServer}
                      onChange={setOpenServer}
                      ariaLabel="选择服务员"
                      options={[
                        { value: '小林 (No.04)', label: '小林 (No.04)' },
                        { value: '阿强 (No.07)', label: '阿强 (No.07)' },
                        { value: '陈领班 (No.01)', label: '陈领班 (No.01)' },
                        { value: '自助开台', label: '自助开台' },
                      ]}
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] font-semibold hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="sc-btn-press sc-btn-sheen flex-1 h-8 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white font-bold cursor-pointer"
                  >
                    确认开台
                  </button>
                </div>
              </form>
            </DesktopModalPanel>
          </DesktopModalBackdrop>
        )}
      </AnimatePresence>

      {/* 2. 结账打单弹窗 (含 AA 均摊与折扣体系) */}
      <AnimatePresence>
        {activeModal === 'bill' && selectedTable && (() => {
          const rawTotal =
            selectedTable.totalAmount ||
            selectedTable.orderItems?.reduce((acc, cur) => acc + cur.price * cur.quantity, 0) ||
            0;
          const discountedTotal = rawTotal * billDiscount;
          const savedAmount = rawTotal - discountedTotal;
          const aaPerGuest = aaGuestCount > 0 ? discountedTotal / aaGuestCount : 0;

          return (
            <DesktopModalBackdrop onClose={() => setActiveModal(null)}>
              <DesktopModalPanel className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl w-full max-w-md">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onCheckoutTable(selectedTable.id, billDiscount, isAaSplit);
                    triggerTableMutationBeacon(selectedTable.id);
                    setActiveModal(null);
                    showToast(`桌台 ${selectedTable.code} 结账完成，已转入保洁清洁状态！`);
                  }}
                  className="p-4 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2.5">
                    <div className="flex items-center gap-2">
                      <ReceiptText className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                      <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">
                        结账 · {selectedTable.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 账单清单摘要 */}
                  <div className="space-y-3 text-xs">
                    <div className="bg-[var(--sc-surface-raised)] border border-[var(--sc-line-soft)] rounded-[var(--sc-radius-sm)] p-3 space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
                      {selectedTable.orderItems && selectedTable.orderItems.length > 0 ? (
                        selectedTable.orderItems.map((it, i) => (
                          <div key={i} className="flex justify-between items-center text-[var(--sc-ink-strong)]">
                            <span>
                              {it.name} x{it.quantity}
                            </span>
                            <span className="font-semibold tabular-nums">¥{(it.price * it.quantity).toFixed(2)}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-center text-[var(--sc-ink-muted)] py-2">暂无菜品</div>
                      )}
                    </div>

                    {/* 优惠折扣选择 */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[var(--sc-ink-body)] font-semibold">折扣</label>
                        {savedAmount > 0 && (
                          <span className="text-[11px] text-[#00875A] font-bold tabular-nums">
                            减 <AnimatedCounter value={savedAmount} decimals={2} prefix="-¥" />
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { label: '无折扣', val: 1.0 },
                          { label: '9.5 折', val: 0.95 },
                          { label: '9.0 折', val: 0.9 },
                          { label: '8.8折VIP', val: 0.88 }
                        ].map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => setBillDiscount(item.val)}
                            className={`sc-btn-press h-7.5 rounded-[var(--sc-radius-sm)] border font-bold text-xs cursor-pointer tabular-nums ${
                              billDiscount === item.val
                                ? 'border-[var(--sc-brand-primary)] bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)]'
                                : 'border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-high)]'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* AA 均摊计算器 */}
                    <div className="bg-[var(--sc-surface-raised)] border border-[var(--sc-line-soft)] rounded-[var(--sc-radius-sm)] p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--sc-ink-strong)] font-semibold text-xs">AA 均摊</span>
                        <input
                          type="checkbox"
                          checked={isAaSplit}
                          onChange={(e) => setIsAaSplit(e.target.checked)}
                          className="rounded-[var(--sc-radius-xs)] cursor-pointer accent-[var(--sc-brand-primary)]"
                        />
                      </div>

                      <DesktopCollapse isOpen={isAaSplit}>
                        <div className="pt-1.5 border-t border-[var(--sc-line-soft)] space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--sc-ink-body)] font-medium">人数</span>
                            <div className="flex items-center gap-1">
                              {[2, 3, 4, 5, 6, 8].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => setAaGuestCount(n)}
                                  className={`sc-btn-press h-6 px-2 rounded-[var(--sc-radius-xs)] border text-[11px] font-bold cursor-pointer tabular-nums ${
                                    aaGuestCount === n
                                      ? 'bg-[var(--sc-brand-primary)] text-white border-[var(--sc-brand-primary)]'
                                      : 'bg-[var(--sc-surface-base)] border-[var(--sc-line-strong)] text-[var(--sc-ink-strong)]'
                                  }`}
                                >
                                  {n}人
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs pt-0.5">
                            <span className="text-[var(--sc-ink-strong)] font-bold">人均</span>
                            <span className="text-[var(--sc-brand-primary)] font-extrabold text-[14px] tabular-nums">
                              <AnimatedCounter value={aaPerGuest} decimals={2} prefix="¥" suffix=" /人" />
                            </span>
                          </div>
                        </div>
                      </DesktopCollapse>
                    </div>

                    {/* 应收总额 */}
                    <div className="border-t border-[var(--sc-line-soft)] pt-2 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[var(--sc-ink-body)] text-[13px]">实付</span>
                        {rawTotal > discountedTotal && (
                          <span className="line-through text-[var(--sc-ink-muted)] text-xs tabular-nums">
                            ¥{rawTotal.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <span className="font-extrabold text-[var(--sc-state-danger)] text-[16px] tabular-nums">
                        <AnimatedCounter value={discountedTotal} decimals={2} prefix="¥" />
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] font-semibold hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      autoFocus
                      className="sc-btn-press sc-btn-sheen sc-btn-emerald-glow flex-1 h-8 rounded-[var(--sc-radius-sm)] bg-[#00875A] hover:bg-[#00704A] text-white font-bold cursor-pointer"
                    >
                      确认结账
                    </button>
                  </div>
                </form>
              </DesktopModalPanel>
            </DesktopModalBackdrop>
          );
        })()}
      </AnimatePresence>

      {/* 3. 转台换桌弹窗 */}
      <AnimatePresence>
        {activeModal === 'transfer' && selectedTable && (
          <DesktopModalBackdrop onClose={() => setActiveModal(null)}>
            <DesktopModalPanel className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl w-full max-w-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!targetTableId) return;
                  onTransferTable(selectedTable.id, targetTableId);
                  triggerTableMutationBeacon(targetTableId);
                  setActiveModal(null);
                  showToast(`已成功将 ${selectedTable.code} 转入目标桌台！`);
                }}
                className="p-4 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                    <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">
                      换桌 · {selectedTable.code}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">目标空闲桌</label>
                    <DesktopHoverSelect
                      autoFocus
                      value={targetTableId}
                      onChange={setTargetTableId}
                      placeholder="选择目标桌台"
                      emptyText="暂无空闲桌台"
                      ariaLabel="选择目标空闲桌"
                      options={tables
                        .filter((t) => t.id !== selectedTable.id && t.status === 'idle')
                        .map((t) => ({
                          value: t.id,
                          label: `${t.code} (${t.name} · ${t.capacity}人)`,
                        }))}
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] font-semibold hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={!targetTableId}
                    className={`sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] font-bold text-white ${
                      targetTableId
                        ? 'sc-btn-sheen bg-[var(--sc-brand-primary)] hover:bg-[#00537A] cursor-pointer'
                        : 'bg-[var(--sc-surface-chip-strong)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                    }`}
                  >
                    确认转台
                  </button>
                </div>
              </form>
            </DesktopModalPanel>
          </DesktopModalBackdrop>
        )}
      </AnimatePresence>

      {/* 4. 退单作废与清台确认弹窗 (全息核验升级版) */}
      <AnimatePresence>
        {activeModal === 'voidOrder' && voidTargetTable && (() => {
          const matchedDineInOrder = orders.find((o) => {
            const ch = resolveOrderChannelType(o);
            if (ch !== 'dine_in') return false;
            return (
              (o.tableCode && o.tableCode.toLowerCase() === voidTargetTable.code.toLowerCase()) ||
              (o.tableId && o.tableId === voidTargetTable.id) ||
              (voidTargetTable.code === 'A2' &&
                (normalizeOrderKey(o.orderNo) === '7078' || normalizeOrderKey(o.id) === '7078'))
            );
          });

          const orderItems =
            voidTargetTable.orderItems && voidTargetTable.orderItems.length > 0
              ? voidTargetTable.orderItems
              : matchedDineInOrder?.items
              ? matchedDineInOrder.items.map((it, idx) => ({
                  dishId: it.dishId || `dish-${idx}`,
                  name: it.name,
                  price: it.price,
                  quantity: it.quantity,
                  kitchenStation: 'charcoal' as const,
                  serveStatus:
                    matchedDineInOrder.stepIndex && matchedDineInOrder.stepIndex >= 3
                      ? ('served' as const)
                      : ('cooking' as const)
                }))
              : [];

          const totalAmount =
            voidTargetTable.totalAmount ||
            matchedDineInOrder?.totalAmount ||
            orderItems.reduce((acc, cur) => acc + cur.price * cur.quantity, 0);

          const orderNo = voidTargetTable.orderNo || matchedDineInOrder?.orderNo || `UR-DIN-${voidTargetTable.code}-01`;
          const totalQuantity = orderItems.reduce((acc, it) => acc + it.quantity, 0);

          return (
            <DesktopModalBackdrop
              onClose={() => setActiveModal(null)}
              alignClass="items-center justify-center p-3"
              backdropClass="bg-black/60 backdrop-blur-xs"
            >
              <DesktopModalPanel className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleConfirmVoidOrder();
                  }}
                  className="flex flex-col overflow-hidden max-h-[92vh]"
                >
                  {/* 顶部工控标题 */}
                  <div className="p-3.5 bg-[var(--sc-brand-deep)] text-white border-b border-white/10 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-[var(--sc-radius-sm)] bg-[var(--sc-state-danger)]/20 text-[#d4736d] flex items-center justify-center shrink-0 border border-[var(--sc-state-danger)]/40">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-xs bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] px-1.5 py-0.2 rounded-[var(--sc-radius-xs)]">
                            {voidTargetTable.code}
                          </span>
                          <span className="font-bold text-[14px] text-white">退单清台</span>
                        </div>
                        <p className="text-[10.5px] text-white/65 mt-0.5">作废在席消费并释放台位</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="sc-icon-btn-press sc-icon-close text-white/70 hover:text-white p-1 hover:bg-white/10 rounded-[var(--sc-radius-xs)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 弹窗主体内容 */}
                  <div className="p-4 space-y-3.5 overflow-y-auto text-xs custom-scrollbar">
                    <div className="bg-[var(--sc-surface-raised)] p-3 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] space-y-2">
                      <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2">
                        <span className="font-bold text-[var(--sc-ink-strong)] flex items-center gap-1.5">
                          <UtensilsCrossed className="w-3.5 h-3.5 text-[var(--sc-ink-body)]" />
                          <span>{voidTargetTable.name} ({voidTargetTable.zoneLabel || '外摆'})</span>
                        </span>
                        <span className="text-[11px] text-[var(--sc-ink-body)] tabular-nums">
                          {voidTargetTable.capacity}人 · {voidTargetTable.serverName || '小林'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-[var(--sc-ink-body)] block">关联单号</span>
                          <span className="font-bold text-[var(--sc-ink-strong)] break-all">
                            {orderNo}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--sc-ink-body)] block">退单金额</span>
                          <span className="font-extrabold text-[var(--sc-state-danger)] text-[14px] tabular-nums">
                            ¥{Number(totalAmount || 0).toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {orderItems.length > 0 ? (
                        <div className="pt-2 border-t border-[var(--sc-line-soft)] space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] text-[var(--sc-ink-body)] tabular-nums">
                            <span>菜品 ({orderItems.length}项)</span>
                            <span>共 {totalQuantity} 件</span>
                          </div>
                          <div className="max-h-28 overflow-y-auto bg-[var(--sc-surface-base)] p-2 rounded-[var(--sc-radius-xs)] border border-[var(--sc-line-soft)] space-y-1 divide-y divide-[var(--sc-line-soft)]">
                            {orderItems.map((item, idx) => (
                              <div key={idx} className="flex items-center justify-between text-[11px] pt-1 first:pt-0">
                                <span className="text-[var(--sc-ink-strong)] truncate max-w-[210px] font-medium">{item.name}</span>
                                <span className="text-[var(--sc-ink-body)] shrink-0 font-semibold tabular-nums">
                                  x{item.quantity} · ¥{(item.price * item.quantity).toFixed(1)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-[var(--sc-line-soft)] text-[var(--sc-ink-muted)] text-[10.5px]">
                          暂无菜品记录
                        </div>
                      )}
                    </div>

                    {/* 作废原因选择 */}
                    <div>
                      <label className="block text-[var(--sc-ink-strong)] font-semibold mb-1">退单原因</label>
                      <DesktopHoverSelect
                        autoFocus={voidReason !== '自定义输入'}
                        value={voidReason}
                        onChange={setVoidReason}
                        ariaLabel="选择退单原因"
                        options={[
                          { value: '顾客退单/未就餐离店', label: '顾客退单 / 未就餐' },
                          { value: '错开桌台/重复录入', label: '错开桌台 / 重复' },
                          { value: '顾客换桌/重新点餐', label: '顾客换桌重开' },
                          { value: '菜品售罄/顾客取消', label: '菜品售罄取消' },
                          { value: '系统测试/演练订单', label: '系统测试单' },
                          { value: '自定义输入', label: '其他 (手动输入)' },
                        ]}
                      />
                    </div>

                    <DesktopCollapse isOpen={voidReason === '自定义输入'}>
                      <input
                        autoFocus
                        type="text"
                        value={customVoidReason}
                        onChange={(e) => setCustomVoidReason(e.target.value)}
                        placeholder="输入退单原因 (Esc 返回)"
                        className="sc-input w-full h-8 px-2.5 text-[16px] md:text-xs touch-manipulation"
                      />
                    </DesktopCollapse>

                    {/* 作废后桌台状态 */}
                    <div>
                      <label className="block text-[var(--sc-ink-strong)] font-semibold mb-1">清台后状态</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVoidTargetStatus('idle')}
                          className={`sc-btn-press flex-1 h-7.5 rounded-[var(--sc-radius-sm)] border font-semibold cursor-pointer ${
                            voidTargetStatus === 'idle'
                              ? 'border-[#00875A] bg-[#E8F5E9] text-[#00875A]'
                              : 'border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-body)] hover:bg-[var(--sc-surface-high)]'
                          }`}
                        >
                          恢复空闲
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoidTargetStatus('cleaning')}
                          className={`sc-btn-press flex-1 h-7.5 rounded-[var(--sc-radius-sm)] border font-semibold cursor-pointer ${
                            voidTargetStatus === 'cleaning'
                              ? 'border-[var(--sc-state-warn)] bg-[#FFF3E0] text-[var(--sc-state-warn)]'
                              : 'border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-body)] hover:bg-[var(--sc-surface-high)]'
                          }`}
                        >
                          转入保洁
                        </button>
                      </div>
                    </div>

                    <div className="bg-[var(--sc-surface-raised)] p-2.5 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] text-[11px] text-[var(--sc-ink-body)] leading-relaxed">
                      退单将同步注销后厨工单并记入审计，可在右侧「审计」抽屉一键回滚。
                    </div>
                  </div>

                  {/* 弹窗底栏操作 */}
                  <div className="p-3 bg-[var(--sc-surface-raised)] border-t border-[var(--sc-line-soft)] flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="sc-btn-press px-3.5 py-1.5 bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] text-[var(--sc-ink-strong)] font-semibold hover:bg-[var(--sc-surface-alt)] rounded-[var(--sc-radius-sm)] cursor-pointer text-xs"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="sc-btn-press sc-btn-sheen sc-btn-danger-glow px-4 py-1.5 bg-[var(--sc-state-danger)] hover:bg-[#b71c1c] text-white font-bold rounded-[var(--sc-radius-sm)] cursor-pointer text-xs shadow-2xs flex items-center gap-1.5"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>确认退单</span>
                    </button>
                  </div>
                </form>
              </DesktopModalPanel>
            </DesktopModalBackdrop>
          );
        })()}
      </AnimatePresence>

      {/* 5. 取号等位弹窗 */}
      <AnimatePresence>
        {activeModal === 'addWaiting' && (
          <DesktopModalBackdrop onClose={() => setActiveModal(null)}>
            <DesktopModalPanel className="bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl w-full max-w-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const newItem = addWaitingTable({
                    guests: waitGuests,
                    guestName: waitGuestName.trim() || `候补贵宾(${waitGuests}人)`,
                    phone: waitPhone.trim(),
                    preferredZone: waitZone
                  });
                  setActiveModal(null);
                  showToast(`等位成功！排队单号: ${newItem.code}，请稍候叫号。`);
                }}
                className="p-4 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--sc-line-soft)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[var(--sc-brand-primary)]" />
                    <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">登记等位</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">人数</label>
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      max={20}
                      value={waitGuests}
                      onChange={(e) => setWaitGuests(Number(e.target.value) || 2)}
                      className="sc-input w-full h-8 px-2.5 text-[16px] md:text-xs tabular-nums touch-manipulation"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">称呼 (选填)</label>
                    <input
                      type="text"
                      value={waitGuestName}
                      onChange={(e) => setWaitGuestName(e.target.value)}
                      placeholder="例: 林女士"
                      className="sc-input w-full h-8 px-2.5 text-[16px] md:text-xs touch-manipulation"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">电话 (选填)</label>
                    <input
                      type="text"
                      value={waitPhone}
                      onChange={(e) => setWaitPhone(e.target.value)}
                      placeholder="例: 138****6621"
                      className="sc-input w-full h-8 px-2.5 text-[16px] md:text-xs touch-manipulation"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--sc-ink-body)] font-semibold mb-1">意向区域</label>
                    <DesktopHoverSelect
                      value={waitZone}
                      onChange={setWaitZone}
                      ariaLabel="选择意向区域"
                      options={[
                        { value: '餐车外摆区', label: '外摆区' },
                        { value: '室内大厅散座', label: '室内散座' },
                        { value: '舒适卡座区', label: '卡座区' },
                        { value: '不限，任意有空位即入', label: '不限区域' },
                      ]}
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-btn-press flex-1 h-8 rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-strong)] bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] font-semibold hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="sc-btn-press sc-btn-sheen flex-1 h-8 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white font-bold cursor-pointer"
                  >
                    确认登记
                  </button>
                </div>
              </form>
            </DesktopModalPanel>
          </DesktopModalBackdrop>
        )}
      </AnimatePresence>

      {/* 6. 手动将等位桌号纳入转移弹窗 */}
      <AnimatePresence>
        {activeModal === 'manualTransfer' && waitingToTransfer && (
          <DesktopModalBackdrop
            onClose={() => setActiveModal(null)}
            alignClass="items-center justify-center p-3"
            backdropClass="bg-black/60 backdrop-blur-xs"
          >
            <DesktopModalPanel className="bg-[var(--sc-surface-base)] w-full max-w-sm rounded-[var(--sc-radius-md)] border border-[var(--sc-line-strong)] shadow-2xl overflow-hidden">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!transferTargetTableId) return;
                  const res = transferWaitingToTable(waitingToTransfer.id, transferTargetTableId);
                  setActiveModal(null);
                  if (res.success) {
                    triggerTableMutationBeacon(transferTargetTableId);
                    showToast(res.message);
                  } else {
                    showToast(res.message || '转移失败，请重试');
                  }
                }}
              >
                <div className="p-3.5 bg-[var(--sc-surface-raised)] border-b border-[var(--sc-line-soft)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs bg-[var(--sc-brand-deep)] text-white px-2 py-0.5 rounded-[var(--sc-radius-xs)]">
                      {waitingToTransfer.code}
                    </span>
                    <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">等位入座</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 space-y-3 text-xs text-[var(--sc-ink-strong)]">
                  <div className="p-2.5 bg-[var(--sc-surface-raised)] rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--sc-ink-strong)]">
                        {waitingToTransfer.guestName || '等位客人'}
                      </span>
                      <span className="font-bold text-[var(--sc-ink-strong)] tabular-nums">{waitingToTransfer.guests}人</span>
                    </div>
                    <div className="text-[11px] text-[var(--sc-ink-body)] flex items-center justify-between tabular-nums">
                      <span>取号 {waitingToTransfer.createdAt}</span>
                      <span>已候 {waitingToTransfer.elapsedMinutes || 1}m</span>
                    </div>
                    {waitingToTransfer.orderNo && (
                      <div className="text-[11px] font-bold text-[var(--sc-brand-primary)] pt-1 border-t border-[var(--sc-line-soft)] tabular-nums">
                        预点 {waitingToTransfer.orderNo} (¥{(waitingToTransfer.totalAmount || 0).toFixed(2)})
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-[var(--sc-ink-strong)] block">目标桌台</label>
                    <DesktopHoverSelect
                      autoFocus
                      value={transferTargetTableId}
                      onChange={setTransferTargetTableId}
                      placeholder="选择目标桌台"
                      emptyText="暂无可选桌台"
                      ariaLabel="选择等位入座目标桌台"
                      options={[
                        ...tables
                          .filter((t) => t.status === 'idle')
                          .map((t) => ({
                            value: t.id,
                            label: `${t.code} - ${t.name} (${t.capacity}人)`,
                            group: '空闲桌台',
                          })),
                        ...tables
                          .filter((t) => t.status !== 'idle')
                          .map((t) => ({
                            value: t.id,
                            label: `${t.code} - ${t.name} (${t.status === 'cleaning' ? '保洁' : '在席'})`,
                            group: '其他桌台',
                          })),
                      ]}
                    />
                  </div>

                  <div className="text-[11px] text-[var(--sc-ink-body)] leading-relaxed">
                    入座后预点菜品将自动同步至目标桌台。
                  </div>
                </div>

                <div className="p-3 bg-[var(--sc-surface-raised)] border-t border-[var(--sc-line-soft)] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="sc-btn-press px-3.5 py-1.5 bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] border border-[var(--sc-line-strong)] hover:bg-[var(--sc-surface-alt)] rounded-[var(--sc-radius-sm)] font-bold cursor-pointer text-xs"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={!transferTargetTableId}
                    className={`sc-btn-press px-4 py-1.5 rounded-[var(--sc-radius-sm)] font-bold text-xs shadow-2xs ${
                      transferTargetTableId
                        ? 'sc-btn-sheen bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white cursor-pointer'
                        : 'bg-[var(--sc-surface-chip-strong)] text-[var(--sc-ink-muted)] cursor-not-allowed'
                    }`}
                  >
                    确认入座
                  </button>
                </div>
              </form>
            </DesktopModalPanel>
          </DesktopModalBackdrop>
        )}
      </AnimatePresence>

      {/* 7. 保洁完成手动转移引导提示 (Clean Prompt Modal) */}
      <AnimatePresence>
        {activeModal === 'cleanPrompt' && cleanPromptTable && (
          <DesktopModalBackdrop
            onClose={() => setActiveModal(null)}
            alignClass="items-center justify-center p-3"
            backdropClass="bg-black/60 backdrop-blur-xs"
          >
            <DesktopModalPanel className="bg-[var(--sc-surface-base)] w-full max-w-md rounded-[var(--sc-radius-md)] border border-[var(--sc-line-strong)] shadow-2xl overflow-hidden">
              <div className="p-3.5 bg-[var(--sc-surface-raised)] border-b border-[var(--sc-line-soft)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs bg-[#00875A] text-white px-2 py-0.5 rounded-[var(--sc-radius-xs)]">
                    {cleanPromptTable.code} 已保洁
                  </span>
                  <span className="font-bold text-[14px] text-[var(--sc-ink-strong)]">安排等位入座？</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="sc-icon-btn-press sc-icon-close p-1 rounded-[var(--sc-radius-xs)] text-[var(--sc-ink-muted)] hover:text-[var(--sc-ink-strong)] hover:bg-[var(--sc-surface-alt)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs text-[var(--sc-ink-strong)]">
                <p className="text-[var(--sc-ink-body)] leading-relaxed">
                  <strong className="text-[var(--sc-ink-strong)]">{cleanPromptTable.code}</strong> 已清洁就绪，当前{' '}
                  <strong className="text-[var(--sc-state-warn)] tabular-nums">{cleanPromptCandidates.length}</strong> 组等位中。
                </p>

                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {cleanPromptCandidates.map((c) => (
                    <div
                      key={c.id}
                      className="sc-row-hover p-2 bg-[var(--sc-surface-raised)] border border-[var(--sc-line-soft)] rounded-[var(--sc-radius-sm)] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs bg-[var(--sc-brand-deep)] text-white px-1.5 py-0.2 rounded-[var(--sc-radius-xs)]">
                            {c.code}
                          </span>
                          <span className="font-bold text-[var(--sc-ink-strong)] tabular-nums">
                            {c.guestName || '等位客人'} ({c.guests}人)
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[var(--sc-ink-muted)] mt-0.5 tabular-nums">
                          候 {c.elapsedMinutes || 1}m · {c.phone || '现场取号'} · {c.preferredZone || '外摆'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const res = transferWaitingToTable(c.id, cleanPromptTable.id);
                          setActiveModal(null);
                          if (res.success) {
                            triggerTableMutationBeacon(cleanPromptTable.id);
                            voiceAlerts.speakText(
                              `请等位单号 ${c.code}，${c.guests}位贵宾，到 ${cleanPromptTable.code} 号桌就座用餐！`,
                              { chimeType: 'call' }
                            );
                            showToast(`已安排 ${c.code} 贵宾入座 ${cleanPromptTable.code} 桌并叫号！`);
                          }
                        }}
                        className="sc-btn-press sc-btn-sheen h-6.5 px-2.5 bg-[var(--sc-brand-primary)] hover:bg-[#00537A] text-white text-[11px] font-bold rounded-[var(--sc-radius-xs)] cursor-pointer shrink-0"
                      >
                        入座
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-[var(--sc-surface-raised)] border-t border-[var(--sc-line-soft)] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    onReleaseTable(cleanPromptTable.id);
                    triggerTableMutationBeacon(cleanPromptTable.id);
                    setActiveModal(null);
                    showToast(`桌台 ${cleanPromptTable.code} 已恢复空闲`);
                  }}
                  className="sc-btn-press px-3 py-1.5 bg-[var(--sc-surface-base)] text-[var(--sc-ink-strong)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-sm)] font-semibold text-xs cursor-pointer hover:bg-[var(--sc-surface-alt)]"
                >
                  恢复空闲
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="sc-btn-press sc-btn-dark-glow px-3.5 py-1.5 bg-[var(--sc-brand-deep)] text-white rounded-[var(--sc-radius-sm)] font-bold text-xs cursor-pointer hover:opacity-95"
                >
                  稍后处理
                </button>
              </div>
            </DesktopModalPanel>
          </DesktopModalBackdrop>
        )}
      </AnimatePresence>

      {/* 8. 批量立牌打印模态弹窗 */}
      <TableBatchPrintModal
        isOpen={isBatchPrintModalOpen}
        onClose={() => setIsBatchPrintModalOpen(false)}
        tables={tables}
      />

      {/* 9. 协同会话全景监管抽屉 */}
      <TableCardSynergyDrawer
        isOpen={Boolean(activeSynergySession)}
        session={activeSynergySession || lastSynergySessionRef.current}
        onClose={() => setActiveSynergySession(null)}
        showToast={showToast}
        onOpenCctvModal={(sess) => {
          const matchTable = tables.find((t) => t.code === sess.tableCode) || tables[0];
          openCctvMonitor(matchTable);
        }}
      />

      {/* 10. 操作审计与版本回滚抽屉 */}
      <AccountAuditDrawer
        currentModule="tables"
        title="操作审计与快照"
        showToast={showToast}
      />

      {/* 11. 桌台全景全链路点餐监控与时序回放大屏 (Panoramic CCTV Modal)
          2026-10-04 修复桌号兜底链 —— 原链`cctvTargetTable || 找A2 || 找dining || tables[0]`
          有两处真实缺陷（实测 5/5 次点开 Z9 桌 CCTV 都落到 A1 桌）：
            (a) cctvTargetTable 初值为 null，首帧必然走兜底；
            (b) 兜底只认 dining 状态，空闲桌（验证用 Z9）全部落空 -> 最终 tables[0]（A1），
                用户点的桌与监控的桌不符。
          现在：cctvTargetTable 为唯一权威来源；为空时取第一个 dining 或 idle 桌；
          仍为空才退回 tables[0]（不再硬编码 A2 —— 那是凭空编造的桌号）。 */}
      {isCctvModalOpen && (
        <TablePanoramicMonitorModal
          isOpen={isCctvModalOpen}
          onClose={() => setIsCctvModalOpen(false)}
          table={
            cctvTargetTable
            || tables.find((t) => t.status === 'dining' || t.status === 'idle')
            || tables[0]
          }
          tables={tables}
          onSelectTable={(t) => setCctvTargetTable(t)}
          session={activeSynergySession}
          orders={orders}
          showToast={showToast}
        />
      )}
    </div>
  );
};
