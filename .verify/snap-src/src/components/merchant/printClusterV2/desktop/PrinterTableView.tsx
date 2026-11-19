import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Coffee,
  Crosshair,
  Flame,
  Inbox,
  ListFilter,
  Printer,
  RotateCcw,
  Scissors,
  Search,
  Smartphone,
  Tag,
  TriangleAlert,
  VolumeX,
  X
} from 'lucide-react';
import type { PrinterNode } from '../source/types';

/* ===========================================================================
 * P1b · 桌面端高密度工控参数表 (Printer Table View)
 * ---------------------------------------------------------------------------
 * 设计意图：面向现场工程师的高密度工业参数表。
 *   ① 紧凑行高 + 吸顶表头（顶部 / 左侧双向吸附），一屏审读全部硬件工况；
 *   ② 每行最左侧为「状态色带导轨」，工况一眼可辨，且不做斑马纹（纯白底 + 细分隔线）；
 *   ③ 数值列右对齐 + tabular-nums，长文本 truncate 防溢出；
 *   ④ 每行 4 键快捷控制（出单 / 切刀 / 走纸 / 静音），onAction 未注入时整体保持惰性；
 *   ⑤ 单排一体化工具条：检索 + 工况筛选 + 命中统计 + 重置，全部为纯输入框与按钮（无原生 select）；
 *   ⑥ 列值一律取自节点真实字段（protocol / address / paperSpec / tempOrDarkness /
 *      strokeOrBattery / rollCountDesc / speedOrRssi / activeJob / baudRate / cutterMode），
 *      不做任何数值合成；type === 'slot' 的空闲槽位一律降级为静默占位，不出按钮、不伪造硬件数据。
 * 排版铁律：全程比例无衬线字体，零等宽字体。
 * =========================================================================== */

type NodeStatus = PrinterNode['status'];
type NodeType = PrinterNode['type'];
type ActionKey = 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer';
type StatusFilter = 'ALL' | NodeStatus;
type SortKey = 'name' | 'address' | 'paper' | 'status';
type SortDir = 'asc' | 'desc';
type ColumnId = 'node' | 'link' | 'spec' | 'paper' | 'stroke' | 'bus' | 'job' | 'status' | 'ops';

type IconType = React.ComponentType<{ className?: string }>;

interface StatusMeta {
  /** 中文短标签 */
  label: string;
  /** 状态机原始码（节点真实枚举，非合成） */
  code: string;
  /** 行首状态色带 */
  rail: string;
  /** 状态微标配色 */
  chip: string;
  /** 呼吸灯点 */
  dot: string;
  /** 排序权重：故障优先 */
  severity: number;
}

const STATUS_META: Record<NodeStatus, StatusMeta> = {
  OFFLINE: {
    label: '离线',
    code: 'OFFLINE',
    rail: 'bg-rose-500',
    chip: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    severity: 0
  },
  LOW_PAPER: {
    label: '缺纸',
    code: 'LOW PAPER',
    rail: 'bg-amber-500',
    chip: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
    severity: 1
  },
  GAP_LOCKED: {
    label: '间隙锁定',
    code: 'GAP LOCKED',
    rail: 'bg-violet-500',
    chip: 'bg-violet-50 text-violet-700 border-violet-200',
    dot: 'bg-violet-500',
    severity: 2
  },
  PRINTING: {
    label: '工作中',
    code: 'PRINTING',
    rail: 'bg-emerald-500',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    severity: 3
  },
  STANDBY: {
    label: '待命',
    code: 'STANDBY',
    rail: 'bg-neutral-300',
    chip: 'bg-neutral-50 text-neutral-600 border-neutral-200',
    dot: 'bg-neutral-400',
    severity: 4
  },
  UNBOUND: {
    label: '未绑定真实机',
    code: 'UNBOUND',
    rail: 'bg-neutral-200',
    chip: 'bg-neutral-100 text-neutral-500 border-neutral-200',
    dot: 'bg-amber-400',
    severity: 5
  },
  IDLE_SLOT: {
    label: '空闲槽位',
    code: 'IDLE',
    rail: 'bg-neutral-200',
    chip: 'bg-neutral-100 text-neutral-500 border-neutral-200',
    dot: 'bg-neutral-300',
    severity: 5
  }
};

const TYPE_META: Record<NodeType, { label: string; icon: IconType }> = {
  kitchen: { label: '后厨', icon: Flame },
  pos: { label: '收银', icon: Printer },
  drink: { label: '水吧', icon: Coffee },
  label: { label: '标签', icon: Tag },
  portable: { label: '便携', icon: Smartphone },
  slot: { label: '空闲槽位', icon: Inbox }
};

/** 数据可能来自 localStorage，做一次兜底取值，避免未知枚举导致渲染崩溃 */
const statusMetaOf = (status: NodeStatus): StatusMeta => STATUS_META[status] ?? STATUS_META.STANDBY;
const typeMetaOf = (type: NodeType) => TYPE_META[type] ?? TYPE_META.pos;
const isSlotNode = (node: PrinterNode): boolean => node.type === 'slot';

const ACTIONS: { key: ActionKey; label: string; title: string; icon: IconType }[] = [
  { key: 'printTest', label: '出单', title: '测试出单', icon: Printer },
  { key: 'resetCutter', label: '切刀', title: '切刀复位', icon: Scissors },
  { key: 'feedPaper', label: '走纸', title: '走纸定位', icon: ArrowDownToLine },
  { key: 'silenceBuzzer', label: '静音', title: '静音蜂鸣', icon: VolumeX }
];

interface ColumnDef {
  id: ColumnId;
  label: string;
  /** 可排序列：点击表头三态切换（升序 → 降序 → 传入顺序） */
  sortKey?: SortKey;
  /** 数值列：右对齐 + tabular-nums */
  numeric?: boolean;
  width: string;
}

const COLUMNS: ColumnDef[] = [
  { id: 'node', label: '节点 / 档口', sortKey: 'name', width: 'w-[200px]' },
  { id: 'link', label: '通信协议 / 地址', sortKey: 'address', width: 'w-[170px]' },
  { id: 'spec', label: '规格 / 温度', width: 'w-[150px]' },
  { id: 'paper', label: '耗材余量', sortKey: 'paper', numeric: true, width: 'w-[145px]' },
  { id: 'stroke', label: '机芯寿命 / 电量', numeric: true, width: 'w-[140px]' },
  { id: 'bus', label: '链路工况 / 波特率', width: 'w-[215px]' },
  { id: 'job', label: '当前任务', width: 'w-[110px]' },
  { id: 'status', label: '集群状态', sortKey: 'status', width: 'w-[155px]' },
  { id: 'ops', label: '快捷控制', width: 'w-[190px]' }
];

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'PRINTING', label: '工作中' },
  { key: 'STANDBY', label: '待命' },
  { key: 'LOW_PAPER', label: '缺纸' },
  { key: 'GAP_LOCKED', label: '间隙锁定' },
  { key: 'OFFLINE', label: '离线' },
  { key: 'IDLE_SLOT', label: '空闲槽位' }
];

export interface PrinterTableViewProps {
  nodes: PrinterNode[];
  selectedId?: string | null;
  onSelect?: (node: PrinterNode) => void;
  onAction?: (action: 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer', node: PrinterNode) => void;
}

export const PrinterTableView: React.FC<PrinterTableViewProps> = ({ nodes, selectedId, onSelect, onAction }) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

  const source = useMemo(() => (Array.isArray(nodes) ? nodes : []), [nodes]);

  /** 各工况命中基数，用于筛选胶囊计数 */
  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { ALL: source.length };
    for (const node of source) map[node.status] = (map[node.status] ?? 0) + 1;
    return map;
  }, [source]);

  const keyword = query.trim().toLowerCase();

  const visible = useMemo(() => {
    const matched = source.filter((node) => {
      if (statusFilter !== 'ALL' && node.status !== statusFilter) return false;
      if (!keyword) return true;
      return [node.name, node.address, node.protocol, node.tag, node.id, node.statusLabel].some((field) =>
        String(field ?? '').toLowerCase().includes(keyword)
      );
    });

    if (!sort) return matched;

    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      let delta = 0;
      switch (sort.key) {
        case 'name':
          delta = String(a.name ?? '').localeCompare(String(b.name ?? ''), 'zh-Hans-CN');
          break;
        case 'address':
          delta = String(a.address ?? '').localeCompare(String(b.address ?? ''));
          break;
        case 'paper':
          delta = (a.paperRemaining ?? 0) - (b.paperRemaining ?? 0);
          break;
        case 'status':
          delta = statusMetaOf(a.status).severity - statusMetaOf(b.status).severity;
          break;
      }
      if (delta === 0) delta = String(a.name ?? '').localeCompare(String(b.name ?? ''), 'zh-Hans-CN');
      return delta * dir;
    });
  }, [source, statusFilter, keyword, sort]);

  const stats = useMemo(() => {
    const hardware = source.filter((node) => !isSlotNode(node));
    return {
      hardware: hardware.length,
      online: hardware.filter((node) => node.status !== 'OFFLINE').length,
      fault: hardware.filter((node) => node.status === 'LOW_PAPER' || node.status === 'GAP_LOCKED').length,
      offline: hardware.filter((node) => node.status === 'OFFLINE').length,
      slots: source.filter(isSlotNode).length
    };
  }, [source]);

  const selectedNode = useMemo(
    () => (selectedId ? source.find((node) => node.id === selectedId) ?? null : null),
    [source, selectedId]
  );

  const dirty = keyword !== '' || statusFilter !== 'ALL' || sort !== null;

  const resetAll = () => {
    setQuery('');
    setStatusFilter('ALL');
    setSort(null);
  };

  /** 三态排序：升序 → 降序 → 恢复传入顺序 */
  const toggleSort = (key: SortKey) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const renderCell = (node: PrinterNode, col: ColumnDef): React.ReactNode => {
    const slot = isSlotNode(node);
    const meta = statusMetaOf(node.status);
    const typeMeta = typeMetaOf(node.type);
    const isEmpty = <span className="text-neutral-300">—</span>;

    switch (col.id) {
      case 'node': {
        const TypeIcon = typeMeta.icon;
        const selected = selectedId != null && node.id === selectedId;
        return (
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-[3px] flex items-center justify-center shrink-0 ${
                slot ? 'border border-dashed border-neutral-300 text-neutral-400' : 'bg-neutral-100 text-neutral-700'
              }`}
              aria-hidden
            >
              <TypeIcon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className={`text-[12px] truncate ${
                    slot ? 'font-bold text-neutral-400' : selected ? 'font-black text-sky-950' : 'font-bold text-neutral-900'
                  }`}
                  title={node.name}
                >
                  {node.name}
                </span>
                {selected ? <Crosshair className="w-3 h-3 text-sky-600 shrink-0" aria-hidden /> : null}
              </div>
              {/* 空闲槽位不输出任何硬件标识（tag 亦屏蔽），只保留节点类别，确保空槽行零硬件数据 */}
              <div className="text-[10px] text-neutral-400 truncate">{slot ? typeMeta.label : `${typeMeta.label} · ${node.tag}`}</div>
            </div>
          </div>
        );
      }

      case 'link':
        if (slot) return isEmpty;
        return (
          <div className="min-w-0">
            <span className="inline-block max-w-full truncate px-1.5 py-0.5 rounded-[2px] bg-neutral-100 border border-neutral-200 text-[10px] font-bold text-neutral-600">
              {node.protocol}
            </span>
            <div className="mt-0.5 text-[11px] text-neutral-500 tabular-nums truncate" title={node.address}>
              {node.address}
            </div>
          </div>
        );

      case 'spec':
        if (slot) return isEmpty;
        return (
          <div className="min-w-0">
            <div className="text-[11px] text-neutral-800 truncate" title={node.paperSpec}>
              {node.paperSpec}
            </div>
            <div className="mt-0.5 text-[10px] text-neutral-400 truncate" title={node.tempOrDarkness}>
              {node.tempOrDarkness}
            </div>
          </div>
        );

      case 'paper': {
        if (slot) {
          return (
            <div className="flex flex-col items-end gap-1">
              {isEmpty}
              <span className="block w-full h-1.5 rounded-full border border-dashed border-neutral-200" aria-hidden />
            </div>
          );
        }
        const percent = Math.max(0, Math.min(100, node.paperRemaining ?? 0));
        const low = node.status === 'LOW_PAPER';
        const barColor = low ? 'bg-amber-500' : node.status === 'OFFLINE' ? 'bg-rose-500' : 'bg-emerald-500';
        return (
          <div className="min-w-0">
            <div className="flex items-center justify-end gap-1.5 text-[11px] min-w-0">
              <span className={`truncate ${low ? 'font-bold text-amber-700' : 'text-neutral-500'}`}>{node.rollCountDesc}</span>
              <span className={`font-bold tabular-nums shrink-0 ${low ? 'text-amber-700' : 'text-neutral-900'}`}>{percent}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${barColor}`}
                initial={{ width: 0 }}
                animate={{ width: `${percent}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              />
            </div>
            <div className="mt-0.5 text-[10px] text-neutral-400 truncate text-right">{node.paperRemainingText}</div>
          </div>
        );
      }

      case 'stroke':
        if (slot) return isEmpty;
        return (
          <div className="text-[11px] font-bold text-neutral-900 tabular-nums truncate text-right" title={node.strokeOrBattery}>
            {node.strokeOrBattery}
          </div>
        );

      case 'bus':
        if (slot) return isEmpty;
        return (
          <div className="min-w-0">
            <div className="text-[11px] text-neutral-700 truncate" title={node.speedOrRssi}>
              {node.speedOrRssi}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px] text-neutral-400 min-w-0">
              <span className="shrink-0">
                波特率 <span className="tabular-nums font-bold text-neutral-600">{node.baudRate ?? '—'}</span>
              </span>
              <span className="text-neutral-300 shrink-0">·</span>
              <span className="truncate">{node.cutterMode ?? '—'}</span>
            </div>
          </div>
        );

      case 'job':
        if (slot) return isEmpty;
        if (!node.activeJob) return isEmpty;
        return (
          <span className="inline-block max-w-full truncate px-1.5 py-0.5 rounded-[2px] bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold tabular-nums">
            {node.activeJob}
          </span>
        );

      case 'status':
        return (
          <div className={`flex flex-col items-start gap-0.5 ${slot ? 'opacity-70' : ''}`}>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold whitespace-nowrap ${meta.chip}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden />
              {meta.code}
            </span>
            <span className="text-[10px] text-neutral-400 truncate max-w-full" title={node.statusLabel}>
              {node.statusLabel}
            </span>
          </div>
        );

      case 'ops':
        if (slot) {
          return (
            <span className="inline-flex items-center gap-1 text-[10px] text-neutral-400 whitespace-nowrap">
              <Inbox className="w-3 h-3 shrink-0" aria-hidden />
              空闲槽位 · 无可控硬件
            </span>
          );
        }
        return (
          <div className="inline-flex items-center gap-1">
            {ACTIONS.map((action) => {
              const ActionIcon = action.icon;
              const hot = action.key === 'silenceBuzzer' && node.isBuzzerActive === true;
              return (
                <button
                  key={action.key}
                  type="button"
                  disabled={!onAction}
                  aria-label={`${node.name} · ${action.title}`}
                  title={onAction ? action.title : '未接线：操作回调未注入'}
                  onClick={(event) => {
                    event.stopPropagation();
                    onAction?.(action.key, node);
                  }}
                  className={`h-7 px-1.5 inline-flex items-center gap-1 rounded-[3px] border text-[11px] font-bold whitespace-nowrap cursor-pointer touch-manipulation transition-colors disabled:opacity-40 ${
                    hot
                      ? 'border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900'
                  }`}
                >
                  <ActionIcon className="w-3 h-3 shrink-0" />
                  {action.label}
                </button>
              );
            })}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="rounded-[3px] border border-neutral-200 bg-white overflow-hidden">
      {/* ---------- 单排一体化工具条：检索 / 工况筛选 / 命中统计 / 重置 ---------- */}
      <div className="flex flex-nowrap items-center justify-between gap-2 h-11 px-2 border-b border-neutral-200 bg-white">
        <div className="flex flex-nowrap items-center gap-2 min-w-0">
          {/* 防视口放大铁律：输入控件基准字号恒为 16px */}
          <div className="relative shrink-0">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none" aria-hidden />
            <input
              type="text"
              inputMode="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="检索档口 / 地址 / 协议"
              aria-label="检索档口名称、地址或通信协议"
              style={{ fontSize: '16px' }}
              className="h-8 w-[236px] pl-7 pr-9 rounded-[3px] border border-neutral-200 bg-white text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900/10 touch-manipulation"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空检索"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded-[3px] text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer touch-manipulation transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            ) : null}
          </div>

          <span className="w-px h-4 bg-neutral-200 shrink-0" aria-hidden />

          <div className="flex flex-nowrap items-center gap-1 min-w-0 overflow-x-auto">
            <ListFilter className="w-3.5 h-3.5 text-neutral-400 shrink-0" aria-hidden />
            {STATUS_FILTERS.map((filter) => {
              const active = statusFilter === filter.key;
              const meta = filter.key === 'ALL' ? null : statusMetaOf(filter.key);
              return (
                <button
                  key={filter.key}
                  type="button"
                  onClick={() => setStatusFilter(filter.key)}
                  aria-pressed={active}
                  className={`h-7 px-2 inline-flex items-center gap-1 rounded-[3px] border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation transition-colors ${
                    active
                      ? 'bg-white text-neutral-950 border-neutral-900 ring-1 ring-neutral-900/10'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50 hover:text-neutral-900 hover:border-neutral-300'
                  }`}
                >
                  {meta ? <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden /> : null}
                  {filter.label}
                  <span className="text-[10px] font-bold tabular-nums text-neutral-400">{statusCounts[filter.key] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0">
          <span className="text-[11px] text-neutral-500 whitespace-nowrap tabular-nums">
            命中 <span className="font-bold text-neutral-900">{visible.length}</span> / {source.length}
          </span>
          {selectedNode ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-sky-700 whitespace-nowrap max-w-[170px]">
              <Crosshair className="w-3 h-3 shrink-0" aria-hidden />
              <span className="truncate font-bold">{selectedNode.name}</span>
            </span>
          ) : null}
          <button
            type="button"
            onClick={resetAll}
            disabled={!dirty}
            className="h-7 px-2 inline-flex items-center gap-1 rounded-[3px] border border-neutral-200 bg-white text-[11px] font-bold text-neutral-600 whitespace-nowrap cursor-pointer touch-manipulation transition-colors hover:bg-neutral-50 hover:text-neutral-900 hover:border-neutral-300 disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" aria-hidden />
            重置
          </button>
        </div>
      </div>

      {/* ---------- 高密度参数表：吸顶表头 + 左列吸附 ---------- */}
      <div className="overflow-auto max-h-[64vh]">
        <table className="w-full min-w-[1475px] table-fixed border-collapse text-[11px]">
          <thead>
            <tr>
              {COLUMNS.map((col) => {
                const active = sort?.key === col.sortKey && col.sortKey !== undefined;
                const dir = active ? sort?.dir : undefined;
                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`sticky top-0 bg-neutral-50 border-b border-neutral-200 px-2 py-0 text-[10px] font-bold text-neutral-500 whitespace-nowrap ${col.width} ${
                      col.id === 'node' ? 'left-0 z-30 pl-3 text-left' : 'z-20'
                    } ${col.numeric ? 'text-right' : col.id === 'node' ? '' : 'text-left'}`}
                  >
                    {col.sortKey ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.sortKey as SortKey)}
                        title={`按「${col.label}」排序`}
                        className={`h-8 inline-flex items-center gap-1 cursor-pointer touch-manipulation bg-transparent border-0 p-0 text-[10px] font-bold whitespace-nowrap transition-colors ${
                          col.numeric ? 'flex-row-reverse' : ''
                        } ${active ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-900'}`}
                      >
                        {col.label}
                        {active ? (
                          <motion.span
                            className="inline-flex shrink-0"
                            animate={{ rotate: dir === 'desc' ? 180 : 0 }}
                            transition={{ duration: 0.16, ease: 'easeOut' }}
                            aria-hidden
                          >
                            <ChevronUp className="w-3 h-3" />
                          </motion.span>
                        ) : (
                          <ChevronsUpDown className="w-3 h-3 shrink-0 opacity-50" aria-hidden />
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex items-center h-8">{col.label}</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-neutral-100">
            {visible.map((node) => {
              const slot = isSlotNode(node);
              const meta = statusMetaOf(node.status);
              const selected = selectedId != null && node.id === selectedId;
              return (
                <tr
                  key={node.id}
                  aria-selected={selected}
                  onClick={onSelect ? () => onSelect(node) : undefined}
                  /* 行底色一律不透明：左列吸附依赖 bg-inherit 继承，半透明会让横向滚动内容透出 */
                  className={`transition-colors ${onSelect ? 'cursor-pointer' : ''} ${
                    selected ? 'bg-sky-50' : slot ? 'bg-neutral-50 hover:bg-neutral-100' : 'bg-white hover:bg-neutral-50'
                  }`}
                >
                  {COLUMNS.map((col) => (
                    <td
                      key={col.id}
                      className={`align-middle px-2 py-1.5 ${
                        col.id === 'node' ? 'relative sticky left-0 z-10 bg-inherit pl-3' : ''
                      } ${col.numeric ? 'text-right' : col.id === 'ops' ? 'text-right pr-3' : 'text-left'}`}
                    >
                      {col.id === 'node' ? (
                        <span
                          aria-hidden
                          className={`absolute left-0 top-0 bottom-0 w-[3px] ${meta.rail} ${slot ? 'opacity-70' : ''}`}
                        />
                      ) : null}
                      {renderCell(node, col)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>

        <AnimatePresence initial={false}>
          {visible.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="flex flex-col items-center justify-center gap-1.5 py-10"
            >
              <Search className="w-5 h-5 text-neutral-300" aria-hidden />
              <p className="text-[12px] font-bold text-neutral-700">未匹配到硬件节点</p>
              <p className="text-[10px] text-neutral-400">请调整检索关键词或工况筛选条件</p>
              <button
                type="button"
                onClick={resetAll}
                className="mt-1 h-7 px-2.5 inline-flex items-center gap-1 rounded-[3px] border border-neutral-200 bg-white text-[11px] font-bold text-neutral-700 whitespace-nowrap cursor-pointer touch-manipulation transition-colors hover:bg-neutral-50 hover:text-neutral-900"
              >
                <RotateCcw className="w-3 h-3" aria-hidden />
                清除全部筛选
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* ---------- 页脚工况汇总 ---------- */}
      <div className="flex flex-nowrap items-center justify-between gap-2 h-8 px-2 border-t border-neutral-200 bg-white text-[10px] text-neutral-500">
        <div className="flex flex-nowrap items-center gap-3 min-w-0 overflow-x-auto">
          <span className="whitespace-nowrap">
            硬件节点 <span className="font-bold tabular-nums text-neutral-900">{stats.hardware}</span>
          </span>
          <span className="whitespace-nowrap">
            在线 <span className="font-bold tabular-nums text-emerald-700">{stats.online}</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            {stats.fault > 0 ? <TriangleAlert className="w-3 h-3 text-amber-500 shrink-0" aria-hidden /> : null}
            工况告警 <span className="font-bold tabular-nums text-amber-700">{stats.fault}</span>
          </span>
          <span className="whitespace-nowrap">
            离线 <span className="font-bold tabular-nums text-rose-700">{stats.offline}</span>
          </span>
          <span className="whitespace-nowrap">
            空闲槽位 <span className="font-bold tabular-nums text-neutral-700">{stats.slots}</span>
          </span>
        </div>
        <span className="whitespace-nowrap shrink-0 text-neutral-400">点击行选中节点 · 点击表头排序 · 色带为工况导轨</span>
      </div>
    </div>
  );
};

export default PrinterTableView;
