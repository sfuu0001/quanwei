import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import { sound } from '../../utils/audio';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';
import type { HostDishLite, RtkHostBridge } from '../../hostOrderAdapter';

interface AlertsViewProps {
  onResolveAlert: (id: string) => void;
  onOpenNewOrderModal?: () => void;
  showToast?: (msg: string) => void;
  /**
   * 宿主真实菜品（轻量投影）。传入时「档口沽清即时管控矩阵」改用真实菜品渲染，
   * 且每次沽清/恢复都会经 hostBridge.onToggleDishSoldOut 回写宿主真实菜单。
   * 不传则回退内置 8 条演示标的（独立演示形态）。
   */
  hostDishes?: HostDishLite[];
  /** 宿主回写桥（只用 onToggleDishSoldOut 一个出口） */
  hostBridge?: RtkHostBridge;
}

type StationCategory = 'all' | 'grill' | 'bar' | 'bakery';

interface TelemetryAlertCard {
  id: string;
  codeBadge: string;
  severity: 'warning' | 'critical';
  title: string;
  rightMetricText: string;
  metrics: {
    label: string;
    value: string;
    subText: string;
    valueTone: 'amber' | 'dark' | 'emerald' | 'crimson';
    subTone: 'muted' | 'emerald' | 'crimson';
  }[];
  attributionLeft: string;
  attributionRight: string;
  progressPercent: number;
  footerLeft: string;
  resolved?: boolean;
}

interface SoldOutMatrixItem {
  id: string;
  name: string;
  category: 'grill' | 'bar' | 'bakery';
  categoryLabel: '现炙' | '水吧' | '烘焙';
  price: number;
  stockRemaining: number;
  avgSpeed: string;
  stationNote: string;
  isSoldOut: boolean;
}

const INITIAL_TELEMETRY_ALERTS: TelemetryAlertCard[] = [
  {
    id: 'alt-01',
    codeBadge: '01# 遥测偏差',
    severity: 'warning',
    title: '智能恒温柜温控偏差 (PID闭环调节中)',
    rightMetricText: '+0.4°C 漂移',
    metrics: [
      {
        label: '实时温区 / 标定',
        value: '55.4°C',
        subText: '/ 55.0°C',
        valueTone: 'amber',
        subTone: 'muted',
      },
      {
        label: 'PWM 输出负荷',
        value: '41.2%',
        subText: '稳态',
        valueTone: 'dark',
        subTone: 'emerald',
      },
      {
        label: '伺服风门开度',
        value: '98%',
        subText: '正常',
        valueTone: 'emerald',
        subTone: 'muted',
      },
    ],
    attributionLeft: 'CAN-BUS 传感器存证: PID-LOOP-01',
    attributionRight: '温差漂移 +0.4°C (收敛中)',
    progressPercent: 72,
    footerLeft: '存证时戳: 12:41:09',
  },
  {
    id: 'alt-02',
    codeBadge: '02# SLA红警',
    severity: 'critical',
    title: 'A1桌 炭烤和牛小汉堡 (超时 +3m)',
    rightMetricText: '耗时 18m / 阈值 15m',
    metrics: [
      {
        label: '炭火红外测温',
        value: '380°C',
        subText: '恒温',
        valueTone: 'dark',
        subTone: 'emerald',
      },
      {
        label: '工位负荷率',
        value: '85%',
        subText: '超载',
        valueTone: 'crimson',
        subTone: 'crimson',
      },
      {
        label: '出单队列积压',
        value: '04',
        subText: '单',
        valueTone: 'crimson',
        subTone: 'muted',
      },
    ],
    attributionLeft: '归因: 现炙烤工位瞬时并单积压',
    attributionRight: '超限超时 180s',
    progressPercent: 86,
    footerLeft: '目标座席: A1·堂食2人',
  },
];

const INITIAL_SOLDOUT_MATRIX: SoldOutMatrixItem[] = [
  {
    id: 'M1',
    name: '果木烟熏黑豚炙烤五花',
    category: 'grill',
    categoryLabel: '现炙',
    price: 68,
    stockRemaining: 0,
    avgSpeed: '11m/份',
    stationNote: '烤台已熔断',
    isSoldOut: true,
  },
  {
    id: 'M2',
    name: '极炙炭烤和牛排 (300g)',
    category: 'grill',
    categoryLabel: '现炙',
    price: 168,
    stockRemaining: 2,
    avgSpeed: '11m/份',
    stationNote: '需补货',
    isSoldOut: false,
  },
  {
    id: 'M3',
    name: '熔岩法式舒芙蕾',
    category: 'bakery',
    categoryLabel: '烘焙',
    price: 46,
    stockRemaining: 0,
    avgSpeed: '8.5m/份',
    stationNote: '烤箱待升温',
    isSoldOut: true,
  },
  {
    id: 'M4',
    name: '宇治抹茶生巧挞',
    category: 'bakery',
    categoryLabel: '烘焙',
    price: 42,
    stockRemaining: 4,
    avgSpeed: '8.5m/份',
    stationNote: '工位制作中',
    isSoldOut: false,
  },
  {
    id: 'M5',
    name: '碳烤和牛小汉堡双重奏',
    category: 'grill',
    categoryLabel: '现炙',
    price: 58,
    stockRemaining: 8,
    avgSpeed: '11m/份',
    stationNote: '副烤加单中',
    isSoldOut: false,
  },
  {
    id: 'M6',
    name: '炙烤黑松露墨汁串',
    category: 'grill',
    categoryLabel: '现炙',
    price: 48,
    stockRemaining: 8,
    avgSpeed: '11m/份',
    stationNote: '火候平稳',
    isSoldOut: false,
  },
  {
    id: 'M7',
    name: '黑曜极夜冷萃冰咖',
    category: 'bar',
    categoryLabel: '水吧',
    price: 32,
    stockRemaining: 15,
    avgSpeed: '2.1m/份',
    stationNote: '恒温冷藏',
    isSoldOut: false,
  },
  {
    id: 'M8',
    name: '柚香白桃冷萃乌龙',
    category: 'bar',
    categoryLabel: '水吧',
    price: 28,
    stockRemaining: 20,
    avgSpeed: '2.1m/份',
    stationNote: '原液充足',
    isSoldOut: false,
  },
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  onResolveAlert,
  showToast,
  hostDishes,
  hostBridge,
}) => {
  const [telemetryAlerts, setTelemetryAlerts] = useState<TelemetryAlertCard[]>(
    INITIAL_TELEMETRY_ALERTS
  );
  /** 宿主菜品 → 矩阵标的（宿主下发时用真实菜品；否则回退内置演示标的） */
  const hostMatrix = useMemo<SoldOutMatrixItem[] | null>(() => {
    if (!hostDishes || hostDishes.length === 0) return null;
    return hostDishes.map((d) => {
      const soldOut = d.available === false;
      const stock = typeof d.stock === 'number' ? d.stock : soldOut ? 0 : 8;
      const cat = (d.category || '').toLowerCase();
      const category: SoldOutMatrixItem['category'] =
        /drink|bar|tea|coffee|饮|茶|酒/.test(cat) ? 'bar'
          : /bak|dessert|bread|甜|烘/.test(cat) ? 'bakery'
            : 'grill';
      const categoryLabel: SoldOutMatrixItem['categoryLabel'] =
        category === 'bar' ? '水吧' : category === 'bakery' ? '烘焙' : '现炙';
      return {
        id: d.id,
        name: d.name,
        category,
        categoryLabel,
        price: typeof d.price === 'number' ? d.price : 0,
        stockRemaining: stock,
        avgSpeed: '—',
        stationNote: soldOut ? '已沽清停售' : '供应中',
        isSoldOut: soldOut,
      };
    });
  }, [hostDishes]);

  const [matrixItems, setMatrixItems] = useState<SoldOutMatrixItem[]>(
    INITIAL_SOLDOUT_MATRIX
  );

  // 宿主菜品变化时重建矩阵（宿主为单一数据源；本地演示形态下保持 INITIAL）
  useEffect(() => {
    if (hostMatrix) setMatrixItems(hostMatrix);
  }, [hostMatrix]);
  const [selectedStation, setSelectedStation] = useState<StationCategory>('all');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isVoiceIntercomActive, setIsVoiceIntercomActive] = useState(false);
  const [calibratingCardId, setCalibratingCardId] = useState<string | null>(null);
  const [isSyncingTelemetry, setIsSyncingTelemetry] = useState(false);
  const [isDiagnosingBus, setIsDiagnosingBus] = useState(false);
  const [selectedMetricKey, setSelectedMetricKey] = useState<string | null>(null);

  const visibleAlerts = useMemo(
    () => telemetryAlerts.filter((a) => !a.resolved),
    [telemetryAlerts]
  );

  const soldOutCount = useMemo(
    () => matrixItems.filter((i) => i.isSoldOut || i.stockRemaining === 0).length,
    [matrixItems]
  );

  const filteredMatrixItems = useMemo(() => {
    if (selectedStation === 'all') return matrixItems;
    return matrixItems.filter((item) => item.category === selectedStation);
  }, [matrixItems, selectedStation]);

  const stationCounts = useMemo(
    () => ({
      all: matrixItems.length,
      grill: matrixItems.filter((i) => i.category === 'grill').length,
      bar: matrixItems.filter((i) => i.category === 'bar').length,
      bakery: matrixItems.filter((i) => i.category === 'bakery').length,
    }),
    [matrixItems]
  );

  // 消警归档 / 确认调序 (触发 animate-alert-resolve 右滑消警离场令牌)
  const handleArchiveAlert = (alertItem: TelemetryAlertCard, actionLabel: string) => {
    sound.playCompleteChime();
    setResolvingId(alertItem.id);
    setTimeout(() => {
      setTelemetryAlerts((prev) =>
        prev.map((a) => (a.id === alertItem.id ? { ...a, resolved: true } : a))
      );
      onResolveAlert(alertItem.id);
      setResolvingId(null);
      if (showToast) {
        showToast(`✓ [${alertItem.codeBadge}] 已完成${actionLabel}并写入存证链`);
      }
    }, 680);
  };

  // PID 稳态闭环微调 / 参数校准 (触发数值闪烁 animate-number-glow 与进度条收敛动画)
  const handleTunePidLoop = (alertId: string, mode: 'pid' | 'calibrate') => {
    sound.playTick();
    setCalibratingCardId(alertId);
    setTimeout(() => setCalibratingCardId(null), 1100);

    setTelemetryAlerts((prev) =>
      prev.map((a) => {
        if (a.id !== alertId) return a;
        if (mode === 'pid') {
          return {
            ...a,
            rightMetricText: '+0.1°C 收敛',
            attributionRight: '温差漂移 +0.1°C (已锁频)',
            progressPercent: 32,
            metrics: [
              {
                label: '实时温区 / 标定',
                value: '55.1°C',
                subText: '/ 55.0°C',
                valueTone: 'emerald',
                subTone: 'muted',
              },
              {
                label: 'PWM 输出负荷',
                value: '36.8%',
                subText: '稳态',
                valueTone: 'dark',
                subTone: 'emerald',
              },
              {
                label: '伺服风门开度',
                value: '100%',
                subText: '正常',
                valueTone: 'emerald',
                subTone: 'muted',
              },
            ],
          };
        } else {
          return {
            ...a,
            rightMetricText: '0.0°C 标定',
            attributionRight: 'NTC 探头零偏已消除 (稳态)',
            progressPercent: 18,
            metrics: [
              {
                label: '实时温区 / 标定',
                value: '55.0°C',
                subText: '/ 55.0°C',
                valueTone: 'emerald',
                subTone: 'muted',
              },
              {
                label: 'PWM 输出负荷',
                value: '35.0%',
                subText: '稳态',
                valueTone: 'dark',
                subTone: 'emerald',
              },
              {
                label: '伺服风门开度',
                value: '99%',
                subText: '正常',
                valueTone: 'emerald',
                subTone: 'muted',
              },
            ],
          };
        }
      })
    );

    if (showToast) {
      showToast(
        mode === 'pid'
          ? '已下发 PID 稳态闭环占空比微调指令，温差正快速收敛'
          : '已完成 02号恒温柜 NTC 探头基准零偏校准'
      );
    }
  };

  // 库存步进器调整 (- / +)
  const handleAdjustStock = (id: string, delta: number) => {
    sound.playTick();
    setMatrixItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextStock = Math.max(0, item.stockRemaining + delta);
        const nextSoldOut = nextStock === 0;
        if (nextSoldOut && !item.isSoldOut && showToast) {
          showToast(`⚠️ [${item.name}] 余量归零，已自动触发档口沽清熔断`);
        } else if (!nextSoldOut && item.isSoldOut && showToast) {
          showToast(`✓ [${item.name}] 已补充库存至 ${nextStock} 份，解除沽清`);
        }
        return {
          ...item,
          stockRemaining: nextStock,
          isSoldOut: nextSoldOut,
          stationNote:
            nextStock === 0
              ? item.category === 'grill'
                ? '烤台已熔断'
                : item.category === 'bakery'
                ? '烤箱待升温'
                : '原液已耗尽'
              : nextStock <= 4
              ? '需补货'
              : item.stationNote === '烤台已熔断' || item.stationNote === '烤箱待升温'
              ? '恢复供餐中'
              : item.stationNote,
        };
      })
    );
  };

  // 一键切换已沽 / 沽清
  const handleToggleSoldOut = (id: string) => {
    sound.playTick();
    // 先算目标状态（setState updater 内不产生副作用，回写放在外面）
    const current = matrixItems.find((i) => i.id === id);
    const nextSoldOut = current ? !current.isSoldOut : true;

    setMatrixItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = !item.isSoldOut;
        const nextStock = next ? 0 : Math.max(item.stockRemaining, 8);
        return {
          ...item,
          isSoldOut: next,
          stockRemaining: nextStock,
          stationNote: next
            ? item.category === 'grill'
              ? '烤台已熔断'
              : item.category === 'bakery'
              ? '烤箱待升温'
              : '饮品已停售'
            : '恢复供餐中',
        };
      })
    );

    // 【2026-11-09 修复「假成功」】宿主下发真实菜品时，必须回写宿主，否则只改了本端演示矩阵。
    // 未接入宿主的独立演示形态（hostBridge 缺省）保持原行为，仅做本地切换。
    if (hostDishes && hostDishes.length > 0) {
      if (!hostBridge?.onToggleDishSoldOut) {
        showToast?.('⚠️ 当前运行环境未开放菜品沽清回写通道，本次仅在演示矩阵内生效');
        return;
      }
      hostBridge.onToggleDishSoldOut(id, nextSoldOut);
      showToast?.(
        nextSoldOut
          ? `🚫 [${current?.name ?? id}] 已全渠道沽清，真实菜单同步生效`
          : `✓ [${current?.name ?? id}] 已恢复供应，真实菜单同步生效`
      );
      return;
    }

    if (showToast) {
      showToast(
        nextSoldOut
          ? `🚫 [${current?.name ?? id}] 已手动设为沽清停售`
          : `✓ [${current?.name ?? id}] 已恢复供应`
      );
    }
  };

  return (
    <div className="flex-1 flex flex-col w-full bg-[#FAF8F5] pb-16 text-[#1e293b] select-none">
      {/* 1. 顶部双层实时总线与遥测状态栏 (animate-intro-down 令牌) */}
      <div className="bg-white border-b border-[#e5e7eb] px-3 py-2 flex items-center justify-between text-[11px] gap-2 animate-intro-down">
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <div className="flex items-center gap-1">
            <span className="text-[#64748b]">堂食接单</span>
            <strong className="tabular-nums font-bold text-[#059669]">NORMAL</strong>
          </div>
          <span className="text-[#cbd5e1]">|</span>
          <div className="flex items-center gap-1">
            <span className="text-[#64748b]">告警</span>
            <strong className="tabular-nums font-bold text-[#dc2626]">
              <CashRegisterTicker value={visibleAlerts.length} />
            </strong>
          </div>
          <span className="text-[#cbd5e1]">|</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#d97706] animate-ready-ring" />
            <span className="text-[#64748b]">沽清</span>
            <strong className="tabular-nums font-bold text-[#d97706]">
              <CashRegisterTicker value={soldOutCount} />
            </strong>
          </div>
        </div>

        <div
          onClick={() => {
            sound.playTick();
            setIsDiagnosingBus(true);
            setTimeout(() => setIsDiagnosingBus(false), 1150);
            if (showToast) {
              showToast('⚡ CAN-BUS 500Kbps 链路负荷 99.8%，差分探头零丢包');
            }
          }}
          className="flex items-center gap-1.5 shrink-0 cursor-pointer btn-press"
          title="点击触发 CAN-BUS 链路扫描"
        >
          <span className="tabular-nums text-[10px] text-[#64748b]">BUS</span>
          <div className="w-14 sm:w-18 h-1.5 rounded-full bg-[#e2e8f0] overflow-hidden animate-progress-grow">
            <div className="h-full bg-[#006494] rounded-full w-[99.8%] transition-all duration-700 progress-shimmer-bar" />
          </div>
          <strong className="tabular-nums text-[11px] font-bold text-[#006494]">99.8%</strong>
        </div>
      </div>

      {/* 第二层：RTK-5G 与 CAN-BUS 心跳存证条 */}
      <div className="bg-[#FAF8F5] border-b border-[#e5e7eb] px-3 py-1.5 flex items-center justify-between text-[10.5px] tabular-nums text-[#64748b] gap-2 animate-intro-down">
        <div className="flex items-center gap-2 truncate">
          <div className="flex items-center gap-1 shrink-0">
            <span className="w-2 h-2 bg-[#059669] inline-block rounded-[1px] animate-rtk-pulse" />
            <span>RTK-5G:</span>
            <strong className="text-[#0f172a] font-bold">99.8%</strong>
          </div>
          <span className="text-[#cbd5e1]">|</span>
          <div className="flex items-center gap-1 truncate">
            <span className="material-symbols-outlined text-[12px] text-[#006494]">
              developer_board
            </span>
            <span>CAN-BUS:</span>
            <strong className="text-[#0f172a] font-bold">500K 1s心跳</strong>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-radar-sweep absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#10b981]" />
          </span>
          <span>存证周期:</span>
          <strong className="text-[#0f172a] font-bold">1s轮询</strong>
        </div>
      </div>

      {/* 2. 主体区域：活动告警巡检与深度遥测 */}
      <div
        className="px-2.5 pt-3 flex flex-col gap-2.5 animate-intro-up"
        style={{ animationDelay: '50ms' }}
      >
        {/* Section Header */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#b91c1c] inline-block rounded-[1px] animate-alert-glow" />
            <h2 className="text-[13px] font-extrabold text-[#0f172a] tracking-tight">
              活动告警巡检与深度遥测
            </h2>
            <span className="tabular-nums text-[12px] font-bold text-[#b91c1c] inline-flex items-center">
              <span>[</span>
              <CashRegisterTicker value={visibleAlerts.length} />
              <span>&nbsp;ACTIVE]</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[10.5px] text-[#64748b]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] animate-status-glow" />
            <span>闭环归因存证中</span>
          </div>
        </div>

        {/* 活动告警卡片列表 */}
        {visibleAlerts.length === 0 ? (
          <div className="bg-white rounded-[6px] border border-[#e5e7eb] p-6 text-center flex flex-col items-center justify-center gap-2 shadow-2xs animate-intro-up">
            <span className="material-symbols-outlined text-[28px] text-[#059669] animate-done-burst">
              verified
            </span>
            <strong className="text-[13px] text-[#0f172a]">
              全部活动告警已完成闭环归档
            </strong>
            <span className="text-[11px] text-[#64748b]">
              PID 温控环路与现炙烤台 SLA 均处于平稳运行区间
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                setTelemetryAlerts(INITIAL_TELEMETRY_ALERTS);
              }}
              className="mt-1 h-7 px-3 rounded-[4px] bg-[#f8fafc] border border-[#cbd5e1] text-[#006494] text-[11px] font-bold cursor-pointer hover:bg-[#F6F6F4] btn-press"
            >
              重新载入遥测快照
            </button>
          </div>
        ) : (
          visibleAlerts.map((alertCard, idx) => {
            const isCritical = alertCard.severity === 'critical';
            const isCalibrating = calibratingCardId === alertCard.id;

            return (
              <div
                key={alertCard.id}
                style={{ animationDelay: `${idx * 110}ms` }}
                className={`bg-white rounded-[6px] border p-2.5 shadow-2xs flex flex-col gap-2.5 transition-all duration-500 animate-stagger-card card-interactive ${
                  isCritical ? 'border-[#fecaca]' : 'border-[#e5e7eb]'
                } ${resolvingId === alertCard.id ? 'animate-alert-resolve' : ''} ${
                  isDiagnosingBus || isCalibrating ? 'animate-laser-sweep' : ''
                }`}
              >
                {/* 卡片顶部告警标题条 */}
                <div
                  className={`rounded-[4px] px-2.5 py-1.5 flex items-center justify-between gap-2 border ${
                    isCritical
                      ? 'bg-[#fef2f2] border-[#fecaca]'
                      : 'bg-[#fffbeb]/80 border-[#fde68a]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCritical ? (
                      <span className="px-2 py-0.5 rounded-[3px] bg-white border border-[#fca5a5] text-[#b91c1c] tabular-nums text-[10px] font-bold shrink-0 animate-alert-glow">
                        {alertCard.codeBadge}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[3px] bg-[#fff7ed] border border-[#fed7aa] text-[#b45309] tabular-nums text-[10px] font-bold flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#d97706] animate-ready-ring" />
                        <span>{alertCard.codeBadge}</span>
                      </span>
                    )}
                    <strong className="text-[12.5px] font-extrabold text-[#0f172a] truncate">
                      {alertCard.title}
                    </strong>
                  </div>

                  <span
                    className={`tabular-nums text-[11px] font-bold shrink-0 inline-flex items-center ${
                      isCritical ? 'text-[#b91c1c]' : 'text-[#b45309]'
                    }`}
                  >
                    <CashRegisterTicker value={alertCard.rightMetricText} />
                  </span>
                </div>

                {/* 三栏深度遥测参数矩阵（从左往右砌筑） */}
                <div className="grid grid-cols-3 gap-2 masonry-row-ltr">
                  {alertCard.metrics.map((m, mIdx) => {
                    const valueColor =
                      m.valueTone === 'amber'
                        ? 'text-[#d97706] animate-heat-shimmer'
                        : m.valueTone === 'emerald'
                        ? 'text-[#059669]'
                        : m.valueTone === 'crimson'
                        ? 'text-[#b91c1c]'
                        : 'text-[#0f172a]';

                    const subColor =
                      m.subTone === 'emerald'
                        ? 'text-[#059669] font-bold'
                        : m.subTone === 'crimson'
                        ? 'text-[#b91c1c] font-bold'
                        : 'text-[#64748b]';

                    const metricKey = `${alertCard.id}-${mIdx}`;
                    const isMetricSelected = selectedMetricKey === metricKey;

                    return (
                      <div
                        key={mIdx}
                        onClick={() => {
                          sound.playTick();
                          setSelectedMetricKey(metricKey);
                          setTimeout(() => setSelectedMetricKey(null), 900);
                          if (showToast) {
                            showToast(`📡 实时采样 [${m.label}]：当前读数 ${m.value} (${m.subText})`);
                          }
                        }}
                        className={`bg-[#FAF9F7] border rounded-[4px] p-2 flex flex-col gap-1 transition-all duration-300 cursor-pointer btn-press ${
                          isCalibrating || isMetricSelected
                            ? 'border-[#006494] ring-2 ring-[#006494]/20 bg-[#f0f9ff]/60'
                            : 'border-[#e5e7eb] hover:border-[#cbd5e1] hover:bg-white'
                        }`}
                        title="点击采样当前遥测通道"
                      >
                        <span className="text-[10px] text-[#64748b] truncate">
                          {m.label}
                        </span>
                        <div className="flex items-baseline gap-1">
                          <strong
                            className={`tabular-nums text-[14px] font-extrabold leading-none tabular-nums ${valueColor} ${
                              isCalibrating || isMetricSelected ? 'animate-number-glow' : ''
                            }`}
                          >
                            <CashRegisterTicker value={m.value} />
                          </strong>
                          <span className={`tabular-nums text-[10px] ${subColor}`}>
                            <StateMachineText text={m.subText} />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 归因与传感器存证进度条盒 */}
                <div
                  className={`rounded-[4px] border px-2.5 py-2 flex flex-col gap-1.5 ${
                    isCritical
                      ? 'bg-[#fff5f5] border-[#fecaca]'
                      : 'bg-[#FAF9F7] border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <div
                      className={`flex items-center gap-1 tabular-nums truncate ${
                        isCritical
                          ? 'text-[#b91c1c] font-bold font-sans'
                          : 'text-[#64748b]'
                      }`}
                    >
                      {isCritical && (
                        <span className="material-symbols-outlined text-[13px] text-[#b91c1c] shrink-0 animate-shake">
                          warning
                        </span>
                      )}
                      <span className="truncate">{alertCard.attributionLeft}</span>
                    </div>

                    <span
                      className={`tabular-nums font-bold shrink-0 inline-flex items-center ${
                        isCritical ? 'text-[#b91c1c]' : 'text-[#b45309]'
                      }`}
                    >
                      <CashRegisterTicker value={alertCard.attributionRight} />
                    </span>
                  </div>

                  <div
                    className={`w-full h-1.5 rounded-full overflow-hidden animate-progress-grow ${
                      isCritical ? 'bg-[#fee2e2]' : 'bg-[#e5e7eb]'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out progress-shimmer-bar ${
                        isCritical ? 'bg-[#b91c1c]' : 'bg-[#d97706]'
                      }`}
                      style={{ width: `${alertCard.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* 卡片底部操作区 (btn-press 令牌) */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="tabular-nums text-[10.5px] text-[#64748b] truncate">
                    {alertCard.footerLeft}
                  </span>

                  {isCritical ? (
                    <div className="flex items-center gap-1.5 shrink-0 masonry-row-ltr">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playTick();
                          setIsVoiceIntercomActive(!isVoiceIntercomActive);
                          if (showToast) {
                            showToast(
                              !isVoiceIntercomActive
                                ? '🎤 已接通现炙副烤工位实时语音对讲通道'
                                : '已结束现炙副烤工位对讲通话'
                            );
                          }
                        }}
                        className={`h-7.5 px-2.5 rounded-[4px] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all duration-300 shadow-2xs btn-press ${
                          isVoiceIntercomActive
                            ? 'bg-[#059669] ring-2 ring-[#10b981]/30'
                            : 'bg-[#006494] hover:bg-[#004e75]'
                        }`}
                      >
                        {isVoiceIntercomActive ? (
                          <span className="flex items-end gap-[2px] h-3 px-0.5">
                            <span className="w-[2px] bg-white rounded-full animate-eq-1" />
                            <span className="w-[2px] bg-white rounded-full animate-eq-2" />
                            <span className="w-[2px] bg-white rounded-full animate-eq-3" />
                          </span>
                        ) : (
                          <span className="material-symbols-outlined text-[13px]">
                            mic
                          </span>
                        )}
                        <span>
                          {isVoiceIntercomActive ? '对讲通话中' : '直连副烤对讲'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleArchiveAlert(alertCard, '调序分流')}
                        className="h-7.5 px-2.5 rounded-[4px] bg-[#b91c1c] hover:bg-[#991b1b] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs btn-press"
                      >
                        <span className="material-symbols-outlined text-[13px]">
                          low_priority
                        </span>
                        <span>确认调序</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0 masonry-row-ltr">
                      <button
                        type="button"
                        onClick={() => handleTunePidLoop(alertCard.id, 'pid')}
                        className="h-7 px-2 rounded-[4px] bg-white border border-[#cbd5e1] hover:border-[#006494] text-[#006494] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors btn-press"
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          tune
                        </span>
                        <span>稳态闭环调节</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTunePidLoop(alertCard.id, 'calibrate')}
                        className="h-7 px-2 rounded-[4px] bg-white border border-[#cbd5e1] hover:bg-[#FCFCFB] text-[#334155] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors btn-press"
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          speed
                        </span>
                        <span>参数校准</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleArchiveAlert(alertCard, '消警归档')}
                        className="h-7 px-2 rounded-[4px] bg-[#ecfdf5] border border-[#a7f3d0] hover:bg-[#d1fae5] text-[#059669] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors btn-press"
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          check_circle
                        </span>
                        <span>消警归档</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 3. 档口沽清即时管控矩阵 [8 标的] */}
      <div
        className="px-2.5 pt-4 flex flex-col gap-2 animate-intro-up"
        style={{ animationDelay: '100ms' }}
      >
        {/* Section Header */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#006494] inline-block rounded-[1px]" />
            <h2 className="text-[13px] font-extrabold text-[#0f172a] tracking-tight">
              档口沽清即时管控矩阵
            </h2>
            <span className="tabular-nums text-[12px] font-bold text-[#0f172a]">
              [<CashRegisterTicker value={matrixItems.length} /> 标的]
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playTick();
              setIsSyncingTelemetry(true);
              setTimeout(() => setIsSyncingTelemetry(false), 500);
              if (showToast) {
                showToast('⇄ 已与后厨 KDS 档口库存计数器实时同步');
              }
            }}
            className="flex items-center gap-1 text-[10.5px] text-[#006494] font-semibold cursor-pointer hover:underline btn-press"
          >
            <span
              className={`material-symbols-outlined text-[13px] transition-transform duration-500 ${
                isSyncingTelemetry ? 'rotate-180' : ''
              }`}
            >
              sync_alt
            </span>
            <span>实时遥测刷新联动</span>
          </button>
        </div>

        {/* 四栏分段档口筛选器 (从左往右砌筑 + layoutId 滑动白底动效) */}
        <div className="grid grid-cols-4 bg-[#e9ecef] rounded-[5px] border border-[#d1d5db] p-0.5 gap-0.5 masonry-row-ltr">
          {[
            { id: 'all' as StationCategory, label: '全部', count: stationCounts.all },
            { id: 'grill' as StationCategory, label: '现炙烤台', count: stationCounts.grill },
            { id: 'bar' as StationCategory, label: '水吧', count: stationCounts.bar },
            { id: 'bakery' as StationCategory, label: '烘焙', count: stationCounts.bakery },
          ].map((tab) => {
            const isActive = selectedStation === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  sound.playTick();
                  setSelectedStation(tab.id);
                }}
                className={`relative h-7 rounded-[4px] text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors form-tab-btn ${
                  isActive
                    ? 'text-[#0f172a] font-bold'
                    : 'text-[#64748b] hover:text-[#0f172a] font-medium'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="soldoutStationTabPill"
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                    className="absolute inset-0 bg-white rounded-[4px] shadow-2xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span className="relative z-10 tabular-nums font-bold text-[11px]">
                  <CashRegisterTicker value={tab.count} />
                </span>
              </button>
            );
          })}
        </div>

        {/* 8 标的沽清管控卡片列表 */}
        <div className="bg-white rounded-[6px] border border-[#e5e7eb] divide-y divide-[#f1f5f9] shadow-2xs overflow-hidden">
          {filteredMatrixItems.map((item, rowIdx) => {
            const isZero = item.stockRemaining === 0 || item.isSoldOut;
            const isCriticalLow = !isZero && item.stockRemaining <= 4;

            // 档口小标签样式
            const categoryBadgeStyle =
              item.category === 'grill'
                ? 'bg-[#fff1f2] text-[#be123c]'
                : item.category === 'bakery'
                ? 'bg-[#fff7ed] text-[#c2410c]'
                : 'bg-[#f0f9ff] text-[#0284c7]';

            // 余量状态胶囊样式
            const stockStatusBadge = isZero
              ? {
                  text: '已耗尽·零库',
                  className: 'bg-[#fff1f2] border border-[#fecdd3] text-[#be123c]',
                }
              : isCriticalLow
              ? {
                  text: `余量${item.stockRemaining}·临界`,
                  className: 'bg-[#fffbeb] border border-[#fde68a] text-[#b45309]',
                }
              : {
                  text: `余量${item.stockRemaining}·充裕`,
                  className: 'bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669]',
                };

            const stockValueColor = isZero
              ? 'text-[#be123c]'
              : isCriticalLow
              ? 'text-[#d97706]'
              : 'text-[#059669]';

            const stepperNumColor = isZero
              ? 'text-[#be123c]'
              : isCriticalLow
              ? 'text-[#d97706]'
              : 'text-[#0f172a]';

            return (
              <div
                key={item.id}
                style={{ animationDelay: `${rowIdx * 65}ms` }}
                className="p-3 flex items-center justify-between gap-2 hover:bg-[#FAF9F7]/70 transition-colors duration-300 animate-stagger-card"
              >
                {/* 左侧：菜品名称、档口标签、余量状态、价格与均速 */}
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <strong
                      className={`text-[13px] font-extrabold tracking-tight truncate transition-colors duration-300 ${
                        isZero ? 'text-[#64748b] kds-strike-line' : 'text-[#0f172a]'
                      }`}
                    >
                      {item.name}
                    </strong>
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-[3px] leading-none shrink-0 transition-transform duration-300 hover:scale-105 ${categoryBadgeStyle}`}
                    >
                      {item.categoryLabel}
                    </span>
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-[3px] leading-none shrink-0 inline-flex items-center ${stockStatusBadge.className}`}
                    >
                      <CashRegisterTicker value={stockStatusBadge.text} />
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-[#64748b] flex-wrap">
                    <span className="tabular-nums font-bold text-[#006494] inline-flex items-center">
                      <span>¥</span>
                      <CashRegisterTicker value={item.price} />
                    </span>
                    <span className="text-[#cbd5e1]">·</span>
                    <span
                      className={`tabular-nums font-bold inline-flex items-center ${stockValueColor}`}
                    >
                      <span>余量&nbsp;</span>
                      <CashRegisterTicker value={item.stockRemaining} />
                    </span>
                    <span className="text-[#cbd5e1]">·</span>
                    <span className="tabular-nums">均速 <CashRegisterTicker value={item.avgSpeed} /></span>
                    <span
                      className={`text-[10.5px] font-medium inline-flex items-center ${
                        isZero
                          ? 'text-[#be123c]'
                          : isCriticalLow
                          ? 'text-[#d97706]'
                          : 'text-[#94a3b8]'
                      }`}
                    >
                      <StateMachineText text={item.stationNote} />
                    </span>
                  </div>
                </div>

                {/* 右侧：步进器 [- 数量 +] + 沽清切换按钮 */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* 数量微调步进器 (收银机滚轮翻牌) */}
                  <div className="h-7 rounded-[4px] border border-[#e5e7eb] bg-[#FAF9F7] flex items-center px-1">
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item.id, -1)}
                      className="w-5 h-5 flex items-center justify-center text-[#64748b] hover:text-[#0f172a] tabular-nums text-[13px] font-bold cursor-pointer btn-press"
                      title="减少余量"
                    >
                      -
                    </button>
                    <span
                      className={`w-7 text-center tabular-nums text-[12px] font-extrabold tabular-nums flex items-center justify-center ${stepperNumColor}`}
                    >
                      <CashRegisterTicker value={item.stockRemaining} />
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(item.id, 1)}
                      className="w-5 h-5 flex items-center justify-center text-[#64748b] hover:text-[#0f172a] tabular-nums text-[13px] font-bold cursor-pointer btn-press"
                      title="增加余量"
                    >
                      +
                    </button>
                  </div>

                  {/* 已沽 / 沽清 按钮 (状态机翻牌动画) */}
                  <button
                    type="button"
                    onClick={() => handleToggleSoldOut(item.id)}
                    className={`h-7 px-2.5 rounded-[4px] border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0 btn-press ${
                      isZero
                        ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c] hover:bg-[#ffe4e6]'
                        : 'bg-[#f0f9ff] border-[#bae6fd] text-[#006494] hover:bg-[#e0f2fe]'
                    }`}
                  >
                    <span
                      key={isZero ? 'blocked' : 'ok'}
                      className="material-symbols-outlined text-[13px] animate-done-burst"
                    >
                      {isZero ? 'block' : 'check_circle'}
                    </span>
                    <StateMachineText text={isZero ? '已沽' : '沽清'} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. 底部三联工程诊断与校准工具栏 (从左往右砌筑 + btn-press 令牌) */}
      <div
        className="mt-4 bg-white border-t border-[#e5e7eb] p-2.5 grid grid-cols-3 gap-2 shadow-2xs animate-intro-up masonry-row-ltr"
        style={{ animationDelay: '150ms' }}
      >
        <button
          type="button"
          onClick={() => {
            sound.playCompleteChime();
            setIsDiagnosingBus(true);
            setTimeout(() => setIsDiagnosingBus(false), 1150);
            if (showToast) {
              showToast('🔍 CAN-BUS 全节点激光扫描自检通过：500Kbps 零丢包，18路传感器正常');
            }
          }}
          className={`h-9 rounded-[4px] border text-[11.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-300 btn-press ${
            isDiagnosingBus
              ? 'bg-[#f0f9ff] border-[#006494] text-[#006494] ring-2 ring-[#006494]/20'
              : 'bg-[#FAF9F7] border-[#d1d5db] hover:bg-[#F6F6F4] text-[#006494]'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[15px] ${
              isDiagnosingBus ? 'animate-shake' : ''
            }`}
          >
            troubleshoot
          </span>
          <span>{isDiagnosingBus ? '扫描诊断中...' : '总线自检诊断'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playCompleteChime();
            handleTunePidLoop('alt-01', 'calibrate');
            if (showToast) {
              showToast('✓ 已下发全车恒温柜 PID 温区与红外测温探头批量校准指令');
            }
          }}
          className="h-9 rounded-[4px] bg-[#18181b] hover:bg-[#27272a] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs btn-press"
        >
          <span className="material-symbols-outlined text-[15px] text-[#10b981]">
            architecture
          </span>
          <span>批量设备校准</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playTick();
            setIsRefreshing(true);
            setTelemetryAlerts(INITIAL_TELEMETRY_ALERTS);
            setMatrixItems(INITIAL_SOLDOUT_MATRIX);
            setTimeout(() => setIsRefreshing(false), 500);
            if (showToast) {
              showToast('🔄 全屏遥测数据与档口沽清矩阵已刷新同步');
            }
          }}
          className="h-9 rounded-[4px] bg-[#FAF9F7] border border-[#d1d5db] hover:bg-[#F6F6F4] text-[#334155] text-[11.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors btn-press"
        >
          <span
            className={`material-symbols-outlined text-[15px] text-[#059669] transition-transform duration-500 ${
              isRefreshing ? 'rotate-360' : ''
            }`}
          >
            refresh
          </span>
          <span>全屏刷新</span>
        </button>
      </div>
    </div>
  );
};
