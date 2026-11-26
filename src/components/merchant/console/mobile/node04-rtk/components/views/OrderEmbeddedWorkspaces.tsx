import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import { Order } from '../../types';
import { sound } from '../../utils/audio';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';
import { StreamOrdersWorkspace } from './StreamOrdersWorkspace';
import { UrgentDispatchWorkspace } from './UrgentDispatchWorkspace';
import { TimelinePassWorkspace } from './TimelinePassWorkspace';
import { CallWorkbenchWorkspace } from './CallWorkbenchWorkspace';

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

export const getViewName = (view: OrderEmbeddedView): string => {
  switch (view) {
    case 'dispatch-list':
      return '工单总控';
    case 'stream-orders':
      return '全部流水';
    case 'urgent-dispatch':
      return '加急催单';
    case 'timeline-pass':
      return '时序划菜';
    case 'call-workbench':
      return '全景叫号';
    case 'radar-sla':
      return '履约雷达';
    case 'settlement-risk':
      return '清分风控';
    case 'scanner-delivery':
      return '核销骑手';
    default:
      return '工单中枢';
  }
};

interface OrderEmbeddedWorkspacesProps {
  mode: Exclude<OrderEmbeddedView, 'none'>;
  orders: Order[];
  onSwitchMode: (mode: OrderEmbeddedView) => void;
  onUpdateOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  onOpenAuditDrawer: () => void;
  onOpenCameraScanner: () => void;
  showToast: (msg: string) => void;
  drilledOrderId?: string | null;
  sourceView?: OrderEmbeddedView | null;
  onDrillThrough?: (targetView: OrderEmbeddedView, orderId: string) => void;
  onClearDrill?: () => void;
}

/**
 * 工单界面顶栏内嵌 4 大全新子界面（统一在内容区 min 壳内显示）
 * 严格遵循 Urban Radar Design System (Project ID: 7165814083676172252) 视觉规范：
 * - #FAFAF9 / #FAF9F7 暖石膏灰与纯白精密卡片
 * - #006494 深海工业蓝主调 + 翡翠绿/琥珀橙/绯红语义色
 * - 全部数字应用 CashRegisterTicker 机械收银机滚轮 + 横排 120ms 从左往右砌筑 (.masonry-row-ltr)
 */
export const OrderEmbeddedWorkspaces: React.FC<OrderEmbeddedWorkspacesProps> = ({
  mode,
  orders,
  onSwitchMode,
  onUpdateOrders,
  onOpenAuditDrawer,
  onOpenCameraScanner,
  showToast,
  drilledOrderId,
  sourceView,
  onDrillThrough,
  onClearDrill,
}) => {
  const [selectedStation, setSelectedStation] = useState<'all' | 'grill' | 'bar' | 'dessert'>('all');
  const [quickVerifyInput, setQuickVerifyInput] = useState(drilledOrderId || 'PK-6688');
  const [autoDispatchRider, setAutoDispatchRider] = useState(true);
  const [isCalibratingSla, setIsCalibratingSla] = useState(false);

  useEffect(() => {
    if (drilledOrderId) {
      setQuickVerifyInput(drilledOrderId.replace(/^#/, ''));
    }
  }, [drilledOrderId]);

  // 统计指标计算
  const metrics = useMemo(() => {
    const totalRev = orders.reduce((s, o) => s + o.totalAmount, 0);
    const netRev = orders.reduce(
      (s, o) => s + o.netAmount - (o.deliveryInfo?.commission || 0),
      0
    );
    const dineInCount = orders.filter((o) => o.type === 'dine-in').length;
    const deliveryCount = orders.filter((o) => o.type === 'delivery').length;
    const pickupCount = orders.filter((o) => o.type === 'pickup').length;
    const unpaidOrders = orders.filter((o) => o.isUnpaidCredit);
    const refundOrders = orders.filter(
      (o) => o.status === 'refund_audit' || o.status === 'refund' || o.status === 'refunded'
    );
    const readyPickupOrders = orders.filter((o) => o.type === 'pickup' && !o.isCompleted);
    const activeRiders = orders.filter((o) => o.type === 'delivery' && o.deliveryInfo);

    return {
      totalRev,
      netRev,
      dineInCount,
      deliveryCount,
      pickupCount,
      unpaidOrders,
      refundOrders,
      readyPickupOrders,
      activeRiders,
    };
  }, [orders]);

  // 顶栏内嵌公共切换胶囊条
  const renderEmbeddedTopBar = (title: string, subtitleBadge: string, icon: string) => (
    <div className="bg-white rounded-[6px] border border-slate-200/90 p-2.5 shadow-2xs flex flex-col gap-2">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-7 h-7 rounded-[4px] bg-[#006699] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <span className="material-symbols-outlined text-[15px]">{icon}</span>
          </span>
          <strong className="text-[13px] font-bold text-slate-900 truncate">
            {title}
          </strong>
          <span className="px-1.5 py-0.5 rounded-[3px] bg-[#f0f9ff] border border-[#bae6fd] text-[#006699] tabular-nums text-[10px] font-bold shrink-0">
            {subtitleBadge}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playTick();
            onSwitchMode('dispatch-list');
          }}
          className="h-7 px-2.5 rounded-[4px] bg-white border border-slate-200 hover:border-[#006699] text-[#006699] hover:bg-sky-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs transition-colors"
          title="返回全渠道工单列表"
        >
          <span className="material-symbols-outlined text-[14px]">receipt_long</span>
          <span>返回工单流</span>
        </button>
      </div>

      {/* 全域订单穿透总线导航条 (Drill Return Breadcrumb) */}
      {(sourceView || drilledOrderId) && (
        <div className="bg-[#f0f9ff] border border-[#bae6fd] rounded-[4px] px-2.5 py-1.5 flex items-center justify-between text-[11px] shadow-2xs animate-intro-down">
          <div className="flex items-center gap-2 min-w-0">
            {sourceView && (
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  onSwitchMode(sourceView);
                  showToast(`⬅ 已返回原前序工作台: [${getViewName(sourceView)}]`);
                }}
                className="px-2 py-0.5 rounded-[3px] bg-white hover:bg-sky-50 text-[#006494] font-bold border border-[#bae6fd] flex items-center gap-0.5 cursor-pointer shadow-2xs active:scale-95 transition-all shrink-0"
              >
                <span className="material-symbols-outlined text-[13px]">arrow_back</span>
                <span>返回「{getViewName(sourceView)}」</span>
              </button>
            )}
            {drilledOrderId && (
              <div className="flex items-center gap-1.5 min-w-0 tabular-nums text-[10.5px] text-[#006494] font-extrabold truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-[#006494] animate-ping shrink-0" />
                <span className="truncate">已锚定穿透单号: #{drilledOrderId}</span>
              </div>
            )}
          </div>
          {onClearDrill && (
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onClearDrill();
                showToast('已清除当前穿透锚定状态');
              }}
              className="text-[10px] text-slate-500 hover:text-slate-800 font-bold px-1.5 py-0.5 hover:bg-white rounded cursor-pointer shrink-0"
            >
              清除聚焦
            </button>
          )}
        </div>
      )}

      {/* 顶栏内嵌视图快速切换器（4大核心视图 + 3大全新调度界面） */}
      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-4 gap-1.5 masonry-row-ltr">
          {[
            { id: 'dispatch-list' as OrderEmbeddedView, label: '工单总控', icon: 'receipt_long' },
            { id: 'radar-sla' as OrderEmbeddedView, label: '履约雷达', icon: 'radar' },
            { id: 'settlement-risk' as OrderEmbeddedView, label: '清分风控', icon: 'account_balance' },
            { id: 'scanner-delivery' as OrderEmbeddedView, label: '核销骑手', icon: 'qr_code_scanner' },
          ].map((tab) => {
            const isActive = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playTick();
                  onSwitchMode(tab.id);
                }}
                className={`h-7 rounded-[4px] border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  isActive
                    ? 'bg-[#006494] border-[#006494] text-white shadow-2xs'
                    : 'bg-[#FAF9F7] border-[#d1d5db] text-[#475569] hover:bg-white'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 4 大全新界面入口：全部流水 / 加急催单 / 时序划菜 / 全景叫号 */}
        <div className="grid grid-cols-4 gap-1.5 masonry-row-ltr pt-0.5 border-t border-slate-100">
          {[
            { id: 'stream-orders' as OrderEmbeddedView, label: '全部流水', badge: '流水', icon: 'receipt_long' },
            { id: 'urgent-dispatch' as OrderEmbeddedView, label: '加急催单', badge: '加急', icon: 'bolt' },
            { id: 'timeline-pass' as OrderEmbeddedView, label: '时序划菜', badge: '时序', icon: 'timer' },
            { id: 'call-workbench' as OrderEmbeddedView, label: '全景叫号', badge: '叫号', icon: 'format_list_numbered' },
          ].map((tab) => {
            const isActive = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playTick();
                  onSwitchMode(tab.id);
                }}
                className={`h-7 rounded-[4px] border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  isActive
                    ? 'bg-[#006494] border-[#006494] text-white shadow-2xs'
                    : 'bg-[#f0f9ff]/70 border-[#bae6fd] text-[#006494] hover:bg-[#e0f2fe]'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
                <span
                  className={`tabular-nums text-[8px] px-1 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#cbe6ff] text-[#001e30]'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  // ==================== 界面 D: 全景叫号 · 甘特在席翻台调度版 ====================
  if (mode === 'call-workbench') {
    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '全景叫号 · 甘特在席翻台调度版',
          'CALL-SYS · VER-B (甘特流转)',
          'format_list_numbered'
        )}
        <CallWorkbenchWorkspace
          orders={orders}
          onOpenCameraScanner={onOpenCameraScanner}
          showToast={showToast}
          onBack={() => onSwitchMode('dispatch-list')}
          drilledOrderId={drilledOrderId}
          onDrillThrough={onDrillThrough}
        />
      </div>
    );
  }

  // ==================== 界面 A: 全部流水 · 极速微胶囊卡片版 ====================
  if (mode === 'stream-orders') {
    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '全部流水 · 极速微胶囊卡片调度版',
          'URBAN-STREAM · 7笔¥1081',
          'receipt_long'
        )}
        <StreamOrdersWorkspace
          orders={orders}
          onOpenCameraScanner={onOpenCameraScanner}
          showToast={showToast}
          drilledOrderId={drilledOrderId}
          onDrillThrough={onDrillThrough}
        />
      </div>
    );
  }

  // ==================== 界面 C: 加急催单 · 全息时空链路履约版 ====================
  if (mode === 'urgent-dispatch') {
    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '加急催单 · 全息时空链路履约版',
          'URBAN-URGENT · 38单4档口',
          'bolt'
        )}
        <UrgentDispatchWorkspace
          orders={orders}
          onOpenCameraScanner={onOpenCameraScanner}
          showToast={showToast}
          drilledOrderId={drilledOrderId}
          onDrillThrough={onDrillThrough}
        />
      </div>
    );
  }

  // ==================== 界面 B: 时序划菜 · 高密折叠行级流水版 ====================
  if (mode === 'timeline-pass') {
    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '时序划菜 · 高密折叠行级流水版',
          'CAN-BUS 500K · 遥测就绪',
          'timer'
        )}
        <TimelinePassWorkspace
          orders={orders}
          showToast={showToast}
          drilledOrderId={drilledOrderId}
          onDrillThrough={onDrillThrough}
        />
      </div>
    );
  }

  // ==================== 界面 2: 全域态势与履约雷达 (Screen ID: c9cd22452a8544a194e6a50790652e71) ====================
  if (mode === 'radar-sla') {
    const stations = [
      {
        id: 'grill' as const,
        name: '现炙炭烤档 (Grill)',
        load: 86,
        avgTime: '4.6m',
        temp: '245°C',
        queue: 5,
        status: '高负荷稳态',
        tone: 'amber',
      },
      {
        id: 'bar' as const,
        name: '冷萃水吧档 (Bar)',
        load: 52,
        avgTime: '1.8m',
        temp: '4.2°C',
        queue: 3,
        status: '极速出杯',
        tone: 'emerald',
      },
      {
        id: 'dessert' as const,
        name: '手工烘焙档 (Bakery)',
        load: 68,
        avgTime: '3.2m',
        temp: '185°C',
        queue: 2,
        status: '正常排产',
        tone: 'blue',
      },
    ];

    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '全域履约雷达与 SLA 监控中枢',
          'STITCH-RADAR · 98.4%',
          'radar'
        )}

        {/* 四宫格全渠道 SLA 实时遥测卡片（从左往右 120ms 砌筑） */}
        <div className="grid grid-cols-4 gap-1.5 masonry-row-ltr">
          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500 font-medium">SLA达标率</span>
            <div className="tabular-nums text-[17px] font-extrabold text-[#059669] my-0.5">
              <CashRegisterTicker value="98.4%" />
            </div>
            <span className="text-[9.5px] text-emerald-700 font-bold">零超时熔断</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500 font-medium">堂食/自提/专送</span>
            <div className="tabular-nums text-[16px] font-extrabold text-[#0f172a] my-0.5">
              <CashRegisterTicker
                value={`${metrics.dineInCount}/${metrics.pickupCount}/${metrics.deliveryCount}`}
              />
            </div>
            <span className="text-[9.5px] text-[#006494] font-bold">三栖并发流</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500 font-medium">平均出餐耗时</span>
            <div className="tabular-nums text-[17px] font-extrabold text-[#006494] my-0.5">
              <CashRegisterTicker value="4.2m" />
            </div>
            <span className="text-[9.5px] text-slate-500">较峰值快 1.1m</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500 font-medium">CAN-BUS帧率</span>
            <div className="tabular-nums text-[17px] font-extrabold text-[#0f172a] my-0.5">
              <CashRegisterTicker value="500K" />
            </div>
            <span className="text-[9.5px] text-emerald-600 font-bold">RTK差分锁定</span>
          </div>
        </div>

        {/* 渠道吞吐漏斗与时效分布矩阵 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#006494] animate-ping" />
              <strong className="text-[12px] font-extrabold text-[#0f172a]">
                三栖渠道履约压力与时效分布
              </strong>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                setIsCalibratingSla(true);
                setTimeout(() => setIsCalibratingSla(false), 900);
                showToast('⚡ 已触发后厨三档口 SLA 负载均衡自动调优');
              }}
              className="h-6 px-2 rounded-[3px] bg-[#f0f9ff] border border-[#bae6fd] text-[#006494] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">tune</span>
              <span>{isCalibratingSla ? '调优校准中...' : 'SLA自动调优'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 masonry-row-ltr">
            {[
              {
                label: '堂食外摆 (Dine-in)',
                count: metrics.dineInCount,
                sla: '99.2%',
                avg: '3.8m',
                color: 'bg-[#006494]',
                pct: 88,
              },
              {
                label: '外卖专送 (Delivery)',
                count: metrics.deliveryCount,
                sla: '97.5%',
                avg: '5.1m',
                color: 'bg-[#4338ca]',
                pct: 76,
              },
              {
                label: '到车自提 (Pickup)',
                count: metrics.pickupCount,
                sla: '99.0%',
                avg: '3.5m',
                color: 'bg-[#d97706]',
                pct: 82,
              },
            ].map((ch) => (
              <div
                key={ch.label}
                className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#e5e7eb] flex flex-col gap-1"
              >
                <span className="text-[10px] text-slate-500 font-bold truncate">
                  {ch.label}
                </span>
                <div className="flex items-baseline justify-between">
                  <strong className="tabular-nums text-[15px] font-extrabold text-[#0f172a]">
                    <CashRegisterTicker value={`${ch.count}单`} />
                  </strong>
                  <span className="tabular-nums text-[10px] text-emerald-700 font-bold">
                    <CashRegisterTicker value={ch.sla} />
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full ${ch.color} rounded-full transition-all duration-500`}
                    style={{ width: `${ch.pct}%` }}
                  />
                </div>
                <span className="tabular-nums text-[9.5px] text-slate-400">
                  均耗 <CashRegisterTicker value={ch.avg} />
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 后厨三档口热力负荷矩阵 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <strong className="text-[12px] font-extrabold text-[#0f172a]">
              后厨档口实时负荷与温区遥测
            </strong>
            <div className="flex items-center gap-1">
              {(['all', 'grill', 'bar', 'dessert'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setSelectedStation(st);
                  }}
                  className={`px-2 py-0.5 rounded-[3px] text-[10px] font-bold cursor-pointer ${
                    selectedStation === st
                      ? 'bg-[#006494] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st === 'all' ? '全部' : st === 'grill' ? '烤台' : st === 'bar' ? '水吧' : '烘焙'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {stations
              .filter((s) => selectedStation === 'all' || s.id === selectedStation)
              .map((st) => (
                <div
                  key={st.id}
                  className="p-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#e5e7eb] flex items-center justify-between gap-2"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <strong className="text-[12px] font-bold text-[#0f172a]">
                        {st.name}
                      </strong>
                      <span className="px-1.5 py-0.2 rounded bg-sky-50 border border-sky-200 text-[#006494] tabular-nums text-[9.5px] font-bold">
                        <StateMachineText text={st.status} />
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 tabular-nums">
                      温区: <CashRegisterTicker value={st.temp} /> · 积压:{' '}
                      <CashRegisterTicker value={`${st.queue}份`} /> · 均速:{' '}
                      <CashRegisterTicker value={st.avgTime} />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="tabular-nums text-[14px] font-extrabold text-[#006494]">
                        <CashRegisterTicker value={`${st.load}%`} />
                      </div>
                      <div className="text-[9.5px] text-slate-400">工位负荷</div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 界面 3: 营收清分与退单风控中枢 (Screen ID: 8f8c10dedad442dbb1789755224daadf) ====================
  if (mode === 'settlement-risk') {
    const commissionTotal = orders.reduce(
      (s, o) => s + (o.deliveryInfo?.commission || 0),
      0
    );
    const riderFeeTotal = orders.reduce(
      (s, o) => s + (o.deliveryInfo?.riderFee || 0),
      0
    );

    return (
      <div className="p-2 flex flex-col gap-2 animate-intro-up">
        {renderEmbeddedTopBar(
          '营收清分账本与挂账/退单风控中枢',
          'STITCH-FIN · 实时清分',
          'account_balance'
        )}

        {/* 四宫格清分指标（从左往右 120ms 砌筑） */}
        <div className="grid grid-cols-4 gap-1.5 masonry-row-ltr">
          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500">食客实付总额</span>
            <div className="tabular-nums text-[15px] font-extrabold text-[#0f172a] my-0.5">
              ¥<CashRegisterTicker value={metrics.totalRev.toFixed(0)} />
            </div>
            <span className="text-[9.5px] text-slate-400">全渠道汇总</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-slate-500">平台抽佣/配送</span>
            <div className="tabular-nums text-[15px] font-extrabold text-[#d97706] my-0.5">
              -¥<CashRegisterTicker value={(commissionTotal + riderFeeTotal).toFixed(0)} />
            </div>
            <span className="text-[9.5px] text-amber-700">专送履约扣减</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#a7f3d0] bg-[#ecfdf5]/40 p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-[#047857] font-bold">餐车净得实收</span>
            <div className="tabular-nums text-[15px] font-extrabold text-[#059669] my-0.5">
              ¥<CashRegisterTicker value={metrics.netRev.toFixed(0)} />
            </div>
            <span className="text-[9.5px] text-[#059669] font-bold">已入账清分</span>
          </div>

          <div className="bg-white rounded-[4px] border border-[#fecdd3] bg-[#fff1f2]/50 p-2 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] text-[#be123c] font-bold">未结挂账风控</span>
            <div className="tabular-nums text-[15px] font-extrabold text-[#be123c] my-0.5">
              <CashRegisterTicker value={`${metrics.unpaidOrders.length}笔`} />
            </div>
            <span className="text-[9.5px] text-[#be123c] font-bold">待财务催收</span>
          </div>
        </div>

        {/* 未结账挂账风控列表 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#be123c] animate-ping" />
              <strong className="text-[12px] font-extrabold text-[#0f172a]">
                企业/VIP 挂账未结风控台账
              </strong>
              <span className="tabular-nums text-[11px] font-bold text-[#be123c]">
                [<CashRegisterTicker value={metrics.unpaidOrders.length} /> 笔未结]
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenAuditDrawer}
              className="h-6 px-2 rounded-[3px] bg-[#eef2ff] border border-[#c7d2fe] text-[#3730a3] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">verified_user</span>
              <span>打开审计存根</span>
            </button>
          </div>

          {metrics.unpaidOrders.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-emerald-700 font-bold bg-emerald-50/50 rounded-[4px]">
              ✓ 当前所有挂账工单已 100% 核销结清
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {metrics.unpaidOrders.map((uo) => (
                <div
                  key={uo.id}
                  className="p-2.5 rounded-[4px] bg-[#fff1f2]/40 border border-[#fecdd3] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <strong className="tabular-nums text-[12.5px] font-bold text-[#0f172a]">
                        #{uo.id}
                      </strong>
                      <span className="text-[10.5px] font-bold text-[#be123c]">
                        [{uo.paymentMethod}]
                      </span>
                      <span className="tabular-nums text-[10px] text-slate-400">
                        {uo.uid || 'UID-102938'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-600 mt-0.5">
                      {uo.tableInfo?.table || uo.channelLabel} · 挂账金额:{' '}
                      <strong className="tabular-nums text-[#be123c]">
                        ¥{uo.totalAmount.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playCompleteChime();
                      onUpdateOrders((prev) =>
                        prev.map((o) =>
                          o.id === uo.id
                            ? {
                                ...o,
                                isUnpaidCredit: false,
                                paymentMethod: '挂账已核销结清 · 微信收款',
                              }
                            : o
                        )
                      );
                      showToast(`✓ 已完成挂账工单 #${uo.id} 收款核销！`);
                    }}
                    className="h-7 px-2.5 rounded-[4px] bg-[#059669] hover:bg-[#047857] text-white text-[10.5px] font-bold cursor-pointer shrink-0 shadow-2xs"
                  >
                    立即核销结清
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 退单审核与防损锁定总览 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <strong className="text-[12px] font-extrabold text-[#0f172a]">
              退单申请审核与现制防损标记
            </strong>
            <span className="text-[10.5px] text-slate-500 tabular-nums">
              待审退单: <CashRegisterTicker value={metrics.refundOrders.length} /> 笔
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            {orders.slice(0, 4).map((o) => {
              const canRef = o.canRefund ?? o.tableInfo?.canRefund ?? true;
              return (
                <div
                  key={o.id}
                  className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#e5e7eb] flex items-center justify-between text-[11px]"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <strong className="tabular-nums text-[#0f172a]">#{o.id}</strong>
                    <span className="text-slate-500">[{o.channelLabel}]</span>
                    <span className="tabular-nums font-bold text-[#006494]">
                      ¥{o.netAmount.toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      onUpdateOrders((prev) =>
                        prev.map((item) =>
                          item.id === o.id
                            ? { ...item, canRefund: !canRef }
                            : item
                        )
                      );
                      showToast(
                        !canRef
                          ? `工单 #${o.id} 已设为允许退单`
                          : `工单 #${o.id} 已锁定为不可退单`
                      );
                    }}
                    className={`h-6 px-2 rounded-[3px] text-[10px] font-bold border cursor-pointer ${
                      canRef
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    <StateMachineText text={canRef ? '允许退单' : '不可退单(已锁)'} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 界面 4: 扫码核销与专送骑手联调台 (Screen ID: 10e021853988451a8e19d03e0fdd062f) ====================
  return (
    <div className="p-2 flex flex-col gap-2 animate-intro-up">
      {renderEmbeddedTopBar(
        '扫码核销中枢与专送骑手 GPS 联调台',
        'STITCH-VERIFY · 极速交付',
        'qr_code_scanner'
      )}

      {/* 扫码枪 + 相机扫码 + 手输单号极速核销面板 */}
      <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#10b981] animate-ping" />
            <strong className="text-[12px] font-extrabold text-[#0f172a]">
              HID 扫码枪 / 车载光学镜头核销条
            </strong>
          </div>
          <button
            type="button"
            onClick={onOpenCameraScanner}
            className="h-6.5 px-2.5 rounded-[3px] bg-[#006494] text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[13px]">photo_camera</span>
            <span>启动光学相机扫码</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={quickVerifyInput}
            onChange={(e) => setQuickVerifyInput(e.target.value.toUpperCase())}
            placeholder="输入自提码 (PK-6688) 或专送单号..."
            className="flex-1 h-8 px-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#cbd5e1] tabular-nums text-[12px] font-bold text-[#0f172a] outline-none focus:border-[#006494]"
          />
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              showToast(`✓ 提货码 [${quickVerifyInput}] 核销成功 → 恒温柜门已弹开并归档结清！`);
            }}
            className="h-8 px-3.5 rounded-[4px] bg-[#059669] hover:bg-[#047857] text-white text-[11.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[14px]">verified</span>
            <span>立即核销开柜</span>
          </button>
        </div>

        {/* 待取自提柜快选卡片（从左往右 120ms 砌筑） */}
        <div className="grid grid-cols-3 gap-1.5 masonry-row-ltr">
          {[
            { bay: '02号恒温柜', code: '#PK-6688', temp: '55.4°C', status: '待自提' },
            { bay: '04号恒温柜', code: '#PK-6690', temp: '58.0°C', status: '待自提' },
            { bay: '03号专送格', code: '#UR-98215', temp: '54.8°C', status: '待骑手取' },
          ].map((b) => (
            <button
              key={b.code}
              type="button"
              onClick={() => {
                sound.playLockerBeep();
                setQuickVerifyInput(b.code.replace('#', ''));
                showToast(`已选中 ${b.bay} (${b.code})，点击「立即核销开柜」即可弹门`);
              }}
              className="p-2 rounded-[4px] bg-[#FAF9F7] border border-[#cbd5e1] hover:border-[#006494] text-left flex flex-col gap-0.5 cursor-pointer transition-all"
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#006494]">{b.bay}</span>
                <span className="tabular-nums text-emerald-700">{b.temp}</span>
              </div>
              <strong className="tabular-nums text-[13px] font-extrabold text-[#0f172a]">
                <CashRegisterTicker value={b.code} />
              </strong>
              <span className="text-[9.5px] text-slate-500">{b.status}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 专送骑手 GPS 实时轨迹与交接核销队列 */}
      <div className="bg-white rounded-[4px] border border-[#d1d5db] p-3 shadow-2xs flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-[#4338ca]">
              two_wheeler
            </span>
            <strong className="text-[12px] font-extrabold text-[#0f172a]">
              外卖专送骑手 GPS 调度与交接核销
            </strong>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setAutoDispatchRider(!autoDispatchRider);
              showToast(
                !autoDispatchRider ? '已开启骑手到店自动弹开取餐格' : '已切换为人工确认交接'
              );
            }}
            className={`h-6 px-2 rounded-[3px] text-[10px] font-bold border cursor-pointer ${
              autoDispatchRider
                ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
          >
            NFC近场自动开格: {autoDispatchRider ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          {metrics.activeRiders.map((ro) => (
            <div
              key={ro.id}
              className="p-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#e5e7eb] flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <strong className="tabular-nums text-[12.5px] font-bold text-[#0f172a]">
                    #{ro.id}
                  </strong>
                  <span className="px-1.5 py-0.2 rounded bg-[#eef2ff] text-[#4338ca] text-[10px] font-bold">
                    骑手: {ro.deliveryInfo?.riderName}
                  </span>
                  <span className="tabular-nums text-[10.5px] text-amber-700 font-bold">
                    ETA <CashRegisterTicker value={ro.deliveryInfo?.eta || '6m'} />
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-500 truncate mt-0.5">
                  {ro.deliveryInfo?.lockerBay} · 送往: {ro.deliveryInfo?.address}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  onUpdateOrders((prev) =>
                    prev.map((o) =>
                      o.id === ro.id
                        ? {
                            ...o,
                            status: 'done',
                            statusText: '已妥投交付 · 工单归档结清',
                            isCompleted: true,
                            isDelivered: true,
                          }
                        : o
                    )
                  );
                  showToast(`✓ 骑手 [${ro.deliveryInfo?.riderName}] 已完成 #${ro.id} 核销妥投！`);
                }}
                className="h-7 px-2.5 rounded-[4px] bg-[#4338ca] hover:bg-[#3730a3] text-white text-[10.5px] font-bold cursor-pointer shrink-0 shadow-2xs"
              >
                骑手核销妥投
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
