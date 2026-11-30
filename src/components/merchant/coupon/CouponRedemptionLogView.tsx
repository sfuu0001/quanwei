/**
 * 核销流水（实时）—— 2026-11-19 新增
 *
 * 解决的问题：此前 markCouponUsed 不写流水，商家无法回答「今天核销了哪些、谁核销的、
 * 哪个订单、哪辆车」。本视图订阅 marketing 域，新记录增量插入并高亮 3 秒。
 *
 * 实时边界（如实）：同浏览器 ≤16ms（同页）/ <5ms（跨标签）；跨设备为 WebSocket RTT
 * （局域网 10–50ms、公网 50–200ms），属亚秒级。
 */
import React, { useMemo, useRef, useState } from 'react';
import { RefreshCw, Download, Radio, RadioIcon } from 'lucide-react';
import type { CouponItem, CouponRedemptionLog } from '../../../types/coupon';
/* 【P1-d】视角收敛：single 锁当前车，authority 显示管辖全车 */
import { useViewScope } from '../../../contexts/ViewScopeContext';
import { getRedemptionLogs } from '../../../utils/couponEngine';
import { useDomainReload } from '../../../utils/useDomainReload';
import { maskName, maskPhone } from '../../../utils/couponAudience';
import { getAllTruckConfigs } from '../../../utils/truckLocationEngine';

interface Props {
  coupons: CouponItem[];
  showToast?: (msg: string) => void;
}

type SortKey = 'at' | 'discountAmount' | 'memberName';
type RangeKey = 'today' | '7d' | 'all';

const fmtTime = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

export const CouponRedemptionLogView: React.FC<Props> = ({ coupons, showToast }) => {
  /* 【P1-d】视角口径：single=当前车、authority=管辖全部车 */
  const { mode: viewMode, selectedTruckId, scopeTruckIds } = useViewScope();
  const isAuthorityView = viewMode === 'authority';
  const [logs, setLogs] = useState<CouponRedemptionLog[]>(() => getRedemptionLogs({ limit: 500 }));
  const seenRef = useRef<Set<string>>(new Set(getRedemptionLogs({ limit: 500 }).map((l) => l.id)));
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [live, setLive] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  const [range, setRange] = useState<RangeKey>('today');
  const [couponId, setCouponId] = useState<string>('all');
  const [truckId, setTruckId] = useState<string>('all');
  const [keyword, setKeyword] = useState('');
  const [minAmount, setMinAmount] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('at');
  const [sortDesc, setSortDesc] = useState(true);

  const reload = (markFresh: boolean) => {
    const next = getRedemptionLogs({ limit: 500 });
    const fresh = next.filter((l) => !seenRef.current.has(l.id));
    if (!markFresh) {
      setLogs(next);
      setPendingCount(0);
      next.forEach((l) => seenRef.current.add(l.id));
      return;
    }
    next.forEach((l) => seenRef.current.add(l.id));
    setLogs(next);
    if (fresh.length > 0) {
      setFreshIds(new Set(fresh.map((l) => l.id)));
      window.setTimeout(() => setFreshIds(new Set()), 3000);
    }
  };

  // 实时联动：任何端核销/作废/派券都会广播 marketing
  useDomainReload(['marketing'], () => {
    const next = getRedemptionLogs({ limit: 500 });
    const freshCount = next.filter((l) => !seenRef.current.has(l.id)).length;
    if (!live) {
      if (freshCount > 0) setPendingCount((p) => p + freshCount);
      return;
    }
    reload(true);
  });

  const trucks = useMemo(() => getAllTruckConfigs(), []);

  const shown = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenStart = todayStart - 6 * 24 * 3600 * 1000;
    const kw = keyword.trim().toLowerCase();
    const min = Number(minAmount);
    let list = logs.filter((l) => {
      if (range === 'today' && l.at < todayStart) return false;
      if (range === '7d' && l.at < sevenStart) return false;
      if (couponId !== 'all' && l.couponId !== couponId) return false;
      /* 【P1-d】视角优先于手动筛选：single 强制当前车，authority 仅管辖车，
         手动下拉只在 authority 下作为二次收窄 */
      if (!isAuthorityView) {
        if (l.truckId !== selectedTruckId) return false;
      } else {
        if (!scopeTruckIds.includes(l.truckId || '')) return false;
        if (truckId !== 'all' && l.truckId !== truckId) return false;
      }
      if (Number.isFinite(min) && min > 0 && l.discountAmount < min) return false;
      if (kw) {
        const hay = `${l.memberName || ''} ${l.memberPhone || ''} ${l.orderNo || ''} ${l.couponCode || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    list = list.slice().sort((a, b) => {
      let r = 0;
      if (sortKey === 'at') r = (a.at || 0) - (b.at || 0);
      else if (sortKey === 'discountAmount') r = (a.discountAmount || 0) - (b.discountAmount || 0);
      else r = String(a.memberName || '').localeCompare(String(b.memberName || ''), 'zh-CN');
      return sortDesc ? -r : r;
    });
    return list;
  }, [logs, range, couponId, truckId, keyword, minAmount, sortKey, sortDesc, isAuthorityView, selectedTruckId, scopeTruckIds]);

  const todayStats = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const today = logs.filter((l) => l.at >= start);
    return { count: today.length, amount: today.reduce((s, l) => s + (l.discountAmount || 0), 0) };
  }, [logs]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else { setSortKey(key); setSortDesc(true); }
  };

  const exportCsv = () => {
    const header = ['时间', '券名', '券码', '实抵金额', '持券人', '手机', '订单号', '餐车', '来源'];
    const lines = shown.map((l) => [
      fmtTime(l.at), l.couponTitle, l.couponCode, String(l.discountAmount),
      l.memberName || '未标注', l.memberPhone || '', l.orderNo,
      trucks.find((t) => t.id === l.truckId)?.name || l.truckId || '', l.source
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = '\uFEFF' + [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `核销流水-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast?.('已导出当前筛选结果');
  };

  const SortHead: React.FC<{ k: SortKey; label: string; right?: boolean }> = ({ k, label, right }) => (
    <th
      className={`p-2 cursor-pointer select-none ${right ? 'text-right' : 'text-left'} hover:text-text-secondary`}
      onClick={() => toggleSort(k)}
    >
      {label}
      {sortKey === k && <span className="ml-0.5">{sortDesc ? '↓' : '↑'}</span>}
    </th>
  );

  return (
    <div className="space-y-space-md">
      <div className="bg-card-bg rounded-console border border-border-main px-space-md py-space-md">
        <div className="flex items-center justify-between gap-space-md flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-console bg-dark-container text-white flex items-center justify-center shrink-0">
              <RadioIcon className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-headline-sm font-bold text-text-prominent">核销流水</h1>
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-console border ${live ? 'bg-signal-live-surface border-signal-live-border' : 'bg-page-bg border-border-main'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${live ? 'animate-pulse bg-signal-live' : 'bg-text-muted'}`} />
                  <span className={`font-label-micro uppercase font-bold tracking-wider ${live ? 'text-signal-live-text' : 'text-text-muted'}`}>
                    {live ? 'LIVE' : '已暂停'}
                  </span>
                </span>
                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase font-bold">v1.0-REDEEM</span>
                <span className="font-label-micro uppercase tracking-wider text-text-muted hidden sm:inline">SYS_REF: SZ04-REDEEM-LOG</span>
              </div>
              <p className="font-label-sm text-text-body mt-0.5">
                今日 <b className="font-code-sm text-text-prominent">{todayStats.count}</b> 笔 · 合计让利 <b className="font-code-sm text-signal-live-text">¥{todayStats.amount.toFixed(2)}</b>
                <span className="text-text-muted">（同浏览器毫秒级；跨设备亚秒级）</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            {!live && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => reload(true)}
                className="h-8 px-2.5 rounded-console bg-signal-amber-bg border border-signal-amber text-signal-amber-strong font-label-micro font-bold uppercase tracking-wider cursor-pointer"
              >
                {pendingCount} 条新记录 · 点击刷新
              </button>
            )}
            <button
              type="button"
              onClick={() => { setLive((v) => !v); setPendingCount(0); }}
              className={`h-8 px-2.5 rounded-console font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                live
                  ? 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                  : 'bg-dark-container text-white border-dark-container'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {live ? '暂停实时' : '恢复实时'}
            </button>
            <button
              type="button"
              onClick={() => reload(false)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-console border border-border-main bg-card-bg text-text-muted hover:text-text-prominent hover:bg-page-bg cursor-pointer"
              title="手动刷新"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="h-8 px-2.5 rounded-console bg-card-bg border border-border-main text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />导出
            </button>
          </div>
        </div>

        <div className="flex items-center gap-space-sm flex-wrap mt-space-sm pt-space-sm border-t border-border-main">
          <div className="flex items-center gap-1">
            {([['today', '今日'], ['7d', '近 7 天'], ['all', '全部']] as Array<[RangeKey, string]>).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`h-7 px-2 rounded-console border font-label-micro font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  range === k ? 'bg-dark-container text-white border-dark-container' : 'bg-card-bg text-text-secondary border-border-main hover:bg-page-bg'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            value={couponId}
            onChange={(e) => setCouponId(e.target.value)}
            className="h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container cursor-pointer"
          >
            <option value="all">全部券</option>
            {coupons.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
          </select>
          <select
            value={truckId}
            onChange={(e) => setTruckId(e.target.value)}
            className="h-8 px-2 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent focus:outline-none focus:border-dark-container cursor-pointer"
          >
            <option value="all">全部餐车</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="姓名 / 手机 / 订单号"
            className="h-8 px-2 w-40 bg-card-bg border border-border-main rounded-console font-label-sm text-text-prominent placeholder:text-text-light-mono focus:outline-none focus:border-dark-container"
          />
          <div className="flex items-center gap-1">
            <span className="font-label-micro text-text-muted">实抵 ≥</span>
            <input
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              type="number"
              min="0"
              placeholder="0"
              className="h-8 px-2 w-20 bg-card-bg border border-border-main rounded-console font-code-sm text-text-prominent focus:outline-none focus:border-dark-container"
            />
          </div>
          <span className="font-label-micro text-text-muted ml-auto">
            筛选结果 <b className="font-code-sm text-text-prominent">{shown.length}</b> 条
          </span>
        </div>
      </div>

      <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
        {shown.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-label-sm text-text-muted">暂无核销记录</p>
            <p className="font-label-micro text-text-light-mono mt-1">顾客在结算页使用优惠券后，记录会实时出现在这里</p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-page-bg">
              <tr className="font-label-micro uppercase tracking-wider text-text-muted">
                <SortHead k="at" label="时间" />
                <th className="text-left p-2">券</th>
                <SortHead k="discountAmount" label="实抵" right />
                <SortHead k="memberName" label="持券人" />
                <th className="text-left p-2">订单号</th>
                <th className="text-left p-2">餐车</th>
                <th className="text-left p-2">来源</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-main">
              {shown.map((l) => {
                const isFresh = freshIds.has(l.id);
                return (
                  <tr
                    key={l.id}
                    className={`font-label-sm transition-colors ${isFresh ? 'bg-signal-live-surface animate-in fade-in slide-in-from-top-1' : 'hover:bg-page-bg/60'}`}
                  >
                    <td className="p-2 font-code-sm text-text-secondary whitespace-nowrap">
                      {fmtTime(l.at)}
                      {isFresh && <span className="ml-1.5 font-label-micro text-signal-live-text">NEW</span>}
                    </td>
                    <td className="p-2 text-text-prominent">
                      <div className="font-bold truncate max-w-[220px]">{l.couponTitle}</div>
                      <div className="font-code-sm text-text-muted">{l.couponCode}</div>
                    </td>
                    <td className="p-2 text-right font-code-sm font-bold text-signal-live-text">-¥{(l.discountAmount || 0).toFixed(2)}</td>
                    <td className="p-2">
                      <div className="text-text-prominent font-bold">{maskName(l.memberName)}</div>
                      <div className="font-code-sm text-text-muted">{maskPhone(l.memberPhone)}</div>
                    </td>
                    <td className="p-2 font-code-sm text-text-secondary">{l.orderNo}</td>
                    <td className="p-2 text-text-secondary">{trucks.find((t) => t.id === l.truckId)?.name || l.truckId || '—'}</td>
                    <td className="p-2 text-text-muted">{l.source === 'manual' ? '手动核销' : l.source === 'system' ? '系统' : '结算核销'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <p className="font-label-micro text-text-light-mono px-1">
        实时说明：同页/同浏览器毫秒级生效；跨设备经 WebSocket 推送，受网络往返影响（局域网 10–50ms、公网 50–200ms）。断线重连后按时间补差，不重复。
      </p>
    </div>
  );
};
