import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DiningTable, WaitingQueueItem, Order, TableArea } from '../../types';
import { sound } from '../../utils/audio';
import { CctvModal } from '../modals/CctvModal';
import { QuickSeatModal } from '../modals/QuickSeatModal';
import { RegisterQueueModal } from '../modals/RegisterQueueModal';
import { AnimatedList } from '../AnimatedList';
import { AnimatedButton } from '../ui/AnimatedButton';
import { DynamicCctvIcon } from '../ui/DynamicCctvIcon';
import { TableDonutChart } from '../ui/TableDonutChart';
import { EmbeddedQueueWorkspace } from './EmbeddedQueueWorkspace';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';

interface TableMatrixViewProps {
  orders: Order[];
  tables: DiningTable[];
  queue: WaitingQueueItem[];
  onUpdateTables: React.Dispatch<React.SetStateAction<DiningTable[]>>;
  onUpdateQueue: React.Dispatch<React.SetStateAction<WaitingQueueItem[]>>;
  onPrintOrder: (order: Order) => void;
  onSwitchTable: (order: Order) => void;
  onCheckoutOrder?: (order: Order) => void;
  showToast: (msg: string) => void;
  embeddedView?: 'none' | 'queue' | 'metrics-donut';
  onSelectEmbeddedView?: (view: 'none' | 'queue' | 'metrics-donut') => void;
}

interface TableDishItem {
  id?: string;
  name: string;
  spec: string;
  price: string;
  status: string;
  isDone: boolean;
  rushCount?: number;
}

const TABLE_ACTION_DRAWER_WIDTH = 132;

const TableDishRow: React.FC<{
  dish: TableDishItem;
  tableName: string;
  index: number;
  showToast: (msg: string) => void;
}> = ({ dish, tableName, index, showToast }) => {
  const [isDone, setIsDone] = useState(dish.isDone);
  const [rushCount, setRushCount] = useState(dish.rushCount || (dish.name.includes('提拉米苏') ? 2 : 0));
  const [dragOffset, setDragOffset] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isShaking, setIsShaking] = useState(false);
  const [recentlyStruck, setRecentlyStruck] = useState(false);

  const startCoordRef = useRef<{ x: number; y: number } | null>(null);
  const currentDragRef = useRef<number>(0);
  const isHorizontalSwipeRef = useRef<boolean | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    startCoordRef.current = { x: t.clientX, y: t.clientY };
    currentDragRef.current = isOpen ? TABLE_ACTION_DRAWER_WIDTH : 0;
    isHorizontalSwipeRef.current = null;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!startCoordRef.current) return;
    const t = e.touches[0];
    const deltaX = t.clientX - startCoordRef.current.x;
    const deltaY = t.clientY - startCoordRef.current.y;

    if (isHorizontalSwipeRef.current === null) {
      if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
        isHorizontalSwipeRef.current = Math.abs(deltaX) > Math.abs(deltaY);
      }
    }
    if (!isHorizontalSwipeRef.current) return;

    let newOffset = (isOpen ? TABLE_ACTION_DRAWER_WIDTH : 0) - deltaX;
    if (newOffset < 0) {
      newOffset = newOffset * 0.2;
    } else if (newOffset > TABLE_ACTION_DRAWER_WIDTH) {
      newOffset = TABLE_ACTION_DRAWER_WIDTH + (newOffset - TABLE_ACTION_DRAWER_WIDTH) * 0.25;
    }
    currentDragRef.current = newOffset;
    setDragOffset(Math.max(0, newOffset));
  };

  const handleTouchEnd = () => {
    if (!startCoordRef.current) return;
    setIsDragging(false);

    if (currentDragRef.current > (isOpen ? TABLE_ACTION_DRAWER_WIDTH - 25 : 36)) {
      setDragOffset(TABLE_ACTION_DRAWER_WIDTH);
      setIsOpen(true);
    } else {
      setDragOffset(0);
      setIsOpen(false);
    }
    startCoordRef.current = null;
    isHorizontalSwipeRef.current = null;
  };

  // 鼠标拖拽支持
  const isMouseDownRef = useRef<boolean>(false);
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    isMouseDownRef.current = true;
    startCoordRef.current = { x: e.clientX, y: e.clientY };
    currentDragRef.current = isOpen ? TABLE_ACTION_DRAWER_WIDTH : 0;
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current || !startCoordRef.current) return;
    const deltaX = e.clientX - startCoordRef.current.x;
    let newOffset = (isOpen ? TABLE_ACTION_DRAWER_WIDTH : 0) - deltaX;
    if (newOffset < 0) newOffset = 0;
    else if (newOffset > TABLE_ACTION_DRAWER_WIDTH) {
      newOffset = TABLE_ACTION_DRAWER_WIDTH + (newOffset - TABLE_ACTION_DRAWER_WIDTH) * 0.2;
    }
    currentDragRef.current = newOffset;
    setDragOffset(newOffset);
  };

  const handleMouseUp = () => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    setIsDragging(false);
    if (currentDragRef.current > (isOpen ? TABLE_ACTION_DRAWER_WIDTH - 25 : 36)) {
      setDragOffset(TABLE_ACTION_DRAWER_WIDTH);
      setIsOpen(true);
    } else {
      setDragOffset(0);
      setIsOpen(false);
    }
    startCoordRef.current = null;
  };

  const handleServe = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playCompleteChime();
    const next = !isDone;
    setIsDone(next);
    setRecentlyStruck(true);
    setTimeout(() => setRecentlyStruck(false), 900);
    showToast(next ? `✓ [${tableName}] ${dish.name} 已划齐上桌！` : `↺ [${tableName}] 已撤销 ${dish.name} 上桌状态`);
    setDragOffset(0);
    setIsOpen(false);
  };

  const handleExpedite = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.playCompleteChime();
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 450);
    const nextCount = rushCount + 1;
    setRushCount(nextCount);
    showToast(`🔥 已向后厨档口发送 [${tableName} · ${dish.name}] 紧急催单指令 (第 ${nextCount} 次)！`);
  };

  const handleRowClick = () => {
    if (isOpen || dragOffset > 0) {
      setDragOffset(0);
      setIsOpen(false);
    }
  };

  const effectiveOffset = isDragging ? dragOffset : isOpen ? TABLE_ACTION_DRAWER_WIDTH : 0;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={`relative w-full overflow-hidden rounded-[4px] select-none ${
        isShaking ? 'animate-shake' : ''
      } ${recentlyStruck ? 'animate-row-emerald-sweep' : ''}`}
    >
      {/* 底层抽屉：左滑展露划菜上桌与催单 (横向单行布局，杜绝纵向溢出与裁剪) */}
      <div
        className={`absolute right-0 top-0 bottom-0 z-0 flex items-stretch divide-x divide-white/25 transition-opacity duration-200 ${
          effectiveOffset === 0 ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
        }`}
        style={{ width: `${TABLE_ACTION_DRAWER_WIDTH}px` }}
      >
        <button
          type="button"
          onClick={handleServe}
          className={`flex-1 flex items-center justify-center gap-1 font-bold text-white transition-all cursor-pointer active:brightness-90 px-1 text-[10.5px] ${
            isDone ? 'bg-[#059669]' : 'bg-[#006494]'
          }`}
          title={isDone ? '撤销上桌' : '划菜上桌'}
        >
          <span className="material-symbols-outlined text-[14px] shrink-0 animate-done-burst">
            {isDone ? 'check_circle' : 'done_all'}
          </span>
          <span className="whitespace-nowrap shrink-0">
            {isDone ? '撤销' : '上桌'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleExpedite}
          className="flex-1 bg-[#ea580c] hover:bg-[#c2410c] text-white flex items-center justify-center gap-1 font-bold transition-all cursor-pointer active:brightness-90 px-1 text-[10.5px]"
          title="紧急催单"
        >
          <span className="material-symbols-outlined text-[13px] shrink-0 animate-flame-flicker">
            local_fire_department
          </span>
          <span className="whitespace-nowrap shrink-0 flex items-center gap-0.5">
            <span>催单</span>
            {rushCount > 0 && (
              <span className="tabular-nums text-[8.5px] bg-[#751010] text-white px-1 rounded-full leading-none font-bold">
                {rushCount}
              </span>
            )}
          </span>
        </button>
      </div>

      {/* 表层内容 (随手指左滑偏移) */}
      <div
        onClick={handleRowClick}
        style={{
          transform: `translateX(-${effectiveOffset}px)`,
          transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="relative z-10 w-full bg-white flex items-center justify-between text-[11px] py-1 px-2 border-b border-[#F6F6F4] cursor-pointer"
      >
        <div className="flex items-center gap-1.5 truncate pr-2 min-w-0">
          <span
            className={`truncate font-bold text-[11.5px] transition-colors ${
              isDone ? 'text-[#059669] kds-strike-line' : 'text-[#111827]'
            }`}
          >
            {dish.name}
          </span>
          <span className="tabular-nums text-[10.5px] text-[#9ca3af] shrink-0 font-medium">
            <CashRegisterTicker value={dish.spec} />
          </span>
          {rushCount > 0 && !isDone && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#ea580c] text-white text-[9px] font-bold leading-none shrink-0 inline-flex items-center gap-0.5 transform-none rotate-0">
              <span className="material-symbols-outlined text-[11px] animate-flame-flicker">
                local_fire_department
              </span>
              <CashRegisterTicker value={`客催 ${rushCount} 次`} />
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="tabular-nums text-[11px] text-[#6b7280]">
            <CashRegisterTicker value={dish.price} />
          </span>
          <span
            className={`text-[9.5px] px-1.5 py-0.2 rounded-[2px] font-bold flex items-center gap-1 ${
              isDone
                ? 'bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc]'
                : 'bg-[#eef3fa] text-[#006699] border border-[#c9d8ec]'
            }`}
          >
            {!isDone && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
            )}
            <span>{isDone ? '已上齐' : '制作中'}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export const TableMatrixView: React.FC<TableMatrixViewProps> = ({
  orders,
  tables,
  queue,
  onUpdateTables,
  onUpdateQueue,
  onPrintOrder,
  onSwitchTable,
  onCheckoutOrder,
  showToast,
  embeddedView,
  onSelectEmbeddedView,
}) => {
  // Area and status filter
  const [selectedArea, setSelectedArea] = useState<TableArea>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'idle' | 'dining' | 'cleaning' | 'reserved'>('all');
  const [isQueueExpanded, setIsQueueExpanded] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);

  // Embedded view state (defaults to 'metrics-donut' or controlled prop)
  const [internalEmbeddedView, setInternalEmbeddedView] = useState<'none' | 'queue' | 'metrics-donut'>('metrics-donut');
  const effectiveEmbeddedView = embeddedView ?? internalEmbeddedView;
  const handleSelectEmbedded = (view: 'none' | 'queue' | 'metrics-donut') => {
    if (onSelectEmbeddedView) {
      onSelectEmbeddedView(view);
    } else {
      setInternalEmbeddedView(view);
    }
  };

  // Modals
  const [cctvTableId, setCctvTableId] = useState<string | null>(null);
  const [seatModalOpen, setSeatModalOpen] = useState(false);
  const [seatTargetTableId, setSeatTargetTableId] = useState<string | undefined>(undefined);
  const [seatTargetQueueId, setSeatTargetQueueId] = useState<string | undefined>(undefined);
  const [registerQueueOpen, setRegisterQueueOpen] = useState(false);

  // 快捷操作 (一键开台 / 全景CCTV) 收拢下拉状态
  const [isActionsDropdownOpen, setIsActionsDropdownOpen] = useState(false);
  const actionsDropdownRef = useRef<HTMLDivElement>(null);

  // 台位实时态势指标卡片 收拢折叠状态 (默认收拢隐藏以释放移动端视口纵向高度)
  const [isMetricsCollapsed, setIsMetricsCollapsed] = useState(true);

  // Quick stats
  const metrics = useMemo(() => {
    const total = tables.length;
    const idle = tables.filter((t) => t.status === 'idle').length;
    const dining = tables.filter((t) => t.status === 'dining').length;
    const cleaning = tables.filter((t) => t.status === 'cleaning').length;
    const reserved = tables.filter((t) => t.status === 'reserved').length;
    const rate = total > 0 ? Math.round((dining / total) * 100) : 0;
    return { total, idle, dining, cleaning, reserved, rate };
  }, [tables]);

  // Area counts
  const areaCounts = useMemo(
    () => ({
      all: tables.length,
      patio: tables.filter((t) => t.area === 'patio').length,
      indoor: tables.filter((t) => t.area === 'indoor').length,
      bar: tables.filter((t) => t.area === 'bar').length,
    }),
    [tables]
  );

  // Filtered tables
  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (selectedArea !== 'all' && t.area !== selectedArea) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tables, selectedArea, statusFilter]);

  // Handle Smart Match Action: Seat W01 into Z9
  const handleSmartMatch = () => {
    sound.playCompleteChime();
    const w01 = queue.find((q) => q.id === 'W01') || queue[0];
    const targetTableId = w01?.matchedTableId || 'Z9';

    if (!w01) {
      showToast('当前等位队列中暂无待撮合宾客');
      return;
    }

    onUpdateTables((prev) =>
      prev.map((t) =>
        t.id === targetTableId
          ? {
              ...t,
              status: 'dining',
              statusLabel: '在座就餐',
              currentDiners: w01.people,
              durationMinutes: 1,
              waiter: t.waiter || '小林 (No.04)',
            }
          : t
      )
    );

    onUpdateQueue((prev) => prev.filter((q) => q.id !== w01.id));
    showToast(`⚡ 智能撮合成功：已安排等位 [${w01.id} ${w01.customerName}] 入座 [${targetTableId}] 桌！`);
  };

  // Handle Clean Table Complete: Table goes from cleaning to idle
  const handleCleanComplete = (tableId: string) => {
    sound.playCompleteChime();
    onUpdateTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'idle',
              statusLabel: '空闲待客',
              cleaningMinutes: undefined,
              currentDiners: undefined,
              currentOrderId: undefined,
            }
          : t
      )
    );
    showToast(`✨ [${tableId}] 桌保洁消杀完毕，已自动置为「空闲待客」就绪态！`);
  };

  // Handle Quick Seat Success (Supports existing table or newly auto-incremented letter table)
  const handleSeatSuccess = (
    tableId: string,
    diners: number,
    queueId?: string,
    newTablePayload?: {
      id: string;
      name: string;
      area: 'patio' | 'indoor' | 'bar';
      areaLabel: string;
      capacity: number;
    }
  ) => {
    onUpdateTables((prev) => {
      const exists = prev.some((t) => t.id === tableId);
      if (exists) {
        return prev.map((t) =>
          t.id === tableId
            ? {
                ...t,
                status: 'dining',
                statusLabel: '在座就餐',
                currentDiners: diners,
                durationMinutes: 1,
                waiter: t.waiter || '小林 (No.04)',
              }
            : t
        );
      }

      // 若是按字母递增新建的桌台 (如 A4 ~ A11 / D1 / Z10)，自动追加至台位矩阵中并置为在座就餐
      const createdTable: DiningTable = {
        id: tableId,
        name: newTablePayload?.name || tableId,
        area: newTablePayload?.area || 'patio',
        areaLabel: newTablePayload?.areaLabel || '外摆区',
        capacity: newTablePayload?.capacity || Math.max(2, diners),
        currentDiners: diners,
        status: 'dining',
        statusLabel: '在座就餐',
        waiter: '小林 (No.04)',
        durationMinutes: 1,
        currentOrderId: `UR-DIN-${Math.floor(1000 + Math.random() * 9000)}`,
      };
      return [createdTable, ...prev];
    });

    if (queueId) {
      onUpdateQueue((prev) => prev.filter((q) => q.id !== queueId));
      showToast(
        `⚡ 已安排排队号 [${queueId}] 入座 ${newTablePayload ? '新增递增台位 ' : ''}[${tableId}] 桌 (${diners}人)！`
      );
    } else {
      showToast(
        `✨ ${newTablePayload ? `按字母递增新建 [${tableId}] 号桌并成功开台` : `[${tableId}] 号桌已成功开台`}！接待宾客 ${diners} 位。`
      );
    }
  };

  // Find linked order for table
  const getTableOrder = (table: DiningTable): Order | undefined => {
    if (table.currentOrderId) {
      return orders.find((o) => o.id === table.currentOrderId);
    }
    return orders.find(
      (o) =>
        o.type === 'dine-in' &&
        o.tableInfo?.table.includes(table.id) &&
        o.status !== 'done'
    );
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[#FAFAF9] pb-3 text-[#1e293b] select-none relative z-10 isolate">
      {/* 1. Header Bar with Exact Desktop Colorway */}
      <div className="sticky top-12 z-30 bg-white border-b border-[#e5e7eb] shadow-2xs px-2 py-1.5 flex flex-col gap-1.5 animate-intro-down">
        {/* Row 1: Title & Main Actions */}
        <div className="flex items-center justify-between gap-1 relative z-30">
          {/* Main Title Badge */}
          <div className="flex items-center gap-1 shrink-0">
            {effectiveEmbeddedView === 'queue' ? (
              <div className="h-7 px-2.5 rounded-[4px] border border-[#c99b3a] bg-[#fdf6e3] text-[#ea580c] text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ea580c] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ea580c]"></span>
                </span>
                <span>排队</span>
                <span className="tabular-nums text-[9px] bg-[#ea580c] text-white px-1.5 py-0.2 rounded font-bold ml-0.5 animate-badge-bump">
                  <CashRegisterTicker value={`${queue.length}组`} />
                </span>
              </div>
            ) : (
              <div className="h-7 px-2.5 rounded-[4px] border border-[#006699] bg-white text-[#1e293b] text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
                </span>
                <span>堂食台位</span>
              </div>
            )}
          </div>

          {/* Quick Actions 下拉菜单 (一键开台 / CCTV / 智能撮合 / 现场取号 - 极简单行瘦身) */}
          <div className="relative shrink-0" ref={actionsDropdownRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                sound.playTick();
                setIsActionsDropdownOpen((prev) => !prev);
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-all active:scale-95 ${
                isActionsDropdownOpen
                  ? 'border-[#006699] bg-[#006699] text-white shadow-xs'
                  : 'border-[#b9e6fe] bg-[#f0f9ff] text-[#006699] hover:bg-[#e0f2fe]'
              }`}
              title="快捷业务调度菜单"
            >
              <span className="material-symbols-outlined text-[14px] shrink-0 leading-none">bolt</span>
              <span className="leading-none">快捷</span>
              <span
                className={`material-symbols-outlined text-[14px] shrink-0 leading-none transition-transform duration-200 ${
                  isActionsDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* 下拉浮层与全屏点击捕获遮罩 */}
            {isActionsDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/5"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsActionsDropdownOpen(false);
                  }}
                />

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-[6px] border border-[#cbd5e1] shadow-xl p-1.5 z-50 flex flex-col gap-1 text-[#1e293b] animate-intro-down text-left"
                >
                  <div className="text-[9.5px] font-bold text-[#64748b] px-1 pb-1 border-b border-[#f1f5f9] flex items-center justify-between">
                    <span>快捷业务调度</span>
                    <span className="tabular-nums text-[9px] text-[#006699] bg-[#f0f9ff] px-1 rounded font-bold">4项操作</span>
                  </div>

                  {/* 1. 一键开台 */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsActionsDropdownOpen(false);
                      setSeatTargetTableId(undefined);
                      setSeatTargetQueueId(undefined);
                      setSeatModalOpen(true);
                    }}
                    className="w-full h-8 px-2 rounded-[4px] bg-[#f0f9ff] hover:bg-[#e0f2fe] active:bg-[#bae6fd] text-[#006699] flex items-center justify-between text-[11px] font-bold transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="material-symbols-outlined text-[15px] shrink-0">add</span>
                      <span>一键开台</span>
                    </div>
                    <span className="tabular-nums text-[9px] bg-[#006699] text-white px-1.5 py-0.2 rounded font-bold shrink-0">
                      即时
                    </span>
                  </button>

                  {/* 2. 智能撮合 */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsActionsDropdownOpen(false);
                      handleSmartMatch();
                    }}
                    className="w-full h-8 px-2 rounded-[4px] bg-white hover:bg-[#FCFCFB] border border-[#e2e8f0] text-[#37352F] flex items-center justify-between text-[11px] font-bold transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="material-symbols-outlined text-[15px] text-[#c26d00] shrink-0">flash_on</span>
                      <span>智能撮合</span>
                    </div>
                    {queue.length > 0 && (
                      <span className="tabular-nums text-[9px] bg-[#f7e9c9] text-[#7a4200] px-1.5 py-0.2 rounded font-bold shrink-0">
                        {queue.length}组
                      </span>
                    )}
                  </button>

                  {/* 3. 现场取号 */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsActionsDropdownOpen(false);
                      setRegisterQueueOpen(true);
                    }}
                    className="w-full h-8 px-2 rounded-[4px] bg-white hover:bg-[#FCFCFB] border border-[#e2e8f0] text-[#37352F] flex items-center justify-between text-[11px] font-bold transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="material-symbols-outlined text-[15px] text-[#006699] shrink-0">confirmation_number</span>
                      <span>现场取号</span>
                    </div>
                    <span className="tabular-nums text-[9px] bg-[#eef3fa] text-[#006699] px-1.5 py-0.2 rounded font-bold shrink-0">
                      取号
                    </span>
                  </button>

                  {/* 4. 全景CCTV */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsActionsDropdownOpen(false);
                      setCctvTableId('ALL');
                    }}
                    className="w-full h-8 px-2 rounded-[4px] bg-white hover:bg-[#FCFCFB] border border-[#e2e8f0] text-[#37352F] flex items-center justify-between text-[11px] font-bold transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <DynamicCctvIcon size="xs" />
                      <span>全景CCTV</span>
                    </div>
                    <span className="tabular-nums text-[9px] bg-[#F6F6F4] text-[#71767B] px-1.5 py-0.2 rounded font-bold shrink-0">
                      巡检
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Row 2: Area Selector Tabs (Only when NOT in independent queue view) */}
        {effectiveEmbeddedView !== 'queue' && (
          <div className="flex items-center justify-between border-t border-[#f1f5f9] pt-1 px-0.5 gap-1">
            {/* Area Selector Tabs (无边框样式 Tab) */}
            <div className="inline-flex items-center gap-0.5 shrink-0 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as TableArea, label: '全部', count: areaCounts.all, isTotal: true },
                { id: 'patio' as TableArea, label: '外摆', count: areaCounts.patio },
                { id: 'indoor' as TableArea, label: '散座', count: areaCounts.indoor },
                { id: 'bar' as TableArea, label: '更多', count: areaCounts.bar, prefix: '+' },
              ].map((tab) => {
                const isActive = selectedArea === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setSelectedArea(tab.id);
                    }}
                    className={`relative flex items-center gap-1 px-2 py-1 text-[11.5px] whitespace-nowrap cursor-pointer transition-all ${
                      isActive
                        ? 'text-[#006699] font-bold border-b-2 border-[#006699]'
                        : 'text-[#8A9096] hover:text-[#37352F] font-medium border-b-2 border-transparent hover:bg-[#FCFCFB]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`tabular-nums text-[9px] px-1 py-0.2 rounded-full font-bold leading-none transition-colors ${
                        isActive
                          ? 'bg-[#006699] text-white'
                          : 'bg-[#F6F6F4] text-[#8A9096]'
                      }`}
                    >
                      <CashRegisterTicker value={`${tab.prefix || ''}${tab.count}`} />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 快速搜索已根据用户指令删除 */}
          </div>
        )}
      </div>

      {/* 2. Content Switching: Independent Queue Workspace vs Table Matrix & Status View */}
      {effectiveEmbeddedView === 'queue' ? (
        <EmbeddedQueueWorkspace
          queue={queue}
          tables={tables}
          metrics={metrics}
          onUpdateQueue={onUpdateQueue}
          onUpdateTables={onUpdateTables}
          onSwitchToDonut={() => handleSelectEmbedded('metrics-donut')}
          onClose={() => handleSelectEmbedded('none')}
          onOpenRegisterModal={() => setRegisterQueueOpen(true)}
          onSeatQueueItem={(queueId, matchedTableId) => {
            setSeatTargetQueueId(queueId);
            setSeatTargetTableId(matchedTableId);
            setSeatModalOpen(true);
          }}
          showToast={showToast}
        />
      ) : (
        <>
          {/* Top Embedded Shell: 态势 (玻璃瓶动效) 或 精简折叠栏 */}
          <div className="px-1.5 pt-1.5 animate-intro-up" style={{ animationDelay: '50ms' }}>
            <AnimatePresence mode="wait">
              {effectiveEmbeddedView === 'metrics-donut' && (
                <motion.div
                  key="embedded-donut"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  <TableDonutChart
                    metrics={metrics}
                    statusFilter={statusFilter}
                    onSelectFilter={setStatusFilter}
                    onSwitchToQueue={() => handleSelectEmbedded('queue')}
                    onClose={() => handleSelectEmbedded('none')}
                    queueCount={queue.length}
                  />
                </motion.div>
              )}

              {effectiveEmbeddedView === 'none' && (
                <motion.div
                  key="embedded-none"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-white/90 backdrop-blur-md rounded-[7px] border-[0.5px] border-[#E2E2DF]/80 px-2.5 py-1.5 shadow-2xs flex items-center justify-between select-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse shrink-0" />
                    <span className="text-[11px] text-[#5A5854] font-medium font-['Hanken_Grotesk']">
                      <CashRegisterTicker value={`${metrics.total}桌`} />在线 · 上座率 <CashRegisterTicker value={`${metrics.rate}%`} />
                    </span>
                    <span className="text-[9.5px] tabular-nums text-[#a85b00] bg-[#fdf6e3] px-1.5 py-0.2 rounded border-[0.5px] border-[#ecd9a8] font-bold">
                      <CashRegisterTicker value={`${queue.length}组排队`} />
                    </span>
                  </div>

                  <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        handleSelectEmbedded('metrics-donut');
                      }}
                      className="h-7 px-2.5 bg-white hover:bg-[#eef3fa] text-[#006699] text-[11px] font-bold cursor-pointer flex items-center gap-1 transition-colors"
                      title="展开台位运行态势"
                    >
                      <span className="material-symbols-outlined text-[13px]">liquor</span>
                      <span>态势</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        handleSelectEmbedded('queue');
                      }}
                      className="h-7 px-2.5 bg-white hover:bg-[#fdf6e3] text-[#a85b00] text-[11px] font-bold cursor-pointer flex items-center gap-1 transition-colors"
                      title="进入等位独立调度工作区"
                    >
                      <span className="material-symbols-outlined text-[13px]">format_list_bulleted</span>
                      <span>等位</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

      {/* 3. 等位总线与智能撮合调度中枢 (收拢归一 一体化调度控制栏) */}
      <div className="p-1.5 animate-intro-up" style={{ animationDelay: '90ms' }}>
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2.5 shadow-2xs flex flex-col gap-2">
          {/* Header Row: Title + 撮合速报 + 收拢归一连体操作栏 */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex items-center gap-1 text-[#006699] shrink-0">
                <span className="material-symbols-outlined text-[16px]">format_list_bulleted</span>
                <strong className="text-[13px] text-[#0f172a] font-bold">等位总线</strong>
              </div>
              <span className="tabular-nums text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#c25400] text-white font-bold leading-none shrink-0">
                <CashRegisterTicker value={`${queue.length}组`} />
              </span>

              {/* 智能撮合内嵌微标签 (直接收拢至总线标题旁，消除整块重复卡片) */}
              {queue.length > 0 && queue[0]?.matchedTableId && (
                <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#eef3fa] text-[#006699] border border-[#c9d8ec] text-[10.5px] font-bold truncate">
                  <span className="material-symbols-outlined text-[12px] text-[#f59e0b]">bolt</span>
                  <span className="truncate">
                    撮合 <CashRegisterTicker value={queue[0]?.id} />➔<CashRegisterTicker value={queue[0]?.matchedTableId} />桌
                  </span>
                </div>
              )}
            </div>

            {/* 收拢归一：连体一体化分段操作条 (撮合入座 + 自动流转 + 登记 + 展开/收起) */}
            <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs shrink-0">
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={handleSmartMatch}
                  className="h-7 px-2.5 bg-[#c26d00] hover:bg-[#a85b00] text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title={`智能撮合 [${queue[0]?.id}] 入座 [${queue[0]?.matchedTableId || 'Z9'}] 桌`}
                >
                  <span className="material-symbols-outlined text-[13px]">bolt</span>
                  <span>撮合入座</span>
                </button>
              )}

              {/* 保洁后自动流转 */}
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setAutoRotate(!autoRotate);
                  showToast(autoRotate ? '已关闭自动流转' : '已开启自动流转');
                }}
                className={`h-7 px-2 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  autoRotate
                    ? 'bg-[#edf3ec] text-[#1f4230]'
                    : 'bg-white text-[#6b7280] hover:bg-[#FCFCFB]'
                }`}
                title="保洁后自动推荐入座"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${autoRotate ? 'bg-[#059669]' : 'bg-[#9ca3af]'}`} />
                <span className="hidden sm:inline">自动流转</span>
                <span className="sm:hidden">流转</span>
              </button>

              {/* 登记等位 */}
              <button
                type="button"
                onClick={() => setRegisterQueueOpen(true)}
                className="h-7 px-2.5 bg-[#006699] hover:bg-[#005580] text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                title="登记新等位客流"
              >
                <span className="material-symbols-outlined text-[13px]">person_add</span>
                <span>登记</span>
              </button>

              {/* 展开/收起触发器 */}
              <button
                type="button"
                onClick={() => setIsQueueExpanded(!isQueueExpanded)}
                className="w-7 h-7 flex items-center justify-center bg-white hover:bg-[#F6F6F4] text-[#8A9096] hover:text-[#37352F] cursor-pointer transition-colors"
                title={isQueueExpanded ? '收起队列' : '展开队列'}
              >
                <span
                  className={`material-symbols-outlined text-[15px] transition-transform duration-200 ${
                    isQueueExpanded ? 'rotate-180' : ''
                  }`}
                >
                  expand_more
                </span>
              </button>
            </div>
          </div>

          {/* Queue Items List (严格复刻图片卡片细节与圆角) */}
          {isQueueExpanded && (
            <div className="flex flex-col gap-2.5">
              {queue.length === 0 ? (
                <div className="py-4 text-center text-[11px] text-[#94a3b8]">
                  当前暂无等位宾客，所有到店客流已全部安排入座
                </div>
              ) : (
                queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-[4px] border border-[#d1d5db] shadow-2xs flex flex-col gap-2 hover:border-[#006699] transition-colors ${
                      idx === 0
                        ? 'bg-white pt-[12px] px-[5px] pb-3'
                        : idx === 1
                        ? 'bg-[#FAF9F7] p-3'
                        : 'bg-white p-3'
                    }`}
                  >
                    {/* Row 1: ID, Name, People, Waiting Time */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-bold px-1.5 py-0.5 rounded-[3px] bg-[#000000] text-white text-[11px] leading-tight">
                          <CashRegisterTicker value={item.id} />
                        </span>
                        <strong className="text-[13.5px] font-bold text-[#0f172a]">
                          {item.customerName} (<CashRegisterTicker value={`${item.people}人`} />)
                        </strong>
                      </div>

                      <div className="flex items-center gap-1 text-[12px] text-[#4b5563]">
                        <span><CashRegisterTicker value={`${item.people}人`} /></span>
                        <span>·</span>
                        <span className="material-symbols-outlined text-[13px] text-[#6b7280]">schedule</span>
                        <span><CashRegisterTicker value={`${item.waitingMinutes}m`} /></span>
                      </div>
                    </div>

                    {/* Row 2: Phone, Area Preference, Pickup Time */}
                    <div className="flex items-center justify-between text-[11px] text-[#6b7280]">
                      <span><CashRegisterTicker value={item.phone} /> · 意向: {item.preference}</span>
                      <span>取号 <CashRegisterTicker value={item.pickupTime} /></span>
                    </div>

                    {/* Row 3: Pre-order box */}
                    {item.preOrder && (
                      <div className="rounded-[4px] border border-[#b9e6fe] bg-[#f0f9ff]/60 px-2 py-1.5 flex items-center justify-between text-[11.5px]">
                        <div className="flex items-center gap-1.5 text-[#006699] font-bold">
                          <span className="material-symbols-outlined text-[15px]">restaurant_menu</span>
                          <span>预点备餐 (<CashRegisterTicker value={`${item.preOrder.dishCount}道`} />)</span>
                        </div>
                        <strong className="tabular-nums text-[#0f172a] font-bold text-[12.5px]">
                          <CashRegisterTicker value={`¥${item.preOrder.amount.toFixed(2)}`} />
                        </strong>
                      </div>
                    )}

                    {/* Row 4: Actions (收拢归一 连体操作条) */}
                    <div className="flex items-center justify-end pt-0.5">
                      <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playTick();
                            onUpdateQueue((prev) => prev.filter((q) => q.id !== item.id));
                            showToast(`已取消等位 [${item.id} ${item.customerName}]`);
                          }}
                          className="h-7 px-2.5 text-[#475569] hover:bg-[#fdf0ef] hover:text-[#a01616] text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1"
                          title="取消排队"
                        >
                          <span className="material-symbols-outlined text-[13px] text-[#A8A6A1]">close</span>
                          <span>取消</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sound.playTick();
                            setSeatTargetQueueId(item.id);
                            setSeatTargetTableId(item.matchedTableId || undefined);
                            setSeatModalOpen(true);
                          }}
                          className="h-7 px-3 bg-[#006699] hover:bg-[#005580] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer active:scale-98 transition-colors"
                          title="安排入座"
                        >
                          <span className="material-symbols-outlined text-[13px]">login</span>
                          <span>入座</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* 5. Table Cards Matrix Stream with ReactBits AnimatedList Design */}
      <div className="px-1.5 pt-2 flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-0.5 text-[11px] font-bold text-[#475569]">
          <div className="flex items-center gap-1.5">
            <span>台位实时监控卡片 (<CashRegisterTicker value={`${filteredTables.length}桌`} />)</span>
            <span className="text-[9.5px] px-1.5 py-0.2 rounded-full bg-[#f0f9ff] text-[#006699] font-bold border border-[#b9e6fe]">
              ReactBits 动态流
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="tabular-nums text-[10px] text-[#94a3b8]">↑↓ 键盘/视口感知</span>
            <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
              <button
                type="button"
                title="聚焦上一桌 (ArrowUp)"
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))}
                className="w-5.5 h-5 flex items-center justify-center bg-white text-[#475569] hover:bg-[#F6F6F4] text-[10px] font-bold cursor-pointer active:scale-90 transition-all"
              >
                ▲
              </button>
              <button
                type="button"
                title="聚焦下一桌 (ArrowDown)"
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))}
                className="w-5.5 h-5 flex items-center justify-center bg-white text-[#475569] hover:bg-[#F6F6F4] text-[10px] font-bold cursor-pointer active:scale-90 transition-all"
              >
                ▼
              </button>
            </div>
          </div>
        </div>

        <AnimatedList<DiningTable>
          items={filteredTables}
          getItemKey={(t) => t.id}
          showGradients={false}
          enableArrowNavigation={true}
          displayScrollbar={false}
          maxHeight="calc(100vh - 280px)"
          listClassName="min-h-[420px] max-h-[580px]"
          itemClassName="mb-2"
          renderItem={(table, idx, isSelected) => {
            const linkedOrder = getTableOrder(table);

            // Card State 1: In-Dining (在座就餐 - exactly like A1 and A2)
            if (table.status === 'dining') {
              const isA1 = table.id === 'A1';
              const dishes = isA1
                ? [
                    { name: '碳烤和牛小汉堡双重奏', spec: 'x2', price: '¥252.00', status: '已上齐', isDone: true },
                    { name: '黑曜极夜冷萃冰咖', spec: 'x1', price: '¥22.00', status: '已上齐', isDone: true },
                    { name: '冷萃黑金茉莉提拉米苏', spec: 'x1', price: '¥38.00', status: '制作中', isDone: false },
                  ]
                : [
                    { name: '果木烟熏黑豚炙烤五花', spec: 'x1', price: '¥55.00', status: '制作中', isDone: false },
                    { name: '黑松露墨汁手工玉棋', spec: 'x2', price: '¥352.00', status: '制作中', isDone: false },
                    { name: '火山岩黑熔岩蛋糕', spec: 'x1', price: '¥36.00', status: '制作中', isDone: false },
                  ];

              const prepText = isA1 ? '3/4 道 (75%)' : '0/4 道 (0%)';
              const prepPercent = isA1 ? 75 : 0;
              const orderAmount = isA1 ? 186.0 : 248.0;
              const orderCode = isA1 ? 'UR-DIN-9821' : 'UR-DIN-7078';

              return (
                <div
                  className={`bg-white rounded-[4px] border p-3 shadow-2xs flex flex-col gap-2 relative transition-all card-interactive ${
                    isSelected
                      ? 'border-[#006699] ring-1 ring-[#006699]/30 shadow-xs bg-white'
                      : 'border-[#d1d5db] hover:border-[#006699]'
                  }`}
                >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-['Space_Grotesk'] text-[18px] font-bold text-[#0f172a]">
                      <CashRegisterTicker value={table.name} />
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f3f4f6] text-[#64748b]">
                      {table.areaLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        showToast(`已生成 [${table.name}] 桌即时立牌动态点单码`);
                      }}
                      className="p-0.5 rounded text-[#94a3b8] hover:text-[#006699] cursor-pointer"
                      title="查看桌码立牌"
                    >
                      <span className="material-symbols-outlined text-[15px]">qr_code_2</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (linkedOrder) onSwitchTable(linkedOrder);
                        else showToast(`请先为 [${table.name}] 桌关联有效工单`);
                      }}
                      className="p-0.5 rounded text-[#94a3b8] hover:text-[#006699] cursor-pointer"
                      title="换桌与台位锁定"
                    >
                      <span className="material-symbols-outlined text-[15px]">block</span>
                    </button>

                    {/* Status Pill: Light Blue Capsule with Dynamic Radar Dot */}
                    <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e0f2fe] text-[#0369a1] text-[11px] font-bold border border-[#bae6fd] animate-status-breath">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#0284c7] opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0284c7]"></span>
                      </span>
                      <span>在座就餐</span>
                    </span>
                  </div>
                </div>

                {/* Subhead: Diners count & Timer */}
                <div className="flex items-center justify-between text-[11px] text-[#64748b]">
                  <div className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">group</span>
                    <span>
                      <CashRegisterTicker value={isA1 ? '2/2人' : '3/4人'} /> · {isA1 ? '小林 (No.04)' : '阿豪 (No.02)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 tabular-nums text-[#0f172a]">
                    <span className="material-symbols-outlined text-[13px] text-[#64748b]">schedule</span>
                    <CashRegisterTicker value={isA1 ? '28m' : '12m'} />
                  </div>
                </div>

                {/* Dish Progress Bar Row (Blue title & exact matching fill) */}
                <div className="flex flex-col gap-1 pt-1 border-t border-[#f1f5f9]">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#006699] font-bold flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px] text-[#006699] animate-pulse">water_drop</span>
                      <span>出餐</span>
                    </span>
                    <span className="tabular-nums text-[#0f172a] font-bold text-[11.5px]">
                      <CashRegisterTicker value={prepText} />
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#e2e8f0] overflow-hidden">
                    <div
                      className="h-full bg-[#006699] rounded-full transition-all duration-300"
                      style={{ width: `${prepPercent}%` }}
                    />
                  </div>
                </div>

                {/* Dishes list with swipe-right mask, strike-off and urge logic */}
                <div className="flex flex-col gap-1 py-1">
                  {dishes.map((dish, idx) => (
                    <TableDishRow
                      key={idx}
                      dish={dish}
                      tableName={table.name}
                      index={idx}
                      showToast={showToast}
                    />
                  ))}
                </div>

                {/* Collaboration compact strip */}
                {isA1 && (
                  <div className="px-2 py-1.5 rounded-[5px] bg-[#f8fafc] border border-[#e5e7eb] flex items-center justify-between text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#006699] opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#006699]"></span>
                      </span>
                      <strong className="text-[#1e293b] font-bold">点餐协同</strong>
                      <span className="text-[#64748b] text-[10px]">(0/1在线)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1e293b] tabular-nums text-[10.5px]">加购¥0</span>
                      <span
                        onClick={() => showToast('已调取协同大屏全景视角')}
                        className="text-[#006699] text-[10.5px] font-medium hover:underline cursor-pointer flex items-center gap-0.5"
                      >
                        <span>全景</span>
                        <span className="material-symbols-outlined text-[11px]">open_in_new</span>
                      </span>
                    </div>
                  </div>
                )}

                {/* Footer with Order ID & Amount */}
                <div className="flex items-center justify-between pt-1 border-t border-[#f1f5f9] text-[11px]">
                  <div className="flex items-center gap-1 text-[#6b7280] tabular-nums text-[10.5px]">
                    <span>#<CashRegisterTicker value={orderCode} /></span>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        showToast(`已复制单号 #${orderCode}`);
                      }}
                      className="hover:text-[#006699] cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[12px]">content_copy</span>
                    </button>
                  </div>

                  <div className="tabular-nums text-[#111827]">
                    <span className="text-[11px]">消费: </span>
                    <strong className="text-[14px] font-bold text-[#000000]"><CashRegisterTicker value={`¥${orderAmount.toFixed(2)}`} /></strong>
                  </div>
                </div>

                {/* Bottom Action Bar: 收拢归一 一体化分段操作条 (Integrated Segmented Action Bar) */}
                <div className="pt-1">
                  <div className="flex items-center w-full rounded-[4px] border border-[#cbd5e1] bg-white overflow-hidden divide-x divide-[#E2E2DF] shadow-2xs">
                    {/* Segment 1: 时序 */}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        showToast(`已调取 [${table.name}] 出餐时序明细与后厨流转节点`);
                      }}
                      className="flex-1 h-7 text-[11px] font-bold text-[#5A5854] hover:bg-[#FCFCFB] active:bg-[#F6F6F4] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      title="出餐时序明细"
                    >
                      <span className="material-symbols-outlined text-[13px] text-[#006699]">timeline</span>
                      <span>时序</span>
                    </button>

                    {/* Segment 2: CCTV */}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        setCctvTableId(table.name);
                      }}
                      className="flex-1 h-7 text-[11px] font-bold text-[#5A5854] hover:bg-[#FCFCFB] active:bg-[#F6F6F4] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      title="台位CCTV巡检"
                    >
                      <DynamicCctvIcon size="xs" />
                      <span>CCTV</span>
                    </button>

                    {/* Segment 3: 结账 (核心主动作，深海工业蓝高光强提醒) */}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playCompleteChime();
                        let targetOrder = linkedOrder;
                        if (!targetOrder) {
                          targetOrder = {
                            id: orderCode,
                            type: 'dine-in',
                            channelLabel: '堂食外摆',
                            status: 'kitchen',
                            statusText: '在座用餐',
                            createdAt: '18:10:00',
                            totalAmount: orderAmount,
                            netAmount: orderAmount,
                            paymentMethod: '在线微信支付',
                            items: dishes.map((d, i) => ({
                              id: `d-${i}`,
                              name: d.name,
                              spec: d.spec,
                              quantity: 1,
                              struck: d.isDone,
                              station: 'grill',
                            })),
                          };
                        }
                        if (onCheckoutOrder) {
                          onCheckoutOrder(targetOrder);
                        } else {
                          onPrintOrder(targetOrder);
                        }
                        showToast(`已展开 [${table.name}] 结账收银与动态付款码中枢！`);
                      }}
                      className="flex-[1.25] h-7 text-[11px] font-bold text-white bg-[#006699] hover:bg-[#005580] active:bg-[#004466] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      title="结账打单"
                    >
                      <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                      <span>结账</span>
                    </button>

                    {/* Segment 4: 更多 (紧凑更多操作) */}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        if (linkedOrder) onSwitchTable(linkedOrder);
                        else showToast(`已展开 [${table.name}] 更多管控操作`);
                      }}
                      className="w-8 h-7 text-[#8A9096] hover:bg-[#FCFCFB] active:bg-[#F6F6F4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="更多管理（调台/并单）"
                    >
                      <span className="material-symbols-outlined text-[15px]">more_horiz</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          // Card State 2: Idle Table (空闲待客 - 剔除解释冗言，纯粹图标主导)
          if (table.status === 'idle') {
            return (
              <div
                className={`bg-white rounded-[4px] border p-3 shadow-2xs flex flex-col gap-2 relative transition-all card-interactive ${
                  isSelected
                    ? 'border-[#006699] ring-1 ring-[#006699]/30 shadow-xs bg-white'
                    : 'border-[#d1d5db] hover:border-[#006699]'
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-['Space_Grotesk'] text-[18px] font-bold text-[#0f172a]">
                      <CashRegisterTicker value={table.name} />
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f3f4f6] text-[#64748b]">
                      {table.areaLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#94a3b8]">qr_code_2</span>
                    <span className="material-symbols-outlined text-[15px] text-[#94a3b8]">block</span>
                    <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] text-[11px] font-bold border border-[#a7f3d0] animate-status-breath">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
                      </span>
                      <span>空闲待客</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-[11px] text-[#64748b]">
                  <span className="material-symbols-outlined text-[13px]">group</span>
                  <span><CashRegisterTicker value={`${table.capacity}人位`} /></span>
                  <span>·</span>
                  <span>{table.waiter || '小林'}</span>
                </div>

                {/* Center Graphic */}
                <div className="py-3.5 my-1 rounded-[4px] bg-[#fafbfc] border border-[#f1f5f9] flex flex-col items-center justify-center text-center gap-1">
                  <div className="w-7 h-7 rounded-full bg-[#ecfdf5] text-[#10b981] flex items-center justify-center">
                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  </div>
                  <strong className="text-[12px] text-[#0f172a]">空闲待客</strong>
                </div>

                {/* Footer matching Z9 desktop bottom bar */}
                <div className="flex items-center justify-between pt-1 border-t border-[#f1f5f9] text-[11px]">
                  <span className="text-[#64748b] text-[10.5px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-[#2b593f]">group</span>
                    <span><CashRegisterTicker value={`${table.capacity}人`} /></span>
                  </span>

                  <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                    {queue.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSmartMatch}
                        className="h-7 px-2.5 text-[11px] font-bold text-[#8f4d00] bg-[#fdf6e3]/80 hover:bg-[#f7e9c9] flex items-center gap-1 transition-colors cursor-pointer"
                        title="撮合排队队首宾客"
                      >
                        <span className="material-symbols-outlined text-[13px] text-[#f59e0b]">bolt</span>
                        <span>撮合</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        setSeatTargetTableId(table.id);
                        setSeatModalOpen(true);
                      }}
                      className="h-7 px-3 text-[11px] font-bold text-white bg-[#006699] hover:bg-[#005580] active:bg-[#004466] flex items-center gap-1 transition-colors cursor-pointer"
                      title="直接开台接待"
                    >
                      <span className="material-symbols-outlined text-[13px]">add</span>
                      <span>开台</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          // Card State 3: Cleaning Table (待保洁 - 极简文案)
          if (table.status === 'cleaning') {
            return (
              <div
                className={`bg-white rounded-[4px] border p-3 shadow-2xs flex flex-col gap-2 relative transition-all card-interactive ${
                  isSelected
                    ? 'border-[#006699] ring-1 ring-[#006699]/30 shadow-xs bg-white'
                    : 'border-[#d1d5db] hover:border-[#006699]'
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-['Space_Grotesk'] text-[18px] font-bold text-[#0f172a]">
                      <CashRegisterTicker value={table.name} />
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f3f4f6] text-[#64748b]">
                      {table.areaLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#94a3b8]">qr_code_2</span>
                    <span className="material-symbols-outlined text-[15px] text-[#94a3b8]">block</span>
                    <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fff7ed] text-[#b45309] text-[11px] font-bold border border-[#ecd9a8]">
                      <span className="material-symbols-outlined text-[13px] text-[#f59e0b] animate-cleaning-wobble">brush</span>
                      <span>保洁中</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-[11px] text-[#64748b]">
                  <span className="material-symbols-outlined text-[13px]">group</span>
                  <span><CashRegisterTicker value={`${table.capacity}人位`} /></span>
                  <span>·</span>
                  <span>{table.waiter || '阿豪'}</span>
                </div>

                {/* Center Cleaning Graphic matching A3 */}
                <div className="py-4 my-1 rounded-[6px] bg-white border border-[#f1f5f9] flex flex-col items-center justify-center text-center gap-1.5">
                  <div className="w-8 h-8 rounded-full bg-[#fff7ed] text-[#f59e0b] flex items-center justify-center">
                    <span className="material-symbols-outlined text-[18px] animate-cleaning-wobble">brush</span>
                  </div>
                  <strong className="text-[12.5px] text-[#b45309]">保洁消杀中</strong>
                </div>

                {/* Footer matching A3 desktop bottom bar */}
                <div className="flex items-center justify-between pt-1 border-t border-[#f1f5f9] text-[11px]">
                  <span className="text-[#b45309] text-[10px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px]">schedule</span>
                    <CashRegisterTicker value="4m" />
                  </span>

                  <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                    <button
                      type="button"
                      onClick={() => handleCleanComplete(table.id)}
                      className="h-7 px-3 text-[11px] font-bold text-white bg-[#006699] hover:bg-[#005580] active:bg-[#004466] flex items-center gap-1 transition-colors cursor-pointer"
                      title="完成消杀保洁"
                    >
                      <span className="material-symbols-outlined text-[13px]">check_circle</span>
                      <span>完成</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          // Card State 4: Reserved Table (预约锁定 - 紧凑双字)
          return (
            <div
              className={`bg-white rounded-[4px] border p-3 shadow-2xs flex flex-col gap-2 relative transition-all card-interactive ${
                isSelected
                  ? 'border-[#006699] ring-1 ring-[#006699]/30 shadow-xs bg-white'
                  : 'border-[#d1d5db] hover:border-[#006699]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="font-['Space_Grotesk'] text-[18px] font-bold text-[#0f172a]">
                    <CashRegisterTicker value={table.name} />
                  </span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f3f4f6] text-[#64748b]">
                    {table.areaLabel}
                  </span>
                </div>

                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eef3fa] text-[#143c68] text-[11px] font-bold border border-[#c9d8ec]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#6366f1] animate-lock-latch"></span>
                  <span>预约锁定</span>
                </span>
              </div>

              <div className="py-2 px-2.5 rounded-[5px] bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-between text-[11px]">
                <span className="text-[#111827] font-bold">{table.customerName || '张先生 (4人)'}</span>
                <span className="tabular-nums text-[#006699] font-bold">预定 <CashRegisterTicker value={table.reservationTime || '19:30'} /></span>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#f1f5f9] text-[11px]">
                <span className="text-[#64748b] text-[10px] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px] text-[#1a4d88]">event</span>
                  <span>席位已锁</span>
                </span>

                <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                  <button
                    type="button"
                    onClick={() => {
                      handleSeatSuccess(table.id, table.capacity);
                    }}
                    className="h-7 px-3 text-[11px] font-bold text-white bg-[#006699] hover:bg-[#005580] active:bg-[#004466] flex items-center gap-1 transition-colors cursor-pointer"
                    title="开台接待锁定宾客"
                  >
                    <span className="material-symbols-outlined text-[13px]">login</span>
                    <span>开台</span>
                  </button>
                </div>
              </div>
            </div>
          );
        }}
      />
    </div>
  </>
)}

      {/* Modals with AnimatePresence */}
      <AnimatePresence>
        {Boolean(cctvTableId) && (
          <CctvModal
            key="cctvModal"
            isOpen={Boolean(cctvTableId)}
            onClose={() => setCctvTableId(null)}
            initialTableId={cctvTableId === 'ALL' ? undefined : cctvTableId || undefined}
          />
        )}

        {seatModalOpen && (
          <QuickSeatModal
            key="quickSeatModal"
            isOpen={seatModalOpen}
            onClose={() => setSeatModalOpen(false)}
            tables={tables}
            queue={queue}
            preSelectedTableId={seatTargetTableId}
            preSelectedQueueId={seatTargetQueueId}
            onSeatSuccess={handleSeatSuccess}
          />
        )}

        {registerQueueOpen && (
          <RegisterQueueModal
            key="registerQueueModal"
            isOpen={registerQueueOpen}
            onClose={() => setRegisterQueueOpen(false)}
            nextQueueNum={queue.length + 1}
            onAddQueue={(newItem) => {
              onUpdateQueue((prev) => [...prev, newItem]);
              showToast(`已成功录入等位凭条 [${newItem.id} ${newItem.customerName}]！`);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
