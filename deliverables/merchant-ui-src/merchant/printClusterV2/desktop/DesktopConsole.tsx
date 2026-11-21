import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { INITIAL_PRINTER_STATIONS } from '../../../../data/merchantExtendedMockData';
import type { PrinterStation } from '../../../../types';
import { probeLocalBridge, type BridgeStatus } from '../../../../utils/localPrintBridge';
import type { PrinterNode, PrinterStatus } from '../source/types';
import { GridMotionCardMatrix } from './GridMotionCardMatrix';
import { PrinterTableView } from './PrinterTableView';
import { CircularGalleryView } from './CircularGalleryView';
import { TelemetryConsole, useTelemetryLogs } from './TelemetryConsole';
import { dispatchClusterAction, type ClusterAction } from '../../../../utils/printClusterCommands';

/**
 * P1a · 桌面端真实数据外壳
 * ---------------------------------------------------------------------------
 * 决策（已确认）：
 *   ① `source/` 仅作视觉与交互对照，实现全部写在 desktop/
 *   ② P1 全部走 mock 交互，**P2 统一接真实 ESC/POS 指令**（切刀/走纸/间隙/蜂鸣等）
 *   ③ 节点**按真实设备动态渲染**（读 localStorage.obsidian_printer_stations），
 *      为保证 3D 画廊最少 3 卡可见，不足时补 IDLE_SLOT 空槽
 *
 * 本文件只做「外壳 + 真实数据接线」，不含任何硬件操作实现。
 */

const STORAGE_KEY = 'obsidian_printer_stations';

// ---------------------------------------------------------------------------
// ① 类型适配层：PrinterStation(主工程真实) → PrinterNode(设计版视觉契约)
//    两侧字段几乎不重叠，所有缺失字段一律「明确降级」而不是编造数值。
// ---------------------------------------------------------------------------
const STATION_TYPE_MAP: Record<string, PrinterNode['type']> = {
  grill: 'kitchen',
  kitchen: 'kitchen',
  bar: 'drink',
  drink: 'drink',
  pos: 'pos',
  cashier: 'pos',
  label: 'label',
  rider: 'portable',
  portable: 'portable'
};

function protocolOf(s: PrinterStation): string {
  const port = s.port ?? 9100;
  switch (s.connectionType) {
    case 'network':
      return `TCP-IP ${port}`;
    case 'wifi':
      return 'WiFi 2.4G/5G';
    case 'bluetooth':
      return 'BLE 5.2 DIRECT';
    case 'usb':
      return 'USB 虚拟串口';
    default:
      return '未配置信道';
  }
}

function addressOf(s: PrinterStation): string {
  if (s.connectionType === 'bluetooth' && s.macAddress) return s.macAddress;
  if (s.deviceIp) return `${s.deviceIp}:${s.port ?? 9100}`;
  if (s.macAddress) return s.macAddress;
  return '—';
}

function statusOf(s: PrinterStation): { status: PrinterStatus; label: string } {
  if (s.status === 'offline') return { status: 'OFFLINE', label: '离线 · OFFLINE' };
  if (s.sensorStatus?.overheated) return { status: 'GAP_LOCKED', label: '过热保护 · OVERHEAT' };
  if (s.sensorStatus?.paperOut) return { status: 'LOW_PAPER', label: '缺纸待换 · LOW PAPER' };
  if (s.status === 'warning') return { status: 'LOW_PAPER', label: '工况告警 · WARNING' };
  if (s.sensorStatus?.coverOpen) return { status: 'GAP_LOCKED', label: '上盖未合 · COVER OPEN' };
  return { status: 'STANDBY', label: '待命中 · STANDBY READY' };
}

/** 空槽：用于补足画廊最少 3 卡可见，绝不伪造真实设备 */
function idleSlot(index: number): PrinterNode {
  return {
    id: `slot-${index}`,
    name: `${String(index).padStart(2, '0')}# 空闲槽位`,
    tag: 'IDLE SLOT',
    type: 'slot',
    protocol: '—',
    address: '—',
    status: 'IDLE_SLOT',
    statusLabel: '未接入设备 · IDLE',
    paperRemaining: 0,
    paperRemainingText: '—',
    paperSpec: '—',
    tempOrDarkness: '—',
    strokeOrBattery: '—',
    rollCountDesc: '—',
    speedOrRssi: '尚未绑定硬件'
  };
}

export function stationToPrinterNode(s: PrinterStation, index: number): PrinterNode {
  const st = statusOf(s);
  const paperOk = !s.sensorStatus?.paperOut;
  return {
    id: s.id || `prt-${index}`,
    name: s.name || `${String(index + 1).padStart(2, '0')}# 未命名档口`,
    tag: `${s.modelBrand ? s.modelBrand.split(' ')[0] : 'POS'} ${s.paperWidth}`,
    type: STATION_TYPE_MAP[String(s.stationType)] ?? 'pos',
    protocol: protocolOf(s),
    address: addressOf(s),
    status: st.status,
    statusLabel: st.label,
    // 真实设备没有「纸量百分比」字段 → 用 0/100 表达二态，文案明确说明
    paperRemaining: paperOk ? 100 : 0,
    paperRemainingText: paperOk ? '纸路正常' : '缺纸',
    paperSpec: `${s.paperWidth} · ${s.copies} 联`,
    tempOrDarkness: s.sensorStatus?.overheated ? '过热保护中' : '工况正常',
    strokeOrBattery:
      typeof s.batteryLevel === 'number' ? `电量 ${s.batteryLevel}%` : '市电供电',
    rollCountDesc: paperOk ? '可用' : '需更换',
    speedOrRssi:
      typeof s.pingLatencyMs === 'number' ? `链路延迟 ${s.pingLatencyMs}ms` : '延迟未采样',
    activeJob: s.lastPrintedAt ? `最近出纸 ${s.lastPrintedAt}` : undefined,
    baudRate: '115200',
    cutterMode: `${s.autoPrintOnNewOrder ? '自动出单' : '手动出单'}`
  };
}

export function usePrinterNodes(): PrinterNode[] {
  const [stations, setStations] = useState<PrinterStation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PrinterStation[]) : INITIAL_PRINTER_STATIONS;
    } catch {
      return INITIAL_PRINTER_STATIONS;
    }
  });

  useEffect(() => {
    const reload = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        setStations(raw ? (JSON.parse(raw) as PrinterStation[]) : INITIAL_PRINTER_STATIONS);
      } catch {
        setStations(INITIAL_PRINTER_STATIONS);
      }
    };
    window.addEventListener('storage', reload);
    window.addEventListener('obsidian_printer_stations_changed', reload);
    return () => {
      window.removeEventListener('storage', reload);
      window.removeEventListener('obsidian_printer_stations_changed', reload);
    };
  }, []);

  return useMemo(() => {
    const real = stations.map(stationToPrinterNode);
    // 画廊需要 ≥3 卡；不足则补空槽（source/App.tsx 的 6 槽约定降为「动态 + 最少 3」）
    const MIN = 3;
    while (real.length < MIN) real.push(idleSlot(real.length + 1));
    return real;
  }, [stations]);
}

// ---------------------------------------------------------------------------
// ② Header · 集群标头（真实在线数 + 真实打印桥状态）
// ---------------------------------------------------------------------------
const OnlineDot: React.FC<{ ok: boolean | null }> = ({ ok }) => (
  <span
    className={`w-2 h-2 rounded-full shrink-0 ${
      ok === null ? 'bg-neutral-300 animate-pulse' : ok ? 'bg-emerald-500' : 'bg-rose-500'
    }`}
  />
);

const Header: React.FC<{ nodes: PrinterNode[]; bridge: BridgeStatus | null }> = ({ nodes, bridge }) => {
  const online = nodes.filter((n) => n.status !== 'OFFLINE' && n.status !== 'IDLE_SLOT').length;
  const total = nodes.filter((n) => n.type !== 'slot').length;
  return (
    <div className="flex items-center justify-between gap-3 rounded-[3px] border border-neutral-200 bg-white px-3 h-11">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-7 h-7 rounded-[3px] bg-neutral-900 text-white flex items-center justify-center text-[10px] font-black shrink-0">
          UR
        </span>
        <span className="text-[12px] font-bold text-neutral-900 tracking-tight whitespace-nowrap">
          档口打印集群管理中枢
        </span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-neutral-300 text-neutral-600 shrink-0">
          V3.4
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] text-neutral-600">
          <OnlineDot ok={online > 0} />
          <span className="font-bold text-neutral-900">
            节点 {online}/{total}
          </span>
          <span className="text-neutral-400">在线</span>
        </div>
        <div className="w-px h-4 bg-neutral-200" />
        <div
          className="flex items-center gap-1.5 text-[11px]"
          title={
            bridge?.online
              ? `本地打印桥在线 · ${bridge.printer} · 可打印 ${bridge.printableWidthMm ?? '?'}mm`
              : '本地打印桥未运行：真实出纸不可用'
          }
        >
          <OnlineDot ok={bridge ? bridge.online : null} />
          <span className={bridge?.online ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
            {bridge === null ? '桥检测中' : bridge.online ? `打印桥 ${bridge.printableWidthMm ?? ''}mm` : '打印桥离线'}
          </span>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// ③ TelemetryDeck · 4 宫格遥测（全部由真实节点聚合，无编造数值）
// ---------------------------------------------------------------------------
const Metric: React.FC<{ label: string; value: string; hint: string }> = ({ label, value, hint }) => (
  <div className="rounded-[3px] border border-neutral-200 bg-white px-3 py-2">
    <div className="text-[10px] text-neutral-400 tracking-wide">{label}</div>
    <div className="text-[17px] font-black text-neutral-900 leading-tight tabular-nums">{value}</div>
    <div className="text-[10px] text-neutral-400 truncate">{hint}</div>
  </div>
);

const TelemetryDeck: React.FC<{ nodes: PrinterNode[]; bridge: BridgeStatus | null }> = ({ nodes, bridge }) => {
  const real = nodes.filter((n) => n.type !== 'slot');
  const faults = real.filter((n) => n.status === 'OFFLINE' || n.status === 'LOW_PAPER' || n.status === 'GAP_LOCKED');
  const latencies = real.map((n) => Number(/(\d+)\s*ms/.exec(n.speedOrRssi)?.[1] ?? NaN)).filter((v) => Number.isFinite(v));
  const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;
  const autoPrint = real.filter((n) => /自动出单/.test(n.cutterMode ?? '')).length;

  return (
    <div className="grid grid-cols-4 gap-2">
      <Metric label="接入档口" value={`${real.length}`} hint={`空槽 ${nodes.length - real.length} · 画廊最少 3 卡`} />
      <Metric label="工况告警" value={`${faults.length}`} hint={faults.length ? faults.map((f) => f.name.slice(0, 6)).join(' / ') : '全部正常'} />
      <Metric label="平均链路延迟" value={avgLatency === null ? '—' : `${avgLatency}ms`} hint="来自各机 pingLatencyMs" />
      <Metric
        label="打印桥"
        value={bridge === null ? '—' : bridge.online ? '在线' : '离线'}
        hint={bridge?.online ? `${bridge.printer} · head ${bridge.headDpi ?? '?'}dpi` : '真实出纸不可用'}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// ④ Toolbar · 视图切换（P1 只做视图切换；硬件操作 P2 统一接真实指令）
// ---------------------------------------------------------------------------
export type ViewMode = 'grid' | 'list' | 'gallery';

const Toolbar: React.FC<{ mode: ViewMode; onChange: (m: ViewMode) => void }> = ({ mode, onChange }) => {
  const VIEWS: { key: ViewMode; label: string }[] = [
    { key: 'grid', label: '卡片矩阵' },
    { key: 'list', label: '高密度表' },
    { key: 'gallery', label: '3D 焦点画廊' }
  ];
  return (
    <div className="flex items-center justify-between gap-2 rounded-[3px] border border-neutral-200 bg-white px-2 h-10">
      <div className="flex items-center gap-1">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => onChange(v.key)}
            className={`h-7 px-3 rounded-[3px] text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
              mode === v.key
                ? 'bg-neutral-900 text-white border border-neutral-900'
                : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-50'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>
      <span className="text-[10px] text-neutral-400">
        硬件操作（切刀/走纸/间隙/蜂鸣）将在 P2 统一接入真实 ESC/POS 指令
      </span>
    </div>
  );
};

// ---------------------------------------------------------------------------
// ⑤ DesktopConsole · 组装
// ---------------------------------------------------------------------------
export const DesktopConsole: React.FC = () => {
  const nodes = usePrinterNodes();
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [mode, setMode] = useState<ViewMode>('grid');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { logs, push } = useTelemetryLogs(200);

  const handleSelect = useCallback(
    (n: PrinterNode) => {
      setSelectedId((prev) => (prev === n.id ? null : n.id));
      push('SELECT', `${n.name} · ${n.address}`, 'text-sky-400');
    },
    [push]
  );

  /** 以工程配置为准读取真实打印机台（含 connectionType），用于信道判定 */
  const readStations = useCallback((): PrinterStation[] => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PrinterStation[]) : INITIAL_PRINTER_STATIONS;
    } catch {
      return INITIAL_PRINTER_STATIONS;
    }
  }, []);

  // P2：按连接类型分派真实 ESC/POS 指令；GDI/本机桥信道明确不支持（方案 A：不假报成功）
  const handleAction = useCallback(
    async (action: string, n: PrinterNode) => {
      const station = readStations().find((s) => s.id === n.id) ?? null;
      // gate:allow-direct-send 豁免理由：此调用**不是**绕过统一出单器，而是调用
      // 与订单出单**平行的第二条管道**——P2 硬件指令层（切纸/走纸/蜂鸣/复位）。
      // 它不下发任何小票内容，只向物理机发 ESC/POS 控制字节；由卡片按钮触发、
      // 携带 (action, station) 而无 Order/模板上下文，dispatchOrderToStation()
      // 在设计上就不接受这类请求（其签名要求「订单 + 模板」）。
      // 故此处直调 L4 硬件指令分派器属正确的层级用法。
      const res = await dispatchClusterAction(action as ClusterAction, station);
      push(
        res.ok ? 'ACTION' : 'BLOCKED',
        `${n.name} · ${action} · 信道 ${res.channel} · ${res.message}`,
        res.ok ? 'text-emerald-400' : 'text-amber-400'
      );
    },
    [push, readStations]
  );

  const refreshBridge = useCallback(async () => {
    const st = await probeLocalBridge();
    setBridge(st);
  }, []);

  useEffect(() => {
    refreshBridge();
    const t = window.setInterval(refreshBridge, 15000);
    return () => window.clearInterval(t);
  }, [refreshBridge]);

  return (
    <div className="pcv2-root min-h-[70vh] p-3 space-y-3">
      <Header nodes={nodes} bridge={bridge} />
      <TelemetryDeck nodes={nodes} bridge={bridge} />
      <Toolbar mode={mode} onChange={setMode} />

      {/* ④ 主视图区 —— 三视图由 Toolbar 切换 */}
      <div className="min-h-[280px]">
        {mode === 'grid' && (
          <GridMotionCardMatrix nodes={nodes} selectedId={selectedId} onSelect={handleSelect} onAction={handleAction} />
        )}
        {mode === 'list' && (
          <PrinterTableView nodes={nodes} selectedId={selectedId} onSelect={handleSelect} onAction={handleAction} />
        )}
        {mode === 'gallery' && (
          <CircularGalleryView nodes={nodes} selectedId={selectedId} onSelect={handleSelect} onAction={handleAction} />
        )}
      </div>

      {/* ⑤ 底部遥测总线终端 */}
      <TelemetryConsole logs={logs} />
    </div>
  );
};

export default DesktopConsole;
