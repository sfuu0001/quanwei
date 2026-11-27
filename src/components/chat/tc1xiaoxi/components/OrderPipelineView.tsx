import React, { useState, useEffect } from 'react';
import {
  Order,
  calculateAggregates,
  filterOrders,
  PipelineFilter,
  getFsmBadgeClass,
  getFsmDotColor,
  getFsmShortLabel,
} from '../utils/order-pipeline';

const AnimatedPrice: React.FC<{ value: number; refreshSignal?: number }> = ({
  value,
  refreshSignal = 0,
}) => {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    let frameId: number;
    const duration = 480;
    const startTime = performance.now();
    const startVal = Math.max(0, Math.floor(value * 0.45));

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startVal + (value - startVal) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, refreshSignal]);

  return (
    <span
      key={`price-${value}-${refreshSignal}`}
      className="tabular-nums font-bold text-[14px] text-[#111827] leading-tight cash-roll-num animate-price-roll inline-block font-amount"
    >
      ¥{displayValue}
    </span>
  );
};

interface OrderPipelineViewProps {
  orders: Order[];
  refreshSignal?: number;
  onTriggerStatusRefresh?: () => void;
  onCompleteOrder: (orderId: string) => void;
  onBatchComplete: () => void;
  onOpenEdit: (order: Order) => void;
  onOpenPrint: (order: Order) => void;
  onOpenPTT: (orderTitle?: string) => void;
  onTriggerAction: (actionType: string, order: Order) => void;
  onOpenFsmModal: (order: Order) => void;
  /** 宿主回调：卡片点击 → 打开订单会话（由入口透传） */
  onOpenOrderChat?: (orderId: string) => void;
  /** 宿主回调：点击工况徽标 → 宿主追踪该订单（由入口透传） */
  onTrackOrder?: (orderId: string) => void;
  /** 档2 接线：宿主真实餐车列表（缺省回退源码 TRUCKS） */
  trucks?: { id: string; shortName: string; name: string }[];
  /** 档2 接线：车务批处理入口显隐（顾客视角隐藏「一键划全单」） */
  showOpsActions?: boolean;
}

const TRUCKS = [
  {
    id: '黑曜石 01 号',
    shortName: '01号车',
    name: '黑曜石 01 号流动餐车 · 西藏北路曲阜路交叉口 · …',
  },
  {
    id: '黑曜石 02 号',
    shortName: '02号车',
    name: '黑曜石 02 号流动餐车 · 静安大悦城北座办公楼连廊',
  },
  {
    id: '黑曜石 03 号',
    shortName: '03号车',
    name: '黑曜石 03 号流动餐车 · 苏河湾万象天地西里广场',
  },
  {
    id: '黑曜石 04 号',
    shortName: '04号车',
    name: '黑曜石 04 号流动餐车 · 汉中路光复路口 · 静安国…',
  },
];

const STATUSES: Array<{
  value: 'cooking' | 'delivering' | 'ready' | 'completed';
  emoji: string;
  title: string;
  label: string;
}> = [
  {
    value: 'cooking',
    emoji: '🔥',
    title: '现烤制作中 (Preparing) value: cooking',
    label: '制作中',
  },
  {
    value: 'delivering',
    emoji: '⚡',
    title: '专送骑手配送中 (Delivering) value: delivering',
    label: '配送中',
  },
  {
    value: 'ready',
    emoji: '⏱',
    title: '待自提/就餐 (Ready) value: ready',
    label: '待就餐',
  },
  {
    value: 'completed',
    emoji: '🛡',
    title: '订单已履约送达 (Completed)',
    label: '已送达',
  },
];

export const OrderPipelineView: React.FC<OrderPipelineViewProps> = ({
  orders,
  refreshSignal,
  onTriggerStatusRefresh,
  onCompleteOrder,
  onBatchComplete,
  onOpenEdit,
  onOpenPrint,
  onOpenPTT,
  onTriggerAction,
  onOpenFsmModal,
  onOpenOrderChat,
  onTrackOrder,
  trucks,
  showOpsActions = true,
}) => {
  const [selectedChannel, setSelectedChannel] = useState<'全部' | '堂食' | '专送' | '保温格'>('全部');
  const [searchQuery, setSearchQuery] = useState('');
  /** 档2 接线：车筛选列表用宿主真实餐车，缺省回退源码 TRUCKS */
  const truckList = trucks && trucks.length > 0 ? trucks : TRUCKS;
  const [activeFilter, setActiveFilter] = useState<PipelineFilter>({
    type: 'all',
    value: 'all',
    label: '全部',
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // 状态刷新脉冲动效跟踪
  const [pulsingOrderIds, setPulsingOrderIds] = useState<Record<string, number>>({});
  const prevOrderStatusesRef = React.useRef<Record<string, string>>({});
  const isFirstRender = React.useRef(true);

  // 监听并侦测单个或批量订单状态变更，触发脉冲渲染
  React.useEffect(() => {
    const currentStatuses: Record<string, string> = {};
    const newlyPulsing: Record<string, number> = {};

    orders.forEach((order) => {
      const key = `${order.fsmStatus}_${order.status}_${order.progressRatio.current}_${order.isOvertime}`;
      currentStatuses[order.id] = key;

      const prevKey = prevOrderStatusesRef.current[order.id];
      if (!isFirstRender.current && prevKey !== undefined && prevKey !== key) {
        newlyPulsing[order.id] = Date.now();
      }
    });

    prevOrderStatusesRef.current = currentStatuses;
    isFirstRender.current = false;

    if (Object.keys(newlyPulsing).length > 0) {
      setPulsingOrderIds((prev) => ({ ...prev, ...newlyPulsing }));
      const timer = setTimeout(() => {
        setPulsingOrderIds((prev) => {
          const next = { ...prev };
          Object.keys(newlyPulsing).forEach((id) => delete next[id]);
          return next;
        });
      }, 2600);
      return () => clearTimeout(timer);
    }
  }, [orders]);

  // 全局刷新信号触发时，对当前所有卡片触发波浪脉冲
  React.useEffect(() => {
    if (!refreshSignal) return;
    const allPulsing: Record<string, number> = {};
    orders.forEach((o) => {
      allPulsing[o.id] = Date.now();
    });
    setPulsingOrderIds(allPulsing);
    const timer = setTimeout(() => {
      setPulsingOrderIds({});
    }, 2600);
    return () => clearTimeout(timer);
  }, [refreshSignal, orders]);

  const aggregates = calculateAggregates(orders);
  const filteredOrders = filterOrders(orders, selectedChannel, searchQuery, activeFilter);

  return (
    <div className="flex flex-col w-full text-[#111827] max-w-2xl mx-auto pb-4">
      {/* 顶部工控机房状态与控制坞 */}
      <section className="pt-[6px] px-[5px] pb-1 flex flex-col gap-2">
        {/* 标头状态行 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#3f4a5b] animate-ping shadow-[0_0_8px_rgba(0,100,148,0.8)] shrink-0"></span>
            <span className="text-[11px] font-bold text-[#5A5854]">实时遥测流水分发中枢</span>
            <span className="text-[10px] text-[#A8A6A1] tabular-nums hidden sm:inline">RTK 差分链路 10Hz</span>
          </div>
          {onTriggerStatusRefresh && (
            <button
              type="button"
              onClick={onTriggerStatusRefresh}
              className="flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#eef3fa] text-[#3f4a5b] border border-[#8a99ad]/60 text-[10px] font-bold hover:bg-[#dbe6f5]/70 transition-all cursor-pointer shadow-2xs active:scale-95"
              title="点击手动触发工控状态刷新脉冲动画"
            >
              <span className="material-symbols-outlined text-[13px] animate-pulse text-[#3f4a5b]">radar</span>
              <span>遥测脉冲刷新</span>
            </button>
          )}
        </div>

        {/* 聚合指标胶囊栏 - 微型进度比例条 (左向右砌筑卡片效果) */}
        <div className="grid grid-cols-4 gap-1.5">
          {/* 待制备 */}
          <div 
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] animate-fade-in-left shadow-2xs hover:shadow-xs transition-all duration-300"
            style={{ animationDelay: '0ms' }}
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[10px] text-[#8A9096] font-medium">待制备</span>
              <span
                key={`kpi-pending-${aggregates.pending}-${refreshSignal}`}
                className="tabular-nums font-bold text-[13px] text-[#3f4a5b] leading-none cash-roll-num animate-price-roll inline-block"
              >
                {String(aggregates.pending).padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-[#F6F6F4] h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                key={`pending-bar-${refreshSignal}`}
                className="bg-[#3f4a5b] h-full rounded-[3px] transition-all duration-700 ease-out animate-bar-inject animate-shimmer-bar"
                style={{ width: `${Math.min(100, aggregates.pending * 12)}%` }}
              ></div>
            </div>
          </div>

          {/* 烹饪中 */}
          <div 
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] animate-fade-in-left shadow-2xs hover:shadow-xs transition-all duration-300"
            style={{ animationDelay: '80ms' }}
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[10px] text-[#8A9096] font-medium">烹饪中</span>
              <span
                key={`kpi-cooking-${aggregates.cooking}-${refreshSignal}`}
                className="tabular-nums font-bold text-[13px] text-[#37352F] leading-none cash-roll-num animate-price-roll inline-block"
              >
                {String(aggregates.cooking).padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-[#F6F6F4] h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                key={`cooking-bar-${refreshSignal}`}
                className="bg-[#c26d00] h-full rounded-[3px] transition-all duration-700 ease-out animate-bar-inject animate-shimmer-bar"
                style={{ width: `${Math.min(100, aggregates.cooking * 8)}%` }}
              ></div>
            </div>
          </div>

          {/* 配送中 */}
          <div 
            className="bg-white p-1.5 rounded-[3px] flex flex-col items-center border border-[#D3D1CB] animate-fade-in-left shadow-2xs hover:shadow-xs transition-all duration-300"
            style={{ animationDelay: '160ms' }}
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[10px] text-[#8A9096] font-medium">配送中</span>
              <span
                key={`kpi-delivery-${aggregates.delivery}-${refreshSignal}`}
                className="tabular-nums font-bold text-[13px] text-[#1a4d88] leading-none cash-roll-num animate-price-roll inline-block"
              >
                {String(aggregates.delivery).padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-[#F6F6F4] h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                key={`delivery-bar-${refreshSignal}`}
                className="bg-[#1c5598] h-full rounded-[3px] transition-all duration-700 ease-out animate-bar-inject animate-shimmer-bar"
                style={{ width: `${Math.min(100, aggregates.delivery * 15)}%` }}
              ></div>
            </div>
          </div>

          {/* 超时 */}
          <div 
            className="bg-[#fdf0ef]/50 p-1.5 rounded-[3px] flex flex-col items-center border border-[#e5aba6] animate-fade-in-left shadow-2xs hover:shadow-xs transition-all duration-300"
            style={{ animationDelay: '240ms' }}
          >
            <div className="flex items-center justify-between w-full px-0.5">
              <span className="text-[10px] text-[#a01616] font-bold flex items-center gap-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] animate-pulse"></span>
                超时
              </span>
              <span
                key={`kpi-overtime-${aggregates.overtime}-${refreshSignal}`}
                className="tabular-nums font-bold text-[13px] text-[#a01616] leading-none cash-roll-num animate-price-roll inline-block"
              >
                {String(aggregates.overtime).padStart(2, '0')}
              </span>
            </div>
            <div className="w-full bg-[#f7dcda] h-1 rounded-[3px] mt-1 overflow-hidden relative">
              <div
                key={`overtime-bar-${refreshSignal}`}
                className="bg-gradient-to-r from-[#ba1a1a] via-[#ba1a1a] to-[#a01616] h-full rounded-[3px] transition-all duration-700 ease-out animate-bar-inject relative overflow-hidden"
                style={{ width: aggregates.overtime > 0 ? '100%' : '0%' }}
              >
                {aggregates.overtime > 0 && (
                  <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/65 to-transparent animate-urgent-sweep" />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 搜索微构件 + 右侧筛选器 (交互动效升级) */}
        <div className="flex items-center gap-1.5 relative">
          <div className="group flex-1 flex items-center bg-white px-2.5 h-8 rounded-[3px] border border-[#D3D1CB] gap-1.5 shadow-2xs transition-all duration-300 focus-within:ring-2 focus-within:ring-[#3f4a5b]/30 focus-within:border-[#3f4a5b]">
            <span className="material-symbols-outlined text-[#A8A6A1] text-[16px] transition-transform duration-300 group-hover:scale-110 group-focus-within:rotate-12 group-focus-within:text-[#3f4a5b]">search</span>
            <input
              className="bg-transparent w-full text-[#111827] placeholder:text-[#A8A6A1] text-[12px] focus:outline-none"
              placeholder="单号 #UR / 餐车编号 / 座席"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery('')}
                className="text-[#A8A6A1] hover:text-[#71767B] p-0.5 transition-transform active:scale-95"
              >
                <span className="material-symbols-outlined text-[13px]">cancel</span>
              </button>
            ) : (
              <span className="tabular-nums text-[9px] font-bold px-1 py-0.2 bg-[#F6F6F4] border border-[#E2E2DF] text-[#8A9096] rounded-[3px]">
                ⌘K
              </span>
            )}
          </div>

          {/* 右侧筛选器按钮与下拉菜单 */}
          <div className="relative">
            <button
              onClick={() => setIsFilterOpen((prev) => !prev)}
              className={`h-8 px-2 bg-white border rounded-[3px] flex items-center gap-1 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer shrink-0 ${
                activeFilter.type !== 'all'
                  ? 'border-[#2b593f] text-[#1f4230] bg-[#edf3ec]/70'
                  : isFilterOpen
                  ? 'border-[#3f4a5b] text-[#3f4a5b]'
                  : 'border-[#D3D1CB] text-[#5A5854] hover:border-[#3f4a5b]'
              }`}
              title="切换餐车与履约工况筛选"
            >
              <span className="material-symbols-outlined text-[15px] text-[#3f4a5b]">tune</span>
              <span className="max-w-[76px] truncate">{activeFilter.label}</span>
              <span
                className="material-symbols-outlined text-[14px] text-[#A8A6A1] transition-transform duration-150"
                style={{ transform: isFilterOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
              >
                expand_more
              </span>
            </button>

            {/* 筛选器下拉面板 */}
            {isFilterOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/20"
                  onClick={() => setIsFilterOpen(false)}
                />
                <div className="absolute right-0 top-9 w-[310px] max-w-[calc(100vw-24px)] bg-white rounded-[3px] border border-[#D3D1CB] shadow-2xl z-50 overflow-hidden text-[11px] divide-y divide-[#D3D1CB]">
                  {/* 全部餐车与订单会话 (All) */}
                  <div className="p-1.5 bg-[#f4f5f7]">
                    <button
                      onClick={() => {
                        setActiveFilter({ type: 'all', value: 'all', label: '全部' });
                        setIsFilterOpen(false);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-[2px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                        activeFilter.type === 'all'
                          ? 'bg-[#3f4a5b] text-white font-bold shadow-xs'
                          : 'bg-white border border-[#D3D1CB] text-[#37352F] hover:bg-[#FCFCFB] font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-bold">✔</span>
                        <span className="truncate font-bold">全部餐车与订单会话 (All)</span>
                      </div>
                      {activeFilter.type === 'all' && (
                        <span className="tabular-nums text-[9px] bg-white/20 text-white px-1.5 py-0.5 rounded-[2px]">
                          当前选中
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Category 1: 驻点流动餐车 (按餐车) 4辆 */}
                  <div className="p-1.5 flex flex-col gap-1">
                    <div className="flex items-center justify-between px-1 py-0.5 text-[#5A5854] font-bold text-[10px] bg-[#F6F6F4]/80 rounded-[2px]">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px] leading-none text-[#71767B]">local_shipping</span>
                        <span>驻点流动餐车 (按餐车)</span>
                      </div>
                      <span className="tabular-nums text-[#8A9096] font-bold">{truckList.length}辆</span>
                    </div>

                    {truckList.map((truck) => {
                      const isSelected =
                        activeFilter.type === 'truck' && activeFilter.value === truck.id;
                      return (
                        <button
                          key={truck.id}
                          onClick={() => {
                            setActiveFilter({
                              type: 'truck',
                              value: truck.id,
                              label: truck.shortName,
                            });
                            setIsFilterOpen(false);
                          }}
                          className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#3f4a5b] text-white font-bold shadow-xs'
                              : 'hover:bg-[#F6F6F4] text-[#5A5854]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate min-w-0 pr-1">
                            <span className="text-[12px] shrink-0">🚚</span>
                            <span className="truncate">{truck.name}</span>
                          </div>
                          {isSelected && (
                            <span className="font-bold shrink-0">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Category 2: 履约工况状态 (按状态) 4类 */}
                  <div className="p-1.5 flex flex-col gap-1">
                    <div className="flex items-center justify-between px-1 py-0.5 text-[#5A5854] font-bold text-[10px] bg-[#F6F6F4]/80 rounded-[2px]">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px] leading-none text-[#71767B]">donut_large</span>
                        <span>履约工况状态 (按状态)</span>
                      </div>
                      <span className="tabular-nums text-[#8A9096] font-bold">4类</span>
                    </div>

                    {STATUSES.map((st) => {
                      const isSelected =
                        activeFilter.type === 'status' && activeFilter.value === st.value;
                      return (
                        <button
                          key={st.value}
                          onClick={() => {
                            setActiveFilter({
                              type: 'status',
                              value: st.value,
                              label: st.label,
                            });
                            setIsFilterOpen(false);
                          }}
                          className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#3f4a5b] text-white font-bold shadow-xs'
                              : 'hover:bg-[#F6F6F4] text-[#5A5854]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate min-w-0 pr-1">
                            <span className="text-[12px] shrink-0">{st.emoji}</span>
                            <span className="truncate">{st.title}</span>
                          </div>
                          {isSelected && (
                            <span className="font-bold shrink-0">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Category 3: 动态状态机链路 (4大阶段) */}
                  <div className="p-1.5 flex flex-col gap-1">
                    <div className="flex items-center justify-between px-1 py-0.5 text-[#5A5854] font-bold text-[10px] bg-[#F6F6F4]/80 rounded-[2px]">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px] leading-none text-[#71767B]">account_tree</span>
                        <span>动态状态机链路 (4大阶段)</span>
                      </div>
                      <span className="tabular-nums text-[#8A9096] font-bold">19态</span>
                    </div>

                    {[
                      { value: '制作链路', emoji: '🍳', title: '制作链路 (现制/炙烤/出炉等)', label: '制作链路' },
                      { value: '配送链路', emoji: '🛵', title: '配送链路 (配送/转派/自送等)', label: '配送链路' },
                      { value: '终态', emoji: '🛡', title: '终态 (妥投存证/工单结清)', label: '终态' },
                      { value: '异常', emoji: '⚠️', title: '异常 (终止/拒单/退款驳回)', label: '异常' },
                    ].map((fsmCat) => {
                      const isSelected =
                        activeFilter.type === 'status' && activeFilter.value === fsmCat.value;
                      return (
                        <button
                          key={fsmCat.value}
                          onClick={() => {
                            setActiveFilter({
                              type: 'status',
                              value: fsmCat.value,
                              label: fsmCat.label,
                            });
                            setIsFilterOpen(false);
                          }}
                          className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#3f4a5b] text-white font-bold shadow-xs'
                              : 'hover:bg-[#F6F6F4] text-[#5A5854]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate min-w-0 pr-1">
                            <span className="text-[12px] shrink-0">{fsmCat.emoji}</span>
                            <span className="truncate">{fsmCat.title}</span>
                          </div>
                          {isSelected && (
                            <span className="font-bold shrink-0">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 全渠道过滤胶囊 */}
        <div className="flex items-center gap-3 justify-start overflow-x-auto pb-1 no-scrollbar border-b border-[#E2E2DF]/80 px-0.5 pt-1">
          {(
            [
              { key: '全部', count: 29 },
              { key: '堂食', count: 12 },
              { key: '专送', count: '09' },
              { key: '保温格', count: '07' },
            ] as const
          ).map((tab) => {
            const isActive = selectedChannel === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setSelectedChannel(tab.key as typeof selectedChannel)}
                className={`pb-1.5 px-1 shrink-0 text-[11px] flex items-center gap-1.5 transition-all cursor-pointer relative font-medium ${
                  isActive
                    ? 'text-[#3f4a5b] font-bold'
                    : 'text-[#71767B] hover:text-[#111827]'
                }`}
              >
                <span>{tab.key}</span>
                <span className={`tabular-nums text-[9px] px-1 py-0.2 rounded-full ${isActive ? 'bg-[#3f4a5b]/10 text-[#3f4a5b]' : 'bg-[#F6F6F4] text-[#8A9096]'}`}>
                  {tab.count}
                </span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#3f4a5b] rounded-full"></span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 会话流水核心矩阵：订单卡片流 */}
      <section className="flex flex-col gap-0 my-0 px-[5px]">
        {filteredOrders.length === 0 ? (
          <div className="bg-white border border-[#D3D1CB] rounded-[3px] p-6 text-center text-[#8A9096] text-xs flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[#A8A6A1] text-[28px]">search_off</span>
            <span>无匹配流水单据，请调整过滤条件</span>
          </div>
        ) : (
          <div className="bg-white rounded-[3px] border border-[#D3D1CB] overflow-hidden divide-y divide-[#F6F6F4] shadow-xs">
            {filteredOrders.map((order, index) => {
              const isPulsing = Boolean(pulsingOrderIds[order.id]);
              return (
                <div
                  key={order.id}
                  className={`flex overflow-hidden relative transition-all hover:bg-[#FCFCFB]/50 cursor-pointer ${
                    isPulsing
                      ? 'animate-card-pulse border-y border-[#3f4a5b]/30 z-10'
                      : 'animate-fade-in-up'
                  }`}
                  onClick={() => onOpenOrderChat?.(order.id)}
                  style={{ animationDelay: isPulsing ? '0ms' : `${index * 50}ms` }}
                  id={`card-wrap-${order.id.replace('#', '')}`}
                >
                  {/* 状态刷新脉冲光栅扫描线与状态指示 */}
                  {isPulsing && (
                    <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
                      <div className="animate-scanline" />
                      <div className="absolute top-1.5 right-2 flex items-center gap-1 tabular-nums text-[9px] font-bold text-[#3f4a5b] bg-[#eef3fa]/95 border border-[#8a99ad] px-1.5 py-0.5 rounded-[2px] shadow-xs animate-fade-in-up">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#3f4a5b] animate-ping" />
                        <span>状态已刷新</span>
                      </div>
                    </div>
                  )}

                  {/* 左侧 3px 竖向状态指示锚线（烹饪超时·高亮红，脉冲刷新·工控蓝，或默认透明） */}
                  {order.hasRedAnchor ? (
                    <div className="w-[3px] bg-[#ba1a1a] shrink-0 self-stretch"></div>
                  ) : isPulsing ? (
                    <div className="w-[3px] bg-[#3f4a5b] shrink-0 self-stretch animate-pulse"></div>
                  ) : null}

                <div className="flex-1 flex flex-col min-w-0">
                  {/* 卡片头部主信息行 */}
                  <div className="p-2.5 pb-2.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative w-8 h-8 shrink-0 rounded-[3px] overflow-hidden bg-[#F6F6F4] border border-[#D3D1CB]">
                          <img
                            className="w-full h-full object-cover"
                            alt={order.truckName}
                            src={order.image}
                          />
                          {order.isOvertime ? (
                            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#ba1a1a] animate-ping"></span>
                          ) : order.status === 'delivery' ? (
                            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#1c5598]"></span>
                          ) : order.status === 'cooking' ? (
                            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#c26d00] animate-pulse"></span>
                          ) : order.status === 'completed' ? (
                            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#A8A6A1]"></span>
                          ) : (
                            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#4d7a45]"></span>
                          )}
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-[13px] text-[#111827] truncate">
                              {order.truckName}
                            </span>
                            <span className="tabular-nums text-[10px] text-[#8A9096] font-bold shrink-0">
                              {order.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-[#71767B]">
                            <span
                              className={`font-bold ${
                                order.channel === '专送'
                                  ? 'text-[#174578]'
                                  : order.channel === '保温格'
                                  ? 'text-[#3f4a5b]'
                                  : 'text-[#3f4a5b]'
                              }`}
                            >
                              {order.channelLabel}
                            </span>
                            <span className="text-[#D3D1CB]">|</span>
                            <span className="tabular-nums text-[10px] text-[#71767B] font-bold">
                              {order.time}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 右侧：高度紧凑且严格上下垂直对齐的三列矩阵 (动态状态机标签 | 比率进度环 | 金额与状态) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* 第 1 列：动态状态机标签 (固定宽 58px 居中对齐) */}
                        <div className="w-[58px] shrink-0 flex items-center justify-center">
                          {/* 恢复源包语义：工况徽标 = 打开状态机弹窗（流转动作在弹窗内，经档1 回写宿主）。
                              宿主追踪入口改挂抽屉 track_rider 动作（源包此徽标无追踪语义，勿叠加跳转以免顶掉弹窗） */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenFsmModal(order);
                            }}
                            className={`w-full inline-flex items-center justify-center gap-1 px-1 py-0.5 rounded-[16px] text-[10px] font-bold border transition-all cursor-pointer hover:shadow-2xs active:scale-95 shrink-0 ${
                              isPulsing ? 'animate-badge-pulse ring-2 ring-[#8a99ad]/60 shadow-xs' : ''
                            } ${getFsmBadgeClass(order.fsmStatus)}`}
                            title={`状态机工况: ${order.fsmStatus} (点击流转)`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isPulsing ? 'animate-ping' : 'animate-pulse'
                              }`}
                              style={{ backgroundColor: getFsmDotColor(order.fsmStatus) }}
                            />
                            <span className="font-bold tracking-tight whitespace-nowrap">
                              {getFsmShortLabel(order.fsmStatus)}
                            </span>
                          </button>
                        </div>

                        {/* 第 2 列：比率环与对勾图标 (固定宽 28px 居中对齐) */}
                        <div className="w-[28px] shrink-0 flex items-center justify-center">
                          <div
                            className="relative w-7 h-7 flex items-center justify-center shrink-0"
                            title={`履约进度: ${order.progressRatio.current}/${order.progressRatio.total}`}
                          >
                            <svg
                              key={`ring-${order.id}-${refreshSignal}`}
                              className="w-7 h-7 transform -rotate-90"
                              viewBox="0 0 32 32"
                            >
                              <circle
                                cx="16"
                                cy="16"
                                fill="transparent"
                                r="13"
                                stroke="#e2e2df"
                                strokeWidth="3"
                              ></circle>
                              {order.progressRatio.isCheckmark ? (
                                <circle
                                  cx="16"
                                  cy="16"
                                  r="13"
                                  fill="transparent"
                                  stroke="#2b593f"
                                  strokeDasharray="81.68"
                                  strokeDashoffset="0"
                                  strokeLinecap="round"
                                  strokeWidth="3"
                                  className="animate-ring-inject"
                                  style={{ '--ring-offset': '0' } as React.CSSProperties}
                                ></circle>
                              ) : order.progressRatio.percent ? (
                                <circle
                                  cx="16"
                                  cy="16"
                                  r="13"
                                  fill="transparent"
                                  stroke="#3f4a5b"
                                  strokeDasharray="81.68"
                                  strokeDashoffset={String(81.68 * (1 - order.progressRatio.percent / 100))}
                                  strokeLinecap="round"
                                  strokeWidth="3"
                                  className="animate-ring-inject"
                                  style={
                                    {
                                      '--ring-offset': String(
                                        81.68 * (1 - order.progressRatio.percent / 100)
                                      ),
                                    } as React.CSSProperties
                                  }
                                ></circle>
                              ) : (
                                <circle
                                  cx="16"
                                  cy="16"
                                  r="13"
                                  fill="transparent"
                                  stroke={order.isOvertime ? '#3f4a5b' : '#c26d00'}
                                  strokeDasharray="81.68"
                                  strokeDashoffset={String(
                                    81.68 * (1 - order.progressRatio.current / order.progressRatio.total)
                                  )}
                                  strokeLinecap="round"
                                  strokeWidth="3"
                                  className="animate-ring-inject"
                                  style={
                                    {
                                      '--ring-offset': String(
                                        81.68 * (1 - order.progressRatio.current / order.progressRatio.total)
                                      ),
                                    } as React.CSSProperties
                                  }
                                ></circle>
                              )}
                            </svg>

                            {order.progressRatio.isCheckmark ? (
                              <span className="material-symbols-outlined text-[13px] text-[#2b593f]">
                                check
                              </span>
                            ) : (
                              <span
                                className={`absolute tabular-nums text-[9px] font-bold ${
                                  order.status === 'delivery'
                                    ? 'text-[#174578]'
                                    : order.isOvertime
                                    ? 'text-[#3f4a5b]'
                                    : 'text-[#8f4d00]'
                                }`}
                              >
                                {order.progressRatio.label ||
                                  `${order.progressRatio.current}/${order.progressRatio.total}`}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 第 3 列：金额与状态标注 (极致紧凑固定宽 36px，彻底消除空隙并保持上下对齐) */}
                        <div className="w-[36px] shrink-0 flex flex-col items-end text-right">
                          <AnimatedPrice value={order.price} refreshSignal={refreshSignal} />
                          <span className="tabular-nums text-[9px] text-[#2b593f] font-bold mt-0.5 truncate max-w-full">
                            {order.progressRatio.label ||
                              (order.progressRatio.isCheckmark
                                ? '已备齐'
                                : order.status === 'completed'
                                ? '已闭环'
                                : order.channel)}
                          </span>
                        </div>
                      </div>
                    </div>


                  </div>
                </div>
              </div>
            );
          })}
          </div>
        )}
      </section>

      {/* 底部悬浮快捷交互坞 (工控快捷对讲/批处理) */}
      <aside className="sticky bottom-4 px-3 mt-2 z-40 pointer-events-none">
        <div className="pointer-events-auto bg-white rounded-[3px] p-1.5 flex items-center justify-between border border-[#D3D1CB] shadow-md">
          <div className="flex items-center gap-1.5 pl-1 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#8a99ad] animate-ping shrink-0 shadow-[0_0_6px_rgba(56,189,248,0.8)]"></span>
            <span className="tabular-nums text-[11px] font-bold text-[#111827] truncate">
              通道: 01~03号车联通
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onOpenPTT('全车联通广播')}
              className="h-7 px-2 bg-white border border-[#D3D1CB] text-[#5A5854] rounded-[3px] text-[10px] font-bold flex items-center gap-1 transition-all active:scale-95 hover:bg-[#FCFCFB] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px] text-[#71767B]">mic</span>
              <span>单手对讲</span>
            </button>
            {showOpsActions && (
              <button
                onClick={onBatchComplete}
                className="h-7 px-2.5 bg-[#3f4a5b] hover:bg-[#005077] text-white rounded-[3px] text-[10px] font-bold flex items-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">done_all</span>
                <span>一键划全单</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
