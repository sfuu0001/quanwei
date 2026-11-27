import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ThermalLocker, Order } from '../../types';
import { sound } from '../../utils/audio';
import { LockerDetailModal } from '../modals/LockerDetailModal';
import { AnimatedButton } from '../ui/AnimatedButton';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';

interface BayMonitoringViewProps {
  lockers: ThermalLocker[];
  orders?: Order[];
  onUnlockLocker: (bayNumber: string) => void;
  onResetLocker?: (bayNumber: string) => void;
  showToast?: (msg: string) => void;
}

export const BayMonitoringView: React.FC<BayMonitoringViewProps> = ({
  lockers,
  orders = [],
  onUnlockLocker,
  onResetLocker,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'lockers' | 'truck'>('lockers');
  const [selectedBayNumber, setSelectedBayNumber] = useState<string>('02');
  const [activeModalLocker, setActiveModalLocker] = useState<ThermalLocker | null>(null);
  const [openedBays, setOpenedBays] = useState<Record<string, number>>({});
  const [filterType, setFilterType] = useState<'all' | 'ready' | 'holding' | 'empty' | 'cold'>('all');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);
  const [isCabinetCollapsed, setIsCabinetCollapsed] = useState(false);
  const [activeUnit, setActiveUnit] = useState<'A' | 'B'>('A');
  const [searchQuery, setSearchQuery] = useState('');

  const [isActionsDropdownOpen, setIsActionsDropdownOpen] = useState(false);
  const actionsDropdownRef = useRef<HTMLDivElement>(null);

  // 点击外部收起机柜状态筛选与快捷操作下拉菜单
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
      if (actionsDropdownRef.current && !actionsDropdownRef.current.contains(e.target as Node)) {
        setIsActionsDropdownOpen(false);
      }
    };
    if (isFilterDropdownOpen || isActionsDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('touchstart', handleClickOutside);
      };
    }
  }, [isFilterDropdownOpen, isActionsDropdownOpen]);

  // 3×3 九宫格分组
  const displayLockers = useMemo(() => {
    return activeUnit === 'A' ? lockers.slice(0, 9) : lockers.slice(9, 18);
  }, [activeUnit, lockers]);

  // 远程电磁弹开锁
  const handleRemotePop = (bayNumber: string) => {
    sound.playLockerBeep();
    setOpenedBays((prev) => ({ ...prev, [bayNumber]: 4 }));
    onUnlockLocker(bayNumber);
    if (showToast) {
      showToast(`🔓 ${bayNumber}号仓已弹开`);
    }

    const countdown = setInterval(() => {
      setOpenedBays((prev) => {
        const current = prev[bayNumber];
        if (current && current > 1) {
          return { ...prev, [bayNumber]: current - 1 };
        } else {
          clearInterval(countdown);
          const next = { ...prev };
          delete next[bayNumber];
          return next;
        }
      });
    }, 1000);
  };

  const handleOpenAllReadyBays = () => {
    sound.playCompleteChime();
    const readyBays = lockers.filter((l) => l.status === 'ready');
    if (readyBays.length === 0) {
      if (showToast) showToast('暂无待取餐格口');
      return;
    }
    readyBays.forEach((b) => handleRemotePop(b.bayNumber));
    if (showToast) showToast(`🚀 已批量弹开 ${readyBays.length} 个待取餐格门`);
  };

  const filteredLockers = useMemo(() => {
    return lockers.filter((l) => {
      if (filterType === 'ready' && l.status !== 'ready') return false;
      if (filterType === 'holding' && l.status !== 'holding') return false;
      if (filterType === 'empty' && l.status !== 'empty') return false;
      if (filterType === 'cold' && l.targetTemp > 10) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchBay = l.bayNumber.toLowerCase().includes(q);
        const matchCode = l.pickupCode?.toLowerCase().includes(q) || false;
        const matchOrder = l.orderId?.toLowerCase().includes(q) || false;
        if (!matchBay && !matchCode && !matchOrder) return false;
      }
      return true;
    });
  }, [lockers, filterType, searchQuery]);

  // 状态计数
  const counts = useMemo(() => {
    return {
      total: lockers.length,
      ready: lockers.filter((l) => l.status === 'ready').length,
      holding: lockers.filter((l) => l.status === 'holding').length,
      empty: lockers.filter((l) => l.status === 'empty').length,
      cold: lockers.filter((l) => l.targetTemp <= 10).length,
    };
  }, [lockers]);

  // 渲染单个九宫格单元
  const renderLockerTile = (locker: ThermalLocker, index: number = 0) => {
    const isOpen = Boolean(openedBays[locker.bayNumber]);
    const isSelected = locker.bayNumber === selectedBayNumber;
    const isCold = locker.targetTemp <= 10;
    const matchesFilter =
      filterType === 'all'
        ? true
        : filterType === 'ready'
        ? locker.status === 'ready'
        : filterType === 'holding'
        ? locker.status === 'holding'
        : filterType === 'empty'
        ? locker.status === 'empty'
        : filterType === 'cold'
        ? isCold
        : true;

    const rowIdx = Math.floor(index / 3);
    const colIdx = index % 3;
    // 从左往右、逐行递进砌筑延迟（同一排从左往右每格递增 120ms：0 -> 120ms -> 240ms，下一排顺延）
    const masonryDelay = rowIdx * 360 + colIdx * 120;

    return (
      <motion.button
        key={`${activeUnit}-${locker.id}`}
        type="button"
        layout
        initial={{ opacity: 0, x: -18, y: 10, scale: 0.94 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        transition={{
          duration: 0.52,
          delay: masonryDelay / 1000,
          ease: [0.22, 1, 0.36, 1],
        }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => {
          sound.playTick();
          setSelectedBayNumber(locker.bayNumber);
          setActiveModalLocker(locker);
        }}
        className={`relative rounded-[4px] p-2 flex flex-col justify-between text-left transition-all duration-200 min-h-[96px] sm:min-h-[106px] border shadow-2xs card-interactive cursor-pointer select-none ${
          !matchesFilter ? 'opacity-35 grayscale-[20%] hover:opacity-90' : 'opacity-100'
        } ${
          isSelected
            ? 'ring-2 ring-[#006699] ring-offset-1 border-[#006699] shadow-md z-10'
            : 'border-[#d1d5db] hover:border-[#94a3b8]'
        } ${
          isOpen
            ? 'bg-[#fef2f2] text-[#dc2626] border-[#f87171] ring-2 ring-[#ef4444]/40 shadow-xs animate-locker-pop'
            : locker.status === 'ready'
            ? 'bg-[#f0f9ff] border-[#0284c7] text-[#0284c7] shadow-2xs'
            : locker.status === 'holding'
            ? 'bg-[#fffbeb] border-[#f59e0b] text-[#b45309]'
            : isCold
            ? 'bg-[#f0fdfa] border-[#0d9488] text-[#0f766e]'
            : 'bg-[#FAF9F7] text-[#475569] border-[#d1d5db] hover:bg-white'
        }`}
      >
        {/* 顶栏: 仓号 + 状态 */}
        <div className="flex items-center justify-between w-full h-4.5 shrink-0">
          <div className="flex items-baseline gap-0.5">
            <span className="tabular-nums font-bold text-[14px] sm:text-[15px] text-[#0f172a] leading-none">
              <CashRegisterTicker value={locker.bayNumber} />
            </span>
            <span className="text-[9px] tabular-nums text-[#64748b] leading-none">仓</span>
          </div>

          <span
            className={`text-[9px] tabular-nums font-bold px-1.5 py-0.2 rounded-[3px] leading-tight flex items-center justify-center shrink-0 ${
              isOpen
                ? 'bg-[#dc2626] text-white animate-rush-flash'
                : locker.status === 'ready'
                ? 'bg-[#0284c7] text-white shadow-2xs animate-status-breath'
                : locker.status === 'holding'
                ? 'bg-[#fff7ed] text-[#b45309] border border-[#dcbd7e]'
                : isCold
                ? 'bg-[#0f766e] text-white animate-status-breath'
                : 'bg-[#f1f5f9] text-[#64748b] border border-[#e2e8f0]'
            }`}
          >
            {isOpen ? (
              <span className="flex items-center gap-0.5">
                <span className="w-1 h-1 rounded-full bg-white animate-ping" />
                <CashRegisterTicker value={`${openedBays[locker.bayNumber]}s`} />
              </span>
            ) : locker.status === 'ready' ? (
              <span className="flex items-center gap-0.5">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                </span>
                <span>待取</span>
              </span>
            ) : locker.status === 'holding' ? (
              <span className="flex items-center gap-0.5">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#f59e0b] opacity-80" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#f59e0b]" />
                </span>
                <span>保温</span>
              </span>
            ) : isCold ? (
              <span className="flex items-center gap-0.5">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                </span>
                <span>冷藏</span>
              </span>
            ) : (
              '空闲'
            )}
          </span>
        </div>

        {/* 中间: 图标与取餐码 */}
        <div className="flex-1 flex flex-col items-center justify-center my-auto py-0.5 min-h-0 gap-0.5">
          <div className="h-6 flex items-center justify-center shrink-0">
            {isOpen ? (
              <span className="material-symbols-outlined text-[20px] text-[#dc2626] animate-pulse">
                meeting_room
              </span>
            ) : locker.status === 'ready' ? (
              <span className="material-symbols-outlined text-[20px] text-[#0284c7] animate-pulse">
                dinner_dining
              </span>
            ) : locker.status === 'holding' ? (
              <span className="material-symbols-outlined text-[20px] text-[#b45309] animate-heat-shimmer">
                heat
              </span>
            ) : isCold ? (
              <span className="material-symbols-outlined text-[20px] text-[#0d9488] animate-pulse">
                ac_unit
              </span>
            ) : (
              <span className="material-symbols-outlined text-[19px] text-[#94a3b8]">
                door_front
              </span>
            )}
          </div>

          <div className="h-4 flex items-center justify-center shrink-0">
            {isOpen ? (
              <span className="text-[9px] tabular-nums font-bold text-[#dc2626] leading-none animate-pulse">
                已弹开
              </span>
            ) : locker.status === 'ready' && locker.pickupCode ? (
              <span className="text-[9.5px] tabular-nums font-bold bg-[#006699] px-1.5 py-0.2 rounded-[2px] text-white tracking-wider leading-none shadow-2xs animate-status-glow">
                <CashRegisterTicker value={`#${locker.pickupCode}`} />
              </span>
            ) : locker.status === 'holding' && locker.orderId ? (
              <span className="text-[9.5px] tabular-nums font-bold text-[#b45309] leading-none">
                <CashRegisterTicker value={`#${locker.orderId.slice(-4)}`} />
              </span>
            ) : isCold ? (
              <span className="text-[9px] tabular-nums text-[#0f766e] font-bold leading-none">
                <CashRegisterTicker value="4°C冷藏" />
              </span>
            ) : (
              <span className="text-[9px] tabular-nums text-[#94a3b8] leading-none">
                空闲
              </span>
            )}
          </div>
        </div>

        {/* 底栏: 温度与门锁 (动态遥测心跳) */}
        <div className="h-4 shrink-0 flex items-center justify-between w-full text-[9.5px] tabular-nums border-t border-[#f1f5f9] pt-0.5 mt-auto">
          <div className="flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isCold
                  ? 'bg-[#0d9488] animate-pulse'
                  : locker.status === 'holding'
                  ? 'bg-[#f59e0b] animate-pulse'
                  : locker.status === 'ready'
                  ? 'bg-[#0284c7] animate-ping'
                  : 'bg-[#10b981]'
              }`}
            />
            <span className="font-bold text-[#1e293b]"><CashRegisterTicker value={`${locker.temperature}°C`} /></span>
          </div>

          <span className={`material-symbols-outlined text-[12px] ${isOpen ? 'text-[#dc2626]' : 'text-[#64748b]'}`}>
            {isOpen ? 'lock_open' : 'lock'}
          </span>
        </div>
      </motion.button>
    );
  };

  const selectedLocker = useMemo(() => {
    return lockers.find((l) => l.bayNumber === selectedBayNumber) || displayLockers[0];
  }, [lockers, selectedBayNumber, displayLockers]);

  return (
    <div className="flex flex-col w-full bg-[#FAFAF9] pb-[58px] min-h-full text-[#1e293b] select-none">
      {/* 1. Header Bar: 极简双字 + 统一 h-7 交互 */}
      <div className="sticky top-12 z-20 bg-white border-b border-[#d1d5db] shadow-2xs px-2 py-1.5 flex flex-col gap-1.5">
        {/* Row 1: Title & Main Switchers */}
        <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            <div className="h-7 px-2.5 rounded-[4px] border border-[#006699] bg-white text-[#1e293b] text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse"></span>
              <span>柜位</span>
            </div>
          </div>

          {/* 右侧：操作收拢下拉菜单 */}
          <div className="relative shrink-0" ref={actionsDropdownRef}>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setIsActionsDropdownOpen((prev) => !prev);
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold shadow-2xs flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer transition-all active:scale-95 ${
                isActionsDropdownOpen
                  ? 'border-[#006699] bg-[#006699] text-white shadow-xs'
                  : 'border-[#b9e6fe] bg-[#f0f9ff] text-[#006699] hover:bg-[#e0f2fe]'
              }`}
              title="快捷操作菜单"
            >
              <span className="material-symbols-outlined text-[13px] leading-none">bolt</span>
              <span className="leading-none">操作</span>
              <span
                className={`material-symbols-outlined text-[13px] leading-none transition-transform duration-200 ${
                  isActionsDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* 下拉浮层 */}
            {isActionsDropdownOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-md shadow-lg border border-[#E2E2DF] p-1.5 z-40 flex flex-col gap-1 animate-in fade-in zoom-in-95 text-left">
                <div className="px-2 py-1 text-[9.5px] font-semibold text-[#A8A6A1] border-b border-[#F6F6F4] flex items-center justify-between">
                  <span>柜位与车载操作</span>
                  <span className="tabular-nums text-[9px] text-[#006699]">{activeTab === 'lockers' ? '九宫格' : '餐车'}</span>
                </div>

                {/* 1. 批量弹开待取仓 */}
                <button
                  type="button"
                  onClick={() => {
                    setIsActionsDropdownOpen(false);
                    handleOpenAllReadyBays();
                  }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] text-[11px] hover:bg-[#eef3fa] text-[#5A5854] hover:text-[#006699] cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5 font-medium">
                    <span className="material-symbols-outlined text-[14px] text-[#0284c7]">lock_open</span>
                    <span>一键弹开待取</span>
                  </div>
                  <span className="tabular-nums text-[9.5px] bg-[#f0f9ff] text-[#0284c7] px-1.5 py-0.2 rounded font-bold">
                    {counts.ready}仓
                  </span>
                </button>

                {/* 2. 单元切换 A/B组 */}
                {activeTab === 'lockers' && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setActiveUnit(activeUnit === 'A' ? 'B' : 'A');
                      setIsActionsDropdownOpen(false);
                      if (showToast) showToast(`已切换至九宫格 ${activeUnit === 'A' ? 'B' : 'A'} 组`);
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] text-[11px] hover:bg-[#FCFCFB] text-[#5A5854] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="material-symbols-outlined text-[14px] text-[#006699]">swap_vert</span>
                      <span>切换单元 ({activeUnit === 'A' ? '切至B组' : '切至A组'})</span>
                    </div>
                    <span className="tabular-nums text-[9.5px] bg-[#F6F6F4] text-[#71767B] px-1.5 py-0.2 rounded font-bold">
                      当前{activeUnit}组
                    </span>
                  </button>
                )}

                {/* 3. 切换机柜 / 车载遥测 */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setActiveTab(activeTab === 'lockers' ? 'truck' : 'lockers');
                    setIsActionsDropdownOpen(false);
                    if (showToast) showToast(activeTab === 'lockers' ? '已切换至车载遥测' : '已返回机柜九宫格');
                  }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] text-[11px] hover:bg-[#FCFCFB] text-[#5A5854] cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5 font-medium">
                    <span className="material-symbols-outlined text-[14px] text-[#006699]">
                      {activeTab === 'lockers' ? 'electric_car' : 'grid_view'}
                    </span>
                    <span>{activeTab === 'lockers' ? '餐车站格与遥测' : '返回机柜九宫格'}</span>
                  </div>
                  <span className="tabular-nums text-[9.5px] text-[#A8A6A1]">
                    {activeTab === 'lockers' ? '车载' : '机柜'}
                  </span>
                </button>

                {/* 4. 收纳/展开九宫格 */}
                {activeTab === 'lockers' && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setIsCabinetCollapsed((prev) => !prev);
                      setIsActionsDropdownOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] text-[11px] hover:bg-[#FCFCFB] text-[#5A5854] cursor-pointer transition-colors border-t border-[#F6F6F4] pt-1.5"
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="material-symbols-outlined text-[14px] text-[#8A9096]">
                        {isCabinetCollapsed ? 'unfold_more' : 'unfold_less'}
                      </span>
                      <span>{isCabinetCollapsed ? '展开九宫格' : '收纳九宫格'}</span>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Row 2: 下拉菜单式分类筛选与搜索框 */}
        {activeTab === 'lockers' && (
          <div className="flex items-center justify-between gap-2 pt-0.5 relative">
            {/* 左侧：分类筛选下拉菜单 */}
            <div className="relative shrink-0" ref={filterDropdownRef}>
              {(() => {
                const filterOptions = [
                  { id: 'all' as const, label: '全部格口', count: counts.total, countColor: 'text-[#10b981]' },
                  { id: 'ready' as const, label: '待取餐口', count: counts.ready, countColor: 'text-[#0284c7]' },
                  { id: 'holding' as const, label: '恒温保温', count: counts.holding, countColor: 'text-[#b45309]' },
                  { id: 'empty' as const, label: '空闲可用', count: counts.empty, countColor: 'text-[#10b981]' },
                  { id: 'cold' as const, label: '冷藏储鲜', count: counts.cold, countColor: 'text-[#0d9488]' },
                ];
                const current = filterOptions.find((f) => f.id === filterType) || filterOptions[0];

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        setIsFilterDropdownOpen((prev) => !prev);
                      }}
                      className={`h-7 px-2.5 rounded-[5px] border text-[11px] font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
                        filterType !== 'all'
                          ? 'border-[#006699] bg-[#f0f9ff] text-[#006699]'
                          : 'border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#37352F]'
                      }`}
                      title="点击切换格口分类筛选"
                    >
                      <span className="material-symbols-outlined text-[14px] text-[#006699] leading-none shrink-0">
                        filter_list
                      </span>
                      <span className="leading-none">{current.label}</span>
                      <span
                        className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded font-bold leading-none ${
                          filterType !== 'all'
                            ? 'bg-[#006699] text-white'
                            : `bg-[#f1f5f9] ${current.countColor}`
                        }`}
                      >
                        <CashRegisterTicker value={current.count} />
                      </span>
                      <span
                        className={`material-symbols-outlined text-[13px] text-[#A8A6A1] transition-transform duration-200 ${
                          isFilterDropdownOpen ? 'rotate-180' : ''
                        }`}
                      >
                        expand_more
                      </span>
                    </button>

                    {isFilterDropdownOpen && (
                      <div className="absolute top-full left-0 mt-1 z-30 w-44 bg-white rounded-[6px] shadow-lg border border-[#E2E2DF] p-1 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 text-left">
                        <div className="px-2 py-1 text-[9.5px] font-semibold text-[#A8A6A1] border-b border-[#F6F6F4] flex items-center justify-between">
                          <span>格口分类</span>
                          <span className="tabular-nums text-[9px] text-[#006699]">CATEGORY</span>
                        </div>
                        {filterOptions.map((opt) => {
                          const isSelected = filterType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                sound.playTick();
                                setFilterType(opt.id);
                                setIsFilterDropdownOpen(false);
                                if (opt.id === 'ready') {
                                  const firstReady = lockers.find((l) => l.status === 'ready');
                                  if (firstReady) setSelectedBayNumber(firstReady.bayNumber);
                                } else if (opt.id === 'holding') {
                                  const firstHolding = lockers.find((l) => l.status === 'holding');
                                  if (firstHolding) setSelectedBayNumber(firstHolding.bayNumber);
                                } else if (opt.id === 'empty') {
                                  const firstEmpty = lockers.find((l) => l.status === 'empty');
                                  if (firstEmpty) setSelectedBayNumber(firstEmpty.bayNumber);
                                } else if (opt.id === 'cold') {
                                  const firstCold = lockers.find((l) => l.targetTemp <= 10);
                                  if (firstCold) setSelectedBayNumber(firstCold.bayNumber);
                                }
                              }}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] text-[11px] cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#eef3fa] text-[#006699] font-bold'
                                  : 'hover:bg-[#FCFCFB] text-[#5A5854] font-medium'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isSelected ? 'bg-[#006699]' : 'bg-transparent'
                                  }`}
                                />
                                <span>{opt.label}</span>
                              </div>
                              <span
                                className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded font-bold ${
                                  isSelected
                                    ? 'bg-[#006699] text-white'
                                    : `bg-[#f1f5f9] ${opt.countColor}`
                                }`}
                              >
                                {opt.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* 右侧：美化搜索框 (统一标高h-7、精致边框、聚焦光晕、匹配计数与清空按钮) */}
            <div className="relative flex items-center flex-1 max-w-[190px] sm:max-w-[240px] bg-white rounded-[4px] border border-[#d1d5db] shadow-2xs hover:border-[#A8A6A1] focus-within:border-[#006699] transition-all group">
              <span className="material-symbols-outlined text-[14px] text-[#A8A6A1] group-focus-within:text-[#006699] pl-2 pointer-events-none transition-colors shrink-0">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索仓号/取餐码..."
                className="w-full pl-1.5 pr-14 h-7 bg-transparent text-[11px] font-medium text-[#37352F] placeholder:text-[#A8A6A1] outline-none"
              />
              {searchQuery && (
                <div className="absolute right-1 flex items-center gap-0.5">
                  <span className="tabular-nums text-[9px] text-[#006699] font-bold bg-[#eef3fa] px-1 py-0.2 rounded leading-none">
                    <CashRegisterTicker value={`${filteredLockers.length}仓`} />
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[#D3D1CB] hover:text-[#71767B] hover:bg-[#F6F6F4] transition-colors cursor-pointer flex items-center justify-center p-0.5 rounded-full"
                    title="清空"
                  >
                    <span className="material-symbols-outlined text-[13px]">cancel</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. 实时态势紧凑指标条 (收拢单行设计，节省超 40px 垂直高度) */}
      <div className="px-1.5 pt-1.5 animate-intro-up">
        <div className="bg-[#FAF9F7] rounded-[4px] border border-[#d1d5db] px-2 py-1.5 shadow-2xs flex items-center justify-between text-[11px] gap-2">
          {/* 左侧：核心指标流 */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar font-['Hanken_Grotesk'] text-[#334155] shrink-0">
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="text-[#64748b] text-[10px]">总数</span>
              <strong className="tabular-nums text-[#0f172a] text-[11px]"><CashRegisterTicker value={lockers.length} /></strong>
            </div>
            <span className="text-[#E2E2DF]">|</span>
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7]"></span>
              <span className="text-[#64748b] text-[10px]">待取</span>
              <strong className="tabular-nums text-[#0284c7] text-[11px] font-bold">
                <CashRegisterTicker value={counts.ready} />
              </strong>
            </div>
            <span className="text-[#E2E2DF]">|</span>
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]"></span>
              <span className="text-[#64748b] text-[10px]">保温</span>
              <strong className="tabular-nums text-[#b45309] text-[11px] font-bold">
                <CashRegisterTicker value={counts.holding} />
              </strong>
            </div>
            <span className="text-[#E2E2DF]">|</span>
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span>
              <span className="text-[#64748b] text-[10px]">空闲</span>
              <strong className="tabular-nums text-[#047857] text-[11px] font-bold">
                <CashRegisterTicker value={counts.empty} />
              </strong>
            </div>
          </div>

          {/* 右侧：CAN 总线响应率进度条 */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <span className="text-[#64748b] text-[10px]">响应</span>
            <div className="w-14 sm:w-20 h-1.5 rounded-full bg-[#e2e8f0] overflow-hidden">
              <div
                className="h-full bg-[#006699] rounded-full transition-all duration-300"
                style={{ width: '99.8%' }}
              />
            </div>
            <span className="tabular-nums font-bold text-[#006699] text-[10.5px]"><CashRegisterTicker value="99.8%" /></span>
          </div>
        </div>
      </div>

      {/* 3. Main Content: 机柜九宫格 */}
      {activeTab === 'lockers' && (
        <div className="flex-1 flex flex-col gap-2 px-1.5 pt-1.5">
          {/* 3×3 九宫格机柜卡片 */}
          <section className="flex flex-col w-full bg-white rounded-[4px] p-2.5 text-[#1e293b] shadow-2xs border border-[#d1d5db]">
            {/* 机柜顶栏 */}
            <div className="flex items-center justify-between pb-1.5 border-b border-[#f1f3f5] text-[11px] tabular-nums shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
                </span>
                <span className="font-bold tracking-tight text-[#0f172a] truncate">
                  九宫格 · {activeUnit}组
                </span>
                <span className="text-[10px] text-[#A8A6A1] font-sans">
                  聚焦: <CashRegisterTicker value={`${selectedBayNumber}仓`} />
                </span>
              </div>

              {/* 动作: 全开 / 收纳 */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAllReadyBays}
                  className="h-6 px-2 rounded-[3px] bg-[#f0f9ff] border border-[#b9e6fe] hover:bg-[#e0f2fe] text-[#006699] text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer active:scale-95"
                  title="一键弹开全部待取餐格门"
                >
                  <span className="material-symbols-outlined text-[12px]">lock_open</span>
                  <span>全开</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setIsCabinetCollapsed(!isCabinetCollapsed);
                  }}
                  className="h-6 px-2 rounded-[3px] bg-[#f8fafc] border border-[#d1d5db] hover:bg-[#f1f5f9] text-[#475569] text-[10.5px] font-semibold flex items-center gap-0.5 cursor-pointer active:scale-95"
                  title={isCabinetCollapsed ? '展开九宫格' : '收纳九宫格'}
                >
                  <span className="material-symbols-outlined text-[12px]">
                    {isCabinetCollapsed ? 'unfold_more' : 'unfold_less'}
                  </span>
                  <span>{isCabinetCollapsed ? '展开' : '收纳'}</span>
                </button>
              </div>
            </div>

            {/* 收纳折叠状态 */}
            {isCabinetCollapsed ? (
              <div
                onClick={() => {
                  sound.playTick();
                  setIsCabinetCollapsed(false);
                }}
                className="flex items-center justify-between py-2 px-2 text-[11px] text-[#475569] cursor-pointer hover:bg-[#f8fafc] rounded-[4px] transition-colors mt-1"
              >
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]"></span>
                  <span className="text-[#006699] font-bold">{selectedBayNumber}仓</span>
                  <span className="text-[#D3D1CB]">·</span>
                  <span>{lockers.find((l) => l.bayNumber === selectedBayNumber)?.temperature}°C</span>
                </div>
                <div className="flex items-center gap-0.5 text-[#006699] font-bold text-[10.5px]">
                  <span>展开九宫格</span>
                  <span className="material-symbols-outlined text-[13px]">expand_more</span>
                </div>
              </div>
            ) : (
              <div className="w-full pt-1.5">
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 w-full">
                  {displayLockers.map((locker, idx) => renderLockerTile(locker, idx))}
                </div>
              </div>
            )}
          </section>

          {/* 选定仓位快速操作卡片 (极简双字) */}
          {selectedLocker && (
            <motion.div
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="bg-white rounded-[4px] border border-[#d1d5db] p-2.5 shadow-2xs flex flex-col gap-1.5 relative"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#006699] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#006699]"></span>
                  </span>
                  <span className="tabular-nums text-[14px] font-bold text-[#0f172a]">
                    <CashRegisterTicker value={`${selectedLocker.bayNumber}仓`} />
                  </span>
                  <span
                    className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded-[2px] flex items-center gap-1 ${
                      selectedLocker.status === 'ready'
                        ? 'bg-[#e0f2fe] text-[#006699] border border-[#c9d8ec]'
                        : selectedLocker.status === 'holding'
                        ? 'bg-[#fff7ed] text-[#b45309] border border-[#ecd9a8]'
                        : selectedLocker.targetTemp <= 10
                        ? 'bg-[#f0fdfa] text-[#0d9488] border border-[#c9d8ec]'
                        : 'bg-[#f1f5f9] text-[#64748b] border border-[#e2e8f0]'
                    }`}
                  >
                    <span
                      className={`w-1 h-1 rounded-full ${
                        selectedLocker.status === 'ready'
                          ? 'bg-[#006699] animate-pulse'
                          : selectedLocker.status === 'holding'
                          ? 'bg-[#b45309] animate-pulse'
                          : 'bg-[#0d9488]'
                      }`}
                    />
                    <span>
                      {selectedLocker.status === 'ready'
                        ? '待取'
                        : selectedLocker.status === 'holding'
                        ? '保温'
                        : selectedLocker.targetTemp <= 10
                        ? '冷藏'
                        : '空闲'}
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-1 tabular-nums text-[11px] text-[#0f172a] shrink-0">
                  <span className="text-[#64748b]">温湿度:</span>
                  <strong className="text-[#006699] flex items-center gap-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#006699] animate-pulse"></span>
                    <CashRegisterTicker value={`${selectedLocker.temperature}°C`} />
                  </strong>
                  <span className="text-[#D3D1CB]">/</span>
                  <strong className="text-[#047857]"><CashRegisterTicker value={`${selectedLocker.humidity}%`} /></strong>
                </div>
              </div>

              {/* 订单信息 (如有) */}
              {selectedLocker.orderId && (
                <div className="flex items-center justify-between gap-1 bg-[#f8fafc] px-2 py-1 rounded-[3px] border border-[#f1f5f9] text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#64748b]">工单:</span>
                    <span className="tabular-nums font-bold text-[#0f172a]"><CashRegisterTicker value={`#${selectedLocker.orderId}`} /></span>
                  </div>
                  {selectedLocker.pickupCode && (
                    <div className="flex items-center gap-1 ml-auto">
                      <span className="text-[#64748b]">取餐码:</span>
                      <span className="tabular-nums font-bold bg-[#006699] text-white px-1.5 py-0.2 rounded text-[10.5px] shadow-2xs">
                        <CashRegisterTicker value={selectedLocker.pickupCode} />
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 极简双字操作按钮组（从左往右砌筑） */}
              <div
                className={`grid ${
                  selectedLocker.status !== 'empty' && onResetLocker
                    ? 'grid-cols-3'
                    : 'grid-cols-2'
                } gap-1.5 w-full pt-0.5 masonry-row-ltr`}
              >
                {selectedLocker.status !== 'empty' && onResetLocker && (
                  <button
                    type="button"
                    onClick={() => onResetLocker(selectedLocker.bayNumber)}
                    className="h-7 rounded-[3px] border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#5A5854] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    title="重置格位"
                  >
                    <span className="material-symbols-outlined text-[13px]">refresh</span>
                    <span>复位</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveModalLocker(selectedLocker)}
                  className="h-7 rounded-[3px] border border-[#e2e8f0] hover:bg-[#f8fafc] text-[#006699] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  title="查看详情作业"
                >
                  <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                  <span>详情</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRemotePop(selectedLocker.bayNumber)}
                  className="h-7 rounded-[3px] bg-[#a01616] hover:bg-[#881313] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  title="远程开锁"
                >
                  <span className="material-symbols-outlined text-[13px]">lock_open</span>
                  <span>开锁</span>
                </button>
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* 4. Truck & RTK Positioning Tab */}
      {activeTab === 'truck' && (
        <div className="flex-1 flex flex-col gap-2 px-1.5 pt-1.5">
          {/* RTK 定位雷达卡片 */}
          <div className="bg-white p-3 rounded-[6px] border border-[#e5e7eb] shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10b981] animate-ping"></span>
                <span className="text-[13px] font-bold text-[#0f172a]">
                  5G·RTK 车载定位
                </span>
              </div>
              <span className="tabular-nums text-[10px] bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] px-1.5 py-0.2 rounded font-bold">
                FIX 锁定
              </span>
            </div>

            <div className="p-2.5 bg-[#f8fafc] rounded-[4px] border border-[#f1f5f9] space-y-1.5 tabular-nums text-[11px]">
              <div className="flex justify-between text-[#475569]">
                <span>驻车经纬度:</span>
                <span className="text-[#0f172a] font-bold"><CashRegisterTicker value="31.24285° N, 121.46820° E" /></span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>驻合格位:</span>
                <span className="text-[#006699] font-bold">静安大悦城 <CashRegisterTicker value="01" />号站格</span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>定位精度:</span>
                <span className="text-[#047857] font-bold"><CashRegisterTicker value="± 2.4 cm" /></span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>围栏合规:</span>
                <span className="text-[#047857] font-bold">VERIFIED (准许营业)</span>
              </div>
            </div>

            {/* 市电与电池（从左往右砌筑） */}
            <div className="grid grid-cols-2 gap-1.5 text-[11px] masonry-row-ltr">
              <div className="p-2 bg-[#f8fafc] rounded-[4px] border border-[#f1f5f9] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-[#047857]">
                  electric_car
                </span>
                <div>
                  <div className="text-[9.5px] text-[#64748b]">市电接入</div>
                  <div className="font-bold text-[#0f172a]"><CashRegisterTicker value="220V 32A" /> 正常</div>
                </div>
              </div>

              <div className="p-2 bg-[#f8fafc] rounded-[4px] border border-[#f1f5f9] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-[#006699]">
                  battery_charging_full
                </span>
                <div>
                  <div className="text-[9.5px] text-[#64748b]">备用储能</div>
                  <div className="font-bold text-[#006699]"><CashRegisterTicker value="96%" /> (续航<CashRegisterTicker value="8h" />)</div>
                </div>
              </div>
            </div>
          </div>

          {/* 地磁车位感知卡片 */}
          <div className="bg-white p-3 rounded-[6px] border border-[#e5e7eb] shadow-2xs space-y-1.5">
            <div className="flex items-center justify-between font-bold text-[12px] text-[#0f172a]">
              <span>地磁泊位感知</span>
              <span className="text-[10px] text-[#64748b] font-normal tabular-nums">
                LoRaWAN 节点
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px] masonry-row-ltr">
              <div className="p-2 bg-[#f8fafc] rounded-[4px] border border-[#c4dcbc]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0f172a]">P-01 (主格)</span>
                  <span className="text-[9.5px] text-[#047857] font-bold">餐车占用</span>
                </div>
                <div className="text-[9.5px] text-[#64748b] mt-0.5 tabular-nums">
                  信号 -68dBm
                </div>
              </div>

              <div className="p-2 bg-[#f8fafc] rounded-[4px] border border-[#e5e7eb]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0f172a]">P-02 (即停)</span>
                  <span className="text-[9.5px] text-[#006699] font-bold">空闲可泊</span>
                </div>
                <div className="text-[9.5px] text-[#64748b] mt-0.5">限时 15 分钟</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {activeModalLocker && (
          <LockerDetailModal
            key="lockerDetailModal"
            locker={activeModalLocker}
            lockers={lockers}
            orders={orders}
            onClose={() => setActiveModalLocker(null)}
            onSelectLocker={(bay) => {
              const target = lockers.find((l) => l.bayNumber === bay);
              if (target) {
                setActiveModalLocker(target);
                setSelectedBayNumber(bay);
              }
            }}
            onUnlockLocker={handleRemotePop}
            onResetLocker={onResetLocker}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
