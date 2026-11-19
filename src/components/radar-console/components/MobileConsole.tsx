import React, { useState } from 'react';
import { adaptHostOrders } from '../data/hostAdapter';
import type { RadarOrderWithHost } from '../data/hostAdapter';
import type { Order as HostOrder } from '../../../types';

interface MobileDishItem {
  name: string;
  qty: string;
  badgeText: string;
  badgeColorClass: string;
  dotColor?: string;
}

interface MobileTicket {
  id: string;
  categories: ('takeout' | 'sla' | 'dine-in' | 'pickup')[];
  badgeText: string;
  badgeClass: string;
  subType: string;
  rightStatusText: string;
  rightStatusColor: string;
  row2Icon: string;
  row2IconColor: string;
  row2Text: string;
  row2TextBold?: boolean;
  amount: string;
  row3Left?: string;
  row3Right?: string;
  row3RightColor?: string;
  dishesHeader?: string;
  dishes?: MobileDishItem[];
  telemetryRibbon?: {
    temp: string;
    rtk: string;
    stall: string;
  };
  actionType: 'sla-grid' | 'dine-in-ops' | 'pickup-sms' | 'info-only' | 'none';
  pickupPhone?: string;
  infoNote?: string;
  // 宿主真实订单接线字段（仅 hostOrders 映射工单携带）
  hostOrderNo?: string;
  hostActions?: string[];
  hostRefundPending?: boolean;
  hostContactHint?: string;
}

const INITIAL_MOBILE_TICKETS: MobileTicket[] = [
  {
    id: '#UR-98215',
    categories: ['takeout', 'sla'],
    badgeText: 'L3 高危',
    badgeClass: 'bg-[#ffdad6] text-[#93000a]',
    subType: '外卖配送',
    rightStatusText: '逾期 04m12s',
    rightStatusColor: 'text-[#ba1a1a]',
    row2Icon: 'warning',
    row2IconColor: 'text-[#ba1a1a]',
    row2Text: '路况驻留超限 · 骑手陈志远(R-8821)',
    row2TextBold: true,
    amount: '¥307.00',
    row3Left: '云岫科创大厦 B座1402',
    row3Right: 'ETA 12:48 (+11m)',
    row3RightColor: 'text-[#d9730d] font-semibold',
    dishesHeader: '已核验温控餐品明细 (3项)',
    dishes: [
      {
        name: '极炙炭烤和牛排 300g',
        qty: '×1',
        badgeText: '已封温箱',
        badgeColorClass: 'bg-[#edfff7] text-[#006d36] font-semibold',
        dotColor: 'bg-[#006d36]',
      },
      {
        name: '炭烤和牛小汉堡双重奏',
        qty: '×1',
        badgeText: '已封温箱',
        badgeColorClass: 'bg-[#f5ffed] text-[#006d36] font-semibold',
        dotColor: 'bg-[#006d36]',
      },
      {
        name: '暗夜虚空冷萃冰浓缩',
        qty: '×2',
        badgeText: '4.2℃冷藏区',
        badgeColorClass: 'bg-[#f0faff] text-[#466478] font-semibold',
        dotColor: 'bg-[#006d36]',
      },
    ],
    telemetryRibbon: {
      temp: '箱体实时: 63.8℃',
      rtk: 'RTK精度: 0.14m',
      stall: '驻留: 6分10秒',
    },
    actionType: 'sla-grid',
  },
  {
    id: '#UR-DIN-7078',
    categories: ['dine-in'],
    badgeText: '堂食',
    badgeClass: 'bg-[#cbe6ff] text-[#001e30]',
    subType: 'A2桌',
    rightStatusText: '制作中 0/3',
    rightStatusColor: 'text-[#d9730d]',
    row2Icon: 'skillet',
    row2IconColor: 'text-[#006494]',
    row2Text: '后厨负载率: 45% · 预估出餐 4m',
    amount: '¥248.00',
    row3Left: '客席已就座 08m30s',
    row3Right: '茶歇已供应',
    row3RightColor: 'text-[#006d36]',
    dishes: [
      {
        name: '澳洲纯血和牛胸口肉 250g',
        qty: '',
        badgeText: '烹饪中 (65%)',
        badgeColorClass: 'text-[#d9730d] font-semibold',
      },
      {
        name: '手工羽衣甘蓝牛油果轻沙拉',
        qty: '',
        badgeText: '备餐队列中',
        badgeColorClass: 'text-[#444748]',
      },
      {
        name: '西班牙金星果香原酿 500ml',
        qty: '',
        badgeText: '待起盖上桌',
        badgeColorClass: 'text-[#444748]',
      },
    ],
    actionType: 'dine-in-ops',
  },
  {
    id: '#UR-DIN-9821',
    categories: ['dine-in'],
    badgeText: '堂食',
    badgeClass: 'bg-[#cbe6ff] text-[#001e30]',
    subType: 'A1桌',
    rightStatusText: '出餐中 2/3',
    rightStatusColor: 'text-[#006d36]',
    row2Icon: 'check_circle',
    row2IconColor: 'text-[#006d36]',
    row2Text: '主菜已呈递 · 剩余末道甜点',
    amount: '¥186.00',
    dishes: [
      {
        name: '法式焦糖香草舒芙蕾',
        qty: '',
        badgeText: '烤制倒计时 01m20s',
        badgeColorClass: 'text-[#006d36] font-semibold',
      },
    ],
    actionType: 'none',
  },
  {
    id: '#UR-PK-6688',
    categories: ['pickup'],
    badgeText: '智能柜',
    badgeClass: 'bg-[#cbe6ff] text-[#004b71]',
    subType: '04号格口',
    rightStatusText: '待取餐 65.4℃',
    rightStatusColor: 'text-[#006d36]',
    row2Icon: 'lock_clock',
    row2IconColor: 'text-[#006494]',
    row2Text: '柜内存放 14m · 取餐码推送正常',
    amount: '¥106.00',
    pickupPhone: '顾客手机: 139****9012 (尾号9012)',
    actionType: 'pickup-sms',
  },
  {
    id: '#UR-IN-1002',
    categories: ['takeout'],
    badgeText: '兜底',
    badgeClass: 'bg-[#e8e8e8] text-[#1a1c1c]',
    subType: '平台溢出单',
    rightStatusText: '耗时 02m45s',
    rightStatusColor: 'text-[#466478]',
    row2Icon: 'sync_alt',
    row2IconColor: 'text-[#466478]',
    row2Text: '自动跨网聚合分流池接纳',
    amount: '¥158.00',
    infoNote:
      '来自第三餐协专网分流，餐车后厨工位2已自动接单并分配至烤炉3组，烹制倒计时 08分15秒。',
    actionType: 'info-only',
  },
];

const HOTLINK_MAP_IMAGE =
  '/img/dispatch-map.svg';

/** 宿主 RadarOrderWithHost（adaptHostOrders 输出）→ MobileConsole 渲染用工单 */
const toMobileTicket = (o: RadarOrderWithHost): MobileTicket => {
  const sev = o.statusSeverity; // 'error' | 'warning' | 'info' | 'neutral'
  const categories: MobileTicket['categories'] = [];
  if (o.type === 'dine_in') categories.push('dine-in');
  else if (o.type === 'locker') categories.push('pickup');
  else categories.push('takeout');
  if (
    o.channel === 'refund_dispute' ||
    o.channel === 'courier_dispatch' ||
    o.channel === 'transit_exception' ||
    o.channel === 'intake_timeout'
  ) {
    categories.push('sla');
  }

  const badgeClassBySev: Record<typeof sev, string> = {
    error: 'bg-[#ffdad6] text-[#93000a]',
    warning: 'bg-[#fff4d6] text-[#7a4d00]',
    info: 'bg-[#cbe6ff] text-[#001e30]',
    neutral: 'bg-[#e8e8e8] text-[#1a1c1c]',
  };
  const rightStatusColorBySev: Record<typeof sev, string> = {
    error: 'text-[#ba1a1a]',
    warning: 'text-[#d9730d]',
    info: 'text-[#466478]',
    neutral: 'text-[#006d36]',
  };

  const subType =
    o.tableNumber || o.lockerSlot || o.pickupCode || o.customerName || o.typeLabel;
  const qa = o.quickAlert; // { icon, text, isError }
  const dishes: MobileDishItem[] = (o.dishes || []).map((d) => ({
    name: d.name,
    qty: d.qty ? `×${d.qty}` : '',
    badgeText: d.status || '已封装保温',
    badgeColorClass: 'text-[#d9730d] font-semibold',
    dotColor: 'bg-[#006d36]',
  }));

  const actionType: MobileTicket['actionType'] = o.refundPending
    ? 'sla-grid'
    : o.type === 'dine_in'
    ? 'dine-in-ops'
    : o.type === 'locker'
    ? 'pickup-sms'
    : 'sla-grid';

  return {
    id: o.id,
    categories,
    badgeText: o.refundPending
      ? '待仲裁'
      : sev === 'error'
      ? '高危'
      : sev === 'warning'
      ? '异常'
      : o.typeLabel,
    badgeClass: badgeClassBySev[sev],
    subType,
    rightStatusText: o.statusBadge,
    rightStatusColor: rightStatusColorBySev[sev],
    row2Icon: qa?.icon || 'monitoring',
    row2IconColor: qa?.isError ? 'text-[#ba1a1a]' : 'text-[#006494]',
    row2Text: qa?.text || '状态机流转正常',
    row2TextBold: !!qa?.isError,
    amount: String(o.amount),
    dishesHeader: dishes.length ? `餐品明细 (${dishes.length}项)` : undefined,
    dishes,
    actionType,
    pickupPhone:
      o.type === 'locker' ? `取件码: ${o.pickupCode || '—'}` : undefined,
    // 宿主接线：携带真实单号与动作清单，供抽屉内真实回调
    hostOrderNo: o.hostOrderNo,
    hostActions: o.actions,
    hostRefundPending: o.refundPending,
    hostContactHint: `正在联络 ${o.customerName || o.courierName || '顾客'} (${o.id})...`,
  };
};

interface MobileConsoleProps {
  onExitMobilePreview?: () => void;
  isDesktopPreviewFrame?: boolean;
  onToggleFrameMode?: () => void;
  /** 宿主真实订单（MerchantSystemView scopedOrders）——传入后替代演示工单并接线宿主回调 */
  hostOrders?: HostOrder[];
  /** 兜底动作 / 状态推进 → 宿主（同 MerchantContingencyHub） */
  onAdvanceOrderStatus?: (
    orderId: string,
    targetStatus?: HostOrder['status'],
    extraDetails?: Partial<HostOrder>
  ) => void;
  /** 退款仲裁 → 宿主（approved=true 原路退款） */
  onAuditRefund?: (orderId: string, approved: boolean, rejectReason?: string) => void;
  /** 联络类动作 → 宿主轻提示 */
  showToast?: (msg: string) => void;
}

export const MobileConsole: React.FC<MobileConsoleProps> = ({
  onExitMobilePreview,
  isDesktopPreviewFrame = false,
  onToggleFrameMode,
  hostOrders,
  onAdvanceOrderStatus,
  onAuditRefund,
  showToast,
}) => {
  // 宿主真实订单优先：hostOrders 非空 → adaptHostOrders 真数据映射渲染；否则保持演示工单
  const adaptedHostTickets =
    hostOrders && hostOrders.length > 0
      ? adaptHostOrders(hostOrders).map(toMobileTicket)
      : null;
  const isHostMode = !!adaptedHostTickets;
  const displayTickets = adaptedHostTickets ?? INITIAL_MOBILE_TICKETS;
  // Ticket #UR-98215 is expanded by default matching the reference screenshot
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    new Set(['#UR-98215'])
  );
  const [allExpanded, setAllExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'sla' | 'dine-in' | 'pickup' | 'takeout'
  >('all');
  const [isArbitrationSheetOpen, setIsArbitrationSheetOpen] = useState(false);
  const [activeArbitrationTicketId, setActiveArbitrationTicketId] =
    useState('#UR-98215');
  const [activeBottomTab, setActiveBottomTab] = useState<
    'dispatch-orders' | 'arbitration-studio' | 'vehicle-telemetry' | 'console-settings'
  >('dispatch-orders');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedFleet, setSelectedFleet] = useState('ALL-FLEET (18)');
  const [isFleetMenuOpen, setIsFleetMenuOpen] = useState(false);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  };

  const toggleDrawer = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAllDrawers = () => {
    const nextState = !allExpanded;
    setAllExpanded(nextState);
    if (nextState) {
      setExpandedIds(new Set(displayTickets.map((t) => t.id)));
    } else {
      setExpandedIds(new Set());
    }
  };

  const openArbitrationModal = (ticketId: string) => {
    setActiveArbitrationTicketId(ticketId);
    setIsArbitrationSheetOpen(true);
  };

  const executeArbitration = (
    action: 'reassign' | 'coupon' | 'refund' | 'reject'
  ) => {
    setIsArbitrationSheetOpen(false);
    let msg = '仲裁指令已固化并生效';
    if (action === 'reassign')
      msg = '已触发跨区接力！新骑手李海(R-4412)接单中';
    if (action === 'coupon') msg = '已发放5元超时补贴券并免除基础配送费';
    if (action === 'refund') msg = '原路全额极速退款已完成';
    if (action === 'reject') msg = '免责哈希已存证入链，骑手免于违约考评';
    triggerToast(msg);
  };

  // ==================== 宿主真实订单动作接线 ====================
  // 兜底动作（hostActions 清单）→ onAdvanceOrderStatus；退款 → onAuditRefund；联络 → showToast
  const runHostFallback = (actionLabel: string, hostNo: string) => {
    if (!onAdvanceOrderStatus) {
      triggerToast('当前为独立预览模式（无宿主数据源），兜底动作仅在商家总控内生效');
      return;
    }
    let target: HostOrder['status'] = 'ready';
    if (actionLabel.includes('转派') || actionLabel.includes('自提')) target = 'ready';
    else if (actionLabel.includes('直送') || actionLabel.includes('在途') || actionLabel.includes('妥投'))
      target = 'delivering';
    else if (actionLabel.includes('重做') || actionLabel.includes('出餐') || actionLabel.includes('接单'))
      target = 'cooking';
    else if (actionLabel.includes('归档') || actionLabel.includes('完结')) target = 'completed';
    onAdvanceOrderStatus(hostNo, target);
    triggerToast(`工单 ${hostNo} 已执行兜底动作：${actionLabel}`);
  };

  const runHostRefund = (hostNo: string) => {
    if (onAuditRefund) {
      onAuditRefund(hostNo, true);
    } else {
      triggerToast('当前为独立预览模式（无宿主数据源），退款审核仅在商家总控内生效');
    }
    triggerToast(`工单 ${hostNo} 退款审核已提交，款项原路退回`);
  };

  const runHostContact = (hint: string) => {
    if (showToast) showToast(hint);
    else triggerToast(hint);
  };

  const filteredTickets = displayTickets.filter((ticket) => {
    if (activeFilter === 'all') return true;
    return ticket.categories.includes(activeFilter);
  });

  const filterButtons: {
    id: 'all' | 'sla' | 'dine-in' | 'pickup' | 'takeout';
    label: string;
    isErrorText?: boolean;
  }[] = [
    { id: 'all', label: '全部 (08)' },
    { id: 'sla', label: '高危SLA (01)', isErrorText: true },
    { id: 'dine-in', label: '堂食 (02)' },
    { id: 'pickup', label: '自提 (01)' },
    { id: 'takeout', label: '外卖 (04)' },
  ];

  const shellContent = (
    <div className="mobile-isolated-shell relative w-full min-h-screen bg-[#f9f9f9] text-[#1a1c1c] antialiased select-none">

      {/* Main Mobile Content Area（2026-10-11 用户裁决：不再保留自带头部，
          频道筛选 chips 留在内容区，与其它手机页导航一致） */}
      <main
        className={`flex flex-col relative w-full pt-0 bg-[#f9f9f9] min-h-screen`}
      >
        <div className="flex flex-col w-full pb-28">
          {/* Top Telemetry KPI Bar */}
          <section className="w-full px-3 pt-2 pb-1">
            <div className="grid grid-cols-2 gap-1.5">
              {/* KPI 1: ACTIVE PIPELINE */}
              <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] shadow-2xs flex flex-col justify-between divide-y divide-[#f0f0f0]">
                <div className="pb-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#444748] uppercase text-[10px] tracking-wider">
                      ACTIVE PIPELINE
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#006d36] animate-pulse"></span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="font-mono tabular-nums text-[16px] leading-[24px] font-bold text-[#1a1c1c]">
                      08
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#444748]">
                      / 全节点在线
                    </span>
                  </div>
                </div>
                <div className="pt-1.5">
                  <div className="w-full bg-[#eeeeee] h-1 rounded-full overflow-hidden">
                    <div className="bg-[#006d36] h-full w-[82%]"></div>
                  </div>
                </div>
              </div>

              {/* KPI 2: EXCEPTION SLA */}
              <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] shadow-2xs flex flex-col justify-between divide-y divide-[#f0f0f0]">
                <div className="pb-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#444748] uppercase text-[10px] tracking-wider">
                      EXCEPTION SLA
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a] animate-ping"></span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="font-mono tabular-nums text-[16px] leading-[24px] font-bold text-[#ba1a1a]">
                      1.42%
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#ba1a1a] font-medium">
                      1单高危阻滞
                    </span>
                  </div>
                </div>
                <div className="pt-1.5">
                  <div className="w-full bg-[#eeeeee] h-1 rounded-full overflow-hidden">
                    <div className="bg-[#ba1a1a] h-full w-[24%]"></div>
                  </div>
                </div>
              </div>

              {/* KPI 3: AVG INTERV. */}
              <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] shadow-2xs flex flex-col justify-between divide-y divide-[#f0f0f0]">
                <div className="pb-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#444748] uppercase text-[10px] tracking-wider">
                      AVG INTERV.
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-[#466478]">
                      99.2% RT
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="font-mono tabular-nums text-[16px] leading-[24px] font-bold text-[#1a1c1c]">
                      1.8
                    </span>
                    <span className="font-mono tabular-nums text-[12px] leading-[16px] text-[#444748]">
                      min
                    </span>
                  </div>
                </div>
                <span className="text-[10px] text-[#444748] pt-1.5 truncate">
                  双核RTK仲裁引擎生效中
                </span>
              </div>

              {/* KPI 4: ATTRIBUTION */}
              <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] shadow-2xs flex flex-col justify-between divide-y divide-[#f0f0f0]">
                <div className="pb-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#444748] uppercase text-[10px] tracking-wider">
                      ATTRIBUTION
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-[#d9730d]">
                      TRAFFIC
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    <div className="flex-1 bg-[#eeeeee] h-1.5 rounded-[2px] overflow-hidden flex">
                      <div
                        className="bg-[#d9730d] w-[60%]"
                        title="路况延迟"
                      ></div>
                      <div
                        className="bg-[#466478] w-[25%]"
                        title="后厨负载"
                      ></div>
                      <div className="bg-[#5d5f5f] w-[15%]" title="客户端"></div>
                    </div>
                  </div>
                </div>
                <span className="text-[10px] text-[#444748] pt-1.5 truncate">
                  主因: 外环主干道管控
                </span>
              </div>
            </div>
          </section>

          {/* 频道筛选 Pills + 演示标记 + 全展开/收起切换（2026-10-11：chips 回到内容区，不做头部） */}
          <section className="w-full px-3 py-1 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              {filterButtons.map((btn) => {
                const isSelected = activeFilter === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setActiveFilter(btn.id)}
                    className={`px-2.5 py-1 rounded-[12px] text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#ffffff] text-[#000000] border border-[#1a1c1c] shadow-2xs'
                        : btn.isErrorText
                        ? 'bg-[#ffffff] text-[#ba1a1a] border border-[#e5e7eb]'
                        : 'bg-[#ffffff] text-[#444748] border border-[#e5e7eb]'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
              {!isHostMode && (
                <span className="shrink-0 px-1 py-0.5 rounded-[2px] bg-[#fff4d6] text-[#7a4d00] text-[10px] font-mono tabular-nums font-bold tracking-wide leading-none">
                  演示数据
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={toggleAllDrawers}
              className="shrink-0 flex items-center gap-0.5 px-2 py-1 rounded-[3px] bg-[#ffffff] text-[#1a1c1c] text-[11px] font-semibold active:scale-95 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">
                {allExpanded ? 'unfold_less' : 'unfold_more'}
              </span>
              <span>{allExpanded ? '全收拢' : '全展开'}</span>
            </button>
          </section>

          {/* Ticket Accordion List */}
          <section className="w-full px-3 py-1 flex flex-col gap-2">
            {filteredTickets.map((ticket) => {
              const isExpanded = expandedIds.has(ticket.id);
              return (
                <div
                  key={ticket.id}
                  className="bg-[#ffffff] rounded-[3px] border border-[#e5e7eb] shadow-2xs transition duration-normal relative divide-y divide-[#eeeeee]"
                >
                  {/* Ticket Summary Header */}
                  <div
                    onClick={() => toggleDrawer(ticket.id)}
                    className={`p-3 cursor-pointer flex flex-col gap-1.5 bg-[#ffffff] ${
                      isExpanded ? 'rounded-t-[3px]' : 'rounded-[3px]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-[12px] text-[10px] font-mono tabular-nums font-bold shrink-0 ${ticket.badgeClass}`}
                        >
                          {ticket.badgeText}
                        </span>
                        <span className="font-mono tabular-nums text-[12px] leading-[16px] font-bold text-[#1a1c1c]">
                          {ticket.id}
                        </span>
                        <span className="text-[11px] text-[#444748] shrink-0">
                          {ticket.subType}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`font-mono tabular-nums text-[12px] leading-[16px] font-bold ${ticket.rightStatusColor}`}
                        >
                          {ticket.rightStatusText}
                        </span>
                        <span
                          className={`material-symbols-outlined text-[18px] text-[#444748] transition-transform duration-normal ${
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          }`}
                        >
                          expand_more
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[12px]">
                      <div
                        className={`flex items-center gap-1 min-w-0 ${
                          ticket.row2TextBold
                            ? 'text-[#1a1c1c]'
                            : 'text-[#444748]'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[14px] ${ticket.row2IconColor}`}
                        >
                          {ticket.row2Icon}
                        </span>
                        <span
                          className={`${
                            ticket.row2TextBold ? 'font-semibold' : ''
                          } truncate`}
                        >
                          {ticket.row2Text}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-[#1a1c1c] shrink-0">
                        {ticket.amount}
                      </span>
                    </div>

                    {ticket.row3Left && (
                      <div className="flex items-center justify-between text-[11px] text-[#444748] font-mono tabular-nums pt-1.5 mt-0.5 border-t border-[#f0f0f0]">
                        <span className="truncate">{ticket.row3Left}</span>
                        {ticket.row3Right && (
                          <span
                            className={`shrink-0 ${
                              ticket.row3RightColor || ''
                            }`}
                          >
                            {ticket.row3Right}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Expanded Drawer Details */}
                  {isExpanded && (
                    <div className="bg-[#ffffff] p-3 flex flex-col divide-y divide-[#eeeeee] rounded-b-[3px]">
                      {ticket.dishes && (
                        <div className="flex flex-col divide-y divide-[#eeeeee] pb-1">
                          {ticket.dishesHeader && (
                            <span className="font-semibold text-[11px] text-[#444748] uppercase tracking-wider pb-2">
                              {ticket.dishesHeader}
                            </span>
                          )}
                          {ticket.dishes.map((dish, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between text-[12px] leading-[16px] bg-[#ffffff] py-2 px-1"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {dish.dotColor && (
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${dish.dotColor} shrink-0`}
                                  ></span>
                                )}
                                <span
                                  className={`${
                                    dish.dotColor ? 'font-semibold' : ''
                                  } text-[#1a1c1c] truncate`}
                                >
                                  {dish.name}
                                </span>
                                {dish.qty && (
                                  <span className="font-mono tabular-nums text-[11px] text-[#444748]">
                                    {dish.qty}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono tabular-nums ${dish.badgeColorClass}`}
                              >
                                {dish.badgeText}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {ticket.telemetryRibbon && (
                        <div className="flex items-center justify-between bg-[#ffffff] px-1 py-2.5 text-[11px] font-mono tabular-nums text-[#444748]">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px] text-[#d9730d]">
                              sensors
                            </span>
                            {ticket.telemetryRibbon.temp}
                          </span>
                          <span>{ticket.telemetryRibbon.rtk}</span>
                          <span className="text-[#ba1a1a] font-semibold">
                            {ticket.telemetryRibbon.stall}
                          </span>
                        </div>
                      )}

                      {ticket.actionType === 'sla-grid' && !ticket.hostOrderNo && (
                        <div className="flex items-center justify-end pt-2.5 relative">
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              aria-haspopup="menu"
                              aria-expanded={openActionMenuId === ticket.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionMenuId((prev) =>
                                  prev === ticket.id ? null : ticket.id
                                );
                              }}
                              className="w-fit shrink-0 h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#ffffff] border border-[#e5e7eb] text-[#ffffff] font-semibold text-[11.5px] whitespace-nowrap shadow-2xs active:opacity-90 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px] text-[#ff897d]">
                                bolt
                              </span>
                              <span className="text-[#313030]">应急调度指令</span>
                              <span
                                className={`material-symbols-outlined text-[15px] text-[#c6c6c7] transition-transform duration-normal ${
                                  openActionMenuId === ticket.id ? 'rotate-180' : ''
                                }`}
                              >
                                expand_more
                              </span>
                            </button>

                            {openActionMenuId === ticket.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenActionMenuId(null);
                                  }}
                                />
                                <div
                                  role="menu"
                                  className="absolute right-0 mt-1.5 w-48 rounded-[6px] bg-[#ffffff] shadow-[0_10px_28px_rgba(0,0,0,0.16)] border border-[#e2e2e2] py-1 z-40 flex flex-col divide-y divide-[#eeeeee]"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      openArbitrationModal(ticket.id);
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11.5px] font-semibold text-[#ba1a1a] hover:bg-[#ffdad6]/35 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                                  >
                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                      <span className="material-symbols-outlined text-[14px] text-[#ba1a1a]">
                                        bolt
                                      </span>
                                      <span>+加码转派 ¥3.0</span>
                                    </span>
                                    <span className="text-[9.5px] font-mono tabular-nums px-1 py-0.5 rounded-[2px] bg-[#ffdad6] text-[#93000a] font-bold">
                                      优先
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      openArbitrationModal(ticket.id);
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11.5px] font-semibold text-[#1a1c1c] hover:bg-[#fafafa] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-[#006494]">
                                      balance
                                    </span>
                                    <span>进入仲裁工作台</span>
                                  </button>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      triggerToast(
                                        '正在通过保密专线呼叫骑手陈志远(R-8821)...'
                                      );
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11.5px] font-semibold text-[#1a1c1c] hover:bg-[#fafafa] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-[#444748]">
                                      call
                                    </span>
                                    <span>联络骑手(陈)</span>
                                  </button>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      triggerToast(
                                        '已向驻站主理人手持终端发送直达震动提醒'
                                      );
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11.5px] font-semibold text-[#1a1c1c] hover:bg-[#fafafa] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-[#444748]">
                                      support_agent
                                    </span>
                                    <span>呼叫驻站主理人</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {ticket.actionType === 'dine-in-ops' && !ticket.hostOrderNo && (
                        <div className="flex items-center justify-end pt-2.5 relative">
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              aria-haspopup="menu"
                              aria-expanded={openActionMenuId === ticket.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionMenuId((prev) =>
                                  prev === ticket.id ? null : ticket.id
                                );
                              }}
                              className="w-fit shrink-0 h-7 px-2.5 inline-flex items-center justify-center gap-1 rounded-[3px] bg-[#ffffff] border border-[#e5e7eb] text-[#1a1c1c] text-[11px] font-semibold whitespace-nowrap shadow-2xs cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[13px] text-[#006494]">
                                skillet
                              </span>
                              <span>堂食调度操作</span>
                              <span
                                className={`material-symbols-outlined text-[14px] text-[#444748] transition-transform duration-normal ${
                                  openActionMenuId === ticket.id ? 'rotate-180' : ''
                                }`}
                              >
                                expand_more
                              </span>
                            </button>

                            {openActionMenuId === ticket.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenActionMenuId(null);
                                  }}
                                />
                                <div
                                  role="menu"
                                  className="absolute right-0 mt-1 w-40 rounded-[5px] bg-[#ffffff] shadow-[0_8px_24px_rgba(0,0,0,0.14)] border border-[#e2e2e2] py-1 z-40 flex flex-col divide-y divide-[#eeeeee]"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      triggerToast(
                                        `已向KDS发送 ${ticket.id} 加急催餐指令`
                                      );
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11px] font-semibold text-[#1a1c1c] hover:bg-[#fafafa] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-[#d9730d]">
                                      notifications_active
                                    </span>
                                    <span>催促后厨出餐</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionMenuId(null);
                                      triggerToast(
                                        `已打开 ${ticket.subType} 桌台改派面板`
                                      );
                                    }}
                                    className="w-full px-3 py-2 text-left text-[11px] font-semibold text-[#1a1c1c] hover:bg-[#fafafa] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[14px] text-[#006494]">
                                      swap_horiz
                                    </span>
                                    <span>改派桌台</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {ticket.actionType === 'pickup-sms' && !ticket.hostOrderNo && (
                        <div className="flex items-center justify-between text-[12px] bg-[#ffffff] pt-2 px-1">
                          <span className="text-[#1a1c1c]">
                            {ticket.pickupPhone}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              triggerToast('已向尾号9012顾客重新下发取件码短信')
                            }
                            className="px-2 py-0.5 rounded-[2px] bg-[#ffffff] border border-[#e5e7eb] text-[#1a1c1c] text-[10px] font-semibold cursor-pointer"
                          >
                            重发取件短信
                          </button>
                        </div>
                      )}

                      {ticket.actionType === 'info-only' && !ticket.hostOrderNo && ticket.infoNote && (
                        <div className="text-[11px] text-[#444748] leading-relaxed pt-2">
                          {ticket.infoNote}
                        </div>
                      )}

                      {/* 宿主真实订单：数据驱动动作（兜底→onAdvanceOrderStatus / 退款→onAuditRefund / 联络→showToast） */}
                      {ticket.hostOrderNo && (
                        <div className="flex flex-col gap-2 pt-2.5 border-t border-[#eeeeee]">
                          {ticket.hostActions && ticket.hostActions.length > 0 && (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {ticket.hostActions.map((act, aidx) =>
                                act.includes('联络顾客') ? (
                                  <button
                                    key={aidx}
                                    type="button"
                                    onClick={() =>
                                      runHostContact(
                                        ticket.hostContactHint ||
                                          `正在联络 ${ticket.id} 顾客...`
                                      )
                                    }
                                    className="w-fit shrink-0 h-7 px-2.5 rounded-[3px] bg-[#ffffff] border border-[#e5e7eb] text-[#1a1c1c] text-[11px] font-semibold whitespace-nowrap shadow-2xs active:opacity-90 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[13px] text-[#444748] align-middle mr-1">
                                      call
                                    </span>
                                    联络顾客
                                  </button>
                                ) : (
                                  <button
                                    key={aidx}
                                    type="button"
                                    onClick={() =>
                                      runHostFallback(act, ticket.hostOrderNo!)
                                    }
                                    className="w-fit shrink-0 h-7 px-2.5 rounded-[3px] bg-[#ffffff] border border-[#e5e7eb] text-[#1a1c1c] text-[11px] font-semibold whitespace-nowrap shadow-2xs active:opacity-90 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[13px] text-[#006494] align-middle mr-1">
                                      bolt
                                    </span>
                                    {act}
                                  </button>
                                )
                              )}
                            </div>
                          )}
                          {ticket.hostRefundPending && (
                            <button
                              type="button"
                              onClick={() => runHostRefund(ticket.hostOrderNo!)}
                              className="w-fit shrink-0 h-8 px-3 self-end rounded-[3px] bg-[#ba1a1a] text-[#ffffff] font-semibold text-[11.5px] inline-flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap active:opacity-90 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                currency_exchange
                              </span>
                              同意退款 · 原路退回
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>

        {/* Bottom Floating Quick-Dock Trigger Pill */}
        <div
          className={`${
            isDesktopPreviewFrame ? 'sticky bottom-16' : 'fixed bottom-20'
          } left-0 right-0 px-3 z-40 pointer-events-none flex justify-center`}
        >
          <button
            type="button"
            onClick={() => setIsArbitrationSheetOpen(true)}
            className="pointer-events-auto h-11 px-4 rounded-[3px] shadow-md bg-[#f9f9f9] text-[#ffffff] flex items-center justify-between gap-3 active:scale-95 transition w-full max-w-sm cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#ba1a1a] animate-pulse"></span>
              <span className="text-[13px] font-bold tracking-tight text-[#ff3c3c] bg-[#ffffff]">
                即时仲裁决策工坊
              </span>
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#ffeaea] text-[#f8000b] text-[10px] font-mono tabular-nums font-bold">
                1 待介入
              </span>
            </div>
            <div className="flex items-center gap-0.5 text-[#e8e8e8] text-[11px] font-mono tabular-nums">
              <span className="text-[#000000]">{activeArbitrationTicketId}</span>
              <span className="material-symbols-outlined text-[16px] bg-[#000000]">
                arrow_upward
              </span>
            </div>
          </button>
        </div>

        {/* Instant Arbitration Workshop Overlay Sheet */}
        <div
          onClick={() => setIsArbitrationSheetOpen(false)}
          className={`fixed inset-0 bg-[#1a1c1c]/40 backdrop-blur-xs z-50 transition-opacity duration-normal ${
            isArbitrationSheetOpen
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
          }`}
        ></div>

        <div
          className={`fixed bottom-0 left-0 right-0 z-50 bg-[#ffffff] rounded-t-[8px] shadow-xl transform transition-transform duration-slow max-h-[85vh] flex flex-col overflow-hidden pb-safe ${
            isDesktopPreviewFrame ? 'max-w-[412px] mx-auto' : ''
          } ${isArbitrationSheetOpen ? 'translate-y-0' : 'translate-y-full'}`}
        >
          {/* Header Grabber */}
          <div
            onClick={() => setIsArbitrationSheetOpen(false)}
            className="w-full flex flex-col items-center pt-2 pb-1.5 cursor-pointer"
          >
            <div className="w-10 h-1 rounded-full bg-[#e2e2e2]"></div>
          </div>

          {/* Sheet Title Bar */}
          <div className="px-3 pb-2 border-b border-[#eeeeee] flex items-center justify-between">
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-[16px] leading-[24px] font-bold text-[#1a1c1c]">
                  即时仲裁决策工坊
                </span>
                <span className="px-1 py-0.5 rounded-[2px] text-[9px] font-mono tabular-nums bg-[#ffdad6] text-[#93000a] font-bold">
                  CRITICAL
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-[#444748]">
                TICKET ID: {activeArbitrationTicketId} · 骑手陈志远(R-8821)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsArbitrationSheetOpen(false)}
              className="w-8 h-8 rounded-full bg-[#eeeeee] flex items-center justify-center text-[#1a1c1c] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                close
              </span>
            </button>
          </div>

          {/* Content Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-3 text-[12px]">
            {/* Live Map Telemetry Frame (Hotlinked Image) */}
            <div className="w-full h-36 rounded-[3px] border border-[#eeeeee] overflow-hidden relative shadow-2xs">
              <div
                className="w-full h-full bg-cover bg-center"
                data-location="Shenzhen High-Tech Park, Guangdong, China"
                style={{
                  backgroundImage: `url('${HOTLINK_MAP_IMAGE}')`,
                }}
              ></div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#1a1c1c]/80 via-transparent to-transparent flex flex-col justify-end p-2 text-[#ffffff]">
                <div className="flex items-center justify-between font-mono tabular-nums text-[10px]">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#ba1a1a] animate-ping"></span>
                    RTK坐标: 22.5401°N, 113.9345°E
                  </span>
                  <span>驻留计时: 06m10s (信号微颤)</span>
                </div>
              </div>
            </div>

            {/* Live Curves & Sensor Diagnostics */}
            <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] flex flex-col divide-y divide-[#eeeeee]">
              <div className="flex items-center justify-between pb-2">
                <span className="text-[11px] text-[#1a1c1c] font-semibold">
                  恒温箱传感器遥测曲线
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#006d36] font-bold">
                  当前 63.8℃ (合格阈值&gt;60℃)
                </span>
              </div>
              {/* Inline SVG Sparkline */}
              <div className="w-full h-12 bg-[#ffffff] py-1.5 px-1 flex items-end">
                <svg
                  className="w-full h-full text-[#006494]"
                  preserveAspectRatio="none"
                  viewBox="0 0 100 24"
                >
                  <polyline
                    fill="none"
                    points="0,18 15,16 30,12 45,14 60,11 75,9 90,8 100,7"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  ></polyline>
                  <circle
                    className="fill-[#ba1a1a]"
                    cx="100"
                    cy="7"
                    r="2.5"
                  ></circle>
                </svg>
              </div>
              <div className="flex justify-between font-mono tabular-nums text-[9px] text-[#444748] pt-1.5">
                <span>出餐封盒 (68.2℃)</span>
                <span>装车起运 (65.5℃)</span>
                <span>当前阻滞点 (63.8℃)</span>
              </div>
            </div>

            {/* Blockchain CRC32 Evidence Ledger */}
            <div className="bg-[#ffffff] p-2.5 rounded-[3px] border border-[#eeeeee] flex flex-col divide-y divide-[#eeeeee] font-mono tabular-nums text-[11px]">
              <span className="font-semibold text-[10px] text-[#444748] uppercase tracking-wider pb-1.5">
                证据链存证哈希 (CRC32 LEDGER)
              </span>
              <div className="flex items-center justify-between text-[#1a1c1c] py-1.5">
                <span className="text-[#444748]">时间戳:</span>
                <span>2023-11-20 12:44:18.902 CST</span>
              </div>
              <div className="flex items-center justify-between text-[#1a1c1c] py-1.5">
                <span className="text-[#444748]">事件特征码:</span>
                <span className="truncate max-w-[200px]">
                  0x8F3C_D29A_TRAFFIC_CONGESTION
                </span>
              </div>
              <div className="flex items-center justify-between text-[#1a1c1c] pt-1.5">
                <span className="text-[#444748]">责任预判定:</span>
                <span className="text-[#d9730d] font-semibold">
                  外延道路工程阻断 (非主观骑手怠工)
                </span>
              </div>
            </div>

            {/* Fast Action Buttons (Auto-width by text length, sequentially right-aligned) */}
            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2.5 pb-3 border-t border-[#eeeeee]">
              <button
                type="button"
                onClick={() => executeArbitration('reassign')}
                className="w-fit shrink-0 h-8 px-2.5 rounded-[3px] bg-[#ba1a1a] text-[#ffffff] font-semibold text-[11px] inline-flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap active:opacity-90 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">
                  swap_horiz
                </span>
                <span>触发就近骑手替派 (+¥3.0 平台垫付)</span>
              </button>
              <button
                type="button"
                onClick={() => executeArbitration('coupon')}
                className="w-fit shrink-0 h-8 px-2.5 rounded-[3px] bg-[#e2e2e2] text-[#1a1c1c] font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap active:bg-[#eeeeee] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px] text-[#d9730d]">
                  confirmation_number
                </span>
                <span>发超时券·免运费</span>
              </button>
              <button
                type="button"
                onClick={() => executeArbitration('refund')}
                className="w-fit shrink-0 h-8 px-2.5 rounded-[3px] bg-[#e2e2e2] text-[#1a1c1c] font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap active:bg-[#eeeeee] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px] text-[#ba1a1a]">
                  currency_exchange
                </span>
                <span>支持全额极速退款</span>
              </button>
              <button
                type="button"
                onClick={() => executeArbitration('reject')}
                className="w-fit shrink-0 h-8 px-2.5 rounded-[3px] bg-[#eeeeee] text-[#444748] font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap active:bg-[#e8e8e8] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">
                  shield
                </span>
                <span>驳回仲裁 · 固化免责存证</span>
              </button>
            </div>
          </div>
        </div>


        {/* Micro-interaction Toast */}
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-[3px] bg-[#1a1c1c] text-[#ffffff] text-[12px] font-semibold shadow-md transition duration-slow whitespace-nowrap ${
            toastMessage
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          {toastMessage || '已执行调度决策'}
        </div>
      </main>

      {/* Bottom Fixed Mobile Tab Navigation */}
      <nav
        className={`${
          isDesktopPreviewFrame ? 'sticky' : 'fixed'
        } bottom-0 w-full z-40 pb-safe bg-[#ffffff]/90 backdrop-blur-xl shadow-[0_-1px_8px_rgba(0,0,0,0.04)]`}
      >
        <div className="flex justify-around items-center h-16 px-1">
          <button
            type="button"
            onClick={() => {
              setActiveBottomTab('dispatch-orders');
              setIsArbitrationSheetOpen(false);
            }}
            className={`w-16 h-12 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeBottomTab === 'dispatch-orders'
                ? 'text-[#006494] font-semibold'
                : 'text-[#444748] hover:text-[#1a1c1c]'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              alt_route
            </span>
            <span className="font-semibold text-[11px]">调度</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveBottomTab('arbitration-studio');
              setIsArbitrationSheetOpen(true);
            }}
            className={`w-16 h-12 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeBottomTab === 'arbitration-studio'
                ? 'text-[#006494] font-semibold'
                : 'text-[#444748] hover:text-[#1a1c1c]'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">gavel</span>
            <span className="font-semibold text-[11px]">仲裁</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveBottomTab('vehicle-telemetry');
              setIsArbitrationSheetOpen(false);
              triggerToast('RTK-5G 全节点遥测正常 · CAN总线帧率 100Hz');
            }}
            className={`w-16 h-12 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeBottomTab === 'vehicle-telemetry'
                ? 'text-[#006494] font-semibold'
                : 'text-[#444748] hover:text-[#1a1c1c]'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">radar</span>
            <span className="font-semibold text-[11px]">遥测</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveBottomTab('console-settings');
            }}
            className={`w-16 h-12 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeBottomTab === 'console-settings'
                ? 'text-[#006494] font-semibold'
                : 'text-[#444748] hover:text-[#1a1c1c]'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">tune</span>
            <span className="font-semibold text-[11px]">设置</span>
          </button>
        </div>
      </nav>
    </div>
  );

  // If rendered inside desktop preview frame mode, wrap in an isolated mobile simulator stage with top control bar
  if (isDesktopPreviewFrame && onExitMobilePreview) {
    return (
      <div className="min-h-screen w-full bg-[#eef2f6] flex flex-col items-center py-6 px-4 select-none">
        {/* Isolated Mobile Shell Control Header */}
        <div className="w-full max-w-[412px] mb-3 px-3.5 py-2 rounded-[6px] bg-white/90 backdrop-blur-xl border border-[#cbd5e1] shadow-xs flex items-center justify-between text-[12px] font-mono tabular-nums">
          <div className="flex items-center gap-2 text-[#0f172a] font-semibold">
            <span className="material-symbols-outlined text-[#006494]">
              smartphone
            </span>
            <span>手机端隔离界面 (390×844)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {onToggleFrameMode && (
              <button
                type="button"
                onClick={onToggleFrameMode}
                className="h-7 px-2.5 rounded-[4px] bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[11px] font-semibold cursor-pointer transition-colors"
              >
                全屏铺满
              </button>
            )}
            <button
              type="button"
              onClick={onExitMobilePreview}
              className="h-7 px-2.5 rounded-[4px] bg-[#006494] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#004b71] transition-colors"
            >
              <span className="material-symbols-outlined text-[13px]">
                desktop_windows
              </span>
              <span>切回桌面端</span>
            </button>
          </div>
        </div>

        {/* Isolated Mobile Viewport Frame */}
        <div className="w-full max-w-[412px] rounded-[20px] overflow-hidden shadow-[0_20px_50px_rgba(15,23,42,0.16)] border-[6px] border-[#1a1c1c] bg-[#f9f9f9] relative">
          {shellContent}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full min-h-screen">
      {onExitMobilePreview && (
        <div className="fixed top-3 right-24 z-[60] hidden md:flex items-center gap-1.5">
          {onToggleFrameMode && (
            <button
              type="button"
              onClick={onToggleFrameMode}
              className="h-7 px-2.5 rounded-full bg-[#1a1c1c]/85 text-white text-[11px] font-mono tabular-nums font-semibold backdrop-blur-md shadow-md inline-flex items-center gap-1 cursor-pointer hover:bg-[#1a1c1c]"
            >
              <span className="material-symbols-outlined text-[13px]">
                stay_current_portrait
              </span>
              <span>手机框视图</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitMobilePreview}
            className="h-7 px-2.5 rounded-full bg-[#006494] text-white text-[11px] font-mono tabular-nums font-semibold shadow-md inline-flex items-center gap-1 cursor-pointer hover:bg-[#004b71]"
          >
            <span className="material-symbols-outlined text-[13px]">
              desktop_windows
            </span>
            <span>桌面端</span>
          </button>
        </div>
      )}
      {shellContent}
    </div>
  );
};
