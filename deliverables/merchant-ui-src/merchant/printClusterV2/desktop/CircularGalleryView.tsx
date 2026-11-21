import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
  FileText,
  Keyboard,
  MousePointerClick,
  MoveHorizontal,
  Pause,
  Play,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Smartphone,
  Tags,
  WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { PrinterNode } from '../source/types';

/**
 * ============================================================================
 * 横向 3D 焦点画廊 · Circular Gallery Focus View（桌面端实现）
 * 设计归档：DESIGN_MEMORY.md → DM-UR-2026-004（横向 3D 焦点画廊）
 *            DESIGN_MEMORY.md → DM-UR-2026-005（3D 动力学与降级开关）
 * ----------------------------------------------------------------------------
 * 八条文档契约落点索引：
 *   ① 单屏最多 3 卡：`Math.abs(diff) >= 2 → return null`（DOM 级视口剔除）
 *   ② 中心焦点卡严格 scale(1.0)：CENTER_TRANSFORM + centerLayerStyle（零模糊直出）
 *   ③ 外围卡片 scale(0.85) / blur(5px) / opacity 0.65 / rotateY(±bend·4.5°) + 点击居中
 *   ④ 自动巡览 3.2s（(prev+1)%total）· 悬停暂停 · 手动操作 4~6s 冷却 · 顶栏「暂停/继续」
 *   ⑤ 纵向滚轮 → 横向推进：非被动 wheel 监听（{ passive: false }）+ preventDefault
 *   ⑥ 左右悬浮箭头 / 键盘 ← →（画廊聚焦时）/ 底部胶囊进度条直跳
 *   ⑦ 缓动 cubic-bezier(0.16, 1, 0.3, 1)，时长 0.38s + scrollEase × 0.4s
 *   ⑧ total <= 1 优雅降级（无巡航、无抛错），卸载时清空全部定时器与监听
 * ----------------------------------------------------------------------------
 * 项目铁律：零等宽字体（不引入任何等宽字族，统一继承默认比例无衬线字族）、
 *           零新增依赖、输入控件 16px 防缩放基准字号、按键 cursor-pointer + rounded-[3px]。
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// 类型契约
// ---------------------------------------------------------------------------
export interface CircularGalleryViewProps {
  nodes: PrinterNode[];
  selectedId?: string | null;
  onSelect?: (node: PrinterNode) => void;
  onAction?: (
    action: 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer',
    node: PrinterNode
  ) => void;
}

/** 中心焦点卡允许下发的四类硬件动作（与 onAction 联合类型保持同源） */
type GalleryAction = 'printTest' | 'resetCutter' | 'feedPaper' | 'silenceBuzzer';

/** 巡航节拍 / 交互冷却：DM-UR-2026-004 §三 */
const AUTO_INTERVAL_MS = 3200;
const COOLDOWN_MS = 4000;
const COOLDOWN_AFTER_ACTION_MS = 6000;

/** 滚轮行程阈值与基准倍率（scrollSpeed = 3.0 时为 1:1 映射） */
const WHEEL_STEP_THRESHOLD = 65;
const WHEEL_BASE_SPEED = 3.0;

/** 工业级缓动曲线与景深常量（DM-UR-2026-004 §二 / §三.2） */
const EASE_CURVE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const PERIPHERAL_SCALE = 0.85;
const PERIPHERAL_BLUR_PX = 5;
const PERIPHERAL_OPACITY = 0.65;
const BEND_DEG_PER_UNIT = 4.5;
const PERIPHERAL_OFFSET_X = '88%';

/**
 * 契约②：中心焦点卡坐标严格声明为 translate3d(0, 0, 0) 且 rotateY(0deg)，
 * 且**不含任何 scale()**——彻底废除「1.05 倍」这类非整数倍放大所导致的双线性插值发虚。
 */
const CENTER_TRANSFORM = 'translate3d(0, 0, 0) rotateY(0deg)';

/** 定制属性默认值（对齐 React Bits 官方标准参数组） */
const DEFAULT_BEND = 0;
const DEFAULT_SCROLL_SPEED = 3.1;
const DEFAULT_SCROLL_EASE = 0.1;

// ---------------------------------------------------------------------------
// 状态 / 机型视觉映射（仅使用节点真实字段，绝不编造数值）
// ---------------------------------------------------------------------------
interface StatusMeta {
  text: string;
  dot: string;
  pill: string;
  face: string;
}

const STATUS_META: Record<PrinterNode['status'], StatusMeta> = {
  PRINTING: {
    text: '工作中',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    face: 'border-emerald-200/80 bg-emerald-50/30',
  },
  STANDBY: {
    text: '就绪',
    dot: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-700 border-sky-200',
    face: 'border-sky-200/80 bg-sky-50/30',
  },
  LOW_PAPER: {
    text: '缺纸',
    dot: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-700 border-amber-200',
    face: 'border-amber-200/80 bg-amber-50/30',
  },
  GAP_LOCKED: {
    text: '标定锁定',
    dot: 'bg-[#006494]',
    pill: 'bg-sky-50 text-[#006494] border-sky-200',
    face: 'border-sky-200/80 bg-sky-50/30',
  },
  OFFLINE: {
    text: '离线',
    dot: 'bg-rose-500',
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
    face: 'border-rose-200/80 bg-rose-50/30',
  },
  UNBOUND: {
    text: '未绑定真实机',
    dot: 'bg-amber-400',
    pill: 'bg-amber-50 text-amber-700 border-amber-200',
    face: 'border-dashed border-amber-300 bg-amber-50/40',
  },
  IDLE_SLOT: {
    text: '空闲槽位',
    dot: 'bg-neutral-300',
    pill: 'bg-neutral-100 text-neutral-500 border-neutral-200',
    face: 'border-dashed border-neutral-300 bg-neutral-50',
  },
};

interface TypeMeta {
  label: string;
  icon: LucideIcon;
}

const TYPE_META: Record<PrinterNode['type'], TypeMeta> = {
  kitchen: { label: '后厨热敏档口', icon: Printer },
  pos: { label: '收银出单主机', icon: ReceiptText },
  drink: { label: '水吧饮品档口', icon: Coffee },
  label: { label: '标签打标机', icon: Tags },
  portable: { label: '手持便携机', icon: Smartphone },
  slot: { label: '空闲待接入槽位', icon: Plus },
};

/** 四宫格遥测字段标题（按机型语义映射，数值一律取自节点真实字段） */
const TELEMETRY_LABELS: Record<PrinterNode['type'], [string, string, string, string]> = {
  kitchen: ['规格 / 切刀模式', '热敏头温度', '切刀累计行程', '纸卷余量'],
  pos: ['协议制式', '信号场强 RSSI', '自动切刀配置', '纸卷余量'],
  drink: ['便携纸宽', '机头热敏温度', '缺纸蜂鸣预警', '剩余纸卷'],
  label: ['标签尺寸标准', '打印浓度校准', '不干胶剩余', '缝隙传感器'],
  portable: ['锂电池电量', '自动休眠保活', '操作模式', '热敏纸仓'],
  slot: ['—', '—', '—', '—'],
};

/** 中心焦点卡动作带（DM-UR-2026-004 §五.2：仅在居中卡片开放完整硬件操作） */
const CARD_ACTIONS: { key: GalleryAction; label: string; icon: LucideIcon; tone: string }[] = [
  { key: 'printTest', label: '测试出单', icon: ReceiptText, tone: 'text-emerald-600' },
  { key: 'resetCutter', label: '切刀复位', icon: Scissors, tone: 'text-[#006494]' },
  { key: 'feedPaper', label: '进纸 5mm', icon: FileText, tone: 'text-sky-600' },
  { key: 'silenceBuzzer', label: '蜂鸣静音', icon: BellOff, tone: 'text-amber-600' },
];

const statusMetaOf = (status: PrinterNode['status']): StatusMeta =>
  STATUS_META[status] ?? STATUS_META.IDLE_SLOT;

const typeMetaOf = (type: PrinterNode['type']): TypeMeta => TYPE_META[type] ?? TYPE_META.slot;

// ---------------------------------------------------------------------------
// 卡片渲染：焦点卡（全功能） / 外围卡（只读摘要 + 点击居中）
//   · type === 'slot' 为空槽：整体降级为静默态，不渲染任何动作，不伪造数据
//   · 外围虚化卡屏蔽一切硬件操作，仅保留「点击居中」（防误触安全规范）
// ---------------------------------------------------------------------------
interface GalleryCardProps {
  node: PrinterNode;
  focused: boolean;
  onAction?: CircularGalleryViewProps['onAction'];
}

const GalleryCard: React.FC<GalleryCardProps> = ({ node, focused, onAction }) => {
  const meta = statusMetaOf(node.status);
  const typeMeta = typeMetaOf(node.type);
  const TypeIcon = typeMeta.icon;
  const isEmptySlot = node.type === 'slot';
  const labels = TELEMETRY_LABELS[node.type] ?? TELEMETRY_LABELS.slot;
  const paperPercent = Math.max(0, Math.min(100, Number(node.paperRemaining) || 0));
  const telemetryValues = [node.paperSpec, node.tempOrDarkness, node.strokeOrBattery, node.rollCountDesc];

  const StatusIcon = node.status === 'OFFLINE' ? WifiOff : node.status === 'LOW_PAPER' ? AlertTriangle : Activity;

  return (
    <div
      className={`h-[404px] w-full flex flex-col bg-white rounded-[3px] border overflow-hidden ${
        isEmptySlot ? 'border-dashed border-neutral-300' : focused ? 'border-neutral-200' : 'border-neutral-200/90'
      }`}
    >
      {/* 身份行：节点图标 + 名称 + 标牌 + 链路地址 + 状态胶囊 */}
      <div className="flex items-start justify-between gap-2 px-3 py-2.5 border-b border-neutral-200/90 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-[3px] border flex items-center justify-center shrink-0 ${
              isEmptySlot ? 'bg-neutral-50 border-neutral-200' : 'bg-neutral-50 border-neutral-200'
            }`}
          >
            <TypeIcon size={16} className={isEmptySlot ? 'text-neutral-400' : 'text-neutral-800'} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-[13px] font-bold truncate ${
                  isEmptySlot ? 'text-neutral-400' : 'text-neutral-900'
                }`}
              >
                {node.name}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[3px] bg-neutral-100 border border-neutral-200 text-neutral-600 shrink-0 whitespace-nowrap">
                {node.tag}
              </span>
            </div>
            <div className="text-[10.5px] text-neutral-500 truncate">
              {node.protocol} · {node.address}
            </div>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] border text-[10.5px] font-bold shrink-0 whitespace-nowrap ${meta.pill}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot} ${focused ? 'animate-pulse' : ''}`} />
          {meta.text}
        </span>
      </div>

      {/* 器件表现层：机型矢量图标 + 实时状态文案（空槽为静默占位，不含任何动作） */}
      <div
        className={`relative h-[150px] mx-3 mt-2.5 rounded-[3px] border overflow-hidden flex flex-col items-center justify-center ${meta.face}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(#d4d4d4_1px,transparent_1px)] [background-size:12px_12px] opacity-40 pointer-events-none" />

        {isEmptySlot ? (
          <>
            <Plus size={34} className="text-neutral-300 relative" />
            <div className="mt-2 text-[11px] font-bold text-neutral-400 relative">空闲槽位 · 尚未接入硬件</div>
            <div className="mt-0.5 text-[10px] text-neutral-400 relative">等待配对后自动纳入巡览队列</div>
          </>
        ) : (
          <>
            <TypeIcon size={40} className="text-neutral-800 relative" />
            <div className="mt-2 flex items-center gap-1.5 relative">
              <StatusIcon size={12} className="text-neutral-500" />
              <span className="text-[11px] font-bold text-neutral-900">{node.statusLabel}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-neutral-500 relative truncate max-w-[92%]">
              {node.speedOrRssi}
            </div>
            {node.activeJob && (
              <div className="mt-1 text-[10px] font-bold text-neutral-600 relative px-1.5 py-0.5 rounded-[3px] bg-white border border-neutral-200">
                当前任务 {node.activeJob}
              </div>
            )}
            {node.isBuzzerActive && (
              <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700">
                <BellOff size={10} />
                蜂鸣中
              </div>
            )}
            <div className="absolute top-2 left-2 text-[10px] text-neutral-400">{typeMeta.label}</div>
          </>
        )}
      </div>

      {/* 四宫格遥测：空槽直接省略，避免出现伪造数值 */}
      {!isEmptySlot && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3 mt-2.5">
          {labels.map((label, i) => (
            <div key={label} className="min-w-0">
              <div className="text-[10px] text-neutral-400 truncate">{label}</div>
              <div className="text-[11px] font-bold text-neutral-800 truncate">{telemetryValues[i] || '—'}</div>
            </div>
          ))}
        </div>
      )}

      {/* 耗材 / 电量进度：仅真实设备展示 */}
      {!isEmptySlot && (
        <div className="px-3 mt-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-neutral-500">
            <span className="truncate">
              {node.type === 'portable' ? '手持内置锂电状态' : '热敏纸卷仓消耗'}
            </span>
            <span className="font-bold text-neutral-800 tabular-nums shrink-0 whitespace-nowrap">
              {node.paperRemainingText}
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition duration-500 ${
                node.status === 'LOW_PAPER' ? 'bg-amber-500' : 'bg-[#006494]'
              }`}
              style={{ width: `${paperPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* 动作带（仅中心焦点卡；onAction 未接入时整体降为只读巡检，绝不渲染空转按键） */}
      <div className="mt-auto px-3 py-2.5 border-t border-neutral-200/90 shrink-0">
        {isEmptySlot ? (
          <div className="h-8 flex items-center justify-center gap-1.5 rounded-[3px] border border-dashed border-neutral-300 text-[11px] font-bold text-neutral-400">
            <Plus size={12} />
            空槽不提供硬件操作
          </div>
        ) : !focused ? (
          <div className="h-8 flex items-center justify-center gap-1.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-500">
            <MousePointerClick size={12} />
            点击聚焦后可执行硬件操作
          </div>
        ) : !onAction ? (
          <div className="h-8 flex items-center justify-center gap-1.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-500">
            <Activity size={12} />
            只读巡检 · 硬件操作通道未接入
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {CARD_ACTIONS.map((action) => {
              const ActionIcon = action.icon;
              return (
                <button
                  key={action.key}
                  type="button"
                  title={`${action.label} · ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction(action.key, node);
                  }}
                  className="flex-1 h-8 rounded-[3px] border border-neutral-200 bg-white hover:bg-neutral-50 hover:border-neutral-300 text-[11px] font-bold text-neutral-700 hover:text-neutral-900 inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <ActionIcon size={12} className={action.tone} />
                  {action.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 定制属性滑块（行内紧凑：h-8 标尺 / rounded-[3px] / 16px 防缩放基准字号）
// ---------------------------------------------------------------------------
interface TuningSliderProps {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (next: number) => void;
}

const TuningSlider: React.FC<TuningSliderProps> = ({
  label,
  hint,
  value,
  min,
  max,
  step,
  display,
  onChange,
}) => (
  <div className="rounded-[3px] border border-neutral-200 bg-white px-2.5 py-1.5 flex items-center justify-between gap-3">
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-neutral-800 whitespace-nowrap">{label}</div>
      <div className="text-[10px] text-neutral-400 truncate">{hint}</div>
    </div>
    <div className="flex items-center gap-2 shrink-0 w-[52%]">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        title={`${label} ${display}`}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ fontSize: '16px' }}
        className="w-full h-8 accent-[#006494] cursor-pointer touch-manipulation"
      />
      <span className="text-[11px] font-bold text-neutral-900 tabular-nums w-9 text-right shrink-0">
        {display}
      </span>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// 主组件
// ---------------------------------------------------------------------------
export const CircularGalleryView: React.FC<CircularGalleryViewProps> = ({
  nodes,
  selectedId = null,
  onSelect,
  onAction,
}) => {
  const list = nodes ?? [];
  const total = list.length;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isCooling, setIsCooling] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);

  // 定制属性（弯曲 / 滚动速度 / 滚动阻尼）
  const [bend, setBend] = useState(DEFAULT_BEND);
  const [scrollSpeed, setScrollSpeed] = useState(DEFAULT_SCROLL_SPEED);
  const [scrollEase, setScrollEase] = useState(DEFAULT_SCROLL_EASE);
  const [panelOpen, setPanelOpen] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const wheelAccumulatorRef = useRef(0);
  const wheelLockedRef = useRef(false);
  const wheelUnlockTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);

  const activeNode = list[activeIndex] ?? null;
  const activeNodeId = activeNode ? activeNode.id : null;

  /** 契约⑦：过渡时长 = 0.38s + scrollEase × 0.4s */
  const transitionSeconds = (0.38 + scrollEase * 0.4).toFixed(2);
  const bendDeg = bend * BEND_DEG_PER_UNIT;

  // -------------------------------------------------------------------------
  // 手动干预冷却：滚轮 / 箭头 / 键盘 / 点击侧卡 / 执行动作后 4~6s 静默待机
  // -------------------------------------------------------------------------
  const markInteraction = useCallback((cooldownMs: number = COOLDOWN_MS) => {
    setIsCooling(true);
    if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = window.setTimeout(() => {
      cooldownTimerRef.current = null;
      setIsCooling(false);
    }, cooldownMs);
  }, []);

  const goToNext = useCallback(() => {
    if (total <= 1) return;
    markInteraction();
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total, markInteraction]);

  const goToPrev = useCallback(() => {
    if (total <= 1) return;
    markInteraction();
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total, markInteraction]);

  /** 契约③：点击外围卡片即丝滑置换至中心焦点位 */
  const promoteToCenter = useCallback(
    (index: number) => {
      markInteraction();
      setActiveIndex(total > 0 ? ((index % total) + total) % total : 0);
    },
    [total, markInteraction]
  );

  const runAction = useCallback(
    (action: GalleryAction, node: PrinterNode) => {
      if (!onAction) return; // onAction 缺省时为惰性：不发散任何动作
      markInteraction(COOLDOWN_AFTER_ACTION_MS);
      onAction(action, node);
    },
    [onAction, markInteraction]
  );

  // -------------------------------------------------------------------------
  // 契约④：自动向右无限巡览（3.2s，(prev + 1) % total）
  //   悬停暂停 → 移出恢复；手动交互冷却期内挂起；total <= 1 时不启动
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!autoPlay || isHovered || isCooling || total <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoPlay, isHovered, isCooling, total]);

  // 卸载清理：冷却定时器
  useEffect(
    () => () => {
      if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
      if (wheelUnlockTimerRef.current !== null) window.clearTimeout(wheelUnlockTimerRef.current);
      cooldownTimerRef.current = null;
      wheelUnlockTimerRef.current = null;
    },
    []
  );

  // 节点数量收缩时收敛索引，避免越界
  useEffect(() => {
    setActiveIndex((prev) => (total === 0 ? 0 : Math.min(prev, total - 1)));
  }, [total]);

  // 受控同步：外部 selectedId 变化时对齐焦点（不反向回写，杜绝循环）
  useEffect(() => {
    if (!selectedId) return;
    const idx = list.findIndex((n) => n.id === selectedId);
    if (idx < 0) return;
    setActiveIndex((prev) => (prev === idx ? prev : idx));
  }, [selectedId, list]);

  // 焦点变化回传：仅在焦点真正切换到另一节点时通知一次（挂载首帧不回调）
  const lastNotifiedIdRef = useRef<string | null>(activeNodeId);
  useEffect(() => {
    if (activeNodeId === null) return;
    if (lastNotifiedIdRef.current === activeNodeId) return;
    lastNotifiedIdRef.current = activeNodeId;
    if (activeNode) onSelect?.(activeNode);
  }, [activeNodeId, activeNode, onSelect]);

  /** 滚轮解锁节拍：随 scrollEase 越"轻松"越灵敏（钳制下限 80ms） */
  const armWheelUnlock = useCallback(() => {
    if (wheelUnlockTimerRef.current !== null) window.clearTimeout(wheelUnlockTimerRef.current);
    wheelUnlockTimerRef.current = window.setTimeout(() => {
      wheelUnlockTimerRef.current = null;
      wheelLockedRef.current = false;
    }, Math.max(80, (1 - scrollEase) * 250));
  }, [scrollEase]);

  // -------------------------------------------------------------------------
  // 契约⑤：纵向滚轮映射横向巡览
  //   必须使用非被动监听（{ passive: false }）才能 preventDefault 阻断页面纵向滚动
  // -------------------------------------------------------------------------
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || total <= 1) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault(); // 阻止页面滚动：光标位于画廊之上时滚轮完全归画廊接管
      markInteraction();

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      wheelAccumulatorRef.current += delta * (scrollSpeed / WHEEL_BASE_SPEED);
      if (wheelLockedRef.current) return;

      if (wheelAccumulatorRef.current > WHEEL_STEP_THRESHOLD) {
        wheelLockedRef.current = true;
        wheelAccumulatorRef.current = 0;
        goToNext();
        armWheelUnlock();
      } else if (wheelAccumulatorRef.current < -WHEEL_STEP_THRESHOLD) {
        wheelLockedRef.current = true;
        wheelAccumulatorRef.current = 0;
        goToPrev();
        armWheelUnlock();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [total, scrollSpeed, goToNext, goToPrev, armWheelUnlock, markInteraction]);

  // -------------------------------------------------------------------------
  // 契约⑥：键盘 ← → —— 仅当画廊自身持有焦点时响应，避免劫持页面其它方向键
  // -------------------------------------------------------------------------
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToNext();
      }
    },
    [goToPrev, goToNext]
  );

  const resetTuning = useCallback(() => {
    setBend(DEFAULT_BEND);
    setScrollSpeed(DEFAULT_SCROLL_SPEED);
    setScrollEase(DEFAULT_SCROLL_EASE);
  }, []);

  // 顶栏状态文案（契约④）
  const cruiseText = !autoPlay
    ? '巡览已锁定 · 自动切换关闭'
    : isHovered
      ? '悬停中 · 自动切换暂停'
      : isCooling
        ? '交互冷却中 · 自动切换暂停'
        : '巡览中 · AUTO';
  const cruiseTone = !autoPlay
    ? 'bg-neutral-100 border-neutral-200 text-neutral-500'
    : isHovered
      ? 'bg-amber-50 border-amber-200 text-amber-700'
      : isCooling
        ? 'bg-sky-50 border-sky-200 text-sky-700'
        : 'bg-emerald-50 border-emerald-200 text-emerald-700';
  const cruiseDot = !autoPlay
    ? 'bg-neutral-400'
    : isHovered
      ? 'bg-amber-500'
      : isCooling
        ? 'bg-sky-500'
        : 'bg-emerald-500 animate-pulse';

  const transitionCss = `transform ${transitionSeconds}s ${EASE_CURVE}, opacity ${transitionSeconds}s ${EASE_CURVE}`;

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full select-none rounded-[3px] border border-neutral-200 bg-[#f4f4f2] overflow-hidden touch-manipulation"
      role="region"
      aria-label="档口打印集群 · 横向 3D 焦点画廊"
    >
      {/* ================= 单排一体化调度顶栏（h-11） ================= */}
      <div className="h-11 px-3 flex flex-nowrap items-center justify-between gap-2 border-b border-neutral-200 bg-white">
        <div className="flex flex-nowrap items-center gap-2 min-w-0">
          <span className="flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-neutral-900 bg-white shrink-0">
            <MoveHorizontal size={14} className="text-neutral-950" />
            <span className="text-[11.5px] font-bold tracking-tight text-neutral-950 whitespace-nowrap">
              3D 焦点画廊
            </span>
          </span>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[10.5px] font-bold text-neutral-500 whitespace-nowrap shrink-0">
            单屏最多 3 卡
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] border text-[10.5px] font-bold whitespace-nowrap shrink-0 ${cruiseTone}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cruiseDot}`} />
            {cruiseText}
          </span>
          {isFocused && total > 1 && (
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] border border-neutral-200 bg-white text-[10.5px] font-bold text-neutral-500 whitespace-nowrap shrink-0">
              <Keyboard size={11} />
              ← → 已接管
            </span>
          )}
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0">
          <span className="hidden lg:inline text-[10.5px] text-neutral-400 whitespace-nowrap">
            自动节拍 {(AUTO_INTERVAL_MS / 1000).toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={() => setAutoPlay((prev) => !prev)}
            title={autoPlay ? '暂停自动向右巡览' : '恢复自动向右巡览'}
            className="h-8 px-2.5 rounded-[3px] border border-neutral-200 bg-white hover:bg-neutral-50 hover:border-neutral-300 inline-flex items-center gap-1 text-[11px] font-bold text-neutral-700 whitespace-nowrap cursor-pointer transition-colors"
          >
            {autoPlay ? <Pause size={12} /> : <Play size={12} />}
            {autoPlay ? '暂停' : '继续'}
          </button>
        </div>
      </div>

      {/* ================= 3D 透视画廊主体（滚轮 / 键盘焦点捕获区） ================= */}
      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className="relative w-full h-[480px] overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[#006494]/30"
      >
        <div className="relative mx-auto w-full max-w-[1300px] h-full" style={{ perspective: '1100px' }}>
          {total === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
              <Plus size={28} className="text-neutral-300" />
              <p className="text-[12px] font-bold text-neutral-500">尚未接入任何档口节点</p>
              <p className="text-[10.5px] text-neutral-400">配对硬件后即可进入横向 3D 焦点巡览</p>
            </div>
          ) : (
            list.map((node, index) => {
              // 相对中心焦点的环形索引差
              let diff = index - activeIndex;
              if (total > 2) {
                if (diff > total / 2) diff -= total;
                if (diff < -total / 2) diff += total;
              }

              // 【契约①】视口剔除：|ΔIndex| >= 2 的节点在此处直接跳过渲染，
              // 全生命周期最多只有 左-中-右 三张卡存在于 DOM 中，保障 60 FPS 平滑过渡。
              if (Math.abs(diff) >= 2) return null;

              const isCenter = diff === 0;
              const isLeft = diff === -1;
              const isRight = diff === 1;

              // 【契约②】中心焦点卡景深层：严格 scale(1.0)、零 blur、willChange: auto
              const centerLayerStyle: React.CSSProperties = {
                transform: CENTER_TRANSFORM,
                opacity: 1,
                zIndex: 30,
                // 图层栅格优化：卸载 GPU 变换提升，交由浏览器以原生矢量精度直出
                willChange: 'auto',
                transformStyle: 'flat',
                filter: 'none',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                WebkitFontSmoothing: 'antialiased',
                MozOsxFontSmoothing: 'grayscale',
                textRendering: 'geometricPrecision',
                transition: transitionCss,
              };

              // 【契约③】外围卡片：scale(0.85) · opacity 0.65 · filter: blur(5px)
              //   Y 轴弯曲：左 rotateY(bend × 4.5deg) / 右 rotateY(-bend × 4.5deg)
              const bendRotation = isRight ? -bendDeg : bendDeg;
              const peripheralLayerStyle: React.CSSProperties = {
                transform: `translate3d(${isLeft ? `-${PERIPHERAL_OFFSET_X}` : PERIPHERAL_OFFSET_X}, 0, 0) scale(${PERIPHERAL_SCALE}) rotateY(${bendRotation.toFixed(2)}deg)`,
                opacity: PERIPHERAL_OPACITY,
                zIndex: 15,
                willChange: 'transform',
                transformStyle: 'flat',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                transition: transitionCss,
              };

              // 虚化层：外围卡片 blur(5px)，中心焦点卡严格 none（零模糊直出）
              const cardFaceStyle: React.CSSProperties = {
                borderRadius: '3px',
                filter: isCenter ? 'none' : `blur(${PERIPHERAL_BLUR_PX}px)`,
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
                transition: `filter ${transitionSeconds}s ${EASE_CURVE}`,
              };

              return (
                <div
                  key={node.id}
                  onClick={isCenter ? undefined : () => promoteToCenter(index)}
                  style={isCenter ? centerLayerStyle : peripheralLayerStyle}
                  className={`absolute top-4 left-0 right-0 mx-auto w-[92%] sm:w-[440px] ${
                    isCenter
                      ? 'cursor-default ring-2 ring-[#006494]/20 shadow-2xl'
                      : 'cursor-pointer shadow-md transform-gpu will-change-transform'
                  }`}
                >
                  <div style={cardFaceStyle} aria-hidden={!isCenter} className="overflow-hidden bg-white">
                    <GalleryCard
                      node={node}
                      focused={isCenter}
                      onAction={isCenter ? (action, target) => runAction(action, target) : undefined}
                    />
                  </div>

                  {/* 焦点徽章：仅居中卡片 */}
                  {isCenter && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#006494] border border-white/20 text-white text-[10px] font-bold shadow-md whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      焦点调度中枢 · 节点聚焦
                    </div>
                  )}

                  {/* 外围卡片：仅保留「点击居中」，屏蔽误点打印 / 切刀等硬件操作 */}
                  {!isCenter && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        promoteToCenter(index);
                      }}
                      title={`点击聚焦 ${node.name}`}
                      aria-label={`聚焦到 ${node.name}`}
                      className="group absolute inset-0 z-20 rounded-[3px] bg-neutral-950/[0.04] hover:bg-transparent flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <span className="px-2 py-1 rounded-[3px] bg-white/95 border border-neutral-200 text-[11px] font-bold text-neutral-900 shadow-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        点击聚焦此档口
                      </span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 契约⑥：左右悬浮箭头 */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goToPrev}
              title="切换到上一档口（或按键盘 ← 键）"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-[3px] border border-neutral-200 bg-white/95 hover:bg-white shadow-md inline-flex items-center justify-center text-neutral-900 cursor-pointer transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={goToNext}
              title="切换到下一档口（或按键盘 → 键）"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-[3px] border border-neutral-200 bg-white/95 hover:bg-white shadow-md inline-flex items-center justify-center text-neutral-900 cursor-pointer transition-colors"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>

      {/* ================= 契约⑥：底部节点胶囊进度条（直接跳转） ================= */}
      <div className="px-3 pb-3 flex flex-nowrap items-center justify-between gap-3">
        <div className="flex flex-nowrap items-center gap-2 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {list.map((node, idx) => (
            <button
              key={node.id}
              type="button"
              onClick={() => promoteToCenter(idx)}
              title={`聚焦到 ${node.name}`}
              className={`shrink-0 transition duration-slow cursor-pointer ${
                idx === activeIndex
                  ? 'w-7 h-2.5 rounded-full bg-[#006494] shadow-xs'
                  : 'w-2.5 h-2.5 rounded-full bg-neutral-300 hover:bg-neutral-400'
              }`}
            />
          ))}
          <span className="text-[11px] font-bold text-neutral-500 tabular-nums whitespace-nowrap shrink-0 ml-1">
            {total === 0 ? '0 / 0' : `${activeIndex + 1} / ${total}`}
          </span>
        </div>

        <span className="hidden md:inline-flex items-center gap-1.5 text-[10.5px] text-neutral-400 whitespace-nowrap shrink-0">
          <MoveHorizontal size={12} />
          滚轮纵向映射横向 · 聚焦后 ← → 切换
        </span>
      </div>

      {/* ================= 定制属性面板：38px 折叠条 + 行内滑块矩阵 ================= */}
      <div className="border-t border-neutral-200 bg-white">
        <div className="h-[38px] px-3 flex flex-nowrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPanelOpen((prev) => !prev)}
            title="展开 / 收起定制属性面板"
            className="h-8 min-w-0 px-1.5 rounded-[3px] bg-white hover:bg-neutral-50 inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <SlidersHorizontal size={13} className="text-neutral-500 shrink-0" />
            <span className="text-[11px] font-bold text-neutral-900 whitespace-nowrap shrink-0">
              定制属性面板
            </span>
            <span className="hidden sm:flex items-center gap-1.5 shrink-0">
              <span className="px-1.5 py-0.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[10.5px] text-neutral-500 tabular-nums whitespace-nowrap">
                弯曲 {bend.toFixed(1)}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[10.5px] text-neutral-500 tabular-nums whitespace-nowrap">
                速度 {scrollSpeed.toFixed(1)}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] border border-neutral-200 bg-neutral-50 text-[10.5px] text-neutral-500 tabular-nums whitespace-nowrap">
                阻尼 {scrollEase.toFixed(2)}
              </span>
            </span>
          </button>

          <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={resetTuning}
              title="恢复预设标准参数组"
              className="h-8 px-2.5 rounded-[3px] border border-neutral-200 bg-white hover:bg-neutral-50 hover:border-neutral-300 inline-flex items-center gap-1 text-[11px] font-bold text-neutral-700 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RotateCcw size={12} />
              重置
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen((prev) => !prev)}
              className="h-8 px-2.5 rounded-[3px] border border-neutral-900 bg-white hover:bg-neutral-50 inline-flex items-center gap-1 text-[11px] font-bold text-neutral-900 whitespace-nowrap cursor-pointer transition-colors"
            >
              {panelOpen ? '收起配置' : '展开定制'}
              {panelOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {panelOpen && (
            <motion.div
              key="gallery-tuning-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 px-3 pb-3 pt-1">
                <TuningSlider
                  label="弯曲水平"
                  hint="两侧卡片 Y 轴偏转弧度"
                  value={bend}
                  min={-5}
                  max={5}
                  step={0.5}
                  display={bend.toFixed(1)}
                  onChange={setBend}
                />
                <TuningSlider
                  label="滚动速度"
                  hint="滚轮加速度倍乘因子"
                  value={scrollSpeed}
                  min={1}
                  max={8}
                  step={0.1}
                  display={scrollSpeed.toFixed(1)}
                  onChange={setScrollSpeed}
                />
                <TuningSlider
                  label="滚动阻尼"
                  hint="切换过渡的轻松度"
                  value={scrollEase}
                  min={0.02}
                  max={0.5}
                  step={0.02}
                  display={scrollEase.toFixed(2)}
                  onChange={setScrollEase}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default CircularGalleryView;
