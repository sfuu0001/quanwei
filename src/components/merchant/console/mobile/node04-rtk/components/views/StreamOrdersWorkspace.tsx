import React, { useState } from 'react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker } from '../ui/CashRegisterTicker';
import { Order } from '../../types';
import { OrderEmbeddedView } from './OrderEmbeddedWorkspaces';
import { OrderInlineDrillStrip } from '../ui/OrderInlineDrillStrip';

interface StreamOrdersWorkspaceProps {
  orders: Order[];
  onOpenPickupVerify?: () => void;
  onOpenCameraScanner?: () => void;
  showToast: (msg: string) => void;
  drilledOrderId?: string | null;
  onDrillThrough?: (targetView: OrderEmbeddedView, orderId: string) => void;
}

/**
 * 变体A · 极速微胶囊卡片版（全部流水）
 * Screen ID: 8f8c10dedad442dbb1789755224daadf 对应演进
 */
export const StreamOrdersWorkspace: React.FC<StreamOrdersWorkspaceProps> = ({
  orders,
  onOpenPickupVerify,
  onOpenCameraScanner,
  showToast,
  drilledOrderId,
  onDrillThrough,
}) => {
  const [searchQuery, setSearchQuery] = useState(drilledOrderId || '');
  const [isVoiceActive, setIsVoiceActive] = useState(true);
  const [isAutoAccept, setIsAutoAccept] = useState(true);
  const [statusTab, setStatusTab] = useState<'all' | 'pending' | 'kds' | 'pickup' | 'refund' | 'done'>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | 'dine-in' | 'delivery' | 'pickup'>('all');
  const [expandedDrillId, setExpandedDrillId] = useState<string | null>(null);

  const handleToggleDrill = (id: string) => {
    sound.playTick();
    setExpandedDrillId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex flex-col gap-2.5 animate-intro-up pb-6 text-[#1a1c1b]">
      {/* 1. 顶部紧凑调度工具区 (单手触达微胶囊) */}
      <section className="flex flex-col gap-2 bg-white rounded-[6px] border border-[#d1d5db] p-2.5 shadow-2xs">
        {/* 搜索 & 快速输入 */}
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center bg-[#FAF9F7] h-8.5 px-2.5 rounded-[4px] border border-[#cbd5e1] focus-within:border-[#006494] focus-within:bg-white transition-all">
            <span className="material-symbols-outlined text-[#64748b] text-[16px] shrink-0">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="单号 / 渠道 / 手机号尾号..."
              className="w-full bg-transparent border-0 outline-none text-[11.5px] text-[#0f172a] px-1.5 placeholder:text-[#94a3b8]"
            />
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onOpenCameraScanner?.();
              }}
              className="text-[#64748b] hover:text-[#006494] p-0.5 cursor-pointer"
              title="扫码"
            >
              <span className="material-symbols-outlined text-[16px]">qr_code_scanner</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              showToast('已展开高级多维筛选过滤器');
            }}
            className="h-8.5 px-2.5 bg-[#FAF9F7] hover:bg-white text-[#334155] border border-[#cbd5e1] rounded-[4px] flex items-center justify-center cursor-pointer shadow-2xs"
            title="高级检索"
          >
            <span className="material-symbols-outlined text-[16px]">filter_list</span>
          </button>
        </div>

        {/* 聚合统计指标与硬件播报控制胶囊 */}
        <div className="flex items-center justify-between gap-1.5">
          {/* 营收指标微芯片 */}
          <div className="flex items-center gap-1.5 bg-[#FAF9F7] px-2 py-1 rounded-[4px] border border-[#e2e8f0] min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0" />
            <span className="tabular-nums text-[9px] text-[#64748b] uppercase shrink-0">今日流水</span>
            <span className="tabular-nums text-[11px] text-[#0f172a] font-bold truncate">
              <CashRegisterTicker value="7笔 · ¥1,081.00" />
            </span>
          </div>

          {/* 硬件微控开关胶囊 */}
          <div className="flex items-center gap-1 bg-[#FAF9F7] p-0.5 rounded-[4px] border border-[#e2e8f0] shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setIsVoiceActive(!isVoiceActive);
                showToast(isVoiceActive ? '🔇 语音播报已静音' : '📢 语音对讲与播报中');
              }}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold cursor-pointer transition-colors ${
                isVoiceActive
                  ? 'bg-white text-[#059669] shadow-2xs border border-emerald-200'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className="material-symbols-outlined text-[12px] text-[#059669]">
                {isVoiceActive ? 'volume_up' : 'volume_off'}
              </span>
              <span>{isVoiceActive ? '播报中' : '已静音'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setIsAutoAccept(!isAutoAccept);
                showToast(isAutoAccept ? '已切换至人工手动接单' : '✓ 自动接单调度引擎已激活');
              }}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold cursor-pointer transition-colors ${
                isAutoAccept
                  ? 'bg-emerald-50 text-[#047857] border border-emerald-300'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isAutoAccept ? 'bg-[#059669] animate-ping' : 'bg-slate-400'}`} />
              <span>{isAutoAccept ? '自动接单' : '手动确认'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. 硬件扫码核销快捷横幅 (Clean Modern POS HUD Bar) */}
      <section className="bg-white text-slate-800 p-2.5 rounded-[6px] shadow-2xs flex items-center justify-between gap-2 border border-[#d1d5db]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[4px] bg-[#f0f9ff] text-[#006494] border border-[#bae6fd] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[#006494] text-[18px]">barcode_reader</span>
          </div>
          <div className="flex flex-col min-w-0 leading-tight">
            <div className="flex items-center gap-1">
              <span className="tabular-nums text-[8.5px] text-[#006494] uppercase tracking-wider font-bold">SCANNER_BUS</span>
              <span className="w-1 h-1 rounded-full bg-[#059669]" />
              <span className="tabular-nums text-[8.5px] text-slate-500 truncate">HID扫码枪就绪</span>
            </div>
            <span className="font-bold text-[12.5px] text-[#0f172a] truncate">快速提货 · 扫码核销</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playLockerBeep();
              onOpenPickupVerify?.();
            }}
            className="h-7 px-2.5 bg-[#f0f9ff] hover:bg-[#e0f2fe] text-[#006494] border border-[#bae6fd] text-[10.5px] font-bold flex items-center gap-1 rounded-[3px] transition-colors cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[13px]">dialpad</span>
            <span>4位直录</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              onOpenCameraScanner?.();
            }}
            className="w-7 h-7 bg-[#FAF9F7] hover:bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center rounded-[3px] cursor-pointer shadow-2xs"
            title="光学相机扫码"
          >
            <span className="material-symbols-outlined text-[16px]">photo_camera</span>
          </button>
        </div>
      </section>

      {/* 3. 状态分栏 (横向滚动 6 Tab) */}
      <section className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
        {[
          { key: 'all' as const, label: '全部订单', count: 7, badgeColor: 'bg-white/20 text-white' },
          { key: 'pending' as const, label: '待接单确认', count: 0, badgeColor: 'bg-slate-200 text-slate-600' },
          { key: 'kds' as const, label: '制作中 KDS', count: 4, badgeColor: 'bg-amber-100 text-amber-800' },
          { key: 'pickup' as const, label: '待取/专送', count: 2, badgeColor: 'bg-sky-100 text-[#006494]' },
          { key: 'refund' as const, label: '退单审核', count: 1, badgeColor: 'bg-red-100 text-red-700' },
          { key: 'done' as const, label: '已完成', count: 1, badgeColor: 'bg-slate-100 text-slate-600' },
        ].map((tab) => {
          const isActive = statusTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                sound.playTick();
                setStatusTab(tab.key);
              }}
              className={`shrink-0 px-2.5 py-1 rounded-[4px] font-bold text-[10.5px] flex items-center gap-1 cursor-pointer transition-all ${
                isActive
                  ? 'bg-[#006494] text-white border border-[#006494] shadow-2xs'
                  : 'bg-white text-slate-600 border border-[#e2e8f0] hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`tabular-nums text-[9px] px-1 py-0.2 rounded ${tab.badgeColor}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </section>

      {/* 4. 渠道筛选微标签 (4 渠道) */}
      <section className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="tabular-nums text-[9px] text-slate-500 uppercase font-bold shrink-0">通道:</span>
        {[
          { key: 'all' as const, label: '全渠道总控 [7]' },
          { key: 'dine-in' as const, label: '堂食外摆 [2]' },
          { key: 'delivery' as const, label: '外卖专送 [3]' },
          { key: 'pickup' as const, label: '到车自提 [2]' },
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
              className={`px-2 py-0.5 rounded-[3px] text-[10px] font-bold shrink-0 cursor-pointer transition-all border ${
                isActive
                  ? 'bg-[#006494] text-white border-[#006494] shadow-2xs'
                  : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
              }`}
            >
              {ch.label}
            </button>
          );
        })}
      </section>

      {/* 5. 工单卡片列表 (单手可折叠抽屉卡片) */}
      <div className="flex flex-col gap-2">
        {/* 卡片 1: 堂食外摆 #UR-DIN-7078 */}
        <article
          className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
            drilledOrderId && 'UR-DIN-7078'.includes(drilledOrderId)
              ? 'border-[#006494] ring-2 ring-[#006494]/30'
              : 'border-[#d1d5db]'
          }`}
        >
          {/* 头部：元数据与桌号 */}
          <div className="flex items-start justify-between gap-1">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="bg-sky-50 text-[#006494] border border-sky-200 px-1.5 py-0.2 rounded tabular-nums text-[9px] font-bold">
                  堂食外摆
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleDrill('UR-DIN-7078')}
                  className="tabular-nums text-[11.5px] text-[#006494] font-extrabold hover:underline flex items-center gap-0.5 cursor-pointer"
                  title="点击展开全域功能穿透"
                >
                  <span>#UR-DIN-7078</span>
                  <span
                    className={`material-symbols-outlined text-[13px] text-[#006494] transition-transform ${
                      expandedDrillId === 'UR-DIN-7078' ? 'rotate-180' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>
                <span className="tabular-nums text-[9.5px] text-slate-400">11:32</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-bold text-[13px] text-[#0f172a]">露台 A2 桌 · 4人位</span>
                <span className="bg-emerald-50 text-[#047857] border border-emerald-200 text-[9px] px-1 rounded flex items-center gap-0.5 font-bold">
                  <span className="w-1 h-1 rounded-full bg-emerald-500" />
                  传菜就餐中
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="tabular-nums text-[14px] font-extrabold text-[#0f172a]">¥286.00</span>
              <div className="text-[9px] text-emerald-700 font-bold">已微信付清</div>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'UR-DIN-7078' && (
            <OrderInlineDrillStrip
              orderId="UR-DIN-7078"
              currentView="stream-orders"
              onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
              showToast={showToast}
              onClose={() => setExpandedDrillId(null)}
            />
          )}

          {/* 菜品展示区 (带微插图) */}
          <div className="bg-[#FAF9F7] p-2 rounded-[4px] border border-[#e2e8f0] flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-700">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  className="w-8 h-8 rounded object-cover shrink-0 border border-slate-200"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuDbaF_HM8ffzbqx8vgnDepTLZnvZPSrRIzJ8fvbXdbYTorxGORtkY1KzUi8n0V1JFChj1RmSlanbVFnitFZzAn7KuArVdXaEHyCvkHhPwbbUTG8WvfmPTxULtoMqjhGn3b5YFslYOt8IDSebxMu-bwMG9RV9s8MF8rlDXH4INTVvbFEigBsL-e-SYG-AGJRjA3iX7RW-VSNMHnxxdcXiDduqJPFGFk04Gk1KwnC-p-9BwqnhCITvvQF"
                  alt="和牛汉堡"
                />
                <span className="truncate font-medium">熟成和牛小汉堡 (双份脆洋葱)</span>
              </div>
              <span className="tabular-nums text-[11px] font-bold shrink-0">×2</span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-700">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  className="w-8 h-8 rounded object-cover shrink-0 border border-slate-200"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuB8ak6HSppO_sYN3YX9iJgdd47ci26g7oXJ4f8jOQzsnNdQIksSajo4HzigfzbYuKWvMpykDOByjIECypXIkbAsJObC5ZBJ3rKD-QwWV_vgRCsELbmMXicfJjCeT84BQSGD2eQhiQpGQV0-00fbmjY1heXEJq8RbQm6Lzd-a1rIlS_0lsLRcZz0UPzMVqhzN66gljgMq9oa1eq8R4S05OYCkrvH75zZ18sXWThiElKE6QntStJiK2sF"
                  alt="牛肋排"
                />
                <span className="truncate font-medium">低温慢烤黑蒜牛肋排 [全熟分切]</span>
              </div>
              <span className="tabular-nums text-[11px] font-bold shrink-0">×1</span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-700">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center shrink-0 border border-slate-200 text-slate-500">
                  <span className="material-symbols-outlined text-[16px]">local_cafe</span>
                </span>
                <span className="truncate font-medium">埃塞俄比亚日晒冷萃冰咖</span>
              </div>
              <span className="tabular-nums text-[11px] font-bold shrink-0">×2</span>
            </div>
          </div>

          {/* 操作胶囊条 */}
          <div className="flex items-center justify-end gap-1.5 pt-0.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已录入作废补偿备忘');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold rounded-[3px] cursor-pointer"
            >
              作废补偿
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已呼出转台/换桌调度对话框');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">sync_alt</span>
              <span>换桌/并桌</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ 露台 A2 桌已完成传菜上桌结清！');
              }}
              className="h-6.5 px-2.5 bg-[#006494] hover:bg-[#005580] text-white text-[10.5px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[13px]">done_all</span>
              <span>传菜上桌</span>
            </button>
          </div>
        </article>

        {/* 卡片 2: 外卖专送 #UR-98215 */}
        <article
          className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
            drilledOrderId && 'UR-98215'.includes(drilledOrderId)
              ? 'border-[#006494] ring-2 ring-[#006494]/30'
              : 'border-[#d1d5db]'
          }`}
        >
          <div className="flex items-start justify-between gap-1">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.2 rounded tabular-nums text-[9px] font-bold">
                  美团专送
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleDrill('UR-98215')}
                  className="tabular-nums text-[11.5px] text-[#006494] font-extrabold hover:underline flex items-center gap-0.5 cursor-pointer"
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
                <span className="bg-slate-100 text-slate-600 text-[9px] px-1 rounded font-bold">打包袋×2</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-bold text-[13px] text-[#0f172a]">CBD智能温控外运箱</span>
                <span className="tabular-nums text-[9.5px] text-[#059669] font-bold bg-emerald-50 border border-emerald-200 px-1 rounded">
                  63.8℃ 恒温中
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="tabular-nums text-[14px] font-extrabold text-[#0f172a]">¥198.50</span>
              <div className="text-[9px] text-slate-500">含配送费 ¥8</div>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'UR-98215' && (
            <OrderInlineDrillStrip
              orderId="UR-98215"
              currentView="stream-orders"
              onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
              showToast={showToast}
              onClose={() => setExpandedDrillId(null)}
            />
          )}

          {/* 骑手实时遥测 */}
          <div className="bg-[#FAF9F7] p-2 rounded-[4px] border border-[#e2e8f0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#eef2ff] text-[#4338ca] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]">two_wheeler</span>
              </div>
              <div className="flex flex-col min-w-0 leading-tight">
                <div className="flex items-center gap-1">
                  <span className="text-[11.5px] text-[#0f172a] font-bold truncate">骑手 陈志远</span>
                  <span className="material-symbols-outlined text-[13px] text-emerald-600">verified</span>
                </div>
                <span className="tabular-nums text-[9.5px] text-slate-500 truncate">距此 420m · 预计 3min 到达</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('正在呼叫骑手 陈志远 (138-****-9104)...');
              }}
              className="h-6 px-2 bg-white border border-slate-200 hover:border-[#006494] text-[#006494] text-[10px] font-bold rounded-[3px] flex items-center gap-0.5 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[12px]">call</span>
              <span>呼叫</span>
            </button>
          </div>

          <div className="text-[10.5px] text-slate-600 truncate px-0.5">
            炙烤极佳安格斯肉排饭、黑松露温泉蛋、牛蒡清鸡汤 (密封锁鲜条已复核)
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-0.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已申请就近外卖专送转派');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold rounded-[3px] cursor-pointer"
            >
              就近转派
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ 骑手 [陈志远] 已完成妥投移交！');
              }}
              className="h-6.5 px-2.5 bg-[#4338ca] hover:bg-[#3730a3] text-white text-[10.5px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[13px]">local_shipping</span>
              <span>妥投移交完成</span>
            </button>
          </div>
        </article>

        {/* 卡片 3: 到车自提 #UR-PK-6688 */}
        <article
          className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
            drilledOrderId && 'UR-PK-6688'.includes(drilledOrderId)
              ? 'border-[#006494] ring-2 ring-[#006494]/30'
              : 'border-[#d1d5db]'
          }`}
        >
          <div className="flex items-start justify-between gap-1">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded tabular-nums text-[9px] font-bold">
                  到车自提
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleDrill('UR-PK-6688')}
                  className="tabular-nums text-[11.5px] text-[#006494] font-extrabold hover:underline flex items-center gap-0.5 cursor-pointer"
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
                <span className="text-[9.5px] text-amber-700 font-bold">等待取餐</span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="font-bold text-[13px] text-[#0f172a]">特斯拉 Model Y (京A·D9828)</span>
                <span className="material-symbols-outlined text-[14px] text-slate-400">ev_station</span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="tabular-nums text-[14px] font-extrabold text-[#0f172a]">¥138.00</span>
              <div className="text-[9px] text-emerald-700 font-bold">免下车专道</div>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'UR-PK-6688' && (
            <OrderInlineDrillStrip
              orderId="UR-PK-6688"
              currentView="stream-orders"
              onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
              showToast={showToast}
              onClose={() => setExpandedDrillId(null)}
            />
          )}

          {/* 恒温柜遥测卡 */}
          <div className="bg-[#041224] text-white p-2 rounded-[4px] flex items-center justify-between gap-2 border border-[#082846]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-[#082846] flex items-center justify-center text-[#00d4ff]">
                <span className="material-symbols-outlined text-[16px]">lock_clock</span>
              </div>
              <div className="flex flex-col leading-tight">
                <span className="tabular-nums text-[8px] text-[#00d4ff]">HARDWARE_LOCKER</span>
                <span className="font-bold text-[12px] text-white">02号恒温柜 · B-04 格</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right leading-tight">
                <div className="tabular-nums text-[8.5px] text-slate-400">仓温遥测</div>
                <div className="tabular-nums text-[11.5px] text-emerald-400 font-bold">65.4℃</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playLockerBeep();
                  showToast('🔓 02号恒温柜 B-04 格已远程弹开，餐品就绪取件！');
                }}
                className="h-6 px-2 bg-[#082846] hover:bg-[#00d4ff] hover:text-black text-[#00d4ff] font-bold text-[10px] rounded-[3px] border border-[#00d4ff]/40 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[12px]">eject</span>
                <span>弹柜核销</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span className="tabular-nums text-[10px] text-slate-500">提货密码: 8204 (已推送至车载屏)</span>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('短信验证码已再次推送至车主手机 138****6621');
              }}
              className="h-6 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-[3px] flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[11px]">sms</span>
              <span>重发短信密码</span>
            </button>
          </div>
        </article>

        {/* 卡片 4: 退单申诉 #UR-RF-5510 */}
        <article
          className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2 transition-all ${
            drilledOrderId && 'UR-RF-5510'.includes(drilledOrderId)
              ? 'border-[#006494] ring-2 ring-[#006494]/30'
              : 'border-rose-200 ring-1 ring-rose-500/10'
          }`}
        >
          <div className="flex items-start justify-between gap-1">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="bg-rose-50 text-[#be123c] border border-rose-200 px-1.5 py-0.2 rounded tabular-nums text-[9px] font-bold">
                  退单申诉
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleDrill('UR-RF-5510')}
                  className="tabular-nums text-[11.5px] text-[#be123c] font-extrabold hover:underline flex items-center gap-0.5 cursor-pointer"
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
                <span className="text-[9.5px] text-rose-600 font-bold">紧急待审</span>
              </div>
              <span className="font-bold text-[12.5px] text-[#0f172a] mt-0.5">
                申请退款: 封口漏汤/餐损
              </span>
            </div>
            <div className="text-right shrink-0">
              <span className="tabular-nums text-[14px] font-extrabold text-rose-600">¥38.00</span>
              <div className="text-[9px] text-slate-500">申请退全款</div>
            </div>
          </div>

          {/* 行内原生功能穿透条 (Zero Floating) */}
          {expandedDrillId === 'UR-RF-5510' && (
            <OrderInlineDrillStrip
              orderId="UR-RF-5510"
              currentView="stream-orders"
              onDrillThrough={(targetView, id) => onDrillThrough?.(targetView, id)}
              showToast={showToast}
              onClose={() => setExpandedDrillId(null)}
            />
          )}

          {/* 智能判定辅助条 */}
          <div className="bg-[#FAF9F7] p-2 rounded-[4px] border border-[#e2e8f0] flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1 text-slate-600 min-w-0">
              <span className="material-symbols-outlined text-amber-600 text-[14px]">psychology</span>
              <span className="truncate">出餐封口流水影像已比对: 责任偏向外送颠簸</span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已调取封口抓拍监控记录哈希对比图');
              }}
              className="text-[#006494] text-[10px] font-bold shrink-0 underline cursor-pointer"
            >
              查看影像
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-0.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                showToast('已驳回申诉并上传封口完好证据链');
              }}
              className="h-6.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px]">cancel</span>
              <span>驳回附证据</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playCompleteChime();
                showToast('✓ 已原路极速退款 ¥38.00 并向顾客发放补偿代金券');
              }}
              className="h-6.5 px-2.5 bg-[#be123c] hover:bg-[#9f1239] text-white text-[10.5px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[13px]">check_circle</span>
              <span>同意原路退款 ¥38</span>
            </button>
          </div>
        </article>
      </div>

      {/* 6. 底部微控快捷挂载区: 广播叫号与一键呼叫控制台 */}
      <aside className="bg-white rounded-[6px] border border-[#cbd5e1] p-2 shadow-sm flex items-center justify-between gap-2 mt-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-7 h-7 rounded-[4px] bg-[#006494] text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[16px]">campaign</span>
          </div>
          <div className="flex flex-col min-w-0 leading-tight">
            <span className="tabular-nums text-[8.5px] text-slate-500 uppercase font-bold">BROADCAST_HUB</span>
            <span className="text-[11.5px] text-[#0f172a] font-extrabold truncate">下一位: A-18 (露台外摆)</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playTick();
              showToast('已跳号至下一位待取宾客');
            }}
            className="h-7 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold rounded-[3px] cursor-pointer"
          >
            跳号
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playCompleteChime();
              showToast('📢 现场扬声器广播: 请 A-18 号顾客至前台出餐口取餐！');
            }}
            className="h-7 px-2.5 bg-[#006494] hover:bg-[#005580] text-white text-[10.5px] font-bold rounded-[3px] flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            <span className="material-symbols-outlined text-[14px]">volume_up</span>
            <span>广播叫号</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
