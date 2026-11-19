import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  Eraser,
  ListFilter,
  Radio,
  RotateCcw,
  Search,
  X
} from 'lucide-react';
import type { TelemetryLog } from '../source/types';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * P1b · 底部常驻工业遥测总线控制台 (INDUSTRIAL TELEMETRY BUS CONSOLE)
 * ─────────────────────────────────────────────────────────────────────────────
 * 设计约定：
 *   ① 折叠态 = 38px 单行总线条（标题 + 报文条数 + 最新一条报文 + 展开/清空）；
 *   ② 展开态 = 底部抽屉（约 240–320px），报文「最新在上」倒序渲染；
 *   ③ 面板底色 #18191b 深色工业底 + 浅色正文；数字统一 tabular-nums 对齐；
 *   ④ 全局排版铁律：本文件禁用任何机械等宽字体，统一采用现代比例无衬线族，
 *      数字对齐一律通过 tabular-nums 实现。
 *
 * 受控契约：`logs` 由父级完全持有，本组件只读；「清空」为本地清屏（隐藏当前报文），
 *          不破坏父级环形缓冲区，可一键「恢复显示」。
 */

/** 标签筛选哨兵：全部标签 */
const ALL_TAGS = '__ALL_TAGS__';

/** tagColor 缺省值（父级未指定时的工业绿） */
const DEFAULT_TAG_COLOR = 'text-emerald-400';

/** 跟随最新的判定阈值：滚动偏离顶部超过该像素即视为「用户正在回看历史」 */
const FOLLOW_EDGE_PX = 8;

/** 报文自增序号：与时间戳、随机尾缀共同保证 id 唯一 */
let logSeq = 0;

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/**
 * 构造一条遥测报文：自动生成唯一 id 与 HH:mm:ss（24 小时制）时间戳。
 * 调用方只需给业务标签与正文，颜色可与 `tagColor` 语义令牌对齐（如 'text-emerald-400'）。
 */
export function makeLog(
  tag: string,
  message: string,
  tagColor: string = DEFAULT_TAG_COLOR
): TelemetryLog {
  logSeq += 1;
  const now = new Date();
  return {
    id: `tl-${now.getTime().toString(36)}-${logSeq.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`,
    timestamp: `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`,
    tag,
    tagColor,
    message
  };
}

/**
 * 有界环形缓冲区：默认保留最近 200 条报文，溢出时丢弃最旧的一条。
 * `push` / `clear` 引用恒定（useCallback），可安全放入任意依赖数组。
 * 本 hook 不创建任何定时器、订阅或动画帧，因此不存在定时器泄漏路径。
 */
export function useTelemetryLogs(limit: number = 200): {
  logs: TelemetryLog[];
  push: (tag: string, message: string, tagColor?: string) => void;
  clear: () => void;
} {
  const cap = Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : 200;
  const capRef = useRef<number>(cap);
  const [logs, setLogs] = useState<TelemetryLog[]>([]);

  // 水位变化时同步阈值，并把已经超出的历史报文裁掉，保证缓冲区始终有界
  useEffect(() => {
    capRef.current = cap;
    setLogs((prev) => (prev.length > cap ? prev.slice(prev.length - cap) : prev));
  }, [cap]);

  const push = useCallback((tag: string, message: string, tagColor?: string) => {
    setLogs((prev) => {
      const watermark = capRef.current;
      const kept = prev.length >= watermark ? prev.slice(prev.length - watermark + 1) : prev;
      return [...kept, makeLog(tag, message, tagColor)];
    });
  }, []);

  const clear = useCallback(() => {
    setLogs([]);
  }, []);

  return { logs, push, clear };
}

export interface TelemetryConsoleProps {
  logs: TelemetryLog[];
  /** 折叠态高度 38px；展开态抽屉 */
  collapsible?: boolean;
  className?: string;
}

export const TelemetryConsole: React.FC<TelemetryConsoleProps> = ({
  logs,
  collapsible = true,
  className = ''
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(true);
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  const [activeTag, setActiveTag] = useState<string>(ALL_TAGS);
  const [query, setQuery] = useState<string>('');
  const [clearedIds, setClearedIds] = useState<Set<string>>(() => new Set<string>());

  const scrollRef = useRef<HTMLDivElement | null>(null);

  // collapsible=false 时强制常驻展开态，杜绝折叠状态漂移
  useEffect(() => {
    if (!collapsible) setIsCollapsed(false);
  }, [collapsible]);

  const isExpanded = collapsible ? !isCollapsed : true;

  /** 标签字典：按出现顺序去重，并记住每个标签自带的颜色与条数 */
  const tagStats = useMemo(() => {
    const map = new Map<string, { color: string; count: number }>();
    for (const log of logs) {
      const hit = map.get(log.tag);
      if (hit) hit.count += 1;
      else map.set(log.tag, { color: log.tagColor || DEFAULT_TAG_COLOR, count: 1 });
    }
    return map;
  }, [logs]);

  const tagList = useMemo(() => Array.from(tagStats.entries()), [tagStats]);

  /** 已被本地清屏隐藏、但父级缓冲区仍在保留的报文条数 */
  const clearedCount = useMemo(
    () => logs.reduce((sum, log) => (clearedIds.has(log.id) ? sum + 1 : sum), 0),
    [logs, clearedIds]
  );

  /** 可见报文：清屏过滤 → 标签过滤 → 关键字过滤（保持时间升序） */
  const visibleLogs = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const out: TelemetryLog[] = [];
    for (const log of logs) {
      if (clearedIds.has(log.id)) continue;
      if (activeTag !== ALL_TAGS && log.tag !== activeTag) continue;
      if (keyword) {
        const haystack = `${log.timestamp} ${log.tag} ${log.message}`.toLowerCase();
        if (!haystack.includes(keyword)) continue;
      }
      out.push(log);
    }
    return out;
  }, [logs, clearedIds, activeTag, query]);

  /** 最新在上：抽屉内一律倒序渲染 */
  const orderedLogs = useMemo(() => visibleLogs.slice().reverse(), [visibleLogs]);

  const latestLog = logs.length > 0 ? logs[logs.length - 1] : undefined;
  const isFiltering = activeTag !== ALL_TAGS || query.trim().length > 0;
  const allCleared = logs.length > 0 && clearedCount >= logs.length;

  // 自动跟随：新报文进入后把滚动条钉在「最新」（顶部）
  useEffect(() => {
    if (!isExpanded || !autoFollow) return;
    const el = scrollRef.current;
    if (el && el.scrollTop !== 0) el.scrollTop = 0;
  }, [orderedLogs, autoFollow, isExpanded]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    // 顶部即最新：一旦用户向下回看历史，立即暂停自动跟随
    setAutoFollow(el.scrollTop <= FOLLOW_EDGE_PX);
  }, []);

  const backToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = 0;
    setAutoFollow(true);
  }, []);

  const toggleCollapse = useCallback(() => {
    if (!collapsible) return;
    setIsCollapsed((prev) => !prev);
  }, [collapsible]);

  /** 本地清屏：隐藏当前全部报文（父级缓冲区不受影响，可恢复） */
  const clearScreen = useCallback(() => {
    setClearedIds(new Set(logs.map((log) => log.id)));
    setActiveTag(ALL_TAGS);
    setQuery('');
  }, [logs]);

  const restoreScreen = useCallback(() => {
    setClearedIds(new Set<string>());
  }, []);

  const resetFilters = useCallback(() => {
    setActiveTag(ALL_TAGS);
    setQuery('');
  }, []);

  return (
    <div
      className={`w-full overflow-hidden rounded-[3px] border border-neutral-200/80 bg-[#18191b] text-neutral-200 shadow-2xs ${className}`}
    >
      {/* ── 顶栏：折叠态即 38px 单行总线总线条 ───────────────────────────── */}
      <div className="flex h-[38px] w-full items-center gap-2 border-b border-white/[0.07] px-2.5">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>

        <span className="flex min-w-0 shrink items-center gap-1.5 text-[11px] font-bold tracking-wide whitespace-nowrap text-neutral-100">
          <Radio size={13} className="shrink-0 text-emerald-400" />
          <span className="truncate">遥测总线 · TELEMETRY CONSOLE</span>
        </span>

        <span className="flex h-[18px] shrink-0 items-center rounded-[3px] border border-white/10 bg-white/[0.07] px-1.5 text-[10px] font-bold tabular-nums whitespace-nowrap text-neutral-300">
          {logs.length} 条
        </span>

        {isExpanded ? (
          <span className="hidden min-w-0 flex-1 items-center gap-2 overflow-hidden text-[10px] whitespace-nowrap md:flex">
            <ListFilter size={11} className="shrink-0 text-neutral-500" />
            <span className="shrink-0 tabular-nums text-neutral-500">
              显示 {orderedLogs.length} / {logs.length} 条
            </span>
            {isFiltering && (
              <span className="shrink-0 text-amber-400">已启用筛选</span>
            )}
            <span className={`shrink-0 font-bold ${autoFollow ? 'text-emerald-400' : 'text-amber-400'}`}>
              {autoFollow ? '跟随最新' : '已暂停跟随'}
            </span>
          </span>
        ) : (
          <span className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-[10px] whitespace-nowrap sm:flex">
            {latestLog ? (
              <>
                <span className="shrink-0 tabular-nums text-neutral-500">[{latestLog.timestamp}]</span>
                <span
                  className={`shrink-0 font-bold ${latestLog.tagColor || DEFAULT_TAG_COLOR}`}
                >
                  {latestLog.tag}
                </span>
                <span className="min-w-0 flex-1 truncate text-neutral-300">{latestLog.message}</span>
              </>
            ) : (
              <span className="truncate text-neutral-500">缓冲区为空 · 等待打印机事件帧…</span>
            )}
          </span>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {isExpanded && !autoFollow && (
            <button
              type="button"
              onClick={backToLatest}
              title="回到最新报文并恢复自动跟随"
              className="flex h-[26px] cursor-pointer items-center gap-1 rounded-[3px] border border-amber-500/40 bg-amber-500/10 px-2 text-[11px] font-bold whitespace-nowrap text-amber-300 transition-colors hover:bg-amber-500/20"
            >
              <ArrowUpToLine size={12} className="shrink-0" />
              回到最新
            </button>
          )}

          <button
            type="button"
            onClick={clearScreen}
            title="清屏：仅隐藏当前报文，不破坏父级缓冲区"
            className="flex h-[26px] cursor-pointer items-center gap-1 rounded-[3px] border border-white/10 bg-white/[0.04] px-2 text-[11px] font-bold whitespace-nowrap text-neutral-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
          >
            <Eraser size={12} className="shrink-0" />
            清空
          </button>

          {collapsible && (
            <button
              type="button"
              onClick={toggleCollapse}
              title={isExpanded ? '收起为 38px 总线条' : '展开报文抽屉'}
              className={`flex h-[26px] cursor-pointer items-center gap-1 rounded-[3px] border px-2 text-[11px] font-bold whitespace-nowrap transition-colors ${
                isExpanded
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-white/10 bg-white/[0.04] text-neutral-300 hover:border-emerald-500/40 hover:text-emerald-300'
              }`}
            >
              {isExpanded ? (
                <ChevronDown size={12} className="shrink-0" />
              ) : (
                <ChevronUp size={12} className="shrink-0" />
              )}
              {isExpanded ? '收起' : '展开'}
            </button>
          )}
        </div>
      </div>

      {/* ── 展开态：报文抽屉（筛选工具条 + 内部可滚动报文区） ─────────────── */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            key="telemetry-bus-drawer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            {/* 筛选工具条：标签药丸（纯按钮，禁用原生下拉）+ 关键字检索 */}
            <div className="flex items-center gap-2 border-b border-white/[0.07] bg-[#141517] px-2.5 py-2">
              <span className="flex h-8 shrink-0 items-center gap-1.5 text-[11px] font-bold whitespace-nowrap text-neutral-400">
                <ListFilter size={13} className="shrink-0 text-emerald-400" />
                标签筛选
              </span>

              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setActiveTag(ALL_TAGS)}
                  className={`flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 text-[11px] font-bold whitespace-nowrap transition-colors ${
                    activeTag === ALL_TAGS
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 bg-white/[0.03] text-neutral-400 hover:border-white/20 hover:text-neutral-200'
                  }`}
                >
                  全部
                  <span className="tabular-nums opacity-70">{logs.length}</span>
                </button>

                {tagList.map(([tag, meta]) => {
                  const isActive = activeTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(isActive ? ALL_TAGS : tag)}
                      title={`仅显示「${tag}」标签报文`}
                      className={`flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 text-[11px] font-bold whitespace-nowrap transition-colors ${
                        isActive
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                      }`}
                    >
                      <span className={meta.color}>{tag}</span>
                      <span className="tabular-nums text-neutral-500">{meta.count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border border-white/10 bg-[#18191b] px-2 transition-colors focus-within:border-emerald-500/60">
                <Search size={12} className="shrink-0 text-neutral-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="检索报文关键字…"
                  spellCheck={false}
                  aria-label="检索报文关键字"
                  className="h-full w-[168px] min-w-0 touch-manipulation border-0 bg-transparent text-neutral-200 outline-none placeholder:text-neutral-600 lg:w-[210px]"
                  style={{ fontSize: '16px' }}
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    title="清除检索关键字"
                    aria-label="清除检索关键字"
                    className="shrink-0 cursor-pointer rounded-[3px] p-0.5 text-neutral-500 transition-colors hover:text-neutral-200"
                  >
                    <X size={12} className="shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* 报文区：最新在上，内部独立滚动，max-h + overflow-y-auto */}
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="max-h-[264px] min-h-[200px] space-y-[2px] overflow-y-auto overscroll-contain scrollbar-none px-2 py-1.5"
            >
              {orderedLogs.length > 0 ? (
                orderedLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-2 rounded-[3px] px-1.5 py-[3px] leading-relaxed transition-colors hover:bg-white/[0.045]"
                  >
                    <span className="shrink-0 text-[11px] tabular-nums text-neutral-500">
                      [{log.timestamp}]
                    </span>
                    <span className="mt-[1px] inline-flex shrink-0 items-center rounded-[3px] bg-white/[0.07] px-1.5">
                      <span
                        className={`text-[10px] font-bold tracking-tight whitespace-nowrap ${
                          log.tagColor || DEFAULT_TAG_COLOR
                        }`}
                      >
                        {log.tag}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 text-[11px] break-all text-neutral-200">
                      {log.message}
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex h-[188px] flex-col items-center justify-center gap-2 text-center">
                  <Activity size={18} className="text-neutral-600" />
                  <p className="px-4 text-[11px] font-bold text-neutral-500">
                    {logs.length === 0
                      ? '遥测缓冲区为空 · 等待打印机事件帧…'
                      : allCleared
                        ? `已清屏隐藏 ${clearedCount} 条报文 · 新报文将继续接入`
                        : '无匹配报文 · 请调整标签或关键字'}
                  </p>
                  {allCleared && (
                    <button
                      type="button"
                      onClick={restoreScreen}
                      className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[3px] border border-white/10 bg-white/[0.04] px-3 text-[11px] font-bold whitespace-nowrap text-neutral-300 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
                    >
                      <RotateCcw size={12} className="shrink-0" />
                      恢复显示
                    </button>
                  )}
                  {!allCleared && logs.length > 0 && isFiltering && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[3px] border border-white/10 bg-white/[0.04] px-3 text-[11px] font-bold whitespace-nowrap text-neutral-300 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
                    >
                      <RotateCcw size={12} className="shrink-0" />
                      重置筛选
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TelemetryConsole;
