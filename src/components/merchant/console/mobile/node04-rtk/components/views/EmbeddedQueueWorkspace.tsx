import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { WaitingQueueItem, DiningTable } from '../../types';
import { TableMetrics } from '../ui/TableDonutChart';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';
import { AnimatedButton } from '../ui/AnimatedButton';

const PRESET_DISHES = [
  { id: 'd1', name: '果木烟熏黑豚炙烤五花', price: 55, station: '炙烤档', spec: '标准份' },
  { id: 'd2', name: '秘制厚切安格斯牛舌', price: 68, station: '炙烤档', spec: '薄切' },
  { id: 'd3', name: '炭烤海苔芝士饭团', price: 22, station: '炙烤档', spec: '双个装' },
  { id: 'd4', name: '黑曜极夜冷萃冰咖', price: 61, station: '水吧', spec: '少冰' },
  { id: 'd5', name: '手捣爆汁青提柠檬茶', price: 26, station: '水吧', spec: '七分甜' },
  { id: 'd6', name: '椰香生酪白桃乌龙', price: 28, station: '水吧', spec: '去冰' },
  { id: 'd7', name: '焦糖海盐巴斯克蛋糕', price: 35, station: '甜品档', spec: '切片' },
  { id: 'd8', name: '宇治抹茶雪顶大福', price: 24, station: '甜品档', spec: '单枚' },
];

interface EmbeddedQueueWorkspaceProps {
  queue: WaitingQueueItem[];
  tables: DiningTable[];
  metrics: TableMetrics;
  onUpdateQueue: React.Dispatch<React.SetStateAction<WaitingQueueItem[]>>;
  onUpdateTables: React.Dispatch<React.SetStateAction<DiningTable[]>>;
  onSwitchToDonut: () => void;
  onClose: () => void;
  onOpenRegisterModal: () => void;
  onSeatQueueItem: (queueId: string, matchedTableId?: string) => void;
  showToast: (msg: string) => void;
}

type QueueFilterType = 'all' | 'small' | 'medium' | 'large' | 'preorder';

export const EmbeddedQueueWorkspace: React.FC<EmbeddedQueueWorkspaceProps> = ({
  queue,
  tables,
  metrics,
  onUpdateQueue,
  onUpdateTables,
  onSwitchToDonut,
  onClose,
  onOpenRegisterModal,
  onSeatQueueItem,
  showToast,
}) => {
  const [filterType, setFilterType] = useState<QueueFilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRotate, setAutoRotate] = useState(true);
  const [expandedDrawers, setExpandedDrawers] = useState<Record<string, boolean>>({ W01: true });
  const [drawerModalItem, setDrawerModalItem] = useState<WaitingQueueItem | null>(null);

  // 顶部视图切换下拉菜单展开状态 (按照图片批注: 改为下拉菜单式)
  const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false);
  const viewDropdownRef = useRef<HTMLDivElement>(null);

  // 类别与桌型筛选下拉菜单状态 (按照图片批注: 改为下拉菜单样式)
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);

  // 加菜弹窗状态 (按照图片批注: 添加加菜按钮)
  const [addDishTargetItem, setAddDishTargetItem] = useState<WaitingQueueItem | null>(null);
  const [selectedDishes, setSelectedDishes] = useState<Record<string, number>>({});

  // 点击外部收起下拉菜单 (视图选择器 & 桌型筛选器)
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (viewDropdownRef.current && !viewDropdownRef.current.contains(e.target as Node)) {
        setIsViewDropdownOpen(false);
      }
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
    };
    if (isViewDropdownOpen || isFilterDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('touchstart', handleClickOutside);
      };
    }
  }, [isViewDropdownOpen, isFilterDropdownOpen]);

  // 队列统计与桌型分类计算
  const stats = useMemo(() => {
    const total = queue.length;
    const small = queue.filter((q) => q.people <= 2).length;
    const medium = queue.filter((q) => q.people >= 3 && q.people <= 4).length;
    const large = queue.filter((q) => q.people >= 5).length;
    const preorder = queue.filter((q) => !!q.preOrder).length;

    const totalWaitingMinutes = queue.reduce((sum, q) => sum + q.waitingMinutes, 0);
    const avgWaitMinutes = total > 0 ? Math.round(totalWaitingMinutes / total) : 0;
    const maxWaitMinutes = total > 0 ? Math.max(...queue.map((q) => q.waitingMinutes)) : 0;
    const totalPeople = queue.reduce((sum, q) => sum + q.people, 0);

    return {
      total,
      small,
      medium,
      large,
      preorder,
      avgWaitMinutes,
      maxWaitMinutes,
      totalPeople,
    };
  }, [queue]);

  // 可分配就绪空闲桌（散座与外摆）
  const readyIdleTables = useMemo(() => {
    return tables.filter((t) => t.status === 'idle');
  }, [tables]);

  // 筛选后的等位队列
  const filteredQueue = useMemo(() => {
    return queue.filter((item) => {
      // 类别筛选
      if (filterType === 'small' && item.people > 2) return false;
      if (filterType === 'medium' && (item.people < 3 || item.people > 4)) return false;
      if (filterType === 'large' && item.people < 5) return false;
      if (filterType === 'preorder' && !item.preOrder) return false;

      // 关键词搜索
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = item.id.toLowerCase().includes(q);
        const matchName = item.customerName.toLowerCase().includes(q);
        const matchPhone = item.phone.toLowerCase().includes(q);
        const matchPref = item.preference.toLowerCase().includes(q);
        if (!matchId && !matchName && !matchPhone && !matchPref) return false;
      }

      return true;
    });
  }, [queue, filterType, searchQuery]);

  // 一键顺号呼叫首位
  const handleCallHead = () => {
    if (queue.length === 0) {
      showToast('当前队列中无等位宾客');
      return;
    }
    const head = queue[0];
    sound.playCompleteChime();
    showToast(`📢 已向首位宾客 [${head.id} ${head.customerName}] 发送微信服务通知与语音叫号广播`);
  };

  // 单人叫号
  const handleCallItem = (item: WaitingQueueItem) => {
    sound.playCompleteChime();
    showToast(`📢 已向 [${item.id} ${item.customerName}] (${item.phone}) 发送短信与语音叫号通知`);
  };

  // 移至队尾（过号延后）
  const handleDelayItem = (itemId: string) => {
    sound.playTick();
    onUpdateQueue((prev) => {
      const idx = prev.findIndex((q) => q.id === itemId);
      if (idx === -1) return prev;
      const item = prev[idx];
      const next = [...prev.slice(0, idx), ...prev.slice(idx + 1), item];
      return next;
    });
    showToast(`已将等位 [${itemId}] 延后至队尾`);
  };

  // 取消等位
  const handleCancelItem = (item: WaitingQueueItem) => {
    sound.playTick();
    onUpdateQueue((prev) => prev.filter((q) => q.id !== item.id));
    showToast(`已取消等位 [${item.id} ${item.customerName}]`);
  };

  // 确认加菜并同步至队列与后厨预点单
  const handleConfirmAddDish = () => {
    if (!addDishTargetItem) return;
    const addedList: string[] = [];
    let addedAmount = 0;
    let addedCount = 0;

    Object.entries(selectedDishes).forEach(([dishId, count]) => {
      if (count <= 0) return;
      const dish = PRESET_DISHES.find((d) => d.id === dishId);
      if (!dish) return;
      addedList.push(`${dish.name} x${count}`);
      addedAmount += dish.price * count;
      addedCount += count;
    });

    if (addedCount === 0) {
      showToast('请先选择要增加的菜品');
      return;
    }

    sound.playCompleteChime();
    onUpdateQueue((prev) =>
      prev.map((item) => {
        if (item.id !== addDishTargetItem.id) return item;
        const currentPreOrder = item.preOrder;
        if (currentPreOrder) {
          return {
            ...item,
            preOrder: {
              ...currentPreOrder,
              dishCount: currentPreOrder.dishCount + addedCount,
              amount: currentPreOrder.amount + addedAmount,
              dishes: [...currentPreOrder.dishes, ...addedList],
            },
          };
        } else {
          return {
            ...item,
            preOrder: {
              dishCount: addedCount,
              amount: addedAmount,
              dishes: addedList,
            },
          };
        }
      })
    );

    showToast(`已为等位 [${addDishTargetItem.id} ${addDishTargetItem.customerName}] 成功加菜 ${addedCount} 道！`);
    setAddDishTargetItem(null);
    setSelectedDishes({});
  };

  return (
    <div className="flex flex-col gap-1.5 p-1.5 animate-intro-up">
      {/* 1. 顶栏内嵌标签与切换器 (改为下拉菜单式与独立操作栏) */}
      <div className="bg-white rounded-[4px] border border-[#d1d5db] shadow-2xs p-2.5 transition-all">
        {/* Row 1: 视图切换下拉菜单 (按照批注: 改为下拉菜单式) 与 右侧关闭按钮 */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F6F6F4] relative">
          {/* 左侧：下拉菜单式视图选择器 */}
          <div className="relative shrink-0" ref={viewDropdownRef}>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setIsViewDropdownOpen((prev) => !prev);
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
                isViewDropdownOpen
                  ? 'border-[#006699] bg-[#eef3fa] text-[#006699]'
                  : 'border-[#E2E2DF]/90 bg-white hover:bg-[#FCFCFB] text-[#37352F]'
              }`}
              title="点击切换工作台视图"
            >
              <span className="material-symbols-outlined text-[14px] text-[#006699] leading-none shrink-0">
                format_list_bulleted
              </span>
              <span className="leading-none">排队</span>
              <span className="tabular-nums text-[9px] bg-[#ea580c] text-white px-1.5 py-0.2 rounded font-bold leading-none">
                <CashRegisterTicker value={`${queue.length}组`} />
              </span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#A8A6A1] transition-transform duration-200 ${
                  isViewDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* 下拉菜单浮层 */}
            {isViewDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 z-50 w-52 bg-white rounded-lg shadow-lg border border-[#E2E2DF]/90 p-1 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 text-left">
                <div className="px-2 py-1 text-[10px] font-semibold text-[#A8A6A1] border-b border-[#F6F6F4] flex items-center justify-between">
                  <span>切换工作台视图</span>
                  <span className="tabular-nums text-[9.5px] text-[#006699]">VIEW</span>
                </div>

                {/* 选项 1: 当前等位队列 */}
                <button
                  type="button"
                  onClick={() => setIsViewDropdownOpen(false)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[4px] bg-[#eef3fa] text-[#006699] text-[11px] font-bold cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[14px]">format_list_bulleted</span>
                    <span>排队列表</span>
                  </div>
                  <span className="tabular-nums text-[9.5px] bg-[#ea580c] text-white px-1.5 py-0.2 rounded font-bold">
                    {queue.length}组
                  </span>
                </button>

                {/* 选项 2: 堂食态势 */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setIsViewDropdownOpen(false);
                    onSwitchToDonut();
                  }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[4px] hover:bg-[#FCFCFB] text-[#5A5854] hover:text-[#111827] text-[11px] font-medium cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[14px] text-[#006699]">liquor</span>
                    <span>堂食实时态势</span>
                  </div>
                  <span className="tabular-nums text-[9.5px] text-[#8A9096] font-bold">
                    {metrics.rate}%
                  </span>
                </button>

                {/* 选项 3: 台位矩阵 */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setIsViewDropdownOpen(false);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[4px] hover:bg-[#FCFCFB] text-[#5A5854] hover:text-[#111827] text-[11px] font-medium cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[14px] text-[#8A9096]">grid_view</span>
                    <span>台位矩阵总览</span>
                  </div>
                  <span className="text-[9.5px] text-[#A8A6A1]">收起</span>
                </button>
              </div>
            )}
          </div>

          {/* 右侧：关闭按钮 (直立标准微交互按钮) */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onClose();
            }}
            title="收起等位独立界面，返回台位视图"
            className="w-7 h-7 rounded-[4px] border border-[#E2E2DF]/80 bg-white hover:bg-[#F6F6F4] text-[#A8A6A1] hover:text-[#5A5854] flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[15px] leading-none">close</span>
          </button>
        </div>

        {/* Row 2: 快捷业务调度条 (字体大小统一，去除冗长文字) */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F6F6F4]">
          <div className="flex items-center gap-1.5 text-[11px] text-[#5A5854] font-medium min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#ea580c] animate-pulse shrink-0"></span>
            <span className="text-[11px] font-medium text-[#5A5854]">
              排队 <span className="tabular-nums text-[#ea580c] font-bold text-[11px]"><CashRegisterTicker value={queue.length} /></span> 组
            </span>
          </div>

          <div className="inline-flex items-center rounded-[4px] border border-[#E2E2DF] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs shrink-0">
            {/* 自动流转开关 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setAutoRotate(!autoRotate);
                showToast(autoRotate ? '已关闭保洁自动流转' : '已开启保洁自动流转入座');
              }}
              title="保洁翻台后是否自动推荐等位入座"
              className={`h-7 px-2 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                autoRotate
                  ? 'bg-[#edf3ec] text-[#1f4230]'
                  : 'bg-white text-[#8A9096] hover:bg-[#FCFCFB]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${autoRotate ? 'bg-[#4d7a45]' : 'bg-[#A8A6A1]'}`} />
              <span className="hidden sm:inline">自动流转</span>
              <span className="sm:hidden">流转</span>
            </button>

            {/* 顺号叫号 */}
            <button
              type="button"
              onClick={handleCallHead}
              className="h-7 px-2.5 bg-white hover:bg-[#fdf6e3] text-[#5A5854] text-[11px] font-bold flex items-center gap-1 active:scale-95 cursor-pointer transition-colors"
              title="顺号呼叫当前队首"
            >
              <span className="material-symbols-outlined text-[13px] text-[#ea580c] leading-none shrink-0">campaign</span>
              <span className="leading-none">叫号</span>
            </button>

            {/* 登记 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onOpenRegisterModal();
              }}
              className="h-7 px-2.5 bg-[#006699] hover:bg-[#005580] text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="登记新等位客流"
            >
              <span className="material-symbols-outlined text-[13px]">person_add</span>
              <span>登记</span>
            </button>
          </div>
        </div>

        {/* 2. 等位运行态势 KPI 核心指标条 (从左往右砌筑，极简双字，纯粹数据聚焦) */}
        <div className="grid grid-cols-4 gap-1.5 mb-2 masonry-row-ltr">
          <div className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db] flex flex-col justify-between">
            <span className="text-[10px] text-[#8A9096] font-medium">排队</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[16px] font-black text-[#ea580c] leading-tight">
                <CashRegisterTicker value={stats.total} />
              </span>
              <span className="text-[9.5px] text-[#8A9096] font-medium">组/<CashRegisterTicker value={`${stats.totalPeople}人`} /></span>
            </div>
          </div>

          <div className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db] flex flex-col justify-between">
            <span className="text-[10px] text-[#8A9096] font-medium">均候</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[16px] font-bold text-[#0f172a] leading-tight">
                <CashRegisterTicker value={stats.avgWaitMinutes} />
              </span>
              <span className="text-[9.5px] text-[#8A9096] font-medium">分</span>
            </div>
          </div>

          <div className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db] flex flex-col justify-between">
            <span className="text-[10px] text-[#8A9096] font-medium">预点</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[16px] font-bold text-[#0f172a] leading-tight">
                <CashRegisterTicker value={stats.preorder} />
              </span>
              <span className="text-[9.5px] text-[#8A9096] font-medium">组</span>
            </div>
          </div>

          <div className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db] flex flex-col justify-between">
            <span className="text-[10px] text-[#8A9096] font-medium">就绪</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[16px] font-bold text-[#059669] leading-tight">
                <CashRegisterTicker value={readyIdleTables.length} />
              </span>
              <span className="text-[9.5px] text-[#8A9096] font-medium">桌</span>
            </div>
          </div>
        </div>

        {/* 4. 队列分类筛选 (按照批注: 改为下拉菜单样式) 与快捷搜索 */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F6F6F4] relative">
          {/* 左侧：下拉菜单式桌型与类别筛选器 */}
          <div className="relative shrink-0" ref={filterDropdownRef}>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setIsFilterDropdownOpen((prev) => !prev);
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-medium shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
                filterType !== 'all'
                  ? 'border-[#006699] bg-[#eef3fa] text-[#006699] font-bold'
                  : 'border-[#E2E2DF] bg-white hover:bg-[#FCFCFB] text-[#37352F]'
              }`}
              title="点击切换桌型与点单状态筛选"
            >
              <span className="material-symbols-outlined text-[14px] text-[#006699] leading-none shrink-0">
                filter_list
              </span>
              <span className="leading-none">
                {filterType === 'all'
                  ? '全部'
                  : filterType === 'small'
                  ? '小桌 1-2人'
                  : filterType === 'medium'
                  ? '中桌 3-4人'
                  : filterType === 'large'
                  ? '大桌 5人+'
                  : '提前点单'}
              </span>
              <span
                className={`tabular-nums text-[9px] px-1.5 py-0.2 rounded-full font-bold leading-none ${
                  filterType !== 'all'
                    ? 'bg-[#006699] text-white'
                    : 'bg-[#F6F6F4] text-[#71767B]'
                }`}
              >
                <CashRegisterTicker
                  value={
                    filterType === 'all'
                      ? stats.total
                      : filterType === 'small'
                      ? stats.small
                      : filterType === 'medium'
                      ? stats.medium
                      : filterType === 'large'
                      ? stats.large
                      : stats.preorder
                  }
                />
              </span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#A8A6A1] transition-transform duration-200 ${
                  isFilterDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* 下拉菜单浮层 */}
            {isFilterDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 z-30 w-44 bg-white rounded-lg shadow-lg border border-[#E2E2DF] p-1 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 text-left">
                <div className="px-2 py-1 text-[9.5px] font-semibold text-[#A8A6A1] border-b border-[#F6F6F4] flex items-center justify-between">
                  <span>选择等位分类</span>
                  <span className="tabular-nums text-[9px] text-[#006699]">FILTER</span>
                </div>
                {[
                  { id: 'all' as QueueFilterType, label: '全部', count: stats.total },
                  { id: 'small' as QueueFilterType, label: '小桌 1-2人', count: stats.small },
                  { id: 'medium' as QueueFilterType, label: '中桌 3-4人', count: stats.medium },
                  { id: 'large' as QueueFilterType, label: '大桌 5人+', count: stats.large },
                  { id: 'preorder' as QueueFilterType, label: '提前点单', count: stats.preorder },
                ].map((opt) => {
                  const isSelected = filterType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        setFilterType(opt.id);
                        setIsFilterDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-[4px] text-[11px] cursor-pointer transition-colors ${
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
                        className={`tabular-nums text-[9.5px] px-1.5 py-0.2 rounded-full ${
                          isSelected
                            ? 'bg-[#006699] text-white font-bold'
                            : 'bg-[#F6F6F4] text-[#8A9096]'
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 右侧：美化搜索框 (统一标高h-7、精致边框、聚焦光晕、匹配计数与清空按钮) */}
          <div className="relative flex items-center flex-1 max-w-[180px] sm:max-w-[220px] bg-white rounded-[6px] border border-[#E2E2DF]/90 shadow-2xs hover:border-[#D3D1CB] focus-within:border-[#006699] focus-within:ring-2 focus-within:ring-[#006699]/15 focus-within:bg-white transition-all group">
            <span className="material-symbols-outlined text-[14px] text-[#A8A6A1] group-focus-within:text-[#006699] pl-2 pointer-events-none transition-colors shrink-0">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索排队号/手机号..."
              className="w-full pl-1.5 pr-14 h-7 bg-transparent text-[11px] font-medium text-[#37352F] placeholder:text-[#A8A6A1] outline-none"
            />
            {searchQuery && (
              <div className="absolute right-1 flex items-center gap-0.5">
                <span className="tabular-nums text-[9px] text-[#006699] font-bold bg-[#eef3fa] px-1 py-0.2 rounded leading-none">
                  {filteredQueue.length}组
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
      </div>

      {/* 5. 独立等位客流卡片流 (Dedicated Queue Stream) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1 text-[11px] font-bold text-[#5A5854]">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px] text-[#006699]">
              format_list_bulleted
            </span>
            <span>排队列表 ({filteredQueue.length})</span>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="bg-white rounded-[8px] border border-[#E2E2DF]/80 p-8 text-center flex flex-col items-center justify-center gap-2 shadow-2xs">
            <div className="w-12 h-12 rounded-full bg-[#FCFCFB] border border-[#E2E2DF] flex items-center justify-center text-[#A8A6A1]">
              <span className="material-symbols-outlined text-[24px]">event_seat</span>
            </div>
            <div className="flex flex-col">
              <strong className="text-[#37352F] text-[13px]">暂无排队</strong>
              <span className="text-[#A8A6A1] text-[11px] mt-0.5">
                到店客流已全部安排入座
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onOpenRegisterModal();
              }}
              className="mt-2 h-7 px-3 rounded-[4px] bg-[#006699] hover:bg-[#005580] text-white text-[11px] font-bold shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[13px]">person_add</span>
              <span>登记</span>
            </button>
          </div>
        ) : (
          <AnimatePresence>
            {filteredQueue.map((item, idx) => {
              const isOverdue = item.waitingMinutes >= 25;
              const isFirst = idx === 0;

              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className={`bg-white rounded-[3px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all hover:shadow-xs ${
                    isFirst
                      ? 'border-[#dcbd7e] ring-1 ring-[#ecd9a8]/60'
                      : 'border-[#E2E2DF]/90'
                  }`}
                >
                  {/* Card Header: 票号、客户姓名、人数、等待时长 */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      {/* 号码牌 (统一高对比度深海工业蓝实心牌，清晰易辨) */}
                      <span className="tabular-nums font-bold px-2 py-0.5 rounded-[4px] text-[11.5px] bg-[#006494] text-white shadow-2xs shrink-0">
                        <CashRegisterTicker value={item.id} />
                      </span>

                      {/* 客户姓名与人数 */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <strong className="text-[#111827] text-[13px] truncate">
                          {item.customerName}
                        </strong>
                        <span className="text-[#71767B] text-[11px] font-semibold">
                          (<CashRegisterTicker value={`${item.people}人`} />)
                        </span>
                        {isFirst && (
                          <span className="px-1.5 py-0.2 rounded bg-[#fdf6e3] text-[#7a4200] text-[9px] font-bold border border-[#ecd9a8] shrink-0">
                            队首
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 等候时长徽标 */}
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-bold flex items-center gap-0.5 border ${
                          isOverdue
                            ? 'bg-[#fdf0ef] text-[#881313] border-[#f0c9c6] animate-pulse'
                            : 'bg-[#FCFCFB] text-[#71767B] border-[#E2E2DF]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[11px]">schedule</span>
                        <span>等候 <CashRegisterTicker value={`${item.waitingMinutes}m`} /></span>
                      </span>
                    </div>
                  </div>

                  {/* Card Body: 手机号、取号时间、偏好桌区、撮合建议 */}
                  <div className="flex items-center justify-between text-[10.5px] text-[#8A9096] border-t border-[#F6F6F4] pt-1.5">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[#5A5854] font-medium"><CashRegisterTicker value={item.phone} /></span>
                      <span>·</span>
                      <span>取号: <CashRegisterTicker value={item.pickupTime} /></span>
                      <span>·</span>
                      <span>偏好: {item.preference}</span>
                    </div>

                    {item.matchedTableId && (
                      <div className="flex items-center gap-1 text-[10px] text-[#006699] font-bold">
                        <span className="material-symbols-outlined text-[11px]">recommend</span>
                        <span>匹配 <CashRegisterTicker value={item.matchedTableId} /> 桌</span>
                      </div>
                    )}

                    {!item.preOrder && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playTick();
                          setSelectedDishes({});
                          setAddDishTargetItem(item);
                        }}
                        className="text-[10px] text-[#006699] hover:bg-[#eef3fa] px-1.5 py-0.5 rounded border border-[#c9d8ec] font-bold flex items-center gap-0.5 cursor-pointer shrink-0 transition-colors"
                        title="录入预点菜品"
                      >
                        <span className="material-symbols-outlined text-[11px]">add</span>
                        <span>预点加菜</span>
                      </button>
                    )}
                  </div>

                  {/* 提前点餐状态条 (菜品使用抽屉表单样式显示 - 结构化清单与展开抽屉) */}
                  {item.preOrder && (() => {
                    const isDrawerOpen = expandedDrawers[item.id] ?? (item.id === 'W01');
                    return (
                      <div className="rounded-[6px] border border-[#E2E2DF]/90 bg-[#FCFCFB]/70 overflow-hidden shadow-2xs transition-all">
                        {/* 抽屉表单头部触发展开条 */}
                        <div
                          onClick={() => {
                            sound.playTick();
                            setExpandedDrawers((prev) => ({
                              ...prev,
                              [item.id]: !isDrawerOpen,
                            }));
                          }}
                          className="flex items-center justify-between px-2.5 py-1.5 cursor-pointer hover:bg-[#F6F6F4]/70 transition-colors select-none"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="material-symbols-outlined text-[14px] text-[#006699] shrink-0">
                              restaurant_menu
                            </span>
                            <span className="text-[11px] font-bold text-[#37352F] shrink-0">
                              预点备餐清单
                            </span>
                            <span className="tabular-nums text-[9px] px-1.5 py-0.2 rounded bg-[#eef3fa] text-[#006699] border border-[#c9d8ec] font-bold shrink-0">
                              <CashRegisterTicker value={`${item.preOrder.dishCount}道`} />
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-[#fdf6e3] text-[#8f4d00] text-[9px] font-medium border border-[#ecd9a8] flex items-center gap-0.5 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00] animate-pulse"></span>
                              <span>制作中</span>
                            </span>

                            {/* 按照图片批注: 添加加菜按钮 */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sound.playTick();
                                setSelectedDishes({});
                                setAddDishTargetItem(item);
                              }}
                              className="h-5 px-1.5 rounded-[4px] bg-[#006699] hover:bg-[#005580] text-white text-[9.5px] font-bold flex items-center gap-0.5 shadow-2xs active:scale-95 transition-all cursor-pointer shrink-0 ml-0.5"
                              title="为预点单添加加菜"
                            >
                              <span className="material-symbols-outlined text-[11px] leading-none">add</span>
                              <span className="leading-none">加菜</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <strong className="tabular-nums text-[#006699] font-bold text-[12px]">
                              <CashRegisterTicker value={`¥${item.preOrder.amount.toFixed(2)}`} />
                            </strong>
                            <span className="text-[10px] text-[#A8A6A1] font-medium">
                              {isDrawerOpen ? '收起' : '抽屉表单'}
                            </span>
                            <span
                              className={`material-symbols-outlined text-[15px] text-[#A8A6A1] transition-transform duration-200 ${
                                isDrawerOpen ? 'rotate-180' : ''
                              }`}
                            >
                              expand_more
                            </span>
                          </div>
                        </div>

                        {/* 抽屉表单详细清单 (Drawer Form Table) */}
                        {isDrawerOpen && (
                          <div className="p-2 border-t border-[#E2E2DF]/90 bg-white flex flex-col gap-1.5 animate-intro-down">
                            {/* 表单标头 */}
                            <div className="grid grid-cols-12 gap-1 text-[9.5px] font-bold text-[#A8A6A1] border-b border-[#F6F6F4] pb-1 px-1">
                              <span className="col-span-6">菜品品名</span>
                              <span className="col-span-2 text-center">规格</span>
                              <span className="col-span-2 text-center">档口</span>
                              <span className="col-span-2 text-right">小计</span>
                            </div>

                            {/* 表单明细条目 */}
                            <div className="flex flex-col gap-1">
                              {item.preOrder.dishes.map((dishStr, dIdx) => {
                                const parts = dishStr.split(' ');
                                const dishName = parts[0] || dishStr;
                                const dishSpec = parts[1] || 'x1';
                                const presetMatch = PRESET_DISHES.find((p) => p.name === dishName);
                                const countMultiplier = parseInt(dishSpec.replace('x', ''), 10) || 1;
                                const station = presetMatch ? presetMatch.station : (dIdx === 0 ? '炙烤档' : '水吧');
                                const price = presetMatch ? `¥${(presetMatch.price * countMultiplier).toFixed(2)}` : (dIdx === 0 ? '¥55.00' : '¥61.00');

                                return (
                                  <div
                                    key={dIdx}
                                    className="grid grid-cols-12 gap-1 items-center px-1.5 py-1 rounded-[4px] bg-[#FCFCFB]/60 hover:bg-[#FCFCFB] text-[10.5px] border border-[#F6F6F4]"
                                  >
                                    <div className="col-span-6 flex items-center gap-1 truncate font-medium text-[#37352F]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#006699] shrink-0"></span>
                                      <span className="truncate">{dishName}</span>
                                    </div>
                                    <div className="col-span-2 text-center tabular-nums text-[#71767B] font-bold text-[10px]">
                                      {dishSpec}
                                    </div>
                                    <div className="col-span-2 text-center">
                                      <span className="text-[9px] px-1 py-0.2 rounded bg-[#F6F6F4] text-[#71767B] font-medium">
                                        {station}
                                      </span>
                                    </div>
                                    <div className="col-span-2 text-right tabular-nums text-[#0f172a] font-bold text-[10.5px]">
                                      {price}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* 抽屉表单底栏说明 */}
                            <div className="flex items-center justify-between pt-1 border-t border-[#F6F6F4] text-[9.5px] text-[#8A9096] px-0.5">
                              <div className="flex items-center gap-2">
                                <span className="flex items-center gap-1 text-[#8A9096]">
                                  <span className="material-symbols-outlined text-[12px] text-[#2b593f]">check_circle</span>
                                  <span>备餐中 · 自动挂单</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    sound.playTick();
                                    setSelectedDishes({});
                                    setAddDishTargetItem(item);
                                  }}
                                  className="text-[#006699] hover:underline font-bold flex items-center gap-0.5 cursor-pointer text-[10px]"
                                >
                                  <span className="material-symbols-outlined text-[11px]">add</span>
                                  <span>加菜</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDrawerModalItem(item);
                                }}
                                className="text-[#006699] hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>查看完整抽屉</span>
                                <span className="material-symbols-outlined text-[11px]">open_in_new</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 操作按钮区: 收拢归一 连体分组操作栏 */}
                  <div className="flex items-center justify-between pt-1 border-t border-[#F6F6F4]">
                    {/* 左侧次级操作: 延后 / 取消 连体条 */}
                    <div className="inline-flex items-center rounded-[4px] border border-[#E2E2DF] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleDelayItem(item.id)}
                        className="h-7 px-2.5 text-[#71767B] hover:bg-[#FCFCFB] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        title="过号移至队尾"
                      >
                        <span className="material-symbols-outlined text-[13px] text-[#A8A6A1]">update</span>
                        <span>延后</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelItem(item)}
                        className="h-7 px-2.5 text-[#8A9096] hover:bg-[#fdf0ef] hover:text-[#a01616] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        title="取消此排队"
                      >
                        <span className="material-symbols-outlined text-[13px] leading-none">close</span>
                        <span>取消</span>
                      </button>
                    </div>

                    {/* 右侧核心调度: 叫号 / 入座 连体条 */}
                    <div className="inline-flex items-center rounded-[4px] border border-[#cbd5e1] overflow-hidden divide-x divide-[#E2E2DF] bg-white shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleCallItem(item)}
                        className="h-7 px-2.5 bg-white hover:bg-[#fdf6e3] text-[#5A5854] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="呼叫该组顾客"
                      >
                        <span className="material-symbols-outlined text-[13px] text-[#ea580c] leading-none shrink-0">campaign</span>
                        <span className="leading-none">叫号</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          sound.playTick();
                          onSeatQueueItem(item.id, item.matchedTableId);
                        }}
                        className="h-7 px-3 bg-[#006699] hover:bg-[#005580] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors active:scale-98"
                        title="安排入座就餐"
                      >
                        <span className="material-symbols-outlined text-[13px]">login</span>
                        <span>入座</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* 预点餐全景抽屉表单弹层 (Side / Bottom Drawer Form Modal) */}
      <AnimatePresence>
        {drawerModalItem && drawerModalItem.preOrder && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerModalItem(null)}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 280 }}
              className="relative z-10 w-full max-w-[440px] bg-white rounded-t-[14px] sm:rounded-[12px] shadow-2xl border border-[#E2E2DF] p-4 flex flex-col gap-3 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                <div className="flex items-center gap-2">
                  <span className="tabular-nums font-bold px-2 py-0.5 rounded bg-[#006494] text-white text-[11px] shadow-2xs">
                    {drawerModalItem.id}
                  </span>
                  <strong className="text-[#111827] text-[14px]">
                    {drawerModalItem.customerName} · 预点餐单抽屉
                  </strong>
                  <span className="text-[#8A9096] text-[11px]">
                    ({drawerModalItem.people}人位)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerModalItem(null)}
                  className="w-7 h-7 rounded-[6px] border border-[#E2E2DF] hover:bg-[#F6F6F4] flex items-center justify-center text-[#A8A6A1] hover:text-[#5A5854] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>

              {/* 抽屉表单清单明细 */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] text-[#8A9096] bg-[#FCFCFB] p-2 rounded-[6px] border border-[#F6F6F4]">
                  <span>取号时间: {drawerModalItem.pickupTime}</span>
                  <span>偏好区域: {drawerModalItem.preference}</span>
                  <span className="text-[#8f4d00] font-bold">制作中</span>
                </div>

                <div className="border border-[#E2E2DF] rounded-[6px] overflow-hidden">
                  <div className="grid grid-cols-12 gap-1 bg-[#F6F6F4]/90 text-[#8A9096] font-bold text-[10px] p-2 border-b border-[#E2E2DF]">
                    <span className="col-span-6">预点菜品</span>
                    <span className="col-span-2 text-center">规格</span>
                    <span className="col-span-2 text-center">后厨工位</span>
                    <span className="col-span-2 text-right">金额</span>
                  </div>
                  {drawerModalItem.preOrder.dishes.map((dishStr: string, idx: number) => {
                    const parts = dishStr.split(' ');
                    const dishName = parts[0] || dishStr;
                    const dishSpec = parts[1] || 'x1';
                    const station = idx === 0 ? '炙烤档' : '水吧';
                    const price = idx === 0 ? '¥55.00' : '¥61.00';
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-1 items-center p-2 text-[11.5px] border-b border-[#F6F6F4] last:border-b-0"
                      >
                        <span className="col-span-6 font-bold text-[#37352F] truncate">{dishName}</span>
                        <span className="col-span-2 text-center tabular-nums text-[#71767B] font-bold">{dishSpec}</span>
                        <span className="col-span-2 text-center text-[10px] text-[#71767B] bg-[#FCFCFB] px-1 py-0.5 rounded border border-[#F6F6F4]">{station}</span>
                        <span className="col-span-2 text-right tabular-nums font-bold text-[#0f172a]">{price}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between bg-[#eef3fa]/80 border border-[#c9d8ec]/80 p-2.5 rounded-[6px] text-[11.5px]">
                  <span className="text-[#006699] font-bold">预点单消费总计</span>
                  <strong className="tabular-nums text-[#006699] font-bold text-[14px]">
                    ¥{drawerModalItem.preOrder.amount.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* 抽屉底部操作 */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F6F6F4]">
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    showToast(`已向后厨重发 [${drawerModalItem.id}] 备餐预制飞单`);
                  }}
                  className="h-7.5 px-3 rounded-[6px] bg-white border border-[#E2E2DF] text-[#5A5854] hover:bg-[#FCFCFB] text-[11px] font-bold shadow-2xs cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px]">print</span>
                  <span>补打飞单</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setDrawerModalItem(null);
                    onSeatQueueItem(drawerModalItem.id, drawerModalItem.matchedTableId);
                  }}
                  className="h-7.5 px-3 rounded-[6px] bg-white hover:bg-[#eef3fa] border border-[#006699] text-[#006699] text-[11px] font-bold shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[13px] text-[#006699]">login</span>
                  <span>安排入座</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
