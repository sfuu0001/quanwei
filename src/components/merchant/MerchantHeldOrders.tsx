// 2026-11-18 UI: 视觉对齐「菜品沽清」母版（结构复制 + 类名照抄，未 import menu-console/ 下组件；仅样式与新增筛选/视图，原有 4 个回调与 props 签名未改）
import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Clock,
  Send,
  Package,
  Trash2,
  Receipt,
  AlertTriangle,
  ArrowRight,
  Search,
  X,
  LayoutGrid,
  Rows3,
  ChevronLeft,
  ChevronRight,
  Inbox,
  ShieldCheck,
} from 'lucide-react';
import { HeldOrder } from '../../types';
import { DynamicEmergencyStrobe } from '../common/DynamicIcons';

interface MerchantHeldOrdersProps {
  heldOrders: HeldOrder[];
  onResumeCheckout: (heldOrder: HeldOrder) => void;
  onSendReminder: (orderId: string) => void;
  onConvertToTakeaway: (orderId: string) => void;
  onVoidOrder: (orderId: string) => void;
  showToast: (msg: string) => void;
}

type HeldStatusKey = 'all' | 'followup' | 'overdue';
type HeldViewMode = 'table' | 'card';

/* ---- 母版 MetricShell 单卡骨架（ConsoleMetricsDeck.tsx）---- */
const MetricShell: React.FC<{
  eyebrow: string;
  title: string;
  eyebrowClass: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}> = ({ eyebrow, title, eyebrowClass, badge, children }) => (
  <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
    <div className="flex items-start justify-between gap-space-sm">
      <div className="flex flex-col min-w-0">
        <span className={`font-label-micro uppercase tracking-wider font-bold ${eyebrowClass}`}>{eyebrow}</span>
        <span className="font-headline-sm text-text-prominent font-bold mt-0.5">{title}</span>
      </div>
      {badge}
    </div>
    {children}
  </div>
);

const MetricFootnote: React.FC<{ left: string; right: string }> = ({ left, right }) => (
  <div className="flex justify-between font-label-micro text-text-muted mt-space-xs">
    <span className="uppercase tracking-wider">{left}</span>
    <span className="font-code-sm">{right}</span>
  </div>
);

export const MerchantHeldOrders: React.FC<MerchantHeldOrdersProps> = ({
  heldOrders,
  onResumeCheckout,
  onSendReminder,
  onConvertToTakeaway,
  onVoidOrder,
  showToast
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HeldStatusKey>('all');
  const [viewMode, setViewMode] = useState<HeldViewMode>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalHeldAmount = heldOrders.reduce((sum, h) => sum + h.totalAmount, 0);
  const highRiskCount = heldOrders.filter((h) => h.isHighRisk).length;
  const overdueCount = heldOrders.filter((h) => h.heldMinutes > 30).length;
  const remindedCount = heldOrders.filter((h) => !!h.lastReminderAt).length;
  const highRiskAmount = heldOrders
    .filter((h) => h.isHighRisk)
    .reduce((sum, h) => sum + h.totalAmount, 0);
  const avgHeldMinutes = heldOrders.length
    ? Math.round(heldOrders.reduce((sum, h) => sum + h.heldMinutes, 0) / heldOrders.length)
    : 0;
  const maxHeldMinutes = heldOrders.reduce((m, h) => Math.max(m, h.heldMinutes), 0);
  const highRiskRatio = heldOrders.length ? Math.round((highRiskCount / heldOrders.length) * 100) : 0;
  const overdueRatio = heldOrders.length ? Math.round((overdueCount / heldOrders.length) * 100) : 0;

  // 搜索按 订单号 / 桌号 / 桌位名 / 开台值班（HeldOrder 无 customerName 字段，以 tableName + serverName 承担「顾客侧识别」）
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return heldOrders.filter((order) => {
      if (statusFilter === 'followup' && !order.isHighRisk) return false;
      if (statusFilter === 'overdue' && order.heldMinutes <= 30) return false;
      if (!q) return true;
      const haystack = [order.orderNo, order.tableCode, order.tableName, order.serverName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [heldOrders, searchQuery, statusFilter]);

  const totalFiltered = filteredOrders.length;
  const safeTotalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(currentPage, safeTotalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageEnd = pageStart + pageSize;
  const pagedOrders = filteredOrders.slice(pageStart, pageEnd);
  const startItem = totalFiltered === 0 ? 0 : pageStart + 1;
  const endItem = Math.min(pageEnd, totalFiltered);

  const statusTabs: { key: HeldStatusKey; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: heldOrders.length },
    { key: 'followup', label: '待跟进', count: highRiskCount },
    { key: 'overdue', label: '超时', count: overdueCount },
  ];

  const handleStatusChange = (key: HeldStatusKey) => {
    setStatusFilter(key);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setCurrentPage(1);
  };

  // 页码窗口：<=7 全量展开，否则 1 … 当前±1 … 末页（照抄 MerchantMenuPagination）
  const pageNumbers = useMemo<number[]>(() => {
    if (safeTotalPages <= 7) return Array.from({ length: safeTotalPages }, (_, i) => i + 1);
    const anchor = Math.min(Math.max(safePage, 2), safeTotalPages - 1);
    const window = [anchor - 1, anchor, anchor + 1].filter((n) => n > 1 && n < safeTotalPages);
    return [1, ...window, safeTotalPages];
  }, [safePage, safeTotalPages]);

  // 母版动作按钮（对齐 ConsoleBatchRibbon / MaterialView 的方正按钮体系）：
  // 主动作 = 暗色实底 + 白字；次动作 = 卡片白底 + 边框；危险动作 = 白底 + 红字描边。
  // 之前 compact=false 时只给了 py-1.5 没有 px，卡片视图里文字会被压没（截图已暴露）。
  const actBtn = (extra: string) =>
    `h-8 px-2.5 rounded-console text-label-micro font-bold uppercase tracking-wider border flex items-center justify-center gap-1 cursor-pointer transition-colors ${extra}`;

  const navButton =
    'px-2 py-1 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg uppercase transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  const renderActions = (order: HeldOrder, compact: boolean) => (
    <>
      <button
        type="button"
        onClick={() => {
          onResumeCheckout(order);
          showToast(`已恢复工单 ${order.orderNo} 结算通道！`);
        }}
        className={actBtn(
          `bg-dark-container hover:bg-dark-container-hover text-white border-transparent ${compact ? '' : 'w-full'}`
        )}
      >
        <Receipt className="w-3 h-3" />
        <span>恢复收银</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onSendReminder(order.id);
          showToast(`已向顾客手机发送催付账单通知！`);
        }}
        className={actBtn(
          `bg-card-bg hover:bg-signal-amber-surface text-signal-amber-strong border-status-terracotta-border ${compact ? '' : 'w-full'}`
        )}
      >
        <Send className="w-3 h-3" />
        <span>短信催付</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onConvertToTakeaway(order.id);
          showToast(`已将挂单转为外带保温打包！`);
        }}
        className={actBtn(
          `bg-card-bg hover:bg-page-bg text-text-prominent border-border-main ${compact ? '' : 'w-full'}`
        )}
      >
        <Package className="w-3 h-3" />
        <span>转外带打包</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onVoidOrder(order.id);
          showToast(`已作废挂单并冲正库存！`);
        }}
        className={actBtn(
          `bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border-signal-critical-border ${compact ? '' : 'w-full'}`
        )}
      >
        <Trash2 className="w-3 h-3" />
        <span>作废冲正</span>
      </button>
    </>
  );

  const renderStatusTag = (order: HeldOrder) =>
    order.isHighRisk ? (
      <span className="text-label-micro font-bold px-1.5 py-0.5 rounded-console inline-flex items-center gap-1 bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border">
        <Clock className="w-3 h-3" />
        <span>{order.isHighRisk ? `高危超时 ${order.heldMinutes}m` : `挂单 ${order.heldMinutes}m`}</span>
      </span>
    ) : (
      <span className="text-label-micro font-bold px-1.5 py-0.5 rounded-console inline-flex items-center gap-1 bg-signal-amber-bg text-signal-amber-strong border border-status-terracotta-border">
        <Clock className="w-3 h-3" />
        <span>{order.isHighRisk ? `高危超时 ${order.heldMinutes}m` : `挂单 ${order.heldMinutes}m`}</span>
      </span>
    );

  return (
    <div className="bg-page-bg rounded-console p-space-md space-y-space-md text-label-sm text-text-prominent">
      {/* ===== ① TopDeck（同构 ConsoleTopDeck，不 import）===== */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-wrap items-start justify-between gap-space-sm">
          <div className="flex items-start gap-space-sm min-w-0">
            <div className="w-9 h-9 rounded-console bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold flex items-center gap-2 flex-wrap">
                未结算账单与逃单风控中心
                {highRiskCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-space-md py-0.5 rounded-console border border-signal-critical-border bg-signal-critical-surface text-signal-critical-text font-label-micro uppercase tracking-wider">
                    <DynamicEmergencyStrobe size={10} active={true} />
                    {highRiskCount} 单高危超时
                  </span>
                )}
              </h1>
              <p className="font-label-sm text-text-muted mt-1">
                监控超过 30 分钟未结算账单，45 分钟自动锁桌防逃单
              </p>
              {/* 母版 TopDeck 徽标组：实时态 + 版本 + 系统引用（此前只有高危徽标，缺这三项） */}
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                  <span className="w-2 h-2 rounded-full bg-signal-live animate-pulse" />
                  <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
                </span>
                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                  v4.8.2-PROD
                </span>
                <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                  SYS_REF: SZ04-HELD-RISK
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-space-sm">
            <div className="text-right bg-page-bg border border-border-main rounded-console px-space-md py-1.5">
              <span className="font-label-micro text-text-muted uppercase tracking-wider block">挂账资金池风险总额</span>
              <span className="font-headline-sm text-text-prominent font-bold font-code-sm">
                ¥{totalHeldAmount.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ===== ② MetricsDeck（三卡独立，同构 ConsoleMetricsDeck 单卡骨架）===== */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-md">
        <MetricShell
          eyebrow="HELD BILLS"
          title="挂账笔数"
          eyebrowClass="text-slate-blue"
          badge={
            <span className="w-2 h-2 rounded-console-pill bg-slate-blue shrink-0 mt-1" />
          }
        >
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg text-[32px] leading-none text-text-prominent font-bold">
              {heldOrders.length}
            </span>
            <span className="font-label-md text-text-muted">笔</span>
          </div>
          <div className="grid grid-cols-2 gap-space-sm">
            <div className="bg-page-bg border border-border-main rounded-console px-space-sm py-1">
              <span className="font-label-micro text-text-muted uppercase tracking-wider block">AVG HOLD</span>
              <span className="font-code-sm font-bold text-text-prominent">{avgHeldMinutes} Min</span>
            </div>
            <div className="bg-page-bg border border-border-main rounded-console px-space-sm py-1">
              <span className="font-label-micro text-text-muted uppercase tracking-wider block">MAX HOLD</span>
              <span className="font-code-sm font-bold text-text-prominent">{maxHeldMinutes} Min</span>
            </div>
          </div>
          <MetricFootnote left="已催付" right={`${remindedCount} / ${heldOrders.length}`} />
        </MetricShell>

        <MetricShell
          eyebrow="EXPOSURE"
          title="挂账总额"
          eyebrowClass="text-status-olive"
          badge={
            <span className="font-label-micro px-space-sm py-0.5 rounded-console border border-status-olive-border bg-status-olive-bg text-status-olive uppercase tracking-wider">
              CNY
            </span>
          }
        >
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg text-[32px] leading-none text-text-prominent font-bold font-code-sm">
              ¥{totalHeldAmount.toFixed(2)}
            </span>
          </div>
          <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console flex">
            <div
              className={`h-full ${highRiskAmount > 0 ? 'bg-signal-critical' : 'bg-signal-live'}`}
              style={{ width: `${totalHeldAmount > 0 ? Math.min(100, (highRiskAmount / totalHeldAmount) * 100) : 0}%` }}
            />
            <div className="h-full bg-signal-amber flex-1" />
          </div>
          <MetricFootnote left="高危金额占比" right={`${highRiskAmount > 0 ? Math.round((highRiskAmount / (totalHeldAmount || 1)) * 100) : 0}%`} />
        </MetricShell>

        <MetricShell
          eyebrow="RISK WATCH"
          title="待跟进 / 超时笔数"
          eyebrowClass={overdueCount > 0 ? 'text-signal-critical-text' : 'text-status-olive'}
          badge={
            <span
              className={`font-label-micro px-space-sm py-0.5 rounded-console border uppercase tracking-wider ${
                overdueCount > 0
                  ? 'border-signal-critical-border bg-signal-critical-surface text-signal-critical-text'
                  : 'border-status-olive-border bg-status-olive-bg text-status-olive'
              }`}
            >
              {overdueCount > 0 ? 'ACTION REQ' : 'CLEAR'}
            </span>
          }
        >
          <div className="my-space-md flex items-baseline gap-2">
            <span
              className={`font-headline-lg text-[32px] leading-none font-bold ${
                overdueCount > 0 ? 'text-signal-critical-text' : 'text-text-prominent'
              }`}
            >
              {highRiskCount + overdueCount}
            </span>
            <span className="font-label-md text-text-muted">
              待跟进 {highRiskCount} · 超时 {overdueCount}
            </span>
          </div>
          <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
            <div
              className={`h-full ${overdueCount > 0 ? 'bg-signal-critical' : 'bg-signal-live'}`}
              style={{ width: `${heldOrders.length ? Math.min(100, ((highRiskCount + overdueCount) / heldOrders.length) * 100) : 0}%` }}
            />
          </div>
          <MetricFootnote left={`高危率 ${highRiskRatio}%`} right={`超时率 ${overdueRatio}%`} />
        </MetricShell>
      </section>

      {/* ===== ③ FilterDeck（同构 ConsoleFilterDeck：56px 浮标搜索 + 段选）===== */}
      <section className="bg-card-bg rounded-console p-space-md border border-border-main space-y-space-md">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-space-md">
          <label className="flex-1 w-full h-14 flex items-center gap-space-sm bg-card-bg px-space-md rounded-console border border-border-main hover:border-slate-blue-border transition-colors cursor-text">
            <span className="font-label-micro text-text-muted uppercase tracking-wider whitespace-nowrap">
              搜索 / 单号 · 桌号 · 桌位 · 值班
            </span>
            <Search className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.8} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="HOLD-901 / A1 / 王..."
              className="flex-1 min-w-0 bg-transparent outline-none font-label-md text-text-prominent placeholder:text-text-light-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="px-space-sm py-0.5 rounded-console border border-border-main bg-page-bg text-text-muted font-label-micro uppercase hover:bg-slate-blue-bg hover:text-slate-blue transition-colors cursor-pointer shrink-0"
              >
                CLEAR
              </button>
            )}
          </label>

          <div className="flex items-center gap-space-xs overflow-x-auto console-scroll-none">
            {statusTabs.map((tab) => {
              const isSelected = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleStatusChange(tab.key)}
                  className={`px-space-md py-1.5 rounded-console font-label-sm tracking-tight whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-dark-container text-white font-bold'
                      : 'bg-card-bg border border-border-main hover:bg-slate-blue-bg hover:border-slate-blue-border text-slate-blue font-medium'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1.5 font-code-sm ${isSelected ? 'text-white/70' : 'text-text-muted'}`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-sm pt-space-sm border-t border-border-main">
          <span className="font-label-micro text-text-muted uppercase tracking-wider">
            命中 {totalFiltered} / {heldOrders.length} 笔挂账
            {statusFilter !== 'all' && ` · 筛选 ${statusTabs.find((t) => t.key === statusFilter)?.label}`}
          </span>
          <div className="flex items-center gap-1 bg-page-bg border border-border-main p-space-xs rounded-console">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2 py-1 rounded-console font-label-micro uppercase flex items-center gap-1 transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-dark-container text-white font-bold'
                  : 'bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg'
              }`}
            >
              <Rows3 className="w-3 h-3" />
              表格
            </button>
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`px-2 py-1 rounded-console font-label-micro uppercase flex items-center gap-1 transition-colors cursor-pointer ${
                viewMode === 'card'
                  ? 'bg-dark-container text-white font-bold'
                  : 'bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              卡片
            </button>
          </div>
        </div>
      </section>

      {/* ===== ④ 数据区（表格 / 卡片双视图，默认表格）===== */}
      <section className="bg-card-bg border border-border-main rounded-console overflow-hidden">
        {heldOrders.length === 0 ? (
          <div className="p-space-xl text-center flex flex-col items-center gap-space-sm">
            <div className="w-10 h-10 rounded-console border border-border-main bg-page-bg flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-status-olive" strokeWidth={1.6} />
            </div>
            <h3 className="font-headline-sm text-text-prominent font-semibold">当前无挂账风险单</h3>
            <p className="font-label-sm text-text-muted">所有堂食桌位与账单均已按时清算收银</p>
            <button
              type="button"
              onClick={() => showToast('当前无挂账账单，无需处理')}
              className="mt-1 px-space-md py-1.5 bg-dark-container text-white rounded-console font-label-micro uppercase font-medium hover:bg-dark-container-hover transition-colors cursor-pointer"
            >
              查看收银结算记录
            </button>
          </div>
        ) : totalFiltered === 0 ? (
          <div className="p-space-xl text-center flex flex-col items-center gap-space-sm">
            <div className="w-10 h-10 rounded-console border border-border-main bg-page-bg flex items-center justify-center">
              <Inbox className="w-5 h-5 text-text-muted" strokeWidth={1.6} />
            </div>
            <h3 className="font-headline-sm text-text-prominent font-semibold">没有匹配的挂账单</h3>
            <p className="font-label-sm text-text-muted">
              当前搜索「{searchQuery || '—'}」与状态筛选下无结果，可清空条件重新查看
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-1 px-space-md py-1.5 bg-dark-container text-white rounded-console font-label-micro uppercase font-medium hover:bg-dark-container-hover transition-colors cursor-pointer"
            >
              重置全部筛选条件
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <>
            <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
              <span className="font-label-micro text-text-muted uppercase tracking-wider">
                HELD BILL MATRIX · {totalFiltered} 笔记录
              </span>
              <span className="font-label-micro text-text-muted uppercase tracking-wider">
                EXPOSURE ¥{filteredOrders.reduce((s, h) => s + h.totalAmount, 0).toFixed(2)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-page-bg border-b border-border-main text-xs font-semibold text-text-muted uppercase tracking-wide">
                    <th className="px-space-md py-space-sm font-label-micro">单号</th>
                    <th className="px-space-md py-space-sm font-label-micro">桌号</th>
                    <th className="px-space-md py-space-sm font-label-micro">顾客 / 值班</th>
                    <th className="px-space-md py-space-sm font-label-micro text-right">金额</th>
                    <th className="px-space-md py-space-sm font-label-micro">挂账时长</th>
                    <th className="px-space-md py-space-sm font-label-micro">状态</th>
                    <th className="px-space-md py-space-sm font-label-micro text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main font-body-md text-text-prominent">
                  {pagedOrders.map((order, idx) => (
                    <tr
                      key={`held-row-${order.id || order.orderNo || idx}-${idx}`}
                      className="bg-card-bg hover:bg-page-bg transition-colors group"
                      data-purpose="held-order-row"
                    >
                      <td className="px-space-md py-space-sm whitespace-nowrap">
                        <span className="font-code-sm font-semibold bg-dark-container text-white px-1.5 py-0.5 rounded-console tracking-wider">
                          {order.orderNo}
                        </span>
                      </td>
                      <td className="px-space-md py-space-sm whitespace-nowrap">
                        <span className="font-semibold text-text-prominent">{order.tableCode}</span>
                        <span className="font-label-sm text-text-muted ml-1">{order.tableName}</span>
                      </td>
                      <td className="px-space-md py-space-sm whitespace-nowrap">
                        <span className="text-text-body">{order.serverName}</span>
                        <span className="font-label-micro text-text-muted block">{order.startTime}</span>
                      </td>
                      <td className="px-space-md py-space-sm whitespace-nowrap text-right">
                        <span className={`font-code-sm font-bold ${order.isHighRisk ? 'text-signal-critical-text' : 'text-status-olive'}`}>
                          ¥{order.totalAmount.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-space-md py-space-sm whitespace-nowrap">
                        <span className={`font-code-sm font-bold ${order.heldMinutes > 30 ? 'text-signal-critical-text' : 'text-text-prominent'}`}>
                          {order.heldMinutes}m
                        </span>
                      </td>
                      <td className="px-space-md py-space-sm whitespace-nowrap">{renderStatusTag(order)}</td>
                      <td className="px-space-md py-space-sm">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">{renderActions(order, true)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
              <span className="font-label-micro text-text-muted uppercase tracking-wider">
                HELD BILL CARDS · {totalFiltered} 笔记录
              </span>
              <span className="font-label-micro text-text-muted uppercase tracking-wider">
                EXPOSURE ¥{filteredOrders.reduce((s, h) => s + h.totalAmount, 0).toFixed(2)}
              </span>
            </div>
            <div className="p-space-md grid grid-cols-1 md:grid-cols-2 gap-space-md">
              {pagedOrders.map((order, idx) => (
                <article
                  key={`held-ord-${order.id || order.orderNo || idx}-${idx}`}
                  className={`bg-card-bg border rounded-console shadow-console-1 p-space-md flex flex-col justify-between transition ${
                    order.isHighRisk
                      ? 'border-signal-critical-border ring-1 ring-signal-critical-border'
                      : 'border-border-main hover:border-slate-blue'
                  }`}
                  data-purpose="held-order-card"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-space-sm border-b border-border-main">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-code-sm font-semibold bg-dark-container text-white px-1.5 py-0.5 rounded-console tracking-wider shrink-0">
                          {order.orderNo}
                        </span>
                        <span className="font-semibold text-text-prominent truncate">
                          {order.tableName} ({order.tableCode})
                        </span>
                      </div>
                      {renderStatusTag(order)}
                    </div>

                    <div className="pt-space-sm space-y-space-sm">
                      <div className="flex items-center justify-between font-label-sm text-text-muted">
                        <span>开台值班: {order.serverName}</span>
                        <span>起挂时间: {order.startTime}</span>
                      </div>

                      <div className="bg-page-bg p-space-xs rounded-console border border-border-main space-y-1">
                        {order.items.map((it, itemIdx) => (
                          <div key={itemIdx} className="flex justify-between font-label-sm">
                            <span className="text-text-prominent">{it.name}</span>
                            <span className="text-text-muted font-medium">x{it.quantity}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-space-xs">
                        <span className="font-label-sm text-text-muted">未结账应收总额:</span>
                        <span className="font-bold font-headline-sm text-status-olive">
                          ¥{order.totalAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-space-sm border-t border-border-main mt-space-sm grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {renderActions(order, false)}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {/* ===== ⑤ 分页（同构 MerchantMenuPagination，>pageSize 才出现）===== */}
        {heldOrders.length > 0 && totalFiltered > pageSize && (
          <div className="px-space-md py-space-sm bg-page-bg border-t border-border-main flex flex-wrap items-center justify-between gap-space-sm">
            <div className="flex flex-wrap items-center gap-space-sm font-label-micro text-text-muted uppercase tracking-wider">
              <span>
                ROW {startItem}-{endItem} OF {totalFiltered} ITEMS RECORDED
              </span>
              <span className="text-signal-live-text">PAGING ACTIVE</span>
              <label className="flex items-center gap-1">
                <span>SIZE</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-card-bg border border-border-main rounded-console px-1 py-0.5 font-code-sm text-text-prominent cursor-pointer"
                >
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, safeTotalPages) - 1))}
                disabled={safePage <= 1}
                className={navButton}
              >
                <ChevronLeft className="w-3 h-3 inline" />
                PREV
              </button>
              {pageNumbers.map((n, i) => {
                const prev = pageNumbers[i - 1];
                return (
                  <React.Fragment key={`page-${n}`}>
                    {prev && n - prev > 1 && (
                      <span className="px-1 font-code-sm text-text-muted">…</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setCurrentPage(n)}
                      className={`px-2 py-1 rounded-console font-code-sm transition-colors cursor-pointer ${
                        n === safePage
                          ? 'bg-dark-container text-white font-bold'
                          : 'bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg'
                      }`}
                    >
                      {n}
                    </button>
                  </React.Fragment>
                );
              })}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(safeTotalPages, Math.min(p, safeTotalPages) + 1))}
                disabled={safePage >= safeTotalPages}
                className={navButton}
              >
                NEXT
                <ChevronRight className="w-3 h-3 inline" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
