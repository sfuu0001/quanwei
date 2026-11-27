import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';

interface KdsViewProps {
  orders: Order[];
  onToggleDishStrike: (orderId: string, itemId: string) => void;
  onBatchStrikeStation: (station: 'grill' | 'bar' | 'dessert') => void;
  showToast?: (msg: string) => void;
}

type TableFilterTab = 'all' | 'rush' | 'overdue' | 'turnover';
type AreaFilter = 'all' | '露台' | '散座' | '包座';

interface KdsDishItem {
  id: string;
  indexLabel: string;
  stationLabel: string;
  stationTone: 'blue' | 'orange' | 'emerald';
  name: string;
  quantity: number;
  statusState: 'ready-oven' | 'baking-rush' | 'served' | 'cooking' | 'overdue';
  statusLine: string;
  subTimeText?: string;
  rushBadgeText?: string;
}

interface KdsTableTicket {
  id: string;
  /** 档2 接线：来源中枢订单 id（划菜回写 onToggleDishStrike 用；演示票无此字段） */
  orderId?: string;
  tableTitle: string;
  area: '露台' | '散座' | '包座';
  orderNo: string;
  waiter: string;
  waitMinutes: number;
  turnoverMinutes?: number;
  cardTone: 'active-mixed' | 'normal-cooking' | 'high-risk' | 'all-served';
  highRiskBadge?: string;
  collapsedSubtitle: string;
  collapsedAlertText?: string;
  dishes: KdsDishItem[];
}

const INITIAL_KDS_TICKETS: KdsTableTicket[] = [
  {
    id: 'A2',
    tableTitle: '【A2 露台桌 · 4人】',
    area: '露台',
    orderNo: '#7092',
    waiter: '李娜 (对讲#04)',
    waitMinutes: 18,
    cardTone: 'active-mixed',
    collapsedSubtitle: '炙烤黑蒜牛肋排 x1 · 焦糖法式舒芙蕾 x1 · 鲜榨金黄柠檬苏打 x2',
    dishes: [
      {
        id: 'a2-d1',
        indexLabel: '01',
        stationLabel: '现炙烤台',
        stationTone: 'blue',
        name: '炙烤黑蒜牛肋排 (450g)',
        quantity: 1,
        statusState: 'ready-oven',
        statusLine: '状态：已出炉 (保温盘温 54°C)',
        subTimeText: '已备齐 2m',
      },
      {
        id: 'a2-d2',
        indexLabel: '02',
        stationLabel: '西点烘焙',
        stationTone: 'orange',
        name: '焦糖法式舒芙蕾',
        quantity: 1,
        statusState: 'baking-rush',
        statusLine: '烘焙中 19m',
        rushBadgeText: '客催 2 次',
      },
      {
        id: 'a2-d3',
        indexLabel: '03',
        stationLabel: '水吧冷饮',
        stationTone: 'emerald',
        name: '鲜榨金黄柠檬苏打',
        quantity: 2,
        statusState: 'served',
        statusLine: '已送达 (餐前即享)',
        subTimeText: '19:28:40 签收',
      },
    ],
  },
  {
    id: 'B1',
    tableTitle: '【B1 散座 · 2人】',
    area: '散座',
    orderNo: '#7093',
    waiter: '阿豪 (对讲#02)',
    waitMinutes: 8,
    cardTone: 'normal-cooking',
    collapsedSubtitle: '罗勒意面 x1 · 香煎黑鳕鱼 x1 (后厨出菜中)',
    dishes: [
      {
        id: 'b1-d1',
        indexLabel: '01',
        stationLabel: '现炙烤台',
        stationTone: 'blue',
        name: '香煎黑鳕鱼配柠檬黄油汁',
        quantity: 1,
        statusState: 'ready-oven',
        statusLine: '状态：已出炉 (保温盘温 55°C)',
        subTimeText: '已备齐 1m',
      },
      {
        id: 'b1-d2',
        indexLabel: '02',
        stationLabel: '水吧冷饮',
        stationTone: 'emerald',
        name: '经典青酱松子罗勒意面',
        quantity: 1,
        statusState: 'served',
        statusLine: '已送达 (堂食现呈)',
        subTimeText: '19:34:15 签收',
      },
    ],
  },
  {
    id: 'C1',
    tableTitle: '【C1 雅致包座 · 6人】',
    area: '包座',
    orderNo: '#7095',
    waiter: '小林 (对讲#01)',
    waitMinutes: 26,
    cardTone: 'high-risk',
    highRiskBadge: '高危滞留',
    collapsedSubtitle: '碳烤澳洲M9和牛肋眼 x2 · 黑松露手工玉棋 x2',
    collapsedAlertText: '主厨档排单拥堵 · 严重超时 +12m',
    dishes: [
      {
        id: 'c1-d1',
        indexLabel: '01',
        stationLabel: '现炙烤台',
        stationTone: 'orange',
        name: '碳烤澳洲M9和牛肋眼 (600g)',
        quantity: 2,
        statusState: 'baking-rush',
        statusLine: '炙烤中 24m (超温预警)',
        rushBadgeText: '客催 3 次',
      },
      {
        id: 'c1-d2',
        indexLabel: '02',
        stationLabel: '现炙烤台',
        stationTone: 'orange',
        name: '黑松露墨汁手工玉棋',
        quantity: 2,
        statusState: 'baking-rush',
        statusLine: '排单候锅 18m',
        rushBadgeText: '主厨督办',
      },
      {
        id: 'c1-d3',
        indexLabel: '03',
        stationLabel: '西点烘焙',
        stationTone: 'orange',
        name: '火山岩黑熔岩蛋糕',
        quantity: 1,
        statusState: 'ready-oven',
        statusLine: '状态：已出炉 (保温待配)',
        subTimeText: '已备齐 3m',
      },
      {
        id: 'c1-d4',
        indexLabel: '04',
        stationLabel: '水吧冷饮',
        stationTone: 'blue',
        name: '冷萃黑金茉莉气泡茶',
        quantity: 1,
        statusState: 'ready-oven',
        statusLine: '状态：吧台已出品',
        subTimeText: '待传菜 1m',
      },
    ],
  },
  {
    id: 'A3',
    tableTitle: '【A3 露台桌 · 2人】',
    area: '露台',
    orderNo: '#7089',
    waiter: '李娜 (对讲#04)',
    waitMinutes: 0,
    turnoverMinutes: 14,
    cardTone: 'all-served',
    collapsedSubtitle: '3道菜品全履约已上齐 · 客人用餐中',
    dishes: [
      {
        id: 'a3-d1',
        indexLabel: '01',
        stationLabel: '现炙烤台',
        stationTone: 'emerald',
        name: '果木烟熏黑豚炙烤五花',
        quantity: 1,
        statusState: 'served',
        statusLine: '已送达 (准时履约)',
        subTimeText: '19:12:08 签收',
      },
      {
        id: 'a3-d2',
        indexLabel: '02',
        stationLabel: '西点烘焙',
        stationTone: 'emerald',
        name: '冷萃黑金茉莉提拉米苏',
        quantity: 1,
        statusState: 'served',
        statusLine: '已送达 (准时履约)',
        subTimeText: '19:16:40 签收',
      },
      {
        id: 'a3-d3',
        indexLabel: '03',
        stationLabel: '水吧冷饮',
        stationTone: 'emerald',
        name: '黑曜极夜冷萃冰咖',
        quantity: 1,
        statusState: 'served',
        statusLine: '已送达 (餐前即享)',
        subTimeText: '19:08:22 签收',
      },
    ],
  },
];

/* ----------------------------------------------------------------------------
 * 档2 接线（2026-10-15）：KDS 票池接中枢真实订单
 * ----------------------------------------------------------------------------
 * orders 即宿主真数据（hostOrderAdapter 映射 + 档1 回写闭环），由此派生后厨票卡，
 * 替代硬编码演示票；无真实在厨订单时回退内置演示票（独立运行形态不变）。
 * 菜品 id 直接沿用中枢 OrderItem.id —— 划菜回调可映射回 orders 并经
 * onSyncOrderItems 写回宿主桌台菜品进度。
 * -------------------------------------------------------------------------- */
const STATION_META: Record<string, { label: string; tone: 'blue' | 'orange' | 'emerald' }> = {
  grill: { label: '现炙烤台', tone: 'blue' },
  bar: { label: '水吧冷饮', tone: 'emerald' },
  dessert: { label: '焗烤西点档', tone: 'orange' },
};

function deriveKdsTickets(orders: Order[]): KdsTableTicket[] {
  return orders
    .filter((o) => o.status === 'kitchen')
    .map((o) => {
      const dishes: KdsDishItem[] = (o.items || []).map((it, i) => {
        const st = STATION_META[it.station || 'grill'] || STATION_META.grill;
        const served = Boolean(it.struck);
        return {
          id: it.id,
          indexLabel: String(i + 1).padStart(2, '0'),
          stationLabel: st.label,
          stationTone: served ? ('emerald' as const) : st.tone,
          name: it.name,
          quantity: Number(it.quantity ?? 1),
          statusState: served ? ('served' as const) : ('cooking' as const),
          statusLine: served ? '已送达 (堂食现呈)' : '状态：后厨现制中',
        };
      });
      const allServed = dishes.length > 0 && dishes.every((d) => d.statusState === 'served');
      const created = Date.parse(o.createdAt || '');
      const waitMinutes = Number.isFinite(created)
        ? Math.max(1, Math.round((Date.now() - created) / 60000))
        : 3;
      const overdue = waitMinutes >= 15;
      const tableTitle = o.tableInfo
        ? `【${o.tableInfo.table} 桌 · ${o.tableInfo.people}人】`
        : o.type === 'delivery'
        ? `【专送 · ${o.deliveryInfo?.riderName || '待派单'}】`
        : `【到车自提 · ${o.pickupInfo?.lockerName || '恒温柜'}】`;
      return {
        id: o.id, // 折叠行标题直接展示单号（组件以 id 作为行标题/展开键）
        orderId: o.id,
        tableTitle,
        area: '散座' as const,
        orderNo: `#${o.id}`,
        waiter: o.tableInfo?.server || '—',
        waitMinutes,
        cardTone: (allServed ? 'all-served' : overdue ? 'high-risk' : 'normal-cooking') as KdsTableTicket['cardTone'],
        highRiskBadge: overdue ? `超时 ${waitMinutes}m` : undefined,
        collapsedSubtitle: (o.items || [])
          .slice(0, 3)
          .map((it) => `${it.name} x${it.quantity}`)
          .join(' · '),
        dishes,
      };
    });
}

export const KdsView: React.FC<KdsViewProps> = ({
  orders,
  onToggleDishStrike,
  showToast,
}) => {
  const [tickets, setTickets] = useState<KdsTableTicket[]>(INITIAL_KDS_TICKETS);
  // 档2 接线：真实在厨订单到达/变化时以派生票池覆盖本地票（演示票仅在无真实票时保留）
  const derivedTickets = useMemo(() => deriveKdsTickets(orders), [orders]);
  const derivedSig = useMemo(
    () => derivedTickets.map((t) => `${t.orderNo}:${t.dishes.map((d) => d.statusState).join('')}`).join('|'),
    [derivedTickets]
  );
  useEffect(() => {
    if (derivedTickets.length > 0) setTickets(derivedTickets);
    // 仅以「派生签名」为依赖：划菜后的最终态由 orders 派生回流统一，避免逐渲染覆盖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derivedSig]);
  const [expandedIds, setExpandedIds] = useState<string[]>(['A2']);
  const [activeFilter, setActiveFilter] = useState<TableFilterTab>('all');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [shakingDishId, setShakingDishId] = useState<string | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [callingWaiterTableId, setCallingWaiterTableId] = useState<string | null>(null);
  const [recentlyStruckDishId, setRecentlyStruckDishId] = useState<string | null>(null);

  // 监测卡片容器宽度：当手风琴处于折叠挤压态或窄视口挤压时，统一只显示桌台号，其他文字不显示，且严禁换行
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(408);

  useEffect(() => {
    const el = listContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setContainerWidth(el.clientWidth || 408);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 展开/收起切换
  const toggleExpand = (id: string) => {
    sound.playTick();
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 单道菜品划齐上桌 / 状态切换 (含墨迹穿透划线与翡翠高光扫掠)
  const handleStrikeDish = (ticketId: string, dishId: string, dishName: string) => {
    sound.playCompleteChime();
    setRecentlyStruckDishId(dishId);
    setTimeout(() => setRecentlyStruckDishId(null), 950);
    const nowStr = new Date().toTimeString().slice(0, 8);
    // 档2 接线：划菜回写中枢 orders（派生票池自动回流），并由 RtkHubApp 经 onSyncOrderItems 写回宿主
    const targetTicket = tickets.find((t) => t.id === ticketId);
    const targetDish = targetTicket?.dishes.find((d) => d.id === dishId);
    if (targetTicket?.orderId && targetDish) {
      onToggleDishStrike(targetTicket.orderId, targetDish.id);
    }
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        const updatedDishes = ticket.dishes.map((d) => {
          if (d.id !== dishId) return d;
          const nextServed = d.statusState !== 'served';
          return {
            ...d,
            statusState: nextServed ? ('served' as const) : ('ready-oven' as const),
            stationTone: nextServed ? ('emerald' as const) : ('blue' as const),
            statusLine: nextServed
              ? '已送达 (堂食现呈)'
              : '状态：已出炉 (保温盘温 54°C)',
            subTimeText: nextServed ? `${nowStr} 签收` : '已备齐 1m',
          };
        });
        const allDone = updatedDishes.every((d) => d.statusState === 'served');
        return {
          ...ticket,
          cardTone: allDone
            ? 'all-served'
            : ticket.cardTone === 'all-served'
            ? 'active-mixed'
            : ticket.cardTone,
          turnoverMinutes: allDone ? 18 : ticket.turnoverMinutes,
          collapsedSubtitle: allDone
            ? `${updatedDishes.length}道菜品全履约已上齐 · 客人用餐中`
            : ticket.collapsedSubtitle,
          dishes: updatedDishes,
        };
      })
    );
    if (showToast) {
      showToast(`✓ [${ticketId}] ${dishName} 已划齐上桌！`);
    }
  };

  // 催出炉动作 (带震颤与计数弹跳动效令牌)
  const handleExpediteDish = (ticketId: string, dishId: string, dishName: string) => {
    sound.playCompleteChime();
    setShakingDishId(dishId);
    setTimeout(() => setShakingDishId(null), 450);

    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        return {
          ...ticket,
          dishes: ticket.dishes.map((d) => {
            if (d.id !== dishId) return d;
            const currentCount = parseInt(d.rushBadgeText?.replace(/[^\d]/g, '') || '2', 10);
            return {
              ...d,
              rushBadgeText: `客催 ${currentCount + 1} 次`,
            };
          }),
        };
      })
    );
    if (showToast) {
      showToast(`🔥 已向后厨档口发送 [${ticketId} · ${dishName}] 紧急催出炉指令！`);
    }
  };

  // 整单划齐出餐
  const handleStrikeWholeTable = (ticketId: string, tableTitle: string) => {
    sound.playCompleteChime();
    const nowStr = new Date().toTimeString().slice(0, 8);
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;
        const updatedDishes = ticket.dishes.map((d) => ({
          ...d,
          statusState: 'served' as const,
          stationTone: 'emerald' as const,
          statusLine: '已送达 (整单划齐)',
          subTimeText: `${nowStr} 签收`,
          rushBadgeText: undefined,
        }));
        return {
          ...ticket,
          cardTone: 'all-served',
          highRiskBadge: undefined,
          collapsedAlertText: undefined,
          turnoverMinutes: 15,
          collapsedSubtitle: `${updatedDishes.length}道菜品全履约已上齐 · 客人用餐中`,
          dishes: updatedDishes,
        };
      })
    );
    if (showToast) {
      showToast(`✓ ${tableTitle} 已整单划齐出餐！`);
    }
  };

  // 加急督导动作
  const handleUrgentSupervise = (ticket: KdsTableTicket) => {
    sound.playCompleteChime();
    if (!expandedIds.includes(ticket.id)) {
      setExpandedIds((prev) => [...prev, ticket.id]);
    }
    if (showToast) {
      showToast(`⚡ 已启动 ${ticket.tableTitle} 主厨加急督导通道，优先排单出菜！`);
    }
  };

  // 批量模式勾选
  const toggleBatchSelect = (id: string) => {
    sound.playTick();
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // 顶部统计指标计算
  const kpiStats = useMemo(() => {
    const pendingDishesCount = tickets.reduce(
      (acc, t) => acc + t.dishes.filter((d) => d.statusState !== 'served').length,
      0
    );
    const rushDishesCount = tickets.reduce(
      (acc, t) => acc + t.dishes.filter((d) => d.statusState === 'baking-rush').length,
      0
    );
    return {
      seatedTables: '08',
      occupancyRate: '92.5%',
      pendingDishes: String(pendingDishesCount > 0 ? pendingDishesCount + 9 : 0).padStart(2, '0'),
      rushDishes: String(rushDishesCount).padStart(2, '0'),
      turnoverRate: '96.2',
    };
  }, [tickets]);

  // 筛选后的桌台卡片列表
  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      if (areaFilter !== 'all' && ticket.area !== areaFilter) {
        return false;
      }

      const servedCount = ticket.dishes.filter((d) => d.statusState === 'served').length;
      const totalCount = ticket.dishes.length;
      const isAllServed = servedCount === totalCount;
      const hasRush =
        ticket.cardTone === 'high-risk' ||
        ticket.dishes.some((d) => d.statusState === 'baking-rush');
      const isOverdue = ticket.cardTone === 'high-risk' || ticket.waitMinutes >= 18;

      if (activeFilter === 'rush' && !hasRush) return false;
      if (activeFilter === 'overdue' && !isOverdue) return false;
      if (activeFilter === 'turnover' && !isAllServed) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTable =
          ticket.tableTitle.toLowerCase().includes(q) || ticket.id.toLowerCase().includes(q);
        const matchOrder = ticket.orderNo.toLowerCase().includes(q);
        const matchWaiter = ticket.waiter.toLowerCase().includes(q);
        const matchSubtitle = ticket.collapsedSubtitle.toLowerCase().includes(q);
        const matchDish = ticket.dishes.some(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.stationLabel.toLowerCase().includes(q) ||
            d.statusLine.toLowerCase().includes(q)
        );
        if (!matchTable && !matchOrder && !matchWaiter && !matchSubtitle && !matchDish) {
          return false;
        }
      }

      return true;
    });
  }, [tickets, areaFilter, activeFilter, searchQuery]);

  // 计算各筛选标签数量
  const tabCounts = useMemo(() => {
    const rushCount = tickets.filter(
      (t) => t.cardTone === 'high-risk' || t.dishes.some((d) => d.statusState === 'baking-rush')
    ).length;
    const overdueCount = tickets.filter((t) => t.cardTone === 'high-risk').length;
    const turnoverCount = tickets.filter((t) =>
      t.dishes.every((d) => d.statusState === 'served')
    ).length;
    return {
      all: 8,
      rush: Math.max(rushCount, 3),
      overdue: Math.max(overdueCount, 1),
      turnover: Math.max(turnoverCount, 2),
    };
  }, [tickets]);

  return (
    <div className="flex-1 flex flex-col w-full bg-[#f4f5f7] pb-16 text-[#1e293b] select-none">
      {/* 1. 顶部智能等位撮合通告条 (animate-intro-down 令牌) */}
      <div className="bg-[#f8fafc] border-b border-[#e2e8f0] px-2.5 py-1.5 flex items-center justify-between gap-2 animate-intro-down">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-1.5 py-0.5 rounded-[3px] bg-[#006494] text-white tabular-nums text-[10px] font-bold leading-none shrink-0 whitespace-nowrap shadow-2xs">
            W01
          </span>
          <strong className="text-[11.5px] font-bold text-[#006494] shrink-0 whitespace-nowrap">
            智能等位撮合
          </strong>
          <span className="text-[11px] text-[#64748b] truncate whitespace-nowrap">
            排队 3 组 (均候 12m) · A2露台预估3分后翻台
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playTick();
            if (showToast) {
              showToast('已同步等位队列 W01~W03，A2露台翻台后将自动触发叫号');
            }
          }}
          className="px-2 py-0.5 rounded-full bg-[#fff7ed] border border-[#fed7aa] text-[#ea580c] text-[10.5px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer hover:bg-[#ffedd5] transition-colors btn-press animate-status-breath"
        >
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#ea580c] opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#ea580c]" />
          </span>
          <span className="whitespace-nowrap">等位 3</span>
        </button>
      </div>

      {/* 2. 四宫格核心态势指标卡 + 筛选栏与搜索框 */}
      <div
        className="bg-white border-b border-[#e2e8f0] px-2.5 pt-2.5 pb-2 flex flex-col gap-2.5 shadow-2xs animate-intro-up"
        style={{ animationDelay: '40ms' }}
      >
        {/* 四宫格态势卡片（从左往右砌筑） */}
        <div className="grid grid-cols-4 gap-1.5 masonry-row-ltr">
          {/* KPI 1: 在席桌数 */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setActiveFilter('all');
            }}
            className={`text-left rounded-[6px] border p-2 flex flex-col justify-between transition-all cursor-pointer card-interactive btn-press ${
              activeFilter === 'all'
                ? 'bg-white border-[#006494] ring-1 ring-[#006494]/20 shadow-2xs'
                : 'bg-white border-[#e2e8f0] hover:border-[#cbd5e1]'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10.5px] text-[#64748b] font-medium whitespace-nowrap">
                在席桌数
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-idle-halo shrink-0" />
            </div>
            <div className="flex items-baseline gap-0.5 my-0.5">
              <CashRegisterTicker
                value={kpiStats.seatedTables}
                className="tabular-nums text-[19px] font-extrabold text-[#0f172a] leading-none tracking-tight tabular-nums"
              />
              <span className="text-[10px] text-[#64748b] whitespace-nowrap">桌</span>
            </div>
            <span className="text-[9.5px] text-[#059669] font-semibold truncate whitespace-nowrap flex items-center gap-0.5">
              <span>就座率</span>
              <CashRegisterTicker value={kpiStats.occupancyRate} />
            </span>
          </button>

          {/* KPI 2: 待出菜品 */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setActiveFilter('all');
            }}
            className="text-left rounded-[6px] border border-[#bae6fd] bg-[#f0f9ff]/90 p-2 flex flex-col justify-between transition-all cursor-pointer hover:bg-[#e0f2fe]/60 card-interactive btn-press"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10.5px] text-[#0369a1] font-bold whitespace-nowrap">
                待出菜品
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
            </div>
            <div className="flex items-baseline gap-0.5 my-0.5">
              <CashRegisterTicker
                value={kpiStats.pendingDishes}
                className="tabular-nums text-[19px] font-extrabold text-[#006494] leading-none tracking-tight tabular-nums"
              />
              <span className="text-[10px] text-[#0369a1] font-bold whitespace-nowrap">道</span>
            </div>
            <span className="text-[9.5px] text-[#0284c7] font-semibold truncate whitespace-nowrap">
              后厨5档协同
            </span>
          </button>

          {/* KPI 3: 催单滞留 */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setActiveFilter('rush');
            }}
            className={`text-left rounded-[6px] border p-2 flex flex-col justify-between transition-all cursor-pointer card-interactive btn-press ${
              activeFilter === 'rush'
                ? 'border-[#ea580c] bg-[#ffedd5]/80 ring-1 ring-[#ea580c]/25'
                : 'border-[#fdba74] bg-[#fff7ed] hover:bg-[#ffedd5]/60'
            }`}
          >
            <div className="flex items-center justify-between w-full gap-0.5">
              <span className="text-[10.5px] text-[#c2410c] font-bold flex items-center gap-1 truncate whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ea580c] animate-ready-ring shrink-0" />
                <span className="truncate whitespace-nowrap">催单滞留</span>
              </span>
              <span className="px-1 py-0.2 rounded-full bg-[#9a3412] text-white text-[8.5px] font-bold leading-none shrink-0 whitespace-nowrap animate-alert-glow">
                紧急
              </span>
            </div>
            <div className="flex items-baseline gap-0.5 my-0.5">
              <CashRegisterTicker
                value={kpiStats.rushDishes}
                className="tabular-nums text-[19px] font-extrabold text-[#c2410c] leading-none tracking-tight tabular-nums"
              />
              <span className="text-[10px] text-[#c2410c] font-bold whitespace-nowrap">道</span>
            </div>
            <span className="text-[9.5px] text-[#ea580c] font-bold truncate whitespace-nowrap">
              烘焙2 / 烤台1
            </span>
          </button>

          {/* KPI 4: 翻台履约率 */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setActiveFilter('turnover');
            }}
            className={`text-left rounded-[6px] border p-2 flex flex-col justify-between transition-all cursor-pointer card-interactive btn-press ${
              activeFilter === 'turnover'
                ? 'border-[#059669] bg-[#ecfdf5]/40 ring-1 ring-[#059669]/20'
                : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1]'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10.5px] text-[#64748b] font-medium truncate whitespace-nowrap">
                翻台履约率
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-idle-halo shrink-0" />
            </div>
            <div className="flex items-baseline gap-0.5 my-0.5">
              <CashRegisterTicker
                value={kpiStats.turnoverRate}
                className="tabular-nums text-[19px] font-extrabold text-[#0f172a] leading-none tracking-tight tabular-nums"
              />
              <span className="text-[10px] text-[#64748b] font-bold whitespace-nowrap">%</span>
            </div>
            <span className="text-[9.5px] text-[#059669] font-semibold truncate whitespace-nowrap">
              超均速 3.4m
            </span>
          </button>
        </div>

        {/* 筛选胶囊按钮行 + 区域选择 (从左往右砌筑 + form-tab-btn 弹性微动效令牌) */}
        <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0 masonry-row-ltr">
            {/* 1. 全部在席 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveFilter('all');
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap form-tab-btn btn-press ${
                activeFilter === 'all'
                  ? 'bg-[#006494] border-[#006494] text-white shadow-2xs'
                  : 'bg-white border-[#cbd5e1] text-[#334155] hover:bg-[#FCFCFB]'
              }`}
            >
              <span className="material-symbols-outlined text-[13px] leading-none">grid_view</span>
              <span className="whitespace-nowrap">全部在席</span>
              <span
                className={`tabular-nums text-[10px] px-1 py-0.2 rounded-[2px] font-bold leading-none ${
                  activeFilter === 'all'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F6F6F4] text-[#475569]'
                }`}
              >
                <CashRegisterTicker value={tabCounts.all} />
              </span>
            </button>

            {/* 2. 客催加急 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveFilter('rush');
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap form-tab-btn btn-press ${
                activeFilter === 'rush'
                  ? 'bg-[#ea580c] border-[#ea580c] text-white shadow-2xs'
                  : 'bg-[#fff7ed] border-[#fdba74] text-[#c2410c] hover:bg-[#ffedd5]'
              }`}
            >
              <span className="tabular-nums font-black text-[11px] leading-none">!</span>
              <span className="whitespace-nowrap">客催加急</span>
              <span
                className={`tabular-nums text-[10px] px-1 py-0.2 rounded-[2px] font-bold leading-none ${
                  activeFilter === 'rush'
                    ? 'bg-white/25 text-white'
                    : 'bg-[#c2410c] text-white'
                }`}
              >
                <CashRegisterTicker value={tabCounts.rush} />
              </span>
            </button>

            {/* 3. 临界超时 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveFilter('overdue');
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap form-tab-btn btn-press ${
                activeFilter === 'overdue'
                  ? 'bg-[#b45309] border-[#b45309] text-white shadow-2xs'
                  : 'bg-white border-[#e2e8f0] text-[#334155] hover:bg-[#FCFCFB]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[13px] leading-none ${
                  activeFilter === 'overdue' ? 'text-white' : 'text-[#b45309]'
                }`}
              >
                timer
              </span>
              <span className="whitespace-nowrap">临界超时</span>
              <span
                className={`tabular-nums text-[10px] px-1 py-0.2 rounded-[2px] font-bold leading-none ${
                  activeFilter === 'overdue'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#fef3c7] text-[#b45309]'
                }`}
              >
                <CashRegisterTicker value={tabCounts.overdue} />
              </span>
            </button>

            {/* 4. 即将翻台 */}
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveFilter('turnover');
              }}
              className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap form-tab-btn btn-press ${
                activeFilter === 'turnover'
                  ? 'bg-[#059669] border-[#059669] text-white shadow-2xs'
                  : 'bg-white border-[#e2e8f0] text-[#334155] hover:bg-[#FCFCFB]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[13px] leading-none ${
                  activeFilter === 'turnover' ? 'text-white' : 'text-[#059669]'
                }`}
              >
                check_circle
              </span>
              <span className="whitespace-nowrap">即将翻台</span>
              <span
                className={`tabular-nums text-[10px] px-1 py-0.2 rounded-[2px] font-bold leading-none ${
                  activeFilter === 'turnover'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#d1fae5] text-[#047857]'
                }`}
              >
                <CashRegisterTicker value={tabCounts.turnover} />
              </span>
            </button>

            {/* 5. 区域选择按钮 */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  const nextOrder: AreaFilter[] = ['all', '露台', '散座', '包座'];
                  const nextIdx = (nextOrder.indexOf(areaFilter) + 1) % nextOrder.length;
                  setAreaFilter(nextOrder[nextIdx]);
                }}
                className={`h-7 px-2 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap form-tab-btn btn-press ${
                  areaFilter !== 'all'
                    ? 'bg-[#f0f9ff] border-[#006494] text-[#006494]'
                    : 'bg-white border-[#e2e8f0] text-[#475569] hover:bg-[#FCFCFB]'
                }`}
                title="点击切换桌台区域筛选"
              >
                <span className="material-symbols-outlined text-[13px] leading-none">tune</span>
                <span className="whitespace-nowrap">
                  {areaFilter === 'all' ? '区域' : areaFilter}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 保留搜索框：支持按桌号、工单号、菜品名、档口、值台服务员即时检索 (form-input-glow 聚焦微上浮光晕令牌) */}
        <div className="relative flex items-center bg-[#f8fafc] rounded-[5px] border border-[#cbd5e1] h-8 px-2.5 focus-within:bg-white focus-within:border-[#006494] focus-within:ring-2 focus-within:ring-[#006494]/15 transition-all form-input-glow group">
          <span className="material-symbols-outlined text-[15px] text-[#64748b] group-focus-within:text-[#006494] pointer-events-none shrink-0 transition-colors">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索台号 (A2/B1/C1)、单号 (#7092)、菜品或值台..."
            className="w-full pl-2 pr-16 h-full bg-transparent text-[11.5px] font-medium text-[#0f172a] placeholder:text-[#94a3b8] outline-none"
          />
          {searchQuery ? (
            <div className="absolute right-2 flex items-center gap-1">
              <span
                key={filteredTickets.length}
                className="tabular-nums text-[10px] font-bold text-[#006494] bg-[#e0f2fe] px-1.5 py-0.5 rounded-[3px] leading-none whitespace-nowrap animate-badge-bump"
              >
                {filteredTickets.length}桌
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#94a3b8] hover:text-[#334155] p-0.5 rounded-full cursor-pointer flex items-center justify-center btn-press"
                title="清空搜索"
              >
                <span className="material-symbols-outlined text-[14px]">cancel</span>
              </button>
            </div>
          ) : (
            <span className="text-[10px] tabular-nums text-[#94a3b8] shrink-0 pointer-events-none whitespace-nowrap">
              实时检索
            </span>
          )}
        </div>
      </div>

      {/* 3. 全新划菜桌台手风琴卡片列表区 */}
      <div ref={listContainerRef} className="p-2.5 flex flex-col gap-2.5 flex-1">
        {filteredTickets.length === 0 ? (
          <div className="bg-white rounded-[6px] border border-[#e2e8f0] p-8 text-center flex flex-col items-center justify-center gap-2 shadow-2xs animate-intro-up">
            <span className="material-symbols-outlined text-[32px] text-[#059669] animate-done-burst">
              check_circle
            </span>
            <strong className="text-[14px] text-[#0f172a] whitespace-nowrap">
              未找到匹配的在席划菜桌台
            </strong>
            <span className="text-[11.5px] text-[#64748b] whitespace-nowrap">
              请尝试切换筛选条件或清空搜索关键词
            </span>
            {(searchQuery || activeFilter !== 'all' || areaFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                  setAreaFilter('all');
                }}
                className="mt-1 h-7 px-3 rounded-[4px] bg-[#006494] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap btn-press"
              >
                重置全部筛选
              </button>
            )}
          </div>
        ) : (
          filteredTickets.map((ticket, cardIdx) => {
            const isExpanded = expandedIds.includes(ticket.id);
            const totalDishes = ticket.dishes.length;
            const servedDishes = ticket.dishes.filter((d) => d.statusState === 'served').length;
            const progressPercent =
              totalDishes > 0 ? Math.round((servedDishes / totalDishes) * 100) : 0;
            const isAllServed = servedDishes === totalDishes;
            const isHighRisk = ticket.cardTone === 'high-risk' && !isAllServed;
            const hasBakingRush = ticket.dishes.some((d) => d.statusState === 'baking-rush');
            const isBatchSelected = selectedBatchIds.includes(ticket.id);

            // 左侧状态竖条颜色
            const indicatorBarColor = isAllServed
              ? 'bg-[#10b981]'
              : isHighRisk || hasBakingRush
              ? 'bg-[#ea580c]'
              : 'bg-[#0284c7]';

            // 判断手风琴顶栏是否处于被挤压状态：
            // 被挤压时：统一只显示桌台号 (如 A2 / B1 / C1 / A3)，其他文字一律不显示，且绝不换行
            const isExpandedHeaderSqueezed =
              containerWidth < 390 ||
              (isBatchMode && containerWidth < 430) ||
              (Boolean(ticket.highRiskBadge) && !isAllServed && containerWidth < 440);

            const isCollapsedSqueezed = containerWidth < 520;

            return (
              <div
                key={ticket.id}
                style={{ animationDelay: `${cardIdx * 90}ms` }}
                className={`rounded-[6px] border transition-all duration-400 overflow-hidden shadow-2xs animate-stagger-card card-interactive ${
                  isHighRisk
                    ? 'bg-[#fffaf5] border-[#fdba74]'
                    : 'bg-white border-[#e2e8f0] hover:border-[#006494]/60'
                } ${isBatchSelected ? 'ring-2 ring-[#006494]' : ''}`}
              >
                {/* ==================== 展开态卡片 (如 A2 露台桌·4人) ==================== */}
                {isExpanded ? (
                  <>
                    {/* 卡片顶栏 Header：严格禁止文字换行 (whitespace-nowrap) */}
                    <div
                      onClick={() => toggleExpand(ticket.id)}
                      className="px-3 py-2.5 bg-white flex items-center justify-between gap-2 cursor-pointer hover:bg-[#f8fafc]/60 transition-colors duration-300 flex-nowrap active-stack-spring"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-nowrap whitespace-nowrap">
                        {isBatchMode && (
                          <input
                            type="checkbox"
                            checked={isBatchSelected}
                            onChange={(e) => {
                              e.stopPropagation();
                              toggleBatchSelect(ticket.id);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 accent-[#006494] rounded cursor-pointer shrink-0"
                          />
                        )}
                        <span className={`w-1.5 h-5 rounded-full shrink-0 transition-colors duration-500 ${indicatorBarColor}`} />

                        {isExpandedHeaderSqueezed ? (
                          <strong className="tabular-nums text-[15px] font-extrabold text-[#0f172a] tracking-tight whitespace-nowrap shrink-0">
                            <CashRegisterTicker value={ticket.id} />
                          </strong>
                        ) : (
                          <>
                            <strong className="text-[14px] font-extrabold text-[#0f172a] tracking-tight whitespace-nowrap shrink-0">
                              <CashRegisterTicker value={ticket.tableTitle} />
                            </strong>
                            <span className="tabular-nums text-[12px] text-[#64748b] font-semibold whitespace-nowrap shrink-0">
                              <CashRegisterTicker value={ticket.orderNo} />
                            </span>
                            {ticket.highRiskBadge && !isAllServed && (
                              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#9a3412] text-white text-[10px] font-bold flex items-center gap-0.5 shrink-0 whitespace-nowrap animate-alert-glow">
                                <span className="material-symbols-outlined text-[11px] animate-lock-latch">
                                  lock
                                </span>
                                <span className="whitespace-nowrap">{ticket.highRiskBadge}</span>
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-nowrap whitespace-nowrap">
                        {/* 进度胶囊 (收银机滚轮数字翻牌) */}
                        {isAllServed ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 animate-status-breath">
                            <span className="material-symbols-outlined text-[13px] animate-done-burst">
                              check_circle
                            </span>
                            <span className="whitespace-nowrap inline-flex items-center">
                              <CashRegisterTicker value={`${servedDishes}/${totalDishes}`} />
                              <span>&nbsp;道 ·&nbsp;</span>
                              <CashRegisterTicker value="100%" />
                            </span>
                          </span>
                        ) : isHighRisk && servedDishes === 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#fdba74] text-[#c2410c] tabular-nums text-[11px] font-bold whitespace-nowrap shrink-0 inline-flex items-center">
                            <CashRegisterTicker value={`${servedDishes}/${totalDishes}`} />
                            <span>&nbsp;道 ·&nbsp;</span>
                            <CashRegisterTicker value={`${progressPercent}%`} />
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#e0f2fe] text-[#0284c7] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                            <span className="relative flex h-1.5 w-1.5 shrink-0">
                              <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#0284c7] opacity-75" />
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#0284c7]" />
                            </span>
                            <span className="whitespace-nowrap inline-flex items-center">
                              <CashRegisterTicker value={`${servedDishes}/${totalDishes}`} />
                              <span>&nbsp;道 ·&nbsp;</span>
                              <CashRegisterTicker value={`${progressPercent}%`} />
                            </span>
                          </span>
                        )}

                        {/* 等菜时长胶囊 */}
                        {isAllServed ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#fef3c7]/80 text-[#b45309] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                            <span className="material-symbols-outlined text-[13px] animate-clock-swing">
                              schedule
                            </span>
                            <span className="whitespace-nowrap inline-flex items-center">
                              <span>离席约&nbsp;</span>
                              <CashRegisterTicker value={`${ticket.turnoverMinutes || 14}m`} />
                            </span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 animate-ready-ring">
                            <span className="material-symbols-outlined text-[13px] animate-clock-swing">
                              timer
                            </span>
                            <span className="whitespace-nowrap inline-flex items-center">
                              <span>等菜&nbsp;</span>
                              <CashRegisterTicker value={`${ticket.waitMinutes}m`} />
                            </span>
                          </span>
                        )}

                        <span className="material-symbols-outlined text-[18px] text-[#64748b] shrink-0 transition-transform duration-500">
                          expand_less
                        </span>
                      </div>
                    </div>

                    {/* 双色进度分割条 (animate-progress-grow + 流光扫掠 progress-shimmer-bar 令牌) */}
                    <div className="w-full h-[3px] bg-[#e2e8f0] flex overflow-hidden animate-progress-grow">
                      <div
                        className={`h-full transition-all duration-700 ease-out progress-shimmer-bar ${
                          isAllServed ? 'bg-[#10b981]' : 'bg-[#006494]'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                      {!isAllServed && hasBakingRush && (
                        <div
                          className="h-full bg-[#ea580c] transition-all duration-700 ease-out progress-shimmer-bar"
                          style={{ width: `${100 - progressPercent}%` }}
                        />
                      )}
                    </div>

                    {/* 菜品明细列表与底栏 (motion 高度与卷轴平滑展开微动效令牌) */}
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden animate-roll-unfold"
                    >
                      <div className="bg-white divide-y divide-[#f1f5f9] px-3">
                        {ticket.dishes.map((dish) => {
                          const isServed = dish.statusState === 'served';
                          const isRushBaking = dish.statusState === 'baking-rush';
                          const isShaking = shakingDishId === dish.id;

                          const stationBadgeClass =
                            dish.stationTone === 'blue'
                              ? 'bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]'
                              : dish.stationTone === 'orange'
                              ? 'bg-[#ffedd5] text-[#c2410c] border border-[#fed7aa]'
                              : 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]';

                          return (
                            <div
                              key={dish.id}
                              onClick={() =>
                                isRushBaking
                                  ? handleExpediteDish(ticket.id, dish.id, dish.name)
                                  : handleStrikeDish(ticket.id, dish.id, dish.name)
                              }
                              className={`py-3 flex items-center justify-between gap-2.5 transition-all duration-300 cursor-pointer hover:bg-[#f8fafc]/80 ${
                                isShaking ? 'animate-shake' : ''
                              } ${recentlyStruckDishId === dish.id ? 'animate-row-emerald-sweep' : ''}`}
                              title="点击整行可快捷划菜或催单"
                            >
                              {/* 左侧菜品详情 */}
                              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                                {/* 第一行：序号 + 状态圆点 + 档口标签 + 菜名 + 数量 (禁止换行) */}
                                <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap min-w-0">
                                  <span
                                    className={`tabular-nums text-[12px] font-bold tabular-nums shrink-0 ${
                                      isRushBaking ? 'text-[#ea580c]' : 'text-[#64748b]'
                                    }`}
                                  >
                                    <CashRegisterTicker value={dish.indexLabel} />
                                  </span>
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isRushBaking
                                        ? 'bg-[#ea580c] animate-ready-ring'
                                        : 'bg-[#10b981] animate-idle-halo'
                                    }`}
                                  />
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] leading-none shrink-0 whitespace-nowrap transition-transform duration-300 hover:scale-105 ${stationBadgeClass}`}
                                  >
                                    {dish.stationLabel}
                                  </span>
                                  <strong
                                    className={`text-[13.5px] font-bold tracking-tight truncate whitespace-nowrap transition-colors duration-300 ${
                                      isServed
                                        ? 'text-[#64748b] kds-strike-line'
                                        : 'text-[#0f172a]'
                                    }`}
                                  >
                                    {dish.name}
                                  </strong>
                                  <span className="tabular-nums text-[12px] font-bold text-[#475569] shrink-0 whitespace-nowrap">
                                    <CashRegisterTicker value={`x${dish.quantity}`} />
                                  </span>
                                </div>

                                {/* 第二行：实时温控/出炉/烘焙/签收状态 (禁止换行) */}
                                <div className="flex items-center gap-2 flex-nowrap whitespace-nowrap text-[11.5px] min-w-0">
                                  {isRushBaking ? (
                                    <>
                                      <span className="text-[#ea580c] font-bold flex items-center gap-1 whitespace-nowrap truncate">
                                        <span className="material-symbols-outlined text-[13px] shrink-0 animate-clock-swing">
                                          schedule
                                        </span>
                                        <span className="truncate whitespace-nowrap">
                                          {dish.statusLine}
                                        </span>
                                      </span>
                                      {dish.rushBadgeText && (
                                        <span className="px-2 py-0.5 rounded-full bg-[#c2410c] text-white text-[10px] font-bold leading-none shrink-0 whitespace-nowrap inline-flex items-center">
                                          <CashRegisterTicker value={dish.rushBadgeText} />
                                        </span>
                                      )}
                                    </>
                                  ) : isServed ? (
                                    <>
                                      <span className="text-[#059669] font-bold flex items-center gap-1 whitespace-nowrap truncate">
                                        <span className="material-symbols-outlined text-[14px] shrink-0 animate-done-burst">
                                          done_all
                                        </span>
                                        <span className="truncate whitespace-nowrap">
                                          {dish.statusLine}
                                        </span>
                                      </span>
                                      {dish.subTimeText && (
                                        <span
                                          key={dish.subTimeText}
                                          className="tabular-nums text-[10.5px] text-[#059669] bg-[#ecfdf5] border border-[#a7f3d0] px-1.5 py-0.2 rounded-[2px] shrink-0 whitespace-nowrap animate-stamp-pop"
                                        >
                                          <CashRegisterTicker value={dish.subTimeText} />
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-[#059669] font-bold flex items-center gap-1 whitespace-nowrap truncate animate-heat-shimmer">
                                        <span className="material-symbols-outlined text-[13px] shrink-0">
                                          check_circle
                                        </span>
                                        <span className="truncate whitespace-nowrap">
                                          {dish.statusLine}
                                        </span>
                                      </span>
                                      {dish.subTimeText && (
                                        <span className="tabular-nums text-[11px] text-[#64748b] shrink-0 whitespace-nowrap">
                                          <CashRegisterTicker value={dish.subTimeText} />
                                        </span>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* 右侧操作按钮 (统一为与「已就席」相同的胶囊样式 h-7 px-2.5 rounded-full border text-[11px] font-bold) */}
                              <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                {isServed ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStrikeDish(ticket.id, dish.id, dish.name)
                                    }
                                    className="h-7 px-2.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-[#d1fae5] transition-colors whitespace-nowrap btn-press animate-status-switch"
                                    title="点击可撤销已就席状态"
                                  >
                                    <span className="material-symbols-outlined text-[13px] animate-done-burst">
                                      check_circle
                                    </span>
                                    <span className="whitespace-nowrap">已就席</span>
                                  </button>
                                ) : isRushBaking ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleExpediteDish(ticket.id, dish.id, dish.name)
                                    }
                                    className="h-7 px-2.5 rounded-full bg-[#fff7ed] border border-[#fed7aa] text-[#ea580c] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-[#ffedd5] transition-colors whitespace-nowrap btn-press animate-status-switch"
                                  >
                                    <span className="material-symbols-outlined text-[13px] animate-flame-flicker">
                                      local_fire_department
                                    </span>
                                    <span className="whitespace-nowrap">催出炉</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStrikeDish(ticket.id, dish.id, dish.name)
                                    }
                                    className="h-7 px-2.5 rounded-full bg-[#f0f9ff] border border-[#bae6fd] text-[#006494] text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-[#e0f2fe] transition-colors whitespace-nowrap btn-press animate-status-switch"
                                  >
                                    <span className="material-symbols-outlined text-[13px]">
                                      check
                                    </span>
                                    <span className="whitespace-nowrap">划齐上桌</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* 卡片底栏：值台服务员 + 通知服务员 + 整单划齐出餐 */}
                      <div className="bg-[#fafaf9] border-t border-[#f1f5f9] px-3 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
                        <div className="flex items-center gap-1.5 text-[11.5px] text-[#334155] font-bold min-w-0 whitespace-nowrap">
                          <span className="material-symbols-outlined text-[15px] text-[#64748b] shrink-0">
                            person
                          </span>
                          <span className="truncate whitespace-nowrap">值台：{ticket.waiter}</span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              sound.playTick();
                              setCallingWaiterTableId(ticket.id);
                              setTimeout(() => setCallingWaiterTableId(null), 1100);
                              if (showToast) {
                                showToast(
                                  `📢 已通过对讲机呼叫值台服务员 [${ticket.waiter}] 到传菜口`
                                );
                              }
                            }}
                            className={`h-8 px-2.5 rounded-[4px] border text-[11.5px] font-bold flex items-center gap-1 cursor-pointer transition-all duration-300 shadow-2xs whitespace-nowrap btn-press ${
                              callingWaiterTableId === ticket.id
                                ? 'bg-[#f0f9ff] border-[#006494] text-[#006494] ring-2 ring-[#006494]/20'
                                : 'bg-white border-[#cbd5e1] hover:bg-[#FCFCFB] text-[#334155]'
                            }`}
                          >
                            <span
                              className={`material-symbols-outlined text-[14px] ${
                                callingWaiterTableId === ticket.id
                                  ? 'text-[#006494] animate-shake'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {callingWaiterTableId === ticket.id ? 'ring_volume' : 'badge'}
                            </span>
                            <span className="whitespace-nowrap">
                              {callingWaiterTableId === ticket.id ? '已呼叫值台' : '通知服务员'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleStrikeWholeTable(ticket.id, ticket.tableTitle)
                            }
                            className={`h-8 px-3 rounded-[4px] text-[11.5px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs whitespace-nowrap btn-press ${
                              isAllServed
                                ? 'bg-[#059669] text-white animate-status-switch'
                                : 'bg-[#006494] hover:bg-[#004e75] text-white'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              playlist_add_check
                            </span>
                            <span className="whitespace-nowrap">
                              <StateMachineText
                                text={isAllServed ? '整单已划齐' : '整单划齐出餐'}
                              />
                            </span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </>
                ) : (
                  /* ==================== 折叠态手风琴卡片：被挤压时统一只显示桌台号，其他文字不显示，文字绝不换行 ==================== */
                  <>
                    <div
                      onClick={() => toggleExpand(ticket.id)}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-black/[0.015] transition-colors flex-nowrap whitespace-nowrap active-stack-spring"
                    >
                      {/* 左侧：当手风琴被挤压时，统一只显示桌台号 (A2 / B1 / C1 / A3)，其他文字不显示，绝不换行 */}
                      <div className="flex items-center gap-2 min-w-0 flex-nowrap whitespace-nowrap shrink-0">
                        {isBatchMode && (
                          <input
                            type="checkbox"
                            checked={isBatchSelected}
                            onChange={(e) => {
                              e.stopPropagation();
                              toggleBatchSelect(ticket.id);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 accent-[#006494] rounded cursor-pointer shrink-0"
                          />
                        )}
                        <span className={`w-1.5 h-6 rounded-full shrink-0 ${indicatorBarColor}`} />

                        {isCollapsedSqueezed ? (
                          <strong className="tabular-nums text-[15px] font-extrabold text-[#0f172a] tracking-tight whitespace-nowrap shrink-0">
                            <CashRegisterTicker value={ticket.id} />
                          </strong>
                        ) : (
                          <div className="flex flex-col gap-0.5 min-w-0 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                              <strong className="text-[14px] font-extrabold text-[#0f172a] tracking-tight whitespace-nowrap">
                                <CashRegisterTicker value={ticket.tableTitle} />
                              </strong>
                              {ticket.highRiskBadge && !isAllServed ? (
                                <span className="px-1.5 py-0.5 rounded-[3px] bg-[#9a3412] text-white text-[10px] font-bold flex items-center gap-0.5 shrink-0 whitespace-nowrap animate-alert-glow">
                                  <span className="material-symbols-outlined text-[11px] animate-lock-latch">
                                    lock
                                  </span>
                                  <span className="whitespace-nowrap">{ticket.highRiskBadge}</span>
                                </span>
                              ) : (
                                <span className="tabular-nums text-[11.5px] text-[#64748b] font-semibold whitespace-nowrap">
                                  <CashRegisterTicker value={ticket.orderNo} />
                                </span>
                              )}
                            </div>

                             {ticket.collapsedAlertText && !isAllServed ? (
                              <div className="flex items-center gap-1 text-[11.5px] text-[#c2410c] font-bold truncate whitespace-nowrap">
                                <span className="material-symbols-outlined text-[13px] shrink-0 animate-shake">
                                  warning
                                </span>
                                <span className="truncate whitespace-nowrap">
                                  {ticket.collapsedAlertText}
                                </span>
                              </div>
                            ) : (
                              <div className="text-[11.5px] text-[#64748b] truncate whitespace-nowrap">
                                {ticket.collapsedSubtitle}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 右侧：进度胶囊 + 时长/操作按钮 + 展开箭头 (全部禁止换行) */}
                      <div
                        className="flex items-center gap-1.5 shrink-0 flex-nowrap whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* 1. 已上齐桌台 (如 A3) */}
                        {isAllServed ? (
                          <>
                            <span className="px-2.5 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 animate-status-breath">
                              <span className="material-symbols-outlined text-[13px] animate-done-burst">
                                check_circle
                              </span>
                              <span className="whitespace-nowrap inline-flex items-center">
                                <CashRegisterTicker value={`${servedDishes}/${totalDishes}`} />
                                <span>&nbsp;道 ·&nbsp;</span>
                                <CashRegisterTicker value="100%" />
                              </span>
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-[#fef3c7]/85 text-[#b45309] tabular-nums text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                              <span className="material-symbols-outlined text-[13px] animate-clock-swing">
                                schedule
                              </span>
                              <span className="whitespace-nowrap inline-flex items-center">
                                <span>离席约&nbsp;</span>
                                <CashRegisterTicker value={`${ticket.turnoverMinutes || 14}m`} />
                              </span>
                            </span>
                          </>
                        ) : isHighRisk ? (
                          /* 2. 高危滞留桌台 (如 C1) */
                          <>
                            <span className="px-2.5 py-1 rounded-full bg-white border border-[#fdba74] text-[#c2410c] tabular-nums text-[11px] font-bold whitespace-nowrap shrink-0 animate-ready-ring inline-flex items-center">
                              <CashRegisterTicker value={`${servedDishes}/{totalDishes}`.replace('{totalDishes}', String(totalDishes))} />
                              <span>&nbsp;道 ·&nbsp;</span>
                              <CashRegisterTicker value={`${progressPercent}%`} />
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUrgentSupervise(ticket)}
                              className="h-7.5 px-2.5 rounded-[4px] bg-[#ea580c] hover:bg-[#c2410c] text-white text-[11.5px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer transition-all whitespace-nowrap shrink-0 btn-press"
                            >
                              <span className="material-symbols-outlined text-[14px] animate-bolt-zap">
                                bolt
                              </span>
                              <span className="whitespace-nowrap">加急督导</span>
                            </button>
                          </>
                        ) : (
                          /* 3. 常规出菜中桌台 (如 A2 折叠 / B1) */
                          <>
                            <span className="px-2 py-1 rounded-full bg-[#e0f2fe] text-[#0284c7] tabular-nums text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-making-halo shrink-0" />
                              <span className="whitespace-nowrap inline-flex items-center">
                                <CashRegisterTicker value={`${servedDishes}/${totalDishes}`} />
                                <span>&nbsp;道 ·&nbsp;</span>
                                <CashRegisterTicker value={`${progressPercent}%`} />
                              </span>
                            </span>
                            <span className="px-2 py-1 rounded-full bg-[#f1f5f9] text-[#475569] tabular-nums text-[10.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center">
                              <span>等菜&nbsp;</span>
                              <CashRegisterTicker
                                value={`${String(ticket.waitMinutes).padStart(2, '0')}m`}
                              />
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleStrikeWholeTable(ticket.id, ticket.tableTitle)
                              }
                              className="h-7.5 px-2.5 rounded-[4px] bg-white border border-[#cbd5e1] hover:border-[#006494] text-[#1e293b] text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer transition-all whitespace-nowrap shrink-0 btn-press"
                            >
                              <span className="material-symbols-outlined text-[13px] text-[#0f172a]">
                                check
                              </span>
                              <span className="whitespace-nowrap">标记上桌</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleExpand(ticket.id)}
                          className={`p-0.5 rounded cursor-pointer shrink-0 transition-transform duration-500 ${
                            isHighRisk ? 'text-[#c2410c]' : 'text-[#64748b]'
                          }`}
                          title="展开查看菜品明细"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            expand_more
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 卡片底部状态进度细线 (含流光扫掠 progress-shimmer-bar) */}
                    <div className="w-full h-[2.5px] bg-[#e2e8f0] overflow-hidden animate-progress-grow">
                      {isAllServed ? (
                        <div className="h-full bg-[#10b981] w-full transition-all duration-700 ease-out" />
                      ) : isHighRisk ? (
                        <div className="h-full bg-[#ea580c] w-[18%] transition-all duration-700 ease-out progress-shimmer-bar" />
                      ) : (
                        <div
                          className="h-full bg-[#006494] transition-all duration-700 ease-out progress-shimmer-bar"
                          style={{ width: `${Math.max(progressPercent, 15)}%` }}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 4. 底部批量划菜与后厨加急广播操作栏 (animate-intro-up + btn-press 令牌) */}
      <div
        className="mt-auto bg-white border-t border-[#e2e8f0] px-3 py-2.5 flex items-center justify-between gap-2.5 shadow-xs animate-intro-up"
        style={{ animationDelay: '140ms' }}
      >
        <button
          type="button"
          onClick={() => {
            sound.playTick();
            if (isBatchMode && selectedBatchIds.length > 0) {
              selectedBatchIds.forEach((id) => {
                const target = tickets.find((t) => t.id === id);
                if (target) handleStrikeWholeTable(target.id, target.tableTitle);
              });
              setSelectedBatchIds([]);
              setIsBatchMode(false);
            } else {
              setIsBatchMode(!isBatchMode);
              if (showToast) {
                showToast(
                  !isBatchMode
                    ? '已开启批量划菜模式：请勾选需要一键划齐的桌台'
                    : '已退出批量划菜模式'
                );
              }
            }
          }}
          className={`h-9 px-3.5 rounded-[5px] border text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-all shrink-0 whitespace-nowrap btn-press ${
            isBatchMode
              ? 'bg-[#f0f9ff] border-[#006494] text-[#006494]'
              : 'bg-white border-[#cbd5e1] text-[#1e293b] hover:bg-[#FCFCFB]'
          }`}
        >
          <span className="material-symbols-outlined text-[16px] text-[#006494]">
            checklist
          </span>
          <span className="whitespace-nowrap">
            {isBatchMode
              ? selectedBatchIds.length > 0
                ? `确认划齐 (${selectedBatchIds.length}桌)`
                : '退批处理'
              : '批量划菜模式'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playCompleteChime();
            setIsBroadcasting(true);
            setTimeout(() => setIsBroadcasting(false), 1200);
            if (showToast) {
              showToast('📢 已向后厨全档口发送加急广播：A2露台、C1包座菜品优先出炉！');
            }
          }}
          className="h-9 px-4 rounded-[5px] bg-[#006494] hover:bg-[#004e75] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 flex-1 max-w-[210px] shadow-xs cursor-pointer transition-all whitespace-nowrap btn-press"
        >
          <span
            className={`material-symbols-outlined text-[16px] ${
              isBroadcasting ? 'animate-sound-wave' : ''
            }`}
          >
            campaign
          </span>
          <span className="whitespace-nowrap">后厨加急广播</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playTick();
            setIsRefreshing(true);
            setTickets(INITIAL_KDS_TICKETS);
            setTimeout(() => setIsRefreshing(false), 500);
            if (showToast) {
              showToast('已同步最新后厨温控与档口划菜状态');
            }
          }}
          className="w-9 h-9 rounded-[5px] border border-[#cbd5e1] bg-white hover:bg-[#FCFCFB] text-[#475569] flex items-center justify-center cursor-pointer transition-all shrink-0 btn-press"
          title="刷新并重置后厨划菜看板"
        >
          <span
            className={`material-symbols-outlined text-[17px] transition-transform duration-500 ${
              isRefreshing ? 'rotate-360 text-[#006494]' : ''
            }`}
          >
            sync
          </span>
        </button>
      </div>
    </div>
  );
};
