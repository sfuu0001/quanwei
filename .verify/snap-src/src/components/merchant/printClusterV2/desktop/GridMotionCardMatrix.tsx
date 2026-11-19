import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  Bell,
  Bluetooth,
  FileText,
  Network,
  Printer,
  Scissors,
  TriangleAlert as AlertTriangle,
  Usb,
  Wifi,
  Zap
} from 'lucide-react';
import type { PrinterNode } from '../source/types';

/**
 * P1b · 桌面端工业节点矩阵 (Grid Motion Card Matrix)
 * ---------------------------------------------------------------------------
 * 设计语言：工业硬件节点矩阵 —— 高密度、精密、暗色点缀的工控台。
 * 数据契约：与 source/ 视觉版完全对齐（PrinterNode），但卡片本体是本文件内
 *           自包含的紧凑节点卡，不再复用 source/ 的翻页大卡。
 * 硬件操作：`onAction` 为可选；P1 阶段父级不传入时四个按键依然渲染但一律 inert，
 *           待 P2 统一接入真实 ESC/POS 指令后自动激活。
 */

export interface GridMotionCardMatrixProps {
  nodes: PrinterNode[];
  selectedId?: string | null;
  onSelect?: (node: PrinterNode) => void;
  onAction?: (
    action: 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer',
    node: PrinterNode
  ) => void;
}

type ActionKey = 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer';

interface StatusTone {
  /** 状态芯片中文短标 */
  label: string;
  /** 芯片容器：底色 + 文字 + 细边框 */
  chip: string;
  /** 芯片呼吸点 */
  dot: string;
  /** 纸量进度条填充 */
  bar: string;
  /** 关键数值强调色 */
  text: string;
  /** 卡片左侧 2px 工况色标 */
  accent: string;
}

const STATUS_TONE: Record<PrinterNode['status'], StatusTone> = {
  PRINTING: {
    label: '工作中',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-300/80',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    text: 'text-emerald-700',
    accent: 'bg-emerald-500'
  },
  STANDBY: {
    label: '待命中',
    chip: 'bg-sky-50 text-sky-700 border-sky-300/80',
    dot: 'bg-sky-500',
    bar: 'bg-sky-500',
    text: 'text-sky-700',
    accent: 'bg-sky-500'
  },
  LOW_PAPER: {
    label: '缺纸告警',
    chip: 'bg-amber-50 text-amber-700 border-amber-300/80',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    text: 'text-amber-700',
    accent: 'bg-amber-500'
  },
  GAP_LOCKED: {
    label: '间隙锁定',
    chip: 'bg-violet-50 text-violet-700 border-violet-300/80',
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
    text: 'text-violet-700',
    accent: 'bg-violet-500'
  },
  OFFLINE: {
    label: '链路离线',
    chip: 'bg-rose-50 text-rose-700 border-rose-300/80',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    text: 'text-rose-700',
    accent: 'bg-rose-500'
  },
  UNBOUND: {
    label: '未绑定真实机',
    chip: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-400',
    bar: 'bg-amber-400',
    text: 'text-amber-700',
    accent: 'bg-amber-400'
  },
  IDLE_SLOT: {
    label: '空闲槽位',
    chip: 'bg-neutral-100 text-neutral-400 border-neutral-200',
    dot: 'bg-neutral-300',
    bar: 'bg-neutral-300',
    text: 'text-neutral-400',
    accent: 'bg-transparent'
  }
};

const TYPE_LABEL: Record<PrinterNode['type'], string> = {
  kitchen: '后厨档口',
  pos: '收银前台',
  drink: '饮品吧台',
  label: '标签打印',
  portable: '手持便携',
  slot: '空闲槽位'
};

function toneOf(status: PrinterNode['status']): StatusTone {
  return STATUS_TONE[status] ?? STATUS_TONE.STANDBY;
}

function typeIcon(type: PrinterNode['type']): React.ReactNode {
  switch (type) {
    case 'pos':
      return <FileText size={15} />;
    case 'drink':
      return <Zap size={15} />;
    case 'label':
      return <Scissors size={15} />;
    case 'portable':
      return <Wifi size={15} />;
    default:
      return <Printer size={15} />;
  }
}

function protocolIcon(protocol: string): React.ReactNode {
  const p = (protocol || '').toUpperCase();
  if (p.includes('BLE') || p.includes('BLUE')) return <Bluetooth size={11} />;
  if (p.includes('USB') || p.includes('串口') || p.includes('SERIAL')) return <Usb size={11} />;
  if (p.includes('WIFI') || p.includes('WI-FI')) return <Wifi size={11} />;
  if (p.includes('TCP') || p.includes('IP') || p.includes('LAN') || p.includes('NET')) {
    return <Network size={11} />;
  }
  return <AlertTriangle size={11} />;
}

/* -------------------------------------------------------------------------- */
/* 紧凑节点卡（自包含，不对外导出）                                             */
/* -------------------------------------------------------------------------- */

interface NodeCardProps {
  node: PrinterNode;
  index: number;
  selected: boolean;
  selectable: boolean;
  onSelect?: (node: PrinterNode) => void;
  onAction?: GridMotionCardMatrixProps['onAction'];
}

const NodeCard: React.FC<NodeCardProps> = ({
  node,
  index,
  selected,
  selectable,
  onSelect,
  onAction
}) => {
  const reduceMotion = useReducedMotion();

  // 空槽：type === 'slot' 或 status === 'IDLE_SLOT' —— 一律按「无硬件」处理
  const isSlot = node.type === 'slot' || node.status === 'IDLE_SLOT';
  const tone = toneOf(node.status);

  const rawPaper = Number(node.paperRemaining);
  const paper = Number.isFinite(rawPaper) ? Math.max(0, Math.min(100, rawPaper)) : 0;

  // onAction 缺失时四键依然渲染，但保持 inert（P1 无硬件指令）
  const inert = typeof onAction !== 'function';

  const actions: { key: ActionKey; label: string; title: string; icon: React.ReactNode }[] = [
    { key: 'printTest', label: '出纸测试', title: '下发一联测试小票', icon: <FileText size={12} /> },
    { key: 'resetCutter', label: '切刀复位', title: '切刀步进归零复位', icon: <Scissors size={12} /> },
    { key: 'feedPaper', label: '走纸', title: '步进走纸 5mm', icon: <Activity size={12} /> },
    { key: 'silenceBuzzer', label: '蜂鸣静音', title: '关闭缺纸与上盖蜂鸣', icon: <Bell size={12} /> }
  ];

  // 极速阻尼 + 平稳交错入场：奇偶卡左右对冲，逐卡 32ms 递进
  const enterX = reduceMotion ? 0 : index % 2 === 0 ? -10 : 10;
  const enterY = reduceMotion ? 0 : 10;
  const enterDelay = Math.min(index, 11) * 0.032;

  const shellClass = [
    'relative flex flex-col gap-2 overflow-hidden rounded-[3px] border p-2.5 transition-colors duration-normal',
    isSlot
      ? 'border-dashed border-neutral-300 bg-neutral-50/70'
      : selected
        ? 'border-neutral-900 bg-white ring-1 ring-neutral-900/15 shadow-sm'
        : 'border-neutral-200 bg-white shadow-2xs hover:border-neutral-300',
    selectable ? 'cursor-pointer' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const keyClass = [
    'inline-flex h-7 flex-1 min-w-0 items-center justify-center gap-1 whitespace-nowrap',
    'rounded-[3px] border border-neutral-200 bg-white px-1.5',
    'text-[10.5px] font-bold text-neutral-600 cursor-pointer transition-colors',
    'hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900',
    'active:bg-neutral-100',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-neutral-200',
    'disabled:hover:bg-white disabled:hover:text-neutral-600'
  ].join(' ');

  return (
    <motion.div
      initial={{ opacity: 0, x: enterX, y: enterY }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.26, delay: enterDelay, ease: 'easeOut' }}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-pressed={selectable ? selected : undefined}
      aria-label={selectable ? `选中打印节点 ${node.name}` : undefined}
      onClick={selectable ? () => onSelect?.(node) : undefined}
      onKeyDown={
        selectable
          ? (e: React.KeyboardEvent<HTMLDivElement>) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect?.(node);
              }
            }
          : undefined
      }
      className={shellClass}
    >
      {/* 左侧 2px 工况色标（选中时转为墨黑） */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[2px] ${selected ? 'bg-neutral-900' : tone.accent}`}
      />

      {/* ① 身份行：设备图标 + 名称 + 机型微标 + 状态芯片 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            title={TYPE_LABEL[node.type]}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border ${
              isSlot
                ? 'border-dashed border-neutral-300 bg-white text-neutral-300'
                : 'border-neutral-900 bg-neutral-900 text-white'
            }`}
          >
            {typeIcon(node.type)}
          </span>

          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[12.5px] font-bold leading-tight text-neutral-900">
                {node.name}
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-[2px] border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-neutral-600">
                {node.tag}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[10.5px] leading-tight text-neutral-400" title={node.statusLabel}>
              {node.statusLabel}
            </div>
          </div>
        </div>

        <span
          title={node.statusLabel}
          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[3px] border px-1.5 py-0.5 text-[10px] font-bold leading-none ${tone.chip}`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot} ${
              node.status === 'PRINTING' ? 'animate-pulse' : ''
            }`}
          />
          {tone.label}
        </span>
      </div>

      {/* ② 信道遥测：暗色嵌入式总线（空槽降级为虚线占位，绝不伪装硬件） */}
      {isSlot ? (
        <div className="flex h-[52px] items-center justify-center rounded-[3px] border border-dashed border-neutral-300 bg-white px-2 text-center text-[10.5px] leading-tight text-neutral-400">
          空槽 · 未接入硬件，无信道与地址
        </div>
      ) : (
        <div className="rounded-[3px] bg-neutral-900 px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] leading-tight">
            <span className="shrink-0 text-neutral-400">{protocolIcon(node.protocol)}</span>
            <span className="shrink-0 whitespace-nowrap font-bold text-neutral-100">{node.protocol}</span>
            <span className="shrink-0 text-neutral-600">·</span>
            <span className="min-w-0 truncate text-neutral-400" title={node.address}>
              {node.address}
            </span>
          </div>

          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10.5px] leading-tight">
            <Activity size={11} className="shrink-0 text-emerald-400" />
            <span className="min-w-0 truncate text-neutral-300" title={node.speedOrRssi}>
              {node.speedOrRssi}
            </span>
          </div>

          {node.activeJob ? (
            <div className="mt-1 flex min-w-0 items-center gap-1.5 border-t border-white/10 pt-1 text-[10.5px] leading-tight">
              <Zap size={11} className="shrink-0 text-amber-400" />
              <span className="shrink-0 text-neutral-500">当前任务</span>
              <span className="min-w-0 truncate font-bold text-amber-300" title={node.activeJob}>
                {node.activeJob}
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* ③ 耗材：进度条由 paperRemaining 渲染，同时原样呈现设备上报文本 */}
      <div
        className="space-y-1"
        title="真实设备不提供纸量百分比，100 / 0 仅表达纸路二态；请以设备上报文本为准"
      >
        <div className="flex items-center justify-between gap-2 text-[10.5px] leading-none">
          <span className="flex shrink-0 items-center gap-1 text-neutral-500">
            <FileText size={11} className="text-neutral-400" />
            纸卷余量
          </span>
          <span className="flex min-w-0 items-baseline gap-1 truncate">
            <span className={`truncate font-bold tabular-nums ${tone.text}`}>
              {node.paperRemainingText}
            </span>
            <span className="shrink-0 tabular-nums text-neutral-400">{isSlot ? '—' : `${paper}%`}</span>
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-neutral-100">
          <div
            className={`h-full rounded-[2px] transition-[width] duration-500 ${tone.bar}`}
            style={{ width: `${isSlot ? 0 : paper}%` }}
          />
        </div>
      </div>

      {/* ④ 四键动作条：出纸测试 / 切刀复位 / 走纸 / 蜂鸣静音（onAction 缺失时 inert） */}
      {isSlot ? (
        <div className="mt-auto flex h-7 items-center justify-center whitespace-nowrap rounded-[3px] border border-dashed border-neutral-300 bg-white text-[10.5px] text-neutral-400">
          空槽 · 无可用硬件按键
        </div>
      ) : (
        <div className="mt-auto flex items-center gap-1 border-t border-neutral-100 pt-2">
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              disabled={inert}
              title={inert ? `${action.title} · 待 P2 接入真实 ESC/POS 指令` : action.title}
              aria-label={action.label}
              onClick={(e) => {
                e.stopPropagation();
                onAction?.(action.key, node);
              }}
              className={keyClass}
            >
              <span className="shrink-0">{action.icon}</span>
              <span className="truncate">{action.label}</span>
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
};

/* -------------------------------------------------------------------------- */
/* 矩阵容器                                                                   */
/* -------------------------------------------------------------------------- */

export const GridMotionCardMatrix: React.FC<GridMotionCardMatrixProps> = ({
  nodes,
  selectedId = null,
  onSelect,
  onAction
}) => {
  if (!nodes || nodes.length === 0) {
    return (
      <div className="rounded-[3px] border border-dashed border-neutral-300 bg-white px-4 py-8 text-center">
        <Printer size={20} className="mx-auto text-neutral-300" />
        <p className="mt-2 text-[11.5px] font-bold text-neutral-600">暂无接入的打印节点</p>
        <p className="mt-1 text-[10.5px] text-neutral-400">
          请先在商家硬件中心完成设备配对，节点将自动汇入本矩阵
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
      {nodes.map((node, index) => (
        <NodeCard
          key={node.id || `printer-node-${index}`}
          node={node}
          index={index}
          selected={Boolean(selectedId) && selectedId === node.id}
          selectable={typeof onSelect === 'function' && node.type !== 'slot'}
          onSelect={onSelect}
          onAction={onAction}
        />
      ))}
    </div>
  );
};

export default GridMotionCardMatrix;
