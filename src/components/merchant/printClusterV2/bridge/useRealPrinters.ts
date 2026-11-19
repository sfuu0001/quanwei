/**
 * 档口打印集群 · 真实数据 Hook
 * ---------------------------------------------------------------------------
 * 数据源：`localStorage.obsidian_printer_stations`（`PrinterStation[]`）
 *   · 云端映射见 `src/utils/cloudbase.ts:2141-2147`（集合 obsidian_print_stations），
 *     由项目级「云同步台」负责上下行，本 hook 只负责本地这一环。
 *
 * 同时修复审计发现的死事件：`obsidian_printer_stations_changed`
 *   此前**全仓从未被 dispatch**（desktop/DesktopConsole.tsx:143 的监听器是死代码），
 *   本模块在写回时真实派发该事件，使所有监听者（含 desktop/ 与 autoPrintDispatcherEngine）
 *   能收到变更。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PrinterStation } from '../../../../types';
import { probeLocalBridge, type BridgeStatus } from '../../../../utils/localPrintBridge';
import type { PrinterNode } from '../source/types';
import { DEFAULT_STATIONS, idleSlot, stationToPrinterNode } from './stationAdapter';

export const STATIONS_STORAGE_KEY = 'obsidian_printer_stations';
export const STATIONS_CHANGED_EVENT = 'obsidian_printer_stations_changed';

/** 同步读取真实档口配置；失败回落工程默认值（非伪造，是工程的默认配置） */
export function readStations(): PrinterStation[] {
  try {
    const raw = localStorage.getItem(STORAGES_KEY_SAFE());
    if (!raw) return DEFAULT_STATIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_STATIONS;
  } catch {
    return DEFAULT_STATIONS;
  }
}

// localStorage 键名用函数包一层，便于将来做命名空间隔离时只改一处
function STORAGES_KEY_SAFE() {
  return STATIONS_STORAGE_KEY;
}

/**
 * 真实持久化写回：localStorage + 派发变更事件。
 * 这是新版界面**唯一的真实配置写入口**，取代原先「只改内存 state」的伪持久化。
 */
export function writeStations(next: PrinterStation[]): void {
  try {
    localStorage.setItem(STORAGES_KEY_SAFE(), JSON.stringify(next));
  } catch {
    /* 隐私模式等场景写入失败：不静默假装成功，由调用方决定提示 */
    throw new Error('本地存储写入失败（可能处于隐私模式或存储已满）');
  }
  try {
    window.dispatchEvent(new CustomEvent(STATIONS_CHANGED_EVENT, { detail: next }));
  } catch {
    /* ignore */
  }
}

export interface RealPrintersApi {
  /** 视觉契约节点（含拆单品类标签），不足 minSlots 时补空闲槽位 */
  nodes: PrinterNode[];
  /** 节点 id → 真实设备配置（下发指令必须用它拿 deviceIp/port/connectionType） */
  stationById: Map<string, PrinterStation>;
  /** 原始真实配置 */
  stations: PrinterStation[];
  /** 重新读取 */
  reload: () => void;
  /** 真实写回（自动触发 reload 与变更事件） */
  save: (next: PrinterStation[]) => void;
  /** 按 id 局部更新一台设备 */
  patchStation: (id: string, patch: Partial<PrinterStation>) => void;
}

export function useRealPrinters(minSlots = 0): RealPrintersApi {
  const [stations, setStations] = useState<PrinterStation[]>(() => readStations());

  const reload = useCallback(() => setStations(readStations()), []);

  useEffect(() => {
    const onChange = () => reload();
    // 同标签页内的自定义事件
    window.addEventListener(STATIONS_CHANGED_EVENT, onChange);
    // 跨标签页的 storage 事件
    window.addEventListener('storage', onChange);
    // 挂载时同步一次（父级可能已更新）
    reload();
    return () => {
      window.removeEventListener(STATIONS_CHANGED_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [reload]);

  const save = useCallback((next: PrinterStation[]) => {
    writeStations(next); // 派发事件 → 上面的监听器会 reload
    setStations(next); // 同步本地，避免事件时序差异导致的闪烁
  }, []);

  const patchStation = useCallback(
    (id: string, patch: Partial<PrinterStation>) => {
      const next = readStations().map((s) => (s.id === id ? { ...s, ...patch } : s));
      save(next);
    },
    [save]
  );

  const { nodes, stationById } = useMemo(() => {
    const real = stations.map(stationToPrinterNode);
    const withSlots = real.slice();
    for (let i = withSlots.length; i < minSlots; i++) withSlots.push(idleSlot(i + 1));
    const map = new Map<string, PrinterStation>();
    stations.forEach((s) => map.set(s.id, s));
    return { nodes: withSlots, stationById: map };
  }, [stations, minSlots]);

  return { nodes, stationById, stations, reload, save, patchStation };
}

// ---------------------------------------------------------------------------
// 本地打印桥状态（真实轮询）
// ---------------------------------------------------------------------------
export interface LocalBridgeState {
  status: BridgeStatus | null;
  online: boolean;
  probing: boolean;
  /** 最近一次真实探测耗时（ms），未探测过为 null —— 不编造数值 */
  lastProbeMs: number | null;
  reprobe: () => Promise<BridgeStatus | null>;
}

export function useLocalBridge(pollMs = 15000): LocalBridgeState {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [probing, setProbing] = useState(false);
  const [lastProbeMs, setLastProbeMs] = useState<number | null>(null);

  const reprobe = useCallback(async () => {
    setProbing(true);
    const t0 = performance.now();
    try {
      const st = await probeLocalBridge();
      setStatus(st);
      setLastProbeMs(Math.round(performance.now() - t0));
      return st;
    } catch {
      setStatus({ online: false, error: '打印桥探测异常' } as BridgeStatus);
      setLastProbeMs(Math.round(performance.now() - t0));
      return null;
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    void reprobe();
    if (pollMs <= 0) return undefined;
    const timer = setInterval(() => void reprobe(), pollMs);
    return () => clearInterval(timer);
  }, [reprobe, pollMs]);

  return { status, online: !!status?.online, probing, lastProbeMs, reprobe };
}
