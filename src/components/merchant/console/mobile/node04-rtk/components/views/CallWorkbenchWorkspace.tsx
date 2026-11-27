import React, { useState, useMemo, useEffect } from 'react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';
import { Order } from '../../types';
import { OrderInlineDrillStrip } from '../ui/OrderInlineDrillStrip';
import { OrderEmbeddedView } from './OrderEmbeddedWorkspaces';
import { RegisterQueueModal } from '../modals/RegisterQueueModal';

interface CallWorkbenchWorkspaceProps {
  orders?: Order[];
  onOpenCameraScanner?: () => void;
  showToast: (msg: string) => void;
  onBack?: () => void;
  drilledOrderId?: string | null;
  onDrillThrough?: (targetView: OrderEmbeddedView, orderId: string) => void;
}

export interface PreOrderDish {
  id: string;
  name: string;
  spec: string;
  station: string;
  qty: number;
  price: number;
  status: 'ready' | 'making' | 'queued' | 'warming' | 'cancelled';
  statusText: string;
}

interface TicketItem {
  id: string;
  spec: string;
  customer: string;
  phone: string;
  dish: string;
  dishes: PreOrderDish[];
  totalAmount: number;
  status: 'overdue' | 'ready' | 'held' | 'cancelled';
  statusLabel: string;
  overdueTime?: string;
  waitTimeDesc: string;
  progressPercent?: number;
  frontTablesDesc?: string;
  kitchenDetail?: string;
  orderNo?: string;
  temp?: string;
  lockerBox?: string;
  passCode?: string;
}

const PRESET_ADD_DISHES = [
  { name: '和牛双层汉堡', spec: '标准份 · 七分熟', station: '炙烤档', price: 78 },
  { name: '黑松露脆粗薯', spec: '粗切现炸 · 欧芹碎', station: '炸物档', price: 38 },
  { name: '秘制厚切牛舌', spec: '厚切薄盐', station: '炙烤档', price: 68 },
  { name: '黑曜极夜冷萃冰咖', spec: '少冰 · 无糖', station: '水吧', price: 22 },
  { name: '手捣爆汁青提柠檬茶', spec: '七分甜 · 少冰', station: '水吧', price: 26 },
  { name: '经典牛油果坚果沙拉', spec: '油醋汁分装', station: '冷菜档', price: 48 },
  { name: '焦糖海盐巴斯克蛋糕', spec: '切片单枚', station: '甜品档', price: 35 },
];

const INITIAL_TICKETS: TicketItem[] = [
  {
    id: '#B03',
    spec: '中桌3-4',
    customer: '王总',
    phone: '7742',
    dish: '和牛汉堡拼盘(即出)',
    totalAmount: 238,
    dishes: [
      {
        id: 'b1',
        name: '和牛双层汉堡',
        spec: '七分熟 · 芝士加倍',
        station: '炙烤档',
        qty: 2,
        price: 78,
        status: 'making',
        statusText: '待出炉',
      },
      {
        id: 'b2',
        name: '黑松露脆粗薯',
        spec: '粗切现炸 · 欧芹碎',
        station: '炸物档',
        qty: 1,
        price: 38,
        status: 'ready',
        statusText: '已出炉',
      },
      {
        id: 'b3',
        name: '黑曜极夜冷萃冰咖',
        spec: '少冰 · 无糖',
        station: '水吧',
        qty: 2,
        price: 22,
        status: 'ready',
        statusText: '已备齐',
      },
    ],
    status: 'overdue',
    statusLabel: '超时+7m',
    waitTimeDesc: '已等32m/标定25m',
    progressPercent: 128,
    kitchenDetail: '和牛双层汉堡×2、黑松露粗薯×1 (待出炉)',
    orderNo: '#O-9042',
  },
  {
    id: '#A01',
    spec: '小桌1-2',
    customer: '张先生',
    phone: '8801',
    dish: '牛油果沙拉+冰美式',
    totalAmount: 105,
    dishes: [
      {
        id: 'a1',
        name: '经典牛油果坚果沙拉',
        spec: '油醋汁分装',
        station: '冷菜档',
        qty: 1,
        price: 48,
        status: 'ready',
        statusText: '已备齐',
      },
      {
        id: 'a2',
        name: '精品极夜美式冰咖',
        spec: '少冰 · 双倍浓缩',
        station: '水吧',
        qty: 1,
        price: 22,
        status: 'ready',
        statusText: '已出杯',
      },
      {
        id: 'a3',
        name: '焦糖海盐巴斯克蛋糕',
        spec: '切片单枚',
        station: '甜品档',
        qty: 1,
        price: 35,
        status: 'making',
        statusText: '制作中',
      },
    ],
    status: 'ready',
    statusLabel: '队首就绪',
    waitTimeDesc: '预估2m翻台',
    frontTablesDesc: '前方0桌 就席下一位',
    kitchenDetail: '02号小桌 (临窗景观位 · 清洁完毕 · 已消毒)',
    orderNo: '#O-8801',
  },
  {
    id: '#P08',
    spec: '打包自提',
    customer: '李女士',
    phone: '9921',
    dish: '恒温柜B-04 · 码#8821',
    totalAmount: 96,
    dishes: [
      {
        id: 'p1',
        name: '果木烟熏五花便当',
        spec: '配温泉蛋 · 双拼',
        station: '炙烤档',
        qty: 1,
        price: 68,
        status: 'warming',
        statusText: '保温中',
      },
      {
        id: 'p2',
        name: '椰香生酪白桃乌龙',
        spec: '去冰 · 微甜',
        station: '水吧',
        qty: 1,
        price: 28,
        status: 'ready',
        statusText: '已出杯',
      },
    ],
    status: 'ready',
    statusLabel: '55.4℃保温',
    waitTimeDesc: '入柜 6m',
    frontTablesDesc: '餐品就绪 02号智能柜',
    temp: '55.4℃',
    lockerBox: 'B-04',
    passCode: '8821',
    orderNo: '#O-9921',
  },
  {
    id: '#P05',
    spec: '自提暂挂',
    customer: '赵先生',
    phone: '1209',
    dish: '2次呼叫未应答 (2m后重播)',
    totalAmount: 114,
    dishes: [
      {
        id: 'p5-1',
        name: '照烧厚切牛舌定食',
        spec: '多葱花 · 少汁',
        station: '炙烤档',
        qty: 1,
        price: 88,
        status: 'warming',
        statusText: '保温暂挂',
      },
      {
        id: 'p5-2',
        name: '手捣爆汁青提柠檬茶',
        spec: '五分甜 · 少冰',
        station: '水吧',
        qty: 1,
        price: 26,
        status: 'ready',
        statusText: '已打包',
      },
    ],
    status: 'held',
    statusLabel: '暂挂15m',
    waitTimeDesc: '顺延 #3 位',
    frontTablesDesc: '挂起保留 规则监控中',
    orderNo: '#O-1209',
  },
  {
    id: '#A04',
    spec: '小桌1-2',
    customer: '孙先生',
    phone: '已释放',
    dish: '离场超时失效 · 18:35',
    totalAmount: 168,
    dishes: [
      {
        id: 'a4-1',
        name: '炙烤和牛拼盘',
        spec: '双人标准套餐',
        station: '炙烤档',
        qty: 1,
        price: 168,
        status: 'cancelled',
        statusText: '已退单回池',
      },
    ],
    status: 'cancelled',
    statusLabel: '已归档',
    waitTimeDesc: '原位回池',
    frontTablesDesc: '作废核实 0序待转',
    orderNo: '#O-0835',
  },
];

/**
 * 全景甘特在席翻台调度中枢 (CALL-SYS · VER-B)
 * 严格按照图片批注深度重构：
 * 1. 彻底去除黑底元素 (美化为深海工业蓝 #006494 / 播报橙 #ea580c / 翡翠绿 #006d36 / 柔和晴空天蓝)
 * 2. 菜品清单全面改为表单式 (抽屉表单结构化表格：品名、规格、档口、数量、进度、小计)
 * 3. 严格对齐图片界面层级与操作流
 */
export const CallWorkbenchWorkspace: React.FC<CallWorkbenchWorkspaceProps> = ({
  orders,
  onOpenCameraScanner,
  showToast,
  onBack,
  drilledOrderId,
  onDrillThrough,
}) => {
  const [tickets, setTickets] = useState<TicketItem[]>(INITIAL_TICKETS);
  const [filterType, setFilterType] = useState<'all' | 'overdue' | 'ready' | 'held' | 'cancelled'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>('#B03');
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);

  const handleToggleDrill = (id: string) => {
    sound.playTick();
    setExpandedDrillId((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (drilledOrderId) {
      const clean = drilledOrderId.replace(/^#/, '');
      const match = tickets.find(
        (t) =>
          t.id.replace(/^#/, '') === clean ||
          (t.orderNo && t.orderNo.replace(/^#/, '').includes(clean))
      );
      if (match) {
        setExpandedRowId(match.id);
      }
    }
  }, [drilledOrderId, tickets]);

  // 桌型基准等位时长配置
  const [cfgSmall, setCfgSmall] = useState(15);
  const [cfgMedium, setCfgMedium] = useState(25);
  const [cfgLarge, setCfgLarge] = useState(40);
  const [cfgPickup, setCfgPickup] = useState(8);

  // 取号弹窗 Sheet
  const [isTakeTicketModalOpen, setIsTakeTicketModalOpen] = useState(false);
  const [letterFilter, setLetterFilter] = useState<string>('all');
  const [activeCallingTicket, setActiveCallingTicket] = useState<{
    id: string;
    customer: string;
    spec: string;
    count: number;
  } | null>(null);

  // 加菜弹窗
  const [addDishTargetTicketId, setAddDishTargetTicketId] = useState<string | null>(null);

  // 折叠全景工控时序甘特
  const [isGanttOpen, setIsGanttOpen] = useState(false);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (filterType !== 'all' && t.status !== filterType) return false;
      if (letterFilter !== 'all') {
        const cleanId = t.id.replace(/^#/, '').toUpperCase();
        if (letterFilter === 'other') {
          if (['A', 'B', 'C', 'D', 'P'].includes(cleanId[0])) return false;
        } else {
          if (!cleanId.startsWith(letterFilter)) return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = t.id.toLowerCase().includes(q);
        const matchCustomer = t.customer.toLowerCase().includes(q);
        const matchPhone = t.phone.toLowerCase().includes(q);
        const matchDish = t.dish.toLowerCase().includes(q);
        const matchDishes = t.dishes.some((d) => d.name.toLowerCase().includes(q));
        if (!matchId && !matchCustomer && !matchPhone && !matchDish && !matchDishes) return false;
      }
      return true;
    });
  }, [tickets, filterType, letterFilter, searchQuery]);

  const toggleRowDrawer = (id: string) => {
    sound.playTick();
    setExpandedRowId((prev) => (prev === id ? null : id));
  };

  const handleQuickMatch = () => {
    sound.playCompleteChime();
    showToast('✓ 已为 #B03 王总 分配空闲 A2 外摆4人位并触发入座！后厨餐品即刻出炉！');
    setTickets((prev) =>
      prev.map((t) =>
        t.id === '#B03'
          ? {
              ...t,
              status: 'ready',
              statusLabel: '入座出餐中',
              waitTimeDesc: '已入座 A2 号位',
              progressPercent: 100,
            }
          : t
      )
    );
  };

  const handleCallSpeaker = (ticketId: string, customer: string, spec?: string) => {
    sound.playNewOrderBell();
    setActiveCallingTicket((prev) => {
      const newCount = prev?.id === ticketId ? prev.count + 1 : 1;
      showToast(`📢 全场广播第 ${newCount} 次呼叫: 请 ${ticketId} 号 ${customer} 宾客前往前台就座！`);
      return {
        id: ticketId,
        customer,
        spec: spec || '现场等位席',
        count: newCount,
      };
    });
  };

  const handlePostpone = (ticketId: string) => {
    sound.playTick();
    setTickets((prev) => {
      const idx = prev.findIndex((t) => t.id === ticketId);
      if (idx === -1) return prev;
      const target = prev[idx];
      const rest = prev.filter((t) => t.id !== ticketId);
      const newPos = Math.min(rest.length, idx + 3);
      rest.splice(newPos, 0, {
        ...target,
        status: 'held',
        statusLabel: '已顺延3位',
        waitTimeDesc: '顺延调度中',
      });
      return rest;
    });
    showToast(`已将 ${ticketId} 顺延 3 位候补调度！`);
  };

  const handleFastKitchenExpedite = (ticketId: string) => {
    sound.playNewOrderBell();
    showToast(`⚡ 已向后厨炙烤档与炸物档下发 ${ticketId} 极速加急催单指令！`);
  };

  const handleAddDish = (dish: (typeof PRESET_ADD_DISHES)[0]) => {
    if (!addDishTargetTicketId) return;
    sound.playCompleteChime();
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== addDishTargetTicketId) return t;
        const newDishItem: PreOrderDish = {
          id: `ad-${Date.now()}`,
          name: dish.name,
          spec: dish.spec,
          station: dish.station,
          qty: 1,
          price: dish.price,
          status: 'making',
          statusText: '制作中',
        };
        const updatedDishes = [...t.dishes, newDishItem];
        const newTotal = updatedDishes.reduce((sum, d) => sum + d.price * d.qty, 0);
        return {
          ...t,
          dishes: updatedDishes,
          totalAmount: newTotal,
          dish: `${t.dish} + ${dish.name}`,
        };
      })
    );
    showToast(`✓ 已向 ${addDishTargetTicketId} 预点表单添加「${dish.name}」！`);
    setAddDishTargetTicketId(null);
  };

  return (
    <div className="flex flex-col gap-2 animate-intro-up pb-8 text-[#1c1c17] font-body-md select-none">
      {/* 1. 智能翻台撮合推荐卡片 (完全对应图片顶部绿色推荐卡片) */}
      <section className="w-full bg-white border-2 border-[#006d36]/60 rounded-[4px] p-2.5 shadow-2xs relative overflow-hidden">
        <div className="absolute top-0 right-0 bg-[#006d36] text-white px-2 py-0.5 rounded-bl-[4px] tabular-nums text-[8.5px] font-bold tracking-wide">
          推荐撮合
        </div>
        <div className="flex flex-col space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded-full bg-[#006d36]/10 text-[#006d36] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[16px]">smart_toy</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[12.5px] text-[#1a1c1b]">
                空闲桌台 A2 (4人)
              </span>
              <span className="text-[#006d36] bg-[#edf3ec] border border-[#c4dcbc] px-1 rounded-[2px] tabular-nums text-[8.5px] font-bold">
                已翻台
              </span>
            </div>
          </div>

          <div className="bg-[#f6f3eb]/80 border border-[#dcdad1]/70 p-1.5 rounded-[3px] text-[10.5px]">
            <div className="flex items-center gap-1">
              <span className="text-[#71767B] font-medium">推荐匹配:</span>
              <strong className="text-[#881313] tabular-nums font-bold">#B03 王总</strong>
              <span className="text-[#8A9096] tabular-nums text-[9.5px]">
                (等32m / 和牛双层汉堡)
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1 text-[9.5px] text-[#8A9096]">
              <span>后厨餐品就绪:</span>
              <span className="text-[#006d36] font-bold">入座即出餐</span>
              <span>, 翻台提速</span>
              <span className="tabular-nums text-[#006d36] font-bold">~8.5m</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setIsTakeTicketModalOpen(true);
                }}
                className="bg-[#f0f9ff] hover:bg-[#e0f2fe] border border-[#006494]/30 text-[#006494] px-2.5 py-1 rounded-[3px] tabular-nums text-[9.5px] font-bold cursor-pointer transition-colors flex items-center gap-1 active:scale-95"
              >
                <span className="material-symbols-outlined text-[12px]">add_circle</span>
                <span>现场取号</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  showToast('已忽略本次推荐');
                }}
                className="bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#71767B] px-2.5 py-1 rounded-[3px] tabular-nums text-[9.5px] font-bold cursor-pointer transition-colors"
              >
                忽略
              </button>
              <button
                type="button"
                onClick={handleQuickMatch}
                className="bg-[#006d36] hover:bg-[#005528] text-white px-3 py-1 rounded-[3px] tabular-nums text-[10.5px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[13px]">bolt</span>
                <span>一键叫号入座</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 桌型基准等位时长配置条 (去除黑底，保存生效美化为深海蓝) */}
      <section className="w-full bg-white border border-[#dcdad1] rounded-[4px] p-2 space-y-1.5 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-[#006494]">tune</span>
            <span className="text-[11.5px] font-bold text-[#1a1c1b]">桌型基准等待 (MIN)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setCfgSmall(15);
              setCfgMedium(25);
              setCfgLarge(40);
              setCfgPickup(8);
              showToast('已恢复推荐基准时长参数');
            }}
            className="text-[9.5px] text-[#006494] hover:text-[#004f75] flex items-center gap-0.5 tabular-nums cursor-pointer font-bold"
          >
            <span className="material-symbols-outlined text-[12px]">refresh</span>
            <span>恢复推荐</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 tabular-nums">
          <div className="bg-[#FAF9F7] border border-[#dcdad1]/70 p-1.5 rounded-[3px] flex flex-col items-center">
            <span className="text-[9px] text-[#71767B] font-bold">小桌(1-2人)</span>
            <div className="flex items-center gap-0.5 my-0.5">
              <input
                type="number"
                value={cfgSmall}
                onChange={(e) => setCfgSmall(Number(e.target.value))}
                className="w-9 bg-white border border-[#dcdad1] text-center tabular-nums text-[13px] font-black text-[#1a1c1b] rounded-[2px] py-0.5 outline-none focus:border-[#006494]"
              />
              <span className="text-[9.5px] text-[#8A9096] font-bold">m</span>
            </div>
            <span className="text-[8px] text-[#A8A6A1]">基准 15</span>
          </div>

          <div className="bg-[#FAF9F7] border border-[#dcdad1]/70 p-1.5 rounded-[3px] flex flex-col items-center">
            <span className="text-[9px] text-[#71767B] font-bold">中桌(3-4人)</span>
            <div className="flex items-center gap-0.5 my-0.5">
              <input
                type="number"
                value={cfgMedium}
                onChange={(e) => setCfgMedium(Number(e.target.value))}
                className="w-9 bg-white border border-[#dcdad1] text-center tabular-nums text-[13px] font-black text-[#1a1c1b] rounded-[2px] py-0.5 outline-none focus:border-[#006494]"
              />
              <span className="text-[9.5px] text-[#8A9096] font-bold">m</span>
            </div>
            <span className="text-[8px] text-[#A8A6A1]">基准 25</span>
          </div>

          <div className="bg-[#FAF9F7] border border-[#dcdad1]/70 p-1.5 rounded-[3px] flex flex-col items-center">
            <span className="text-[9px] text-[#71767B] font-bold">大桌(5人+)</span>
            <div className="flex items-center gap-0.5 my-0.5">
              <input
                type="number"
                value={cfgLarge}
                onChange={(e) => setCfgLarge(Number(e.target.value))}
                className="w-9 bg-white border border-[#dcdad1] text-center tabular-nums text-[13px] font-black text-[#1a1c1b] rounded-[2px] py-0.5 outline-none focus:border-[#006494]"
              />
              <span className="text-[9.5px] text-[#8A9096] font-bold">m</span>
            </div>
            <span className="text-[8px] text-[#A8A6A1]">基准 40</span>
          </div>

          <div className="bg-[#FAF9F7] border border-[#dcdad1]/70 p-1.5 rounded-[3px] flex flex-col items-center">
            <span className="text-[9px] text-[#71767B] font-bold">自提打包</span>
            <div className="flex items-center gap-0.5 my-0.5">
              <input
                type="number"
                value={cfgPickup}
                onChange={(e) => setCfgPickup(Number(e.target.value))}
                className="w-9 bg-white border border-[#dcdad1] text-center tabular-nums text-[13px] font-black text-[#1a1c1b] rounded-[2px] py-0.5 outline-none focus:border-[#006494]"
              />
              <span className="text-[9.5px] text-[#8A9096] font-bold">m</span>
            </div>
            <span className="text-[8px] text-[#A8A6A1]">快餐恒温 8</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#006d36] shrink-0" />
            <span className="text-[9.5px] text-[#8A9096] truncate">已同步大屏与移动端</span>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              showToast('等位时长策略已保存');
            }}
            className="bg-[#006494] hover:bg-[#005580] text-white text-[10px] px-3 py-1 rounded-[3px] tabular-nums font-bold active:scale-95 transition-all shadow-2xs cursor-pointer flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[12px]">check</span>
            <span>保存生效</span>
          </button>
        </div>
      </section>

      {/* 3. 队列筛选与搜索自提栏 (去除黑底，全部26美化为深海蓝，同步自提美化为晴空蓝) */}
      <section className="w-full space-y-1.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar whitespace-nowrap">
          {[
            { key: 'all' as const, label: '全部', count: 26 },
            { key: 'overdue' as const, label: '超时预警', count: 1, isAlert: true },
            { key: 'ready' as const, label: '队头就绪', count: 2, isReady: true },
            { key: 'held' as const, label: '暂挂中', count: 2 },
            { key: 'cancelled' as const, label: '完全作废', count: 1 },
          ].map((tab) => {
            const isActive = filterType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setFilterType(tab.key);
                }}
                className={`px-2.5 py-1 rounded-[3px] text-[10.5px] tabular-nums font-bold flex items-center gap-1 shrink-0 cursor-pointer border transition-all ${
                  isActive
                    ? 'bg-[#006494] text-white border-[#006494] shadow-2xs'
                    : tab.isAlert
                    ? 'bg-white border-[#f0c9c6] text-[#a01616] hover:bg-[#fdf0ef]'
                    : tab.isReady
                    ? 'bg-white border-[#c4dcbc] text-[#006d36] hover:bg-[#edf3ec]'
                    : 'bg-white border-[#dcdad1] text-[#5A5854] hover:bg-[#FCFCFB]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-[2px] text-[9px] font-bold ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : tab.isAlert
                      ? 'bg-[#ba1a1a] text-white'
                      : tab.isReady
                      ? 'bg-[#dfe9dc] text-[#006d36]'
                      : 'bg-[#F6F6F4] text-[#71767B]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex-1 bg-white border border-[#dcdad1] rounded-[3px] flex items-center px-2.5 py-1 shadow-2xs focus-within:border-[#006494] focus-within:ring-1 focus-within:ring-[#006494]/20 transition-all">
            <span className="material-symbols-outlined text-[15px] text-[#006494] mr-1">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入号段 #B03 / 尾号 / 预点餐品..."
              className="w-full bg-transparent text-[11px] text-[#1a1c1b] outline-none placeholder:text-[#A8A6A1] font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[#A8A6A1] hover:text-[#71767B] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px]">cancel</span>
              </button>
            )}
          </div>

          {/* 全景叫号界面核心创建叫号主入口 (深海工业蓝高对比 + 26字母标识) */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setIsTakeTicketModalOpen(true);
            }}
            className="bg-[#006494] hover:bg-[#005580] text-white px-3 py-1 rounded-[3px] text-[10.5px] tabular-nums font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">add_circle</span>
            <span>创建叫号</span>
            <span className="text-[8.5px] bg-white/25 px-1 rounded-[2px]">A-Z</span>
          </button>

          {/* 按照图片批注: 美化元素去除黑底 -> 晴空蓝专业 POS 按钮 */}
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              showToast('已同步智能恒温柜到车待自提队列');
            }}
            className="bg-[#f0f9ff] hover:bg-[#e0f2fe] border border-[#bae6fd] text-[#006494] px-2.5 py-1 rounded-[3px] text-[10.5px] tabular-nums font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-all shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">sync</span>
            <span>同步待自提</span>
          </button>
        </div>

        {/* 号段快捷字母过滤器 (全部 / A小桌 / B中桌 / C大桌 / D包厢 / P自提 / 其它字母) */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar tabular-nums text-[9.5px] pt-0.5">
          <span className="text-[#A8A6A1] font-bold shrink-0 text-[9px] mr-0.5">号段:</span>
          {[
            { key: 'all', label: '全部号段' },
            { key: 'A', label: 'A小桌' },
            { key: 'B', label: 'B中桌' },
            { key: 'C', label: 'C大桌' },
            { key: 'D', label: 'D包厢' },
            { key: 'P', label: 'P自提' },
            { key: 'other', label: '其它字母' },
          ].map((item) => {
            const count =
              item.key === 'all'
                ? tickets.length
                : item.key === 'other'
                ? tickets.filter(
                    (t) =>
                      !['A', 'B', 'C', 'D', 'P'].includes(
                        t.id.replace(/^#/, '')[0]?.toUpperCase()
                      )
                  ).length
                : tickets.filter((t) =>
                    t.id.replace(/^#/, '').toUpperCase().startsWith(item.key)
                  ).length;
            const isSel = letterFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setLetterFilter(item.key);
                }}
                className={`px-2 py-0.5 rounded-[2px] border cursor-pointer shrink-0 transition-all ${
                  isSel
                    ? 'bg-[#006494] text-white border-[#006494] font-bold shadow-2xs'
                    : 'bg-white border-[#dcdad1] text-[#71767B] hover:bg-[#FCFCFB]'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`ml-1 text-[8.5px] opacity-80 ${
                    isSel ? 'text-white' : 'text-[#A8A6A1]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 全场呼叫广播 HUD 状态条 (实时声波跳动与重呼/入座快捷控制) */}
        {activeCallingTicket && (
          <div className="w-full bg-[#006494] text-white p-2.5 rounded-[4px] shadow-sm flex items-center justify-between gap-2 border border-[#005580] animate-intro-down">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px] animate-pulse">
                  volume_up
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 tabular-nums flex-wrap">
                  <span className="text-[13px] font-black bg-white text-[#006494] px-1.5 py-0.2 rounded-[2px]">
                    {activeCallingTicket.id}
                  </span>
                  <span className="font-bold text-[12px] truncate">
                    {activeCallingTicket.customer}
                  </span>
                  <span className="text-[10px] text-white/80">({activeCallingTicket.spec})</span>
                  <span className="text-[9px] bg-[#c99b3a] text-[#5e3200] font-bold px-1.5 py-0.2 rounded-[2px]">
                    已广播 {activeCallingTicket.count} 次
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[9px] text-white/80 mt-0.5">
                  <span className="flex gap-0.5 items-end h-2.5">
                    <span className="w-0.5 h-1.5 bg-[#7fae76] animate-pulse"></span>
                    <span className="w-0.5 h-2.5 bg-[#7fae76] animate-pulse"></span>
                    <span className="w-0.5 h-1 bg-[#7fae76] animate-pulse"></span>
                  </span>
                  <span>广播中：请宾客就席</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 tabular-nums text-[10px]">
              <button
                type="button"
                onClick={() =>
                  handleCallSpeaker(
                    activeCallingTicket.id,
                    activeCallingTicket.customer,
                    activeCallingTicket.spec
                  )
                }
                className="bg-white/20 hover:bg-white/30 text-white px-2 py-1 rounded-[2px] font-bold cursor-pointer active:scale-95"
              >
                再播
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast(
                    `✓ 已确认安排 ${activeCallingTicket.id} (${activeCallingTicket.customer}) 就席入座！`
                  );
                  setTickets((prev) =>
                    prev.map((t) =>
                      t.id === activeCallingTicket.id
                        ? { ...t, status: 'ready', statusLabel: '已就席出餐' }
                        : t
                    )
                  );
                  setActiveCallingTicket(null);
                }}
                className="bg-[#006d36] hover:bg-[#2b593f] text-white px-2 py-1 rounded-[2px] font-bold cursor-pointer active:scale-95"
              >
                入座
              </button>
              <button
                type="button"
                onClick={() => {
                  handlePostpone(activeCallingTicket.id);
                  setActiveCallingTicket(null);
                }}
                className="bg-[#c26d00] hover:bg-[#a85b00] text-white px-2 py-1 rounded-[2px] font-bold cursor-pointer active:scale-95"
              >
                顺延
              </button>
              <button
                type="button"
                onClick={() => setActiveCallingTicket(null)}
                className="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white cursor-pointer ml-1"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. 票务列表集成等位预点单联动状态 (菜品清单全面改为表单式) */}
      <section className="w-full bg-white border border-[#dcdad1] rounded-[4px] shadow-2xs overflow-hidden">
        {/* 表头 */}
        <div className="bg-[#FAF9F7] border-b border-[#dcdad1] px-2.5 py-1.5 grid grid-cols-12 gap-1 tabular-nums text-[9px] text-[#8A9096] uppercase items-center font-bold">
          <div className="col-span-2 text-left">序号 / 桌型</div>
          <div className="col-span-4 text-left">顾客 / 预点餐品联动</div>
          <div className="col-span-3 text-center">等位标定 / 状态</div>
          <div className="col-span-3 text-right pr-1">进度 / 处置</div>
        </div>

        {/* 表单行数据 */}
        <div className="divide-y divide-[#dcdad1]/60">
          {filteredTickets.map((ticket) => {
            const isExpanded = expandedRowId === ticket.id;
            const isAlert = ticket.status === 'overdue';
            const isReady = ticket.status === 'ready';
            const cleanDrill = drilledOrderId ? drilledOrderId.replace(/^#/, '') : null;
            const isDrilled =
              cleanDrill &&
              (ticket.id.replace(/^#/, '') === cleanDrill ||
                (ticket.orderNo && ticket.orderNo.replace(/^#/, '').includes(cleanDrill)));
            const isDrillActive =
              expandedDrillId === ticket.id ||
              (ticket.orderNo && expandedDrillId === ticket.orderNo);

            return (
              <article
                key={ticket.id}
                className={`transition-colors ${
                  isDrilled ? 'bg-[#f0f9ff]/70 border-l-4 border-l-[#006494]' : ''
                }`}
              >
                {/* 摘要行 */}
                <div
                  onClick={() => toggleRowDrawer(ticket.id)}
                  className={`px-2.5 py-2 grid grid-cols-12 gap-1 items-center hover:bg-[#FAF9F7]/70 cursor-pointer select-none transition-colors ${
                    isExpanded ? 'bg-[#f0f9ff]/30' : ''
                  }`}
                >
                  {/* 列 1: 序号/桌型 */}
                  <div className="col-span-2 flex items-center gap-1 min-w-0 tabular-nums">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleDrill(ticket.orderNo || ticket.id);
                      }}
                      className={`text-[12.5px] font-extrabold px-1.5 py-0.5 rounded-[2px] leading-none cursor-pointer hover:opacity-85 transition-opacity ${
                        isAlert
                          ? 'bg-[#fdf0ef] text-[#881313] border border-[#e5aba6]'
                          : isReady
                          ? 'bg-[#edf3ec] text-[#006d36] border border-[#a3c79a]'
                          : ticket.status === 'held'
                          ? 'bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8]'
                          : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                      }`}
                      title="点击展开全域功能穿透"
                    >
                      {ticket.id}
                    </button>
                    <span className="text-[9px] text-[#8A9096] font-medium truncate">
                      {ticket.spec}
                    </span>
                  </div>

                  {/* 列 2: 顾客与预点餐品联动 (改表单式微胶囊胶囊摘要) */}
                  <div className="col-span-4 min-w-0 pr-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11.5px] font-bold text-[#1a1c1b] truncate">
                        {ticket.customer}
                      </span>
                      <span className="tabular-nums text-[9px] text-[#A8A6A1] font-medium">
                        {ticket.phone}
                      </span>
                    </div>

                    {/* 菜品清单表单化摘要条 */}
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="material-symbols-outlined text-[12px] text-[#006494] shrink-0">
                        restaurant_menu
                      </span>
                      <span className="text-[9px] text-[#006494] font-bold bg-[#eef3fa] border border-[#c9d8ec] px-1.5 py-0.2 rounded-[2px] truncate flex items-center gap-1">
                        <span>{ticket.dish}</span>
                        <span className="tabular-nums text-[8.5px] bg-[#006494] text-white px-1 rounded-[1px]">
                          {ticket.dishes.length}道
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* 列 3: 等位标定与状态 */}
                  <div className="col-span-3 tabular-nums text-center">
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-[2px] inline-block ${
                        isAlert
                          ? 'bg-[#fdf0ef] text-[#881313] border border-[#f0c9c6] font-extrabold'
                          : isReady
                          ? 'bg-[#edf3ec] text-[#006d36] border border-[#c4dcbc]'
                          : ticket.status === 'held'
                          ? 'bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8]'
                          : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                      }`}
                    >
                      {ticket.statusLabel}
                    </span>
                    <div className="text-[8.5px] text-[#A8A6A1] mt-0.5 font-medium">
                      {ticket.waitTimeDesc}
                    </div>
                  </div>

                  {/* 列 4: 进度 / 处置 */}
                  <div className="col-span-3 flex items-center justify-end gap-1.5 tabular-nums">
                    <div className="text-right">
                      {ticket.progressPercent ? (
                        <>
                          <span className="text-[9px] text-[#a01616] font-extrabold">
                            {ticket.progressPercent}%
                          </span>
                          <div className="w-12 bg-[#E2E2DF] h-1.5 rounded-[1px] overflow-hidden mt-0.5">
                            <div className="bg-[#a01616] h-full w-full animate-pulse" />
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-[9px] text-[#006d36] font-bold">就席就绪</span>
                          <div className="text-[8px] text-[#A8A6A1] truncate max-w-[60px]">
                            {ticket.frontTablesDesc}
                          </div>
                        </>
                      )}
                    </div>
                    <span
                      className={`material-symbols-outlined text-[16px] text-[#A8A6A1] transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#006494]' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </div>
                </div>

                {/* 行内原生功能穿透条 (Zero Floating) */}
                {isDrillActive && (
                  <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
                    <OrderInlineDrillStrip
                      orderId={ticket.orderNo || ticket.id}
                      currentView="call-workbench"
                      onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                      showToast={showToast}
                      onClose={() => setExpandedDrillId(null)}
                    />
                  </div>
                )}

                {/* 按照图片批注: 菜品清单改为表单式 (抽屉表单结构化表格 + 4大无黑底操作按钮) */}
                {isExpanded && (
                  <div className="bg-[#FAF9F7] border-t border-[#dcdad1] p-2.5 space-y-2 animate-intro-down">
                    {/* 表单标头说明条 */}
                    <div className="flex items-center justify-between text-[10px] tabular-nums pb-1 border-b border-[#E2E2DF]">
                      <div className="flex items-center gap-1.5 text-[#5A5854]">
                        <span className="material-symbols-outlined text-[14px] text-[#006494]">
                          table_chart
                        </span>
                        <span className="font-bold">预点备餐结构化表单</span>
                        {ticket.orderNo && (
                          <button
                            type="button"
                            onClick={() => handleToggleDrill(ticket.orderNo!)}
                            className="bg-[#eef3fa] hover:bg-[#dbe6f5] text-[#006494] border border-[#c9d8ec] px-1.5 py-0.2 rounded font-bold text-[9px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
                            title="点击展开全域功能穿透"
                          >
                            <span>{ticket.orderNo}</span>
                            <span className="material-symbols-outlined text-[11px]">launch</span>
                          </button>
                        )}
                        <span className="bg-[#edf3ec] text-[#006d36] border border-[#c4dcbc] px-1.5 py-0.2 rounded font-bold text-[9px]">
                          入座即出餐
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[#8A9096]">预点小计:</span>
                        <strong className="text-[#006494] font-bold text-[11px]">
                          ¥{ticket.totalAmount.toFixed(2)}
                        </strong>
                      </div>
                    </div>

                    {/* 表单式菜品清单 (Form-Style Table) */}
                    <div className="bg-white rounded-[3px] border border-[#E2E2DF] overflow-hidden shadow-2xs">
                      {/* 表格标头 */}
                      <div className="grid grid-cols-12 gap-1 px-2 py-1 bg-[#FCFCFB] text-[9px] tabular-nums font-bold text-[#8A9096] border-b border-[#E2E2DF] items-center">
                        <span className="col-span-5">菜品品名</span>
                        <span className="col-span-2 text-center">规格客制</span>
                        <span className="col-span-2 text-center">出餐档口</span>
                        <span className="col-span-1 text-center">数量</span>
                        <span className="col-span-2 text-right">进度/小计</span>
                      </div>

                      {/* 表格明细条目 */}
                      <div className="divide-y divide-[#F6F6F4] tabular-nums text-[10px]">
                        {ticket.dishes.map((dish, dIdx) => (
                          <div
                            key={dish.id || dIdx}
                            className="grid grid-cols-12 gap-1 px-2 py-1.5 items-center hover:bg-[#FCFCFB]/80 transition-colors"
                          >
                            {/* 品名 */}
                            <div className="col-span-5 flex items-center gap-1.5 truncate">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#006494] shrink-0" />
                              <strong className="text-[#1a1c1b] truncate font-bold text-[10.5px]">
                                {dish.name}
                              </strong>
                            </div>

                            {/* 规格 */}
                            <div className="col-span-2 text-center text-[#8A9096] text-[9px] truncate">
                              {dish.spec}
                            </div>

                            {/* 档口 */}
                            <div className="col-span-2 text-center">
                              <span className="px-1 py-0.2 rounded bg-[#F6F6F4] text-[#5A5854] text-[8.5px] font-bold border border-[#E2E2DF]">
                                {dish.station}
                              </span>
                            </div>

                            {/* 数量 */}
                            <div className="col-span-1 text-center font-bold text-[#37352F]">
                              x{dish.qty}
                            </div>

                            {/* 状态与小计 */}
                            <div className="col-span-2 text-right flex flex-col items-end">
                              <span
                                className={`text-[8px] font-bold px-1 py-0.2 rounded-[2px] leading-none ${
                                  dish.status === 'ready'
                                    ? 'bg-[#edf3ec] text-[#006d36] border border-[#c4dcbc]'
                                    : dish.status === 'making'
                                    ? 'bg-[#fdf6e3] text-[#8f4d00] border border-[#ecd9a8]'
                                    : dish.status === 'warming'
                                    ? 'bg-[#eef3fa] text-[#006494] border border-[#c9d8ec]'
                                    : 'bg-[#F6F6F4] text-[#8A9096]'
                                }`}
                              >
                                {dish.statusText}
                              </span>
                              <span className="text-[9.5px] text-[#37352F] font-bold mt-0.5">
                                ¥{(dish.price * dish.qty).toFixed(2)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 表单底栏操作条 (加菜入口 & 出餐协同) */}
                      <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#E2E2DF] flex items-center justify-between text-[9px] text-[#8A9096] tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#244c35] font-bold flex items-center gap-0.5">
                            <span className="material-symbols-outlined text-[12px]">check_circle</span>
                            <span>KDS连线 · 入座自动挂单打印</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            sound.playTick();
                            setAddDishTargetTicketId(ticket.id);
                          }}
                          className="text-[#006494] hover:bg-[#eef3fa] px-1.5 py-0.5 rounded border border-[#c9d8ec] font-bold flex items-center gap-0.5 cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-[11px]">add</span>
                          <span>预点加菜</span>
                        </button>
                      </div>
                    </div>

                    {/* 按照图片批注: 美化元素去除黑底 -> 4大标准高质感操作按钮 (无黑底) */}
                    <div className="grid grid-cols-4 gap-1.5 tabular-nums pt-1">
                      {/* 按钮 1: 现场呼叫 (美化去除黑底 -> 温暖活力播报橙) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCallSpeaker(ticket.id, ticket.customer, ticket.spec);
                        }}
                        className="bg-[#ea580c] hover:bg-[#c2410c] text-white py-1.5 rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[14px]">volume_up</span>
                        <span>现场呼叫</span>
                      </button>

                      {/* 按钮 2: 入座出餐 (经典翡翠绿) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playCompleteChime();
                          showToast(`✓ 已确认安排 ${ticket.id} (${ticket.customer}) 入座并出单！`);
                        }}
                        className="bg-[#006d36] hover:bg-[#005528] text-white py-1.5 rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[14px]">table_restaurant</span>
                        <span>入座出餐</span>
                      </button>

                      {/* 按钮 3: 顺延3位 (直立质感白底灰边) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePostpone(ticket.id);
                        }}
                        className="bg-white border border-[#cbd5e1] hover:bg-[#FCFCFB] text-[#5A5854] py-1.5 rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[14px] text-[#8A9096]">low_priority</span>
                        <span>顺延3位</span>
                      </button>

                      {/* 按钮 4: 后厨快催 (美化去除黑底 -> 晴空蓝加急按钮) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFastKitchenExpedite(ticket.id);
                        }}
                        className="bg-[#f0f9ff] border border-[#bae6fd] text-[#006494] hover:bg-[#e0f2fe] py-1.5 rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-[14px]">mic</span>
                        <span>后厨快催</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* 5. 扫码枪核验 & 现场快速取号条 (按照图片批注: 美化元素去除黑底) */}
      <section className="w-full bg-white border border-[#dcdad1] rounded-[4px] p-2 flex items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-1.5 flex-1 min-w-0 bg-[#FAF9F7] border border-[#dcdad1] rounded-[3px] px-2.5 py-1.5 focus-within:border-[#006494] focus-within:bg-white focus-within:ring-1 focus-within:ring-[#006494]/20 transition-all">
          <span className="material-symbols-outlined text-[16px] text-[#006494] shrink-0">
            barcode_scanner
          </span>
          <input
            type="text"
            placeholder="扫码枪核验 / 验单码"
            className="w-full bg-transparent tabular-nums text-[11px] outline-none text-[#1a1c1b] placeholder:text-[#A8A6A1] font-medium"
          />
        </div>

        {/* 按照图片批注: 快速取号美化去除黑底 -> 使用深海工业蓝主按钮 */}
        <button
          type="button"
          onClick={() => {
            sound.playTick();
            setIsTakeTicketModalOpen(true);
          }}
          className="bg-[#006494] hover:bg-[#005580] text-white px-3.5 py-1.5 rounded-[3px] text-[11px] tabular-nums font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all shadow-xs cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">add_circle</span>
          <span>快速取号</span>
        </button>
      </section>

      {/* 6. 可选折叠展开的时空甘特与HUD遥测中枢 */}
      <div className="w-full pt-1">
        <button
          type="button"
          onClick={() => {
            sound.playTick();
            setIsGanttOpen(!isGanttOpen);
          }}
          className="w-full flex items-center justify-between px-3 py-1.5 bg-white border border-[#dcdad1] rounded-[4px] text-[10px] tabular-nums text-[#71767B] hover:text-[#006494] transition-colors shadow-2xs cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px] text-[#006494]">
              stacked_line_chart
            </span>
            <span className="font-bold">全域时序甘特与工控遥测 (Gantt-Flow & HUD)</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-[#A8A6A1]">
              {isGanttOpen ? '收起面板' : '展开查看 0~45m 刻度'}
            </span>
            <span
              className={`material-symbols-outlined text-[14px] transition-transform duration-200 ${
                isGanttOpen ? 'rotate-180' : ''
              }`}
            >
              expand_more
            </span>
          </div>
        </button>

        {isGanttOpen && (
          <div className="mt-2 space-y-2 animate-intro-down">
            {/* 4 联工控仪表阵列 */}
            <div className="bg-white border border-[#dcdad1] rounded-[4px] grid grid-cols-4 divide-x divide-[#dcdad1]/60 tabular-nums text-center p-1 shadow-2xs">
              <div className="p-1.5 flex flex-col justify-between">
                <span className="text-[8.5px] text-[#8A9096] font-bold">等位均时</span>
                <span className="text-[13px] font-bold text-[#006494]">
                  <CashRegisterTicker value="18.4" />m
                </span>
                <span className="text-[8px] text-[#A8A6A1]">标定 15m</span>
              </div>
              <div className="p-1.5 flex flex-col justify-between">
                <span className="text-[8.5px] text-[#8A9096] font-bold">在席翻台</span>
                <span className="text-[13px] font-bold text-[#006d36]">
                  <CashRegisterTicker value="18" />/24席
                </span>
                <span className="text-[8px] text-[#006d36]">稳态 42m/翻</span>
              </div>
              <div className="p-1.5 flex flex-col justify-between">
                <span className="text-[8.5px] text-[#8A9096] font-bold">损耗弃号</span>
                <span className="text-[13px] font-bold text-[#8f4d00]">
                  <CashRegisterTicker value="3.5" />%
                </span>
                <span className="text-[8px] text-[#A8A6A1]">作废 1 席</span>
              </div>
              <div className="p-1.5 flex flex-col justify-between">
                <span className="text-[8.5px] text-[#8A9096] font-bold">履约信度</span>
                <span className="text-[13px] font-bold text-[#006d36]">
                  <CashRegisterTicker value="96.2" />%
                </span>
                <span className="text-[8px] text-[#A8A6A1]">时差 &lt; 2m</span>
              </div>
            </div>

            {/* 时空流转甘特对比条 */}
            <div className="bg-white border border-[#dcdad1] rounded-[4px] p-2 space-y-1.5 shadow-2xs tabular-nums">
              <div className="flex justify-between text-[8px] text-[#A8A6A1] px-0.5 border-b border-[#F6F6F4] pb-1">
                <span>0m 取号</span>
                <span>15m 小桌标定</span>
                <span>25m 中桌标定</span>
                <span>35m 警戒</span>
                <span>45m+ 超时</span>
              </div>
              {/* B03 轨 */}
              <div className="bg-[#FAF9F7] p-1.5 rounded-[2px] border border-[#E2E2DF]">
                <div className="flex items-center justify-between text-[8.5px] mb-1">
                  <span className="font-bold text-[#a01616]">#B03 王总 (已等32m)</span>
                  <span className="text-[#a01616] font-bold animate-pulse">待撮合 A2 翻台空席</span>
                </div>
                <div className="w-full h-3 bg-[#F6F6F4] rounded-[2px] overflow-hidden flex">
                  <div className="bg-[#ba1a1a] h-full w-[70%] flex items-center justify-center text-[7.5px] text-white font-bold">
                    排队 25m + 超时 7m
                  </div>
                  <div className="bg-[#006494] h-full w-[18%] flex items-center justify-center text-[7.5px] text-white font-bold">
                    餐备齐
                  </div>
                  <div className="bg-[#006d36] h-full w-[12%] flex items-center justify-center text-[7.5px] text-white font-bold">
                    即出
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 预点加菜快捷选择弹窗 */}
      {addDishTargetTicketId && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-intro-down">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] bg-white rounded-[6px] p-3.5 shadow-2xl border border-[#E2E2DF] space-y-2.5"
          >
            <div className="flex items-center justify-between border-b border-[#F6F6F4] pb-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#006494]">
                  restaurant
                </span>
                <h4 className="text-[12.5px] font-bold text-[#111827]">
                  为 {addDishTargetTicketId} 录入预点菜品
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setAddDishTargetTicketId(null)}
                className="w-6 h-6 rounded bg-[#F6F6F4] flex items-center justify-center text-[#8A9096] hover:text-[#37352F] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
              {PRESET_ADD_DISHES.map((d, idx) => (
                <div
                  key={idx}
                  onClick={() => handleAddDish(d)}
                  className="flex items-center justify-between p-2 rounded-[4px] bg-[#FAF9F7] hover:bg-[#eef3fa] border border-[#E2E2DF] hover:border-[#adc4dd] cursor-pointer transition-all"
                >
                  <div className="flex flex-col min-w-0 pr-1">
                    <strong className="text-[11.5px] text-[#111827] truncate">{d.name}</strong>
                    <div className="flex items-center gap-1 text-[9.5px] text-[#8A9096] mt-0.5">
                      <span>{d.spec}</span>
                      <span>·</span>
                      <span className="text-[#006494] font-bold">{d.station}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="tabular-nums text-[#006494] text-[12px]">¥{d.price}</strong>
                    <button
                      type="button"
                      className="px-2 py-1 rounded bg-[#006494] text-white text-[10px] font-bold flex items-center gap-0.5"
                    >
                      <span className="material-symbols-outlined text-[12px]">add</span>
                      <span>加入</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 现场创建叫号与等位排队登记弹窗 (复用 RegisterQueueModal: 支持 A-Z 26字母、1-0 数字自定义或随机顺序生成) */}
      {isTakeTicketModalOpen && (
        <RegisterQueueModal
          isOpen={isTakeTicketModalOpen}
          onClose={() => setIsTakeTicketModalOpen(false)}
          title="现场叫号登记"
          subtitle="首字母 A-Z 与自定义数字"
          existingIds={tickets.map((t) => t.id)}
          initialLetter="A"
          onAddQueue={() => {
            // Queue sync
          }}
          onAddTicketDetail={(detail) => {
            sound.playCompleteChime();
            const dishText = detail.allowPreOrder
              ? (detail.note.trim() || '微信预点双人餐就绪')
              : '未开启预点 (仅排位取号)';
            const newTicket: TicketItem = {
              id: detail.ticketId,
              spec: detail.tableTypeLabel,
              customer: detail.customerName.trim() || '现场贵宾',
              phone: detail.phone.trim() ? detail.phone.slice(-4) : '6688',
              dish: dishText,
              totalAmount: detail.allowPreOrder ? (detail.preOrderAmount || 128) : 0,
              dishes: detail.allowPreOrder
                ? [
                    {
                      id: `dish-${Date.now()}`,
                      name: detail.note.trim() || '主厨推荐双人精选餐',
                      spec: '标准份',
                      station: '炙烤档',
                      qty: 1,
                      price: detail.preOrderAmount || 128,
                      status: 'making',
                      statusText: '备餐中',
                    },
                  ]
                : [],
              status: 'ready',
              statusLabel: '排队中',
              waitTimeDesc: `预计等候 ~${detail.estimatedWait}m`,
              frontTablesDesc: `前方候补 ${tickets.filter((t) => t.status === 'ready' || t.status === 'overdue').length} 桌`,
              kitchenDetail: detail.allowPreOrder
                ? `${detail.tableTypeLabel} (${detail.preference} · 预点单联动已同步后厨)`
                : `${detail.tableTypeLabel} (${detail.preference} · 纯排号等位)`,
            };
            setTickets((prev) => [newTicket, ...prev]);
            showToast(
              detail.allowPreOrder
                ? `已出票 ${detail.ticketId} · 预点已同步`
                : `已出票 ${detail.ticketId}`
            );
            setIsTakeTicketModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
