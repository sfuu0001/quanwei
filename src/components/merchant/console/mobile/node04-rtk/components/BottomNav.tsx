import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { NavTab } from '../types';
import { sound } from '../utils/audio';
import { CashRegisterTicker } from './ui/CashRegisterTicker';

export type { NavTab };
export type TableEmbeddedView = 'none' | 'queue' | 'metrics-donut';
export type OrderEmbeddedView =
  | 'none'
  | 'dispatch-list'
  | 'radar-sla'
  | 'settlement-risk'
  | 'scanner-delivery'
  | 'stream-orders'
  | 'urgent-dispatch'
  | 'timeline-pass'
  | 'call-workbench';

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  alertCount: number;
  unpaidCreditCount?: number;
  totalOrdersCount?: number;
  queueCount?: number;
  occupancyRate?: number;
  currentEmbeddedView?: TableEmbeddedView;
  onSelectEmbeddedView?: (view: TableEmbeddedView) => void;
  currentOrderEmbeddedView?: OrderEmbeddedView;
  onSelectOrderEmbeddedView?: (view: OrderEmbeddedView) => void;
}

interface NavItemConfig {
  id: NavTab;
  label: string;
  title: string;
  icon: (active: boolean) => React.ReactNode;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  alertCount,
  unpaidCreditCount = 0,
  totalOrdersCount = 14,
  queueCount = 2,
  occupancyRate = 50,
  currentEmbeddedView = 'metrics-donut',
  onSelectEmbeddedView,
  currentOrderEmbeddedView = 'dispatch-list',
  onSelectOrderEmbeddedView,
}) => {
  const [isPullUpOpen, setIsPullUpOpen] = useState(false);
  const [isOrdersPullUpOpen, setIsOrdersPullUpOpen] = useState(false);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartYRef = useRef<number>(0);

  const handleTabClick = (tab: NavTab) => {
    sound.playTick();
    if (tab === 'tables' && activeTab === 'tables') {
      setIsPullUpOpen((prev) => !prev);
      setIsOrdersPullUpOpen(false);
    } else if (tab === 'orders' && activeTab === 'orders') {
      setIsOrdersPullUpOpen((prev) => !prev);
      setIsPullUpOpen(false);
    } else {
      setIsPullUpOpen(false);
      setIsOrdersPullUpOpen(false);
      onChangeTab(tab);
    }
  };

  const navItems: NavItemConfig[] = [
    {
      id: 'orders',
      label: '工单',
      title: '全渠道工单总控 (待接单/退单审核/挂账风控)',
      icon: (active) => (
        <svg
          className={`w-[18px] h-[18px] transition-transform duration-200 ${
            active
              ? 'scale-105 text-[#006699]'
              : 'text-[#8A9096] group-hover:scale-105 group-hover:text-[#5A5854]'
          }`}
          viewBox="0 0 24 24"
          fill={active ? 'currentColor' : 'none'}
          fillOpacity={active ? '0.14' : '0'}
          stroke="currentColor"
          strokeWidth={active ? '1.6' : '1.3'}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8" />
          <path d="M8 12h8" />
          <path d="M8 16h5" />
        </svg>
      ),
    },
    {
      id: 'tables',
      label: '台位',
      title: '堂食台位',
      icon: (active) => (
        <svg
          className={`w-[18px] h-[18px] transition-transform duration-200 ${
            active ? 'scale-105 text-[#006699]' : 'text-[#8A9096] group-hover:scale-105 group-hover:text-[#5A5854]'
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? '1.6' : '1.3'}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Refined dining table top */}
          <rect
            x="3"
            y="6"
            width="18"
            height="3.5"
            rx="1"
            fill={active ? 'currentColor' : 'none'}
            fillOpacity={active ? '0.14' : '0'}
          />
          {/* Table legs & horizontal reinforcement */}
          <path d="M6 9.5v8.5" />
          <path d="M18 9.5v8.5" />
          <path d="M8 18h8" />
          {/* Side chairs */}
          <path d="M2 12h1v5" />
          <path d="M21 12h1v5" />
        </svg>
      ),
    },
    {
      id: 'ticket-expedite',
      label: '划菜',
      title: '档口划菜',
      icon: (active) => (
        <svg
          className={`w-[18px] h-[18px] transition-transform duration-200 ${
            active ? 'scale-105 text-[#006699]' : 'text-[#8A9096] group-hover:scale-105 group-hover:text-[#5A5854]'
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? '1.6' : '1.3'}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9.5 7h10.5" />
          <path d="M9.5 12h10.5" />
          <path d="M9.5 17h10.5" />
          <path
            d="M3.5 7l2 2 3-3"
            stroke={active ? '#006699' : 'currentColor'}
            strokeWidth={active ? '1.8' : '1.4'}
          />
          <path
            d="M3.5 12l2 2 3-3"
            stroke={active ? '#006699' : 'currentColor'}
            strokeWidth={active ? '1.8' : '1.4'}
          />
          <path
            d="M3.5 17l2 2 3-3"
            stroke={active ? '#006699' : 'currentColor'}
            strokeWidth={active ? '1.8' : '1.4'}
          />
        </svg>
      ),
    },
    {
      id: 'rush-alerts',
      label: '应急',
      title: '应急调度',
      icon: (active) => (
        <svg
          className={`w-[18px] h-[18px] transition-transform duration-200 ${
            active ? 'scale-105 text-[#006699]' : 'text-[#8A9096] group-hover:scale-105 group-hover:text-[#5A5854]'
          }`}
          viewBox="0 0 24 24"
          fill={active ? 'currentColor' : 'none'}
          fillOpacity={active ? '0.14' : '0'}
          stroke="currentColor"
          strokeWidth={active ? '1.6' : '1.3'}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M13 2L4 13.5h7l-1 8.5 9-11.5h-7l1-8.5z" />
        </svg>
      ),
    },
    {
      id: 'bay-monitoring',
      label: '柜位',
      title: '柜位遥测',
      icon: (active) => (
        <svg
          className={`w-[18px] h-[18px] transition-transform duration-200 ${
            active ? 'scale-105 text-[#006699]' : 'text-[#8A9096] group-hover:scale-105 group-hover:text-[#5A5854]'
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? '1.6' : '1.3'}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect
            x="3"
            y="3"
            width="7.5"
            height="7.5"
            rx="1.5"
            fill={active ? 'currentColor' : 'none'}
            fillOpacity={active ? '0.14' : '0'}
          />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
          <rect
            x="13.5"
            y="13.5"
            width="7.5"
            height="7.5"
            rx="1.5"
            fill={active ? 'currentColor' : 'none'}
            fillOpacity={active ? '0.14' : '0'}
          />
        </svg>
      ),
    },
  ];

  return (
    <>
      {/* Orders Pull-Up Bubble Menu (工单顶栏内嵌 4 大全新界面上拉菜单) */}
      <AnimatePresence>
        {isOrdersPullUpOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[0.5px]"
              onClick={(e) => {
                e.stopPropagation();
                setIsOrdersPullUpOpen(false);
              }}
            />

            <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 pointer-events-none">
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-[56px] left-1.5 pointer-events-auto"
              >
                <div className="relative w-[274px] max-h-[78vh] overflow-y-auto no-scrollbar bg-white/95 backdrop-blur-xl rounded-[12px] border-[0.5px] border-[#E2E2DF]/90 shadow-2xl p-2 flex flex-col gap-1.5 text-[#37352F]">
                  {/* Header */}
                  <div className="flex items-center justify-between pb-1.5 px-1 border-b-[0.5px] border-[#F6F6F4]">
                    <span className="text-[11px] font-bold text-[#5A5854] flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px] text-[#006699]">
                        layers
                      </span>
                      <span>工单顶栏内嵌</span>
                    </span>
                    <span className="text-[9px] tabular-nums text-[#006699] bg-[#eef3fa] px-1.5 py-0.2 rounded font-bold border-[0.5px] border-[#c9d8ec]">
                      Urban Radar · 8大视图
                    </span>
                  </div>

                  {/* 1. 全渠道工单总控流 */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('dispatch-list');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'dispatch-list'
                        ? 'bg-[#eef3fa]/90 border-[#c9d8ec] text-[#006699] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'dispatch-list'
                            ? 'bg-[#006699] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#006699]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">全渠道工单总控</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          6状态分栏 · 4渠道 · 补偿回滚
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#006699] text-white font-bold shrink-0">
                      <CashRegisterTicker value={`${totalOrdersCount}单`} />
                    </span>
                  </button>

                  {/* 2. 全域态势与履约雷达 (Screen c9cd22452a8544a194e6a50790652e71) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('radar-sla');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'radar-sla'
                        ? 'bg-[#edf3ec]/90 border-[#c4dcbc] text-[#059669] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'radar-sla'
                            ? 'bg-[#059669] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#059669]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">radar</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">全域履约雷达</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          三栖吞吐漏斗 · 档口热力SLA
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#059669] text-white font-bold shrink-0">
                      <CashRegisterTicker value="98.4%" />
                    </span>
                  </button>

                  {/* 3. 营收清分与退单风控 (Screen 8f8c10dedad442dbb1789755224daadf) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('settlement-risk');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'settlement-risk'
                        ? 'bg-[#fdf0ef]/90 border-[#f0c9c6] text-[#be123c] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'settlement-risk'
                            ? 'bg-[#be123c] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#be123c]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          account_balance
                        </span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">清分与挂账风控</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          实付净得清分 · 挂账退单台账
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#be123c] text-white font-bold shrink-0">
                      <CashRegisterTicker value={`${unpaidCreditCount}待结`} />
                    </span>
                  </button>

                  {/* 4. 扫码核销与专送骑手联调 (Screen 10e021853988451a8e19d03e0fdd062f) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('scanner-delivery');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'scanner-delivery'
                        ? 'bg-[#eef3fa]/90 border-[#c9d8ec] text-[#4338ca] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'scanner-delivery'
                            ? 'bg-[#4338ca] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#4338ca]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          qr_code_scanner
                        </span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">扫码核销与骑手</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          HID光学核销 · 专送GPS轨迹
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#4338ca] text-white font-bold shrink-0">
                      GPS
                    </span>
                  </button>

                  {/* 5. 全部流水 (变体A · 极速微胶囊卡片版) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('stream-orders');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'stream-orders'
                        ? 'bg-[#eef3fa]/90 border-[#c9d8ec] text-[#006699] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'stream-orders'
                            ? 'bg-[#006699] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#006699]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">全部流水</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          极速微胶囊卡片 · 7笔¥1081
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#006699] text-white font-bold shrink-0">
                      流水
                    </span>
                  </button>

                  {/* 6. 加急催单 (变体C · 全息时空链路履约版) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('urgent-dispatch');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'urgent-dispatch'
                        ? 'bg-[#fdf6e3]/90 border-[#ecd9a8] text-[#d97706] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'urgent-dispatch'
                            ? 'bg-[#d97706] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#d97706]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">bolt</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">加急催单</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          全息时空链路 · 38单4档口
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#d97706] text-white font-bold shrink-0">
                      加急
                    </span>
                  </button>

                  {/* 7. 时序划菜 (变体B · 高密折叠行级流水版) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('timeline-pass');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'timeline-pass'
                        ? 'bg-[#edf3ec]/90 border-[#c4dcbc] text-[#059669] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'timeline-pass'
                            ? 'bg-[#059669] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#059669]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">timer</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">时序划菜</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          高密折叠行级流水 · CAN总线
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#059669] text-white font-bold shrink-0">
                      时序
                    </span>
                  </button>

                  {/* 8. 全景叫号 (CALL-SYS · VER-B 甘特在席翻台) */}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onSelectOrderEmbeddedView?.('call-workbench');
                      onChangeTab('orders');
                      setIsOrdersPullUpOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                      currentOrderEmbeddedView === 'call-workbench'
                        ? 'bg-[#006d36]/10 border-[#006d36]/30 text-[#006d36] shadow-2xs'
                        : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                          currentOrderEmbeddedView === 'call-workbench'
                            ? 'bg-[#006d36] text-white shadow-2xs'
                            : 'bg-[#F6F6F4] text-[#006d36]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">format_list_numbered</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11.5px] font-bold leading-tight">全景叫号</span>
                        <span className="text-[9.5px] text-[#8A9096] leading-tight">
                          甘特流转 · 26组在席翻台
                        </span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#006d36] text-white font-bold shrink-0">
                      叫号
                    </span>
                  </button>

                  {/* 收起顶栏内嵌选项 */}
                  {currentOrderEmbeddedView !== 'none' && (
                    <div className="pt-1 mt-0.5 border-t-[0.5px] border-[#F6F6F4]">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playTick();
                          onSelectOrderEmbeddedView?.('none');
                          setIsOrdersPullUpOpen(false);
                        }}
                        className="w-full text-center text-[10px] text-[#8A9096] hover:text-[#006699] py-0.5 cursor-pointer flex items-center justify-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          visibility_off
                        </span>
                        <span>收起顶栏内嵌面板</span>
                      </button>
                    </div>
                  )}

                  {/* Downward pointer notch aligned over the Orders button */}
                  <div className="absolute -bottom-1.5 left-[34px] w-3 h-3 bg-white border-b-[0.5px] border-r-[0.5px] border-[#E2E2DF]/90 transform rotate-45 shadow-2xs" />
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Pull-Up Bubble Menu (台位上拉菜单) */}
      <AnimatePresence>
        {isPullUpOpen && (
          <>
            {/* Click-away backdrop */}
            <div
              className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[0.5px]"
              onClick={(e) => {
                e.stopPropagation();
                setIsPullUpOpen(false);
              }}
            />

            {/* Centered shell anchor matching the 430px bottom nav container */}
            <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 pointer-events-none">
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-[56px] left-2 pointer-events-auto"
              >
                <div className="relative w-[236px] bg-white/95 backdrop-blur-xl rounded-[12px] border-[0.5px] border-[#E2E2DF]/90 shadow-2xl p-2 flex flex-col gap-1.5 text-[#37352F]">
                {/* Header - Minimalist, concise */}
                <div className="flex items-center justify-between pb-1.5 px-1 border-b-[0.5px] border-[#F6F6F4]">
                  <span className="text-[11px] font-bold text-[#5A5854] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-[#006699]">layers</span>
                    <span>顶栏内嵌</span>
                  </span>
                  <span className="text-[9px] tabular-nums text-[#006699] bg-[#eef3fa] px-1.5 py-0.2 rounded font-bold border-[0.5px] border-[#c9d8ec]">
                    态势 · 等位
                  </span>
                </div>

                {/* Option 1: 态势 (液态水球实时态势) */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    onSelectEmbeddedView?.('metrics-donut');
                    onChangeTab('tables');
                    setIsPullUpOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                    currentEmbeddedView === 'metrics-donut'
                      ? 'bg-[#eef3fa]/90 border-[#c9d8ec] text-[#006699] shadow-2xs'
                      : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                        currentEmbeddedView === 'metrics-donut'
                          ? 'bg-[#006699] text-white shadow-2xs'
                          : 'bg-[#F6F6F4] text-[#006699]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">liquor</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[11.5px] font-bold leading-tight">态势</span>
                        {currentEmbeddedView === 'metrics-donut' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#006699]" />
                        )}
                      </div>
                      <span className="text-[9.5px] text-[#8A9096] leading-tight">
                        玻璃瓶动效
                      </span>
                    </div>
                  </div>
                  <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#1a4d88] text-white font-bold shrink-0 shadow-2xs">
                    <CashRegisterTicker value={`${occupancyRate}%`} />
                  </span>
                </button>

                {/* Option 2: 等位 (排队叫号队列) */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    onSelectEmbeddedView?.('queue');
                    onChangeTab('tables');
                    setIsPullUpOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-1.5 rounded-[8px] transition-all cursor-pointer text-left border-[0.5px] ${
                    currentEmbeddedView === 'queue'
                      ? 'bg-[#fdf6e3]/90 border-[#ecd9a8] text-[#ea580c] shadow-2xs'
                      : 'hover:bg-[#FCFCFB] text-[#5A5854] border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6.5 h-6.5 rounded-full flex items-center justify-center shrink-0 ${
                        currentEmbeddedView === 'queue'
                          ? 'bg-[#c26d00] text-white shadow-2xs'
                          : 'bg-[#F6F6F4] text-[#a85b00]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">format_list_bulleted</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[11.5px] font-bold leading-tight">等位</span>
                        {currentEmbeddedView === 'queue' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00]" />
                        )}
                      </div>
                      <span className="text-[9.5px] text-[#8A9096] leading-tight">
                        排队叫号总线
                      </span>
                    </div>
                  </div>
                  <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#c26d00] text-white font-bold shrink-0 shadow-2xs">
                    <CashRegisterTicker value={`${queueCount}组`} />
                  </span>
                </button>

                {/* Close option if currently viewing embedded element */}
                {currentEmbeddedView !== 'none' && (
                  <div className="pt-1 mt-0.5 border-t-[0.5px] border-[#F6F6F4]">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        onSelectEmbeddedView?.('none');
                        setIsPullUpOpen(false);
                      }}
                      className="w-full text-center text-[10px] text-[#8A9096] hover:text-[#006699] py-0.5 cursor-pointer flex items-center justify-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[12px]">visibility_off</span>
                      <span>收起顶栏内嵌</span>
                    </button>
                  </div>
                )}

                {/* Downward pointer notch precisely aligned over the tables button icon */}
                <div className="absolute -bottom-1.5 left-[46px] w-3 h-3 bg-white border-b-[0.5px] border-r-[0.5px] border-[#E2E2DF]/90 transform rotate-45 shadow-2xs" />
              </div>
            </motion.div>
          </div>
        </>
        )}
      </AnimatePresence>

      <nav
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white/92 backdrop-blur-xl shadow-[0_-2px_15px_rgba(0,0,0,0.03)] border-t-[0.5px] border-[#E2E2DF]/80 border-x-[0.5px] border-[#E2E2DF]/80 pb-[max(env(safe-area-inset-bottom,0px),2px)] animate-intro-up select-none"
        style={{ animationDelay: '100ms' }}
      >
        <div className="flex justify-between items-center h-[50px] px-2 w-full gap-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const isTablesTab = item.id === 'tables';
            const isOrdersTab = item.id === 'orders';

            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => handleTabClick(item.id)}
                onPointerDown={() => {
                  if (isTablesTab) {
                    longPressTimerRef.current = setTimeout(() => {
                      sound.playTick();
                      setIsPullUpOpen(true);
                      setIsOrdersPullUpOpen(false);
                    }, 400);
                  } else if (isOrdersTab) {
                    longPressTimerRef.current = setTimeout(() => {
                      sound.playTick();
                      setIsOrdersPullUpOpen(true);
                      setIsPullUpOpen(false);
                    }, 400);
                  }
                }}
                onPointerUp={() => {
                  if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                }}
                onPointerLeave={() => {
                  if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                }}
                onTouchStart={(e) => {
                  if (isTablesTab || isOrdersTab) {
                    touchStartYRef.current = e.touches[0].clientY;
                  }
                }}
                onTouchEnd={(e) => {
                  if (isTablesTab) {
                    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
                    if (deltaY < -20) {
                      sound.playTick();
                      setIsPullUpOpen(true);
                      setIsOrdersPullUpOpen(false);
                    }
                  } else if (isOrdersTab) {
                    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
                    if (deltaY < -20) {
                      sound.playTick();
                      setIsOrdersPullUpOpen(true);
                      setIsPullUpOpen(false);
                    }
                  }
                }}
                className={`group relative flex-1 h-[40px] flex flex-col items-center justify-center rounded-[8px] cursor-pointer transition-colors ${
                  isActive ? 'text-[#006699]' : 'text-[#8A9096] hover:text-[#37352F]'
                }`}
                title={item.title}
              >
                {/* Fluid Animated Sliding Active Tab Background (白色毛玻璃 + 极细线条) */}
                {isActive && (
                  <motion.div
                    layoutId="bottomNavActivePill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 bg-white/90 backdrop-blur-md border-[0.5px] border-[#E2E2DF]/90 rounded-[8px] shadow-2xs"
                  />
                )}

                {/* Active Top Accent Bar (极简细微指示条) */}
                {isActive && (
                  <motion.div
                    layoutId="bottomNavActiveBar"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute -top-[3px] left-1/2 -translate-x-1/2 w-5 h-[1.5px] rounded-full bg-[#006699]"
                  />
                )}

                {/* Dedicated Independent Pull-Up Menu Trigger Button for Orders (工单独立上拉菜单按钮) */}
                {isOrdersTab && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsOrdersPullUpOpen((prev) => !prev);
                      setIsPullUpOpen(false);
                    }}
                    className={`absolute top-0.5 right-1 w-4 h-4 rounded-[4px] flex items-center justify-center transition-all cursor-pointer z-30 border-[0.5px] ${
                      isOrdersPullUpOpen
                        ? 'bg-[#006699] text-white border-[#006699] shadow-2xs'
                        : 'bg-white/90 backdrop-blur-xs text-[#8A9096] border-[#E2E2DF]/80 hover:text-[#006699] hover:border-[#006699]/40'
                    }`}
                    title="点击呼出工单顶栏内嵌上拉菜单 (4大视图)"
                  >
                    <span
                      className={`material-symbols-outlined text-[11px] leading-none transition-transform duration-200 ${
                        isOrdersPullUpOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_less
                    </span>
                  </div>
                )}

                {/* Dedicated Independent Pull-Up Menu Trigger Button (台位独立的上拉菜单按钮) */}
                {isTablesTab && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playTick();
                      setIsPullUpOpen((prev) => !prev);
                    }}
                    className={`absolute top-0.5 right-1 w-4 h-4 rounded-[4px] flex items-center justify-center transition-all cursor-pointer z-30 border-[0.5px] ${
                      isPullUpOpen
                        ? 'bg-[#006699] text-white border-[#006699] shadow-2xs'
                        : 'bg-white/90 backdrop-blur-xs text-[#8A9096] border-[#E2E2DF]/80 hover:text-[#006699] hover:border-[#006699]/40'
                    }`}
                    title="点击呼出台位上拉菜单 (队列/环形饼图)"
                  >
                    <span
                      className={`material-symbols-outlined text-[11px] leading-none transition-transform duration-200 ${
                        isPullUpOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_less
                    </span>
                  </div>
                )}

                {/* Icon & Label Content */}
                <div className="relative z-10 flex flex-col items-center justify-center gap-0.5 pointer-events-none">
                  <div className="relative flex items-center justify-center">
                    {item.icon(isActive)}

                    {/* Notification Badge */}
                    {item.id === 'rush-alerts' && alertCount > 0 && (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-[#ba1a1a] text-white text-[8px] font-bold tabular-nums flex items-center justify-center shadow-xs ring-1 ring-white animate-pulse">
                        <CashRegisterTicker value={alertCount} />
                      </span>
                    )}
                    {item.id === 'orders' && unpaidCreditCount > 0 && (
                      <span
                        title={`未结账挂账风控提醒: ${unpaidCreditCount}笔`}
                        className="absolute -top-1 -right-2.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#be123c] text-white text-[8px] font-bold tabular-nums flex items-center justify-center shadow-xs ring-1 ring-white"
                      >
                        <CashRegisterTicker value={unpaidCreditCount} />
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-[10.5px] leading-tight tracking-tight transition-all ${
                      isActive
                        ? 'font-bold text-[#006699]'
                        : 'font-medium text-[#8A9096] group-hover:text-[#37352F]'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </>
  );
};

export default BottomNav;

