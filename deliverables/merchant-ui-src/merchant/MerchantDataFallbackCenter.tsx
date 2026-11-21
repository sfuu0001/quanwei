// 2026-11-18 UI: 视觉对齐「菜品沽清」母版（Industrial Precision Console 令牌集）
// 仅重排结构与换皮：全部取数、过滤、回滚、快照、跳转逻辑保持原行为不变。
import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  History,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Users,
  Search,
  RefreshCw,
  Camera,
  Database,
  Clock,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  X
} from 'lucide-react';
import {
  VersionPointer,
  MilestoneSnapshot,
  VersionModuleType,
  GovernanceHealthReport
} from '../../types/versionTracking';
import {
  getVersionPointers,
  getMilestoneSnapshots,
  createMilestoneSnapshot,
  DEFAULT_MERCHANT_OPERATORS,
  MODULE_NAME_MAP,
  getGovernanceHealth
} from '../../utils/versionPointerEngine';
import { businessTransactionEngine } from '../../utils/businessTransactionEngine';
import { INITIAL_STAFF_MEMBERS } from '../../data/merchantExtendedMockData';
import { safeGetStorage } from '../../utils/safeStorage';
import { DateRangeFilter } from '../common/DateRangeFilter';
import { DateFilterState, resolveDateRange, isWithinRange } from '../../utils/dateFilter';
import { useMemo } from 'react';

interface MerchantDataFallbackCenterProps {
  showToast: (msg: string, detail?: string) => void;
  onNavigateToModule?: (module: VersionModuleType) => void;
}

/* ---------------------------------------------------------------------------
 * 区间分段器：全部 / 今日 / 本周（本周一起）/ 更早（本周一之前）
 * 真实计算区间（本地时区），不依赖预设枚举。
 * ------------------------------------------------------------------------- */
type SpanPreset = 'all' | 'today' | 'week' | 'earlier';

const SPAN_OPTIONS: { value: SpanPreset; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'today', label: '今日' },
  { value: 'week', label: '本周' },
  { value: 'earlier', label: '更早' }
];

const DAY_MS = 86400000;

function startOfToday(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** 本周一 00:00（周一为一周起点，符合国内习惯） */
function startOfWeek(now: number): number {
  const today = startOfToday(now);
  const dow = new Date(today).getDay(); // 0=周日
  const back = dow === 0 ? 6 : dow - 1;
  return today - back * DAY_MS;
}

function resolveSpan(preset: SpanPreset, now: number): { startTs: number; endTs: number } {
  const today = startOfToday(now);
  const monday = startOfWeek(now);
  switch (preset) {
    case 'today':
      return { startTs: today, endTs: today + DAY_MS };
    case 'week':
      return { startTs: monday, endTs: monday + 7 * DAY_MS };
    case 'earlier':
      // 更早 = 本周一之前（无下界）
      return { startTs: Number.NEGATIVE_INFINITY, endTs: monday };
    case 'all':
    default:
      return { startTs: Number.NEGATIVE_INFINITY, endTs: Number.POSITIVE_INFINITY };
  }
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/* 母版 FilterDeck 类名常量（照抄 ConsoleFilterDeck） */
const SELECT_TRIGGER =
  'relative h-14 bg-card-bg border border-border-main hover:border-slate-blue-border rounded-console transition-colors w-full';
const SELECT_FLOATING_LABEL =
  'absolute left-space-md top-2 font-label-micro text-text-muted uppercase tracking-wider leading-tight pointer-events-none z-10';
const SELECT_CONTROL =
  'absolute inset-0 w-full h-full pt-5 pb-1.5 pl-space-md pr-8 bg-transparent font-label-sm font-bold appearance-none cursor-pointer focus:outline-none';

/* 母版操作按钮（TopDeck DeckIconButton 变体） */
const BTN_ACCENT =
  'inline-flex items-center gap-1.5 px-3 h-8 rounded-console border border-transparent bg-dark-container text-white hover:bg-dark-container-hover font-label-micro uppercase font-bold tracking-wider transition-colors cursor-pointer disabled:opacity-40';
const BTN_NEUTRAL =
  'inline-flex items-center gap-1.5 px-3 h-8 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro uppercase font-bold tracking-wider transition-colors cursor-pointer';

export const MerchantDataFallbackCenter: React.FC<MerchantDataFallbackCenterProps> = ({
  showToast,
  onNavigateToModule
}) => {
  const [pointers, setPointers] = useState<VersionPointer[]>(() => getVersionPointers());
  const [snapshots, setSnapshots] = useState<MilestoneSnapshot[]>(() => getMilestoneSnapshots());
  const [selectedOperatorFilter, setSelectedOperatorFilter] = useState<string>('all');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyMistakes, setOnlyMistakes] = useState<boolean>(true); // 默认优先聚焦疑似误操作
  // 时间区间筛选（版本指针按操作时间过滤，供审计雷达的 DateRangeFilter 使用）
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: 'all' });
  const dateRange = useMemo(() => resolveDateRange(dateFilter), [dateFilter]);
  // 新增：区间分段器（全部/今日/本周/更早）
  const [spanPreset, setSpanPreset] = useState<SpanPreset>('all');
  // 新增：分页
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [selectedPointerForDiff, setSelectedPointerForDiff] = useState<VersionPointer | null>(null);
  const [isSnapshotCreating, setIsSnapshotCreating] = useState<boolean>(false);
  const [newSnapshotTitle, setNewSnapshotTitle] = useState<string>('');
  const [isCreateSnapshotModalOpen, setIsCreateSnapshotModalOpen] = useState<boolean>(false);

  // 真实治理健康报告（持久化后端 / 采集覆盖率 / 存证链 / 风险计数）
  const [health, setHealth] = useState<GovernanceHealthReport | null>(null);

  const reloadData = () => {
    setPointers(getVersionPointers());
    setSnapshots(getMilestoneSnapshots());
  };

  useEffect(() => {
    // FIX(审计P1-4): 事件名与 versionPointerEngine 实际派发对齐
    // (此前监听 obsidian_version_pointer_recorded / _rollback_completed / _milestone_snapshot_created 均无人派发)
    const handleStorageEvent = () => reloadData();
    window.addEventListener('obsidian_version_pointers_updated', handleStorageEvent);
    window.addEventListener('obsidian_data_restored', handleStorageEvent);
    window.addEventListener('obsidian_operator_changed', handleStorageEvent);
    return () => {
      window.removeEventListener('obsidian_version_pointers_updated', handleStorageEvent);
      window.removeEventListener('obsidian_data_restored', handleStorageEvent);
      window.removeEventListener('obsidian_operator_changed', handleStorageEvent);
    };
  }, []);

  // 治理健康度：随指针数量变化重新体检（真实存证链校验，失败时保留空值并显示「—」）
  useEffect(() => {
    let cancelled = false;
    void getGovernanceHealth()
      .then((report) => {
        if (!cancelled) setHealth(report);
      })
      .catch((err) => {
        console.warn('[DataFallback] 治理健康度获取失败:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [pointers.length, snapshots.length]);

  // 操作员名单以「真实在册员工」为准：DEFAULT_MERCHANT_OPERATORS 是演示预设，
  // 而审计流水按 operator.id 匹配，继续用预设名单会让真实员工的操作永远归到「张磊」名下。
  // 在册名单为空时才回落到预设，保证页面不空。
  const operators = useMemo<typeof DEFAULT_MERCHANT_OPERATORS>(() => {
    try {
      const staff =
        safeGetStorage<Array<Record<string, any>>>('obsidian_staff_members', INITIAL_STAFF_MEMBERS as any) || [];
      const active = staff.filter((x) => x && x.id && x.name && (x.status ?? 'active') === 'active');
      if (active.length === 0) return DEFAULT_MERCHANT_OPERATORS;
      return active.map((x) => ({
        id: String(x.id),
        username: String(x.staffNo || x.id),
        name: String(x.name),
        role: (x.role || 'cashier') as (typeof DEFAULT_MERCHANT_OPERATORS)[number]['role'],
        roleName: String(x.roleTitle || x.role || '在册员工'),
        avatar: x.avatar,
        deviceInfo: String(x.deviceInfo || '未登记设备'),
        ip: String(x.ip || '—'),
        shiftBadge: x.shiftStart ? `${x.shiftStart} 起班` : undefined
      }));
    } catch {
      return DEFAULT_MERCHANT_OPERATORS;
    }
  }, []);

  // Filtered operations（原有 6 个条件保持原顺序与原逻辑，末尾追加区间分段器条件）
  const filteredPointers = useMemo(() => {
    const span = resolveSpan(spanPreset, Date.now());
    return pointers.filter((p) => {
      if (!isWithinRange(new Date(p.timestamp).getTime(), dateRange)) {
        return false;
      }
      if (selectedOperatorFilter !== 'all' && p.operator.id !== selectedOperatorFilter) {
        return false;
      }
      if (selectedModuleFilter !== 'all' && p.module !== selectedModuleFilter) {
        return false;
      }
      if (onlyMistakes && !p.isSuspectedMistake && p.riskLevel !== 'high_risk') {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = `${p.entityName} ${p.summary} ${p.operator.name} ${p.versionTag}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      const ts = new Date(p.timestamp).getTime();
      if (!(ts >= span.startTs && ts < span.endTs)) return false;
      return true;
    });
  }, [
    pointers,
    dateRange,
    selectedOperatorFilter,
    selectedModuleFilter,
    onlyMistakes,
    searchQuery,
    spanPreset
  ]);

  const suspectedMistakesCount = pointers.filter(
    (p) => p.isSuspectedMistake || p.riskLevel === 'high_risk'
  ).length;

  /* ---------------------------- 分页 ---------------------------- */
  const totalPages = Math.max(1, Math.ceil(filteredPointers.length / pageSize));
  // 筛选变化 / 数据回滚后页数收缩时夹紧，避免停在空页
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStart = (safeCurrentPage - 1) * pageSize;
  const pagedPointers = filteredPointers.slice(pageStart, pageStart + pageSize);

  const pageNumbers: Array<number | 'ellipsis'> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i += 1) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (safeCurrentPage > 3) pageNumbers.push('ellipsis');
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    for (let i = start; i <= end; i += 1) pageNumbers.push(i);
    if (safeCurrentPage < totalPages - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(totalPages);
  }

  // 任一筛选条件变化都回到第 1 页
  const resetPage = () => setCurrentPage(1);

  /* ------------------------- 指标卡取值（全部真实来源） ------------------------- */
  // 1. 变更流水总量 + 近 24h
  const pointerCount = pointers.length;
  const last24hCount = useMemo(() => {
    const now = Date.now();
    return pointers.filter((p) => {
      const ts = new Date(p.timestamp).getTime();
      return !Number.isNaN(ts) && now - ts <= DAY_MS;
    }).length;
  }, [pointers]);
  const retentionCap = health?.retentionCap ?? 0;
  const retentionPct = retentionCap > 0 ? Math.min(100, (pointerCount / retentionCap) * 100) : 0;

  // 2. 采集覆盖率（真实模块覆盖率）
  const coverageTotal = health?.coverage.totalModules ?? 0;
  const coverageInstrumented = health?.coverage.instrumentedModules ?? 0;
  const coveragePct =
    coverageTotal > 0 ? Math.round((coverageInstrumented / coverageTotal) * 100) : null;

  // 3. 持久化后端健康
  const persistenceBackend = health?.persistence.backend;
  const persistenceDegraded = health?.persistence.degraded;
  const persistenceFailureCount = health?.persistence.failureCount ?? 0;
  const backendLabel =
    persistenceBackend === 'indexeddb'
      ? 'IndexedDB'
      : persistenceBackend === 'localstorage'
        ? 'LocalStorage'
        : persistenceBackend === 'memory'
          ? 'Memory'
          : '—';

  // 4. 存证链完整性
  const integrityValid = health?.integrity ? health.integrity.valid : null;
  const integrityChecked = health?.integrity?.checkedCount ?? 0;
  const integrityBroken = health?.integrity?.brokenPointerIds.length ?? 0;

  // 5. 疑似误操作（保留原口径）
  // 6. 快照镜像
  const snapshotCount = snapshots.length;

  // 7. 当前筛选命中
  const filteredCount = filteredPointers.length;

  /* ----------------------------- 业务动作（原样保留） ----------------------------- */
  const handleRollback = (pointer: VersionPointer) => {
    const res = businessTransactionEngine.executeCascadingRollback({
      pointerId: pointer.pointerId,
      operatorName: '全域数据兜底中心管理员',
      showToast
    });
    if (res.success) {
      reloadData();
      setSelectedPointerForDiff(null);
    }
  };

  const handleCreateSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSnapshotTitle.trim()) return;
    setIsSnapshotCreating(true);
    try {
      const s = createMilestoneSnapshot(
        newSnapshotTitle.trim(),
        '管理员手动在数据兜底中心触发的应急全量状态镜像',
        'emergency_backup'
      );
      showToast(`【全量安全快照已生成】快照ID: ${s.snapshotId}`, '系统全域数据已进行防篡改存证！');
      reloadData();
      setIsCreateSnapshotModalOpen(false);
      setNewSnapshotTitle('');
    } finally {
      setIsSnapshotCreating(false);
    }
  };

  /* ---------------------------- 快捷跳转（能力边界不变） ---------------------------- */
  const QUICK_LINKS: { module: VersionModuleType; label: string }[] = [
    { module: 'orders', label: '全渠道订单' },
    { module: 'tables', label: '堂食桌台' },
    { module: 'calling_queue', label: '排队叫号' },
    { module: 'kds', label: '后厨工单' },
    { module: 'dishes', label: '菜品菜单' }
  ];

  const hasActiveFilter =
    spanPreset !== 'all' ||
    searchQuery.trim().length > 0 ||
    selectedOperatorFilter !== 'all' ||
    selectedModuleFilter !== 'all' ||
    dateFilter.preset !== 'all' ||
    !onlyMistakes;

  const resetAllFilters = () => {
    setSpanPreset('all');
    setSearchQuery('');
    setSelectedOperatorFilter('all');
    setSelectedModuleFilter('all');
    setDateFilter({ preset: 'all' });
    setOnlyMistakes(true);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-space-md bg-page-bg text-text-prominent">
      {/* ==================== 1. TOP DECK（照抄 ConsoleTopDeck） ==================== */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-space-md">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">
                数据安全兜底中枢
              </h1>
              {/* 状态徽标：signal-live = 兜底运行中 / signal-critical = 存在高危变更 */}
              <span
                className={`flex items-center gap-1.5 px-2 py-0.5 border rounded-console font-label-micro uppercase font-bold tracking-wider ${
                  suspectedMistakesCount > 0
                    ? 'bg-signal-critical-surface border-signal-critical-border text-signal-critical-text'
                    : 'bg-signal-live-surface border-signal-live-border text-signal-live-text'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    suspectedMistakesCount > 0
                      ? 'bg-signal-critical animate-pulse'
                      : 'bg-signal-live animate-pulse'
                  }`}
                />
                <span>{suspectedMistakesCount > 0 ? '风险待复核' : '兜底运行中'}</span>
              </span>
              {/* 版本徽标：显示真实指针/快照计数，不硬编码版本号 */}
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">
                {pointerCount} PTR · {snapshotCount} SNAP
              </span>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-sky-surface border-signal-sky-border">
                {/* 母版徽标一律带脉冲点，静态圆点在截图里读起来像「已断开」 */}
                <span className="w-2 h-2 rounded-full bg-signal-sky animate-pulse" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-sky-strong">SYNC</span>
              </div>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">
                SYS_REF: SZ04-BACKUP
              </span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal mt-1 max-w-3xl">
              全量追踪店长 / 收银 / 后厨 / 系统账号的每一次数据变更，逐字段比对差异，
              防范员工误操作并支持一键无损回退。
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button type="button" onClick={() => setIsCreateSnapshotModalOpen(true)} className={BTN_ACCENT}>
              <Camera className="w-3.5 h-3.5" />
              <span>生成全量快照</span>
            </button>
            <button type="button" onClick={reloadData} className={BTN_NEUTRAL}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>刷新流水</span>
            </button>
          </div>
        </div>

        {/* 快捷跳转：方形 rounded-console 按钮（仅跳转宿主已支持的模块） */}
        <div className="mt-space-md pt-space-sm flex flex-wrap items-center justify-between gap-space-sm bg-page-bg border border-border-main p-space-xs rounded-console">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-label-micro text-text-muted uppercase px-1.5">快速跳转</span>
            {QUICK_LINKS.map((item) => (
              <button
                key={item.module}
                type="button"
                onClick={() => onNavigateToModule?.(item.module)}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg hover:text-slate-blue font-label-micro uppercase font-bold tracking-wider transition-colors cursor-pointer"
              >
                <span>{item.label}</span>
                <ArrowUpRight className="w-3 h-3" strokeWidth={2.2} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 px-1.5">
            <Clock className="w-3.5 h-3.5 text-text-muted" />
            <span className="font-label-micro text-text-body uppercase">
              审计窗口: <span className="text-text-prominent font-bold">{operators.length} 账号</span>
            </span>
          </div>
        </div>
      </section>

      {/* ==================== 2. METRICS DECK（母版 MetricShell 单卡骨架） ==================== */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-space-md">
        {/* 卡 1：变更流水总量 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div>
              <p className="font-label-micro uppercase tracking-wider font-bold text-text-muted">
                变更流水总量
              </p>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5">版本指针</p>
            </div>
            <History className="w-4 h-4 text-text-muted" />
          </div>
          <div className="mt-space-md">
            <div className="flex items-baseline gap-1.5">
              <span className="font-headline-lg text-[32px] leading-none text-text-prominent font-bold tabular-nums">
                {pointerCount}
              </span>
              <span className="font-label-sm text-text-body">条</span>
            </div>
            <div className="mt-space-sm">
              <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
                <div
                  className="h-full bg-signal-live"
                  style={{ width: `${retentionPct}%` }}
                />
              </div>
              <p className="font-label-micro text-text-muted uppercase mt-1.5">
                近24H {last24hCount} 条 · 容量上限 {retentionCap > 0 ? retentionCap : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* 卡 2：采集覆盖率 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div>
              <p className="font-label-micro uppercase tracking-wider font-bold text-text-muted">
                模块采集覆盖率
              </p>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5">埋点接入</p>
            </div>
            <LayersIcon />
          </div>
          <div className="mt-space-md">
            <div className="flex items-baseline gap-1.5">
              <span className="font-headline-lg text-[32px] leading-none text-text-prominent font-bold tabular-nums">
                {coveragePct === null ? '—' : `${coveragePct}%`}
              </span>
              <span className="font-label-sm text-text-body">
                {coverageTotal > 0 ? `${coverageInstrumented}/${coverageTotal} 模块` : ''}
              </span>
            </div>
            <div className="mt-space-sm">
              <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
                <div
                  className={`h-full ${
                    coveragePct !== null && coveragePct < 100 ? 'bg-signal-amber' : 'bg-signal-live'
                  }`}
                  style={{ width: `${coveragePct ?? 0}%` }}
                />
              </div>
              <p className="font-label-micro text-text-muted uppercase mt-1.5">
                {health
                  ? `未接入 ${health.coverage.missingModules.length} · 不可回滚 ${health.coverage.unsupportedRollbackModules.length}`
                  : '健康报告加载中'}
              </p>
            </div>
          </div>
        </div>

        {/* 卡 3：持久化后端健康 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div>
              <p className="font-label-micro uppercase tracking-wider font-bold text-text-muted">
                本地持久化后端
              </p>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5">存储健康</p>
            </div>
            <Database className="w-4 h-4 text-text-muted" />
          </div>
          <div className="mt-space-md">
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-headline-lg text-[32px] leading-none font-bold ${
                  persistenceDegraded === false ? 'text-text-prominent' : 'text-status-terracotta'
                }`}
              >
                {backendLabel}
              </span>
            </div>
            <div className="mt-space-sm">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    persistenceDegraded === undefined
                      ? 'bg-text-light-mono'
                      : persistenceDegraded
                        ? 'bg-signal-critical'
                        : 'bg-signal-live'
                  }`}
                />
                <span className="font-label-micro text-text-body uppercase">
                  {persistenceDegraded === undefined
                    ? '健康状态读取中'
                    : persistenceDegraded
                      ? `降级运行 · 失败 ${persistenceFailureCount} 次`
                      : '读写正常'}
                </span>
              </div>
              <p className="font-label-micro text-text-muted uppercase mt-1.5">
                快照镜像 {snapshotCount} 个 · 已落盘
              </p>
            </div>
          </div>
        </div>

        {/* 卡 4：存证链完整性 */}
        <div className="bg-card-bg p-space-md border border-border-main flex flex-col justify-between relative overflow-hidden rounded-console">
          <div className="flex items-start justify-between gap-space-sm">
            <div>
              <p className="font-label-micro uppercase tracking-wider font-bold text-text-muted">
                存证链完整性
              </p>
              <p className="font-headline-sm text-text-prominent font-bold mt-0.5">SHA-256 校验</p>
            </div>
            {integrityValid === null ? (
              <ShieldAlert className="w-4 h-4 text-text-muted" />
            ) : integrityValid ? (
              <ShieldCheck className="w-4 h-4 text-status-olive" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-signal-critical" />
            )}
          </div>
          <div className="mt-space-md">
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-headline-lg text-[32px] leading-none font-bold tabular-nums ${
                  integrityValid === null
                    ? 'text-text-muted'
                    : integrityValid
                      ? 'text-text-prominent'
                      : 'text-signal-critical'
                }`}
              >
                {integrityValid === null ? '—' : integrityValid ? '完整' : '断链'}
              </span>
              <span className="font-label-sm text-text-body">
                {integrityValid === null ? '校验中' : `${integrityChecked} 条已校验`}
              </span>
            </div>
            <div className="mt-space-sm">
              <div className="w-full bg-page-bg border border-border-main h-2 overflow-hidden rounded-console">
                <div
                  className={`h-full ${integrityValid === false ? 'bg-signal-critical' : 'bg-signal-live'}`}
                  style={{ width: integrityValid === null ? '0%' : '100%' }}
                />
              </div>
              <p className="font-label-micro text-text-muted uppercase mt-1.5">
                {integrityValid === null
                  ? '— 未获得校验结果'
                  : integrityBroken > 0
                    ? `断链 ${integrityBroken} 条 · 需人工复核`
                    : '全量链式哈希一致'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== 3. 员工账号操作审计雷达 ==================== */}
      <section className="bg-card-bg rounded-console border border-border-main overflow-hidden">
        <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
          <h2 className="font-headline-sm text-text-prominent font-bold flex items-center gap-space-sm">
            <Users className="w-4 h-4 text-text-muted" />
            <span>员工账号操作审计雷达</span>
            <span className="font-label-micro text-text-muted uppercase font-normal">
              点击卡片聚焦该账号
            </span>
          </h2>
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} compact />
        </div>

        <div className="p-space-md grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-space-sm">
          {operators.map((op) => {
            const opCount = pointers.filter((p) => p.operator.id === op.id).length;
            const opMistakes = pointers.filter(
              (p) => p.operator.id === op.id && (p.isSuspectedMistake || p.riskLevel === 'high_risk')
            ).length;
            const isSelected = selectedOperatorFilter === op.id;

            return (
              <div
                key={op.id}
                onClick={() => {
                  setSelectedOperatorFilter(isSelected ? 'all' : op.id);
                  resetPage();
                }}
                className={`p-space-sm rounded-console border cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-dark-container bg-page-bg'
                    : 'border-border-main bg-card-bg hover:bg-page-bg hover:border-slate-blue-border'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-lg leading-none">{op.avatar || '👤'}</span>
                  {opMistakes > 0 && (
                    <span className="font-label-micro font-bold px-1.5 py-0.5 rounded-console bg-signal-critical-surface border border-signal-critical-border text-signal-critical-text tabular-nums">
                      {opMistakes} 预警
                    </span>
                  )}
                </div>
                <div className="font-label-sm font-bold text-text-prominent truncate">{op.name}</div>
                <div className="font-label-micro text-text-muted truncate">{op.roleName}</div>
                <div className="font-label-micro text-text-body uppercase mt-space-sm pt-1.5 border-t border-border-main flex justify-between">
                  <span>流水</span>
                  <span className="font-bold text-text-prominent tabular-nums">{opCount} 次</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ==================== 4. FILTER DECK（照抄 ConsoleFilterDeck） ==================== */}
      <section className="bg-card-bg rounded-console p-space-md border border-border-main space-y-space-md">
        <div className="flex flex-col lg:flex-row lg:items-center gap-space-sm">
          {/* 搜索框：母版 56px 浮标样式 */}
          <div className="flex-1 w-full h-14 flex items-center gap-space-sm bg-card-bg px-space-md rounded-console border border-border-main hover:border-slate-blue-border transition-colors">
            <Search className="w-[18px] h-[18px] text-text-muted shrink-0" />
            <div className="flex flex-col justify-center flex-1 min-w-0">
              <span className="font-label-micro text-text-muted uppercase tracking-wider leading-tight">
                搜索单号 / 桌号 / 菜品 / 操作人
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  resetPage();
                }}
                placeholder="输入关键字过滤变更流水…"
                className="bg-transparent text-text-prominent font-label-md placeholder:text-text-muted focus:outline-none w-full font-medium"
              />
            </div>
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  resetPage();
                }}
                className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary hover:text-text-prominent cursor-pointer"
              >
                CLEAR
              </button>
            ) : (
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-muted hidden sm:inline">
                SEARCH
              </span>
            )}
          </div>

          {/* 模块下拉 */}
          <div className={`${SELECT_TRIGGER} lg:w-52`}>
            <label className={SELECT_FLOATING_LABEL}>业务模块</label>
            <select
              value={selectedModuleFilter}
              onChange={(e) => {
                setSelectedModuleFilter(e.target.value);
                resetPage();
              }}
              aria-label="按业务模块过滤"
              className={`${SELECT_CONTROL} text-text-prominent`}
            >
              <option value="all">全部业务模块</option>
              <option value="orders">全渠道订单数据</option>
              <option value="calling_queue">前台排队与叫号中心</option>
              <option value="tables">堂食桌台与就餐流转</option>
              <option value="kds">后厨制作与划菜工单</option>
              <option value="dishes">菜品与菜单管理</option>
              <option value="materials">原料与库存资产</option>
            </select>
          </div>

          {/* 操作人下拉 */}
          <div className={`${SELECT_TRIGGER} lg:w-52`}>
            <label className={SELECT_FLOATING_LABEL}>操作人员</label>
            <select
              value={selectedOperatorFilter}
              onChange={(e) => {
                setSelectedOperatorFilter(e.target.value);
                resetPage();
              }}
              aria-label="按操作人员过滤"
              className={`${SELECT_CONTROL} text-text-prominent`}
            >
              <option value="all">全部操作人员</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name} ({op.roleName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 区间分段器 + 误操作快筛 */}
        <div className="flex flex-wrap items-center justify-between gap-space-sm pt-space-sm border-t border-border-main">
          <div className="flex items-center gap-space-sm flex-wrap">
            <span className="font-label-micro text-text-muted uppercase">时间区间</span>
            <div className="flex items-center gap-1">
              {SPAN_OPTIONS.map((opt) => {
                const active = spanPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSpanPreset(opt.value);
                      resetPage();
                    }}
                    className={`px-space-md py-1.5 rounded-console font-label-sm tracking-tight whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-dark-container text-white font-bold'
                        : 'bg-card-bg border border-border-main hover:bg-slate-blue-bg hover:border-slate-blue-border text-slate-blue font-medium'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="h-3 w-px bg-border-main hidden sm:block" />
            <span className="font-label-micro text-text-muted uppercase tabular-nums">
              命中 {filteredCount} / {pointerCount} 条
            </span>
          </div>

          <button
            type="button"
            aria-pressed={onlyMistakes}
            onClick={() => {
              setOnlyMistakes((prev) => !prev);
              resetPage();
            }}
            className={`px-2.5 py-1 text-xs font-semibold rounded-console border flex items-center gap-1.5 cursor-pointer transition-colors ${
              onlyMistakes
                ? 'bg-signal-amber-surface border border-signal-amber text-signal-amber-strong font-bold'
                : 'bg-card-bg border border-border-main text-text-body hover:bg-page-bg'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{onlyMistakes ? '聚焦: 疑似误操作/高危变更' : '显示全量操作记录'}</span>
          </button>
        </div>
      </section>

      {/* ==================== 5. MATRIX（表格 + 分页，外框在此） ==================== */}
      <section className="bg-card-bg rounded-console border border-border-main overflow-hidden">
        {/* Meta Bar */}
        <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex items-center gap-space-sm">
            <span className="font-label-micro text-text-prominent uppercase font-bold tracking-wider">
              版本指针变更流水
            </span>
            <span className="font-label-micro text-text-muted uppercase">
              {filteredCount} RECORDS
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-space-md py-1 rounded-console border border-border-main bg-card-bg text-text-body hover:bg-page-bg font-label-micro uppercase font-bold transition-colors cursor-pointer"
              >
                重置筛选
              </button>
            )}
          </div>
        </div>

        {filteredPointers.length === 0 ? (
          <div className="p-space-xl text-center flex flex-col items-center gap-space-sm">
            <div className="w-10 h-10 rounded-console border border-border-main bg-page-bg flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-status-olive" />
            </div>
            <p className="font-headline-sm text-text-prominent font-semibold">
              当前筛选条件下未检索到可疑操作记录
            </p>
            <p className="font-label-sm text-text-muted">
              各项数据版本均保持完整健康的基线状态
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-1 px-space-md py-1.5 bg-dark-container text-white rounded-console font-label-micro uppercase font-medium hover:bg-dark-container-hover cursor-pointer transition-colors"
              >
                重置全部筛选
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-page-bg border-b border-border-main text-xs font-semibold text-text-muted uppercase tracking-wide">
                    <th className="p-space-md min-w-[150px] whitespace-nowrap">时间</th>
                    <th className="p-space-md min-w-[150px]">操作人</th>
                    <th className="p-space-md min-w-[130px] whitespace-nowrap">业务模块</th>
                    <th className="p-space-md min-w-[120px] whitespace-nowrap">动作</th>
                    <th className="p-space-md min-w-[280px]">对象与摘要</th>
                    <th className="p-space-md min-w-[130px] whitespace-nowrap">风险状态</th>
                    <th className="p-space-md min-w-[220px] whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-main font-body-md text-text-prominent">
                  {pagedPointers.map((p) => {
                    const isSelected = selectedPointerForDiff?.pointerId === p.pointerId;
                    const isSuspected = p.isSuspectedMistake || p.riskLevel === 'high_risk';

                    return (
                      <React.Fragment key={p.pointerId}>
                        <tr
                          className={`transition-colors group ${
                            isSelected ? 'bg-page-bg' : 'bg-card-bg hover:bg-page-bg'
                          }`}
                        >
                          <td className="p-space-md align-top whitespace-nowrap">
                            <span className="font-label-micro text-text-body tabular-nums">
                              {p.formattedTime}
                            </span>
                          </td>
                          <td className="p-space-md align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm leading-none">{p.operator.avatar || '👤'}</span>
                              <div className="min-w-0">
                                <div className="font-label-sm font-bold text-text-prominent truncate">
                                  {p.operator.name}
                                </div>
                                <div className="font-label-micro text-text-muted truncate">
                                  {p.operator.roleName}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="p-space-md align-top">
                            <span className="font-label-micro inline-block px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary whitespace-nowrap">
                              {MODULE_NAME_MAP[p.module]}
                            </span>
                          </td>
                          <td className="p-space-md align-top">
                            <span className="font-label-sm text-text-body">{p.actionName}</span>
                          </td>
                          <td className="p-space-md align-top">
                            <div className="font-label-sm text-text-prominent">
                              <span className="font-bold">{p.entityName}</span>
                              <span className="text-text-muted"> · </span>
                              <span className="text-text-body">{p.summary}</span>
                            </div>
                            {p.mistakeReason && (
                              <div className="font-label-micro text-signal-critical-text mt-1">
                                风控原因: {p.mistakeReason}
                              </div>
                            )}
                          </td>
                          <td className="p-space-md align-top">
                            <div className="flex flex-col items-start gap-1">
                              {isSuspected ? (
                                <span className="font-label-micro font-bold inline-flex items-center gap-1 px-1.5 py-0.5 rounded-console bg-signal-critical-surface border border-signal-critical-border text-signal-critical-text whitespace-nowrap">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  疑似误操作
                                </span>
                              ) : (
                                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-muted whitespace-nowrap">
                                  常规
                                </span>
                              )}
                              {p.status === 'reverted' && (
                                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary whitespace-nowrap">
                                  已回滚复原
                                </span>
                              )}
                              {p.status === 'superseded' && (
                                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-muted whitespace-nowrap">
                                  已被覆盖
                                </span>
                              )}
                              {p.riskLevel === 'sensitive' && (
                                <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-signal-amber-surface border border-signal-amber text-signal-amber-strong whitespace-nowrap">
                                  敏感变更
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-space-md align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedPointerForDiff(isSelected ? null : p)}
                                className="px-2.5 py-1 rounded-console bg-card-bg border border-border-main hover:bg-page-bg text-xs font-medium text-slate-blue cursor-pointer transition-colors whitespace-nowrap"
                              >
                                {isSelected ? '收起对比' : '差异对比'}
                              </button>
                              {p.status !== 'reverted' && p.isRevertible && (
                                <button
                                  type="button"
                                  onClick={() => handleRollback(p)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-console text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                    isSuspected
                                      ? 'bg-status-terracotta-bg border border-status-terracotta-border hover:bg-status-terracotta hover:text-white text-status-terracotta'
                                      : 'bg-dark-container text-white hover:bg-dark-container-hover'
                                  }`}
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  一键恢复
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* 展开的 Before vs After 双版本对比面板 */}
                        {isSelected && (
                          <tr className="bg-page-bg">
                            <td colSpan={7} className="p-space-md">
                              <div className="bg-card-bg border border-border-main rounded-console overflow-hidden">
                                <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
                                  <span className="font-label-micro text-text-prominent uppercase font-bold tracking-wider">
                                    字段明细对比 (Before vs After)
                                  </span>
                                  <span className="font-label-micro text-text-muted uppercase truncate">
                                    存证: {p.chainProof?.chainHash ?? p.integrityHash}
                                  </span>
                                </div>

                                {p.fieldDiffs && p.fieldDiffs.length > 0 ? (
                                  <div className="divide-y divide-border-main">
                                    {p.fieldDiffs.map((diff, idx) => (
                                      <div
                                        key={idx}
                                        className="p-space-md flex flex-col md:flex-row md:items-stretch gap-space-sm"
                                      >
                                        <span className="font-label-sm font-bold text-text-prominent md:w-36 shrink-0 pt-1.5">
                                          {diff.fieldLabel}
                                        </span>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm flex-1 font-label-micro">
                                          <div className="bg-signal-critical-surface border border-signal-critical-border rounded-console p-2">
                                            <span className="text-signal-critical-text font-bold block uppercase">
                                              操作前 (Before)
                                            </span>
                                            <span className="text-text-prominent break-all mt-1 block">
                                              {diff.oldValueDisplay}
                                            </span>
                                          </div>
                                          <div className="bg-signal-live-surface border border-signal-live-border rounded-console p-2">
                                            <span className="text-signal-live-text font-bold block uppercase">
                                              修改后 (After)
                                            </span>
                                            <span className="text-text-prominent break-all mt-1 block">
                                              {diff.newValueDisplay}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="p-space-md font-label-sm text-text-muted italic">
                                    当前为全量快照镜像操作，无单一离散字段差分。
                                  </div>
                                )}

                                <div className="px-space-md py-space-sm border-t border-border-main flex flex-wrap items-center justify-between gap-space-sm">
                                  <span className="font-label-micro text-text-muted uppercase">
                                    终端: {p.operator.deviceInfo} · IP: {p.operator.ip}
                                  </span>
                                  <span className="font-label-micro text-status-olive uppercase flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" />
                                    支持无损版本恢复
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 分页条（照抄 MerchantMenuPagination 视觉） */}
            {filteredPointers.length > 10 && (
              <div className="px-space-md py-space-sm bg-page-bg border-t border-border-main flex flex-wrap items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-md flex-wrap">
                  <span className="font-label-micro text-text-muted uppercase tabular-nums">
                    ROW {filteredPointers.length === 0 ? 0 : pageStart + 1}-
                    {Math.min(pageStart + pageSize, filteredPointers.length)} OF{' '}
                    {filteredPointers.length} ITEMS RECORDED
                  </span>
                  <div className="h-3 w-px bg-border-main hidden sm:block" />
                  <span className="font-label-micro text-text-body uppercase hidden sm:inline">
                    容量上限: <span className="text-status-olive font-bold">{retentionCap || '—'}</span>
                  </span>
                  <div className="h-3 w-px bg-border-main hidden sm:block" />
                  <label className="font-label-micro text-text-muted uppercase flex items-center gap-1.5">
                    PAGING SIZE:
                    <select
                      value={pageSize}
                      onChange={(event) => {
                        setPageSize(Number(event.target.value));
                        setCurrentPage(1);
                      }}
                      aria-label="每页记录数"
                      className="bg-card-bg border border-border-main rounded-console px-1.5 py-0.5 font-label-micro font-bold text-text-prominent cursor-pointer focus:outline-none focus:border-dark-container"
                    >
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size} / PAGE
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-1 font-label-micro">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                    className="px-2 py-1 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg uppercase transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-0.5"
                  >
                    <ChevronLeft className="w-3 h-3" strokeWidth={2.2} />
                    <span className="hidden sm:inline">PREV</span>
                  </button>

                  {pageNumbers.map((page, index) => {
                    if (page === 'ellipsis') {
                      return (
                        <span key={`ellipsis-${index}`} className="px-1 text-text-muted">
                          ...
                        </span>
                      );
                    }
                    const isActive = page === safeCurrentPage;
                    return (
                      <button
                        key={`page-${page}`}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setCurrentPage(page)}
                        className={`px-2.5 py-1 rounded-console font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-dark-container text-white'
                            : 'bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg'
                        }`}
                      >
                        {page}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                    className="px-2 py-1 rounded-console bg-card-bg border border-border-main text-text-prominent hover:bg-page-bg uppercase transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-0.5"
                  >
                    <span className="hidden sm:inline">NEXT</span>
                    <ChevronRight className="w-3 h-3" strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ==================== 6. 快照归档库 ==================== */}
      <section className="bg-card-bg rounded-console border border-border-main overflow-hidden">
        <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex flex-wrap items-center justify-between gap-space-sm">
          <h2 className="font-headline-sm text-text-prominent font-bold flex items-center gap-space-sm">
            <Database className="w-4 h-4 text-text-muted" />
            <span>系统全量快照与灾备归档库</span>
          </h2>
          <span className="font-label-micro text-text-muted uppercase tabular-nums">
            已存储 {snapshotCount} 个快照镜像
          </span>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-space-xl text-center flex flex-col items-center gap-space-sm">
            <div className="w-10 h-10 rounded-console border border-border-main bg-page-bg flex items-center justify-center">
              <Camera className="w-5 h-5 text-text-muted" />
            </div>
            <p className="font-headline-sm text-text-prominent font-semibold">尚未生成任何快照镜像</p>
            <p className="font-label-sm text-text-muted">
              建议在客流高峰前或盘点前生成一次全量安全快照
            </p>
          </div>
        ) : (
          <div className="p-space-md grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-space-sm">
            {snapshots.map((snap) => (
              <div
                key={snap.snapshotId}
                className="p-space-md rounded-console border border-border-main bg-card-bg space-y-2 hover:bg-page-bg transition-colors"
              >
                <div className="flex items-start justify-between gap-space-sm">
                  <span className="font-label-sm font-bold text-text-prominent truncate">
                    {snap.title}
                  </span>
                  <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary whitespace-nowrap">
                    {snap.tagLabel}
                  </span>
                </div>
                <p className="font-label-sm text-text-body line-clamp-2">{snap.description}</p>
                <div className="font-label-micro text-text-muted pt-1.5 border-t border-border-main flex justify-between uppercase tabular-nums">
                  <span>{snap.createdAt}</span>
                  <span>创建人: {snap.createdBy.name}</span>
                </div>
                <div className="font-label-micro text-text-muted uppercase flex justify-between">
                  <span>
                    菜品 {snap.dataSummary.dishesCount} · 原料 {snap.dataSummary.materialsCount} · 桌台{' '}
                    {snap.dataSummary.tablesCount}
                  </span>
                  <span>
                    {snap.chainProof ? (
                      <span className="text-status-olive font-bold">已存证</span>
                    ) : (
                      <span className="text-status-terracotta">存证中</span>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ==================== 7. 创建快照弹窗 ==================== */}
      {isCreateSnapshotModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-fast">
          <div className="bg-card-bg rounded-console border border-border-main shadow-console-2 w-full max-w-md overflow-hidden">
            <div className="px-space-md py-space-sm bg-page-bg border-b border-border-main flex items-center justify-between">
              <h3 className="font-headline-sm text-text-prominent font-bold flex items-center gap-space-sm">
                <Camera className="w-4 h-4 text-text-muted" />
                创建全域系统安全快照
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateSnapshotModalOpen(false)}
                aria-label="关闭"
                className="w-7 h-7 rounded-console border border-transparent text-text-muted hover:text-text-prominent hover:bg-card-bg hover:border-border-main flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSnapshot} className="p-space-md space-y-space-md">
              <p className="font-label-sm text-text-body">
                将立即备份餐车当前全域订单、桌台状态、等位队列、KDS 出餐工单与库存快照，
                生成不可篡改的时间戳存证。
              </p>

              <label className="block relative h-14 bg-card-bg border border-border-main hover:border-slate-blue-border rounded-console transition-colors">
                <span className={SELECT_FLOATING_LABEL}>快照名称 / 备注标题</span>
                <input
                  type="text"
                  required
                  placeholder="如: 午市高峰前全域状态备份"
                  value={newSnapshotTitle}
                  onChange={(e) => setNewSnapshotTitle(e.target.value)}
                  className="absolute inset-0 w-full h-full pt-5 pb-1.5 pl-space-md pr-space-md bg-transparent text-text-prominent font-label-sm font-bold placeholder:text-text-muted focus:outline-none"
                />
              </label>

              <div className="pt-space-sm border-t border-border-main flex items-center justify-end gap-space-sm">
                <button
                  type="button"
                  onClick={() => setIsCreateSnapshotModalOpen(false)}
                  className={BTN_NEUTRAL}
                >
                  取消
                </button>
                <button type="submit" disabled={isSnapshotCreating} className={BTN_ACCENT}>
                  {isSnapshotCreating ? '正在生成快照…' : '立即生成快照'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/** 覆盖率卡图标（避免引入与语义冲突的图标名） */
function LayersIcon() {
  return (
    <svg
      className="w-4 h-4 text-text-muted"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 2 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 17 9 5 9-5" />
    </svg>
  );
}

export default MerchantDataFallbackCenter;
