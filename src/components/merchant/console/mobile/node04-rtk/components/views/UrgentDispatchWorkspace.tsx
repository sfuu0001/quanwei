import React, { useState } from 'react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';
import { Order } from '../../types';
import { OrderEmbeddedView } from './OrderEmbeddedWorkspaces';
import { OrderInlineDrillStrip } from '../ui/OrderInlineDrillStrip';

interface UrgentDispatchWorkspaceProps {
  orders: Order[];
  onOpenCameraScanner?: () => void;
  showToast: (msg: string) => void;
  drilledOrderId?: string | null;
  onDrillThrough?: (targetView: OrderEmbeddedView, orderId: string) => void;
}

/**
 * 变体C · 全息时空链路履约版（加急催单）
 * Screen ID: c9cd22452a8544a194e6a50790652e71 对应演进
 */
export const UrgentDispatchWorkspace: React.FC<UrgentDispatchWorkspaceProps> = ({
  orders,
  onOpenCameraScanner,
  showToast,
  drilledOrderId,
  onDrillThrough,
}) => {
  const [activeChannelTab, setActiveChannelTab] = useState<'all' | 'dine-in' | 'delivery' | 'pickup' | 'arbitration'>('all');
  const [lossLockEnabled, setLossLockEnabled] = useState(true);
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);

  const handleToggleDrill = (id: string) => {
    sound.playTick();
    setExpandedDrillId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex flex-col gap-2.5 animate-intro-up pb-6 text-[#1a1c1b]">
      {/* 顶部 4 核心遥测指标微型阵列卡片 */}
      <section className="grid grid-cols-4 gap-1.5 pt-0.5">
        {/* 节点在线 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="tabular-nums text-[9px] text-[#64748b] font-bold">NODE</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#059669] animate-pulse" />
          </div>
          <div className="my-0.5">
            <span className="tabular-nums text-[16px] text-[#0f172a] font-extrabold tracking-tight">
              <CashRegisterTicker value="7/7" />
            </span>
          </div>
          <div className="tabular-nums text-[8.5px] text-[#059669] font-bold truncate">全节点就绪</div>
        </div>

        {/* 异常调度率 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="tabular-nums text-[9px] text-[#64748b] font-bold">EXCP</span>
            <span className="material-symbols-outlined text-[#d97706] text-[13px]">analytics</span>
          </div>
          <div className="my-0.5">
            <span className="tabular-nums text-[16px] text-[#0f172a] font-extrabold tracking-tight">
              <CashRegisterTicker value="1.42%" />
            </span>
          </div>
          <div className="tabular-nums text-[8.5px] text-[#d97706] font-bold truncate">Nominal</div>
        </div>

        {/* 厨房负载 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="tabular-nums text-[9px] text-[#64748b] font-bold">KITCH</span>
            <span className="material-symbols-outlined text-[#006494] text-[13px]">speed</span>
          </div>
          <div className="my-0.5">
            <span className="tabular-nums text-[16px] text-[#0f172a] font-extrabold tracking-tight">
              <CashRegisterTicker value="45%" />
            </span>
          </div>
          <div className="w-full bg-slate-100 h-1 rounded-full overflow-hidden mt-0.5">
            <div className="bg-[#006494] h-full" style={{ width: '45%' }} />
          </div>
        </div>

        {/* 保温舱配额 */}
        <div className="bg-white rounded-[4px] border border-[#d1d5db] p-2 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="tabular-nums text-[9px] text-[#64748b] font-bold">CHAMBER</span>
            <span className="material-symbols-outlined text-[#0284c7] text-[13px]">inventory_2</span>
          </div>
          <div className="my-0.5">
            <span className="tabular-nums text-[16px] text-[#0f172a] font-extrabold tracking-tight">
              <CashRegisterTicker value="14/24" />
            </span>
          </div>
          <div className="tabular-nums text-[8.5px] text-slate-500 font-bold truncate">余 10 舱</div>
        </div>
      </section>

      {/* 渠道与工单状态复合分流导航条 (Pill Tabs) */}
      <section className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
        {[
          { key: 'all' as const, label: '全部订单', count: 38, isAlert: false },
          { key: 'dine-in' as const, label: '堂食外摆', count: 12, dotColor: 'bg-emerald-500', isAlert: false },
          { key: 'delivery' as const, label: '外卖专送', count: 19, isAlert: false },
          { key: 'pickup' as const, label: '到车自提', count: 5, isAlert: false },
          { key: 'arbitration' as const, label: '异常仲裁', count: 2, isAlert: true },
        ].map((tab) => {
          const isActive = activeChannelTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                sound.playTick();
                setActiveChannelTab(tab.key);
              }}
              className={`shrink-0 px-2.5 py-1 rounded-[4px] font-bold text-[10.5px] flex items-center gap-1 cursor-pointer transition-all border ${
                isActive
                  ? tab.isAlert
                    ? 'bg-rose-50 text-[#be123c] border-rose-300 shadow-2xs'
                    : 'bg-[#006494] text-white border-[#006494] shadow-2xs'
                  : tab.isAlert
                  ? 'bg-rose-50/70 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : 'bg-white text-slate-600 border-[#e2e8f0] hover:bg-slate-50'
              }`}
            >
              {tab.dotColor && <span className={`w-1.5 h-1.5 rounded-full ${tab.dotColor}`} />}
              {tab.isAlert && <span className="material-symbols-outlined text-[12px] text-rose-600">gavel</span>}
              <span>{tab.label}</span>
              <span
                className={`tabular-nums text-[9px] px-1 py-0.2 rounded font-bold ${
                  isActive
                    ? tab.isAlert
                      ? 'bg-rose-600 text-white'
                      : 'bg-white/20 text-white'
                    : tab.isAlert
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </section>

      {/* 卡片 1: 【堂食工单联动】A2桌外摆与4档口出餐推进 */}
      <article
        className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
          drilledOrderId && 'UR-IT-1082'.includes(drilledOrderId)
            ? 'border-[#006494] ring-2 ring-[#006494]/30'
            : 'border-[#d1d5db]'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 bg-[#f1f5f9] rounded text-[#0f172a] tabular-nums text-[12px] font-extrabold">
              A2 外摆
            </span>
            <span className="px-1.5 py-0.5 bg-emerald-50 text-[#047857] border border-emerald-200 rounded tabular-nums text-[9px] font-bold">
              堂食在座
            </span>
            <button
              type="button"
              onClick={() => handleToggleDrill('UR-IT-1082')}
              className="tabular-nums text-[11px] font-extrabold text-[#006494] hover:underline flex items-center gap-0.5 cursor-pointer"
              title="点击展开全域功能穿透"
            >
              <span>#UR-IT-1082</span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#006494] transition-transform ${
                  expandedDrillId === 'UR-IT-1082' ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1 text-amber-700 tabular-nums text-[10.5px] font-bold bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
            <span className="material-symbols-outlined text-[13px] text-amber-600">timer</span>
            <span>11m 45s</span>
            <span className="text-[9px] text-slate-400">/ 15m SLA</span>
          </div>
        </div>

        {/* 行内原生功能穿透条 (Zero Floating) */}
        {expandedDrillId === 'UR-IT-1082' && (
          <OrderInlineDrillStrip
            orderId="UR-IT-1082"
            currentView="urgent-dispatch"
            onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
            showToast={showToast}
            onClose={() => setExpandedDrillId(null)}
          />
        )}

        {/* 4 档口工位出餐进展流水 */}
        <div className="grid grid-cols-4 gap-1 bg-[#FAF9F7] p-1.5 rounded-[4px] border border-[#e2e8f0]">
          <div className="flex flex-col items-center p-1 bg-white rounded-[3px] border border-slate-200">
            <div className="flex items-center gap-0.5 tabular-nums text-[9px] text-emerald-600 font-bold">
              <span className="material-symbols-outlined text-[11px]">check_circle</span>
              <span>ST-1</span>
            </div>
            <span className="text-[10px] text-slate-800 font-bold mt-0.5 truncate w-full text-center">汉堡主胚</span>
            <span className="tabular-nums text-[8.5px] text-slate-400">已出餐</span>
          </div>

          <div className="flex flex-col items-center p-1 bg-white rounded-[3px] border border-slate-200">
            <div className="flex items-center gap-0.5 tabular-nums text-[9px] text-emerald-600 font-bold">
              <span className="material-symbols-outlined text-[11px]">check_circle</span>
              <span>ST-2</span>
            </div>
            <span className="text-[10px] text-slate-800 font-bold mt-0.5 truncate w-full text-center">特调冷饮</span>
            <span className="tabular-nums text-[8.5px] text-slate-400">装托盘</span>
          </div>

          <div className="flex flex-col items-center p-1 bg-amber-50/80 rounded-[3px] border border-amber-300 ring-1 ring-amber-400/30">
            <div className="flex items-center gap-0.5 tabular-nums text-[9px] text-amber-700 font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
              <span>ST-3</span>
            </div>
            <span className="text-[10px] text-[#0f172a] font-bold mt-0.5 truncate w-full text-center">油炸小食</span>
            <span className="tabular-nums text-[8.5px] text-amber-700 font-bold">余 45s</span>
          </div>

          <div className="flex flex-col items-center p-1 bg-slate-100 rounded-[3px] opacity-75">
            <div className="flex items-center gap-0.5 tabular-nums text-[9px] text-slate-500">
              <span className="material-symbols-outlined text-[11px]">hourglass_empty</span>
              <span>ST-4</span>
            </div>
            <span className="text-[10px] text-slate-600 font-medium mt-0.5 truncate w-full text-center">甜点拼盘</span>
            <span className="tabular-nums text-[8.5px] text-slate-400">待压制</span>
          </div>
        </div>

        {/* 菜品明细与操作动作条 */}
        <div className="flex items-center justify-between pt-0.5 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-700 font-medium">共 4 件 · ￥138.00</span>
            <span className="tabular-nums text-[9.5px] text-slate-400">就餐人数: 2</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已录入档口划菜超时补偿记录');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-[3px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">published_with_changes</span>
              <span>划菜补偿</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ A2 桌已执行传菜上桌完成！');
              }}
              className="h-6.5 px-2.5 bg-[#006494] hover:bg-[#005580] text-white rounded-[3px] text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[13px]">room_service</span>
              <span>传菜上桌</span>
            </button>
          </div>
        </div>
      </article>

      {/* 卡片 2: 【外卖时空链路】#UR-98215 嵌入地图轨迹与车载温度监控 */}
      <article
        className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
          drilledOrderId && 'UR-98215'.includes(drilledOrderId)
            ? 'border-[#006494] ring-2 ring-[#006494]/30'
            : 'border-[#d1d5db]'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-emerald-600 text-white rounded tabular-nums text-[9px] font-bold">
              美团专送
            </span>
            <button
              type="button"
              onClick={() => handleToggleDrill('UR-98215')}
              className="tabular-nums text-[12px] font-extrabold text-[#006494] hover:underline flex items-center gap-0.5 cursor-pointer"
              title="点击展开全域功能穿透"
            >
              <span>#UR-98215</span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#006494] transition-transform ${
                  expandedDrillId === 'UR-98215' ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-medium">骑手: 赵志强 (工号 904)</span>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('正在致电骑手 赵志强 (工号 904)...');
              }}
              className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-[#006494] hover:bg-slate-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">call</span>
            </button>
          </div>
        </div>

        {/* 行内原生功能穿透条 (Zero Floating) */}
        {expandedDrillId === 'UR-98215' && (
          <OrderInlineDrillStrip
            orderId="UR-98215"
            currentView="urgent-dispatch"
            onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
            showToast={showToast}
            onClose={() => setExpandedDrillId(null)}
          />
        )}

        {/* 移动端实时地图视口 (带仿真遥测图层) */}
        <div className="relative w-full h-32 rounded-[4px] overflow-hidden bg-[#0c233c] border border-sky-900/60">
          {/* 仿真雷达网格背景 */}
          <div className="absolute inset-0 opacity-40 bg-[radial-gradient(#00d4ff_1px,transparent_1px)] [background-size:12px_12px]" />

          {/* 遥测 HUD 浮层 */}
          <div className="absolute inset-x-1.5 top-1.5 flex justify-between pointer-events-none">
            <div className="bg-[#0c233c]/85 backdrop-blur-xs px-2 py-0.5 rounded text-[#00d4ff] tabular-nums text-[9px] flex items-center gap-1 border border-[#00d4ff]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00d4ff] animate-pulse" />
              <span>距本店 420m · 预计 2m 送达</span>
            </div>
            <div className="bg-[#0c233c]/85 backdrop-blur-xs px-2 py-0.5 rounded text-white tabular-nums text-[9px] flex items-center gap-1 border border-amber-500/30">
              <span className="material-symbols-outlined text-[11px] text-amber-500">thermostat</span>
              <span className="text-amber-400 font-bold">63.8℃</span>
              <span className="text-slate-400">箱载恒温</span>
            </div>
          </div>

          {/* 骑手测距指示器 */}
          <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-[#006494]/95 backdrop-blur-xs p-1.5 rounded-[3px] flex items-center justify-between text-white border border-[#bae6fd]/30 shadow-2xs">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[15px] text-[#38bdf8]">two_wheeler</span>
              <div className="flex flex-col leading-none">
                <span className="tabular-nums text-[7.5px] text-sky-200 uppercase">DELIVERY SLA RUNTIME</span>
                <span className="tabular-nums text-[10.5px] font-bold text-amber-300">超期预警剩余 04:12</span>
              </div>
            </div>
            <span className="px-1.5 py-0.2 bg-emerald-700 text-white border border-emerald-400/40 rounded tabular-nums text-[8.5px] font-bold">
              GPS 精准
            </span>
          </div>
        </div>

        {/* 订单操作与应急机制 */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5 border-t border-slate-100">
          <div className="flex items-center gap-1 text-[11px] text-slate-700 truncate min-w-0">
            <span className="material-symbols-outlined text-[13px] text-emerald-600 shrink-0">verified</span>
            <span className="truncate">金牌安格斯牛肉堡餐 + 零卡可乐</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已向顾客发放 ¥10 超期补偿代金券');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-[3px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">redeem</span>
              <span>下发代金券</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('已将工单 #UR-98215 转派至驻点后备骑手');
              }}
              className="h-6.5 px-2.5 bg-[#006494] hover:bg-[#005177] text-white rounded-[3px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[12px]">alt_route</span>
              <span>就近转派</span>
            </button>
          </div>
        </div>
      </article>

      {/* 卡片 3: 【自提车联感知】#UR-PK-6688 车牌识别与智能柜电磁感应 */}
      <article
        className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
          drilledOrderId && 'UR-PK-6688'.includes(drilledOrderId)
            ? 'border-[#006494] ring-2 ring-[#006494]/30'
            : 'border-[#d1d5db]'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-[#006494] text-white rounded tabular-nums text-[9px] font-bold">
              到车自提
            </span>
            <button
              type="button"
              onClick={() => handleToggleDrill('UR-PK-6688')}
              className="tabular-nums text-[12px] font-extrabold text-[#006494] hover:underline flex items-center gap-0.5 cursor-pointer"
              title="点击展开全域功能穿透"
            >
              <span>#UR-PK-6688</span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#006494] transition-transform ${
                  expandedDrillId === 'UR-PK-6688' ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-[#047857] border border-emerald-200 rounded tabular-nums text-[9px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>车辆已驶入自提车道</span>
          </div>
        </div>

        {/* 行内原生功能穿透条 (Zero Floating) */}
        {expandedDrillId === 'UR-PK-6688' && (
          <OrderInlineDrillStrip
            orderId="UR-PK-6688"
            currentView="urgent-dispatch"
            onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
            showToast={showToast}
            onClose={() => setExpandedDrillId(null)}
          />
        )}

        {/* 车联感知与硬件舱门状态矩阵 */}
        <div className="grid grid-cols-2 gap-2 bg-[#FAF9F7] p-2 rounded-[4px] border border-[#e2e8f0]">
          {/* 车联识别数据 */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1 text-slate-500 tabular-nums text-[8.5px] uppercase font-bold">
              <span className="material-symbols-outlined text-[12px]">directions_car</span>
              <span>LICENSE OCR / SENSOR</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-[13px] font-extrabold text-[#0f172a] bg-white px-1.5 py-0.2 rounded border border-slate-200">
                沪A·D89920
              </span>
              <span className="tabular-nums text-[9px] text-emerald-700 font-bold">匹配率 99.8%</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              特斯拉 Model Y · 灰色
            </div>
          </div>

          {/* 保温柜硬件传感状态 */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-slate-500 tabular-nums text-[8.5px] uppercase font-bold">
              <span className="flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[12px]">kitchen</span>
                <span>CABINET B-04</span>
              </span>
              <span className="text-amber-700 font-bold">电磁锁闭中</span>
            </div>
            <div className="flex items-center justify-between bg-white px-2 py-1 rounded border border-slate-200 shadow-2xs">
              <div className="flex flex-col leading-tight">
                <span className="text-[8.5px] text-slate-400">红外在席感知</span>
                <span className="tabular-nums text-[10.5px] text-[#059669] font-bold">餐品已入柜 (4.8kg)</span>
              </div>
              <span className="material-symbols-outlined text-[#059669] text-[18px]">sensors</span>
            </div>
          </div>
        </div>

        {/* 硬件联动触发展开条 */}
        <div className="flex items-center justify-between pt-0.5 border-t border-slate-100">
          <div className="flex items-center gap-1 text-slate-500 tabular-nums text-[9.5px]">
            <span className="material-symbols-outlined text-[13px] text-slate-400">nest_doorbell_visitor</span>
            <span>感应地磁已响应 · 泊位编号 [01]</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sound.playLockerBeep();
                showToast('🔓 恒温柜 B-04 舱门电磁锁已开启！');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-[3px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">lock_open</span>
              <span>远程开柜</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ 道闸已远程抬杆放行 沪A·D89920！');
              }}
              className="h-6.5 px-2.5 bg-[#006494] hover:bg-[#005580] text-white rounded-[3px] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[13px]">fence</span>
              <span>道闸遥控放行</span>
            </button>
          </div>
        </div>
      </article>

      {/* 卡片 4: 【即时仲裁与存证】#UR-RF-5510 漏汤争议归因与工控级审计 */}
      <article
        className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 ring-1 transition-all ${
          drilledOrderId && 'UR-RF-5510'.includes(drilledOrderId)
            ? 'border-[#006494] ring-2 ring-[#006494]/30'
            : 'border-rose-200 ring-rose-500/15'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-[#be123c] text-white rounded tabular-nums text-[9px] font-bold uppercase">
              客诉仲裁
            </span>
            <button
              type="button"
              onClick={() => handleToggleDrill('UR-RF-5510')}
              className="tabular-nums text-[12px] font-extrabold text-[#be123c] hover:underline flex items-center gap-0.5 cursor-pointer"
              title="点击展开全域功能穿透"
            >
              <span>#UR-RF-5510</span>
              <span
                className={`material-symbols-outlined text-[13px] text-[#be123c] transition-transform ${
                  expandedDrillId === 'UR-RF-5510' ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>
          </div>
          <div className="font-bold text-[11px] text-[#be123c] flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]">warning</span>
            <span>顾客发起「汤品倾覆漏液」</span>
          </div>
        </div>

        {/* 行内原生功能穿透条 (Zero Floating) */}
        {expandedDrillId === 'UR-RF-5510' && (
          <OrderInlineDrillStrip
            orderId="UR-RF-5510"
            currentView="urgent-dispatch"
            onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
            showToast={showToast}
            onClose={() => setExpandedDrillId(null)}
          />
        )}

        {/* 视觉抓拍对比与工控遥测证据链 */}
        <div className="grid grid-cols-2 gap-2">
          {/* 出餐口视觉 AI 存证 */}
          <div className="flex flex-col gap-1 bg-[#FAF9F7] p-1.5 rounded-[4px] border border-[#e2e8f0]">
            <div className="flex items-center justify-between tabular-nums text-[8.5px] text-slate-500">
              <span>AI 封口检测存证</span>
              <span className="text-[#059669] font-bold">100% 完整</span>
            </div>
            <div className="relative w-full h-18 rounded overflow-hidden border border-slate-200">
              <img
                className="w-full h-full object-cover"
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuBieSk5jXA3P9BTBU41NXJH77WqoxBtl1FN-IgNKV25g2rwiocIpHQzKtoi6iEUprRkM-TlvnbSaqorSg45pTVLz3-IeVFfBkzoInzolGORWJ_nIKCreKbZH44ii1K493V3aD-qSTItumvL4pbCW3pAEgGFu9qAgyjCz6YAVSIGhZgQIUrK6PYNrwIWZDO_R9PTckJfkVCnt7IZ8Vca7tDwO2ODSiHRe7QG21_EOO0HaUWud1eWuC7E"
                alt="出餐口抓拍"
              />
              <div className="absolute bottom-1 left-1 bg-[#006494]/90 backdrop-blur-xs text-white px-1 py-0.2 rounded tabular-nums text-[7.5px] border border-[#006494]">
                11:28:10 出餐口抓拍
              </div>
            </div>
          </div>

          {/* 骑手行车加速度传感器颠簸遥测数据 */}
          <div className="flex flex-col gap-1 bg-[#FAF9F7] p-1.5 rounded-[4px] border border-[#e2e8f0] justify-between">
            <div className="flex items-center justify-between tabular-nums text-[8.5px] text-slate-500">
              <span>骑手加速度遥测 (G)</span>
              <span className="text-rose-600 font-bold">触发阈值</span>
            </div>
            <div className="flex flex-col bg-white p-1 rounded border border-slate-200">
              <div className="flex items-baseline justify-between">
                <span className="tabular-nums text-[14px] font-extrabold text-rose-600">3.8 G</span>
                <span className="tabular-nums text-[8px] text-slate-400">瞬时过载</span>
              </div>
              {/* 简易震动柱状波形图 */}
              <div className="flex items-end gap-0.5 h-5 w-full pt-0.5">
                <div className="flex-1 bg-slate-200 h-2 rounded-t-xs" />
                <div className="flex-1 bg-slate-200 h-2.5 rounded-t-xs" />
                <div className="flex-1 bg-slate-200 h-3 rounded-t-xs" />
                <div className="flex-1 bg-amber-400 h-4 rounded-t-xs" />
                <div className="flex-1 bg-rose-600 h-full rounded-t-xs animate-pulse" />
                <div className="flex-1 bg-slate-200 h-2.5 rounded-t-xs" />
                <div className="flex-1 bg-slate-200 h-1.5 rounded-t-xs" />
              </div>
              <span className="tabular-nums text-[7.5px] text-slate-400 mt-0.5">11:34:02 发生剧烈颠簸</span>
            </div>
          </div>
        </div>

        {/* 责任归因与快速仲裁按钮 */}
        <div className="flex items-center justify-between pt-0.5 border-t border-slate-100">
          <div className="flex items-center gap-1 tabular-nums text-[9px] text-slate-600">
            <span className="material-symbols-outlined text-[13px] text-[#006494]">balance</span>
            <span>AI判定: 配送侧责任 85% · 包装侧 15%</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已驳回争议并附上加速度传感器超限证据');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-[3px] text-[10px] font-bold cursor-pointer"
            >
              驳回争议
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ 已由美团专送运力险全额代付赔付并归档！');
              }}
              className="h-6.5 px-2.5 bg-[#be123c] hover:bg-[#9f1239] text-white rounded-[3px] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[12px]">gavel</span>
              <span>平台责任代付并扣点</span>
            </button>
          </div>
        </div>
      </article>

      {/* 底部工控流调度底板工具栏 */}
      <section className="bg-white rounded-[6px] border border-[#cbd5e1] p-2 shadow-sm flex items-center justify-between gap-2 mt-1">
        <button
          type="button"
          onClick={() => {
            sound.playCompleteChime();
            showToast('📢 现场扬声器: 加急催单广播已向全档口与外摆区下发！');
          }}
          className="flex-1 py-1.5 bg-[#FAF9F7] hover:bg-white border border-slate-200 text-[#0f172a] rounded-[4px] flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer shadow-2xs"
        >
          <span className="material-symbols-outlined text-[15px] text-[#006494]">campaign</span>
          <span>广播叫号</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playTick();
            onOpenCameraScanner?.();
          }}
          className="flex-1 py-1.5 bg-[#FAF9F7] hover:bg-white border border-slate-200 text-[#0f172a] rounded-[4px] flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer shadow-2xs"
        >
          <span className="material-symbols-outlined text-[15px] text-[#006494]">qr_code_scanner</span>
          <span>扫码核销</span>
        </button>

        {/* 防损锁单开关 */}
        <div
          onClick={() => {
            sound.playTick();
            setLossLockEnabled(!lossLockEnabled);
            showToast(!lossLockEnabled ? '✓ 防损锁单风控防护已开启 (ON)' : '防损锁单已解除 (OFF)');
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-[#FAF9F7] border border-slate-200 rounded-[4px] cursor-pointer shadow-2xs shrink-0 select-none"
        >
          <span className="material-symbols-outlined text-[15px] text-amber-600">shield</span>
          <div className="flex flex-col leading-none">
            <span className="tabular-nums text-[7.5px] text-slate-400">防损锁单</span>
            <span className="tabular-nums text-[10px] text-[#0f172a] font-extrabold">{lossLockEnabled ? 'ON' : 'OFF'}</span>
          </div>
          <div className={`w-6 h-3.5 rounded-full relative ml-1 transition-colors ${lossLockEnabled ? 'bg-[#006494]' : 'bg-slate-300'}`}>
            <div
              className={`w-2.5 h-2.5 bg-white rounded-full absolute top-0.5 transition-transform ${
                lossLockEnabled ? 'right-0.5' : 'left-0.5'
              }`}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
