import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { TableItem, Order } from '../../../../types';
import { TableSession } from '../../../../types/tableSession';
import {
  generatePlaybackFramesForTable,
  CctvPlaybackFrame,
  CctvDiagnosticReport,
  formatDuration
} from '../../../../utils/tablePlaybackEngine';
import { TableTelemetryHeader } from './TableTelemetryHeader';
import { TableTelemetrySidebar } from './TableTelemetrySidebar';
import { TablePlaybackSimulator } from './TablePlaybackSimulator';
import { AuditActionStreamPanel } from './AuditActionStreamPanel';
import { TimelineScrubberBar } from './TimelineScrubberBar';
import { reactiveSyncBus } from '../../../../utils/reactiveSyncBus';
import { CCTV_DEMO_MODE } from '../../../../utils/cctvDemoScript';
import { listAuditEntries, subscribeAudit, verifyAuditChain } from '../../../../utils/cctvAuditStore';
import { ensureCctvAuditCollector, recordCctvOp } from '../../../../utils/cctvAuditCollector';
import { buildFramesFromAuditEvents, type AuditMirrorOrderState } from '../../../../utils/cctvAuditFrames';
import { currentCctvPermission, filterFramesByPolicy } from '../../../../utils/cctvAuditPolicy';
import { exportCctvAudit } from '../../../../utils/cctvAuditExport';
import { archiveCctvAuditToCloud } from '../../../../utils/cctvAuditArchive';

/**
 * 子组件 memo 化（2026-10-01 P1 性能）：
 * 就在使用处包一层，避免改动各子组件自身的导出形态（零侵入、可随时撤销）。
 * 配合下方向下传递的 useCallback 处理器，使「播放/倍速/批次/全屏」等局部状态
 * 变化不再触发整舱重渲染。
 */
const MemoHeader = React.memo(TableTelemetryHeader);
const MemoSidebar = React.memo(TableTelemetrySidebar);
const MemoSimulator = React.memo(TablePlaybackSimulator);
const MemoAuditStream = React.memo(AuditActionStreamPanel);
const MemoTimeline = React.memo(TimelineScrubberBar);

/**
 * 窄屏判定（2026-10-02 布局修复）
 * ----------------------------------------------------------------------------
 * 左列遥测 `w-80`(320) + 右列审计流 `w-96`(384) 均为**固定宽度 shrink-0**，
 * 中列手机舱另有 340px 硬需求 —— 三列并排的最小可用宽度 ≈ 1100px。
 * 低于该宽度时三列被硬挤：中列被压到 300px 以下、手机舱溢出，且父级
 * `overflow-hidden` 直接把内容裁掉（用户截图里的「挤压 + 被遮罩」）。
 * 解法：窄屏下左右两列改为**可切换的抽屉浮层**，中列独占全部宽度。
 */
const NARROW_DECK_QUERY = '(max-width: 1279px)';

export interface TablePanoramicMonitorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 桌位：**允许为空**（调用方 tables 为空时传 undefined，由下方守卫兜底，不再崩溃） */
  table?: TableItem;
  tables?: TableItem[];
  onSelectTable?: (t: TableItem) => void;
  session?: TableSession | null;
  orders?: Order[];
  showToast?: (msg: string) => void;
}

export function TablePanoramicMonitorModal({
  isOpen,
  onClose,
  table: initialTable,
  tables = [],
  onSelectTable,
  session,
  orders = [],
  showToast
}: TablePanoramicMonitorModalProps) {
  const [currentTable, setCurrentTable] = useState<TableItem | undefined>(initialTable);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [selectedBatch, setSelectedBatch] = useState<'main' | 'addon' | 'history'>('main');
  /** LIVE 模式的秒表增量（仅 LIVE 时计时；DVR 模式下时钟完全跟随当前帧） */
  const [liveTick, setLiveTick] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  /** 窄屏布局：左右两列降级为抽屉浮层（避免三列固定宽度硬挤 → 内容被裁切） */
  const [isNarrowDeck, setIsNarrowDeck] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia(NARROW_DECK_QUERY).matches
      : false
  );
  /** 窄屏下当前展开的抽屉：left=遥测列 / right=审计流 / null=都不展开 */
  const [narrowPane, setNarrowPane] = useState<'left' | 'right' | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(NARROW_DECK_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      setIsNarrowDeck(e.matches);
      if (!e.matches) setNarrowPane(null); // 回到宽屏：抽屉收起，恢复常驻三栏
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // 同步外部传入的initialTable
  //
  // 2026-10-04 修复（P0 · ROOT-6 换桌失效）：
  // 原实现 `useEffect(() => setCurrentTable(initialTable), [initialTable])` 在每次
  // 父组件重渲染时都会触发 —— 因为父级传的是**兜底表达式**
  //   `cctvTargetTable || tables.find(...) || tables[0]`，
  // 它每次渲染都返回**新对象引用**，于是本effect 反复把 currentTable 重置回
  // 兜底那张桌（实测：Z9 桌卡点开 CCTV 标题却是 A1 桌，弹窗内换桌也弹回 A1）。
  // 现在改为「仅当桌号真的变了才同步」，对象引用变化不再触发重置。
  const lastSyncedTableCodeRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const nextCode = initialTable?.code;
    if (lastSyncedTableCodeRef.current === nextCode) return;
    lastSyncedTableCodeRef.current = nextCode;
    setCurrentTable(initialTable);
  }, [initialTable]);

  // ===================== S2：真实审计账本 =====================
  // 采集器启动（幂等）+ 账本变更订阅（真实事件到达时刷新时间流）
  const [auditTick, setAuditTick] = useState(0);
  useEffect(() => {
    ensureCctvAuditCollector();
  }, []);
  useEffect(() => {
    if (!isOpen) return;
    return subscribeAudit(() => setAuditTick((t) => t + 1));
  }, [isOpen]);

  // S3：权限（未登录/骑手岗位直接拦截；后厨岗位仅见工序段）
  const perm = useMemo(() => currentCctvPermission(), [isOpen]);
  const [opsMessage, setOpsMessage] = useState<string | null>(null);

  /** 真实审计事件（按桌过滤）——有真事就用真事，没有才考虑演示兜底 */
  const realEvents = useMemo(
    () => (currentTable ? listAuditEntries({ tableCode: currentTable.code, limit: 300 }) : []),
    // auditTick 作为刷新信号（store 为外部可变源）
    [currentTable, auditTick]
  );

  /** 演示剧本帧（仅在 DEMO 模式且无真实事件时作为兜底） */
  const demoResult = useMemo(() => {
    if (!currentTable || !CCTV_DEMO_MODE || realEvents.length > 0) {
      return { frames: [] as CctvPlaybackFrame[], diagnostic: null as CctvDiagnosticReport | null };
    }
    return generatePlaybackFramesForTable(currentTable, session, orders, selectedBatch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTable, selectedBatch, realEvents.length]);

  /** 数据模式：real（真实事件）/ demo（演示剧本）/ empty（无任何数据） */
  const dataMode: 'real' | 'demo' | 'empty' =
    realEvents.length > 0 ? 'real' : demoResult.frames.length > 0 ? 'demo' : 'empty';

  const diagnostic = demoResult.diagnostic;

  /** Task 2：镜面订单状态 —— 从真实桌位数据构建（真实菜品/总额/出品状态） */
  const mirrorOrderState = useMemo<AuditMirrorOrderState | undefined>(() => {
    if (!currentTable) return undefined;
    const items = (currentTable.orderItems || []).map((it) => ({
      id: it.id || it.name,
      name: it.name,
      price: it.price,
      quantity: it.quantity,
      options: it.options,
      imageUrl: it.imageUrl,
      serveStatus: it.serveStatus,
      prepProgress: it.prepProgress
    }));
    const total = currentTable.totalAmount ?? items.reduce((sum, it) => sum + it.price * it.quantity, 0);
    return { items, totalAmount: total };
  }, [currentTable]);

  const frames = useMemo(() => {
    const raw = dataMode === 'real'
      ? buildFramesFromAuditEvents(realEvents, currentTable?.code || '', mirrorOrderState)
      : demoResult.frames;
    // S3：按角色裁剪可见工序段（后厨岗位仅 kitchen/anomaly）
    return filterFramesByPolicy(raw, perm);
  }, [dataMode, realEvents, demoResult.frames, currentTable?.code, perm]);

  const totalFrames = frames.length;
  const currentFrame = frames[currentFrameIndex] || frames[0];

  /**
   * REC 时钟（P0 修复）：不再用写死的 272 秒。
   *   DVR 模式 → 恒等于当前帧的 relativeSeconds（与时间轴严格一致，随帧走）
   *   LIVE 模式 → 从末帧时间起自行递增
   */
  const clockSeconds = (currentFrame?.relativeSeconds ?? 0) + (isLiveMode ? liveTick : 0);

  // ---- S3：查看留痕（打开 / 关闭）----
  useEffect(() => {
    if (!isOpen || !currentTable) return;
    recordCctvOp('open', currentTable.code, `数据模式 ${dataMode} · 可见工序 ${perm.visiblePhases ? perm.visiblePhases.join('/') : '全部'}`);
    return () => recordCctvOp('close', currentTable.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ---- S4：手动接管锁（LIVE 与人工回看互斥，避免索引被事件顶走）----
  const [liveTakeover, setLiveTakeover] = useState(false);

  // ---- 无障碍：初始焦点 / 焦点陷阱 / 关闭后焦点归还（P2）----
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const node = dialogRef.current;
    node?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !node) return;
      const focusables = node.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleTab);
    return () => {
      window.removeEventListener('keydown', handleTab);
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  // 监听键盘快捷键
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // 避免在 input 输入时误触发快捷键
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentFrameIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1));
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setIsFullscreen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, totalFrames, onClose]);

  // 回放时钟驱动
  useEffect(() => {
    if (!isPlaying || isLiveMode || totalFrames <= 1) return;

    const baseInterval = 1800; // 基准单帧时长 1.8 秒
    const interval = Math.max(200, Math.round(baseInterval / playbackSpeed));

    const timer = setInterval(() => {
      setCurrentFrameIndex((prev) => {
        if (prev >= totalFrames - 1) {
          if (isLooping) {
            return 0; // 自动循环到起点
          } else {
            setIsPlaying(false);
            return prev;
          }
        }
        return prev + 1;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isPlaying, isLiveMode, totalFrames, playbackSpeed, isLooping]);

  // 实时监视模式 (Live Mode)：
  //   · 真实数据模式 → 自动跟随最新事件（索引钉在末帧），由账本变更驱动
  //   · 演示模式 → 沿用事件触发步进
  //   · 手动接管锁（liveTakeover）期间一律不自动移动，避免人工回看被顶走
  useEffect(() => {
    if (!isOpen || !isLiveMode || liveTakeover) return;
    if (dataMode === 'real') {
      setCurrentFrameIndex(Math.max(0, totalFrames - 1));
      return;
    }

    const unsubs = [
      reactiveSyncBus.subscribe('TABLE_SESSION_MUTATED', (payload) => {
        if (!payload?.tableCode || payload.tableCode.toUpperCase() === currentTable.code.toUpperCase()) {
          // 移动端操作时，实时往前步进或刷新
          setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1));
        }
      }),
      reactiveSyncBus.subscribe('TABLE_LINK_REQUEST', () => {
        setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1));
      })
    ];

    // 实时录制时钟走字（仅 LIVE 模式；DVR 模式时钟跟随当前帧，不做每秒 setState）
    const liveClock = setInterval(() => {
      setLiveTick((s) => s + 1);
    }, 1000);

    return () => {
      unsubs.forEach((fn) => fn());
      clearInterval(liveClock);
    };
  }, [isOpen, isLiveMode, currentTable, totalFrames, liveTakeover, dataMode]);

  /** 离开 LIVE 模式时归零秒表，避免残留增量污染 DVR 时钟 */
  useEffect(() => {
    if (!isLiveMode) setLiveTick(0);
  }, [isLiveMode]);

  // 控制总线操作方法（P1：全部 useCallback，配合子组件 memo 化，杜绝无谓重渲染）
  const handleTogglePlay = useCallback(() => {
    if (isLiveMode) setIsLiveMode(false);
    setIsPlaying((prev) => !prev);
  }, [isLiveMode]);

  const handleStepNext = useCallback(() => {
    setLiveTakeover(true);
    setIsPlaying(false);
    setIsLiveMode(false);
    setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1));
  }, [totalFrames]);

  const handleStepPrev = useCallback(() => {
    setLiveTakeover(true);
    setIsPlaying(false);
    setIsLiveMode(false);
    setCurrentFrameIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleJumpToFirst = useCallback(() => {
    setLiveTakeover(true);
    setIsPlaying(false);
    setIsLiveMode(false);
    setCurrentFrameIndex(0);
  }, []);

  const handleJumpToLast = useCallback(() => {
    setLiveTakeover(true);
    setIsPlaying(false);
    setIsLiveMode(false);
    setCurrentFrameIndex(Math.max(0, totalFrames - 1));
  }, [totalFrames]);

  const handleSelectFrame = useCallback(
    (index: number) => {
      setLiveTakeover(true);
      setIsLiveMode(false);
      setCurrentFrameIndex(Math.max(0, Math.min(totalFrames - 1, index)));
    },
    [totalFrames]
  );

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setIsLiveMode(false);
    setCurrentFrameIndex(0);
    showToast?.('已重置到初始扫码开台帧');
  }, [showToast]);

  const handleTableChange = useCallback(
    (newTable: TableItem) => {
      setCurrentTable(newTable);
      setCurrentFrameIndex(0);
      setIsPlaying(false);
      onSelectTable?.(newTable);
      recordCctvOp('switch_table', newTable.code);
      showToast?.(`已切换至 ${newTable.code} 桌 CCTV 全景监视`);
    },
    [onSelectTable, showToast]
  );

  const handleToggleBatch = useCallback((b: 'main' | 'addon' | 'history') => {
    setSelectedBatch(b);
    setCurrentFrameIndex(0);
    setIsPlaying(false);
    showToast?.(`已切换至「${b === 'addon' ? '加单批次' : b === 'history' ? '历史翻台' : '首轮主单'}」时序时间轴`);
  }, [showToast]);

  const handleToggleLiveMode = useCallback((live: boolean) => {
    setIsLiveMode(live);
    if (live) {
      setLiveTakeover(false);
      setIsPlaying(false);
      setCurrentFrameIndex(Math.max(0, totalFrames - 1));
      setLiveTick(0);
      showToast?.('已接入食客移动端实时监视 (LIVE)');
    } else {
      showToast?.('已切换至时间轴历史回放 (DVR)');
    }
  }, [showToast, totalFrames]);

  const handleToggleSpeed = useCallback((speed: number) => {
    setPlaybackSpeed(speed);
    showToast?.(`已切换至 ${speed}x 回放倍速`);
  }, [showToast]);

  const handleToggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      showToast?.(prev ? '已关闭自动循环' : '已开启自动循环');
      return !prev;
    });
  }, [showToast]);

  // P0 守卫：桌位为空（调用方 tables 为空且无目标桌）时直接不渲染，避免 currentTable.code 崩溃
  if (!isOpen || !currentTable) return null;

  // S3 门禁：无查看权限（未登录会话 / 骑手岗位）→ 显示拦截页，不渲染任何桌台行为数据
  if (!perm.canView) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cctv-scrim">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="无审计查看权限"
          className="max-w-md w-full bg-cctv-surface-1 border border-cctv-line-shell rounded-2xl p-5 text-cctv-ink-1 space-y-3"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-cctv-warn">lock</span>
            <h2 className="text-sm font-bold">无审计查看权限</h2>
          </div>
          <p className="text-xs text-cctv-ink-3 leading-relaxed">
            {perm.reason || '当前岗位无权访问桌台行为审计（含顾客行为轨迹）。'}
          </p>
          <p className="text-[10px] text-cctv-ink-4">
            权限矩阵：店长/管理员=查看+导出+演示 · 收银员=本班次查看 · 后厨=仅工序段 · 骑手=禁入
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="deck-btn deck-btn-md deck-btn-secondary"
              aria-label="关闭"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {/* P1：全屏遮罩改为实色 scrim（去掉 backdrop-blur-md）—— 全屏模糊对集显收银机是持续 GPU 负担 */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-cctv-scrim overflow-hidden select-none">
        {/* 背景点击阻断 */}
        <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

        {/* 主工控大模态弹窗舱体 (Panoramic CCTV Modal Container) */}
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`桌台全景全链路点餐监控台 · ${currentTable.code} 桌`}
          tabIndex={-1}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 flex flex-col bg-cctv-surface-1 border border-cctv-line-shell shadow-2xl overflow-hidden outline-none transition duration-slow ${
            isFullscreen
              ? 'fixed inset-0 w-screen h-screen rounded-none'
              : 'w-[98vw] max-w-[1720px] h-[94vh] max-h-[1020px] rounded-2xl'
          }`}
        >
          {/* 1. 顶部 CCTV 状态与遥测机位条 */}
          <MemoHeader
            currentTable={currentTable}
            tables={tables}
            onSelectTable={handleTableChange}
            orderNo={currentTable.orderNo || 'UR-DIN-7078'}
            isLiveMode={isLiveMode}
            onToggleLiveMode={handleToggleLiveMode}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onClose={onClose}
            activeFrameTimeStr={currentFrame?.timeStr}
            currentElapsedFormatted={formatDuration(clockSeconds)}
            selectedBatch={selectedBatch}
            onChangeBatch={handleToggleBatch}
            isDemoData={dataMode === 'demo'}
          />

          {/* 2.5 审计作业条（S2/S3/S4）：数据模式 · 链校验 · 导出 */}
          <div className="shrink-0 px-4 py-1.5 bg-cctv-surface-2 border-b border-cctv-line-shell flex items-center gap-2 flex-wrap text-[11px]">
            <span
              className={`px-2 py-0.5 rounded font-bold border ${
                dataMode === 'real'
                  ? 'bg-cctv-ok/15 text-cctv-ok border-cctv-ok/40'
                  : dataMode === 'demo'
                  ? 'bg-cctv-warn/15 text-cctv-warn border-cctv-warn/40'
                  : 'bg-cctv-surface-5 text-cctv-ink-3 border-cctv-line-2'
              }`}
              role="status"
            >
              {dataMode === 'real'
                ? `真实审计事件（${realEvents.length} 条）`
                : dataMode === 'demo'
                ? '演示数据（非真实交易）'
                : '暂无审计记录'}
            </span>
            <button
              type="button"
              onClick={() => {
                const r = verifyAuditChain();
                const msg = r.ok
                  ? `审计链完整：共 ${r.total} 条，未见篡改`
                  : `审计链异常：第 #${r.brokenAtSeq} 条 ${r.reason || ''}`;
                recordCctvOp('verify', currentTable.code, msg);
                setOpsMessage(msg);
                showToast?.(msg);
              }}
              className="deck-btn deck-btn-xs deck-btn-ghost"
              aria-label="校验审计链完整性"
            >
              校验完整性
            </button>
            <button
              type="button"
              disabled={!perm.canExport}
              onClick={() => {
                const r = exportCctvAudit({ tableCode: currentTable.code, format: 'csv' });
                const msg = r.ok
                  ? `已导出 ${r.count} 条真实审计记录（链校验：${r.chainOk ? '通过' : '异常'}）`
                  : (r.error || '导出失败');
                setOpsMessage(msg);
                showToast?.(msg);
              }}
              className="deck-btn deck-btn-xs deck-btn-secondary"
              aria-label="导出审计记录（CSV）"
              title={perm.canExport ? '导出本桌真实审计记录（含链式校验列）' : (perm.reason || '当前角色无权导出')}
            >
              导出 CSV
            </button>
            <button
              type="button"
              disabled={!perm.canExport}
              onClick={async () => {
                const r = await archiveCctvAuditToCloud(currentTable.code);
                const msg = r.ok
                  ? `已归档 ${r.archived} 条至云端（${r.batches} 批）· 跨设备可查`
                  : (r.error || '云端归档失败');
                setOpsMessage(msg);
                showToast?.(msg);
              }}
              className="deck-btn deck-btn-xs deck-btn-secondary"
              aria-label="归档审计记录到云端"
              title={perm.canExport ? '归档本桌真实审计记录到 CloudBase（跨设备可查）' : (perm.reason || '当前角色无权归档')}
            >
              归档到云端
            </button>
            {!perm.canExport && (
              <span className="text-cctv-ink-4">导出/归档需店长及以上权限</span>
            )}
            {perm.visiblePhases && (
              <span className="text-cctv-warn/80">当前岗位仅可见：{perm.visiblePhases.join(' / ') || '无'}</span>
            )}
            {opsMessage && <span className="text-cctv-ink-2">{opsMessage}</span>}

            {/* 窄屏：左右两列降级为抽屉，此处提供切换入口（宽屏常驻三栏，不显示） */}
            {isNarrowDeck && (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setNarrowPane((p) => (p === 'left' ? null : 'left'))}
                  className={`deck-btn deck-btn-xs ${
                    narrowPane === 'left' ? 'deck-btn-primary' : 'deck-btn-secondary'
                  }`}
                  aria-pressed={narrowPane === 'left'}
                  title="展开/收起 · 多端遥测状态列"
                >
                  遥测列
                </button>
                <button
                  type="button"
                  onClick={() => setNarrowPane((p) => (p === 'right' ? null : 'right'))}
                  className={`deck-btn deck-btn-xs ${
                    narrowPane === 'right' ? 'deck-btn-primary' : 'deck-btn-secondary'
                  }`}
                  aria-pressed={narrowPane === 'right'}
                  title="展开/收起 · 全链路审计流"
                >
                  审计流
                </button>
              </div>
            )}
          </div>

          {/* 2. 主三栏核心工作台 (遥测状态列 + 镜面监视台 + 全链路审计流)
              窄屏：左右两列改为抽屉浮层（absolute），中列独占全部宽度，杜绝挤压裁切 */}
          <div className="flex-1 flex overflow-hidden min-h-0 relative">
            {/* 左列: 1. 遥测状态与多端会话列 */}
            {!isNarrowDeck ? (
              <MemoSidebar
                table={currentTable}
                session={session}
                diagnostic={diagnostic}
                currentFrame={currentFrame}
              />
            ) : narrowPane === 'left' ? (
              <div className="absolute inset-y-0 left-0 z-30 h-full shadow-2xl overflow-hidden">
                <MemoSidebar
                  table={currentTable}
                  session={session}
                  diagnostic={diagnostic}
                  currentFrame={currentFrame}
                />
              </div>
            ) : null}

            {/* 中列: 2. CCTV 用户端前置操作镜面监视台 (iPhone 15 Pro Max 视口沙盒) */}
            <MemoSimulator
              currentFrame={currentFrame}
              isLiveMode={isLiveMode}
              frameIndex={currentFrameIndex}
              totalFrames={totalFrames}
              onShowToast={showToast}
              tableCode={currentTable.code}
            />

            {/* 右列: 3. 毫秒级全链路审计时间流 */}
            {!isNarrowDeck ? (
              <MemoAuditStream
                frames={frames}
                currentFrameIndex={currentFrameIndex}
                onSelectFrame={handleSelectFrame}
                orderNo={currentTable.orderNo || 'UR-DIN-7078'}
              />
            ) : narrowPane === 'right' ? (
              <div className="absolute inset-y-0 right-0 z-30 h-full shadow-2xl overflow-hidden">
                <MemoAuditStream
                  frames={frames}
                  currentFrameIndex={currentFrameIndex}
                  onSelectFrame={handleSelectFrame}
                  orderNo={currentTable.orderNo || 'UR-DIN-7078'}
                />
              </div>
            ) : null}

            {/* 窄屏抽屉展开时的遮罩：点击空白处收起（不遮挡中列主操作区） */}
            {isNarrowDeck && narrowPane !== null && (
              <div
                className="absolute inset-0 z-20 bg-black/45"
                onClick={() => setNarrowPane(null)}
                aria-hidden="true"
              />
            )}
          </div>

          {/* 3. 监视器 DVR 交互控制总线 (Timeline Scrubber & Playback Controls) */}
          <MemoTimeline
            frames={frames}
            currentFrameIndex={currentFrameIndex}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onStepNext={handleStepNext}
            onStepPrev={handleStepPrev}
            onJumpToFirst={handleJumpToFirst}
            onJumpToLast={handleJumpToLast}
            onSelectFrame={handleSelectFrame}
            playbackSpeed={playbackSpeed}
            onChangeSpeed={handleToggleSpeed}
            isLooping={isLooping}
            onToggleLoop={handleToggleLoop}
            onReset={handleReset}
            isLiveMode={isLiveMode}
          />
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
