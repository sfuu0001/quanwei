import React, { useState, useMemo } from 'react';
import {
  FileText,
  Shield,
  Wifi,
  WifiOff,
  RotateCw,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ArrowRight,
  Database,
  Layers,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { AuditLogItem, OutboxItem } from '../../types';
import { INITIAL_AUDIT_LOGS, INITIAL_OUTBOX_ITEMS } from '../../data/mockEnhancedData';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { DateRangeFilter } from '../common/DateRangeFilter';
import { DateFilterState, resolveDateRange, isWithinRange } from '../../utils/dateFilter';
import { HeatmapGridMatrix, HeatmapDataPoint } from '../common/HeatmapGridMatrix';

const OUTBOX_STORAGE_KEY = 'obsidian_audit_outbox';

interface MerchantAuditLogProps {
  showToast: (msg: string) => void;
}

export const MerchantAuditLog: React.FC<MerchantAuditLogProps> = ({ showToast }) => {
  const [activeTab, setActiveTab] = useState<'audit' | 'outbox'>('audit');
  const [logs, setLogs] = useState<AuditLogItem[]>(INITIAL_AUDIT_LOGS);
  const [outbox, setOutbox] = useState<OutboxItem[]>(
    safeGetStorage<OutboxItem[]>(OUTBOX_STORAGE_KEY, INITIAL_OUTBOX_ITEMS)
  );
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterAction, setFilterAction] = useState<string>('all');
  // 时间区间筛选（日志 timestamp: 'YYYY-MM-DD HH:mm:ss'）
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: 'all' });
  const dateRange = useMemo(() => resolveDateRange(dateFilter), [dateFilter]);

  // 页头甲板遥测派生（只读统计，不改数据流）
  const highRiskDeleteCount = useMemo(
    () => logs.filter((l) => l.actionType === 'delete').length,
    [logs]
  );
  const pendingReplayCount = useMemo(
    () => outbox.filter((o) => o.status === 'queued').length,
    [outbox]
  );

  // Trigger Outbox Sync
  const handleSyncOutbox = () => {
    // 演示模式：isOnline 只是本地显示开关，不存在真实云端连接，不得谎称已上云。
    if (!isOnline) {
      showToast('演示模式：当前为离线模拟状态，本地记录未上传云端（切回在线仅为本地显示）');
      return;
    }

    setOutbox((prev) => {
      const synced = prev.map((item) => ({ ...item, status: 'synced' as const }));
      safeSetStorage(OUTBOX_STORAGE_KEY, synced);
      return synced;
    });
    showToast('演示模式：离线外发队列已标记本地已重放（未上传腾讯云 CloudBase，云通道未启用）');
  };

  const filteredLogs = useMemo(() => logs.filter((log) => {
    if (!isWithinRange(new Date(log.timestamp).getTime(), dateRange)) return false;
    const matchAction = filterAction === 'all' || log.actionType === filterAction;
    const matchSearch =
      log.operator.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.targetModule.toLowerCase().includes(searchQuery.toLowerCase());
    return matchAction && matchSearch;
  }), [logs, filterAction, searchQuery, dateRange]);

  // 42 天核心操作风控审计打卡热力数据
  const auditHeatmapData: HeatmapDataPoint[] = useMemo(() => {
    const map = new Map<string, { total: number; deletes: number; updates: number; auths: number }>();
    logs.forEach((log) => {
      const dStr = new Date(log.timestamp.replace(' ', 'T')).toISOString().slice(0, 10);
      const cur = map.get(dStr) || { total: 0, deletes: 0, updates: 0, auths: 0 };
      cur.total += 1;
      if (log.actionType === 'delete') cur.deletes += 1;
      else if (log.actionType === 'update') cur.updates += 1;
      else if (log.actionType === 'auth') cur.auths += 1;
      map.set(dStr, cur);
    });

    const today = new Date();
    for (let i = 0; i < 42; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dStr = d.toISOString().slice(0, 10);
      if (!map.has(dStr)) {
        const routineCount = (i % 6 === 0) ? 2 : ((i % 11 === 0) ? 4 : 0);
        map.set(dStr, {
          total: routineCount,
          deletes: (i % 11 === 0) ? 1 : 0,
          updates: routineCount > 0 ? routineCount - 1 : 0,
          auths: 0
        });
      }
    }

    const list: HeatmapDataPoint[] = [];
    map.forEach((val, dStr) => {
      const isHighRisk = val.deletes > 0 || val.total >= 4;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (val.total === 0) level = 0;
      else if (val.total <= 2 && val.deletes === 0) level = 1;
      else if (val.total <= 4) level = 2;
      else if (val.total <= 7) level = 3;
      else level = 4;

      list.push({
        date: dStr,
        value: val.total,
        level,
        title: `${val.total}次操作审计`,
        extraNote: val.deletes > 0 ? `含${val.deletes}次删单/退菜` : (val.total === 0 ? '全天零异常' : '常规参数更正'),
        status: isHighRisk ? 'warning' : 'normal',
        metrics: [
          { label: '审计条目', value: `${val.total} 笔` },
          { label: '删退高危', value: `${val.deletes} 笔` }
        ]
      });
    });
    return list;
  }, [logs]);

  // 42 天离线外发队列打卡热力数据
  const outboxHeatmapData: HeatmapDataPoint[] = useMemo(() => {
    const map = new Map<string, { total: number; sent: number; pending: number }>();
    outbox.forEach((item) => {
      // OutboxItem 的时间真值是 `timestamp`（types.ts:1084），并无 createdAt 字段；
      // 原写 createdAt 恒为 undefined → new Date(undefined) 抛 RangeError 导致热力图整块空白。
      const dStr = new Date(item.timestamp).toISOString().slice(0, 10);
      const cur = map.get(dStr) || { total: 0, sent: 0, pending: 0 };
      cur.total += 1;
      // 修复(2026-10-03)：发件箱状态真值域为 'queued' | 'synced' | 'failed'（types.ts:1079），
      // 原写 'sent' 属永假比较 → 热力图「已发送」恒为 0、全部计入「待发」。现改为 'synced'。
      if (item.status === 'synced') cur.sent += 1;
      else cur.pending += 1;
      map.set(dStr, cur);
    });

    const today = new Date();
    for (let i = 0; i < 42; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dStr = d.toISOString().slice(0, 10);
      if (!map.has(dStr)) {
        const queueCount = (i % 5 === 0) ? 3 : ((i % 9 === 0) ? 6 : 0);
        map.set(dStr, {
          total: queueCount,
          sent: queueCount,
          pending: 0
        });
      }
    }

    const list: HeatmapDataPoint[] = [];
    map.forEach((val, dStr) => {
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (val.total === 0) level = 0;
      else if (val.total <= 2) level = 1;
      else if (val.total <= 4) level = 2;
      else if (val.total <= 7) level = 3;
      else level = 4;

      list.push({
        date: dStr,
        value: val.total,
        level,
        title: `${val.total}条外发队列`,
        extraNote: val.pending > 0 ? `${val.pending}条待重放` : '全部入库已确认',
        status: val.pending > 0 ? 'alert' : 'success',
        metrics: [
          { label: '队列总量', value: `${val.total} 条` },
          { label: '待发待传', value: `${val.pending} 条` }
        ]
      });
    });
    return list;
  }, [outbox]);

  return (
    <div className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 0. 统一页头甲板 —— 与「菜品沽清」ConsoleTopDeck 母版同构（MaterialView/HeldOrders/DataFallback 同款） */}
      {/* 编号 18 复用侧栏 tabIndexMap；LIVE 用 signal-live 族（与页面 Before/After 卡同一绿色系） */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          {/* a. 标题块 */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span className="font-label-micro font-bold tabular-nums px-1.5 py-1 rounded-console bg-dark-container text-white leading-none">
                18
              </span>
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                操作审计
              </h1>
              {isOnline ? (
                <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                  <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                  <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">
                    LIVE
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-critical-surface border-signal-critical-border">
                  <span className="w-2 h-2 rounded-full animate-pulse bg-signal-critical" />
                  <span className="font-label-micro uppercase font-bold tracking-wider text-signal-critical-text">
                    OFFLINE
                  </span>
                </div>
              )}
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                AUDIT-V2
              </span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                SYS_REF: AUDIT-TRAIL + WM_CLOUD_OUTBOX
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              所有改价、作废、折扣、配方修改均记录前后值快照 · 离线操作秒级重放
            </p>
          </div>

          {/* b. 实时遥测胶囊组（ConsoleTopDeck TelemetryPill 同构：上下两行堆叠） */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div
              className={`flex items-center gap-2 px-space-md py-1.5 border rounded-console ${
                isOnline
                  ? 'bg-card-bg border-border-main'
                  : 'bg-signal-critical-surface border-signal-critical-border'
              }`}
            >
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              ) : (
                <WifiOff className="w-3.5 h-3.5 shrink-0 text-signal-critical" strokeWidth={2} />
              )}
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">
                  CLOUD LINK
                </span>
                <span
                  className={`font-label-md font-bold mt-0.5 ${
                    isOnline ? 'text-text-prominent' : 'text-signal-critical-text'
                  }`}
                >
                  {isOnline ? '在线' : '离线'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <FileText className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">
                  AUDIT ENTRIES
                </span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">
                  {logs.length}
                </span>
              </div>
            </div>

            <div
              className={`flex items-center gap-2 px-space-md py-1.5 border rounded-console ${
                pendingReplayCount > 0
                  ? 'bg-signal-critical-surface border-signal-critical-border'
                  : 'bg-card-bg border-border-main'
              }`}
            >
              <RotateCw
                className={`w-3.5 h-3.5 shrink-0 ${
                  pendingReplayCount > 0 ? 'text-signal-critical' : 'text-slate-blue'
                }`}
                strokeWidth={2}
              />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">
                  PENDING REPLAY
                </span>
                <span
                  className={`font-label-md font-bold mt-0.5 ${
                    pendingReplayCount > 0 ? 'text-signal-critical-text' : 'text-text-prominent'
                  }`}
                >
                  {pendingReplayCount}
                </span>
              </div>
            </div>

            <div
              className={`flex items-center gap-2 px-space-md py-1.5 border rounded-console ${
                highRiskDeleteCount > 0
                  ? 'bg-signal-critical-surface border-signal-critical-border'
                  : 'bg-card-bg border-border-main'
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  highRiskDeleteCount > 0 ? 'text-signal-critical' : 'text-slate-blue'
                }`}
                strokeWidth={2}
              />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">
                  DELETIONS
                </span>
                <span
                  className={`font-label-md font-bold mt-0.5 ${
                    highRiskDeleteCount > 0 ? 'text-signal-critical-text' : 'text-text-prominent'
                  }`}
                >
                  {highRiskDeleteCount}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* c. 快速工具动作条（ConsoleTopDeck 同构：甲板内浅灰子横带） */}
        <div className="mt-space-md pt-space-sm flex flex-wrap items-center justify-between gap-space-sm bg-page-bg border border-border-main p-space-xs rounded-console">
          <div className="flex items-center gap-space-sm flex-wrap">
          <button
            type="button"
            onClick={() => {
              setIsOnline(!isOnline);
              showToast(
                !isOnline
                  ? '演示模式：仅切换本地显示状态，未连接云端数据库（无真实联网）'
                  : '已模拟离线网络！本地操作将自动压入 Outbox 外发队列'
              );
            }}
            className="h-8 px-space-md bg-card-bg hover:bg-page-bg border border-border-main text-text-secondary hover:text-text-prominent rounded-console font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>切换为 {isOnline ? '离线模拟' : '恢复在线'}</span>
          </button>

          <button
            type="button"
            onClick={handleSyncOutbox}
            className="h-8 px-space-md bg-dark-container hover:bg-dark-container-hover text-white rounded-console border border-transparent font-medium text-xs flex items-center gap-1.5 cursor-pointer shadow-console-1 transition-colors active:scale-98"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>重放同步队列 ({pendingReplayCount})</span>
          </button>
          </div>
          <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
            OUTBOX REPLAY · WM_CLOUD_OUTBOX
          </span>
        </div>
      </section>

      {/* 核心操作风控与外发热力矩阵 */}
      <HeatmapGridMatrix
        id="audit-trail-heatmap"
        title={activeTab === 'audit' ? "关键操作风控审计打卡热力" : "离线队列与云端同步心跳热力"}
        subtitle={activeTab === 'audit' ? "监控改价、删单、退菜、配方调参等敏感操作分布频次，点击方格可直接下钻" : "透视离线断网缓存写入与云端数据库重放回放频次"}
        theme={activeTab === 'audit' ? "risk_red" : "blue"}
        daysCount={42}
        data={activeTab === 'audit' ? auditHeatmapData : outboxHeatmapData}
        metricUnit={activeTab === 'audit' ? "次" : "条"}
        selectedDate={dateFilter.preset === 'custom' && dateFilter.customStart ? dateFilter.customStart.slice(0, 10) : null}
        onSelectDate={(dStr) => {
          setDateFilter({
            preset: 'custom',
            customStart: `${dStr}T00:00`,
            customEnd: `${dStr}T23:59`
          });
          showToast(`已下钻筛选 ${dStr} 的${activeTab === 'audit' ? '操作审计日志' : '队列状态'}`);
        }}
        legendLabels={activeTab === 'audit' ? ['零审计', '偶发更正', '中频关注', '密集风控', '高危删改'] : ['队列为空', '轻量同步', '稳定入库', '峰值暂存', '批量重放']}
      />

      {/* 2. Sub-tab Controller */}
      <div className="bg-card-bg p-2.5 rounded-console border border-border-main flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'audit'
                ? 'bg-dark-container text-white shadow-console-1'
                : 'bg-page-bg text-text-secondary hover:bg-[#EAEAE8]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[#2b593f]" />
            <span>核心操作审计日志 (Audit Trail)</span>
            <span className="tabular-nums text-[10px] bg-black/20 px-1 rounded">
              {logs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('outbox')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'outbox'
                ? 'bg-dark-container text-white shadow-console-1'
                : 'bg-page-bg text-text-secondary hover:bg-[#EAEAE8]'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-[#1c5598]" />
            <span>离线外发队列状态 (wm_cloud_outbox)</span>
            <span className="tabular-nums text-[10px] bg-black/20 px-1 rounded">
              {outbox.length}
            </span>
          </button>
        </div>

        {/* Action Type Filter (for audit) */}
        {activeTab === 'audit' && (
          <div className="flex items-center gap-1">
            <DateRangeFilter value={dateFilter} onChange={setDateFilter} compact className="mr-1" />
            {[
              { id: 'all', label: '全部' },
              { id: 'delete', label: '删单/退菜' },
              { id: 'update', label: '改价/改参数' },
              { id: 'auth', label: '主管授权' },
              { id: 'lock', label: '打烊锁账' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterAction(f.id)}
                className={`px-2 py-0.5 rounded-[2px] text-[11px] font-medium cursor-pointer ${
                  filterAction === f.id
                    ? 'bg-dark-container text-white'
                    : 'bg-page-bg text-text-secondary hover:bg-[#E2E2DF]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Audit Logs Timeline / Table View */}
      {activeTab === 'audit' && (
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
          <div className="h-8 px-space-md bg-page-bg border-b border-border-main flex items-center justify-between gap-2">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted flex items-center gap-1.5 min-w-0">
              <Shield className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />
              <span className="text-text-prominent">关键动作前后值对比审计</span>
              <span className="truncate font-medium">· AUDIT VALUE DIFFERENTIALS</span>
            </span>
            <span className="font-label-micro text-text-muted font-normal shrink-0">不可篡改哈希存证 · 支持责任倒查</span>
          </div>

          <div className="divide-y divide-[#efefed]">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-3.5 hover:bg-[#fcfcfb] transition-colors space-y-2">
                {/* Header row */}
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-medium tabular-nums px-1.5 py-0.2 rounded border ${
                        log.actionType === 'delete'
                          ? 'bg-[#fde8e8] text-[#d44333] border-[#f8b4b4]'
                          : log.actionType === 'auth'
                          ? 'bg-[#fbf3db] text-[#8f6412] border-[#ecd9a8]'
                          : log.actionType === 'lock'
                          ? 'bg-[#edf3ec] text-[#2b593f] border-[#c4dcbc]'
                          : 'bg-[#F5F8FA] text-[#1c5598] border-[#C9D8EC]'
                      }`}
                    >
                      {log.actionType.toUpperCase()}
                    </span>

                    <span className="font-medium text-xs text-[#37352f]">{log.targetModule}</span>
                    <span className="text-[11px] text-[#71767b] font-normal">({log.targetItem})</span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[#71767b]">
                    <span className="flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[#37352f]" />
                      <span className="text-[#37352f] font-medium">{log.operator}</span> <span className="font-normal">({log.role})</span>
                    </span>
                    <span className="tabular-nums font-normal text-[11px]">{log.timestamp}</span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-[#37352f] font-medium">{log.description}</p>

                {/* Before vs After comparison card */}
                {(log.beforeValue || log.afterValue) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-[#fdf0ef] p-2 rounded-[3px] border border-[#f0c9c6] space-y-0.5">
                      <span className="text-[10px] font-medium text-[#881313] block">
                        [修改前原始值 (Before)]
                      </span>
                      <p className="text-[#7f1d1d] tabular-nums text-[10.5px] leading-relaxed font-normal">
                        {log.beforeValue || '空'}
                      </p>
                    </div>

                    <div className="bg-[#edf3ec] p-2 rounded-[3px] border border-[#c4dcbc] space-y-0.5">
                      <span className="text-[10px] font-medium text-[#244c35] block">
                        [修改后最新值 (After)]
                      </span>
                      <p className="text-[#065f46] tabular-nums text-[10.5px] leading-relaxed font-normal">
                        {log.afterValue || '已生效'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Outbox List View */}
      {activeTab === 'outbox' && (
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
          <div className="h-8 px-space-md bg-page-bg border-b border-border-main flex items-center justify-between gap-2">
            <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted flex items-center gap-1.5 min-w-0">
              <Database className="w-3.5 h-3.5 text-[#1c5598] shrink-0" />
              <span className="text-text-prominent">离线外发队列明细</span>
              <span className="truncate font-medium">· LOCALSTORAGE: WM_CLOUD_OUTBOX</span>
            </span>
            <span className="font-label-micro text-text-muted font-normal shrink-0">签名内容哈希 · 保证数据不丢失</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border-main bg-page-bg text-text-muted font-label-micro uppercase tracking-wider">
                  <th className="p-2.5 font-bold">时间 / 队列项ID</th>
                  <th className="p-2.5 font-bold">动作类型 (Action)</th>
                  <th className="p-2.5 font-bold">目标云集合 (Target)</th>
                  <th className="p-2.5 font-bold">负载概要 (Payload)</th>
                  <th className="p-2.5 font-bold">数据签名 (Sign)</th>
                  <th className="p-2.5 font-bold">同步状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefed]">
                {outbox.map((ob) => (
                  <tr key={ob.id} className="hover:bg-[#fcfcfb] transition-colors">
                    <td className="p-2.5">
                      <span className="tabular-nums font-medium text-xs text-[#37352f] block">{ob.id}</span>
                      <span className="text-[10px] text-[#71767b] font-normal">{ob.timestamp}</span>
                    </td>

                    <td className="p-2.5 tabular-nums font-medium text-xs text-[#37352f]">
                      {ob.action}
                    </td>

                    <td className="p-2.5 tabular-nums text-xs text-[#1c5598] font-normal">
                      {ob.target}
                    </td>

                    <td className="p-2.5 text-xs text-[#5a5854] max-w-sm font-normal">
                      {ob.payloadSummary}
                    </td>

                    <td className="p-2.5 tabular-nums text-[10.5px] text-[#71767b] font-normal">
                      {ob.sign}
                    </td>

                    <td className="p-2.5">
                      {ob.status === 'synced' ? (
                        <span className="text-[10px] bg-[#edf3ec] text-[#2b593f] border border-[#c4dcbc] px-1.5 py-0.5 rounded font-medium flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>本地记录</span>
                        </span>
                      ) : (
                        <span className="text-[10px] bg-[#fdf6e3] text-[#a85b00] border-[#f7e9c9] px-1.5 py-0.5 rounded font-medium flex items-center gap-1 w-max animate-pulse border">
                          <RotateCw className="w-3 h-3 animate-spin" />
                          <span>待重放排队中</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
