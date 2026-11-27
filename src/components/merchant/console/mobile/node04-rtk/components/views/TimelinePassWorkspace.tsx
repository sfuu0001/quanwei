import React, { useState, useEffect } from 'react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';
import { Order } from '../../types';
import { OrderInlineDrillStrip } from '../ui/OrderInlineDrillStrip';
import { OrderEmbeddedView } from './OrderEmbeddedWorkspaces';

interface TimelinePassWorkspaceProps {
  orders: Order[];
  showToast: (msg: string) => void;
  drilledOrderId?: string | null;
  onDrillThrough?: (targetView: OrderEmbeddedView, orderId: string) => void;
}

/**
 * 变体B · 高密折叠行级流水版（时序划菜）
 * Screen ID: 10e021853988451a8e19d03e0fdd062f 对应演进
 */
export const TimelinePassWorkspace: React.FC<TimelinePassWorkspaceProps> = ({
  orders,
  showToast,
  drilledOrderId,
  onDrillThrough,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'kitchen' | 'delivery' | 'pickup' | 'blocked' | 'dispute'>('all');
  const [channelFilter, setChannelFilter] = useState<'kds' | 'meituan' | 'locker' | 'drivein'>('kds');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedDrawers, setExpandedDrawers] = useState<Record<string, boolean>>({
    '7078': false,
    '98215': false,
    '6688': false,
    '1002': false,
    '5510': false,
  });
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);
  const [isConsoleOpen, setIsConsoleOpen] = useState(true);
  const [isBufferCleared, setIsBufferCleared] = useState(false);

  const handleToggleDrill = (id: string) => {
    sound.playTick();
    setExpandedDrillId((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (drilledOrderId) {
      const clean = drilledOrderId.replace(/^#/, '');
      if (clean.includes('7078') || clean.includes('1082')) {
        setExpandedDrawers((prev) => ({ ...prev, '7078': true }));
      } else if (clean.includes('98215')) {
        setExpandedDrawers((prev) => ({ ...prev, '98215': true }));
      } else if (clean.includes('6688')) {
        setExpandedDrawers((prev) => ({ ...prev, '6688': true }));
      } else if (clean.includes('1002')) {
        setExpandedDrawers((prev) => ({ ...prev, '1002': true }));
      } else if (clean.includes('5510')) {
        setExpandedDrawers((prev) => ({ ...prev, '5510': true }));
      }
    }
  }, [drilledOrderId]);

  const toggleDrawer = (id: string) => {
    sound.playTick();
    setExpandedDrawers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectAll = (checked: boolean) => {
    sound.playTick();
    if (checked) {
      setSelectedIds(['7078', '98215', '6688', '1002', '5510']);
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (id: string) => {
    sound.playTick();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col gap-2.5 animate-intro-up pb-6 text-[#111827]">
      {/* 1. 工控遥测微仪表面板 (Telemetry Telemetry Deck) */}
      <section className="bg-white rounded-[6px] border border-[#d3d1cb] p-2.5 shadow-2xs flex flex-col gap-2">
        <div className="flex items-center justify-between text-[#8A9096]">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">memory</span>
            <span className="tabular-nums text-[9px] uppercase text-[#111827] font-bold tracking-wider">
              CAN-BUS TELEMETRY NODE // 0x4F8
            </span>
          </div>
          <div className="flex items-center gap-1.5 tabular-nums text-[9px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f] animate-ping" />
            <span className="text-[#2b593f]">RX: 498.2 kbps</span>
          </div>
        </div>

        {/* 核心指标网格: 3列紧凑工控卡 */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="bg-[#FAF9F7] rounded-[4px] border border-[#e2e2df] p-1.5 flex flex-col justify-between">
            <span className="tabular-nums text-[8.5px] text-[#8A9096] truncate font-bold">RTK-5G 延时</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[14px] text-[#111827] font-extrabold tracking-tight">11.4</span>
              <span className="tabular-nums text-[8px] text-[#8a9096]">ms</span>
            </div>
            <div className="w-full bg-[#E2E2DF] h-1 rounded-full overflow-hidden mt-1">
              <div className="bg-[#2b593f] h-full w-[88%]" />
            </div>
          </div>

          <div className="bg-[#FAF9F7] rounded-[4px] border border-[#e2e2df] p-1.5 flex flex-col justify-between">
            <span className="tabular-nums text-[8.5px] text-[#8A9096] truncate font-bold">峰值工单吞吐</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="tabular-nums text-[14px] text-[#111827] font-extrabold tracking-tight">7</span>
              <span className="tabular-nums text-[8px] text-[#8a9096]">笔待裁</span>
            </div>
            <div className="w-full bg-[#E2E2DF] h-1 rounded-full overflow-hidden mt-1">
              <div className="bg-[#c26d00] h-full w-[65%]" />
            </div>
          </div>

          <div className="bg-[#FAF9F7] rounded-[4px] border border-[#e2e2df] p-1.5 flex flex-col justify-between">
            <span className="tabular-nums text-[8.5px] text-[#8A9096] truncate font-bold">瞬时流水总额</span>
            <div className="flex items-baseline gap-0.5 mt-0.5">
              <span className="tabular-nums text-[8.5px] text-[#8A9096]">¥</span>
              <span className="tabular-nums text-[14px] text-[#111827] font-extrabold tracking-tight truncate">
                1,081.00
              </span>
            </div>
            <div className="w-full bg-[#E2E2DF] h-1 rounded-full overflow-hidden mt-1">
              <div className="bg-[#3f4a5b] h-full w-[94%]" />
            </div>
          </div>
        </div>

        {/* 微型折线波形与心跳插槽 */}
        <div className="flex items-center justify-between pt-0.5 tabular-nums text-[8.5px] text-[#8A9096] border-t border-[#F6F6F4]">
          <div className="flex items-center gap-1.5">
            <span>波特率: 500K</span>
            <span>•</span>
            <span>包丢弃率: 0.00%</span>
          </div>
          <div className="flex items-center gap-1">
            <span>同步点:</span>
            <span className="text-[#2b593f] font-bold">T+0.04s</span>
          </div>
        </div>
      </section>

      {/* 2. 状态分栏与渠道复合切换 (Tabs & Channels) */}
      <section className="flex flex-col gap-1.5">
        {/* 上层：6 态横向滑动 Tab */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
          {[
            { key: 'all' as const, label: '全部待办', count: 7 },
            { key: 'kitchen' as const, label: '制餐制作', count: 3 },
            { key: 'delivery' as const, label: '专送配送', count: 2 },
            { key: 'pickup' as const, label: '柜位提取', count: 1 },
            { key: 'blocked' as const, label: '死锁异常', count: 1, isAlert: true },
            { key: 'dispute' as const, label: '争议裁决', count: 1, isWarn: true },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setActiveTab(tab.key);
                }}
                className={`shrink-0 px-2.5 py-1 rounded-[4px] font-bold text-[10.5px] flex items-center gap-1 cursor-pointer transition-all border ${
                  isActive
                    ? 'bg-[#3f4a5b] text-white border-[#3f4a5b] shadow-2xs'
                    : 'bg-white text-[#71767B] border-[#e2e2df] hover:bg-[#FCFCFB]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums text-[9px] px-1 py-0.2 rounded font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.isAlert
                      ? 'bg-[#f7dcda] text-[#881313]'
                      : tab.isWarn
                      ? 'bg-[#f7e9c9] text-[#7a4200]'
                      : 'bg-[#F6F6F4] text-[#71767B]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 下层：4 大细分渠道药丸标签 */}
        <div className="flex items-center gap-1 bg-[#FAF9F7] p-1 rounded-[4px] border border-[#e2e2df]">
          {[
            { key: 'kds' as const, label: '堂食KDS', icon: 'table_bar' },
            { key: 'meituan' as const, label: '美团/饿了', icon: 'two_wheeler' },
            { key: 'locker' as const, label: '智能恒温柜', icon: 'smart_toy' },
            { key: 'drivein' as const, label: '车位自提', icon: 'car_repair' },
          ].map((ch) => {
            const isActive = channelFilter === ch.key;
            return (
              <button
                key={ch.key}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setChannelFilter(ch.key);
                }}
                className={`flex-1 py-1 rounded-[3px] text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  isActive
                    ? 'bg-white text-[#3f4a5b] shadow-2xs border border-[#E2E2DF]'
                    : 'text-[#8A9096] hover:text-[#37352F]'
                }`}
              >
                <span className="material-symbols-outlined text-[12px]">{ch.icon}</span>
                <span>{ch.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. 批量操作工具条 (Batch Action Bar) */}
      <section className="bg-white rounded-[4px] border border-[#d3d1cb] px-2.5 py-1.5 flex items-center justify-between gap-1 shadow-2xs">
        {/* 全选开关 */}
        <label className="flex items-center gap-1.5 cursor-pointer shrink-0 select-none">
          <input
            type="checkbox"
            checked={selectedIds.length === 5}
            onChange={(e) => handleSelectAll(e.target.checked)}
            className="w-3.5 h-3.5 rounded-xs accent-[#3f4a5b] cursor-pointer"
          />
          <span className="tabular-nums text-[11px] text-[#111827] font-bold">全选 ({selectedIds.length})</span>
        </label>

        {/* 批量行动组 */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              showToast(`🖨️ 批量出票 ${selectedIds.length || 5} 笔 (双联打印机输出)`);
            }}
            className="px-2 py-1 bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] rounded-[3px] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px] text-[#8A9096]">print</span>
            <span>双联小票</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              showToast(`📢 已向现场广播 ${selectedIds.length || 5} 笔工单通告`);
            }}
            className="px-2 py-1 bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] rounded-[3px] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px] text-[#a85b00]">campaign</span>
            <span>广播通告</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              showToast(`已发起 ${selectedIds.length || 5} 笔快速退单裁决流程`);
            }}
            className="px-2 py-1 bg-[#fdf0ef] hover:bg-[#f7dcda] text-[#881313] border border-[#f0c9c6] rounded-[3px] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px]">cancel</span>
            <span>批量批退</span>
          </button>
        </div>
      </section>

      {/* 4. 高密行级流水列表 (Ultra-Dense Work Order Stream) */}
      <section className="flex flex-col gap-1.5">
        {/* 行 1: 堂食 A2桌 */}
        <div className={`bg-white rounded-[4px] border shadow-2xs overflow-hidden transition-all ${
          drilledOrderId && 'DIN-7078'.includes(drilledOrderId.replace(/^#/, ''))
            ? 'border-[#3f4a5b] ring-2 ring-[#3f4a5b]/30'
            : 'border-[#d3d1cb]'
        }`}>
          <div
            onClick={() => toggleDrawer('7078')}
            className="px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer select-none hover:bg-[#FCFCFB]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="checkbox"
                checked={selectedIds.includes('7078')}
                onChange={() => toggleSelectOne('7078')}
                onClick={(e) => e.stopPropagation()}
                className="w-3.5 h-3.5 rounded-xs accent-[#3f4a5b] shrink-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrill('DIN-7078');
                }}
                className="tabular-nums text-[11px] font-extrabold text-[#3f4a5b] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                title="点击展开全域功能穿透"
              >
                <span>#DIN-7078</span>
                <span className={`material-symbols-outlined text-[13px] text-[#3f4a5b] transition-transform ${expandedDrillId === 'DIN-7078' ? 'rotate-180' : ''}`}>
                  expand_more
                </span>
              </button>
              <span className="px-1 py-0.2 bg-[#F6F6F4] rounded text-[9px] font-bold text-[#71767B] shrink-0">
                堂食 A2
              </span>
              <span className="text-[10.5px] text-[#8A9096] truncate">和牛汉堡·等3件</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-[11.5px] text-[#111827] font-extrabold">¥248.00</span>
              <span className="px-1.5 py-0.5 rounded tabular-nums text-[9px] bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc] flex items-center gap-0.5 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] animate-pulse" />
                KDS制作
              </span>
              <span
                className={`material-symbols-outlined text-[16px] text-[#8a9096] transition-transform duration-200 ${
                  expandedDrawers['7078'] ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'DIN-7078' && (
            <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
              <OrderInlineDrillStrip
                orderId="DIN-7078"
                currentView="timeline-pass"
                onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                showToast={showToast}
                onClose={() => setExpandedDrillId(null)}
              />
            </div>
          )}

          {/* 快捷操作带 */}
          <div className="px-2.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
            <div className="flex items-center gap-1 tabular-nums text-[9px] text-[#8A9096]">
              <span className="material-symbols-outlined text-[11px] text-[#2b593f]">skillet</span>
              <span>工位: 扒炉02# (已耗8m)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  showToast('已向堂食 A2 桌呼叫取餐通知');
                }}
                className="px-2 py-0.5 rounded bg-white border border-[#E2E2DF] hover:border-[#D3D1CB] text-[#5A5854] font-bold text-[9.5px] cursor-pointer"
              >
                呼叫取餐
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast('✓ #DIN-7078 传菜上桌已核销完成！');
                }}
                className="px-2.5 py-0.5 rounded bg-[#3f4a5b] hover:bg-[#005580] text-white font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[11px]">done_all</span>
                <span>传菜上桌</span>
              </button>
            </div>
          </div>

          {/* 展开抽屉 7078 */}
          {expandedDrawers['7078'] && (
            <div className="px-2.5 py-2 bg-[#FAF9F7] border-t border-[#E2E2DF] flex flex-col gap-2 animate-intro-down">
              <div className="flex items-center justify-between tabular-nums text-[9px] text-[#8A9096] pb-1 border-b border-[#E2E2DF]">
                <span>存证哈希: 0x9AF2...77C1</span>
                <span className="text-[#2b593f] font-bold">RTK定位点: TRUCK-DECK-A2</span>
              </div>
              {/* 菜品明细清单 */}
              <div className="flex flex-col gap-1 bg-white p-2 rounded border border-[#E2E2DF]">
                <div className="flex justify-between items-center text-[10.5px]">
                  <span className="text-[#37352F] font-medium">1x 熟成黑毛和牛双层汉堡 (五分熟/黑松露酱)</span>
                  <span className="tabular-nums font-bold text-[#111827]">¥168.00</span>
                </div>
                <div className="flex justify-between items-center text-[10.5px]">
                  <span className="text-[#37352F] font-medium">1x 松露帕玛森现切粗薯条 (香草盐)</span>
                  <span className="tabular-nums font-bold text-[#111827]">¥42.00</span>
                </div>
                <div className="flex justify-between items-center text-[10.5px]">
                  <span className="text-[#37352F] font-medium">1x 冷萃精酿气泡茶 (无糖/少冰)</span>
                  <span className="tabular-nums font-bold text-[#111827]">¥38.00</span>
                </div>
              </div>
              {/* 履约工控时间轴 */}
              <div className="grid grid-cols-4 gap-1 text-center tabular-nums text-[8.5px]">
                <div className="p-1 bg-white border border-[#E2E2DF] rounded text-[#244c35] font-bold">
                  11:34:10<br /><span className="text-[#8a9096] font-normal">扫码入队</span>
                </div>
                <div className="p-1 bg-white border border-[#E2E2DF] rounded text-[#244c35] font-bold">
                  11:34:12<br /><span className="text-[#8a9096] font-normal">KDS分单</span>
                </div>
                <div className="p-1 bg-white border border-[#E2E2DF] rounded text-[#244c35] font-bold">
                  11:36:50<br /><span className="text-[#8a9096] font-normal">扒炉起火</span>
                </div>
                <div className="p-1 bg-[#F6F6F4] rounded text-[#8A9096]">
                  预计 11:45<br />传菜出闸
                </div>
              </div>
              <div className="flex justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => showToast('已保存修改备注')}
                  className="px-2 py-1 bg-white border border-[#E2E2DF] text-[#5A5854] rounded text-[9.5px] font-bold cursor-pointer"
                >
                  修改备注
                </button>
                <button
                  type="button"
                  onClick={() => showToast('已将 #DIN-7078 记录整单报损')}
                  className="px-2 py-1 bg-[#fdf0ef] border border-[#f0c9c6] text-[#881313] rounded text-[9.5px] font-bold cursor-pointer"
                >
                  整单报损
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 行 2: 外卖专送 骑手陈志远 */}
        <div className={`bg-white rounded-[4px] border shadow-2xs overflow-hidden transition-all ${
          drilledOrderId && '98215'.includes(drilledOrderId.replace(/^#/, ''))
            ? 'border-[#3f4a5b] ring-2 ring-[#3f4a5b]/30'
            : 'border-[#d3d1cb]'
        }`}>
          <div
            onClick={() => toggleDrawer('98215')}
            className="px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer select-none hover:bg-[#FCFCFB]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="checkbox"
                checked={selectedIds.includes('98215')}
                onChange={() => toggleSelectOne('98215')}
                onClick={(e) => e.stopPropagation()}
                className="w-3.5 h-3.5 rounded-xs accent-[#3f4a5b] shrink-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrill('98215');
                }}
                className="tabular-nums text-[11px] font-extrabold text-[#3f4a5b] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                title="点击展开全域功能穿透"
              >
                <span>#98215</span>
                <span className={`material-symbols-outlined text-[13px] text-[#3f4a5b] transition-transform ${expandedDrillId === '98215' ? 'rotate-180' : ''}`}>
                  expand_more
                </span>
              </button>
              <span className="px-1 py-0.2 bg-[#F6F6F4] rounded text-[9px] font-bold text-[#71767B] shrink-0">
                美团专送
              </span>
              <span className="text-[10.5px] text-[#8A9096] truncate">骑手陈志远(距车420m)</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-[11.5px] text-[#111827] font-extrabold">¥307.00</span>
              <span className="px-1.5 py-0.5 rounded tabular-nums text-[9px] bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc] flex items-center gap-0.5 font-bold">
                <span className="material-symbols-outlined text-[10px]">device_thermostat</span>63.8℃
              </span>
              <span
                className={`material-symbols-outlined text-[16px] text-[#8a9096] transition-transform duration-200 ${
                  expandedDrawers['98215'] ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === '98215' && (
            <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
              <OrderInlineDrillStrip
                orderId="98215"
                currentView="timeline-pass"
                onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                showToast={showToast}
                onClose={() => setExpandedDrillId(null)}
              />
            </div>
          )}

          {/* 快捷操作带 */}
          <div className="px-2.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
            <div className="flex items-center gap-1 tabular-nums text-[9px] text-[#8A9096]">
              <span className="material-symbols-outlined text-[11px] text-[#3f4a5b]">near_me</span>
              <span>预计到车时间: 11:44:20 (剩余2m)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  showToast('已调出骑手实时 GPS 卫星轨迹');
                }}
                className="px-2 py-0.5 rounded bg-white border border-[#E2E2DF] hover:border-[#D3D1CB] text-[#5A5854] font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[11px]">map</span>
                <span>轨迹</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast('✓ 骑手 #98215 妥投出库核销已完成！');
                }}
                className="px-2.5 py-0.5 rounded bg-[#4338ca] hover:bg-[#3730a3] text-white font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[11px]">check_circle</span>
                <span>妥投出库</span>
              </button>
            </div>
          </div>

          {/* 展开抽屉 98215 */}
          {expandedDrawers['98215'] && (
            <div className="px-2.5 py-2 bg-[#FAF9F7] border-t border-[#E2E2DF] flex flex-col gap-2 animate-intro-down">
              <div className="flex items-center justify-between tabular-nums text-[9px] text-[#8A9096] pb-1 border-b border-[#E2E2DF]">
                <span>保温箱箱号: SMART-BOX #12</span>
                <span className="text-[#2b593f] font-bold">恒温锁扣: 正常闭锁</span>
              </div>
              {/* 实时温度曲线 SVG */}
              <div className="bg-[#041224] p-2 rounded flex flex-col gap-1 text-white border border-[#082846]">
                <div className="flex items-center justify-between tabular-nums text-[8.5px] text-[#00d4ff]">
                  <span>箱体温控曲线 (实时传感器 ID: S-TEMP-88)</span>
                  <span>目标区间: 60℃ - 68℃</span>
                </div>
                <svg className="w-full h-11 text-[#00d4ff]" fill="none" viewBox="0 0 300 48">
                  <path
                    d="M0,38 L40,35 L80,26 L120,24 L160,20 L200,22 L240,18 L280,17 L300,16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2"
                  />
                  <circle className="animate-ping" cx="300" cy="16" fill="#00d4ff" r="3" />
                  <circle cx="300" cy="16" fill="#ffffff" r="2.5" />
                  <line stroke="#747876" strokeDasharray="3,3" strokeWidth="0.75" x1="0" x2="300" y1="12" y2="12" />
                  <text fill="#747876" fontFamily="JetBrains Mono" fontSize="7" x="5" y="10">MAX 68℃</text>
                  <line stroke="#747876" strokeDasharray="3,3" strokeWidth="0.75" x1="0" x2="300" y1="36" y2="36" />
                  <text fill="#747876" fontFamily="JetBrains Mono" fontSize="7" x="5" y="44">MIN 60℃</text>
                </svg>
              </div>
              <div className="flex justify-between items-center text-[#71767B] tabular-nums text-[9.5px]">
                <span>骑手电话: 138-****-9104 (虚拟号)</span>
                <button
                  type="button"
                  onClick={() => showToast('已重推双联打印小票')}
                  className="px-2 py-0.5 bg-white border border-[#E2E2DF] rounded text-[#37352F] font-bold cursor-pointer"
                >
                  重推打印小票
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 行 3: 到车自提 柜位B-04 */}
        <div className={`bg-white rounded-[4px] border shadow-2xs overflow-hidden transition-all ${
          drilledOrderId && 'PK-6688'.includes(drilledOrderId.replace(/^#/, ''))
            ? 'border-[#3f4a5b] ring-2 ring-[#3f4a5b]/30'
            : 'border-[#d3d1cb]'
        }`}>
          <div
            onClick={() => toggleDrawer('6688')}
            className="px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer select-none hover:bg-[#FCFCFB]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="checkbox"
                checked={selectedIds.includes('6688')}
                onChange={() => toggleSelectOne('6688')}
                onClick={(e) => e.stopPropagation()}
                className="w-3.5 h-3.5 rounded-xs accent-[#3f4a5b] shrink-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrill('PK-6688');
                }}
                className="tabular-nums text-[11px] font-extrabold text-[#3f4a5b] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                title="点击展开全域功能穿透"
              >
                <span>#PK-6688</span>
                <span className={`material-symbols-outlined text-[13px] text-[#3f4a5b] transition-transform ${expandedDrillId === 'PK-6688' ? 'rotate-180' : ''}`}>
                  expand_more
                </span>
              </button>
              <span className="px-1 py-0.2 bg-[#F6F6F4] rounded text-[9px] font-bold text-[#71767B] shrink-0">
                柜位 B-04
              </span>
              <span className="text-[10.5px] text-[#8A9096] truncate">恒温仓 65.4℃ · 车号粤B·9810</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-[11.5px] text-[#111827] font-extrabold">¥106.00</span>
              <span className="px-1.5 py-0.5 rounded tabular-nums text-[9px] bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8] flex items-center gap-0.5 font-bold">
                待客提取
              </span>
              <span
                className={`material-symbols-outlined text-[16px] text-[#8a9096] transition-transform duration-200 ${
                  expandedDrawers['6688'] ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'PK-6688' && (
            <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
              <OrderInlineDrillStrip
                orderId="PK-6688"
                currentView="timeline-pass"
                onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                showToast={showToast}
                onClose={() => setExpandedDrillId(null)}
              />
            </div>
          )}

          {/* 快捷操作带 */}
          <div className="px-2.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
            <div className="flex items-center gap-1 tabular-nums text-[9px] text-[#8A9096]">
              <span className="material-symbols-outlined text-[11px] text-[#a85b00]">lock_clock</span>
              <span>取餐码: 8819 (已入柜12m)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playLockerBeep();
                  showToast('🔓 遥控弹柜门 B-04 成功！');
                }}
                className="px-2 py-0.5 rounded bg-[#fdf6e3] hover:bg-[#f7e9c9] border border-[#ecd9a8] text-[#7a4200] font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[11px]">door_open</span>
                <span>远程弹柜</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast('✓ 提货码 8819 自提核销完成！');
                }}
                className="px-2.5 py-0.5 rounded bg-[#3f4a5b] hover:bg-[#005580] text-white font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[11px]">pin</span>
                <span>手输核销</span>
              </button>
            </div>
          </div>

          {/* 展开抽屉 6688 */}
          {expandedDrawers['6688'] && (
            <div className="px-2.5 py-2 bg-[#FAF9F7] border-t border-[#E2E2DF] flex flex-col gap-2 animate-intro-down">
              <div className="bg-white p-2 rounded border border-[#E2E2DF] flex flex-col gap-1 text-[10.5px]">
                <div className="flex justify-between">
                  <span className="text-[#37352F]">2x 墨西哥辣味肉酱热狗卷</span>
                  <span className="tabular-nums font-bold">¥64.00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#37352F]">1x 炙烤金枪鱼塔可拼盘</span>
                  <span className="tabular-nums font-bold">¥42.00</span>
                </div>
              </div>
              <div className="flex items-center justify-between tabular-nums text-[9px] text-[#8A9096]">
                <span>CAN总线电磁锁控状态: 0x01 LOCKED</span>
                <button
                  type="button"
                  onClick={() => showToast('重新发送自提验证短信成功')}
                  className="text-[#3f4a5b] underline cursor-pointer font-bold"
                >
                  重发提取码短信
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 行 4: 调度死锁 (红色高亮报警) */}
        <div className={`bg-white rounded-[4px] border shadow-2xs overflow-hidden transition-all ${
          drilledOrderId && 'IN-1002'.includes(drilledOrderId.replace(/^#/, ''))
            ? 'border-[#3f4a5b] ring-2 ring-[#3f4a5b]/30'
            : 'border-[#e5aba6] ring-1 ring-[#ba1a1a]/15'
        }`}>
          <div
            onClick={() => toggleDrawer('1002')}
            className="px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer select-none bg-[#fdf0ef]/40 hover:bg-[#fdf0ef]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="checkbox"
                checked={selectedIds.includes('1002')}
                onChange={() => toggleSelectOne('1002')}
                onClick={(e) => e.stopPropagation()}
                className="w-3.5 h-3.5 rounded-xs accent-[#a01616] shrink-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrill('IN-1002');
                }}
                className="tabular-nums text-[11px] font-extrabold text-[#881313] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                title="点击展开全域功能穿透"
              >
                <span>#IN-1002</span>
                <span className={`material-symbols-outlined text-[13px] text-[#881313] transition-transform ${expandedDrillId === 'IN-1002' ? 'rotate-180' : ''}`}>
                  expand_more
                </span>
              </button>
              <span className="px-1 py-0.2 bg-[#f7dcda] border border-[#f0c9c6] rounded text-[9px] font-bold text-[#881313] shrink-0">
                调度死锁
              </span>
              <span className="text-[10.5px] text-[#a01616] font-bold truncate">超时未响应 6m42s</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-[11.5px] text-[#881313] font-extrabold">¥158.00</span>
              <span className="px-1.5 py-0.5 rounded tabular-nums text-[9px] bg-[#a01616] text-white font-extrabold">
                BLOCKED
              </span>
              <span
                className={`material-symbols-outlined text-[16px] text-[#8a9096] transition-transform duration-200 ${
                  expandedDrawers['1002'] ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'IN-1002' && (
            <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
              <OrderInlineDrillStrip
                orderId="IN-1002"
                currentView="timeline-pass"
                onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                showToast={showToast}
                onClose={() => setExpandedDrillId(null)}
              />
            </div>
          )}

          {/* 快捷操作带 */}
          <div className="px-2.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 bg-[#fdf0ef]/60 border-t border-[#f7dcda]">
            <div className="flex items-center gap-1 tabular-nums text-[9px] text-[#881313]">
              <span className="material-symbols-outlined text-[11px]">warning</span>
              <span>原因: POS网关与主干CAN通信超时重试耗尽</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  showToast('已直接原路退款 ¥158.00 并解除死锁');
                }}
                className="px-2 py-0.5 rounded bg-white border border-[#f0c9c6] hover:bg-[#fdf0ef] text-[#881313] font-bold text-[9.5px] cursor-pointer"
              >
                撤单并退款
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast('⚡ 人工强制覆盖接单 #IN-1002 成功！');
                }}
                className="px-2.5 py-0.5 rounded bg-[#a01616] hover:bg-[#881313] text-white font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[11px]">bolt</span>
                <span>强制接单</span>
              </button>
            </div>
          </div>

          {/* 展开抽屉 1002 */}
          {expandedDrawers['1002'] && (
            <div className="px-2.5 py-2 bg-[#fdf0ef]/30 border-t border-[#f0c9c6] flex flex-col gap-1.5 animate-intro-down">
              <div className="p-2 rounded bg-white border border-[#f0c9c6] tabular-nums text-[9px] text-[#5A5854] flex flex-col gap-0.5">
                <div className="text-[#881313] font-bold">EXCEPTION DUMP // ERROR CODE: E_DISPATCH_TIMEOUT_05</div>
                <div>堆栈: Kernel.Dispatcher.Allocate() -&gt; Timeout waiting for ACK from UR-TRUCK#04-CAN</div>
                <div>订单建立时间: 11:35:27 | 自动熔断保护中</div>
              </div>
            </div>
          )}
        </div>

        {/* 行 5: 售后退单 漏汤争议审核 */}
        <div className={`bg-white rounded-[4px] border shadow-2xs overflow-hidden transition-all ${
          drilledOrderId && 'RF-5510'.includes(drilledOrderId.replace(/^#/, ''))
            ? 'border-[#3f4a5b] ring-2 ring-[#3f4a5b]/30'
            : 'border-[#d3d1cb]'
        }`}>
          <div
            onClick={() => toggleDrawer('5510')}
            className="px-2.5 py-2 flex items-center justify-between gap-1.5 cursor-pointer select-none hover:bg-[#FCFCFB]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="checkbox"
                checked={selectedIds.includes('5510')}
                onChange={() => toggleSelectOne('5510')}
                onClick={(e) => e.stopPropagation()}
                className="w-3.5 h-3.5 rounded-xs accent-[#3f4a5b] shrink-0 cursor-pointer"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleDrill('RF-5510');
                }}
                className="tabular-nums text-[11px] font-extrabold text-[#3f4a5b] hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
                title="点击展开全域功能穿透"
              >
                <span>#RF-5510</span>
                <span className={`material-symbols-outlined text-[13px] text-[#3f4a5b] transition-transform ${expandedDrillId === 'RF-5510' ? 'rotate-180' : ''}`}>
                  expand_more
                </span>
              </button>
              <span className="px-1 py-0.2 bg-[#F6F6F4] rounded text-[9px] font-bold text-[#71767B] shrink-0">
                售后申请
              </span>
              <span className="text-[10.5px] text-[#8A9096] truncate">客诉封口漏汤 (附照片2张)</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-[11.5px] text-[#111827] font-extrabold">¥92.00</span>
              <span className="px-1.5 py-0.5 rounded tabular-nums text-[9px] bg-[#fdf6e3] text-[#7a4200] border border-[#ecd9a8] font-bold">
                待店长裁决
              </span>
              <span
                className={`material-symbols-outlined text-[16px] text-[#8a9096] transition-transform duration-200 ${
                  expandedDrawers['5510'] ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'RF-5510' && (
            <div className="px-2 py-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
              <OrderInlineDrillStrip
                orderId="RF-5510"
                currentView="timeline-pass"
                onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
                showToast={showToast}
                onClose={() => setExpandedDrillId(null)}
              />
            </div>
          )}

          {/* 快捷操作带 */}
          <div className="px-2.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 bg-[#FAF9F7] border-t border-[#F6F6F4]">
            <div className="flex items-center gap-1 tabular-nums text-[9px] text-[#8A9096]">
              <span className="material-symbols-outlined text-[11px] text-[#a85b00]">image</span>
              <span>证据已哈希验真 · 用户信誉评级: A+</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  showToast('已驳回退款并告知原因 #RF-5510');
                }}
                className="px-2 py-0.5 rounded bg-white border border-[#E2E2DF] hover:border-[#D3D1CB] text-[#5A5854] font-bold text-[9.5px] cursor-pointer"
              >
                驳回并释疑
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCompleteChime();
                  showToast('✓ 快速全额极速退款 ¥92.00 结案完成！');
                }}
                className="px-2.5 py-0.5 rounded bg-[#3f4a5b] hover:bg-[#005580] text-white font-bold text-[9.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span className="material-symbols-outlined text-[11px]">currency_yen</span>
                <span>同意退¥92</span>
              </button>
            </div>
          </div>

          {/* 展开抽屉 5510 */}
          {expandedDrawers['5510'] && (
            <div className="px-2.5 py-2 bg-[#FAF9F7] border-t border-[#E2E2DF] flex flex-col gap-2 animate-intro-down">
              <div className="flex items-center gap-2">
                <img
                  className="w-14 h-14 rounded object-cover border border-[#E2E2DF] shrink-0"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuBEQy6BDtOSM8U9rCq17X-Eqyr4lgdnQ65Jcn_x-JeOFV0VlJJtu0fLgjqOtJ473Wgy-vFuxuLpe-4TeyUeUSo3erl3zS1vt_3vf4Xy4wwpU_CyBDRo1rJjkncck5tOEOsLIUH_8ygu3lgBDQYRsC2aVMnqIq89zO9mFmQHxvG80KtrRlVsXHxrsGGVTQEA8LPKgddxK_bahtktmzozWDL9oK2qyowf3AQ481-kgQcMV21nUN34n9_Z"
                  alt="外卖包装浸染照片"
                />
                <img
                  className="w-14 h-14 rounded object-cover border border-[#E2E2DF] shrink-0"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuBtKtDX1wY9HrUsYUiR6eQW_DUpCM19w3mf_Uom4W_Q_-fz4S5g0udG-G-a6Ppt4YvZ-LgVo4Ko8RO1oiXGAACO6v6NHnqyRs4zWwk6BnB8Pb8h3htvHs5EsPsJwW4OAFTCJtD-iiDANimo8RiKDaoGs2Q7ZZlFmzBHHa_tX7rCehWMIFWzuAL5iu40pHs1l9MdGZwGqf5UeMKbQ2BjcKFWtPAYwrxo0ZjfvhaSdmNFeVNyDLQCpB4h"
                  alt="封口破损特写照片"
                />
                <div className="flex-1 flex flex-col justify-between tabular-nums text-[9px] text-[#71767B] leading-tight">
                  <span>客诉: "汤全洒在牛排盒上了，完全无法食用，要求全额退款及补发优惠券。"</span>
                  <span className="text-[#8a9096] mt-1">封口机编号: UR-SEALER-01</span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#E2E2DF]">
                <button
                  type="button"
                  onClick={() => showToast('已成功补发 ¥20 优惠券补偿')}
                  className="px-2 py-0.5 bg-white border border-[#E2E2DF] rounded font-bold text-[9.5px] text-[#3f4a5b] flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[12px]">credit_card_heart</span>
                  <span>补偿赠券(¥20)</span>
                </button>
                <span className="tabular-nums text-[9px] text-[#8a9096]">风控评分: 低欺诈风险 (0.02)</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. 底部 CAN-BUS 硬件总线日志监视抽屉 (Hardware Bus Console) */}
      <section className="bg-[#041224] rounded-[6px] p-2.5 text-white flex flex-col gap-1.5 shadow-md border border-[#082846]">
        <div
          onClick={() => setIsConsoleOpen(!isConsoleOpen)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[14px] text-[#00d4ff]">terminal</span>
            <span className="tabular-nums text-[10.5px] text-[#00d4ff] font-bold tracking-wider">
              CAN-BUS 500K LIVE FRAME INSPECTOR
            </span>
          </div>
          <div className="flex items-center gap-1 tabular-nums text-[8.5px] text-[#8a9096]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f] animate-pulse" />
            <span>{isConsoleOpen ? '收拢实时日志' : '展开实时日志'}</span>
            <span className={`material-symbols-outlined text-[13px] transition-transform ${isConsoleOpen ? 'rotate-180' : ''}`}>
              expand_less
            </span>
          </div>
        </div>

        {/* 日志滚动窗口 */}
        {isConsoleOpen && (
          <div className="flex flex-col gap-1 tabular-nums text-[8.5px] overflow-y-auto max-h-28 pt-1 border-t border-[#37352F]">
            {isBufferCleared ? (
              <div className="text-[#8A9096] py-1">[BUFFER CLEARED] 监视器侦听中...</div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[#8a9096]">
                  <span className="text-[#00d4ff]">[11:42:08.102]</span>
                  <span className="tabular-nums">ID:0x18FEF100 DLC:8 DATA: 01 4F 3C 00 A2 00 24 80</span>
                  <span className="text-[#2b593f]">ACK_OK</span>
                </div>
                <div className="flex items-center justify-between text-[#D3D1CB]">
                  <span className="text-[#00d4ff]">[11:42:08.784]</span>
                  <span className="tabular-nums">ID:0x18EAFF00 DLC:3 DATA: 5B 04 65</span>
                  <span className="text-[#2b593f]">TEMP_63.8C</span>
                </div>
                <div className="flex items-center justify-between text-[#d4736d] font-bold">
                  <span className="text-[#d4736d]">[11:42:09.014]</span>
                  <span className="tabular-nums">ID:0x18FEE201 DLC:8 DATA: FF EE 05 00 00 00 00 00</span>
                  <span>RETRY_TIMEOUT</span>
                </div>
                <div className="flex items-center justify-between text-[#8a9096]">
                  <span className="text-[#00d4ff]">[11:42:09.120]</span>
                  <span className="tabular-nums">ID:0x18FECA00 DLC:4 DATA: 00 00 00 01</span>
                  <span className="text-[#2b593f]">HEARTBEAT_ACK</span>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-1 tabular-nums text-[8.5px] text-[#8a9096] border-t border-[#37352F]">
          <span>帧计数: 84,209 FRAMES</span>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setIsBufferCleared(!isBufferCleared);
              showToast(isBufferCleared ? '已恢复帧日志流监视' : '已清空实时帧缓冲区');
            }}
            className="text-[#00d4ff] hover:underline cursor-pointer"
          >
            {isBufferCleared ? '恢复日志流' : '清空缓冲区'}
          </button>
        </div>
      </section>
    </div>
  );
};
